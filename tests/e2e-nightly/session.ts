import { type BrowserContext } from 'playwright';

import { SessionBrokenError } from './session-broken-error';
import { type ExtensionLaunchResult } from './utils/browser-launch';

export { SessionBrokenError } from './session-broken-error';

/**
 * Maximum number of login attempts per run, including a login performed by a
 * test.
 */
export const MAX_LOGIN_ATTEMPTS = 2;

/**
 * Maximum number of consecutive browser launch failures before the session is
 * marked broken.
 */
export const MAX_CONSECUTIVE_LAUNCH_FAILURES = 2;

/**
 * Authentication state the session detects from the extension interface.
 */
export enum AuthState {
    LoggedOut = 'logged-out',
    Onboarding = 'onboarding',
    LoggedIn = 'logged-in',
    Unknown = 'unknown',
}

/**
 * Browser and extension operations the session drives.
 */
export type SessionDriver = {
    /**
     * Launches a browser with the extension loaded.
     */
    launch(): Promise<ExtensionLaunchResult>;

    /**
     * Checks whether the launched browser is still connected.
     */
    isAlive(launched: ExtensionLaunchResult): boolean;

    /**
     * Reads the authentication state from the extension interface.
     */
    getAuthState(launched: ExtensionLaunchResult): Promise<AuthState>;

    /**
     * Logs the extension in through the auth page.
     */
    login(launched: ExtensionLaunchResult): Promise<void>;

    /**
     * Completes the onboarding flow.
     */
    completeOnboarding(launched: ExtensionLaunchResult): Promise<void>;

    /**
     * Disconnects the VPN when a previous test left it connected.
     */
    ensureVpnDisconnected(launched: ExtensionLaunchResult): Promise<void>;

    /**
     * Closes the browser.
     */
    close(launched: ExtensionLaunchResult): Promise<void>;
};

/**
 * Converts an unknown caught value to an Error.
 *
 * @param error Caught value.
 *
 * @returns The same error or a new one built from the value.
 */
const toError = (error: unknown): Error => {
    return error instanceof Error ? error : new Error(String(error));
};

/**
 * Owns the browser and the login of a nightly suite run.
 */
export class Session {
    private readonly driver: SessionDriver;

    private launched: ExtensionLaunchResult | undefined;

    private isLaunchedConsumed = false;

    private isLoginTriedInBrowser = false;

    private loginAttempts = 0;

    private consecutiveLaunchFailures = 0;

    private broken: SessionBrokenError | undefined;

    constructor(driver: SessionDriver) {
        this.driver = driver;
    }

    /**
     * Checks whether the launched browser is still connected.
     *
     * @returns True when a launched browser is alive.
     */
    public get isBrowserAlive(): boolean {
        return this.launched !== undefined && this.driver.isAlive(this.launched);
    }

    /**
     * Returns the browser context of the launched browser.
     *
     * @throws Error when the browser is not launched.
     */
    public get context(): BrowserContext {
        return this.requireLaunched().context;
    }

    /**
     * Returns the extension ID of the launched browser.
     *
     * @throws Error when the browser is not launched.
     */
    public get extensionId(): string {
        return this.requireLaunched().extensionId;
    }

    /**
     * Launches the browser when no live one is running. A consumed browser is
     * closed and replaced with a new one.
     *
     * @throws SessionBrokenError when the session is broken.
     */
    public async launch(): Promise<void> {
        this.throwIfBroken();

        if (this.launched && !this.isLaunchedConsumed && this.driver.isAlive(this.launched)) {
            return;
        }

        if (this.launched) {
            const stale = this.launched;
            this.launched = undefined;
            await this.driver.close(stale);
        }

        try {
            this.launched = await this.driver.launch();
        } catch (error: unknown) {
            const cause = toError(error);
            this.consecutiveLaunchFailures += 1;

            if (this.consecutiveLaunchFailures >= MAX_CONSECUTIVE_LAUNCH_FAILURES) {
                throw this.markBroken(cause);
            }

            throw cause;
        }

        this.isLaunchedConsumed = false;
        this.isLoginTriedInBrowser = false;
        this.consecutiveLaunchFailures = 0;
    }

