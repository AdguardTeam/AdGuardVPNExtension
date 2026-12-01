import React, { useContext, useEffect, useRef } from 'react';
import { observer } from 'mobx-react';

import cn from 'classnames';

import { rootStore } from '../../stores';
import { Icon, IconButton } from '../../../common/components/Icons';
import { translator } from '../../../common/translator';
import { TelemetryActionName, TelemetryScreenName } from '../../../background/telemetry/telemetryEnums';

import './vpn-blocked-notice.pcss';

/**
 * Display actions of the notice. Every one of them is reported on the home
 * screen, so a wrong screen does not type-check.
 */
type NoticeDisplayedActionName = TelemetryActionName.CantConnectNoticeDisplayed
| TelemetryActionName.SwitchToDesktopNoticeDisplayed
| TelemetryActionName.SwitchToLinuxNoticeDisplayed;

/**
 * Props of the {@link VpnBlockedNotice} component.
 */
interface VpnBlockedNoticeProps {
    /**
     * Whether the display of the notice is reported to telemetry. Set for the
     * notice on the home screen only, because that is the screen the telemetry
     * table describes.
     */
    shouldReportDisplay?: boolean;
}

/**
 * Component to display notice about connection error.
 * Shows different message for users in affected regions.
 */
export const VpnBlockedNotice = observer(({ shouldReportDisplay = false }: VpnBlockedNoticeProps) => {
    const {
        uiStore,
        settingsStore,
        telemetryStore,
    } = useContext(rootStore);

    const { shouldShowRegionNotice } = uiStore;
    const {
        isLinux,
        isAndroidBrowser,
    } = settingsStore;

    /**
     * Closes the error notice by changing the flag in the uiStore.
     */
    const closeNotice = (): void => {
        uiStore.closeVpnBlockedErrorNotice();
    };

    /**
     * Opens connection error details by changing the flag in the uiStore.
     */
    const openDetails = (): void => {
        uiStore.openVpnBlockedErrorDetails();
    };

    /**
     * Resolves what the notice shows for the current user: the text and the
     * telemetry action that reports the display of this variant.
     *
     * The Android browser variant is not described in the telemetry table,
     * so its display is not reported and the action is `null`.
     *
     * @returns Notice text and the display action; the action is `null` when
     * the display is not reported.
     */
    const getNoticeContent = (): { message: string; displayedActionName: NoticeDisplayedActionName | null } => {
        if (!shouldShowRegionNotice) {
            return {
                message: translator.getMessage('popup_vpn_blocked_error_notice'),
                displayedActionName: TelemetryActionName.CantConnectNoticeDisplayed,
            };
        }

        if (isLinux) {
            return {
                message: translator.getMessage('popup_vpn_blocked_error_notice_alt_linux'),
                displayedActionName: TelemetryActionName.SwitchToLinuxNoticeDisplayed,
            };
        }

        if (isAndroidBrowser) {
            return {
                message: translator.getMessage('popup_vpn_blocked_error_notice_alt_mobile'),
                displayedActionName: null,
            };
        }

        return {
            message: translator.getMessage('popup_vpn_blocked_error_notice_alt'),
            displayedActionName: TelemetryActionName.SwitchToDesktopNoticeDisplayed,
        };
    };

    const { message, displayedActionName } = getNoticeContent();

    /**
     * Whether the home screen is on top. A change of this flag re-runs the
     * effect, so a notice uncovered by a closed dialog is reported too.
     */
    const { isHomeScreenCovered } = uiStore;

    /**
     * The notice is reported once per appearance: a dialog that covers and then
     * uncovers it must not count as a second one.
     */
    const hasReportedDisplay = useRef(false);

    /**
     * A new home screen view mounts the notice again, so each appearance of the
     * notice on the home screen is reported, not only the first one per session.
     *
     * The flags are read here, after the render that mounted the notice: the
     * connect button closes the notice during its own render when the
     * connection is up, and it also reopens the notice while a dialog covers
     * it. Reporting on mount alone would count notices the user never sees.
     */
    useEffect(() => {
        const isNoticeVisible = uiStore.isShownVpnBlockedErrorNotice
            && !uiStore.isHomeScreenCovered;

        if (hasReportedDisplay.current || !shouldReportDisplay || !displayedActionName || !isNoticeVisible) {
            return;
        }

        hasReportedDisplay.current = true;
        telemetryStore.sendCustomEvent(displayedActionName, TelemetryScreenName.HomeScreen);
    }, [shouldReportDisplay, displayedActionName, telemetryStore, isHomeScreenCovered]);

    return (
        <div className="vpn-blocked-notice">
            <span className="vpn-blocked-notice__warning-icon">
                <Icon name="warning" />
            </span>

            <IconButton
                name="cross"
                className="vpn-blocked-notice__close-btn"
                onClick={closeNotice}
            />

            <button
                type="button"
                className={cn(
                    'vpn-blocked-notice__details-link',
                    shouldShowRegionNotice && 'vpn-blocked-notice__details-link--no-underline',
                )}
                onClick={openDetails}
            >
                {message}
            </button>
        </div>
    );
});
