import {
    action,
    computed,
    observable,
    runInAction,
} from 'mobx';

import { compareByEffectivePing, isLocationAvailableForToken } from '../../common/helpers';
import { messenger } from '../../common/messenger';
import { translator } from '../../common/translator';
import type { LocationWithPing } from '../../background/endpoints/LocationWithPing';
import type { PingData } from '../../background/endpoints/locationsService';
import type { VpnExtensionInfoInterface } from '../../common/schema/endpoints/vpnInfo';
import type { ProfileInfo } from '../../background/schema/profiles/profile';
import {
    getProfileDisplayName,
    DEFAULT_PROFILE_ID,
    type ActiveProfileChangedPayload,
    ProfileSwitchTracker,
} from '../../common/profiles';
import { daysToRenewal } from '../../common/utils/date';
import { animationService } from '../components/Settings/BackgroundAnimation/animationStateMachine';
import { AnimationEvent, AnimationState } from '../constants';
import { type ForwarderUrlQueryKey } from '../../background/config';
import { LocationsTab } from '../../background/endpoints/locationsEnums';
import { containsIgnoreCase } from '../../common/components/SearchHighlighter/helpers';

import type { RootStore } from './RootStore';

interface Pings {
    [key: string]: PingData,
}

interface LocationState extends PingData {
    locationId: string;
}

export interface LocationData extends LocationWithPing {
    selected?: boolean;
    saved?: boolean;
}

