/**
 * Message type used by content scripts to request a spoof decision.
 *
 * Lives in this dependency-free module so content-script entries can use it
 * without pulling `common/constants` into their (size-critical) bundles.
 */
export const GET_GEO_SPOOFING_POSITION_MESSAGE_TYPE = 'get.geo.spoofing.position';

/**
 * Permissions API name of the geolocation permission.
 */
export const GEOLOCATION_PERMISSION_NAME = 'geolocation';

/**
 * States of the geolocation permission, as reported by the Permissions API.
 */
export const GEOLOCATION_PERMISSION_GRANTED = 'granted';
export const GEOLOCATION_PERMISSION_DENIED = 'denied';
export const GEOLOCATION_PERMISSION_PROMPT = 'prompt';

/**
 * Geolocation permission state.
 */
export type GeolocationPermissionState = typeof GEOLOCATION_PERMISSION_GRANTED
| typeof GEOLOCATION_PERMISSION_DENIED
| typeof GEOLOCATION_PERMISSION_PROMPT;

/**
 * Coordinates returned to the page when spoofing is active.
 */
export type GeoSpoofingCoordinates = {
    latitude: number;
    longitude: number;
    accuracy: number;
};

/**
 * Response for a geolocation spoof decision request.
 */
export type GeoSpoofingResponse = {
    spoof: false;
} | ({
    spoof: true;
} & GeoSpoofingCoordinates);

/**
 * Decision that leaves the page's geolocation untouched.
 */
export const NO_SPOOF: GeoSpoofingResponse = { spoof: false };

/**
 * Transport that asks the extension whether to spoof the current call and
 * passes the decision to the callback.
 *
 * Callback-based on purpose: in the page's own JS world a Promise (its
 * `then`, `constructor` and species lookups) can be tampered with by page
 * scripts, which could turn the decision into "do not spoof".
 */
export type GeoSpoofingTransport = (callback: (response: GeoSpoofingResponse) => void) => void;
