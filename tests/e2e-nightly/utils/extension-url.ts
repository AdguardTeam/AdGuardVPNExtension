import { getSelectedTarget } from '../targets';

/**
 * Builds an absolute URL for an extension page for the selected target.
 *
 * @param extensionId Chromium extension ID or Firefox internal UUID.
 * @param pagePath Relative page path, e.g. `popup.html`.
 *
 * @returns Full extension page URL.
 */
export const buildExtensionUrl = (extensionId: string, pagePath: string): string => {
    return `${getSelectedTarget().extensionUrlScheme}${extensionId}/${pagePath}`;
};
