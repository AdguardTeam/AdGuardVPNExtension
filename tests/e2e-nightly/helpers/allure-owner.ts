import { owner } from 'allure-js-commons';

/**
 * Environment variable key that holds the Allure owner.
 */
export const ALLURE_OWNER_ENV_KEY = 'ALLURE_OWNER';

/**
 * Sets the Allure owner when the environment variable is not empty.
 */
export const setAllureOwner = async (): Promise<void> => {
    const ownerName = process.env[ALLURE_OWNER_ENV_KEY];

    if (!ownerName) {
        return;
    }

    await owner(ownerName);
};
