import { type BrowserContext, type Page } from 'playwright';

import { logger } from '../utils/logger';
import {
    sleep,
    WAIT_EXTRA_LONG_MS,
    WAIT_STANDARD_MS,
    WAIT_VPN_CONNECTION_MS,
} from '../utils/time-utils';

/**
 * Extracts the server-rendered location (geo id + normalized Latin pathname)
 * from the initial page HTML.
 *
 * Rambler embeds the geo of the *request* itself in the initial HTML:
 * - `geoid` — rambler-internal location id (e.g. `54119241`);
 * - `pathname` / `url_path` — transliterated location slug
 * (e.g. `v-ozerske/chelyabinskaya-oblast`), already in Latin.
 *
 * The client-side widgets are NOT usable: they re-fetch the location from
 * `https://www.rambler.ru/location/current`, and www.rambler.ru matches both
 * the `*.rambler.ru` wildcard and the bare `rambler.ru` exclusion (www is
 * stripped by the PAC), so that request is always routed directly and the
 * widget ends up showing the real location regardless of the VPN state.
 *
 * The returned value is `geoid | pathname`: the id makes the comparison
 * language-independent, and the pathname is a Latin-normalized human-readable
 * location (both ru and en layouts map to the same slug), so comparing it is
 * safe against the ru/en name variations.
 *
 * @param page The page with the target site loaded.
 * @param siteName Log label.
 *
 * @returns `geoid | pathname` (e.g. `54119241 | v-ozerske/chelyabinskaya-oblast`)
 * or empty string if not found.
 */
