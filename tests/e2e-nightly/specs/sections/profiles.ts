import * as allure from 'allure-js-commons';
import { expect, test } from 'vitest';

import {
    getVpnLanguage,
    LANGUAGE_AUTO,
    LANGUAGE_ENGLISH,
    VPN_LANGUAGES,
} from '../../data/vpn-languages';
import { STREAMING_LOCATIONS } from '../../data/streaming-locations';
import { waitForExclusionPresent, waitForVpnStatus } from '../../helpers/vpn-wait';
import { AdguardTestPage, VpnTestPageStatus } from '../../pages/adguard-test-page';
import { ExclusionsPage } from '../../pages/exclusions-page';
import { ProfilesPage } from '../../pages/profiles-page';
import { VpnLocationsPage } from '../../pages/vpn-locations-page';
import { VpnPopupPage } from '../../pages/vpn-popup-page';
import { runWithCleanup } from '../../helpers/run-with-cleanup';
import { session } from '../../suite-session';
import { isFirefoxTarget } from '../../targets';
import { buildExtensionUrl } from '../../utils/extension-url';
import { logger } from '../../utils/logger';
import {
    sleep,
    WAIT_EXTRA_LONG_MS,
    WAIT_EXTENSION_LOAD_MS,
    WAIT_LONG_MS,
    WAIT_MEDIUM_MS,
} from '../../utils/time-utils';

/**
 * Registers the profiles tests.
 */
