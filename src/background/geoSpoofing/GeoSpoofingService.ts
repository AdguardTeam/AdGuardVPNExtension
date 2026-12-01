import { type Runtime } from 'webextension-polyfill';

import { NO_SPOOF, type GeoSpoofingResponse } from '../../common/geoSpoofing/types';
import { log } from '../../common/logger';
import { Permissions } from '../../common/permissions';
import { connectivityService } from '../connectivity/connectivityService';
import { exclusions } from '../exclusions';
import { locationsService } from '../endpoints/locationsService';
import { profilesService } from '../profiles';
import { nonRoutable } from '../routability/nonRoutable';
import { settings } from '../settings';
import { StateData } from '../stateStorage/StateData';
import { StorageKey } from '../schema';

import { geoSpoofingDependenciesReady } from './dependenciesReady';
import { type GeoOffset } from './geoOffset';
import { applyGeoOffset, createGeoOffset } from './geoOffset';

/**
 * Protocols of frame URLs without a meaningful host; the routing decision
 * falls back to the top-level tab URL for these.
 */
const NON_HOST_PROTOCOLS = ['about:', 'data:'];

/**
 * Protocol of blob URLs, which have an empty host but embed the origin of
 * the document that created them.
 */
const BLOB_PROTOCOL = 'blob:';

/**
 * Protocols whose origin can decide VPN routing.
 */
const ROUTABLE_PROTOCOLS = ['http:', 'https:'];

/**
 * Extracts the routable origin embedded in a blob URL.
 *
 * `blob:https://example.com/<uuid>` has an empty host, so the blob URL
 * itself cannot be routed; its origin (`https://example.com`) can.
 *
 * @param blobUrl Blob URL of the frame.
 *
 * @returns Embedded http(s) origin, or null when it cannot be resolved.
 */
const getBlobOrigin = (blobUrl: string): string | null => {
    try {
        const { origin } = new URL(blobUrl);
        const { protocol } = new URL(origin);
        return ROUTABLE_PROTOCOLS.includes(protocol) ? origin : null;
    } catch {
        return null;
    }
};

/**
 * Returns the http(s) origin of the sender, when the browser reports one.
 * Chromium and Firefox 126+ set `origin` on the sender (it is the creator's
 * origin for `about:blank` / `srcdoc` frames); older Firefox versions and the
 * typings do not know it.
 *
 * @param sender Extension message sender metadata.
 *
 * @returns Routable origin, or null.
 */
const getSenderOrigin = (sender: Runtime.MessageSender): string | null => {
    if (!('origin' in sender) || typeof sender.origin !== 'string') {
        return null;
    }

    try {
        return ROUTABLE_PROTOCOLS.includes(new URL(sender.origin).protocol) ? sender.origin : null;
    } catch {
        return null;
    }
};

/**
 * Resolves the URL that decides VPN routing for the calling frame.
 *
 * Uses the frame's own host (matches the actual per-frame proxy routing).
 * `blob:` frames are routed by the origin embedded in the URL, because the
 * blob URL itself has an empty host; `about:` / `data:` frames
 * (`about:blank`, `srcdoc`) take the origin they inherit from their creator
 * when the browser reports it and fall back to the top-level tab URL
 * otherwise, as do unresolvable blob URLs.
 *
 * @param sender Extension message sender metadata.
 *
 * @returns URL to check, or null.
 */
const getFrameUrl = (sender: Runtime.MessageSender): string | null => {
    const frameUrl = sender.url ?? null;

    if (!frameUrl) {
        return sender.tab?.url ?? null;
    }

    if (frameUrl.startsWith(BLOB_PROTOCOL)) {
        return getBlobOrigin(frameUrl) ?? getSenderOrigin(sender) ?? sender.tab?.url ?? frameUrl;
    }

    if (NON_HOST_PROTOCOLS.some((protocol) => frameUrl.startsWith(protocol))) {
        return getSenderOrigin(sender) ?? sender.tab?.url ?? frameUrl;
    }

    return frameUrl;
};

/**
 * Answers, for a given frame, "should this Geolocation call be spoofed,
 * and with which coordinates?" — always fresh, with an offset that is
 * stable while connected to the same location.
 *
 * The decision is intentionally re-evaluated on every call so that changes
 * to the toggle, exclusions, active profile or connectivity apply on the
 * next request without any page reload.
 */
export class GeoSpoofingService {
    /**
     * Persisted offset of the connected location.
     */
    private readonly offsetState = new StateData(StorageKey.GeoSpoofingState);

    /**
     * Offset resolutions in flight by location ID, shared by concurrent
     * callers so that simultaneous first requests (several frames, a location
     * change or a service-worker restart) do not generate different offsets.
     */
    private readonly offsetsInFlight = new Map<string, Promise<GeoOffset>>();

