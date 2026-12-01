import React from 'react';

import {
    describe,
    it,
    expect,
    vi,
    afterEach,
    beforeEach,
} from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { runInAction } from 'mobx';

import { AppearanceTheme, CUSTOM_DNS_ANCHOR_NAME } from '../../../../src/common/constants';
import { RequestStatus } from '../../../../src/options/stores/consts';
import { App } from '../../../../src/options/components/App/App';

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: vi.fn((key: string) => key),
        getPlural: vi.fn((key: string, count: number) => `${key}:${count}`),
    },
}));

/**
 * Authentication state of the mocked auth store.
 */
const mockAuth = vi.hoisted(() => ({ authenticated: true }));

/**
 * DNS store mock, so that the custom DNS deep link can be asserted.
 */
const mockDnsStore = vi.hoisted(() => ({
    openCustomDnsRequest: vi.fn(),
}));

/**
 * Global store mock.
 *
 * It is created inside the stores mock and kept here so that a test can move the app from "options data is
 * loading" to "options data is loaded"; the mock itself is observable, so the switch re-renders `App`.
 */
const mockGlobalStore = vi.hoisted(() => ({ current: null as null | { status: RequestStatus } }));

/**
 * Settings store mock, so that the custom DNS deep link can be asserted.
 */
const mockSettingsStore = vi.hoisted(() => ({
    setShowDnsSettings: vi.fn(),
}));

vi.mock('../../../../src/options/stores', () => {
    const { observable } = require('mobx'); // eslint-disable-line global-require

    const globalStore = observable({
        status: RequestStatus.Done,
        init: vi.fn().mockResolvedValue(undefined),
    });
    mockGlobalStore.current = globalStore;

    const store = {
        authStore: {
            get authenticated(): boolean {
                return mockAuth.authenticated;
            },
            requestProcessState: RequestStatus.Done,
        },
        settingsStore: {
            isPremiumToken: false,
            premiumFeatures: true,
            appearanceTheme: AppearanceTheme.System,
            setShowDnsSettings: mockSettingsStore.setShowDnsSettings,
        },
        globalStore,
        uiStore: {
            isContentLocked: false,
        },
        telemetryStore: {
            sendCustomEvent: vi.fn(),
            sendPageViewEvent: vi.fn(),
            removeOpenedPage: vi.fn(),
        },
        dnsStore: mockDnsStore,
    };

    return { rootStore: React.createContext(store) };
});

vi.mock('../../../../src/common/messenger', () => ({
    messenger: {
        createEventListener: vi.fn().mockResolvedValue(vi.fn()),
    },
}));

// The screens are not the subject of this test: they are stubbed out so that
// the test only verifies which settings tabs render the selling block.
vi.mock('../../../../src/options/components/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('../../../../src/options/components/General/General', () => ({ General: () => null }));
vi.mock('../../../../src/options/components/Account', () => ({ Account: () => null }));
vi.mock('../../../../src/options/components/Support', () => ({ Support: () => null }));
vi.mock('../../../../src/options/components/About', () => ({ About: () => null }));
vi.mock('../../../../src/options/components/FreeGbs', () => ({ FreeGbs: () => null }));
vi.mock('../../../../src/options/components/Exclusions', () => ({ Exclusions: () => null }));
vi.mock('../../../../src/options/components/Profiles', () => ({ Profiles: () => null }));
vi.mock('../../../../src/options/components/Profiles/ProfileDetail', () => ({ ProfileDetail: () => null }));
vi.mock('../../../../src/options/components/Profiles/ProfileExclusions', () => ({ ProfileExclusions: () => null }));
vi.mock('../../../../src/options/components/Profiles/ProfileDnsSettings', () => ({ ProfileDnsSettings: () => null }));
vi.mock('../../../../src/options/components/Profiles/ProfileLocationSettings', () => ({ ProfileLocationSettings: () => null }));
vi.mock('../../../../src/options/components/ui/Notifications', () => ({ Notifications: () => null }));

/**
 * Title of the selling block (the translator is mocked, so the message key is rendered).
 */
const SELLING_BLOCK_TITLE = 'settings_unlimited_promo_title';

/**
 * Paths of the options tabs the block is displayed on.
 */
const TAB_PATHS = [
    '/',
    '/account',
    '/support',
    '/about',
    '/free-gbs',
    '/profiles',
    '/exclusions',
];

/**
 * Renders the options page opened at the given path.
 *
 * @param path Path of the options screen.
 * @returns Rendered container.
 */
function renderOptionsPage(path: string): HTMLElement {
    window.location.hash = `#${path}`;

    const { container } = render(<App />);

    return container;
}

// Rendering library auto-cleanup is not registered because the vitest globals are disabled, so the
// mounted app has to be unmounted explicitly. Otherwise its hash router keeps listening to the
// `hashchange` events queued by the previous tests and re-renders after the test environment is torn down.
afterEach(() => {
    cleanup();
});

describe('App selling block', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAuth.authenticated = true;
    });

    it.each(TAB_PATHS)('should render the selling block on the "%s" screen', (path) => {
        const container = renderOptionsPage(path);

        expect(container.textContent).toContain(SELLING_BLOCK_TITLE);
    });

    it('should not render the selling block when the user is not authenticated', () => {
        mockAuth.authenticated = false;

        const container = renderOptionsPage('/');

        expect(container.textContent).not.toContain(SELLING_BLOCK_TITLE);
    });
});

