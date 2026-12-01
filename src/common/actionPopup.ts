import browser from 'webextension-polyfill';

import { log } from './logger';

/**
 * Wrapper for the browser action popup API.
 */
export interface ActionPopupInterface {
    /**
     * Opens the action popup in the focused window. Best effort: a refusal is not an error.
     */
    open(): Promise<void>;
}

class ActionPopup implements ActionPopupInterface {
    /**
     * @inheritdoc
     */
    public async open(): Promise<void> {
        // Chromium adds `openPopup` in 118 and opens it to every extension only in 127, Firefox
        // needs a gesture before 149: a call is often refused, which is not an error (see the catch)
        if (typeof browser.action?.openPopup !== 'function') {
            log.debug('[vpn.ActionPopup.open]: browser.action.openPopup is not available');
            return;
        }

        try {
            // No arguments: the popup can only be shown in the focused window anyway
            await browser.action.openPopup();
        } catch (e) {
            // A rejection is not necessarily an `Error`, so it is logged as is
            log.debug('[vpn.ActionPopup.open]: unable to open the popup: ', e);
        }
    }
}

export const actionPopup = new ActionPopup();
