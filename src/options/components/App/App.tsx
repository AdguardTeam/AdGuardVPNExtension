import React, {
    type ReactElement,
    useContext,
    useEffect,
    useLayoutEffect,
} from 'react';
import { observer } from 'mobx-react';
import { HashRouter, Route, Switch } from 'react-router-dom';

import { useAppearanceTheme } from '../../../common/useAppearanceTheme';
import { Icons } from '../../../common/components/Icons';
import { rootStore } from '../../stores';
import { RequestStatus } from '../../stores/consts';
import { useCustomDnsFromQuery } from '../../hooks/useQueryStringData';
import { useMessageHandler } from '../../hooks/useMessageHandler';
import { Notifications } from '../ui/Notifications';
import { Preloader } from '../Preloader';
import { SignedOut } from '../SignedOut';
import { Sidebar } from '../Sidebar';
import { General } from '../General';
import { UnlimitedPromo } from '../UnlimitedPromo';
import { Profiles } from '../Profiles';
import { ProfileDetail } from '../Profiles/ProfileDetail';
import { ProfileExclusions } from '../Profiles/ProfileExclusions';
import { ProfileDnsSettings } from '../Profiles/ProfileDnsSettings';
import { ProfileLocationSettings } from '../Profiles/ProfileLocationSettings';
import { PROFILES_PATH } from '../Profiles/profileRoutes';
import {
    ABOUT_PATH,
    ACCOUNT_PATH,
    FREE_GBS_PATH,
    GENERAL_PATH,
    SUPPORT_PATH,
} from '../routes';
import { Account } from '../Account';
import { Support } from '../Support';
import { About } from '../About';
import { FreeGbs } from '../FreeGbs';

import '../../styles/main.pcss';
import './app.pcss';

const getContent = (
    authenticated: boolean,
    requestProcessState: RequestStatus,
    isPremiumToken: boolean,
    isContentLocked: boolean,
): ReactElement => {
    if (authenticated) {
        return (
            <div className="wrapper">
                <Sidebar />
                <div className="content" inert={isContentLocked ? '' : undefined}>
                    <div className="content__wrapper">
                        <Switch>
                            <Route path={GENERAL_PATH} exact component={General} />
                            <Route path={`${PROFILES_PATH}/:id/exclusions`} component={ProfileExclusions} />
                            <Route path={`${PROFILES_PATH}/:id/dns`} component={ProfileDnsSettings} />
                            <Route path={`${PROFILES_PATH}/:id/location`} component={ProfileLocationSettings} />
                            <Route path={`${PROFILES_PATH}/:id`} exact component={ProfileDetail} />
                            <Route path={PROFILES_PATH} exact component={Profiles} />
                            <Route path={ACCOUNT_PATH} component={Account} />
                            <Route path={ABOUT_PATH} component={About} />
                            <Route path={SUPPORT_PATH} component={Support} />
                            {!isPremiumToken && (
                                <Route path={FREE_GBS_PATH} component={FreeGbs} />
                            )}
                            <Route component={General} />
                        </Switch>
                    </div>
                    <UnlimitedPromo />
                </div>
            </div>
        );
    }

    return (
        <>
            {requestProcessState === RequestStatus.Pending && <Preloader />}
            <SignedOut />
        </>
    );
};

export const App = observer(() => {
    const {
        authStore,
        settingsStore,
        globalStore,
        uiStore,
        telemetryStore,
        dnsStore,
    } = useContext(rootStore);

    useMessageHandler();

    useAppearanceTheme(settingsStore.appearanceTheme);

    const { status } = globalStore;

    // The auth state is known only after the options data is loaded, and the dialog belongs to the
    // signed-in settings UI, so a request that arrives while signed out is dropped instead of being
    // replayed when the user signs in later in the same tab.
    useCustomDnsFromQuery(status, (data) => {
        if (!authStore.authenticated) {
            return;
        }

        settingsStore.setShowDnsSettings(true);
        dnsStore.openCustomDnsRequest({
            host: data.source,
            name: data.name,
            address: data.address,
        });
    });

    const { isPremiumToken } = settingsStore;

    const { isContentLocked } = uiStore;

    useEffect(() => {
        (async (): Promise<void> => {
            await globalStore.init();
        })();

        const onUnload = (): void => {
            telemetryStore.removeOpenedPage();
        };

        window.addEventListener('beforeunload', onUnload);

        return (): void => {
            onUnload();
            window.removeEventListener('beforeunload', onUnload);
        };
    }, []);

    /**
     * We are adding locked class to body in order to lock scrolling in case
     * if any modal, sidebar is open. We are adding specifically to body because
     * in Apple devices "spring scroll" is not works if we add locking to div elements.
     */
    useLayoutEffect(() => {
        const BODY_LOCK_CLASS = 'locked';

        if (isContentLocked) {
            document.body.classList.add(BODY_LOCK_CLASS);
        } else {
            document.body.classList.remove(BODY_LOCK_CLASS);
        }

        return (): void => {
            document.body.classList.remove(BODY_LOCK_CLASS);
        };
    }, [isContentLocked]);

    // show nothing while data is loading
    if (status === RequestStatus.Pending) {
        return null;
    }

    const { authenticated, requestProcessState } = authStore;

    return (
        <HashRouter hashType="noslash">
            {getContent(authenticated, requestProcessState, isPremiumToken, isContentLocked)}
            <Notifications />
            <Icons />
        </HashRouter>
    );
});
