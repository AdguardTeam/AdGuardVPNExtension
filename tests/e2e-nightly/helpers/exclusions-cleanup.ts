import { type BrowserContext } from 'playwright';

import { ExclusionsPage } from '../pages/exclusions-page';
import { VpnPopupPage } from '../pages/vpn-popup-page';
import { logger } from '../utils/logger';

import { ensureVpnDisconnected } from './vpn-connection';

/**
 * Remove all exclusions and close the exclusions page, then disconnect VPN and close the popup.
 *
 * @param exclusionsPage ExclusionsPage instance.
 * @param popupPage VpnPopupPage instance.
 */
export async function cleanupRemoveAndDisconnect(
    exclusionsPage: ExclusionsPage,
    popupPage: VpnPopupPage,
): Promise<void> {
    await exclusionsPage.bringToFront();
    await exclusionsPage.removeAllWebsitesIfAny();
    await exclusionsPage.close();
    await popupPage.bringToFront();
    await popupPage.disconnect();
    logger.step('VPN disconnected, state restored');
    await popupPage.close();
}

/**
 * Remove all exclusions and close the exclusions page, then disconnect VPN via a newly created popup.
 *
 * @param exclusionsPage ExclusionsPage instance.
 * @param context Playwright browser context.
 * @param extensionId Extension ID.
 */
export async function cleanupRemoveAndDisconnectNewPopup(
    exclusionsPage: ExclusionsPage,
    context: BrowserContext,
    extensionId: string,
): Promise<void> {
    await exclusionsPage.bringToFront();
    await exclusionsPage.removeAllWebsitesIfAny();
    await exclusionsPage.close();
    const cleanupPopup = await VpnPopupPage.create(context, extensionId);
    await cleanupPopup.disconnect();
    logger.step('VPN disconnected, state restored');
    await cleanupPopup.close();
}

/**
 * Navigate back from subdomain group twice, remove all exclusions and close the exclusions page.
 *
 * @param exclusionsPage ExclusionsPage instance.
 */
export async function cleanupGoBackAndRemove(
    exclusionsPage: ExclusionsPage,
): Promise<void> {
    await exclusionsPage.bringToFront();
    await exclusionsPage.goBackFromGroup();
    await exclusionsPage.goBackFromGroup();
    await exclusionsPage.removeAllWebsitesIfAny();
    await exclusionsPage.close();
}

/**
 * Switch to selective mode, remove all exclusions, switch back to regular mode,
 * close the exclusions page, then disconnect VPN and close the popup.
 *
 * @param exclusionsPage ExclusionsPage instance.
 * @param popupPage VpnPopupPage instance.
 */
export async function cleanupSelectiveModeRemoveAndDisconnect(
    exclusionsPage: ExclusionsPage,
    popupPage: VpnPopupPage,
): Promise<void> {
    await exclusionsPage.bringToFront();
    await exclusionsPage.switchToSelectiveMode();
    await exclusionsPage.removeAllWebsitesIfAny();
    await exclusionsPage.switchToRegularMode();
    await exclusionsPage.close();
    await popupPage.bringToFront();
    await popupPage.disconnect();
    logger.step('VPN disconnected, state restored');
    await popupPage.close();
}

/**
 * Remove all exclusions, switch to regular mode, close the exclusions page,
 * then disconnect VPN and close the popup.
 *
 * @param exclusionsPage ExclusionsPage instance.
 * @param popupPage VpnPopupPage instance.
 */
export async function cleanupSwitchRegularRemoveAndDisconnect(
    exclusionsPage: ExclusionsPage,
    popupPage: VpnPopupPage,
): Promise<void> {
    await exclusionsPage.bringToFront();
    await exclusionsPage.removeAllWebsitesIfAny();
    await exclusionsPage.switchToRegularMode();
    await exclusionsPage.close();
    await popupPage.bringToFront();
    await popupPage.disconnect();
    logger.step('VPN disconnected, state restored');
    await popupPage.close();
}

/**
 * Remove all exclusions, switch to regular mode, close the exclusions page,
 * then disconnect VPN via a newly created popup.
 *
 * @param exclusionsPage ExclusionsPage instance.
 * @param context Playwright browser context.
 * @param extensionId Extension ID.
 */
