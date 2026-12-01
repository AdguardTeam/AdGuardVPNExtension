import {
    GEOLOCATION_PERMISSION_DENIED,
    GET_GEO_SPOOFING_POSITION_MESSAGE_TYPE,
    NO_SPOOF,
    type GeoSpoofingResponse,
} from '../../../common/geoSpoofing/types';

import { queryGeolocationPermission } from './permissionState';

/**
 * How long a background reply is reused for later requests, milliseconds.
 * Pages that call `watchPosition` or `getCurrentPosition` in a tight loop
 * would otherwise wake the service worker for every update.
 */
const REPLY_CACHE_TTL_MS = 1000;

/**
 * Sends a message to the background and resolves with its reply. The
 * promise may resolve with `undefined` when the background did not reply.
 */
export type SendMessage = (message: { type: string }) => Promise<GeoSpoofingResponse | undefined>;

/**
 * Creates a transport that asks the background for a spoof decision from
 * an isolated world.
 *
 * Never hands coordinates to a frame whose geolocation permission is
 * denied. A pending prompt still gets the decision, because the core calls
 * the original method first, so the native prompt (and a possible denial)
 * stands between the page and the coordinates.
 *
 * Concurrent requests share one message, and a successful reply is reused
 * for a short time, so a burst of calls sends at most one message per
 * interval.
 *
 * @param sendMessage Sends a message to the background; the platform's
 * `runtime.sendMessage` (the content-script bundles must not carry the
 * `webextension-polyfill`, which is most of their size).
 *
 * @returns Function resolving to the spoof decision; fails open to no
 * spoofing on any error, e.g. when the extension context was invalidated
 * after an update.
 */
export const createBackgroundTransport = (sendMessage: SendMessage): () => Promise<GeoSpoofingResponse> => {
    let inFlight: Promise<GeoSpoofingResponse> | null = null;
    let cachedReply: GeoSpoofingResponse | null = null;
    let cachedAtMs = 0;

    const askBackground = async (): Promise<GeoSpoofingResponse> => {
        if (cachedReply && Date.now() - cachedAtMs < REPLY_CACHE_TTL_MS) {
            return cachedReply;
        }
        if (inFlight) {
            return inFlight;
        }

        inFlight = (async (): Promise<GeoSpoofingResponse> => {
            try {
                // The port can close without a reply; that resolves undefined.
                const reply = await sendMessage({ type: GET_GEO_SPOOFING_POSITION_MESSAGE_TYPE });
                if (!reply) {
                    return NO_SPOOF;
                }
                cachedReply = reply;
                cachedAtMs = Date.now();
                return reply;
            } catch {
                return NO_SPOOF;
            } finally {
                inFlight = null;
            }
        })();
        return inFlight;
    };

    return async (): Promise<GeoSpoofingResponse> => {
        const permissionState = await queryGeolocationPermission(navigator.permissions);
        if (permissionState === GEOLOCATION_PERMISSION_DENIED) {
            return NO_SPOOF;
        }
        return askBackground();
    };
};
