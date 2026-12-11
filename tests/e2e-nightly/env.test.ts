import {
    afterEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import {
    E2EEnvKey,
    getBugReportText,
    getRunId,
    getVpnCredentials,
    getZendeskCredentials,
    isHeadless,
} from './env';

const EMAIL = 'example-user';

const PASSWORD = 'example-password';

const ZENDESK_EMAIL = 'zendesk-user';

const ZENDESK_TOKEN = 'zendesk-token';

const ZENDESK_SUBDOMAIN = 'zendesk-subdomain';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('getVpnCredentials', () => {
    it('returns the credentials from the environment', () => {
        vi.stubEnv(E2EEnvKey.VpnEmail, EMAIL);
        vi.stubEnv(E2EEnvKey.VpnPassword, PASSWORD);

        expect(getVpnCredentials()).toEqual({ email: EMAIL, password: PASSWORD });
    });

    it('throws naming E2E_VPN_EMAIL when it is empty', () => {
        vi.stubEnv(E2EEnvKey.VpnEmail, '');
        vi.stubEnv(E2EEnvKey.VpnPassword, PASSWORD);

        expect(() => getVpnCredentials()).toThrow(E2EEnvKey.VpnEmail);
    });

    it('throws naming E2E_VPN_PASSWORD when it is empty', () => {
        vi.stubEnv(E2EEnvKey.VpnEmail, EMAIL);
        vi.stubEnv(E2EEnvKey.VpnPassword, '');

        expect(() => getVpnCredentials()).toThrow(E2EEnvKey.VpnPassword);
    });

    it('does not put the credential values into the error message', () => {
        vi.stubEnv(E2EEnvKey.VpnEmail, EMAIL);
        vi.stubEnv(E2EEnvKey.VpnPassword, '');

        let message = '';

        try {
            getVpnCredentials();
        } catch (error: unknown) {
            message = error instanceof Error ? error.message : String(error);
        }

        expect(message).not.toContain(EMAIL);
        expect(message).not.toContain(PASSWORD);
    });
});

describe('isHeadless', () => {
    it('runs headless when E2E_HEADLESS is not set', () => {
        vi.stubEnv(E2EEnvKey.Headless, undefined);

        expect(isHeadless()).toBe(true);
    });

    it('runs headless for any value other than false', () => {
        vi.stubEnv(E2EEnvKey.Headless, 'yes');

        expect(isHeadless()).toBe(true);
    });

    it('opens a window when E2E_HEADLESS is false', () => {
        vi.stubEnv(E2EEnvKey.Headless, 'false');

        expect(isHeadless()).toBe(false);
    });
});

describe('getZendeskCredentials', () => {
    it('returns the Zendesk credentials from the environment', () => {
        vi.stubEnv(E2EEnvKey.ZendeskEmail, ZENDESK_EMAIL);
        vi.stubEnv(E2EEnvKey.ZendeskToken, ZENDESK_TOKEN);
        vi.stubEnv(E2EEnvKey.ZendeskSubdomain, ZENDESK_SUBDOMAIN);

        expect(getZendeskCredentials()).toEqual({
            email: ZENDESK_EMAIL,
            token: ZENDESK_TOKEN,
            subdomain: ZENDESK_SUBDOMAIN,
        });
    });

    it('throws naming the first empty Zendesk variable', () => {
        vi.stubEnv(E2EEnvKey.ZendeskEmail, '');
        vi.stubEnv(E2EEnvKey.ZendeskToken, ZENDESK_TOKEN);
        vi.stubEnv(E2EEnvKey.ZendeskSubdomain, ZENDESK_SUBDOMAIN);

        expect(() => getZendeskCredentials()).toThrow(E2EEnvKey.ZendeskEmail);
    });
});

describe('getBugReportText', () => {
    it('returns the bug report text from the environment', () => {
        vi.stubEnv(E2EEnvKey.BugReportText, 'bug report text');

        expect(getBugReportText()).toBe('bug report text');
    });

    it('throws naming E2E_BUG_REPORT_TEXT when it is empty', () => {
        vi.stubEnv(E2EEnvKey.BugReportText, '');

        expect(() => getBugReportText()).toThrow(E2EEnvKey.BugReportText);
    });
});

describe('getRunId', () => {
    it('returns E2E_RUN_ID when it is set', () => {
        vi.stubEnv(E2EEnvKey.RunId, 'run-42');

        expect(getRunId()).toBe('run-42');
    });

    it('returns the same local run id on every call when E2E_RUN_ID is not set', () => {
        vi.stubEnv(E2EEnvKey.RunId, undefined);

        const first = getRunId();
        const second = getRunId();

        expect(first).toBe(second);
        expect(first).toMatch(/^local-\d+$/);
    });

    it('treats an empty E2E_RUN_ID as not set', () => {
        vi.stubEnv(E2EEnvKey.RunId, '');

        expect(getRunId()).toMatch(/^local-\d+$/);
    });
});
