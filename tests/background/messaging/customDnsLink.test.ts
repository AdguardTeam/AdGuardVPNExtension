import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
} from 'vitest';
import browser, { type Runtime } from 'webextension-polyfill';

import {
    CUSTOM_DNS_ADDRESS_PARAMETER,
    CUSTOM_DNS_ANCHOR_NAME,
    CUSTOM_DNS_NAME_PARAMETER,
    CUSTOM_DNS_SOURCE_PARAMETER,
    MessageType,
} from '../../../src/common/constants';
import { messaging } from '../../../src/background/messaging/messaging';

const mockOpenOptionsPage = vi.hoisted(() => vi.fn());

vi.mock('../../../src/background/actions', () => ({
    actions: {
        openOptionsPage: mockOpenOptionsPage,
    },
}));

/**
 * Message sender stub: the handler never reads it for this message type.
 */
const SENDER: Runtime.MessageSender = {};

/**
 * Handler registered by `messaging.init()`, taken from the registration rather than from the module:
 * production reaches the handler only this way, so the test does too.
 */
const addListenerSpy = vi.spyOn(browser.runtime.onMessage, 'addListener');

messaging.init();

const [handleMessage] = addListenerSpy.mock.calls[0];

/**
 * Sends a message through the registered handler.
 *
 * @param message Message from a sender.
 * @param sender Sender information.
 * @returns Handler result.
 */
const sendMessage = async (
    message: unknown,
    sender: Runtime.MessageSender,
): Promise<unknown> => handleMessage(message, sender, vi.fn());

describe('HANDLE_CUSTOM_DNS_LINK', () => {
    beforeEach(() => {
        mockOpenOptionsPage.mockReset();
    });

    it('forwards the request together with the requesting host', async () => {
        const result = await sendMessage(
            {
                type: MessageType.HANDLE_CUSTOM_DNS_LINK,
                data: {
                    name: 'AdGuard',
                    address: 'tls://dns.adguard.com',
                    source: 'example.com',
                },
            },
            SENDER,
        );

        expect(result).toBeNull();
        expect(mockOpenOptionsPage).toHaveBeenCalledWith({
            anchorName: CUSTOM_DNS_ANCHOR_NAME,
            queryParams: {
                [CUSTOM_DNS_NAME_PARAMETER]: 'AdGuard',
                [CUSTOM_DNS_ADDRESS_PARAMETER]: 'tls://dns.adguard.com',
                [CUSTOM_DNS_SOURCE_PARAMETER]: 'example.com',
            },
        });
    });

    it('forwards an empty host as a website request marker', async () => {
        await sendMessage(
            {
                type: MessageType.HANDLE_CUSTOM_DNS_LINK,
                data: {
                    name: 'AdGuard',
                    address: 'tls://dns.adguard.com',
                    source: '',
                },
            },
            SENDER,
        );

        expect(mockOpenOptionsPage).toHaveBeenCalledWith({
            anchorName: CUSTOM_DNS_ANCHOR_NAME,
            queryParams: {
                [CUSTOM_DNS_NAME_PARAMETER]: 'AdGuard',
                [CUSTOM_DNS_ADDRESS_PARAMETER]: 'tls://dns.adguard.com',
                [CUSTOM_DNS_SOURCE_PARAMETER]: '',
            },
        });
    });

    it('rejects a request whose host is not a string', async () => {
        await sendMessage(
            {
                type: MessageType.HANDLE_CUSTOM_DNS_LINK,
                data: {
                    name: 'AdGuard',
                    address: 'tls://dns.adguard.com',
                },
            },
            SENDER,
        );
        await sendMessage(
            {
                type: MessageType.HANDLE_CUSTOM_DNS_LINK,
                data: {
                    name: 'AdGuard',
                    address: 'tls://dns.adguard.com',
                    source: null,
                },
            },
            SENDER,
        );

        expect(mockOpenOptionsPage).not.toHaveBeenCalled();
    });

    it('rejects a request without a name or an address', async () => {
        await sendMessage(
            {
                type: MessageType.HANDLE_CUSTOM_DNS_LINK,
                data: { name: null, address: 'tls://dns.adguard.com', source: 'example.com' },
            },
            SENDER,
        );
        await sendMessage(
            {
                type: MessageType.HANDLE_CUSTOM_DNS_LINK,
                data: { name: 'AdGuard', address: null, source: 'example.com' },
            },
            SENDER,
        );

        expect(mockOpenOptionsPage).not.toHaveBeenCalled();
    });
});
