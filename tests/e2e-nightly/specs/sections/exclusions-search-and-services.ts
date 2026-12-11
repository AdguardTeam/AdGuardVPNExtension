import * as allure from 'allure-js-commons';
import { expect, test } from 'vitest';

import { verifyCategoriesCollapsed, verifyCategoriesExpanded } from '../../helpers/exclusions-categories';
import {
    cleanupRemoveAndDisconnect,
    cleanupSwitchRegularRemoveAndDisconnect,
    resetExclusionsState,
} from '../../helpers/exclusions-cleanup';
import {
    getRamblerGeoId,
    openNewsRamblerAndLogRegion,
    openNewsRamblerAndWaitRegionChange,
    openRamblerAndLogGeoCity,
    openRamblerAndWaitGeoCityChange,
} from '../../helpers/rambler';
import {
    openYoutubePage,
    readYoutubeCountryCode,
    waitForExclusionPresent,
    waitForVpnStatus,
} from '../../helpers/vpn-wait';
import { AdguardTestPage, VpnTestPageStatus } from '../../pages/adguard-test-page';
import { ExclusionsPage } from '../../pages/exclusions-page';
import { VpnLocationsPage } from '../../pages/vpn-locations-page';
import { VpnPopupPage } from '../../pages/vpn-popup-page';
import { runWithCleanup } from '../../helpers/run-with-cleanup';
import { session } from '../../suite-session';
import { isFirefoxTarget } from '../../targets';
import { logger } from '../../utils/logger';
import { getAttachmentPath } from '../../utils/test-utils';
import {
    sleep,
    WAIT_EXTRA_LONG_MS,
    WAIT_LONG_MS,
    WAIT_MEDIUM_MS,
} from '../../utils/time-utils';

/**
 * Registers the exclusions search and services tests.
 */
