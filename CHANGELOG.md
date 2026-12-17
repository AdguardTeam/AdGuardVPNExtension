# AdGuard VPN Extension Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

### Changed

### Deprecated

### Removed

### Fixed

### Security

- Changed the package manager to pnpm 12.26.0 (required range
  `>=12.26.0 <13`) to include the fix for CVE-2026-55698.

## [2.13.0] - 2026-12-11

## [2.13.0-beta.4] - 2026-12-10

## [2.13.0] - 2026-12-09

## [2.13.0-beta.3] - 2026-12-09

## [2.13.0-beta.2] - 2026-12-07

### Added

- `opera-<channel>` workflow artifact, so the Opera build can be downloaded
  from the release run.

### Changed

- `publish-release.yml`: workflow artifacts are named after the
  distribution path and the channel, for example `chrome-<channel>` and
  `chrome-standalone-<channel>`.
- Changed the minimum required Node.js version to 22.23.5, up from 22.0.0, to
  include the fix for the Brotli out-of-bounds write vulnerability
  (CVE-2026-111497). `pnpm install` now fails with
  `ERR_PNPM_UNSUPPORTED_ENGINE` outside `>=22.23.5 <24.0.0`.

## [2.13.0-beta.1] - 2026-12-01

### Added

- Download the desktop app dialog, shown once to free users on Windows and macOS after the second connection.
- The "Hide precise location" setting for profiles: sites you allow to use geolocation see the connected VPN location instead of your real one. On Chromium browsers, enabling it asks for an additional optional permission, and it applies to pages opened after it is enabled.
- Promo indicator on the popup menu icon and on the desktop app menu item, shown to free users on Windows and macOS after the fifth connection.

### Changed

- Popup menu items reordered: the desktop app item comes first for free users on Windows and macOS, followed by Stats; premium users no longer see that item.

### Removed

- Rate app block in the settings sidebar; reviews are still collected through the popup dialog.
- "Feedback" item in the popup menu; after a rating the menu shows nothing in its place.

### Security

- Custom DNS links are handled for real user clicks only; a click that a page script dispatches itself is ignored. The add-DNS dialog now marks a website-originated request, names the site when it is known and shows the address the site asked for.

[2.13.0-beta.1]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.12.0...v2.13.0-beta.1

## [2.12.0] - 2026-10-28

### Added

