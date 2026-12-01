import {
    GEOLOCATION_PERMISSION_GRANTED,
    GEOLOCATION_PERMISSION_NAME,
    NO_SPOOF,
    type GeolocationPermissionState,
    type GeoSpoofingCoordinates,
    type GeoSpoofingResponse,
    type GeoSpoofingTransport,
} from '../../../common/geoSpoofing/types';

import { type PermissionsLike } from './permissionState';

/**
 * Upper bound for waiting on the extension's decision, milliseconds.
 *
 * Geolocation is asynchronous by contract, so a slow answer only adds
 * latency. The limit has to cover a cold service-worker start, because the
 * background answers only after it has restored settings, connectivity and
 * the non-routable list (exclusions come from the persisted profile, with no
 * network access); after the timeout the call fails open to normal behaviour
 * (e.g. after an extension update invalidated the old bridge).
 */
const TRANSPORT_TIMEOUT_MS = 3000;

/**
 * `GeolocationPositionError.PERMISSION_DENIED`.
 */
const PERMISSION_DENIED_CODE = 1;

// Captured when the script is evaluated, before page scripts can replace
// them: the decision path must not call page-patchable functions
// (`Function.prototype.call`, `Promise.prototype.then`, `Map.prototype.get`, ...)
// while handling a call, otherwise a page could force `{ spoof: false }` and
// get the real position.
const reflectApply = Reflect.apply;
const capturedThen = Promise.prototype.then;
const objectKeys = Object.keys;

/**
 * Any function type, used for generic constraints where parameter lists
 * differ (strict function types reject `PageCallable` for fixed-parameter
 * natives).
 */
type AnyFunction = (...args: never[]) => unknown;

/**
 * Function that can be handed to page code.
 */
type PageCallable = (...args: unknown[]) => unknown;

/**
 * A method patched on `Geolocation.prototype`.
 */
type MethodImplementation = (thisArg: object, args: unknown[]) => unknown;

/**
 * Checks that a value is callable.
 *
 * @param value Value to check.
 *
 * @returns Whether the value can be called.
 */
const isPageCallable = (value: unknown): value is PageCallable => typeof value === 'function';

/**
 * Checks that a value looks like a `GeolocationPositionError`.
 *
 * @param value Value to check.
 *
 * @returns Whether the value carries a numeric `code`.
 */
const hasErrorCode = (value: unknown): value is { code: number } => (
    typeof value === 'object'
    && value !== null
    && 'code' in value
    && typeof value.code === 'number'
);

/**
 * Surface of `Geolocation.prototype` the core patches.
 */
interface GeolocationSurface {
    // Method syntax (not property signatures) so the browser's own
    // `Geolocation` type stays structurally assignable to this interface.
    getCurrentPosition(success: unknown, error?: unknown, options?: unknown): void;

    watchPosition(success: unknown, error?: unknown, options?: unknown): number;

    clearWatch(id: unknown): void;
}

/**
 * Minimal structural view of the page realm the override needs.
 */
export interface PageRealm {
    isSecureContext: boolean;
    Geolocation: { prototype: GeolocationSurface };
    GeolocationPosition: { prototype: object };
    GeolocationCoordinates: { prototype: object };
    navigator?: {
        permissions?: PermissionsLike;
    };
    Object: ObjectConstructor;
    Date: DateConstructor;
}

/**
 * Options for realm-specific adaptation (Firefox Xray vs Chromium MAIN).
 */
export interface InstallOptions {
    /**
     * Exports a function created in the extension world into the page
     * realm. Required on Firefox; identity by default.
     */
    exportFunction?: <T extends AnyFunction>(fn: T) => T;

    /**
     * Queries the geolocation permission state. Defaults to the realm's
     * Permissions API.
     */
    queryPermissionState?: () => Promise<GeolocationPermissionState | null>;
}

/**
 * State of one native watch registration.
 */
type WatchState = {
    cleared: boolean;
};

/**
 * Number of values of a 32-bit integer.
 */
const UINT32_RANGE = 2 ** 32;

