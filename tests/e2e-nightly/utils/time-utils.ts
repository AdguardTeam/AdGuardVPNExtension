/**
 * Resolves after the given number of milliseconds.
 *
 * @param milliseconds Delay in milliseconds.
 *
 * @returns Promise that resolves after the delay.
 */
export const sleep = (milliseconds: number): Promise<void> => new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
});

/**
 * Delay before keyboard-driven actions.
 */
export const WAIT_KEYBOARD_MS = 150;

/**
 * Delay after a toggle switch was clicked.
 */
export const WAIT_TOGGLE_MS = 500;

/**
 * Short delay for polling and UI settle checks.
 */
export const WAIT_SHORT_MS = 1000;

/**
 * Delay after an action whose result appears with a visible delay.
 */
export const WAIT_MEDIUM_MS = 1500;

/**
 * Delay after a standard UI action.
 */
export const WAIT_STANDARD_MS = 2000;

/**
 * Delay after a standard UI action that opens an additional panel.
 */
export const WAIT_EXTENDED_STANDARD_MS = 3000;

/**
 * Delay after an action that triggers a longer background operation.
 */
export const WAIT_LONG_MS = 4500;

/**
 * Delay after the browser was launched with the extension.
 */
export const WAIT_EXTRA_LONG_MS = 10_000;

/**
 * Delay after the extension build was loaded by the browser.
 */
export const WAIT_EXTENSION_LOAD_MS = 20_000;

/**
 * Timeout for the extension service worker to register after a Chromium launch.
 */
export const WAIT_SERVICE_WORKER_MS = 60_000;

/**
 * Timeout for a step that waits for a long-running operation.
 */
export const WAIT_LONG_WAIT_MS = 3 * 60 * 1000;

/**
 * Timeout for the VPN to be established or torn down, including the test page
 * reporting the expected status.
 */
export const WAIT_VPN_CONNECTION_MS = 60_000;

/**
 * Timeout for a session to become ready before a test: six minutes.
 */
export const SESSION_READY_TIMEOUT_MS = 6 * 60 * 1000;

/**
 * Global test timeout: 20 minutes.
 */
export const TEST_TIMEOUT_MS = 20 * 60 * 1000;
