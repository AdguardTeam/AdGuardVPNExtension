import React from 'react';

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const mockSidebarState = vi.hoisted(() => ({
    isPremiumToken: false,
    allQuestsCompleted: true,
}));

vi.mock('../../../../src/common/translator', () => ({
    translator: {
        getMessage: (key: string) => key,
    },
}));

vi.mock('../../../../src/common/components/Icons', () => ({
    IconButton: ({
        name,
        className,
        onClick,
    }: {
        name: string;
        className?: string;
        onClick?: () => void;
    }) => (
        <button
            type="button"
            aria-label={name}
            className={className}
            onClick={onClick}
        />
    ),
}));

vi.mock('../../../../src/options/components/Sidebar/SidebarLink', () => ({
    SidebarLink: ({
        to,
        children,
        telemetryActionName,
        onClick,
    }: {
        to: string;
        children?: React.ReactNode;
        telemetryActionName: string;
        onClick: (telemetryActionName: string) => void;
    }) => (
        <a
            href={to}
            onClick={() => onClick(telemetryActionName)}
        >
            {children}
        </a>
    ),
}));

vi.mock('../../../../src/options/components/Sidebar/ProfileSwitcher', () => ({
    ProfileSwitcher: ({ onNavigate }: { onNavigate?: () => void }) => (
        <button
            type="button"
            onClick={onNavigate}
        >
            Default
        </button>
    ),
}));

vi.mock('../../../../src/options/stores', () => {
    const React = require('react'); // eslint-disable-line global-require

    const store = {
        settingsStore: {
            get isPremiumToken() {
                return mockSidebarState.isPremiumToken;
            },
            get allQuestsCompleted() {
                return mockSidebarState.allQuestsCompleted;
            },
            isRateVisible: true,
            closeSubComponents: vi.fn(),
            updateBonusesData: vi.fn().mockResolvedValue(undefined),
        },
        uiStore: {
            isSidebarOpen: true,
            isAnyModalOpen: false,
            openSidebar: vi.fn(),
            closeSidebar: vi.fn(),
        },
        telemetryStore: {
            sendCustomEvent: vi.fn(),
        },
    };

    return { rootStore: React.createContext(store) };
});

// eslint-disable-next-line import/first
import { Sidebar } from '../../../../src/options/components/Sidebar/Sidebar';

const BASE_NAV_LINKS = [
    { label: 'settings_title', href: '/' },
    { label: 'account_title', href: '/account' },
    { label: 'options_support_title', href: '/support' },
    { label: 'about_title', href: '/about' },
];

describe('Options Sidebar', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockSidebarState.isPremiumToken = false;
        mockSidebarState.allQuestsCompleted = true;
    });

    afterEach(() => {
        cleanup();
    });

    it.each([
        { isPremiumToken: false, shouldShowFreeGbs: true },
        { isPremiumToken: true, shouldShowFreeGbs: false },
    ])('should retain navigation and profile controls for premium=$isPremiumToken', ({
        isPremiumToken,
        shouldShowFreeGbs,
    }) => {
        mockSidebarState.isPremiumToken = isPremiumToken;

        render(<Sidebar />);

        BASE_NAV_LINKS.forEach(({ label, href }) => {
            const link = screen.getByRole('link', { name: label });

            expect(link.getAttribute('href')).toBe(href);
        });

        const freeGbsLink = screen.queryByRole('link', { name: 'settings_free_gbs' });
        if (shouldShowFreeGbs) {
            expect(freeGbsLink?.getAttribute('href')).toBe('/free-gbs');
        } else {
            expect(freeGbsLink).toBeNull();
        }

        expect(screen.getByRole('button', { name: 'Default' }).textContent).toBe('Default');
    });

    it('should not render the rate widget even when it was previously visible', () => {
        render(<Sidebar />);

        expect(screen.queryByText('rate_description')).toBeNull();
        expect(screen.queryByRole('button', { name: 'rate_hide' })).toBeNull();
    });
});
