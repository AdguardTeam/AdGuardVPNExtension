import fs from 'node:fs';
import path from 'node:path';

import { type BrowserContext, type Page } from 'playwright';

import { isFirefoxTarget } from '../targets';
import { buildExtensionUrl } from '../utils/extension-url';
import { logger } from '../utils/logger';
import {
    sleep,
    WAIT_EXTRA_LONG_MS,
    WAIT_LONG_MS,
    WAIT_MEDIUM_MS,
    WAIT_SHORT_MS,
} from '../utils/time-utils';

/**
 * Page Object for VPN Extension Exclusions/Options Page.
 * Handles all interactions with the extension's options.html#exclusions page.
 */
export class ExclusionsPage {
    /**
     * Get the underlying Playwright Page object.
     */
    public readonly page: Page;

    private readonly extensionId: string;

    public readonly addWebsiteButtonLocator = {
        role: 'button' as const,
        name: 'Add a website',
        exact: true,
    };

    public readonly manuallyButtonLocator = { role: 'button' as const, name: 'Manually', exact: true };

    public readonly domainNameTextboxLocator = {
        role: 'textbox' as const,
        name: 'Domain name',
        exact: true,
    };

    public readonly addManuallyButtonLocator = {
        role: 'button' as const,
        name: 'Add manually',
        exact: true,
    };

    public readonly everywhereTextLocator = 'everywhere';

    public readonly onlyOnSelectedWebsitesTextLocator = 'Only on selected websites';

    public readonly selectivelyTextLocator = 'selectively';

    public readonly everywhereExceptTextLocator = 'Everywhere except for excluded websites';

    public readonly saveAndSelectButtonLocator = {
        role: 'button' as const,
        name: 'Save and select',
        exact: true,
    };

    public readonly actionsButtonLocator = { role: 'button' as const, name: 'Actions', exact: true };

    public readonly removeAllButtonLocator = {
        role: 'button' as const,
        name: 'Remove all',
        exact: true,
    };

    public readonly removeButtonLocator = { role: 'button' as const, name: 'Remove', exact: true };

    public readonly importExclusionsButtonLocator = {
        role: 'button' as const,
        name: 'Import exclusions',
        exact: true,
    };

    public readonly importDialogTitleText = 'How to use this list of exclusions?';

    public readonly importDialogCancelButtonLocator = {
        role: 'button' as const,
        name: 'Cancel',
        exact: true,
    };

    public readonly importDialogCloseButtonLocator = 'button.modal__close-btn';

    public readonly removeAllDialogCancelButtonLocator = {
        role: 'button' as const,
        name: 'Cancel',
        exact: true,
    };

    public readonly removeAllDialogCloseButtonLocator = 'button.modal__close-btn';

    public readonly removeAllDialogTitleText = 'Remove all exclusions';

    public readonly importForVpnOnButtonLocator = 'I want VPN to be on for these websites';

    public readonly importForVpnOffButtonLocator = 'I want VPN to be off for these websites';

    public readonly importDialogImportButtonLocator = { role: 'button' as const, name: 'Import', exact: true };

    public readonly exportExclusionsButtonLocator = {
        role: 'button' as const,
        name: 'Export exclusions',
        exact: true,
    };

    public readonly undoButtonLocator = { role: 'button' as const, name: 'Undo', exact: true };

    public readonly fromListTabLocator = { role: 'button' as const, name: 'From the list', exact: true };

    public readonly fromListSearchLocator = 'div.modal__content input.input__native[placeholder="Search"]';

    public readonly saveServiceButtonLocator = { role: 'button' as const, name: 'Save', exact: true };

    public readonly fromListDialogCancelButtonLocator = { role: 'button' as const, name: 'Cancel', exact: true };

    public readonly undoSnackCloseButtonLocator = '.notifications__item button.icon-button';

    public readonly exclusionGroupBackButtonLocator = '.title__back-btn';

    public readonly addSubdomainButtonLocator = '.exclusions__add-subdomain button';

    public readonly subdomainDialogTitle = 'Add a subdomain';

    public readonly subdomainInputLocator = 'input#subdomain';

    public readonly subdomainDialogAddButtonLocator = 'button[form="add-subdomain-form"]';

    public readonly subdomainDialogCancelButtonLocator = { role: 'button' as const, name: 'Cancel', exact: true };

    public readonly subdomainDialogCloseButtonLocator = 'div.modal__content button.modal__close-btn';

    public readonly exclusionDeleteButtonLocator = 'button.exclusion__delete';

    public readonly exclusionsSearchLocator = '.exclusions__search input.input__native';

    public readonly exclusionsSearchClearLocator = '.exclusions__search button';

    constructor(page: Page, extensionId: string) {
        this.page = page;
        this.extensionId = extensionId;
    }

    /**
     * Navigate to the exclusions page (default profile exclusions).
     */
    public async goto(): Promise<void> {
        await this.page.goto(buildExtensionUrl(this.extensionId, 'options.html#profiles/default/exclusions'));
        await this.page.waitForLoadState('domcontentloaded');
        await sleep(WAIT_LONG_MS); // Wait for page to fully render
    }

    /**
     * Add a website manually to the list.
     *
     * @param domain Domain name to add (e.g., 'adguard.com').
     */
    public async addWebsiteManually(domain: string): Promise<void> {
        await this.openAddManuallyAndFillDomain(domain);
        await this.clickAddManuallyButton();
    }

