import {
    vi,
    describe,
    it,
    expect,
} from 'vitest';

const { installMock, handshakes } = vi.hoisted(() => {
    const events: MouseEvent[] = [];
    // The script only starts while the document is loading, as at document_start.
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
    // Registered before the MAIN-world module runs, like the bridge would be.
    document.addEventListener('adguard-geo-handshake', (event) => {
        if (event instanceof MouseEvent) {
            events.push(event);
        }
    });
    return {
        installMock: vi.fn(),
        handshakes: events,
    };
});

vi.mock('../../../src/content-scripts/geoSpoofing/core/geolocationOverride', () => ({
    installGeolocationOverride: installMock,
}));

/* eslint-disable import/first */
import { type GeoSpoofingResponse, type GeoSpoofingTransport } from '../../../src/common/geoSpoofing/types';
import {
    ACK_EVENT_NAME,
    READY_EVENT_NAME,
    REQUEST_EVENT_NAME,
    RESPONSE_EVENT_NAME,
} from '../../../src/content-scripts/geoSpoofing/core/events';
// eslint-disable-next-line import/no-unassigned-import
import '../../../src/content-scripts/geoSpoofing/chromiumMain';
/* eslint-enable import/first */

const SPOOF_DECISION: GeoSpoofingResponse = {
    spoof: true, latitude: 1, longitude: 2, accuracy: 3,
};

/**
 * Returns the channel node offered in the first handshake.
 *
 * @returns Channel node.
 */
function getChannel(): EventTarget {
    const channel = handshakes[0]?.relatedTarget;
    if (!channel) {
        throw new Error('No handshake was sent');
    }
    return channel;
}

/**
 * Returns the transport passed to the core.
 *
 * @returns Callback-based transport.
 */
function getTransport(): GeoSpoofingTransport {
    return installMock.mock.calls[0][1];
}

/**
 * Sends one request through the transport.
 *
 * @returns Promise of the decision the transport hands to its callback.
 */
function request(): Promise<GeoSpoofingResponse> {
    return new Promise((resolve) => {
        getTransport()(resolve);
    });
}

/**
 * Answers the next request on the channel the way the bridge does.
 *
 * @param channel Channel node.
 * @param response Decision to answer with.
 */
function answerNextRequest(channel: EventTarget, response: GeoSpoofingResponse): void {
    const listener = (event: Event): void => {
        channel.removeEventListener(REQUEST_EVENT_NAME, listener);
        if (!(event instanceof CustomEvent)) {
            return;
        }
        channel.dispatchEvent(new CustomEvent(RESPONSE_EVENT_NAME, {
            detail: JSON.stringify({ requestId: event.detail, response }),
        }));
    };
    channel.addEventListener(REQUEST_EVENT_NAME, listener);
}

/**
 * Checks whether a promise settles within a short delay.
 *
 * @param promise Promise to check.
 *
 * @returns True when the promise settled.
 */
async function settlesQuickly(promise: Promise<unknown>): Promise<boolean> {
    let settled = false;
    promise.then(() => {
        settled = true;
    });
    await new Promise((resolve) => {
        setTimeout(resolve, 10);
    });
    return settled;
}

