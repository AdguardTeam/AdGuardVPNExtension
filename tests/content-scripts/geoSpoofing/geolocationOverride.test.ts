import {
    describe,
    it,
    expect,
    vi,
} from 'vitest';

import {
    type GeolocationPermissionState,
    type GeoSpoofingResponse,
    type GeoSpoofingTransport,
} from '../../../src/common/geoSpoofing/types';
import {
    installGeolocationOverride,
    type PageRealm,
} from '../../../src/content-scripts/geoSpoofing/core/geolocationOverride';

/**
 * Native watch id returned by the fake implementation.
 */
const NATIVE_WATCH_ID = 7;

/**
 * Surface of the fake geolocation object.
 */
type FakeGeolocationSurface = {
    getCurrentPosition: (success: unknown, error?: unknown, options?: unknown) => void;
    watchPosition: (success: unknown, error?: unknown, options?: unknown) => number;
    clearWatch: (id: unknown) => void;
};

/**
 * Fake realm plus the hooks needed to drive the native callbacks.
 */
type FakeRealmHarness = {
    realm: PageRealm;
    geolocation: FakeGeolocationSurface;
    triggerNativeSuccess: (position: unknown) => void;
    triggerNativeError: (error: unknown) => void;
    getLastOptions: () => unknown;
    getNativeCallCount: () => number;
    getWatchCallCount: () => number;
    getClearedIds: () => number[];
};

/**
 * Builds a fake page realm with a Geolocation-like surface.
 *
 * @returns Fake realm and test hooks.
 */
function createFakeRealm(): FakeRealmHarness {
    let currentSuccess: ((position: unknown) => void) | null = null;
    let currentError: ((error: unknown) => void) | null = null;
    let lastOptions: unknown = null;
    let nativeCallCount = 0;
    let watchCallCount = 0;
    const clearedIds: number[] = [];

    /**
     * Stores the native callbacks so the test can trigger them.
     *
     * @param success Success callback passed by the core.
     * @param error Error callback passed by the core.
     * @param requestOptions Options passed by the page.
     */
    const storeCallbacks = (success: unknown, error?: unknown, requestOptions?: unknown): void => {
        currentSuccess = typeof success === 'function'
            ? (success as (position: unknown) => void)
            : null;
        currentError = typeof error === 'function'
            ? (error as (nativeError: unknown) => void)
            : null;
        lastOptions = requestOptions;
        nativeCallCount += 1;
    };

    const geolocation: FakeGeolocationSurface = {
        getCurrentPosition(success: unknown, error?: unknown, requestOptions?: unknown): void {
            storeCallbacks(success, error, requestOptions);
        },
        watchPosition(success: unknown, error?: unknown, requestOptions?: unknown): number {
            storeCallbacks(success, error, requestOptions);
            watchCallCount += 1;
            return NATIVE_WATCH_ID;
        },
        clearWatch(id: unknown): void {
            // Like the native method, which converts its argument to `long`.
            clearedIds.push(Number(id));
        },
    };

    const realm: PageRealm = {
        isSecureContext: true,
        Geolocation: { prototype: geolocation },
        GeolocationPosition: { prototype: {} },
        GeolocationCoordinates: { prototype: {} },
        navigator: {},
        Object,
        Date,
    };

    return {
        realm,
        geolocation,
        triggerNativeSuccess: (position: unknown) => currentSuccess?.(position),
        triggerNativeError: (error: unknown) => currentError?.(error),
        getLastOptions: () => lastOptions,
        getNativeCallCount: () => nativeCallCount,
        getWatchCallCount: () => watchCallCount,
        getClearedIds: () => clearedIds,
    };
}

/**
 * Enough microtask turns for the core's promise chain to settle.
 */
const MICROTASK_TURNS = 20;

/**
 * Fail-open timeout of the core, milliseconds; must match the source value
 * or be longer.
 */
const TRANSPORT_TIMEOUT_MS = 3000;

const REAL_POSITION = { coords: { latitude: 1, longitude: 2 }, timestamp: 1 };
const SPOOF_DECISION: GeoSpoofingResponse = {
    spoof: true,
    latitude: 52.5,
    longitude: 13.4,
    accuracy: 42,
};
const NO_SPOOF_DECISION: GeoSpoofingResponse = { spoof: false };