export const defineProfilesTests = (): void => {
    test('Default profile @allure.id:12308', async () => {
        logger.step('=== Starting test: Default profile [12308] ===');
        await allure.epic('Profiles');
        await allure.feature('Migration');
        await allure.label('tag', '>=2.9');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);

        await allure.step('Check that default profile is created', async () => {
            await allure.step('Go Settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('There is a profile switcher in the sidebar', async () => {
                        const isVisible = await profilesPage.isProfileSidebarLinkVisible();
                        expect(isVisible).toBe(true);
                        logger.info('Profile switcher found in sidebar');
                    });
                });
            });
            await allure.step('Go Profile', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Profile page is opened', async () => {
                        await profilesPage.openFromSidebar();
                        const isVisible = await profilesPage.isProfilesTitleVisible();
                        expect(isVisible).toBe(true);
                        logger.info('Profile page is opened');
                    });
                    await allure.step('There is only one profile Default', async () => {
                        const count = await profilesPage.getProfileCount();
                        expect(count).toBe(1);
                        const defaultVisible = await profilesPage.isProfileVisible('Default');
                        expect(defaultVisible).toBe(true);
                        logger.info('Only one profile (Default) found');
                    });
                    await allure.step('The Default profile is checked', async () => {
                        const activeVisible = await profilesPage.isActiveProfileVisible();
                        expect(activeVisible).toBe(true);
                        const isChecked = await profilesPage.isActiveProfileChecked();
                        expect(isChecked).toBe(true);
                        logger.info('Default profile is checked (active)');
                    });
                });
            });
            await allure.step('Click >', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The profile settings is opened', async () => {
                        await profilesPage.openProfileDetail('Default');
                        const backVisible = await profilesPage.isBackButtonVisible();
                        expect(backVisible).toBe(true);
                        logger.info('Profile settings (detail) page is opened');
                    });
                });
            });
            await allure.step('Click <', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Profile page is opened', async () => {
                        await profilesPage.goBackToList();
                        const isVisible = await profilesPage.isProfilesTitleVisible();
                        expect(isVisible).toBe(true);
                        logger.info('Back on profile page');
                    });
                    await allure.step('There is only one profile Default', async () => {
                        const count = await profilesPage.getProfileCount();
                        expect(count).toBe(1);
                        logger.info('Only one profile (Default) found');
                    });
                    await allure.step('The Default profile is checked', async () => {
                        const activeVisible = await profilesPage.isActiveProfileVisible();
                        expect(activeVisible).toBe(true);
                        const isChecked = await profilesPage.isActiveProfileChecked();
                        expect(isChecked).toBe(true);
                        logger.info('Default profile is checked (active)');
                    });
                });
            });
        });

        await allure.step('Check default profile settings', async () => {
            await allure.step('Click >', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The Default profile settings is opened', async () => {
                        await profilesPage.openProfileDetail('Default');
                        const backVisible = await profilesPage.isBackButtonVisible();
                        expect(backVisible).toBe(true);
                        logger.info('Default profile details page is opened');
                    });
                });
            });
            await allure.step('Check that settings equal:', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Location: the last used location is checked', async () => {
                        const locationDesc = await profilesPage.getControlDescription('Quick connect');
                        expect(locationDesc).toContain('Last used location');
                        logger.info('Quick connect set to the last used location');
                    });
                    await allure.step('Block WebRTC: disabled', async () => {
                        const webrtcActive = await profilesPage.isSwitchActive('Block WebRTC');
                        expect(webrtcActive).toBe(false);
                        logger.info('Block WebRTC is disabled');
                    });
                    await allure.step('DNS server: default', async () => {
                        const dnsDesc = await profilesPage.getControlDescription('DNS server');
                        expect(dnsDesc).toContain('Default');
                        logger.info('DNS server is set to default');
                    });
                    await allure.step('Exclusions: Empty', async () => {
                        const exclusionsDesc = await profilesPage.getControlDescription('Exclusions');
                        expect(exclusionsDesc).toContain('VPN is on everywhere except for specific websites');
                        logger.info('Exclusions is empty (Regular mode, no domains added)');
                    });
                });
            });
        });

        await profilesPage.close();
    });

    test('Creating and Deleting profiles @allure.id:12309', async () => {
        logger.step('=== Starting test: Creating and Deleting profiles [12309] ===');
        await allure.epic('Profiles');
        await allure.feature('Profiles page');
        await allure.label('tag', '>=2.9');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        const name1 = 'a';
        const name50 = 'a'.repeat(50);
        const name99 = 'a'.repeat(99);
        const name100 = 'a'.repeat(100);
        const name101 = 'a'.repeat(101);

        await runWithCleanup(async () => {
            await allure.step('Create a profile', async () => {
                await allure.step('Go Settings -> Profile', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Profiles page is opened', async () => {
                            const isVisible = await profilesPage.isProfilesTitleVisible();
                            expect(isVisible).toBe(true);
                            logger.info('Profiles page is opened');
                        });
                    });
                });

                await allure.step('Click Create button', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Create profile modal window is opened', async () => {
                            await profilesPage.clickCreateButton();
                            const isVisible = await profilesPage.isCreateModalVisible();
                            expect(isVisible).toBe(true);
                            logger.info('Create profile modal is opened');
                        });
                    });
                });

                await allure.step('Click Cancel\nClick X', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Modal window is closed', async () => {
                            await profilesPage.clickCancelInCreateModal();
                            const isCancelClosed = await profilesPage.isCreateModalVisible();
                            expect(isCancelClosed).toBe(false);
                            logger.info('Modal closed via Cancel');

                            await profilesPage.clickCreateButton();
                            await profilesPage.clickCloseInCreateModal();
                            const isXClosed = await profilesPage.isCreateModalVisible();
                            expect(isXClosed).toBe(false);
                            logger.info('Modal closed via X');
                        });
                    });
                });

                await allure.step('Click Create button again', async () => {
                    logger.info('Create button clicked again — modal is opened by createProfile step');
                });

                await allure.step('Add a 1-character name\nAdd a 50-character name\nAdd a 99-character name\nAdd a 100-character name\nand click Create button', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile successfully added', async () => {
                            await profilesPage.createProfile(name1);
                            let count = await profilesPage.getProfileCount();
                            expect(count).toBe(2);
                            logger.info(`Profile "1-char" added, count: ${count}`);

                            await profilesPage.createProfile(name50);
                            count = await profilesPage.getProfileCount();
                            expect(count).toBe(3);
                            logger.info(`Profile "50-char" added, count: ${count}`);

                            await profilesPage.createProfile(name99);
                            count = await profilesPage.getProfileCount();
                            expect(count).toBe(4);
                            logger.info(`Profile "99-char" added, count: ${count}`);

                            await profilesPage.createProfile(name100);
                            count = await profilesPage.getProfileCount();
                            expect(count).toBe(5);
                            logger.info(`Profile "100-char" added, count: ${count}`);
                        });
                    });
                });

                await allure.step('Click Create button again', async () => {
                    await profilesPage.clickCreateButton();
                    const isVisible = await profilesPage.isCreateModalVisible();
                    expect(isVisible).toBe(true);
                });

                await allure.step('Add a 101-character name', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Maximum length is 100 characters error is visible', async () => {
                            await profilesPage.fillProfileName(name101);
                            await profilesPage.clickCreateInModal();
                            const isErrorVisible = await profilesPage.isNameErrorVisible();
                            expect(isErrorVisible).toBe(true);
                            logger.info('Maximum length error is visible');
                        });
                        await allure.step('A profile didnt add', async () => {
                            const count = await profilesPage.getProfileCount();
                            expect(count).toBe(5);
                            logger.info(`Profile count unchanged: ${count}`);
                            await profilesPage.clickCloseInCreateModal();
                        });
                    });
                });
            });

            await allure.step('Delete a profile', async () => {
                await allure.step('Go Settings -> Profile', async () => {
                    const isVisible = await profilesPage.isProfilesTitleVisible();
                    expect(isVisible).toBe(true);
                });
                await allure.step('Choose any profile and click on it', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile chosen', async () => {
                            await profilesPage.selectProfile(name1);
                            const isActive = await profilesPage.isProfileActive(name1);
                            expect(isActive).toBe(true);
                            logger.info(`Profile "${name1}" chosen and active`);
                        });
                        await allure.step('Radio button near the name is active', async () => {
                            const isActive = await profilesPage.isProfileActive(name1);
                            expect(isActive).toBe(true);
                        });
                    });
                });
                await allure.step('Click Actions dropdown menu', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Menu is opened', async () => {
                            await profilesPage.openActiveProfileActions();
                            const isMenuVisible = await profilesPage.isActionsMenuVisible();
                            expect(isMenuVisible).toBe(true);
                            logger.info('Actions menu is opened');
                        });
                    });
                });
                await allure.step('Click Delete', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The modal window is opened', async () => {
                            await profilesPage.clickDeleteAction();
                            const isModalVisible = await profilesPage.isDeleteModalVisible(name1);
                            expect(isModalVisible).toBe(true);
                            logger.info('Delete confirmation modal is opened');
                        });
                    });
                });
                await allure.step('Click Cancel\nClick X', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Nothing change', async () => {
                            await profilesPage.clickCancelInDeleteModal();
                            let isModalVisible = await profilesPage.isDeleteModalVisible(name1);
                            expect(isModalVisible).toBe(false);
                            const countAfterCancel = await profilesPage.getProfileCount();
                            expect(countAfterCancel).toBe(5);
                            logger.info('Cancel: modal closed, profile remains');

                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickDeleteAction();
                            isModalVisible = await profilesPage.isDeleteModalVisible(name1);
                            expect(isModalVisible).toBe(true);
                            await profilesPage.clickCloseInDeleteModal();
                            isModalVisible = await profilesPage.isDeleteModalVisible(name1);
                            expect(isModalVisible).toBe(false);
                            const countAfterX = await profilesPage.getProfileCount();
                            expect(countAfterX).toBe(5);
                            logger.info('X: modal closed, profile remains');
                        });
                    });
                });
                await allure.step('Repeat step 4 and click Delete', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile deleted', async () => {
                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickDeleteAction();
                            await profilesPage.clickDeleteInModal();
                            const isProfileVisible = await profilesPage.isProfileVisible(name1);
                            expect(isProfileVisible).toBe(false);
                            logger.info(`Profile "${name1}" deleted from Actions menu in the list`);
                        });
                        await allure.step('The Default profile is checked as main', async () => {
                            const isActive = await profilesPage.isProfileActive('Default');
                            expect(isActive).toBe(true);
                            logger.info('Default profile is active');
                        });
                    });
                });
            });

            await allure.step('Delete a profile inside its detail page', async () => {
                await allure.step('Open profile and delete from its own Actions menu', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile deleted', async () => {
                            await profilesPage.openProfileDetail(name50);
                            const backVisible = await profilesPage.isBackButtonVisible();
                            expect(backVisible).toBe(true);
                            logger.info(`Profile "${name50}" detail page is opened`);
                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickDeleteAction();
                            await profilesPage.clickDeleteInModal();
                            const isProfileVisible = await profilesPage.isProfileVisible(name50);
                            expect(isProfileVisible).toBe(false);
                            logger.info(`Profile "${name50}" deleted from its Actions menu inside the profile`);
                        });
                    });
                });
            });

            await allure.step('Delete Default profile', async () => {
                await allure.step('Go Settings -> Profile', async () => {
                    const isVisible = await profilesPage.isProfilesTitleVisible();
                    expect(isVisible).toBe(true);
                    logger.info('Profiles page is opened');
                });
                await allure.step('Open Default profile', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Default profile is opened', async () => {
                            await profilesPage.openProfileDetail('Default');
                            const backVisible = await profilesPage.isBackButtonVisible();
                            expect(backVisible).toBe(true);
                            logger.info('Default profile detail is opened');
                        });
                    });
                });
                await allure.step('Check Actions menu', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('There is no Actions option', async () => {
                            const isActionsVisible = await profilesPage.isActionsButtonVisible();
                            expect(isActionsVisible).toBe(false);
                            logger.info('Default profile has no Actions menu');
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Deleting a profile from profile settings @allure.id:12319', async () => {
        logger.step('=== Starting test: Deleting a profile from profile settings [12319] ===');
        await allure.epic('Profiles');
        await allure.feature('Profile Settings');
        await allure.label('tag', '>=2.12');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        const profileName = 'Work';

        await runWithCleanup(async () => {
            await profilesPage.createProfile(profileName);
            const isCreated = await profilesPage.isProfileVisible(profileName);
            expect(isCreated).toBe(true);
            logger.info(`Profile "${profileName}" created (precondition)`);

            await allure.step('Open the Work profile settings', async () => {
                await allure.step('Open Manage profiles and click the chevron next to Work', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Work settings page is opened with the Actions menu', async () => {
                            await profilesPage.openProfileDetail(profileName);
                            const isBackVisible = await profilesPage.isBackButtonVisible();
                            expect(isBackVisible).toBe(true);
                            const isActionsVisible = await profilesPage.isActionsButtonVisible();
                            expect(isActionsVisible).toBe(true);
                            logger.info('Work settings page is opened with the Actions menu');
                        });
                    });
                });
            });

            await allure.step('Delete the Work profile', async () => {
                await allure.step('Click Actions → Delete profile', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The dialog Delete Work profile? is displayed', async () => {
                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickDeleteAction();
                            const isModalVisible = await profilesPage.isDeleteModalVisible(profileName);
                            expect(isModalVisible).toBe(true);
                            logger.info('Delete Work profile? dialog is displayed');
                        });
                        await allure.step('The dialog contains the text The profile settings for location, hiding your precise location, WebRTC, DNS server, and website exclusions will be deleted', async () => {
                            const modalText = await profilesPage.getDeleteModalText(profileName);
                            expect(modalText).toBeTruthy();
                            expect(modalText).toContain('The profile settings for location, hiding your precise location, WebRTC, DNS server, and website exclusions will be deleted');
                            logger.info('Delete dialog contains the profile settings description');
                        });
                        await allure.step('The Cancel/Delete buttons are displayed', async () => {
                            const isCancelVisible = await profilesPage.isDeleteModalCancelButtonVisible();
                            expect(isCancelVisible).toBe(true);
                            const isDeleteVisible = await profilesPage.isDeleteModalDeleteButtonVisible();
                            expect(isDeleteVisible).toBe(true);
                            logger.info('Cancel and Delete buttons are displayed');
                        });
                    });
                });
                await allure.step('Click Cancel', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The dialog is closed; the Work profile remains in the list', async () => {
                            await profilesPage.clickCancelInDeleteModal();
                            const isModalVisible = await profilesPage.isDeleteModalVisible(profileName);
                            expect(isModalVisible).toBe(false);
                            const isProfileVisible = await profilesPage.isProfileVisible(profileName);
                            expect(isProfileVisible).toBe(true);
                            logger.info('Dialog closed; Work profile remains in the list');
                        });
                    });
                });
                await allure.step('Click Actions → Delete profile again and click Delete', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Work profile is removed; the snackbar Profile deleted is displayed', async () => {
                            await profilesPage.openProfileDetail(profileName);
                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickDeleteAction();
                            await profilesPage.clickDeleteInModal();
                            const isProfileVisible = await profilesPage.isProfileVisible(profileName);
                            expect(isProfileVisible).toBe(false);
                            const isNotificationShown = await profilesPage.waitForNotificationText('Profile deleted');
                            expect(isNotificationShown).toBe(true);
                            const notificationText = await profilesPage.getNotificationText();
                            expect(notificationText).toContain('Profile deleted');
                            logger.info(`Work profile removed, notification: ${notificationText}`);
                        });
                    });
                });
            });

            await allure.step('Delete the active profile', async () => {
                await allure.step('Re-create the Work profile and select its radio in the list (or Actions → Use profile)', async () => {
                    await profilesPage.createProfile(profileName);
                    await profilesPage.selectProfile(profileName);
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Work profile becomes active', async () => {
                            const isActive = await profilesPage.isProfileActive(profileName);
                            expect(isActive).toBe(true);
                            logger.info('Work profile becomes active');
                        });
                    });
                });
                await allure.step('Open the Work settings → Actions → Delete profile → Delete', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Work profile is deleted', async () => {
                            await profilesPage.openProfileDetail(profileName);
                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickDeleteAction();
                            await profilesPage.clickDeleteInModal();
                            const isProfileVisible = await profilesPage.isProfileVisible(profileName);
                            expect(isProfileVisible).toBe(false);
                            logger.info('Work profile is deleted');
                        });
                        await allure.step('The active profile switches to Default', async () => {
                            const isDefaultActive = await profilesPage.isProfileActive('Default');
                            expect(isDefaultActive).toBe(true);
                            logger.info('Active profile switched to Default');
                        });
                        await allure.step('The snackbar Profile deleted. Youre switched to Default is displayed', async () => {
                            const isNotificationShown = await profilesPage.waitForNotificationText('Profile deleted. You');
                            expect(isNotificationShown).toBe(true);
                            const notificationText = await profilesPage.getNotificationText();
                            expect(notificationText).toContain('Profile deleted. You');
                            expect(notificationText).toContain('switched to Default');
                            logger.info(`Notification shown: ${notificationText}`);
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Rename a profile @allure.id:12320', async () => {
        logger.step('=== Starting test: Rename a profile [12320] ===');
        await allure.epic('Profiles');
        await allure.feature('Profiles page');
        await allure.label('tag', '>=2.9');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        const name1 = 'a';
        const name50 = 'a'.repeat(50);
        const name99 = 'a'.repeat(99);
        const name100 = 'a'.repeat(100);
        const name101 = 'a'.repeat(101);

        await runWithCleanup(async () => {
            await profilesPage.createProfile('Rename Me');
            const isCreated = await profilesPage.isProfileVisible('Rename Me');
            expect(isCreated).toBe(true);
            logger.info('Profile "Rename Me" created for renaming');

            await allure.step('Rename profile', async () => {
                await allure.step('Go Settings -> Profile', async () => {
                    const isVisible = await profilesPage.isProfilesTitleVisible();
                    expect(isVisible).toBe(true);
                    logger.info('Profiles page is opened');
                });
                await allure.step('Choose any profile, but the Default', async () => {
                    await profilesPage.selectProfile('Rename Me');
                    const isActive = await profilesPage.isProfileActive('Rename Me');
                    expect(isActive).toBe(true);
                    logger.info('Profile "Rename Me" selected');
                });
                await allure.step('Click Actions menu', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The dropdown menu is opened', async () => {
                            await profilesPage.openActiveProfileActions();
                            const isMenuVisible = await profilesPage.isActionsMenuVisible();
                            expect(isMenuVisible).toBe(true);
                            logger.info('Actions menu is opened');
                        });
                    });
                });
                await allure.step('Click Rename', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The modal window is opened', async () => {
                            await profilesPage.clickRenameAction();
                            const isModalVisible = await profilesPage.isRenameModalVisible();
                            expect(isModalVisible).toBe(true);
                            logger.info('Rename modal is opened');
                        });
                    });
                });
                await allure.step('Click X\nClick Cancel', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The modal window is closed', async () => {
                            await profilesPage.clickCloseInRenameModal();
                            let isModalVisible = await profilesPage.isRenameModalVisible();
                            expect(isModalVisible).toBe(false);
                            logger.info('Rename modal closed via X');

                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickRenameAction();
                            await profilesPage.clickCancelInRenameModal();
                            isModalVisible = await profilesPage.isRenameModalVisible();
                            expect(isModalVisible).toBe(false);
                            logger.info('Rename modal closed via Cancel');
                        });
                    });
                });
                await allure.step('Repeat steps 3 - 4 and add a\n1 character name\n50 character name\n99-character name\n100-character name\nand click Save', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile successfully renamed', async () => {
                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickRenameAction();
                            await profilesPage.replaceProfileName(name1);
                            await profilesPage.clickSaveInRenameModal();
                            let isRenamed = await profilesPage.isProfileVisible(name1);
                            expect(isRenamed).toBe(true);
                            logger.info('Renamed to 1-char name');

                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickRenameAction();
                            await profilesPage.replaceProfileName(name50);
                            await profilesPage.clickSaveInRenameModal();
                            isRenamed = await profilesPage.isProfileVisible(name50);
                            expect(isRenamed).toBe(true);
                            logger.info('Renamed to 50-char name');

                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickRenameAction();
                            await profilesPage.replaceProfileName(name99);
                            await profilesPage.clickSaveInRenameModal();
                            isRenamed = await profilesPage.isProfileVisible(name99);
                            expect(isRenamed).toBe(true);
                            logger.info('Renamed to 99-char name');

                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickRenameAction();
                            await profilesPage.replaceProfileName(name100);
                            await profilesPage.clickSaveInRenameModal();
                            isRenamed = await profilesPage.isProfileVisible(name100);
                            expect(isRenamed).toBe(true);
                            logger.info('Renamed to 100-char name');
                        });
                    });
                });
                await allure.step('Repeat steps 3 - 4 and add a whitespace', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Save button is inactive', async () => {
                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickRenameAction();
                            await profilesPage.replaceProfileName('   ');
                            const isSaveEnabled = await profilesPage.isSaveButtonEnabled();
                            expect(isSaveEnabled).toBe(false);
                            logger.info('Save button is inactive for whitespace');
                            await profilesPage.clickCloseInRenameModal();
                        });
                    });
                });
                await allure.step('Repeat steps 3 - 4 and add a 101-character name', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Maximum length is 100 characters error is visible', async () => {
                            await profilesPage.openActiveProfileActions();
                            await profilesPage.clickRenameAction();
                            await profilesPage.replaceProfileName(name101);
                            await profilesPage.clickSaveInRenameModal();
                            const isErrorVisible = await profilesPage.isNameErrorVisible();
                            expect(isErrorVisible).toBe(true);
                            logger.info('Maximum length error is visible');
                        });
                        await allure.step('Profile doesnt rename', async () => {
                            await profilesPage.clickCloseInRenameModal();
                            await profilesPage.goBackToList();
                            const isOldNameVisible = await profilesPage.isProfileVisible(name100);
                            expect(isOldNameVisible).toBe(true);
                            logger.info('Profile keeps its 100-char name');
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Choose profile from profile page @allure.id:12322', async () => {
        logger.step('=== Starting test: Choose profile from profile page [12322] ===');
        await allure.epic('Profiles');
        await allure.feature('Profiles page');
        await allure.label('tag', '>=2.9');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        await runWithCleanup(async () => {
            await profilesPage.createProfile('Profile A');
            await profilesPage.openProfileDetail('Profile A');
            await profilesPage.setSwitch('Block WebRTC', true);
            logger.info('WebRTC enabled for Profile A');
            await profilesPage.clickControlsRow('Exclusions');
            const profileExclusionsPage = new ExclusionsPage(profilesPage.page, session.extensionId);
            await profileExclusionsPage.addWebsiteManually('example.org');
            logger.info('Exclusion example.org added to Profile A');
            await profilesPage.goBackToList();
            await profilesPage.goBackToList();

            await allure.step('Change profile', async () => {
                await allure.step('Go Settings -> Profile', async () => {
                    const isVisible = await profilesPage.isProfilesTitleVisible();
                    expect(isVisible).toBe(true);
                    logger.info('Profiles page is opened');
                });
                await allure.step('Click > near inactive profile', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Chosen profiles page is opened', async () => {
                            await profilesPage.openProfileDetail('Profile A');
                            const backVisible = await profilesPage.isBackButtonVisible();
                            expect(backVisible).toBe(true);
                            logger.info('Profile A detail page is opened');
                        });
                    });
                });
                await allure.step('Click Actions', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The dropdown menu is opened', async () => {
                            await profilesPage.openActiveProfileActions();
                            const isMenuVisible = await profilesPage.isActionsMenuVisible();
                            expect(isMenuVisible).toBe(true);
                            logger.info('Actions menu is opened');
                        });
                    });
                });
                await allure.step('Click Use profile', async () => {
                    await profilesPage.clickUseAction();
                    logger.info('Profile A activated via Use profile');
                });
                await allure.step('Click <', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile is radio button is active', async () => {
                            await profilesPage.goBackToList();
                            const isActive = await profilesPage.isProfileActive('Profile A');
                            expect(isActive).toBe(true);
                            logger.info('Profile A radio button is active');
                        });
                    });
                });
                await allure.step('Check:\n- General/WebTRC\n- General/Quick connect\n- General/DNS Server\n- Exclusions', async () => {
                    await allure.step('Expected Result', async () => {
                        await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
                        await allure.step('Settings is equal to profile settings', async () => {
                            const webrtcActive = await profilesPage.isSwitchActive('Block WebRTC');
                            expect(webrtcActive).toBe(true);
                            logger.info('WebRTC is enabled (matches Profile A settings)');
                        });
                        await allure.step('Current profile is displayed on the general settings page', async () => {
                            const isCurrentShown = await profilesPage.isCurrentProfileShown('Profile A');
                            expect(isCurrentShown).toBe(true);
                            logger.info('General settings show "Current profile: Profile A"');
                        });
                        await allure.step('Exclusions page opens for the current profile', async () => {
                            await profilesPage.clickControlsRow('Exclusions');
                            const exclusionsTitleVisible = await profilesPage.isExclusionsTitleVisible();
                            expect(exclusionsTitleVisible).toBe(true);
                            logger.info('Exclusions screen opened for the active profile');
                            await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
                        });
                    });
                });
                await allure.step('Click the current profile link', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('You are redirected to the Manage profiles page', async () => {
                            await profilesPage.clickCurrentProfile('Profile A');
                            const profilesTitleVisible = await profilesPage.isProfilesTitleVisible();
                            expect(profilesTitleVisible).toBe(true);
                            logger.info('Redirected to the Manage profiles page');
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Check maximum of creating profiles @allure.id:12323', async () => {
        logger.step('=== Starting test: Check maximum of creating profiles [12323] ===');
        await allure.epic('Profiles');
        await allure.feature('Functional tests');
        await allure.label('tag', '>=2.9');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        await runWithCleanup(async () => {
            await allure.step('Creating profiles', async () => {
                await allure.step('Go to Settings -> Profile', async () => {
                    logger.info('Navigated to Profile page');
                });
                await allure.step('Click Create, add the name of profile and click Create', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile successfully added', async () => {
                            await profilesPage.createProfile('Profile 1');
                            const count = await profilesPage.getProfileCount();
                            expect(count).toBe(2);
                            logger.info(`Profile count after first create: ${count}`);
                        });
                    });
                });
            });

            await allure.step('Creating 10 profiles', async () => {
                await allure.step('Repeat Creating scenario step 8 times', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('8 profiles successfully added', async () => {
                            for (let i = 2; i <= 9; i += 1) {
                                // eslint-disable-next-line no-await-in-loop
                                await profilesPage.createProfile(`Profile ${i}`);
                            }
                            const count = await profilesPage.getProfileCount();
                            expect(count).toBe(10);
                            logger.info(`Profile count after creating all: ${count}`);
                        });
                    });
                });
                await allure.step('Go Settings -> Profile', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('+ Create button is hidden', async () => {
                            const isVisible = await profilesPage.isCreateButtonVisible();
                            expect(isVisible).toBe(false);
                            logger.info('Create button is hidden (limit reached)');
                        });
                        await allure.step('There is 10 profiles', async () => {
                            const count = await profilesPage.getProfileCount();
                            expect(count).toBe(10);
                            logger.info(`Profile count: ${count}`);
                        });
                    });
                });
            });

            await allure.step('+ Create button appear check', async () => {
                await allure.step('Delete any profile', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Profile successfully deleted', async () => {
                            await profilesPage.deleteProfile('Profile 9');
                            const count = await profilesPage.getProfileCount();
                            expect(count).toBe(9);
                            logger.info(`Profile count after delete: ${count}`);
                        });
                    });
                });
                await allure.step('Go Settings -> Profile', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('+ Create button is appeared', async () => {
                            const isVisible = await profilesPage.isCreateButtonVisible();
                            expect(isVisible).toBe(true);
                            logger.info('Create button is visible again');
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Profiles and Extensions settings change simultaneously @allure.id:12325', async () => {
        logger.step('=== Starting test: Profiles and Extensions settings change simultaneously [12325] ===');
        await allure.epic('Profiles');
        await allure.feature('Functional tests');
        await allure.label('tag', '>=2.9');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        await runWithCleanup(async () => {
            await profilesPage.createProfile('Profile B');
            logger.info('Additional profile "Profile B" created (hint requires >1 profile)');

            await allure.step('Block WebRTC', async () => {
                await allure.step('Go Settings -> General and Enable Block WebRTC', async () => {
                    await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
                    await profilesPage.setSwitch('Block WebRTC', true);
                    logger.info('Block WebRTC enabled on the General settings page');
                });
                await allure.step('Go Profile and click >', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Profile Settings is opened', async () => {
                            await profilesPage.openFromSidebar();
                            await profilesPage.openProfileDetail('Default');
                            const backVisible = await profilesPage.isBackButtonVisible();
                            expect(backVisible).toBe(true);
                            logger.info('Default profile settings page is opened');
                        });
                        await allure.step('Block WebRTC is enabled', async () => {
                            const webrtcActive = await profilesPage.isSwitchActive('Block WebRTC');
                            expect(webrtcActive).toBe(true);
                            logger.info('Block WebRTC is enabled on the profile page (synced from General)');
                        });
                    });
                });
                await allure.step('Disable Block WebRTC', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Block WebRTC disabled', async () => {
                            await profilesPage.setSwitch('Block WebRTC', false);
                            const webrtcActive = await profilesPage.isSwitchActive('Block WebRTC');
                            expect(webrtcActive).toBe(false);
                            logger.info('Block WebRTC disabled on the profile page');
                        });
                    });
                });
                await allure.step('Go Settings', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Block WebRTC disabled', async () => {
                            await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
                            const webrtcActive = await profilesPage.isSwitchActive('Block WebRTC');
                            expect(webrtcActive).toBe(false);
                            logger.info('Block WebRTC is disabled on the General settings page (synced)');
                        });
                    });
                });
            });

            await allure.step('Exclusions', async () => {
                await allure.step('Go Settings -> Exclusions', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Exclusions screen for the Default profile is opened', async () => {
                            await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
                            await profilesPage.clickControlsRow('Exclusions');
                            const titleVisible = await profilesPage.isExclusionsTitleVisible();
                            expect(titleVisible).toBe(true);
                            logger.info('Exclusions screen for the Default profile is opened');
                        });
                    });
                });
                await allure.step('Add some website from list and manually', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Websites added', async () => {
                            const exclusionsPage = new ExclusionsPage(profilesPage.page, session.extensionId);
                            await exclusionsPage.addWebsiteManually('example.org');
                            await exclusionsPage.openFromListTab();
                            await exclusionsPage.expandCategoryInList('Video streaming services');
                            await exclusionsPage.addServiceFromList('YouTube');
                            await exclusionsPage.saveFromListDialog();
                            const domains = await exclusionsPage.getExclusionDomains();
                            logger.info(`Exclusions added: ${domains.join(', ')}`);
                            expect(domains).toContain('example.org');
                            expect(domains).toContain('YouTube');
                        });
                    });
                });
                await allure.step('Go to Profile and click >', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Default profile page is opened', async () => {
                            await profilesPage.openFromSidebar();
                            await profilesPage.openProfileDetail('Default');
                            const backVisible = await profilesPage.isBackButtonVisible();
                            expect(backVisible).toBe(true);
                            logger.info('Default profile detail page is opened');
                        });
                    });
                });
                await allure.step('Click Exclusion', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The websites is in list', async () => {
                            await profilesPage.clickControlsRow('Exclusions');
                            const profileExclusionsPage = new ExclusionsPage(profilesPage.page, session.extensionId);
                            const domains = await profileExclusionsPage.getExclusionDomains();
                            logger.info(`Profile exclusions: ${domains.join(', ')}`);
                            expect(domains).toContain('example.org');
                            expect(domains).toContain('YouTube');
                        });
                    });
                });
                await profilesPage.goBackToList();
                await profilesPage.goBackToList();
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Sidebar profile switcher @allure.id:13568', async () => {
        logger.step('=== Starting test: Sidebar profile switcher [13568] ===');
        await allure.epic('Profiles');
        await allure.feature('Profile Settings');
        await allure.label('tag', '>=2.12');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        const profileName = 'Work';

        await runWithCleanup(async () => {
            await profilesPage.createProfile(profileName);
            const isCreated = await profilesPage.isProfileVisible(profileName);
            expect(isCreated).toBe(true);
            logger.info(`Profile "${profileName}" created (precondition)`);

            await allure.step('Check the switcher on the Settings page', async () => {
                await allure.step('Open the Settings page', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The switcher with the avatar, the active profile name Default, and a chevron is displayed at the bottom of the side menu', async () => {
                            await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
                            const isDefaultShown = await profilesPage.waitForSidebarProfileName('Default');
                            expect(isDefaultShown).toBe(true);
                            const isSwitcherVisible = await profilesPage.isProfileSidebarLinkVisible();
                            expect(isSwitcherVisible).toBe(true);
                            const isAvatarVisible = await profilesPage.isSidebarProfileAvatarVisible();
                            expect(isAvatarVisible).toBe(true);
                            const isChevronVisible = await profilesPage.isSidebarProfileChevronVisible();
                            expect(isChevronVisible).toBe(true);
                            logger.info('Sidebar switcher with avatar, Default name and chevron is displayed');
                        });
                    });
                });
            });

            await allure.step('Open the switcher menu', async () => {
                await allure.step('Click the switcher', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The menu with the list of profiles (Default, Work) and Manage profiles is opened', async () => {
                            await profilesPage.openProfileSwitcherMenu();
                            const isMenuVisible = await profilesPage.isProfileSwitcherMenuVisible();
                            expect(isMenuVisible).toBe(true);
                            const isDefaultVisible = await profilesPage.isProfileSwitcherItemVisible('Default');
                            expect(isDefaultVisible).toBe(true);
                            const isWorkVisible = await profilesPage.isProfileSwitcherItemVisible(profileName);
                            expect(isWorkVisible).toBe(true);
                            const isManageVisible = await profilesPage.isProfileSwitcherItemVisible('Manage profiles');
                            expect(isManageVisible).toBe(true);
                            logger.info('Switcher menu with Default, Work and Manage profiles is opened');
                        });
                        await allure.step('The active profile is marked with a tick', async () => {
                            const isDefaultTicked = await profilesPage.isProfileSwitcherItemTicked('Default');
                            expect(isDefaultTicked).toBe(true);
                            logger.info('Default profile is marked with a tick in the switcher menu');
                        });
                    });
                });
            });

            await allure.step('Switch the profile', async () => {
                await allure.step('Click Work in the menu', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Work profile becomes active; the switcher shows Work', async () => {
                            await profilesPage.selectProfileInSwitcher(profileName);
                            const isSwitched = await profilesPage.waitForSidebarProfileName(profileName);
                            expect(isSwitched).toBe(true);
                            logger.info('Work profile becomes active; the switcher shows Work');
                        });
                    });
                });
            });

            await allure.step('Check the switcher on other sections', async () => {
                await allure.step('Open Account and check the switcher', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The switcher with the active profile name is displayed at the bottom of the side menu', async () => {
                            await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html#account'));
                            expect(profilesPage.page.url()).toContain('#account');
                            const isWorkShown = await profilesPage.waitForSidebarProfileName(profileName);
                            expect(isWorkShown).toBe(true);
                            const isSwitcherVisible = await profilesPage.isProfileSidebarLinkVisible();
                            expect(isSwitcherVisible).toBe(true);
                            logger.info(`Switcher shows the active profile ${profileName} on the Account page`);
                        });
                    });
                });
            });

            await allure.step('Open Manage profiles from the switcher', async () => {
                await allure.step('Click the switcher and click Manage profiles', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Manage profiles page is opened', async () => {
                            await profilesPage.openFromSidebar();
                            const isProfilesTitleVisible = await profilesPage.isProfilesTitleVisible();
                            expect(isProfilesTitleVisible).toBe(true);
                            logger.info('Manage profiles page is opened');
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Settings: current profile vs General settings @allure.id:13566', async () => {
        logger.step('=== Starting test: Settings: current profile vs General settings [13566] ===');
        await allure.epic('Profiles');
        await allure.feature('Profiles page');
        await allure.label('tag', '>=2.12');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        const profileName = 'Work';
        const currentProfileBlockDescription = 'Apply to the current profile. If you change the profile, '
            + 'the settings may change, too';
        const dnsRowDescription = 'Allows to select a DNS server to resolve DNS requests, block ads and '
            + 'trackers, and encrypt DNS traffic when you\u2019re connected to VPN';
        const quickConnectRowDescription = 'Default VPN location when you switch to the profile or open '
            + 'the browser';
        const generalSectionDescription = 'Apply to all profiles. If you change the profile, the settings '
            + 'will stay the same';
        const webrtcDescription = 'Blocks WebRTC that can leak your real IP address even if you use a proxy or VPN';

        await runWithCleanup(async () => {
            await profilesPage.createProfile(profileName);
            const isCreated = await profilesPage.isProfileVisible(profileName);
            expect(isCreated).toBe(true);
            logger.info(`Profile "${profileName}" created (precondition)`);

            await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
            const isDefaultActive = await profilesPage.waitForSidebarProfileName('Default');
            expect(isDefaultActive).toBe(true);
            logger.info('Default profile is active (precondition)');

            await allure.step('Open the Settings page', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The Settings page is opened', async () => {
                        expect(profilesPage.page.url()).toContain('options.html');
                        const isSidebarVisible = await profilesPage.isProfileSidebarLinkVisible();
                        expect(isSidebarVisible).toBe(true);
                        logger.info('The Settings page is opened');
                    });
                });
            });

            await allure.step('Check the Current profile: Default block', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The Current profile: Default block is displayed', async () => {
                        const isDefaultShown = await profilesPage.isCurrentProfileShown('Default');
                        expect(isDefaultShown).toBe(true);
                        logger.info('The Current profile: Default block is displayed');
                    });
                    await allure.step(
                        'The description "Apply to the current profile. If you change the profile, the '
                        + 'settings may change, too" is displayed',
                        async () => {
                            const description = await profilesPage.getCurrentProfileDescription('Default');
                            expect(description).toContain(currentProfileBlockDescription);
                            logger.info('The Current profile block description is displayed');
                        },
                    );
                });
            });

            await allure.step('Check the profile settings rows', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'The Exclusions row with the description "VPN is on everywhere except for specific '
                        + 'websites" is displayed',
                        async () => {
                            const description = await profilesPage.getControlDescription('Exclusions');
                            expect(description).toContain('VPN is on everywhere except for specific websites');
                            logger.info('The Exclusions row with its description is displayed');
                        },
                    );
                    await allure.step(
                        'The DNS server row with the description "Allows to select a DNS server to resolve '
                        + 'DNS requests, block ads and trackers, and encrypt DNS traffic when you\'re connected '
                        + 'to VPN" and the current value Default is displayed',
                        async () => {
                            const description = await profilesPage.getControlDescription('DNS server');
                            expect(description?.replace(/\u00a0/g, ' ')).toContain(dnsRowDescription);
                            expect(description).toContain('Default');
                            logger.info('The DNS server row with the description and the value Default is displayed');
                        },
                    );
                    await allure.step(
                        'The Quick connect row with the description "Default VPN location when you switch '
                        + 'to the profile or open the browser" is displayed',
                        async () => {
                            const description = await profilesPage.getControlDescription('Quick connect');
                            expect(description?.replace(/\u00a0/g, ' ')).toContain(quickConnectRowDescription);
                            logger.info('The Quick connect row with its description is displayed');
                        },
                    );
                    await allure.step(
                        'The Block WebRTC toggle with the description "Blocks WebRTC that can leak your real '
                        + 'IP address even if you use a proxy or VPN" is displayed',
                        async () => {
                            const description = await profilesPage.getControlDescription('Block WebRTC');
                            expect(description).toContain(webrtcDescription);
                            const isWebRtcActive = await profilesPage.isSwitchActive('Block WebRTC');
                            expect(isWebRtcActive).toBe(false);
                            logger.info('The Block WebRTC toggle with its description is displayed');
                        },
                    );
                });
            });

            await allure.step('Check the General settings section', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'The section General settings with the description "Apply to all profiles. If you '
                        + 'change the profile, the settings will stay the same" is displayed',
                        async () => {
                            const isSectionVisible = await profilesPage.isGeneralSettingsSectionVisible();
                            expect(isSectionVisible).toBe(true);
                            const description = await profilesPage.getGeneralSectionDescription();
                            expect(description).toContain(generalSectionDescription);
                            logger.info('The General settings section with its description is displayed');
                        },
                    );
                    await allure.step(
                        'The section contains Theme, Language, Display AdGuard VPN in the browser context '
                        + 'menu, Help improve AdGuard VPN',
                        async () => {
                            const isThemeVisible = await profilesPage.isControlsRowVisible('Theme');
                            expect(isThemeVisible).toBe(true);
                            const isLanguageVisible = await profilesPage.isControlsRowVisible('Language');
                            expect(isLanguageVisible).toBe(true);
                            const isContextMenuVisible = await profilesPage
                                .isControlsRowVisible('Display AdGuard VPN in the browser context menu');
                            expect(isContextMenuVisible).toBe(true);
                            const isHelpVisible = await profilesPage.isControlsRowVisible('Help improve AdGuard VPN');
                            expect(isHelpVisible).toBe(true);
                            logger.info('The section contains Theme, Language, the context menu toggle and '
                                + 'Help improve AdGuard VPN');
                        },
                    );
                });
            });

            await allure.step('Switch to the Work profile via the side menu switcher', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Current profile: Work is displayed', async () => {
                        await profilesPage.openProfileSwitcherMenu();
                        await profilesPage.selectProfileInSwitcher(profileName);
                        const isWorkShown = await profilesPage.waitForCurrentProfileShown(profileName);
                        expect(isWorkShown).toBe(true);
                        logger.info('Current profile: Work is displayed');
                    });
                    await allure.step('The profile rows show the Work values', async () => {
                        const dnsDescription = await profilesPage.getControlDescription('DNS server');
                        expect(dnsDescription).toContain('Default');
                        const isWebRtcActive = await profilesPage.isSwitchActive('Block WebRTC');
                        expect(isWebRtcActive).toBe(false);
                        const exclusionsDescription = await profilesPage.getControlDescription('Exclusions');
                        expect(exclusionsDescription).toContain('VPN is on everywhere except for specific websites');
                        const quickConnectDescription = await profilesPage.getControlDescription('Quick connect');
                        expect(quickConnectDescription).toContain('Last used location');
                        logger.info('The profile rows show the Work values');
                    });
                });
            });

            await allure.step('Close and reopen the Settings page', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The Work profile is still shown as current', async () => {
                        await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
                        const isWorkShown = await profilesPage.waitForCurrentProfileShown(profileName);
                        expect(isWorkShown).toBe(true);
                        logger.info('The Work profile is still shown as current after reopening the Settings page');
                    });
                    await allure.step('The settings are preserved', async () => {
                        const dnsDescription = await profilesPage.getControlDescription('DNS server');
                        expect(dnsDescription).toContain('Default');
                        const isWebRtcActive = await profilesPage.isSwitchActive('Block WebRTC');
                        expect(isWebRtcActive).toBe(false);
                        logger.info('The settings are preserved after reopening the Settings page');
                    });
                });
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Quick connect screen @allure.id:13569', async () => {
        logger.step('=== Starting test: Quick connect screen [13569] ===');
        await allure.epic('Profiles');
        await allure.feature('Profiles page');
        await allure.label('tag', '>=2.12');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        const profileName = 'Work';
        const fastestLocationTitle = 'Fastest location';
        const lastUsedLocationTitle = 'Last used location';
        const fastestDescription = 'Automatically connect to the fastest location';
        const lastUsedDescription = 'Automatically connect to the last used location';
        const countryName = 'Germany';
        const cityName = 'Berlin';

        await runWithCleanup(async () => {
            await profilesPage.createProfile(profileName);
            const isCreated = await profilesPage.isProfileVisible(profileName);
            expect(isCreated).toBe(true);
            logger.info(`Profile "${profileName}" created (precondition)`);

            await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
            const isDefaultActive = await profilesPage.waitForSidebarProfileName('Default');
            expect(isDefaultActive).toBe(true);
            logger.info('Default profile is active (precondition)');

            await allure.step('Open the Quick connect screen', async () => {
                await allure.step('Open Settings and click Quick connect', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'The Quick connect screen with a back arrow, the title Quick connect, and a '
                            + 'search field is opened',
                            async () => {
                                await profilesPage.clickControlsRow('Quick connect');
                                await profilesPage.waitForQuickConnectScreen();
                                const isBackVisible = await profilesPage.isBackButtonVisible();
                                expect(isBackVisible).toBe(true);
                                const isTitleVisible = await profilesPage.isQuickConnectTitleVisible();
                                expect(isTitleVisible).toBe(true);
                                const isSearchVisible = await profilesPage.isQuickConnectSearchVisible();
                                expect(isSearchVisible).toBe(true);
                                logger.info('The Quick connect screen with a back arrow, the title '
                                    + 'Quick connect, and a search field is opened');
                            },
                        );
                    });
                });
            });

            await allure.step('Check the radio options', async () => {
                await allure.step('Check the options list', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'The options Fastest location (Automatically connect to the fastest location) '
                            + 'and Last used location (Automatically connect to the last used location) are '
                            + 'displayed',
                            async () => {
                                const isFastestVisible = await profilesPage
                                    .isQuickConnectStrategyVisible(fastestLocationTitle);
                                expect(isFastestVisible).toBe(true);
                                const isFastestDescriptionVisible = await profilesPage
                                    .isQuickConnectDescriptionVisible(fastestDescription);
                                expect(isFastestDescriptionVisible).toBe(true);
                                const isLastUsedVisible = await profilesPage
                                    .isQuickConnectStrategyVisible(lastUsedLocationTitle);
                                expect(isLastUsedVisible).toBe(true);
                                const isLastUsedDescriptionVisible = await profilesPage
                                    .isQuickConnectDescriptionVisible(lastUsedDescription);
                                expect(isLastUsedDescriptionVisible).toBe(true);
                                logger.info('The options Fastest location and Last used location with their '
                                    + 'descriptions are displayed');
                            },
                        );
                        await allure.step('The country list with cities is displayed', async () => {
                            const areLocationsLoaded = await profilesPage.waitForQuickConnectLocationsLoaded();
                            expect(areLocationsLoaded).toBe(true);
                            const locationCount = await profilesPage.getQuickConnectLocationCount();
                            expect(locationCount).toBeGreaterThan(0);
                            logger.info('The country list with cities is displayed');
                        });
                    });
                });
            });

            await allure.step('Select the quick connect strategies', async () => {
                await allure.step('Select Fastest location', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The radio Fastest location is selected', async () => {
                            await profilesPage.selectQuickConnectStrategy(fastestLocationTitle);
                            const isFastestSelected = await profilesPage
                                .waitForQuickConnectStrategySelected(fastestLocationTitle);
                            expect(isFastestSelected).toBe(true);
                            logger.info('The radio Fastest location is selected');
                        });
                        await allure.step(
                            'On the Settings page the Quick connect row shows Fastest location',
                            async () => {
                                await profilesPage.goBackFromQuickConnect();
                                const isRowUpdated = await profilesPage
                                    .waitForQuickConnectRowValue(fastestLocationTitle);
                                expect(isRowUpdated).toBe(true);
                                logger.info('On the Settings page the Quick connect row shows Fastest location');
                            },
                        );
                    });
                });
                await allure.step('Select Last used location', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The radio Last used location is selected', async () => {
                            await profilesPage.clickControlsRow('Quick connect');
                            await profilesPage.waitForQuickConnectScreen();
                            await profilesPage.selectQuickConnectStrategy(lastUsedLocationTitle);
                            const isLastUsedSelected = await profilesPage
                                .waitForQuickConnectStrategySelected(lastUsedLocationTitle);
                            expect(isLastUsedSelected).toBe(true);
                            logger.info('The radio Last used location is selected');
                        });
                        await allure.step(
                            'On the Settings page the Quick connect row shows Last used location',
                            async () => {
                                await profilesPage.goBackFromQuickConnect();
                                const isRowUpdated = await profilesPage
                                    .waitForQuickConnectRowValue(lastUsedLocationTitle);
                                expect(isRowUpdated).toBe(true);
                                logger.info('On the Settings page the Quick connect row shows Last used location');
                            },
                        );
                    });
                });
                await allure.step('Select Germany, Berlin', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The radio Germany, Berlin is selected', async () => {
                            await profilesPage.clickControlsRow('Quick connect');
                            await profilesPage.waitForQuickConnectScreen();
                            await profilesPage.selectQuickConnectLocation(countryName, cityName);
                            const isLocationSelected = await profilesPage
                                .waitForQuickConnectLocationSelected(countryName, cityName);
                            expect(isLocationSelected).toBe(true);
                            logger.info('The radio Germany, Berlin is selected');
                        });
                        await allure.step(
                            'On the Settings page the Quick connect row shows Germany, Berlin',
                            async () => {
                                await profilesPage.goBackFromQuickConnect();
                                const isRowUpdated = await profilesPage
                                    .waitForQuickConnectRowValue(`${countryName}, ${cityName}`);
                                expect(isRowUpdated).toBe(true);
                                logger.info('On the Settings page the Quick connect row shows Germany, Berlin');
                            },
                        );
                    });
                });
            });

            await allure.step('Check the profile hint', async () => {
                await allure.step(
                    'Switch to Default and open the Work profile settings \u2192 Quick connect',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step(
                                'The subtitle Applies to your Work profile is displayed (the profile is '
                                + 'not active)',
                                async () => {
                                    const isDefaultActiveNow = await profilesPage.waitForSidebarProfileName('Default');
                                    expect(isDefaultActiveNow).toBe(true);
                                    await profilesPage.goto();
                                    await profilesPage.openProfileDetail(profileName);
                                    await profilesPage.clickControlsRow('Quick connect');
                                    await profilesPage.waitForQuickConnectScreen();
                                    const isHintVisible = await profilesPage.isProfileHintVisible(profileName);
                                    expect(isHintVisible).toBe(true);
                                    logger.info('The subtitle Applies to your Work profile is displayed '
                                        + '(the profile is not active)');
                                },
                            );
                            await allure.step('Clicking the hint opens the Work profile page', async () => {
                                await profilesPage.clickProfileHint(profileName);
                                const isWorkDetailShown = await profilesPage.page
                                    .getByRole('button', { name: 'Go back', exact: true })
                                    .getByText(profileName, { exact: true })
                                    .isVisible()
                                    .catch(() => false);
                                expect(isWorkDetailShown).toBe(true);
                                expect(profilesPage.page.url()).toMatch(/#profiles\/.+/);
                                expect(profilesPage.page.url()).not.toContain('/location');
                                logger.info('Clicking the hint opens the Work profile page');
                            });
                        });
                    },
                );
                await allure.step('Open Quick connect for the active profile', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The subtitle is not displayed', async () => {
                            await profilesPage.goto(buildExtensionUrl(
                                session.extensionId,
                                'options.html#profiles/default/location',
                            ));
                            const isHintVisible = await profilesPage.isProfileHintVisible('Default');
                            expect(isHintVisible).toBe(false);
                            logger.info('The subtitle is not displayed');
                        });
                    });
                });
            });

            await allure.step('Check search and the empty state', async () => {
                await allure.step('Enter zzz in the search field', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The empty state Locations not found is displayed', async () => {
                            await profilesPage.fillQuickConnectSearch('zzz');
                            const isEmptyStateVisible = await profilesPage.isQuickConnectEmptyStateVisible();
                            expect(isEmptyStateVisible).toBe(true);
                            logger.info('The empty state Locations not found is displayed');
                        });
                    });
                });
                await allure.step('Clear the search field', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The list of options and countries is displayed', async () => {
                            await profilesPage.clearQuickConnectSearch();
                            const isFastestVisible = await profilesPage
                                .isQuickConnectStrategyVisible(fastestLocationTitle);
                            expect(isFastestVisible).toBe(true);
                            const areLocationsLoaded = await profilesPage.waitForQuickConnectLocationsLoaded();
                            expect(areLocationsLoaded).toBe(true);
                            logger.info('The list of options and countries is displayed');
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.goto(buildExtensionUrl(
                session.extensionId,
                'options.html#profiles/default/location',
            ));
            await profilesPage.selectQuickConnectStrategy(lastUsedLocationTitle);
            await profilesPage.goto();
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Functional language change test @allure.id:11541', async () => {
        logger.step('=== Starting test: Functional language change test [11541] ===');
        await allure.epic('Settings');
        await allure.feature('General settings');
        await allure.label('tag', '>=2.9');

        const profilesPage = new ProfilesPage(await session.context.newPage(), session.extensionId);
        await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));

        // All settings row titles are localized, so the rows are found once in
        // English and addressed by their index for the rest of the test.
        const languageRowIndex = await profilesPage.findControlsRowIndexByTitle('Language');
        const quickConnectRowIndex = await profilesPage.findControlsRowIndexByTitle('Quick connect');
        const helpUsImproveRowIndex = await profilesPage.findControlsRowIndexByTitle('Help improve AdGuard VPN');
        expect(languageRowIndex).toBeGreaterThanOrEqual(0);
        expect(quickConnectRowIndex).toBeGreaterThanOrEqual(0);
        expect(helpUsImproveRowIndex).toBeGreaterThanOrEqual(0);

        let popupPage: VpnPopupPage | null = null;

        // Step callbacks assign the popup, and TypeScript does not narrow a
        // reassigned variable across function boundaries, so it is read here.
        const closeOpenPopup = async (): Promise<void> => {
            const openPopup: VpnPopupPage | null = popupPage;
            if (openPopup) {
                await openPopup.close();
                popupPage = null;
            }
        };

        await runWithCleanup(async () => {
            await allure.step('Check that settings is default', async () => {
                await allure.step('Go Settings -> General', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Language options should be Browser default', async () => {
                            const storedLanguage = await profilesPage.getLanguageFromStorage();
                            expect(storedLanguage).toBe(LANGUAGE_AUTO);
                            const selectValue = await profilesPage
                                .getControlsRowSelectValueByIndex(languageRowIndex);
                            expect(selectValue).toBe('Browser default');
                            logger.info('Language options are Browser default');
                        });
                    });
                });
            });

            await allure.step('Select Germany, Berlin as the Quick connect location', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The Quick connect row shows Germany, Berlin', async () => {
                        await profilesPage.clickControlsRow('Quick connect');
                        await profilesPage.waitForQuickConnectScreen();
                        await profilesPage.selectQuickConnectLocation('Germany', 'Berlin');
                        const isLocationSelected = await profilesPage
                            .waitForQuickConnectLocationSelected('Germany', 'Berlin');
                        expect(isLocationSelected).toBe(true);
                        await profilesPage.goBackFromQuickConnect();
                        const isRowUpdated = await profilesPage.waitForQuickConnectRowValue('Germany, Berlin');
                        expect(isRowUpdated).toBe(true);
                        logger.info('The Quick connect row shows Germany, Berlin');
                    });
                });
            });

            await allure.step('Change language', async () => {
                await allure.step('Change language to German', async () => {
                    await profilesPage.selectLanguageByRowIndex(languageRowIndex, 'Deutsch');
                });

                await allure.step('Verify that UI and the popup language change to selected one', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Pass', async () => {
                            const storedLanguage = await profilesPage.waitForLanguageInStorage('de');
                            expect(storedLanguage).toBe('de');
                            const sidebarLabel = await profilesPage
                                .waitForSidebarSettingsLabel('Einstellungen');
                            expect(sidebarLabel).toBe('Einstellungen');
                            const languageRowTitle = await profilesPage
                                .waitForControlsRowTitleByIndex(languageRowIndex, 'Sprache');
                            expect(languageRowTitle).toBe('Sprache');

                            const germanPopup = await VpnPopupPage.create(session.context, session.extensionId);
                            popupPage = germanPopup;
                            await germanPopup.bringToFront();
                            await germanPopup.dismissRateModalIfVisible();
                            const mainButtonText = await germanPopup.getMainButtonText();
                            expect(mainButtonText).toBe(getVpnLanguage('de').connectLabel);
                            await germanPopup.close();
                            popupPage = null;
                            logger.info('The UI and the popup language changed to German');
                        });
                    });
                });
            });

            await allure.step('Verify that location on the popup language change to selected one', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Pass', async () => {
                        const quickConnectValue = await profilesPage
                            .waitForControlsRowCountryByIndex(quickConnectRowIndex, 'Deutschland');
                        const country = quickConnectValue.split(',')[0]?.trim() ?? '';
                        expect(country).toBe('Deutschland');
                        logger.info(`The Quick connect country changed to "${country}"`);
                    });
                });
            });

            await allure.step(
                'Close and reopen the browser to verify that language settings still save',
                async () => {
                    // A browser restart is replaced by a page reload: the language is
                    // persisted in chrome.storage.local, so a reload proves it is saved.
                    await profilesPage.page.reload();
                    await profilesPage.page.waitForLoadState('domcontentloaded');
                    await sleep(WAIT_MEDIUM_MS);

                    await allure.step('Expected Result', async () => {
                        await allure.step('Pass', async () => {
                            const storedLanguage = await profilesPage.getLanguageFromStorage();
                            expect(storedLanguage).toBe('de');
                            const selectValue = await profilesPage
                                .waitForControlsRowSelectValueByIndex(languageRowIndex, 'Deutsch');
                            expect(selectValue).toBe('Deutsch');

                            const reopenedPopup = await VpnPopupPage.create(session.context, session.extensionId);
                            popupPage = reopenedPopup;
                            await reopenedPopup.bringToFront();
                            await reopenedPopup.dismissRateModalIfVisible();
                            const mainButtonText = await reopenedPopup.getMainButtonText();
                            expect(mainButtonText).toBe(getVpnLanguage('de').connectLabel);
                            await reopenedPopup.close();
                            popupPage = null;
                            logger.info('The language is saved after the page reload');
                        });
                    });
                },
            );

            await allure.step('Open the popup and the setting in two different tabs', async () => {
                const settingsPopup = await VpnPopupPage.create(session.context, session.extensionId);
                popupPage = settingsPopup;
                await settingsPopup.bringToFront();
                await settingsPopup.dismissRateModalIfVisible();
                await profilesPage.bringToFront();

                await allure.step('Go Settings -> General', async () => {
                    await allure.step('Change language to different one', async () => {
                        await profilesPage.selectLanguageByRowIndex(languageRowIndex, 'Français');
                    });

                    await allure.step(
                        'Verify that UI and the popup language change to selected one synchronously',
                        async () => {
                            await allure.step('Expected Result', async () => {
                                await allure.step('Pass', async () => {
                                    const storedLanguage = await profilesPage.waitForLanguageInStorage('fr');
                                    expect(storedLanguage).toBe('fr');
                                    const deadline = Date.now() + WAIT_EXTRA_LONG_MS;
                                    let buttonText = await settingsPopup.getMainButtonText();
                                    while (buttonText !== getVpnLanguage('fr').connectLabel
                                        && Date.now() < deadline) {
                                        // eslint-disable-next-line no-await-in-loop
                                        await sleep(WAIT_MEDIUM_MS);
                                        // eslint-disable-next-line no-await-in-loop
                                        buttonText = await settingsPopup.getMainButtonText();
                                    }
                                    expect(buttonText).toBe(getVpnLanguage('fr').connectLabel);
                                    logger.info(`The popup main button text changed to "${buttonText}"`);
                                });
                            });
                        },
                    );
                });

                await settingsPopup.close();
                popupPage = null;
            });

            await allure.step('Check the language of all supported locales', async () => {
                // eslint-disable-next-line no-restricted-syntax
                for (const language of VPN_LANGUAGES) {
                    // eslint-disable-next-line no-await-in-loop
                    await allure.step(`Language ${language.code}`, async () => {
                        await profilesPage.selectLanguageByRowIndex(languageRowIndex, language.label);
                        const storedLanguage = await profilesPage.waitForLanguageInStorage(language.code);
                        expect(storedLanguage).toBe(language.code);
                        const sidebarLabel = await profilesPage
                            .waitForSidebarSettingsLabel(language.settingsTitle);
                        expect(sidebarLabel).toBe(language.settingsTitle);
                        const languageRowTitle = await profilesPage
                            .waitForControlsRowTitleByIndex(languageRowIndex, language.languageLabel);
                        expect(languageRowTitle).toBe(language.languageLabel);
                        const quickConnectValue = await profilesPage
                            .waitForControlsRowCountryByIndex(quickConnectRowIndex, language.germany);
                        const country = quickConnectValue.split(',')[0]?.trim() ?? '';
                        expect(country).toBe(language.germany);
                        logger.info(`Language ${language.code}: sidebar "${sidebarLabel}", `
                            + `language row "${languageRowTitle}", quick connect "${quickConnectValue}"`);
                    });
                }
            });

            await allure.step('Check location names', async () => {
                await allure.step('Go Settings -> General', async () => {
                    await allure.step('Change language to Spanish', async () => {
                        await profilesPage.selectLanguageByRowIndex(languageRowIndex, 'Español');
                        const storedLanguage = await profilesPage.waitForLanguageInStorage('es');
                        expect(storedLanguage).toBe('es');
                        logger.info('The interface language changed to Spanish');
                    });

                    await allure.step('Open the popup and click to locations', async () => {
                        const spanishPopup = await VpnPopupPage.create(session.context, session.extensionId);
                        popupPage = spanishPopup;
                        await spanishPopup.bringToFront();
                        await spanishPopup.dismissRateModalIfVisible();
                        await spanishPopup.openLocationsList();
                        const locationsPage = new VpnLocationsPage(spanishPopup.page, session.extensionId);

                        await allure.step('Verify that all locations translate to Spanish', async () => {
                            await allure.step('Expected Result', async () => {
                                await allure.step('Pass', async () => {
                                    await expect.poll(
                                        async () => {
                                            const titles = await locationsPage.getVisibleLocationTitles();

                                            return titles.some((title) => title.includes('Alemania'));
                                        },
                                        { timeout: WAIT_EXTRA_LONG_MS },
                                    ).toBe(true);
                                    const titles = await locationsPage.getVisibleLocationTitles();
                                    expect(titles.length).toBeGreaterThan(0);
                                    expect(titles.some((title) => title.includes('Alemania'))).toBe(true);
                                    expect(titles.every((title) => !title.includes('Germany'))).toBe(true);

                                    await locationsPage.fillLocationSearch('Alemania');
                                    await expect.poll(
                                        async () => {
                                            const searchTitles = await locationsPage.getVisibleLocationTitles();

                                            return searchTitles.length > 0 && searchTitles.every((title) => (
                                                title.toLowerCase().includes('alemania')
                                            ));
                                        },
                                        { timeout: WAIT_EXTRA_LONG_MS },
                                    ).toBe(true);
                                    const searchTitles = await locationsPage.getVisibleLocationTitles();
                                    expect(searchTitles.length).toBeGreaterThan(0);
                                    expect(searchTitles.every((title) => (
                                        title.toLowerCase().includes('alemania')
                                    ))).toBe(true);
                                    logger.info(`All ${searchTitles.length} locations are translated to Spanish`);
                                });
                            });
                        });

                        await spanishPopup.close();
                        popupPage = null;
                    });
                });
            });

            await allure.step('Check that long locations are trimmed', async () => {
                await allure.step('Go Settings -> General', async () => {
                    await allure.step('Change language to Turkish', async () => {
                        await profilesPage.selectLanguageByRowIndex(languageRowIndex, 'Türkçe');
                        const storedLanguage = await profilesPage.waitForLanguageInStorage('tr');
                        expect(storedLanguage).toBe('tr');
                        logger.info('The interface language changed to Turkish');
                    });

                    await allure.step('Open the popup and verify that location trimmed', async () => {
                        const turkishPopup = await VpnPopupPage.create(session.context, session.extensionId);
                        popupPage = turkishPopup;
                        await turkishPopup.bringToFront();
                        await turkishPopup.dismissRateModalIfVisible();
                        await turkishPopup.openLocationsList();
                        const locationsPage = new VpnLocationsPage(turkishPopup.page, session.extensionId);
                        await locationsPage.clearLocationSearch();

                        await allure.step('Expected Result', async () => {
                            await allure.step('Pass', async () => {
                                await expect.poll(
                                    async () => {
                                        const titles = await locationsPage.getVisibleLocationTitles();

                                        return titles.some((title) => title.includes('Almanya'));
                                    },
                                    { timeout: WAIT_EXTRA_LONG_MS },
                                ).toBe(true);
                                const clipping = await locationsPage.getLongestLocationTitleClipping();
                                expect(clipping.text.length).toBeGreaterThan(0);
                                expect(clipping.clipped).toBe(true);
                                expect(clipping.textOverflow).toBe('ellipsis');
                                expect(clipping.whiteSpace).toBe('nowrap');
                                expect(clipping.overflow).toBe('hidden');
                                logger.info(`The longest location title "${clipping.text}" is trimmed`);
                            });
                        });

                        await turkishPopup.close();
                        popupPage = null;
                    });
                });
            });

            await allure.step('Check the translation of the consent pages', async () => {
                await allure.step('Go Settings -> General', async () => {
                    await allure.step('Change language to Spanish', async () => {
                        await profilesPage.bringToFront();
                        await profilesPage.selectLanguageByRowIndex(languageRowIndex, 'Español');
                        const storedLanguage = await profilesPage.waitForLanguageInStorage('es');
                        expect(storedLanguage).toBe('es');
                        const sidebarLabel = await profilesPage
                            .waitForSidebarSettingsLabel('Configuración');
                        expect(sidebarLabel).toBe('Configuración');
                        logger.info('The interface language changed back to Spanish');
                    });

                    await allure.step('Click extensión in Ayuda a mejorar AdGuard VPN', async () => {
                        await profilesPage.openHelpUsImproveModal(helpUsImproveRowIndex);

                        await allure.step('Expected Result', async () => {
                            await allure.step('The modal window is opened', async () => {
                                const isModalVisible = await profilesPage.isHelpUsImproveModalVisible();
                                expect(isModalVisible).toBe(true);
                                logger.info('The modal window is opened');
                            });
                        });

                        await allure.step('Verify that all consents window in Spanish', async () => {
                            await allure.step('Expected Result', async () => {
                                await allure.step('Pass', async () => {
                                    const title = await profilesPage.getHelpUsImproveModalTitle();
                                    expect(title).toBe('Datos de uso de la extensión');
                                    const buttonText = await profilesPage.getHelpUsImproveModalButtonText();
                                    expect(buttonText).toBe('Entiendo');
                                    logger.info('All consent texts are translated to Spanish');
                                });
                            });
                        });

                        await profilesPage.closeHelpUsImproveModal();
                    });
                });
            });
        }, async () => {
            await closeOpenPopup();
            // A leftover language breaks every later test, so the language is
            // always reset to Browser default.
            const storedLanguage = await profilesPage.getLanguageFromStorage();
            if (storedLanguage !== LANGUAGE_AUTO) {
                await profilesPage.selectLanguageByRowIndex(languageRowIndex, 'English');
                await profilesPage.waitForLanguageInStorage(LANGUAGE_ENGLISH);
                // The option list is relabelled only after the React re-render,
                // so 'Browser default' is missing while the list is still localized.
                await profilesPage.waitForControlsRowTitleByIndex(languageRowIndex, 'Language');
                await profilesPage.selectLanguageByRowIndex(languageRowIndex, 'Browser default');
                const restoredLanguage = await profilesPage.waitForLanguageInStorage(LANGUAGE_AUTO);
                expect(restoredLanguage).toBe(LANGUAGE_AUTO);
                logger.info('Language settings restored to Browser default');
            }

            // The test pins the Quick connect location on the default profile,
            // so the strategy is reset the same way test 13569 does it.
            await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html'));
            await profilesPage.clickControlsRow('Quick connect');
            await profilesPage.waitForQuickConnectScreen();
            await profilesPage.selectQuickConnectStrategy('Last used location');
            const isStrategyRestored = await profilesPage
                .waitForQuickConnectStrategySelected('Last used location');
            expect(isStrategyRestored).toBe(true);
            await profilesPage.goBackFromQuickConnect();
            logger.info('Quick connect strategy restored to Last used location');
        }, async () => {
            await profilesPage.close();
        });
    });

    test('Good for streaming label @allure.id:10213', async () => {
        logger.step('=== Starting test: Good for streaming label [10213] ===');
        await allure.epic('Connection & Locations');
        await allure.label('tag', '>=2.8');

        // Steps 3-4 check one location of the table, step 5 checks the rest.
        const primaryLocation = STREAMING_LOCATIONS.find((location) => location.city === 'Berlin');
        if (!primaryLocation) {
            throw new Error('Berlin is missing from the streaming locations table');
        }
        const otherLocations = STREAMING_LOCATIONS.filter((location) => location !== primaryLocation);

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const locationsPage = new VpnLocationsPage(popupPage.page, session.extensionId);

        await runWithCleanup(async () => {
            await allure.step('Open the popup', async () => {
                await popupPage.bringToFront();
                await popupPage.dismissRateModalIfVisible();
                logger.info('The popup is opened');
            });

            await allure.step('Open location list', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The list is successfully open', async () => {
                        await popupPage.openLocationsList();
                        const isListOpen = await locationsPage.isLocationsListOpen();
                        expect(isListOpen).toBe(true);
                        logger.info('The list is successfully open');
                    });
                });
            });

            await allure.step(
                'Choose one of locations in list and click Good for streaming services link',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'Available streamings at this location popup is opened',
                            async () => {
                                await locationsPage.openStreamingModalForLocation(
                                    primaryLocation.country,
                                    primaryLocation.city,
                                );
                                const isModalVisible = await locationsPage.isStreamingModalVisible();
                                expect(isModalVisible).toBe(true);
                                logger.info('Available streamings at this location popup is opened');
                            },
                        );
                    });
                },
            );

            await allure.step(
                'Check that services in the table match with services in the popup',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The services are identical', async () => {
                            const modalTitle = await locationsPage.getStreamingModalTitle();
                            expect(modalTitle).toBe('Available streamings at this location');
                            const platforms = await locationsPage.getStreamingModalPlatforms();
                            expect(platforms).toEqual(primaryLocation.platforms);
                            logger.info(`${primaryLocation.country} - ${primaryLocation.city}: `
                                + `${platforms.join(', ')}`);
                        });
                    });
                },
            );

            // The next step opens the modal of every location again, so the modal
            // of the checked location is closed first.
            await locationsPage.closeStreamingModalByX();
            const isClosedAfterCheck = await locationsPage.waitForStreamingModalClosed();
            expect(isClosedAfterCheck).toBe(true);

            await allure.step('Check other locations from the table', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The services are identical', async () => {
                        // eslint-disable-next-line no-restricted-syntax
                        for (const location of otherLocations) {
                            // eslint-disable-next-line no-await-in-loop
                            await locationsPage.openStreamingModalForLocation(
                                location.country,
                                location.city,
                            );
                            // eslint-disable-next-line no-await-in-loop
                            const platforms = await locationsPage.getStreamingModalPlatforms();
                            expect(platforms).toEqual(location.platforms);
                            logger.info(`${location.country} - ${location.city}: ${platforms.join(', ')}`);
                            // eslint-disable-next-line no-await-in-loop
                            await locationsPage.closeStreamingModalByX();
                            // eslint-disable-next-line no-await-in-loop
                            const isModalClosed = await locationsPage.waitForStreamingModalClosed();
                            expect(isModalClosed).toBe(true);
                        }
                        logger.info(`All ${otherLocations.length} other locations show the table services`);
                    });
                });
            });

            await allure.step('Click the X', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The popup closed', async () => {
                        await locationsPage.openStreamingModalForLocation(
                            primaryLocation.country,
                            primaryLocation.city,
                        );
                        await locationsPage.closeStreamingModalByX();
                        const isModalClosed = await locationsPage.waitForStreamingModalClosed();
                        expect(isModalClosed).toBe(true);
                        logger.info('The popup closed');
                    });
                });
            });

            await allure.step('Reopen the popup and click Got it', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The popup closed', async () => {
                        await locationsPage.openStreamingModalForLocation(
                            primaryLocation.country,
                            primaryLocation.city,
                        );
                        await locationsPage.closeStreamingModalByGotIt();
                        const isModalClosed = await locationsPage.waitForStreamingModalClosed();
                        expect(isModalClosed).toBe(true);
                        logger.info('The popup closed');
                    });
                });
            });

            await allure.step(
                'Reopen the popup and click outside of the popup but in the main popup',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The popup closed', async () => {
                            await locationsPage.openStreamingModalForLocation(
                                primaryLocation.country,
                                primaryLocation.city,
                            );
                            await locationsPage.closeStreamingModalByOverlayClick();
                            const isModalClosed = await locationsPage.waitForStreamingModalClosed();
                            expect(isModalClosed).toBe(true);
                            logger.info('The popup closed');
                        });
                    });
                },
            );
        }, async () => {
            await popupPage.close();
        });
    });

    test('Profile snackbars @allure.id:13570', async () => {
        logger.step('=== Starting test: Profile snackbars [13570] ===');
        await allure.epic('Profiles');
        await allure.feature('Functional tests');
        await allure.label('tag', '>=2.12');

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();
        await profilesPage.deleteAllNonDefaultProfiles();

        const workProfile = 'Work';
        const homeProfile = 'Home';
        const renamedProfile = 'Family';

        await runWithCleanup(async () => {
            // Precondition of the case: an additional Work profile exists
            await profilesPage.createProfile(workProfile);
            expect(await profilesPage.isProfileVisible(workProfile)).toBe(true);

            await allure.step('Check the Profile created snackbar', async () => {
                await allure.step(
                    'Create a profile (Manage profiles → Create profile → Home → Create)',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step(
                                'The snackbar Profile created with the Open settings action is displayed',
                                async () => {
                                    await profilesPage.createProfile(homeProfile);
                                    const isNotificationShown = await profilesPage
                                        .waitForNotificationText('Profile created');
                                    expect(isNotificationShown).toBe(true);
                                    // The snackbar auto-dismisses in 5 s, hovering pauses the timer
                                    await profilesPage.hoverNotification();
                                    const actionText = await profilesPage.getNotificationActionText();
                                    expect(actionText).toBe('Open settings');
                                },
                            );
                        });
                    },
                );
                await allure.step('Click Open settings in the snackbar', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The Home profile settings page is opened', async () => {
                            await profilesPage.clickNotificationAction('Open settings');
                            const detailName = await profilesPage.getProfileDetailName();
                            expect(detailName).toBe(homeProfile);
                        });
                    });
                });
            });

            await allure.step('Check the Profile name updated snackbar', async () => {
                await allure.step('Rename the profile (Actions → Rename profile → Family → Save)', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'The snackbar Profile name updated with the Undo action is displayed',
                            async () => {
                                await profilesPage.openActiveProfileActions();
                                await profilesPage.clickRenameAction();
                                await profilesPage.replaceProfileName(renamedProfile);
                                await profilesPage.clickSaveInRenameModal();
                                const isNotificationShown = await profilesPage
                                    .waitForNotificationText('Profile name updated');
                                expect(isNotificationShown).toBe(true);
                                await profilesPage.hoverNotification();
                                const actionText = await profilesPage.getNotificationActionText();
                                expect(actionText).toBe('Undo');
                                expect(await profilesPage.isProfileVisible(renamedProfile)).toBe(true);
                            },
                        );
                    });
                });
                await allure.step('Click Undo', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile name is restored to Home', async () => {
                            await profilesPage.clickNotificationAction('Undo');
                            await profilesPage.waitForProfileVisible(homeProfile);
                            expect(await profilesPage.isProfileVisible(homeProfile)).toBe(true);
                            expect(await profilesPage.isProfileVisible(renamedProfile)).toBe(false);
                        });
                        await allure.step('The snackbar disappears', async () => {
                            await profilesPage.waitForNotificationToDisappear();
                            expect(await profilesPage.isNotificationVisible()).toBe(false);
                        });
                    });
                });
            });

            await allure.step('Check the Switched to snackbar', async () => {
                await allure.step('Switch to Home via the side menu switcher', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The snackbar Switched to Home is displayed', async () => {
                            await profilesPage.openProfileSwitcherMenu();
                            await profilesPage.selectProfileInSwitcher(homeProfile);
                            const isNotificationShown = await profilesPage
                                .waitForNotificationText(`Switched to ${homeProfile}`);
                            expect(isNotificationShown).toBe(true);
                            const notificationText = await profilesPage.getNotificationText();
                            expect(notificationText).toBe(`Switched to ${homeProfile}`);
                            await profilesPage.waitForActiveProfile(homeProfile);
                            expect(await profilesPage.isProfileActive(homeProfile)).toBe(true);
                        });
                    });
                });
            });

            await allure.step('Check the deletion snackbar', async () => {
                await allure.step('Delete the active profile (Actions → Delete profile → Delete)', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'The snackbar Profile deleted. Youre switched to Default is displayed',
                            async () => {
                                await profilesPage.deleteProfile(homeProfile);
                                const isNotificationShown = await profilesPage
                                    .waitForNotificationText('Profile deleted');
                                expect(isNotificationShown).toBe(true);
                                const notificationText = await profilesPage.getNotificationText();
                                expect(notificationText).toBe('Profile deleted. You’re switched to Default');
                            },
                        );
                        await allure.step('The active profile is Default', async () => {
                            await profilesPage.waitForActiveProfile('Default');
                            expect(await profilesPage.isProfileActive('Default')).toBe(true);
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await profilesPage.close();
    });

    test('Switching profile from everywhere to selective mode @allure.id:12519', async () => {
        logger.step('=== Starting test: Switching profile from everywhere to selective mode [12519] ===');
        await allure.epic('Profiles');
        await allure.feature('Functional tests');
        await allure.label('tag', '>=2.12');

        const generalProfileA = 'General A';
        const generalProfileB = 'General B';
        const selectiveProfileA = 'Selective A';
        const selectiveProfileB = 'Selective B';

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        await profilesPage.openFromSidebar();

        await profilesPage.deleteAllNonDefaultProfiles();

        const openProfileExclusions = async (profileName: string): Promise<ExclusionsPage> => {
            await profilesPage.bringToFront();
            await profilesPage.goto();
            await profilesPage.openProfileDetail(profileName);
            await profilesPage.clickControlsRow('Exclusions');
            const isExclusionsTitleVisible = await profilesPage.isExclusionsTitleVisible();
            expect(isExclusionsTitleVisible).toBe(true);
            logger.info(`Exclusions of the profile "${profileName}" are opened`);

            return new ExclusionsPage(profilesPage.page, session.extensionId);
        };

        const closeProfileExclusions = async (): Promise<void> => {
            // exclusions -> profile detail -> profiles list
            await profilesPage.goBackToList();
            await profilesPage.goBackToList();
        };

        const openSwitcherMenuIfClosed = async (): Promise<void> => {
            // openProfileSwitcherMenu() toggles the menu, so it must not be called when it is open
            const isMenuVisible = await profilesPage.isProfileSwitcherMenuVisible();
            if (!isMenuVisible) {
                await profilesPage.openProfileSwitcherMenu();
            }
        };

        const switchProfile = async (profileName: string): Promise<void> => {
            await profilesPage.bringToFront();
            await openSwitcherMenuIfClosed();
            await profilesPage.selectProfileInSwitcher(profileName);
            const isSwitched = await profilesPage.waitForSidebarProfileName(profileName);
            expect(isSwitched).toBe(true);
            logger.info(`Active profile is switched to "${profileName}"`);
        };

        const ensureVpnConnected = async (): Promise<void> => {
            // Reload the popup so that it reflects the newly active profile
            await popupPage.goto();
            await popupPage.bringToFront();
            await popupPage.waitForMainScreen();
            await popupPage.dismissRateModalIfVisible();
            const isDisconnectVisible = await popupPage.page
                .getByText(popupPage.disconnectButtonLocator, { exact: true })
                .isVisible()
                .catch(() => false);
            if (!isDisconnectVisible) {
                await popupPage.waitForConnectButton();
                await popupPage.connect();
            }
            await popupPage.waitForDisconnectButton();
            logger.step('VPN connected');
        };

        const checkTestPageVpnStatus = async (expectedStatus: VpnTestPageStatus): Promise<void> => {
            // A fresh page is opened for every check: a reused page may report
            // the status of the previous profile switch
            const testPage = new AdguardTestPage(await session.context.newPage());
            await runWithCleanup(async () => {
                await testPage.goto();
                await waitForVpnStatus(testPage, expectedStatus);
                const status = await testPage.getVpnStatus();
                logger.info(`Test page VPN status: "${status}", expected: "${expectedStatus}"`);
                expect(status).toBe(expectedStatus);
            }, async () => {
                await testPage.close();
            });
        };

        await runWithCleanup(async () => {
            await allure.step(
                'Precondition: 4 profiles, 2 in General mode and 2 in Selective mode',
                async () => {
                    await profilesPage.createProfile(generalProfileA);
                    await profilesPage.createProfile(generalProfileB);
                    await profilesPage.createProfile(selectiveProfileA);
                    await profilesPage.createProfile(selectiveProfileB);
                    logger.info('Profiles General A, General B, Selective A, Selective B are created');

                    const generalAExclusions = await openProfileExclusions(generalProfileA);
                    const isGeneralASelective = await generalAExclusions.isSelectiveMode();
                    expect(isGeneralASelective).toBe(false);
                    logger.info('General A is in General mode');
                    await closeProfileExclusions();

                    const generalBExclusions = await openProfileExclusions(generalProfileB);
                    const isGeneralBSelective = await generalBExclusions.isSelectiveMode();
                    expect(isGeneralBSelective).toBe(false);
                    logger.info('General B is in General mode');
                    await closeProfileExclusions();

                    const selectiveAExclusions = await openProfileExclusions(selectiveProfileA);
                    await selectiveAExclusions.switchToSelectiveMode();
                    const isSelectiveASelective = await selectiveAExclusions.isSelectiveMode();
                    expect(isSelectiveASelective).toBe(true);
                    logger.info('Selective A is in Selective mode');
                    await closeProfileExclusions();

                    const selectiveBExclusions = await openProfileExclusions(selectiveProfileB);
                    await selectiveBExclusions.switchToSelectiveMode();
                    const isSelectiveBSelective = await selectiveBExclusions.isSelectiveMode();
                    expect(isSelectiveBSelective).toBe(true);
                    logger.info('Selective B is in Selective mode');
                    await closeProfileExclusions();
                },
            );

            await allure.step('Check the main logic', async () => {
                await allure.step(
                    'Select the General-mode profile, connect VPN and open https://adguard.com/en/test.html',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('The test page loads through VPN', async () => {
                                await switchProfile(generalProfileA);
                                await ensureVpnConnected();
                                await checkTestPageVpnStatus(VpnTestPageStatus.Running);
                            });
                        });
                    },
                );

                await allure.step(
                    'Switch to a Selective-mode profile (popup or side menu switcher) '
                    + 'and refresh the test page',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step(
                                'The test page loads without VPN (VPN is off for the website)',
                                async () => {
                                    await switchProfile(selectiveProfileA);
                                    await checkTestPageVpnStatus(VpnTestPageStatus.NotRunning);
                                },
                            );
                        });
                    },
                );

                await allure.step(
                    'Switch to another General-mode profile and refresh the test page',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('The test page loads through VPN', async () => {
                                await switchProfile(generalProfileB);
                                await checkTestPageVpnStatus(VpnTestPageStatus.Running);
                            });
                        });
                    },
                );

                await allure.step(
                    'Switch to a Selective-mode profile and refresh the test page',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('The test page loads without VPN', async () => {
                                await switchProfile(selectiveProfileB);
                                await checkTestPageVpnStatus(VpnTestPageStatus.NotRunning);
                            });
                        });
                    },
                );

                await allure.step(
                    'Switch back to the profile from the first step and refresh the test page',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('The test page loads through VPN', async () => {
                                await switchProfile(generalProfileA);
                                await checkTestPageVpnStatus(VpnTestPageStatus.Running);
                            });
                        });
                    },
                );
            });

            await allure.step(
                'Check the logic when the test site is added to a Selective-mode profile',
                async () => {
                    await allure.step(
                        'Add https://adguard.com/en/test.html to the Selective-mode profile exclusions',
                        async () => {
                            await allure.step('Expected Result', async () => {
                                await allure.step('The website is added', async () => {
                                    const selectiveExclusions = await openProfileExclusions(selectiveProfileA);
                                    await selectiveExclusions.addWebsiteManually('https://adguard.com/en/test.html');
                                    await waitForExclusionPresent(selectiveExclusions, 'adguard.com');
                                    const domains = await selectiveExclusions.getExclusionDomains();
                                    logger.info(`Selective A exclusions: ${domains.join(', ')}`);
                                    expect(domains).toContain('adguard.com');
                                    await closeProfileExclusions();
                                });
                            });
                        },
                    );

                    await allure.step(
                        'Select the General-mode profile, connect VPN and open the test page',
                        async () => {
                            await allure.step('Expected Result', async () => {
                                await allure.step('The test page loads through VPN', async () => {
                                    await switchProfile(generalProfileA);
                                    await ensureVpnConnected();
                                    await checkTestPageVpnStatus(VpnTestPageStatus.Running);
                                });
                            });
                        },
                    );

                    await allure.step(
                        'Switch to the profile with the test page in Selective mode and refresh the test page',
                        async () => {
                            await allure.step('Expected Result', async () => {
                                await allure.step('The test page loads through VPN', async () => {
                                    await switchProfile(selectiveProfileA);
                                    await checkTestPageVpnStatus(VpnTestPageStatus.Running);
                                });
                            });
                        },
                    );

                    await allure.step(
                        'Switch to a Selective-mode profile without the site and refresh the test page',
                        async () => {
                            await allure.step('Expected Result', async () => {
                                await allure.step('The test page loads without VPN', async () => {
                                    await switchProfile(selectiveProfileB);
                                    await checkTestPageVpnStatus(VpnTestPageStatus.NotRunning);
                                });
                            });
                        },
                    );
                },
            );
        }, async () => {
            await popupPage.bringToFront();
            await popupPage.dismissRateModalIfVisible();
            const isDisconnectVisible = await popupPage.page
                .getByText(popupPage.disconnectButtonLocator, { exact: true })
                .isVisible()
                .catch(() => false);
            if (isDisconnectVisible) {
                await popupPage.disconnect();
            }
        }, async () => {
            await profilesPage.goto();
            await profilesPage.selectProfile('Default');
            await profilesPage.deleteAllNonDefaultProfiles();
        });

        await popupPage.close();
        await profilesPage.close();
    });

    test('Popup: active profile indicator @allure.id:13567', async () => {
        logger.step('=== Starting test: Popup: active profile indicator [13567] ===');
        await allure.epic('Profiles');
        await allure.feature('Popup');
        await allure.label('tag', '>=2.12');

        const profileName = 'Work';
        // The popup is 320 px wide, so the case example "Work with really looooooong
        // name" (32 chars) fits into the switcher without an ellipsis; a longer name
        // is needed for the name to be truncated.
        const longProfileName = 'Work with really loooooooooooooooooooooooooong name';

        const profilesPage = await ProfilesPage.create(session.context, session.extensionId);
        await profilesPage.deleteAllNonDefaultProfiles();

        let popupPage = await VpnPopupPage.create(session.context, session.extensionId);

        // Manage profiles reuses the already opened options tab: the extension sets
        // the #profiles anchor on it, so the URL is polled until the anchor is applied.
        const waitForManageProfilesPage = async (): Promise<boolean> => {
            const deadline = Date.now() + WAIT_EXTRA_LONG_MS;
            let isOpened = false;
            while (!isOpened && Date.now() < deadline) {
                const isProfilesUrl = profilesPage.page.url().includes('options.html#profiles');
                // eslint-disable-next-line no-await-in-loop
                const isTitleVisible = await profilesPage.isProfilesTitleVisible().catch(() => false);
                isOpened = isProfilesUrl && isTitleVisible;
                if (!isOpened) {
                    // eslint-disable-next-line no-await-in-loop
                    await sleep(WAIT_MEDIUM_MS);
                }
            }

            return isOpened;
        };

        await runWithCleanup(async () => {
            await profilesPage.createProfile(profileName);
            const isCreated = await profilesPage.isProfileVisible(profileName);
            expect(isCreated).toBe(true);
            logger.info(`Profile "${profileName}" created (precondition)`);

            await allure.step('Check the active profile in the popup', async () => {
                await allure.step('Open the popup', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'Under the status the active profile Default with an arrow is displayed',
                            async () => {
                                await popupPage.goto();
                                await popupPage.bringToFront();
                                await popupPage.waitForMainScreen();
                                await popupPage.dismissRateModalIfVisible();
                                const isDefaultShown = await popupPage.waitForPopupActiveProfileName('Default');
                                expect(isDefaultShown).toBe(true);
                                const isArrowVisible = await popupPage.isPopupProfileArrowVisible();
                                expect(isArrowVisible).toBe(true);
                                const isUnderStatus = await popupPage.isPopupProfileIndicatorUnderStatus();
                                expect(isUnderStatus).toBe(true);
                                logger.info('Default profile with an arrow is displayed under the status');
                            },
                        );
                    });
                });
            });

            await allure.step('Open the profile switcher menu', async () => {
                await allure.step('Click the profile name', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'The menu with the list of profiles (Default, Work) and Manage profiles is opened',
                            async () => {
                                await popupPage.openPopupProfileMenu();
                                const isMenuVisible = await popupPage.isPopupProfileMenuVisible();
                                expect(isMenuVisible).toBe(true);
                                const isDefaultVisible = await popupPage.isPopupProfileItemVisible('Default');
                                expect(isDefaultVisible).toBe(true);
                                const isWorkVisible = await popupPage.isPopupProfileItemVisible(profileName);
                                expect(isWorkVisible).toBe(true);
                                const isManageVisible = await popupPage.isPopupProfileItemVisible('Manage profiles');
                                expect(isManageVisible).toBe(true);
                                logger.info('The menu with Default, Work and Manage profiles is opened');
                            },
                        );
                        await allure.step('The active profile is marked with a tick', async () => {
                            const isDefaultTicked = await popupPage.isPopupProfileItemTicked('Default');
                            expect(isDefaultTicked).toBe(true);
                            logger.info('Default profile is marked with a tick in the popup menu');
                            const isWorkTicked = await popupPage.isPopupProfileItemTicked(profileName);
                            expect(isWorkTicked).toBe(false);
                            logger.info(`Profile "${profileName}" is not marked with a tick in the popup menu`);
                        });
                    });
                });
                await allure.step('Click outside the menu', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The menu is closed', async () => {
                            await popupPage.closePopupProfileMenuByOutsideClick();
                            const isMenuVisible = await popupPage.isPopupProfileMenuVisible();
                            expect(isMenuVisible).toBe(false);
                            logger.info('The menu is closed');
                        });
                    });
                });
            });

            await allure.step('Switch the profile from the popup', async () => {
                await allure.step('Click the profile name and select Work', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'The Work profile becomes active; the popup shows Work as the active profile',
                            async () => {
                                await popupPage.openPopupProfileMenu();
                                await popupPage.selectProfileInPopupMenu(profileName);
                                const isSwitched = await popupPage.waitForPopupActiveProfileName(profileName);
                                expect(isSwitched).toBe(true);
                                logger.info('Work profile becomes active; the popup shows Work');
                            },
                        );
                    });
                });
            });

            await allure.step('Open Manage profiles from the popup', async () => {
                await allure.step('Click the profile name and click Manage profiles', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'The Manage profiles page is opened in the browser; the popup is closed',
                            async () => {
                                // Navigate the options tab away from the profiles page first:
                                // the extension reuses the already opened tab instead of
                                // opening a new one, so the #profiles anchor proves the handler ran
                                await profilesPage.goto(buildExtensionUrl(session.extensionId, 'options.html#account'));
                                await popupPage.bringToFront();
                                await popupPage.openPopupProfileMenu();
                                if (isFirefoxTarget()) {
                                    await popupPage.clickManageProfilesInPopup();
                                    // The product-level result is asserted first
                                    const isProfilesPageOpened = await waitForManageProfilesPage();
                                    expect(isProfilesPageOpened).toBe(true);
                                    // Firefox opens the popup as a regular tab and does not let the
                                    // script close it ("Scripts may close only the windows that were
                                    // opened by them"), so the popup close is not checked there: the
                                    // tab is closed by the test when the extension cannot do it.
                                    const closeDeadline = Date.now() + WAIT_LONG_MS;
                                    while (!popupPage.page.isClosed() && Date.now() < closeDeadline) {
                                        // eslint-disable-next-line no-await-in-loop
                                        await sleep(WAIT_MEDIUM_MS);
                                    }
                                    if (!popupPage.page.isClosed()) {
                                        logger.warn('The popup tab was not closed by window.close(), closing it from the test');
                                        await popupPage.close();
                                    }
                                } else {
                                    const closedPromise = popupPage.page
                                        .waitForEvent('close', { timeout: WAIT_EXTENSION_LOAD_MS })
                                        .then(() => true)
                                        .catch(() => false);
                                    await popupPage.clickManageProfilesInPopup();
                                    const isPopupClosed = await closedPromise;
                                    expect(isPopupClosed).toBe(true);
                                    const isProfilesPageOpened = await waitForManageProfilesPage();
                                    expect(isProfilesPageOpened).toBe(true);
                                }
                                logger.info('Manage profiles page is opened; the popup is closed');
                            },
                        );
                    });
                });
            });

            await allure.step('Check long profile names', async () => {
                await allure.step(
                    `Rename the Work profile: Actions - Rename profile - ${longProfileName}`,
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('The profile successfully renamed', async () => {
                                await profilesPage.goto();
                                await profilesPage.openProfileDetail(profileName);
                                await profilesPage.openActiveProfileActions();
                                await profilesPage.clickRenameAction();
                                await profilesPage.replaceProfileName(longProfileName);
                                await profilesPage.clickSaveInRenameModal();
                                const isRenamed = await profilesPage.isProfileVisible(longProfileName);
                                expect(isRenamed).toBe(true);
                                logger.info(`Profile renamed to "${longProfileName}"`);
                            });
                        });
                    },
                );
                await allure.step('Open the popup', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The profile name is truncated with an ellipsis', async () => {
                            popupPage = await VpnPopupPage.create(session.context, session.extensionId);
                            await popupPage.bringToFront();
                            await popupPage.waitForMainScreen();
                            await popupPage.dismissRateModalIfVisible();
                            const isLongNameShown = await popupPage.waitForPopupActiveProfileName(longProfileName);
                            expect(isLongNameShown).toBe(true);
                            const metrics = await popupPage.getPopupProfileNameMetrics();
                            logger.info(`Popup profile name metrics: ${JSON.stringify(metrics)}`);
                            expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
                            expect(metrics.textOverflow).toBe('ellipsis');
                            const shownName = await popupPage.getPopupActiveProfileName();
                            expect(shownName).toBe(longProfileName);
                            logger.info('The long profile name is truncated with an ellipsis');
                        });
                    });
                });
            });
        }, async () => {
            await profilesPage.goto();
            await profilesPage.selectProfile('Default');
            logger.info('Cleanup: the active profile is switched back to Default');
        }, async () => {
            await profilesPage.deleteAllNonDefaultProfiles();
        }, async () => {
            if (!popupPage.page.isClosed()) {
                await popupPage.close();
            }
        });

        await profilesPage.close();
    });
};
