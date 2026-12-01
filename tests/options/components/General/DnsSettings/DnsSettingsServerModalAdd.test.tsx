import React from 'react';

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
} from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';

import { type Locale } from '@adguard/translate';

/**
 * Mutable dialog state shared with the mocked store.
 *
 * Observable, so that clearing the field the way the user does re-renders the dialog.
 */
const mockDialogState = vi.hoisted(() => {
    // eslint-disable-next-line global-require
    const { observable } = require('mobx');

    return observable({
        customDnsRequest: null as CustomDnsRequest | null,
        dnsServerAddress: 'tls://dns.example.com',
    });
});

/**
 * Mock of the store action that resets the dialog state.
 */
const mockResetUiState = vi.hoisted(() => vi.fn());

/**
 * Messages of the base locale, taken from the real file so that the test cannot drift from the copy.
 *
 * Hoisted because `vi.mock` factories run before the module body.
 */
const MESSAGES = vi.hoisted((): Record<string, string> => {
    // eslint-disable-next-line global-require
    const messages = require('../../../../../src/_locales/en/messages.json');

    return Object.fromEntries(
        Object.entries(messages as Record<string, { message: string }>)
            .map(([key, value]) => [key, value.message]),
    );
});

/**
 * i18n stub behind the production translators: the component keeps building them from `src/common/i18n`, so
 * their configuration is the shipped one, and the markup, the substitution and the error of an empty used
 * placeholder come from `@adguard/translate`.
 */
const mockI18n = vi.hoisted(() => ({
    getMessage: (key: string): string => MESSAGES[key] ?? '',
    getUILanguage: (): Locale => 'en',
    getBaseMessage: (key: string): string => MESSAGES[key] ?? '',
    getBaseUILanguage: (): Locale => 'en',
}));

vi.mock('../../../../../src/common/i18n', () => ({ i18n: mockI18n }));

vi.mock('../../../../../src/options/components/ui/ReactPortal', () => ({
    ReactPortal: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('../../../../../src/common/telemetry/useTelemetryPageViewEvent', () => ({
    useTelemetryPageViewEvent: vi.fn(),
}));

vi.mock('../../../../../src/options/stores', () => {
    const React = require('react'); // eslint-disable-line global-require

    const store = {
        settingsStore: {
            forwarderDomain: 'forward.example.com',
        },
        dnsStore: {
            dnsServerToEdit: null,
            customDnsServers: [],
            get dnsServerAddress(): string {
                return mockDialogState.dnsServerAddress;
            },
            get customDnsRequest(): CustomDnsRequest | null {
                return mockDialogState.customDnsRequest;
            },
            isCustomDnsModalOpen: true,
            resetUiState: mockResetUiState,
            setDnsServerName: vi.fn(),
            setDnsServerAddress: vi.fn((value: string) => {
                mockDialogState.dnsServerAddress = value;
            }),
            setDnsServerToEdit: vi.fn(),
            addCustomDnsServer: vi.fn(),
        },
        telemetryStore: {
            sendCustomEvent: vi.fn(),
        },
    };

    return { rootStore: React.createContext(store) };
});

// eslint-disable-next-line import/first
import { type CustomDnsRequest } from '../../../../../src/options/stores/DnsStore';
// eslint-disable-next-line import/first
import {
    DnsSettingsServerModalAdd,
} from '../../../../../src/options/components/General/DnsSettings/DnsSettingsServerModalAdd';

describe('DnsSettingsServerModalAdd website request notice', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockDialogState.customDnsRequest = null;
        mockDialogState.dnsServerAddress = 'tls://dns.example.com';
    });

    afterEach(() => {
        cleanup();
    });

    it('names the requesting site and shows the requested address', () => {
        mockDialogState.customDnsRequest = {
            host: 'example.com',
            name: 'AdGuard DNS',
            address: 'tls://dns.example.com',
        };

        const { container } = render(<DnsSettingsServerModalAdd />);

        expect(container.textContent).toContain('example.com wants to add this DNS server.');
        expect(container.textContent).toContain('Requested address: tls://dns.example.com');
        // Both emphasised parts come from the message markup: the hostname the user has to judge and the
        // label of the address.
        const boldParts = Array.from(
            container.querySelectorAll('.dns-settings__website-request b'),
        ).map((element) => element.textContent);
        expect(boldParts).toEqual(['example.com', 'Requested address:']);
    });

    it('shows the generic notice when the requesting host is unknown', () => {
        mockDialogState.customDnsRequest = {
            host: '',
            name: 'AdGuard DNS',
            address: 'tls://dns.example.com',
        };

        const { container } = render(<DnsSettingsServerModalAdd />);

        expect(container.textContent).toContain('A website asked to add this DNS server.');
        const boldParts = [...container.querySelectorAll('.dns-settings__website-request b')]
            .map((element) => element.textContent);
        expect(boldParts).toEqual(['Requested address:']);
        expect(container.textContent).toContain('Requested address: tls://dns.example.com');
    });

    it('keeps the requested address when the user clears the address field', () => {
        mockDialogState.customDnsRequest = {
            host: 'example.com',
            name: 'AdGuard DNS',
            address: 'tls://dns.example.com',
        };

        const { container } = render(<DnsSettingsServerModalAdd />);
        const addressInput = container.querySelector('input[name="dns-address"]');
        if (!addressInput) {
            throw new Error('the dialog does not render an address input');
        }

        fireEvent.change(addressInput, { target: { value: '' } });

        // The notice reads the address that came with the link, not what the user is typing in the field.
        expect((addressInput as HTMLInputElement).value).toBe('');
        expect(container.textContent).toContain('Requested address: tls://dns.example.com');
    });

    it('does not show the notice for a user-opened dialog', () => {
        mockDialogState.customDnsRequest = null;

        const { container } = render(<DnsSettingsServerModalAdd />);

        expect(container.textContent).not.toContain('add this DNS server');
        expect(container.textContent).not.toContain('Requested address:');
    });

    it('resets the dialog state in one call when it is closed', () => {
        mockDialogState.customDnsRequest = {
            host: 'example.com',
            name: 'AdGuard DNS',
            address: 'tls://dns.example.com',
        };

        const { container } = render(<DnsSettingsServerModalAdd />);
        const form = container.querySelector('form');
        if (!form) {
            throw new Error('the dialog does not render a form');
        }
        fireEvent.reset(form);

        expect(mockResetUiState).toHaveBeenCalledTimes(1);
    });
});
