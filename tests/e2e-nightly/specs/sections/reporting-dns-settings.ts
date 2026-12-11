import * as allure from 'allure-js-commons';
import { type Page } from 'playwright';
import { expect, test } from 'vitest';

import { getBugReportText, getVpnCredentials, getZendeskCredentials } from '../../env';
import { buildBugReportLabel, buildBugReportMessage } from '../../helpers/bug-report';
import { resetDnsToDefault } from '../../helpers/dns-cleanup';
import { ZENDESK_POLL_MAX_ATTEMPTS } from '../../helpers/zendesk-api';
import { runWithCleanup } from '../../helpers/run-with-cleanup';
import { waitForDnsConfig } from '../../helpers/vpn-wait';
import { AdguardTestPage } from '../../pages/adguard-test-page';
import { TestBlockAdsPage } from '../../pages/test-block-ads-page';
import { VpnPopupPage } from '../../pages/vpn-popup-page';
import { VpnSettingsPage } from '../../pages/vpn-settings-page';
import { session } from '../../suite-session';
import { logger } from '../../utils/logger';
import {
    sleep,
    WAIT_EXTENSION_LOAD_MS,
    WAIT_EXTRA_LONG_MS,
    WAIT_LONG_MS,
    WAIT_STANDARD_MS,
} from '../../utils/time-utils';

/**
 * Registers the reporting, DNS and settings tests.
 */
