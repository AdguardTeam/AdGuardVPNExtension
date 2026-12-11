/**
 * Error thrown by every session method after the session is broken.
 */
export class SessionBrokenError extends Error {
    constructor(cause: Error) {
        super(`The session is broken: ${cause.message}`, { cause });
        this.name = 'SessionBrokenError';
    }
}
