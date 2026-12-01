import {
    vi,
    describe,
    beforeEach,
    afterEach,
    it,
    expect,
} from 'vitest';

import { createBackgroundTransport } from '../../../../src/content-scripts/geoSpoofing/core/backgroundTransport';

const SPOOF_DECISION = {
    spoof: true, latitude: 1, longitude: 2, accuracy: 3,
};

/**
 * Reply cache lifetime used by the transport, milliseconds.
 */
const CACHE_TTL_MS = 1000;

/**
 * Installs a stub Permissions API on `navigator`.
 *
 * @param state Geolocation permission state to report.
 */
function stubPermissionState(state: string): void {
    Object.defineProperty(navigator, 'permissions', {
        configurable: true,
        value: {
            query: vi.fn(async () => ({ state })),
        },
    });
}

describe('createBackgroundTransport', () => {
    const sendMessageMock = vi.fn();
    let requestDecision = createBackgroundTransport(sendMessageMock);

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        sendMessageMock.mockReset();
        requestDecision = createBackgroundTransport(sendMessageMock);
    });

    afterEach(() => {
        vi.useRealTimers();
        Reflect.deleteProperty(navigator, 'permissions');
    });

    it('sends only the fixed message type and returns the decision', async () => {
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        expect(await requestDecision()).toEqual(SPOOF_DECISION);
        expect(sendMessageMock).toHaveBeenCalledTimes(1);
        expect(sendMessageMock).toHaveBeenCalledWith({ type: 'get.geo.spoofing.position' });
    });

    it('does not ask the background when the permission is denied', async () => {
        stubPermissionState('denied');
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        expect(await requestDecision()).toEqual({ spoof: false });
        expect(sendMessageMock).not.toHaveBeenCalled();
    });

    it('asks the background while the permission prompt is pending', async () => {
        stubPermissionState('prompt');
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        expect(await requestDecision()).toEqual(SPOOF_DECISION);
        expect(sendMessageMock).toHaveBeenCalledTimes(1);
    });

    it('fails open when sendMessage rejects (invalidated context)', async () => {
        sendMessageMock.mockRejectedValue(new Error('Extension context invalidated'));

        expect(await requestDecision()).toEqual({ spoof: false });
    });

    it('fails open when the background closes the port without a reply', async () => {
        sendMessageMock.mockResolvedValue(undefined);

        expect(await requestDecision()).toEqual({ spoof: false });
    });

    it('shares one background request between concurrent callers', async () => {
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        const results = await Promise.all([requestDecision(), requestDecision(), requestDecision()]);

        expect(results).toEqual([SPOOF_DECISION, SPOOF_DECISION, SPOOF_DECISION]);
        expect(sendMessageMock).toHaveBeenCalledTimes(1);
    });

    it('reuses the reply for a second, then asks again after it expires', async () => {
        sendMessageMock.mockResolvedValue(SPOOF_DECISION);

        await requestDecision();
        vi.setSystemTime(Date.now() + CACHE_TTL_MS - 1);
        expect(await requestDecision()).toEqual(SPOOF_DECISION);
        expect(sendMessageMock).toHaveBeenCalledTimes(1);

        vi.setSystemTime(Date.now() + CACHE_TTL_MS);
        await requestDecision();
        expect(sendMessageMock).toHaveBeenCalledTimes(2);
    });

    it('does not cache a failed request', async () => {
        sendMessageMock.mockRejectedValueOnce(new Error('boom'));
        sendMessageMock.mockResolvedValueOnce(SPOOF_DECISION);

        expect(await requestDecision()).toEqual({ spoof: false });
        expect(await requestDecision()).toEqual(SPOOF_DECISION);
        expect(sendMessageMock).toHaveBeenCalledTimes(2);
    });
});
