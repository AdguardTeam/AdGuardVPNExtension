import {
    vi,
    describe,
    beforeAll,
    afterAll,
    beforeEach,
    it,
    expect,
} from 'vitest';

const { sendMessageMock, readyEvents } = vi.hoisted(() => {
    const events: Event[] = [];
    // The bridge starts only while the document is still loading.
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
    // Registered before the bridge module runs, so its READY event is seen.
    document.addEventListener('adguard-geo-ready', (event) => {
        events.push(event);
    });
    return {
        sendMessageMock: vi.fn(),
        readyEvents: events,
    };
});

// The shared sinon-chrome mock stays in place (the test setup relies on it);
// only `runtime.sendMessage` is routed to the test's mock.
// @ts-expect-error sinon-chrome stubs are not part of the `chrome` typings
global.chrome.runtime.sendMessage.callsFake(sendMessageMock);

/* eslint-disable import/first */
import {
    ACK_EVENT_NAME,
    HANDSHAKE_EVENT_NAME,
    READY_EVENT_NAME,
    REQUEST_EVENT_NAME,
    RESPONSE_EVENT_NAME,
} from '../../../src/content-scripts/geoSpoofing/core/events';
// eslint-disable-next-line import/no-unassigned-import
import '../../../src/content-scripts/geoSpoofing/chromiumBridge';
/* eslint-enable import/first */

/**
 * Time to advance between tests so the transport's reply cache expires, milliseconds.
 */
const CACHE_BYPASS_MS = 10_000;

const SPOOF_DECISION = {
    spoof: true, latitude: 1, longitude: 2, accuracy: 3,
};

/**
 * Channel node handed to the bridge, as the MAIN-world script does.
 */
const channel = document.createElement('div');

/**
 * Collects events of the given type dispatched on a target.
 *
 * @param target Event target to listen on.
 * @param type Event type.
 *
 * @returns Collected events.
 */
function collect(target: EventTarget, type: string): CustomEvent[] {
    const events: CustomEvent[] = [];
    target.addEventListener(type, (event) => {
        if (event instanceof CustomEvent) {
            events.push(event);
        }
    });
    return events;
}

/**
 * Dispatches a handshake offering the given node as the channel.
 *
 * @param node Channel node to offer.
 */
function sendHandshake(node: EventTarget): void {
    document.dispatchEvent(new MouseEvent(HANDSHAKE_EVENT_NAME, { relatedTarget: node }));
}

/**
 * Sends a request on the channel and waits for the bridge response.
 *
 * @param requestId Request id to send.
 *
 * @returns Parsed response message.
 */
async function sendRequest(requestId: number): Promise<{ requestId: number; response: unknown }> {
    const responses = collect(channel, RESPONSE_EVENT_NAME);
    const initialCount = responses.length;

    channel.dispatchEvent(new CustomEvent(REQUEST_EVENT_NAME, { detail: requestId }));

    await vi.waitFor(() => {
        expect(responses.length).toBe(initialCount + 1);
    });

    const { detail } = responses[responses.length - 1];
    expect(typeof detail).toBe('string');
    return JSON.parse(detail);
}

describe('chromiumBridge', () => {
    beforeAll(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    const acks = collect(channel, ACK_EVENT_NAME);

    beforeAll(() => {
        sendHandshake(channel);
    });

    beforeEach(() => {
        // Moves past the transport's short reply cache between tests.
        vi.setSystemTime(Date.now() + CACHE_BYPASS_MS);
        sendMessageMock.mockReset();
        Reflect.deleteProperty(navigator, 'permissions');
    });

    it('announces itself with a READY event on load', () => {
        expect(readyEvents).toHaveLength(1);
        expect(readyEvents[0].type).toBe(READY_EVENT_NAME);
    });

    it('acknowledges the first handshake on the channel', () => {
        expect(acks).toHaveLength(1);
    });

    it('ignores any later handshake', async () => {
        const forgedChannel = document.createElement('div');
        const forgedAcks = collect(forgedChannel, ACK_EVENT_NAME);
        const forgedResponses = collect(forgedChannel, RESPONSE_EVENT_NAME);
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        sendHandshake(forgedChannel);
        forgedChannel.dispatchEvent(new CustomEvent(REQUEST_EVENT_NAME, { detail: 1 }));
        await new Promise((resolve) => {
            setTimeout(resolve, 10);
        });

        expect(forgedAcks).toHaveLength(0);
        expect(forgedResponses).toHaveLength(0);
        expect(sendMessageMock).not.toHaveBeenCalled();
    });

    it('answers with the same request id and the background decision', async () => {
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        const message = await sendRequest(5);

        expect(sendMessageMock).toHaveBeenCalledWith({ type: 'get.geo.spoofing.position' });
        expect(message).toEqual({ requestId: 5, response: SPOOF_DECISION });
    });

    it('does not respond on the document', async () => {
        const documentResponses = collect(document, RESPONSE_EVENT_NAME);
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        await sendRequest(6);

        expect(documentResponses).toHaveLength(0);
    });

    it('ignores requests dispatched on the document', async () => {
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        document.dispatchEvent(new CustomEvent(REQUEST_EVENT_NAME, { detail: 1 }));
        await new Promise((resolve) => {
            setTimeout(resolve, 10);
        });

        expect(sendMessageMock).not.toHaveBeenCalled();
    });

    it('ignores requests without a numeric id', async () => {
        const responses = collect(channel, RESPONSE_EVENT_NAME);

        channel.dispatchEvent(new CustomEvent(REQUEST_EVENT_NAME, { detail: 'not-a-number' }));
        await new Promise((resolve) => {
            setTimeout(resolve, 10);
        });

        expect(responses).toHaveLength(0);
        expect(sendMessageMock).not.toHaveBeenCalled();
    });

    it('fails open when runtime.sendMessage rejects', async () => {
        sendMessageMock.mockRejectedValue(new Error('Extension context invalidated'));

        const message = await sendRequest(7);

        expect(message.response).toEqual({ spoof: false });
    });

    it('stays inert on an already loaded document', async () => {
        const lateChannel = document.createElement('div');
        const lateAcks = collect(lateChannel, ACK_EVENT_NAME);
        const readyCountBefore = readyEvents.length;
        Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
        vi.resetModules();

        await vi.importActual('../../../src/content-scripts/geoSpoofing/chromiumBridge');
        sendHandshake(lateChannel);

        expect(readyEvents).toHaveLength(readyCountBefore);
        expect(lateAcks).toHaveLength(0);
    });
});
