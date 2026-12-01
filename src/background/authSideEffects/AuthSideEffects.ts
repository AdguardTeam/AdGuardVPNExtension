import { getForwarderUrl } from '../../common/helpers';
import { translator } from '../../common/translator';
import { FORWARDER_URL_QUERIES } from '../config';
import { type NotifierInterface } from '../../common/notifier';
import { type ForwarderInterface } from '../forwarder/forwarder';
import { type NotificationsInterface, NotificationType } from '../notifications';
import { type TabsInterface } from '../../common/tabs';
import { type UpdateServiceInterface } from '../updateService';
import { getUrl } from '../browserApi/runtime';
import { type EndpointsInterface } from '../endpoints/Endpoints';
import { type ActionPopupInterface } from '../../common/actionPopup';

/**
 * {@link AuthSideEffects} interface.
 */
export interface AuthSideEffectsInterface {
    /**
     * Initializes the auth side effects.
     */
    init(): void;

    /**
     * Marks the modules required by the auth side effects as initialized.
     */
    markDependenciesReady(): void;
}

/**
 * Constructor parameters for {@link AuthSideEffects}.
 */
export interface AuthSideEffectsParameters {
    /**
     * Notifier service.
     */
    notifier: NotifierInterface;

    /**
     * Notifications service.
     */
    notifications: NotificationsInterface;

    /**
     * Update service.
     */
    updateService: UpdateServiceInterface;

    /**
     * Forwarder service.
     */
    forwarder: ForwarderInterface;

    /**
     * Tabs service.
     */
    tabs: TabsInterface;

    /**
     * Endpoints service.
     */
    endpoints: EndpointsInterface;

    /**
     * Browser action popup wrapper.
     */
    actionPopup: ActionPopupInterface;
}

/**
 * Auth side effects class.
 *
 * This class is responsible for side effect actions that are performed related to auth.
 */
export class AuthSideEffects implements AuthSideEffectsInterface {
    /**
     * Success auth page path.
     */
    private static readonly SUCCESS_AUTH_PATH = '/success-auth.html';

    /**
     * Notifier service.
     */
    private notifier: NotifierInterface;

    /**
     * Notifications service.
     */
    private notifications: NotificationsInterface;

    /**
     * Update service.
     */
    private updateService: UpdateServiceInterface;

    /**
     * Forwarder service.
     */
    private forwarder: ForwarderInterface;

    /**
     * Tabs service.
     */
    private tabs: TabsInterface;

    /**
     * Endpoints service.
     */
    private endpoints: EndpointsInterface;

    /**
     * Browser action popup wrapper.
     */
    private actionPopup: ActionPopupInterface;

    /**
     * Promise that resolves when the modules required by the auth side effects
     * are initialized.
     *
     * The notifier can deliver the event before the asynchronous init chain is
     * finished — for example, when the service worker is woken by the web auth
     * redirect — so the handler must wait for the dependencies instead of running
     * against uninitialized services.
     */
    private dependenciesReady: Promise<void>;

    /**
     * Resolves {@link dependenciesReady}. Replaced with the promise resolver in the constructor.
     */
    private resolveDependenciesReady: () => void = () => {};

    /**
     * Constructor.
     */
    constructor({
        notifier,
        notifications,
        updateService,
        forwarder,
        tabs,
        endpoints,
        actionPopup,
    }: AuthSideEffectsParameters) {
        this.notifier = notifier;
        this.notifications = notifications;
        this.updateService = updateService;
        this.forwarder = forwarder;
        this.tabs = tabs;
        this.endpoints = endpoints;
        this.actionPopup = actionPopup;

        this.dependenciesReady = new Promise((resolve) => {
            this.resolveDependenciesReady = resolve;
        });
    }

    /** @inheritdoc */
    public init(): void {
        this.notifier.addSpecifiedListener(
            this.notifier.types.WEB_AUTH_FLOW_AUTHENTICATED,
            this.handleWebAuthFlowAuthenticated.bind(this),
        );
    }

    /** @inheritdoc */
    public markDependenciesReady(): void {
        this.resolveDependenciesReady();
    }

    /**
     * Handles web auth flow successful authentication by:
     * - If it's first run shows notification and opens compare page.
     * - If it's not first run opens success auth page.
     * - The popup is opened last, so activating the page does not close it.
     */
    private async handleWebAuthFlowAuthenticated(): Promise<void> {
        // The event can arrive before the asynchronous init chain is finished,
        // e.g. when the service worker is woken by the web auth redirect
        await this.dependenciesReady;

        try {
            if (this.updateService.isFirstRun) {
                // Start finding locations so when user opens popup they are ready.
                // We don't await it intentionally as it's here just to start the process of location finding.
                this.endpoints.getLocationsFromServer();
                // Notify user
                await this.notifications.create({
                    message: translator.getMessage('authentication_successful_notification'),
                    notificationType: NotificationType.FirstAuth,
                });

                const forwarderDomain = await this.forwarder.updateAndGetDomain();
                const comparePageUrl = getForwarderUrl(forwarderDomain, FORWARDER_URL_QUERIES.COMPARE_PAGE);
                await this.tabs.openTab(comparePageUrl);
            } else {
                const successAuthUrl = getUrl(AuthSideEffects.SUCCESS_AUTH_PATH);
                await this.tabs.openTab(successAuthUrl);
            }
        } finally {
            // Stays the last step: activating the tab closes an opened popup
            await this.actionPopup.open();
        }
    }
}