export class VpnStore {
    private rootStore: RootStore;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
    }

    /**
     * List of all locations.
     */
    @observable public locations: LocationData[] = [];

    /**
     * List of so-called cached fastest locations — actually the list of previously calculated fastest locations.
     * but with pruned ping values to display them while pings are recalculating.
     *
     * Needed to avoid skeleton displaying instead of the fastest locations list.
     */
    @observable private cachedFastestLocations: LocationData[] = [];

    @observable private pings: Pings = {};

    @observable public selectedLocation: LocationData;

    @observable public searchValue = '';

    @observable public vpnInfo: VpnExtensionInfoInterface | null = null;

    @observable public tooManyDevicesConnected = false;

    @observable public maxDevicesAllowed: number | null = null;

    @observable public isPremiumToken: boolean;

    /**
     * Locations tab.
     */
    @observable public locationsTab: LocationsTab;

    /**
     * All profiles (id + name).
     */
    @observable public profiles: ProfileInfo[] = [];

    /**
     * Encapsulates the profile switch state machine with MobX bindings.
     */
    private switchTracker = new ProfileSwitchTracker(DEFAULT_PROFILE_ID);

    /**
     * Currently active profile ID.
     */
    public get activeProfileId(): string {
        return this.switchTracker.activeProfileId;
    }

    /**
     * Whether a profile switch is in progress.
     */
    public get isSwitchingProfile(): boolean {
        return this.switchTracker.isSwitching;
    }

    /**
     * Incremented on each profile switch error; used by the toast to detect
     * repeated failures even when the toast is already visible.
     */
    @observable public profileSwitchNotification = 0;

    /**
     * Set of saved location IDs.
     */
    @observable private savedLocationIds: Set<string> = new Set();

    @action public setSearchValue = (value: string): void => {
        // do not trim, or change logic see issue AG-2233
        this.searchValue = value;
    };

    @action public setLocations = (locations: LocationData[]): void => {
        if (!locations) {
            return;
        }

        this.locations = locations;
        this.pings = {};

        // Update selected location data (e.g. translated names after locale change).
        if (this.selectedLocation) {
            const updated = locations.find((l) => l.id === this.selectedLocation.id);
            if (updated) {
                this.selectedLocation = { ...updated };
            }
        }
    };

    @action public updateLocationState = (state: LocationState): void => {
        const id = state.locationId;
        this.pings[id] = state;
    };

    /**
     * Applies the picked location to the current session and asks
     * the background to connect or reconnect the VPN.
     *
     * @param id Picked location id.
     *
     * @returns True when the background applied the location, false when it
     *   rejected the pick.
     *
     * @throws When the location is not in the popup list at all.
     */
    @action public selectLocation = async (id: string): Promise<boolean> => {
        animationService.send(AnimationEvent.LocationSelected);

        const selectedLocation = this.locations.find((location) => {
            return location.id === id;
        });

        if (!selectedLocation) {
            throw new Error(`No endpoint with id: '${id}' found`);
        }

        const isLocationApplied = await messenger.setCurrentLocation({
            profileId: this.activeProfileId,
            locationId: selectedLocation.id,
            persistToProfile: false,
            connectIfIdle: true,
        });

        if (!isLocationApplied) {
            // End the switching animation the pick started: the tunnel was not touched.
            if (animationService.getSnapshot().matches(AnimationState.VpnSwitchingLocation)) {
                animationService.send(AnimationEvent.VpnConnected);
            }

            return false;
        }

        runInAction(() => {
            this.selectedLocation = { ...selectedLocation };
        });

        return true;
    };

    @action public setSelectedLocation = (location: LocationData): void => {
        if (!location) {
            return;
        }
        if (!this.selectedLocation
            || (this.selectedLocation && this.selectedLocation.id !== location.id)) {
            this.selectedLocation = { ...location };
        }
    };

    @computed
    public get activeProfileName(): string | undefined {
        return this.getProfileName(this.activeProfileId);
    }

    /**
     * Resolves the display name of a profile by its ID.
     *
     * @param profileId Profile ID.
     *
     * @returns Profile display name, or undefined when the profile is unknown.
     */
    private getProfileName(profileId: string): string | undefined {
        const profile = this.profiles.find((p) => p.id === profileId);
        if (!profile) {
            return undefined;
        }
        return getProfileDisplayName(profile.id, profile.name);
    }

    @computed
    public get filteredLocations(): LocationData[] {
        const locations = this.locations || [];

        return locations
            .filter((location) => {
                // If searching, we search from all locations (not depending on the all / saved tab)
                if (this.showSearchResults) {
                    return containsIgnoreCase(location.cityName, this.searchValue)
                        || containsIgnoreCase(location.countryCode, this.searchValue)
                        || containsIgnoreCase(location.countryName, this.searchValue);
                }

                // Include if it's a all tab or if it's a saved tab and the location is saved
                return !this.isSavedLocationsTab || this.savedLocationIds.has(location.id);
            })
            .map((location) => {
                const enrichedLocation = this.enrichWithStateData(location);
                const selected = this.selectedLocation && this.selectedLocation.id === location.id;

                return { ...enrichedLocation, selected };
            })
            .sort((a, b) => {
                const compareCountryName = a.countryName.localeCompare(b.countryName);

                // If country names are different, sort by country name
                if (compareCountryName !== 0) {
                    return compareCountryName;
                }

                // If country names are the same, sort by city name
                return a.cityName.localeCompare(b.cityName);
            });
    }

    /**
     * Enriches location with ping data and saved status
     * @param location Base location data
     *
     * @returns Location with ping, availability, and saved status.
     */
    private enrichWithStateData = (location: LocationData): LocationData => {
        const pingData = this.pings[location.id];
        const saved = this.savedLocationIds.has(location.id);

        if (!pingData) {
            return { ...location, saved };
        }

        const { ping, available } = pingData;

        return {
            ...location,
            ping,
            available,
            saved,
        };
    };

    /**
     * Calculated the fastest of all locations, prunes their pings,
     * and sets a new list to {@link cachedFastestLocations}.
     */
    @action public setCachedFastestLocations = (): void => {
        this.cachedFastestLocations = this.calculateFastestLocations(this.locations).map((location) => {
            return { ...location, ping: null };
        });
    };

    /**
     * Sets the value of {@link cachedFastestLocations} to empty array.
     */
    @action public resetCachedFastestLocations = (): void => {
        this.cachedFastestLocations = [];
    };

    /**
     * Calculates the fastest location based on passed `locations` list.
     *
     * @param locations List of locations to calculate the fastest from.
     *
     * @returns List of 3 fastest locations.
     */
    private calculateFastestLocations = (locations: LocationData[]): LocationData[] => {
        const FASTEST_LOCATIONS_COUNT = 3;
        // Premium-only locations are not available to free users, so they must
        // not occupy the fastest list, mirroring the background resolution.
        const availableLocations = locations.filter((location) => {
            return isLocationAvailableForToken(location, this.isPremiumToken);
        });
        const sortedLocations = availableLocations
            .map(this.enrichWithStateData)
            .filter((location): location is LocationData & { ping: number } => !!location.ping)
            .sort(compareByEffectivePing)
            .map((location) => {
                if (this.selectedLocation && this.selectedLocation.id === location.id) {
                    return { ...location, selected: true };
                }
                return { ...location };
            });
        // Display the fastest when the pings are calculated for every selectable
        // location, or when at least three pings are ready.
        if (sortedLocations.length === availableLocations.length
            || sortedLocations.length >= FASTEST_LOCATIONS_COUNT) {
            return sortedLocations.slice(0, FASTEST_LOCATIONS_COUNT);
        }
        return [];
    };

    /**
     * Returns the list of fastest locations to display.
     *
     * If pings are recalculating, returns the list of cached fastest locations if they were calculated before.
     * Otherwise, calculates the fastest locations based on {@link locations} list.
     */
    @computed
    public get fastestLocationsToDisplay(): LocationData[] {
        const locations = this.locations || [];

        if (this.rootStore.settingsStore.arePingsRecalculating
            && this.cachedFastestLocations.length > 0) {
            return this.cachedFastestLocations;
        }

        return this.calculateFastestLocations(locations);
    }

    @computed
    public get countryNameToDisplay(): string {
        return this.selectedLocation?.countryName;
    }

    @computed
    public get countryCodeToDisplay(): string {
        return this.selectedLocation?.countryCode;
    }

    @computed
    public get cityNameToDisplay(): string {
        if (this.selectedLocation?.virtual) {
            return `${this.selectedLocation?.cityName} (${translator.getMessage('endpoints_location_virtual')})`;
        }
        return this.selectedLocation?.cityName;
    }

    @action public setVpnInfo = (vpnInfo: VpnExtensionInfoInterface): void => {
        if (!vpnInfo) {
            return;
        }
        this.vpnInfo = vpnInfo;
    };

    @computed
    private get bandwidthFreeMbits(): number | null {
        if (!this.vpnInfo || !this.vpnInfo.bandwidthFreeMbits) {
            return null;
        }
        return this.vpnInfo.bandwidthFreeMbits;
    }

    @computed
    public get premiumPromoEnabled(): boolean | null {
        if (!this.vpnInfo?.premiumPromoEnabled) {
            return null;
        }
        return this.vpnInfo.premiumPromoEnabled;
    }

    @computed
    private get premiumPromoPage(): string | null {
        if (!this.vpnInfo?.premiumPromoPage) {
            return null;
        }
        return this.vpnInfo.premiumPromoPage;
    }

    @computed
    public get remainingTraffic(): number {
        if (this.vpnInfo?.maxDownloadedBytes === undefined || this.vpnInfo?.usedDownloadedBytes === undefined) {
            return 0;
        }

        return this.vpnInfo.maxDownloadedBytes - this.vpnInfo.usedDownloadedBytes;
    }

    @computed
    public get daysToTrafficRenewal(): number {
        if (!this.vpnInfo?.renewalTrafficDate) {
            return 0;
        }
        return daysToRenewal(new Date(), this.vpnInfo.renewalTrafficDate);
    }

    @computed
    public get trafficUsingProgress(): number {
        const HUNDRED_PERCENT = 100;

        if (!this.vpnInfo?.maxDownloadedBytes) {
            return HUNDRED_PERCENT;
        }

        return Math.floor((this.remainingTraffic / this.vpnInfo.maxDownloadedBytes) * HUNDRED_PERCENT);
    }

    @computed
    public get showSearchResults(): boolean {
        return this.searchValue.length > 0;
    }

    @computed
    public get isSavedLocationsTab(): boolean {
        return this.locationsTab === LocationsTab.Saved;
    }

    @computed
    public get notSearchingAndSavedTab(): boolean {
        return !this.showSearchResults && !this.isSavedLocationsTab;
    }

    @action
    public setIsPremiumToken(isPremiumToken: boolean): void {
        this.isPremiumToken = isPremiumToken;
        if (isPremiumToken) {
            this.rootStore.settingsStore.clearPremiumLocationPaywall();
        }
    }

    @action
    public async requestIsPremiumToken(): Promise<void> {
        const isPremiumToken = await messenger.checkIsPremiumToken();
        runInAction(() => {
            this.setIsPremiumToken(isPremiumToken);
        });
    }

    @computed
    public get selectedLocationPing(): number | null {
        if (!this.locations) {
            return null;
        }

        const selectedLocationId = this.selectedLocation?.id;
        const currentLocation = this.locations.find((location) => {
            return location.id === selectedLocationId;
        });

        // return selected location ping if it's missing from locations list (AG-3184)
        if (!currentLocation) {
            return this.selectedLocation?.ping || null;
        }

        let ping: number | null = currentLocation?.ping || null;
        // update with fresh values from pings storage
        if (this.pings[selectedLocationId]) {
            ping = this.pings[selectedLocationId].ping;
        }

        return ping;
    }

    /**
     * Opens Premium Promo Page in new tab.
     */
    public openPremiumPromoPage = async (): Promise<void> => {
        await messenger.openPremiumPromoPage();
    };

    /**
     * Opens Subscribe Promo Page in new tab.
     */
    public openSubscribePromoPage = async (): Promise<void> => {
        await messenger.openSubscribePromoPage();
    };

    /**
     * Opens forwarder URL in new tab by appending email query param if user is logged in.
     *
     * @param forwarderUrlQueryKey Forwarder query key.
     */
    public openForwarderUrlWithEmail = async (forwarderUrlQueryKey: ForwarderUrlQueryKey): Promise<void> => {
        await messenger.openForwarderUrlWithEmail(forwarderUrlQueryKey);
    };

    @action public setTooManyDevicesConnected = (state: boolean): void => {
        this.tooManyDevicesConnected = state;
    };

    /**
     * Whether a dialog owned by this store is open.
     *
     * Popup dialogs are not centralised, so every store that owns dialogs lists
     * them here; the popup UI store aggregates these getters.
     */
    @computed
    public get isModalOpen(): boolean {
        return this.tooManyDevicesConnected;
    }

    @action public setMaxDevicesAllowed = (maxDevicesAllowed: number): void => {
        this.maxDevicesAllowed = maxDevicesAllowed;
    };

    /**
     * Forces update of locations list from server
     * and updates locations list in store.
     *
     * @returns Promise of Forcibly updated locations list.
     */
    public forceUpdateLocations = async (): Promise<LocationData[]> => {
        const locations = await messenger.forceUpdateLocations();
        return locations ?? [];
    };

    /**
     * Marks a profile switch as in progress and sets the target profile.
     *
     * @param profileId The target profile ID being switched to.
     */
    public startSwitchingProfile = (profileId: string): void => {
        this.switchTracker.startSwitch(profileId);
    };

    /**
     * Handles the ACTIVE_PROFILE_CHANGED event from the background.
     * Updates profile state and shows the error toast for a failed switch:
     * successful switches are reported by the options page only.
     *
     * @param payload Event payload with profile ID and success flag.
     */
    @action
    public handleProfileChanged = (payload: ActiveProfileChangedPayload): void => {
        this.switchTracker.completeSwitch(payload);

        if (!payload.success) {
            this.profileSwitchNotification += 1;
        }
    };

    /**
     * Applies initial profile state from popup data, only if no
     * live event has updated it yet.
     *
     * @param activeProfileId Active profile ID from the initial data snapshot.
     * @param switchingProfileId Target profile ID, or `null` if idle.
     */
    public setInitialSwitchingProfile = (activeProfileId: string, switchingProfileId: string | null): void => {
        this.switchTracker.applyInitialData(activeProfileId, switchingProfileId);
    };

    /**
     * Clears the profile switch error notification.
     */
    @action
    public clearProfileSwitchNotification = (): void => {
        this.profileSwitchNotification = 0;
    };

    /**
     * Sets the profiles list.
     *
     * @param profiles All profiles (id + name).
     */
    @action public setProfiles = (profiles: ProfileInfo[]): void => {
        this.profiles = profiles;
    };

    /**
     * Sets locations tab to the store.
     *
     * @param locationsTab New locations tab.
     */
    @action public setLocationsTab = (locationsTab: LocationsTab): void => {
        this.locationsTab = locationsTab;
    };

    /**
     * Saves locations tab in local storage and sets it to the store.
     *
     * @param locationsTab New locations tab.
     */
    @action public saveLocationsTab = async (locationsTab: LocationsTab): Promise<void> => {
        // Do nothing if the tab is the same
        if (this.locationsTab === locationsTab) {
            return;
        }

        await messenger.saveLocationsTab(locationsTab);
        runInAction(() => {
            this.setLocationsTab(locationsTab);
        });
    };

    /**
     * Sets saved location IDs to the store.
     *
     * @param savedLocationIds Saved location IDs.
     */
    @action public setSavedLocationIds = (savedLocationIds: string[]): void => {
        this.savedLocationIds = new Set(savedLocationIds);
    };

    /**
     * Adds saved location by its ID.
     *
     * @param locationId Location ID to add.
     */
    @action public addSavedLocation = async (locationId: string): Promise<void> => {
        if (this.savedLocationIds.has(locationId)) {
            return;
        }

        await messenger.addSavedLocation(locationId);
        runInAction(() => {
            this.savedLocationIds.add(locationId);
        });
    };

    /**
     * Removes saved location by its ID.
     *
     * @param locationId Location ID to remove.
     */
    @action private removeSavedLocation = async (locationId: string): Promise<void> => {
        if (!this.savedLocationIds.has(locationId)) {
            return;
        }

        await messenger.removeSavedLocation(locationId);
        runInAction(() => {
            this.savedLocationIds.delete(locationId);
        });
    };

    /**
     * Toggles saved location by its ID.
     *
     * @param locationId Location ID to toggle.
     * @returns Promise with true if location was added, false if location was removed.
     */
    @action public toggleSavedLocation = async (locationId: string): Promise<boolean> => {
        if (this.savedLocationIds.has(locationId)) {
            this.removeSavedLocation(locationId);
            return false;
        }

        this.addSavedLocation(locationId);
        return true;
    };
}
