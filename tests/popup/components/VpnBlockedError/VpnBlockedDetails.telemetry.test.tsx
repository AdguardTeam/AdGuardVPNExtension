import React from 'react';
import Modal from 'react-modal';

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    beforeAll,
    afterEach,
} from 'vitest';
import {
    render,
    screen,
    fireEvent,
    cleanup,
} from '@testing-library/react';

/**
 * Forwarder queries used by the two dialog variants. They are read once, when
 * the config module loads, so they are set before the imports below.
 */
const QUERIES = vi.hoisted(() => {
    const queries = {
        desktop: 'app=vpn_desktop',
        linux: 'app=vpn_linux',
    };

    vi.stubGlobal('__APP_CONFIG__', {
        VPN_BLOCKED_GET_APP: queries.desktop,
        VPN_BLOCKED_GET_APP_LINUX: queries.linux,
    });

    return queries;
});

const mockOpenTab = vi.hoisted(() => vi.fn());

const mockState = vi.hoisted(() => ({
    uiStore: {
        isShownVpnBlockedErrorDetails: true,
        closeVpnBlockedErrorDetails: vi.fn(),
    },
    settingsStore: {
        forwarderDomain: 'forwarder.example',
        isLinux: false,
        isAndroidBrowser: false,
    },
    telemetryStore: {
        sendCustomEvent: vi.fn(),
        sendPageViewEvent: vi.fn(),
    },
}));

vi.mock('../../../../src/popup/stores', () => {
    const React = require('react'); // eslint-disable-line global-require

    return { rootStore: React.createContext(mockState) };
});

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: vi.fn((key: string) => key),
    },
}));

vi.mock('../../../../src/common/actions/navActions', () => ({
    navActions: { openTab: mockOpenTab },
}));

// eslint-disable-next-line import/first
import { VpnBlockedDetails } from '../../../../src/popup/components/VpnBlockedError/VpnBlockedDetails';

const { sendCustomEvent, sendPageViewEvent } = mockState.telemetryStore;
const { closeVpnBlockedErrorDetails } = mockState.uiStore;

/**
 * Clicks a button of the dialog by its translated text.
 *
 * @param text Translated text of the button.
 */
const clickButton = (text: string): void => {
    fireEvent.click(screen.getByText(text));
};

/**
 * Clicks the close (cross) button of the dialog.
 */
const clickCross = (): void => {
    fireEvent.click(document.querySelector('.close-icon-btn')!);
};

/**
 * Sends the Esc key to the dialog content.
 */
const pressEsc = (): void => {
    fireEvent.keyDown(document.querySelector('.vpn-blocked-details')!, {
        key: 'Escape',
        code: 'Escape',
    });
};

