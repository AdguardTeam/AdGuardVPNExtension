import React from 'react';

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
} from 'vitest';
import {
    render,
    screen,
    cleanup,
    fireEvent,
    waitFor,
} from '@testing-library/react';

const selectLocation = vi.hoisted(() => vi.fn().mockResolvedValue(true));
const setProxyState = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const closeLocationsScreen = vi.hoisted(() => vi.fn());

const vpnStoreBox = vi.hoisted(() => ({
    value: {
        filteredLocations: [{ id: 'loc-berlin', cityName: 'Berlin' }],
        fastestLocationsToDisplay: [] as { id: string; cityName: string }[],
        showSearchResults: false,
        isSavedLocationsTab: false,
        notSearchingAndSavedTab: false,
        searchValue: '',
        selectLocation,
        setSearchValue: vi.fn(),
    },
}));

const settingsStoreBox = vi.hoisted(() => ({
    value: {
        isConnected: false,
        isConnectingRetrying: false,
        isConnectingIdle: false,
        isAndroidBrowser: false,
        setProxyState,
    },
}));

vi.mock('../../../../src/popup/stores', () => ({
    rootStore: React.createContext({
        vpnStore: vpnStoreBox.value,
        uiStore: { closeLocationsScreen },
        settingsStore: settingsStoreBox.value,
        telemetryStore: { sendCustomEvent: vi.fn() },
    }),
}));

vi.mock('../../../../src/common/telemetry/useTelemetryPageViewEvent', () => ({
    useTelemetryPageViewEvent: (): void => {},
}));

vi.mock('../../../../src/common/translator', () => ({
    translator: { getMessage: (key: string) => key },
}));

vi.mock('../../../../src/common/reactTranslator', () => ({
    reactTranslator: { getMessage: (key: string) => key },
}));

vi.mock('../../../../src/common/components/Icons', () => ({
    Icon: () => <span />,
    IconButton: ({ onClick }: { onClick: () => void }) => (
        <button type="button" onClick={onClick} />
    ),
}));

vi.mock('../../../../src/popup/components/Locations/Location', () => ({
    Location: ({
        location,
        onClick,
    }: {
        location: { id: string; cityName: string };
        onClick: (id: string) => void;
    }) => (
        <button type="button" onClick={() => onClick(location.id)}>
            {location.cityName}
        </button>
    ),
}));

vi.mock('../../../../src/popup/components/Locations/Search', () => ({
    Search: () => <input />,
}));

vi.mock('../../../../src/popup/components/Locations/TabButtons', () => ({
    TabButtons: () => <div />,
}));

vi.mock('../../../../src/popup/components/Locations/Reload', () => ({
    Reload: () => <div />,
}));

vi.mock('../../../../src/popup/components/Locations/StreamingModal', () => ({
    StreamingModal: () => <div />,
}));

vi.mock('../../../../src/popup/components/Locations/FastestSkeleton', () => ({
    FastestSkeleton: () => <div />,
}));

// eslint-disable-next-line import/first
import { Locations } from '../../../../src/popup/components/Locations/Locations';

describe('Locations', () => {
    beforeEach(() => {
        selectLocation.mockResolvedValue(true);
        setProxyState.mockResolvedValue(undefined);
    });

    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    it('should select the clicked location and close the screen', async () => {
        render(<Locations />);

        fireEvent.click(screen.getByText('Berlin'));

        await waitFor(() => expect(selectLocation).toHaveBeenCalledWith('loc-berlin'));
        expect(closeLocationsScreen).toHaveBeenCalled();
    });

    it('should keep the screen open when the background rejects the pick', async () => {
        selectLocation.mockResolvedValue(false);

        render(<Locations />);

        fireEvent.click(screen.getByText('Berlin'));

        await waitFor(() => expect(selectLocation).toHaveBeenCalledWith('loc-berlin'));
        expect(closeLocationsScreen).not.toHaveBeenCalled();
    });

    it('should not connect from the popup: the background owns the tunnel', async () => {
        // The popup state is stale-prone; the background applies the picked
        // location to the tunnel (connect or reconnect) on its own.
        render(<Locations />);

        fireEvent.click(screen.getByText('Berlin'));

        await waitFor(() => expect(selectLocation).toHaveBeenCalledWith('loc-berlin'));
        expect(setProxyState).not.toHaveBeenCalled();
    });
});
