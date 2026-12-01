import {
    vi,
    describe,
    beforeEach,
    it,
    expect,
} from 'vitest';
import { type Runtime } from 'webextension-polyfill';

const {
    getActiveProfileSettingsMock,
    isVPNIdleMock,
    isVPNDisconnectedIdleMock,
    getSelectedLocationMock,
    isVpnEnabledByUrlMock,
    isUrlRoutableMock,
    getItemMock,
    setItemMock,
    hasScriptingPermissionMock,
    isProxyEnabledMock,
    dependenciesState,
} = vi.hoisted(() => ({
    getActiveProfileSettingsMock: vi.fn(),
    isVPNIdleMock: vi.fn(),
    isVPNDisconnectedIdleMock: vi.fn(),
    getSelectedLocationMock: vi.fn(),
    isVpnEnabledByUrlMock: vi.fn(),
    isUrlRoutableMock: vi.fn(),
    getItemMock: vi.fn(),
    setItemMock: vi.fn(),
    hasScriptingPermissionMock: vi.fn(),
    isProxyEnabledMock: vi.fn(),
    dependenciesState: { ready: Promise.resolve() },
}));

vi.mock('../../../src/background/geoSpoofing/dependenciesReady', () => ({
    get geoSpoofingDependenciesReady(): Promise<void> {
        return dependenciesState.ready;
    },
}));

vi.mock('../../../src/common/permissions', () => ({
    Permissions: {
        isScriptingAvailable: hasScriptingPermissionMock,
    },
}));

vi.mock('../../../src/background/settings', () => ({
    settings: {
        isProxyEnabled: isProxyEnabledMock,
    },
}));

vi.mock('../../../src/background/profiles', () => ({
    profilesService: {
        getActiveProfileSettings: getActiveProfileSettingsMock,
    },
}));

vi.mock('../../../src/background/connectivity/connectivityService', () => ({
    connectivityService: {
        isVPNIdle: isVPNIdleMock,
        isVPNDisconnectedIdle: isVPNDisconnectedIdleMock,
    },
}));

vi.mock('../../../src/background/endpoints/locationsService', () => ({
    locationsService: {
        getSelectedLocation: getSelectedLocationMock,
    },
}));

vi.mock('../../../src/background/exclusions', () => ({
    exclusions: {
        isVpnEnabledByUrlWithoutServices: isVpnEnabledByUrlMock,
    },
}));

vi.mock('../../../src/background/routability/nonRoutable', () => ({
    nonRoutable: {
        isUrlRoutable: isUrlRoutableMock,
    },
}));

vi.mock('../../../src/background/stateStorage/StateData', () => ({
    StateData: class {
        public get = getItemMock;

        public set = setItemMock;
    },
}));

// eslint-disable-next-line import/first
import { geoSpoofingService } from '../../../src/background/geoSpoofing/GeoSpoofingService';

const LOCATION = {
    id: 'loc-1',
    coordinates: [13.4, 52.5],
};

/**
 * Builds minimal sender metadata; the service only reads `url` and `tab.url`.
 */
const createSender = (url: string | undefined, tabUrl?: string): Runtime.MessageSender => ({
    url,
    tab: tabUrl ? { url: tabUrl } : undefined,
}) as unknown as Runtime.MessageSender;

/**
 * Arranges a state where the call is spoofed: the setting is on, the tunnel
 * is up, a location is selected and the site is routed through the VPN.
 */
const setupSpoofable = (): void => {
    getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: true });
    getSelectedLocationMock.mockResolvedValue(LOCATION);
    isVpnEnabledByUrlMock.mockResolvedValue(true);
};

const SENDER = createSender('https://example.com/page', 'https://example.com/page');

