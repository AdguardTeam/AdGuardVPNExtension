import { type BrowserContext, type Locator, type Page } from 'playwright';

import { type VpnCredentials } from '../env';
import { AuthState } from '../session';
import { buildExtensionUrl } from '../utils/extension-url';
import { logger } from '../utils/logger';
import { clickForTarget } from '../utils/safe-click';
import { captureScreenshot } from '../utils/test-utils';
import {
    sleep,
    WAIT_EXTENSION_LOAD_MS,
    WAIT_EXTRA_LONG_MS,
    WAIT_MEDIUM_MS,
    WAIT_SHORT_MS,
} from '../utils/time-utils';

/**
 * Page Object for the VPN Extension popup. Handles all interactions with the
 * extension's popup.html page on both targets.
 */
export class VpnPopupPage {
    /**
     * Get the underlying Playwright Page object.
     */
    public readonly page: Page;

    private readonly extensionId: string;

    public readonly connectButtonLocator = 'Connect';

    public readonly disconnectButtonLocator = 'Disconnect';

    public readonly loginButtonLocator = 'Log in or create an account';

    public readonly nextButtonLocator = 'Next';

    public readonly cancelButtonLocator = 'Cancel';

    public readonly noThanksButtonLocator = 'No, thanks';

    public readonly popupBurgerButtonLocator = 'button.icon-button--hover-color-text-main';

    public readonly rateModalLocator = '.ReactModal__Content.rate-modal';

    public readonly rateModalCloseButtonLocator = '.rate-modal .close-icon-btn';

    public readonly consentPageUrlSegment = 'consent.html';

    public readonly consentPolicyAgreementCheckboxLocator = '#policy_agreement';

    public readonly consentPolicyAgreementIconLocator = 'label[for="policy_agreement"] svg';

    public readonly popupHeaderLocator = '.header';

    public readonly mainScreenLocator = '.settings:not(.settings__skeleton)';

    public readonly popupStatusLocator = '.settings__main .status';

    public readonly popupMainButtonLocator = '.settings__main button.button--main';

    public readonly popupProfileSwitcherLocator = '.settings__main button[aria-expanded]';

    public readonly popupProfileMenuLocator = '.settings__main div:has(> button[aria-expanded]) > div';

    // Login page locators (used on the separate login page that opens)
    public readonly emailTextboxLocator = { role: 'textbox' as const, name: 'Email', exact: true };

    public readonly passwordTextboxLocator = { role: 'textbox' as const, name: 'Password', exact: true };

    public readonly continueButtonLocator = { role: 'button' as const, name: 'Continue', exact: true };

    constructor(page: Page, extensionId: string) {
        this.page = page;
        this.extensionId = extensionId;
    }

    /**
     * Navigate to the popup page.
     */
    public async goto(): Promise<void> {
        await this.page.goto(buildExtensionUrl(this.extensionId, 'popup.html'));
    }

    /**
     * Wait for the real main screen of the popup.
     *
     * While the popup data is loading, the popup renders the SkeletonLoading
     * placeholder: it contains a button with the same "Connect" text and a burger
     * with the same classes, both without onClick handlers, so waiting for those
     * texts/classes alone can resolve on the skeleton and the click would do
     * nothing. The real screen is rendered as `.settings` without the
     * `settings__skeleton` modifier.
     */
    public async waitForMainScreen(): Promise<void> {
        await this.page.locator(this.mainScreenLocator).waitFor();
    }

    /**
     * Wait for the Connect button to be visible.
     */
    public async waitForConnectButton(): Promise<void> {
        try {
            await this.waitForMainScreen();
            await this.page.getByText(this.connectButtonLocator, { exact: true }).waitFor();
        } catch (error) {
            await captureScreenshot(this.page, 'VpnPopupPage_waitForConnectButton', 'timeout');
            throw error;
        }
    }

