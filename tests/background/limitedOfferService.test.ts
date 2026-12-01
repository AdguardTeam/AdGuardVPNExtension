import {
    vi,
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    type MockInstance,
} from 'vitest';

import { type LimitedOfferData } from '../../src/background/limitedOfferService';
import { ONE_DAY_MS, ONE_HOUR_MS } from '../../src/common/constants';

/**
 * The part of the limited offer module the reload helper needs.
 */
interface LimitedOfferServiceModule {
    limitedOfferService: {
        getLimitedOfferData(): Promise<LimitedOfferData | null>;
    };
}

/**
 * The part of the notifications module the assertions need.
 */
interface NotificationsModule {
    notifications: {
        create(options: {
            title?: string,
            message: string,
            notificationType?: string,
        }): Promise<void>;
    };
}

const LIMITED_OFFER_DURATION_MS = 6 * ONE_HOUR_MS;

/**
 * Minimum registration time for the offer availability, see the service constant.
 */
const OFFER_REGISTRATION_TIME_MIN_MS = 1707264000000;

/**
 * Storage key of the durable countdown data, see the service constant.
 */
const COUNTDOWN_DATA_KEY = 'limited.offer.countdown.data';

/**
 * Registration offset that passes every eligibility check, in milliseconds.
 */
const FOUR_DAYS_MS = 4 * ONE_DAY_MS;

/**
 * Shape of the browser notification API call the service ends up making.
 */
type BrowserNotificationCreate = (id: string, options: { title?: string, message: string }) => Promise<string>;

/**
 * Mutable UI language and the two storage tiers the service works with, injected through mocks.
 *
 * The session tier (`sessionData`) models `browser.storage.session`, which backs `StateData`: it
 * survives a service worker suspension, and is lost on a browser restart or an extension reload.
 * The durable tier (`durableCountdown`) models `browserApi.storage` (`browser.storage.local`),
 * which survives all of them.
 * Modules are reloaded per case so that both the mocks and the service observe the case values.
 */
const environment = vi.hoisted(() => ({
    uiLanguage: 'en-US',
    username: 'test-user',
    registrationTimeISO: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
    sessionData: null as Record<string, number> | null,
    durableCountdown: {} as Record<string, Record<string, number>>,
    browserNotificationCreate: vi.fn<BrowserNotificationCreate>(async () => 'notification-id'),
}));

vi.mock('webextension-polyfill', () => ({
    default: {
        i18n: {
            getUILanguage: () => environment.uiLanguage,
        },
        notifications: {
            create: environment.browserNotificationCreate,
            onClicked: {
                addListener: vi.fn(),
            },
        },
        runtime: {
            getURL: vi.fn(() => ''),
        },
    },
}));

vi.mock('../../src/common/translator', () => ({
    translator: {
        getMessage: (key: string, substitutions?: unknown) => `${key}:${JSON.stringify(substitutions ?? {})}`,
    },
}));

vi.mock('../../src/background/credentials', () => ({
    credentials: {
        getUsernameAndRegistrationTimeISO: async () => ({
            username: environment.username,
            registrationTimeISO: environment.registrationTimeISO,
        }),
    },
}));

vi.mock('../../src/background/stateStorage', () => ({
    StateData: class {
        public async get(): Promise<Record<string, number> | null> {
            return environment.sessionData;
        }

        public async set(value: Record<string, number>): Promise<void> {
            environment.sessionData = value;
        }
    },
}));

/**
 * Durable storage tier: unlike the session one, it is not cleared by {@link restartBrowser}.
 */
vi.mock('../../src/background/browserApi', () => ({
    browserApi: {
        storage: {
            get: async (key: string): Promise<Record<string, number> | undefined> => (
                environment.durableCountdown[key]
            ),
            set: async (key: string, value: Record<string, number>): Promise<void> => {
                environment.durableCountdown[key] = value;
            },
        },
    },
}));

/**
 * Loses the session tier, as a browser restart or an extension reload does, and keeps the durable one.
 * A service worker suspension is not modelled here: `browser.storage.session` survives it.
 */
const restartBrowser = (): void => {
    environment.sessionData = null;
};

