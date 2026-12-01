import {
    vi,
    describe,
    beforeEach,
    it,
    expect,
    type MockedFunction,
} from 'vitest';

import { actions, buildQueryString } from '../../src/background/actions';
import { credentials } from '../../src/background/credentials';
import { forwarder } from '../../src/background/forwarder';
import { ForwarderUrlQueryKey } from '../../src/background/config';

vi.mock('../../src/background/credentials');
vi.mock('../../src/background/config', async () => ({
    ...(await vi.importActual('../../src/background/config')),
    // url example for test
    FORWARDER_URL_QUERIES: {
        UPGRADE_LICENSE: 'action=upgrade_license',
    },
    ForwarderUrlQueryKey: {
        UpgradeLicense: 'UPGRADE_LICENSE',
    },
}));

describe('Actions tests', () => {
    beforeEach(async () => {
        vi.spyOn(forwarder, 'updateAndGetDomain')
            .mockResolvedValue('adguard-vpn.com');
    });

    it('Get forwarder url with username', async () => {
        const getUsernameMock = credentials.getUsername as MockedFunction<() => any>;
        getUsernameMock.mockImplementation(() => 'test@mail.com');

        const expectedUrl = 'https://adguard-vpn.com/forward.html?action=upgrade_license&email=test%40mail.com';
        const url = await actions.getForwarderUrlWithEmail(ForwarderUrlQueryKey.UpgradeLicense);
        getUsernameMock.mockClear();
        expect(url).toEqual(expectedUrl);
    });

    it('Test email with special symbols', async () => {
        const getUsernameMock = credentials.getUsername as MockedFunction<() => any>;
        getUsernameMock.mockImplementation(() => 'tester+000@test.com');

        const expectedUrl = 'https://adguard-vpn.com/forward.html?action=upgrade_license&email=tester%2B000%40test.com';
        const url = await actions.getForwarderUrlWithEmail(ForwarderUrlQueryKey.UpgradeLicense);
        getUsernameMock.mockClear();
        expect(url).toEqual(expectedUrl);
    });
});

describe('buildQueryString', () => {
    it('should return an empty string if params are not provided', () => {
        const result = buildQueryString({});
        expect(result).toBe('');
    });

    it('should return only the query string if no anchorName is provided', () => {
        const params = {
            queryParams: {
                key1: 'value1',
                key2: 'value2',
            },
        };
        const result = buildQueryString(params);
        expect(result).toBe('?key1=value1&key2=value2');
    });

    it('should return only the anchor if no queryParams are provided', () => {
        const params = {
            anchorName: 'testAnchor',
        };
        const result = buildQueryString(params);
        expect(result).toBe('#testAnchor');
    });

    it('should return the combined query string and anchor if both are provided', () => {
        const params = {
            anchorName: 'testAnchor',
            queryParams: {
                key1: 'value1',
                key2: 'value2',
            },
        };
        const result = buildQueryString(params);
        expect(result).toBe('?key1=value1&key2=value2#testAnchor');
    });

    it('should keep an empty parameter value, which marks a custom DNS request as website-originated', () => {
        const params = {
            anchorName: 'custom-dns',
            queryParams: {
                name: 'AdGuard',
                address: 'tls://dns.adguard.com',
                source: '',
            },
        };
        const result = buildQueryString(params);
        expect(result).toBe('?name=AdGuard&address=tls%3A%2F%2Fdns.adguard.com&source=#custom-dns');
    });
});
