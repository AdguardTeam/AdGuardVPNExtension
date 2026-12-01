import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
} from 'vitest';

import { MessageType } from '../../src/common/constants';
import { getSubscriptionParams } from '../../src/content-scripts/custom-dns-links';

/**
 * Spy on the click listener registration the content script performs on import.
 *
 * The script registers it while its module is evaluated, so the spy must be installed before the
 * import runs; `vi.hoisted` is the only place that executes earlier than that. The spy keeps the
 * original implementation, so the listener is registered for real.
 */
const addEventListenerSpy = vi.hoisted(() => vi.spyOn(document, 'addEventListener'));

/**
 * Takes the click listener the content script registered on import.
 *
 * @returns The registered listener.
 */
const getRegisteredClickListener = (): EventListener => {
    const registration = addEventListenerSpy.mock.calls.find(([type]) => type === 'click');
    const listener = registration?.[1];

    if (typeof listener !== 'function') {
        throw new Error('the content script did not register a click listener');
    }

    return listener;
};

/**
 * Request link used by the site buttons.
 */
const VALID_HREF = 'adguardvpnext:add_dns_server?address=tls://dns.adguard.com&name=AdGuard';

/**
 * Link format built by `getVpnExtConnectLink` of the DNS website and rendered as a plain anchor.
 */
const DNS_WEBSITE_HREF = 'adguardvpnext:add_dns_server?address=tls%3A%2F%2Ff3750181.d.adguard.ch%2Fdns-query&name=AdGuard%20Personal%20DNS';

/**
 * Creates an anchor element with the given href.
 *
 * @param href Anchor href.
 * @returns Anchor element.
 */
const createLink = (href: string): HTMLAnchorElement => {
    const link = document.createElement('a');
    link.href = href;
    return link;
};

/**
 * Builds a click event over the given target with a chosen trust flag.
 *
 * `isTrusted` is a read-only property that only the user agent can set, and jsdom defines it as a
 * non-configurable own property, so a synthetic `MouseEvent` cannot carry `true`. The object below
 * carries the fields the handler reads; it is the only way to hand the listener a trusted event.
 *
 * @param target Event target.
 * @param options Trust flag and mouse button.
 * @returns Click event.
 */
const createClickEvent = (
    target: EventTarget,
    { isTrusted = true, button = 0 }: { isTrusted?: boolean, button?: number } = {},
): MouseEvent => {
    let defaultPrevented = false;
    const handler = {
        isTrusted,
        button,
        target,
        preventDefault: () => {
            defaultPrevented = true;
        },
        stopPropagation: () => {},
        get defaultPrevented() {
            return defaultPrevented;
        },
    };

    return handler as unknown as MouseEvent;
};

describe('getSubscriptionParams', () => {
    it('extracts urls correctly', () => {
        expect(getSubscriptionParams('adguardvpnext:add_dns_server?address=tls://dns.adguard.com&name=AdGuard'))
            .toEqual({ name: 'AdGuard', address: 'tls://dns.adguard.com' });
        expect(getSubscriptionParams('adguardvpnext:add_dns_server?address=tls%3A%2F%2Fdns.adguard.com&name=AdGuard'))
            .toEqual({ name: 'AdGuard', address: 'tls://dns.adguard.com' });

        expect(getSubscriptionParams('adguardvpnext:add_dns_server?address=https://dns.adguard.com/dns-query&name=AdGuard DoH'))
            .toEqual({ name: 'AdGuard DoH', address: 'https://dns.adguard.com/dns-query' });
        expect(getSubscriptionParams('adguardvpnext:add_dns_server?address=https%3A%2F%2Fdns.adguard.com%2Fdns-query&name=AdGuard%20DoH'))
            .toEqual({ name: 'AdGuard DoH', address: 'https://dns.adguard.com/dns-query' });

        expect(getSubscriptionParams('adguardvpnext:add_dns_server?address=quic://dns.adguard.com&name=AdGuard DoQ'))
            .toEqual({ name: 'AdGuard DoQ', address: 'quic://dns.adguard.com' });
        expect(getSubscriptionParams('adguardvpnext:add_dns_server?address=quic%3A%2F%2Fdns.adguard.com&name=AdGuard%20DoQ'))
            .toEqual({ name: 'AdGuard DoQ', address: 'quic://dns.adguard.com' });
    });

    it('decodes a percent sign exactly once', () => {
        expect(getSubscriptionParams('adguardvpnext:add_dns_server?address=tls://dns.adguard.com&name=50%25%20off'))
            .toEqual({ name: '50% off', address: 'tls://dns.adguard.com' });
    });

    it('returns empty params for an url that cannot be parsed', () => {
        expect(getSubscriptionParams('http://')).toEqual({ name: null, address: null });
    });
});

