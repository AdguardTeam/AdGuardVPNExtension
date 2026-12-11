import { type BrowserContext, type Page } from 'playwright';

import { getVpnCredentials } from './env';
import { ensureVpnDisconnected } from './helpers/vpn-connection';
import { VpnPopupPage } from './pages/vpn-popup-page';
import { type SessionDriver } from './session';
import { getExtensionPath, getSelectedEnv, getSelectedTarget } from './targets';
import { launchExtension, type ExtensionLaunchResult } from './utils/browser-launch';
import { logger } from './utils/logger';
import { sleep, WAIT_MEDIUM_MS, WAIT_STANDARD_MS } from './utils/time-utils';

/**
 * Closes a page without replacing an error thrown by the caller.
 *
 * @param popupPage Popup page to close.
 * @param label Label of the page for the log.
 */
const closeQuietly = async (popupPage: VpnPopupPage, label: string): Promise<void> => {
    try {
        await popupPage.close();
    } catch (error: unknown) {
        logger.error(
            `[vpn.session-driver]: Failed to close ${label}: `
            + `${error instanceof Error ? error.message : String(error)}`,
        );
    }
};

/**
 * Adds a handler that dismisses the rate modal on every new page of the
 * launched browser.
 *
 * @param context Browser context.
 * @param extensionId Extension ID.
 */
const registerRateModalHandler = (context: BrowserContext, extensionId: string): void => {
    context.on('page', (page: Page) => {
        const popupPage = new VpnPopupPage(page, extensionId);
        page.addLocatorHandler(
            page.locator(popupPage.rateModalLocator),
            async () => {
                await popupPage.dismissRateModalIfVisible();
            },
        ).catch(() => {});
    });
};

/**
 * Creates the driver that connects the session to real browsers and the
 * extension.
 *
 * @returns Session driver.
 */
export const createSessionDriver = (): SessionDriver => ({
    launch: async (): Promise<ExtensionLaunchResult> => {
        const target = getSelectedTarget();
        const launched = await launchExtension(target, getExtensionPath(getSelectedEnv(), target));

        registerRateModalHandler(launched.context, launched.extensionId);

        return launched;
    },

    isAlive: (launched: ExtensionLaunchResult): boolean => {
        return launched.context.browser()?.isConnected() === true;
    },

    getAuthState: async (launched: ExtensionLaunchResult) => {
        const popupPage = await VpnPopupPage.create(launched.context, launched.extensionId);

        try {
            return await popupPage.getAuthState();
        } finally {
            await closeQuietly(popupPage, 'the auth state popup');
        }
    },

    login: async (launched: ExtensionLaunchResult): Promise<void> => {
        const popupPage = await VpnPopupPage.create(launched.context, launched.extensionId);

        try {
            await popupPage.acceptTerms();
            await popupPage.login(launched.context, getVpnCredentials());
        } finally {
            await closeQuietly(popupPage, 'the login popup');
        }

        const onboardingPopupPage = await VpnPopupPage.create(launched.context, launched.extensionId);

        try {
            await sleep(WAIT_MEDIUM_MS);
            await onboardingPopupPage.dismissEmailSubscriptionPopup();
            await onboardingPopupPage.completeOnboarding();
            await sleep(WAIT_STANDARD_MS);
        } finally {
            await closeQuietly(onboardingPopupPage, 'the onboarding popup');
        }
    },

    completeOnboarding: async (launched: ExtensionLaunchResult): Promise<void> => {
        const popupPage = await VpnPopupPage.create(launched.context, launched.extensionId);

        try {
            await sleep(WAIT_MEDIUM_MS);
            await popupPage.dismissEmailSubscriptionPopup();
            await popupPage.completeOnboarding();
            await sleep(WAIT_STANDARD_MS);
        } finally {
            await closeQuietly(popupPage, 'the onboarding popup');
        }
    },

    ensureVpnDisconnected: async (launched: ExtensionLaunchResult): Promise<void> => {
        await ensureVpnDisconnected(launched.context, launched.extensionId);
    },

    close: async (launched: ExtensionLaunchResult): Promise<void> => {
        try {
            await launched.context.close();
        } catch (error: unknown) {
            // A crashed browser cannot be closed, and the session replaces it
            // anyway: the failure must not stop the next launch.
            logger.warn(
                '[vpn.session-driver]: Failed to close the browser: '
                + `${error instanceof Error ? error.message : String(error)}`,
            );
        }
    },
});