describe('GeoSpoofingService.getSpoofedPosition', () => {
    beforeEach(() => {
        getActiveProfileSettingsMock.mockReset();
        isVPNIdleMock.mockReset().mockReturnValue(false);
        isVPNDisconnectedIdleMock.mockReset().mockReturnValue(false);
        getSelectedLocationMock.mockReset();
        isVpnEnabledByUrlMock.mockReset();
        isUrlRoutableMock.mockReset().mockReturnValue(true);
        getItemMock.mockReset().mockResolvedValue(null);
        setItemMock.mockReset().mockResolvedValue(undefined);
        hasScriptingPermissionMock.mockReset().mockResolvedValue(true);
        isProxyEnabledMock.mockReset().mockReturnValue(false);
        dependenciesState.ready = Promise.resolve();
    });

    it('waits for the background dependencies before deciding', async () => {
        let markReady: () => void = () => {};
        dependenciesState.ready = new Promise<void>((resolve) => {
            markReady = resolve;
        });
        setupSpoofable();

        const pending = geoSpoofingService.getSpoofedPosition(SENDER);
        await Promise.resolve();
        expect(getActiveProfileSettingsMock).not.toHaveBeenCalled();

        markReady();
        const response = await pending;

        expect(getActiveProfileSettingsMock).toHaveBeenCalledTimes(1);
        expect(response.spoof).toBe(true);
    });

    it('spoofs while the restored connection is still reconnecting', async () => {
        getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: true });
        // Neither idle state applies in the retrying states, unlike `isVPNConnected`.
        getSelectedLocationMock.mockResolvedValue(LOCATION);
        isVpnEnabledByUrlMock.mockResolvedValue(true);

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(true);
    });

    it('does not spoof on Chromium when the scripting permission was revoked', async () => {
        setupSpoofable();
        hasScriptingPermissionMock.mockResolvedValue(false);

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(false);
    });

    it('spoofs after a browser restart: idle state, but the persisted proxy is enabled', async () => {
        setupSpoofable();
        isVPNIdleMock.mockReturnValue(true);
        isProxyEnabledMock.mockReturnValue(true);

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(true);
    });

    it('falls back to the profile location when the session location is not restored', async () => {
        setupSpoofable();
        getSelectedLocationMock.mockResolvedValue(null);
        getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: true, selectedLocation: LOCATION });

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(true);
    });

    it('prefers the sender origin for about:blank frames', async () => {
        setupSpoofable();
        const sender = { ...createSender('about:blank', 'https://top.example/'), origin: 'https://creator.example' };

        await geoSpoofingService.getSpoofedPosition(sender);

        expect(isVpnEnabledByUrlMock).toHaveBeenCalledWith('https://creator.example');
    });

    it('keeps the offsets of different locations in flight independently', async () => {
        setupSpoofable();
        const stored: Record<string, unknown> = {};
        getItemMock.mockImplementation(async () => {
            await Promise.resolve();
            return null;
        });
        setItemMock.mockImplementation(async (value: { locationId: string }) => {
            await Promise.resolve();
            stored[value.locationId] = value;
        });
        getSelectedLocationMock
            .mockResolvedValueOnce(LOCATION)
            .mockResolvedValueOnce({ id: 'loc-2', coordinates: [0.1, 51.5] })
            .mockResolvedValueOnce(LOCATION);

        await Promise.all([
            geoSpoofingService.getSpoofedPosition(SENDER),
            geoSpoofingService.getSpoofedPosition(SENDER),
            geoSpoofingService.getSpoofedPosition(SENDER),
        ]);

        expect(setItemMock.mock.calls.filter(([v]) => v.locationId === 'loc-1')).toHaveLength(1);
    });

    it('does not spoof when the VPN is idle and the proxy was not enabled', async () => {
        setupSpoofable();
        isVPNIdleMock.mockReturnValue(true);
        isProxyEnabledMock.mockReturnValue(false);

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(false);
    });

    it('does not spoof after a disconnect with an error, even though the proxy flag stays on', async () => {
        setupSpoofable();
        isVPNDisconnectedIdleMock.mockReturnValue(true);
        isProxyEnabledMock.mockReturnValue(true);

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(false);
    });

    it('does not spoof when the setting is off in the active profile', async () => {
        getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: false });

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(false);
    });

    it('does not spoof when no location is selected', async () => {
        getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: true });
        getSelectedLocationMock.mockResolvedValue(null);

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(false);
    });

    it('spoofs when on + connected + routed through VPN', async () => {
        setupSpoofable();

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(true);
        if (response.spoof) {
            expect(Math.abs(response.latitude - 52.5)).toBeLessThanOrEqual(0.09);
            expect(Math.abs(response.longitude - 13.4)).toBeLessThanOrEqual(
                (0.09 / Math.cos((52.5 * Math.PI) / 180)) + 0.000001,
            );
            expect(response.accuracy).toBeGreaterThanOrEqual(20);
            expect(response.accuracy).toBeLessThanOrEqual(100);
        }
        expect(isVpnEnabledByUrlMock).toHaveBeenCalledWith('https://example.com/page');
    });

    it('does not spoof in Regular mode when the site is excluded', async () => {
        getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: true });
        getSelectedLocationMock.mockResolvedValue(LOCATION);
        isVpnEnabledByUrlMock.mockResolvedValue(false);

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(false);
    });

    it('returns the same coordinates for the same location across calls', async () => {
        setupSpoofable();
        getItemMock.mockResolvedValue({
            locationId: 'loc-1', dLat: 0.01, dLon: 0.02, accuracyM: 42,
        });

        const first = await geoSpoofingService.getSpoofedPosition(SENDER);
        const second = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(first).toEqual(second);
        expect(setItemMock).not.toHaveBeenCalled();
    });

    it('returns the same coordinates for concurrent first calls', async () => {
        setupSpoofable();
        let stored: unknown = null;
        getItemMock.mockImplementation(async () => {
            await Promise.resolve();
            return stored;
        });
        setItemMock.mockImplementation(async (_key: string, value: unknown) => {
            await Promise.resolve();
            stored = value;
        });

        const responses = await Promise.all([
            geoSpoofingService.getSpoofedPosition(SENDER),
            geoSpoofingService.getSpoofedPosition(SENDER),
            geoSpoofingService.getSpoofedPosition(SENDER),
        ]);

        expect(responses[1]).toEqual(responses[0]);
        expect(responses[2]).toEqual(responses[0]);
        expect(setItemMock).toHaveBeenCalledTimes(1);
    });

    it('regenerates the offset for a different location', async () => {
        getActiveProfileSettingsMock.mockReturnValue({ geoSpoofingEnabled: true });
        getSelectedLocationMock.mockResolvedValue({ id: 'loc-2', coordinates: [0.1, 51.5] });
        isVpnEnabledByUrlMock.mockResolvedValue(true);
        getItemMock.mockResolvedValue({
            locationId: 'loc-1', dLat: 0.01, dLon: 0.02, accuracyM: 42,
        });

        await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(setItemMock).toHaveBeenCalledTimes(1);
        const stored = setItemMock.mock.calls[0][0];
        expect(stored.locationId).toBe('loc-2');
    });

    it('falls back to the tab URL for frames without a meaningful host', async () => {
        setupSpoofable();

        await geoSpoofingService.getSpoofedPosition(createSender('about:blank', 'https://example.com/'));

        expect(isVpnEnabledByUrlMock).toHaveBeenCalledWith('https://example.com/');
    });

    it('routes blob frames by the origin embedded in the blob URL', async () => {
        setupSpoofable();

        await geoSpoofingService.getSpoofedPosition(
            createSender('blob:https://example.com/1234-5678', 'https://other.example/'),
        );

        expect(isVpnEnabledByUrlMock).toHaveBeenCalledWith('https://example.com');
        expect(isUrlRoutableMock).toHaveBeenCalledWith('https://example.com');
    });

    it('falls back to the tab URL when a blob URL has no routable origin', async () => {
        setupSpoofable();

        await geoSpoofingService.getSpoofedPosition(
            createSender('blob:not-a-url', 'https://example.com/'),
        );

        expect(isVpnEnabledByUrlMock).toHaveBeenCalledWith('https://example.com/');
    });

    it('derives the URL from sender metadata only, never from the payload', async () => {
        setupSpoofable();

        await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(isVpnEnabledByUrlMock).toHaveBeenCalledTimes(1);
        expect(isVpnEnabledByUrlMock).toHaveBeenCalledWith(SENDER.url);
    });

    it('does not spoof for non-routable hosts (localhost, private IPs)', async () => {
        setupSpoofable();
        isUrlRoutableMock.mockReturnValue(false);

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(false);
        expect(isUrlRoutableMock).toHaveBeenCalledWith(SENDER.url);
        expect(isVpnEnabledByUrlMock).not.toHaveBeenCalled();
    });

    it('fails open to no-spoof when a dependency throws', async () => {
        getActiveProfileSettingsMock.mockImplementation(() => {
            throw new Error('boom');
        });

        const response = await geoSpoofingService.getSpoofedPosition(SENDER);

        expect(response.spoof).toBe(false);
    });
});