/**
 * Spy on the real notifications wrapper, re-created for every module reload.
 */
let notificationCreateSpy: MockInstance | null = null;

/**
 * Reloads the modules so that the mocked locale, the real notifications wrapper and the
 * service are all created fresh for the current case.
 *
 * @returns Limited offer data returned by the service for the current environment.
 */
const getLimitedOfferData = async (): Promise<LimitedOfferData | null> => {
    vi.resetModules();
    const { notifications } = await vi.importActual<NotificationsModule>(
        '../../src/background/notifications',
    );
    notificationCreateSpy = vi.spyOn(notifications, 'create');
    const { limitedOfferService } = await vi.importActual<LimitedOfferServiceModule>(
        '../../src/background/limitedOfferService',
    );
    return limitedOfferService.getLimitedOfferData();
};

/**
 * Freezes the clock and places the account registration at the given offset from it.
 *
 * @param registrationOffsetMs How long ago the user registered, relative to the frozen clock.
 * @returns The frozen "now" timestamp.
 */
const freezeClock = (registrationOffsetMs: number): number => {
    const nowMs = Date.now();
    vi.useFakeTimers();
    vi.setSystemTime(nowMs);
    environment.registrationTimeISO = new Date(nowMs - registrationOffsetMs).toISOString();
    return nowMs;
};

const expectUnifiedOffer = (data: LimitedOfferData | null): void => {
    expect(data).not.toBeNull();
    expect(data?.years).toBe(2);
    expect(data?.discount).toBe(80);
    expect(data?.forwarderUrlQueryKey).toBe('LIMITED_OFFER');
};

