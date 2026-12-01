/* eslint-disable max-len */
import throttle from 'lodash/throttle';
import ipaddr from 'ipaddr.js';
import browser from 'webextension-polyfill';
import { isIP } from 'is-ip';

import { log } from '../../common/logger';
import { notifier } from '../../common/notifier';
import { tabs } from '../../common/tabs';
import { getHostname } from '../../common/utils/url';
import type { Storage } from '../browserApi/storage';

import { NON_ROUTABLE_CIDR_NETS } from './constants';

export interface NonRoutableServiceInterface {
    init(): Promise<void>;
    isUrlRoutable(url: string | null): boolean;
    getNonRoutableList(): string[];
}

type HostnameData = {
    timeAdded: number,
    tabId?: number,
    url?: string,
};

export type HostnameMap = Map<string, HostnameData | string[]>;

/**
 * Checks whether a stored value is a hostname record, not a list.
 *
 * @param value Value from a hostname map.
 *
 * @returns True if the value is a hostname record.
 */
const isHostnameData = (value: HostnameData | string[] | null | undefined): value is HostnameData => {
    return !!value && !Array.isArray(value);
};

const IPV6 = 'ipv6';

/**
 * This module notifies user about non routable domains
 * There are two sources of non-routable domains:
 * 1. Ip ranges in the array of NON_ROUTABLE_CIDR_NETS - used to check ip urls
 * 2. Messages from endpoints and webRequest error events
 *
 * Proxy sends 502 error status code if it couldn't handle request.
 * Chrome differently handles http and https requests.
 * For https requests browser throws net::ERR_TUNNEL_CONNECTION_FAILED
 * and this case we are handling on webRequest.onErrorOccurred event
 * For http requests browser displays 502 error status code and we are handling it on
 * webRequest.onHeadersReceived event
 *
 * Messages from endpoints and webRequest error events are handled in the next way:
 * When we get message from endpoint with non-routable domain we check if there happened an
 * error for main_frame request with the same domain. If we find matched events,
 * we notify exclusion to add domain automatically.
 *
 * Since these two events may occur in an indefinite order, we save them in the two storages with
 * timestamps and remove them after some time or if we find match.
 */
export class NonRoutableService implements NonRoutableServiceInterface {
    private NON_ROUTABLE_KEY = 'non-routable.storage.key';

    private NON_ROUTABLE_MAX_LENGTH = 1000;

    private CLEAR_CAPACITY = 50;

    private STORAGE_UPDATE_TIMEOUT_MS = 1000;

    private LOCALHOST = 'localhost';

    private nonRoutableList: string[] = [];

    private loadPromise: Promise<void> | null = null;

    private storage: Storage;

    private parsedCIDRList: [(ipaddr.IPv4 | ipaddr.IPv6), number][];

    constructor(storage: Storage) {
        this.storage = storage;
        this.parsedCIDRList = NON_ROUTABLE_CIDR_NETS.map((net) => ipaddr.parseCIDR(net));
    }

    /**
     * Loads the stored non-routable list. Idempotent, so it can run early
     * (the geolocation decision needs the list) without the listeners that
     * {@link init} registers.
     */
    public load(): Promise<void> {
        if (!this.loadPromise) {
            this.loadPromise = (async (): Promise<void> => {
                try {
                    this.nonRoutableList = (await this.storage.get<string[]>(this.NON_ROUTABLE_KEY)) || [];
                } catch (e) {
                    this.loadPromise = null;
                    throw e;
                }
            })();
        }
        return this.loadPromise;
    }

    public async init(): Promise<void> {
        await this.load();

        notifier.addSpecifiedListener(
            notifier.types.NON_ROUTABLE_DOMAIN_FOUND,
            this.handleNonRoutableDomains,
        );

        browser.webRequest.onHeadersReceived.addListener(
            this.handleWebRequestErrors,
            { urls: ['<all_urls>'] },
            ['responseHeaders'],
        );

        browser.webRequest.onErrorOccurred.addListener(
            this.handleWebRequestErrors,
            { urls: ['<all_urls>'] },
        );

        log.info('[vpn.NonRoutableService.init]: NonRoutable module was initiated successfully');
    }

    /**
     * Storage for hostnames from request errors
     */
    private webRequestErrorHostnames: HostnameMap = new Map();

    /**
     * Storage for for hostnames from non-routable events
     */
    private nonRoutableHostnames: HostnameMap = new Map();

    /**
     * Looks up for hostname in the storage, if found removes it from storage.
     *
     * @returns Value from storage or null if not found.
     */
    private getByHostname = (
        hostname: string,
        storage: HostnameMap,
    ): HostnameData | string [] | null => {
        if (storage.has(hostname)) {
            const value = storage.get(hostname);
            storage.delete(hostname);
            if (value) {
                return value;
            }
        }

        return null;
    };

