import React from 'react';

import { describe, it, expect } from 'vitest';

import { renderPopupScreen, type PopupScreenRenderFlags } from '../../../../src/popup/components/App/popupScreens';
import { PopupScreen } from '../../../../src/popup/components/App/popupAppMachineEnums';
import { VpnBlockedError } from '../../../../src/popup/components/VpnBlockedError';

/**
 * Flags for a popup that renders the notice.
 */
const FLAGS: PopupScreenRenderFlags = {
    authenticated: true,
    isOpenOptionsModal: false,
    shouldShowRegionNotice: true,
    isVpnBlocked: true,
    isLimitedOfferActive: false,
    isSiteExcluded: false,
    canControlProxy: true,
    premiumPromoEnabled: null,
};

/**
 * Props of an element that the walker below can read.
 */
interface WalkableProps {
    /**
     * Nested elements of the node.
     */
    children?: React.ReactNode;

    /**
     * Flag the notice wrapper reads on the home screen.
     */
    isHomeScreenNotice?: boolean;
}

/**
 * Checks whether the element is the notice wrapper.
 *
 * @param node Element tree node.
 *
 * @returns Whether the node renders the notice wrapper.
 */
const isNoticeElement = (node: React.ReactNode): node is React.ReactElement<WalkableProps> => (
    React.isValidElement(node) && node.type === VpnBlockedError
);

/**
 * Collects the notice wrapper props from a rendered element tree.
 *
 * The screen renderer is a pure function, so its tree can be inspected without
 * mounting any of the screens it returns.
 *
 * @param node React element tree.
 *
 * @returns Props of every notice wrapper in the tree.
 */
const findNoticeProps = (node: React.ReactNode): WalkableProps[] => {
    if (Array.isArray(node)) {
        return node.flatMap(findNoticeProps);
    }

    if (isNoticeElement(node)) {
        return [node.props, ...findNoticeProps(node.props.children)];
    }

    if (!React.isValidElement<WalkableProps>(node)) {
        return [];
    }

    return findNoticeProps(node.props.children);
};

describe('VpnBlockedError wiring in the popup screens', () => {
    it('reports the notice display on the main screen', () => {
        const notices = findNoticeProps(renderPopupScreen(PopupScreen.Main, FLAGS));

        expect(notices).toHaveLength(1);
        expect(notices[0].isHomeScreenNotice).toBe(true);
    });

    it('does not report the notice display on the global error screen', () => {
        const notices = findNoticeProps(renderPopupScreen(PopupScreen.GlobalError, FLAGS));

        expect(notices).toHaveLength(1);
        expect(notices[0].isHomeScreenNotice).toBeFalsy();
    });

    it('does not report the notice display when the exclusions screen replaces the home screen', () => {
        const notices = findNoticeProps(renderPopupScreen(PopupScreen.Main, {
            ...FLAGS,
            isSiteExcluded: true,
        }));

        expect(notices).toHaveLength(1);
        expect(notices[0].isHomeScreenNotice).toBe(false);
    });
});
