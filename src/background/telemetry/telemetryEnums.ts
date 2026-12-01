/**
 * IMPORTANT:
 * Do not import inside this file other dependencies,
 * because imports of this file are also used in the popup
 * and redundant code from background may get into popup code
 */

/**
 * Screen names passed to telemetry.
 */
export enum TelemetryScreenName {
    // Popup screens
    AuthScreen = 'auth_screen',
    NewsletterScreen = 'newsletter_screen',
    OnboardingScreen = 'onboarding_screen',
    ChoiceOnboardingScreen = 'onboarding_choice_screen',
    PurchaseScreen = 'purchase_screen',
    VarBPurchaseScreen = 'var_b_purchase_screen',
    PromoOfferScreen = 'promo_offer_screen',
    HomeScreen = 'home_screen',
    DisableAnotherVpnExtensionScreen = 'disable_another_vpn_extension_screen',
    SpeedReducedScreen = 'speed_reduced_screen',
    MenuScreen = 'menu_screen',
    LocationsScreen = 'locations_screen',
    DeviceLimitScreen = 'device_limit_screen',
    DialogDesktopVersionPromo = 'dialog_desktop_version_promo',
    SwitchToLinuxModal = 'switch_to_linux_modal',
    DialogAccessWebsitesPermission = 'dialog_access_websites_permission',
    DialogCantConnect = 'dialog_cant_connect',
    StatsScreen = 'stats_screen',
    DisabledStatsScreen = 'disabled_stats_screen',
    LocationStatsScreen = 'location_stats_screen',
    DisabledLocationStatsScreen = 'disabled_location_stats_screen',
    AllLocationsStatsScreen = 'all_locations_stats_screen',
    DisabledAllLocationsStatsScreen = 'disabled_all_locations_stats_screen',
    SettingsStatsScreen = 'settings_stats_screen',
    InfoScreen = 'info_screen',
    DisableStatsScreen = 'disable_stats_screen',
    ClearStatsScreen = 'clear_stats_screen',
    DialogRateUs = 'dialog_rate_us',
    DialogHelpUsImprove = 'dialog_help_us_improve',
    DialogRateInStore = 'dialog_rate_in_store',
    DownloadAppModal = 'download_app_modal',

    // Options screens
    GeneralSettingsScreen = 'general_settings_screen',
    SettingsDnsServersScreen = 'settings_dns_servers_screen',
    DialogAddCustomDns = 'dialog_add_custom_dns',
    DialogEditCustomDns = 'dialog_edit_custom_dns',
    FreeGbScreen = 'free_gb_screen',
    FreeGbInviteFriendScreen = 'free_gb_invite_friend_screen',
    FreeGbConfirmEmailScreen = 'free_gb_confirm_email_screen',
    FreeGbAddAnotherPlatformScreen = 'free_gb_add_another_platform_screen',
    AccountScreen = 'account_screen',
    LoggedOutScreen = 'logged_out_screen',
    SupportScreen = 'support_screen',
    SupportReportBugScreen = 'support_report_bug_screen',
    AboutScreen = 'about_screen',
    ExclusionsScreen = 'exclusions_screen',
    DialogExclusionsModeSelection = 'dialog_exclusions_mode_selection',
    DialogAddWebsiteExclusion = 'dialog_add_website_exclusion',
    ExclusionsDomainDetailsScreen = 'exclusions_domain_details_screen',
    DialogExclusionsAddSubdomain = 'dialog_exclusions_add_subdomain',
    DialogExclusionsAddNotValidDomain = 'dialog_exclusions_add_not_valid_domain',
    DialogExclusionsRemoveAll = 'dialog_exclusions_remove_all',
    UsageDataDialog = 'usage_data_dialog',
    DialogLogOut = 'dialog_log_out',
    SupportReportSendScreen = 'support_report_send_screen',
    DialogImportedExclusions = 'dialog_imported_exclusions',

    // Profile screens
    ManageProfilesScreen = 'manage_profiles_screen',
    ProfileSettingsScreen = 'profile_settings_screen',
    QuickConnectScreen = 'quick_connect_screen',
    EditNameProfilesScreen = 'edit_name_profiles_screen',
    DeleteProfilesScreen = 'delete_profiles_screen',
    DialogCreateProfile = 'dialog_create_profile',

