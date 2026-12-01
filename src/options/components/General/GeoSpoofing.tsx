import React, { useContext, useRef } from 'react';
import { observer } from 'mobx-react';

import { TelemetryActionName, TelemetryScreenName } from '../../../background/telemetry/telemetryEnums';
import { translator } from '../../../common/translator';
import { messenger } from '../../../common/messenger';
import { log } from '../../../common/logger';
import { Permissions } from '../../../common/permissions';
import { rootStore } from '../../stores';
import { ControlsSwitch } from '../ui/Controls';

interface GeoSpoofingProps {
    /**
     * Profile ID to read/write geolocation spoofing setting for.
     */
    profileId: string;

    /**
     * Whether the component is rendered inside a profile context.
     */
    isProfileContext: boolean;
}

/**
 * Toggle for per-profile geolocation spoofing ("Hide precise location").
 */
export const GeoSpoofing = observer(({ profileId, isProfileContext }: GeoSpoofingProps) => {
    const { profilesStore, telemetryStore } = useContext(rootStore);
    const pendingRef = useRef(false);

    const isActive = profilesStore.geoSpoofingCache[profileId] ?? false;

    const handleToggle = async (): Promise<void> => {
        if (pendingRef.current) {
            return;
        }
        pendingRef.current = true;
        try {
            const newValue = !isActive;

            // Chromium needs the optional `scripting` permission to register
            // the MAIN-world script. The request must stay the first await so
            // it runs within the click's user gesture.
            if (newValue && Permissions.isScriptingPermissionOptional()) {
                const isGranted = await Permissions.requestScriptingPermission();
                if (!isGranted) {
                    log.debug('[vpn.GeoSpoofing]: The scripting permission was declined, geo spoofing stays off');
                    return;
                }
            }

            const screenName = isProfileContext
                ? TelemetryScreenName.ProfileSettingsScreen
                : TelemetryScreenName.GeneralSettingsScreen;

            if (newValue) {
                telemetryStore.sendCustomEvent(
                    TelemetryActionName.EnableGeoSpoofingClick,
                    screenName,
                );
            }

            await messenger.setProfileGeoSpoofing(profileId, newValue);
            profilesStore.updateGeoSpoofingCache(profileId, newValue);
        } catch (e) {
            log.error('[vpn.GeoSpoofing]: Failed to toggle geo spoofing', e);
        } finally {
            pendingRef.current = false;
        }
    };

    return (
        <ControlsSwitch
            title={translator.getMessage('settings_geo_spoofing_label')}
            description={translator.getMessage('settings_geo_spoofing_desc')}
            isActive={isActive}
            onToggle={handleToggle}
        />
    );
});
