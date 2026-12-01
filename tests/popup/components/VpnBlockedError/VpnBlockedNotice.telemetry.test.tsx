import React from 'react';
import { observer } from 'mobx-react';

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
    type MockInstance,
} from 'vitest';
import { render, cleanup, act } from '@testing-library/react';

vi.mock('../../../../src/common/messenger', () => ({
    messenger: { markRegionNoticeAsShown: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: vi.fn((key: string) => key),
    },
}));

// eslint-disable-next-line import/first
import { rootStore as rootStoreContext } from '../../../../src/popup/stores';
// eslint-disable-next-line import/first
import { RootStore } from '../../../../src/popup/stores/RootStore';
// eslint-disable-next-line import/first
import { VpnBlockedNotice } from '../../../../src/popup/components/VpnBlockedError/VpnBlockedNotice';

/**
 * Store the rendered notice reads its flags from.
 */
let store: RootStore;

/**
 * Spy on the telemetry the notice sends.
 */
let sendCustomEvent: MockInstance<typeof store.telemetryStore.sendCustomEvent>;

/**
 * Renders the notice with the popup stores attached.
 *
 * @param shouldReportDisplay Whether the notice is the home screen one.
 *
 * @returns Render result.
 */
const renderNotice = (shouldReportDisplay = true) => render(
    <rootStoreContext.Provider value={store}>
        <VpnBlockedNotice shouldReportDisplay={shouldReportDisplay} />
    </rootStoreContext.Provider>,
);

/**
 * Renders the notice the way the popup wrapper does: it exists only while its
 * visibility flag is set, so closing the notice unmounts it.
 */
const NoticeGate = observer(() => {
    if (!store.uiStore.isShownVpnBlockedErrorNotice) {
        return null;
    }

    return (
        <rootStoreContext.Provider value={store}>
            <VpnBlockedNotice shouldReportDisplay />
        </rootStoreContext.Provider>
    );
});

describe('VpnBlockedNotice telemetry', () => {
    beforeEach(() => {
        store = new RootStore();
        sendCustomEvent = vi.spyOn(store.telemetryStore, 'sendCustomEvent').mockResolvedValue(undefined);
    });

    afterEach(() => {
        cleanup();
    });

    it('sends cant_connect_notice_displayed and shows the connection text', () => {
        const { container } = renderNotice();

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);
        expect(sendCustomEvent).toHaveBeenCalledWith(
            'cant_connect_notice_displayed',
            'home_screen',
        );
        expect(container.textContent).toBe('popup_vpn_blocked_error_notice');
    });

    it('sends switch_to_linux_notice_displayed and shows the Linux text', () => {
        store.uiStore.setShouldShowRegionNotice(true);
        store.settingsStore.isLinux = true;

        const { container } = renderNotice();

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);
        expect(sendCustomEvent).toHaveBeenCalledWith(
            'switch_to_linux_notice_displayed',
            'home_screen',
        );
        expect(container.textContent).toBe('popup_vpn_blocked_error_notice_alt_linux');
    });

    it('sends switch_to_desktop_notice_displayed and shows the desktop text', () => {
        store.uiStore.setShouldShowRegionNotice(true);

        const { container } = renderNotice();

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);
        expect(sendCustomEvent).toHaveBeenCalledWith(
            'switch_to_desktop_notice_displayed',
            'home_screen',
        );
        expect(container.textContent).toBe('popup_vpn_blocked_error_notice_alt');
    });

    it('sends no event for the Android browser variant', () => {
        store.uiStore.setShouldShowRegionNotice(true);
        store.settingsStore.isAndroidBrowser = true;

        const { container } = renderNotice();

        expect(sendCustomEvent).not.toHaveBeenCalled();
        expect(container.textContent).toBe('popup_vpn_blocked_error_notice_alt_mobile');
    });

    it('sends no event when the notice is not on the home screen', () => {
        renderNotice(false);

        expect(sendCustomEvent).not.toHaveBeenCalled();
    });

    it('sends no event when the connect button closes the notice during the same render', () => {
        /**
         * Mirrors the connect button: it closes the notice from its own render
         * while the connection is up, so the notice mounts and is dropped before
         * the user ever sees it.
         */
        const ConnectButtonThatClosesTheNotice = () => {
            if (store.uiStore.isShownVpnBlockedErrorNotice) {
                store.uiStore.closeVpnBlockedErrorNotice();
            }
            return null;
        };

        render(
            <rootStoreContext.Provider value={store}>
                <VpnBlockedNotice shouldReportDisplay />
                <ConnectButtonThatClosesTheNotice />
            </rootStoreContext.Provider>,
        );

        expect(sendCustomEvent).not.toHaveBeenCalled();
    });

    it('sends no event while the switch-to-Linux dialog covers the notice', () => {
        store.uiStore.openVpnBlockedErrorDetails();
        store.uiStore.openVpnBlockedErrorNotice();

        renderNotice();

        expect(sendCustomEvent).not.toHaveBeenCalled();
    });

    it('sends no event while the rate dialog covers the home screen', () => {
        store.authStore.showRateModal = true;

        renderNotice();

        expect(sendCustomEvent).not.toHaveBeenCalled();
    });

    it('sends the event when the rate dialog closes', () => {
        store.authStore.showRateModal = true;

        renderNotice();

        expect(sendCustomEvent).not.toHaveBeenCalled();

        act(() => {
            store.authStore.setShouldShowRateModal(false);
        });

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);
        expect(sendCustomEvent).toHaveBeenCalledWith(
            'cant_connect_notice_displayed',
            'home_screen',
        );
    });

    it('reports one display when an overlay covers and uncovers the mounted notice', () => {
        renderNotice();

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);

        act(() => {
            store.authStore.setShouldShowRateModal(true);
        });

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);

        act(() => {
            store.authStore.setShouldShowRateModal(false);
        });

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);
    });

    it('sends the event when closing the dialog uncovers a reopened notice', () => {
        render(<NoticeGate />);

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);

        act(() => {
            store.uiStore.openVpnBlockedErrorDetails();
        });

        act(() => {
            store.uiStore.openVpnBlockedErrorNotice();
        });

        expect(sendCustomEvent).toHaveBeenCalledTimes(1);

        act(() => {
            store.uiStore.closeVpnBlockedErrorDetails();
        });

        expect(sendCustomEvent).toHaveBeenCalledTimes(2);
        expect(sendCustomEvent).toHaveBeenNthCalledWith(
            2,
            'cant_connect_notice_displayed',
            'home_screen',
        );
    });

    it('sends the event again when the home screen is shown again', () => {
        const first = renderNotice();
        first.unmount();

        renderNotice();

        expect(sendCustomEvent).toHaveBeenCalledTimes(2);
        expect(sendCustomEvent).toHaveBeenNthCalledWith(
            2,
            'cant_connect_notice_displayed',
            'home_screen',
        );
    });
});
