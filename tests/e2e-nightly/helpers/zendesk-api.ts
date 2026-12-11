import axios from 'axios';
import * as v from 'valibot';

import { type ZendeskCredentials } from '../env';
import { logger } from '../utils/logger';

/**
 * Number of polling attempts the bug report tests make.
 */
export const ZENDESK_POLL_MAX_ATTEMPTS = 5;

/**
 * Number of tickets requested per search page.
 */
const ZENDESK_PAGE_SIZE = 100;

const LOG_TAG = '[vpn.zendesk-api]';

const SEARCH_RESULTS_SCHEMA = v.object({
    results: v.array(v.object({
        id: v.number(),
        description: v.optional(v.string(), ''),
        created_at: v.optional(v.string()),
    })),
});

const TICKET_RESPONSE_SCHEMA = v.object({
    ticket: v.object({
        description: v.string(),
        allow_attachments: v.boolean(),
    }),
});

const ATTACHMENT_SCHEMA = v.object({
    file_name: v.string(),
    size: v.number(),
    content_url: v.string(),
});

const COMMENT_SCHEMA = v.object({
    attachments: v.optional(v.array(ATTACHMENT_SCHEMA), []),
});

const COMMENTS_RESPONSE_SCHEMA = v.object({
    comments: v.array(COMMENT_SCHEMA),
});

/**
 * A ticket with the attachments of its comments.
 */
export type ZendeskTicketWithComments = {
    ticket: {
        description: string;
        allow_attachments: boolean;
    };
    comments: Array<{
        attachments: Array<{
            file_name: string;
            size: number;
            content_url: string;
        }>;
    }>;
};

/**
 * Builds the Basic authorization header from the Zendesk e-mail and token.
 *
 * @param credentials Zendesk credentials.
 *
 * @returns Authorization header value.
 */
const buildAuthorization = (credentials: ZendeskCredentials): string => {
    const authString = `${credentials.email}/token:${credentials.token}`;

    return `Basic ${Buffer.from(authString).toString('base64')}`;
};

/**
 * Builds the API URL of the configured Zendesk subdomain.
 *
 * @param credentials Zendesk credentials.
 *
 * @returns Base API URL.
 */
const buildApiUrl = (credentials: ZendeskCredentials): string => {
    return `https://${credentials.subdomain}.zendesk.com/api/v2`;
};

/**
 * Placeholder that replaces the Zendesk credentials in a message.
 */
const REDACTED = '[redacted]';

/**
 * Removes the Zendesk e-mail, token and authorization value from a text.
 *
 * @param text Text that may contain a credential.
 * @param credentials Zendesk credentials.
 *
 * @returns Text with the credentials replaced by a placeholder.
 */
const redactCredentials = (text: string, credentials: ZendeskCredentials): string => {
    const authString = `${credentials.email}/token:${credentials.token}`;
    const base64Auth = buildAuthorization(credentials).replace('Basic ', '');

    return text
        .split(authString)
        .join(REDACTED)
        .split(base64Auth)
        .join(REDACTED)
        .split(credentials.token)
        .join(REDACTED)
        .split(credentials.email)
        .join(REDACTED);
};

/**
 * Logs a Zendesk API error and throws a new error with its status and body.
 *
 * The token and the authorization header never reach the log or the message:
 * only the response status and body are used.
 *
 * @param error Error thrown by axios or by the request setup.
 * @param context Description of the failed operation.
 * @param credentials Zendesk credentials to redact from the message.
 *
 * @throws Error with the response status and body, or with the source message.
 */
const handleZendeskError = (
    error: unknown,
    context: string,
    credentials: ZendeskCredentials,
): never => {
    if (axios.isAxiosError(error) && error.response) {
        const { status, data } = error.response;
        const errorData = redactCredentials(JSON.stringify(data), credentials);
        logger.error(`${LOG_TAG}: Zendesk API error. Status: ${status}, Data: ${errorData}`);
        throw new Error(`Zendesk API error: ${status} - ${errorData}`);
    }

    const errorMessage = redactCredentials(
        error instanceof Error ? error.message : String(error),
        credentials,
    );
    logger.error(`${LOG_TAG}: ${context}: ${errorMessage}`);
    throw new Error(`${context}: ${errorMessage}`);
};

