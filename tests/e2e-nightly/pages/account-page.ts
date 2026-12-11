import { type BrowserContext, type Page } from 'playwright';

import { buildExtensionUrl } from '../utils/extension-url';
import { logger } from '../utils/logger';
import { captureScreenshot } from '../utils/test-utils';
import { sleep, WAIT_MEDIUM_MS } from '../utils/time-utils';

/**
 * Page Object for the VPN Extension Account Page. Handles all interactions with
 * the extension's options.html#account page.
 */
export class AccountPage {
    /**
     * Get the underlying Playwright Page object.
     */
    public readonly page: Page;

    private readonly extensionId: string;

    public readonly logoutButtonLocator = { role: 'button' as const, name: 'Log out', exact: true };

    public readonly logoutConfirmationText = 'You have logged out of AdGuard VPN';

    public readonly logoutCancelButtonLocator = { role: 'button' as const, name: 'Cancel', exact: true };

    public readonly logoutDialogCloseButtonLocator = 'button.modal__close-btn';

    constructor(page: Page, extensionId: string) {
        this.page = page;
        this.extensionId = extensionId;
    }

    /**
     * Navigate to the account page.
     */
    public async goto(): Promise<void> {
        const accountUrl = buildExtensionUrl(this.extensionId, 'options.html#account');
        logger.info(`Opening account page: ${accountUrl}`);
        await this.page.goto(accountUrl);
        await this.page.waitForLoadState('networkidle');
        logger.step('Account page loaded');
    }

    /**
     * Perform logout by clicking both logout buttons (initial and confirmation).
     */
    public async logout(): Promise<void> {
        logger.step('Clicking first Log out button...');
        await this.page.getByRole(this.logoutButtonLocator.role, {
            name: this.logoutButtonLocator.name,
            exact: this.logoutButtonLocator.exact,
        }).click();
        await sleep(WAIT_MEDIUM_MS);

        logger.step('Clicking confirmation Log out button...');
        await this.page.getByRole(this.logoutButtonLocator.role, {
            name: this.logoutButtonLocator.name,
            exact: this.logoutButtonLocator.exact,
        }).nth(1).click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Wait for logout confirmation message to appear.
     */
    public async waitForLogoutConfirmation(): Promise<void> {
        logger.step('Checking for logout confirmation...');
        await this.page.getByText(this.logoutConfirmationText, { exact: true }).waitFor();
    }

    /**
     * Verify that logout confirmation message is visible.
     *
     * @returns true if logout confirmation is visible.
     */
    public async isLoggedOut(): Promise<boolean> {
        const logoutText = this.page.getByText(this.logoutConfirmationText, { exact: true });
        return logoutText.isVisible();
    }

    /**
     * Click Cancel button in the logout confirmation dialog.
     */
    public async clickCancelInLogoutDialog(): Promise<void> {
        logger.step('Clicking Cancel button in logout dialog...');
        await this.page.getByRole(this.logoutCancelButtonLocator.role, {
            name: this.logoutCancelButtonLocator.name,
            exact: this.logoutCancelButtonLocator.exact,
        }).click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Close the logout confirmation dialog using X button.
     */
    public async closeLogoutDialog(): Promise<void> {
        logger.step('Closing logout dialog with X button...');
        await this.page.locator(this.logoutDialogCloseButtonLocator).click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Verify that logout dialog is visible.
     *
     * @returns true if logout dialog is visible.
     */
    public async isLogoutDialogVisible(): Promise<boolean> {
        try {
            const isCancelVisible = await this.page.getByRole(this.logoutCancelButtonLocator.role, {
                name: this.logoutCancelButtonLocator.name,
                exact: this.logoutCancelButtonLocator.exact,
            }).isVisible();
            const isCloseButtonVisible = await this.page.locator(this.logoutDialogCloseButtonLocator).isVisible();
            return isCancelVisible && isCloseButtonVisible;
        } catch (error) {
            logger.debug(`Error checking logout dialog visibility: ${error}`);
            return false;
        }
    }

    /**
     * Captures a screenshot using the shared utility.
     *
     * @param name Name for the screenshot (used in filename).
     * @param reason Reason for screenshot (e.g., 'error', 'modal').
     *
     * @returns Path to the saved screenshot.
     */
    public async captureAccountScreenshot(name: string, reason: string = 'screenshot'): Promise<string> {
        return captureScreenshot(this.page, name, reason);
    }

    /**
     * Close the account page.
     */
    public async close(): Promise<void> {
        await this.page.close();
    }

    /**
     * Create a new instance of AccountPage.
     *
     * @param context Browser context.
     * @param extensionId Extension ID.
     *
     * @returns New AccountPage instance.
     */
    public static async create(context: BrowserContext, extensionId: string): Promise<AccountPage> {
        const page = await context.newPage();
        const accountPage = new AccountPage(page, extensionId);
        await accountPage.goto();

        return accountPage;
    }
}
