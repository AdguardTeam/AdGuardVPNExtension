import * as allure from 'allure-js-commons';
import { expect, test } from 'vitest';

import { AccountPage } from '../../pages/account-page';
import { VpnPopupPage } from '../../pages/vpn-popup-page';
import { session } from '../../suite-session';
import { logger } from '../../utils/logger';

/**
 * Registers the logout test.
 */
export const defineLogoutTests = (): void => {
    test('Log out from VPN @allure.id:9394', async () => {
        logger.step('=== Starting test: Log out from VPN [9394] ===');
        await allure.epic('User Account');
        await allure.feature('Sign up and Log in');
        await allure.label('tag', '>=2.7');
        await allure.step('Click Log out button', async () => {
            const accountPage = await AccountPage.create(session.context, session.extensionId);
            await accountPage.goto();
            await accountPage.page
                .getByRole(accountPage.logoutButtonLocator.role, {
                    name: accountPage.logoutButtonLocator.name,
                    exact: accountPage.logoutButtonLocator.exact,
                })
                .click();
            await allure.step('Expected Result', async () => {
                await allure.step('Modal window is opened', async () => {
                    const isVisible = await accountPage.isLogoutDialogVisible();
                    expect(isVisible).toBe(true);
                    await accountPage.captureAccountScreenshot('logout_modal', 'confirmation');
                });
            });
            await accountPage.close();
        });

        await allure.step('Click Cancel', async () => {
            const accountPage = await AccountPage.create(session.context, session.extensionId);
            await accountPage.goto();
            await accountPage.page
                .getByRole(accountPage.logoutButtonLocator.role, {
                    name: accountPage.logoutButtonLocator.name,
                    exact: accountPage.logoutButtonLocator.exact,
                })
                .click();
            await accountPage.clickCancelInLogoutDialog();
            await allure.step('Expected Result', async () => {
                await allure.step('The modal window is closed', async () => {
                    const isVisible = await accountPage.isLogoutDialogVisible();
                    expect(isVisible).toBe(false);
                });
                await allure.step('The user remains logged in', async () => {
                    const isLogoutButtonVisible = await accountPage.page.isVisible('button:has-text("Log out")');
                    expect(isLogoutButtonVisible).toBe(true);
                });
            });
            await accountPage.close();
        });

        await allure.step('Open modal window again and click X', async () => {
            const accountPage = await AccountPage.create(session.context, session.extensionId);
            await accountPage.goto();
            await accountPage.page
                .getByRole(accountPage.logoutButtonLocator.role, {
                    name: accountPage.logoutButtonLocator.name,
                    exact: accountPage.logoutButtonLocator.exact,
                })
                .click();
            await accountPage.closeLogoutDialog();
            await allure.step('Expected Result', async () => {
                await allure.step('The modal window is closed', async () => {
                    const isVisible = await accountPage.isLogoutDialogVisible();
                    expect(isVisible).toBe(false);
                });
                await allure.step('The user remains logged in', async () => {
                    const isLogoutButtonVisible = await accountPage.page.isVisible('button:has-text("Log out")');
                    expect(isLogoutButtonVisible).toBe(true);
                });
            });
            await accountPage.close();
        });

        await allure.step('Click Log Out button', async () => {
            const accountPage = await AccountPage.create(session.context, session.extensionId);
            await accountPage.logout();
            await accountPage.waitForLogoutConfirmation();
            const isLoggedOut = await accountPage.isLoggedOut();
            expect(isLoggedOut).toBe(true);
            await accountPage.captureAccountScreenshot('logout_confirmation_page');
            await accountPage.close();
        });

        await allure.step('Click on the extension icon', async () => {
            const newPopupPage = await VpnPopupPage.create(session.context, session.extensionId);
            await allure.step('Expected Result', async () => {
                await allure.step('Pop-ups consent page is opened', async () => {
                    await newPopupPage.waitForLoginButton();
                });
            });
            await newPopupPage.close();
        });
    });
};
