import {
    action,
    computed,
    observable,
    runInAction,
} from 'mobx';

import { tabs } from '../../common/tabs';
import { log } from '../../common/logger';
import { SETTINGS_IDS, AppearanceTheme, type DisplayedLocation } from '../../common/constants';
import { messenger } from '../../common/messenger';
import { type PermissionsErrorData } from '../../common/notifierEvents';
import { ConnectivityStateType } from '../../common/connectivityState';
import { getHostname, getProtocol } from '../../common/utils/url';
import { animationService } from '../components/Settings/BackgroundAnimation/animationStateMachine';
import { type LimitedOfferData } from '../../background/limitedOfferService';
import { type PromoNotificationData } from '../../background/promoNotifications';
import { type DesktopAppPromoStatus } from '../../common/desktopAppPromo';
import { Prefs } from '../../common/prefs';
import { getThemeFromLocalStorage } from '../../common/useAppearanceTheme';
import { AnimationEvent, type AnimationState } from '../constants';

import type { RootStore } from './RootStore';
import { MAX_GET_POPUP_DATA_ATTEMPTS, RECALCULATE_PINGS_BTN_INACTIVITY_DELAY_MS, RequestStatus } from './constants';

/**
 * Minimal connectivity state shape used by the popup.
 */
interface ConnectivityState {
    value: ConnectivityStateType;
}

export class SettingsStore {
    @observable public canControlProxy: boolean = true;

    @observable public isCurrentTabExcluded: boolean;

    @observable public currentTabHostname: string;

    @observable private isRoutable: boolean = true;

    @observable private globalError: PermissionsErrorData | null;

    @observable public canBeExcluded: boolean = true;

    @observable private exclusionsInverted: boolean;

    @observable public checkPermissionsState = RequestStatus.Done;

    @observable private connectivityState: ConnectivityState = {
        value: ConnectivityStateType.Idle,
    };

    @observable public isRateVisible: boolean;

    @observable public isMobileEdgePromoBannerVisible: boolean;

    /**
     * Whether a free user clicked a premium-only location.
     * When set, the purchase paywall is shown instead of the locations screen.
     */
    @observable private premiumLocationClickedByFreeUser: boolean = false;

    @observable private hasLimitExceededDisplayed: boolean = false;

    @observable public promoNotification: PromoNotificationData | null = null;

    @observable public appearanceTheme: AppearanceTheme;

    @observable private darkThemeMediaQuery: MediaQueryList;

    @observable public systemTheme: AppearanceTheme = this.getSystemTheme();

    @observable public animationState: AnimationState = <AnimationState>animationService.initialState.value;

    @observable public showServerErrorPopup: boolean = false;

    @observable public isVpnBlocked: boolean = false;

    @observable public isHostPermissionsGranted: boolean = false;

    @observable public limitedOfferData: LimitedOfferData | null = null;

    @observable private limitedOfferTimer?: ReturnType<typeof setInterval>;

    @observable public hasDesktopAppForOs: boolean = false;

    /**
     * Desktop app promotion status reported by the background.
     */
    @observable private desktopAppPromoStatus: DesktopAppPromoStatus = {
        isIndicatorActive: false,
    };

    @observable public isAndroidBrowser: boolean = false;

    @observable public isLinux: boolean = false;

    @observable public isFirefox: boolean | null = null;

    @observable public arePingsRecalculating: boolean = false;

    @observable public forwarderDomain: string;

    private rootStore: RootStore;

    /**
     * The popup initialization is in progress: the animation is not played
     * until it finishes (see {@link finishInit}).
     */
    private isInitializing: boolean = true;