describe('chromiumMain', () => {
    it('offers a detached channel node in the handshake', () => {
        expect(handshakes).toHaveLength(1);
        const channel = getChannel();
        expect(channel).toBeInstanceOf(HTMLElement);
        expect(document.contains(channel instanceof Node ? channel : null)).toBe(false);
    });

    it('installs the override into the page window', () => {
        expect(installMock).toHaveBeenCalledTimes(1);
        expect(installMock.mock.calls[0][0]).toBe(window);
    });

    it('repeats the handshake on READY while not connected', () => {
        document.dispatchEvent(new CustomEvent(READY_EVENT_NAME));

        expect(handshakes).toHaveLength(2);
        expect(handshakes[1].relatedTarget).toBe(getChannel());
    });

    it('never repeats the handshake after the bridge acknowledged it', () => {
        getChannel().dispatchEvent(new CustomEvent(ACK_EVENT_NAME));
        const count = handshakes.length;

        document.dispatchEvent(new CustomEvent(READY_EVENT_NAME));

        expect(handshakes).toHaveLength(count);
    });

    it('sends numeric request ids and resolves with the bridge response', async () => {
        const channel = getChannel();
        const requestIds: unknown[] = [];
        channel.addEventListener(REQUEST_EVENT_NAME, (event) => {
            if (event instanceof CustomEvent) {
                requestIds.push(event.detail);
            }
        });
        answerNextRequest(channel, SPOOF_DECISION);

        const response = await request();

        expect(response).toEqual(SPOOF_DECISION);
        expect(requestIds).toHaveLength(1);
        expect(typeof requestIds[0]).toBe('number');
    });

    it('hands over a decision that ignores a `then` defined on Object.prototype', async () => {
        const channel = getChannel();
        answerNextRequest(channel, SPOOF_DECISION);
        let handed: GeoSpoofingResponse | null = null;
        // A page forging "do not spoof" through a thenable on Object.prototype.
        // eslint-disable-next-line no-extend-native
        Object.defineProperty(Object.prototype, 'then', {
            configurable: true,
            value: (): void => {
                handed = { spoof: false };
            },
        });

        try {
            getTransport()((response) => {
                handed = response;
            });
        } finally {
            Reflect.deleteProperty(Object.prototype, 'then');
        }

        expect(handed).toEqual(SPOOF_DECISION);
        expect(Object.getPrototypeOf(handed)).toBeNull();
    });

    it('still sends the request when Object.prototype has throwing event-init getters', () => {
        const channel = getChannel();
        const requests: unknown[] = [];
        channel.addEventListener(REQUEST_EVENT_NAME, (event) => {
            requests.push(event instanceof CustomEvent ? event.detail : null);
        });
        const names = ['bubbles', 'cancelable', 'composed'];
        names.forEach((name) => {
            // eslint-disable-next-line no-extend-native
            Object.defineProperty(Object.prototype, name, {
                configurable: true,
                get(): never {
                    throw new Error('hostile');
                },
                // jsdom's own init conversion assigns to a plain object.
                set(): void {},
            });
        });

        try {
            expect(() => getTransport()(() => {})).not.toThrow();
        } finally {
            names.forEach((name) => Reflect.deleteProperty(Object.prototype, name));
        }

        expect(requests).toHaveLength(1);
        expect(typeof requests[0]).toBe('number');
    });

    it('builds the handshake event from a prototype-less init dictionary', async () => {
        const handshakeCount = handshakes.length;
        const inits: unknown[] = [];
        const OriginalMouseEvent = globalThis.MouseEvent;

        // jsdom reads the init members through the prototype chain while
        // dispatching, like the real constructor does, so the init dictionary
        // is checked at construction instead of by poisoning Object.prototype.
        class RecordingMouseEvent extends Event {
            constructor(type: string, init?: unknown) {
                super(type);
                inits.push(init);
            }
        }
        Object.defineProperty(globalThis, 'MouseEvent', {
            configurable: true,
            writable: true,
            value: RecordingMouseEvent,
        });

        try {
            // A fresh module instance sends the handshake at `document_start`.
            vi.resetModules();
            await vi.importActual('../../../src/content-scripts/geoSpoofing/chromiumMain');
        } finally {
            Object.defineProperty(globalThis, 'MouseEvent', {
                configurable: true,
                writable: true,
                value: OriginalMouseEvent,
            });
        }

        expect(inits).toHaveLength(1);
        expect(Object.getPrototypeOf(inits[0])).toBeNull();
        expect(handshakes).toHaveLength(handshakeCount + 1);
    });

    it('ignores responses forged on the document', async () => {
        const channel = getChannel();
        let requestId: unknown = null;
        const listener = (event: Event): void => {
            if (event instanceof CustomEvent) {
                requestId = event.detail;
            }
        };
        channel.addEventListener(REQUEST_EVENT_NAME, listener);

        const pending = request();
        channel.removeEventListener(REQUEST_EVENT_NAME, listener);

        document.dispatchEvent(new CustomEvent(RESPONSE_EVENT_NAME, {
            detail: JSON.stringify({ requestId, response: { spoof: false } }),
        }));

        expect(await settlesQuickly(pending)).toBe(false);

        channel.dispatchEvent(new CustomEvent(RESPONSE_EVENT_NAME, {
            detail: JSON.stringify({ requestId, response: SPOOF_DECISION }),
        }));

        expect(await pending).toEqual(SPOOF_DECISION);
    });

    it('ignores malformed responses on the channel', async () => {
        const channel = getChannel();
        const pending = request();

        channel.dispatchEvent(new CustomEvent(RESPONSE_EVENT_NAME, { detail: 'not json' }));
        channel.dispatchEvent(new CustomEvent(RESPONSE_EVENT_NAME, { detail: 'null' }));
        channel.dispatchEvent(new CustomEvent(RESPONSE_EVENT_NAME, { detail: { requestId: 1 } }));

        expect(await settlesQuickly(pending)).toBe(false);
    });

    it('does nothing when injected into an already loaded document', async () => {
        const handshakeCount = handshakes.length;
        const installCount = installMock.mock.calls.length;
        Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });

        try {
            vi.resetModules();
            await vi.importActual('../../../src/content-scripts/geoSpoofing/chromiumMain');
        } finally {
            Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
        }

        expect(handshakes).toHaveLength(handshakeCount);
        expect(installMock.mock.calls).toHaveLength(installCount);
    });
});
