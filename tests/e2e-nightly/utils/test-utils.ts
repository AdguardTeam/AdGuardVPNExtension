import fs from 'node:fs';
import path from 'node:path';

import { type BrowserContext, type Page } from 'playwright';

import { getReportDir, getSelectedTarget } from '../targets';

import { logger } from './logger';
import { WAIT_EXTRA_LONG_MS } from './time-utils';

/**
 * Returns the directory where failure screenshots of the selected target are
 * saved.
 *
 * @returns Directory relative to the repository root
 */
export function getScreenshotsDir(): string {
    return path.join(getReportDir(getSelectedTarget().id), 'screenshots');
}

/**
 * Returns the path to a file of the nightly suite attachments directory.
 *
 * @param fileName File name inside the attachments directory.
 *
 * @returns Absolute path to the attachment.
 */
export function getAttachmentPath(fileName: string): string {
    return path.resolve('tests/e2e-nightly/attachments', fileName);
}

/**
 * Returns the directory where the tests of the selected target save downloads.
 *
 * @param subdir Subdirectory inside the downloads directory.
 *
 * @returns Absolute path to the download directory.
 */
export function getDownloadDir(subdir: string): string {
    return path.resolve(getReportDir(getSelectedTarget().id), 'downloads', subdir);
}

/**
 * Captures a screenshot and saves it to the screenshots folder
 *
 * @param page Playwright Page object
 * @param testName Name of the test (used for filename)
 * @param reason Reason for screenshot (e.g., 'error', 'timeout')
 *
 * @returns Path to the saved screenshot
 */
export async function captureScreenshot(
    page: Page,
    testName: string,
    reason: string = 'error',
): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const sanitizedTestName = testName.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    const filename = `${sanitizedTestName}_${reason}_${timestamp}.png`;

    const screenshotsDir = getScreenshotsDir();

    // Ensure screenshots directory exists
    if (!fs.existsSync(screenshotsDir)) {
        fs.mkdirSync(screenshotsDir, { recursive: true });
    }

    const screenshotPath = path.join(screenshotsDir, filename);

    try {
        await page.screenshot({
            path: screenshotPath,
            fullPage: true,
            // Bound the capture: a page with a hung navigation (an unreachable
            // site) would otherwise hold the browser for the default 30s per page,
            // and the next test's beforeEach hook (60s) would time out as well.
            timeout: WAIT_EXTRA_LONG_MS,
        });
        logger.info(`[vpn.test-utils]: Screenshot saved: ${screenshotPath}`);
        return screenshotPath;
    } catch (error) {
        logger.error(`[vpn.test-utils]: Failed to capture screenshot: ${error}`);
        throw error;
    }
}

/**
 * Captures screenshots from all open pages in the context
 *
 * @param  context Playwright BrowserContext
 * @param  testName Name of the test
 * @param reason Reason for screenshots
 *
 * @returns Array of paths to saved screenshots
 */
export async function captureAllPages(
    context: BrowserContext,
    testName: string,
    reason: string = 'error',
): Promise<string[]> {
    const pages = context.pages();

    // Capture the pages in parallel: on a wedged browser the sequential capture
    // (up to 30s per page) kept the browser busy for minutes, so the following
    // tests failed with beforeEach hook timeouts (CI cascade after a rambler.ru
    // network hang) instead of only the test that actually failed.
    const screenshotPaths = await Promise.all(
        pages.map(async (page, i) => {
            try {
                const pageName = `${testName}_page${i + 1}`;
                return await captureScreenshot(page, pageName, reason);
            } catch (error) {
                logger.error(`[vpn.test-utils]: Failed to capture screenshot for page ${i + 1}: ${error}`);
                return null;
            }
        }),
    );

    return screenshotPaths.filter((screenshotPath): screenshotPath is string => screenshotPath !== null);
}