    /**
     * Open the "Add a website" dialog, switch to the Manually tab, and fill the
     * domain input without submitting. Use getDomainInputValue() to verify the
     * field content, then clickAddManuallyButton() to confirm.
     *
     * @param domain Domain name to type into the field.
     */
    public async openAddManuallyAndFillDomain(domain: string): Promise<void> {
        await this.page
            .getByRole(this.addWebsiteButtonLocator.role, {
                name: this.addWebsiteButtonLocator.name,
                exact: this.addWebsiteButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        await this.page
            .getByRole(this.manuallyButtonLocator.role, {
                name: this.manuallyButtonLocator.name,
                exact: this.manuallyButtonLocator.exact,
            })
            .click();
        await this.page
            .getByRole(this.domainNameTextboxLocator.role, {
                name: this.domainNameTextboxLocator.name,
                exact: this.domainNameTextboxLocator.exact,
            })
            .fill(domain);
    }

    /**
     * Click the "Add manually" button to submit the domain currently entered in
     * the input field. Pair with openAddManuallyAndFillDomain().
     */
    public async clickAddManuallyButton(): Promise<void> {
        await this.page
            .getByRole(this.addManuallyButtonLocator.role, {
                name: this.addManuallyButtonLocator.name,
                exact: this.addManuallyButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Get the current value of the domain name input field in the Add Manually dialog.
     *
     * @returns The text currently entered in the domain input field.
     */
    public async getDomainInputValue(): Promise<string> {
        return this.page
            .getByRole(this.domainNameTextboxLocator.role, {
                name: this.domainNameTextboxLocator.name,
                exact: this.domainNameTextboxLocator.exact,
            })
            .inputValue();
    }

    /**
     * Type text character-by-character into the domain input field (appends to existing content).
     * Use for testing error-clearing on input change.
     *
     * @param text The text to type.
     */
    public async typeDomainInput(text: string): Promise<void> {
        logger.step(`Typing into domain input: "${text}"`);
        await this.page
            .locator('input#domain')
            .pressSequentially(text);
        await sleep(WAIT_SHORT_MS);
        logger.info(`Typed "${text}" into domain input`);
    }

    /**
     * Check if the Add Manually dialog (Add a website modal) is currently visible.
     *
     * @returns True if the dialog is visible.
     */
    public async isAddManuallyDialogVisible(): Promise<boolean> {
        const visible = await this.page
            .locator('div.modal__content')
            .filter({
                has: this.page.getByRole(this.manuallyButtonLocator.role, {
                    name: this.manuallyButtonLocator.name,
                    exact: this.manuallyButtonLocator.exact,
                }),
            })
            .isVisible()
            .catch(() => false);
        logger.info(`Add Manually dialog visible: ${visible}`);

        return visible;
    }

    /**
     * Close the Add Manually dialog using the X button.
     */
    public async closeAddManuallyDialog(): Promise<void> {
        logger.step('Closing Add Manually dialog with X button');
        await this.page
            .locator('div.modal__content')
            .filter({
                has: this.page.getByRole(this.manuallyButtonLocator.role, {
                    name: this.manuallyButtonLocator.name,
                    exact: this.manuallyButtonLocator.exact,
                }),
            })
            .locator('button.modal__close-btn')
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Add Manually dialog closed with X');
    }

    /**
     * Check if the inline "Invalid domain" error is visible inside the Add Manually dialog.
     *
     * @returns True if the error message is visible.
     */
    public async isInvalidDomainErrorVisible(): Promise<boolean> {
        const dialog = this.page
            .locator('div.modal__content')
            .filter({
                has: this.page.getByRole(this.manuallyButtonLocator.role, {
                    name: this.manuallyButtonLocator.name,
                    exact: this.manuallyButtonLocator.exact,
                }),
            });
        const visible = await dialog.locator('.input__error').isVisible().catch(() => false);
        logger.info(`Invalid domain error visible: ${visible}`);

        return visible;
    }

    /**
     * Check if the force-add confirmation dialog ("is not a valid domain") is visible.
     * This dialog appears when adding TLDs or wildcard domains.
     *
     * @returns True if the confirmation dialog is visible.
     */
    public async isForceAddConfirmationVisible(): Promise<boolean> {
        return this.page
            .locator('div.modal__content')
            .filter({ hasText: 'is not a valid domain' })
            .isVisible();
    }

    /**
     * Wait for the force-add confirmation dialog to become visible (throws if it does not appear).
     */
    public async waitForForceAddConfirmationVisible(): Promise<void> {
        await this.page
            .locator('div.modal__content')
            .filter({ hasText: 'is not a valid domain' })
            .waitFor({ state: 'visible', timeout: WAIT_LONG_MS });
        logger.info('Force-add confirmation dialog visible');
    }

    /**
     * Wait for the force-add confirmation dialog to disappear (throws if it stays visible).
     */
    public async waitForForceAddConfirmationHidden(): Promise<void> {
        await this.page
            .locator('div.modal__content')
            .filter({ hasText: 'is not a valid domain' })
            .waitFor({ state: 'hidden', timeout: WAIT_LONG_MS });
        logger.info('Force-add confirmation dialog hidden');
    }

    /**
     * Check if any notification message is currently visible at the bottom of the page.
     *
     * @returns True if a notification is visible.
     */
    public async isNotificationVisible(): Promise<boolean> {
        const visible = await this.page
            .locator('.notifications__item-message')
            .isVisible({ timeout: WAIT_MEDIUM_MS })
            .catch(() => false);
        logger.info(`Notification visible: ${visible}`);

        return visible;
    }

    /**
     * Close the undo snack notification if it is currently visible.
     */
    public async closeUndoSnackIfAny(): Promise<void> {
        const isUndoVisible = await this.isUndoVisible();
        if (isUndoVisible) {
            await this.closeUndoSnack();
        }
    }

    /**
     * Check whether the exclusions are currently in Selective mode.
     *
     * @returns True if the mode info shows "selectively".
     */
    public async isSelectiveMode(): Promise<boolean> {
        return this.page
            .getByText(this.selectivelyTextLocator, { exact: true })
            .isVisible();
    }

    /**
     * Switch to Selective mode (VPN active only on selected websites).
     */
    public async switchToSelectiveMode(): Promise<void> {
        if (await this.isSelectiveMode()) {
            logger.info('Exclusions are already in Selective mode, skipping switch');

            return;
        }
        await this.page.getByText(this.everywhereTextLocator, { exact: true }).click();
        await this.page.getByText(this.onlyOnSelectedWebsitesTextLocator, { exact: true }).click();
        await this.page
            .getByRole(this.saveAndSelectButtonLocator.role, {
                name: this.saveAndSelectButtonLocator.name,
                exact: this.saveAndSelectButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Switch to Regular mode (VPN active everywhere except excluded websites).
     */
    public async switchToRegularMode(): Promise<void> {
        if (!(await this.isSelectiveMode())) {
            logger.info('Exclusions are already in Regular mode, skipping switch');

            return;
        }
        await this.page.getByText(this.selectivelyTextLocator, { exact: true }).click();
        await this.page.getByText(this.everywhereExceptTextLocator, { exact: true }).click();
        await this.page
            .getByRole(this.saveAndSelectButtonLocator.role, {
                name: this.saveAndSelectButtonLocator.name,
                exact: this.saveAndSelectButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Open the Actions menu and click Remove all to trigger the confirmation dialog.
     */
    public async openRemoveAllDialog(): Promise<void> {
        logger.step('Opening Actions menu and clicking Remove all');
        await this.page
            .getByRole(this.actionsButtonLocator.role, {
                name: this.actionsButtonLocator.name,
                exact: this.actionsButtonLocator.exact,
            })
            .click();
        await this.page
            .getByRole(this.removeAllButtonLocator.role, {
                name: this.removeAllButtonLocator.name,
                exact: this.removeAllButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Remove all dialog triggered');
    }

    /**
     * Check if the Remove all confirmation dialog is visible.
     *
     * @returns True if the Remove confirmation button is visible.
     */
    public async isRemoveAllDialogVisible(): Promise<boolean> {
        const visible = await this.page
            .getByRole(this.removeButtonLocator.role, {
                name: this.removeButtonLocator.name,
                exact: this.removeButtonLocator.exact,
            })
            .isVisible()
            .catch(() => false);
        logger.info(`Remove all dialog visible: ${visible}`);

        return visible;
    }

    /**
     * Remove all websites from the list.
     */
    public async removeAllWebsites(): Promise<void> {
        await this.page
            .getByRole(this.actionsButtonLocator.role, {
                name: this.actionsButtonLocator.name,
                exact: this.actionsButtonLocator.exact,
            })
            .click();
        await this.page
            .getByRole(this.removeAllButtonLocator.role, {
                name: this.removeAllButtonLocator.name,
                exact: this.removeAllButtonLocator.exact,
            })
            .click();
        await this.page
            .getByRole(this.removeButtonLocator.role, {
                name: this.removeButtonLocator.name,
                exact: this.removeButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Remove all websites from the list only if the list is not empty.
     * If the list is already empty, "Remove all" is not available in the Actions menu,
     * so this method skips the operation instead of failing.
     */
    public async removeAllWebsitesIfAny(): Promise<void> {
        await this.page
            .getByRole(this.actionsButtonLocator.role, {
                name: this.actionsButtonLocator.name,
                exact: this.actionsButtonLocator.exact,
            })
            .click();
        const removeAllButton = this.page.getByRole(this.removeAllButtonLocator.role, {
            name: this.removeAllButtonLocator.name,
            exact: this.removeAllButtonLocator.exact,
        });
        const isVisible = await removeAllButton.isVisible().catch(() => false);
        if (!isVisible) {
            logger.info('Remove all is not available — list is already empty, skipping');
            await this.page.keyboard.press('Escape');

            return;
        }
        await removeAllButton.click();
        await this.page
            .getByRole(this.removeButtonLocator.role, {
                name: this.removeButtonLocator.name,
                exact: this.removeButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Bring the exclusions page to front.
     */
    public async bringToFront(): Promise<void> {
        await this.page.bringToFront();
    }

    /**
     * Open the Actions menu and trigger import, then set the file to upload.
     *
     * @param filePath Absolute path to the .txt or .zip file with exclusions.
     */
    public async importFromFile(filePath: string): Promise<void> {
        logger.step('Opening Actions menu to import exclusions');
        await this.page
            .getByRole(this.actionsButtonLocator.role, {
                name: this.actionsButtonLocator.name,
                exact: this.actionsButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
        const fileChooserPromise = this.page.waitForEvent('filechooser');
        await this.page
            .getByRole(this.importExclusionsButtonLocator.role, {
                name: this.importExclusionsButtonLocator.name,
                exact: this.importExclusionsButtonLocator.exact,
            })
            .click();
        const fileChooser = await fileChooserPromise;
        logger.info(`Setting file for import: ${filePath}`);
        await fileChooser.setFiles(filePath);
        await sleep(WAIT_MEDIUM_MS);
        logger.info('File selected for import');
    }

    /**
     * Check if the import dialog "How to use this list of exclusions?" is visible.
     *
     * @returns True if dialog is visible.
     */
    public async isImportDialogVisible(): Promise<boolean> {
        const visible = await this.page
            .getByText(this.importDialogTitleText, { exact: true })
            .isVisible()
            .catch(() => false);
        logger.info(`Import dialog visible: ${visible}`);

        return visible;
    }

    /**
     * Click Cancel button in the import dialog.
     */
    public async clickImportDialogCancel(): Promise<void> {
        logger.step('Clicking Cancel button in import dialog');
        await this.page
            .getByRole(this.importDialogCancelButtonLocator.role, {
                name: this.importDialogCancelButtonLocator.name,
                exact: this.importDialogCancelButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Import dialog cancelled');
    }

    /**
     * Close the import dialog using the X button.
     */
    public async clickImportDialogClose(): Promise<void> {
        logger.step('Closing import dialog with X button');
        await this.page
            .locator('div.modal__content', { hasText: this.importDialogTitleText })
            .locator(this.importDialogCloseButtonLocator)
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Import dialog closed');
    }

    /**
     * Click Cancel button in the remove-all confirmation dialog.
     */
    public async clickRemoveAllDialogCancel(): Promise<void> {
        logger.step('Clicking Cancel button in remove-all dialog');
        await this.page
            .getByRole(this.removeAllDialogCancelButtonLocator.role, {
                name: this.removeAllDialogCancelButtonLocator.name,
                exact: this.removeAllDialogCancelButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Remove all dialog cancelled');
    }

    /**
     * Close the remove-all confirmation dialog using the X button.
     */
    public async clickRemoveAllDialogClose(): Promise<void> {
        logger.step('Closing remove-all dialog with X button');
        await this.page
            .locator('div.modal__content', { hasText: this.removeAllDialogTitleText })
            .locator(this.removeAllDialogCloseButtonLocator)
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Remove all dialog closed');
    }

    /**
     * Click "I want VPN to be on for these websites" radio in the import dialog.
     */
    public async clickImportForVpnOn(): Promise<void> {
        logger.step('Selecting VPN on for imported exclusions');
        await this.page.getByText(this.importDialogTitleText, { exact: true }).waitFor();
        await this.page
            .locator('span.radio__title', { hasText: new RegExp(`^${this.importForVpnOnButtonLocator}$`) })
            .click();
        logger.info('VPN on radio selected');
    }

    /**
     * Click "I want VPN to be off for these websites" radio in the import dialog.
     */
    public async clickImportForVpnOff(): Promise<void> {
        logger.step('Selecting VPN off for imported exclusions');
        await this.page.getByText(this.importDialogTitleText, { exact: true }).waitFor();
        await this.page
            .locator('span.radio__title', { hasText: new RegExp(`^${this.importForVpnOffButtonLocator}$`) })
            .click();
        logger.info('VPN off radio selected');
    }

    /**
     * Click Import button in the import dialog to confirm import.
     */
    public async clickImportButton(): Promise<void> {
        logger.step('Clicking Import button');
        await this.page.getByRole(this.importDialogImportButtonLocator.role, {
            name: this.importDialogImportButtonLocator.name,
            exact: this.importDialogImportButtonLocator.exact,
        }).click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Import button clicked');
    }

    /**
     * Check if the Undo button is currently visible (instant check).
     *
     * @returns True if the Undo button is visible.
     */
    public async isUndoVisible(): Promise<boolean> {
        return this.page
            .getByRole(this.undoButtonLocator.role, {
                name: this.undoButtonLocator.name,
                exact: this.undoButtonLocator.exact,
            })
            .isVisible();
    }

    /**
     * Wait for the Undo button to become visible (throws if it does not appear in time).
     */
    public async waitForUndoVisible(): Promise<void> {
        await this.page
            .getByRole(this.undoButtonLocator.role, {
                name: this.undoButtonLocator.name,
                exact: this.undoButtonLocator.exact,
            })
            .waitFor({ state: 'visible', timeout: WAIT_LONG_MS });
        logger.info('Undo button visible');
    }

    /**
     * Wait for the Undo button to disappear (throws if it stays visible).
     */
    public async waitForUndoHidden(): Promise<void> {
        await this.page
            .getByRole(this.undoButtonLocator.role, {
                name: this.undoButtonLocator.name,
                exact: this.undoButtonLocator.exact,
            })
            .waitFor({ state: 'hidden', timeout: WAIT_LONG_MS });
        logger.info('Undo button hidden');
    }

    /**
     * Open the Actions menu, trigger export, and save the downloaded zip to the given directory.
     *
     * @param downloadDir Absolute path to the directory where the zip should be saved.
     *
     * @returns Absolute path to the saved zip file.
     */
    public async exportExclusions(downloadDir: string): Promise<string> {
        await fs.promises.mkdir(downloadDir, { recursive: true });
        logger.step('Opening Actions menu to export exclusions');
        await this.page
            .getByRole(this.actionsButtonLocator.role, {
                name: this.actionsButtonLocator.name,
                exact: this.actionsButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
        const [download] = await Promise.all([
            this.page.waitForEvent('download'),
            this.page
                .getByRole(this.exportExclusionsButtonLocator.role, {
                    name: this.exportExclusionsButtonLocator.name,
                    exact: this.exportExclusionsButtonLocator.exact,
                })
                .click(),
        ]);
        const suggestedFilename = download.suggestedFilename();
        const savePath = path.join(downloadDir, suggestedFilename);
        await download.saveAs(savePath);
        logger.info(`Exclusions exported to: ${savePath}`);

        return savePath;
    }

    /**
     * Toggle the enabled/disabled state of an exclusion by its position in the list.
     *
     * @param index Zero-based index of the exclusion row.
     */
    public async toggleExclusionByIndex(index: number): Promise<void> {
        logger.step(`Toggling exclusion at index: ${index}`);
        await this.page.locator('button.exclusion__check').nth(index).click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Exclusion toggled at index: ${index}`);
    }

    /**
     * Returns the first exclusion domain, or null when the list stays empty for a
     * short wait.
     *
     * @returns The first exclusion domain or null.
     */
    public async findFirstExclusionDomain(): Promise<string | null> {
        const first = this.page.locator('.exclusion__btn-title').first();

        try {
            await first.waitFor({ state: 'attached', timeout: WAIT_LONG_MS });
        } catch {
            logger.info('No exclusion domains in the list');

            return null;
        }

        return ((await first.textContent()) ?? '').trim();
    }

    /**
     * Get the domain text of an exclusion by its position in the list.
     *
     * @param index Zero-based index of the exclusion row.
     *
     * @returns Domain string, e.g. "google.com".
     */
    public async getExclusionDomainByIndex(index: number): Promise<string> {
        const text = await this.page.locator('.exclusion__btn-title').nth(index).textContent();
        const domain = (text ?? '').trim();
        logger.info(`Exclusion domain at index ${index}: ${domain}`);

        return domain;
    }

    /**
     * Get all exclusion names currently displayed in the top-level exclusions
     * list.
     *
     * @returns Array of exclusion name strings.
     */
    public async getExclusionDomains(): Promise<string[]> {
        const items = await this.page.locator('.exclusion__btn-title').allTextContents();
        const domains = items.map((title) => title.trim()).filter((title) => title.length > 0);
        logger.info(`All exclusion domains: ${domains.join(', ')}`);

        return domains;
    }

    /**
     * Wait until an exclusion disappears from the top-level exclusions list.
     *
     * @param name The exact exclusion name to wait for (e.g., 'Facebook').
     */
    public async waitForExclusionRemoved(name: string): Promise<void> {
        logger.step(`Waiting for exclusion to disappear: ${name}`);
        // The revert runs two server round-trips (restore request + exclusions
        // refetch), so the deadline covers both with a margin and the wait
        // returns as soon as the exclusion is gone (same budget as
        // `waitForSubdomainEntryRemoved`).
        const deadline = Date.now() + WAIT_EXTRA_LONG_MS;
        let domains = await this.getExclusionDomains();
        while (domains.includes(name) && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
            // eslint-disable-next-line no-await-in-loop
            domains = await this.getExclusionDomains();
        }
        if (domains.includes(name)) {
            throw new Error(`Exclusion '${name}' is still on the exclusions list`);
        }
        logger.info(`Exclusion '${name}' removed from the list`);
    }

    /**
     * Get the notification message text from the notifications bar.
     *
     * @returns Notification text or null if not visible.
     */
    public async getNotificationText(): Promise<string | null> {
        const locator = this.page.locator('.notifications__item-message');
        const visible = await locator.isVisible({ timeout: WAIT_MEDIUM_MS }).catch(() => false);
        if (!visible) {
            logger.info('Notification not visible, returning null');

            return null;
        }
        const text = await locator.textContent();
        logger.info(`Notification text: ${text}`);

        return text;
    }

    /**
     * Click the Undo button to revert the last exclusions change (add, remove, import, etc.).
     */
    public async clickUndo(): Promise<void> {
        logger.step('Clicking Undo to revert last exclusions change');
        await this.page
            .getByRole(this.undoButtonLocator.role, {
                name: this.undoButtonLocator.name,
                exact: this.undoButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Exclusions change reverted via Undo');
    }

    /**
     * Checks that the exclusions list of the current mode is empty, giving the
     * page time to apply a removal.
     *
     * The list itself is read, not the Actions menu: a lost click on the menu
     * would otherwise pass for an empty list.
     *
     * @returns True when the list becomes empty within the wait.
     */
    public async isExclusionsListEmpty(): Promise<boolean> {
        const deadline = Date.now() + WAIT_EXTRA_LONG_MS;
        let domains = await this.getExclusionDomains();

        while (domains.length > 0 && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
            // eslint-disable-next-line no-await-in-loop
            domains = await this.getExclusionDomains();
        }

        logger.info(`Exclusions list is empty: ${domains.length === 0}`);

        return domains.length === 0;
    }

    /**
     * Open the "Add a website" dialog and switch to the "From the list" tab.
     */
    public async openFromListTab(): Promise<void> {
        logger.step('Opening "Add a website" dialog and switching to "From the list" tab');
        await this.page
            .getByRole(this.addWebsiteButtonLocator.role, {
                name: this.addWebsiteButtonLocator.name,
                exact: this.addWebsiteButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        await this.page
            .getByRole(this.fromListTabLocator.role, {
                name: this.fromListTabLocator.name,
                exact: this.fromListTabLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('"From the list" tab opened');
    }

    /**
     * Expand a category in the "From the list" dialog.
     *
     * @param categoryName The category name to expand (e.g., 'Video streaming
     * services').
     */
    public async expandCategoryInList(categoryName: string): Promise<void> {
        logger.step(`Expanding category: ${categoryName}`);
        await this.page
            .locator('button.service-mode-category__btn', { hasText: categoryName })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info(`Category expanded: ${categoryName}`);
    }

    /**
     * Click the "Add" button next to a service in the "From the list" dialog.
     *
     * @param serviceName The service name to add (e.g., 'YouTube').
     */
    public async addServiceFromList(serviceName: string): Promise<void> {
        logger.step(`Adding service from list: ${serviceName}`);
        await this.page
            .locator('button.service-mode-item')
            .filter({ has: this.page.locator('.service-mode-item__title', { hasText: serviceName }) })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info(`Service added from list: ${serviceName}`);
    }

    /**
     * Click the "Save" button to confirm adding services from the list.
     */
    public async saveFromListDialog(): Promise<void> {
        logger.step('Clicking Save button in "From the list" dialog');
        await this.page
            .getByRole(this.saveServiceButtonLocator.role, {
                name: this.saveServiceButtonLocator.name,
                exact: this.saveServiceButtonLocator.exact,
            })
            .click();
        // The dialog is closed by the extension only after the services are saved
        await this.page
            .locator('div.modal__content')
            .waitFor({ state: 'hidden', timeout: WAIT_LONG_MS });
        logger.info('"From the list" dialog saved');
    }

    /**
     * Click the "Cancel" button to discard changes in the "From the list" dialog.
     */
    public async cancelFromListDialog(): Promise<void> {
        logger.step('Clicking Cancel button in "From the list" dialog');
        await this.page
            .getByRole(this.fromListDialogCancelButtonLocator.role, {
                name: this.fromListDialogCancelButtonLocator.name,
                exact: this.fromListDialogCancelButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('"From the list" dialog cancelled');
    }

    /**
     * Close the "From the list" dialog using the X button.
     */
    public async closeFromListDialog(): Promise<void> {
        logger.step('Closing "From the list" dialog with X button');
        await this.page
            .locator('div.modal__content')
            .filter({ has: this.page.getByRole('button', { name: this.fromListTabLocator.name, exact: true }) })
            .locator('button.modal__close-btn')
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('"From the list" dialog closed with X');
    }

    /**
     * Click on an exclusion group by its display name to open the group detail page.
     *
     * @param groupName The group name (e.g., 'YouTube').
     */
    public async clickExclusionGroupByName(groupName: string): Promise<void> {
        logger.step(`Opening exclusion group: ${groupName}`);
        await this.page
            .locator('button.exclusion__btn')
            .filter({ has: this.page.locator('.exclusion__btn-title', { hasText: groupName }) })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Opened exclusion group: ${groupName}`);
    }

    /**
     * Get all domain names listed on the current group detail page.
     *
     * @returns Array of domain name strings.
     */
    public async getDomainsInGroup(): Promise<string[]> {
        const items = await this.page.locator('.exclusion__btn-title').allTextContents();
        const domains = items.map((t) => t.trim()).filter((t) => t.length > 0);
        logger.info(`Domains in group: ${domains.join(', ')}`);

        return domains;
    }

    /**
     * Check if all domain rows on the current group detail page have a subdomains arrow.
     *
     * @returns True if every domain row contains the forward-arrow icon.
     */
    public async allDomainsHaveSubdomains(): Promise<boolean> {
        const rows = this.page.locator('.exclusion__btn');
        const count = await rows.count();
        for (let i = 0; i < count; i += 1) {
            // eslint-disable-next-line no-await-in-loop
            const hasArrow = await rows.nth(i).locator('.exclusion__btn-forward-icon').isVisible();
            if (!hasArrow) {
                logger.info(`Domain at index ${i} has no subdomains arrow`);

                return false;
            }
        }
        logger.info(`All ${count} domain rows have subdomains arrow`);

        return true;
    }

    /**
     * Navigate back from the group detail page to the exclusions list.
     */
    public async goBackFromGroup(): Promise<void> {
        logger.step('Navigating back from group detail page');
        await this.page.locator(this.exclusionGroupBackButtonLocator).click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Navigated back to exclusions list');
    }

    /**
     * Click on a domain row (with forward arrow) inside the current group detail page.
     *
     * @param domainName The domain name to click (e.g., 'youtube.com').
     */
    public async clickDomainInGroup(domainName: string): Promise<void> {
        logger.step(`Opening domain detail: ${domainName}`);
        await this.page
            .locator('button.exclusion__btn')
            .filter({ has: this.page.locator('.exclusion__btn-title', { hasText: domainName }) })
            .filter({ has: this.page.locator('.exclusion__btn-forward-icon') })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Opened domain detail: ${domainName}`);
    }

    /**
     * Get all subdomain entries on the current domain detail page.
     *
     * @returns Array of objects with name and description fields.
     */
    public async getSubdomainEntries(): Promise<{ name: string; description: string }[]> {
        const rows = this.page.locator('.exclusion__wrapper');
        const count = await rows.count();
        const result: { name: string; description: string }[] = [];
        for (let i = 0; i < count; i += 1) {
            const row = rows.nth(i);
            // eslint-disable-next-line no-await-in-loop
            const name = ((await row.locator('.exclusion__btn-title').textContent()) ?? '').trim();
            // eslint-disable-next-line no-await-in-loop
            const description = ((await row.locator('.exclusion__btn-description').textContent()) ?? '').trim();
            logger.info(`Subdomain entry [${i}]: name='${name}' description='${description}'`);
            result.push({ name, description });
        }

        return result;
    }

    /**
     * Wait for a subdomain entry to disappear from the domain detail page.
     *
     * @param name The exact subdomain name to wait for (e.g., '123.youtube-nocookie.com').
     */
    public async waitForSubdomainEntryRemoved(name: string): Promise<void> {
        logger.step(`Waiting for subdomain entry to disappear: ${name}`);
        const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // The Undo notification closes right after the click while its handler
        // keeps running in the background (restore request + exclusions refetch),
        // so the list still shows the entry for a while after the click. Wait
        // until it is actually gone, otherwise the following assertions read the
        // stale list (CI 4673: the entry was still present 1.5s after Undo and
        // the aborted test left the exclusions behind for the following tests).
        // The deadline covers both server round-trips with a margin, and the wait
        // returns as soon as the row detaches, so a slower restore cannot fail
        // the test again.
        await this.page
            .locator('.exclusion__wrapper')
            .filter({ has: this.page.locator('.exclusion__btn-title', { hasText: new RegExp(`^${escapedName}$`) }) })
            .waitFor({ state: 'hidden', timeout: WAIT_EXTRA_LONG_MS });
        logger.info(`Subdomain entry '${name}' removed from the list`);
    }

    /**
     * Toggle a subdomain entry by its display name on the domain detail page.
     *
     * @param name The exact subdomain name to toggle (e.g., '*.mail.ru' or 'mail.ru').
     */
    public async toggleSubdomainByName(name: string): Promise<void> {
        logger.step(`Toggling subdomain entry: ${name}`);
        const rows = this.page.locator('.exclusion__wrapper');
        const count = await rows.count();
        for (let i = 0; i < count; i += 1) {
            const row = rows.nth(i);
            // eslint-disable-next-line no-await-in-loop
            const entryName = ((await row.locator('.exclusion__btn-title').textContent()) ?? '').trim();
            if (entryName.toLowerCase() === name.toLowerCase()) {
                // eslint-disable-next-line no-await-in-loop
                const wasDisabled = await this.isSubdomainEntryDisabled(name);
                // eslint-disable-next-line no-await-in-loop
                await row.locator('button.exclusion__check').click();
                // The extension applies the toggle asynchronously: wait until the
                // entry state actually flips, otherwise the following assertions
                // read the previous state (CI 4667: the toggle click was lost and
                // `*.rambler.ru` stayed enabled).
                const deadline = Date.now() + WAIT_LONG_MS;
                // eslint-disable-next-line no-await-in-loop
                let isDisabled = await this.isSubdomainEntryDisabled(name);
                while (isDisabled === wasDisabled && Date.now() < deadline) {
                    // eslint-disable-next-line no-await-in-loop
                    await sleep(WAIT_SHORT_MS);
                    // eslint-disable-next-line no-await-in-loop
                    isDisabled = await this.isSubdomainEntryDisabled(name);
                }
                logger.info(`Subdomain entry '${name}' toggled`);

                return;
            }
        }
        logger.info(`Subdomain entry '${name}' not found`);
        throw new Error(`Subdomain entry '${name}' not found on the domain detail page`);
    }

    /**
     * Close the undo snack notification by clicking the X button.
     */
    public async closeUndoSnack(): Promise<void> {
        logger.step('Closing undo snack notification with X button');
        await this.page
            .locator('.notifications__item')
            .filter({
                has: this.page.getByRole(this.undoButtonLocator.role, {
                    name: this.undoButtonLocator.name,
                    exact: this.undoButtonLocator.exact,
                }),
            })
            .locator('button.icon-button')
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Undo snack closed');
    }

    /**
     * Click the "Add a subdomain" button on the domain subdomains page.
     */
    public async clickAddSubdomainButton(): Promise<void> {
        logger.step('Clicking "Add a subdomain" button');
        await this.page.locator(this.addSubdomainButtonLocator).click();
        await sleep(WAIT_SHORT_MS);
        logger.info('"Add a subdomain" button clicked');
    }

    /**
     * Check if the "Add a subdomain" dialog is currently visible.
     *
     * @returns True if the dialog is visible.
     */
    public async isSubdomainDialogVisible(): Promise<boolean> {
        const visible = await this.page
            .locator('div.modal__content')
            .filter({ hasText: this.subdomainDialogTitle })
            .isVisible()
            .catch(() => false);
        logger.info(`Add a subdomain dialog visible: ${visible}`);

        return visible;
    }

    /**
     * Check if the Add button inside the "Add a subdomain" dialog is enabled.
     *
     * @returns True if the Add submit button is not disabled.
     */
    public async isSubdomainDialogAddButtonEnabled(): Promise<boolean> {
        const isDisabled = await this.page
            .locator(this.subdomainDialogAddButtonLocator)
            .isDisabled()
            .catch(() => true);
        logger.info(`Add a subdomain dialog Add button enabled: ${!isDisabled}`);

        return !isDisabled;
    }

    /**
     * Fill the subdomain input field in the "Add a subdomain" dialog.
     *
     * @param value The subdomain value to enter (e.g., '123').
     */
    public async fillSubdomainInput(value: string): Promise<void> {
        logger.step(`Filling subdomain input with: ${value}`);
        await this.page.locator(this.subdomainInputLocator).fill(value);
        await sleep(WAIT_SHORT_MS);
        logger.info(`Subdomain input filled with: ${value}`);
    }

    /**
     * Click the Add (submit) button in the "Add a subdomain" dialog.
     */
    public async clickSubdomainDialogAdd(): Promise<void> {
        logger.step('Clicking Add button in "Add a subdomain" dialog');
        await this.page.locator(this.subdomainDialogAddButtonLocator).click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Add button clicked in subdomain dialog');
    }

    /**
     * Click the Cancel button in the "Add a subdomain" dialog.
     */
    public async clickSubdomainDialogCancel(): Promise<void> {
        logger.step('Clicking Cancel button in "Add a subdomain" dialog');
        await this.page
            .locator('div.modal__content')
            .filter({ hasText: this.subdomainDialogTitle })
            .getByRole(this.subdomainDialogCancelButtonLocator.role, {
                name: this.subdomainDialogCancelButtonLocator.name,
                exact: this.subdomainDialogCancelButtonLocator.exact,
            })
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Cancel clicked in subdomain dialog');
    }

    /**
     * Check if a subdomain entry with the given name is disabled (not checked).
     *
     * @param name The exact subdomain name (e.g., 'mail.ru').
     *
     * @returns True if the entry is disabled.
     */
    public async isSubdomainEntryDisabled(name: string): Promise<boolean> {
        const rows = this.page.locator('.exclusion__wrapper');
        const count = await rows.count();
        for (let i = 0; i < count; i += 1) {
            const row = rows.nth(i);
            // eslint-disable-next-line no-await-in-loop
            const entryName = ((await row.locator('.exclusion__btn-title').textContent()) ?? '').trim();
            if (entryName.toLowerCase() === name.toLowerCase()) {
                // eslint-disable-next-line no-await-in-loop
                const parentClasses = await row.evaluate((el) => el.parentElement?.className ?? '');
                const isDisabled = parentClasses.includes('exclusion--disabled');
                logger.info(`Subdomain entry '${name}' is disabled: ${isDisabled} (parent classes: ${parentClasses})`);

                return isDisabled;
            }
        }
        logger.info(`Subdomain entry '${name}' not found`);

        return false;
    }

    /**
     * Check if a subdomain entry with the given name is enabled (checked).
     *
     * @param name The exact subdomain name (e.g., '*.mail.ru').
     *
     * @returns True if the entry is enabled.
     */
    public async isSubdomainEntryEnabled(name: string): Promise<boolean> {
        const rows = this.page.locator('.exclusion__wrapper');
        const count = await rows.count();
        for (let i = 0; i < count; i += 1) {
            const row = rows.nth(i);
            // eslint-disable-next-line no-await-in-loop
            const entryName = ((await row.locator('.exclusion__btn-title').textContent()) ?? '').trim();
            if (entryName.toLowerCase() === name.toLowerCase()) {
                // eslint-disable-next-line no-await-in-loop
                const parentClasses = await row.evaluate((el) => el.parentElement?.className ?? '');
                const isEnabled = parentClasses.includes('exclusion--enabled')
                    || parentClasses.includes('exclusion--partly-enabled');
                logger.info(`Subdomain entry '${name}' is enabled: ${isEnabled} (parent classes: ${parentClasses})`);

                return isEnabled;
            }
        }
        logger.info(`Subdomain entry '${name}' not found`);

        return false;
    }

    /**
     * Confirm the "not a valid domain" dialog by clicking the Add button.
     *
     * The test suites were verified by QA in their own browser, so the behaviour
     * differs by target: on Firefox the click can be lost while the dialog is
     * re-rendered, and the dialog then stays open with its overlay intercepting
     * the clicks of the following steps (CI 12839), so the click is repeated; on
     * Chromium a single click is enough.
     *
     * @param attempts Maximum number of Add clicks on the Firefox target; unused
     * on the Chromium target.
     */
    public async confirmInvalidDomainAdd(attempts: number = 3): Promise<void> {
        logger.step('Confirming invalid domain dialog — clicking Add');

        if (isFirefoxTarget()) {
            for (let i = 0; i < attempts; i += 1) {
                const addButton = this.page
                    .locator('div.modal__content')
                    .filter({ hasText: 'is not a valid domain' })
                    .getByRole('button', { name: 'Add', exact: true });
                // eslint-disable-next-line no-await-in-loop
                if ((await addButton.count()) === 0) {
                    break;
                }
                // eslint-disable-next-line no-await-in-loop
                await addButton.click();
                // eslint-disable-next-line no-await-in-loop
                await sleep(WAIT_MEDIUM_MS);
                // eslint-disable-next-line no-await-in-loop
                if (!(await this.isForceAddConfirmationVisible())) {
                    break;
                }
                logger.info('The confirmation dialog is still visible, clicking Add again');
            }
            await this.waitForOverlayHidden();
            logger.info('Invalid domain confirmed via Add button');

            return;
        }

        await this.page
            .locator('div.modal__content')
            .filter({ hasText: 'is not a valid domain' })
            .getByRole('button', { name: 'Add', exact: true })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Invalid domain confirmed via Add button');
    }

    /**
     * Dismiss the "not a valid domain" dialog by clicking the Cancel button.
     * This dialog appears when adding a wildcard domain like *.mail.ru.
     */
    public async cancelInvalidDomainAdd(): Promise<void> {
        logger.step('Dismissing invalid domain dialog — clicking Cancel');
        await this.page
            .locator('div.modal__content')
            .filter({ hasText: 'is not a valid domain' })
            .getByRole('button', { name: 'Cancel', exact: true })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Invalid domain dialog dismissed via Cancel button');
    }

    /**
     * Close the "not a valid domain" dialog by clicking the X button.
     * This dialog appears when adding a wildcard domain like *.mail.ru.
     */
    public async closeInvalidDomainDialog(): Promise<void> {
        logger.step('Closing invalid domain dialog — clicking X');
        await this.page
            .locator('div.modal__content')
            .filter({ hasText: 'is not a valid domain' })
            .locator('button.modal__close-btn')
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Invalid domain dialog closed via X button');
    }

    /**
     * Delete an exclusion entry by its display name by hovering to reveal and clicking the trash can icon.
     *
     * @param name The domain or service name as shown in the exclusion list (e.g., 'youtube.com').
     */
    public async deleteExclusionByName(name: string): Promise<void> {
        logger.step(`Deleting exclusion: ${name}`);
        const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Find the title element with exact text, then navigate to its closest .exclusion ancestor.
        // Using closest ancestor avoids matching parent .exclusion containers that contain the
        // target as a nested descendant (e.g. Google group containing YouTube as a subgroup).
        const titleLocator = this.page
            .locator('.exclusion__btn-title')
            .filter({ hasText: new RegExp(`^${escapedName}$`) })
            .first();
        const exclusionItem = titleLocator.locator('xpath=ancestor::div[contains(@class, "exclusion")][1]');
        await exclusionItem.hover();
        await exclusionItem.locator(this.exclusionDeleteButtonLocator).click();
        // The extension removes the exclusion on the server and re-renders the
        // list asynchronously, so wait until the row is actually gone before
        // the following assertions read the list (CI 4658: YouTube was still in
        // the list 1.5s after the delete).
        await exclusionItem.waitFor({ state: 'hidden', timeout: WAIT_EXTRA_LONG_MS });
        logger.info(`Exclusion deleted: ${name}`);
    }

    /**
     * Fill the search field on the exclusions page to filter the exclusions list.
     *
     * @param text The text to type into the search field.
     */
    public async fillExclusionsSearch(text: string): Promise<void> {
        logger.step(`Filling exclusions search with: ${text}`);
        await this.page.locator(this.exclusionsSearchLocator).fill(text);
        await sleep(WAIT_SHORT_MS);
        logger.info(`Exclusions search filled with: ${text}`);
    }

    /**
     * Clear the exclusions search field by clicking the X button.
     */
    public async clearExclusionsSearch(): Promise<void> {
        logger.step('Clearing exclusions search field');
        await this.page.locator(this.exclusionsSearchClearLocator).click();
        await sleep(WAIT_SHORT_MS);
        logger.info('Exclusions search field cleared');
    }

    /**
     * Check if "No results found" message is visible on the current page.
     *
     * @returns True if "No results found" text is visible.
     */
    public async isNoResultsVisible(): Promise<boolean> {
        const visible = await this.page
            .getByText('No results found', { exact: true })
            .isVisible()
            .catch(() => false);
        logger.info(`"No results found" visible: ${visible}`);

        return visible;
    }

    /**
     * Fill the search field in the "From the list" dialog.
     *
     * @param text The text to type into the search field.
     */
    public async fillFromListSearch(text: string): Promise<void> {
        logger.step(`Filling "From the list" search with: ${text}`);
        await this.page.locator(this.fromListSearchLocator).fill(text);
        await sleep(WAIT_SHORT_MS);
        logger.info(`"From the list" search filled with: ${text}`);
    }

    /**
     * Get the names of all visible services in the "From the list" dialog.
     *
     * @returns Array of visible service name strings.
     */
    public async getVisibleServicesInFromList(): Promise<string[]> {
        const items = await this.page.locator('.service-mode-item__title').allTextContents();
        const services = items.map((t) => t.trim()).filter((t) => t.length > 0);
        logger.info(`Visible services in "From the list": ${services.join(', ')}`);

        return services;
    }

    /**
     * Close the "Add a subdomain" dialog using the X button.
     */
    public async clickSubdomainDialogClose(): Promise<void> {
        logger.step('Closing "Add a subdomain" dialog with X button');
        await this.page
            .locator('div.modal__content')
            .filter({ hasText: this.subdomainDialogTitle })
            .locator('button.modal__close-btn')
            .click();
        await sleep(WAIT_SHORT_MS);
        logger.info('"Add a subdomain" dialog closed with X');
    }

    /**
     * Get all category names from the "From the list" dialog.
     *
     * @returns Array of category name strings.
     */
    public async getCategoryNames(): Promise<string[]> {
        const buttons = await this.page.locator('button.service-mode-category__btn').allTextContents();
        const names = buttons.map((t) => t.trim()).filter((t) => t.length > 0);
        logger.info(`Category names: ${names.join(', ')}`);

        return names;
    }

    /**
     * Check if a category in the "From the list" dialog is expanded.
     *
     * @param categoryName The category name to check (exact match).
     *
     * @returns True if the category is expanded.
     */
    public async isCategoryExpanded(categoryName: string): Promise<boolean> {
        const escaped = categoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const categoryContainer = this.page.locator('.service-mode-category').filter({
            has: this.page
                .locator('button.service-mode-category__btn')
                .filter({ hasText: new RegExp(`^\\s*${escaped}\\s*$`) }),
        });

        const btn = categoryContainer.locator('button.service-mode-category__btn');
        const ariaExpanded = await btn.getAttribute('aria-expanded').catch(() => null);
        if (ariaExpanded !== null) {
            const expanded = ariaExpanded === 'true';
            logger.info(`Category "${categoryName}" expanded (aria-expanded): ${expanded}`);

            return expanded;
        }

        const expanded = await categoryContainer
            .locator('.service-mode-item')
            .first()
            .isVisible()
            .catch(() => false);
        logger.info(`Category "${categoryName}" expanded (visibility): ${expanded}`);

        return expanded;
    }

    /**
     * Get the rendered dimensions of all visible service icons in the "From the list" dialog.
     *
     * @returns Array of objects with name, width, and height.
     */
    public async getVisibleServiceIconDimensions(): Promise<{ name: string; width: number; height: number }[]> {
        const result = await this.page.evaluate(() => {
            const items = document.querySelectorAll('button.service-mode-item');

            return Array.from(items).map((item) => {
                // The DOM types inside page.evaluate stay as in the QA source
                const title = ((item.querySelector('.service-mode-item__title') as HTMLElement)?.innerText ?? '').trim();
                const img = item.querySelector('.service-mode-item__img') as HTMLImageElement | null;

                return {
                    name: title,
                    width: img ? img.offsetWidth : 0,
                    height: img ? img.offsetHeight : 0,
                };
            });
        });
        logger.info(`Service icon dimensions (first 3): ${JSON.stringify(result.slice(0, 3))} (${result.length} total)`);

        return result;
    }

    /**
     * Close the "Add a website" dialog if it is open.
     *
     * @returns True if the dialog was closed.
     */
    public async closeAddManuallyDialogIfOpen(): Promise<boolean> {
        if (!(await this.isAddManuallyDialogVisible())) {
            return false;
        }
        await this.closeAddManuallyDialog();

        return true;
    }

    /**
     * Wait until no modal overlay is left on the page.
     *
     * The extension can keep the modal overlay for a moment after a dialog is
     * closed (a confirm or a close animation), and the stale overlay intercepts
     * the clicks of the following steps (CI 12839).
     *
     * @param timeout Maximum wait time in milliseconds.
     *
     * @returns True if the overlay is gone.
     */
    public async waitForOverlayHidden(timeout: number = WAIT_EXTRA_LONG_MS): Promise<boolean> {
        try {
            await this.page
                .locator('div.modal__overlay')
                .first()
                .waitFor({ state: 'hidden', timeout });

            return true;
        } catch {
            logger.info('Modal overlay is still visible');

            return false;
        }
    }

    /**
     * Confirm the force-add confirmation dialog if it is shown.
     *
     * The extension validates the domain against the TLD list, which is loaded
     * asynchronously: while the list is not loaded yet, adding a wildcard domain
     * shows the force-add confirmation and the domain is added only after it is
     * confirmed (TestOps 4664), while with a loaded list the domain is added
     * directly (e.g. on Chromium). Wait briefly for the dialog and confirm it
     * if it appears.
     *
     * @returns True if the force-add dialog was shown and confirmed.
     */
    public async confirmForceAddIfVisible(): Promise<boolean> {
        const deadline = Date.now() + WAIT_LONG_MS;
        let isVisible = await this.isForceAddConfirmationVisible();
        while (!isVisible && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
            // eslint-disable-next-line no-await-in-loop
            isVisible = await this.isForceAddConfirmationVisible();
        }
        if (!isVisible) {
            return false;
        }
        await this.confirmInvalidDomainAdd();

        return true;
    }

    /**
     * Add a website manually, retrying once if the form did not submit.
     *
     * On Firefox the "Add manually" form can silently fail to submit: the dialog
     * stays open with the domain filled and nothing is added (CI 4664 and 12839).
     * Confirm the force-add dialog if it appears, and if the domain is still
     * missing, reload the page and retry once.
     *
     * @param domain Domain to add.
     *
     * @returns True if the retry was needed.
     */
    public async addWebsiteManuallyWithRetry(domain: string): Promise<boolean> {
        const groupName = domain.replace(/^\*\./, '');
        await this.addWebsiteManually(domain);
        await this.confirmForceAddIfVisible();

        // The list is re-rendered asynchronously and shows the domain without the
        // wildcard prefix, so wait for either form: an instant check could report a
        // false negative and the retry would re-add an already added domain.
        const isDomainInList = (domains: string[]): boolean => domains.includes(groupName)
            || domains.includes(`*.${groupName}`);
        const deadline = Date.now() + WAIT_LONG_MS;
        let domains = await this.getExclusionDomains();
        while (!isDomainInList(domains) && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
            // eslint-disable-next-line no-await-in-loop
            domains = await this.getExclusionDomains();
        }
        if (isDomainInList(domains)) {
            return false;
        }

        logger.info(`Domain "${domain}" was not added, reloading the page and retrying`);
        await this.closeAddManuallyDialogIfOpen();
        await this.waitForOverlayHidden();
        await this.goto();
        await sleep(WAIT_MEDIUM_MS);
        await this.addWebsiteManually(domain);
        await this.confirmForceAddIfVisible();
        logger.info(`Retried adding "${domain}": ${(await this.getExclusionDomains()).join(', ')}`);

        return true;
    }

    /**
     * Close the exclusions page.
     */
    public async close(): Promise<void> {
        await this.page.close();
    }

    /**
     * Create a new instance of ExclusionsPage.
     *
     * @param context Browser context.
     * @param extensionId Extension ID.
     *
     * @returns New ExclusionsPage instance.
     */
    public static async create(context: BrowserContext, extensionId: string): Promise<ExclusionsPage> {
        const page = await context.newPage();
        const exclusionsPage = new ExclusionsPage(page, extensionId);
        await exclusionsPage.goto();

        return exclusionsPage;
    }
}
