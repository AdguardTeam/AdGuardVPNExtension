import { type BrowserContext } from 'playwright';

import { VpnPopupPage } from '../pages/vpn-popup-page';
import { logger } from '../utils/logger';

/**
 * Ensure the VPN is disconnected before a test starts (defensive state restore
 * for the sequential suite). If a previous test failed and left the VPN
 * connected, disconnect it so the next test starts from the expected
 * disconnected state.
 *
 * @param context Playwright browser context.
 * @param extensionId The loaded extension ID.
 */
export async function ensureVpnDisconnected(
    context: BrowserContext,
    extensionId: string,
): Promise<void> {
    let popupPage: VpnPopupPage | null = null;
    try {
        popupPage = await VpnPopupPage.create(context, extensionId);
        await popupPage.bringToFront();
        await popupPage.dismissRateModalIfVisible();
        // The popup renders the skeleton placeholder first, where the Disconnect
        // button is missing: wait for the real main screen so the instant
        // isVisible() check does not miss a connected VPN.
        await popupPage.waitForMainScreen();
        const isDisconnectVisible = await popupPage.page
            .getByText(popupPage.disconnectButtonLocator, { exact: true })
            .isVisible();
        if (isDisconnectVisible) {
            logger.info(
                '[vpn.connection]: Defensive cleanup: VPN was left connected by a previous test, disconnecting',
            );
            await popupPage.disconnect();
        }
    } catch (error: unknown) {
        // The popup may show the login screen (before the login test) instead of
        // Connect/Disconnect, or the extension may still be loading. The test
        // itself handles the login/connect flow, so this is not a failure.
        logger.info(
            '[vpn.connection]: Defensive VPN disconnect skipped: '
            + `${error instanceof Error ? error.message : String(error)}`,
        );
    } finally {
        if (popupPage) {
            await popupPage.close().catch((closeError: unknown) => {
                logger.info(
                    '[vpn.connection]: Defensive popup close skipped: '
                    + `${closeError instanceof Error ? closeError.message : String(closeError)}`,
                );
            });
        }
    }
}
