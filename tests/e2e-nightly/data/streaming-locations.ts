// The map mirrors `STREAMING_LOCATIONS` from the extension bundle: the locations
// API has no streaming field, so the platforms of a location come from that
// hard-coded map and are part of the expected UI data.

/**
 * Streaming services available at one VPN location.
 */
export interface StreamingLocation {
    /**
     * Country name as it appears in the title of the locations list row.
     */
    country: string;

    /**
     * City name as it appears in the title of the locations list row.
     */
    city: string;

    /**
     * Platform names shown in the streaming modal, in display order.
     */
    platforms: string[];
}

/**
 * Locations that show the "Good for streaming services" label, with the platforms
 * available at each of them.
 */
export const STREAMING_LOCATIONS: StreamingLocation[] = [
    {
        country: 'United Kingdom',
        city: 'London',
        platforms: ['Netflix', 'Disney+'],
    },
    {
        country: 'Germany',
        city: 'Berlin',
        platforms: ['Netflix', 'Disney+'],
    },
    {
        country: 'Spain',
        city: 'Madrid',
        platforms: ['Netflix', 'Disney+'],
    },
    {
        country: 'Canada',
        city: 'Toronto',
        platforms: ['Netflix', 'Disney+'],
    },
    {
        country: 'United States',
        city: 'Los Angeles',
        platforms: ['Netflix', 'Disney+', 'Hulu'],
    },
    {
        country: 'United States',
        city: 'New York',
        platforms: ['Netflix', 'Disney+', 'Hulu'],
    },
    {
        country: 'Turkey',
        city: 'Istanbul',
        platforms: ['Netflix', 'Disney+'],
    },
    {
        country: 'France',
        city: 'Paris',
        platforms: ['Netflix', 'Disney+'],
    },
    {
        country: 'South Korea',
        city: 'Seoul',
        platforms: ['Netflix'],
    },
    {
        country: 'Japan',
        city: 'Tokyo',
        platforms: ['Netflix', 'Hulu'],
    },
];
