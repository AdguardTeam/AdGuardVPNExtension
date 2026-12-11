import * as allure from 'allure-js-commons';
import { expect, test } from 'vitest';

import { AdguardTestPage, VpnTestPageStatus } from '../../pages/adguard-test-page';
import { VpnLocationsPage } from '../../pages/vpn-locations-page';
import { VpnPopupPage } from '../../pages/vpn-popup-page';
import { runWithCleanup } from '../../helpers/run-with-cleanup';
import { session } from '../../suite-session';
import { logger } from '../../utils/logger';
import {
    sleep,
    WAIT_EXTRA_LONG_MS,
    WAIT_KEYBOARD_MS,
    WAIT_LONG_MS,
    WAIT_MEDIUM_MS,
    WAIT_STANDARD_MS,
} from '../../utils/time-utils';

/**
 * Locations the saved-locations test saves.
 */
const SAVED_TEST_LOCATIONS = ['London', 'Paris'];

/**
 * Removes the given locations from the Saved list when they are saved.
 *
 * @param locationsPage Locations page of an open popup.
 * @param names Location names.
 */
const unsaveLocations = async (locationsPage: VpnLocationsPage, names: string[]): Promise<void> => {
    // eslint-disable-next-line no-restricted-syntax
    for (const name of names) {
        // eslint-disable-next-line no-await-in-loop
        if (await locationsPage.isLocationSaved(name)) {
            // eslint-disable-next-line no-await-in-loop
            await locationsPage.clickSaveIconForLocation(name);
            // eslint-disable-next-line no-await-in-loop
            if (await locationsPage.isNotificationVisible()) {
                // eslint-disable-next-line no-await-in-loop
                await locationsPage.closeNotification();
            }
        }
    }
};

/**
 * Registers the connection and locations tests.
 */
