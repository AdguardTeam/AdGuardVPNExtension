import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
} from 'vitest';

const mockSendPageViewEvent = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const mockSendCustomEvent = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock('../../../src/common/messenger', () => ({
    messenger: {
        sendPageViewTelemetryEvent: mockSendPageViewEvent,
        sendCustomTelemetryEvent: mockSendCustomEvent,
        removeTelemetryOpenedPage: vi.fn().mockResolvedValue(undefined),
    },
}));

// eslint-disable-next-line import/first
import { TelemetryStore } from '../../../src/common/telemetry/TelemetryStore';
// eslint-disable-next-line import/first
import { TelemetryActionName, TelemetryScreenName } from '../../../src/background/telemetry/telemetryEnums';

const PAGE_ID = 'page-id';

describe('TelemetryStore', () => {
    let store: TelemetryStore;

    beforeEach(() => {
        vi.clearAllMocks();
        store = new TelemetryStore();
    });

    describe('consent is off', () => {
        it('does not send the notice displayed event', async () => {
            await store.sendCustomEvent(
                TelemetryActionName.CantConnectNoticeDisplayed,
                TelemetryScreenName.HomeScreen,
            );

            expect(mockSendCustomEvent).not.toHaveBeenCalled();
        });

        it('does not send the Linux dialog page view', async () => {
            store.setPageId(PAGE_ID);

            await store.sendPageViewEvent(TelemetryScreenName.SwitchToLinuxModal);

            expect(mockSendPageViewEvent).not.toHaveBeenCalled();
        });
    });

    describe('consent is on', () => {
        beforeEach(() => {
            store.setIsHelpUsImproveEnabled(true);
        });

        it('sends the notice displayed event with the home screen', async () => {
            await store.sendCustomEvent(
                TelemetryActionName.SwitchToLinuxNoticeDisplayed,
                TelemetryScreenName.HomeScreen,
            );

            expect(mockSendCustomEvent).toHaveBeenCalledTimes(1);

            const [actionName, screenName] = mockSendCustomEvent.mock.calls[0];
            expect(actionName).toBe(TelemetryActionName.SwitchToLinuxNoticeDisplayed);
            expect(screenName).toBe(TelemetryScreenName.HomeScreen);
        });

        it('sends the Linux dialog page view when a page id is known', async () => {
            store.setPageId(PAGE_ID);

            await store.sendPageViewEvent(TelemetryScreenName.SwitchToLinuxModal);

            expect(mockSendPageViewEvent).toHaveBeenCalledWith(
                TelemetryScreenName.SwitchToLinuxModal,
                PAGE_ID,
            );
        });

        it('does not send the Linux dialog page view without a page id', async () => {
            await store.sendPageViewEvent(TelemetryScreenName.SwitchToLinuxModal);

            expect(mockSendPageViewEvent).not.toHaveBeenCalled();
        });
    });
});