    /**
     * This is special screen name. Used as flag to send telemetry
     * action events based on what screen is currently active.
     */
    ContextBasedScreen = 'context_based_screen',

    // Background
    Background = 'background',
}

/**
 * Event names passed to telemetry.
 */
export enum TelemetryActionName {
    // Popup actions
    OnboardingPurchaseClick = 'onboarding_purchase_click',
    PrivacyMaybeLaterClick = 'privacy_maybe_later_click',
    StreamMaybeLaterClick = 'stream_maybe_later_click',
    CensorMaybeLaterClick = 'censor_maybe_later_click',
    PromoOfferPurchaseClick = 'promo_offer_purchase_click',
    PromoOfferClick = 'promo_offer_click',
    ConnectClick = 'connect_click',
    DisconnectClick = 'disconnect_click',
    PurchaseClick = 'purchase_click',
    FreeGbClick = 'free_gb_click',
    SpeedReducedPurchaseClick = 'speed_reduced_purchase_click',
    OpenAndroidPromoClick = 'open_android_promo_click',
    CloseAndroidPromoClick = 'close_android_promo_click',
    DeclineAndroidPromoClick = 'decline_android_promo_click',
    GotItAndroidPromoClick = 'got_it_android_promo_click',
    DontShowAndroidPromoClick = 'dont_show_android_promo_click',
    EdgeGetAndroidExtClick = 'edge_get_android_ext_click',
    ClosePromoOfferClick = 'close_promo_offer_click',
    DisableAnotherExtensionClick = 'disable_another_extension_click',
    MenuClick = 'menu_click',
    VpnDisableWebsite = 'vpn_disable_website',
    CloseSpeedReducesClick = 'close_speed_reduces_click',
    GetUnlimitedClick = 'get_unlimited_click',
    MaybeLaterClick = 'maybe_later_click',
    SettingsClick = 'settings_click',
    OtherProductsClick = 'other_products_click',
    WhyDesktopClick = 'why_desktop_click',
    RateUsClick = 'rate_us_click',
    RenewLocationsClick = 'renew_locations_click',
    SearchLocationsClick = 'search_locations_click',
    GetDesktopClick = 'get_desktop_click',
    DeclineDesktopClick = 'decline_desktop_click',
    DownloadAppClick = 'download_app_click',
    WhyGetDesktopAppClick = 'why_get_desktop_app_click',
    CloseDownloadAppClick = 'close_download_app_click',
    CantConnectNoticeDisplayed = 'cant_connect_notice_displayed',
    SwitchToDesktopNoticeDisplayed = 'switch_to_desktop_notice_displayed',
    SwitchToLinuxNoticeDisplayed = 'switch_to_linux_notice_displayed',
    SwitchToLinuxHowToInstallClick = 'switch_to_linux_how_to_install_click',
    SwitchToLinuxLaterClick = 'switch_to_linux_later_click',
    CloseSwitchToLinuxClick = 'close_switch_to_linux_click',
    NextOnboardingClick = 'next_onboarding_click',
    SkipOnboardingClick = 'skip_onboarding_click',
    ProtectPrivacyClick = 'protect_privacy_click',
    StreamTvClick = 'stream_tv_click',
    BypassCensorClick = 'bypass_censor_click',
    OtherClick = 'other_click',
    DeclineNewsletter = 'decline_newsletter',
    AcceptNewsletter = 'accept_newsletter',
    NudgeAdguardClick = 'nudge_adguard_click',
    CloseCantConnectClick = 'close_cant_connect_click',
    AllLocationsClick = 'all_locations_click',
    SavedLocationsClick = 'saved_locations_click',
    FreeMenuStatsClick = 'free_menu_stats_click',
    MenuStatsClick = 'menu_stats_click',
    PeriodStatsClick = 'period_stats_click',
    InfoClick = 'info_click',
    OpenDisableStatsClick = 'open_disable_stats_click',
    MenuEnableStatsClick = 'menu_enable_stats_click',
    OpenClearStatsClick = 'open_clear_stats_click',
    StatsPrivacyClick = 'stats_privacy_click',
    StatsAllLocationsClick = 'stats_all_locations_click',
    DisableStatsClick = 'disable_stats_click',
    EnableStatsClick = 'enable_stats_click',
    ClearStatsClick = 'clear_stats_click',
    DayStatsClick = 'day_stats_click',
    WeekStatsClick = 'week_stats_click',
    MonthStatsClick = 'month_stats_click',
    AllTimeStatsClick = 'all_time_stats_click',
    SaveLocationClick = 'save_location_click',
    StreamingTagClick = 'streaming_tag_click',
    CancelRateUsClick = 'cancel_rate_us_click',
    SendRateUsClick = 'send_rate_us_click',
    CancelHelpImproveClick = 'cancel_help_improve_click',
    FeedbackHelpImproveClick = 'feedback_help_improve_click',
    CancelRateStoreClick = 'cancel_rate_store_click',
    RateInStoreClick = 'rate_in_store_click',
    QuickConnectClick = 'quick_connect_click',

