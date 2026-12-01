/**
 * State of the desktop app promotion — the Download app dialog and the menu
 * indicator. Both promote the same app to the same audience, and the menu indicator depends
 * on what the user did in the dialog, so one service owns both.
 *
 * The state is owned by the background (`desktopAppPromo` service), because it must
 * survive the popup being closed.
 */
export interface DesktopAppPromoState {
    /**
     * Number of successful connections counted for this promotion.
     *
     * The promotion keeps its own counter: the connections a user made before the
     * promotion existed are not counted, so a long-time user does not get the
     * dialog and the indicator without making new connections.
     */
    connections: number;

    /**
     * Whether the user already acted on the Download app dialog.
     */
    isDialogDismissed: boolean;

    /**
     * Whether the user pressed Download in the dialog.
     *
     * A user who already agreed to install the desktop app does not need the menu
     * indicator leading to the comparison page.
     */
    isDownloadClicked: boolean;

    /**
     * Number of menu openings registered while the indicator was visible.
     */
    menuOpens: number;

    /**
     * Whether the menu indicator was dismissed. A dismissed indicator is never shown again.
     */
    isIndicatorHidden: boolean;
}

/**
 * What the popup needs to know about the promotion.
 *
 * The verdict is computed in the background because it depends on the connections
 * counter, which only the background owns. The counters and the stored flags stay
 * there as well, so the popup cannot write a partial record back.
 */
export interface DesktopAppPromoStatus {
    /**
     * Whether the indicator is due for this user, ignoring the plan and the OS.
     */
    isIndicatorActive: boolean;
}

/**
 * Action the user performed in the Download app dialog.
 *
 * The action is sent with the "dialog is done" message, so the background can tell
 * the three outcomes apart: the download link is an explicit interest in the
 * desktop app, while the comparison link and the cross are not.
 */
export enum DownloadAppDialogAction {
    /**
     * The user pressed the Download button.
     */
    Download = 'download',

    /**
     * The user opened the "Why get the desktop app?" comparison page.
     */
    Compare = 'compare',

    /**
     * The user closed the dialog with the cross or Esc.
     */
    Close = 'close',
}

/**
 * Number of successful connections after which the Download app dialog is shown.
 */
export const DESKTOP_APP_PROMO_DIALOG_CONNECTIONS = 2;

/**
 * Number of successful connections after which the menu indicator is shown.
 */
export const DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS = 5;

/**
 * Number of menu openings after which an indicator that was not clicked is hidden.
 */
export const DESKTOP_APP_PROMO_INDICATOR_MENU_OPENS = 5;

/**
 * Promo state of a user who has not done anything yet.
 */
export const DEFAULT_DESKTOP_APP_PROMO_STATE: DesktopAppPromoState = {
    connections: 0,
    isDialogDismissed: false,
    isDownloadClicked: false,
    menuOpens: 0,
    isIndicatorHidden: false,
};

/**
 * Checks whether the menu indicator should be shown, ignoring the user's plan and OS.
 *
 * @param state Promo state.
 * @param successfulConnections Number of successful connections counted so far.
 *
 * @returns True if the indicator is due, false otherwise.
 */
export const isDesktopAppPromoIndicatorActive = (
    state: DesktopAppPromoState,
    successfulConnections: number,
): boolean => {
    return successfulConnections >= DESKTOP_APP_PROMO_INDICATOR_CONNECTIONS
        && !state.isIndicatorHidden
        && !state.isDownloadClicked;
};
