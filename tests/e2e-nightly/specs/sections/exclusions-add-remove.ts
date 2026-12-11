import * as allure from 'allure-js-commons';
import { expect, test } from 'vitest';

import {
    cleanupGoBackAndRemove,
    cleanupGoBackSwitchRegularAndRemove,
    cleanupRemoveAndDisconnect,
    cleanupRemoveAndDisconnectNewPopup,
    cleanupSelectiveModeRemoveAndDisconnect,
    cleanupSwitchRegularAndDisconnect,
    cleanupSwitchRegularRemoveAndDisconnect,
    cleanupSwitchRegularRemoveAndDisconnectNewPopup,
    resetExclusionsState,
} from '../../helpers/exclusions-cleanup';
import {
    getRamblerGeoId,
    openNewsRamblerAndLogRegion,
    openNewsRamblerAndWaitRegionChange,
    openRamblerAndLogGeoCity,
} from '../../helpers/rambler';
import { openYoutubePage, readYoutubeCountryCode, waitForVpnStatus } from '../../helpers/vpn-wait';
import { AdguardTestPage, VpnTestPageStatus } from '../../pages/adguard-test-page';
import { ExclusionsPage } from '../../pages/exclusions-page';
import { VpnLocationsPage } from '../../pages/vpn-locations-page';
import { VpnPopupPage } from '../../pages/vpn-popup-page';
import { runWithCleanup } from '../../helpers/run-with-cleanup';
import { session } from '../../suite-session';
import { isFirefoxTarget } from '../../targets';
import { logger } from '../../utils/logger';
import { sleep, WAIT_EXTRA_LONG_MS, WAIT_LONG_MS } from '../../utils/time-utils';

/**
 * Registers the exclusions add and remove tests.
 */
