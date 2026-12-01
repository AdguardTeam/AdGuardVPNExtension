import * as v from 'valibot';

/**
 * Valibot schema for the geo-spoofing session state: the stable offset for
 * the currently connected location.
 */
export const geoSpoofingStateScheme = v.object({
    /**
     * ID of the location the offset was generated for.
     */
    locationId: v.string(),

    /**
     * Latitude offset in degrees.
     */
    dLat: v.number(),

    /**
     * Longitude offset in degrees.
     */
    dLon: v.number(),

    /**
     * Reported accuracy in meters.
     */
    accuracyM: v.number(),
});

/**
 * Geo-spoofing session state.
 */
export type GeoSpoofingState = v.InferOutput<typeof geoSpoofingStateScheme>;

/**
 * Default geo-spoofing session state.
 */
export const GEO_SPOOFING_STATE_DEFAULTS: GeoSpoofingState | null = null;