/**
 * Largest signed 32-bit integer.
 */
const INT32_MAX = 2 ** 31 - 1;

/**
 * Converts a `clearWatch` argument the way WebIDL converts it to `long`, so
 * that `clearWatch('3')` finds the watch registered under id 3.
 *
 * Only numbers and strings are converted: converting an object would run
 * its `valueOf` a second time, after the native method already did.
 *
 * @param id Value passed by the page.
 *
 * @returns Integer watch id, or null when the value is not a plain number or string.
 */
const toLongId = (id: unknown): number | null => {
    if (typeof id !== 'number' && typeof id !== 'string') {
        return null;
    }
    const numeric = Number(id);
    if (!Number.isFinite(numeric)) {
        return 0;
    }
    const wrapped = Math.trunc(numeric) % UINT32_RANGE;
    const unsigned = wrapped < 0 ? wrapped + UINT32_RANGE : wrapped;
    return unsigned > INT32_MAX ? unsigned - UINT32_RANGE : unsigned;
};

/**
 * Wraps a method in a `Proxy` so that `toString()` keeps reporting native
 * code, and routes every call through the spoofing implementation.
 *
 * @param original Original method.
 * @param implementation Spoofing implementation.
 *
 * @returns Patched method with the original's identity.
 */
const patchMethod = <T extends AnyFunction>(original: T, implementation: MethodImplementation): T => (
    new Proxy(original, {
        apply: (target, thisArg, args: unknown[]) => implementation(thisArg, args),
    })
);

/**
 * Installs the Geolocation API override into the given realm.
 *
 * Wraps `getCurrentPosition` / `watchPosition` on `Geolocation.prototype`
 * so that saved references to `navigator.geolocation` still go through the
 * wrapper. Until the transport says "spoof", calls pass through to the
 * originals with their arguments untouched. Real coordinates observed while
 * handling a spoofed call never leave this closure.
 *
 * @param realm Page realm to patch (window, or the Xray-wrapped page
 * window on Firefox).
 * @param transport Asks the extension whether to spoof the current call.
 * @param options Realm-specific adaptation.
 */
