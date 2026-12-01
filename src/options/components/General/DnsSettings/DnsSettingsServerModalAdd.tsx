import React, { useContext } from 'react';
import { observer } from 'mobx-react';

import { rootStore } from '../../../stores';
import { type CustomDnsRequest } from '../../../stores/DnsStore';
import { getForwarderUrl } from '../../../../common/helpers';
import { reactTranslator } from '../../../../common/reactTranslator';
import { translator } from '../../../../common/translator';
import { useTelemetryPageViewEvent } from '../../../../common/telemetry/useTelemetryPageViewEvent';
import { TelemetryActionName, TelemetryScreenName } from '../../../../background/telemetry/telemetryEnums';
import { FORWARDER_URL_QUERIES } from '../../../../background/config';

import { DnsSettingsServerModal, type DnsSettingsServerModalError } from './DnsSettingsServerModal';
import {
    normalizeDnsServerName,
    normalizeDnsServerAddress,
    validateDnsServerName,
    validateDnsServerAddress,
} from './validate';

/**
 * Builds the sentence that tells the user which website asked for the server.
 *
 * The hostname is emitted in bold, as the message marks it with a `b` tag.
 *
 * @param request Request of the website, or `null` when the dialog was opened by the user.
 * @returns Localized sentence, or `null` when there is no request to describe.
 */
const getRequestedByMessage = (request: CustomDnsRequest | null): React.ReactNode => {
    if (!request) {
        return null;
    }

    if (!request.host) {
        return translator.getMessage('settings_dns_add_custom_server_requested_by_website');
    }

    return reactTranslator.getMessage(
        'settings_dns_add_custom_server_requested_by_hostname',
        { hostname: request.host },
    );
};

/**
 * Add custom DNS server modal component.
 */
export const DnsSettingsServerModalAdd = observer(() => {
    const { settingsStore, dnsStore, telemetryStore } = useContext(rootStore);

    const {
        forwarderDomain,
    } = settingsStore;

    const {
        dnsServerToEdit, customDnsServers, customDnsRequest,
    } = dnsStore;

    const isOpen = dnsStore.isCustomDnsModalOpen && !dnsServerToEdit;

    useTelemetryPageViewEvent(
        telemetryStore,
        TelemetryScreenName.DialogAddCustomDns,
        isOpen,
    );

    const adguardKnownDnsKbUrl = getForwarderUrl(
        forwarderDomain,
        FORWARDER_URL_QUERIES.ADGUARD_DNS_PROVIDERS_KB,
    );

    const requestedByMessage = getRequestedByMessage(customDnsRequest);

    const handleSubmit = async (
        dnsServerName: string,
        dnsServerAddress: string,
    ): Promise<DnsSettingsServerModalError | null> => {
        // Normalize and validate DNS server name
        const normalizedDnsServerName = normalizeDnsServerName(dnsServerName);
        const dnsServerNameError = validateDnsServerName(normalizedDnsServerName);

        // Normalize and validate DNS server address
        const normalizedDnsServerAddress = normalizeDnsServerAddress(dnsServerAddress);
        const dnsServerAddressError = validateDnsServerAddress(customDnsServers, normalizedDnsServerAddress);

        // If there are errors, return them
        if (dnsServerNameError || dnsServerAddressError) {
            return {
                dnsServerNameError,
                dnsServerAddressError,
            };
        }

        // Send telemetry event only if fields are valid
        telemetryStore.sendCustomEvent(
            TelemetryActionName.SaveCustomDnsClick,
            TelemetryScreenName.DialogAddCustomDns,
        );

        await dnsStore.addCustomDnsServer(
            normalizedDnsServerName,
            normalizedDnsServerAddress,
        );

        return null;
    };

    return (
        <DnsSettingsServerModal
            title={translator.getMessage('settings_dns_add_custom_server')}
            description={(
                <>
                    {customDnsRequest && (
                        <div className="dns-settings__website-request">
                            <div>
                                {requestedByMessage}
                            </div>
                            <br />
                            <div>
                                {reactTranslator.getMessage(
                                    'settings_dns_add_custom_server_requested_address',
                                    { address: customDnsRequest.address },
                                )}
                            </div>
                        </div>
                    )}
                    <a href={adguardKnownDnsKbUrl} target="_blank" rel="noreferrer">
                        {translator.getMessage('settings_dns_add_custom_server_info')}
                    </a>
                </>
            )}
            submitBtnTitle={translator.getMessage('settings_dns_add_custom_server_save_and_select')}
            isOpen={isOpen}
            onSubmit={handleSubmit}
        />
    );
});
