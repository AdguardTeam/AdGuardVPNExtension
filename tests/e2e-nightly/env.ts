/**
 * Environment variable keys of the nightly E2E suite.
 */
export enum E2EEnvKey {
    VpnEmail = 'E2E_VPN_EMAIL',
    VpnPassword = 'E2E_VPN_PASSWORD',
    Headless = 'E2E_HEADLESS',
    ZendeskEmail = 'E2E_ZENDESK_EMAIL',
    ZendeskToken = 'E2E_ZENDESK_TOKEN',
    ZendeskSubdomain = 'E2E_ZENDESK_SUBDOMAIN',
    BugReportText = 'E2E_BUG_REPORT_TEXT',
    RunId = 'E2E_RUN_ID',
}

/**
 * VPN account credentials read from the environment.
 */
export type VpnCredentials = {
    email: string;
    password: string;
};

/**
 * Zendesk credentials read from the environment.
 */
export type ZendeskCredentials = {
    email: string;
    token: string;
    subdomain: string;
};

/**
 * Run id used when E2E_RUN_ID is not set: it is fixed for the process, so
 * every test of a local run shares one id.
 */
const LOCAL_RUN_ID = `local-${Date.now()}`;

/**
 * Reads the VPN account credentials from the environment.
 *
 * @returns VPN account credentials.
 *
 * @throws Error naming the first empty credential variable.
 */
export const getVpnCredentials = (): VpnCredentials => {
    const email = process.env[E2EEnvKey.VpnEmail];

    if (!email) {
        throw new Error(`Environment variable ${E2EEnvKey.VpnEmail} is empty`);
    }

    const password = process.env[E2EEnvKey.VpnPassword];

    if (!password) {
        throw new Error(`Environment variable ${E2EEnvKey.VpnPassword} is empty`);
    }

    return { email, password };
};

/**
 * Checks whether the browsers are launched headless.
 *
 * @returns True unless E2E_HEADLESS is set to `false`.
 */
export const isHeadless = (): boolean => process.env[E2EEnvKey.Headless] !== 'false';

/**
 * Reads the Zendesk credentials from the environment.
 *
 * @returns Zendesk credentials.
 *
 * @throws Error naming the first empty Zendesk variable.
 */
export const getZendeskCredentials = (): ZendeskCredentials => {
    const email = process.env[E2EEnvKey.ZendeskEmail];

    if (!email) {
        throw new Error(`Environment variable ${E2EEnvKey.ZendeskEmail} is empty`);
    }

    const token = process.env[E2EEnvKey.ZendeskToken];

    if (!token) {
        throw new Error(`Environment variable ${E2EEnvKey.ZendeskToken} is empty`);
    }

    const subdomain = process.env[E2EEnvKey.ZendeskSubdomain];

    if (!subdomain) {
        throw new Error(`Environment variable ${E2EEnvKey.ZendeskSubdomain} is empty`);
    }

    return { email, token, subdomain };
};

/**
 * Reads the bug report text from the environment.
 *
 * @returns Bug report text.
 *
 * @throws Error naming E2E_BUG_REPORT_TEXT when it is empty.
 */
export const getBugReportText = (): string => {
    const bugReportText = process.env[E2EEnvKey.BugReportText];

    if (!bugReportText) {
        throw new Error(`Environment variable ${E2EEnvKey.BugReportText} is empty`);
    }

    return bugReportText;
};

/**
 * Returns the id of the current run.
 *
 * @returns E2E_RUN_ID when it is set, otherwise a local run id that stays the
 * same for the whole process.
 */
export const getRunId = (): string => process.env[E2EEnvKey.RunId] || LOCAL_RUN_ID;