describe('VpnBlockedDetails telemetry', () => {
    beforeAll(() => {
        const appElement = document.createElement('div');
        document.body.appendChild(appElement);
        Modal.setAppElement(appElement);
    });

    beforeEach(() => {
        vi.clearAllMocks();
        mockState.uiStore.isShownVpnBlockedErrorDetails = true;
        mockState.settingsStore.isLinux = false;
        mockState.settingsStore.isAndroidBrowser = false;
    });

    afterEach(() => {
        cleanup();
    });

    describe('Linux users', () => {
        beforeEach(() => {
            mockState.settingsStore.isLinux = true;
        });

        it('sends the switch_to_linux_modal pageview instead of the desktop one', () => {
            render(<VpnBlockedDetails />);

            expect(sendPageViewEvent).toHaveBeenCalledTimes(1);
            expect(sendPageViewEvent).toHaveBeenCalledWith('switch_to_linux_modal');
        });

        it('sends switch_to_linux_how_to_install_click and opens the Linux install page', () => {
            render(<VpnBlockedDetails />);

            clickButton('popup_vpn_blocked_error_details_get_app_button_linux');

            expect(sendCustomEvent).toHaveBeenCalledTimes(1);
            expect(sendCustomEvent).toHaveBeenCalledWith(
                'switch_to_linux_how_to_install_click',
                'switch_to_linux_modal',
            );
            expect(mockOpenTab).toHaveBeenCalledTimes(1);
            expect(mockOpenTab.mock.calls[0][0]).toBe(
                `https://forwarder.example/forward.html?${QUERIES.linux}`,
            );
        });

        it('sends switch_to_linux_later_click when Later is pressed', () => {
            render(<VpnBlockedDetails />);

            clickButton('popup_vpn_blocked_error_details_later_button');

            expect(sendCustomEvent).toHaveBeenCalledTimes(1);
            expect(sendCustomEvent).toHaveBeenCalledWith(
                'switch_to_linux_later_click',
                'switch_to_linux_modal',
            );
            expect(sendCustomEvent).not.toHaveBeenCalledWith(
                'close_switch_to_linux_click',
                'switch_to_linux_modal',
            );
            expect(closeVpnBlockedErrorDetails).toHaveBeenCalledTimes(1);
        });

        it('sends close_switch_to_linux_click when the cross is clicked', () => {
            render(<VpnBlockedDetails />);

            clickCross();

            expect(sendCustomEvent).toHaveBeenCalledTimes(1);
            expect(sendCustomEvent).toHaveBeenCalledWith(
                'close_switch_to_linux_click',
                'switch_to_linux_modal',
            );
            expect(closeVpnBlockedErrorDetails).toHaveBeenCalledTimes(1);
        });

        it('sends close_switch_to_linux_click when the overlay is clicked', () => {
            render(<VpnBlockedDetails />);

            fireEvent.click(document.querySelector('.modal__overlay')!);

            expect(sendCustomEvent).toHaveBeenCalledTimes(1);
            expect(sendCustomEvent).toHaveBeenCalledWith(
                'close_switch_to_linux_click',
                'switch_to_linux_modal',
            );
            expect(closeVpnBlockedErrorDetails).toHaveBeenCalledTimes(1);
        });

        it('sends close_switch_to_linux_click when Esc is pressed', () => {
            render(<VpnBlockedDetails />);

            pressEsc();

            expect(sendCustomEvent).toHaveBeenCalledTimes(1);
            expect(sendCustomEvent).toHaveBeenCalledWith(
                'close_switch_to_linux_click',
                'switch_to_linux_modal',
            );
            expect(closeVpnBlockedErrorDetails).toHaveBeenCalledTimes(1);
        });
    });

    describe('non-Linux users', () => {
        it('sends the dialog_desktop_version_promo pageview', () => {
            render(<VpnBlockedDetails />);

            expect(sendPageViewEvent).toHaveBeenCalledTimes(1);
            expect(sendPageViewEvent).toHaveBeenCalledWith('dialog_desktop_version_promo');
        });

        it('sends get_desktop_click on the install button', () => {
            render(<VpnBlockedDetails />);

            clickButton('popup_vpn_blocked_error_details_get_app_button');

            expect(sendCustomEvent).toHaveBeenCalledWith(
                'get_desktop_click',
                'dialog_desktop_version_promo',
            );
        });

        it('sends decline_desktop_click on the Later button', () => {
            render(<VpnBlockedDetails />);

            clickButton('popup_vpn_blocked_error_details_later_button');

            expect(sendCustomEvent).toHaveBeenCalledWith(
                'decline_desktop_click',
                'dialog_desktop_version_promo',
            );
        });

        it('sends decline_desktop_click when the cross is clicked', () => {
            render(<VpnBlockedDetails />);

            clickCross();

            expect(sendCustomEvent).toHaveBeenCalledTimes(1);
            expect(sendCustomEvent).toHaveBeenCalledWith(
                'decline_desktop_click',
                'dialog_desktop_version_promo',
            );
        });

        it('keeps the desktop promo telemetry for the Android browser variant', () => {
            mockState.settingsStore.isAndroidBrowser = true;

            render(<VpnBlockedDetails />);

            clickButton('popup_vpn_blocked_error_details_get_app_button');

            expect(sendPageViewEvent).toHaveBeenCalledWith('dialog_desktop_version_promo');
            expect(sendCustomEvent).toHaveBeenCalledWith(
                'get_desktop_click',
                'dialog_desktop_version_promo',
            );
        });
    });

    it('sends no pageview while the dialog is closed', () => {
        mockState.settingsStore.isLinux = true;
        mockState.uiStore.isShownVpnBlockedErrorDetails = false;

        render(<VpnBlockedDetails />);

        expect(sendPageViewEvent).not.toHaveBeenCalled();
    });
});
