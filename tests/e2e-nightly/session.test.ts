import { type BrowserContext } from 'playwright';
import {
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { type ExtensionLaunchResult } from './utils/browser-launch';
import { AuthState, Session, SessionBrokenError } from './session';

/**
 * Creates a browser launch result test double.
 *
 * @param name Name of the browser.
 *
 * @returns Launch result test double.
 */
const createLaunchResult = (name: string): ExtensionLaunchResult => ({
    context: { browserName: name } as unknown as BrowserContext,
    extensionId: `${name}-extension`,
});

/**
 * Creates a session driver test double.
 *
 * @returns Driver test double.
 */
const createDriver = () => ({
    launch: vi.fn(),
    isAlive: vi.fn(() => true),
    getAuthState: vi.fn(async () => AuthState.LoggedIn),
    login: vi.fn(async () => {}),
    completeOnboarding: vi.fn(async () => {}),
    ensureVpnDisconnected: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
});

/**
 * Runs an action and returns the error it throws.
 *
 * @param action Action to run.
 *
 * @returns Thrown error or undefined when the action succeeded.
 */
const captureError = async (action: () => Promise<void>): Promise<unknown> => {
    try {
        await action();

        return undefined;
    } catch (error: unknown) {
        return error;
    }
};

describe('Session', () => {
    let driver: ReturnType<typeof createDriver>;

    let session: Session;

    let first: ExtensionLaunchResult;

    let second: ExtensionLaunchResult;

    /**
     * Breaks the session with two failed login attempts.
     */
    const breakSession = async (): Promise<void> => {
        const firstError = new Error('first login failure');
        const secondError = new Error('second login failure');

        driver.launch.mockResolvedValue(first);
        driver.login
            .mockRejectedValueOnce(firstError)
            .mockRejectedValueOnce(secondError);

        await session.launch();
        await expect(session.login()).rejects.toBe(firstError);
        await expect(session.login()).rejects.toBe(secondError);
    };

    beforeEach(() => {
        driver = createDriver();
        session = new Session(driver);
        first = createLaunchResult('first');
        second = createLaunchResult('second');
    });

    it('launches the browser when none is running', async () => {
        driver.launch.mockResolvedValue(first);

        await session.launch();

        expect(driver.launch).toHaveBeenCalledTimes(1);
        expect(session.extensionId).toBe(first.extensionId);
    });

    it('does not launch again while the browser is alive', async () => {
        driver.launch.mockResolvedValue(first);

        await session.launch();
        await session.launch();

        expect(driver.launch).toHaveBeenCalledTimes(1);
    });

    it('launches a new browser when the previous one died', async () => {
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);

        await session.launch();
        driver.isAlive.mockReturnValue(false);
        await session.launch();

        expect(driver.launch).toHaveBeenCalledTimes(2);
        expect(driver.close).toHaveBeenCalledWith(first);
        expect(session.extensionId).toBe(second.extensionId);
    });

    it('logs in when the extension is logged out', async () => {
        driver.launch.mockResolvedValue(first);
        driver.getAuthState.mockResolvedValue(AuthState.LoggedOut);

        await session.ensureReady();

        expect(driver.login).toHaveBeenCalledWith(first);
        expect(driver.ensureVpnDisconnected).toHaveBeenCalledWith(first);
    });

    it('does not log in when the extension is logged in', async () => {
        driver.launch.mockResolvedValue(first);
        driver.getAuthState.mockResolvedValue(AuthState.LoggedIn);

        await session.ensureReady();

        expect(driver.login).not.toHaveBeenCalled();
        expect(driver.ensureVpnDisconnected).toHaveBeenCalledWith(first);
    });

    it('completes onboarding without a login attempt when onboarding is shown', async () => {
        driver.launch.mockResolvedValue(first);
        driver.getAuthState.mockResolvedValue(AuthState.Onboarding);

        await session.ensureReady();

        expect(driver.completeOnboarding).toHaveBeenCalledWith(first);
        expect(driver.login).not.toHaveBeenCalled();
        expect(driver.ensureVpnDisconnected).toHaveBeenCalledWith(first);
    });

    it('relaunches the browser once when the popup shows an unknown screen', async () => {
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);
        driver.getAuthState
            .mockResolvedValueOnce(AuthState.Unknown)
            .mockResolvedValueOnce(AuthState.LoggedIn);

        await session.ensureReady();

        expect(driver.launch).toHaveBeenCalledTimes(2);
        expect(driver.close).toHaveBeenCalledWith(first);
        expect(driver.ensureVpnDisconnected).toHaveBeenCalledWith(second);
    });

    it('throws without breaking the session when the screen stays unknown', async () => {
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);
        driver.getAuthState.mockResolvedValue(AuthState.Unknown);

        await expect(session.ensureReady()).rejects.toThrow('The popup shows an unexpected screen');
        expect(session.isBrowserAlive).toBe(true);
        await expect(session.launch()).resolves.toBeUndefined();
    });

    it('disconnects the VPN once the session is logged in', async () => {
        driver.launch.mockResolvedValue(first);
        driver.getAuthState.mockResolvedValue(AuthState.LoggedIn);

        await session.ensureReady();

        expect(driver.ensureVpnDisconnected).toHaveBeenCalledTimes(1);
        expect(driver.ensureVpnDisconnected).toHaveBeenCalledWith(first);
    });

    it('keeps the browser open right after a failed login attempt', async () => {
        const attemptError = new Error('login failed');
        driver.launch.mockResolvedValue(first);
        driver.login.mockRejectedValue(attemptError);

        await session.launch();
        await expect(session.login()).rejects.toBe(attemptError);

        expect(driver.close).not.toHaveBeenCalled();
        expect(session.isBrowserAlive).toBe(true);
    });

    it('replaces the browser on the next launch after a failed login attempt', async () => {
        const attemptError = new Error('login failed');
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);
        driver.login.mockRejectedValue(attemptError);

        await session.launch();
        await expect(session.login()).rejects.toBe(attemptError);
        await session.launch();

        expect(driver.close).toHaveBeenCalledWith(first);
        expect(driver.launch).toHaveBeenCalledTimes(2);
        expect(session.extensionId).toBe(second.extensionId);
    });

    it('replaces the browser before logging in when a login was already tried in it', async () => {
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);
        driver.getAuthState.mockResolvedValue(AuthState.LoggedOut);

        await session.launch();
        await session.login(async () => {});
        await session.ensureReady();

        expect(driver.launch).toHaveBeenCalledTimes(2);
        expect(driver.close).toHaveBeenCalledWith(first);
        expect(driver.login).toHaveBeenCalledWith(second);
    });

    it('throws the attempt error from the last failed login attempt', async () => {
        const firstError = new Error('first login failure');
        const secondError = new Error('second login failure');
        driver.launch.mockResolvedValue(first);
        driver.login
            .mockRejectedValueOnce(firstError)
            .mockRejectedValueOnce(secondError);

        await session.launch();
        await expect(session.login()).rejects.toBe(firstError);
        await expect(session.login()).rejects.toBe(secondError);
    });

    it('throws SessionBrokenError when the login limit is already reached', async () => {
        driver.launch.mockResolvedValue(first);

        await session.launch();
        await session.login(async () => {});
        await session.login(async () => {});

        await expect(session.login(async () => {})).rejects.toBeInstanceOf(SessionBrokenError);
    });

    it('allows a second login attempt after the first one failed', async () => {
        const attemptError = new Error('login failed');
        driver.launch.mockResolvedValue(first);
        driver.login
            .mockRejectedValueOnce(attemptError)
            .mockResolvedValueOnce(undefined);

        await session.launch();
        await expect(session.login()).rejects.toBe(attemptError);
        await expect(session.login()).resolves.toBeUndefined();
    });

    it('becomes broken after the second failed login attempt', async () => {
        const firstError = new Error('first login failure');
        const secondError = new Error('second login failure');
        driver.launch.mockResolvedValue(first);
        driver.login
            .mockRejectedValueOnce(firstError)
            .mockRejectedValueOnce(secondError);

        await session.launch();
        await expect(session.login()).rejects.toBe(firstError);
        await expect(session.login()).rejects.toBe(secondError);
        await expect(session.launch()).rejects.toBeInstanceOf(SessionBrokenError);
    });

    it('becomes broken when a third login is needed', async () => {
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);

        await session.launch();
        await session.login(async () => {});
        await session.login(async () => {});
        driver.getAuthState.mockResolvedValue(AuthState.LoggedOut);

        await expect(session.ensureReady()).rejects.toBeInstanceOf(SessionBrokenError);
    });

    it('counts a login performed by a test as an attempt', async () => {
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);

        await session.launch();
        await session.login(async () => {});
        driver.getAuthState.mockResolvedValue(AuthState.LoggedOut);

        await expect(session.ensureReady()).resolves.toBeUndefined();
        await expect(session.login(async () => {})).rejects.toBeInstanceOf(SessionBrokenError);
    });

    it('throws the stored error from ensureReady once broken', async () => {
        await breakSession();

        const error = await captureError(() => session.ensureReady());

        expect(error).toBeInstanceOf(SessionBrokenError);
        await expect(session.launch()).rejects.toBe(error);
    });

    it('throws the stored error from launch once broken', async () => {
        await breakSession();

        const error = await captureError(() => session.launch());

        expect(error).toBeInstanceOf(SessionBrokenError);
        await expect(session.ensureReady()).rejects.toBe(error);
    });

    it('throws the stored error from login once broken', async () => {
        await breakSession();

        const error = await captureError(() => session.login());

        expect(error).toBeInstanceOf(SessionBrokenError);
        await expect(session.launch()).rejects.toBe(error);
    });

    it('throws the stored error from resetToLoggedOut once broken', async () => {
        await breakSession();

        const error = await captureError(() => session.resetToLoggedOut());

        expect(error).toBeInstanceOf(SessionBrokenError);
        await expect(session.launch()).rejects.toBe(error);
    });

    it('does not call the driver from launch, login, ensureReady or resetToLoggedOut once broken', async () => {
        await breakSession();

        driver.launch.mockClear();
        driver.isAlive.mockClear();
        driver.getAuthState.mockClear();
        driver.login.mockClear();
        driver.completeOnboarding.mockClear();
        driver.ensureVpnDisconnected.mockClear();
        driver.close.mockClear();

        await captureError(() => session.launch());
        await captureError(() => session.login());
        await captureError(() => session.ensureReady());
        await captureError(() => session.resetToLoggedOut());

        expect(driver.launch).not.toHaveBeenCalled();
        expect(driver.isAlive).not.toHaveBeenCalled();
        expect(driver.getAuthState).not.toHaveBeenCalled();
        expect(driver.login).not.toHaveBeenCalled();
        expect(driver.completeOnboarding).not.toHaveBeenCalled();
        expect(driver.ensureVpnDisconnected).not.toHaveBeenCalled();
        expect(driver.close).not.toHaveBeenCalled();
    });

    it('keeps the context readable once broken', async () => {
        await breakSession();

        expect(session.isBrowserAlive).toBe(true);
        expect(session.context).toBe(first.context);
        expect(session.extensionId).toBe(first.extensionId);
    });

    it('forgets the login attempt once the browser is replaced', async () => {
        const attemptError = new Error('login failed');
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);
        driver.login.mockRejectedValueOnce(attemptError);

        await session.launch();
        await expect(session.login()).rejects.toBe(attemptError);
        await session.launch();

        driver.getAuthState.mockResolvedValue(AuthState.LoggedOut);
        await session.ensureReady();

        expect(driver.launch).toHaveBeenCalledTimes(2);
        expect(driver.login).toHaveBeenCalledTimes(2);
    });

    it('becomes broken after two consecutive failed launches', async () => {
        const firstError = new Error('first launch failure');
        const secondError = new Error('second launch failure');
        driver.launch
            .mockRejectedValueOnce(firstError)
            .mockRejectedValueOnce(secondError);

        await expect(session.launch()).rejects.toBe(firstError);
        await expect(session.launch()).rejects.toBeInstanceOf(SessionBrokenError);
    });

    it('resets the launch failure count after a successful launch', async () => {
        const firstError = new Error('first launch failure');
        const secondError = new Error('second launch failure');
        driver.launch
            .mockRejectedValueOnce(firstError)
            .mockResolvedValueOnce(first)
            .mockRejectedValueOnce(secondError);

        await expect(session.launch()).rejects.toBe(firstError);
        await session.launch();
        driver.isAlive.mockReturnValue(false);

        await expect(session.launch()).rejects.toBe(secondError);
    });

    it('keeps the browser on reset when it is logged out and no login was tried in it', async () => {
        driver.launch.mockResolvedValue(first);
        driver.getAuthState.mockResolvedValue(AuthState.LoggedOut);

        await session.resetToLoggedOut();

        expect(driver.launch).toHaveBeenCalledTimes(1);
        expect(driver.close).not.toHaveBeenCalled();
    });

    it('relaunches the browser on reset when the extension is not logged out', async () => {
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);
        driver.getAuthState.mockResolvedValue(AuthState.LoggedIn);

        await session.resetToLoggedOut();

        expect(driver.launch).toHaveBeenCalledTimes(2);
        expect(driver.close).toHaveBeenCalledWith(first);
    });

    it('relaunches the browser on reset when a login was tried in it', async () => {
        driver.launch
            .mockResolvedValueOnce(first)
            .mockResolvedValueOnce(second);

        await session.launch();
        await session.login(async () => {});
        driver.getAuthState.mockResolvedValue(AuthState.LoggedOut);

        await session.resetToLoggedOut();

        expect(driver.launch).toHaveBeenCalledTimes(2);
        expect(driver.close).toHaveBeenCalledWith(first);
    });

    it('reports whether the browser is alive', async () => {
        expect(session.isBrowserAlive).toBe(false);

        driver.launch.mockResolvedValue(first);
        await session.launch();

        expect(session.isBrowserAlive).toBe(true);

        driver.isAlive.mockReturnValue(false);

        expect(session.isBrowserAlive).toBe(false);
    });

    it('closes the browser and tolerates a second close', async () => {
        driver.launch.mockResolvedValue(first);

        await session.launch();
        await session.close();
        await session.close();

        expect(driver.close).toHaveBeenCalledTimes(1);
        expect(driver.close).toHaveBeenCalledWith(first);
    });

    it('throws when the context is read before a launch', () => {
        expect(() => session.context).toThrow('The browser is not launched');
        expect(() => session.extensionId).toThrow('The browser is not launched');
    });
});