    /**
     * Clears values in the storage with timestamp older then VALUE_TTL_MS
     * @param storage
     */
    private clearStaleValues = (storage: HostnameMap): void => {
        const VALUE_TTL_MS = 1000;
        const currentTime = Date.now();

        const storageKeys = Object.keys(storage);
        storageKeys.forEach((key: string) => {
            const value = storage.get(key);
            if (isHostnameData(value) && value.timeAdded < (currentTime - VALUE_TTL_MS)) {
                storage.delete(key);
            }
        });
    };

    /**
     * Adds non-routable domain only if founds it in the map with domains from web request errors,
     * else saves it in the storage with current time
     * @param nonRoutableDomain
     */
    private handleNonRoutableDomains = (nonRoutableDomain: string): void => {
        if (!nonRoutableDomain) {
            return;
        }
        const hostname = getHostname(nonRoutableDomain);
        if (!hostname) {
            return;
        }
        const webRequestError = this.getByHostname(hostname, this.webRequestErrorHostnames);
        if (isHostnameData(webRequestError) && webRequestError.tabId && webRequestError.url) {
            this.addNewNonRoutableDomain(hostname);
            tabs.update(webRequestError.tabId, webRequestError.url);
        } else {
            this.nonRoutableHostnames.set(hostname, { timeAdded: Date.now() });
        }
        this.clearStaleValues(this.nonRoutableHostnames);
    };

    /**
     * Handles events occurred in webRequest.onErrorOccurred and webRequest.onHeadersReceived
     * If error occurs for main frame, checks it in the storage with
     * non-routable hostnames, if founds same hostname then adds it to the list of
     * non-routable hostnames, otherwise saves it the storage
     */
    private handleWebRequestErrors = (
        details: browser.WebRequest.OnErrorOccurredDetailsType | browser.WebRequest.OnHeadersReceivedDetailsType,
    ): void => {
        const MAIN_FRAME = 'main_frame';
        const ERROR = 'net::ERR_TUNNEL_CONNECTION_FAILED';
        const STATUS_CODE = 502;

        const { url, type, tabId } = details;
        const statusCode = 'statusCode' in details ? details.statusCode : undefined;
        const error = 'error' in details ? details.error : undefined;

        if ((error === ERROR || statusCode === STATUS_CODE) && type === MAIN_FRAME) {
            const hostname = getHostname(url);
            if (!hostname) {
                return;
            }
            const result = this.getByHostname(hostname, this.nonRoutableHostnames);
            if (result) {
                this.addNewNonRoutableDomain(hostname);
                // here used tab.update method, because reload method reloads
                // previous page (chrome://new-tab) in the cases of navigation from new tab
                // sometimes tabId returned from webRequest.onHeadersReceived could be different from the real tab id
                // this indefinite behaviour happens rarely, and may be caused by some race condition in chrome itself
                tabs.update(tabId, url);
            } else {
                this.webRequestErrorHostnames.set(hostname, { timeAdded: Date.now(), tabId, url });
            }
            this.clearStaleValues(this.webRequestErrorHostnames);
        }
    };

    /**
     * Adds hostname in the storage and notifies exclusions, to add hostname in the list
     * @param hostname
     */
    private addNewNonRoutableDomain(hostname: string): void {
        this.addHostname(hostname);
        notifier.notifyListeners(notifier.types.NON_ROUTABLE_DOMAIN_ADDED, hostname);
    }

    public updateStorage = throttle(async () => {
        while (this.nonRoutableList.length > this.NON_ROUTABLE_MAX_LENGTH) {
            this.nonRoutableList = this.nonRoutableList.slice(this.CLEAR_CAPACITY);
        }

        await this.storage.set(this.NON_ROUTABLE_KEY, this.nonRoutableList);
    }, this.STORAGE_UPDATE_TIMEOUT_MS);

    public addHostname(hostname: string): void {
        if (this.nonRoutableList.includes(hostname)) {
            return;
        }
        this.nonRoutableList.push(hostname);
        this.updateStorage();
    }

    public isUrlRoutable(url: string | null): boolean {
        const hostname = getHostname(url);
        if (!hostname) {
            return true;
        }

        if (hostname === this.LOCALHOST
            || this.nonRoutableList.includes(hostname)) {
            return false;
        }

        if (!isIP(hostname)) {
            return true;
        }

        const addr = ipaddr.parse(hostname);

        if (addr.kind() === IPV6) {
            return true;
        }

        if (!(addr instanceof ipaddr.IPv4)) {
            return true;
        }

        return !this.parsedCIDRList.some(([net, bits]) => {
            return net instanceof ipaddr.IPv4 && addr.match(net, bits);
        });
    }

    public getNonRoutableList(): string[] {
        return this.nonRoutableList;
    }
}
