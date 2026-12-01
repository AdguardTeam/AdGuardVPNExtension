import {
    vi,
    describe,
    beforeEach,
    it,
    expect,
} from 'vitest';
import { renderHook } from '@testing-library/react';

import { CUSTOM_DNS_ANCHOR_NAME } from '../../../src/common/constants';
import { RequestStatus } from '../../../src/options/stores/consts';
import { useCustomDnsFromQuery } from '../../../src/options/hooks/useQueryStringData';

const setUrl = (url: string): void => {
    vi.stubGlobal('location', new URL(url));
    vi.stubGlobal('history', {
        replaceState: vi.fn().mockImplementation((_, __, newUrl) => {
            const urlObj = new URL(newUrl as string, window.location.origin);
            vi.stubGlobal('location', urlObj);
        }),
    });
};

describe('useCustomDnsFromQuery', () => {
    beforeEach(() => {
        // Reset the stub before each test to ensure isolation
        vi.unstubAllGlobals();
    });

    it('does not extract name and address from the query string if anchor is not custom dns', () => {
        setUrl('http://localhost?name=testName&address=testAddress&source=example.com#blabla');

        const mockHandler = vi.fn();
        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, mockHandler));

        expect(mockHandler).not.toBeCalled();
    });

    it('waits for the options data before handling the request', () => {
        setUrl(`http://localhost?name=testName&address=testAddress&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`);

        const mockHandler = vi.fn();
        const { rerender } = renderHook(
            ({ optionsDataStatus }: { optionsDataStatus: RequestStatus }) => (
                useCustomDnsFromQuery(optionsDataStatus, mockHandler)
            ),
            { initialProps: { optionsDataStatus: RequestStatus.Pending } },
        );

        expect(mockHandler).not.toBeCalled();
        expect(window.location.search).toContain('name=testName');

        rerender({ optionsDataStatus: RequestStatus.Done });

        expect(mockHandler).toBeCalledWith({
            name: 'testName',
            address: 'testAddress',
            source: 'example.com',
        });
    });

    it('drops the request when the options data fails to load', () => {
        setUrl(`http://localhost?name=testName&address=testAddress&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`);

        const mockHandler = vi.fn();
        const { rerender } = renderHook(
            ({ optionsDataStatus }: { optionsDataStatus: RequestStatus }) => (
                useCustomDnsFromQuery(optionsDataStatus, mockHandler)
            ),
            { initialProps: { optionsDataStatus: RequestStatus.Pending } },
        );

        rerender({ optionsDataStatus: RequestStatus.Error });

        expect(mockHandler).not.toBeCalled();
        // The request must not survive into a later successful load.
        expect(window.location.search).not.toContain('name=testName');
        expect(window.location.search).not.toContain('source=');
    });

    it('erases a request that cannot be applied', () => {
        setUrl(`http://localhost?name=testName&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`);

        const mockHandler = vi.fn();
        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, mockHandler));

        expect(mockHandler).not.toBeCalled();
        expect(window.location.search).not.toContain('name=testName');
    });

    it('extracts name, address and the requesting site from the query string', () => {
        setUrl(`http://localhost?name=testName&address=testAddress&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`);

        const mockHandler = vi.fn();
        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, mockHandler));

        expect(mockHandler).toBeCalledWith({
            name: 'testName',
            address: 'testAddress',
            source: 'example.com',
        });
    });

    it('extracts an empty requesting site when the host is unknown', () => {
        setUrl(`http://localhost?name=testName&address=testAddress&source=#${CUSTOM_DNS_ANCHOR_NAME}`);

        const mockHandler = vi.fn();
        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, mockHandler));

        expect(mockHandler).toBeCalledWith({
            name: 'testName',
            address: 'testAddress',
            source: '',
        });
    });

    it('does not open the dialog when the requesting site marker is absent', () => {
        setUrl(`http://localhost?name=testName&address=testAddress#${CUSTOM_DNS_ANCHOR_NAME}`);

        const mockHandler = vi.fn();
        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, mockHandler));

        expect(mockHandler).not.toBeCalled();
    });

    it('does not open the dialog when the address is absent', () => {
        setUrl(`http://localhost?name=testName&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`);

        const mockHandler = vi.fn();
        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, mockHandler));

        expect(mockHandler).not.toBeCalled();
    });

    it('does not open the dialog when the name is absent', () => {
        setUrl(`http://localhost?address=testAddress&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`);

        const mockHandler = vi.fn();
        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, mockHandler));

        expect(mockHandler).not.toBeCalled();
    });

    it('does not keep the request in the history', () => {
        setUrl(`http://localhost?name=testName&address=testAddress&source=example.com#${CUSTOM_DNS_ANCHOR_NAME}`);

        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, () => {}));

        expect(window.history.replaceState).toHaveBeenCalled();
    });

    it('should clear name, address and source from the query string', () => {
        setUrl(`http://localhost?name=testName&address=testAddress&source=example.com&otherParam=otherValue#${CUSTOM_DNS_ANCHOR_NAME}`);

        renderHook(() => useCustomDnsFromQuery(RequestStatus.Done, () => {}));

        expect(window.location.search).toBe('?otherParam=otherValue');
    });
});
