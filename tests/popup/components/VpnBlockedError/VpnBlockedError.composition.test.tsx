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
    type MockInstance,
} from 'vitest';
import {
    render,
    screen,
    fireEvent,
    cleanup,
} from '@testing-library/react';

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: vi.fn((key: string) => key),
    },
}));

vi.mock('../../../../src/common/messenger', () => ({
    messenger: {
        markRegionNoticeAsShown: vi.fn().mockResolvedValue(undefined),
    },
}));

// eslint-disable-next-line import/first
import { rootStore as rootStoreContext } from '../../../../src/popup/stores';
// eslint-disable-next-line import/first
import { RootStore } from '../../../../src/popup/stores/RootStore';
// eslint-disable-next-line import/first
import { VpnBlockedError } from '../../../../src/popup/components/VpnBlockedError';

/**
 * Store the rendered components read their flags from.
 */
let store: RootStore;

/**
 * Spy on the telemetry of the popup.
 */
let sendCustomEvent: MockInstance<typeof store.telemetryStore.sendCustomEvent>;

/**
 * Spy on the page views of the popup.
 */
let sendPageViewEvent: MockInstance<typeof store.telemetryStore.sendPageViewEvent>;

describe('VpnBlockedError composition', () => {
    beforeAll(() => {
        const appElement = document.createElement('div');
        document.body.appendChild(appElement);
        Modal.setAppElement(appElement);
    });

    beforeEach(() => {
        store = new RootStore();
        store.settingsStore.isLinux = true;
        store.uiStore.setShouldShowRegionNotice(true);
        sendCustomEvent = vi.spyOn(store.telemetryStore, 'sendCustomEvent').mockResolvedValue(undefined);
        sendPageViewEvent = vi.spyOn(store.telemetryStore, 'sendPageViewEvent').mockResolvedValue(undefined);
    });

    afterEach(() => {
        cleanup();
    });

    it('reports the home-screen notice and then the Linux dialog when the notice is opened', () => {
        render(
            <rootStoreContext.Provider value={store}>
                <VpnBlockedError isHomeScreenNotice />
            </rootStoreContext.Provider>,
        );

        expect(sendCustomEvent).toHaveBeenCalledWith(
            'switch_to_linux_notice_displayed',
            'home_screen',
        );
        expect(sendPageViewEvent).not.toHaveBeenCalled();

        fireEvent.click(screen.getByText('popup_vpn_blocked_error_notice_alt_linux'));

        expect(sendPageViewEvent).toHaveBeenCalledWith('switch_to_linux_modal');
        expect(screen.getByText('popup_vpn_blocked_error_details_title_linux')).toBeTruthy();
    });

    it('reports no notice display outside the home screen', () => {
        render(
            <rootStoreContext.Provider value={store}>
                <VpnBlockedError />
            </rootStoreContext.Provider>,
        );

        expect(sendCustomEvent).not.toHaveBeenCalled();
        expect(sendPageViewEvent).not.toHaveBeenCalled();
    });
});