export const defineConnectionAndLocationsTests = (): void => {
    test('Connect function validation @allure.id:4597', async () => {
        logger.step('=== Starting test: Connect function validation [4597] ===');
        await allure.epic('Locations');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        let statusStart = 'Unknown';
        let statusAfterConnect = 'Unknown';
        let statusAfterDisconnect = 'Unknown';
        await allure.step('Check disconnected status', async () => {
            await allure.step(
                'Open https://adguard.com/en/test.html in a browser and find AdGuard VPN position\nCheck IP address and location',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Not running state should be observed', async () => {
                            await popupPage.page.reload();
                            await sleep(WAIT_LONG_MS);
                            await popupPage.waitForConnectButton();
                            logger.step('Connect button is visible');
                            const testPage = new AdguardTestPage(await session.context.newPage());
                            await testPage.goto();
                            statusStart = await testPage.getVpnStatus();
                            logger.info(`Initial VPN status: ${statusStart}`);
                            await testPage.close();
                            await sleep(WAIT_STANDARD_MS);
                        });
                    });
                },
            );
        });

        await allure.step('Connect and check connected status', async () => {
            await allure.step('Open the pop-up and click Connect button', async () => {});
            await allure.step('Check AdGuard VPN state on Adguard test page', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Running message should be displayed and colored with green. Different ip address should be presented',
                        async () => {
                            await popupPage.bringToFront();
                            await popupPage.dismissRateModalIfVisible();
                            await popupPage.connect();
                            await popupPage.waitForDisconnectButton();
                            logger.step('VPN connected');
                            await sleep(WAIT_EXTRA_LONG_MS);
                            const testPageAfterConnect = new AdguardTestPage(await session.context.newPage());
                            await testPageAfterConnect.goto();
                            await sleep(WAIT_LONG_MS);
                            statusAfterConnect = await testPageAfterConnect.getVpnStatus();
                            logger.info(`VPN status after connect: ${statusAfterConnect}`);
                            await testPageAfterConnect.close();
                        },
                    );
                });
            });
        });

        await allure.step('Check disconnected status', async () => {
            await allure.step(
                'Open https://adguard.com/en/test.html in a browser and find AdGuard VPN position\nCheck IP address and location',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Not running state should be observed', async () => {
                            await popupPage.bringToFront();
                            await popupPage.dismissRateModalIfVisible();
                            await popupPage.disconnect();
                            await popupPage.waitForConnectButton();
                            logger.step('VPN disconnected');
                            const testPageAfterDisconnect = new AdguardTestPage(await session.context.newPage());
                            await testPageAfterDisconnect.goto();
                            statusAfterDisconnect = await testPageAfterDisconnect.getVpnStatus();
                            logger.info(`VPN status after disconnect: ${statusAfterDisconnect}`);
                            await testPageAfterDisconnect.close();
                            await popupPage.close();
                        });
                    });
                },
            );
        });

        await allure.step('Verify status changes', async () => {
            await allure.step('Check AdGuard VPN state on Adguard test page', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Running message should be displayed and colored with green. Different ip address should be presented',
                        async () => {
                            expect(statusStart).toBe(VpnTestPageStatus.NotRunning);
                            expect(statusAfterConnect).toBe(VpnTestPageStatus.Running);
                            expect(statusAfterDisconnect).toBe(VpnTestPageStatus.NotRunning);
                        },
                    );
                });
            });
        });
    });

    test('Disconnect function validation @allure.id:4598', async () => {
        logger.step('=== Starting test: Disconnect function validation [4598] ===');
        await allure.epic('Connection & Locations');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        let statusStart = 'Unknown';
        let statusAfterDisconnect = 'Unknown';
        await allure.step(
            'Open https://adguard.com/en/test.html in a browser\nCheck IP address and location',
            async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adguard VPN state is running', async () => {
                        await popupPage.waitForConnectButton();
                        logger.step('Connect button is visible');
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.connect();
                        logger.step('VPN connected');
                        const testPage = new AdguardTestPage(await session.context.newPage());
                        await testPage.goto();
                        statusStart = await testPage.getVpnStatus();
                        logger.info(`Initial VPN status: ${statusStart}`);
                        await testPage.close();
                        await sleep(WAIT_STANDARD_MS);
                    });
                });
            },
        );
        await allure.step('Open pop-up window and click Disconnect', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step(
                    'Ninja is standing in front of the tree. Connect button is observed',
                    async () => {
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.disconnect();
                        await popupPage.waitForConnectButton();
                        logger.step('VPN disconnected');
                        const testPageAfterDisconnect = new AdguardTestPage(await session.context.newPage());
                        await testPageAfterDisconnect.goto();
                        statusAfterDisconnect = await testPageAfterDisconnect.getVpnStatus();
                        logger.info(`VPN status after disconnect: ${statusAfterDisconnect}`);
                        await testPageAfterDisconnect.close();
                        await popupPage.close();
                    },
                );
            });
        });
        await allure.step(
            'Check the Adguard VPN state on https://adguard.info/ru/test.html\nMake sure IP and location were changed',
            async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'State not running should be presented and colored in green. Different IP and location are presented',
                        async () => {
                            expect(statusStart).toBe(VpnTestPageStatus.Running);
                            expect(statusAfterDisconnect).toBe(VpnTestPageStatus.NotRunning);
                        },
                    );
                });
            },
        );
    });

    test('Validation of the possibility of selecting a country from the list @allure.id:4600', async () => {
        logger.step('=== Starting test: Validation of the possibility of selecting a country from the list [4600] ===');
        await allure.epic('Connection & Locations');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        await popupPage.bringToFront();
        await popupPage.dismissRateModalIfVisible();

        await allure.step('Open the pop-up\nTap on Country area', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('List of available countries is shown', async () => {
                    await popupPage.openLocationsList();
                    logger.step('Locations list opened');
                });
            });
        });

        const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);

        await allure.step('Choose Greece from the list', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step(
                    'The list of locations has closed. Youre back to the main window.\n\nVPN status is Connected. \n\nSweden is displayed at the bottom of the popup and SE on the icon.N',
                    async () => {
                        await locationsPage.selectLocation('Athens');
                        await sleep(WAIT_EXTRA_LONG_MS);
                        await popupPage.waitForDisconnectButton();
                        const currentCity = await popupPage.getCurrentCity();
                        logger.info(`Current city in popup: ${currentCity}`);
                        expect(currentCity).toContain('Athens');
                        logger.step('Connected to Athens (Greece)');
                    },
                );
            });
        });

        await allure.step('Go to https://adguard.com/en/test.htmll and check if location was changed', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('Location: Greece, Athens is displayed', async () => {
                    const testPage = new AdguardTestPage(await session.context.newPage());
                    await testPage.goto();
                    const location = await testPage.getVpnLocation();
                    logger.info(`VPN location: ${location}`);
                    expect(location).toContain('Greece');
                    await testPage.close();
                });
            });
        });

        await popupPage.bringToFront();
        await popupPage.dismissRateModalIfVisible();
        await popupPage.disconnect();
        await popupPage.waitForConnectButton();
        await popupPage.close();
        logger.step('VPN disconnected and popup closed');
    });

    test('Correct process of switching locations while being connected @allure.id:4601', async () => {
        logger.step('=== Starting test: Correct process of switching locations while being connected [4601] ===');
        await allure.epic('Connection & Locations');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        await popupPage.bringToFront();
        await popupPage.dismissRateModalIfVisible();
        await popupPage.openLocationsList();
        const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);
        await locationsPage.selectLocation('Berlin');
        await sleep(WAIT_EXTRA_LONG_MS);
        await popupPage.waitForDisconnectButton();
        logger.step('VPN connected to Berlin');

        await allure.step('Open https://adguard.com/en/test.html and check Location', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('Location: Germany, Berlin is displayed', async () => {
                    const testPage = new AdguardTestPage(await session.context.newPage());
                    await testPage.goto();
                    const location = await testPage.getVpnLocation();
                    logger.info(`VPN location before switch: ${location}`);
                    expect(location).toContain('Berlin');
                    await testPage.close();
                });
            });
        });

        await allure.step('Open the pop-up Tap on Country area', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('List of available countries is displayed', async () => {
                    await popupPage.bringToFront();
                    await popupPage.dismissRateModalIfVisible();
                    await popupPage.openLocationsList();
                    logger.step('Locations list opened');
                });
            });
        });

        await allure.step('Choose Finland from the list', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step(
                    'The list of locations has closed. Youre back to the main window.  VPN status is Connected.  Finland is displayed at the bottom of the popup and FI on the icon.',
                    async () => {
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await locationsPage.selectLocation('Helsinki');
                        await sleep(WAIT_EXTRA_LONG_MS);
                        await popupPage.waitForDisconnectButton();
                        const currentCity = await popupPage.getCurrentCity();
                        logger.info(`Current city in popup: ${currentCity}`);
                        expect(currentCity).toContain('Helsinki');
                        logger.step('Switched to Helsinki (Finland), VPN still connected');
                    },
                );
            });
        });

        await allure.step(
            'Go to https://adguard.info/en/test.html and check if location was changed',
            async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Location: Finland, Helsinki is displayed', async () => {
                        const testPage = new AdguardTestPage(await session.context.newPage());
                        await testPage.goto();
                        const location = await testPage.getVpnLocation();
                        logger.info(`VPN location after switch to Finland: ${location}`);
                        expect(location).toContain('Helsinki');
                        await testPage.close();
                    });
                });
            },
        );

        await popupPage.bringToFront();
        await popupPage.dismissRateModalIfVisible();
        await popupPage.disconnect();
        await popupPage.waitForConnectButton();
        await popupPage.close();
        logger.step('VPN disconnected and popup closed');
    });

    test('Location search @allure.id:4603', async () => {
        logger.step('=== Starting test: Location search [4603] ===');
        await allure.epic('Connection & Locations');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        await popupPage.bringToFront();
        await popupPage.dismissRateModalIfVisible();
        await popupPage.openLocationsList();

        const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);

        await allure.step('Open the pop-up and tap on Country area', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('List of available countries is shown', async () => {
                    const titles = await locationsPage.getVisibleLocationTitles();
                    logger.info(`Locations list shown with ${titles.length} locations`);
                    expect(titles.length).toBeGreaterThan(0);
                });
            });
        });

        await allure.step('Click on Search area and enter a country name with a mistake, for example, Gernany', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('Location not found message is displayed', async () => {
                    await locationsPage.fillLocationSearch('Gernany');
                    const isNotFound = await locationsPage.isLocationNotFoundVisible();
                    expect(isNotFound).toBe(true);
                    logger.info('Location not found message is displayed');
                });
            });
        });

        await allure.step('Click on Search area and enter a country name: Germany', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('Only Germany locations are shown', async () => {
                    await locationsPage.clearLocationSearch();
                    await locationsPage.fillLocationSearch('Germany');
                    const titles = await locationsPage.getVisibleLocationTitles();
                    logger.info(`Locations after searching "Germany": ${titles.join('; ')}`);
                    expect(titles.length).toBeGreaterThan(0);
                    expect(titles.every((t) => t.toLowerCase().includes('germany'))).toBe(true);
                });
            });
        });

        await allure.step('Click on Search area and enter a country code: US', async () => {
            await allure.step('Expected Result', async () => {
                await allure.step('All of USA locations are displayed and every location that have us in their name are displayed also.', async () => {
                    await locationsPage.clearLocationSearch();
                    await locationsPage.fillLocationSearch('US');
                    await expect.poll(
                        async () => {
                            const titles = await locationsPage.getVisibleLocationTitles();
                            logger.info(`US search titles (${titles.length}): ${titles.join('; ')}`);

                            return titles.length > 0 && titles.every((t) => {
                                const lower = t.toLowerCase();

                                return lower.includes('united states') || lower.includes('us');
                            });
                        },
                        { timeout: WAIT_LONG_MS },
                    ).toBe(true);
                    const titles = await locationsPage.getVisibleLocationTitles();
                    expect(titles.some((t) => t.toLowerCase().includes('united states'))).toBe(true);
                });
            });
        });

        await popupPage.close();
    });

    test('Refresh button @allure.id:4612', async () => {
        logger.step('=== Starting test: Refresh button [4612] ===');
        await allure.epic('Connection & Locations');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);
        const pingPattern = /^\d+ ms$/;
        const isValidPing = (ping: string): boolean => ping === 'Offline' || pingPattern.test(ping);

        await runWithCleanup(async () => {
            await allure.step('Open the pop-up.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The popup has opened.', async () => {
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.waitForMainScreen();
                        logger.step('Popup opened');
                    });
                });
            });

            await allure.step('Click on a location at the bottom of the popup.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list of locations is displayed in the popup.', async () => {
                        await popupPage.openLocationsList();
                        await expect.poll(
                            async () => {
                                const texts = await locationsPage.getPingTexts();

                                return texts.length > 0
                                    && texts.every(isValidPing)
                                    && texts.some((ping) => pingPattern.test(ping));
                            },
                            { timeout: WAIT_LONG_MS },
                        ).toBe(true);
                        const rowCount = await locationsPage.getVisibleRowCount();
                        const pingTexts = await locationsPage.getPingTexts();
                        expect(rowCount).toBeGreaterThan(0);
                        expect(pingTexts.length).toBe(rowCount);
                        logger.step(`Locations list opened: ${rowCount} rows with pings`);
                    });
                });
            });

            await allure.step('Click on the refresh button.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'You see a refresh animation (3 dots). Ping number is updated for every location '
                        + '(its okay if some of the locations are unavailable).',
                        async () => {
                            const rowCount = await locationsPage.getVisibleRowCount();
                            const pingsBefore = await locationsPage.getPingTexts();
                            logger.info(`Rows in the locations list: ${rowCount}`);
                            logger.info(`Pings before refresh: ${pingsBefore.join(', ')}`);

                            const refreshStartedAt = Date.now();
                            await locationsPage.clickRefresh();

                            await expect.poll(
                                async () => {
                                    const inProgress = await locationsPage.isRefreshInProgress();
                                    const loaderCount = await locationsPage.getPingLoaderCount();
                                    const dotsCount = await locationsPage.getPingDotsCount();
                                    const pingTexts = await locationsPage.getPingTexts();
                                    logger.info(`Refresh in progress: ${inProgress}`);
                                    logger.info(`Refresh loaders: ${loaderCount} of ${rowCount} rows`);
                                    logger.info(`Refresh dots: ${dotsCount} of ${rowCount * 3}`);
                                    logger.info(
                                        `Empty ping texts: ${pingTexts.filter((ping) => ping === '').length}`,
                                    );
                                    return inProgress
                                        && loaderCount === rowCount
                                        && dotsCount === rowCount * 3
                                        && pingTexts.length === rowCount
                                        && pingTexts.every((ping) => ping === '');
                                },
                                { timeout: WAIT_LONG_MS, interval: WAIT_KEYBOARD_MS },
                            ).toBe(true);
                            logger.step('Refresh animation with 3 dots per location is shown');

                            await locationsPage.waitForRefreshFinished(WAIT_EXTRA_LONG_MS);
                            logger.info(`Refresh took ${Date.now() - refreshStartedAt} ms`);

                            const loaderCountAfter = await locationsPage.getPingLoaderCount();
                            const dotsCountAfter = await locationsPage.getPingDotsCount();
                            const pingsAfter = await locationsPage.getPingTexts();
                            const changedCount = pingsAfter.filter((ping, i) => ping !== pingsBefore[i]).length;
                            logger.info(`Pings after refresh: ${pingsAfter.join(', ')}`);
                            logger.info(`Pings changed: ${changedCount} of ${pingsAfter.length} (information only)`);

                            expect(loaderCountAfter).toBe(0);
                            expect(dotsCountAfter).toBe(0);
                            expect(pingsAfter.length).toBe(rowCount);
                            expect(pingsAfter.every(isValidPing)).toBe(true);
                            const numericPings = pingsAfter
                                .filter((ping) => pingPattern.test(ping))
                                .map((ping) => Number.parseInt(ping, 10));
                            logger.info(
                                `Numeric pings after refresh: ${numericPings.length} of ${pingsAfter.length}`,
                            );
                            expect(numericPings.length).toBeGreaterThan(0);
                            expect(numericPings.every((ping) => ping >= 1 && ping <= 2000)).toBe(true);
                            logger.step('Refresh finished and every location shows a ping again');
                        },
                    );
                });
            });
        }, async () => {
            if (!popupPage.page.isClosed()) {
                await popupPage.close();
            }
        });
    });

    test('Saved locations @allure.id:7208', async () => {
        logger.step('=== Starting test: Saved locations [7208] ===');
        await allure.epic('Connection & Locations');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        await popupPage.bringToFront();
        await popupPage.dismissRateModalIfVisible();
        await popupPage.openLocationsList();

        const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);

        // The save icon is a toggle: a retry or an earlier run can leave London or
        // Paris saved, so the test starts from an empty Saved list.
        await unsaveLocations(locationsPage, SAVED_TEST_LOCATIONS);

        await runWithCleanup(async () => {
            await allure.step('Click on flag icon on Berlin location field', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('flag icon filled with green color', async () => {
                        await locationsPage.clickSaveIconForLocation('London');
                        const isSaved = await locationsPage.isLocationSaved('London');
                        expect(isSaved).toBe(true);
                        logger.info('London saved successfully');
                    });
                });
            });

            await allure.step('Add Paris and Athens also to a Saved list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'flag icon filled with green color for both of these locations',
                        async () => {
                            await locationsPage.clickSaveIconForLocation('Paris');

                            const isParisSaved = await locationsPage.isLocationSaved('Paris');
                            expect(isParisSaved).toBe(true);
                            logger.info('Paris saved successfully');
                        },
                    );
                });
            });

            await allure.step('Switch to Saved tab', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'The list of saved locations is displayed.The list isnt empty.',
                        async () => {
                            await locationsPage.switchToSavedLocationsTab();

                            const isLondonVisible = await locationsPage.isLocationVisible('London');
                            const isParisVisible = await locationsPage.isLocationVisible('Paris');
                            expect(isLondonVisible).toBe(true);
                            expect(isParisVisible).toBe(true);
                            logger.info('Saved tab shows all saved locations');
                        },
                    );
                });
            });

            await allure.step('Click on the flag icon near Berlin location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Berlin location is no longer displayed in the Saved tab.Snack Location deleted from Saved has displayed.',
                        async () => {
                            await locationsPage.clickSaveIconForLocation('London');

                            const notificationText = await locationsPage.getNotificationText();
                            expect(notificationText).toBeTruthy();
                            expect(notificationText).toContain('Location deleted from Saved');
                            logger.info(`Notification shown: ${notificationText}`);
                        },
                    );
                });
            });

            await allure.step('Click Undo on the snack.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Berlin location is displayed in the Saved tab again.Snack is no longer displayed.',
                        async () => {
                            await locationsPage.clickUndoOnNotification();
                            await sleep(WAIT_MEDIUM_MS);

                            const isLondonVisible = await locationsPage.isLocationVisible('London');
                            expect(isLondonVisible).toBe(true);

                            const isNotificationVisible = await locationsPage.isNotificationVisible();
                            expect(isNotificationVisible).toBe(false);
                            logger.info('London restored via Undo');
                        },
                    );
                });
            });

            await allure.step('Click on the flag icon near Berlin location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Berlin location is no longer displayed in the Saved tab.Snack Location deleted from Saved has displayed.',
                        async () => {
                            await locationsPage.clickSaveIconForLocation('London');

                            const notificationText = await locationsPage.getNotificationText();
                            expect(notificationText).toBeTruthy();
                            expect(notificationText).toContain('Location deleted from Saved');
                            logger.info('London removed again, notification shown');
                        },
                    );
                });
            });

            await allure.step('Click X button on the snack.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Berlin location is still missing from Saved tab. Snack has dissapeared.',
                        async () => {
                            await locationsPage.closeNotification();
                            await sleep(WAIT_MEDIUM_MS);

                            const isLondonVisible = await locationsPage.isLocationVisible('London');
                            expect(isLondonVisible).toBe(false);

                            const isNotificationVisible = await locationsPage.isNotificationVisible();
                            expect(isNotificationVisible).toBe(false);
                            logger.info('London removed permanently, notification closed');
                        },
                    );
                });
            });

            await allure.step('Close the popup -> open it again -> open Locations tab', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Saved tab is displaying.', async () => {
                        await popupPage.close();
                        await sleep(WAIT_STANDARD_MS);

                        const newPopupPage = await VpnPopupPage.create(session.context, session.extensionId);
                        await newPopupPage.bringToFront();
                        await newPopupPage.dismissRateModalIfVisible();
                        await newPopupPage.openLocationsList();

                        const newLocationsPage = new VpnLocationsPage(newPopupPage.page, session.extensionId);
                        const isParisVisible = await newLocationsPage.isLocationVisible('Paris');
                        expect(isParisVisible).toBe(true);

                        await newPopupPage.close();
                        logger.info('Saved locations persist after popup reopen');
                    });
                });
            });

            await allure.step(
                'Open DevTools on background.js go to Application -> Extension storage',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Key saved.location.ids shouldnt be empty', async () => {
                            const storagePopupPage = await VpnPopupPage.create(session.context, session.extensionId);
                            const storageData = await storagePopupPage.page.evaluate(
                                async () => chrome.storage.local.get('saved.location.ids'),
                            );
                            await storagePopupPage.close();
                            logger.info(`Extension storage saved.location.ids: ${JSON.stringify(storageData['saved.location.ids'])}`);

                            expect(storageData['saved.location.ids']).toBeDefined();
                            expect(Array.isArray(storageData['saved.location.ids'])).toBe(true);
                            // This is the extension's own storage, read through page.evaluate
                            const savedLocationIds = storageData['saved.location.ids'] as unknown[];
                            expect(savedLocationIds.length).toBeGreaterThan(0);
                            logger.info(`Saved location IDs: ${JSON.stringify(savedLocationIds)}`);
                        });
                    });
                },
            );
        }, async () => {
            const cleanupPopupPage = await VpnPopupPage.create(session.context, session.extensionId);
            try {
                await cleanupPopupPage.openLocationsList();
                await unsaveLocations(
                    new VpnLocationsPage(cleanupPopupPage.page, session.extensionId),
                    SAVED_TEST_LOCATIONS,
                );
            } finally {
                await cleanupPopupPage.close();
            }
        });
    });
};