/**
 * Returns the mocked global store; it exists once the stores module mock has been created.
 *
 * @returns Mutable global store mock.
 */
const getGlobalStore = (): { status: RequestStatus } => {
    if (!mockGlobalStore.current) {
        throw new Error('the stores module mock has not been created');
    }

    return mockGlobalStore.current;
};

describe('App custom DNS link', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAuth.authenticated = true;
        runInAction(() => {
            getGlobalStore().status = RequestStatus.Done;
        });
        window.history.replaceState({}, '', '/');
    });

    it('waits for the options data before applying a request', async () => {
        const globalStore = getGlobalStore();
        runInAction(() => {
            globalStore.status = RequestStatus.Pending;
        });
        window.history.replaceState(
            {},
            '',
            `/?name=AdGuard&address=tls%3A%2F%2Fdns.adguard.com&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`,
        );

        render(<App />);

        // While the auth state is unknown, the request must not be consumed: the handler drops it and the
        // parameters would be erased for good.
        expect(mockDnsStore.openCustomDnsRequest).not.toHaveBeenCalled();

        runInAction(() => {
            globalStore.status = RequestStatus.Done;
        });

        await waitFor(() => {
            expect(mockDnsStore.openCustomDnsRequest).toHaveBeenCalled();
        });
    });

    it('opens the add DNS dialog with the requesting site from the url', () => {
        window.history.replaceState(
            {},
            '',
            `/?name=AdGuard&address=tls%3A%2F%2Fdns.adguard.com&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`,
        );

        render(<App />);

        expect(mockSettingsStore.setShowDnsSettings).toHaveBeenCalledWith(true);
        expect(mockDnsStore.openCustomDnsRequest).toHaveBeenCalledWith({
            host: 'example.com',
            name: 'AdGuard',
            address: 'tls://dns.adguard.com',
        });
    });

    it('does not open the add DNS dialog when the user is signed out', () => {
        mockAuth.authenticated = false;
        window.history.replaceState(
            {},
            '',
            `/?name=AdGuard&address=tls%3A%2F%2Fdns.adguard.com&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`,
        );

        render(<App />);

        expect(mockSettingsStore.setShowDnsSettings).not.toHaveBeenCalled();
        expect(mockDnsStore.openCustomDnsRequest).not.toHaveBeenCalled();
    });

    it('does not open the add DNS dialog when the request marker is absent', () => {
        window.history.replaceState(
            {},
            '',
            `/?name=AdGuard&address=tls%3A%2F%2Fdns.adguard.com#${CUSTOM_DNS_ANCHOR_NAME}`,
        );

        render(<App />);

        expect(mockDnsStore.openCustomDnsRequest).not.toHaveBeenCalled();
    });
});