    // Options actions
    GeneralSettingsClick = 'general_settings_click',
    ExclusionsSettingsClick = 'exclusions_settings_click',
    AccountSettingsClick = 'account_settings_click',
    SupportSettingsClick = 'support_settings_click',
    AboutSettingsClick = 'about_settings_click',
    FreeGbsSettingsClick = 'free_gbs_settings_click',
    AddCustomDnsClick = 'add_custom_dns_click',
    AdguardDnsClick = 'adguard_dns_click',
    AdguardNonfilteringDnsClick = 'adguard_nonfiltering_dns_click',
    AdguardFamilyDnsClick = 'adguard_family_dns_click',
    GoogleDnsClick = 'google_dns_click',
    CloudflareDnsClick = 'cloudflare_dns_click',
    CiscoDnsClick = 'cisco_dns_click',
    QuadDnsClick = 'quad_dns_click',
    SaveCustomDnsClick = 'save_custom_dns_click',
    InviteFriendClick = 'invite_friend_click',
    ConfirmEmailClick = 'confirm_email_click',
    AddGbDeviceClick = 'add_gb_device_click',
    CopyLinkClick = 'copy_link_click',
    GoToProductsClick = 'go_to_products_click',
    GetSubscriptionClick = 'get_subscription_click',
    SellingBlockDisplayed = 'selling_block_displayed',
    CloseSellingBlockClick = 'close_selling_block_click',
    OpenAccountSettingsClick = 'open_account_settings_click',
    FaqClick = 'faq_click',
    ReportBugClick = 'report_bug_click',
    LeaveFeedbackClick = 'leave_feedback_click',
    SendReportClick = 'send_report_click',
    SendInfoClick = 'send_info_click',
    OfficialWebClick = 'official_web_click',
    ModeClick = 'mode_click',
    SearchWebsite = 'search_website',
    AddWebsiteClick = 'add_website_click',
    GeneralModeClick = 'general_mode_click',
    SelectiveModeClick = 'selective_mode_click',
    SearchFromList = 'search_from_list',
    AddWebsiteFromList = 'add_website_from_list',
    SaveWebsiteClick = 'save_website_click',
    AddWebsiteManually = 'add_website_manually',
    ExitInvalidDomainClick = 'exit_invalid_domain_click',
    AddInvalidDomainClick = 'add_invalid_domain_click',
    ExtensionDataClick = 'extension_data_click',
    UsageDataPolicyClick = 'usage_data_policy_click',
    CancelLogOutClick = 'cancel_log_out_click',
    LogOutClick = 'log_out_click',
    NewReportClick = 'new_report_click',
    ActionsExportExclusionsClick = 'actions_export_exclusions_click',
    ActionsImportExclusionsClick = 'actions_import_exclusions_click',
    ActionsRemoveExclusionsClick = 'actions_remove_exclusions_click',
    CancelExclusionsRemovalClick = 'cancel_exclusions_removal_click',
    RemoveExclusionsClick = 'remove_exclusions_click',
    ImportGeneralExclusionsClick = 'import_general_exclusions_click',
    ImportSelectiveExclusionsClick = 'import_selective_exclusions_click',
    FastestQuickConnectClick = 'fastest_quick_connect_click',
    LastQuickConnectClick = 'last_quick_connect_click',
    LocationQuickConnectClick = 'location_quick_connect_click',

