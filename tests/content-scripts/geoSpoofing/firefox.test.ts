import {
    vi,
    describe,
    beforeAll,
    afterAll,
    beforeEach,
    it,
    expect,
} from 'vitest';

const { sendMessageMock, installMock, exportFunctionMock } = vi.hoisted(() => {
    const exportFunctionSpy = vi.fn((fn: unknown) => fn);
    const sendMessageSpy = vi.fn();

    // jsdom has no Xray API: install the Firefox globals before the module
    // under test is evaluated by the hoisted imports.
    global.exportFunction = exportFunctionSpy as unknown as typeof global.exportFunction;
    global.browser = {
        runtime: { sendMessage: sendMessageSpy },
    };
    global.window.wrappedJSObject = { marker: 'page-realm' } as unknown as typeof global.window.wrappedJSObject;

    return {
        sendMessageMock: sendMessageSpy,
        installMock: vi.fn(),
        exportFunctionMock: exportFunctionSpy,
    };
});

vi.mock('../../../src/content-scripts/geoSpoofing/core/geolocationOverride', () => ({
    installGeolocationOverride: installMock,
}));

/* eslint-disable import/first */
import { type GeoSpoofingResponse, type GeoSpoofingTransport } from '../../../src/common/geoSpoofing/types';
// eslint-disable-next-line import/no-unassigned-import
import '../../../src/content-scripts/geoSpoofing/firefox';
/* eslint-enable import/first */

/**
 * Time to advance between tests so the transport's reply cache expires, milliseconds.
 */
const CACHE_BYPASS_MS = 10_000;

/**
 * Sends one request through the callback-based transport.
 *
 * @param transport Transport passed to the core.
 *
 * @returns Decision handed to the callback.
 */
function requestDecision(transport: GeoSpoofingTransport): Promise<GeoSpoofingResponse> {
    return new Promise((resolve) => {
        transport(resolve);
    });
}

describe('firefox geo-spoofing entry', () => {
    beforeAll(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    beforeEach(() => {
        vi.setSystemTime(Date.now() + CACHE_BYPASS_MS);
    });

    it('installs the override into the wrapped page realm', () => {
        expect(installMock).toHaveBeenCalledTimes(1);
        const [realm, transport, options] = installMock.mock.calls[0];
        expect(realm).toEqual({ marker: 'page-realm' });
        expect(typeof transport).toBe('function');
        expect(typeof options.exportFunction).toBe('function');
        expect(typeof options.queryPermissionState).toBe('function');
    });

    it('sends the fixed message type through the transport', async () => {
        sendMessageMock.mockResolvedValue({ spoof: false });

        const [, transport] = installMock.mock.calls[0];
        const response = await requestDecision(transport);

        expect(sendMessageMock).toHaveBeenCalledWith({ type: 'get.geo.spoofing.position' });
        expect(response).toEqual({ spoof: false });
    });

    it('passes a valid decision through unchanged', async () => {
        const decision = {
            spoof: true, latitude: 1, longitude: 2, accuracy: 3,
        };
        sendMessageMock.mockResolvedValue(decision);

        const [, transport] = installMock.mock.calls[0];

        expect(await requestDecision(transport)).toEqual(decision);
    });

    it('fails open when runtime.sendMessage rejects', async () => {
        sendMessageMock.mockRejectedValue(new Error('Extension context invalidated'));

        const [, transport] = installMock.mock.calls[0];

        expect(await requestDecision(transport)).toEqual({ spoof: false });
    });

    it('exports functions into the page realm through exportFunction', () => {
        const [, , options] = installMock.mock.calls[0];
        const fn = (): number => 42;

        const exported = options.exportFunction(fn);

        expect(exportFunctionMock).toHaveBeenCalledWith(fn, { marker: 'page-realm' });
        expect(exported).toBe(fn);
    });

    it('reads the permission state from the isolated navigator', async () => {
        const queryMock = vi.fn().mockResolvedValue({ state: 'granted' });
        Object.defineProperty(navigator, 'permissions', {
            configurable: true,
            value: { query: queryMock },
        });

        const [, , options] = installMock.mock.calls[0];

        expect(await options.queryPermissionState()).toBe('granted');
        expect(queryMock).toHaveBeenCalledWith({ name: 'geolocation' });

        Reflect.deleteProperty(navigator, 'permissions');
    });

    it('returns null when the permission state cannot be read', async () => {
        const [, , options] = installMock.mock.calls[0];

        expect(await options.queryPermissionState()).toBeNull();
    });
});