    /**
     * Wait for the Disconnect button to be visible.
     */
    public async waitForDisconnectButton(): Promise<void> {
        try {
            await this.waitForMainScreen();
            await this.page.getByText(this.disconnectButtonLocator, { exact: true }).waitFor();
        } catch (error) {
            await captureScreenshot(this.page, 'VpnPopupPage_waitForDisconnectButton', 'timeout');
            throw error;
        }
    }

    /**
     * Wait for the Login button to be visible.
     */
    public async waitForLoginButton(): Promise<void> {
        try {
            await this.page.getByText(this.loginButtonLocator, { exact: true }).waitFor();
        } catch (error) {
            await captureScreenshot(this.page, 'VpnPopupPage_waitForLoginButton', 'timeout');
            throw error;
        }
    }

    /**
     * Reads the authentication state from the popup interface.
     *
     * @returns Detected auth state or Unknown when no known screen appeared.
     */
    public async getAuthState(): Promise<AuthState> {
        const deadline = Date.now() + WAIT_EXTENSION_LOAD_MS;

        while (Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            const state = await this.readAuthState();

            if (state !== AuthState.Unknown) {
                return state;
            }

            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
        }

        return AuthState.Unknown;
    }

    /**
     * Reads the authentication state from the screen the popup shows now.
     *
     * @returns Detected auth state or Unknown when the screen is not a known one.
     */
    private async readAuthState(): Promise<AuthState> {
        const loginButton = this.page.getByText(this.loginButtonLocator, { exact: true });

        if (await VpnPopupPage.isShown(loginButton)) {
            return AuthState.LoggedOut;
        }

        const nextButton = this.page.getByRole('button', { name: this.nextButtonLocator, exact: true });
        const noThanksButton = this.page.getByText(this.noThanksButtonLocator, { exact: true });

        if (await VpnPopupPage.isShown(nextButton) || await VpnPopupPage.isShown(noThanksButton)) {
            return AuthState.Onboarding;
        }

        if (await VpnPopupPage.isShown(this.page.locator(this.mainScreenLocator))) {
            return AuthState.LoggedIn;
        }

        return AuthState.Unknown;
    }

    /**
     * Checks whether a locator is visible. A page that is navigating or closing
     * counts as not showing it.
     *
     * @param locator Locator to check.
     *
     * @returns True when the locator is visible.
     */
    private static async isShown(locator: Locator): Promise<boolean> {
        try {
            return await locator.isVisible();
        } catch {
            return false;
        }
    }

    /**
     * Click the burger button that opens the popup menu.
     *
     * The skeleton header renders a placeholder burger with the same classes but
     * without an onClick handler, so the real main screen is awaited first.
     */
    public async clickPopupBurgerButton(): Promise<void> {
        await this.waitForMainScreen();
        await this.page.locator(this.popupBurgerButtonLocator).click();
        logger.step('Clicked on popup burger button');
        // Wait for the menu to appear.
        await this.page.waitForSelector('.ReactModal__Content--after-open', { state: 'visible' });
    }

    /**
     * Click Settings in the open popup menu.
     */
    public async clickSettingsInPopupMenu(): Promise<void> {
        try {
            await this.page.getByRole('button', { name: 'Settings', exact: true }).click();
            logger.step('Clicked on Settings in popup menu');
            // Wait for settings to load if needed.
            await this.page.waitForLoadState('domcontentloaded');
        } catch (error) {
            await captureScreenshot(this.page, 'clickSettingsInPopupMenu_error', 'error');
            logger.error(`Failed to click Settings in popup menu: ${error}`);
            throw error;
        }
    }

    /**
     * Click the Connect button and wait for VPN to establish.
     */
    public async connect(): Promise<void> {
        await this.waitForMainScreen();
        await this.page.getByText(this.connectButtonLocator, { exact: true }).click();
        await sleep(WAIT_EXTRA_LONG_MS);
    }