    // Profile actions
    CreateProfileClick = 'create_profile_click',
    AddNameProfilesClick = 'add_name_profiles_click',
    DisableWebRtcClick = 'disable_webrtc_click',
    EnableWebRtcClick = 'enable_webrtc_click',
    EnableGeoSpoofingClick = 'enable_geo_spoofing_click',
    DnsServerClick = 'dns_server_click',
    SaveNewNameProfilesClick = 'save_new_name_profiles_click',
    SwitchProfileClick = 'switch_profile_click',
    DeleteProfileClick = 'delete_profile_click',
    ActionsRenameProfileClick = 'actions_rename_profile_click',
    ActionsDeleteProfileClick = 'actions_delete_profile_click',
    ProfileSelectorClick = 'profile_selector_click',
    ManageProfilesClick = 'manage_profiles_click',
    ProfileSelectorSettingsClick = 'profile_selector_settings_click',
    ManageProfilesSettingsClick = 'manage_profiles_settings_click',
    AppliesToProfileClick = 'applies_to_profile_click',

    // Background notification actions
    NotificationFirstAuth = 'notification_first_auth',
    FirstAuthNotifyClick = 'first_auth_notify_click',
    NotificationPromoOffer = 'notification_promo_offer',
    PromoOfferNotifyClick = 'promo_offer_notify_click',
    Notification500MbLeft = 'notification_500_mb_left',
    FiveHundredMbLeftNotifyClick = '500_mb_left_notify_click',
    NotificationSpeedReduced = 'notification_speed_reduced',
    SpeedReducedNotifyClick = 'speed_reduced_notify_click',
}

/**
 * Header can be shown on different screens.
 */
export type HeaderScreenNames = TelemetryScreenName.HomeScreen | TelemetryScreenName.DisableAnotherVpnExtensionScreen;

/**
 * Sidebar link item click actions.
 */
export type SidebarLinkItemClickActionNames = TelemetryActionName.GeneralSettingsClick
| TelemetryActionName.AccountSettingsClick
| TelemetryActionName.SupportSettingsClick
| TelemetryActionName.AboutSettingsClick
| TelemetryActionName.FreeGbsSettingsClick;

/**
 * DNS server click actions.
 */
export type DnsServerClickActionNames = TelemetryActionName.AdguardDnsClick
| TelemetryActionName.AdguardNonfilteringDnsClick
| TelemetryActionName.AdguardFamilyDnsClick
| TelemetryActionName.GoogleDnsClick
| TelemetryActionName.CloudflareDnsClick
| TelemetryActionName.CiscoDnsClick
| TelemetryActionName.QuadDnsClick;

/**
 * Free GB item click actions.
 */
export type FreeGbItemClickActionNames = TelemetryActionName.InviteFriendClick
| TelemetryActionName.ConfirmEmailClick
| TelemetryActionName.AddGbDeviceClick;

/**
 * Support item click actions.
 */
export type SupportItemClickActionNames = TelemetryActionName.FaqClick
| TelemetryActionName.ReportBugClick
| TelemetryActionName.LeaveFeedbackClick;

/**
 * Locations tab click action names.
 */
export type LocationsTabClickActionNames = TelemetryActionName.AllLocationsClick
| TelemetryActionName.SavedLocationsClick;

/**
 * Stats range click action names.
 */
export type StatsRangeClickActionNames = TelemetryActionName.DayStatsClick
| TelemetryActionName.WeekStatsClick
| TelemetryActionName.MonthStatsClick
| TelemetryActionName.AllTimeStatsClick;

/**
 * Action to screen mapping.
 */
