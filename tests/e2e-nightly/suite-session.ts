import { Session } from './session';
import { createSessionDriver } from './session-driver';

/**
 * Session of the nightly suite run: one browser and one login per target.
 */
export const session = new Session(createSessionDriver());
