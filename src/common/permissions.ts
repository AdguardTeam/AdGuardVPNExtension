import browser from 'webextension-polyfill';

import { getErrorMessage } from './utils/error';
import { log } from './logger';
import { Prefs } from './prefs';

/**
 * This class manages browser permissions.
 * It can be called as from background page as from other pages: e.g. options, popup.
 */
export class Permissions {
    /**
     * Host permissions that are needed for the extension to work.
     * The same are specified in the manifest.json.
     */
    private static NEEDED_HOST_ORIGINS = [
        '<all_urls>',
    ];

    /**
     * Optional permission for the "Hide precise location" feature on Chromium,
     * used to register its MAIN-world content script.
     */
    private static SCRIPTING_PERMISSIONS: browser.Manifest.OptionalPermission[] = [
        'scripting',
    ];

    /**
     * Checks if host permissions are granted for the `origins`.
     *
     * @param origins Host permission origins.
     *
     * @returns Promise with true if browser.permissions contain the `origins`,
     * false otherwise or if failed to check (error is logged).
     */
    private static async hasHostPermissions(origins: browser.Manifest.MatchPattern[]): Promise<boolean> {
        const permissionsRequest = {
            origins,
        };

        try {
            return await browser.permissions.contains(permissionsRequest);
        } catch (e: unknown) {
            log.error(`[vpn.Permissions.hasHostPermissions]: Was not able to check if browser contains permission: "${origins}", error: "${getErrorMessage(e)}"`);
            return false;
        }
    }

    /**
     * Requests optional host permissions from user.
     *
     * Important: cannot be called from the background page
     * because, for example, Firefox requires that the request is initiated by a user action.
     *
     * @param origins Host permission origins.
     *
     * @throws Error if failed to request permission due to browser error or user.
     */
    private static async addHostPermissions(origins: browser.Manifest.MatchPattern[]): Promise<void> {
        const permissionsRequest = {
            origins,
        };

        try {
            await browser.permissions.request(permissionsRequest);
        } catch (e) {
            throw new Error(`Was not able to add permission: "${origins}", error: "${getErrorMessage(e)}"`);
        }
    }

    /**
     * Checks if needed host permissions are granted.
     *
     * @returns Promise with true if host permissions are granted for **all** {@link NEEDED_HOST_ORIGINS}.
     */
    public static async hasNeededHostPermissions(): Promise<boolean> {
        const areAllHostPermissionsGranted = await Permissions.hasHostPermissions(Permissions.NEEDED_HOST_ORIGINS);
        const logMessage = areAllHostPermissionsGranted
            ? 'Host permissions for <all_urls> are OK'
            : 'Host permissions for <all_urls> are not granted';
        log.info('[vpn.Permissions.hasNeededHostPermissions]: ', logMessage);
        return areAllHostPermissionsGranted;
    }

    /**
     * Requests host permission for {@link NEEDED_HOST_ORIGINS}.
     */
    public static async addNeededHostPermissions(): Promise<void> {
        await Permissions.addHostPermissions(Permissions.NEEDED_HOST_ORIGINS);
    }

    /**
     * Checks whether a permissions change (`permissions.onAdded` or
     * `onRemoved`) includes the optional `scripting` permission.
     *
     * @param permissions Permissions from the event.
     *
     * @returns True if `scripting` is among the changed permissions.
     */
    public static includesScriptingPermission(permissions: browser.Permissions.Permissions): boolean {
        return Permissions.SCRIPTING_PERMISSIONS.some((permission) => permissions.permissions?.includes(permission));
    }

    /**
     * Checks if the optional `scripting` permission is granted.
     *
     * @returns Promise with true if the permission is granted,
     * false otherwise or if failed to check (error is logged).
     */
    public static async hasScriptingPermission(): Promise<boolean> {
        try {
            return await browser.permissions.contains({ permissions: Permissions.SCRIPTING_PERMISSIONS });
        } catch (e: unknown) {
            log.error(`[vpn.Permissions.hasScriptingPermission]: Was not able to check scripting permission, error: "${getErrorMessage(e)}"`);
            return false;
        }
    }

    /**
     * Checks whether `scripting` is an optional permission that has to be
     * requested from the user. Firefox requires it in the manifest instead.
     *
     * @returns True if the permission is optional in the current browser.
     */
    public static isScriptingPermissionOptional(): boolean {
        return !Prefs.isFirefox();
    }

    /**
     * Checks whether the scripting API can be used: always on Firefox, where
     * the permission is declared in the manifest, and once the user has
     * granted the optional permission on Chromium.
     *
     * @returns Promise with true if the scripting API is available.
     */
    public static async isScriptingAvailable(): Promise<boolean> {
        if (!Permissions.isScriptingPermissionOptional()) {
            return true;
        }
        return Permissions.hasScriptingPermission();
    }

    /**
     * Requests the optional `scripting` permission from user.
     *
     * Important: must be called from a user action handler, e.g. a click,
     * not from the background page.
     *
     * @returns Promise with true if the permission was granted,
     * false otherwise or if failed to request (error is logged).
     */
    public static async requestScriptingPermission(): Promise<boolean> {
        try {
            return await browser.permissions.request({ permissions: Permissions.SCRIPTING_PERMISSIONS });
        } catch (e: unknown) {
            log.error(`[vpn.Permissions.requestScriptingPermission]: Was not able to request scripting permission, error: "${getErrorMessage(e)}"`);
            return false;
        }
    }
}
