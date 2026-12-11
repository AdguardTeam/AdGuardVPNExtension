import fs from 'node:fs';
import path from 'node:path';

import * as allure from 'allure-js-commons';
import { expect, test } from 'vitest';

import {
    cleanupExclusionsBothModes,
    cleanupExclusionsBothModesFromSelective,
    cleanupJustDisconnect,
    resetExclusionsState,
} from '../../helpers/exclusions-cleanup';
import { getDomainsFromZip, readZipEntries } from '../../helpers/zip';
import { waitForVpnStatus } from '../../helpers/vpn-wait';
import { AdguardTestPage, VpnTestPageStatus } from '../../pages/adguard-test-page';
import { ExclusionsPage } from '../../pages/exclusions-page';
import { VpnPopupPage } from '../../pages/vpn-popup-page';
import { runWithCleanup } from '../../helpers/run-with-cleanup';
import { session } from '../../suite-session';
import { isFirefoxTarget } from '../../targets';
import { logger } from '../../utils/logger';
import { getAttachmentPath, getDownloadDir } from '../../utils/test-utils';

/**
 * Registers the exclusions import and export tests.
 */
export const defineExclusionsImportExportTests = (): void => {
    test('Import .txt to Selective mode @allure.id:4681', async () => {
        logger.step('=== Starting test: Import .txt to Selective mode [4681] ===');
        await allure.epic('Exclusion');
        await allure.feature('Selective mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await runWithCleanup(async () => {
            const importFilePath = getAttachmentPath('example.txt');
            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
            await exclusionsPage.switchToSelectiveMode();
            let domainsBeforeImport: string[] = [];
            let domainsAfterFirstImport: string[] = [];

            await allure.step('Click Actions > Import exclusions and select example.txt file', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'How to use this list of exclusions? dialog is displayed.\n\nI want VPN to be on for these websites is selected by default.',
                        async () => {
                            domainsBeforeImport = await exclusionsPage.getExclusionDomains();
                            await exclusionsPage.importFromFile(importFilePath);
                            const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                            expect(isDialogVisible).toBe(true);
                            logger.info('Import dialog is visible after selecting example.txt (selective mode)');
                        },
                    );
                });
            });

            await allure.step('Click Import', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('7 websites were added to the list.', async () => {
                        await exclusionsPage.clickImportForVpnOn();
                        await exclusionsPage.clickImportButton();
                        domainsAfterFirstImport = await exclusionsPage.getExclusionDomains();
                        const addedCount = domainsAfterFirstImport.length - domainsBeforeImport.length;
                        expect(addedCount).toBe(7);
                        logger.info(`Exclusions added: ${addedCount}, total after import: ${domainsAfterFirstImport.length}`);
                    });
                });
            });

            await allure.step(
                'Uncheck VK and delete Yandex website\n______\nRepeat steps 1-2',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'No duplicates were created.\nVK is now checked and Yandex returned to the list and is also checked.',
                            async () => {
                                const vkIndex = domainsAfterFirstImport.findIndex(
                                    (d) => d === 'VK' || d === 'vk.com',
                                );
                                expect(vkIndex).toBeGreaterThanOrEqual(0);
                                await exclusionsPage.toggleExclusionByIndex(vkIndex);
                                logger.info(`VK unchecked at index ${vkIndex}`);

                                const yandexEntry = domainsAfterFirstImport.find(
                                    (d) => d === 'Yandex' || d === 'ya.ru',
                                );
                                expect(yandexEntry).toBeTruthy();
                                await exclusionsPage.deleteExclusionByName(yandexEntry!);
                                logger.info(`${yandexEntry} deleted from exclusions`);

                                await exclusionsPage.importFromFile(importFilePath);
                                await exclusionsPage.clickImportForVpnOn();
                                await exclusionsPage.clickImportButton();
                                logger.info('Re-imported example.txt');

                                const domainsAfterReImport = await exclusionsPage.getExclusionDomains();
                                logger.info(`Exclusions after re-import: ${domainsAfterReImport.join(', ')}`);
                                expect(domainsAfterReImport.length).toBe(domainsAfterFirstImport.length);

                                const vkName = domainsAfterFirstImport[vkIndex]!;
                                const isVkPresent = domainsAfterReImport.includes(vkName);
                                expect(isVkPresent).toBe(true);
                                logger.info(`VK (${vkName}) is present in list after re-import`);

                                await exclusionsPage.clickExclusionGroupByName(vkName);
                                const vkInternalName = vkName === 'VK' ? 'vk.com' : vkName;
                                const isVkEnabled = await exclusionsPage.isSubdomainEntryEnabled(vkInternalName);
                                expect(isVkEnabled).toBe(true);
                                logger.info(`VK (${vkInternalName}) is now checked: ${isVkEnabled}`);
                                await exclusionsPage.goBackFromGroup();

                                const isYandexPresent = domainsAfterReImport.some(
                                    (d) => d === 'Yandex' || d === 'ya.ru',
                                );
                                expect(isYandexPresent).toBe(true);
                                logger.info(`${yandexEntry} returned to the list`);

                                await exclusionsPage.removeAllWebsitesIfAny();
                                await exclusionsPage.switchToRegularMode();
                                await exclusionsPage.close();
                            },
                        );
                    });
                },
            );
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Delete manually added exclusion @allure.id:4659', async () => {
        logger.step('=== Starting test: Delete manually added exclusion [4659] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);

        await popupPage.bringToFront();
        await popupPage.waitForConnectButton();
        await popupPage.connect();
        await popupPage.waitForDisconnectButton();
        logger.step('VPN connected');
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            await exclusionsPage.addWebsiteManually('adguard.com');
            logger.step('Added adguard.com to Regular mode exclusions');

            await allure.step('Delete 2ip.ru exclusion by clicking on trash can icon', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The domain should be deleted\n\nUndo message is shown', async () => {
                        await exclusionsPage.removeAllWebsites();
                        const isEmpty = await exclusionsPage.isExclusionsListEmpty();
                        expect(isEmpty).toBe(true);
                        await exclusionsPage.waitForUndoVisible();
                    });
                });
            });

            await allure.step('Click Undo button', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('2ip.ru exclusion appeared again on the list', async () => {
                        await exclusionsPage.clickUndo();
                        const isEmpty = await exclusionsPage.isExclusionsListEmpty();
                        logger.info(`List empty after Undo: ${isEmpty}`);
                        expect(isEmpty).toBe(false);
                    });
                });
            });

            await allure.step('Delete it again by clicking on trash can icon', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The domain should be deleted\n\nUndo message is shown', async () => {
                        await exclusionsPage.removeAllWebsites();
                        const isEmpty = await exclusionsPage.isExclusionsListEmpty();
                        expect(isEmpty).toBe(true);
                        await exclusionsPage.waitForUndoVisible();
                    });
                });
            });

            await allure.step('Open 2ip.ru in a browsers private window', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Your location should be changed\n\nThe ninja face icon on the toolbar should have black color', async () => {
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
            await cleanupJustDisconnect(exclusionsPage, popupPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Import .txt to General mode @allure.id:4680', async () => {
        logger.step('=== Starting test: Import .txt to General mode [4680] ===');
        await allure.epic('Exclusion');
        await allure.feature('Regular mode');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await runWithCleanup(async () => {
            const importFilePath = getAttachmentPath('example.txt');
            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
            let domainsBeforeImport: string[] = [];
            let domainsAfterFirstImport: string[] = [];

            await allure.step('Click Actions > Import exclusions and select example.txt file', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'How to use this list of exclusions? dialog is displayed.\n\nI want VPN to be off for these websites is selected by default.',
                        async () => {
                            await exclusionsPage.importFromFile(importFilePath);
                            const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                            expect(isDialogVisible).toBe(true);
                            logger.info('Import dialog is visible after selecting example.txt');
                        },
                    );
                });
            });

            await allure.step('Click Cancel', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Dialog was closed.\n\nExclusions werent added to the list.',
                        async () => {
                            await exclusionsPage.clickImportDialogCancel();
                            const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                            expect(isDialogVisible).toBe(false);
                            await exclusionsPage.waitForUndoHidden();
                            logger.info('Dialog closed via Cancel, no exclusions added');
                        },
                    );
                });
            });

            await allure.step('Click Actions > Import exclusions and select example.txt file', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'How to use this list of exclusions? dialog is displayed.\nI want VPN to be off for these websites is selected by default.',
                        async () => {
                            await exclusionsPage.importFromFile(importFilePath);
                            const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                            expect(isDialogVisible).toBe(true);
                            logger.info('Import dialog is visible again');
                        },
                    );
                });
            });

            await allure.step('Click X on the dialog.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Dialog was closed.\n\nExclusions werent added to the list.',
                        async () => {
                            await exclusionsPage.clickImportDialogClose();
                            const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                            expect(isDialogVisible).toBe(false);
                            await exclusionsPage.waitForUndoHidden();
                            logger.info('Dialog closed via X, no exclusions added');
                        },
                    );
                });
            });

            await allure.step('Click Actions > Import exclusions and select example.txt file > Import', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('7 websites were added to the list.', async () => {
                        domainsBeforeImport = await exclusionsPage.getExclusionDomains();
                        await exclusionsPage.importFromFile(importFilePath);
                        await exclusionsPage.clickImportForVpnOff();
                        await exclusionsPage.clickImportButton();
                        domainsAfterFirstImport = await exclusionsPage.getExclusionDomains();
                        const addedCount = domainsAfterFirstImport.length - domainsBeforeImport.length;
                        expect(addedCount).toBe(7);
                        logger.info(`Exclusions added: ${addedCount}, total after import: ${domainsAfterFirstImport.length}`);
                    });
                    await allure.step('Attachment [9608]', async () => {});
                });
            });

            await allure.step(
                'Uncheck VK and delete example.com website And import example.txt again',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'No duplicates were created.\nVK is now checked and Yandex returned to the list and is also checked.',
                            async () => {
                                const vkIndex = domainsAfterFirstImport.findIndex(
                                    (d) => d === 'VK' || d === 'vk.com',
                                );
                                expect(vkIndex).toBeGreaterThanOrEqual(0);
                                await exclusionsPage.toggleExclusionByIndex(vkIndex);
                                logger.info(`VK unchecked at index ${vkIndex}`);

                                const yandexEntry = domainsAfterFirstImport.find(
                                    (d) => d === 'Yandex' || d === 'ya.ru',
                                );
                                expect(yandexEntry).toBeTruthy();
                                await exclusionsPage.deleteExclusionByName(yandexEntry!);
                                logger.info(`${yandexEntry} deleted from exclusions`);

                                await exclusionsPage.importFromFile(importFilePath);
                                await exclusionsPage.clickImportForVpnOff();
                                await exclusionsPage.clickImportButton();
                                logger.info('Re-imported example.txt');

                                const domainsAfterReImport = await exclusionsPage.getExclusionDomains();
                                logger.info(`Exclusions after re-import: ${domainsAfterReImport.join(', ')}`);
                                expect(domainsAfterReImport.length).toBe(domainsAfterFirstImport.length);

                                const vkName = domainsAfterFirstImport[vkIndex]!;
                                const isVkPresent = domainsAfterReImport.includes(vkName);
                                expect(isVkPresent).toBe(true);
                                logger.info(`VK (${vkName}) is present in list after re-import`);

                                await exclusionsPage.clickExclusionGroupByName(vkName);
                                const vkInternalName = vkName === 'VK' ? 'vk.com' : vkName;
                                const isVkEnabled = await exclusionsPage.isSubdomainEntryEnabled(vkInternalName);
                                expect(isVkEnabled).toBe(true);
                                logger.info(`VK (${vkInternalName}) is now checked: ${isVkEnabled}`);
                                await exclusionsPage.goBackFromGroup();

                                const isYandexPresent = domainsAfterReImport.some(
                                    (d) => d === 'Yandex' || d === 'ya.ru',
                                );
                                expect(isYandexPresent).toBe(true);
                                logger.info(`${yandexEntry} returned to the list`);

                                await exclusionsPage.removeAllWebsitesIfAny();
                                await exclusionsPage.close();
                            },
                        );
                    });
                },
            );
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Importing an empty .txt file @allure.id:4677', async () => {
        logger.step('=== Starting test: Importing an empty .txt file [4677] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await runWithCleanup(async () => {
            const emptyFilePath = getAttachmentPath('empty.txt');
            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

            await allure.step('Create an empty .txt file', async () => {
                logger.info(`Using empty file: ${emptyFilePath}`);
            });

            await allure.step('Open the pop-up -- hamburger button -- settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adguard options window is opened', async () => {
                        logger.info('Exclusions page opened');
                    });
                });
            });

            await allure.step('Click Import', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A window for choosing a file is opened', async () => {
                        await exclusionsPage.importFromFile(emptyFilePath);
                        const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                        expect(isDialogVisible).toBe(true);
                        logger.info('File chooser opened and empty file selected, import dialog appeared');
                    });
                });
            });

            await allure.step('Choose the empty file and click Open', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('0 exclusions were added notification is expected to appear', async () => {
                        await exclusionsPage.clickImportForVpnOff();
                        await exclusionsPage.clickImportButton();
                        const notificationText = await exclusionsPage.getNotificationText();
                        expect(notificationText).toBeTruthy();
                        expect(notificationText).toContain('0');
                        logger.info(`Notification shown: ${notificationText}`);
                        await exclusionsPage.close();
                    });
                });
            });
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Import empty .zip file @allure.id:10341', async () => {
        logger.step('=== Starting test: Import empty .zip file [10341] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');

        await runWithCleanup(async () => {
            const emptyZipPath = getAttachmentPath('empty.zip');
            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

            await allure.step('Open the pop-up -> Settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adguard options window is opened', async () => {
                        logger.info('Exclusions page opened');
                    });
                });
            });

            await allure.step('Click Import', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A window for choosing a file is opened', async () => {
                        await exclusionsPage.importFromFile(emptyZipPath);
                        logger.info('File chooser opened and empty.zip selected');
                    });
                });
            });

            await allure.step('Choose empty .zip', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Warning snackbar is appeared', async () => {
                        const zipFileName = path.basename(emptyZipPath);
                        const notificationText = await exclusionsPage.getNotificationText();
                        expect(notificationText).toBeTruthy();
                        expect(notificationText).toContain(zipFileName);
                        expect(notificationText).toContain('general.txt');
                        logger.info(`Notification shown: ${notificationText}`);
                        await exclusionsPage.close();
                    });
                });
            });
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Actions: Import exclusions @allure.id:4642', async () => {
        logger.step('=== Starting test: Actions: Import exclusions [4642] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await runWithCleanup(async () => {
            const importFilePath = getAttachmentPath('example.txt');
            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

            await allure.step('Click Import exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A window for choosing files should appear', async () => {
                        logger.step('Triggering import file chooser via Actions menu');
                        await exclusionsPage.importFromFile(importFilePath);
                        logger.info('File chooser appeared and file was selected');
                    });
                });
            });

            await allure.step('Choose any .zip or .txt file with exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'How to use this list of exclusions? dialog window is displayed.',
                        async () => {
                            const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                            expect(isDialogVisible).toBe(true);
                            logger.info('Import dialog is visible');
                        },
                    );
                });
            });

            await allure.step('Click Cancel', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Dialog window is no longer displayed.\nExclusions were not added.',
                        async () => {
                            await exclusionsPage.clickImportDialogCancel();
                            const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                            expect(isDialogVisible).toBe(false);
                            await exclusionsPage.waitForUndoHidden();
                            logger.info('Dialog closed via Cancel, no exclusions added');
                        },
                    );
                });
            });

            await allure.step(
                'Open How to use this list of exclusions? dialog window and close it by pressing X',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'Dialog window is no longer displayed.\nExclusions were not added.',
                            async () => {
                                await exclusionsPage.importFromFile(importFilePath);
                                const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                                expect(isDialogVisible).toBe(true);
                                await exclusionsPage.clickImportDialogClose();
                                const isDialogClosed = await exclusionsPage.isImportDialogVisible();
                                expect(isDialogClosed).toBe(false);
                                await exclusionsPage.waitForUndoHidden();
                                logger.info('Dialog closed via X button, no exclusions added');
                            },
                        );
                    });
                },
            );

            await allure.step(
                'Open How to use this list of exclusions? dialog window.\nChoose I want VPN to be on for these websites',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Exclusions are added to the VPN is on selectively list.', async () => {
                            await exclusionsPage.importFromFile(importFilePath);
                            await exclusionsPage.clickImportForVpnOn();
                            await exclusionsPage.clickImportButton();
                            await exclusionsPage.waitForUndoVisible();
                            logger.info('Exclusions added to selective list, Undo button visible');
                        });
                    });
                },
            );

            await allure.step(
                'Click Undo at the bottom of the screen right after you add the exclusions.',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'Recently added exclusions are removed from the VPN is on selectively list.',
                            async () => {
                                await exclusionsPage.clickUndo();
                                await exclusionsPage.waitForUndoHidden();
                                logger.info('Exclusions removed from selective list via Undo');
                            },
                        );
                    });
                },
            );

            await allure.step(
                'Open How to use this list of exclusions? dialog window.\nChoose I want VPN to be off for these websites',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Exclusions are added to the VPN is on everywhere list.', async () => {
                            await exclusionsPage.importFromFile(importFilePath);
                            await exclusionsPage.clickImportForVpnOff();
                            await exclusionsPage.clickImportButton();
                            await exclusionsPage.waitForUndoVisible();
                            logger.info('Exclusions added to regular list, Undo button visible');
                        });
                    });
                },
            );

            await allure.step(
                'Click Undo at the bottom of the screen right after you add the exclusions.',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'Recently added exclusions are removed from the VPN is on everywhere list.',
                            async () => {
                                await exclusionsPage.clickUndo();
                                await exclusionsPage.waitForUndoHidden();
                                logger.info('Exclusions removed from regular list via Undo');
                                await exclusionsPage.close();
                            },
                        );
                    });
                },
            );
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Actions: Remove all @allure.id:4641', async () => {
        logger.step('=== Starting test: Actions: Remove all [4641] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const importFilePath = getAttachmentPath('example.txt');
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            // Precondition: import exclusions to regular mode
            await exclusionsPage.importFromFile(importFilePath);
            await exclusionsPage.clickImportForVpnOff();
            await exclusionsPage.clickImportButton();
            logger.info('Exclusions imported to regular list as precondition');
            await exclusionsPage.closeUndoSnack();
            logger.info('Import Undo snack dismissed');

            await allure.step('Click Actions and choose Remove all', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A dialog windows is expected to appear', async () => {
                        await exclusionsPage.openRemoveAllDialog();
                        const isDialogVisible = await exclusionsPage.isRemoveAllDialogVisible();
                        expect(isDialogVisible).toBe(true);
                        logger.info('Remove all dialog is visible');
                    });
                });
            });

            await allure.step('Click Cancel', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A dialog window should close.\nThe exclusions are not removed', async () => {
                        await exclusionsPage.clickRemoveAllDialogCancel();
                        const isDialogVisible = await exclusionsPage.isRemoveAllDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        await exclusionsPage.waitForUndoHidden();
                        logger.info('Dialog closed via Cancel, exclusions remain');
                    });
                });
            });

            await allure.step('Сlick Remove all again but now close the window by pressing X', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A dialog window should close.\nThe exclusions are not removed.', async () => {
                        await exclusionsPage.openRemoveAllDialog();
                        await exclusionsPage.clickRemoveAllDialogClose();
                        const isDialogVisible = await exclusionsPage.isRemoveAllDialogVisible();
                        expect(isDialogVisible).toBe(false);
                        await exclusionsPage.waitForUndoHidden();
                        logger.info('Dialog closed via X button, exclusions remain');
                    });
                });
            });

            await allure.step('Сlick Remove all > Remove', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'A dialog windows should close\n\nAll exclusions of this mode should be deleted',
                        async () => {
                            await exclusionsPage.removeAllWebsites();
                            await exclusionsPage.waitForUndoVisible();
                            logger.info('All exclusions removed, Undo button visible');
                        },
                    );
                });
            });

            await allure.step(
                'Click Undo at the bottom of the screen right after you add the exclusions.',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Recently removed exclusions are displayed again in the list.', async () => {
                            await exclusionsPage.clickUndo();
                            await exclusionsPage.waitForUndoHidden();
                            logger.info('Exclusions restored via Undo');
                        });
                    });
                },
            );

            await allure.step('Switch to VPN is on selectively mode and repeat steps from 1 to 5', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Expected results are the same.', async () => {
                        await exclusionsPage.switchToSelectiveMode();
                        await exclusionsPage.importFromFile(importFilePath);
                        await exclusionsPage.clickImportForVpnOn();
                        await exclusionsPage.clickImportButton();
                        logger.info('Exclusions imported to selective list');

                        await exclusionsPage.openRemoveAllDialog();
                        await exclusionsPage.clickRemoveAllDialogCancel();
                        logger.info('Selective mode: Cancel closes dialog');

                        await exclusionsPage.openRemoveAllDialog();
                        await exclusionsPage.clickRemoveAllDialogClose();
                        logger.info('Selective mode: X closes dialog');

                        await exclusionsPage.removeAllWebsites();
                        await exclusionsPage.waitForUndoVisible();
                        logger.info('Selective mode: all exclusions removed');

                        await exclusionsPage.clickUndo();
                        await exclusionsPage.waitForUndoHidden();
                        logger.info('Selective mode: exclusions restored via Undo');
                    });
                });
            });
        }, async () => {
            await cleanupExclusionsBothModesFromSelective(exclusionsPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Actions: Export exclusions @allure.id:4643', async () => {
        logger.step('=== Starting test: Actions: Export exclusions [4643] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await runWithCleanup(async () => {
            const importFilePath = getAttachmentPath('example.txt');
            const downloadsDir = getDownloadDir('exclusions');

            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

            const allDomains = fs
                .readFileSync(importFilePath, 'utf8')
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
            logger.info(`Domains from import file: ${JSON.stringify(allDomains)}`);

            await exclusionsPage.importFromFile(importFilePath);
            await exclusionsPage.clickImportForVpnOn();
            await exclusionsPage.clickImportButton();
            logger.info('Exclusions imported to selective list');

            await exclusionsPage.importFromFile(importFilePath);
            await exclusionsPage.clickImportForVpnOff();
            await exclusionsPage.clickImportButton();
            logger.info('Exclusions imported to regular list');

            const regularDisabledName = await exclusionsPage.getExclusionDomainByIndex(0);
            logger.info(`Regular mode: will disable "${regularDisabledName}" at index 0`);
            await exclusionsPage.toggleExclusionByIndex(0);
            logger.info(`Disabled "${regularDisabledName}" at index 0 in regular mode`);

            await exclusionsPage.switchToSelectiveMode();
            const selectiveDisabledName = await exclusionsPage.getExclusionDomainByIndex(0);
            logger.info(`Selective mode: will disable "${selectiveDisabledName}" at index 0`);
            await exclusionsPage.toggleExclusionByIndex(0);
            logger.info(`Disabled "${selectiveDisabledName}" at index 0 in selective mode`);

            await exclusionsPage.switchToRegularMode();

            await allure.step('Click Export exclusions', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'A .zip file with exclusions of both modes should be exported and saved on you pc.\nDisabled exclusions are not exported.',
                        async () => {
                            const zipPath = await exclusionsPage.exportExclusions(downloadsDir);
                            logger.info(`Exported zip path: ${zipPath}`);

                            const stats = fs.statSync(zipPath);
                            expect(stats.isFile()).toBe(true);
                            expect(stats.size).toBeGreaterThan(0);
                            logger.info(`Zip file size: ${stats.size} bytes`);

                            const zipBuffer = fs.readFileSync(zipPath);
                            const entries = readZipEntries(zipBuffer);
                            logger.info(`ZIP entries: ${JSON.stringify(entries.map((e) => e.name))}`);

                            const generalEntry = entries.find((e) => e.name.endsWith('.general.txt'));
                            const selectiveEntry = entries.find((e) => e.name.endsWith('.selective.txt'));
                            expect(generalEntry).toBeDefined();
                            expect(selectiveEntry).toBeDefined();
                            logger.info(`General file: "${generalEntry!.name}", Selective file: "${selectiveEntry!.name}"`);

                            const generalDomains = generalEntry!.content.split('\n').map((l) => l.trim()).filter(Boolean);
                            const selectiveDomains = selectiveEntry!.content.split('\n').map((l) => l.trim()).filter(Boolean);
                            logger.info(`General domains (${generalDomains.length}): ${JSON.stringify(generalDomains)}`);
                            logger.info(`Selective domains (${selectiveDomains.length}): ${JSON.stringify(selectiveDomains)}`);

                            const generalMissing = allDomains.filter((d) => !generalDomains.includes(d));
                            expect(generalMissing.length).toBe(1);
                            expect(generalMissing[0]).toBe(regularDisabledName);
                            logger.info(`Domain missing from general: "${generalMissing[0]}" — matches disabled "${regularDisabledName}"`);

                            const selectiveMissing = allDomains.filter((d) => !selectiveDomains.includes(d));
                            expect(selectiveMissing.length).toBe(1);
                            expect(selectiveMissing[0]).toBe(selectiveDisabledName);
                            logger.info(`Domain missing from selective: "${selectiveMissing[0]}" — matches disabled "${selectiveDisabledName}"`);

                            expect(generalDomains.every((d) => allDomains.includes(d))).toBe(true);
                            expect(selectiveDomains.every((d) => allDomains.includes(d))).toBe(true);
                            logger.info('Verified: exported domain sets match expected enabled entries per mode');

                            await exclusionsPage.close();
                        },
                    );
                });
            });
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Importing .txt file consisting of a script @allure.id:4676', async () => {
        logger.step('=== Starting test: Importing .txt file consisting of a script [4676] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await runWithCleanup(async () => {
            const scriptFilePath = getAttachmentPath('script.txt');
            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

            await allure.step(
                'Create a .txt file consisting of a simple script. For example, \n(#!/bin/bash\necho Hi there)',
                async () => {
                    logger.info(`Using script file: ${scriptFilePath}`);
                },
            );

            await allure.step('Open the pop-up -- hamburger button -- settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adguard options window is opened', async () => {
                        logger.info('Exclusions page opened');
                    });
                });
            });

            await allure.step('Click Import', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A window for choosing a file is opened', async () => {
                        await exclusionsPage.importFromFile(scriptFilePath);
                        const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                        expect(isDialogVisible).toBe(true);
                        logger.info('File chooser opened and script file selected, import dialog appeared');
                    });
                });
            });

            await allure.step(
                'Choose the created file and click Open\nChoose Regular in the pop-up window',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Nothing is expected to be added', async () => {
                            await exclusionsPage.clickImportForVpnOff();
                            await exclusionsPage.clickImportButton();
                            const notificationText = await exclusionsPage.getNotificationText();
                            expect(notificationText).toBeTruthy();
                            expect(notificationText).toContain('0');
                            logger.info(`Regular mode notification: ${notificationText}`);
                        });
                    });
                },
            );

            await allure.step(
                'Choose the created file and click Open\nChoose Selective in the pop-up window',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Nothing is expected to be added', async () => {
                            await exclusionsPage.importFromFile(scriptFilePath);
                            const isDialogVisible = await exclusionsPage.isImportDialogVisible();
                            expect(isDialogVisible).toBe(true);
                            await exclusionsPage.clickImportForVpnOn();
                            await exclusionsPage.clickImportButton();
                            const notificationText = await exclusionsPage.getNotificationText();
                            expect(notificationText).toBeTruthy();
                            expect(notificationText).toContain('0');
                            logger.info(`Selective mode notification: ${notificationText}`);
                            await exclusionsPage.close();
                        });
                    });
                },
            );
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Trying to import other format @allure.id:4678', async () => {
        logger.step('=== Starting test: Trying to import other format [4678] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await runWithCleanup(async () => {
            const rarFilePath = getAttachmentPath('example.rar');
            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

            await allure.step('Open the pop-up -- hamburger button -- settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adguard options window is opened', async () => {
                        logger.info('Exclusions page opened');
                    });
                });
            });

            await allure.step('Click Import', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A window for choosing a file is opened', async () => {
                        await exclusionsPage.importFromFile(rarFilePath);
                        logger.info('File chooser opened and .rar file selected');
                    });
                });
            });

            await allure.step('Try to choose any format, but .txt and .zip', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Other formats are inactive', async () => {
                        const notificationText = await exclusionsPage.getNotificationText();
                        expect(notificationText).toBeTruthy();
                        expect(notificationText).toContain('Exclusions file should have one of the following extensions');
                        logger.info(`Notification shown: ${notificationText}`);
                        await exclusionsPage.close();
                    });
                });
            });
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Trying to import a corrupted file @allure.id:4679', async () => {
        logger.step('=== Starting test: Trying to import a corrupted file [4679] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        await runWithCleanup(async () => {
            const corruptedFilePath = getAttachmentPath('corrupted.zip');
            const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

            await allure.step('Open the pop-up -- hamburger button -- settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adguard options window is opened', async () => {
                        logger.info('Exclusions page opened');
                    });
                });
            });

            await allure.step('Click Import', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A window for choosing a file should be opened', async () => {
                        await exclusionsPage.importFromFile(corruptedFilePath);
                        logger.info('File chooser opened and corrupted.zip selected');
                    });
                });
            });

            await allure.step('Choose the created corrupted file and click Open', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'An error  File "{file_name}" is not a valid zip archive  message is expected to appear at the bottom of the page',
                        async () => {
                            const fileName = path.basename(corruptedFilePath);
                            const notificationText = await exclusionsPage.getNotificationText();
                            expect(notificationText).toBeTruthy();
                            expect(notificationText).toContain(fileName);
                            expect(notificationText).toContain('is not a valid zip archive');
                            logger.info(`Notification shown: ${notificationText}`);
                            await exclusionsPage.close();
                        },
                    );
                });
            });
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Import of .zip file @allure.id:4674', async () => {
        logger.step('=== Starting test: Import of .zip file [4674] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const zipFilePath = getAttachmentPath('exclusions.zip');
        const downloadsDir = getDownloadDir('4674/exclusions');
        logger.info(`ZIP source: ${zipFilePath}`);
        logger.info(`Downloads dir: ${downloadsDir}`);
        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);
        await runWithCleanup(async () => {
            logger.info('Exclusions page created and navigated');

            // Pre-test cleanup: remove any leftovers from previous runs
            logger.step('=== PRE-TEST CLEANUP ===');
            await exclusionsPage.switchToSelectiveMode();
            await exclusionsPage.removeAllWebsitesIfAny();
            logger.info('Pre-cleanup: selective mode cleared');
            await exclusionsPage.switchToRegularMode();
            await exclusionsPage.removeAllWebsitesIfAny();
            logger.info('Pre-cleanup: regular mode cleared');

            await allure.step('Open the pop-up -- hamburger button -- Settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Adguard options page is opened', async () => {
                        logger.info('Exclusions page opened');
                    });
                });
            });

            await allure.step('Click Import', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('A window for choosing a file is opened', async () => {
                        logger.step('Importing exclusions.zip (initial import — both modes)');
                        await exclusionsPage.importFromFile(zipFilePath);
                        logger.info('File chooser opened and exclusions.zip selected');
                    });
                });
            });

            let regularDisabledGroupName = '';
            let selectiveDisabledGroupName = '';
            let baselineGeneralDomains: string[] = [];
            let baselineSelectiveDomains: string[] = [];
            let regularDisabledDomains: string[] = [];
            let selectiveDisabledDomains: string[] = [];

            await allure.step('Choose .zip file and click Open', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Both Selective and Regular mode lists are uploaded\n\nA notification appeared at the bottom of the page',
                        async () => {
                            const notificationText = await exclusionsPage.getNotificationText();
                            expect(notificationText).toBeTruthy();
                            logger.info(`Notification after initial import: "${notificationText}"`);
                            logger.step('=== BASELINE EXPORT: capturing initial state before toggling ===');
                            const baselineExportPath = await exclusionsPage.exportExclusions(downloadsDir);
                            baselineGeneralDomains = getDomainsFromZip(baselineExportPath, '.general.txt');
                            baselineSelectiveDomains = getDomainsFromZip(baselineExportPath, '.selective.txt');
                            logger.info(`Baseline general: ${baselineGeneralDomains.length} domains`);
                            logger.info(`Baseline selective: ${baselineSelectiveDomains.length} domains`);
                        },
                    );
                });
            });

            await allure.step(
                'Disable Google domain from selective mode list and Amazon domain from general mode list\n____\nAdd adguard.com to the both lists.',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The domains you disabled are unchecked.\nadguard.com is checked.', async () => {
                            logger.step('=== REGULAR MODE: disable + add adguard.com ===');
                            regularDisabledGroupName = await exclusionsPage.getExclusionDomainByIndex(0);
                            logger.info(`Regular mode top group (to be disabled): "${regularDisabledGroupName}"`);
                            await exclusionsPage.toggleExclusionByIndex(0);
                            logger.info(`Regular mode: toggled "${regularDisabledGroupName}"`);
                            await exclusionsPage.addWebsiteManually('adguard.com');
                            logger.info('Regular mode: added adguard.com');

                            logger.step('=== SELECTIVE MODE: disable + add adguard.com ===');
                            await exclusionsPage.switchToSelectiveMode();
                            selectiveDisabledGroupName = await exclusionsPage.getExclusionDomainByIndex(0);
                            logger.info(`Selective mode top group (to be disabled): "${selectiveDisabledGroupName}"`);
                            await exclusionsPage.toggleExclusionByIndex(0);
                            logger.info(`Selective mode: toggled "${selectiveDisabledGroupName}"`);
                            await exclusionsPage.addWebsiteManually('adguard.com');
                            logger.info('Selective mode: added adguard.com');

                            logger.step('=== EXPORT #1: verifying disabled domains are absent ===');
                            await exclusionsPage.switchToRegularMode();
                            const exportPathAfterToggle = await exclusionsPage.exportExclusions(downloadsDir);
                            logger.info(`Export #1 saved to: ${exportPathAfterToggle}`);

                            const generalDomainsAfterToggle = getDomainsFromZip(exportPathAfterToggle, '.general.txt');
                            const selectiveDomainsAfterToggle = getDomainsFromZip(exportPathAfterToggle, '.selective.txt');

                            logger.info(`Export #1 general (${generalDomainsAfterToggle.length} domains): ${JSON.stringify(generalDomainsAfterToggle)}`);
                            logger.info(`Export #1 selective (${selectiveDomainsAfterToggle.length} domains): ${JSON.stringify(selectiveDomainsAfterToggle)}`);

                            regularDisabledDomains = baselineGeneralDomains.filter(
                                (d) => !generalDomainsAfterToggle.includes(d),
                            );
                            selectiveDisabledDomains = baselineSelectiveDomains.filter(
                                (d) => !selectiveDomainsAfterToggle.includes(d),
                            );
                            logger.info(`Domains removed from general list ("${regularDisabledGroupName}" group, ${regularDisabledDomains.length}): ${JSON.stringify(regularDisabledDomains)}`);
                            logger.info(`Domains removed from selective list ("${selectiveDisabledGroupName}" group, ${selectiveDisabledDomains.length}): ${JSON.stringify(selectiveDisabledDomains)}`);

                            expect(regularDisabledDomains.length).toBeGreaterThan(0);
                            logger.info(`PASS: Regular mode — ${regularDisabledDomains.length} domains absent from export ("${regularDisabledGroupName}" group disabled)`);

                            expect(selectiveDisabledDomains.length).toBeGreaterThan(0);
                            logger.info(`PASS: Selective mode — ${selectiveDisabledDomains.length} domains absent from export ("${selectiveDisabledGroupName}" group disabled)`);
                        });
                    });
                },
            );

            await allure.step('Import the file again.', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'The domains you disabled are now checked again.\nadguard.com is present in the list and checked.\nNo duplicates are present in the list.',
                        async () => {
                            logger.step('=== RE-IMPORT: zip file (covers both modes at once, no dialog) ===');
                            await exclusionsPage.importFromFile(zipFilePath);
                            const notificationReimport = await exclusionsPage.getNotificationText();
                            expect(notificationReimport).toBeTruthy();
                            logger.info(`Re-import notification: "${notificationReimport}"`);
                            logger.step('=== EXPORT #2: verifying re-enabled domains and no duplicates ===');
                            const exportPathAfterReimport = await exclusionsPage.exportExclusions(downloadsDir);
                            logger.info(`Export #2 saved to: ${exportPathAfterReimport}`);

                            const generalDomainsAfterReimport = getDomainsFromZip(exportPathAfterReimport, '.general.txt');
                            const selectiveDomainsAfterReimport = getDomainsFromZip(exportPathAfterReimport, '.selective.txt');

                            logger.info(`Export #2 general (${generalDomainsAfterReimport.length} domains): ${JSON.stringify(generalDomainsAfterReimport)}`);
                            logger.info(`Export #2 selective (${selectiveDomainsAfterReimport.length} domains): ${JSON.stringify(selectiveDomainsAfterReimport)}`);

                            const allRegularRestored = regularDisabledDomains.every(
                                (d) => generalDomainsAfterReimport.includes(d),
                            );
                            logger.info(`All "${regularDisabledGroupName}" group domains restored in general export: ${allRegularRestored} (${regularDisabledDomains.length} domains, expected: true)`);
                            expect(allRegularRestored).toBe(true);
                            logger.info(`PASS: Regular mode — all ${regularDisabledDomains.length} disabled domains present after re-import (re-enabled)`);

                            const allSelectiveRestored = selectiveDisabledDomains.every(
                                (d) => selectiveDomainsAfterReimport.includes(d),
                            );
                            logger.info(`All "${selectiveDisabledGroupName}" group domains restored in selective export: ${allSelectiveRestored} (${selectiveDisabledDomains.length} domains, expected: true)`);
                            expect(allSelectiveRestored).toBe(true);
                            logger.info(`PASS: Selective mode — all ${selectiveDisabledDomains.length} disabled domains present after re-import (re-enabled)`);

                            logger.info(`"adguard.com" in general export: ${generalDomainsAfterReimport.includes('adguard.com')} (expected: true)`);
                            expect(generalDomainsAfterReimport).toContain('adguard.com');
                            logger.info('PASS: Regular mode — adguard.com present');

                            logger.info(`"adguard.com" in selective export: ${selectiveDomainsAfterReimport.includes('adguard.com')} (expected: true)`);
                            expect(selectiveDomainsAfterReimport).toContain('adguard.com');
                            logger.info('PASS: Selective mode — adguard.com present');

                            const generalUnique = new Set(generalDomainsAfterReimport);
                            logger.info(`General: total=${generalDomainsAfterReimport.length}, unique=${generalUnique.size}`);
                            expect(generalDomainsAfterReimport.length).toBe(generalUnique.size);
                            logger.info('PASS: Regular mode — no duplicates');

                            const selectiveUnique = new Set(selectiveDomainsAfterReimport);
                            logger.info(`Selective: total=${selectiveDomainsAfterReimport.length}, unique=${selectiveUnique.size}`);
                            expect(selectiveDomainsAfterReimport.length).toBe(selectiveUnique.size);
                            logger.info('PASS: Selective mode — no duplicates');
                        },
                    );
                });
            });
        }, async () => {
            await cleanupExclusionsBothModes(exclusionsPage);
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });

    test('Validate exclusion normalization and invalid input rejection @allure.id:12839', async () => {
        logger.step('=== Starting test: Validate exclusion normalization and invalid input rejection [12839] ===');
        await allure.epic('Exclusion');
        await allure.feature('Exclusion Setting Management');
        await allure.label('tag', '>=2.9');

        const exclusionsPage = await ExclusionsPage.create(session.context, session.extensionId);

        await runWithCleanup(async () => {
            const runModeScenario = async (mode: 'Regular' | 'Selective', isFirstCall: boolean): Promise<void> => {
                await allure.step(`${mode} mode`, async () => {
                    await exclusionsPage.bringToFront();
                    if (mode === 'Selective') {
                        await exclusionsPage.switchToSelectiveMode();
                    } else if (!isFirstCall) {
                        await exclusionsPage.switchToRegularMode();
                    }
                    logger.step(`Switched to ${mode} mode`);

                    await allure.step('Leading dot normalization', async () => {
                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter "  .example.org  " (with spaces) and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('Modal closed', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('  .example.org  ');
                                        await exclusionsPage.clickAddManuallyButton();
                                        const isDialogOpen = await exclusionsPage.isAddManuallyDialogVisible();
                                        expect(isDialogOpen).toBe(false);
                                    });
                                    await allure.step('Success notification shown', async () => {
                                        const isNotificationVisible = await exclusionsPage.isNotificationVisible();
                                        expect(isNotificationVisible).toBe(true);
                                    });
                                    await allure.step(
                                        'example.org is added (trimmed + leading dot stripped), is checked',
                                        async () => {
                                            const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                                            expect(domain.toLowerCase()).toBe('example.org');
                                            logger.info(`Added domain (normalized): ${domain}`);
                                        },
                                    );
                                    await allure.step('*.example.org wildcard auto-generated, is checked', async () => {
                                        await exclusionsPage.clickExclusionGroupByName('example.org');
                                        const isDomainEnabled = await exclusionsPage.isSubdomainEntryEnabled('example.org');
                                        expect(isDomainEnabled).toBe(true);
                                        const isWildcardEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('*.example.org');
                                        expect(isWildcardEnabled).toBe(true);
                                        logger.info('example.org checked, *.example.org wildcard checked');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.removeAllWebsitesIfAny();
                        await exclusionsPage.closeUndoSnackIfAny();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter .example.com and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('Modal closed', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('.example.com');
                                        await exclusionsPage.clickAddManuallyButton();
                                        const isDialogOpen = await exclusionsPage.isAddManuallyDialogVisible();
                                        expect(isDialogOpen).toBe(false);
                                    });
                                    await allure.step('Success notification shown', async () => {
                                        const isNotificationVisible = await exclusionsPage.isNotificationVisible();
                                        expect(isNotificationVisible).toBe(true);
                                    });
                                    await allure.step('*.example.com wildcard auto-generated, is checked', async () => {
                                        await exclusionsPage.clickExclusionGroupByName('example.com');
                                        const isWildcardEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('*.example.com');
                                        expect(isWildcardEnabled).toBe(true);
                                        logger.info('*.example.com wildcard checked');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                    await allure.step('example.com is added (leading dot stripped), is checked', async () => {
                                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                                        expect(domain.toLowerCase()).toBe('example.com');
                                        await exclusionsPage.clickExclusionGroupByName('example.com');
                                        const isDomainEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('example.com');
                                        expect(isDomainEnabled).toBe(true);
                                        logger.info('example.com checked');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.removeAllWebsitesIfAny();
                        await exclusionsPage.closeUndoSnackIfAny();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter .com and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('Force-add confirmation dialog opens', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('.com');
                                        await exclusionsPage.clickAddManuallyButton();
                                        await exclusionsPage.waitForForceAddConfirmationVisible();
                                        logger.info('Force-add confirmation dialog opened for .com');
                                    });
                                    await allure.step('com + *.com added after confirmation, both checked', async () => {
                                        await exclusionsPage.confirmInvalidDomainAdd();
                                        const isDialogOpen = await exclusionsPage.isAddManuallyDialogVisible();
                                        expect(isDialogOpen).toBe(false);
                                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                                        expect(domain.toLowerCase()).toBe('com');
                                        await exclusionsPage.clickExclusionGroupByName('com');
                                        const isDomainEnabled = await exclusionsPage.isSubdomainEntryEnabled('com');
                                        expect(isDomainEnabled).toBe(true);
                                        const isWildcardEnabled = await exclusionsPage.isSubdomainEntryEnabled('*.com');
                                        expect(isWildcardEnabled).toBe(true);
                                        logger.info('com checked, *.com checked');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.removeAllWebsitesIfAny();
                        await exclusionsPage.closeUndoSnackIfAny();
                    });

                    await allure.step('Hard-invalid input rejection', async () => {
                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter . and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('Modal stays open', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('.');
                                        await exclusionsPage.clickAddManuallyButton();
                                        const isDialogOpen = await exclusionsPage.isAddManuallyDialogVisible();
                                        expect(isDialogOpen).toBe(true);
                                        logger.info('Dialog stays open for "." input');
                                    });
                                    await allure.step('Inline Invalid domain error is shown', async () => {
                                        const isErrorVisible = await exclusionsPage.isInvalidDomainErrorVisible();
                                        expect(isErrorVisible).toBe(true);
                                    });
                                    await allure.step('Nothing added', async () => {
                                        const entry = await exclusionsPage.findFirstExclusionDomain();
                                        expect(entry).toBeNull();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.closeAddManuallyDialog();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter .. and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('Modal stays open', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('..');
                                        await exclusionsPage.clickAddManuallyButton();
                                        const isDialogOpen = await exclusionsPage.isAddManuallyDialogVisible();
                                        expect(isDialogOpen).toBe(true);
                                        logger.info('Dialog stays open for ".." input');
                                    });
                                    await allure.step('Inline Invalid domain error is shown', async () => {
                                        const isErrorVisible = await exclusionsPage.isInvalidDomainErrorVisible();
                                        expect(isErrorVisible).toBe(true);
                                    });
                                    await allure.step('Nothing added', async () => {
                                        const entry = await exclusionsPage.findFirstExclusionDomain();
                                        expect(entry).toBeNull();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.closeAddManuallyDialog();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter .127.0.0.1 and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('Inline Invalid domain error is shown', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('.127.0.0.1');
                                        await exclusionsPage.clickAddManuallyButton();
                                        const isErrorVisible = await exclusionsPage.isInvalidDomainErrorVisible();
                                        expect(isErrorVisible).toBe(true);
                                        logger.info('Invalid domain error shown for .127.0.0.1');
                                    });
                                    await allure.step('Nothing added', async () => {
                                        const entry = await exclusionsPage.findFirstExclusionDomain();
                                        expect(entry).toBeNull();
                                    });
                                    await allure.step('Modal stays open', async () => {
                                        const isDialogOpen = await exclusionsPage.isAddManuallyDialogVisible();
                                        expect(isDialogOpen).toBe(true);
                                    });
                                });
                            },
                        );
                        await exclusionsPage.closeAddManuallyDialog();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter *..com and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('No confirmation dialog', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('*..com');
                                        await exclusionsPage.clickAddManuallyButton();
                                        await exclusionsPage.waitForForceAddConfirmationHidden();
                                        logger.info('No force-add confirmation for *..com');
                                    });
                                    await allure.step('Modal stays open', async () => {
                                        const isDialogOpen = await exclusionsPage.isAddManuallyDialogVisible();
                                        expect(isDialogOpen).toBe(true);
                                    });
                                    await allure.step('Nothing added', async () => {
                                        const entry = await exclusionsPage.findFirstExclusionDomain();
                                        expect(entry).toBeNull();
                                    });
                                    await allure.step('Inline Invalid domain error is shown', async () => {
                                        const isErrorVisible = await exclusionsPage.isInvalidDomainErrorVisible();
                                        expect(isErrorVisible).toBe(true);
                                    });
                                });
                            },
                        );

                        await allure.step('Error clearing on retyping', async () => {
                            await allure.step(
                                'With Invalid domain error visible, type any new text in the input field',
                                async () => {
                                    await allure.step('Expected Result', async () => {
                                        await allure.step(
                                            'Invalid domain error clears immediately upon typing',
                                            async () => {
                                                const isErrorBefore = await exclusionsPage
                                                    .isInvalidDomainErrorVisible();
                                                expect(isErrorBefore).toBe(true);
                                                await exclusionsPage.typeDomainInput('a');
                                                const isErrorVisible = await exclusionsPage
                                                    .isInvalidDomainErrorVisible();
                                                expect(isErrorVisible).toBe(false);
                                                logger.info('Error cleared after typing');
                                            },
                                        );
                                    });
                                },
                            );
                        });
                        await exclusionsPage.closeAddManuallyDialog();
                    });

                    await allure.step('Adding TLD exclusions', async () => {
                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter *.net and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('Force-add confirmation dialog opens', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('*.net');
                                        await exclusionsPage.clickAddManuallyButton();
                                        await exclusionsPage.waitForForceAddConfirmationVisible();
                                        logger.info('Force-add confirmation dialog opened for *.net');
                                    });
                                    await allure.step('net is not checked', async () => {
                                        await exclusionsPage.confirmInvalidDomainAdd();
                                        // QA verified this difference in its own browser: on Firefox the
                                        // confirmation click can be lost and the domain is then not added,
                                        // so the Firefox copy retries the add; on Chromium one confirmation
                                        // is enough.
                                        if (isFirefoxTarget()) {
                                            if (!(await exclusionsPage.getExclusionDomains()).includes('net')) {
                                                logger.info('"net" was not added after the confirmation, retrying');
                                                await exclusionsPage.closeAddManuallyDialogIfOpen();
                                                await exclusionsPage.waitForOverlayHidden();
                                                await exclusionsPage.addWebsiteManually('*.net');
                                                await exclusionsPage.confirmForceAddIfVisible();
                                            }
                                        }
                                        await exclusionsPage.clickExclusionGroupByName('net');
                                        const isNetDisabled = await exclusionsPage.isSubdomainEntryDisabled('net');
                                        expect(isNetDisabled).toBe(true);
                                        logger.info('net is not checked (disabled)');
                                    });
                                    await allure.step('*.net is checked', async () => {
                                        const isWildcardEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('*.net');
                                        expect(isWildcardEnabled).toBe(true);
                                        logger.info('*.net is checked (enabled)');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.removeAllWebsitesIfAny();
                        await exclusionsPage.closeUndoSnackIfAny();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter org and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('Force-add confirmation dialog opens', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('org');
                                        await exclusionsPage.clickAddManuallyButton();
                                        await exclusionsPage.waitForForceAddConfirmationVisible();
                                        logger.info('Force-add confirmation dialog opened for org');
                                    });
                                    await allure.step('org + *.org added after confirmation', async () => {
                                        await exclusionsPage.confirmInvalidDomainAdd();
                                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                                        expect(domain.toLowerCase()).toBe('org');
                                        await exclusionsPage.clickExclusionGroupByName('org');
                                        const isDomainEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('org');
                                        expect(isDomainEnabled).toBe(true);
                                        const isWildcardEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('*.org');
                                        expect(isWildcardEnabled).toBe(true);
                                        logger.info('org + *.org added after confirmation');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.removeAllWebsitesIfAny();
                        await exclusionsPage.closeUndoSnackIfAny();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter *.co.uk and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('*.co.uk is added', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('*.co.uk');
                                        await exclusionsPage.clickAddManuallyButton();
                                        await exclusionsPage.clickExclusionGroupByName('co.uk');
                                        const isMainDisabled = await exclusionsPage
                                            .isSubdomainEntryDisabled('co.uk');
                                        expect(isMainDisabled).toBe(true);
                                        const isWildcardEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('*.co.uk');
                                        expect(isWildcardEnabled).toBe(true);
                                        logger.info('co.uk not checked, *.co.uk checked (no force-add dialog)');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.removeAllWebsitesIfAny();
                        await exclusionsPage.closeUndoSnackIfAny();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter .co.uk and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('co.uk + *.co.uk added', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('.co.uk');
                                        await exclusionsPage.clickAddManuallyButton();
                                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                                        expect(domain.toLowerCase()).toBe('co.uk');
                                        await exclusionsPage.clickExclusionGroupByName('co.uk');
                                        const isDomainEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('co.uk');
                                        expect(isDomainEnabled).toBe(true);
                                        const isWildcardEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('*.co.uk');
                                        expect(isWildcardEnabled).toBe(true);
                                        logger.info('co.uk + *.co.uk added (leading dot stripped)');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.removeAllWebsitesIfAny();
                        await exclusionsPage.closeUndoSnackIfAny();

                        await allure.step(
                            'Open Exclusions → Add website → Manually. Enter co.uk and submit',
                            async () => {
                                await allure.step('Expected Result', async () => {
                                    await allure.step('co.uk + *.co.uk added', async () => {
                                        await exclusionsPage.openAddManuallyAndFillDomain('co.uk');
                                        await exclusionsPage.clickAddManuallyButton();
                                        const domain = await exclusionsPage.getExclusionDomainByIndex(0);
                                        expect(domain.toLowerCase()).toBe('co.uk');
                                        await exclusionsPage.clickExclusionGroupByName('co.uk');
                                        const isDomainEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('co.uk');
                                        expect(isDomainEnabled).toBe(true);
                                        const isWildcardEnabled = await exclusionsPage
                                            .isSubdomainEntryEnabled('*.co.uk');
                                        expect(isWildcardEnabled).toBe(true);
                                        logger.info('co.uk + *.co.uk added (no force-add dialog)');
                                        await exclusionsPage.goBackFromGroup();
                                    });
                                });
                            },
                        );
                        await exclusionsPage.removeAllWebsitesIfAny();
                        await exclusionsPage.closeUndoSnackIfAny();
                    });
                });
            };

            await runModeScenario('Regular', true);
            await runModeScenario('Selective', false);
        }, async () => {
            await exclusionsPage.switchToRegularMode();
            await exclusionsPage.close();
        }, async () => {
            await resetExclusionsState(session.context, session.extensionId);
        });
    });
};
