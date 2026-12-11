import { type Locator } from 'playwright';
import {
    afterEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId } from '../targets';

import { clickForTarget } from './safe-click';
import { WAIT_EXTRA_LONG_MS } from './time-utils';

type FakeLocator = {
    click: ReturnType<typeof vi.fn>;
    evaluate: ReturnType<typeof vi.fn>;
};

/**
 * Creates a stand-in locator that records click and evaluate calls.
 *
 * @returns Stand-in locator.
 */
const createLocator = (): FakeLocator => ({
    click: vi.fn().mockResolvedValue(undefined),
    evaluate: vi.fn().mockResolvedValue(undefined),
});

/**
 * Creates the Playwright timeout error the fallback reacts to.
 *
 * @returns Timeout error.
 */
const createTimeoutError = (): Error => new Error('locator.click: Timeout 10000ms exceeded.');

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('clickForTarget', () => {
    it('clicks the locator directly on the chrome target', async () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Chrome);
        const locator = createLocator();

        await clickForTarget(locator as unknown as Locator, { force: true });

        expect(locator.click).toHaveBeenCalledTimes(1);
        expect(locator.click).toHaveBeenCalledWith({ force: true });
        expect(locator.evaluate).not.toHaveBeenCalled();
    });

    it('falls back to a DOM click on the firefox target when the click times out', async () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Firefox);
        const locator = createLocator();
        locator.click.mockRejectedValueOnce(createTimeoutError());

        await expect(clickForTarget(locator as unknown as Locator)).resolves.toBeUndefined();

        expect(locator.click).toHaveBeenCalledWith({ timeout: WAIT_EXTRA_LONG_MS, force: undefined });
        expect(locator.evaluate).toHaveBeenCalledTimes(1);
    });

    it('rethrows an error that is not a timeout', async () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Firefox);
        const locator = createLocator();
        const error = new Error('locator not found');
        locator.click.mockRejectedValueOnce(error);

        await expect(clickForTarget(locator as unknown as Locator)).rejects.toBe(error);
        expect(locator.evaluate).not.toHaveBeenCalled();
    });

    it('rethrows the click error when the DOM click fails too', async () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Firefox);
        const locator = createLocator();
        const clickError = createTimeoutError();
        locator.click.mockRejectedValueOnce(clickError);
        locator.evaluate.mockRejectedValueOnce(new Error('evaluate failed'));

        await expect(clickForTarget(locator as unknown as Locator)).rejects.toBe(clickError);
        expect(locator.evaluate).toHaveBeenCalledTimes(1);
    });
});
