import {
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { queryGeolocationPermission } from '../../../../src/content-scripts/geoSpoofing/core/permissionState';

describe('queryGeolocationPermission', () => {
    it('returns the geolocation permission state', async () => {
        const query = vi.fn().mockResolvedValue({ state: 'granted' });

        expect(await queryGeolocationPermission({ query })).toBe('granted');
        expect(query).toHaveBeenCalledWith({ name: 'geolocation' });
    });

    it('returns null without a Permissions API', async () => {
        expect(await queryGeolocationPermission(undefined)).toBeNull();
        expect(await queryGeolocationPermission({})).toBeNull();
    });

    it('returns null when the query rejects', async () => {
        const query = vi.fn().mockRejectedValue(new TypeError('unsupported'));

        expect(await queryGeolocationPermission({ query })).toBeNull();
    });
});
