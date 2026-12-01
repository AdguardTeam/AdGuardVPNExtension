import React from 'react';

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
    openOptionsModal: vi.fn(),
    registerDesktopAppPromoMenuOpened: vi.fn(async () => undefined),
    sendCustomEvent: vi.fn(),
    openFreeGbsPage: vi.fn(async () => undefined),
}));

const settingsStoreBox = vi.hoisted(() => ({
    value: {
        hasGlobalError: false,
        isLimitedOfferActive: false,
        isDesktopAppPromoIndicatorVisible: false,
        registerDesktopAppPromoMenuOpened: mocks.registerDesktopAppPromoMenuOpened,
    },
}));

const vpnStoreBox = vi.hoisted(() => ({
    value: {
        isPremiumToken: false,
    },
}));

const uiStoreBox = vi.hoisted(() => ({
    value: {
        openOptionsModal: mocks.openOptionsModal,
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
        vpnStore: vpnStoreBox.value,
        uiStore: uiStoreBox.value,
        telemetryStore: telemetryStoreBox.value,
    }),
}));

vi.mock('../../../../src/common/actions/navActions', () => ({
    navActions: {
        openFreeGbsPage: mocks.openFreeGbsPage,
    },
}));

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: (key: string) => key,
    },
}));

// eslint-disable-next-line import/first
import { TelemetryActionName, TelemetryScreenName } from '../../../../src/background/telemetry/telemetryEnums';
// eslint-disable-next-line import/first
import { Header } from '../../../../src/popup/components/Header/Header';

describe('Header', () => {
    beforeEach(() => {
        settingsStoreBox.value.isDesktopAppPromoIndicatorVisible = false;
    });

    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    describe('promo indicator', () => {
        it('shows the indicator on the menu icon when it is visible', () => {
            settingsStoreBox.value.isDesktopAppPromoIndicatorVisible = true;

            const { container } = render(<Header showMenuButton />);

            expect(container.querySelector('.header__menu-indicator')).not.toBeNull();
        });

        it('does not show the indicator when it is not visible', () => {
            const { container } = render(<Header showMenuButton />);

            expect(container.querySelector('.header__menu-indicator')).toBeNull();
        });

        it('registers the menu opening while the indicator is visible', () => {
            settingsStoreBox.value.isDesktopAppPromoIndicatorVisible = true;

            const { container } = render(<Header showMenuButton />);
            fireEvent.click(container.querySelector('.icon-button') as HTMLElement);

            expect(mocks.registerDesktopAppPromoMenuOpened).toHaveBeenCalledTimes(1);
            expect(mocks.openOptionsModal).toHaveBeenCalledTimes(1);
        });

        it('does not register the menu opening when there is no indicator to dismiss', () => {
            const { container } = render(<Header showMenuButton />);
            fireEvent.click(container.querySelector('.icon-button') as HTMLElement);

            expect(mocks.registerDesktopAppPromoMenuOpened).not.toHaveBeenCalled();
            expect(mocks.openOptionsModal).toHaveBeenCalledTimes(1);
        });
    });

    describe('telemetry', () => {
        it('sends menu_click with the screen the menu was opened from', () => {
            const { container } = render(<Header showMenuButton screenName={TelemetryScreenName.HomeScreen} />);
            fireEvent.click(container.querySelector('.icon-button') as HTMLElement);

            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.MenuClick,
                TelemetryScreenName.HomeScreen,
            );
        });

        it('does not send anything when the screen is explicitly unknown', () => {
            const { container } = render(<Header showMenuButton screenName={null} />);
            fireEvent.click(container.querySelector('.icon-button') as HTMLElement);

            expect(mocks.sendCustomEvent).not.toHaveBeenCalled();
            expect(mocks.openOptionsModal).toHaveBeenCalledTimes(1);
        });
    });
});
