import { type BrowserContext, type Page } from 'playwright';

import { SELECTED_LANGUAGE_SETTING, SETTINGS_STORAGE_KEY } from '../data/vpn-languages';
import { buildExtensionUrl } from '../utils/extension-url';
import { logger } from '../utils/logger';
import { clickForTarget } from '../utils/safe-click';
import {
    sleep,
    WAIT_EXTRA_LONG_MS,
    WAIT_LONG_MS,
    WAIT_MEDIUM_MS,
    WAIT_SHORT_MS,
} from '../utils/time-utils';

/**
 * Page Object for the VPN Profiles settings page.
 * Handles profile CRUD, default profile verification, and limit checks.
 */
export class ProfilesPage {
    /**
     * Get the underlying Playwright Page object.
     */
    public readonly page: Page;

    private readonly extensionId: string;

    public readonly profileSwitcherButtonLocator = '.sidebar button[aria-expanded]';

    public readonly profileSwitcherManageButtonLocator = {
        role: 'button' as const,
        name: 'Manage profiles',
        exact: true,
    };

    public readonly profileSwitcherMenuLocator = '.sidebar div:has(> button[aria-expanded]) > div';

    public readonly profileSwitcherChevronLocator = 'svg.icon--rotation-clockwise';

    public readonly createListButtonLocator = 'button.button--transparent';

    public readonly profileNameInputLocator = 'input#profile-name';

    public readonly createProfileModalLocator = '.modal__content';

    public readonly profileRadioLocator = 'input[name="profile"]';

    public readonly profileRadioLabelLocator = 'label.radio';

    public readonly activeProfileRadioLocator = 'label.radio--active';

    public readonly activeProfileActionsButtonLocator = '.title__action .select__btn';

    public readonly deleteActionItemLocator = '.select__list .select__item';

    public readonly profileTitleLocator = 'label.radio .radio__title';

    public readonly activeProfileTitleLocator = 'label.radio--active .radio__title';

    public readonly backButtonLocator = '.title__back-btn';

    public readonly profilesTitleLocator = 'Manage profiles';

    public readonly exclusionsTitleLocator = 'Exclusions';

    public readonly contentLocator = '.content';

    public readonly controlsLocator = '.controls';

    public readonly controlsDescriptionLocator = '.controls__description';

    public readonly languageSelectButtonLocator = '.select__btn';

    public readonly languageSelectValueLocator = '.select__btn-text';

    public readonly languageSelectOptionLocator = '.select__list button.select__item';

    public readonly sidebarSettingsLinkLabelLocator = '.sidebar__nav .sidebar__link-label';

    public readonly helpUsImproveModalLocator = '.help-us-modal';

    public readonly helpUsImproveModalTitleLocator = '.help-us-modal .modal__title';

    public readonly helpUsImproveModalButtonLocator = '.help-us-modal .modal__actions button';

    public readonly switchLocator = '.switch';

    public readonly profileHintLocator = '.profile-hint';

    public readonly modalCloseButtonLocator = '.modal__close-btn';

    public readonly profileNameErrorLocator = '.input__error';

    public readonly actionsMenuLocator = '.select__list';

    public readonly notificationItemLocator = '.notifications__item';

    public readonly notificationActionLocator = '.notifications__item-action';

    public readonly notificationMessageLocator = '.notifications__item-message';

    public readonly generalSectionTitleLocator = '.title';

    public readonly generalSectionSubtitleLocator = '.title__subtitle';

    public readonly quickConnectSearchInputLocator = 'input.input__native[placeholder="Search location"]';

    public readonly quickConnectRadioLocator = 'label.radio';

    public readonly quickConnectActiveRadioLocator = 'label.radio--active';

    constructor(page: Page, extensionId: string) {
        this.page = page;
        this.extensionId = extensionId;
    }

    /**
     * Navigate to the settings page (options.html without hash) to render the
     * sidebar.
     *
     * @param url Page URL to open instead of the profiles page.
     */
    public async goto(url?: string): Promise<void> {
        const pageUrl = url ?? buildExtensionUrl(this.extensionId, 'options.html#profiles');
        logger.info(`Navigating to profiles page: ${pageUrl}`);
        await this.page.goto(pageUrl);
        await this.page.waitForLoadState('domcontentloaded');
        await sleep(WAIT_MEDIUM_MS); // Wait for page to fully render
    }

    /**
     * Check if the profile switcher (bottom of the sidebar) is visible.
     *
     * @returns True if the profile switcher is visible.
     */
    public async isProfileSidebarLinkVisible(): Promise<boolean> {
        return this.page.locator(this.profileSwitcherButtonLocator).isVisible();
    }

    /**
     * Check if the Profiles list title is visible.
     *
     * @returns True if the Profiles title is visible on the list page.
     */
    public async isProfilesTitleVisible(): Promise<boolean> {
        return this.page.getByText(this.profilesTitleLocator, { exact: true }).isVisible();
    }

    /**
     * Open the profiles page from the settings sidebar via the profile switcher.
     */
    public async openFromSidebar(): Promise<void> {
        await clickForTarget(this.page.locator(this.profileSwitcherButtonLocator));
        await sleep(WAIT_MEDIUM_MS);
        await clickForTarget(this.page.getByRole(this.profileSwitcherManageButtonLocator.role, {
            name: this.profileSwitcherManageButtonLocator.name,
            exact: this.profileSwitcherManageButtonLocator.exact,
        }));
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Navigated to Profile page via profile switcher');
    }

    /**
     * Get the active profile name shown on the sidebar profile switcher button.
     *
     * @returns Active profile name shown on the switcher.
     */
    private async getSidebarProfileName(): Promise<string> {
        const text = await this.page
            .locator(`${this.profileSwitcherButtonLocator} span`)
            .first()
            .textContent()
            .catch(() => null);
        const name = text?.trim() ?? '';
        logger.info(`Sidebar profile switcher name: ${name}`);

        return name;
    }