/**
 * Requests the Zendesk search results for the report text.
 *
 * @param credentials Zendesk credentials.
 * @param queryText Text searched for in the tickets.
 *
 * @returns Search response body.
 *
 * @throws Error when the request fails.
 */
const searchTickets = async (
    credentials: ZendeskCredentials,
    queryText: string,
): Promise<unknown> => {
    try {
        const response = await axios({
            method: 'GET',
            url: `${buildApiUrl(credentials)}/search.json`,
            headers: {
                'Content-Type': 'application/json',
                Authorization: buildAuthorization(credentials),
            },
            params: {
                query: `type:ticket "${queryText}"`,
                sort_by: 'created_at',
                sort_order: 'desc',
                per_page: ZENDESK_PAGE_SIZE,
            },
        });

        return response.data;
    } catch (error: unknown) {
        return handleZendeskError(error, 'Failed to search Zendesk tickets', credentials);
    }
};

/**
 * Finds the ids of tickets whose description contains the match text and that
 * were created after the given time, newest first.
 *
 * @param credentials Zendesk credentials.
 * @param queryText Text searched for in the tickets.
 * @param matchText Text the ticket description must contain.
 * @param createdAfter Only tickets created at or after this time are returned.
 *
 * @returns Ids of the matching tickets, newest first.
 *
 * @throws Error when the search response does not match the schema.
 */
export const findTicketIds = async (
    credentials: ZendeskCredentials,
    queryText: string,
    matchText: string,
    createdAfter: Date,
): Promise<number[]> => {
    logger.step(`${LOG_TAG}: Searching Zendesk tickets for the report`);

    const searchData = await searchTickets(credentials, queryText);
    const parsed = v.safeParse(SEARCH_RESULTS_SCHEMA, searchData);

    if (!parsed.success) {
        throw new Error('The Zendesk search response does not match the schema');
    }

    const matchingTicketIds: number[] = [];

    parsed.output.results.forEach((ticket) => {
        const description = ticket.description || '';
        const createdAt = ticket.created_at ? new Date(ticket.created_at) : null;

        if (description.includes(matchText) && createdAt && createdAt >= createdAfter) {
            matchingTicketIds.push(ticket.id);
            logger.debug(`${LOG_TAG}: Found ticket ID=${ticket.id}, Created="${ticket.created_at}"`);
        }
    });

    logger.step(`${LOG_TAG}: Found ${matchingTicketIds.length} matching tickets`);
    logger.info(`Only tickets created after ${createdAfter.toISOString()} are counted`);
    logger.info(`Ticket IDs: ${matchingTicketIds.join(', ')}`);

    return matchingTicketIds;
};

/**
 * Fetches a ticket together with its comments.
 *
 * @param credentials Zendesk credentials.
 * @param ticketId Ticket id to fetch.
 *
 * @returns Ticket and its comments.
 *
 * @throws Error when the ticket or the comments response does not match the
 * schema.
 */
export const fetchTicketWithComments = async (
    credentials: ZendeskCredentials,
    ticketId: number,
): Promise<ZendeskTicketWithComments> => {
    let ticketData: unknown;
    let commentsData: unknown;

    try {
        const ticketResponse = await axios({
            method: 'GET',
            url: `${buildApiUrl(credentials)}/tickets/${ticketId}.json`,
            headers: {
                'Content-Type': 'application/json',
                Authorization: buildAuthorization(credentials),
            },
        });
        ticketData = ticketResponse.data;

        const commentsResponse = await axios({
            method: 'GET',
            url: `${buildApiUrl(credentials)}/tickets/${ticketId}/comments.json`,
            headers: {
                'Content-Type': 'application/json',
                Authorization: buildAuthorization(credentials),
            },
        });
        commentsData = commentsResponse.data;
    } catch (error: unknown) {
        return handleZendeskError(error, `Failed to fetch ticket ${ticketId}`, credentials);
    }

    const ticket = v.safeParse(TICKET_RESPONSE_SCHEMA, ticketData);

    if (!ticket.success) {
        throw new Error('The Zendesk ticket response does not match the schema');
    }

    const comments = v.safeParse(COMMENTS_RESPONSE_SCHEMA, commentsData);

    if (!comments.success) {
        throw new Error('The Zendesk comments response does not match the schema');
    }

    return {
        ticket: ticket.output.ticket,
        comments: comments.output.comments,
    };
};
