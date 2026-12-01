/**
 * Maximum offset from the server coordinates in degrees (~10 km).
 */
const MAX_OFFSET_DEG = 0.09;

/**
 * Lower bound for the reported accuracy, meters.
 */
const MIN_ACCURACY_M = 20;

/**
 * Upper bound for the reported accuracy, meters.
 */
const MAX_ACCURACY_M = 100;

/**
 * Latitude bound in degrees.
 */
const MAX_LATITUDE_DEG = 90;

/**
 * Full circle in degrees, used to wrap longitude.
 */
const FULL_CIRCLE_DEG = 360;

/**
 * Half circle in degrees: the largest absolute longitude.
 */
const HALF_CIRCLE_DEG = 180;

/**
 * Smallest absolute cosine value used as a divisor, to keep the offset
 * maths finite at the poles.
 */
const MIN_COS_LAT = 1e-9;

/**
 * Generated per-location offset and accuracy.
 */
export type GeoOffset = {
    dLat: number;
    dLon: number;
    accuracyM: number;
};

/**
 * Generates a random offset around the server coordinates, so the spoofed
 * point stays inside the server's city and cannot be tied to a single
 * datacenter coordinate.
 *
 * @param latitude Server latitude in degrees.
 * @param random Injected random source for testability.
 *
 * @returns Offset in degrees plus a reported accuracy in meters.
 */
export const createGeoOffset = (
    latitude: number,
    random: () => number = Math.random,
): GeoOffset => {
    const cosLat = Math.cos((latitude * Math.PI) / HALF_CIRCLE_DEG);
    // |cos| is ~0 only at the poles, where there are no server locations.
    const cosLatSafe = Math.abs(cosLat) < MIN_COS_LAT ? 1 : cosLat;

    return {
        dLat: (random() * 2 - 1) * MAX_OFFSET_DEG,
        dLon: ((random() * 2 - 1) * MAX_OFFSET_DEG) / cosLatSafe,
        accuracyM: MIN_ACCURACY_M + (random() * (MAX_ACCURACY_M - MIN_ACCURACY_M)),
    };
};

/**
 * Applies an offset to the server coordinates.
 *
 * @param coordinates Backend coordinates in `[longitude, latitude]` order.
 * @param offset Offset to apply.
 *
 * @returns Spoofed coordinates.
 */
export const applyGeoOffset = (
    coordinates: [number, number],
    offset: GeoOffset,
): { latitude: number; longitude: number } => {
    const [longitude, latitude] = coordinates;

    const nextLatitude = Math.min(
        MAX_LATITUDE_DEG,
        Math.max(-MAX_LATITUDE_DEG, latitude + offset.dLat),
    );

    let nextLongitude = (longitude + offset.dLon) % FULL_CIRCLE_DEG;
    if (nextLongitude > HALF_CIRCLE_DEG) {
        nextLongitude -= FULL_CIRCLE_DEG;
    }
    if (nextLongitude < -HALF_CIRCLE_DEG) {
        nextLongitude += FULL_CIRCLE_DEG;
    }

    return {
        latitude: nextLatitude,
        longitude: nextLongitude,
    };
};
