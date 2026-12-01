/**
 * Keys for forwarder urls queries.
 */
export const enum ForwarderUrlQueryKey {
    AdguardDnsKb = 'ADGUARD_DNS_KB',
    AdguardDnsProvidersKb = 'ADGUARD_DNS_PROVIDERS_KB',
    Changelog = 'CHANGELOG',
    CompareNativeAppPromo = 'COMPARE_NATIVE_APP_PROMO',
    ComparePage = 'COMPARE_PAGE',
    DeviceCount = 'DEVICE_COUNT',
    DownloadNativeApp = 'DOWNLOAD_NATIVE_APP',
    EditAccount = 'EDIT_ACCOUNT',
    Eula = 'EULA',
    Faq = 'FAQ',
    Feedback = 'FEEDBACK',
    Github = 'GITHUB',
    FirefoxThankYouPage = 'FIREFOX_THANK_YOU_PAGE',
    LimitedOffer = 'LIMITED_OFFER',
    OptionsStore = 'OPTIONS_STORE',
    OtherProducts = 'OTHER_PRODUCTS',
    PopupDefaultSupport = 'POPUP_DEFAULT_SUPPORT',
    PopupFeedback = 'POPUP_FEEDBACK',
    PopupStore = 'POPUP_STORE',
    Privacy = 'PRIVACY',
    Subscribe = 'SUBSCRIBE',
    SuggestFeature = 'SUGGEST_FEATURE',
    ThankYouPage = 'THANK_YOU_PAGE',
    UninstallPage = 'UNINSTALL_PAGE',
    UpgradeLicense = 'UPGRADE_LICENSE',
    UpgradeLicenseSettings = 'UPGRADE_LICENSE_SETTINGS',
    VpnBlockedGetApp = 'VPN_BLOCKED_GET_APP',
    VpnBlockedGetAppLinux = 'VPN_BLOCKED_GET_APP_LINUX',
    Website = 'WEBSITE',
}

/**
 * Type for forwarder urls queries data object.
 */
type ForwarderUrlQueries = {
    [key in ForwarderUrlQueryKey]: string;
};

// global data
// @ts-ignore
const CONFIG = __APP_CONFIG__;

const {
    VPN_API_URL,
    AUTH_API_URL,
    TELEMETRY_API_URL,
    AUTH_CLIENT_ID,
    WS_API_URL_TEMPLATE,
    BROWSER,
    BUILD_ENV,
    STAGE_ENV,
    AMO_EULA_URL,
    AMO_PRIVACY_URL,
    // keep them sorted
    ADGUARD_DNS_KB,
    ADGUARD_DNS_PROVIDERS_KB,
    CHANGELOG,
    COMPARE_NATIVE_APP_PROMO,
    COMPARE_PAGE,
    DEVICE_COUNT,
    DOWNLOAD_NATIVE_APP,
    EDIT_ACCOUNT,
    EULA,
    FAQ,
    FEEDBACK,
    GITHUB,
    FIREFOX_THANK_YOU_PAGE,
    LIMITED_OFFER,
    OPTIONS_STORE,
    OTHER_PRODUCTS,
    POPUP_DEFAULT_SUPPORT,
    POPUP_FEEDBACK,
    POPUP_STORE,
    PRIVACY,
    SUBSCRIBE,
    SUGGEST_FEATURE,
    THANK_YOU_PAGE,
    UNINSTALL_PAGE,
    UPGRADE_LICENSE,
    UPGRADE_LICENSE_SETTINGS,
    VPN_BLOCKED_GET_APP,
    VPN_BLOCKED_GET_APP_LINUX,
    WEBSITE,
} = CONFIG;

// not destructuring for adding a jsdoc comment
/**
 * **Should NOT be used directly**, use the Forwarder class. AG-32237.
 */
const FORWARDER_DOMAIN = CONFIG.FORWARDER_DOMAIN; // eslint-disable-line prefer-destructuring

/**
 * List of forwarder urls queries from the config.
 *
 * Needed for forwarder url generation. AG-32237.
 */
const FORWARDER_URL_QUERIES: ForwarderUrlQueries = {
    ADGUARD_DNS_KB,
    ADGUARD_DNS_PROVIDERS_KB,
    CHANGELOG,
    COMPARE_NATIVE_APP_PROMO,
    COMPARE_PAGE,
    DEVICE_COUNT,
    DOWNLOAD_NATIVE_APP,
    EDIT_ACCOUNT,
    EULA,
    FAQ,
    FEEDBACK,
    GITHUB,
    FIREFOX_THANK_YOU_PAGE,
    LIMITED_OFFER,
    OPTIONS_STORE,
    OTHER_PRODUCTS,
    POPUP_DEFAULT_SUPPORT,
    POPUP_FEEDBACK,
    POPUP_STORE,
    PRIVACY,
    SUBSCRIBE,
    SUGGEST_FEATURE,
    THANK_YOU_PAGE,
    UNINSTALL_PAGE,
    UPGRADE_LICENSE,
    UPGRADE_LICENSE_SETTINGS,
    VPN_BLOCKED_GET_APP,
    VPN_BLOCKED_GET_APP_LINUX,
    WEBSITE,
};

export {
    VPN_API_URL,
    AUTH_API_URL,
    TELEMETRY_API_URL,
    AUTH_CLIENT_ID,
    WS_API_URL_TEMPLATE,
    BROWSER,
    BUILD_ENV,
    STAGE_ENV,
    FORWARDER_DOMAIN,
    FORWARDER_URL_QUERIES,
    AMO_PRIVACY_URL,
    AMO_EULA_URL,
};