- Unlimited promo block on all settings screens for free users.
- Profile switcher in the sidebar and in the popup, so the active profile can be changed without opening the profiles screen [#252].

### Changed

- Settings screen now shows the current profile settings (exclusions, DNS server, quick connect, WebRTC) separately from the general settings [#252].
- Quick connect supports the last used location strategy next to the fastest and the pinned locations [#252].
- Profiles screen is renamed to Manage profiles; create, rename and delete actions show snackbars with actions [#252].
- Migrated CI/CD from Bamboo to GitHub Actions.
- Retired A/B test assignments are now cleaned up, and legacy string assignments are migrated on update.
- Centralized temporary per-profile data (DNS backups, exclusions cache and undo snapshots) in a single `ProfileStateService`, so profile deletion cleans up all of it at once.

### Removed

- Advantages section on the Account screen (replaced by the Unlimited promo block).
- `build.txt` build artifact (was only consumed by the Bamboo pipelines).

### Fixed

- Exclusion service names now refresh when the extension language changes.
- Web authentication flow no longer fails when the authorization tab is moved or torn off into another window, or when the service worker is restarted mid-flight.

[#252]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/252

[2.12.0]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.11.1...v2.12.0

## [2.11.1] - 2026-08-13

### Added

- "Connect" and "Disconnect" items in the browser context menu to toggle VPN
  on any website [#37].

### Fixed

- Adding a domain that was previously auto-added as an inactive exclusion now
  correctly activates it, refreshes the UI, and shows an accurate toast
  notification instead of silently ignoring the addition [#250].

[#37]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/37
[#250]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/250

[2.11.1]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.10.4...v2.11.1

## [2.10.4] - 2026-06-18

### Fixed

- Switching profile from selective mode failed to reconfigure proxy and did not
  drop existing connections [#247].

[#247]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/247

[2.10.4]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.10.3...v2.10.4

## [2.10.3] - 2026-05-28

### Added

- Version history and GitHub repository links to the About page [#125].

[2.10.3]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.9.8...v2.10.3
[#125]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/125

## [2.9.8] - 2026-04-01

### Added

- Language selector in extension settings [#237].

[2.9.8]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.8.9...v2.9.8
[#237]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/237

## [2.8.9] - 2026-02-03

### Added

- Support for Firefox on Android.
- Icons indicating locations optimized for streaming services.

## Changed

- New logging prefixes.

## Fixed

- Overflowing messages in notification UI.

[2.8.9]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.7.4...v2.8.9

## [2.7.4] - 2025-10-20

### Added

- Log out confirmation popup.

### Changed

- Migrated in-extension authentication to web based authentication.

### Fixed

- Overflow in disabled vpn url [#162].
- 'Rate us' dialog doesn't close after you rate the extension [#223].
- Unable to login from "Thank You" page in Firefox.
- 2FA one-time code not received via email [#222].

[2.7.4]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.6.11...v2.7.4
[#162]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/162
[#222]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/222
[#223]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/223

## [2.6.11] - 2025-08-15

### Changed

- Hide "Context Menu" checkbox in options page for Oculus Browser.

### Fixed

- Opera Add-Ons store publishing issue [#225].
- Usage time statistics is not properly saved when extension forcibly re-launched while connected.

[2.6.11]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.6.3...v2.6.11
[#225]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/225

## [2.6.3] - 2025-07-21

### Added

- Clear button to authentication inputs [#210].
- Title to saved locations tab [#211].
- Hover effect to saved location tabs [#214].
- VPN Usage statistics [#207].

### Changed

- The minimum supported Opera version is now 109 due to MV3 migration.
- The minimum supported Firefox version is now 115 due to `storage.session` adoption.

### Fixed

- Email field is not mandatory in the report bug form [#204].
- Actions button color [#209].
- Hover effect of exclusion checkbox [#215].

[2.6.3]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.5.2...v2.6.3
[#204]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/204
[#207]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/207
[#209]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/209
[#210]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/210
[#211]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/211
[#214]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/214
[#215]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/215

## [2.5.2] - 2025-04-14

### Added

- Limit on the number of characters a user can enter when adding a custom DNS server [#169].
- Saved Locations [#48].

### Changed

- Improved validation of domain name when adding an exclusions [#191].
- `"subdomain"` placeholder of input to `"example"` in add subdomain modal [#199].
- Updated design and logic of notifications [#198].

### Fixed

- Inconsistent colors of UI elements [#171].
- Disable resend email button for 60 seconds after clicking it [#192].
- "X" icon in the locations is hard to see with long letters [#197].
- Flashing of skeleton loader [#168].
- 'Disable VPN on this website' hint is not displaying in the extension popup [#203].
- Corners of Actions is not rounded [#200].
- Incorrect height rendering in Edge for Android.

[2.5.2]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.4.6...v2.5.2
[#48]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/48
[#168]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/168
[#169]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/169
[#171]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/171
[#191]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/191
[#192]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/192
[#197]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/197
[#198]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/198
[#199]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/199
[#200]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/200
[#203]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/203

## [2.4.6] - 2025-03-10

### Changed

- The minimum supported Edge version is now 109 due to the move to MV3.

[2.4.6]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.4.3...v2.4.6

## [2.4.3] - 2025-02-27

### Added

- Anonymized telemetry data collection to capture usage metrics.

### Changed

- UI Design of options page.
- Logic of how rate us dialog is shown.

### Fixed

- Error with `chrome.offscreen.createDocument` on Chrome 109 when connecting to proxy for MV3 [#190].

[2.4.3]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.3.2...v2.4.3
[#190]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/190

## [2.3.2] - 2024-12-10

### Added

- Ability to add a custom DNS server by pressing the Enter key [#180].
- UI support for the options page on mobile screens.

### Fixed

- Hover-effect is missing on 'Cancel' button on 'Can’t connect to server' screen [#189].

[2.3.2]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.2.32...v2.3.2
[#180]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/180
[#189]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/189

## [2.2.31] - 2024-10-23

### Changed

- Updated [@adguard/logger] to `v1.1.1`.

[2.2.31]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.2.27...v2.2.31

## [2.2.27] - 2024-08-27

### Added

- Macedonian language support [#184].

[2.2.27]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.2.24...v2.2.27
[#184]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/184

## [2.2.24] - 2024-08-06

### Changed

- Updated [@adguard/logger] to `v1.0.1`.

### Fixed

- Bug with logging `null` values [#176].

[2.2.24]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.2.20...v2.2.24
[#176]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/176

## [2.2.17] - 2024-05-02

### Added

- [@adguard/logger] `v1.0.0` library for logging.

### Changed

- Backend API domain is used for forwarder urls.

[2.2.17]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.2.14...v2.2.17

## [2.2.14] - 2024-03-15

### Fixed

- Scrollbars appear when selecting locations [#166].

[2.2.14]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.2.9...v2.2.14
[#166]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/166

## [2.2.9] - 2024-02-14

### Added

- Add location pings reload button to the popup [#156].

### Fixed

- Popup menu rating start hiding if clicked [#150].

[2.2.9]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.1.7...v2.2.9
[#156]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/156
[#150]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/150

## [2.1.7] - 2023-12-21

### Added

- Separate popup warning for no location with ability to re-fetch locations.

[2.1.7]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.1.5...v2.1.7

## [2.1.5] - 2023-11-21

### Removed

- WHOAMI requests.

[2.1.5]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.1.1...v2.1.5

## [2.1.1] - 2023-11-15

### Added

- Firefox MV3 support.

### Fixed

- Logs sending during bug report [#149].

[2.1.1]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.0.65...v2.1.1
[#149]: https://github.com/AdguardTeam/AdGuardVPNExtension/issues/149

[@adguard/logger]: https://github.com/AdguardTeam/tsurlfilter/blob/master/packages/logger/CHANGELOG.md

[Unreleased]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.13.0...HEAD
[2.13.0]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.13.0-beta.4...v2.13.0
[2.13.0-beta.4]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.13.0...v2.13.0-beta.4
[2.13.0]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.13.0-beta.3...v2.13.0
[2.13.0-beta.3]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.13.0-beta.2...v2.13.0-beta.3
[2.13.0-beta.2]: https://github.com/AdguardTeam/AdGuardVPNExtension/compare/v2.13.0-beta.1...v2.13.0-beta.2