describe('the click listener registered by the content script', () => {
    let sendMessageSpy: ReturnType<typeof vi.spyOn>;

    /**
     * Hands the event to the listener the content script registered on import.
     *
     * @param event Click event.
     * @returns Nothing.
     */
    const handleLinkClick = async (event: MouseEvent): Promise<void> => {
        await getRegisteredClickListener()(event);
    };

    beforeEach(() => {
        sendMessageSpy = vi.spyOn(global.chrome.runtime, 'sendMessage');
    });

    afterEach(() => {
        sendMessageSpy.mockRestore();
        document.body.innerHTML = '';
    });

    it('sends the request with the page host for a trusted click', async () => {
        const event = createClickEvent(createLink(VALID_HREF));

        await handleLinkClick(event);

        expect(event.defaultPrevented).toBe(true);
        expect(sendMessageSpy).toHaveBeenCalledWith({
            type: MessageType.HANDLE_CUSTOM_DNS_LINK,
            data: {
                address: 'tls://dns.adguard.com',
                name: 'AdGuard',
                source: window.location.hostname,
            },
        });
    });

    it('falls back to the address when the name is absent', async () => {
        await handleLinkClick(createClickEvent(createLink('adguardvpnext:add_dns_server?address=tls://dns.adguard.com')));

        expect(sendMessageSpy).toHaveBeenCalledWith({
            type: MessageType.HANDLE_CUSTOM_DNS_LINK,
            data: {
                address: 'tls://dns.adguard.com',
                name: 'tls://dns.adguard.com',
                source: window.location.hostname,
            },
        });
    });

    it('accepts the link format generated by the AdGuard DNS website', async () => {
        await handleLinkClick(createClickEvent(createLink(DNS_WEBSITE_HREF)));

        expect(sendMessageSpy).toHaveBeenCalledWith({
            type: MessageType.HANDLE_CUSTOM_DNS_LINK,
            data: {
                address: 'tls://f3750181.d.adguard.ch/dns-query',
                name: 'AdGuard Personal DNS',
                source: window.location.hostname,
            },
        });
    });

    it('ignores a synthetic click without touching the event', async () => {
        const link = createLink(VALID_HREF);

        // A page script can repeat the attempt as often as it wants.
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const event = createClickEvent(link, { isTrusted: false });
            // eslint-disable-next-line no-await-in-loop
            await handleLinkClick(event);
            expect(event.defaultPrevented).toBe(false);
        }

        expect(sendMessageSpy).not.toHaveBeenCalled();
    });

    it('ignores a click dispatched on the link', () => {
        const link = createLink(VALID_HREF);
        document.body.appendChild(link);

        // jsdom follows the link on a timer, which it cannot do and reports as an error;
        // the guard must drop the event before anything else happens.
        vi.useFakeTimers();
        link.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        vi.useRealTimers();

        expect(sendMessageSpy).not.toHaveBeenCalled();
    });

    it('ignores a trusted click on another link', async () => {
        await handleLinkClick(createClickEvent(createLink('https://example.com/')));
        await handleLinkClick(createClickEvent(createLink('adguardvpnext-other:add_dns_server?address=tls://dns.adguard.com')));

        expect(sendMessageSpy).not.toHaveBeenCalled();
    });

    it('ignores a click on an element inside the link', async () => {
        // Pre-existing behaviour: the handler looks at the event target itself, so a click on a child
        // element of the request link is not handled. The DNS website renders plain text in the anchor.
        const link = createLink(VALID_HREF);
        const inner = document.createElement('span');
        link.appendChild(inner);

        await handleLinkClick(createClickEvent(inner));

        expect(sendMessageSpy).not.toHaveBeenCalled();
    });

    it('ignores a right click', async () => {
        await handleLinkClick(createClickEvent(createLink(VALID_HREF), { button: 2 }));

        expect(sendMessageSpy).not.toHaveBeenCalled();
    });

    it('does not send a request without an address', async () => {
        await handleLinkClick(createClickEvent(createLink('adguardvpnext:add_dns_server?name=AdGuard')));
        await handleLinkClick(createClickEvent(createLink('adguardvpnext:add_dns_server?name=AdGuard&address=%20')));

        expect(sendMessageSpy).not.toHaveBeenCalled();
    });
});
