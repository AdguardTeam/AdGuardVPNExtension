# Permissions that the extension uses

- `proxy` - This is what the extension does.
- `contextMenus` - We use this to add a context menu items that allows enabling or disabling the VPN.
- `management` - We use this to provide an option to turn off another proxy-extension in one click.
- `notifications` - We use this to show a notification after a successful user authentication via social networks.
- `privacy` - We use this to provide the "Disable WebRTC" feature which is crucial to prevent websites from detecting user's real IP address.
- `storage`, `unlimitedStorage` - These permissions are required in order to store user settings
- `webRequest`, `webRequestBlocking` - We use these for two purposes. First, we have a webRequest listener that is listening for error events. We use it to detect non-routable (hosted in the LAN, for instance) domains and automatically add them to the list of exclusions. Also, we have an `onAuthRequired` handler that handles authentication for the endpoints that require it.
- `<all_urls>` - `<all_urls>` is necessary because otherwise `onAuthRequired` won't fire. Also, this is necessary for the non-routable domains detection feature.
- `browsingData` - This is used to clear the proxy credentials cache when the credentials are updated for specified host. This is a workaround for the fact that Chrome does not provide a direct API to clear proxy credentials cache.
- `scripting` (optional on Chromium, required on Firefox) - We use this to register the page script that provides the "Hide precise location" feature, which cannot be declared in the manifest while supporting Chromium 109. The scripts are registered only while the feature is turned on in the active profile and removed when it is turned off, so pages are not touched otherwise. On Chromium the permission is requested only when the user turns the feature on; unregistration is attempted when it is revoked, but Chromium can keep injecting an already registered script after the revocation, so the background also checks the permission and refuses to spoof without it. The script only rewrites the Geolocation API results; it never reads page content. `about:blank` and `srcdoc` frames are covered only in Chromium 119+ and Firefox 128+, which support `matchOriginAsFallback`.
