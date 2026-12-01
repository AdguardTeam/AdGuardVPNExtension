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
    openTab: vi.fn(async () => undefined),
    markDownloadAppDialogAsDismissed: vi.fn(async () => undefined),
    sendCustomEvent: vi.fn(),
    sendPageViewEvent: vi.fn(),
    closeDownloadAppDialog: vi.fn(),
}));

const uiStoreBox = vi.hoisted(() => ({
    value: {
        isDownloadAppDialogVisible: false,
        closeDownloadAppDialog: mocks.closeDownloadAppDialog,
    },
}));

const settingsStoreBox = vi.hoisted(() => ({
    value: {
        forwarderDomain: 'forwarder.test',
    },
}));

const telemetryStoreBox = vi.hoisted(() => ({
    value: {
        sendCustomEvent: mocks.sendCustomEvent,
        sendPageViewEvent: mocks.sendPageViewEvent,
    },
}));

vi.mock('../../../../src/popup/stores', () => ({
    rootStore: React.createContext({
        uiStore: uiStoreBox.value,
        settingsStore: settingsStoreBox.value,
        telemetryStore: telemetryStoreBox.value,
    }),
}));

vi.mock('../../../../src/common/messenger', () => ({
    messenger: {
        markDownloadAppDialogAsDismissed: mocks.markDownloadAppDialogAsDismissed,
    },
}));

vi.mock('../../../../src/common/actions/navActions', () => ({
    navActions: {
        openTab: mocks.openTab,
    },
}));

vi.mock('../../../../src/common/reactTranslator', () => ({
    reactTranslator: {
        getMessage: (key: string) => key,
    },
}));

vi.mock('../../../../src/background/config', () => ({
    FORWARDER_URL_QUERIES: {
        DOWNLOAD_NATIVE_APP: 'action=download_native_app',
        COMPARE_NATIVE_APP_PROMO: 'action=compare_native_app_promo',
    },
}));

vi.mock('../../../../src/common/helpers', () => ({
    getForwarderUrl: (domain: string, query: string) => `https://${domain}/${query}`,
}));

// eslint-disable-next-line import/first
import { TelemetryActionName, TelemetryScreenName } from '../../../../src/background/telemetry/telemetryEnums';
// eslint-disable-next-line import/first
import { DownloadAppDialogAction } from '../../../../src/common/desktopAppPromo';
// eslint-disable-next-line import/first
import { DownloadAppModal } from '../../../../src/popup/components/DownloadAppModal/DownloadAppModal';

/**
 * Finds the dialog button by its label.
 *
 * @param container Rendered container.
 * @param text Button text; the translator is mocked, so it is the locale key.
 *
 * @returns Button element.
 */
const getButton = (container: HTMLElement, text: string): HTMLButtonElement => {
    const button = Array.from(container.querySelectorAll('button'))
        .find((element) => element.textContent === text);

    if (!button) {
        throw new Error(`Button "${text}" is not rendered`);
    }

    return button;
};

