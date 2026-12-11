import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { ALLURE_OWNER_ENV_KEY, setAllureOwner } from './allure-owner';

const mocks = vi.hoisted(() => ({
    owner: vi.fn(async () => {}),
}));

vi.mock('allure-js-commons', () => ({
    owner: mocks.owner,
}));

beforeEach(() => {
    mocks.owner.mockReset();
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('setAllureOwner', () => {
    it('sets the owner from ALLURE_OWNER', async () => {
        vi.stubEnv(ALLURE_OWNER_ENV_KEY, 'nightly-owner');

        await setAllureOwner();

        expect(mocks.owner).toHaveBeenCalledWith('nightly-owner');
    });

    it('sets no owner when ALLURE_OWNER is not set', async () => {
        vi.stubEnv(ALLURE_OWNER_ENV_KEY, undefined);

        await setAllureOwner();

        expect(mocks.owner).not.toHaveBeenCalled();
    });

    it('sets no owner when ALLURE_OWNER is empty', async () => {
        vi.stubEnv(ALLURE_OWNER_ENV_KEY, '');

        await setAllureOwner();

        expect(mocks.owner).not.toHaveBeenCalled();
    });
});