async function extractServerGeo(page: Page, siteName: string): Promise<string> {
    await page
        .locator('body')
        .waitFor({ state: 'attached', timeout: WAIT_EXTRA_LONG_MS })
        .catch(() => logger.info(`${siteName} body not attached within timeout`));
    const html = await page.content();
    const geoIdMatch = html.match(/geoid["\\]*\s*:\s*["\\]*(\d+)/);
    const pathMatch = html.match(
        /(?:pathname|url_path)["\\]*\s*:\s*["\\]*(v-(?:[^"\\]|\\u002F)+)/,
    );
    const geoId = geoIdMatch?.[1] ?? '';
    const pathname = (pathMatch?.[1] ?? '').replace(/\\u002F/g, '/');
    const nameMatch = html.match(/locativeName["\\]*\s*:\s*["\\]*"([^"\\]+)"/);
    const readable = nameMatch
        ? nameMatch[1]
        : (html.match(/"town":\{"name":"([^"\\]+)"/) ?? [])[1] ?? '';
    logger.info(`${siteName} server geo: id=${geoId} path=${pathname} name=${readable}`);
    const result = [geoId, pathname].filter(Boolean).join(' | ');
    if (!result) {
        const bodyText = ((await page.evaluate(() => document.body.innerText ?? '')) ?? '')
            .replace(/\s+/g, ' ')
            .slice(0, 300);
        logger.info(`${siteName} DIAGNOSTIC body: ${bodyText}`);
    }

    return result;
}

/**
 * Opens a rambler page and extracts the server-rendered geo (id + normalized
 * Latin pathname) reflecting the routing of the checked host:
 * - `https://rambler.ru/` (bare host) for the geo-city check;
 * - `https://news.rambler.ru/` (subdomain, reachability) plus
 * `https://weather.rambler.ru/` (same subdomain routing) for the region check.
 *
 * @param context Playwright browser context.
 * @param siteUrl Page URL to open (reachability check through current routing).
 * @param siteName Log label for the site.
 * @param reloadAfterLoad If true, reload the site page after the first extraction
 * and log/return the location from the reloaded page.
 *
 * @returns The `geoid | pathname` string, or empty string if unavailable.
 */
async function openRamblerPageAndExtractLocation(
    context: BrowserContext,
    siteUrl: string,
    siteName: string,
    reloadAfterLoad = false,
): Promise<string> {
    const page = await context.newPage();
    try {
        // The browser context is shared between tests, so a rambler page loaded
        // earlier (e.g. before an exclusions change) can be served from the HTTP
        // cache and report the geo of the previous exclusions state. Bypass the
        // cache with a unique query.
        const bypassCache = (url: string) => {
            const separator = url.includes('?') ? '&' : '?';

            return `${url}${separator}cachebust=${Date.now()}`;
        };
        const response = await page.goto(bypassCache(siteUrl), { waitUntil: 'domcontentloaded' });
        logger.info(
            `${siteName} page URL: ${page.url()}, status: ${response?.status() ?? 'n/a'}`,
        );

        let geo = siteUrl === 'https://rambler.ru/'
            ? await extractServerGeo(page, siteName)
            : await (async () => {
                // news.rambler.ru has no server-rendered geo; read it from
                // weather.rambler.ru (same subdomain routing as news).
                const weatherResponse = await page.goto(bypassCache('https://weather.rambler.ru/'), {
                    waitUntil: 'domcontentloaded',
                });
                logger.info(`${siteName} weather page status: ${weatherResponse?.status() ?? 'n/a'}`);

                return extractServerGeo(page, siteName);
            })();

        if (reloadAfterLoad) {
            logger.info(`${siteName} reloading page to check the settled state`);
            await page.goto(bypassCache(siteUrl), { waitUntil: 'domcontentloaded' });
            geo = siteUrl === 'https://rambler.ru/'
                ? await extractServerGeo(page, siteName)
                : await (async () => {
                    await page.goto(bypassCache('https://weather.rambler.ru/'), { waitUntil: 'domcontentloaded' });

                    return extractServerGeo(page, siteName);
                })();
            logger.info(`${siteName} geo after reload: ${geo}`);
        }

        return geo;
    } finally {
        await page.close().catch(() => {});
    }
}

/**
 * Opens https://rambler.ru/ (bare host) and logs/returns the server-rendered
 * geo (`geoid | pathname`) reflecting the routing of the bare host.
 *
 * @param context Playwright browser context.
 * @param reloadAfterLoad Reload the page after the first extraction (see above).
 *
 * @returns The `geoid | pathname` string, or empty string if unavailable.
 */
export async function openRamblerAndLogGeoCity(
    context: BrowserContext,
    reloadAfterLoad = false,
): Promise<string> {
    return openRamblerPageAndExtractLocation(context, 'https://rambler.ru/', 'rambler.ru geo-city', reloadAfterLoad);
}

/**
 * Opens https://news.rambler.ru/ and logs/returns the server-rendered geo
 * (`geoid | pathname`) from weather.rambler.ru (same subdomain routing as
 * news.rambler.ru).
 *
 * @param context Playwright browser context.
 * @param reloadAfterLoad Reload the page after the first extraction (see above).
 *
 * @returns The `geoid | pathname` string, or empty string if unavailable.
 */
export async function openNewsRamblerAndLogRegion(
    context: BrowserContext,
    reloadAfterLoad = false,
): Promise<string> {
    return openRamblerPageAndExtractLocation(
        context,
        'https://news.rambler.ru/',
        'news.rambler.ru region',
        reloadAfterLoad,
    );
}

/**
 * Returns the geoid part of a `geoid | pathname` location read from rambler.ru.
 *
 * The geoid is the authoritative half: the pathname can be missing from one read
 * and present in another, so locations are compared by the geoid alone.
 *
 * @param location Location string returned by the rambler.ru helpers.
 *
 * @returns The geoid.
 *
 * @throws Error when the location has no geoid.
 */
export function getRamblerGeoId(location: string): string {
    const geoId = location.split(' | ')[0] ?? '';

    if (!/^\d+$/.test(geoId)) {
        throw new Error(`The rambler.ru location "${location}" has no geoid`);
    }

    return geoId;
}

/**
 * Opens https://rambler.ru/ until the geo differs from the given value.
 *
 * The proxy configuration of the extension is applied with a delay: Chromium
 * applies the generated PAC script almost immediately, while Firefox applies the
 * exclusions through `browser.proxy.onRequest`, so the first request after an
 * exclusions change can still be routed by the previous configuration (the CI
 * reads the VPN location right after adding `*.rambler.ru` and the real one for
 * the next read). Poll until the page stops showing the previous geo.
 *
 * @param context Playwright browser context.
 * @param previousGeo Geo value the page should no longer show.
 *
 * @returns The new `geoid | pathname` string.
 */
export async function openRamblerAndWaitGeoCityChange(
    context: BrowserContext,
    previousGeo: string,
): Promise<string> {
    const deadline = Date.now() + WAIT_VPN_CONNECTION_MS;
    let geo = await openRamblerAndLogGeoCity(context);
    while (getRamblerGeoId(geo) === getRamblerGeoId(previousGeo) && Date.now() < deadline) {
        logger.info(`rambler.ru geo-city is still "${geo}", waiting for the exclusions to apply`);
        // eslint-disable-next-line no-await-in-loop
        await sleep(WAIT_STANDARD_MS);
        // eslint-disable-next-line no-await-in-loop
        geo = await openRamblerAndLogGeoCity(context);
    }
    logger.info(`rambler.ru geo-city after waiting for the exclusions: ${geo}`);

    return geo;
}

/**
 * Opens https://news.rambler.ru/ until the geo differs from the given value.
 *
 * @param context Playwright browser context.
 * @param previousGeo Geo value the page should no longer show.
 *
 * @returns The new `geoid | pathname` string.
 */
export async function openNewsRamblerAndWaitRegionChange(
    context: BrowserContext,
    previousGeo: string,
): Promise<string> {
    const deadline = Date.now() + WAIT_VPN_CONNECTION_MS;
    let geo = await openNewsRamblerAndLogRegion(context);
    while (getRamblerGeoId(geo) === getRamblerGeoId(previousGeo) && Date.now() < deadline) {
        logger.info(`news.rambler.ru region is still "${geo}", waiting for the exclusions to apply`);
        // eslint-disable-next-line no-await-in-loop
        await sleep(WAIT_STANDARD_MS);
        // eslint-disable-next-line no-await-in-loop
        geo = await openNewsRamblerAndLogRegion(context);
    }
    logger.info(`news.rambler.ru region after waiting for the exclusions: ${geo}`);

    return geo;
}
