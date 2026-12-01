import React, { useContext } from 'react';
import Modal from 'react-modal';
import { observer } from 'mobx-react';

import { FORWARDER_URL_QUERIES } from '../../../background/config';
import { getForwarderUrl } from '../../../common/helpers';
import { translator } from '../../../common/translator';
import { navActions } from '../../../common/actions/navActions';
import { rootStore } from '../../stores';
import { useTelemetryPageViewEvent } from '../../../common/telemetry/useTelemetryPageViewEvent';
import { IconButton } from '../../../common/components/Icons';
import { TelemetryActionName, TelemetryScreenName } from '../../../background/telemetry/telemetryEnums';

import './vpn-blocked-details.pcss';

/**
 * Buttons and closes of the dialog that report a telemetry action.
 */
enum DialogActionName {
    HowToInstall = 'howToInstall',
    Later = 'later',
    Close = 'close',
}

/**
 * Actions of the Linux dialog. Their screen is fixed by
 * `TelemetryActionToScreenMap`.
 */
const LINUX_DIALOG_ACTIONS: {
    [DialogActionName.HowToInstall]: TelemetryActionName.SwitchToLinuxHowToInstallClick;
    [DialogActionName.Later]: TelemetryActionName.SwitchToLinuxLaterClick;
    [DialogActionName.Close]: TelemetryActionName.CloseSwitchToLinuxClick;
} = {
    [DialogActionName.HowToInstall]: TelemetryActionName.SwitchToLinuxHowToInstallClick,
    [DialogActionName.Later]: TelemetryActionName.SwitchToLinuxLaterClick,
    [DialogActionName.Close]: TelemetryActionName.CloseSwitchToLinuxClick,
};

/**
 * Actions of the dialog on other systems, unchanged by the Linux variants.
 */
const DESKTOP_DIALOG_ACTIONS: {
    [DialogActionName.HowToInstall]: TelemetryActionName.GetDesktopClick;
    [DialogActionName.Later]: TelemetryActionName.DeclineDesktopClick;
    [DialogActionName.Close]: TelemetryActionName.DeclineDesktopClick;
} = {
    [DialogActionName.HowToInstall]: TelemetryActionName.GetDesktopClick,
    [DialogActionName.Later]: TelemetryActionName.DeclineDesktopClick,
    [DialogActionName.Close]: TelemetryActionName.DeclineDesktopClick,
};

/**
 * Component for displaying connection error details.
 */
export const VpnBlockedDetails = observer(() => {
    const {
        uiStore,
        settingsStore,
        telemetryStore,
    } = useContext(rootStore);

    const isOpen = uiStore.isShownVpnBlockedErrorDetails;

    const {
        forwarderDomain,
        isLinux,
        isAndroidBrowser,
    } = settingsStore;

    /**
     * Linux users get a dedicated screen in the telemetry table, other users
     * keep the desktop version promo screen.
     */
    const screenName = isLinux
        ? TelemetryScreenName.SwitchToLinuxModal
        : TelemetryScreenName.DialogDesktopVersionPromo;

    useTelemetryPageViewEvent(telemetryStore, screenName, isOpen);

    /**
     * Reports an action of the dialog on the screen of its variant.
     *
     * Each variant is read separately so the action and the screen stay tied by
     * `TelemetryActionToScreenMap` instead of widening to the union of both.
     *
     * @param action Button or close that was used.
     */
    const sendDialogEvent = (action: DialogActionName): void => {
        if (isLinux) {
            telemetryStore.sendCustomEvent(
                LINUX_DIALOG_ACTIONS[action],
                TelemetryScreenName.SwitchToLinuxModal,
            );
            return;
        }

        telemetryStore.sendCustomEvent(
            DESKTOP_DIALOG_ACTIONS[action],
            TelemetryScreenName.DialogDesktopVersionPromo,
        );
    };

    const openDownloadPage = (): void => {
        sendDialogEvent(DialogActionName.HowToInstall);
        const forwarderQuery = isLinux
            ? FORWARDER_URL_QUERIES.VPN_BLOCKED_GET_APP_LINUX
            : FORWARDER_URL_QUERIES.VPN_BLOCKED_GET_APP;
        navActions.openTab(getForwarderUrl(forwarderDomain, forwarderQuery));
    };

    /**
     * Closes the dialog when the cross, the overlay or the Esc key is used.
     */
    const handleCloseClick = (): void => {
        sendDialogEvent(DialogActionName.Close);
        uiStore.closeVpnBlockedErrorDetails();
    };

    /**
     * Closes the dialog when the "Later" button is used.
     */
    const handleLaterClick = (): void => {
        sendDialogEvent(DialogActionName.Later);
        uiStore.closeVpnBlockedErrorDetails();
    };

    /**
     * Gets the appropriate title message based on OS.
     *
     * @returns Translated title message.
     */
    const getTitleMessage = (): string => {
        if (isLinux) {
            return translator.getMessage('popup_vpn_blocked_error_details_title_linux');
        }
        if (isAndroidBrowser) {
            return translator.getMessage('popup_vpn_blocked_error_details_title_mobile');
        }
        return translator.getMessage('popup_vpn_blocked_error_details_title');
    };

    /**
     * Gets the appropriate description message based on OS.
     *
     * @returns Translated description message.
     */
    const getDescriptionMessage = (): string => {
        if (isLinux) {
            return translator.getMessage('popup_vpn_blocked_error_details_description_linux');
        }
        if (isAndroidBrowser) {
            return translator.getMessage('popup_vpn_blocked_error_details_description_mobile');
        }
        return translator.getMessage('popup_vpn_blocked_error_details_description');
    };

    /**
     * Gets the appropriate button message based on OS.
     *
     * @returns Translated button text.
     */
    const getButtonMessage = (): string => {
        if (isLinux) {
            return translator.getMessage('popup_vpn_blocked_error_details_get_app_button_linux');
        }
        return translator.getMessage('popup_vpn_blocked_error_details_get_app_button');
    };

    return (
        <Modal
            isOpen={isOpen}
            className="modal vpn-blocked-details"
            shouldCloseOnOverlayClick
            overlayClassName="modal__overlay"
            onRequestClose={handleCloseClick}
        >
            <IconButton
                name="cross"
                className="close-icon-btn"
                onClick={handleCloseClick}
            />

            <div className="vpn-blocked-details__image" />

            <div className="modal__title vpn-blocked-details__title">
                {getTitleMessage()}
            </div>
            <div className="vpn-blocked-details__description">
                {getDescriptionMessage()}
            </div>

            <button
                type="button"
                className="button button--medium button--medium--wide button--green vpn-blocked-details__button"
                onClick={openDownloadPage}
            >
                {getButtonMessage()}
            </button>
            <button
                type="button"
                className="button button--medium button--medium--wide button--outline-secondary vpn-blocked-details__button"
                onClick={handleLaterClick}
            >
                {translator.getMessage('popup_vpn_blocked_error_details_later_button')}
            </button>
        </Modal>
    );
});