/**
 * Builds a transport that answers every request asynchronously.
 *
 * @param decision Decision to answer with.
 *
 * @returns Transport.
 */
function answerWith(decision: GeoSpoofingResponse): ReturnType<typeof vi.fn<GeoSpoofingTransport>> {
    return vi.fn<GeoSpoofingTransport>((callback) => {
        queueMicrotask(() => callback(decision));
    });
}

/**
 * Reads the delivered coordinates out of a spy call.
 *
 * @param successSpy Spy passed as the success callback.
 *
 * @returns Delivered position fields.
 */
function readPosition(successSpy: ReturnType<typeof vi.fn>): {
    latitude: number;
    longitude: number;
    accuracy: number;
} {
    const position = successSpy.mock.calls[0][0] as {
        coords: { latitude: number; longitude: number; accuracy: number };
    };
    return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
    };
}

describe('installGeolocationOverride', () => {
    it('does nothing for insecure contexts', () => {
        const harness = createFakeRealm();
        harness.realm.isSecureContext = false;
        const transport = vi.fn();
        const { getCurrentPosition, watchPosition, clearWatch } = harness.geolocation;

        installGeolocationOverride(harness.realm, transport);

        expect(harness.geolocation.getCurrentPosition).toBe(getCurrentPosition);
        expect(harness.geolocation.watchPosition).toBe(watchPosition);
        expect(harness.geolocation.clearWatch).toBe(clearWatch);
        expect(transport).not.toHaveBeenCalled();
    });

    it('passes through untouched when the decision is not to spoof', async () => {
        const harness = createFakeRealm();
        const transport = answerWith(NO_SPOOF_DECISION);
        installGeolocationOverride(harness.realm, transport);

        const successSpy = vi.fn();
        const errorSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            errorSpy,
            { timeout: 100 },
        );

        await vi.waitFor(() => {
            expect(harness.getLastOptions()).toEqual({ timeout: 100 });
        });
        harness.triggerNativeSuccess(REAL_POSITION);

        expect(successSpy).toHaveBeenCalledWith(REAL_POSITION);
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('delivers spoofed coordinates on native success', async () => {
        const harness = createFakeRealm();
        const transport = answerWith(SPOOF_DECISION);
        installGeolocationOverride(harness.realm, transport);

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            vi.fn(),
            undefined,
        );

        await vi.waitFor(() => {
            expect(harness.getNativeCallCount()).toBeGreaterThan(0);
            expect(transport).toHaveBeenCalledTimes(1);
        });
        harness.triggerNativeSuccess(REAL_POSITION);

        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledTimes(1);
        });
        expect(readPosition(successSpy)).toEqual({
            latitude: 52.5,
            longitude: 13.4,
            accuracy: 42,
        });
    });

    it('delivers a JSON-serializable position with a working toJSON', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION));

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            undefined,
            undefined,
        );

        await vi.waitFor(() => {
            expect(harness.getNativeCallCount()).toBeGreaterThan(0);
        });
        harness.triggerNativeSuccess(REAL_POSITION);

        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledTimes(1);
        });

        const position = successSpy.mock.calls[0][0];
        expect(JSON.stringify(position)).toContain('52.5');
        expect(JSON.stringify(position)).toContain('13.4');
    });

    it('passes PERMISSION_DENIED through unchanged', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION));

        const successSpy = vi.fn();
        const errorSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            errorSpy,
            undefined,
        );

        await vi.waitFor(() => {
            expect(harness.getNativeCallCount()).toBeGreaterThan(0);
        });

        const nativeError = { code: 1 };
        harness.triggerNativeError(nativeError);

        await vi.waitFor(() => {
            expect(errorSpy).toHaveBeenCalledWith(nativeError);
        });
        expect(successSpy).not.toHaveBeenCalled();
    });

    it('spoofs on POSITION_UNAVAILABLE when permission is granted', async () => {
        const harness = createFakeRealm();
        // The state flips to granted only after the initial query, so the
        // call goes through the native path and hits the error branch.
        const queryPermissionState = vi.fn<() => Promise<GeolocationPermissionState | null>>()
            .mockResolvedValueOnce('prompt')
            .mockResolvedValue('granted');
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), { queryPermissionState });

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            vi.fn(),
            undefined,
        );

        await vi.waitFor(() => {
            expect(harness.getNativeCallCount()).toBeGreaterThan(0);
        });
        harness.triggerNativeError({ code: 2 });

        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledTimes(1);
        });
        expect(readPosition(successSpy).latitude).toBe(52.5);
    });

    it('forwards a TIMEOUT error when the permission is still pending', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'prompt',
        });

        const successSpy = vi.fn();
        const errorSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            errorSpy,
            { timeout: 1 },
        );

        await vi.waitFor(() => {
            expect(harness.getNativeCallCount()).toBeGreaterThan(0);
        });
        const nativeError = { code: 3 };
        harness.triggerNativeError(nativeError);

        await vi.waitFor(() => {
            expect(errorSpy).toHaveBeenCalledWith(nativeError);
        });
        expect(successSpy).not.toHaveBeenCalled();
    });

    it('forwards watchPosition errors when the permission is not granted', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'prompt',
        });

        const successSpy = vi.fn();
        const errorSpy = vi.fn();
        harness.realm.Geolocation.prototype.watchPosition.call(
            harness.geolocation,
            successSpy,
            errorSpy,
            { timeout: 1 },
        );

        const nativeError = { code: 3 };
        harness.triggerNativeError(nativeError);

        await vi.waitFor(() => {
            expect(errorSpy).toHaveBeenCalledWith(nativeError);
        });
        expect(successSpy).not.toHaveBeenCalled();
    });

    it('spoofs watchPosition errors when the permission is granted', async () => {
        const harness = createFakeRealm();
        // Starts as `prompt`, so the immediate emission stays silent and only
        // the error branch can produce the spoofed update.
        let state: GeolocationPermissionState = 'prompt';
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => state,
        });

        const successSpy = vi.fn();
        const errorSpy = vi.fn();
        harness.realm.Geolocation.prototype.watchPosition.call(
            harness.geolocation,
            successSpy,
            errorSpy,
            undefined,
        );
        await new Promise((resolve) => {
            setTimeout(resolve, 10);
        });
        expect(successSpy).not.toHaveBeenCalled();

        state = 'granted';
        harness.triggerNativeError({ code: 2 });

        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledTimes(1);
        });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('ignores a page that replaces navigator.permissions after installation', async () => {
        const harness = createFakeRealm();
        const query = vi.fn(async () => ({ state: 'prompt' }));
        Object.defineProperty(harness.realm, 'navigator', {
            value: { permissions: { query } },
            configurable: true,
        });
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION));
        Object.defineProperty(harness.realm, 'navigator', {
            value: { permissions: { query: async () => ({ state: 'granted' }) } },
            configurable: true,
        });

        const successSpy = vi.fn();
        const errorSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            errorSpy,
            undefined,
        );

        await vi.waitFor(() => {
            expect(harness.getNativeCallCount()).toBeGreaterThan(0);
        });
        const nativeError = { code: 3 };
        harness.triggerNativeError(nativeError);

        await vi.waitFor(() => {
            expect(errorSpy).toHaveBeenCalledWith(nativeError);
        });
        expect(successSpy).not.toHaveBeenCalled();
    });

    it('fails open when the transport throws', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, vi.fn(() => { throw new Error('dead bridge'); }));

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            undefined,
            undefined,
        );

        await vi.waitFor(() => {
            expect(harness.getNativeCallCount()).toBeGreaterThan(0);
        });
        harness.triggerNativeSuccess(REAL_POSITION);

        expect(successSpy).toHaveBeenCalledWith(REAL_POSITION);
    });

    it('fails open after the transport timeout', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        try {
            const harness = createFakeRealm();
            installGeolocationOverride(harness.realm, vi.fn());

            const successSpy = vi.fn();
            harness.realm.Geolocation.prototype.getCurrentPosition.call(
                harness.geolocation,
                successSpy,
                undefined,
                undefined,
            );
            expect(harness.getNativeCallCount()).toBe(0);

            await vi.advanceTimersByTimeAsync(TRANSPORT_TIMEOUT_MS);

            expect(harness.getNativeCallCount()).toBe(1);
            harness.triggerNativeSuccess(REAL_POSITION);
            expect(successSpy).toHaveBeenCalledWith(REAL_POSITION);
        } finally {
            vi.useRealTimers();
        }
    });

    it('spoofs immediately when permission is already granted', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'granted',
        });

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.getCurrentPosition.call(
            harness.geolocation,
            successSpy,
            undefined,
            undefined,
        );

        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledTimes(1);
        });
        expect(readPosition(successSpy).longitude).toBe(13.4);
        // The real location provider must not be started in this path.
        expect(harness.getLastOptions()).toBeNull();
    });

    it('watchPosition returns the native watch id', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'prompt',
        });

        const id = harness.realm.Geolocation.prototype.watchPosition.call(
            harness.geolocation,
            vi.fn(),
            vi.fn(),
            undefined,
        );

        expect(id).toBe(NATIVE_WATCH_ID);
        expect(harness.getWatchCallCount()).toBe(1);
    });

    it('watchPosition emits spoofed positions for every native update', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'prompt',
        });

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.watchPosition.call(
            harness.geolocation,
            successSpy,
            vi.fn(),
            undefined,
        );

        harness.triggerNativeSuccess(REAL_POSITION);
        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledTimes(1);
        });

        harness.triggerNativeSuccess(REAL_POSITION);
        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledTimes(2);
        });
        expect(readPosition(successSpy).latitude).toBe(52.5);
    });

    it('watchPosition passes real positions through when not spoofing', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(NO_SPOOF_DECISION), {
            queryPermissionState: async () => 'prompt',
        });

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.watchPosition.call(
            harness.geolocation,
            successSpy,
            vi.fn(),
            undefined,
        );

        harness.triggerNativeSuccess(REAL_POSITION);

        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledWith(REAL_POSITION);
        });
    });

    it('clearWatch stops later spoofed emissions', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'prompt',
        });

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.watchPosition.call(
            harness.geolocation,
            successSpy,
            vi.fn(),
            undefined,
        );

        harness.realm.Geolocation.prototype.clearWatch.call(harness.geolocation, NATIVE_WATCH_ID);
        expect(harness.getClearedIds()).toEqual([NATIVE_WATCH_ID]);

        harness.triggerNativeSuccess(REAL_POSITION);
        await Promise.resolve();
        await Promise.resolve();

        expect(successSpy).not.toHaveBeenCalled();
    });

    it('clearWatch converts its argument like the native method does', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'prompt',
        });

        const successSpy = vi.fn();
        harness.realm.Geolocation.prototype.watchPosition.call(
            harness.geolocation,
            successSpy,
            vi.fn(),
            undefined,
        );

        harness.realm.Geolocation.prototype.clearWatch.call(harness.geolocation, `${NATIVE_WATCH_ID}`);
        // The original receives the value untouched.
        expect(harness.getClearedIds()).toEqual([NATIVE_WATCH_ID]);

        harness.triggerNativeSuccess(REAL_POSITION);
        await new Promise((resolve) => {
            setTimeout(resolve, 10);
        });

        expect(successSpy).not.toHaveBeenCalled();
    });

    it('clearWatch hands values it cannot map to a watch to the original untouched', () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(NO_SPOOF_DECISION));
        const { clearWatch } = harness.realm.Geolocation.prototype;
        const objectId = { valueOf: (): number => NATIVE_WATCH_ID };

        clearWatch.call(harness.geolocation, undefined);
        clearWatch.call(harness.geolocation, objectId);

        // The fake converts with `Number`, like the native `long` conversion.
        expect(harness.getClearedIds()).toEqual([Number.NaN, NATIVE_WATCH_ID]);
    });

    it('keeps spoofing when the page patches Function.prototype.call and setTimeout', async () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'granted',
        });
        const callSpy = vi.spyOn(Function.prototype, 'call').mockImplementation(() => {
            throw new Error('call is hostile');
        });
        const timerSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(() => {
            throw new Error('setTimeout is hostile');
        });

        const successSpy = vi.fn();
        const { getCurrentPosition } = harness.realm.Geolocation.prototype;
        try {
            Reflect.apply(getCurrentPosition, harness.geolocation, [successSpy, vi.fn(), undefined]);
            // Only microtasks are needed: the hostile `call` must not be
            // active while the test framework runs its own timers.
            for (let i = 0; i < MICROTASK_TURNS; i += 1) {
                // eslint-disable-next-line no-await-in-loop
                await Promise.resolve();
            }
        } finally {
            callSpy.mockRestore();
            timerSpy.mockRestore();
        }

        expect(successSpy).toHaveBeenCalledTimes(1);
        expect(readPosition(successSpy).latitude).toBe(SPOOF_DECISION.spoof && SPOOF_DECISION.latitude);
    });

    /* eslint-disable no-extend-native */
    it('keeps spoofing while the page breaks Promise internals', () => {
        const originalThen = Promise.prototype.then;
        const originalConstructor = Object.getOwnPropertyDescriptor(Promise.prototype, 'constructor');
        const harness = createFakeRealm();
        // Answers synchronously: awaiting is impossible while Promise is broken.
        installGeolocationOverride(harness.realm, vi.fn<GeoSpoofingTransport>((callback) => callback(SPOOF_DECISION)));
        const successSpy = vi.fn();
        const { getCurrentPosition } = harness.realm.Geolocation.prototype;

        // A hostile page: every `then` reports "do not spoof" and the
        // species lookup throws.
        Object.defineProperty(Promise.prototype, 'then', {
            configurable: true,
            writable: true,
            value: function hostileThen(this: Promise<unknown>, onFulfilled?: unknown): Promise<unknown> {
                if (typeof onFulfilled === 'function') {
                    onFulfilled({ spoof: false });
                }
                return this;
            },
        });
        Object.defineProperty(Promise.prototype, 'constructor', {
            configurable: true,
            get(): never {
                throw new Error('hostile constructor');
            },
        });
        try {
            Reflect.apply(getCurrentPosition, harness.geolocation, [successSpy, vi.fn(), undefined]);
            // The permission API is unavailable, so the core asks the native
            // provider first; its answer must be replaced.
            harness.triggerNativeSuccess(REAL_POSITION);
        } finally {
            Object.defineProperty(Promise.prototype, 'then', { configurable: true, writable: true, value: originalThen });
            if (originalConstructor) {
                Object.defineProperty(Promise.prototype, 'constructor', originalConstructor);
            }
        }

        expect(successSpy).toHaveBeenCalledTimes(1);
        expect(readPosition(successSpy).latitude).toBe(SPOOF_DECISION.spoof && SPOOF_DECISION.latitude);
    });

    it('builds positions without Array.prototype helpers a page can replace', () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, vi.fn<GeoSpoofingTransport>((callback) => callback(SPOOF_DECISION)));
        const successSpy = vi.fn();
        const { getCurrentPosition } = harness.realm.Geolocation.prototype;
        const hostile = (): never => {
            throw new Error('hostile array helper');
        };
        const originalForEach = Array.prototype.forEach;
        const originalConcat = Array.prototype.concat;
        const originalFilter = Array.prototype.filter;
        // Plain loops and assignments: the helpers are unusable while patched.
        Array.prototype.forEach = hostile;
        Array.prototype.concat = hostile;
        Array.prototype.filter = hostile;
        try {
            Reflect.apply(getCurrentPosition, harness.geolocation, [successSpy, vi.fn(), undefined]);
            harness.triggerNativeSuccess(REAL_POSITION);
        } finally {
            Array.prototype.forEach = originalForEach;
            Array.prototype.concat = originalConcat;
            Array.prototype.filter = originalFilter;
        }

        expect(successSpy).toHaveBeenCalledTimes(1);
        expect(readPosition(successSpy).latitude).toBe(SPOOF_DECISION.spoof && SPOOF_DECISION.latitude);
    });

    /* eslint-enable no-extend-native */

    it('keeps toString of patched methods native', () => {
        const harness = createFakeRealm();
        installGeolocationOverride(harness.realm, answerWith(NO_SPOOF_DECISION));

        const source = harness.realm.Geolocation.prototype.getCurrentPosition.toString();

        expect(source).toContain('native code');
    });

    it('works with a saved reference to the geolocation object', async () => {
        const harness = createFakeRealm();
        const savedGeolocation = harness.geolocation;
        installGeolocationOverride(harness.realm, answerWith(SPOOF_DECISION), {
            queryPermissionState: async () => 'granted',
        });

        const successSpy = vi.fn();
        savedGeolocation.getCurrentPosition(successSpy, undefined, undefined);

        await vi.waitFor(() => {
            expect(successSpy).toHaveBeenCalledTimes(1);
        });
        expect(readPosition(successSpy).latitude).toBe(SPOOF_DECISION.spoof && SPOOF_DECISION.latitude);
    });
});
