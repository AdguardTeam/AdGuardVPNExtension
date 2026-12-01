import { createBackgroundTransport } from './core/backgroundTransport';
import {
    ACK_EVENT_NAME,
    HANDSHAKE_EVENT_NAME,
    READY_EVENT_NAME,
    REQUEST_EVENT_NAME,
    RESPONSE_EVENT_NAME,
} from './core/events';

/**
 * Asks the background for a decision with the native promise-based
 * `chrome.runtime.sendMessage`, which keeps the polyfill out of this bundle.
 */
const requestSpoofDecisionFromBackground = createBackgroundTransport((message) => chrome.runtime.sendMessage(message));

/**
 * `document.readyState` value while the document is being parsed.
 */
const LOADING_READY_STATE = 'loading';

/**
 * Private channel node received from the MAIN-world script. Only the first
 * handshake is accepted; it happens at `document_start`, before any page
 * script can run, so the page never holds a reference to this node.
 */
let channel: EventTarget | null = null;

/**
 * Answers one decision request from the MAIN-world script.
 *
 * @param event Request event dispatched on the channel node.
 */
const handleRequest = async (event: Event): Promise<void> => {
    if (!(event instanceof CustomEvent)) {
        return;
    }

    // Malformed requests are ignored; the core fails open on its timeout.
    const requestId: unknown = event.detail;
    if (typeof requestId !== 'number') {
        return;
    }

    const response = await requestSpoofDecisionFromBackground();

    // A string crosses the world boundary as is, unlike object details.
    channel?.dispatchEvent(new CustomEvent(RESPONSE_EVENT_NAME, {
        detail: JSON.stringify({ requestId, response }),
    }));
};

/**
 * Accepts the first handshake and stops listening for more.
 *
 * @param event Handshake event dispatched on the document.
 */
const handleHandshake = (event: Event): void => {
    if (channel || !(event instanceof MouseEvent) || !(event.relatedTarget instanceof EventTarget)) {
        return;
    }

    channel = event.relatedTarget;
    document.removeEventListener(HANDSHAKE_EVENT_NAME, handleHandshake);
    channel.addEventListener(REQUEST_EVENT_NAME, handleRequest);
    channel.dispatchEvent(new CustomEvent(ACK_EVENT_NAME));
};

// Only at `document_start`, like the MAIN-world script: on an already loaded
// page the handshake could be observed or forged by running page scripts.
if (document.readyState === LOADING_READY_STATE) {
    document.addEventListener(HANDSHAKE_EVENT_NAME, handleHandshake);

    // Covers the MAIN-world script having run first: it repeats the handshake.
    document.dispatchEvent(new CustomEvent(READY_EVENT_NAME));
}