    /**
     * Check if the rate modal is visible and dismiss it.
     * The Cancel button is matched by its English text, so an interface in any
     * other language is dismissed through the language-independent close icon.
     */
    public async dismissRateModalIfVisible(): Promise<void> {
        try {
            await sleep(WAIT_SHORT_MS);
            const rateModal = this.page.locator(this.rateModalLocator);
            const isVisible = await rateModal.isVisible({ timeout: 3000 });

            if (isVisible) {
                logger.info('Rate modal detected, looking for Cancel button');
                const cancelButton = rateModal.getByRole('button', {
                    name: this.cancelButtonLocator,
                    exact: true,
                });
                const isCancelVisible = await cancelButton.isVisible({ timeout: 5000 }).catch(() => false);

                if (isCancelVisible) {
                    logger.info('Cancel button found, clicking...');
                    await cancelButton.click();
                } else {
                    logger.info('Cancel button not found, clicking the close icon');
                    await clickForTarget(this.page.locator(this.rateModalCloseButtonLocator));
                }
                await sleep(WAIT_SHORT_MS);

                const isStillVisible = await rateModal.isVisible({ timeout: 1000 }).catch(() => false);
                if (isStillVisible) {
                    logger.error('Rate modal is still visible after dismissing it!');
                } else {
                    logger.info('Rate modal dismissed successfully');
                }
            }
        } catch (error) {
            logger.debug(`No rate modal found or error dismissing: ${error}`);
        }
    }

    /**
     * Click the Disconnect button and wait for VPN to terminate.
     * If an interfering popup appears, closes it and retries.
     */
    public async disconnect(): Promise<void> {
        const clickDisconnect = async (): Promise<void> => {
            await this.page.getByText(this.disconnectButtonLocator, { exact: true }).click();
            await sleep(WAIT_EXTRA_LONG_MS);
        };

        try {
            await clickDisconnect();
        } catch (disconnectError) {
            const cancelVisible = await this.page
                .getByText(this.cancelButtonLocator, { exact: true })
                .isVisible()
                .catch(() => false);

            if (!cancelVisible) {
                throw disconnectError;
            }

            logger.warn('Disconnect failed, popup detected, closing and retrying...');
            await this.page.getByText(this.cancelButtonLocator, { exact: true }).click();
            await captureScreenshot(this.page, 'VpnPopupPage_disconnect', 'popup_cancel_handled');
            await clickDisconnect();
        }

        await this.dismissRateModalIfVisible();
    }

    /**
     * Click the first checkbox (usually for terms acceptance).
     */
    public async acceptTerms(): Promise<void> {
        await this.page.getByRole('checkbox').first().click();
    }

    /**
     * Try to click "No, thanks" button if email subscription popup appears.
     * This is optional and won't throw if button is not found.
     */
    public async dismissEmailSubscriptionPopup(): Promise<void> {
        try {
            await this.page.getByText(this.noThanksButtonLocator, { exact: true }).click({ timeout: 3000 });
            logger.info('Dismissed email subscription popup');
            await sleep(WAIT_SHORT_MS);
        } catch (_) {
            logger.debug('No email subscription popup found (this is normal)');
        }
    }

    /**
     * Accept the policy agreement on the post-install consent page.
     *
     * @param consentPage Consent page (consent.html).
     */
    private async acceptConsentOnPage(consentPage: Page): Promise<void> {
        // The checkbox input is visually hidden, so its state is read via isChecked().
        // To toggle it, the icon inside the label is clicked: clicking the label
        // itself may hit the EULA/Privacy Policy links.
        const policyCheckbox = consentPage.locator(this.consentPolicyAgreementCheckboxLocator);

        if (!(await policyCheckbox.isChecked())) {
            await consentPage.locator(this.consentPolicyAgreementIconLocator).click();
        }

        // The button stays disabled until the policy agreement checkbox is checked
        await consentPage.getByRole('button', {
            name: this.loginButtonLocator,
            exact: true,
        }).click();
    }

