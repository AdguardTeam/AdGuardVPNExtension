import React, { useContext } from 'react';
import { observer } from 'mobx-react';

import { rootStore } from '../../stores';

import { VpnBlockedNotice } from './VpnBlockedNotice';
import { VpnBlockedDetails } from './VpnBlockedDetails';

/**
 * Props of the {@link VpnBlockedError} component.
 */
interface VpnBlockedErrorProps {
    /**
     * Whether the notice is rendered on the home screen. The telemetry table
     * defines the display events for the home screen only, so the notice
     * reports its display only when this flag is set.
     */
    isHomeScreenNotice?: boolean;
}

export const VpnBlockedError = observer(({ isHomeScreenNotice = false }: VpnBlockedErrorProps) => {
    const { uiStore } = useContext(rootStore);

    const { isShownVpnBlockedErrorNotice, isShownVpnBlockedErrorDetails } = uiStore;

    return (
        <>
            {isShownVpnBlockedErrorNotice && <VpnBlockedNotice shouldReportDisplay={isHomeScreenNotice} />}
            {isShownVpnBlockedErrorDetails && <VpnBlockedDetails />}
        </>
    );
});
