import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { checkTranslations } from '../../../tasks/translations/validate';

type Message = {
    message: string;
    description?: string;
};

type Messages = Record<string, Message>;

const CLI_TEST_TIMEOUT_MS = 20_000;
const TRANSLATIONS_TASK_DIR = path.resolve('tasks/translations');
const TS_NODE_CLI_PATH = path.resolve('node_modules/ts-node/dist/bin.js');
const TWOSKY_CONFIG_PATH = path.resolve('.twosky.json');

const { readMessagesByLocaleMock } = vi.hoisted(() => ({
    readMessagesByLocaleMock: vi.fn<(locale: string) => Promise<Messages>>(),
}));

vi.mock('../../../tasks/translations/helpers', () => ({
    cliLog: {
        info: vi.fn(),
        success: vi.fn(),
        warning: vi.fn(),
        error: vi.fn(),
    },
    readMessagesByLocale: readMessagesByLocaleMock,
    writeMessagesByLocale: vi.fn(),
}));

const BASE_MESSAGES: Messages = {
    greeting: {
        description: 'TEXT MAX LENGTH: 5',
        message: 'Hello',
    },
    farewell: {
        message: 'Goodbye',
    },
};

/**
 * Mocks the base locale and one translated locale.
 *
 * @param messages Translated messages.
 */
const mockLocaleMessages = (messages: Messages): void => {
    readMessagesByLocaleMock.mockImplementation(async (locale) => {
        return locale === 'en' ? BASE_MESSAGES : messages;
    });
};

describe('checkTranslations', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('allows incomplete translations in critical-only mode', async () => {
        mockLocaleMessages({
            greeting: {
                message: 'Hallo',
            },
        });

        const results = await checkTranslations(['de'], { isCriticalOnly: true });

        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            locale: 'de',
            level: 50,
            untranslatedStrings: ['farewell'],
            invalidTranslations: [],
        });
    });

    it('rejects invalid translations in critical-only mode', async () => {
        mockLocaleMessages({
            greeting: {
                message: 'Willkommen',
            },
            farewell: {
                message: 'Tschüss',
            },
        });

        await expect(checkTranslations(['de'], { isCriticalOnly: true }))
            .rejects.toThrow('Locales validation failed!');
    });

    it('ignores obsolete keys when checking required locale readiness', async () => {
        mockLocaleMessages({
            greeting: {
                message: 'Hallo',
            },
            obsolete: {
                message: 'Veraltet',
            },
        });

        await expect(checkTranslations(['de'], { isMinimum: true }))
            .rejects.toThrow('Locales validation failed!');
    });
});

describe('locales validate CLI', () => {
    let fixtureRoot = '';
    let fixtureCliPath = '';

    const runFixtureCli = (args: string[]) => {
        return spawnSync(
            process.execPath,
            [TS_NODE_CLI_PATH, '--transpile-only', fixtureCliPath, ...args],
            { cwd: process.cwd(), encoding: 'utf8' },
        );
    };

    beforeAll(async () => {
        // ts-node compiles entry points only inside its working directory.
        fixtureRoot = await fs.promises.mkdtemp(path.join(process.cwd(), '.locale-cli-test-'));

        const fixtureTaskDir = path.join(fixtureRoot, 'tasks', 'translations');
        fixtureCliPath = path.join(fixtureTaskDir, 'index.js');

        await fs.promises.cp(TRANSLATIONS_TASK_DIR, fixtureTaskDir, { recursive: true });
        await fs.promises.copyFile(TWOSKY_CONFIG_PATH, path.join(fixtureRoot, '.twosky.json'));

        const fixtureLocalesDir = path.join(fixtureRoot, 'src', '_locales');
        const fixtureEnglishDir = path.join(fixtureLocalesDir, 'en');
        const fixtureGermanDir = path.join(fixtureLocalesDir, 'de');
        await fs.promises.mkdir(fixtureEnglishDir, { recursive: true });
        await fs.promises.mkdir(fixtureGermanDir, { recursive: true });

        await fs.promises.writeFile(
            path.join(fixtureEnglishDir, 'messages.json'),
            JSON.stringify(BASE_MESSAGES),
        );
        await fs.promises.writeFile(
            path.join(fixtureGermanDir, 'messages.json'),
            JSON.stringify({ greeting: { message: 'Hallo' } }),
        );
    }, CLI_TEST_TIMEOUT_MS);

    afterAll(async () => {
        await fs.promises.rm(fixtureRoot, { recursive: true, force: true });
    }, CLI_TEST_TIMEOUT_MS);

    it('passes an incomplete locale only with --critical-only', () => {
        const criticalResult = runFixtureCli(['validate', '--critical-only', '--locales', 'de']);
        expect(criticalResult.error).toBeUndefined();
        expect(criticalResult.status, criticalResult.stdout + criticalResult.stderr).toBe(0);

        const readinessResult = runFixtureCli(['validate', '--locales', 'de']);
        expect(readinessResult.error).toBeUndefined();
        expect(readinessResult.status).toBe(1);
    }, CLI_TEST_TIMEOUT_MS);
});