    /**
     * Wait until the auth page with the email field is opened.
     *
     * @param context Browser context.
     *
     * @returns Page with the login form.
     */
    private async waitForAuthPage(context: BrowserContext): Promise<Page> {
        const emailLocator = this.emailTextboxLocator;
        const deadline = Date.now() + WAIT_EXTENSION_LOAD_MS;

        while (Date.now() < deadline) {
            const candidates = context.pages()
                .filter((page) => !page.url().includes(this.consentPageUrlSegment));
            // eslint-disable-next-line no-await-in-loop
            const visibility = await Promise.all(candidates.map(async (page) => {
                const emailField = page.getByRole(emailLocator.role, {
                    name: emailLocator.name,
                    exact: emailLocator.exact,
                });
                return emailField.isVisible().catch(() => false);
            }));
            const authPage = candidates.find((page, index) => visibility[index]);
            if (authPage) {
                return authPage;
            }

            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
        }

        throw new Error('Auth page with the email field did not open after accepting the consent');
    }

    /**
     * Click the login button and complete the login flow.
     *
     * On the first run the extension opens the post-install consent page
     * (consent.html) instead of the auth page, so it is accepted first.
     *
     * @param context Browser context to wait for new pages.
     * @param credentials Login credentials.
     */
    public async login(context: BrowserContext, credentials: VpnCredentials): Promise<void> {
        const [newPage] = await Promise.all([
            context.waitForEvent('page'),
            this.page.getByRole('button', { name: this.loginButtonLocator, exact: true }).click(),
        ]);
        await newPage.waitForLoadState('domcontentloaded').catch(() => {});

        let loginPage = newPage;

        if (loginPage.url().includes(this.consentPageUrlSegment)) {
            logger.info('Post-install consent page detected, accepting the policy agreement');
            await this.acceptConsentOnPage(loginPage);
            loginPage = await this.waitForAuthPage(context);
        }

        logger.info(`New page URL: ${loginPage.url()}`);
        await sleep(WAIT_MEDIUM_MS);

        const emailLocator = this.emailTextboxLocator;

        try {
            await loginPage.getByRole(emailLocator.role, {
                name: emailLocator.name,
                exact: emailLocator.exact,
            }).fill(credentials.email);
        } catch {
            throw new Error('Failed to fill the e-mail field on the login page');
        }

        const continueLocator = this.continueButtonLocator;
        await loginPage.getByRole(continueLocator.role, {
            name: continueLocator.name,
            exact: continueLocator.exact,
        }).click();
        await sleep(WAIT_MEDIUM_MS);

        const passwordLocator = this.passwordTextboxLocator;

        try {
            await loginPage.getByRole(passwordLocator.role, {
                name: passwordLocator.name,
                exact: passwordLocator.exact,
            }).fill(credentials.password);
        } catch {
            throw new Error('Failed to fill the password field on the login page');
        }

        await loginPage.getByRole(continueLocator.role, {
            name: continueLocator.name,
            exact: continueLocator.exact,
        }).click();
        await sleep(WAIT_MEDIUM_MS);

        await loginPage.close();
    }

    /**
     * Click the Next button (used in onboarding flow).
     */
    public async clickNext(): Promise<void> {
        await this.page.getByRole('button', { name: this.nextButtonLocator, exact: true }).click();
    }

    /**
     * Complete the onboarding flow by clicking Next 3 times.
     */
    public async completeOnboarding(): Promise<void> {
        await this.clickNext();
        await this.clickNext();
        await this.clickNext();
    }

    /**
     * Bring the popup page to front.
     */
    public async bringToFront(): Promise<void> {
        await this.page.bringToFront();
    }

    /**
     * Close the popup page.
     */
    public async close(): Promise<void> {
        await this.page.close();
    }

    /**
     * Open locations list by clicking on the current location button.
     */
    public async openLocationsList(): Promise<void> {
        await this.page.locator('.endpoint__current button.endpoint').click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Opened locations list');
    }

