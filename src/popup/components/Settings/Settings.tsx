import React, { useContext } from 'react';
import { observer } from 'mobx-react';

import classnames from 'classnames';

import { rootStore } from '../../stores';
import { useTelemetryPageViewEvent } from '../../../common/telemetry/useTelemetryPageViewEvent';
import { TelemetryScreenName } from '../../../background/telemetry/telemetryEnums';

import { GlobalControl } from './GlobalControl';
import { Status } from './Status';
import { BackgroundAnimation } from './BackgroundAnimation';

import './settings.pcss';

export const Settings = observer(() => {
    const {
        settingsStore,
        vpnStore,
        uiStore,
        telemetryStore,
    } = useContext(rootStore);

    const { isConnected } = settingsStore;

    const { premiumPromoEnabled, isPremiumToken } = vpnStore;

    const canSendTelemetry = !uiStore.isHomeScreenCovered;

    useTelemetryPageViewEvent(
        telemetryStore,
        TelemetryScreenName.HomeScreen,
        canSendTelemetry,
    );

    const settingsClass = classnames(
        'settings',
        { 'settings--active': isConnected },
        { 'settings--premium-promo': premiumPromoEnabled },
        { 'settings--trial': !isPremiumToken },
        { 'settings--feedback': !premiumPromoEnabled },
    );

    return (
        <div className={settingsClass}>
            <BackgroundAnimation />
            <div className="settings__animation-overlay" />
            <div className="settings__main">
                <Status />
                <GlobalControl />
            </div>
        </div>
    );
});