    /**
     * Reads the stored offset for the location or creates and stores a new one.
     *
     * @param locationId Connected location ID.
     * @param latitude Connected location latitude in degrees.
     *
     * @returns Stable offset for the location.
     */
    private async loadOrCreateOffset(locationId: string, latitude: number): Promise<GeoOffset> {
        const state = await this.offsetState.get();
        if (state && state.locationId === locationId) {
            return {
                dLat: state.dLat,
                dLon: state.dLon,
                accuracyM: state.accuracyM,
            };
        }

        const offset = createGeoOffset(latitude);
        await this.offsetState.set({
            locationId,
            ...offset,
        });
        return offset;
    }

    /**
     * Returns the offset for the connected location, reusing the stored one
     * while the location ID is unchanged (survives service-worker
     * restarts; cleared on browser restart with session storage).
     *
     * @param locationId Connected location ID.
     * @param latitude Connected location latitude in degrees.
     *
     * @returns Stable offset for the location.
     */
    private getOffset(locationId: string, latitude: number): Promise<GeoOffset> {
        const pending = this.offsetsInFlight.get(locationId);
        if (pending) {
            return pending;
        }

        const promise = this.loadOrCreateOffset(locationId, latitude);
        this.offsetsInFlight.set(locationId, promise);
        const clear = (): void => {
            this.offsetsInFlight.delete(locationId);
        };
        promise.then(clear, clear);
        return promise;
    }

    /**
     * Resolves the spoof decision for the frame that sent the request.
     *
     * The URL is always derived from trusted sender metadata — never from
     * the message payload, which page scripts can forge.
     *
     * @param sender Extension message sender metadata.
     *
     * @returns Spoof decision with coordinates, or no-spoof.
     */
    public async getSpoofedPosition(sender: Runtime.MessageSender): Promise<GeoSpoofingResponse> {
        try {
            // A request can arrive while the service worker is still
            // starting, before settings and connectivity are restored.
            await geoSpoofingDependenciesReady;

            const activeSettings = profilesService.getActiveProfileSettings();
            if (!activeSettings.geoSpoofingEnabled) {
                return NO_SPOOF;
            }

            // Chromium keeps injecting the registered script after the
            // optional `scripting` permission is revoked, and the scripting
            // API cannot unregister it at that point, so the permission is
            // re-checked here.
            if (!(await Permissions.isScriptingAvailable())) {
                log.debug('[vpn.GeoSpoofingService.getSpoofedPosition]: Scripting permission is missing, not spoofing');
                return NO_SPOOF;
            }

            // The restored connection is reported as "retrying" until the
            // websocket reconnects, while the proxy keeps routing traffic.
            // After a browser restart the state is idle until the saved
            // "connected" intent is applied, so only there the persisted flag
            // decides. A disconnect with an error (e.g. too many devices)
            // turns the proxy off without resetting the flag, hence
            // `DisconnectedIdle` never spoofs.
            if (connectivityService.isVPNDisconnectedIdle()) {
                return NO_SPOOF;
            }
            if (connectivityService.isVPNIdle() && !settings.isProxyEnabled()) {
                return NO_SPOOF;
            }

            // After a browser restart the session location is empty and, with
            // the "fastest location" quick connect, is not restored from the
            // profile; the profile still holds the last connected location.
            const selectedLocation = (await locationsService.getSelectedLocation())
                ?? activeSettings.selectedLocation;
            if (!selectedLocation) {
                return NO_SPOOF;
            }

            const url = getFrameUrl(sender);
            if (!nonRoutable.isUrlRoutable(url)) {
                return NO_SPOOF;
            }

            const isVpnEnabled = await exclusions.isVpnEnabledByUrlWithoutServices(url);
            if (!isVpnEnabled) {
                return NO_SPOOF;
            }

            // Backend coordinates are [longitude, latitude].
            const [longitude, latitude] = selectedLocation.coordinates;
            const offset = await this.getOffset(selectedLocation.id, latitude);
            const spoofed = applyGeoOffset(
                [longitude, latitude],
                offset,
            );

            return {
                spoof: true,
                latitude: spoofed.latitude,
                longitude: spoofed.longitude,
                accuracy: offset.accuracyM,
            };
        } catch (e) {
            log.error('[vpn.GeoSpoofingService.getSpoofedPosition]: Failed to resolve spoof decision', e);
            return NO_SPOOF;
        }
    }
}

/**
 * Singleton instance of the geo-spoofing service.
 */
export const geoSpoofingService = new GeoSpoofingService();