export const defineReportingDnsSettingsTests = (): void => {
    test('Report a bug with logs @allure.id:4687', async () => {
        logger.step('=== Starting test: Report a bug with logs [4687] ===');
        const reportMessage = buildBugReportMessage('4687');
        const reportLabel = buildBugReportLabel('4687');
        const zendeskCredentials = getZendeskCredentials();
        await allure.epic('Miscellaneous');
        await allure.feature('Reporting');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');
        const settingsPage = await VpnSettingsPage.navigateFromPopup(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let reportSubmittedAt = new Date();
            await settingsPage.navigateToTab(settingsPage.supportTabLocator);
            await settingsPage.openReportBugModal();
            await sleep(WAIT_STANDARD_MS);
            await allure.step('Click Include the diagnostic report in the message', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('Include the diagnostic report in the message is checked.', async () => {
                        await settingsPage.checkDiagnosticReportCheckbox();
                        await sleep(WAIT_STANDARD_MS);
                    });
                });
            });
            await allure.step('Paste test into the Description field. Click Submit', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Thank you, your message was submitted successfully! message is displayed along with New report button.',
                        async () => {
                            await settingsPage.fillReportBugMessage(reportMessage);
                            reportSubmittedAt = new Date();
                            await settingsPage.submitBugReport();
                            const isSuccess = await settingsPage.isSuccessMessageVisible();
                            expect(isSuccess).toBe(true);
                        },
                    );
                });
            });
            await allure.step(
                'Go to Zendesk and find these 2 reports in the Product: Extensions group by email address.',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'Email address you entered on the Report a bug page and in the ticket is the same. The ticket has app_info and the logs archive. The file in logs archive is not empty.',
                            async () => {
                                await sleep(WAIT_EXTRA_LONG_MS);
                                const ticketIds = await settingsPage.pollForTicketsBySubject(
                                    zendeskCredentials,
                                    getBugReportText(),
                                    reportMessage,
                                    ZENDESK_POLL_MAX_ATTEMPTS,
                                    WAIT_EXTENSION_LOAD_MS,
                                    reportSubmittedAt,
                                );
                                expect(ticketIds.length).toBeGreaterThan(0);
                                logger.info(`Found ${ticketIds.length} tickets with the label ${reportLabel}`);
                                const latestTicketId = ticketIds[0]!;
                                const ticketData = await settingsPage.fetchZendeskTicketById(
                                    zendeskCredentials,
                                    latestTicketId,
                                );
                                const { ticket } = ticketData;
                                // Compare without a diff: the report text is a secret.
                                expect(ticket.description === reportMessage, 'ticket description is the sent report')
                                    .toBe(true);
                                logger.info(`Verified ticket ${latestTicketId} description matches the sent report`);
                                expect(ticket.allow_attachments).toBe(true);
                                logger.info(`Verified ticket ${latestTicketId} allow_attachments is true (with logs)`);
                                const attachments = ticketData.comments[0]?.attachments || [];
                                expect(attachments.length).toBe(2);
                                logger.info(
                                    `Verified ticket ${latestTicketId} has ${attachments.length} attachment(s)`,
                                );
                                expect(attachments.find((att) => att.file_name === 'logs.zip')?.size)
                                    .toBeGreaterThan(0);
                                attachments.forEach((att) => {
                                    logger.info(
                                        `${att.file_name} (${(att.size / 1024).toFixed(1)} KB) - URL: ${att.content_url}`,
                                    );
                                });
                            },
                        );
                    });
                },
            );
        }, async () => {
            if (!settingsPage.page.isClosed()) {
                await settingsPage.close();
            }
        });
    });

    test('Using Default DNS server @allure.id:4631', async () => {
        logger.step('=== Starting test: Using Default DNS server [4631] ===');
        await allure.epic('DNS');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        let dnsStatusDisconnected = 'Unknown';
        let dnsStatusConnected = 'Unknown';
        let dnsConfigConnected = 'Unknown';
        await runWithCleanup(async () => {
            await allure.step('Check DNS status when VPN is disconnected', async () => {
                await allure.step('Go to https://adguard.app/en/test.html with disabled VPN', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('DNS status is Not Running', async () => {
                            await popupPage.waitForConnectButton();
                            const testPageDisconnected = new AdguardTestPage(await session.context.newPage());
                            await testPageDisconnected.goto();
                            await sleep(WAIT_LONG_MS);
                            dnsStatusDisconnected = await testPageDisconnected.getDnsStatus();
                            logger.info(`DNS status (VPN disconnected): ${dnsStatusDisconnected}`);
                            await testPageDisconnected.close();
                        });
                    });
                });
            });

            await allure.step('Connect VPN and check DNS status', async () => {
                await allure.step('Go to https://adguard.app/en/test.html with enabled VPN', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('DNS status is Running', async () => {
                            await popupPage.bringToFront();
                            await popupPage.dismissRateModalIfVisible();
                            await popupPage.connect();
                            await popupPage.waitForDisconnectButton();
                            logger.step('VPN connected');
                            await sleep(WAIT_EXTRA_LONG_MS);
                            const testPageConnected = new AdguardTestPage(await session.context.newPage());
                            await testPageConnected.goto();
                            await sleep(WAIT_LONG_MS);
                            dnsConfigConnected = await waitForDnsConfig(testPageConnected);
                            dnsStatusConnected = await testPageConnected.getDnsStatus();
                            logger.info(`DNS status (VPN connected): ${dnsStatusConnected}`);
                            logger.info(`DNS config (VPN connected): ${dnsConfigConnected}`);
                            await testPageConnected.close();
                        });
                    });
                });
            });

            await allure.step('Disconnect VPN', async () => {
                await allure.step('Disabling VPN', async () => {});
                await allure.step('Expected Result', async () => {
                    await allure.step('VPN is disabled', async () => {
                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.disconnect();
                        await popupPage.waitForConnectButton();
                        logger.step('VPN disconnected');
                        await popupPage.close();
                    });
                });
            });

            await allure.step('Assert results', async () => {
                await allure.step('When VPN is disconnected, DNS should not be running', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Pass', async () => {
                            expect(dnsStatusDisconnected.toLowerCase()).toContain('not running');
                        });
                    });
                });
                await allure.step('When VPN is connected, DNS should be running', async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Pass', async () => {
                            expect(dnsStatusConnected.toLowerCase()).toContain('running');
                            expect(dnsStatusConnected.toLowerCase()).not.toContain('not running');
                        });
                    });
                });
                await allure.step(
                    'DNS status should be different between connected and disconnected states',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('Pass', async () => {
                                expect(dnsStatusConnected).not.toBe(dnsStatusDisconnected);
                            });
                        });
                    },
                );
                await allure.step(
                    'When VPN connected, should have DNS configuration info in Network',
                    async () => {
                        await allure.step('Expected Result', async () => {
                            await allure.step('Pass', async () => {
                                expect(dnsConfigConnected.length).toBeGreaterThan(0);
                            });
                        });
                    },
                );
            });
        }, async () => {
            if (!popupPage.page.isClosed()) {
                await popupPage.close();
            }
        });
    });

    test('Use DNS server - AdGuard DNS @allure.id:4633', async () => {
        logger.step('=== Starting test: Use DNS server - AdGuard DNS [4633] ===');
        await allure.epic('DNS');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        const testBlockAdsPage = new TestBlockAdsPage(await session.context.newPage());
        await runWithCleanup(async () => {
            await allure.step(
                'Connect to VPN\nOpen https://blockads.fivefilters.org in a browser',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The page was reachable and no ad blocking detected', async () => {
                            await popupPage.bringToFront();
                            await popupPage.dismissRateModalIfVisible();
                            await popupPage.connect();
                            await popupPage.waitForDisconnectButton();
                            logger.step('VPN connected');
                            const adBlockStatus = await testBlockAdsPage.getAdBlockStatus();
                            logger.info(`Ad block status: ${adBlockStatus}`);
                            expect(adBlockStatus).toContain('No ad blocking detected');
                        });
                    });
                },
            );

            await allure.step(
                'Disconnect from VPN\nOpen the pop-up menu - Settings - General\nChange DNS server to AdGuard DNS\nConnect to VPN\nOpen https://blockads.fivefilters.org in a browser',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('The page was reachable and ad blocking is enabled', async () => {
                            await popupPage.bringToFront();
                            await popupPage.dismissRateModalIfVisible();
                            await popupPage.disconnect();
                            await popupPage.waitForConnectButton();
                            logger.step('VPN disconnected');

                            const settingsPage = await VpnSettingsPage.navigateFromPopup(
                                session.context,
                                session.extensionId,
                            );
                            await settingsPage.navigateToTab(settingsPage.generalTabLocator);
                            await settingsPage.enableAdGuardDns();
                            await settingsPage.close();

                            await popupPage.bringToFront();
                            await popupPage.dismissRateModalIfVisible();
                            await popupPage.connect();
                            await popupPage.waitForDisconnectButton();
                            logger.step('VPN connected with AdGuard DNS');

                            const adBlockEnabledStatus = await testBlockAdsPage.getAdBlockingEnabledStatus();
                            logger.info(`Ad blocking enabled status: ${adBlockEnabledStatus}`);
                            expect(adBlockEnabledStatus).toContain('Ad blocking enabled!');
                            await testBlockAdsPage.close();
                            await popupPage.bringToFront();
                            await popupPage.disconnect();
                            await popupPage.close();
                        });
                    });
                },
            );
        }, async () => {
            await testBlockAdsPage.close();
            if (!popupPage.page.isClosed()) {
                await popupPage.close();
            }
        }, async () => {
            await resetDnsToDefault(session.context, session.extensionId);
        });
    });

    test('Use DNS server - Family Protection @allure.id:4632', async () => {
        logger.step('=== Starting test: Use DNS server - Family Protection [4632] ===');
        await allure.epic('DNS');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');

        const popupPage = await VpnPopupPage.create(session.context, session.extensionId);
        let dnsStatusDisconnected = 'Unknown';
        let dnsStatusConnected = 'Unknown';
        let dnsConfigConnected = 'Unknown';
        await runWithCleanup(async () => {
            await allure.step('Connect to VPN\nOpen any adult content site in a browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The page is reachable', async () => {
                        await popupPage.waitForConnectButton();
                        await popupPage.connect();
                        await popupPage.waitForDisconnectButton();
                        const testPageDisconnected = new AdguardTestPage(await session.context.newPage());
                        await testPageDisconnected.goto();
                        await sleep(WAIT_LONG_MS);
                        dnsStatusDisconnected = await testPageDisconnected.getDnsStatus();
                        logger.info(`DNS status (VPN disconnected): ${dnsStatusDisconnected}`);
                        await testPageDisconnected.close();
                    });
                });
            });
            await allure.step(
                'Disconnect from VPN\nOpen the pop-up menu - Settings - Settings\nChange Default DNS server to Family Protection',
                async () => {},
            );
            await allure.step('Connect to VPN\nOpen any adult content site in a browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('The page is not reachable', async () => {
                        const settingsPage = await VpnSettingsPage.navigateFromPopup(
                            session.context,
                            session.extensionId,
                        );
                        await popupPage.bringToFront();
                        await popupPage.disconnect();
                        await popupPage.waitForConnectButton();
                        await settingsPage.navigateToTab(settingsPage.generalTabLocator);
                        await settingsPage.enableAdGuardFamilyProtectionDns();
                        await settingsPage.close();

                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.connect();
                        await popupPage.waitForDisconnectButton();
                        logger.step('VPN connected with Family Protection DNS');

                        await sleep(WAIT_LONG_MS);
                        const testPageConnected = new AdguardTestPage(await session.context.newPage());
                        await testPageConnected.goto();
                        await sleep(WAIT_LONG_MS);
                        dnsConfigConnected = await waitForDnsConfig(testPageConnected);
                        dnsStatusConnected = await testPageConnected.getDnsStatus();
                        logger.info(`DNS status (VPN connected): ${dnsStatusConnected}`);
                        logger.info(`DNS config (VPN connected): ${dnsConfigConnected}`);
                        await testPageConnected.close();

                        await popupPage.bringToFront();
                        await popupPage.dismissRateModalIfVisible();
                        await popupPage.disconnect();
                        await popupPage.waitForConnectButton();
                        logger.step('VPN disconnected');

                        expect(dnsStatusConnected.toLowerCase()).toContain('running');
                        expect(dnsStatusConnected.toLowerCase()).not.toContain('not running');
                        expect(dnsConfigConnected.toLowerCase()).toContain('family protection adguard dns');
                        expect(dnsConfigConnected.length).toBeGreaterThan(0);

                        await popupPage.close();
                    });
                });
            });
        }, async () => {
            if (!popupPage.page.isClosed()) {
                await popupPage.close();
            }
        }, async () => {
            await resetDnsToDefault(session.context, session.extensionId);
        });
    });

    test('Report a bug without logs @allure.id:4685', async () => {
        logger.step('=== Starting test: Report a bug without logs [4685] ===');
        const reportMessage = buildBugReportMessage('4685');
        const reportLabel = buildBugReportLabel('4685');
        const zendeskCredentials = getZendeskCredentials();
        await allure.epic('Miscellaneous');
        await allure.feature('Reporting');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');
        const settingsPage = await VpnSettingsPage.navigateFromPopup(session.context, session.extensionId);
        await runWithCleanup(async () => {
            let reportSubmittedAt = new Date();
            await settingsPage.navigateToTab(settingsPage.supportTabLocator);
            await allure.step('Click Report a bug', async () => {
                await allure.step('Attachment [9619]', async () => {});
                await allure.step('Expected Result', async () => {
                    await allure.step('User is redirected to Report a bug page', async () => {
                        await settingsPage.openReportBugModal();
                        await sleep(WAIT_STANDARD_MS);
                    });
                });
            });
            await allure.step('Click < (Back button)', async () => {
                await allure.step('Attachment [9620]', async () => {});
                await allure.step('Expected Result', async () => {
                    await allure.step('User is redirected back to the Support section', async () => {
                        await settingsPage.clickReportBugBackButton();
                        await sleep(WAIT_STANDARD_MS);
                        const isTabActive = await settingsPage.isTabActive(settingsPage.supportTabLocator);
                        expect(isTabActive).toBe(true);
                    });
                });
            });
            await allure.step('Click Report a bug and then click Support', async () => {
                await allure.step('Attachment [9625]', async () => {});
                await allure.step('Expected Result', async () => {
                    await allure.step('User should be redirected back to the Support section', async () => {
                        await settingsPage.openReportBugModal();
                        await sleep(WAIT_STANDARD_MS);
                        await settingsPage.navigateToTab(settingsPage.supportTabLocator);
                        await sleep(WAIT_STANDARD_MS);
                        const isSupportTabActive = await settingsPage.isTabActive(settingsPage.supportTabLocator);
                        expect(isSupportTabActive).toBe(true);
                    });
                });
            });
            await allure.step('Click Report a bug', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'User is redirected to Report a bug page.  Users email is already filled in the Email field',
                        async () => {
                            await settingsPage.openReportBugModal();
                            await sleep(WAIT_STANDARD_MS);
                            const emailValue = await settingsPage.getReportBugEmailValue();
                            expect(emailValue === getVpnCredentials().email).toBe(true);
                        },
                    );
                });
            });
            await allure.step(
                'Change the email. Paste test into the Description field. Click Submit',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step('Incorrect email address is displayed.', async () => {
                            await settingsPage.fillReportBugEmail('sdad@mail');
                            await settingsPage.fillReportBugMessage(reportMessage);
                            await settingsPage.submitBugReport();
                            await sleep(WAIT_STANDARD_MS);
                            const isEmailError = await settingsPage.isEmailErrorVisible();
                            expect(isEmailError).toBe(true);
                        });
                    });
                },
            );
            await allure.step(
                'Change the email to a valid one, add any message and click Submit',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'Thank you, your message was submitted successfully! message is displayed along with New report button.',
                            async () => {
                                await settingsPage.fillReportBugEmail(getVpnCredentials().email);
                                reportSubmittedAt = new Date();
                                await settingsPage.submitBugReport();
                                const isSuccessVisible = await settingsPage.isSuccessMessageVisible();
                                expect(isSuccessVisible).toBe(true);
                            },
                        );
                    });
                },
            );
            await allure.step('Click New report', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'Report a bug page has opened. Users email is already filled in the Email field',
                        async () => {
                            await settingsPage.clickNewReportButton();
                            await sleep(WAIT_STANDARD_MS);
                            const emailValue = await settingsPage.getReportBugEmailValue();
                            expect(emailValue === getVpnCredentials().email).toBe(true);
                        },
                    );
                });
            });
            await allure.step(
                'Go to Zendesk and find these 2 reports in the Product: Extensions group by email address.',
                async () => {
                    await allure.step('Expected Result', async () => {
                        await allure.step(
                            'Email address you entered on the Report a bug page and in the ticket is the same. The ticket has only app_info file.',
                            async () => {
                                await sleep(WAIT_EXTRA_LONG_MS);
                                const ticketIds = await settingsPage.pollForTicketsBySubject(
                                    zendeskCredentials,
                                    getBugReportText(),
                                    reportMessage,
                                    ZENDESK_POLL_MAX_ATTEMPTS,
                                    WAIT_EXTENSION_LOAD_MS,
                                    reportSubmittedAt,
                                );
                                expect(ticketIds.length).toBeGreaterThan(0);
                                logger.info(`Found ${ticketIds.length} tickets with the label ${reportLabel}`);
                                const latestTicketId = ticketIds[0]!;
                                const ticketData = await settingsPage.fetchZendeskTicketById(
                                    zendeskCredentials,
                                    latestTicketId,
                                );
                                const { ticket } = ticketData;
                                // Compare without a diff: the report text is a secret.
                                expect(ticket.description === reportMessage, 'ticket description is the sent report')
                                    .toBe(true);
                                logger.info(`Verified ticket ${latestTicketId} description matches the sent report`);
                                expect(ticket.allow_attachments).toBe(true);
                                logger.info(`Verified ticket ${latestTicketId} allow_attachments is true (no logs)`);
                                const attachments = ticketData.comments[0]?.attachments || [];
                                expect(attachments.length).toBe(1);
                                logger.info(
                                    `Verified ticket ${latestTicketId} has ${attachments.length} attachment(s)`,
                                );
                                attachments.forEach((att) => {
                                    logger.info(
                                        `${att.file_name} (${(att.size / 1024).toFixed(1)} KB) - URL: ${att.content_url}`,
                                    );
                                });
                            },
                        );
                    });
                },
            );
        }, async () => {
            if (!settingsPage.page.isClosed()) {
                await settingsPage.close();
            }
        });
    });

    test('Settings @allure.id:4617', async () => {
        logger.step('=== Starting test: Settings [4617] ===');
        await allure.epic('Internal Systems Testing');
        await allure.label('tag', '<=2.6.11');
        await allure.label('tag', '>=2.7');
        let settingsPageInstance: Page | null = null;
        let newPage: Page | null = null;
        await runWithCleanup(async () => {
            await allure.step('Open the pop-up menu and\nclick Settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('User is redirected to the extension settings', async () => {
                        const settingsPage = await VpnSettingsPage.navigateFromPopup(
                            session.context,
                            session.extensionId,
                        );
                        settingsPageInstance = settingsPage.page;
                        const currentUrl = settingsPage.page.url();
                        expect(currentUrl).toMatch(/options\.html/);
                    });
                });
            });
            await allure.step('Switch from settings tab to a new tab in your browser', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step('New tab has opened', async () => {
                        newPage = await session.context.newPage();
                        await newPage.goto('about:blank');
                        await sleep(WAIT_STANDARD_MS);
                    });
                });
            });
            await allure.step('Open the pop-up menu and\nclick Settings', async () => {
                await allure.step('Expected Result', async () => {
                    await allure.step(
                        'User is redirected to the previously opened extension settings tab.',
                        async () => {
                            const pagesBefore = session.context.pages().length;
                            const settingsPage = await VpnSettingsPage.navigateFromPopup(
                                session.context,
                                session.extensionId,
                            );
                            expect(session.context.pages().length).toBe(pagesBefore);
                            expect(settingsPage.page).toBe(settingsPageInstance);
                            const currentUrl = settingsPage.page.url();
                            expect(currentUrl).toMatch(/options\.html/);
                        },
                    );
                });
            });
        }, async () => {
            const pages = [settingsPageInstance, newPage].filter((page): page is Page => page !== null);
            await Promise.all(pages.filter((page) => !page.isClosed()).map((page) => page.close()));
        });
    });
};
