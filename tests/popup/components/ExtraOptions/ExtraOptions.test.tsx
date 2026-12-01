import React from 'react';
import Modal from 'react-modal';

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
} from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
    openOptionsPage: vi.fn(async () => undefined),
    openTab: vi.fn(async () => undefined),
    openWindow: vi.fn(async () => undefined),
    openMobileEdgePromoModal: vi.fn(),
    closeOptionsModal: vi.fn(),
    sendCustomEvent: vi.fn(),
    hideDesktopAppPromoIndicator: vi.fn(async () => undefined),
    hideRate: vi.fn(async () => undefined),
    isEdge: vi.fn(() => false),
}));

const settingsStoreBox = vi.hoisted(() => ({
    value: {
        isDesktopAppPromoItemVisible: false,
        isDesktopAppPromoIndicatorVisible: false,
        forwarderDomain: 'forwarder.test',
        isAndroidBrowser: false,
        isRateVisible: true,
        hideDesktopAppPromoIndicator: mocks.hideDesktopAppPromoIndicator,
        hideRate: mocks.hideRate,
    },
}));

const uiStoreBox = vi.hoisted(() => ({
    value: {
        isOpenOptionsModal: true,
        closeOptionsModal: mocks.closeOptionsModal,
        openMobileEdgePromoModal: mocks.openMobileEdgePromoModal,
    },
}));

const telemetryStoreBox = vi.hoisted(() => ({
    value: {
        sendCustomEvent: mocks.sendCustomEvent,
    },
}));

vi.mock('../../../../src/popup/stores', () => ({
    rootStore: React.createContext({
        settingsStore: settingsStoreBox.value,
        uiStore: uiStoreBox.value,
        telemetryStore: telemetryStoreBox.value,
        vpnStore: {
            isPremiumToken: false,
        },
        authStore: {
            setForceShowUpgradeScreen: vi.fn(),
        },
        statsStore: {
            totalUsage: { downloadedBytes: 0, uploadedBytes: 0 },
            isStatisticsLoading: false,
            openStatsScreen: vi.fn(),
            updateStatistics: vi.fn(async () => undefined),
        },
    }),
}));

vi.mock('../../../../src/common/messenger', () => ({
    messenger: {
        openOptionsPage: mocks.openOptionsPage,
    },
}));

vi.mock('../../../../src/common/actions/navActions', () => ({
    navActions: {
        openTab: mocks.openTab,
        openWindow: mocks.openWindow,
    },
}));

vi.mock('../../../../src/common/reactTranslator', () => ({
    reactTranslator: {
        getMessage: (key: string) => key,
    },
}));

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: (key: string) => key,
    },
}));

vi.mock('../../../../src/common/helpers', () => ({
    getForwarderUrl: (domain: string, query: string) => `https://${domain}/${query}`,
}));

vi.mock('../../../../src/common/prefs', () => ({
    Prefs: {
        isEdge: mocks.isEdge,
    },
}));

vi.mock('../../../../src/common/telemetry/useTelemetryPageViewEvent', () => ({
    useTelemetryPageViewEvent: vi.fn(),
}));

// eslint-disable-next-line import/first
import { TelemetryActionName, TelemetryScreenName } from '../../../../src/background/telemetry/telemetryEnums';
// eslint-disable-next-line import/first
import { ExtraOptions } from '../../../../src/popup/components/ExtraOptions/ExtraOptions';

/**
 * Reads the label of a menu entry; the statistics entry carries a description
 * next to its label, so only its title is used.
 *
 * @param element Menu entry element.
 *
 * @returns Entry label.
 */
const getEntryLabel = (element: Element): string => {
    const title = element.querySelector('.stats-menu-item__title');

    return (title ?? element).textContent ?? '';
};

/**
 * Collects the rendered menu entries in document order.
 *
 * @param container Rendered container.
 *
 * @returns Menu entry labels.
 */
const getMenuEntries = (container: HTMLElement): string[] => {
    return Array.from(container.querySelectorAll('button, .rate-popup')).map(getEntryLabel);
};

