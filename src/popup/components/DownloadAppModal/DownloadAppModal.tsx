import React, { useContext } from 'react';
import Modal from 'react-modal';
import { observer } from 'mobx-react';

import { rootStore } from '../../stores';
import { navActions } from '../../../common/actions/navActions';
import { FORWARDER_URL_QUERIES } from '../../../background/config';
import { getForwarderUrl } from '../../../common/helpers';
import { log } from '../../../common/logger';
import { messenger } from '../../../common/messenger';
import { reactTranslator } from '../../../common/reactTranslator';
import { IconButton } from '../../../common/components/Icons';
import { useTelemetryPageViewEvent } from '../../../common/telemetry/useTelemetryPageViewEvent';
import { TelemetryActionName, TelemetryScreenName } from '../../../background/telemetry/telemetryEnums';
import { DownloadAppDialogAction } from '../../../common/desktopAppPromo';

import './download-app-modal.pcss';

/**
 * Download app dialog. AG-60996.
 *
 * Promotes the desktop app to free users on Windows and macOS after the second
 * successful connection. The dialog is shown once: any action on it dismisses it
 * for good.
 */
export const DownloadAppModal = observer(() => {
    const { uiStore, settingsStore, telemetryStore } = useContext(rootStore);

    const { isDownloadAppDialogVisible } = uiStore;
    const { forwarderDomain } = settingsStore;

    useTelemetryPageViewEvent(
        telemetryStore,
        TelemetryScreenName.DownloadAppModal,
        isDownloadAppDialogVisible,
    );

    /**
     * Closes the dialog and tells the background which action finished it, so it is
     * never displayed again — and so the menu promo indicator knows whether the user
     * already agreed to download the desktop app.
     *
     * @param action What the user did in the dialog.
     */
    const closeAndMarkAsDismissed = async (action: DownloadAppDialogAction): Promise<void> => {
        uiStore.closeDownloadAppDialog();
        try {
            await messenger.markDownloadAppDialogAsDismissed(action);
        } catch (e) {
            log.error('[vpn.DownloadAppModal]: failed to mark the dialog as dismissed', e);
        }
    };

    /**
     * Opens the given forwarder url in a new tab and marks the dialog as dismissed.
     *
     * @param query Forwarder url query to open.
     * @param action What the user did in the dialog.
     */
    const openForwarderUrl = async (query: string, action: DownloadAppDialogAction): Promise<void> => {
        await closeAndMarkAsDismissed(action);
        await navActions.openTab(getForwarderUrl(forwarderDomain, query));
    };

    const handleDownloadClick = async (): Promise<void> => {
        telemetryStore.sendCustomEvent(
            TelemetryActionName.DownloadAppClick,
            TelemetryScreenName.DownloadAppModal,
        );
        await openForwarderUrl(FORWARDER_URL_QUERIES.DOWNLOAD_NATIVE_APP, DownloadAppDialogAction.Download);
    };

    const handleWhyDesktopAppClick = async (): Promise<void> => {
        telemetryStore.sendCustomEvent(
            TelemetryActionName.WhyGetDesktopAppClick,
            TelemetryScreenName.DownloadAppModal,
        );
        await openForwarderUrl(FORWARDER_URL_QUERIES.COMPARE_NATIVE_APP_PROMO, DownloadAppDialogAction.Compare);
    };

    const handleClose = async (): Promise<void> => {
        telemetryStore.sendCustomEvent(
            TelemetryActionName.CloseDownloadAppClick,
            TelemetryScreenName.DownloadAppModal,
        );
        await closeAndMarkAsDismissed(DownloadAppDialogAction.Close);
    };

    if (!isDownloadAppDialogVisible) {
        return null;
    }

    return (
        <Modal
            isOpen={isDownloadAppDialogVisible}
            shouldCloseOnOverlayClick={false}
            onRequestClose={handleClose}
            className="modal download-app-modal"
            overlayClassName="modal__overlay"
        >
            <IconButton
                name="cross"
                className="close-icon-btn"
                onClick={handleClose}
            />

            <div className="download-app-modal__image" />

            <div className="modal__title download-app-modal__title">
                {reactTranslator.getMessage('popup_download_app_modal_title')}
            </div>

            <div className="download-app-modal__description">
                {reactTranslator.getMessage('popup_download_app_modal_description')}
            </div>

            <button
                type="button"
                className="button button--medium button--medium--wide button--green download-app-modal__button"
                onClick={handleDownloadClick}
            >
                {reactTranslator.getMessage('popup_download_app_modal_download_btn')}
            </button>

            <button
                type="button"
                className="button download-app-modal__link"
                onClick={handleWhyDesktopAppClick}
            >
                {reactTranslator.getMessage('popup_download_app_modal_why_desktop_app_link')}
            </button>
        </Modal>
    );
});
