import {
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { type ZendeskCredentials } from '../env';

import { fetchTicketWithComments, findTicketIds } from './zendesk-api';

const mocks = vi.hoisted(() => ({
    axios: vi.fn(),
    isAxiosError: vi.fn(),
}));

vi.mock('axios', () => ({
    default: Object.assign(mocks.axios, { isAxiosError: mocks.isAxiosError }),
}));

const CREDENTIALS: ZendeskCredentials = {
    email: 'test-user',
    token: 'test-token',
    subdomain: 'test-subdomain',
};

const SEARCH_TEXT = 'report text';

const MATCH_TEXT = 'report text label';

const CREATED_AFTER = new Date('2026-01-01T00:01:00Z');

const buildAuthorization = (): string => {
    const authString = `${CREDENTIALS.email}/token:${CREDENTIALS.token}`;

    return Buffer.from(authString).toString('base64');
};

beforeEach(() => {
    mocks.axios.mockReset();
    mocks.isAxiosError.mockReset();
    mocks.isAxiosError.mockReturnValue(false);
});

describe('findTicketIds', () => {
    it('sends Basic authorization built from the e-mail and the token', async () => {
        mocks.axios.mockResolvedValue({ data: { results: [] } });

        await findTicketIds(CREDENTIALS, SEARCH_TEXT, MATCH_TEXT, CREATED_AFTER);

        const [config] = mocks.axios.mock.calls[0];

        expect(config.headers.Authorization).toBe(`Basic ${buildAuthorization()}`);
    });

    it('returns the ids of tickets whose description contains the match text and that were created after the given time, newest first', async () => {
        mocks.axios.mockResolvedValue({
            data: {
                results: [
                    { id: 30, description: MATCH_TEXT, created_at: '2026-01-01T00:10:00Z' },
                    { id: 25, description: MATCH_TEXT, created_at: '2026-01-01T00:07:00Z' },
                    { id: 20, description: 'another report', created_at: '2026-01-01T00:05:00Z' },
                    { id: 10, description: MATCH_TEXT, created_at: '2026-01-01T00:00:00Z' },
                ],
            },
        });

        const ticketIds = await findTicketIds(CREDENTIALS, SEARCH_TEXT, MATCH_TEXT, CREATED_AFTER);

        expect(ticketIds).toEqual([30, 25]);
    });

    it('ignores tickets created before the given time', async () => {
        mocks.axios.mockResolvedValue({
            data: {
                results: [
                    { id: 10, description: MATCH_TEXT, created_at: '2026-01-01T00:00:00Z' },
                ],
            },
        });

        const ticketIds = await findTicketIds(CREDENTIALS, SEARCH_TEXT, MATCH_TEXT, CREATED_AFTER);

        expect(ticketIds).toEqual([]);
    });

    it('throws when the search response does not match the schema', async () => {
        mocks.axios.mockResolvedValue({
            data: { results: [{ id: 'not-a-number' }] },
        });

        await expect(
            findTicketIds(CREDENTIALS, SEARCH_TEXT, MATCH_TEXT, CREATED_AFTER),
        ).rejects.toThrow('schema');
    });

    it('never puts the token or the authorization string into an error message', async () => {
        const axiosError = Object.assign(new Error('Request failed'), {
            response: {
                status: 500,
                data: { message: 'server error' },
            },
        });
        mocks.isAxiosError.mockReturnValue(true);
        mocks.axios.mockRejectedValue(axiosError);

        let message = '';

        try {
            await findTicketIds(CREDENTIALS, SEARCH_TEXT, MATCH_TEXT, CREATED_AFTER);
        } catch (error: unknown) {
            message = error instanceof Error ? error.message : String(error);
        }

        expect(message).not.toContain(CREDENTIALS.token);
        expect(message).not.toContain(buildAuthorization());

        mocks.isAxiosError.mockReturnValue(false);
        mocks.axios.mockRejectedValue(new Error(`Failed with ${CREDENTIALS.token} ${buildAuthorization()}`));

        try {
            await findTicketIds(CREDENTIALS, SEARCH_TEXT, MATCH_TEXT, CREATED_AFTER);
        } catch (error: unknown) {
            message = error instanceof Error ? error.message : String(error);
        }

        expect(message).not.toContain(CREDENTIALS.token);
        expect(message).not.toContain(buildAuthorization());
    });
});

describe('fetchTicketWithComments', () => {
    it('returns the ticket with the attachments of its first comment', async () => {
        mocks.axios
            .mockResolvedValueOnce({
                data: {
                    ticket: {
                        description: MATCH_TEXT,
                        allow_attachments: true,
                    },
                },
            })
            .mockResolvedValueOnce({
                data: {
                    comments: [
                        {
                            attachments: [
                                {
                                    file_name: 'app_info.txt',
                                    size: 1024,
                                    content_url: 'https://example.invalid/app_info.txt',
                                },
                                {
                                    file_name: 'logs.zip',
                                    size: 2048,
                                    content_url: 'https://example.invalid/logs.zip',
                                },
                            ],
                        },
                    ],
                },
            });

        const result = await fetchTicketWithComments(CREDENTIALS, 42);

        expect(result.ticket.description).toBe(MATCH_TEXT);
        expect(result.ticket.allow_attachments).toBe(true);
        expect(result.comments[0]?.attachments).toHaveLength(2);
        expect(result.comments[0]?.attachments[0]?.file_name).toBe('app_info.txt');
    });

    it('throws when the ticket response does not match the schema', async () => {
        mocks.axios
            .mockResolvedValueOnce({
                data: { ticket: { description: 42 } },
            })
            .mockResolvedValueOnce({
                data: { comments: [] },
            });

        await expect(fetchTicketWithComments(CREDENTIALS, 42)).rejects.toThrow('schema');
    });
});