export const installGeolocationOverride = (
    realm: PageRealm,
    transport: GeoSpoofingTransport,
    options: InstallOptions = {},
): void => {
    const { Geolocation, GeolocationPosition, GeolocationCoordinates } = realm;

    // The Geolocation API is only exposed to secure contexts.
    if (!realm.isSecureContext || !Geolocation) {
        return;
    }

    const proto = Geolocation.prototype;

    const identity = <T extends AnyFunction>(fn: T): T => fn;
    const exportFn: <T extends AnyFunction>(fn: T) => T = options.exportFunction ?? identity;

    // The Permissions API is captured now: page scripts can replace
    // `navigator.permissions` or its `query` later, which must not let them
    // fake a granted state.
    const capturedPermissions = realm.navigator?.permissions;
    const capturedQuery = capturedPermissions?.query;
    const customQueryPermissionState = options.queryPermissionState;

    // Capture originals and primitives before page scripts can replace
    // them; the script runs at document_start, before any page script.
    const originalGetCurrentPosition = proto.getCurrentPosition;
    const originalWatchPosition = proto.watchPosition;
    const originalClearWatch = proto.clearWatch;
    const objectCreate = realm.Object.create.bind(realm.Object);
    const defineProperty = realm.Object.defineProperty.bind(realm.Object);
    const objectPrototype = realm.Object.prototype;

    /**
     * Reads the geolocation permission state and hands it to the callback;
     * `null` when it cannot be determined. Callback-based and attached with
     * the captured `then`, for the same reason as {@link requestSpoofDecision}.
     *
     * @param callback Receives the state exactly once.
     */
    const readPermissionState = (callback: (state: string | null) => void): void => {
        const onError = (): void => callback(null);
        try {
            if (customQueryPermissionState) {
                reflectApply(capturedThen, customQueryPermissionState(), [callback, onError]);
                return;
            }
            if (!capturedQuery) {
                callback(null);
                return;
            }
            const descriptor: Record<string, unknown> = objectCreate(null);
            descriptor.name = GEOLOCATION_PERMISSION_NAME;
            const pending: Promise<{ state: string }> = reflectApply(capturedQuery, capturedPermissions, [descriptor]);
            reflectApply(capturedThen, pending, [(status: { state: string }): void => callback(status.state), onError]);
        } catch {
            callback(null);
        }
    };
    const dateNow = realm.Date.now.bind(realm.Date);
    // Timers come from the script's own global, not from the page realm: on
    // Firefox the page's timers silently ignore callbacks created in the
    // content-script world. On Chromium both are the page's own globals,
    // captured before any page script runs.
    const capturedSetTimeout = globalThis.setTimeout;
    const capturedClearTimeout = globalThis.clearTimeout;
    const capturedQueueMicrotask = globalThis.queueMicrotask;

    /**
     * Calls a captured native method without going through the patchable
     * `Function.prototype.call`.
     *
     * @param method Captured method.
     * @param thisArg `this` for the call.
     * @param args Call arguments.
     *
     * @returns Result of the call.
     */
    const callOriginal = <T extends AnyFunction>(method: T, thisArg: object, args: unknown[]): ReturnType<T> => (
        reflectApply(method, thisArg, args)
    );

    /**
     * Schedules a callback with the captured `setTimeout`.
     *
     * @param callback Callback to run.
     * @param delayMs Delay in milliseconds.
     *
     * @returns Timer handle for {@link clearTimer}.
     */
    const setTimer = (callback: () => void, delayMs: number): unknown => {
        return reflectApply(capturedSetTimeout, globalThis, [callback, delayMs]);
    };

    /**
     * Cancels a timer with the captured `clearTimeout`.
     *
     * @param handle Handle returned by {@link setTimer}.
     */
    const clearTimer = (handle: unknown): void => {
        reflectApply(capturedClearTimeout, globalThis, [handle]);
    };

    /**
     * Schedules a callback as a microtask with the captured function.
     *
     * @param callback Callback to run.
     */
    const queueTask = (callback: () => void): void => {
        reflectApply(capturedQueueMicrotask, globalThis, [callback]);
    };

    /**
     * Creates an object in the page realm with own enumerable data
     * properties. Property descriptors are page-realm objects without a
     * prototype: on Firefox, page code cannot read content-script objects
     * (they would throw "Permission denied"), and a polluted
     * `Object.prototype` must not leak into the descriptors.
     *
     * @param prototype Prototype of the new object.
     * @param data Own enumerable data properties.
     *
     * @returns Page-realm object.
     */
    const createPageObject = (prototype: object, data: Record<string, unknown>): unknown => {
        const target: object = objectCreate(prototype);
        const keys = objectKeys(data);
        for (let i = 0; i < keys.length; i += 1) {
            const descriptor: Record<string, unknown> = objectCreate(null);
            descriptor.value = data[keys[i]];
            descriptor.enumerable = true;
            defineProperty(target, keys[i], descriptor);
        }
        return target;
    };

    /**
     * Watch states by native watch id, to stop spoofed emissions that are
     * still in flight when the page calls `clearWatch`. A prototype-less
     * object, because page scripts can patch `Map.prototype`.
     */
    const watchStates: Record<number, WatchState | undefined> = objectCreate(null);

    /**
     * Asks the extension whether to spoof and hands the decision to the
     * callback, failing open after a timeout.
     *
     * Deliberately callback-based: `await` and `.then` look up `then`,
     * `constructor` and `Symbol.species` on objects a page can patch, which
     * would let it feed `{ spoof: false }` into the decision.
     *
     * @param callback Receives the decision exactly once.
     */
    const requestSpoofDecision = (callback: (response: GeoSpoofingResponse) => void): void => {
        let settled = false;
        let timeoutHandle: unknown = null;
        const settle = (response: GeoSpoofingResponse): void => {
            if (!settled) {
                settled = true;
                clearTimer(timeoutHandle);
                callback(response);
            }
        };
        timeoutHandle = setTimer(() => settle(NO_SPOOF), TRANSPORT_TIMEOUT_MS);

        try {
            transport(settle);
        } catch {
            settle(NO_SPOOF);
        }
    };

    /**
     * Builds a position object that passes practical native-equivalence
     * checks: own enumerable data properties over the native prototypes,
     * so `instanceof` and JSON serialization behave like the real thing.
     *
     * @param decision Spoofed coordinates.
     *
     * @returns Position object for the page realm.
     */
    const buildPosition = (decision: GeoSpoofingCoordinates): unknown => {
        const timestamp = dateNow();

        // Built without spread or array helpers: the transpiled forms call
        // `Array.prototype.forEach` / `concat`, which a page can replace.
        const createCoordsData = (): Record<string, unknown> => ({
            latitude: decision.latitude,
            longitude: decision.longitude,
            accuracy: decision.accuracy,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
        });

        const coordsData = createCoordsData();
        coordsData.toJSON = exportFn((): unknown => createPageObject(objectPrototype, createCoordsData()));
        const coords = createPageObject(GeolocationCoordinates.prototype, coordsData);

        return createPageObject(GeolocationPosition.prototype, {
            coords,
            timestamp,
            toJSON: exportFn((): unknown => createPageObject(objectPrototype, {
                coords: createPageObject(objectPrototype, createCoordsData()),
                timestamp,
            })),
        });
    };

    /**
     * Runs the permission algorithm for one spoofed `getCurrentPosition`
     * call: let the original call trigger (or skip) the native prompt, then
     * replace the payload on success, pass denial through, and spoof when
     * the device cannot produce a fix while permission is granted.
     *
     * @param thisArg `this` of the original call.
     * @param decision Spoofed coordinates.
     * @param success Page success callback.
     * @param error Page error callback.
     * @param requestOptions Original options object.
     */
    const deliverSpoofed = (
        thisArg: object,
        decision: GeoSpoofingCoordinates,
        success: PageCallable,
        error: PageCallable | undefined,
        requestOptions: unknown,
    ): void => {
        readPermissionState((permissionState) => {
            // Fast path: already granted, so answer immediately without
            // powering the real location provider and without a prompt.
            if (permissionState === GEOLOCATION_PERMISSION_GRANTED) {
                const position = buildPosition(decision);
                queueTask(() => success(position));
                return;
            }

            callOriginal(originalGetCurrentPosition, thisArg, [
                exportFn((): void => {
                    success(buildPosition(decision));
                }),
                exportFn((nativeError: unknown): void => {
                    if (!hasErrorCode(nativeError)) {
                        return;
                    }
                    if (nativeError.code === PERMISSION_DENIED_CODE) {
                        error?.(nativeError);
                        return;
                    }
                    // POSITION_UNAVAILABLE / TIMEOUT: spoof only when the
                    // permission is verifiably granted and the device just
                    // cannot produce a fix; a pending prompt that timed out
                    // must not turn into a position.
                    readPermissionState((state) => {
                        if (state === GEOLOCATION_PERMISSION_GRANTED) {
                            success(buildPosition(decision));
                            return;
                        }
                        error?.(nativeError);
                    });
                }),
                requestOptions,
            ]);
        });
    };

    /**
     * Spoofing implementation of `getCurrentPosition`.
     *
     * @returns Always undefined; the native method returns nothing.
     */
    const handleGetCurrentPosition: MethodImplementation = (thisArg, args) => {
        // Index access: array destructuring uses the patchable
        // `Array.prototype[Symbol.iterator]`.
        const success = args[0];
        const error = args[1];
        const requestOptions = args[2];

        // Delegate argument validation to the original: it throws the
        // native TypeError for a non-callable success callback.
        if (!isPageCallable(success)) {
            callOriginal(originalGetCurrentPosition, thisArg, [success, error, requestOptions]);
            return undefined;
        }

        const onSuccess: PageCallable = success;
        const errorCallback = isPageCallable(error) ? error : undefined;

        requestSpoofDecision((decision) => {
            if (!decision.spoof) {
                callOriginal(originalGetCurrentPosition, thisArg, [onSuccess, errorCallback, requestOptions]);
                return;
            }
            deliverSpoofed(thisArg, decision, onSuccess, errorCallback, requestOptions);
        });

        return undefined;
    };

    /**
     * Spoofing implementation of `watchPosition`: registers the native
     * watcher (so the prompt and the watch id behave as before) and
     * converts every native update into a spoofed one.
     *
     * @returns Native watch id.
     */
    const handleWatchPosition: MethodImplementation = (thisArg, args) => {
        const success = args[0];
        const error = args[1];
        const requestOptions = args[2];

        if (!isPageCallable(success)) {
            return callOriginal(originalWatchPosition, thisArg, [success, error, requestOptions]);
        }

        const onSuccess: PageCallable = success;
        const errorCallback = isPageCallable(error) ? error : undefined;
        const watchState: WatchState = { cleared: false };

        /**
         * Delivers a spoofed update unless the watch was cleared.
         *
         * @param decision Spoof decision.
         */
        const emitSpoofed = (decision: GeoSpoofingCoordinates): void => {
            const position = buildPosition(decision);
            queueTask(() => {
                if (!watchState.cleared) {
                    onSuccess(position);
                }
            });
        };

        const nativeId = callOriginal(originalWatchPosition, thisArg, [
            exportFn((nativePosition: unknown): void => {
                requestSpoofDecision((decision) => {
                    if (watchState.cleared) {
                        return;
                    }
                    if (!decision.spoof) {
                        onSuccess(nativePosition);
                        return;
                    }
                    emitSpoofed(decision);
                });
            }),
            exportFn((nativeError: unknown): void => {
                if (!hasErrorCode(nativeError)) {
                    return;
                }
                if (nativeError.code === PERMISSION_DENIED_CODE) {
                    errorCallback?.(nativeError);
                    return;
                }
                requestSpoofDecision((decision) => {
                    readPermissionState((state) => {
                        if (watchState.cleared) {
                            return;
                        }
                        if (!decision.spoof || state !== GEOLOCATION_PERMISSION_GRANTED) {
                            errorCallback?.(nativeError);
                            return;
                        }
                        emitSpoofed(decision);
                    });
                });
            }),
            requestOptions,
        ]);

        watchStates[nativeId] = watchState;

        // The native watcher is registered regardless (it triggers the
        // prompt and yields the watch id). When permission is already
        // granted, the first spoofed update is emitted right away instead
        // of waiting for the first real fix.
        requestSpoofDecision((decision) => {
            if (!decision.spoof || watchState.cleared) {
                return;
            }
            readPermissionState((permissionState) => {
                if (permissionState === GEOLOCATION_PERMISSION_GRANTED && !watchState.cleared) {
                    emitSpoofed(decision);
                }
            });
        });

        return nativeId;
    };

    /**
     * Spoofing implementation of `clearWatch`: marks the watch stopped and
     * delegates to the original with the untouched argument, so the native
     * `long` conversion (e.g. `clearWatch('3')`) keeps working.
     *
     * @returns Always undefined; the native method returns nothing.
     */
    const handleClearWatch: MethodImplementation = (thisArg, args) => {
        const id = args[0];
        const watchId = toLongId(id);
        const watchState = watchId === null ? undefined : watchStates[watchId];
        if (watchId !== null && watchState) {
            watchState.cleared = true;
            delete watchStates[watchId];
        }
        callOriginal(originalClearWatch, thisArg, [id]);
        return undefined;
    };

    // Assignment goes through exportFn for Firefox Xray realms.
    proto.getCurrentPosition = exportFn(
        patchMethod(originalGetCurrentPosition, handleGetCurrentPosition),
    );
    proto.watchPosition = exportFn(
        patchMethod(originalWatchPosition, handleWatchPosition),
    );
    proto.clearWatch = exportFn(
        patchMethod(originalClearWatch, handleClearWatch),
    );
};