    /**
     * Get the text of the main popup button (Connect or Disconnect).
     *
     * @returns Trimmed main button text in the current UI language.
     */
    public async getMainButtonText(): Promise<string> {
        // Wait for the real main screen: the skeleton placeholder renders a button
        // with the same classes, so reading it too early can return stale text.
        await this.waitForMainScreen();
        const text = await this.page.locator(this.popupMainButtonLocator).textContent();
        const value = text?.trim() ?? '';
        logger.info(`Popup main button text: ${value}`);

        return value;
    }

    /**
     * Get current city name displayed in the popup.
     *
     * @returns City name (e.g., "Helsinki").
     */
    public async getCurrentCity(): Promise<string> {
        const city = await this.page.locator('.endpoint__current .endpoint__desc').textContent();

        return city?.trim() || '';
    }

    /**
     * Get the active profile name displayed in the popup profile switcher.
     *
     * @returns Active profile name shown in the popup.
     */
    public async getPopupActiveProfileName(): Promise<string> {
        const text = await this.page
            .locator(`${this.popupProfileSwitcherLocator} span`)
            .first()
            .textContent()
            .catch(() => null);

        return text?.trim() ?? '';
    }

    /**
     * Wait until the popup profile switcher shows the expected profile name.
     * The active profile is loaded asynchronously and the profile switch is
     * confirmed by the background script, so the switcher label updates with a
     * delay.
     *
     * @param expectedName Expected active profile name in the popup switcher.
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns True if the switcher shows the expected name within the timeout.
     */
    public async waitForPopupActiveProfileName(
        expectedName: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<boolean> {
        const deadline = Date.now() + timeoutMs;
        let name = await this.getPopupActiveProfileName();
        while (name !== expectedName && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
            // eslint-disable-next-line no-await-in-loop
            name = await this.getPopupActiveProfileName();
        }
        const matched = name === expectedName;
        logger.info(`Popup profile switcher name "${name}", expected "${expectedName}": ${matched}`);

        return matched;
    }

    /**
     * Check if the arrow icon is displayed in the popup profile switcher.
     *
     * @returns True if the switcher shows the rotated arrow icon.
     */
    public async isPopupProfileArrowVisible(): Promise<boolean> {
        return this.page
            .locator(`${this.popupProfileSwitcherLocator} svg.icon--rotation-clockwise`)
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check that the profile indicator is placed under the status block:
     * the status ends above the switcher starts and the switcher ends above
     * the main Connect/Disconnect button starts.
     * A small tolerance is allowed because fractional layout rounding on
     * Firefox/macOS can leave a sub-pixel overlap between adjacent blocks,
     * while a real misplacement (a whole row) is still detected.
     *
     * @returns True if the switcher sits between the status and the main button.
     */
    public async isPopupProfileIndicatorUnderStatus(): Promise<boolean> {
        const layoutTolerancePx = 2;
        const statusBox = await this.page.locator(this.popupStatusLocator).boundingBox();
        const switcherBox = await this.page.locator(this.popupProfileSwitcherLocator).boundingBox();
        const mainButtonBox = await this.page.locator(this.popupMainButtonLocator).boundingBox();
        if (!statusBox || !switcherBox || !mainButtonBox) {
            return false;
        }
        const isUnderStatus = statusBox.y + statusBox.height <= switcherBox.y + layoutTolerancePx;
        const isAboveMainButton = switcherBox.y + switcherBox.height <= mainButtonBox.y + layoutTolerancePx;
        logger.info(
            `Profile indicator under status: ${isUnderStatus}, above the main button: ${isAboveMainButton}`,
        );

        return isUnderStatus && isAboveMainButton;
    }

    /**
     * Open the popup profile switcher menu.
     */
    public async openPopupProfileMenu(): Promise<void> {
        await clickForTarget(this.page.locator(this.popupProfileSwitcherLocator));
        await sleep(WAIT_SHORT_MS);
        logger.info('Popup profile switcher menu opened');
    }

    /**
     * Check if the popup profile switcher menu is open.
     *
     * @returns True if the switcher reports the expanded state.
     */
    public async isPopupProfileMenuVisible(): Promise<boolean> {
        const ariaExpanded = await this.page
            .locator(this.popupProfileSwitcherLocator)
            .getAttribute('aria-expanded')
            .catch(() => null);

        return ariaExpanded === 'true';
    }

    /**
     * Check if an item (a profile or Manage profiles) is visible in the popup
     * switcher menu.
     *
     * @param name Item display name.
     *
     * @returns True if the item is visible in the popup switcher menu.
     */
    public async isPopupProfileItemVisible(name: string): Promise<boolean> {
        return this.page
            .locator(this.popupProfileMenuLocator)
            .getByRole('button', { name, exact: true })
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check if the profile is marked with a tick in the popup switcher menu.
     * Only profile items from the list above the divider are checked:
     * the active profile item contains the tick icon, inactive items do not.
     *
     * @param name Profile display name.
     *
     * @returns True if the profile item contains the tick icon.
     */
    public async isPopupProfileItemTicked(name: string): Promise<boolean> {
        const item = this.page
            .locator(`${this.popupProfileMenuLocator} > div`)
            .first()
            .getByRole('button', { name, exact: true });
        const tickCount = await item.locator('span').first().locator('svg').count();
        const isTicked = tickCount > 0;
        logger.info(`Profile "${name}" is marked with a tick in the popup menu: ${isTicked}`);

        return isTicked;
    }

    /**
     * Click a profile in the popup switcher menu to activate it.
     *
     * @param name Profile display name.
     */
    public async selectProfileInPopupMenu(name: string): Promise<void> {
        await clickForTarget(this.page
            .locator(this.popupProfileMenuLocator)
            .getByRole('button', { name, exact: true }));
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Profile "${name}" selected in the popup switcher menu`);
    }

    /**
     * Click Manage profiles in the popup switcher menu.
     * The extension opens the Manage profiles page and closes the popup.
     */
    public async clickManageProfilesInPopup(): Promise<void> {
        await clickForTarget(this.page
            .locator(this.popupProfileMenuLocator)
            .getByRole('button', { name: 'Manage profiles', exact: true }));
        logger.info('Manage profiles clicked in the popup switcher menu');
    }

    /**
     * Close the popup profile switcher menu by clicking outside of it.
     * The menu opens upwards and covers the status block, so a click on the
     * status is intercepted by the menu; the page header is clicked instead.
     */
    public async closePopupProfileMenuByOutsideClick(): Promise<void> {
        await this.page.locator(this.popupHeaderLocator).click({ position: { x: 8, y: 8 } });
        await sleep(WAIT_SHORT_MS);
        logger.info('Popup profile switcher menu closed by the outside click');
    }

    /**
     * Get the metrics of the active profile name label in the popup switcher.
     *
     * @returns Scroll and client widths of the label plus its text-overflow style.
     */
    public async getPopupProfileNameMetrics(): Promise<{
        scrollWidth: number;
        clientWidth: number;
        textOverflow: string;
    }> {
        return this.page
            .locator(`${this.popupProfileSwitcherLocator} span`)
            .first()
            .evaluate((el) => {
                const style = window.getComputedStyle(el);

                return {
                    scrollWidth: el.scrollWidth,
                    clientWidth: el.clientWidth,
                    textOverflow: style.textOverflow,
                };
            });
    }

    /**
     * Create a new instance of VpnPopupPage.
     *
     * @param context Browser context.
     * @param extensionId Extension ID.
     *
     * @returns New VpnPopupPage instance.
     */
    public static async create(context: BrowserContext, extensionId: string): Promise<VpnPopupPage> {
        const page = await context.newPage();
        const popupPage = new VpnPopupPage(page, extensionId);
        await popupPage.goto();

        return popupPage;
    }
}