describe('LimitedOfferService.getLimitedOfferData', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    beforeEach(() => {
        environment.uiLanguage = 'en-US';
        environment.registrationTimeISO = new Date(Date.now() - 4 * ONE_DAY_MS).toISOString();
        environment.sessionData = null;
        environment.durableCountdown = {};
        environment.browserNotificationCreate.mockClear();
        notificationCreateSpy = null;
    });

    it('LOCALE-RU: returns the unified offer for the Russian UI language and notifies with 80%', async () => {
        environment.uiLanguage = 'ru-RU';

        const data = await getLimitedOfferData();

        expectUnifiedOffer(data);
        expect(data?.timeLeftMs).toBe(LIMITED_OFFER_DURATION_MS);
        expect(environment.browserNotificationCreate).toHaveBeenCalledTimes(1);
        const [, notificationOptions] = environment.browserNotificationCreate.mock.calls[0];
        expect(notificationOptions.title).toContain('"discount":80');
        expect(notificationCreateSpy).toHaveBeenCalledWith(expect.objectContaining({
            notificationType: 'promo_offer',
        }));
    });

    it('LOCALE-RU-PLAIN: returns the unified offer for the bare "ru" locale', async () => {
        environment.uiLanguage = 'ru';

        expectUnifiedOffer(await getLimitedOfferData());
    });

    it('LOCALE-RU-UPPER-REGION: returns the unified offer for "RU-BY"', async () => {
        environment.uiLanguage = 'RU-BY';

        expectUnifiedOffer(await getLimitedOfferData());
    });

    it('LOCALE-EN: returns the unified offer for "en-US"', async () => {
        environment.uiLanguage = 'en-US';

        const data = await getLimitedOfferData();

        expectUnifiedOffer(data);
        expect(environment.browserNotificationCreate).toHaveBeenCalledTimes(1);
        const [, notificationOptions] = environment.browserNotificationCreate.mock.calls[0];
        expect(notificationOptions.title).toContain('"discount":80');
    });

    it('LOCALE-DE: returns the unified offer for "de-DE"', async () => {
        environment.uiLanguage = 'de-DE';

        expectUnifiedOffer(await getLimitedOfferData());
    });

    it('LOCALE-EMPTY: returns the unified offer when the UI language is empty', async () => {
        environment.uiLanguage = '';

        expectUnifiedOffer(await getLimitedOfferData());
    });

    it('LOCALE-UNKNOWN: returns the unified offer for an unknown locale', async () => {
        environment.uiLanguage = 'zz-ZZ';

        expectUnifiedOffer(await getLimitedOfferData());
    });

    it('COLD-SESSION-1: keeps the running offer window when the session tier is lost', async () => {
        const nowMs = freezeClock(FOUR_DAYS_MS);

        const first = await getLimitedOfferData();

        expectUnifiedOffer(first);
        expect(first?.timeLeftMs).toBe(LIMITED_OFFER_DURATION_MS);
        expect(notificationCreateSpy).toHaveBeenCalledTimes(1);
        // the window start is written through to the durable tier, not only to the session one
        expect(environment.durableCountdown[COUNTDOWN_DATA_KEY]).toEqual({
            [environment.username]: nowMs,
        });

        vi.setSystemTime(nowMs + ONE_HOUR_MS);
        restartBrowser();
        environment.browserNotificationCreate.mockClear();

        const afterRestart = await getLimitedOfferData();

        expectUnifiedOffer(afterRestart);
        expect(afterRestart?.timeLeftMs).toBe(LIMITED_OFFER_DURATION_MS - ONE_HOUR_MS);
        expect(environment.browserNotificationCreate).not.toHaveBeenCalled();
    });

    it('ELIGIBILITY-OLD: does not offer anything to users registered before the minimum date', async () => {
        environment.registrationTimeISO = '2023-01-01T00:00:00.000Z';

        expect(await getLimitedOfferData()).toBeNull();
        expect(environment.browserNotificationCreate).not.toHaveBeenCalled();
    });

    it('ELIGIBILITY-NEW: does not offer anything during the first three days after registration', async () => {
        environment.registrationTimeISO = new Date(Date.now() - ONE_DAY_MS).toISOString();

        expect(await getLimitedOfferData()).toBeNull();
        expect(environment.browserNotificationCreate).not.toHaveBeenCalled();
    });

    it('ELIGIBILITY-MIN-EXACT: offers to a user registered exactly at the minimum date', async () => {
        freezeClock(0);
        environment.registrationTimeISO = new Date(OFFER_REGISTRATION_TIME_MIN_MS).toISOString();

        expectUnifiedOffer(await getLimitedOfferData());
    });

    it('ELIGIBILITY-MIN-MINUS-1: does not offer to a user registered 1 ms before the minimum date', async () => {
        freezeClock(0);
        environment.registrationTimeISO = new Date(OFFER_REGISTRATION_TIME_MIN_MS - 1).toISOString();

        expect(await getLimitedOfferData()).toBeNull();
    });

    it('ELIGIBILITY-3-DAYS-EXACT: offers to a user registered exactly three days ago', async () => {
        freezeClock(FOUR_DAYS_MS);
        environment.registrationTimeISO = new Date(Date.now() - 3 * ONE_DAY_MS).toISOString();

        expectUnifiedOffer(await getLimitedOfferData());
    });

    it('ELIGIBILITY-3-DAYS-MINUS-1: does not offer 1 ms before the three-day threshold', async () => {
        freezeClock(FOUR_DAYS_MS);
        environment.registrationTimeISO = new Date(Date.now() - 3 * ONE_DAY_MS + 1).toISOString();

        expect(await getLimitedOfferData()).toBeNull();
    });

    it('COUNTDOWN-EXPIRED: does not offer anything when the six-hour window is over exactly', async () => {
        const nowMs = freezeClock(FOUR_DAYS_MS);
        environment.sessionData = {
            [environment.username]: nowMs - LIMITED_OFFER_DURATION_MS,
        };

        expect(await getLimitedOfferData()).toBeNull();
    });

    it('COUNTDOWN-FUTURE: restarts the window when the stored start is in the future', async () => {
        const nowMs = freezeClock(FOUR_DAYS_MS);
        environment.sessionData = {
            [environment.username]: nowMs + 2 * ONE_HOUR_MS,
        };

        const data = await getLimitedOfferData();

        expectUnifiedOffer(data);
        expect(data?.timeLeftMs).toBe(LIMITED_OFFER_DURATION_MS);
        expect(environment.sessionData?.[environment.username]).toBe(nowMs);
        expect(environment.browserNotificationCreate).not.toHaveBeenCalled();
    });
});
