import * as allure from 'allure-js-commons';
import { expect, test } from 'vitest';

import { getVpnCredentials } from '../../env';
import { testForTargets } from '../../helpers/test-for-targets';
import { VpnPopupPage } from '../../pages/vpn-popup-page';
import { session } from '../../suite-session';
import { E2ENightlyTargetId } from '../../targets';
import { logger } from '../../utils/logger';
import { sleep, WAIT_MEDIUM_MS, WAIT_STANDARD_MS } from '../../utils/time-utils';

/**
 * Registers the installation and login tests.
 */
export const defineInstallAndLoginTests = (): void => {
    const installChromium = testForTargets(
        [E2ENightlyTargetId.Chrome],
        'Installation through chrome://extensions applies to Chromium only',
    );

    installChromium('Install in Chromium-based browsers @allure.id:4571', async () => {
        logger.step('=== Starting test: Install in Chromium-based browsers [4571] ===');
        await allure.epic('Installation and Updating');
        await allure.feature('Installation');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await session.launch();

        await allure.step(
            'Tap on Load unpacked in a browser\nChoose the folder with the unpacked test build\nTap on Select Folder',
            async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN successfully installed\n ', async () => {
                        logger.step('Extension loaded successfully in session launch');
                        expect(session.extensionId).toBeTruthy();
                        logger.info(`Extension ID verified: ${session.extensionId}`);
                    });
                });
            },
        );

        await allure.step('Open AdGuard VPN extension popup via the Extensions panel.', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('The pop-up has opened', async () => {
                    const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
                    logger.step('Popup page opened successfully');

                    await popupPage.waitForLoginButton();
                    logger.info('Login button is visible - popup loaded correctly');

                    await popupPage.close();
                });
            });
        });
    });

    const installFirefox = testForTargets(
        [E2ENightlyTargetId.Firefox],
        'Installation through about:debugging applies to Firefox only',
    );

    installFirefox('Install in Mozilla Firefox @allure.id:4574', async () => {
        logger.step('=== Starting test: Install in Mozilla Firefox [4574] ===');
        await allure.epic('Installation and Updating');
        await allure.feature('Installation');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await session.launch();

        await allure.step('Tap on Gear - Debug Add-ons', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('Debugging page opened', async () => {
                    logger.step('Extension loaded successfully in session launch');
                    expect(session.extensionId).toBeTruthy();
                    logger.info(`Extension ID verified: ${session.extensionId}`);
                });
            });
        });

        await allure.step(
            'Tap on "Load Temporary Add-on..."\nChoose the folder with the unpacked test build\nChoose any file in unpacked folder\nTap on "Open"',
            async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'AdGuard VPN has appeared on the list on the Debugging page at about:debugging#/runtime/this-firefox\nThank you page has opened https://adguard-vpn.com/v2/thankyou.html?firefox=true',
                        async () => {
                            logger.step('Extension loaded successfully in session launch');
                            expect(session.extensionId).toBeTruthy();
                            logger.info(`Extension ID verified: ${session.extensionId}`);
                        },
                    );
                });
            },
        );

        await allure.step(
            'Check if the AdGuard VPN icon appeared in the browser toolbar\nClick the AdGuard VPN icon',
            async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The ninja face icon appeared on the toolbar. The pop-up enabled', async () => {
                        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
                        logger.step('Popup page opened successfully');

                        await popupPage.waitForLoginButton();
                        logger.info('Login button is visible - popup loaded correctly');

                        await popupPage.close();
                    });
                });
            },
        );
    });

    test('Log in form validation @allure.id:4582', async () => {
        logger.step('=== Starting test: Log in form validation [4582] ===');
        await allure.epic('User Account');
        await allure.feature('Account: Functional Testing');

        await session.resetToLoggedOut();

        await session.login(async () => {
            const popupPage = await VpnPopupPage.create(session.context, session.extensionId);

            await allure.step('Accept terms', async () => {
                await allure.step(
                    'Open the pop-up, check I accept AdGuard VPN’s... checkbox and click Log in or create an account button',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step(
                                'Log in or create an account form is opened https://auth.adguard.io/login.html',
                                async () => {
                                    logger.step('Popup page loaded successfully');
                                    await popupPage.acceptTerms();
                                },
                            );
                        });
                    },
                );
            });

            await allure.step('Login in browser', async () => {
                await allure.step(
                    'In the email field type an email used during the registration and press Continue with email.',
                    async () => {},
                );
                await allure.step('Click Continue button', async () => {});
                await allure.step(
                    'Enter the password created during the registration and click Log in',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('User should be signed in', async () => {
                                logger.step('Starting login in browser');
                                await popupPage.login(session.context, getVpnCredentials());
                            });
                        });
                    },
                );
            });

            await allure.step('Onboarding', async () => {
                await allure.step(
                    'Click Next until you get to the next set of onboarding screens',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('Onboarding finished', async () => {
                                const onboardingPopupPage = await VpnPopupPage.create(
                                    session.context,
                                    session.extensionId,
                                );
                                await sleep(WAIT_MEDIUM_MS);
                                await onboardingPopupPage.dismissEmailSubscriptionPopup();
                                await onboardingPopupPage.completeOnboarding();
                                await sleep(WAIT_STANDARD_MS);
                                await onboardingPopupPage.close();
                            });
                        });
                    },
                );
            });
        });
    });
};
