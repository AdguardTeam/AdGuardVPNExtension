import { CUSTOM_DNS_ADDRESS_PARAMETER, CUSTOM_DNS_NAME_PARAMETER, MessageType } from '../common/constants';
import { log } from '../common/logger';

const CUSTOM_PROTOCOL = 'adguardvpnext:';

// @ts-ignore
// eslint-disable-next-line @typescript-eslint/no-use-before-define
const browser = chrome || browser;

/**
 * Gets the subscription parameters 'name' and 'address' from the specified URL.
 *
 * `URLSearchParams` already decodes the values, so they are returned as is.
 *
 * @param url The URL containing the subscription parameters.
 * @returns Object with the 'name' and 'address' parameters; a field is `null` when the parameter
 * is absent.
 */
export const getSubscriptionParams = (url: string): { name: string | null, address: string | null } => {
    let urlObject: URL;
    try {
        urlObject = new URL(url);
    } catch (e) {
        log.error(`[vpn.custom-dns-links]: Failed to parse URL: ${url}, due to error: ${e}`);
        return { name: null, address: null };
    }
    const params = new URLSearchParams(urlObject.search);

    return {
        name: params.get(CUSTOM_DNS_NAME_PARAMETER),
        address: params.get(CUSTOM_DNS_ADDRESS_PARAMETER),
    };
};

/**
 * Handles a click on a link with the custom protocol and asks the background to handle it.
 *
 * Only clicks produced by the user agent are handled: a page script can dispatch a click on a link
 * it has created, and such a request must not reach the settings page. A handled click also sends
 * the hostname of the page that produced it.
 *
 * @param event The mouse event object associated with the link click.
 * @returns A Promise that resolves to void.
 */
const onLinkClicked = async (event: MouseEvent): Promise<void> => {
    if (!event.isTrusted) {
        return;
    }

    if (event.button === 2) {
        // ignore right-click
        return;
    }

    const { target } = event;

    if (!(target instanceof HTMLAnchorElement) || target.protocol !== CUSTOM_PROTOCOL) {
        return;
    }

    event.preventDefault();
    event.stopPropagation();

    const subParams = getSubscriptionParams(target.href);

    const address = subParams.address?.trim();
    const name = (subParams.name || address)?.trim();

    if (!address) {
        return;
    }

    await browser.runtime.sendMessage({
        type: MessageType.HANDLE_CUSTOM_DNS_LINK,
        data: {
            address,
            name,
            source: window.location.hostname,
        },
    });
};

const main = (): void => {
    document.addEventListener('click', onLinkClicked);
};

main();