export async function cleanupSwitchRegularRemoveAndDisconnectNewPopup(
    exclusionsPage: ExclusionsPage,
    context: BrowserContext,
    extensionId: string,
): Promise<void> {
    await exclusionsPage.bringToFront();
    await exclusionsPage.removeAllWebsitesIfAny();
    await exclusionsPage.switchToRegularMode();
    await exclusionsPage.close();
    const cleanupPopup = await VpnPopupPage.create(context, extensionId);
    await cleanupPopup.disconnect();
    logger.step('VPN disconnected, state restored');
    await cleanupPopup.close();
}

/**
 * Navigate back from subdomain group twice, remove all exclusions,
 * switch to regular mode and close the exclusions page.
 *
 * @param exclusionsPage ExclusionsPage instance.
 */
export async function cleanupGoBackSwitchRegularAndRemove(
    exclusionsPage: ExclusionsPage,
): Promise<void> {
    await exclusionsPage.bringToFront();
    await exclusionsPage.goBackFromGroup();
    await exclusionsPage.goBackFromGroup();
    await exclusionsPage.removeAllWebsitesIfAny();
    await exclusionsPage.switchToRegularMode();
    await exclusionsPage.close();
}

/**
 * Switch to regular mode, close the exclusions page, then disconnect VPN and close the popup.
 *
 * @param exclusionsPage ExclusionsPage instance.
 * @param popupPage VpnPopupPage instance.
 */
export async function cleanupSwitchRegularAndDisconnect(
    exclusionsPage: ExclusionsPage,
    popupPage: VpnPopupPage,
): Promise<void> {
    await exclusionsPage.switchToRegularMode();
    await exclusionsPage.close();
    await popupPage.bringToFront();
    await popupPage.disconnect();
    logger.step('VPN disconnected, state restored');
    await popupPage.close();
}

/**
 * Close the exclusions page, then disconnect VPN and close the popup.
 *
 * @param exclusionsPage ExclusionsPage instance.
 * @param popupPage VpnPopupPage instance.
 */
export async function cleanupJustDisconnect(
    exclusionsPage: ExclusionsPage,
    popupPage: VpnPopupPage,
): Promise<void> {
    await exclusionsPage.close();
    await popupPage.bringToFront();
    await popupPage.disconnect();
    logger.step('VPN disconnected, state restored');
    await popupPage.close();
}

/**
 * Switch to selective mode, remove all exclusions, then switch to regular mode,
 * remove all exclusions, and close the exclusions page.
 * Use when starting from regular mode.
 *
 * @param exclusionsPage ExclusionsPage instance.
 */
export async function cleanupExclusionsBothModes(
    exclusionsPage: ExclusionsPage,
): Promise<void> {
    logger.step('=== CLEANUP ===');
    await exclusionsPage.switchToSelectiveMode();
    await exclusionsPage.removeAllWebsitesIfAny();
    logger.info('Cleanup: selective mode exclusions removed');
    await exclusionsPage.switchToRegularMode();
    await exclusionsPage.removeAllWebsitesIfAny();
    logger.info('Cleanup: regular mode exclusions removed');
    await exclusionsPage.close();
}

/**
 * Remove all exclusions in selective mode, then switch to regular mode,
 * remove all exclusions, and close the exclusions page.
 * Use when already in selective mode.
 *
 * @param exclusionsPage ExclusionsPage instance.
 */
export async function cleanupExclusionsBothModesFromSelective(
    exclusionsPage: ExclusionsPage,
): Promise<void> {
    await exclusionsPage.removeAllWebsitesIfAny();
    logger.info('Cleanup: selective mode exclusions removed');
    await exclusionsPage.switchToRegularMode();
    await exclusionsPage.removeAllWebsitesIfAny();
    logger.info('Cleanup: regular mode exclusions removed');
    await exclusionsPage.close();
}

/**
 * Brings the shared browser back to the state every exclusion test starts from:
 * VPN disconnected, both exclusion lists empty, Regular mode. Runs on a fresh
 * exclusions page, so a dialog the failed test left open cannot block it.
 *
 * @param context Playwright browser context.
 * @param extensionId Extension ID.
 */
export async function resetExclusionsState(context: BrowserContext, extensionId: string): Promise<void> {
    await ensureVpnDisconnected(context, extensionId);
    const exclusionsPage = await ExclusionsPage.create(context, extensionId);
    await cleanupExclusionsBothModes(exclusionsPage);
}