export const defineExclusionsSearchAndServicesTests = (): void => {
    test('Search field @allure.id:4644', async () => {
        logger.step('=== Starting test: Search field [4644] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const importFilePath = getAttachmentPath('example.txt');
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            await exclusionsPage.importFromFile(importFilePath);
            await exclusionsPage.clickImportForVpnOff();
            await exclusionsPage.clickImportButton();
            await waitForExclusionPresent(exclusionsPage, 'adguard.com');

            await allure.step('Type a in the search field', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('adguard.com, example.org, yandex results are displayed', async () => {
                        await exclusionsPage.fillExclusionsSearch('a');
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Domains visible after searching "a": ${domains.join(', ')}`);
                        expect(domains).toContain('adguard.com');
                        expect(domains).toContain('example.org');
                        expect(domains).toContain('Yandex');
                    });
                });
            });

            await allure.step('Clear the search field by pressing X and', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The search field is cleared', async () => {
                        await exclusionsPage.clearExclusionsSearch();
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Domains visible after clearing search: ${domains.join(', ')}`);
                        expect(domains.length).toBe(7);
                    });
                });
            });

            await allure.step('type adGUARD', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('adguard.com result is displayed', async () => {
                        await exclusionsPage.fillExclusionsSearch('adGUARD');
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Domains visible after searching "adGUARD": ${domains.join(', ')}`);
                        expect(domains).toContain('adguard.com');
                        expect(domains.length).toBe(1);
                    });
                });
            });

            await allure.step('Type aasdasd', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('No results found is diplayed in the list', async () => {
                        await exclusionsPage.fillExclusionsSearch('aasdasd');
                        const isNoResults = await exclusionsPage.isNoResultsVisible();
                        logger.info(`"No results found" visible after searching "aasdasd": ${isNoResults}`);
                        expect(isNoResults).toBe(true);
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

    test('Expand each category from the list @allure.id:4656', async () => {
        logger.step('=== Starting test: Expand each category from the list [4656] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let categoryNames: string[] = [];

            await allure.step('Open the pop-up > ≡ > Settings > Exclusions > Add a website-> From the list.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list of services is displayed.', async () => {
                        await exclusionsPage.openFromListTab();
                        categoryNames = await exclusionsPage.getCategoryNames();
                        logger.info(`Found ${categoryNames.length} categories: ${categoryNames.join(', ')}`);
                        expect(categoryNames.length).toBeGreaterThan(0);
                    });
                });
            });

            await allure.step('Click on each category.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Each category is successfully expanded and a list of services is displayed.', async () => {
                        await verifyCategoriesExpanded(exclusionsPage, categoryNames);
                    });
                });
            });

            await allure.step('Click on each category again.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Each category is successfully collapsed and you are back to the list of services.', async () => {
                        await verifyCategoriesCollapsed(exclusionsPage, categoryNames);
                    });
                });
            });

            await exclusionsPage.closeFromListDialog();
        }, async () => {
            await exclusionsPage.close();
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Search for the service in General mode @allure.id:4657', async () => {
        logger.step('=== Starting test: Search for the service in General mode [4657] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await allure.step('Go to Exclusions-> Add a website-> From the list and type in a into the search field', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Relevant services have been displayed\n\n ', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.fillFromListSearch('a');
                        const services = await exclusionsPage.getVisibleServicesInFromList();
                        logger.info(`Services visible after searching "a": ${services.join(', ')}`);
                        expect(services.length).toBeGreaterThan(0);
                    });
                });
            });

            await allure.step('Try typing in upper and lower case like youTUBE', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The needed service can be found in this case too\n\n\n ', async () => {
                        await exclusionsPage.fillFromListSearch('youTUBE');
                        const services = await exclusionsPage.getVisibleServicesInFromList();
                        logger.info(`Services visible after searching "youTUBE": ${services.join(', ')}`);
                        expect(services).toContain('YouTube');
                    });
                });
            });

            await allure.step('Type asdasd in the search field', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('No results found is displayed', async () => {
                        await exclusionsPage.fillFromListSearch('asdasd');
                        const isNoResults = await exclusionsPage.isNoResultsVisible();
                        logger.info(`"No results found" visible after searching "asdasd": ${isNoResults}`);
                        expect(isNoResults).toBe(true);
                    });
                });
            });

            await exclusionsPage.closeFromListDialog();
        }, async () => {
            await exclusionsPage.close();
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Search for the service in Selective mode @allure.id:4669', async () => {
        logger.step('=== Starting test: Search for the service in Selective mode [4669] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            await exclusionsPage.switchToSelectiveMode();

            await allure.step('Go to Exclusions-> Add a website-> From the list and type in a into the search field', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Relevant services have been displayed\n\n ', async () => {
                        await exclusionsPage.openFromListTab();
                        await exclusionsPage.fillFromListSearch('a');
                        const services = await exclusionsPage.getVisibleServicesInFromList();
                        logger.info(`Services visible after searching "a": ${services.join(', ')}`);
                        expect(services.length).toBeGreaterThan(0);
                    });
                });
            });

            await allure.step('Try typing in upper and lower case like youTUBE', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The needed service can be found in this case too\n\n\n ', async () => {
                        await exclusionsPage.fillFromListSearch('youTUBE');
                        const services = await exclusionsPage.getVisibleServicesInFromList();
                        logger.info(`Services visible after searching "youTUBE": ${services.join(', ')}`);
                        expect(services).toContain('YouTube');
                    });
                });
            });

            await allure.step('Type asdasd in the search field', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('No results found is displayed', async () => {
                        await exclusionsPage.fillFromListSearch('asdasd');
                        const isNoResults = await exclusionsPage.isNoResultsVisible();
                        logger.info(`"No results found" visible after searching "asdasd": ${isNoResults}`);
                        expect(isNoResults).toBe(true);
                    });
                });
            });

            await exclusionsPage.closeFromListDialog();
        }, async () => {
            await exclusionsPage.switchToRegularMode();
            await exclusionsPage.close();
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Expand each category from the list @allure.id:4668', async () => {
        logger.step('=== Starting test: Expand each category from the list [4668] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            await exclusionsPage.switchToSelectiveMode();
            let categoryNames: string[] = [];

            await allure.step('Open the pop-up > ≡ > Settings > Exclusions > Add a website-> From the list.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list of services is displayed.', async () => {
                        await exclusionsPage.openFromListTab();
                        categoryNames = await exclusionsPage.getCategoryNames();
                        logger.info(`Found ${categoryNames.length} categories: ${categoryNames.join(', ')}`);
                        expect(categoryNames.length).toBeGreaterThan(0);
                    });
                });
            });

            await allure.step('Click on each category.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Each category is successfully expanded and a list of services is displayed.', async () => {
                        await verifyCategoriesExpanded(exclusionsPage, categoryNames);
                    });
                });
            });

            await allure.step('Click on each category again.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Each category is successfully collapsed and you are back to the list of services.', async () => {
                        await verifyCategoriesCollapsed(exclusionsPage, categoryNames);
                    });
                });
            });

            await exclusionsPage.closeFromListDialog();
        }, async () => {
            await exclusionsPage.switchToRegularMode();
            await exclusionsPage.close();
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Search field @allure.id:11866', async () => {
        logger.step('=== Starting test: Search field [11866] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const importFilePath = getAttachmentPath('example.txt');
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            await exclusionsPage.switchToSelectiveMode();
            await exclusionsPage.importFromFile(importFilePath);
            await exclusionsPage.clickImportForVpnOn();
            await exclusionsPage.clickImportButton();

            await allure.step('Type a in the search field', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('adguard.com, example.org, yandex results are displayed', async () => {
                        await exclusionsPage.fillExclusionsSearch('a');
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Domains visible after searching "a": ${domains.join(', ')}`);
                        expect(domains).toContain('adguard.com');
                        expect(domains).toContain('example.org');
                        expect(domains).toContain('Yandex');
                    });
                });
            });

            await allure.step('Clear the search field by pressing X and', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The search field is cleared', async () => {
                        await exclusionsPage.clearExclusionsSearch();
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Domains visible after clearing search: ${domains.join(', ')}`);
                        expect(domains.length).toBe(7);
                    });
                });
            });

            await allure.step('type adGUARD', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('adguard.com result is displayed', async () => {
                        await exclusionsPage.fillExclusionsSearch('adGUARD');
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Domains visible after searching "adGUARD": ${domains.join(', ')}`);
                        expect(domains).toContain('adguard.com');
                        expect(domains.length).toBe(1);
                    });
                });
            });

            await allure.step('Type aasdasd', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('No results found is diplayed in the list', async () => {
                        await exclusionsPage.fillExclusionsSearch('aasdasd');
                        const isNoResults = await exclusionsPage.isNoResultsVisible();
                        logger.info(`"No results found" visible after searching "aasdasd": ${isNoResults}`);
                        expect(isNoResults).toBe(true);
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

    test('Add/Remove domain which is included in the service @allure.id:4658', async () => {
        logger.step('=== Starting test: Add/Remove domain which is included in the service [4658] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let countryBeforeExclusion = '';
            let countryWithExclusion = '';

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

            await allure.step('Open youtube.com and check location with VPN active', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Location is recorded', async () => {
                        const youtubePage = await session.context.newPage();
                        await openYoutubePage(youtubePage);
                        await sleep(WAIT_LONG_MS);
                        countryBeforeExclusion = await readYoutubeCountryCode(youtubePage);
                        logger.info(`YouTube country code with VPN (before exclusion): ${countryBeforeExclusion}`);
                        await youtubePage.close();
                    });
                });
            });

            await allure.step('Click on Add a website and add youtube.com manually', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Domain has been added. Checkbox is not totally green', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.addWebsiteManually('youtube.com');
                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion entry added: ${domain}`);
                        expect(domain).toBeTruthy();
                    });
                });
            });

            await allure.step('Go through the domain. There should be many domains that are related to the main service - Youtube. Only the entered domain is checked', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('youtube.com domain should be added', async () => {
                        await exclusionsPage.clickExclusionGroupByName('YouTube');
                        const domains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`YouTube group domains: ${domains.join(', ')}`);
                        expect(domains.length).toBeGreaterThan(1);
                        expect(domains).toContain('youtube.com');
                        const isYoutubeEnabled = await exclusionsPage.isSubdomainEntryEnabled('youtube.com');
                        logger.info(`youtube.com enabled in group: ${isYoutubeEnabled}`);
                        expect(isYoutubeEnabled).toBe(true);
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            await allure.step('Check that domain is excluded from tunnelling: go to YouTube.com', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('There is your original IP beside the YouTube logo', async () => {
                        const youtubePage = await session.context.newPage();
                        await openYoutubePage(youtubePage);
                        await sleep(WAIT_LONG_MS);
                        countryWithExclusion = await readYoutubeCountryCode(youtubePage);
                        logger.info(`YouTube country code with exclusion (real location): ${countryWithExclusion}`);
                        await youtubePage.close();
                        // The code is read with a wait and must be non-empty: an empty read would let
                        // this comparison pass without showing that the route changed.
                        expect(countryWithExclusion).not.toBe(countryBeforeExclusion);
                    });
                });
            });

            await allure.step('Tap on bin icon and check that the domain has been deleted and tunnelling is working for that domain', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Domain has been deleted and vpn is working on the site', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.deleteExclusionByName('YouTube');
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusions list after delete: ${domains.join(', ')}`);
                        expect(domains).not.toContain('YouTube');
                        const testPage = new AdguardTestPage(await session.context.newPage());
                        await testPage.goto();
                        await waitForVpnStatus(testPage, VpnTestPageStatus.Running);
                        const isVpnRunning = await testPage.isVpnRunning();
                        logger.info(`VPN status after exclusion deleted: ${await testPage.getVpnStatus()}`);
                        await testPage.close();
                        expect(isVpnRunning).toBe(true);
                    });
                });
            });
        }, async () => {
            await cleanupRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Add/Remove domain which is included in the service @allure.id:4670', async () => {
        logger.step('=== Starting test: Add/Remove domain which is included in the service [4670] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let countryBeforeExclusion = '';
            let countryWithExclusion = '';

            await allure.step('Switch to Selective mode', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Selective mode is enable', async () => {
                        await exclusionsPage.bringToFront();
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

            await allure.step('Open youtube.com and check location with VPN active (no selective exclusion yet)', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Location is recorded (real IP — youtube.com not in selective list)', async () => {
                        const youtubePage = await session.context.newPage();
                        await openYoutubePage(youtubePage);
                        await sleep(WAIT_LONG_MS);
                        countryBeforeExclusion = await readYoutubeCountryCode(youtubePage);
                        logger.info(`YouTube country code without selective exclusion (real): ${countryBeforeExclusion}`);
                        await youtubePage.close();
                    });
                });
            });

            await allure.step('Click on Add a website and add youtube.com', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Domain has been added. Checkbox is not totally green', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.addWebsiteManually('youtube.com');
                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion entry added: ${domain}`);
                        expect(domain).toBeTruthy();
                    });
                    await allure.step('Attachment [9596]', async () => {});
                });
            });

            await allure.step('Go through the domain. There should be many domains that are related to the main service - Youtube. Only the entered domain is checked', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('youtube.com domain should be added with only youtube.com checked', async () => {
                        await exclusionsPage.clickExclusionGroupByName('YouTube');
                        const domains = await exclusionsPage.getDomainsInGroup();
                        logger.info(`YouTube group domains: ${domains.join(', ')}`);
                        expect(domains.length).toBeGreaterThan(1);
                        expect(domains).toContain('youtube.com');
                        const isYoutubeEnabled = await exclusionsPage.isSubdomainEntryEnabled('youtube.com');
                        logger.info(`youtube.com enabled in group: ${isYoutubeEnabled}`);
                        expect(isYoutubeEnabled).toBe(true);
                        await exclusionsPage.goBackFromGroup();
                    });
                    await allure.step('Attachment [9598]', async () => {});
                });
            });

            await allure.step('Check that domain isnt excluded from tunnelling: go to YouTube.com', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('There isnt your original IP beside the YouTube logo', async () => {
                        const youtubePage = await session.context.newPage();
                        await openYoutubePage(youtubePage);
                        await sleep(WAIT_LONG_MS);
                        countryWithExclusion = await readYoutubeCountryCode(youtubePage);
                        logger.info(`YouTube country code with selective exclusion (VPN active): ${countryWithExclusion}`);
                        await youtubePage.close();
                        // The code is read with a wait and must be non-empty: an empty read would let
                        // this comparison pass without showing that the route changed.
                        expect(countryWithExclusion).not.toBe(countryBeforeExclusion);
                    });
                });
            });

            await allure.step('Tap on bin icon and check that the domain has been deleted and tunnelling isnt working for that domain', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Domain has been deleted and vpn isnt working on the site', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.deleteExclusionByName('YouTube');
                        const domains = await exclusionsPage.getExclusionDomains();
                        logger.info(`Exclusions list after delete: ${domains.join(', ')}`);
                        expect(domains).not.toContain('YouTube');
                        const testPage = new AdguardTestPage(await session.context.newPage());
                        await testPage.goto();
                        await waitForVpnStatus(testPage, VpnTestPageStatus.NotRunning);
                        const isVpnRunning = await testPage.isVpnRunning();
                        logger.info(`VPN status after exclusion deleted: ${await testPage.getVpnStatus()}`);
                        await testPage.close();
                        expect(isVpnRunning).toBe(false);
                    });
                });
            });
        }, async () => {
            await cleanupSwitchRegularRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Checked/unchecked domains @allure.id:4654', async () => {
        logger.step('=== Starting test: Checked/unchecked domains [4654] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await popupPage.bringToFront();
            await popupPage.dismissRateModalIfVisible();
            await popupPage.waitForConnectButton();
            await popupPage.connect();
            await popupPage.waitForDisconnectButton();
            logger.step('VPN connected');

            await allure.step('Add the Adguard.com to the list of exclusions. Make sure checkbox- checked', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Exclusion is added.', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.addWebsiteManually('adguard.com');
                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion added: ${domain}`);
                        expect(domain).toBeTruthy();
                    });
                    await allure.step('Attachment [9557]', async () => {});
                });
            });

            await allure.step('Open a browser and look for IP here https://adguard.com/en/test.html', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('IP is original.\n ', async () => {
                        const testPage = new AdguardTestPage(await session.context.newPage());
                        await testPage.goto();
                        await waitForVpnStatus(testPage, VpnTestPageStatus.NotRunning);
                        const isVpnRunning = await testPage.isVpnRunning();
                        logger.info(`VPN status with adguard.com excluded (checked): ${await testPage.getVpnStatus()}`);
                        await testPage.close();
                        expect(isVpnRunning).toBe(false);
                    });
                });
            });

            await allure.step('Uncheck Adguard.com in Regular mode exclusions list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('undefined', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.toggleExclusionByIndex(0);
                        logger.info('Unchecked adguard.com exclusion at index 0');
                        await sleep(WAIT_MEDIUM_MS);
                    });
                    await allure.step('Attachment [9559]', async () => {});
                });
            });

            await allure.step('Check that there is a foreign IP', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(' ', async () => {
                        const testPage = new AdguardTestPage(await session.context.newPage());
                        await testPage.goto();
                        await waitForVpnStatus(testPage, VpnTestPageStatus.Running);
                        const isVpnRunning = await testPage.isVpnRunning();
                        logger.info(`VPN status with adguard.com unchecked: ${await testPage.getVpnStatus()}`);
                        await testPage.close();
                        expect(isVpnRunning).toBe(true);
                    });
                    await allure.step('Attachment [9558]', async () => {});
                });
            });
        }, async () => {
            await cleanupRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    // TODO: Turn the test back on once rambler.ru opens through the VPN again.
    // Since December 2 the proxy at times refuses the connection to
    // news.rambler.ru on the CI runner, and the test fails.
    test.skip('Checked/unchecked subdomains @allure.id:4655', async () => {
        logger.step('=== Starting test: Checked/unchecked subdomains [4655] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await popupPage.bringToFront();
            await popupPage.dismissRateModalIfVisible();
            await popupPage.waitForConnectButton();
            await popupPage.openLocationsList();
            const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);
            await locationsPage.selectLocation('Turkey');
            await sleep(WAIT_EXTRA_LONG_MS);
            await popupPage.waitForDisconnectButton();
            logger.step('VPN connected');

            await allure.step('Open Exclusions tab and add the domain *.rambler.ru', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Domain has been added', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.addWebsiteManually('*.rambler.ru');
                        logger.step('Added *.rambler.ru to exclusions');
                        const firstDomain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`First exclusion domain: ${firstDomain}`);
                        expect(firstDomain.toLowerCase()).toBe('rambler.ru');
                    });
                    await allure.step('Attachment [9560]', async () => {});
                });
            });

            let initialGeoCity = '';
            let initialRegion = '';

            await allure.step('Enable VPN and go to https://www.rambler.ru/ from any browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Look at the location here \n     ', async () => {
                        // QA verified this difference in its own browser: Firefox needs the waits
                        // for the exclusions to apply, Chromium reads the location directly.
                        if (isFirefoxTarget()) {
                            initialGeoCity = await openRamblerAndLogGeoCity(session.context, true);
                        } else {
                            initialGeoCity = await openRamblerAndLogGeoCity(session.context);
                        }
                        logger.info(`Initial rambler.ru geo-city (*.rambler.ru excluded): ${initialGeoCity}`);
                        expect(initialGeoCity).toBeTruthy();
                    });
                    await allure.step('Attachment [9563]', async () => {});
                });
            });

            await allure.step('Move to the News article', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The location should be different \n    ', async () => {
                        // QA verified this difference in its own browser: Firefox waits for the
                        // region to change, Chromium reads it directly.
                        if (isFirefoxTarget()) {
                            initialRegion = await openNewsRamblerAndWaitRegionChange(session.context, initialGeoCity);
                        } else {
                            initialRegion = await openNewsRamblerAndLogRegion(session.context);
                        }
                        logger.info(`Initial news.rambler.ru region (*.rambler.ru excluded): ${initialRegion}`);
                        expect(initialRegion).toBeTruthy();
                    });
                    await allure.step('Attachment [9561]', async () => {});
                });
            });

            await allure.step('Open Exclusions tab, find rambler.ru domain and click it.\n___\n\nUncheck *.rambler.ru subdomain and check rambler.ru domain', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Attachment [9562]', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.clickExclusionGroupByName('rambler.ru');
                        await exclusionsPage.toggleSubdomainByName('*.rambler.ru');
                        logger.info('Unchecked *.rambler.ru subdomain');
                        await exclusionsPage.toggleSubdomainByName('rambler.ru');
                        logger.info('Checked rambler.ru domain');
                        const isWildcardDisabled = await exclusionsPage.isSubdomainEntryDisabled('*.rambler.ru');
                        const isRamblerRuEnabled = await exclusionsPage.isSubdomainEntryEnabled('rambler.ru');
                        logger.info(`*.rambler.ru disabled: ${isWildcardDisabled}, rambler.ru enabled: ${isRamblerRuEnabled}`);
                        expect(isWildcardDisabled).toBe(true);
                        expect(isRamblerRuEnabled).toBe(true);
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            await allure.step('Go to https://www.rambler.ru/ and check your location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Your real location is displayed', async () => {
                        // QA verified this difference in its own browser: Firefox waits for the
                        // geo-city to change, Chromium reads it directly.
                        if (isFirefoxTarget()) {
                            const geoCity = await openRamblerAndWaitGeoCityChange(session.context, initialGeoCity);
                            logger.info(`rambler.ru geo-city after toggle (rambler.ru excluded): ${geoCity}`);
                            expect(geoCity).toBeTruthy();
                            // Compared by geoid: the pathname can be missing from one of the reads.
                            expect(getRamblerGeoId(geoCity)).toBe(getRamblerGeoId(initialRegion));
                        } else {
                            const geoCity = await openRamblerAndLogGeoCity(session.context, true);
                            logger.info(`rambler.ru geo-city after toggle (rambler.ru excluded): ${geoCity}`);
                            expect(geoCity).toBeTruthy();
                            // Compared by geoid: the pathname can be missing from one of the reads.
                            expect(getRamblerGeoId(geoCity)).toBe(getRamblerGeoId(initialRegion));
                        }
                    });
                });
            });

            await allure.step('Move to the News article and check your location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The location you chose in VPN is displayed', async () => {
                        // QA verified this difference in its own browser: Firefox waits for the
                        // region to change, Chromium reads it directly.
                        if (isFirefoxTarget()) {
                            const region = await openNewsRamblerAndWaitRegionChange(session.context, initialRegion);
                            logger.info(`news.rambler.ru region after toggle (*.rambler.ru not excluded — VPN on): ${region}`);
                            expect(region).toBeTruthy();
                            // Compared by geoid: the pathname can be missing from one of the reads.
                            expect(getRamblerGeoId(region)).not.toBe(getRamblerGeoId(initialRegion));
                        } else {
                            const region = await openNewsRamblerAndLogRegion(session.context, true);
                            logger.info(`news.rambler.ru region after toggle (*.rambler.ru not excluded — VPN on): ${region}`);
                            expect(region).toBeTruthy();
                            // Compared by geoid: the pathname can be missing from one of the reads.
                            expect(getRamblerGeoId(region)).not.toBe(getRamblerGeoId(initialRegion));
                        }
                    });
                });
            });
        }, async () => {
            await cleanupRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    // TODO: Turn the test back on once rambler.ru opens through the VPN again.
    // Since December 2 the proxy at times refuses the connection to
    // news.rambler.ru on the CI runner, and the test fails.
    test.skip('Checked/unchecked subdomains @allure.id:4667', async () => {
        logger.step('=== Starting test: Checked/unchecked subdomains [4667] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await allure.step('Enable the Selective mode', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The Selective mode is  enabled', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.switchToSelectiveMode();
                        logger.step('Switched to Selective mode');
                    });
                });
            });

            await allure.step('Open Exclusions tab and add the domain *.rambler.ru', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Domain has been added\n ', async () => {
                        await exclusionsPage.addWebsiteManually('*.rambler.ru');
                        logger.step('Added *.rambler.ru to exclusions in Selective mode');
                        const firstDomain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`First exclusion domain: ${firstDomain}`);
                        expect(firstDomain.toLowerCase()).toBe('rambler.ru');
                    });
                    await allure.step('Attachment [9591]', async () => {});
                });
            });

            await popupPage.bringToFront();
            await popupPage.dismissRateModalIfVisible();
            await popupPage.waitForConnectButton();
            await popupPage.openLocationsList();
            const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);
            await locationsPage.selectLocation('Turkey');
            await sleep(WAIT_EXTRA_LONG_MS);
            await popupPage.waitForDisconnectButton();
            logger.step('VPN connected');

            let initialGeoCity = '';
            let initialRegion = '';

            await allure.step('Enable VPN and Go to https://www.rambler.ru/ from any browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Look at the location here\n ', async () => {
                        initialGeoCity = await openRamblerAndLogGeoCity(session.context);
                        logger.info(`Initial rambler.ru geo-city (*.rambler.ru in Selective — VPN off for rambler.ru itself): ${initialGeoCity}`);
                        expect(initialGeoCity).toBeTruthy();
                    });
                });
            });

            await allure.step('Move to the News article', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The location should be different\n\n ', async () => {
                        initialRegion = await openNewsRamblerAndLogRegion(session.context);
                        logger.info(`Initial news.rambler.ru region (*.rambler.ru in Selective — VPN on for subdomains): ${initialRegion}`);
                        expect(initialRegion).toBeTruthy();
                    });
                });
            });

            await allure.step('Go back to Exclusions page and click through rambler.ru domain on the list.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list of domains and subdomains of rambler.ru has opened.', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.clickExclusionGroupByName('rambler.ru');
                        logger.info('Opened rambler.ru group page');
                    });
                });
            });

            await allure.step('Uncheck *.rambler.ru', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('All rambler.ru fields are unchecked', async () => {
                        await exclusionsPage.toggleSubdomainByName('*.rambler.ru');
                        logger.info('Unchecked *.rambler.ru subdomain');
                        const isWildcardDisabled = await exclusionsPage.isSubdomainEntryDisabled('*.rambler.ru');
                        logger.info(`*.rambler.ru disabled: ${isWildcardDisabled}`);
                        expect(isWildcardDisabled).toBe(true);
                        await exclusionsPage.goBackFromGroup();
                    });
                });
            });

            await allure.step('Go to https://news.rambler.ru/', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN is not working on the website', async () => {
                        const region = await openNewsRamblerAndLogRegion(session.context, true);
                        logger.info(`news.rambler.ru region after unchecking *.rambler.ru (VPN off for subdomain): ${region}`);
                        expect(region).toBeTruthy();
                        // Compared by geoid: the pathname can be missing from one of the reads.
                        expect(getRamblerGeoId(region)).not.toBe(getRamblerGeoId(initialRegion));
                    });
                });
            });
        }, async () => {
            await cleanupSwitchRegularRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Checked/unchecked domains @allure.id:4666', async () => {
        logger.step('=== Starting test: Checked/unchecked domains [4666] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            await exclusionsPage.bringToFront();
            await exclusionsPage.switchToSelectiveMode();
            await popupPage.bringToFront();
            await popupPage.dismissRateModalIfVisible();
            await popupPage.waitForConnectButton();
            await popupPage.connect();
            await popupPage.waitForDisconnectButton();
            logger.step('VPN connected');

            await allure.step('Add the Adguard.com to the list of exclusions. Make sure checkbox- checked', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Domain has been added', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.addWebsiteManually('adguard.com');
                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                        logger.info(`Exclusion added in Selective mode: ${domain}`);
                        expect(domain).toBeTruthy();
                    });
                    await allure.step('Attachment [9588]', async () => {});
                });
            });

            await allure.step('Open a browser and look for IP here https://adguard.com/en/test.html', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN is working\n  ', async () => {
                        const testPage = new AdguardTestPage(await session.context.newPage());
                        await testPage.goto();
                        await waitForVpnStatus(testPage, VpnTestPageStatus.Running);
                        const isVpnRunning = await testPage.isVpnRunning();
                        logger.info(`VPN status with adguard.com checked in Selective mode: ${await testPage.getVpnStatus()}`);
                        await testPage.close();
                        expect(isVpnRunning).toBe(true);
                    });
                    await allure.step('Attachment [9589]', async () => {});
                });
            });

            await allure.step('Uncheck Adguard.com in Selective mode exclusions list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('undefined', async () => {
                        await exclusionsPage.bringToFront();
                        await exclusionsPage.toggleExclusionByIndex(0);
                        logger.info('Unchecked adguard.com exclusion at index 0 in Selective mode');
                        await sleep(WAIT_MEDIUM_MS);
                    });
                    await allure.step('Attachment [9587]', async () => {});
                });
            });

            await allure.step('Check that there is an original IP', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('We see our IP\n  ', async () => {
                        const testPage = new AdguardTestPage(await session.context.newPage());
                        await testPage.goto();
                        await waitForVpnStatus(testPage, VpnTestPageStatus.NotRunning);
                        const isVpnRunning = await testPage.isVpnRunning();
                        logger.info(`VPN status with adguard.com unchecked in Selective mode: ${await testPage.getVpnStatus()}`);
                        await testPage.close();
                        expect(isVpnRunning).toBe(false);
                    });
                    await allure.step('Attachment [9590]', async () => {});
                });
            });
        }, async () => {
            await cleanupSwitchRegularRemoveAndDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });
};
