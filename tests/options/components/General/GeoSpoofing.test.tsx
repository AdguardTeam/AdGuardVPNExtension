import React from 'react';

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
} from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';

const mockSendCustomEvent = vi.hoisted(() => vi.fn());
const mockSetProfileGeoSpoofing = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const mockUpdateGeoSpoofingCache = vi.hoisted(() => vi.fn());
const mockLogError = vi.hoisted(() => vi.fn());
const mockRequestScriptingPermission = vi.hoisted(() => vi.fn(() => Promise.resolve(true)));
const mockIsFirefox = vi.hoisted(() => vi.fn(() => false));

const mockState = vi.hoisted(() => ({
    geoSpoofingCache: { 'profile-2': false } as Record<string, boolean>,
}));

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: vi.fn((key: string) => {
            if (key === 'settings_geo_spoofing_label') {
                return 'Hide precise location';
            }
            if (key === 'settings_geo_spoofing_desc') {
                return 'When you allow a website to access your location, it gets the VPN server’s location instead of your real one';
            }
            return key;
        }),
    },
}));

vi.mock('../../../../src/common/messenger', () => ({
    messenger: {
        setProfileGeoSpoofing: mockSetProfileGeoSpoofing,
    },
}));

vi.mock('../../../../src/common/logger', () => ({
    log: {
        error: mockLogError,
        debug: vi.fn(),
    },
}));

vi.mock('../../../../src/common/permissions', () => ({
    Permissions: {
        requestScriptingPermission: mockRequestScriptingPermission,
        isScriptingPermissionOptional: () => !mockIsFirefox(),
    },
}));

vi.mock('../../../../src/options/stores', () => {
    const React = require('react'); // eslint-disable-line global-require

    const store = {
        profilesStore: {
            get geoSpoofingCache(): Record<string, boolean> {
                return mockState.geoSpoofingCache;
            },
            updateGeoSpoofingCache: mockUpdateGeoSpoofingCache,
        },
        telemetryStore: {
            sendCustomEvent: mockSendCustomEvent,
        },
    };

    return { rootStore: React.createContext(store) };
});

// eslint-disable-next-line import/first
import { GeoSpoofing } from '../../../../src/options/components/General/GeoSpoofing';

/**
 * Renders GeoSpoofing with given props and returns the container for querying.
 */
function renderGeoSpoofing(props: { profileId?: string; isProfileContext?: boolean } = {}): {
    container: HTMLElement;
} {
    const { container } = render(
        <GeoSpoofing
            profileId={props.profileId ?? 'profile-2'}
            isProfileContext={props.isProfileContext ?? false}
        />,
    );
    return { container };
}

