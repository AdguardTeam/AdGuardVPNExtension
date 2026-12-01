import { useEffect } from 'react';

import {
    CUSTOM_DNS_ADDRESS_PARAMETER,
    CUSTOM_DNS_ANCHOR_NAME,
    CUSTOM_DNS_NAME_PARAMETER,
    CUSTOM_DNS_SOURCE_PARAMETER,
} from '../../common/constants';
import { log } from '../../common/logger';
import { RequestStatus } from '../stores/consts';

/**
 * Custom DNS request parsed from the options page URL.
 */
export interface CustomDnsData {
    /**
     * Requested name of the DNS server.
     */
    name: string;

    /**
     * Requested address of the DNS server.
     */
    address: string;

    /**
     * Hostname of the website that requested adding the DNS server; empty when unknown.
     */
    source: string;
}

/**
 * Custom React hook to parse the 'name', 'address' and 'source' query parameters of a custom DNS
 * request from the current URL. This hook is tied to a specific anchor (defined by
 * CUSTOM_DNS_ANCHOR_NAME) and requires the 'source' parameter, which marks the request as coming
 * from a website link rather than from the user.
 *
 * The request is decided only once the options data has settled, because the caller applies it based
 * on a state that is known only after the load: a request is either applied or dropped, never replayed
 * on a later load. The parameters are erased from the URL on both paths, including the paths that drop
 * the request.
 *
 * @param optionsDataStatus Status of the options data load. `Pending` leaves the request untouched,
 * `Done` hands it to the handler and `Error` drops it.
 * @param dnsDataHandler Handler called with the parsed request data.
 */
export const useCustomDnsFromQuery = (
    optionsDataStatus: RequestStatus,
    dnsDataHandler: (data: CustomDnsData) => void,
): void => {
    // Clear the custom DNS request parameters ('name', 'address' and 'source') from the URL
    const clearQueryString = (): void => {
        const searchParams = new URLSearchParams(window.location.search);

        searchParams.delete(CUSTOM_DNS_NAME_PARAMETER);
        searchParams.delete(CUSTOM_DNS_ADDRESS_PARAMETER);
        searchParams.delete(CUSTOM_DNS_SOURCE_PARAMETER);

        let newSearchString = searchParams.toString();
        newSearchString = newSearchString ? `?${newSearchString}` : '';

        const newUrl = `${window.location.origin}${window.location.pathname}${newSearchString}`;
        // Replace the entry so that Back and a reload do not reopen the prefilled dialog.
        window.history.replaceState({}, '', newUrl);
    };

    useEffect(() => {
        if (optionsDataStatus === RequestStatus.Pending) {
            return;
        }

        // Check if the URL contains the specific anchor
        if (window.location.hash !== `#${CUSTOM_DNS_ANCHOR_NAME}`) {
            return;
        }

        const searchParams = new URLSearchParams(window.location.search);
        const name = searchParams.get(CUSTOM_DNS_NAME_PARAMETER);
        const address = searchParams.get(CUSTOM_DNS_ADDRESS_PARAMETER);
        // The parameter is present only for requests that came from a website link.
        const source = searchParams.get(CUSTOM_DNS_SOURCE_PARAMETER);

        // Once the options data has settled the request is terminal: it is applied or dropped here and
        // is not kept in the URL, where a later load would replay it.
        clearQueryString();

        if (optionsDataStatus === RequestStatus.Error) {
            log.debug('[vpn.useQueryStringData]: options data failed to load, dropping the custom DNS request');
            return;
        }

        if (!name || !address || source === null) {
            // A link without the marker is either malformed or comes from a build that predates it.
            log.debug('[vpn.useQueryStringData]: incomplete custom DNS request in the url');
            return;
        }

        dnsDataHandler({ name, address, source });
    }, [optionsDataStatus]);
};