    /**
     * Wait until the sidebar profile switcher shows the expected profile name.
     * The profile switch is confirmed asynchronously by the background script,
     * so the switcher label updates with a delay.
     *
     * @param expectedName Expected active profile name on the switcher.
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns True if the switcher shows the expected name within the timeout.
     */
    public async waitForSidebarProfileName(
        expectedName: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<boolean> {
        const deadline = Date.now() + timeoutMs;
        let name = await this.getSidebarProfileName();
        while (name !== expectedName && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
            // eslint-disable-next-line no-await-in-loop
            name = await this.getSidebarProfileName();
        }
        const matched = name === expectedName;
        logger.info(`Sidebar profile switcher name "${name}", expected "${expectedName}": ${matched}`);

        return matched;
    }

    /**
     * Check if the avatar icon is displayed on the sidebar profile switcher.
     *
     * @returns True if the switcher shows the avatar icon.
     */
    public async isSidebarProfileAvatarVisible(): Promise<boolean> {
        return this.page
            .locator(`${this.profileSwitcherButtonLocator} svg`)
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check if the chevron icon is displayed on the sidebar profile switcher.
     *
     * @returns True if the switcher shows the chevron icon.
     */
    public async isSidebarProfileChevronVisible(): Promise<boolean> {
        return this.page
            .locator(`${this.profileSwitcherButtonLocator} ${this.profileSwitcherChevronLocator}`)
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Open the sidebar profile switcher dropdown menu.
     */
    public async openProfileSwitcherMenu(): Promise<void> {
        await clickForTarget(this.page.locator(this.profileSwitcherButtonLocator));
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Sidebar profile switcher menu opened');
    }

    /**
     * Check if the sidebar profile switcher dropdown menu is open.
     *
     * @returns True if the switcher menu is visible.
     */
    public async isProfileSwitcherMenuVisible(): Promise<boolean> {
        return this.page
            .locator(this.profileSwitcherMenuLocator)
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check if an item (a profile or Manage profiles) is visible in the switcher
     * menu.
     *
     * @param name Item display name.
     *
     * @returns True if the item is visible in the switcher menu.
     */
    public async isProfileSwitcherItemVisible(name: string): Promise<boolean> {
        return this.page
            .locator(this.profileSwitcherMenuLocator)
            .getByRole('button', { name, exact: true })
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check if the profile is marked with a tick in the switcher menu.
     * Only profile items from the list above the divider are checked:
     * the active profile item contains the tick icon, inactive items do not.
     *
     * @param name Profile display name.
     *
     * @returns True if the profile item contains the tick icon.
     */
    public async isProfileSwitcherItemTicked(name: string): Promise<boolean> {
        const item = this.page
            .locator(`${this.profileSwitcherMenuLocator} > div`)
            .first()
            .getByRole('button', { name, exact: true });
        const tickCount = await item.locator('span').first().locator('svg').count();
        const isTicked = tickCount > 0;
        logger.info(`Profile "${name}" is marked with a tick in the switcher menu: ${isTicked}`);

        return isTicked;
    }

    /**
     * Click a profile in the sidebar switcher menu to activate it.
     *
     * @param name Profile display name.
     */
    public async selectProfileInSwitcher(name: string): Promise<void> {
        await clickForTarget(this.page
            .locator(this.profileSwitcherMenuLocator)
            .getByRole('button', { name, exact: true }));
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Profile "${name}" selected in the switcher menu`);
    }

    /**
     * Bring the profiles page to front.
     */
    public async bringToFront(): Promise<void> {
        await this.page.bringToFront();
    }

    /**
     * Close the profiles page.
     */
    public async close(): Promise<void> {
        await this.page.close();
    }

    /**
     * Get the number of profiles (radio inputs) in the list.
     *
     * @returns Number of profile radio inputs.
     */
    public async getProfileCount(): Promise<number> {
        return this.page.locator(this.profileRadioLocator).count();
    }

    /**
     * Check if a profile exists in the list by name.
     *
     * @param name Profile display name.
     *
     * @returns True if the profile is visible in the list.
     */
    public async isProfileVisible(name: string): Promise<boolean> {
        return this.page
            .locator(this.profileRadioLabelLocator)
            .filter({ has: this.page.getByText(name, { exact: true }) })
            .isVisible();
    }

    /**
     * Wait until a profile with the given name is displayed in the list.
     *
     * @param name Profile display name.
     * @param timeoutMs Maximum time to wait (default: WAIT_LONG_MS).
     */
    public async waitForProfileVisible(name: string, timeoutMs: number = WAIT_LONG_MS): Promise<void> {
        await this.page
            .locator(this.profileRadioLabelLocator)
            .getByText(name, { exact: true })
            .first()
            .waitFor({ state: 'visible', timeout: timeoutMs });
        logger.info(`Profile "${name}" is visible in the list`);
    }

    /**
     * Check if the active (checked) profile radio is visible.
     *
     * @returns True if the active profile radio is visible.
     */
    public async isActiveProfileVisible(): Promise<boolean> {
        return this.page.locator(this.activeProfileRadioLocator).isVisible();
    }

    /**
     * Check if the active profile radio is checked.
     *
     * @returns True if the active profile radio is checked.
     */
    public async isActiveProfileChecked(): Promise<boolean> {
        return this.page
            .locator(`${this.activeProfileRadioLocator} ${this.profileRadioLocator}`)
            .isChecked();
    }

    /**
     * Check if the Create button (in the profiles list) is visible.
     *
     * @returns True if the Create button is visible.
     */
    public async isCreateButtonVisible(): Promise<boolean> {
        return this.page
            .locator(this.createListButtonLocator)
            .filter({ hasText: 'Create' })
            .isVisible();
    }

    /**
     * Click the Create button (in the profiles list, transparent variant) to
     * open the create profile modal.
     */
    public async clickCreateButton(): Promise<void> {
        await clickForTarget(this.page
            .locator(this.createListButtonLocator)
            .filter({ hasText: 'Create' }));
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Fill the profile name input in the create/rename modal.
     *
     * @param name Profile name to enter.
     */
    public async fillProfileName(name: string): Promise<void> {
        await this.page.locator(this.profileNameInputLocator).pressSequentially(name);
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Click Create in the create profile modal (inside .modal__content).
     */
    public async clickCreateInModal(): Promise<void> {
        await clickForTarget(this.page
            .locator(this.createProfileModalLocator)
            .getByRole('button', { name: 'Create', exact: true }));
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Check if the create profile modal is visible.
     *
     * @returns True if the create modal is open.
     */
    public async isCreateModalVisible(): Promise<boolean> {
        return this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Create profile' })
            .isVisible();
    }

    /**
     * Click Cancel in the create profile modal.
     */
    public async clickCancelInCreateModal(): Promise<void> {
        await this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Create profile' })
            .getByRole('button', { name: 'Cancel', exact: true })
            .click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Close the create profile modal via the X button.
     */
    public async clickCloseInCreateModal(): Promise<void> {
        await this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Create profile' })
            .locator(this.modalCloseButtonLocator)
            .click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Check if the profile name error (e.g. maximum length exceeded) is visible.
     *
     * @returns True if the name validation error is shown in the modal.
     */
    public async isNameErrorVisible(): Promise<boolean> {
        return this.page
            .locator(this.profileNameErrorLocator)
            .isVisible();
    }

    /**
     * Replace the profile name input content (used by the rename modal, where the
     * input already contains the current name).
     *
     * @param name New profile name.
     */
    public async replaceProfileName(name: string): Promise<void> {
        await this.page.locator(this.profileNameInputLocator).fill(name);
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Click Rename in the actions dropdown.
     */
    public async clickRenameAction(): Promise<void> {
        await this.page
            .locator(this.deleteActionItemLocator)
            .filter({ hasText: 'Rename' })
            .click();
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Check if the rename profile modal is visible.
     *
     * @returns True if the rename modal is open.
     */
    public async isRenameModalVisible(): Promise<boolean> {
        return this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Rename profile' })
            .isVisible();
    }

    /**
     * Click Save in the rename profile modal.
     * On success the modal closes and the page is navigated back to the list;
     * on validation error the modal stays open so the error can be asserted.
     */
    public async clickSaveInRenameModal(): Promise<void> {
        await this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Rename profile' })
            .getByRole('button', { name: 'Save', exact: true })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        const isModalStillOpen = await this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Rename profile' })
            .isVisible()
            .catch(() => false);
        if (!isModalStillOpen) {
            await this.goBackToList();
        }
    }

    /**
     * Check if the Save button in the rename modal is enabled.
     *
     * @returns True if the Save button is not disabled.
     */
    public async isSaveButtonEnabled(): Promise<boolean> {
        return this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Rename profile' })
            .getByRole('button', { name: 'Save', exact: true })
            .isEnabled();
    }

    /**
     * Click Cancel in the rename profile modal.
     */
    public async clickCancelInRenameModal(): Promise<void> {
        await this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Rename profile' })
            .getByRole('button', { name: 'Cancel', exact: true })
            .click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Close the rename profile modal via the X button.
     */
    public async clickCloseInRenameModal(): Promise<void> {
        await this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: 'Rename profile' })
            .locator(this.modalCloseButtonLocator)
            .click();
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Create a profile with the given name (click Create, fill name, submit).
     * Creation does not navigate away from the profiles list, so the page stays
     * on the list (the goBackToList call below is a safety net).
     *
     * @param name Profile name.
     */
    public async createProfile(name: string): Promise<void> {
        await this.clickCreateButton();
        await this.fillProfileName(name);
        await this.clickCreateInModal();
        await this.goBackToList();
        logger.info(`Profile "${name}" created`);
    }

    /**
     * Click a profile radio to make it the active profile.
     *
     * @param name Profile display name.
     */
    public async selectProfile(name: string): Promise<void> {
        await this.page
            .locator(this.profileRadioLabelLocator)
            .filter({ has: this.page.getByText(name, { exact: true }) })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Profile "${name}" selected (active)`);
    }

    /**
     * Check if a specific profile is the active (checked) one.
     *
     * @param name Profile display name.
     *
     * @returns True if the given profile radio is active.
     */
    public async isProfileActive(name: string): Promise<boolean> {
        return this.page
            .locator(this.activeProfileRadioLocator)
            .filter({ has: this.page.getByText(name, { exact: true }) })
            .isVisible();
    }

    /**
     * Wait until the active profile has the given name.
     * The active profile updates asynchronously after a switch.
     *
     * @param name Expected active profile display name.
     * @param timeoutMs Maximum time to wait (default: WAIT_LONG_MS).
     */
    public async waitForActiveProfile(name: string, timeoutMs: number = WAIT_LONG_MS): Promise<void> {
        await this.page
            .locator(this.activeProfileRadioLocator)
            .getByText(name, { exact: true })
            .first()
            .waitFor({ state: 'visible', timeout: timeoutMs });
        logger.info(`Profile "${name}" is active`);
    }

    /**
     * Open the actions dropdown (ActionMenu in the Title) for the active profile.
     * In the current UI the actions menu lives on the profile detail page, so
     * this method navigates to the active profile detail first.
     */
    public async openActiveProfileActions(): Promise<void> {
        const isBackVisible = await this.isBackButtonVisible().catch(() => false);
        if (!isBackVisible) {
            const activeName = await this.getActiveProfileName();
            logger.info(`Opening profile detail for active profile: ${activeName}`);
            await this.openProfileDetail(activeName);
        }
        await this.page.locator(this.activeProfileActionsButtonLocator).click();
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Get the name of the currently active profile from the list.
     *
     * @returns Active profile display name.
     */
    private async getActiveProfileName(): Promise<string> {
        const name = (await this.page
            .locator(this.activeProfileTitleLocator)
            .textContent())?.trim();
        if (!name) {
            throw new Error('Active profile name not found');
        }

        return name;
    }

    /**
     * Check if the actions dropdown menu is open.
     *
     * @returns True if the actions menu is visible.
     */
    public async isActionsMenuVisible(): Promise<boolean> {
        return this.page.locator(this.actionsMenuLocator).isVisible();
    }

    /**
     * Click Delete in the actions dropdown.
     */
    public async clickDeleteAction(): Promise<void> {
        await clickForTarget(this.page
            .locator(this.deleteActionItemLocator)
            .filter({ hasText: 'Delete' }));
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Check if the delete profile confirmation modal is visible.
     *
     * @param name Profile display name.
     *
     * @returns True if the delete modal for the given profile is open.
     */
    public async isDeleteModalVisible(name: string): Promise<boolean> {
        return this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: `Delete ${name} profile?` })
            .isVisible();
    }

    /**
     * Get the text of the delete profile confirmation modal.
     * Non-breaking spaces (U+00A0) used by the extension locales are normalized
     * to regular spaces.
     *
     * @param name Profile display name.
     *
     * @returns Modal text or null if the delete modal for the profile is not open.
     */
    public async getDeleteModalText(name: string): Promise<string | null> {
        const modal = this.page
            .locator(this.createProfileModalLocator)
            .filter({ hasText: `Delete ${name} profile?` });
        const isVisible = await modal.isVisible().catch(() => false);
        if (!isVisible) {
            logger.info('Delete modal not visible, returning null');

            return null;
        }
        const text = await modal.textContent();
        const normalized = text?.replace(/\u00a0/g, ' ') ?? null;
        logger.info(`Delete modal text: ${normalized}`);

        return normalized;
    }

    /**
     * Check if the Cancel button is visible in the delete profile modal.
     *
     * @returns True if the Cancel button is visible.
     */
    public async isDeleteModalCancelButtonVisible(): Promise<boolean> {
        return this.page
            .locator(this.createProfileModalLocator)
            .getByRole('button', { name: 'Cancel', exact: true })
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check if the Delete button is visible in the delete profile modal.
     *
     * @returns True if the Delete button is visible.
     */
    public async isDeleteModalDeleteButtonVisible(): Promise<boolean> {
        return this.page
            .locator(this.createProfileModalLocator)
            .getByRole('button', { name: 'Delete', exact: true })
            .isVisible()
            .catch(() => false);
    }

    /**
     * Click Cancel in the delete profile confirmation modal and return to the list.
     */
    public async clickCancelInDeleteModal(): Promise<void> {
        await this.page
            .locator(this.createProfileModalLocator)
            .getByRole('button', { name: 'Cancel', exact: true })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        await this.goBackToList();
    }

    /**
     * Close the delete profile confirmation modal via the X button and return to
     * the list.
     */
    public async clickCloseInDeleteModal(): Promise<void> {
        await this.page
            .locator(this.createProfileModalLocator)
            .locator(this.modalCloseButtonLocator)
            .click();
        await sleep(WAIT_MEDIUM_MS);
        await this.goBackToList();
    }

    /**
     * Click Delete in the delete confirmation modal.
     */
    public async clickDeleteInModal(): Promise<void> {
        await clickForTarget(this.page
            .locator(this.createProfileModalLocator)
            .getByRole('button', { name: 'Delete', exact: true }));
        // The modal is closed by the extension only after the profile is actually
        // deleted (deleting an active profile first switches to Default, which is
        // slow), so wait for it to disappear instead of checking the DOM once
        await this.page
            .locator(this.createProfileModalLocator)
            .waitFor({ state: 'detached' });
    }

    /**
     * Delete a profile by name.
     * Activates the profile in the list (which renders its Actions menu), opens
     * the Actions dropdown, clicks Delete and confirms in the modal.
     *
     * @param name Profile display name.
     */
    public async deleteProfile(name: string): Promise<void> {
        // The Actions menu (Rename/Delete) lives on the profile detail page and is
        // available for any non-default profile, so open it directly by name
        await this.openProfileDetail(name);
        await clickForTarget(this.page.locator(this.activeProfileActionsButtonLocator));
        await sleep(WAIT_SHORT_MS);
        await this.clickDeleteAction();
        await this.clickDeleteInModal();
        logger.info(`Profile "${name}" deleted`);
    }

    /**
     * Check if the Actions button is visible in the title.
     *
     * @returns True if the Actions dropdown button is present.
     */
    public async isActionsButtonVisible(): Promise<boolean> {
        return this.page
            .locator(this.activeProfileActionsButtonLocator)
            .isVisible()
            .catch(() => false);
    }

    /**
     * Click Use profile in the actions dropdown (activates the profile).
     */
    public async clickUseAction(): Promise<void> {
        await this.page
            .locator(this.deleteActionItemLocator)
            .filter({ hasText: 'Use profile' })
            .click();
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Toggle a switch row in the profile detail page to the desired state.
     *
     * @param title Row title text (e.g. 'Block WebRTC').
     * @param enable True to switch on, false to switch off.
     */
    public async setSwitch(title: string, enable: boolean): Promise<void> {
        const isActive = await this.isSwitchActive(title);
        if (isActive !== enable) {
            await this.page
                .locator(this.controlsLocator)
                .filter({ has: this.page.getByText(title, { exact: true }) })
                .locator(this.switchLocator)
                .click();
            await sleep(WAIT_MEDIUM_MS);
            logger.info(`Switch "${title}" set to ${enable}`);
        }
    }

    /**
     * Click a controls row in the profile detail page (e.g. Exclusions, DNS
     * server).
     *
     * @param title Row title text (e.g. 'Exclusions').
     */
    public async clickControlsRow(title: string): Promise<void> {
        await clickForTarget(this.page
            .locator(this.controlsLocator)
            .filter({ has: this.page.getByText(title, { exact: true }) }));
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Check if the "Applies to your {profile} profile" hint is visible.
     *
     * @param profileName Profile display name.
     *
     * @returns True if the profile hint for the given profile is shown.
     */
    public async isProfileHintVisible(profileName: string): Promise<boolean> {
        return this.page
            .locator(this.profileHintLocator)
            .filter({ hasText: profileName })
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Click the "Applies to your {profile} profile" hint to open the profile
     * settings.
     *
     * @param profileName Profile display name.
     */
    public async clickProfileHint(profileName: string): Promise<void> {
        await clickForTarget(this.page
            .locator(this.profileHintLocator)
            .filter({ hasText: profileName })
            .first());
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Get all profile display names from the list.
     *
     * @returns Array of profile display names trimmed of whitespace.
     */
    private async getAllProfileNames(): Promise<string[]> {
        const labels = await this.page
            .locator(this.profileTitleLocator)
            .allTextContents();

        return labels.map((title) => title.trim());
    }

    /**
     * Check if the general settings page shows the given profile as the current
     * one. The "Current profile" link is the link inside the settings content
     * area whose text is the active profile name.
     *
     * @param profileName Profile display name.
     *
     * @returns True if the current profile indicator shows the given profile.
     */
    public async isCurrentProfileShown(profileName: string): Promise<boolean> {
        return this.page
            .locator(this.contentLocator)
            .getByRole('link', { name: profileName, exact: true })
            .isVisible()
            .catch(() => false);
    }

    /**
     * Click the "Current profile" link on the general settings page.
     * It navigates to the Manage profiles page.
     *
     * @param profileName Profile display name shown in the link.
     */
    public async clickCurrentProfile(profileName: string): Promise<void> {
        await this.page
            .locator(this.contentLocator)
            .getByRole('link', { name: profileName, exact: true })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Clicked the current profile link: ${profileName}`);
    }

    /**
     * Wait until the general settings page shows the given profile as the current
     * one. The current profile indicator updates asynchronously after switching
     * profiles.
     *
     * @param profileName Profile display name.
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns True if the current profile indicator shows the given profile
     * within the timeout.
     */
    public async waitForCurrentProfileShown(
        profileName: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<boolean> {
        const deadline = Date.now() + timeoutMs;
        let shown = await this.isCurrentProfileShown(profileName);
        while (!shown && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
            // eslint-disable-next-line no-await-in-loop
            shown = await this.isCurrentProfileShown(profileName);
        }

        return shown;
    }

    /**
     * Get the description text shown under the "Current profile" block.
     * Non-breaking spaces are normalized to regular spaces.
     *
     * @param profileName Profile display name shown in the block.
     *
     * @returns Block description text or null if not found.
     */
    public async getCurrentProfileDescription(profileName: string): Promise<string | null> {
        const text = await this.page
            .locator(this.contentLocator)
            .getByRole('link', { name: profileName, exact: true })
            .locator('xpath=../following-sibling::*[1]')
            .textContent()
            .catch(() => null);

        return text?.replace(/\u00a0/g, ' ').trim() ?? null;
    }

    /**
     * Check if the Exclusions screen title is visible.
     *
     * @returns True if the Exclusions title is visible.
     */
    public async isExclusionsTitleVisible(): Promise<boolean> {
        return this.page.getByText(this.exclusionsTitleLocator, { exact: true }).isVisible();
    }

    /**
     * Get the text of the visible notification message (snackbar).
     * Non-breaking spaces (U+00A0) used by the extension locales are normalized
     * to regular spaces.
     *
     * @returns Notification text or null if no notification is visible.
     */
    public async getNotificationText(): Promise<string | null> {
        const locator = this.page.locator(this.notificationMessageLocator).last();
        try {
            await locator.waitFor({ state: 'visible', timeout: WAIT_MEDIUM_MS });
        } catch {
            logger.info('Notification not visible, returning null');

            return null;
        }
        const text = await locator.textContent();
        const normalized = text?.replace(/\u00a0/g, ' ') ?? null;
        logger.info(`Notification text: ${normalized}`);

        return normalized;
    }

    /**
     * Wait until a notification message containing the expected text appears.
     * The extension shows one notification at a time and hides it after ~5 s, so
     * this waits for the new message instead of reading the current one.
     * Playwright normalizes whitespace (including U+00A0) in hasText matching.
     *
     * @param expectedText Text the notification message should contain.
     * @param timeoutMs Maximum time to wait (default: WAIT_LONG_MS).
     *
     * @returns True if a matching notification appeared within the timeout.
     */
    public async waitForNotificationText(
        expectedText: string,
        timeoutMs: number = WAIT_LONG_MS,
    ): Promise<boolean> {
        try {
            await this.page
                .locator(this.notificationMessageLocator)
                .filter({ hasText: expectedText })
                .first()
                .waitFor({ state: 'visible', timeout: timeoutMs });
            logger.info(`Notification with text "${expectedText}" appeared`);

            return true;
        } catch {
            logger.warn(`Notification with text "${expectedText}" did not appear`);

            return false;
        }
    }

    /**
     * Check if a notification (snackbar) is visible.
     *
     * @returns True if the last notification item is visible.
     */
    public async isNotificationVisible(): Promise<boolean> {
        const isVisible = await this.page
            .locator(this.notificationItemLocator)
            .last()
            .isVisible()
            .catch(() => false);
        logger.info(`Notification visible: ${isVisible}`);

        return isVisible;
    }

    /**
     * Get the text of the action button in the visible notification.
     *
     * @returns Trimmed action button text or null if there is no visible action.
     */
    public async getNotificationActionText(): Promise<string | null> {
        const locator = this.page
            .locator(this.notificationItemLocator)
            .last()
            .locator(this.notificationActionLocator);
        const isVisible = await locator.isVisible().catch(() => false);
        if (!isVisible) {
            logger.info('Notification action not visible, returning null');

            return null;
        }
        const text = await locator.textContent();
        const actionText = text?.trim() ?? null;
        logger.info(`Notification action text: ${actionText}`);

        return actionText;
    }

    /**
     * Hover the visible notification to pause its auto-dismiss timer.
     * The notification is dismissed 5 s after mount and hovering pauses that
     * timer, so the action can be asserted and clicked without a race.
     */
    public async hoverNotification(): Promise<void> {
        await this.page.locator(this.notificationItemLocator).last().hover();
        logger.info('Notification hovered, auto-dismiss timer paused');
    }

    /**
     * Click the action button of the visible notification.
     *
     * @param actionText Exact action button text (e.g. 'Open settings', 'Undo').
     */
    public async clickNotificationAction(actionText: string): Promise<void> {
        await this.page
            .locator(this.notificationItemLocator)
            .last()
            .getByRole('button', { name: actionText, exact: true })
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Notification action "${actionText}" clicked`);
    }

    /**
     * Wait until the notification is removed from the DOM.
     *
     * @param timeoutMs Maximum time to wait (default: WAIT_MEDIUM_MS).
     */
    public async waitForNotificationToDisappear(timeoutMs: number = WAIT_MEDIUM_MS): Promise<void> {
        await this.page
            .locator(this.notificationItemLocator)
            .last()
            .waitFor({ state: 'detached', timeout: timeoutMs });
        logger.info('Notification disappeared');
    }

    /**
     * Delete all profiles except Default.
     * Leaves only the Default profile in the list.
     */
    public async deleteAllNonDefaultProfiles(): Promise<void> {
        await this.goBackToList();
        const names = await this.getAllProfileNames();
        const failed: string[] = [];
        for (let i = 0; i < names.length; i += 1) {
            const name = names[i];
            if (name && name !== 'Default') {
                try {
                    // eslint-disable-next-line no-await-in-loop
                    await this.deleteProfile(name);
                } catch (e) {
                    logger.error(`Failed to delete profile "${name}": ${e}`);
                    failed.push(name);
                }
            }
        }
        if (failed.length > 0) {
            throw new Error(
                `Cleanup failed, profiles still present: ${failed.join(', ')}`,
            );
        }
        logger.info('Cleanup: all non-Default profiles deleted');
    }

    /**
     * Click a profile's forward arrow / link to open detail page.
     *
     * @param name Profile display name.
     */
    public async openProfileDetail(name: string): Promise<void> {
        await clickForTarget(this.page.getByRole('link', { name, exact: true }));
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Go back from profile detail to the profiles list.
     */
    public async goBackToList(): Promise<void> {
        if (!(await this.isBackButtonVisible())) {
            return;
        }
        await clickForTarget(this.page.locator(this.backButtonLocator));
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Check if the back button is visible (on profile detail page).
     *
     * @returns True if the back button is visible.
     */
    public async isBackButtonVisible(): Promise<boolean> {
        return this.page.locator(this.backButtonLocator).isVisible();
    }

    /**
     * Get the profile name shown on the profile detail page.
     * The title back button renders the name of the opened profile.
     *
     * @returns Trimmed profile name or null when the detail page is not open.
     */
    public async getProfileDetailName(): Promise<string | null> {
        const locator = this.page.locator(this.backButtonLocator);
        const isVisible = await locator.isVisible().catch(() => false);
        if (!isVisible) {
            logger.info('Profile detail name not visible, returning null');

            return null;
        }
        const text = await locator.textContent();
        const name = text?.trim() ?? null;
        logger.info(`Profile detail name: ${name}`);

        return name;
    }

    /**
     * Get the description text of a controls row by its title.
     *
     * @param title Row title text (e.g. 'Location', 'DNS server', 'Exclusions').
     *
     * @returns Description text or null if not found.
     */
    public async getControlDescription(title: string): Promise<string | null> {
        return this.page
            .locator(this.controlsLocator)
            .filter({ has: this.page.getByText(title, { exact: true }) })
            .locator(this.controlsDescriptionLocator)
            .textContent();
    }

    /**
     * Check if a controls row with the given title is visible on the settings
     * page.
     *
     * @param title Row title text (e.g. 'Theme', 'Exclusions').
     *
     * @returns True if the row is visible.
     */
    public async isControlsRowVisible(title: string): Promise<boolean> {
        return this.page
            .locator(this.controlsLocator)
            .filter({ has: this.page.getByText(title, { exact: true }) })
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Find the index of a settings row by its title text.
     *
     * @param title Row title text in the current UI language.
     *
     * @returns Zero-based row index or -1 when the row is not found.
     */
    public async findControlsRowIndexByTitle(title: string): Promise<number> {
        const index = await this.page.locator(this.controlsLocator).evaluateAll(
            (rows, expectedTitle) => rows.findIndex((row) => {
                const titleElement = row.querySelector('.controls__title');

                return (titleElement?.textContent ?? '').trim() === expectedTitle;
            }),
            title,
        );
        logger.info(`Controls row "${title}" index: ${index}`);

        return index;
    }

    /**
     * Get the title of a settings row by its index.
     *
     * @param index Zero-based row index.
     *
     * @returns Trimmed row title or an empty string when the row has no title.
     */
    private async getControlsRowTitleByIndex(index: number): Promise<string> {
        const title = await this.page
            .locator(this.controlsLocator)
            .nth(index)
            .locator('.controls__title')
            .textContent()
            .catch(() => null);

        return title?.trim() ?? '';
    }

    /**
     * Wait until a settings row shows the expected title.
     * Row titles are relabelled asynchronously after a language switch.
     *
     * @param index Zero-based row index.
     * @param expected Expected row title in the current UI language.
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns Last row title that was read.
     */
    public async waitForControlsRowTitleByIndex(
        index: number,
        expected: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<string> {
        const deadline = Date.now() + timeoutMs;
        let title = await this.getControlsRowTitleByIndex(index);
        while (title !== expected && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_MEDIUM_MS);
            // eslint-disable-next-line no-await-in-loop
            title = await this.getControlsRowTitleByIndex(index);
        }

        return title;
    }

    /**
     * Get the selected value of a select row by its index.
     *
     * @param index Zero-based row index.
     *
     * @returns Trimmed selected value or an empty string when the row has no
     * select.
     */
    public async getControlsRowSelectValueByIndex(index: number): Promise<string> {
        const value = await this.page
            .locator(this.controlsLocator)
            .nth(index)
            .locator(this.languageSelectValueLocator)
            .textContent()
            .catch(() => null);

        return value?.trim() ?? '';
    }

    /**
     * Wait until a select row shows the expected selected value.
     * The row value is re-rendered asynchronously after a language switch.
     *
     * @param index Zero-based row index.
     * @param expected Expected selected value in the current UI language.
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns Last selected value that was read.
     */
    public async waitForControlsRowSelectValueByIndex(
        index: number,
        expected: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<string> {
        const deadline = Date.now() + timeoutMs;
        let value = await this.getControlsRowSelectValueByIndex(index);
        while (value !== expected && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_MEDIUM_MS);
            // eslint-disable-next-line no-await-in-loop
            value = await this.getControlsRowSelectValueByIndex(index);
        }

        return value;
    }

    /**
     * Get the value of the state block of a settings row.
     * Rows such as Quick connect render their helper text and the current value
     * in the same description, so the value is read from its own element.
     *
     * @param index Zero-based row index.
     *
     * @returns Trimmed state value or an empty string when the row has no state
     * block.
     */
    private async getControlsRowStateByIndex(index: number): Promise<string> {
        const value = await this.page
            .locator(this.controlsLocator)
            .nth(index)
            .locator('.controls__state')
            .textContent()
            .catch(() => null);

        return value?.trim() ?? '';
    }

    /**
     * Wait until the Quick connect row shows the expected country.
     * The locations are reloaded with the new language, so the country name in
     * the row updates asynchronously after a language switch.
     *
     * @param index Zero-based index of the Quick connect row.
     * @param expectedCountry Expected country name in the current UI language.
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns Last row value that was read.
     */
    public async waitForControlsRowCountryByIndex(
        index: number,
        expectedCountry: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<string> {
        const deadline = Date.now() + timeoutMs;
        let value = await this.getControlsRowStateByIndex(index);
        let country = value.split(',')[0]?.trim() ?? '';
        while (country !== expectedCountry && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_MEDIUM_MS);
            // eslint-disable-next-line no-await-in-loop
            value = await this.getControlsRowStateByIndex(index);
            country = value.split(',')[0]?.trim() ?? '';
        }
        logger.info(`Quick connect row value "${value}", expected country "${expectedCountry}"`);

        return value;
    }

    /**
     * Select an option in the language select of a settings row.
     *
     * @param index Zero-based index of the Language row.
     * @param label Exact language label to select.
     */
    public async selectLanguageByRowIndex(index: number, label: string): Promise<void> {
        const row = this.page.locator(this.controlsLocator).nth(index);
        // The closed list stays in the DOM with opacity 0, so Playwright still
        // reports it as visible: the open state is exposed by .select--active.
        const isOpen = (await row.locator('.select--active').count()) > 0;
        if (!isOpen) {
            await clickForTarget(row.locator(this.languageSelectButtonLocator));
            await sleep(WAIT_SHORT_MS);
        }
        const optionTexts = await row.locator(this.languageSelectOptionLocator).allTextContents();
        const optionIndex = optionTexts.findIndex((text) => text.trim() === label);
        if (optionIndex < 0) {
            throw new Error(`Language option "${label}" is not found in the select list`);
        }
        await clickForTarget(row.locator(this.languageSelectOptionLocator).nth(optionIndex));
        await sleep(WAIT_MEDIUM_MS);
        logger.info(`Language "${label}" selected`);
    }

    /**
     * Get the label of the General link in the settings sidebar.
     *
     * @returns Trimmed label of the first sidebar link.
     */
    private async getSidebarSettingsLabel(): Promise<string> {
        const label = await this.page
            .locator(this.sidebarSettingsLinkLabelLocator)
            .first()
            .textContent()
            .catch(() => null);

        return label?.trim() ?? '';
    }

    /**
     * Wait until the settings sidebar shows the expected label.
     * The sidebar is relabelled asynchronously after a language switch.
     *
     * @param expected Expected sidebar label in the current UI language.
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns Last sidebar label that was read.
     */
    public async waitForSidebarSettingsLabel(
        expected: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<string> {
        const deadline = Date.now() + timeoutMs;
        let label = await this.getSidebarSettingsLabel();
        while (label !== expected && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_MEDIUM_MS);
            // eslint-disable-next-line no-await-in-loop
            label = await this.getSidebarSettingsLabel();
        }

        return label;
    }

    /**
     * Read the selected interface language from the extension storage.
     *
     * @returns Stored language code or null when the setting is not saved yet.
     */
    public async getLanguageFromStorage(): Promise<string | null> {
        const language = await this.page.evaluate(async (keys) => {
            const data = await chrome.storage.local.get(keys.storageKey);
            // This is the extension's own storage, read through page.evaluate
            const settings = data[keys.storageKey] as Record<string, unknown> | undefined;
            const value = settings?.[keys.settingKey];

            return typeof value === 'string' ? value : null;
        }, { storageKey: SETTINGS_STORAGE_KEY, settingKey: SELECTED_LANGUAGE_SETTING });
        logger.info(`Stored interface language: ${language}`);

        return language;
    }

    /**
     * Wait until the extension storage holds the expected interface language.
     *
     * @param expected Expected language code.
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns Last stored language code that was read.
     */
    public async waitForLanguageInStorage(
        expected: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<string | null> {
        const deadline = Date.now() + timeoutMs;
        let language = await this.getLanguageFromStorage();
        while (language !== expected && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_SHORT_MS);
            // eslint-disable-next-line no-await-in-loop
            language = await this.getLanguageFromStorage();
        }
        const matched = language === expected;
        logger.info(`Stored interface language "${language}", expected "${expected}": ${matched}`);

        return language;
    }

    /**
     * Open the Help improve AdGuard VPN modal by clicking the link in the row
     * description.
     *
     * @param rowIndex Zero-based index of the Help improve AdGuard VPN row.
     */
    public async openHelpUsImproveModal(rowIndex: number): Promise<void> {
        await this.page
            .locator(this.controlsLocator)
            .nth(rowIndex)
            .locator('a.link')
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Help us improve modal opened');
    }

    /**
     * Check if the Help improve AdGuard VPN modal is visible.
     *
     * @returns True if the modal is opened.
     */
    public async isHelpUsImproveModalVisible(): Promise<boolean> {
        return this.page
            .locator(this.helpUsImproveModalLocator)
            .isVisible()
            .catch(() => false);
    }

    /**
     * Get the title of the Help improve AdGuard VPN modal.
     *
     * @returns Trimmed modal title in the current UI language.
     */
    public async getHelpUsImproveModalTitle(): Promise<string> {
        const title = await this.page
            .locator(this.helpUsImproveModalTitleLocator)
            .textContent()
            .catch(() => null);

        return title?.trim() ?? '';
    }

    /**
     * Get the text of the confirm button in the Help improve AdGuard VPN modal.
     *
     * @returns Trimmed button text in the current UI language.
     */
    public async getHelpUsImproveModalButtonText(): Promise<string> {
        const text = await this.page
            .locator(this.helpUsImproveModalButtonLocator)
            .first()
            .textContent()
            .catch(() => null);

        return text?.trim() ?? '';
    }

    /**
     * Close the Help improve AdGuard VPN modal via the X button.
     */
    public async closeHelpUsImproveModal(): Promise<void> {
        await this.page
            .locator(this.helpUsImproveModalLocator)
            .locator(this.modalCloseButtonLocator)
            .click();
        await sleep(WAIT_MEDIUM_MS);
        logger.info('Help us improve modal closed');
    }

    /**
     * Check if the General settings section title is visible on the settings page.
     *
     * @returns True if the General settings section is displayed.
     */
    public async isGeneralSettingsSectionVisible(): Promise<boolean> {
        return this.page
            .getByText('General settings', { exact: true })
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Get the description text of the General settings section.
     * Non-breaking spaces are normalized to regular spaces.
     *
     * @returns Section description text or null if not found.
     */
    public async getGeneralSectionDescription(): Promise<string | null> {
        const text = await this.page
            .locator(this.generalSectionTitleLocator, { hasText: 'General settings' })
            .locator(this.generalSectionSubtitleLocator)
            .textContent()
            .catch(() => null);

        return text?.replace(/\u00a0/g, ' ').trim() ?? null;
    }

    /**
     * Check if a switch toggle is active by its row title.
     *
     * @param title Row title text (e.g. 'Block WebRTC').
     *
     * @returns True if the switch has the switch--active class.
     */
    public async isSwitchActive(title: string): Promise<boolean> {
        return this.page
            .locator(this.controlsLocator)
            .filter({ has: this.page.getByText(title, { exact: true }) })
            .locator(this.switchLocator)
            .evaluate((el) => el.classList.contains('switch--active'));
    }

    /**
     * Wait until the Quick connect screen is opened after clicking the Quick
     * connect row. The screen URL contains the /location route.
     */
    public async waitForQuickConnectScreen(): Promise<void> {
        await this.page.waitForURL(/#profiles\/.+\/location/);
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Check if the Quick connect screen title is visible.
     *
     * @returns True if the title is displayed.
     */
    public async isQuickConnectTitleVisible(): Promise<boolean> {
        return this.page
            .getByText('Quick connect', { exact: true })
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check if the Quick connect screen search field is visible.
     *
     * @returns True if the search field is displayed.
     */
    public async isQuickConnectSearchVisible(): Promise<boolean> {
        return this.page
            .locator(this.quickConnectSearchInputLocator)
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check if a quick connect strategy radio is visible.
     *
     * @param title Radio title text (e.g. 'Fastest location').
     *
     * @returns True if the radio is displayed.
     */
    public async isQuickConnectStrategyVisible(title: string): Promise<boolean> {
        return this.page
            .locator(this.quickConnectRadioLocator)
            .filter({ hasText: title })
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Check if a quick connect radio description is visible.
     *
     * @param text Description text (e.g. 'Automatically connect to the fastest
     * location').
     *
     * @returns True if the description is displayed.
     */
    public async isQuickConnectDescriptionVisible(text: string): Promise<boolean> {
        return this.page
            .getByText(text, { exact: true })
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Type text into the Quick connect screen search field.
     *
     * @param text Search text to enter.
     */
    public async fillQuickConnectSearch(text: string): Promise<void> {
        await this.page.locator(this.quickConnectSearchInputLocator).fill(text);
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Clear the Quick connect screen search field.
     */
    public async clearQuickConnectSearch(): Promise<void> {
        await this.page.locator(this.quickConnectSearchInputLocator).fill('');
        await sleep(WAIT_SHORT_MS);
    }

    /**
     * Click the back arrow on the Quick connect screen to return to the page it
     * was opened from.
     */
    public async goBackFromQuickConnect(): Promise<void> {
        await clickForTarget(this.page.locator(this.backButtonLocator));
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Click a quick connect strategy radio (Fastest location or Last used
     * location).
     *
     * @param title Radio title text (e.g. 'Fastest location').
     */
    public async selectQuickConnectStrategy(title: string): Promise<void> {
        await clickForTarget(this.page
            .locator(this.quickConnectRadioLocator)
            .filter({ hasText: title }));
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Check if a quick connect strategy radio is selected.
     *
     * @param title Radio title text (e.g. 'Fastest location').
     *
     * @returns True if the radio has the radio--active class.
     */
    private async isQuickConnectStrategySelected(title: string): Promise<boolean> {
        return this.page
            .locator(this.quickConnectActiveRadioLocator)
            .filter({ hasText: title })
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Wait until a quick connect strategy radio is selected.
     * The radio--active class updates asynchronously after clicking the radio.
     *
     * @param title Radio title text (e.g. 'Fastest location').
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns True if the radio gets the radio--active class within the timeout.
     */
    public async waitForQuickConnectStrategySelected(
        title: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<boolean> {
        const deadline = Date.now() + timeoutMs;
        let selected = await this.isQuickConnectStrategySelected(title);
        while (!selected && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_MEDIUM_MS);
            // eslint-disable-next-line no-await-in-loop
            selected = await this.isQuickConnectStrategySelected(title);
        }

        return selected;
    }

    /**
     * Click a specific location radio on the Quick connect screen.
     *
     * @param country Country name (e.g. 'Germany').
     * @param city City name (e.g. 'Berlin').
     */
    public async selectQuickConnectLocation(country: string, city: string): Promise<void> {
        await clickForTarget(this.page
            .locator(this.quickConnectRadioLocator)
            .filter({ hasText: country })
            .filter({ hasText: city }));
        await sleep(WAIT_MEDIUM_MS);
    }

    /**
     * Check if a specific location radio is selected on the Quick connect screen.
     *
     * @param country Country name (e.g. 'Germany').
     * @param city City name (e.g. 'Berlin').
     *
     * @returns True if the location radio has the radio--active class.
     */
    private async isQuickConnectLocationSelected(country: string, city: string): Promise<boolean> {
        return this.page
            .locator(this.quickConnectActiveRadioLocator)
            .filter({ hasText: country })
            .filter({ hasText: city })
            .first()
            .isVisible()
            .catch(() => false);
    }

    /**
     * Wait until a specific location radio is selected on the Quick connect
     * screen. The radio--active class updates asynchronously after clicking the
     * radio.
     *
     * @param country Country name (e.g. 'Germany').
     * @param city City name (e.g. 'Berlin').
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns True if the location radio gets the radio--active class within the
     * timeout.
     */
    public async waitForQuickConnectLocationSelected(
        country: string,
        city: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<boolean> {
        const deadline = Date.now() + timeoutMs;
        let selected = await this.isQuickConnectLocationSelected(country, city);
        while (!selected && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_MEDIUM_MS);
            // eslint-disable-next-line no-await-in-loop
            selected = await this.isQuickConnectLocationSelected(country, city);
        }

        return selected;
    }

    /**
     * Get the number of location radios on the Quick connect screen.
     * The two strategy radios (Fastest location, Last used location) are not
     * counted.
     *
     * @returns Number of displayed location entries.
     */
    public async getQuickConnectLocationCount(): Promise<number> {
        return this.page
            .locator(this.quickConnectRadioLocator)
            .evaluateAll((labels) => labels.filter((label) => {
                const text = label.textContent ?? '';

                return !text.includes('Fastest location') && !text.includes('Last used location');
            }).length);
    }

    /**
     * Wait until at least one location is displayed in the Quick connect list.
     * The locations are fetched asynchronously after the screen opens.
     *
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns True if locations are displayed within the timeout.
     */
    public async waitForQuickConnectLocationsLoaded(
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<boolean> {
        const deadline = Date.now() + timeoutMs;
        let count = await this.getQuickConnectLocationCount();
        while (count === 0 && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_MEDIUM_MS);
            // eslint-disable-next-line no-await-in-loop
            count = await this.getQuickConnectLocationCount();
        }

        return count > 0;
    }

    /**
     * Check if the Quick connect screen shows the empty state text.
     *
     * @returns True if the "Locations not found" empty state is displayed.
     */
    public async isQuickConnectEmptyStateVisible(): Promise<boolean> {
        return this.page
            .getByText('Locations not found', { exact: true })
            .isVisible()
            .catch(() => false);
    }

    /**
     * Wait until the Quick connect row on the settings page shows the expected
     * value. The row value updates asynchronously after selecting a quick connect
     * option.
     *
     * @param expected Expected row value text (e.g. 'Fastest location', 'Germany,
     * Berlin').
     * @param timeoutMs Maximum time to wait (default: WAIT_EXTRA_LONG_MS).
     *
     * @returns True if the row shows the expected value within the timeout.
     */
    public async waitForQuickConnectRowValue(
        expected: string,
        timeoutMs: number = WAIT_EXTRA_LONG_MS,
    ): Promise<boolean> {
        const deadline = Date.now() + timeoutMs;
        let description = await this.getControlDescription('Quick connect');
        while ((!description || !description.includes(expected)) && Date.now() < deadline) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(WAIT_MEDIUM_MS);
            // eslint-disable-next-line no-await-in-loop
            description = await this.getControlDescription('Quick connect');
        }

        return !!description && description.includes(expected);
    }

    /**
     * Create a ProfilesPage by navigating directly to options.html.
     *
     * @param context Playwright browser context.
     * @param extensionId Extension ID.
     *
     * @returns New ProfilesPage instance with the page navigated to options.html.
     */
    public static async create(context: BrowserContext, extensionId: string): Promise<ProfilesPage> {
        const page = await context.newPage();
        const profilesPage = new ProfilesPage(page, extensionId);
        await profilesPage.goto();

        return profilesPage;
    }
}
