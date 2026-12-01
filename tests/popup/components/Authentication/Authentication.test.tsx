import React from 'react';

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
} from 'vitest';
import {
    render,
    screen,
    cleanup,
    fireEvent,
    waitFor,
} from '@testing-library/react';

const authStoreBox = vi.hoisted(() => ({
    value: {
        policyAgreement: true,
        helpUsImprove: false,
        webAuthFlowState: 'idle' as WebAuthState,
        setPolicyAgreement: vi.fn().mockResolvedValue(undefined),
        setHelpUsImprove: vi.fn().mockResolvedValue(undefined),
        onPolicyAgreementReceived: vi.fn().mockResolvedValue(undefined),
        startWebAuthFlow: vi.fn(),
        reopenWebAuthFlow: vi.fn(),
        cancelWebAuthFlow: vi.fn(),
    },
}));

const openUsageDataModal = vi.hoisted(() => vi.fn());

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: (key: string) => key,
        getPlural: (key: string) => key,
    },
}));

vi.mock('../../../../src/common/reactTranslator', () => ({
    reactTranslator: {
        getMessage: (key: string) => key,
    },
}));

vi.mock('../../../../src/common/actions/navActions', () => ({
    navActions: { openTab: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock('../../../../src/common/forwarderHelpers', () => ({
    getPrivacyAndEulaUrls: () => ({
        eulaUrl: 'https://example.org/eula',
        privacyUrl: 'https://example.org/privacy',
    }),
}));

vi.mock('../../../../src/common/components/Icons', () => ({
    Icon: ({ name }: { name: string }) => <span data-icon={name} />,
}));

vi.mock('../../../../src/popup/components/Authentication/Checkbox', () => ({
    Checkbox: ({ id }: { id: string }) => <input data-testid={id} readOnly />,
}));

vi.mock('../../../../src/popup/components/Authentication/UsageDataModal', () => ({
    UsageDataModal: () => null,
}));

vi.mock('../../../../src/popup/components/Authentication/FailedToLoginModal', () => ({
    FailedToLoginModal: () => null,
}));

vi.mock('../../../../src/popup/stores', () => ({
    rootStore: React.createContext({
        get authStore() { return authStoreBox.value; },
        settingsStore: { forwarderDomain: 'example.org' },
        uiStore: { openUsageDataModal },
    }),
}));

// eslint-disable-next-line import/first
import { WebAuthState } from '../../../../src/background/auth/webAuthEnums';
// eslint-disable-next-line import/first
import { Authentication } from '../../../../src/popup/components/Authentication/Authentication';

const CONTINUE_BUTTON = 'popup_auth_policy_agreement_continue_button';
const REOPEN_BUTTON = 'auth_loading_button_reopen';

/**
 * Creates a promise the test resolves by hand.
 *
 * @returns The promise and the function resolving it.
 */
const createDeferred = (): { promise: Promise<WebAuthState>, resolve: (state: WebAuthState) => void } => {
    let resolve: (state: WebAuthState) => void = () => {};

    const promise = new Promise<WebAuthState>((promiseResolve) => {
        resolve = promiseResolve;
    });

    return { promise, resolve };
};

describe('Authentication', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        cleanup();
        vi.spyOn(window, 'close').mockImplementation(() => {});
        authStoreBox.value = {
            policyAgreement: true,
            helpUsImprove: false,
            webAuthFlowState: WebAuthState.Idle,
            setPolicyAgreement: vi.fn().mockResolvedValue(undefined),
            setHelpUsImprove: vi.fn().mockResolvedValue(undefined),
            onPolicyAgreementReceived: vi.fn().mockResolvedValue(undefined),
            startWebAuthFlow: vi.fn(),
            reopenWebAuthFlow: vi.fn(),
            cancelWebAuthFlow: vi.fn(),
        };
    });

    it('closes the popup after a successful start', async () => {
        authStoreBox.value.startWebAuthFlow.mockResolvedValue(WebAuthState.Loading);

        render(<Authentication />);

        fireEvent.click(screen.getByText(CONTINUE_BUTTON));

        await waitFor(() => {
            expect(window.close).toHaveBeenCalledTimes(1);
        });
    });

    it('waits for the flow to resolve before closing the popup', async () => {
        const deferred = createDeferred();
        authStoreBox.value.startWebAuthFlow.mockReturnValue(deferred.promise);

        render(<Authentication />);

        fireEvent.click(screen.getByText(CONTINUE_BUTTON));

        await waitFor(() => {
            expect(authStoreBox.value.startWebAuthFlow).toHaveBeenCalledTimes(1);
        });
        expect(window.close).not.toHaveBeenCalled();

        deferred.resolve(WebAuthState.Loading);

        await waitFor(() => {
            expect(window.close).toHaveBeenCalledTimes(1);
        });
    });

    it('keeps the popup open when the flow fails before the login page opens', async () => {
        authStoreBox.value.startWebAuthFlow.mockResolvedValue(WebAuthState.Failed);

        render(<Authentication />);

        fireEvent.click(screen.getByText(CONTINUE_BUTTON));

        await waitFor(() => {
            expect(authStoreBox.value.startWebAuthFlow).toHaveBeenCalledTimes(1);
        });
        expect(window.close).not.toHaveBeenCalled();
    });

    it('keeps the popup open when the user aborts the flow', async () => {
        authStoreBox.value.startWebAuthFlow.mockResolvedValue(WebAuthState.FailedByUser);

        render(<Authentication />);

        fireEvent.click(screen.getByText(CONTINUE_BUTTON));

        await waitFor(() => {
            expect(authStoreBox.value.startWebAuthFlow).toHaveBeenCalledTimes(1);
        });
        expect(window.close).not.toHaveBeenCalled();
    });

    it('closes the popup when the user cancels while the start is still pending', async () => {
        authStoreBox.value.startWebAuthFlow.mockResolvedValue(WebAuthState.Idle);

        render(<Authentication />);

        fireEvent.click(screen.getByText(CONTINUE_BUTTON));

        await waitFor(() => {
            expect(window.close).toHaveBeenCalledTimes(1);
        });
    });

    it('closes the popup after a successful reopen', async () => {
        // Reopen exists only in `Loading` and `Opened`, and the modal covers it in failed states
        authStoreBox.value.webAuthFlowState = WebAuthState.Opened;
        authStoreBox.value.reopenWebAuthFlow.mockResolvedValue(WebAuthState.Loading);

        render(<Authentication />);

        fireEvent.click(screen.getByText(REOPEN_BUTTON));

        await waitFor(() => {
            expect(window.close).toHaveBeenCalledTimes(1);
        });
    });

    it('waits for the reopened flow to resolve before closing the popup', async () => {
        const deferred = createDeferred();
        authStoreBox.value.webAuthFlowState = WebAuthState.Opened;
        authStoreBox.value.reopenWebAuthFlow.mockReturnValue(deferred.promise);

        render(<Authentication />);

        fireEvent.click(screen.getByText(REOPEN_BUTTON));

        await waitFor(() => {
            expect(authStoreBox.value.reopenWebAuthFlow).toHaveBeenCalledTimes(1);
        });
        // Closing before the response would hide a failure only the popup can report
        expect(window.close).not.toHaveBeenCalled();

        deferred.resolve(WebAuthState.Loading);

        await waitFor(() => {
            expect(window.close).toHaveBeenCalledTimes(1);
        });
    });

    it('keeps the popup open when reopening fails as well', async () => {
        authStoreBox.value.webAuthFlowState = WebAuthState.Opened;
        authStoreBox.value.reopenWebAuthFlow.mockResolvedValue(WebAuthState.Failed);

        render(<Authentication />);

        fireEvent.click(screen.getByText(REOPEN_BUTTON));

        await waitFor(() => {
            expect(authStoreBox.value.reopenWebAuthFlow).toHaveBeenCalledTimes(1);
        });
        expect(window.close).not.toHaveBeenCalled();
    });
});
