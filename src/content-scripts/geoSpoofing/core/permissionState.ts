import { GEOLOCATION_PERMISSION_NAME, type GeolocationPermissionState } from '../../../common/geoSpoofing/types';

/**
 * Minimal structural view of the Permissions API.
 */
export interface PermissionsLike {
    // Method syntax keeps the DOM `Permissions` type assignable.
    query?(descriptor: PermissionDescriptor): Promise<{ state: GeolocationPermissionState }>;
}

/**
 * Queries the geolocation permission state.
 *
 * @param permissions Permissions API of the realm to query.
 *
 * @returns Permission state, or null when it cannot be determined.
 */
export const queryGeolocationPermission = async (
    permissions?: PermissionsLike,
): Promise<GeolocationPermissionState | null> => {
    if (!permissions?.query) {
        return null;
    }
    try {
        const status = await permissions.query({ name: GEOLOCATION_PERMISSION_NAME });
        return status.state;
    } catch {
        return null;
    }
};