/**
 * Finds the rendered menu entry by its text.
 *
 * @param container Rendered container.
 * @param text Entry text; the translator is mocked, so it is the locale key.
 *
 * @returns Button element.
 */
const getEntry = (container: HTMLElement, text: string): HTMLButtonElement => {
    const entry = Array.from(container.querySelectorAll('button'))
        .find((button) => button.textContent?.startsWith(text));

    if (!entry) {
        throw new Error(`Menu entry "${text}" is not rendered`);
    }

    return entry;
};

describe('ExtraOptions', () => {
    beforeEach(() => {
        Modal.setAppElement(document.body);
        // Opening the options page closes the popup; jsdom would tear the document down.
        window.close = vi.fn();
        mocks.isEdge.mockReturnValue(false);
        settingsStoreBox.value.isDesktopAppPromoItemVisible = false;
        settingsStoreBox.value.isDesktopAppPromoIndicatorVisible = false;
        settingsStoreBox.value.isAndroidBrowser = false;
        settingsStoreBox.value.isRateVisible = true;
    });

    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    describe('item order', () => {
        it('renders the desktop app item first and the rate item last for a free user', () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;

            const { baseElement } = render(<ExtraOptions />);

            expect(getMenuEntries(baseElement)).toEqual([
                'popup_compare_button',
                'popup_settings_stats',
                'popup_settings_open_settings',
                'popup_settings_other_products',
                'settings_rate_us',
            ]);
        });

        it('drops the desktop app item and the divider above Stats when the item is not shown', () => {
            const { baseElement } = render(<ExtraOptions />);

            expect(getMenuEntries(baseElement)).toEqual([
                'popup_settings_stats',
                'popup_settings_open_settings',
                'popup_settings_other_products',
                'settings_rate_us',
            ]);

            expect(baseElement.querySelector('.extra-options__divider')).toBeNull();
        });

        it('keeps the divider above Stats when the desktop app item is above it', () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;

            const { baseElement } = render(<ExtraOptions />);

            const entries = Array.from(baseElement.querySelectorAll('button, .extra-options__divider'));
            const dividerIndex = entries.findIndex((el) => el.classList.contains('extra-options__divider'));

            expect(dividerIndex).toBe(1);
            expect(getEntryLabel(entries[dividerIndex + 1])).toBe('popup_settings_stats');
        });

        it('places the Android item between Settings and Other products in desktop Edge', () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;
            mocks.isEdge.mockReturnValue(true);

            const { baseElement } = render(<ExtraOptions />);

            expect(getMenuEntries(baseElement)).toEqual([
                'popup_compare_button',
                'popup_settings_stats',
                'popup_settings_open_settings',
                'popup_mobile_edge_promo_text',
                'popup_settings_other_products',
                'settings_rate_us',
            ]);
        });

        it('keeps the Android item in desktop Edge when the promo item is not shown', () => {
            mocks.isEdge.mockReturnValue(true);

            const { baseElement } = render(<ExtraOptions />);

            expect(getMenuEntries(baseElement)).toContain('popup_mobile_edge_promo_text');
        });

        it('hides the Android item in an Android browser', () => {
            mocks.isEdge.mockReturnValue(true);
            settingsStoreBox.value.isAndroidBrowser = true;

            const { baseElement } = render(<ExtraOptions />);

            expect(getMenuEntries(baseElement)).not.toContain('popup_mobile_edge_promo_text');
        });
    });

    describe('rate item', () => {
        it('does not render a feedback item when the rate item is hidden', () => {
            settingsStoreBox.value.isRateVisible = false;

            const { baseElement } = render(<ExtraOptions />);

            expect(getMenuEntries(baseElement)).not.toContain('settings_rate_us');
            expect(getMenuEntries(baseElement)).not.toContain('popup_settings_feedback');
        });
    });

    describe('promo indicator', () => {
        it('marks the desktop app item when the indicator is visible', () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;
            settingsStoreBox.value.isDesktopAppPromoIndicatorVisible = true;

            const { baseElement } = render(<ExtraOptions />);

            const item = getEntry(baseElement, 'popup_compare_button');
            expect(item.classList.contains('extra-options__item--with-indicator')).toBe(true);
            expect(item.querySelector('.extra-options__item-indicator')).not.toBeNull();
        });

        it('leaves the desktop app item unmarked when the indicator is not visible', () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;

            const { baseElement } = render(<ExtraOptions />);

            const item = getEntry(baseElement, 'popup_compare_button');
            expect(item.classList.contains('extra-options__item--with-indicator')).toBe(false);
            expect(item.querySelector('.extra-options__item-indicator')).toBeNull();
        });
    });

    describe('telemetry', () => {
        it('sends edge_get_android_ext_click from the Android item', () => {
            mocks.isEdge.mockReturnValue(true);

            const { baseElement } = render(<ExtraOptions />);
            fireEvent.click(getEntry(baseElement, 'popup_mobile_edge_promo_text'));

            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.EdgeGetAndroidExtClick,
                TelemetryScreenName.MenuScreen,
            );
            expect(TelemetryActionName.EdgeGetAndroidExtClick).toBe('edge_get_android_ext_click');
            expect(mocks.openMobileEdgePromoModal).toHaveBeenCalledTimes(1);
        });

        it('sends why_desktop_click and hides the indicator from the desktop app item', () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;
            settingsStoreBox.value.isDesktopAppPromoIndicatorVisible = true;

            const { baseElement } = render(<ExtraOptions />);
            fireEvent.click(getEntry(baseElement, 'popup_compare_button'));

            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.WhyDesktopClick,
                TelemetryScreenName.MenuScreen,
            );
            expect(mocks.hideDesktopAppPromoIndicator).toHaveBeenCalledTimes(1);
        });

        it('does not contact the background when the indicator is already gone', () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;

            const { baseElement } = render(<ExtraOptions />);
            fireEvent.click(getEntry(baseElement, 'popup_compare_button'));

            expect(mocks.hideDesktopAppPromoIndicator).not.toHaveBeenCalled();
        });

        it('hides the indicator before opening the comparison page', async () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;
            settingsStoreBox.value.isDesktopAppPromoIndicatorVisible = true;

            const { baseElement } = render(<ExtraOptions />);
            fireEvent.click(getEntry(baseElement, 'popup_compare_button'));

            await vi.waitFor(() => {
                expect(mocks.openTab).toHaveBeenCalledTimes(1);
            });

            expect(mocks.hideDesktopAppPromoIndicator.mock.invocationCallOrder[0])
                .toBeLessThan(mocks.openTab.mock.invocationCallOrder[0]);
        });

        it('keeps the other menu event names', () => {
            settingsStoreBox.value.isDesktopAppPromoItemVisible = true;

            const { baseElement } = render(<ExtraOptions />);
            fireEvent.click(getEntry(baseElement, 'popup_settings_open_settings'));
            fireEvent.click(getEntry(baseElement, 'popup_settings_other_products'));

            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.SettingsClick,
                TelemetryScreenName.MenuScreen,
            );
            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.OtherProductsClick,
                TelemetryScreenName.MenuScreen,
            );
            expect(TelemetryActionName.SettingsClick).toBe('settings_click');
            expect(TelemetryActionName.OtherProductsClick).toBe('other_products_click');
            expect(TelemetryActionName.MenuClick).toBe('menu_click');
            expect(TelemetryActionName.WhyDesktopClick).toBe('why_desktop_click');
            expect(TelemetryActionName.RateUsClick).toBe('rate_us_click');
            expect(mocks.openOptionsPage).toHaveBeenCalledTimes(1);
        });

        it('sends rate_us_click from the rating stars', () => {
            const { baseElement } = render(<ExtraOptions />);

            const star = baseElement.querySelector('#rating-5');
            expect(star).not.toBeNull();
            fireEvent.click(star as HTMLElement);

            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.RateUsClick,
                TelemetryScreenName.MenuScreen,
            );
        });
    });
});