describe('DownloadAppModal', () => {
    beforeEach(() => {
        Modal.setAppElement(document.body);
        window.close = vi.fn();
        uiStoreBox.value.isDownloadAppDialogVisible = true;
    });

    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    describe('visibility', () => {
        it('renders nothing while the dialog is not visible', () => {
            uiStoreBox.value.isDownloadAppDialogVisible = false;

            const { baseElement } = render(<DownloadAppModal />);

            expect(baseElement.querySelector('.download-app-modal')).toBeNull();
            expect(baseElement.querySelector('.ReactModalPortal')).toBeNull();
        });

        it('renders the ticket copy with the download button and the comparison link', () => {
            const { baseElement } = render(<DownloadAppModal />);

            expect(baseElement.textContent).toContain('popup_download_app_modal_title');
            expect(baseElement.textContent).toContain('popup_download_app_modal_description');
            expect(baseElement.textContent).toContain('popup_download_app_modal_download_btn');
            expect(baseElement.textContent).toContain('popup_download_app_modal_why_desktop_app_link');
            expect(baseElement.querySelector('.download-app-modal__image')).not.toBeNull();
            // The dialog must be closed only by the cross: a scrim click is not a close.
            expect(baseElement.querySelector('.ReactModal__Overlay')).not.toBeNull();
        });
    });

    describe('pageview', () => {
        it('reports the download app modal screen while it is visible', () => {
            render(<DownloadAppModal />);

            expect(mocks.sendPageViewEvent).toHaveBeenCalledWith(TelemetryScreenName.DownloadAppModal);
        });

        it('does not report the screen while the dialog is hidden', () => {
            uiStoreBox.value.isDownloadAppDialogVisible = false;

            render(<DownloadAppModal />);

            expect(mocks.sendPageViewEvent).not.toHaveBeenCalled();
        });
    });

    describe('Download button', () => {
        it('sends download_app_click, finishes the dialog and opens the download page', async () => {
            const { baseElement } = render(<DownloadAppModal />);

            fireEvent.click(getButton(baseElement, 'popup_download_app_modal_download_btn'));

            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.DownloadAppClick,
                TelemetryScreenName.DownloadAppModal,
            );
            expect(TelemetryActionName.DownloadAppClick).toBe('download_app_click');
            expect(mocks.markDownloadAppDialogAsDismissed).toHaveBeenCalledWith(DownloadAppDialogAction.Download);
            expect(mocks.closeDownloadAppDialog).toHaveBeenCalledTimes(1);
            await vi.waitFor(() => {
                expect(mocks.openTab).toHaveBeenCalledWith('https://forwarder.test/action=download_native_app');
            });
        });

        it('finishes the dialog before the tab opens, so a popup close cannot lose it', async () => {
            const { baseElement } = render(<DownloadAppModal />);

            fireEvent.click(getButton(baseElement, 'popup_download_app_modal_download_btn'));
            await vi.waitFor(() => {
                expect(mocks.openTab).toHaveBeenCalledTimes(1);
            });

            expect(mocks.markDownloadAppDialogAsDismissed.mock.invocationCallOrder[0])
                .toBeLessThan(mocks.openTab.mock.invocationCallOrder[0]);
        });
    });

    describe('"Why get the desktop app?" link', () => {
        it('sends why_get_desktop_app_click, finishes the dialog and opens the comparison page', async () => {
            const { baseElement } = render(<DownloadAppModal />);

            fireEvent.click(getButton(baseElement, 'popup_download_app_modal_why_desktop_app_link'));

            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.WhyGetDesktopAppClick,
                TelemetryScreenName.DownloadAppModal,
            );
            expect(TelemetryActionName.WhyGetDesktopAppClick).toBe('why_get_desktop_app_click');
            // The comparison link must not suppress the menu promo indicator.
            expect(mocks.markDownloadAppDialogAsDismissed).toHaveBeenCalledWith(DownloadAppDialogAction.Compare);
            await vi.waitFor(() => {
                expect(mocks.openTab).toHaveBeenCalledWith('https://forwarder.test/action=compare_native_app_promo');
            });
        });
    });

    describe('cross', () => {
        it('sends close_download_app_click, finishes the dialog and opens nothing', async () => {
            const { baseElement } = render(<DownloadAppModal />);

            fireEvent.click(baseElement.querySelector('.close-icon-btn') as HTMLElement);

            expect(mocks.sendCustomEvent).toHaveBeenCalledWith(
                TelemetryActionName.CloseDownloadAppClick,
                TelemetryScreenName.DownloadAppModal,
            );
            expect(TelemetryActionName.CloseDownloadAppClick).toBe('close_download_app_click');
            expect(mocks.markDownloadAppDialogAsDismissed).toHaveBeenCalledWith(DownloadAppDialogAction.Close);
            expect(mocks.closeDownloadAppDialog).toHaveBeenCalledTimes(1);
            await vi.waitFor(() => {
                expect(mocks.markDownloadAppDialogAsDismissed).toHaveBeenCalledTimes(1);
            });
            expect(mocks.openTab).not.toHaveBeenCalled();
        });
    });
});