    /**
     * Number of the last started exclusion state refresh: the response of an
     * older refresh is dropped even when it belongs to the same profile.
     */
    private refreshGeneration = 0;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
    }

    @action private prohibitExclusion = (): void => {
        this.canBeExcluded = false;
    };

    @action
    private async checkProxyControl(): Promise<void> {
        const { canControlProxy } = await messenger.getCanControlProxy();
        runInAction(() => {
            this.canControlProxy = canControlProxy;
        });
    }

    @action public setCanControlProxy = ({ canControlProxy }: { canControlProxy: boolean }): void => {
        this.canControlProxy = canControlProxy;
    };

    @action private enableProxy = async (
        force = false,
        displayedLocation?: DisplayedLocation,
    ): Promise<void> => {
        await messenger.enableProxy(force, displayedLocation);
    };

    @action public disableProxy = async (force = false): Promise<void> => {
        await messenger.disableProxy(force);
    };

    @action public reconnectProxy = async (): Promise<void> => {
        await this.disableProxy(true);
        await this.enableProxy(true);
    };

    @action public setProxyState = async (
        value: boolean,
        displayedLocation?: DisplayedLocation,
    ): Promise<void> => {
        if (value) {
            await this.enableProxy(true, displayedLocation);
        } else {
            await this.disableProxy(true);
        }
    };

    @action public disableVpnOnCurrentTab = async (): Promise<void> => {
        try {
            await messenger.disableVpnByUrl(this.currentTabHostname);
            // plays the disconnection animation while connected
            this.setIsExcluded(true);
        } catch (e) {
            log.error('[vpn.SettingsStore]: ', e);
        }
    };

    @action public enableVpnOnCurrentTab = async (): Promise<void> => {
        try {
            await messenger.enableVpnByUrl(this.currentTabHostname);
            // plays the connection animation while connected
            this.setIsExcluded(false);
        } catch (e) {
            log.error('[vpn.SettingsStore]: ', e);
        }
    };

    @action public getExclusionsInverted = async (profileId: string): Promise<void> => {
        const exclusionsInverted = await messenger.getExclusionsInverted(profileId);
        runInAction(() => {
            this.exclusionsInverted = exclusionsInverted;
        });
    };

    /**
     * Re-reads the active profile's exclusion state: the mode flag and whether
     * VPN is disabled on the current tab. Called when the active profile changes
     * while the popup is open; the tab url is resolved here if the popup is
     * still loading. The result is applied only while it is the newest refresh
     * for the profile that is still active, so a superseded refresh cannot leave
     * the popup in the layout of a profile that is no longer selected.
     *
     * @param profileId Profile whose mode to read.
     */
    @action public refreshExclusionsState = async (profileId: string): Promise<void> => {
        this.refreshGeneration += 1;
        const generation = this.refreshGeneration;
        try {
            const url = await this.resolveCurrentTabUrl();
            const exclusionsInverted = await messenger.getExclusionsInverted(profileId);
            const isVpnEnabledByUrl = await messenger.isVpnEnabledByUrl(url);
            if (generation !== this.refreshGeneration
                || profileId !== this.rootStore.vpnStore.activeProfileId) {
                log.debug('[vpn.SettingsStore]: superseded refresh for profile', profileId);
                return;
            }

            runInAction(() => {
                this.exclusionsInverted = exclusionsInverted;
                this.setIsExcluded(!isVpnEnabledByUrl);
            });
        } catch (e) {
            log.error('[vpn.SettingsStore]: ', e);
        }
    };

    /**
     * Re-reads the exclusions state when a profile switch committed while the
     * popup data snapshot was in flight: the snapshot belongs to the profile
     * that was active when the request started, so it must not stay in force.
     *
     * @param snapshotProfileId Profile the applied snapshot belongs to.
     */
    @action public reconcileExclusionsWithActiveProfile = async (snapshotProfileId: string): Promise<void> => {
        const { activeProfileId } = this.rootStore.vpnStore;
        if (activeProfileId === snapshotProfileId) {
            return;
        }
        log.debug('[vpn.SettingsStore]: snapshot of', snapshotProfileId, 'superseded by', activeProfileId);
        await this.refreshExclusionsState(activeProfileId);
    };

    /**
     * Resolves the url of the current tab for the exclusion check: the resolved
     * hostname when it is available, otherwise the tab url itself — a profile
     * switch can commit while the popup is still loading, before the hostname is
     * known, and the background must not treat the tab as routed.
     *
     * @returns The url to check the exclusions for, or null when the tab has none.
     */
    private resolveCurrentTabUrl = async (): Promise<string | null> => {
        if (this.currentTabHostname) {
            return this.currentTabHostname;
        }
        const { url } = await tabs.getCurrent();
        return url || null;
    };

    @action public getCurrentTabHostname = async (): Promise<void> => {
        try {
            const result = await tabs.getCurrent();
            const { url } = result;
            runInAction(() => {
                const hostname = getHostname(url);
                const protocol = getProtocol(url);
                if (hostname) {
                    this.currentTabHostname = hostname;
                }

                switch (protocol) {
                    case 'https:':
                        break;
                    case 'http:':
                        break;
                    default:
                        this.prohibitExclusion();
                }
            });
        } catch (e) {
            log.error('[vpn.SettingsStore]: ', e);
        }
    };

    @action public setIsRoutable = (value: boolean): void => {
        this.isRoutable = value;
    };

    @action public setGlobalError(data: PermissionsErrorData | null): void {
        this.globalError = data;
    }

    @action public async checkPermissions(): Promise<void> {
        this.checkPermissionsState = RequestStatus.Pending;
        try {
            await messenger.checkPermissions();
            await this.rootStore.globalStore.getPopupData(MAX_GET_POPUP_DATA_ATTEMPTS);
        } catch (e) {
            log.info('[vpn.SettingsStore.checkPermissions]: ', e.message);
        }
        runInAction(() => {
            this.checkPermissionsState = RequestStatus.Done;
        });
    }

    @action private async clearPermissionError(): Promise<void> {
        this.globalError = null;
        await messenger.clearPermissionsError();
    }

    @computed
    public get displayNonRoutable(): boolean {
        if (this.exclusionsInverted) {
            return !this.isRoutable && this.isCurrentTabExcluded;
        }
        return !(this.isRoutable || this.isCurrentTabExcluded);
    }

    @action public async disableOtherProxyExtensions(): Promise<void> {
        await messenger.disableOtherExtensions();
        await this.checkProxyControl();
    }

    @computed
    public get hasGlobalError(): boolean {
        return !!this.globalError;
    }

    @computed
    public get hasLimitExceededError(): boolean {
        const { vpnStore } = this.rootStore;

        let maxDownloadedBytes = 0;
        let usedDownloadedBytes = 0;

        if (vpnStore.vpnInfo?.maxDownloadedBytes && vpnStore.vpnInfo?.usedDownloadedBytes) {
            maxDownloadedBytes = vpnStore.vpnInfo.maxDownloadedBytes;
            usedDownloadedBytes = vpnStore.vpnInfo.usedDownloadedBytes;
        }

        if (maxDownloadedBytes === 0) {
            return false;
        }

        return maxDownloadedBytes - usedDownloadedBytes < 0;
    }

    @computed
    public get showLimitExceededScreen(): boolean {
        return this.hasLimitExceededError && !this.hasLimitExceededDisplayed;
    }

    @action public setHasLimitExceededDisplayed(): void {
        this.hasLimitExceededDisplayed = true;
    }

    @action public setConnectivityState(state: ConnectivityState): void {
        this.connectivityState = state;
        this.updateAnimationState(state);
    }

    @computed
    public get isIdle(): boolean {
        return this.connectivityState.value === ConnectivityStateType.Idle;
    }

    @computed
    public get isConnected(): boolean {
        return this.connectivityState.value === ConnectivityStateType.Connected;
    }

    @computed
    public get isDisconnectedIdle(): boolean {
        return this.connectivityState.value === ConnectivityStateType.DisconnectedIdle;
    }

    @computed
    public get isConnectingIdle(): boolean {
        return this.connectivityState.value === ConnectivityStateType.ConnectingIdle;
    }

    @computed
    public get isDisconnectedRetrying(): boolean {
        return this.connectivityState.value === ConnectivityStateType.DisconnectedRetrying;
    }

    @computed
    public get isConnectingRetrying(): boolean {
        return this.connectivityState.value === ConnectivityStateType.ConnectingRetrying;
    }

    @action public checkRateStatus = async (): Promise<void> => {
        const value = await messenger.getSetting(SETTINGS_IDS.RATE_SHOW);
        runInAction(() => {
            this.isRateVisible = value;
        });
    };

    @action public hideRate = async (): Promise<void> => {
        await messenger.setSetting(SETTINGS_IDS.RATE_SHOW, false);
        runInAction(() => {
            this.isRateVisible = false;
        });
    };

    /**
     * Whether the "Why the desktop app is better" item is shown in the popup menu:
     * only free users whose OS has a desktop app see it.
     */
    @computed public get isDesktopAppPromoItemVisible(): boolean {
        return this.hasDesktopAppForOs && !this.rootStore.vpnStore.isPremiumToken;
    }

    /**
     * Whether the promo indicator is shown, both on the menu icon and on the menu
     * item.
     *
     * The background owns the counters and the dismissal; the plan and OS
     * conditions are added here, where the popup already holds them. Both render
     * sites read this single value, so they cannot drift apart.
     */
    @computed public get isDesktopAppPromoIndicatorVisible(): boolean {
        return this.isDesktopAppPromoItemVisible && this.desktopAppPromoStatus.isIndicatorActive;
    }

    @action public setDesktopAppPromoStatus = (status: DesktopAppPromoStatus): void => {
        this.desktopAppPromoStatus = status;
    };

    /**
     * Tells the background that the menu was opened while the indicator was
     * visible — the fifth such opening without a click hides it.
     */
    @action public registerDesktopAppPromoMenuOpened = async (): Promise<void> => {
        try {
            await messenger.registerDesktopAppPromoMenuOpened();
        } catch (e) {
            log.error('[vpn.SettingsStore]: Unable to register the menu opening:', e?.message);
        }
    };

    /**
     * Hides the indicator for good; awaited before opening a tab because the popup
     * may close and abort a pending message.
     */
    @action public hideDesktopAppPromoIndicator = async (): Promise<void> => {
        try {
            await messenger.hideDesktopAppPromoIndicator();
            runInAction(() => {
                this.desktopAppPromoStatus = { isIndicatorActive: false };
            });
        } catch (e) {
            log.error('[vpn.SettingsStore]: Unable to hide the promo indicator:', e?.message);
        }
    };

    @action public hideMobileEdgePromoBanner = async (): Promise<void> => {
        await messenger.hideMobileEdgePromoBanner();
        runInAction(() => {
            this.isMobileEdgePromoBannerVisible = false;
        });
    };

    @computed public get freeUserClickedPremiumLocation(): boolean {
        return this.premiumLocationClickedByFreeUser;
    }

    @action public setFreeUserClickedPremiumLocation = (state: boolean): void => {
        this.premiumLocationClickedByFreeUser = state;
    };

    @action public clearPremiumLocationPaywall = (): void => {
        this.premiumLocationClickedByFreeUser = false;
    };

    @action public setPromoNotification = (promoNotification: PromoNotificationData): void => {
        this.promoNotification = promoNotification;
    };

    /**
     * Close the promo notification modal
     */
    @action public onClosePromoNotification = async (): Promise<void> => {
        this.promoNotification = null;
        await messenger.setNotificationViewed(false);
    };

    @action public getAppearanceTheme = async (): Promise<void> => {
        let appearanceTheme = <AppearanceTheme>getThemeFromLocalStorage();
        if (appearanceTheme) {
            this.setAppearanceTheme(appearanceTheme);
            return;
        }

        appearanceTheme = await messenger.getSetting(SETTINGS_IDS.APPEARANCE_THEME);
        runInAction(() => {
            this.appearanceTheme = appearanceTheme;
        });
    };

    @action public setAppearanceTheme = (value: AppearanceTheme): void => {
        this.appearanceTheme = value;
    };

    /**
     * Whether VPN is disabled for the current site: the tab is excluded and its
     * protocol allows exclusions. Drives the popup layout (exclusions screen or
     * settings) and the background animation, so both stay in sync.
     */
    @computed
    public get isSiteExcluded(): boolean {
        return this.isCurrentTabExcluded && this.canBeExcluded;
    }

    /**
     * Sets whether the current tab is excluded from VPN and keeps the
     * background animation in sync with the new routing state of the tab.
     *
     * @param value Whether the tab is excluded.
     */
    @action public setIsExcluded = (value: boolean): void => {
        const isChanged = this.isCurrentTabExcluded !== value;
        this.isCurrentTabExcluded = value;
        if (isChanged) {
            this.updateAnimationStateBySite();
        }
    };

    /**
     * Marks the popup initialization as started: until it finishes, the
     * animation is not played — it lands on the resulting state instead.
     */
    @action public startInit = (): void => {
        this.isInitializing = true;
    };

    /**
     * Completes the popup initialization: the animation lands on the state of
     * the current tab without playing a transition.
     */
    @action public finishInit = (): void => {
        if (!this.isInitializing) {
            return;
        }
        this.isInitializing = false;
        const isVpnEnabled = this.isConnected && !this.isSiteExcluded;
        animationService.send(isVpnEnabled ? AnimationEvent.InitEnabled : AnimationEvent.InitDisabled);
    };

    /**
     * Plays the animation of the tab routing state: the disconnection animation
     * when the site stops being routed through VPN, and the connection one when
     * it is routed again while the tunnel is up. Does nothing while the popup is
     * still initializing.
     */
    @action private updateAnimationStateBySite = (): void => {
        if (this.isInitializing) {
            return;
        }
        if (this.isSiteExcluded) {
            animationService.send(AnimationEvent.SiteExcluded);
            return;
        }
        if (this.isConnected) {
            animationService.send(AnimationEvent.VpnConnected);
        }
    };

    @action private updateDarkThemeMediaQuery = (): void => {
        this.darkThemeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    };

    @action private updateSystemTheme = (): void => {
        this.systemTheme = this.darkThemeMediaQuery.matches
            ? AppearanceTheme.Dark
            : AppearanceTheme.Light;
    };

    private getSystemTheme(): AppearanceTheme.Dark | AppearanceTheme.Light {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
            ? AppearanceTheme.Dark
            : AppearanceTheme.Light;
    }

    @action public trackSystemTheme = (): void => {
        this.updateDarkThemeMediaQuery();
        this.updateSystemTheme();
        this.darkThemeMediaQuery.addEventListener('change', this.updateSystemTheme);
    };

    @action public stopTrackSystemTheme = (): void => {
        this.darkThemeMediaQuery.removeEventListener('change', this.updateSystemTheme);
    };

    @action public setAnimationState = (value: AnimationState): void => {
        this.animationState = value;
    };

    @action private updateAnimationState = (state: ConnectivityState): void => {
        if (this.isInitializing) {
            return;
        }
        if (this.isSiteExcluded) {
            // The site is not routed through VPN, so the animation stays in the
            // disabled state whatever the tunnel state is.
            animationService.send(AnimationEvent.VpnDisconnected);
            return;
        }
        switch (state.value) {
            case ConnectivityStateType.Connected: {
                animationService.send(AnimationEvent.VpnConnected);
                break;
            }
            case ConnectivityStateType.DisconnectedIdle: {
                animationService.send(AnimationEvent.VpnDisconnected);
                break;
            }
            case ConnectivityStateType.DisconnectedRetrying: {
                animationService.send(AnimationEvent.VpnDisconnectedRetrying);
                break;
            }
            default:
                animationService.send(AnimationEvent.VpnDisconnected);
        }
    };

    public handleAnimationEnd = (): void => {
        animationService.send(AnimationEvent.AnimationEnded);
    };

    @action public openServerErrorPopup = (): void => {
        this.showServerErrorPopup = true;
    };

    @action public closeServerErrorPopup = (): void => {
        this.showServerErrorPopup = false;
    };

    @computed
    public get showNotificationModal(): boolean {
        if (!this.promoNotification) {
            return false;
        }

        const { url, text } = this.promoNotification;

        if (!url || !text) {
            return false;
        }

        return true;
    }

    /**
     * Whether a dialog owned by this store is open.
     *
     * Popup dialogs are not centralised, so every store that owns dialogs lists
     * them here; the popup UI store aggregates these getters.
     */
    @computed
    public get isModalOpen(): boolean {
        return this.showNotificationModal || this.showServerErrorPopup;
    }

    @action public setIsVpnBlocked = (value: boolean): void => {
        this.isVpnBlocked = value;
    };

    @action public setShowMobileEdgePromoBanner(value: boolean): void {
        this.isMobileEdgePromoBannerVisible = value;
    }

    @action public setHostPermissionsError = (value: boolean): void => {
        this.isHostPermissionsGranted = value;
    };

    /**
     * Sets value to {@link limitedOfferData} and starts countdown timer if value is not null.
     */
    @action public setLimitedOfferData = (value: LimitedOfferData | null): void => {
        this.limitedOfferData = value;
        if (value) {
            this.startCountdown();
        }
    };

    /**
     * Checks whether the limited offer should be displayed.
     */
    @computed
    public get isLimitedOfferActive(): boolean {
        return !!this.limitedOfferData;
    }

    /**
     * Starts countdown timer based on store's value {@link limitedOfferData.timeLeftMs}.
     */
    @action private startCountdown = (): void => {
        this.limitedOfferTimer = setInterval(() => {
            runInAction(() => {
                if (this.limitedOfferData?.timeLeftMs === 0) {
                    clearInterval(this.limitedOfferTimer);
                    return;
                }
                if (this.limitedOfferData) {
                    this.limitedOfferData.timeLeftMs -= 1000;
                }
            });
        }, 1000);
    };

    /**
     * Checks whether the desktop AdGuard VPN apps are supported for the current OS.
     * Sets the result to {@link hasDesktopAppForOs}.
     */
    @action public async setHasDesktopAppForOs(): Promise<void> {
        const hasDesktopAppForOs = await Prefs.hasDesktopAppForOs();
        runInAction(() => {
            this.hasDesktopAppForOs = hasDesktopAppForOs;
        });
    }

    /**
     * Checks whether the extension is running on Linux.
     * Sets the result to {@link isLinux}.
     */
    @action public async setIsLinux(): Promise<void> {
        const isLinux = await Prefs.isLinux();
        runInAction(() => {
            this.isLinux = isLinux;
        });
    }

    /**
     * Checks whether the extension is running on a android browser.
     * Sets the result to {@link isAndroidBrowser}
     */
    @action public async setIsAndroidBrowser(): Promise<void> {
        const isAndroid = await Prefs.isAndroid();
        runInAction(() => {
            this.isAndroidBrowser = isAndroid;
        });
    }

    /**
     * Checks whether the extension is running on Firefox (any platform).
     * Sets the result to {@link isFirefox}
     */
    @action public setIsFirefox(): void {
        this.isFirefox = Prefs.isFirefox();
    }

    /**
     * Sets the {@link arePingsRecalculating} to the specified value.
     *
     * @param value Value to set.
     */
    @action private setArePingsRecalculating(value: boolean): void {
        this.arePingsRecalculating = value;
    }

    /**
     * Sets the {@link arePingsRecalculating} to true,
     * and refreshes locations from the server.
     *
     * After the locations are refreshed, sets the {@link arePingsRecalculating} to false.
     */
    @action public async refreshLocations(): Promise<void> {
        this.setArePingsRecalculating(true);
        // set the fastest locations to the cached value to avoid showing the skeleton
        this.rootStore.vpnStore.setCachedFastestLocations();

        await messenger.refreshLocations();

        setTimeout(() => {
            this.setArePingsRecalculating(false);
            // reset the fastest locations to display the actual locations
            this.rootStore.vpnStore.resetCachedFastestLocations();
        }, RECALCULATE_PINGS_BTN_INACTIVITY_DELAY_MS);
    }

    /**
     * Sets the forwarder domain to the specified value.
     *
     * @param value Value to set.
     */
    @action public setForwarderDomain(value: string): void {
        this.forwarderDomain = value;
    }
}