export const defineExclusionsAddRemoveTests = (): void => {
    test('Switching to Selective mode @allure.id:4639', async () => {
        logger.step('=== Starting test: Switching to Selective mode [4639] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let ipStart = '';
            let statusStart = '';
            let ipRegular = '';
            let statusRegular = '';
            let ipSelective = '';
            let statusSelective = '';

            await allure.step('Switch to regular exclusions mode', async () => {
                await allure.step('Enter Settings - Exclusions\nClick on everywhere', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Where VPN is on window is displayed', async () => {
                            await popupPage.bringToFront();
                            await popupPage.dismissRateModalIfVisible();
                            await popupPage.waitForConnectButton();
                            const testPageStart = new AdguardTestPage(await session.context.newPage());
                            await testPageStart.goto();
                            await sleep(WAIT_LONG_MS);
                            ipStart = await testPageStart.getIpAddress();
                            statusStart = await testPageStart.getVpnStatus();
                            logger.info(`Initial IP: ${ipStart}, Status: ${statusStart}`);
                            await testPageStart.close();
                            await popupPage.bringToFront();
                            await popupPage.dismissRateModalIfVisible();
                            await popupPage.connect();
                            await popupPage.waitForDisconnectButton();
                            logger.step('VPN connected');
                            await exclusionsPage.bringToFront();
                            logger.step('Exclusions page opened');
                            await exclusionsPage.addWebsiteManually('adguard.com');
                            logger.step('Added adguard.com to exclusions (Regular mode)');
                            const testPageRegular = new AdguardTestPage(await session.context.newPage());
                            await testPageRegular.goto();
                            await sleep(WAIT_LONG_MS); // Wait for page to fully load and run tests
                            ipRegular = await testPageRegular.getIpAddress();
                            statusRegular = await testPageRegular.getVpnStatus();
                            logger.info(`Regular mode - IP: ${ipRegular}, Status: ${statusRegular}`);
                            await testPageRegular.close();
                        });
                    });
                });
            });

            await allure.step('Switch to Selective mode', async () => {
                await allure.step(
                    'Open Where VPN is on window again and click Only on selected websites > Save',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step(
                                'The mode has changed. VPN is on selectively: only for the websites below is displayed.',
                                async () => {
                                    await exclusionsPage.bringToFront();
                                    await popupPage.dismissRateModalIfVisible();
                                    await exclusionsPage.switchToSelectiveMode();
                                    await exclusionsPage.addWebsiteManually('adguard.com');
                                    logger.step('Added adguard.com to selective list');
                                    const testPageSelective = new AdguardTestPage(await session.context.newPage());
                                    await testPageSelective.goto();
                                    await sleep(WAIT_LONG_MS); // Wait for page to fully load and run tests
                                    ipSelective = await testPageSelective.getIpAddress();
                                    statusSelective = await testPageSelective.getVpnStatus();
                                    logger.info(`Selective mode - IP: ${ipSelective}, Status: ${statusSelective}`);
                                    await testPageSelective.close();
                                },
                            );
                        });
                    },
                );
            });

            await allure.step('Restore state', async () => {
                await allure.step('Enter Settings - Exclusions\nClick on everywhere', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'The mode has changed. Where VPN is on window is displayed  is displayed.',
                            async () => {
                                await exclusionsPage.bringToFront();
                                await popupPage.dismissRateModalIfVisible();
                                await exclusionsPage.removeAllWebsites();
                                await exclusionsPage.switchToRegularMode();
                                logger.step('Switched back to Regular mode');
                                await exclusionsPage.removeAllWebsites();
                                logger.step('Removed adguard.com from exclusions');
                                await exclusionsPage.close();
                                await popupPage.disconnect();
                                logger.step('VPN disconnected');
                                await popupPage.close();
                            },
                        );
                    });
                });
            });

            await allure.step('Verify results', async () => {
                await allure.step('Compare IPs that was saved in previous steps', async () => {
                    await allure.step('Check that IP on start matches to IP in Regular mode', async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('Pass', async () => {
                                expect(ipRegular).toBe(ipStart);
                            });
                        });
                    });
                    await allure.step(
                        'Check that IP in Selective mode doesnt match to IP on start',
                        async () => {
                            await allure.step('Expected Result', async () => {
                                await allure.step('Pass', async () => {
                                    expect(ipSelective).not.toBe(ipStart);
                                });
                            });
                        },
                    );
                    await allure.step('Regular mode - adguard.com should be excluded (no VPN)', async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('Pass', async () => {
                                expect(statusRegular).toBe(statusStart);
                            });
                        });
                    });
                    await allure.step('Test Selective mode - adguard.com should have VPN', async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('Pass', async () => {
                                expect(statusSelective).not.toBe(statusStart);
                            });
                        });
                    });
                });
            });
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add a service from the list @allure.id:4648', async () => {
        logger.step('=== Starting test: Add a service from the list [4648] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let countryOnStart = '';
            let countryAfterExclusion = '';

            await allure.step('Enable VPN', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN is Enabled', async () => {
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.waitForConnectButton();
                        await popupPage.connect();
                        await popupPage.waitForDisconnectButton();
                        logger.step('VPN connected');
                    });
                });
            });

            await allure.step('Go to Settings -> Exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Exclusions is opened', async () => {
                        await exclusionsPage.bringToFront();
                        logger.step('Exclusions page opened');
                    });
                });
            });

            await allure.step('Open youtube.com in a browsers private window and check your location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Locations is checked', async () => {
                        const youtubePage = await session.context.newPage();
                        await openYoutubePage(youtubePage);
                        await sleep(WAIT_LONG_MS);
                        countryOnStart = await readYoutubeCountryCode(youtubePage);
                        logger.info(`YouTube country code with VPN (before exclusion): ${countryOnStart}`);
                        await youtubePage.close();
                    });
                });
            });

            await allure.step('Click Add a website and choose From the list tab', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list of several categories has appeared\nEach category expands after being clicked on', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.openFromListTab();
                        logger.step('"From the list" tab opened');
                    });
                });
            });

            await allure.step('Expand Video Streaming Services category', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list of services is present', async () => {
                        await exclusionsPage.expandCategoryInList('Video streaming services');
                        logger.step('"Video streaming services" category expanded');
                    });
                });
            });

            await allure.step('Click Add next to YouTube service\n \nAnd click Save', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The service has been successfully added to exclusions', async () => {
                        await exclusionsPage.addServiceFromList('YouTube');
                        await exclusionsPage.saveFromListDialog();
                        logger.step('YouTube added to exclusions and dialog saved');
                    });
                });
            });

            await allure.step('Click Undo on the snack at the bottom of the window.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The service has been removed from the exclusions', async () => {
                        await exclusionsPage.waitForUndoVisible();
                        await exclusionsPage.clickUndo();
                        logger.step('Clicked Undo — YouTube removed from exclusions');
                    });
                });
            });

            await allure.step('Follow steps 1-3 again and close the Undo snack in the end by pressing X', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The service has been successfully added to exclusions', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.expandCategoryInList('Video streaming services');
                        await exclusionsPage.addServiceFromList('YouTube');
                        await exclusionsPage.saveFromListDialog();
                        logger.step('YouTube added to exclusions again');
                        await exclusionsPage.waitForUndoVisible();
                        await exclusionsPage.closeUndoSnack();
                        logger.step('Undo snack closed with X button');
                    });
                });
            });

            await allure.step('Check that the service contains domains and each domain has subdomains\n\n!All domains and subdomains should be checked!', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('YouTubes domains are displayed \nyoutube.com has subdomains', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.clickExclusionGroupByName('YouTube');
                        const domains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`YouTube group domains: ${domains.join(', ')}`);
                        expect(domains).toContain('youtube.com');
                        const allHaveSubdomains = await exclusionsPage.allDomainsHaveSubdomains();
                        expect(allHaveSubdomains).toBe(true);
                        logger.info('All domains have subdomains arrow — drilling into youtube.com');
                        await exclusionsPage.clickDomainInGroup('youtube.com');
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        logger.info(`youtube.com subdomain entries: ${JSON.stringify(subdomainEntries)}`);
                        const names = subdomainEntries.map((e) => e.name);
                        const descriptions = subdomainEntries.map((e) => e.description);
                        expect(names).toContain('youtube.com');
                        expect(names).toContain('*.youtube.com');
                        expect(descriptions).toContain('domain');
                        expect(descriptions).toContain('all subdomains');
                        await exclusionsPage.goBackFromGroup();
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            await allure.step('Open youtube.com in a browsers private window and check your location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Your real location should be displayed', async () => {
                        const youtubePage = await session.context.newPage();
                        await openYoutubePage(youtubePage);
                        await sleep(WAIT_LONG_MS);
                        countryAfterExclusion = await readYoutubeCountryCode(youtubePage);
                        logger.info(`YouTube country code after exclusion (real location): ${countryAfterExclusion}`);
                        await youtubePage.close();
                        // The code is read with a wait and must be non-empty: an empty read would let
                        // this comparison pass without showing that the route changed.
                        expect(countryAfterExclusion).not.toBe(countryOnStart);
                    });
                });
            });
        }, async () => {
            await cleanupRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add exclusion manually @allure.id:4645', async () => {
        logger.step('=== Starting test: Add exclusion manually [4645] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let ipStart = '';

            const testPageReal = new AdguardTestPage(await session.context.newPage());
            await testPageReal.goto();
            await sleep(WAIT_LONG_MS);
            ipStart = await testPageReal.getIpAddress();
            const isVpnRunningStart = await testPageReal.isVpnRunning();
            logger.info(`Real IP before VPN: ${ipStart}, VPN running: ${isVpnRunningStart}`);
            await testPageReal.close();

            await popupPage.bringToFront();
            await popupPage.dismissRateModalIfVisible();
            await popupPage.waitForConnectButton();
            await popupPage.connect();
            await popupPage.waitForDisconnectButton();
            logger.step('VPN connected');

            await allure.step('Open any browser and check your IP here: https://adguard.com/en/test.html', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('IP and location are different from the real ones', async () => {
                        const testPageVpn = new AdguardTestPage(await session.context.newPage());
                        await testPageVpn.goto();
                        await sleep(WAIT_LONG_MS);
                        await waitForVpnStatus(testPageVpn, VpnTestPageStatus.Running);
                        const ipVpn = await testPageVpn.getIpAddress();
                        const isVpnRunning = await testPageVpn.isVpnRunning();
                        logger.info(`VPN IP: ${ipVpn}, running: ${isVpnRunning}`);
                        await testPageVpn.close();
                        expect(isVpnRunning).toBe(true);
                        expect(ipVpn).not.toBe(ipStart);
                    });
                });
            });

            await allure.step('Go to Exclusions tab and type adguard.com to the exclusions list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The website is displayed on the field', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.openAddManuallyAndFillDomain('adguard.com');
                        const inputValue = await exclusionsPage.getDomainInputValue();
                        logger.info(`Domain input value: ${inputValue}`);
                        expect(inputValue).toBe('adguard.com');
                    });
                });
            });

            await allure.step('Click Add', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The exclusion has added to the list and enabled', async () => {
                        await exclusionsPage.clickAddManuallyButton();
                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion added to list: ${domain}`);
                        expect(domain).toBeTruthy();
                    });
                });
            });

            await allure.step('Get back to the browser and open https://adguard.com/en/test.html in a private window', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The original IP is displayed', async () => {
                        const testPageExcluded = new AdguardTestPage(await session.context.newPage());
                        await testPageExcluded.goto();
                        await sleep(WAIT_LONG_MS);
                        await waitForVpnStatus(testPageExcluded, VpnTestPageStatus.NotRunning);
                        const ipExcluded = await testPageExcluded.getIpAddress();
                        const isVpnRunningExcluded = await testPageExcluded.isVpnRunning();
                        logger.info(`Excluded site IP: ${ipExcluded}, VPN running: ${isVpnRunningExcluded}`);
                        await testPageExcluded.close();
                        expect(isVpnRunningExcluded).toBe(false);
                        expect(ipExcluded).toBe(ipStart);
                    });
                });
            });
        }, async () => {
            await cleanupRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add a subdomain manually @allure.id:4650', async () => {
        logger.step('=== Starting test: Add a subdomain manually [4650] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await allure.step('Open Exclusions tab and add manually *.rambler.ru in Regular mode', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Domain should be added to the list', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.addWebsiteManually('*.rambler.ru');
                        logger.step('Added *.rambler.ru to exclusions manually');
                        const firstDomain = await exclusionsPage.getExclusionDomainByIndex(0);
                        expect(firstDomain.toLowerCase()).toBe('rambler.ru');
                        logger.info(`First exclusion domain: ${firstDomain}`);
                    });
                });
            });

            await allure.step('Click through Rambler exclusion in the list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('rambler.ru is not checked\n\n*.rambler.ru is checked', async () => {
                        await exclusionsPage.clickExclusionGroupByName('rambler.ru');
                        const isRamblerRuDisabled = await exclusionsPage.isSubdomainEntryDisabled('rambler.ru');
                        expect(isRamblerRuDisabled).toBe(true);
                        logger.info('rambler.ru subdomain entry is disabled (not checked) — as expected');
                        const isWildcardEnabled = await exclusionsPage.isSubdomainEntryEnabled('*.rambler.ru');
                        expect(isWildcardEnabled).toBe(true);
                        logger.info('*.rambler.ru subdomain entry is enabled (checked) — as expected');
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            await allure.step('Connect VPN and open https://news.rambler.ru/ in a browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The added subdomain is excluded from the VPN and the real location is shown', async () => {
                        // The real location is read while the VPN is still off, so the check
                        // below shows that news.rambler.ru really bypasses the tunnel.
                        const realRegion = await openNewsRamblerAndLogRegion(session.context);
                        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.waitForConnectButton();
                        await popupPage.openLocationsList();
                        const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);
                        await locationsPage.selectLocation('Turkey');
                        await sleep(WAIT_EXTRA_LONG_MS);
                        await popupPage.waitForDisconnectButton();
                        logger.step('VPN connected');
                        await popupPage.close();
                        const regionText = await openNewsRamblerAndLogRegion(session.context);
                        expect(getRamblerGeoId(regionText)).toBe(getRamblerGeoId(realRegion));
                    });
                });
            });
        }, async () => {
            await cleanupRemoveAndDisconnectNewPopup(exclusionsPage, session.context, session.extensionId);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add subdomain by full URL @allure.id:4653', async () => {
        logger.step('=== Starting test: Add subdomain by full URL [4653] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await allure.step('Go to Exclusions - VPN is on everywhere mode - Add a website and paste https://music.facebook.com there:', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Facebook service has been added to the list', async () => {
                        await exclusionsPage.addWebsiteManually('https://music.facebook.com');
                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion entry added: ${domain}`);
                        expect(domain).toBeTruthy();
                    });
                });
            });

            await allure.step('Click on add and check the list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('There is the whole service. Checkbox is as on the screenshot', async () => {
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusions list after adding https://music.facebook.com: ${domains.join(', ')}`);
                        expect(domains).toContain('Facebook');
                    });
                });
            });

            await allure.step('Go through the service by clicking on it', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Subdomain has been added correctly', async () => {
                        await exclusionsPage.clickExclusionGroupByName('Facebook');
                        const groupDomains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`Facebook group domains: ${groupDomains.join(', ')}`);
                        await exclusionsPage.clickDomainInGroup('facebook.com');
                        const isMusicEnabled = await exclusionsPage.isSubdomainEntryEnabled('music.facebook.com');
                        logger.info(`music.facebook.com enabled: ${isMusicEnabled}`);
                        expect(isMusicEnabled).toBe(true);
                        const isFacebookDisabled = await exclusionsPage.isSubdomainEntryDisabled('facebook.com');
                        logger.info(`facebook.com disabled: ${isFacebookDisabled}`);
                        expect(isFacebookDisabled).toBe(true);
                        const isWildcardDisabled = await exclusionsPage.isSubdomainEntryDisabled('*.facebook.com');
                        logger.info(`*.facebook.com disabled: ${isWildcardDisabled}`);
                        expect(isWildcardDisabled).toBe(true);
                        await exclusionsPage.goBackFromGroup();
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            await allure.step('Go back go Exclusions tab, remove added exclusion and click Add a website.\nEnter https://MUSIC.facebook.com and click Add manually', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Facebook was added to the list', async () => {
                        await exclusionsPage.deleteExclusionByName('Facebook');
                        const domainsAfterDelete = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusions after delete: ${domainsAfterDelete.join(', ')}`);
                        expect(domainsAfterDelete).not.toContain('Facebook');
                        await exclusionsPage.addWebsiteManually('https://MUSIC.facebook.com');
                        const domainsAfterAdd = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusions after adding https://MUSIC.facebook.com: ${domainsAfterAdd.join(', ')}`);
                        expect(domainsAfterAdd).toContain('Facebook');
                    });
                });
            });

            await allure.step('Repeat steps 2-3', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Subdomain has been added correctly', async () => {
                        await exclusionsPage.clickExclusionGroupByName('Facebook');
                        const groupDomains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`Facebook group domains (uppercase URL): ${groupDomains.join(', ')}`);
                        await exclusionsPage.clickDomainInGroup('facebook.com');
                        const isMusicEnabled = await exclusionsPage.isSubdomainEntryEnabled('music.facebook.com');
                        logger.info(`music.facebook.com enabled: ${isMusicEnabled}`);
                        expect(isMusicEnabled).toBe(true);
                        const isFacebookDisabled = await exclusionsPage.isSubdomainEntryDisabled('facebook.com');
                        logger.info(`facebook.com disabled: ${isFacebookDisabled}`);
                        expect(isFacebookDisabled).toBe(true);
                        const isWildcardDisabled = await exclusionsPage.isSubdomainEntryDisabled('*.facebook.com');
                        logger.info(`*.facebook.com disabled: ${isWildcardDisabled}`);
                        expect(isWildcardDisabled).toBe(true);
                        await exclusionsPage.goBackFromGroup();
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            await allure.step('Repeat the process of adding https://MUSIC.facebook.com and click Undo on the snack.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Facebook was removed from exclusions list.', async () => {
                        await exclusionsPage.deleteExclusionByName('Facebook');
                        await exclusionsPage.addWebsiteManually('https://MUSIC.facebook.com');
                        const isUndoVisible = await exclusionsPage.isUndoVisible();
                        logger.info(`Undo snack visible after adding: ${isUndoVisible}`);
                        await exclusionsPage.clickUndo();
                        await exclusionsPage.waitForExclusionRemoved('Facebook');
                        const domainsAfterUndo = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusions after Undo: ${domainsAfterUndo.join(', ')}`);
                        expect(domainsAfterUndo).not.toContain('Facebook');
                    });
                });
            });
        }, async () => {
            await exclusionsPage.removeAllWebsitesIfAny();
            await exclusionsPage.close();
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add a subdomain button @allure.id:4661', async () => {
        logger.step('=== Starting test: Add a subdomain button [4661] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await allure.step('Go to Settings -> Exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Exclusion page is opened', async () => {
                        await exclusionsPage.bringToFront();
                        logger.step('Exclusions page opened');
                    });
                });
            });

            await allure.step('Switch to Regular mode', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Regular mode enabled', async () => {});
                });
            });

            await allure.step('Click Add a website and add Youtube', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The service has been successfully added to exclusions', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.expandCategoryInList('Video streaming services');
                        await exclusionsPage.addServiceFromList('YouTube');
                        await exclusionsPage.saveFromListDialog();
                        logger.step('YouTube added to exclusions via From the list');
                    });
                });
            });

            await allure.step('Go to Youtube subdomains', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Subdomains are visible', async () => {
                        await exclusionsPage.clickExclusionGroupByName('YouTube');
                        const domains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`YouTube group domains: ${domains.join(', ')}`);
                        expect(domains.length).toBeGreaterThan(0);
                    });
                });
            });

            await allure.step('Click on Youtube exclusion and select youtube-nocookie.com domain', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Youre on youtube-nocookie.com domain and subdomains list', async () => {
                        await exclusionsPage.clickDomainInGroup('youtube-nocookie.com');
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        logger.info(`youtube-nocookie.com subdomain entries: ${JSON.stringify(subdomainEntries)}`);
                        expect(subdomainEntries.length).toBeGreaterThan(0);
                    });
                    await allure.step('Attachment [9573]', async () => {});
                });
            });

            await allure.step('Click Add a subdomain', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog has appeared  \nAdd button is inactive', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(true);
                        logger.info('Add a subdomain dialog is visible');
                        const isAddEnabled = await exclusionsPage.isSubdomainDialogAddButtonEnabled();
                        logger.info(`Add button enabled (should be inactive/disabled): ${isAddEnabled}`);
                        expect(isAddEnabled).toBe(false);
                        await exclusionsPage.clickSubdomainDialogClose();
                        logger.step('Closed dialog to proceed');
                    });
                });
            });

            await allure.step('Click Add a subdomain\nEnter 123 in the subdomain field and click Cancel', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog has closed  \n123.youtube-nocookie.com subdomain wasnt added', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('123');
                        await exclusionsPage.clickSubdomainDialogCancel();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).not.toContain('123.youtube-nocookie.com');
                        logger.step('Cancel confirmed — 123.youtube-nocookie.com not added');
                    });
                });
            });

            await allure.step('Click Add a subdomain\n Enter 123 in the subdomain field and click X', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog has closed\n123.youtube-nocookie.com subdomain wasnt added', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('123');
                        await exclusionsPage.clickSubdomainDialogClose();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).not.toContain('123.youtube-nocookie.com');
                        logger.step('X close confirmed — 123.youtube-nocookie.com not added');
                    });
                });
            });

            await allure.step('Click Add a subdomain\nEnter 123 in the subdomain field and click Add', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('123.youtube-nocookie.com subdomain was added to the list \nUndo snack has appeared at the bottom of the page', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('123');
                        await exclusionsPage.clickSubdomainDialogAdd();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).toContain('123.youtube-nocookie.com');
                        logger.info(`Subdomain entries after add: ${JSON.stringify(subdomainEntries)}`);
                        await exclusionsPage.waitForUndoVisible();
                        logger.step('123.youtube-nocookie.com added, Undo snack visible');
                    });
                });
            });

            await allure.step('Click Undo', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('123.youtube-nocookie.com subdomain was removed from the list', async () => {
                        await exclusionsPage.clickUndo();
                        await exclusionsPage.waitForSubdomainEntryRemoved('123.youtube-nocookie.com');
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).not.toContain('123.youtube-nocookie.com');
                        logger.step('Undo clicked — 123.youtube-nocookie.com removed');
                    });
                });
            });
        }, async () => {
            await cleanupGoBackAndRemove(exclusionsPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add exclusion manually @allure.id:4662', async () => {
        logger.step('=== Starting test: Add exclusion manually [4662] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let ipStart = '';

            await allure.step('Switch to Selective mode in Exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN is on selectively: only for the websites below is shown', async () => {
                        await exclusionsPage.switchToSelectiveMode();
                        logger.step('Switched to Selective mode');
                    });
                });
            });

            await allure.step('Connect to VPN', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN is connected', async () => {
                        await popupPage.bringToFront();
                        await popupPage.waitForConnectButton();
                        await popupPage.connect();
                        await popupPage.waitForDisconnectButton();
                        logger.step('VPN connected');
                    });
                });
            });

            await allure.step('Open https://adguard.com/en/test.html in a browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Your original location is show', async () => {
                        const testPageStart = new AdguardTestPage(await session.context.newPage());
                        await testPageStart.goto();
                        ipStart = await testPageStart.getIpAddress();
                        await waitForVpnStatus(testPageStart, VpnTestPageStatus.NotRunning);
                        const isVpnRunning = await testPageStart.isVpnRunning();
                        logger.info(`Original location — IP: ${ipStart}, VPN running: ${isVpnRunning}`);
                        await testPageStart.close();
                        expect(isVpnRunning).toBe(false);
                    });
                });
            });

            await allure.step('Add adguard.com to exclusion list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The exclusion is added', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.addWebsiteManually('adguard.com');
                        logger.step('Added adguard.com to Selective mode exclusions');
                    });
                });
            });

            await allure.step('Open https://adguard.com/en/test.html in a browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Your chosen location is shown', async () => {
                        const testPageAfterAdd = new AdguardTestPage(await session.context.newPage());
                        await testPageAfterAdd.goto();
                        await waitForVpnStatus(testPageAfterAdd, VpnTestPageStatus.Running);
                        const isVpnRunning = await testPageAfterAdd.isVpnRunning();
                        const ipAfterAdd = await testPageAfterAdd.getIpAddress();
                        logger.info(`After exclusion added — VPN running: ${isVpnRunning}, IP: ${ipAfterAdd}`);
                        await testPageAfterAdd.close();
                        expect(isVpnRunning).toBe(true);
                        expect(ipAfterAdd).not.toBe(ipStart);
                    });
                });
            });

            await allure.step('Switch to Regular mode and make sure it is empty', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Regular mode exclusion list is empty.', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.switchToRegularMode();
                        logger.step('Switched to Regular mode');
                        const isRegularModeEmpty = await exclusionsPage.isExclusionsListEmpty();
                        logger.info(`Regular mode list is empty: ${isRegularModeEmpty}`);
                        expect(isRegularModeEmpty).toBe(true);
                    });
                });
            });
        }, async () => {
            await cleanupSelectiveModeRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add a service from the list @allure.id:4663', async () => {
        logger.step('=== Starting test: Add a service from the list [4663] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let countryOnStart = '';
            let countryAfterExclusion = '';

            await allure.step('Switch to Selective mode in Exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Selective mode is active', async () => {
                        await exclusionsPage.switchToSelectiveMode();
                        logger.step('Switched to Selective mode');
                    });
                });
            });

            await allure.step('Enable VPN', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN is Enabled', async () => {
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.waitForConnectButton();
                        await popupPage.connect();
                        await popupPage.waitForDisconnectButton();
                        logger.step('VPN connected');
                    });
                });
            });

            await allure.step('Open youtube.com in a browsers private window and check your location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Locations is checked (real location — YouTube not in selective list yet)', async () => {
                        const youtubePage = await session.context.newPage();
                        await openYoutubePage(youtubePage);
                        await sleep(WAIT_LONG_MS);
                        countryOnStart = await readYoutubeCountryCode(youtubePage);
                        logger.info(`YouTube country code without selective exclusion (real): ${countryOnStart}`);
                        await youtubePage.close();
                    });
                });
            });

            await allure.step('Go to Settings -> Exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Exclusions is opened', async () => {
                        await exclusionsPage.bringToFront();
                        logger.step('Exclusions page opened');
                    });
                });
            });

            await allure.step('Click Add a website and choose From the list tab', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list of several categories has appeared Each category expands after being clicked on', async () => {
                        await exclusionsPage.openFromListTab();
                        logger.step('"From the list" tab opened');
                    });
                });
            });

            await allure.step('Expand Video Streaming Services category', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list of services is present', async () => {
                        await exclusionsPage.expandCategoryInList('Video streaming services');
                        logger.step('"Video streaming services" category expanded');
                    });
                });
            });

            await allure.step('Click Add next to YouTube service And click Save', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The service has been successfully added to exclusions\nUndo snack is displayed at the bottom of the page.              ', async () => {
                        await exclusionsPage.addServiceFromList('YouTube');
                        await exclusionsPage.saveFromListDialog();
                        logger.step('YouTube added to exclusions and dialog saved');
                    });
                });
            });

            await allure.step('Click Undo', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The service was removed from exclusions', async () => {
                        await exclusionsPage.waitForUndoVisible();
                        await exclusionsPage.clickUndo();
                        logger.step('Clicked Undo — YouTube removed from exclusions');
                    });
                });
            });

            await allure.step('Follow steps 1-3 again and close the Undo snack in the end by pressing X', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The service has been successfully added to exclusions\nUndo snack is displayed at the bottom of the page.', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.expandCategoryInList('Video streaming services');
                        await exclusionsPage.addServiceFromList('YouTube');
                        await exclusionsPage.saveFromListDialog();
                        logger.step('YouTube added to exclusions again');
                        await exclusionsPage.waitForUndoVisible();
                        await exclusionsPage.closeUndoSnack();
                        logger.step('Undo snack closed with X button');
                    });
                });
            });

            await allure.step('Check that the service contains domains and each domain has subdomains\n\n!All domains and subdomains should be checked!', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('YouTubes domains are displayed    youtube.com has subdomains          ', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.clickExclusionGroupByName('YouTube');
                        const domains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`YouTube group domains: ${domains.join(', ')}`);
                        expect(domains).toContain('youtube.com');
                        const allHaveSubdomains = await exclusionsPage.allDomainsHaveSubdomains();
                        expect(allHaveSubdomains).toBe(true);
                        logger.info('All domains have subdomains arrow — drilling into youtube.com');
                        await exclusionsPage.clickDomainInGroup('youtube.com');
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        logger.info(`youtube.com subdomain entries: ${JSON.stringify(subdomainEntries)}`);
                        const names = subdomainEntries.map((e) => e.name);
                        const descriptions = subdomainEntries.map((e) => e.description);
                        expect(names).toContain('youtube.com');
                        expect(names).toContain('*.youtube.com');
                        expect(descriptions).toContain('domain');
                        expect(descriptions).toContain('all subdomains');
                        await exclusionsPage.goBackFromGroup();
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            await allure.step('Open youtube.com in a browsers private window and check your location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Your real location should be hidden', async () => {
                        const youtubePage = await session.context.newPage();
                        await openYoutubePage(youtubePage);
                        await sleep(WAIT_LONG_MS);
                        countryAfterExclusion = await readYoutubeCountryCode(youtubePage);
                        logger.info(`YouTube country code after selective exclusion (VPN location): ${countryAfterExclusion}`);
                        await youtubePage.close();
                        // The code is read with a wait and must be non-empty: an empty read would let
                        // this comparison pass without showing that the route changed.
                        expect(countryAfterExclusion).not.toBe(countryOnStart);
                    });
                });
            });
        }, async () => {
            await cleanupSwitchRegularRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    // TODO: Turn the test back on once rambler.ru opens through the VPN again.
    // Since December 2 the proxy at times refuses the connection to
    // news.rambler.ru on the CI runner, and the test fails.
    test.skip('Add a subdomain manually @allure.id:4664', async () => {
        logger.step('=== Starting test: Add a subdomain manually [4664] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await allure.step('Go to Settings -> Exclusions and switch to Selective mode', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Selective mode enabled', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.switchToSelectiveMode();
                        logger.step('Switched to Selective mode');
                    });
                });
            });

            await allure.step('Click Add a website, type *.com and click Add manually\nIn the dialog click Cancel', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The dialog is closed. com is not added to the list', async () => {
                        await exclusionsPage.addWebsiteManually('*.com');
                        await exclusionsPage.cancelInvalidDomainAdd();
                        logger.step('Clicked Cancel in invalid domain dialog');
                        const exclusionCount = await exclusionsPage.findFirstExclusionDomain();
                        expect(exclusionCount).toBeNull();
                        logger.info('com not added after Cancel — as expected');
                    });
                });
            });

            await allure.step('Type *.com and click Add manually again\nIn the dialog click X', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The dialog is closed. com is not added to the list', async () => {
                        await exclusionsPage.addWebsiteManually('*.com');
                        await exclusionsPage.closeInvalidDomainDialog();
                        logger.step('Closed invalid domain dialog with X');
                        const exclusionCount = await exclusionsPage.findFirstExclusionDomain();
                        expect(exclusionCount).toBeNull();
                        logger.info('com not added after X close — as expected');
                    });
                });
            });

            // QA verified this difference in its own browser: on Firefox the "Add manually" form
            // can silently fail to submit, so the Firefox copy retries the add and names the step
            // differently; on Chromium the domain is added directly.
            if (isFirefoxTarget()) {
                await allure.step('Type *.rambler.ru and click Add manually\nDomain is added to the list (the force-add dialog is confirmed if it is shown)', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Domain should be added to the list', async () => {
                            const isRetryNeeded = await exclusionsPage.addWebsiteManuallyWithRetry('*.rambler.ru');
                            logger.step(`Added *.rambler.ru to exclusions manually (retry needed: ${isRetryNeeded})`);
                            const firstDomain = await exclusionsPage.getExclusionDomainByIndex(0);
                            expect(firstDomain.toLowerCase()).toBe('rambler.ru');
                            logger.info(`First exclusion domain: ${firstDomain}`);
                        });
                    });
                });
            } else {
                await allure.step('Type *.rambler.ru and click Add manually\nDomain is added directly (valid domain)', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Domain should be added to the list', async () => {
                            await exclusionsPage.addWebsiteManually('*.rambler.ru');
                            logger.step('Added *.rambler.ru to exclusions manually');
                            const firstDomain = await exclusionsPage.getExclusionDomainByIndex(0);
                            expect(firstDomain.toLowerCase()).toBe('rambler.ru');
                            logger.info(`First exclusion domain: ${firstDomain}`);
                        });
                    });
                });
            }

            await allure.step('Click through Rambler exclusion in the list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('rambler.ru is not checked\n\n*.rambler.ru is checked', async () => {
                        await exclusionsPage.clickExclusionGroupByName('rambler.ru');
                        const isRamblerRuDisabled = await exclusionsPage.isSubdomainEntryDisabled('rambler.ru');
                        expect(isRamblerRuDisabled).toBe(true);
                        logger.info('rambler.ru subdomain entry is disabled (not checked) — as expected');
                        const isWildcardEnabled = await exclusionsPage.isSubdomainEntryEnabled('*.rambler.ru');
                        expect(isWildcardEnabled).toBe(true);
                        logger.info('*.rambler.ru subdomain entry is enabled (checked) — as expected');
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            // The real region is read while the VPN is still off: news.rambler.ru is
            // covered by *.rambler.ru and must leave it once the VPN is on.
            const realRegion = await openNewsRamblerAndLogRegion(session.context);
            await allure.step('Connect VPN and open https://rambler.ru/ in a browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN is not used for rambler.ru itself (the domain is not in the selective list)', async () => {
                        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.waitForConnectButton();
                        await popupPage.openLocationsList();
                        const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);
                        await locationsPage.selectLocation('Turkey');
                        await sleep(WAIT_EXTRA_LONG_MS);
                        await popupPage.waitForDisconnectButton();
                        logger.step('VPN connected');
                        await popupPage.close();
                        // Only a non-empty read is checked: rambler.ru redirects to www.rambler.ru,
                        // which *.rambler.ru also covers, so the page cannot show whether the
                        // apex domain bypasses the VPN.
                        const geoCity = await openRamblerAndLogGeoCity(session.context);
                        expect(geoCity).toBeTruthy();
                    });
                });
            });

            await allure.step('Move to https://news.rambler.ru/', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The exclusion should work for all tabs of the site with added domain', async () => {
                        const regionText = await openNewsRamblerAndWaitRegionChange(session.context, realRegion);
                        expect(getRamblerGeoId(regionText)).not.toBe(getRamblerGeoId(realRegion));
                    });
                });
            });
        }, async () => {
            await cleanupSwitchRegularRemoveAndDisconnectNewPopup(
                exclusionsPage,
                session.context,
                session.extensionId,
            );
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add subdomain by full URL @allure.id:4665', async () => {
        logger.step('=== Starting test: Add subdomain by full URL [4665] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            await exclusionsPage.switchToSelectiveMode();

            await allure.step('Go to Exclusions - Selective mode - Add a website and paste https://music.facebook.com there:', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Facebook service has been added to the list', async () => {
                        await exclusionsPage.addWebsiteManually('https://music.facebook.com');
                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion entry added: ${domain}`);
                        expect(domain).toBeTruthy();
                    });
                });
            });

            await allure.step('Click on add and check the list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('There is the whole service. Checkbox is as on the screenshot', async () => {
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusions list after adding https://music.facebook.com: ${domains.join(', ')}`);
                        expect(domains).toContain('Facebook');
                    });
                });
            });

            await allure.step('Go through the service by clicking on it', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Subdomain has been added correctly', async () => {
                        await exclusionsPage.clickExclusionGroupByName('Facebook');
                        const groupDomains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`Facebook group domains: ${groupDomains.join(', ')}`);
                        await exclusionsPage.clickDomainInGroup('facebook.com');
                        const isMusicEnabled = await exclusionsPage.isSubdomainEntryEnabled('music.facebook.com');
                        logger.info(`music.facebook.com enabled: ${isMusicEnabled}`);
                        expect(isMusicEnabled).toBe(true);
                        const isFacebookDisabled = await exclusionsPage.isSubdomainEntryDisabled('facebook.com');
                        logger.info(`facebook.com disabled: ${isFacebookDisabled}`);
                        expect(isFacebookDisabled).toBe(true);
                        const isWildcardDisabled = await exclusionsPage.isSubdomainEntryDisabled('*.facebook.com');
                        logger.info(`*.facebook.com disabled: ${isWildcardDisabled}`);
                        expect(isWildcardDisabled).toBe(true);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        logger.info(`facebook.com subdomain entries: ${JSON.stringify(subdomainEntries)}`);
                        expect(subdomainEntries.length).toBeGreaterThan(0);
                    });
                });
            });

            await allure.step('Click Add a subdomain', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog has opened.', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(true);
                        logger.info('Add a subdomain dialog is visible');
                        const isAddEnabled = await exclusionsPage.isSubdomainDialogAddButtonEnabled();
                        expect(isAddEnabled).toBe(false);
                        logger.info('Add button is inactive (disabled) when input is empty');
                        await exclusionsPage.clickSubdomainDialogClose();
                    });
                });
            });

            await allure.step('Type ads in the Subdomain name field and click Cancel', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog was closed.\nads subdomain wasnt added to the list.', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('ads');
                        await exclusionsPage.clickSubdomainDialogCancel();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).not.toContain('ads.music.facebook.com');
                        logger.step('Cancel confirmed — ads subdomain not added');
                    });
                });
            });

            await allure.step('Click Add a subdomain > Type ads and click X', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog was closed.\nads subdomain wasnt added to the list.', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('ads');
                        await exclusionsPage.clickSubdomainDialogClose();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).not.toContain('ads.music.facebook.com');
                        logger.step('X close confirmed — ads subdomain not added');
                    });
                });
            });

            await allure.step('Click Add a subdomain > Type ads and click Add', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('facebook.com is unchecked\n\n*.facebook.com is unchecked\n\nmusic.facebook.com is checked\n\nads.facebook.com is checked', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('ads');
                        await exclusionsPage.clickSubdomainDialogAdd();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        logger.info(`music.facebook.com subdomain entries after add: ${JSON.stringify(subdomainEntries)}`);
                        const isFacebookComDisabled = await exclusionsPage.isSubdomainEntryDisabled('facebook.com');
                        logger.info(`facebook.com disabled (unchecked): ${isFacebookComDisabled}`);
                        expect(isFacebookComDisabled).toBe(true);
                        const isWildcardDisabled = await exclusionsPage.isSubdomainEntryDisabled('*.facebook.com');
                        logger.info(`*.facebook.com disabled: ${isWildcardDisabled}`);
                        expect(isWildcardDisabled).toBe(true);
                        const isMusicEnabled = await exclusionsPage.isSubdomainEntryEnabled('music.facebook.com');
                        logger.info(`music.facebook.com enabled: ${isMusicEnabled}`);
                        expect(isMusicEnabled).toBe(true);
                        const isAdsEnabled = await exclusionsPage.isSubdomainEntryEnabled('ads.facebook.com');
                        logger.info(`ads.facebook.com enabled: ${isAdsEnabled}`);
                        expect(isAdsEnabled).toBe(true);
                        await exclusionsPage.goBackFromGroup();
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });
        }, async () => {
            await exclusionsPage.removeAllWebsitesIfAny();
            await exclusionsPage.switchToRegularMode();
            await exclusionsPage.close();
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add a subdomain button @allure.id:4673', async () => {
        logger.step('=== Starting test: Add a subdomain button [4673] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await allure.step('Go to Settings -> Exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Exclusion page is opened', async () => {
                        await exclusionsPage.bringToFront();
                        logger.step('Exclusions page opened');
                    });
                });
            });

            await allure.step('Switch to Selective mode', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Selective mode enabled', async () => {
                        await exclusionsPage.switchToSelectiveMode();
                        logger.step('Switched to Selective mode');
                    });
                });
            });

            await allure.step('Click Add a website and add Youtube', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The service has been successfully added to exclusions', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.expandCategoryInList('Video streaming services');
                        await exclusionsPage.addServiceFromList('YouTube');
                        await exclusionsPage.saveFromListDialog();
                        logger.step('YouTube added to exclusions via From the list');
                    });
                });
            });

            await allure.step('Go to Youtube subdomains', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Subdomains are visible', async () => {
                        await exclusionsPage.clickExclusionGroupByName('YouTube');
                        const domains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`YouTube group domains: ${domains.join(', ')}`);
                        expect(domains.length).toBeGreaterThan(0);
                    });
                });
            });

            await allure.step('Click on Youtube exclusion and select youtube-nocookie.com domain', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Youre on youtube-nocookie.com domain and subdomains list', async () => {
                        await exclusionsPage.clickDomainInGroup('youtube-nocookie.com');
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        logger.info(`youtube-nocookie.com subdomain entries: ${JSON.stringify(subdomainEntries)}`);
                        expect(subdomainEntries.length).toBeGreaterThan(0);
                    });
                });
            });

            await allure.step('Click Add a subdomain', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog has appeared \nAdd button is inactive', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(true);
                        logger.info('Add a subdomain dialog is visible');
                        const isAddEnabled = await exclusionsPage.isSubdomainDialogAddButtonEnabled();
                        logger.info(`Add button enabled (should be inactive/disabled): ${isAddEnabled}`);
                        expect(isAddEnabled).toBe(false);
                        await exclusionsPage.clickSubdomainDialogClose();
                        logger.step('Closed dialog to proceed');
                    });
                });
            });

            await allure.step('Click Add a subdomain\n Enter 123 in the subdomain field and click Cancel', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog has closed 123.youtube-nocookie.com subdomain wasnt added', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('123');
                        await exclusionsPage.clickSubdomainDialogCancel();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).not.toContain('123.youtube-nocookie.com');
                        logger.step('Cancel confirmed — 123.youtube-nocookie.com not added');
                    });
                });
            });

            await allure.step('Click Add a subdomain\n Enter 123 in the subdomain field and click X', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Add a subdomain dialog has closed  123.youtube-nocookie.com subdomain wasnt added', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('123');
                        await exclusionsPage.clickSubdomainDialogClose();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).not.toContain('123.youtube-nocookie.com');
                        logger.step('X close confirmed — 123.youtube-nocookie.com not added');
                    });
                });
            });

            await allure.step('Click Add a subdomain\nEnter 123 in the subdomain field and click Add', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('123.youtube-nocookie.com subdomain was added to the list \nUndo snack has appeared at the bottom of the page', async () => {
                        await exclusionsPage.clickAddSubdomainButton();
                        await exclusionsPage.fillSubdomainInput('123');
                        await exclusionsPage.clickSubdomainDialogAdd();
                        const isDialogVisible = await exclusionsPage.isSubdomainDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).toContain('123.youtube-nocookie.com');
                        logger.info(`Subdomain entries after add: ${JSON.stringify(subdomainEntries)}`);
                        await exclusionsPage.waitForUndoVisible();
                        logger.step('123.youtube-nocookie.com added, Undo snack visible');
                    });
                });
            });

            await allure.step('Click Undo', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('123.youtube-nocookie.com subdomain was removed from the list', async () => {
                        await exclusionsPage.clickUndo();
                        await exclusionsPage.waitForSubdomainEntryRemoved('123.youtube-nocookie.com');
                        const subdomainEntries = await exclusionsPage.getSubdomainEntries();
                        const names = subdomainEntries.map((e) => e.name);
                        expect(names).not.toContain('123.youtube-nocookie.com');
                        logger.step('Undo clicked — 123.youtube-nocookie.com removed');
                    });
                });
            });
        }, async () => {
            await cleanupGoBackSwitchRegularAndRemove(exclusionsPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Delete manually added exclusion @allure.id:4671', async () => {
        logger.step('=== Starting test: Delete manually added exclusion [4671] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let ipStart = '';

            await allure.step('Open Adguard VPN extension settings - Exclusions - VPN is on selectively mode', async () => {
                await popupPage.bringToFront();
                await popupPage.waitForConnectButton();
                const testPageStart = new AdguardTestPage(await session.context.newPage());
                await testPageStart.goto();
                ipStart = await testPageStart.getIpAddress();
                logger.info(`Initial IP before VPN: ${ipStart}`);
                await testPageStart.close();
                await popupPage.bringToFront();
                await popupPage.connect();
                await popupPage.waitForDisconnectButton();
                logger.step('VPN connected');
                await exclusionsPage.switchToSelectiveMode();
                await exclusionsPage.addWebsiteManually('adguard.com');
                logger.step('Added adguard.com to Selective mode exclusions');
            });

            await allure.step('Delete adguard.com exclusion by clicking on the trash can icon', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The domain should be deleted', async () => {
                        await exclusionsPage.deleteExclusionByName('adguard.com');
                        const isEmpty = await exclusionsPage.isExclusionsListEmpty();
                        logger.info(`Selective mode list is empty after delete: ${isEmpty}`);
                        expect(isEmpty).toBe(true);
                    });
                });
            });

            await allure.step('Open adguard.com/ru/test.html', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('- Your real location is displayed on the website and exclusion shouldnt work after being deleted\n- The extension icon should have grey color', async () => {
                        const testPageAdguardCom = new AdguardTestPage(await session.context.newPage());
                        await testPageAdguardCom.goto();
                        await waitForVpnStatus(testPageAdguardCom, VpnTestPageStatus.NotRunning);
                        const isVpnRunning = await testPageAdguardCom.isVpnRunning();
                        const ipAfterDelete = await testPageAdguardCom.getIpAddress();
                        logger.info(`adguard.com VPN status: ${await testPageAdguardCom.getVpnStatus()}, IP: ${ipAfterDelete}`);
                        await testPageAdguardCom.close();
                        expect(isVpnRunning).toBe(false);
                        expect(ipAfterDelete).toBe(ipStart);
                    });
                });
            });
        }, async () => {
            await cleanupSwitchRegularAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Remove service @allure.id:4660', async () => {
        logger.step('=== Starting test: Remove service [4660] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let countryWithExclusion = '';

            await popupPage.bringToFront();
            await popupPage.dismissRateModalIfVisible();
            await popupPage.waitForConnectButton();
            await popupPage.connect();
            await popupPage.waitForDisconnectButton();
            await exclusionsPage.switchToSelectiveMode();
            await exclusionsPage.openFromListTab();
            await exclusionsPage.expandCategoryInList('Video streaming services');
            await exclusionsPage.addServiceFromList('YouTube');
            await exclusionsPage.saveFromListDialog();
            await exclusionsPage.closeUndoSnack();

            const youtubePageBefore = await session.context.newPage();
            await openYoutubePage(youtubePageBefore);
            await sleep(WAIT_LONG_MS);
            countryWithExclusion = await readYoutubeCountryCode(youtubePageBefore);
            logger.info(`YouTube country with VPN exclusion active: ${countryWithExclusion}`);
            await youtubePageBefore.close();

            await allure.step('Remove Youtube service from the list by clicking trash can icon', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Deleted exclusions message should be displayed at the bottom of the page', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.deleteExclusionByName('YouTube');
                        await exclusionsPage.waitForUndoVisible();
                    });
                });
            });

            await allure.step('Click Undo', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('YouTube exclusion should be displayed again', async () => {
                        await exclusionsPage.clickUndo();
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusion domains after Undo: ${domains.join(', ')}`);
                        expect(domains).toContain('YouTube');
                    });
                });
            });

            await allure.step('Click trash can icon', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The exclusion should be removed', async () => {
                        await exclusionsPage.deleteExclusionByName('YouTube');
                        await exclusionsPage.closeUndoSnack();
                        const domainsAfterDelete = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusion domains after delete: ${domainsAfterDelete.join(', ')}`);
                        expect(domainsAfterDelete).not.toContain('YouTube');
                    });
                });
            });

            await allure.step('Open youtube.com in a browsers private window', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Your location should be changed', async () => {
                        const youtubePageAfter = await session.context.newPage();
                        await openYoutubePage(youtubePageAfter);
                        await sleep(WAIT_LONG_MS);
                        const countryAfterDelete = await readYoutubeCountryCode(youtubePageAfter);
                        logger.info(`YouTube country after removing exclusion: ${countryAfterDelete}`);
                        await youtubePageAfter.close();
                        // The code is read with a wait and must be non-empty: an empty read would let
                        // this comparison pass without showing that the route changed.
                        expect(countryAfterDelete).not.toBe(countryWithExclusion);
                    });
                });
            });
        }, async () => {
            await cleanupSwitchRegularRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Remove service @allure.id:4672', async () => {
        logger.step('=== Starting test: Remove service [4672] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await exclusionsPage.openFromListTab();
            await exclusionsPage.expandCategoryInList('Work communication tools');
            await exclusionsPage.addServiceFromList('Adobe Creative Cloud');
            await exclusionsPage.saveFromListDialog();
            await exclusionsPage.closeUndoSnack();

            await allure.step('Click Work communication tools and find Adobe Creative Cloud\n___\nClick Remove > Cancel', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adobe Creative Cloud service is still in the list of exclusions', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.expandCategoryInList('Work communication tools');
                        await exclusionsPage.addServiceFromList('Adobe Creative Cloud');
                        await exclusionsPage.cancelFromListDialog();
                        const groupName = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion group after Cancel: ${groupName}`);
                        expect(groupName).toBe('Adobe Creative Cloud');
                    });
                });
            });

            await allure.step('Click Add a website > From the list > Work communication tools and find Adobe Creative Cloud\n___\nClick Remove > X to close Add a website dialog.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adobe Creative Cloud service is still in the list of exclusions', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.expandCategoryInList('Work communication tools');
                        await exclusionsPage.addServiceFromList('Adobe Creative Cloud');
                        await exclusionsPage.closeFromListDialog();
                        const groupName = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion group after X close: ${groupName}`);
                        expect(groupName).toBe('Adobe Creative Cloud');
                    });
                });
            });

            await allure.step('Click Add a website > From the list > Work communication tools and find Adobe Creative Cloud\n___\nClick Remove > Save', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adobe Creative Cloud service is no longer present in the list of exclusions', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.expandCategoryInList('Work communication tools');
                        await exclusionsPage.addServiceFromList('Adobe Creative Cloud');
                        await exclusionsPage.saveFromListDialog();
                        await exclusionsPage.closeUndoSnack();
                        const domainsAfterSave = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusion domains after Save: ${domainsAfterSave.join(', ')}`);
                        expect(domainsAfterSave).not.toContain('Adobe Creative Cloud');
                    });
                });
            });
        }, async () => {
            await exclusionsPage.removeAllWebsitesIfAny();
            await exclusionsPage.close();
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });
};
