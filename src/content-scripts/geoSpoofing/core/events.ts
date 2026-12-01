/**
 * DOM event names of the private channel between the Chromium MAIN-world
 * script and the isolated-world bridge.
 *
 * Kept free of imports so both bundles can share it without pulling in
 * anything else.
 *
 * Protocol: the MAIN-world script creates a detached node and hands it to
 * the bridge in a one-time handshake on `document` at `document_start`,
 * before any page script runs. After the bridge acknowledges it, every
 * request and response is dispatched on that node, which the page never
 * gets a reference to, so it can neither observe nor forge decisions.
 */

/**
 * Dispatched on `document` by the MAIN-world script as a `MouseEvent` whose
 * `relatedTarget` is the private channel node — DOM nodes, unlike
 * `CustomEvent.detail` objects, are shared between worlds.
 */
export const HANDSHAKE_EVENT_NAME = 'adguard-geo-handshake';

/**
 * Dispatched on `document` by the bridge when it starts, so a MAIN-world
 * script that loaded first repeats the handshake.
 */
export const READY_EVENT_NAME = 'adguard-geo-ready';

/**
 * Dispatched on the channel node by the bridge once it accepted the node.
 */
export const ACK_EVENT_NAME = 'adguard-geo-ack';

/**
 * Dispatched on the channel node by the MAIN-world script to request a
 * decision; `detail` is the numeric request id.
 */
export const REQUEST_EVENT_NAME = 'adguard-geo-request';

/**
 * Dispatched on the channel node by the bridge with the decision; `detail`
 * is a JSON string of `{ requestId, response }`.
 */
export const RESPONSE_EVENT_NAME = 'adguard-geo-response';