describe('GeoSpoofing', () => {
    beforeEach(() => {
        mockState.geoSpoofingCache = { 'profile-2': false };
        vi.clearAllMocks();
        mockRequestScriptingPermission.mockResolvedValue(true);
        mockIsFirefox.mockReturnValue(false);
    });

    afterEach(() => {
        cleanup();
    });

    it('should render the label and the description', () => {
        const { container } = renderGeoSpoofing();

        expect(container.textContent).toContain('Hide precise location');
        expect(container.textContent).toContain('VPN server’s location');
    });

    it('should not render the ProfileHint indicator', () => {
        const { container } = renderGeoSpoofing();

        expect(container.querySelector('.profile-hint')).toBeNull();
    });

    it('should enable geo spoofing for the given profile on toggle', async () => {
        const { container } = renderGeoSpoofing();

        fireEvent.click(container.querySelector('.switch')!);

        await vi.waitFor(() => {
            expect(mockUpdateGeoSpoofingCache).toHaveBeenCalledWith('profile-2', true);
        });
        expect(mockSetProfileGeoSpoofing).toHaveBeenCalledTimes(1);
        expect(mockSetProfileGeoSpoofing).toHaveBeenCalledWith('profile-2', true);
        expect(mockSendCustomEvent).toHaveBeenCalledWith(
            'enable_geo_spoofing_click',
            'general_settings_screen',
        );
    });

    it('should request the scripting permission before enabling on Chromium', async () => {
        const { container } = renderGeoSpoofing();

        fireEvent.click(container.querySelector('.switch')!);

        await vi.waitFor(() => {
            expect(mockSetProfileGeoSpoofing).toHaveBeenCalledWith('profile-2', true);
        });
        expect(mockRequestScriptingPermission).toHaveBeenCalledTimes(1);
    });

    it('should keep geo spoofing disabled when the scripting permission is denied', async () => {
        mockRequestScriptingPermission.mockResolvedValue(false);

        const { container } = renderGeoSpoofing();

        fireEvent.click(container.querySelector('.switch')!);

        await vi.waitFor(() => {
            expect(mockRequestScriptingPermission).toHaveBeenCalledTimes(1);
        });
        await Promise.resolve();
        expect(mockSetProfileGeoSpoofing).not.toHaveBeenCalled();
        expect(mockUpdateGeoSpoofingCache).not.toHaveBeenCalled();
        expect(mockSendCustomEvent).not.toHaveBeenCalled();
    });

    it('should not request the scripting permission on Firefox', async () => {
        mockIsFirefox.mockReturnValue(true);

        const { container } = renderGeoSpoofing();

        fireEvent.click(container.querySelector('.switch')!);

        await vi.waitFor(() => {
            expect(mockUpdateGeoSpoofingCache).toHaveBeenCalledWith('profile-2', true);
        });
        expect(mockRequestScriptingPermission).not.toHaveBeenCalled();
    });

    it('should send enable telemetry with the profile settings screen inside the profile context', async () => {
        const { container } = renderGeoSpoofing({ isProfileContext: true });

        fireEvent.click(container.querySelector('.switch')!);

        await vi.waitFor(() => {
            expect(mockUpdateGeoSpoofingCache).toHaveBeenCalledWith('profile-2', true);
        });
        expect(mockSendCustomEvent).toHaveBeenCalledWith(
            'enable_geo_spoofing_click',
            'profile_settings_screen',
        );
    });

    it('should disable geo spoofing without telemetry', async () => {
        mockState.geoSpoofingCache = { 'profile-2': true };

        const { container } = renderGeoSpoofing({ isProfileContext: true });

        fireEvent.click(container.querySelector('.switch')!);

        expect(mockSetProfileGeoSpoofing).toHaveBeenCalledWith('profile-2', false);
        await vi.waitFor(() => {
            expect(mockUpdateGeoSpoofingCache).toHaveBeenCalledWith('profile-2', false);
        });
        expect(mockSendCustomEvent).not.toHaveBeenCalled();
        expect(mockRequestScriptingPermission).not.toHaveBeenCalled();
    });

    it('should ignore a second click while the first one is pending', async () => {
        let resolveToggle: () => void = () => {};
        mockSetProfileGeoSpoofing.mockReturnValueOnce(new Promise<void>((resolve) => {
            resolveToggle = resolve;
        }));

        const { container } = renderGeoSpoofing();

        fireEvent.click(container.querySelector('.switch')!);
        fireEvent.click(container.querySelector('.switch')!);

        await vi.waitFor(() => {
            expect(mockSetProfileGeoSpoofing).toHaveBeenCalledTimes(1);
        });
        expect(mockRequestScriptingPermission).toHaveBeenCalledTimes(1);

        resolveToggle();
    });

    it('should log an error when the toggle request fails', async () => {
        mockSetProfileGeoSpoofing.mockRejectedValueOnce(new Error('failed'));

        const { container } = renderGeoSpoofing();

        fireEvent.click(container.querySelector('.switch')!);

        await vi.waitFor(() => {
            expect(mockLogError).toHaveBeenCalled();
        });
        expect(mockUpdateGeoSpoofingCache).not.toHaveBeenCalled();
    });
});
