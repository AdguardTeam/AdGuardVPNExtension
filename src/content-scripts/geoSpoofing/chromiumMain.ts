import { type GeoSpoofingResponse, type GeoSpoofingTransport } from '../../common/geoSpoofing/types';

import { installGeolocationOverride } from './core/geolocationOverride';
import {
    ACK_EVENT_NAME,
    HANDSHAKE_EVENT_NAME,
    READY_EVENT_NAME,
    REQUEST_EVENT_NAME,
    RESPONSE_EVENT_NAME,
} from './core/events';

/**
 * Decision message the bridge dispatches on the channel node.
 */
type ChannelResponse = {
    requestId: number;
    response: GeoSpoofingResponse;
};

/**
 * Event listener on the private channel.
 */
type ChannelListener = (event: Event) => void;

// Captured before page scripts can replace them. Calls go through the
// captured `Reflect.apply`, so patching `Function.prototype.call` or the
// prototypes later does not affect this script.
const reflectApply = Reflect.apply;
const { addEventListener, dispatchEvent } = EventTarget.prototype;
const detailGetter = Object.getOwnPropertyDescriptor(CustomEvent.prototype, 'detail')?.get;
const parseJson = JSON.parse;
const CustomEventConstructor = CustomEvent;
const objectCreate = Object.create;
const objectAssign = Object.assign;
const MouseEventConstructor = MouseEvent;
const capturedSetTimeout = globalThis.setTimeout;

/**
 * How long a request resolver is kept waiting for the bridge response,
 * milliseconds. Longer than the core's own timeout, after which the
 * decision is no longer awaited.
 */
const PENDING_RESOLVER_TTL_MS = 10_000;

/**
 * `document.readyState` value while the document is being parsed.
 */
const LOADING_READY_STATE = 'loading';

/**
 * Detached node used as the private channel with the bridge. It is never
 * attached to the document, so its events do not reach page listeners.
 */
const channel = document.createElement('div');

/**
 * Whether the bridge accepted the channel; after that the handshake is
 * never repeated, so the page cannot obtain the channel node.
 */
let connected = false;

/**
 * Per-call request ids, correlated with the bridge's responses.
 */
let requestIdCounter = 0;

/**
 * Pending decision requests keyed by request id. A prototype-less object,
 * because page scripts can patch `Map.prototype`.
 */
const pendingResolvers: Record<number, (response: GeoSpoofingResponse) => void> = Object.create(null);

/**
 * Adds an event listener using the captured method.
 *
 * @param target Event target.
 * @param type Event type.
 * @param listener Listener to add.
 */
const listen = (target: EventTarget, type: string, listener: ChannelListener): void => {
    reflectApply(addEventListener, target, [type, listener]);
};

/**
 * Builds an event init dictionary without a prototype. The event
 * constructors read optional members (`bubbles`, `cancelable`, ...) through
 * the prototype chain, so a page that defines a throwing getter on
 * `Object.prototype` could otherwise make the constructor throw.
 *
 * @param members Members to set.
 *
 * @returns Prototype-less init dictionary.
 */
const createEventInit = (members: Record<string, unknown>): Record<string, unknown> => {
    const init: Record<string, unknown> = objectCreate(null);
    objectAssign(init, members);
    return init;
};

/**
 * Dispatches an event using the captured method.
 *
 * @param target Event target.
 * @param event Event to dispatch.
 */
const dispatch = (target: EventTarget, event: Event): void => {
    reflectApply(dispatchEvent, target, [event]);
};

/**
 * Reads `CustomEvent.detail` using the captured getter.
 *
 * @param event Event to read.
 *
 * @returns Event detail, or null when it cannot be read.
 */
const readDetail = (event: Event): unknown => {
    if (!detailGetter) {
        return null;
    }
    try {
        return reflectApply(detailGetter, event, []);
    } catch {
        return null;
    }
};

/**
 * Offers the channel node to the bridge.
 */
const sendHandshake = (): void => {
    dispatch(document, new MouseEventConstructor(HANDSHAKE_EVENT_NAME, createEventInit({ relatedTarget: channel })));
};

/**
 * Asks the bridge for a spoof decision. The core applies the timeout — a
 * lost request simply never answers and fails open there.
 *
 * @param callback Receives the decision from the extension.
 */
const transport: GeoSpoofingTransport = (callback) => {
    requestIdCounter += 1;
    const requestId = requestIdCounter;
    pendingResolvers[requestId] = callback;
    // The core fails open after its own timeout; drop the resolver then, so
    // requests the bridge never answers do not accumulate.
    reflectApply(capturedSetTimeout, globalThis, [(): void => {
        delete pendingResolvers[requestId];
    }, PENDING_RESOLVER_TTL_MS]);
    dispatch(channel, new CustomEventConstructor(REQUEST_EVENT_NAME, createEventInit({ detail: requestId })));
};

/**
 * Starts the override. Only runs while the document is still loading, i.e.
 * at `document_start` before any page script: on an already loaded page the
 * handshake could be observed by page scripts that are already running, so
 * such pages keep the native Geolocation API.
 */
const start = (): void => {
    if (document.readyState !== LOADING_READY_STATE) {
        return;
    }

    listen(channel, ACK_EVENT_NAME, (): void => {
        connected = true;
    });

    listen(document, READY_EVENT_NAME, (): void => {
        if (!connected) {
            sendHandshake();
        }
    });

    listen(channel, RESPONSE_EVENT_NAME, (event: Event): void => {
        const detail = readDetail(event);
        if (typeof detail !== 'string') {
            return;
        }

        let message: ChannelResponse | null;
        try {
            message = parseJson(detail);
        } catch {
            return;
        }

        if (!message || typeof message.requestId !== 'number') {
            return;
        }

        const resolve = pendingResolvers[message.requestId];
        if (resolve) {
            delete pendingResolvers[message.requestId];
            // A prototype-less copy: the decision must not inherit anything
            // the page defined on `Object.prototype`.
            resolve(objectAssign(objectCreate(null), message.response));
        }
    });

    sendHandshake();

    installGeolocationOverride(window, transport);
};

start();
