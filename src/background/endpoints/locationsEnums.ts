/**
 * Locations tab.
 */
export enum LocationsTab {
    All = 'all',
    Saved = 'saved',
}

/**
 * What to do with the VPN tunnel when the selected location changes.
 */
export enum TunnelAction {
    /**
     * Leave the tunnel untouched.
     */
    Keep = 'keep',

    /**
     * Restart the tunnel if it is not idle.
     */
    Reconnect = 'reconnect',

    /**
     * Restart the tunnel if it is not idle, otherwise connect it.
     */
    Connect = 'connect',
}