    /**
     * Performs one login attempt: the given action or the driver login.
     *
     * @param perform Login action of a test; the driver login is used without it.
     *
     * @throws SessionBrokenError when the session is broken.
     */
    public async login(perform?: () => Promise<void>): Promise<void> {
        this.throwIfBroken();

        if (this.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
            throw this.markBroken(
                new Error(`The login attempt limit (${MAX_LOGIN_ATTEMPTS}) is reached`),
            );
        }

        this.loginAttempts += 1;
        this.isLoginTriedInBrowser = true;

        try {
            if (perform) {
                await perform();
            } else {
                await this.driver.login(this.requireLaunched());
            }
        } catch (error: unknown) {
            const cause = toError(error);
            // The browser is not closed here: the failure screenshot is taken
            // from it. It is replaced before the next login.
            this.isLaunchedConsumed = true;

            if (this.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
                this.markBroken(cause);
            }

            throw cause;
        }
    }

    /**
     * Makes the browser, the login and the VPN state ready for a test.
     *
     * @throws Error when the popup shows an unexpected screen twice.
     * @throws SessionBrokenError when the session is broken.
     */
    public async ensureReady(): Promise<void> {
        this.throwIfBroken();

        await this.launch();

        let state = await this.driver.getAuthState(this.requireLaunched());

        if (state === AuthState.Unknown) {
            await this.replaceBrowser();
            state = await this.driver.getAuthState(this.requireLaunched());

            if (state === AuthState.Unknown) {
                throw new Error('The popup shows an unexpected screen');
            }
        }

        if (state === AuthState.LoggedOut) {
            if (this.isLoginTriedInBrowser) {
                await this.replaceBrowser();
            }

            await this.login();
        } else if (state === AuthState.Onboarding) {
            await this.driver.completeOnboarding(this.requireLaunched());
        }

        await this.driver.ensureVpnDisconnected(this.requireLaunched());
    }

    /**
     * Brings the extension to a logged-out state in a clean profile.
     *
     * @throws SessionBrokenError when the session is broken.
     */
    public async resetToLoggedOut(): Promise<void> {
        this.throwIfBroken();

        await this.launch();

        const state = await this.driver.getAuthState(this.requireLaunched());

        if (this.isLoginTriedInBrowser || state !== AuthState.LoggedOut) {
            await this.replaceBrowser();
        }
    }

    /**
     * Closes the browser. A second close is tolerated.
     */
    public async close(): Promise<void> {
        if (!this.launched) {
            return;
        }

        const launched = this.requireLaunched();
        this.launched = undefined;
        this.isLaunchedConsumed = false;
        this.isLoginTriedInBrowser = false;

        await this.driver.close(launched);
    }

    /**
     * Replaces the current browser with a new one.
     */
    private async replaceBrowser(): Promise<void> {
        this.isLaunchedConsumed = true;

        await this.launch();
    }

    /**
     * Returns the launched browser.
     *
     * @throws Error when the browser is not launched.
     */
    private requireLaunched(): ExtensionLaunchResult {
        if (!this.launched) {
            throw new Error('The browser is not launched');
        }

        return this.launched;
    }

    /**
     * Marks the session broken and returns the stored error.
     *
     * @param cause Original error.
     *
     * @returns Stored session broken error.
     */
    private markBroken(cause: Error): SessionBrokenError {
        if (!this.broken) {
            this.broken = new SessionBrokenError(cause);
        }

        return this.broken;
    }

    /**
     * Throws the stored error when the session is broken.
     *
     * @throws SessionBrokenError when the session is broken.
     */
    private throwIfBroken(): void {
        if (this.broken) {
            throw this.broken;
        }
    }
}