export interface TelemetryActionToScreenMap {
    // Popup actions
    [TelemetryActionName.OnboardingPurchaseClick]: TelemetryScreenName.PurchaseScreen;
    [TelemetryActionName.PrivacyMaybeLaterClick]: TelemetryScreenName.PurchaseScreen;
    [TelemetryActionName.StreamMaybeLaterClick]: TelemetryScreenName.PurchaseScreen;
    [TelemetryActionName.CensorMaybeLaterClick]: TelemetryScreenName.PurchaseScreen;
    [TelemetryActionName.PromoOfferPurchaseClick]: TelemetryScreenName.PromoOfferScreen;
    [TelemetryActionName.PromoOfferClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.ConnectClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.DisconnectClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.PurchaseClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.FreeGbClick]: HeaderScreenNames;
    [TelemetryActionName.OpenAndroidPromoClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.CloseAndroidPromoClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.DeclineAndroidPromoClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.GotItAndroidPromoClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.DontShowAndroidPromoClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.EdgeGetAndroidExtClick]: TelemetryScreenName.MenuScreen;
    [TelemetryActionName.SpeedReducedPurchaseClick]: TelemetryScreenName.SpeedReducedScreen;
    [TelemetryActionName.ClosePromoOfferClick]: TelemetryScreenName.PromoOfferScreen;
    [TelemetryActionName.DisableAnotherExtensionClick]: TelemetryScreenName.DisableAnotherVpnExtensionScreen;
    [TelemetryActionName.MenuClick]: HeaderScreenNames;
    [TelemetryActionName.VpnDisableWebsite]: TelemetryScreenName.HomeScreen | TelemetryScreenName.MenuScreen;
    [TelemetryActionName.CloseSpeedReducesClick]: TelemetryScreenName.SpeedReducedScreen;
    [TelemetryActionName.GetUnlimitedClick]: TelemetryScreenName.VarBPurchaseScreen;
    [TelemetryActionName.MaybeLaterClick]: TelemetryScreenName.VarBPurchaseScreen;
    [TelemetryActionName.SettingsClick]: TelemetryScreenName.MenuScreen;
    [TelemetryActionName.OtherProductsClick]: TelemetryScreenName.MenuScreen;
    [TelemetryActionName.WhyDesktopClick]: TelemetryScreenName.MenuScreen;
    [TelemetryActionName.RateUsClick]: TelemetryScreenName.MenuScreen;
    [TelemetryActionName.RenewLocationsClick]: TelemetryScreenName.LocationsScreen;
    [TelemetryActionName.SearchLocationsClick]: TelemetryScreenName.LocationsScreen;
    [TelemetryActionName.GetDesktopClick]: TelemetryScreenName.DialogDesktopVersionPromo;
    [TelemetryActionName.DeclineDesktopClick]: TelemetryScreenName.DialogDesktopVersionPromo;
    [TelemetryActionName.DownloadAppClick]: TelemetryScreenName.DownloadAppModal;
    [TelemetryActionName.WhyGetDesktopAppClick]: TelemetryScreenName.DownloadAppModal;
    [TelemetryActionName.CloseDownloadAppClick]: TelemetryScreenName.DownloadAppModal;
    [TelemetryActionName.CantConnectNoticeDisplayed]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.SwitchToDesktopNoticeDisplayed]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.SwitchToLinuxNoticeDisplayed]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.SwitchToLinuxHowToInstallClick]: TelemetryScreenName.SwitchToLinuxModal;
    [TelemetryActionName.SwitchToLinuxLaterClick]: TelemetryScreenName.SwitchToLinuxModal;
    [TelemetryActionName.CloseSwitchToLinuxClick]: TelemetryScreenName.SwitchToLinuxModal;
    [TelemetryActionName.NextOnboardingClick]: TelemetryScreenName.OnboardingScreen;
    [TelemetryActionName.SkipOnboardingClick]: TelemetryScreenName.OnboardingScreen;
    [TelemetryActionName.ProtectPrivacyClick]: TelemetryScreenName.ChoiceOnboardingScreen;
    [TelemetryActionName.StreamTvClick]: TelemetryScreenName.ChoiceOnboardingScreen;
    [TelemetryActionName.BypassCensorClick]: TelemetryScreenName.ChoiceOnboardingScreen;
    [TelemetryActionName.OtherClick]: TelemetryScreenName.ChoiceOnboardingScreen;
    [TelemetryActionName.DeclineNewsletter]: TelemetryScreenName.NewsletterScreen;
    [TelemetryActionName.AcceptNewsletter]: TelemetryScreenName.NewsletterScreen;
    [TelemetryActionName.NudgeAdguardClick]: TelemetryScreenName.DialogCantConnect;
    [TelemetryActionName.CloseCantConnectClick]: TelemetryScreenName.DialogCantConnect;
    [TelemetryActionName.AllLocationsClick]: TelemetryScreenName.LocationsScreen;
    [TelemetryActionName.SavedLocationsClick]: TelemetryScreenName.LocationsScreen;
    [TelemetryActionName.FreeMenuStatsClick]: TelemetryScreenName.MenuScreen;
    [TelemetryActionName.MenuStatsClick]: TelemetryScreenName.MenuScreen;
    [TelemetryActionName.PeriodStatsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.InfoClick]: TelemetryScreenName.SettingsStatsScreen;
    [TelemetryActionName.OpenDisableStatsClick]: TelemetryScreenName.SettingsStatsScreen;
    [TelemetryActionName.MenuEnableStatsClick]: TelemetryScreenName.SettingsStatsScreen;
    [TelemetryActionName.OpenClearStatsClick]: TelemetryScreenName.SettingsStatsScreen;
    [TelemetryActionName.StatsPrivacyClick]: TelemetryScreenName.InfoScreen;
    [TelemetryActionName.StatsAllLocationsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.DisableStatsClick]: TelemetryScreenName.DisableStatsScreen;
    [TelemetryActionName.EnableStatsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.ClearStatsClick]: TelemetryScreenName.ClearStatsScreen;
    [TelemetryActionName.DayStatsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.WeekStatsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.MonthStatsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.AllTimeStatsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.SaveLocationClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.StreamingTagClick]: TelemetryScreenName.LocationsScreen;
    [TelemetryActionName.CancelRateUsClick]: TelemetryScreenName.DialogRateUs;
    [TelemetryActionName.SendRateUsClick]: TelemetryScreenName.DialogRateUs;
    [TelemetryActionName.CancelHelpImproveClick]: TelemetryScreenName.DialogHelpUsImprove;
    [TelemetryActionName.FeedbackHelpImproveClick]: TelemetryScreenName.DialogHelpUsImprove;
    [TelemetryActionName.CancelRateStoreClick]: TelemetryScreenName.DialogRateInStore;
    [TelemetryActionName.RateInStoreClick]: TelemetryScreenName.DialogRateInStore;

    // Options actions
    [TelemetryActionName.GeneralSettingsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.ExclusionsSettingsClick]: TelemetryScreenName.GeneralSettingsScreen
    | TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.AccountSettingsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.SupportSettingsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.AboutSettingsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.FreeGbsSettingsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.AddCustomDnsClick]: TelemetryScreenName.SettingsDnsServersScreen;
    [TelemetryActionName.AdguardDnsClick]: TelemetryScreenName.SettingsDnsServersScreen;
    [TelemetryActionName.AdguardNonfilteringDnsClick]: TelemetryScreenName.SettingsDnsServersScreen;
    [TelemetryActionName.AdguardFamilyDnsClick]: TelemetryScreenName.SettingsDnsServersScreen;
    [TelemetryActionName.GoogleDnsClick]: TelemetryScreenName.SettingsDnsServersScreen;
    [TelemetryActionName.CloudflareDnsClick]: TelemetryScreenName.SettingsDnsServersScreen;
    [TelemetryActionName.CiscoDnsClick]: TelemetryScreenName.SettingsDnsServersScreen;
    [TelemetryActionName.QuadDnsClick]: TelemetryScreenName.SettingsDnsServersScreen;
    [TelemetryActionName.SaveCustomDnsClick]: TelemetryScreenName.DialogAddCustomDns,
    [TelemetryActionName.InviteFriendClick]: TelemetryScreenName.FreeGbScreen;
    [TelemetryActionName.ConfirmEmailClick]: TelemetryScreenName.FreeGbScreen;
    [TelemetryActionName.AddGbDeviceClick]: TelemetryScreenName.FreeGbScreen;
    [TelemetryActionName.CopyLinkClick]: TelemetryScreenName.FreeGbInviteFriendScreen;
    [TelemetryActionName.GoToProductsClick]: TelemetryScreenName.FreeGbAddAnotherPlatformScreen;
    [TelemetryActionName.GetSubscriptionClick]: TelemetryScreenName.AccountScreen
    | TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.SellingBlockDisplayed]: TelemetryScreenName.GeneralSettingsScreen
    | TelemetryScreenName.AccountScreen
    | TelemetryScreenName.SupportScreen
    | TelemetryScreenName.AboutScreen
    | TelemetryScreenName.FreeGbScreen
    | TelemetryScreenName.ManageProfilesScreen
    | TelemetryScreenName.ExclusionsScreen;
    [TelemetryActionName.CloseSellingBlockClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.OpenAccountSettingsClick]: TelemetryScreenName.AccountScreen;
    [TelemetryActionName.FaqClick]: TelemetryScreenName.SupportScreen;
    [TelemetryActionName.ReportBugClick]: TelemetryScreenName.SupportScreen;
    [TelemetryActionName.LeaveFeedbackClick]: TelemetryScreenName.SupportScreen;
    [TelemetryActionName.SendReportClick]: TelemetryScreenName.SupportReportBugScreen;
    [TelemetryActionName.SendInfoClick]: TelemetryScreenName.SupportReportBugScreen;
    [TelemetryActionName.OfficialWebClick]: TelemetryScreenName.AboutScreen;
    [TelemetryActionName.ModeClick]: TelemetryScreenName.ExclusionsScreen;
    [TelemetryActionName.SearchWebsite]: TelemetryScreenName.ExclusionsScreen;
    [TelemetryActionName.AddWebsiteClick]: TelemetryScreenName.ExclusionsScreen;
    [TelemetryActionName.GeneralModeClick]: TelemetryScreenName.DialogExclusionsModeSelection;
    [TelemetryActionName.SelectiveModeClick]: TelemetryScreenName.DialogExclusionsModeSelection;
    [TelemetryActionName.SearchFromList]: TelemetryScreenName.DialogAddWebsiteExclusion;
    [TelemetryActionName.AddWebsiteFromList]: TelemetryScreenName.DialogAddWebsiteExclusion;
    [TelemetryActionName.SaveWebsiteClick]: TelemetryScreenName.DialogAddWebsiteExclusion;
    [TelemetryActionName.AddWebsiteManually]: TelemetryScreenName.DialogAddWebsiteExclusion;
    [TelemetryActionName.ExitInvalidDomainClick]: TelemetryScreenName.DialogExclusionsAddNotValidDomain;
    [TelemetryActionName.AddInvalidDomainClick]: TelemetryScreenName.DialogExclusionsAddNotValidDomain;
    [TelemetryActionName.ExtensionDataClick]: TelemetryScreenName.GeneralSettingsScreen;
    [TelemetryActionName.UsageDataPolicyClick]: TelemetryScreenName.UsageDataDialog;
    [TelemetryActionName.CancelLogOutClick]: TelemetryScreenName.DialogLogOut;
    [TelemetryActionName.LogOutClick]: TelemetryScreenName.DialogLogOut;
    [TelemetryActionName.NewReportClick]: TelemetryScreenName.SupportReportSendScreen;
    [TelemetryActionName.ActionsExportExclusionsClick]: TelemetryScreenName.ExclusionsScreen;
    [TelemetryActionName.ActionsImportExclusionsClick]: TelemetryScreenName.ExclusionsScreen;
    [TelemetryActionName.ActionsRemoveExclusionsClick]: TelemetryScreenName.ExclusionsScreen;
    [TelemetryActionName.CancelExclusionsRemovalClick]: TelemetryScreenName.DialogExclusionsRemoveAll;
    [TelemetryActionName.RemoveExclusionsClick]: TelemetryScreenName.DialogExclusionsRemoveAll;
    [TelemetryActionName.ImportGeneralExclusionsClick]: TelemetryScreenName.DialogImportedExclusions;
    [TelemetryActionName.ImportSelectiveExclusionsClick]: TelemetryScreenName.DialogImportedExclusions;
    [TelemetryActionName.QuickConnectClick]: TelemetryScreenName.GeneralSettingsScreen
    | TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.LastQuickConnectClick]: TelemetryScreenName.QuickConnectScreen;
    [TelemetryActionName.FastestQuickConnectClick]: TelemetryScreenName.QuickConnectScreen;
    [TelemetryActionName.LocationQuickConnectClick]: TelemetryScreenName.QuickConnectScreen;

    // Profile actions
    [TelemetryActionName.CreateProfileClick]: TelemetryScreenName.ManageProfilesScreen;
    [TelemetryActionName.AddNameProfilesClick]: TelemetryScreenName.DialogCreateProfile;
    [TelemetryActionName.DisableWebRtcClick]: TelemetryScreenName.GeneralSettingsScreen
    | TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.EnableWebRtcClick]: TelemetryScreenName.GeneralSettingsScreen
    | TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.EnableGeoSpoofingClick]: TelemetryScreenName.GeneralSettingsScreen
    | TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.DnsServerClick]: TelemetryScreenName.GeneralSettingsScreen
    | TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.SaveNewNameProfilesClick]: TelemetryScreenName.EditNameProfilesScreen;
    [TelemetryActionName.SwitchProfileClick]: TelemetryScreenName.ContextBasedScreen
    | TelemetryScreenName.HomeScreen
    | TelemetryScreenName.ManageProfilesScreen
    | TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.DeleteProfileClick]: TelemetryScreenName.DeleteProfilesScreen;
    [TelemetryActionName.ActionsRenameProfileClick]: TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.ActionsDeleteProfileClick]: TelemetryScreenName.ProfileSettingsScreen;
    [TelemetryActionName.ProfileSelectorClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.ManageProfilesClick]: TelemetryScreenName.HomeScreen;
    [TelemetryActionName.ProfileSelectorSettingsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.ManageProfilesSettingsClick]: TelemetryScreenName.ContextBasedScreen;
    [TelemetryActionName.AppliesToProfileClick]: TelemetryScreenName.GeneralSettingsScreen
    | TelemetryScreenName.QuickConnectScreen
    | TelemetryScreenName.ExclusionsScreen
    | TelemetryScreenName.SettingsDnsServersScreen;

    // Background notification actions
    [TelemetryActionName.NotificationFirstAuth]: TelemetryScreenName.Background;
    [TelemetryActionName.FirstAuthNotifyClick]: TelemetryScreenName.Background;
    [TelemetryActionName.NotificationPromoOffer]: TelemetryScreenName.Background;
    [TelemetryActionName.PromoOfferNotifyClick]: TelemetryScreenName.Background;
    [TelemetryActionName.Notification500MbLeft]: TelemetryScreenName.Background;
    [TelemetryActionName.FiveHundredMbLeftNotifyClick]: TelemetryScreenName.Background;
    [TelemetryActionName.NotificationSpeedReduced]: TelemetryScreenName.Background;
    [TelemetryActionName.SpeedReducedNotifyClick]: TelemetryScreenName.Background;
}

/**
 * Operating system names passed to telemetry.
 */
export enum TelemetryOs {
    MacOS = 'Mac',
    iOS = 'iOS',
    Windows = 'Windows',
    Android = 'Android',
    ChromeOS = 'ChromeOS',
    Linux = 'Linux',
    OpenBSD = 'OpenBSD',
    Fuchsia = 'Fuchsia',
}

/**
 * License status names passed to telemetry.
 */
export enum TelemetryLicenseStatus {
    Free = 'FREE',
    Premium = 'PREMIUM',
}

/**
 * Subscription duration names passed to telemetry.
 */
export enum TelemetrySubscriptionDuration {
    Monthly = 'MONTHLY',
    Annual = 'ANNUAL',
    Lifetime = 'LIFETIME',
    Other = 'OTHER',
}

/**
 * UI theme names passed to telemetry.
 */
export enum TelemetryTheme {
    Light = 'LIGHT',
    Dark = 'DARK',
    System = 'SYSTEM',
}

/**
 * Website exclusions mode names passed to telemetry.
 */
export enum TelemetryWebsiteExclusion {
    Off = 'OFF',
    General = 'GENERAL',
    Selective = 'SELECTIVE',
}
