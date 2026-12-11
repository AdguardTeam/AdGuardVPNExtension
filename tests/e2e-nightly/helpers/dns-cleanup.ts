import { type BrowserContext } from 'playwright';

import { VpnSettingsPage } from '../pages/vpn-settings-page';

import { ensureVpnDisconnected } from './vpn-connection';

/**
 * Puts the DNS server back to Default, so a DNS test leaves no server behind
 * for the following tests and for its own retry.
 *
 * @param context Playwright browser context.
 * @param extensionId The loaded extension ID.
 */
export async function resetDnsToDefault(context: BrowserContext, extensionId: string): Promise<void> {
    await ensureVpnDisconnected(context, extensionId);
    const settingsPage = await VpnSettingsPage.navigateFromPopup(context, extensionId);
    try {
        await settingsPage.navigateToTab(settingsPage.generalTabLocator);
        await settingsPage.enableDefaultDns();
    } finally {
        await settingsPage.close();
    }
}
