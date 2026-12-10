import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
} from 'vitest';

const TEST_TIMEOUT_MS = 20_000;
const BETA_TAG = 'v2.13.0-beta.3';
const RELEASE_TAG = 'v2.13.0';
const EXPECTED_VERSION = 'version=2.13.0.3';
const TS_NODE_CLI_PATH = path.resolve('node_modules/ts-node/dist/bin.js');
const RESOLVER_SOURCE_PATH = path.resolve('tasks/release/resolve-version.ts');
const VERSION_SOURCE_PATH = path.resolve('tasks/release/version.ts');

/**
 * Writes a fixture file and creates its parent directories.
 *
 * @param root Fixture root directory.
 * @param relativePath File path relative to the fixture root.
 * @param contents File contents.
 */
const writeFixtureFile = async (root: string, relativePath: string, contents: string): Promise<void> => {
    const filePath = path.join(root, relativePath);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, contents);
};

describe('resolve-version build-input comparison', () => {
    let fixtureRoot = '';
    let fixtureResolverPath = '';

    const runGit = (args: string[]): void => {
        const result = spawnSync('git', args, { cwd: fixtureRoot, encoding: 'utf8' });
        expect(result.status, result.stdout + result.stderr).toBe(0);
    };

    const runResolver = () => {
        return spawnSync(
            process.execPath,
            [TS_NODE_CLI_PATH, '--transpile-only', fixtureResolverPath, RELEASE_TAG],
            { cwd: fixtureRoot, encoding: 'utf8' },
        );
    };

    const commitFixtureChanges = (message: string): void => {
        runGit(['add', '.']);
        runGit(['commit', '--no-verify', '-q', '-m', message]);
    };

    beforeEach(async () => {
        fixtureRoot = await fs.promises.mkdtemp(path.join(process.cwd(), '.resolve-version-test-'));

        const fixtureTaskDir = path.join(fixtureRoot, 'tasks', 'release');
        fixtureResolverPath = path.join(fixtureTaskDir, 'resolve-version.ts');
        await fs.promises.mkdir(fixtureTaskDir, { recursive: true });
        await Promise.all([
            fs.promises.copyFile(RESOLVER_SOURCE_PATH, fixtureResolverPath),
            fs.promises.copyFile(VERSION_SOURCE_PATH, path.join(fixtureTaskDir, 'version.ts')),
        ]);

        runGit(['init', '-q']);
        runGit(['config', 'user.name', 'Test User']);
        runGit(['config', 'user.email', 'test@adguard.com']);

        await Promise.all([
            writeFixtureFile(fixtureRoot, 'src/PERMISSIONS.md', 'permissions\n'),
            writeFixtureFile(fixtureRoot, 'README.md', 'documentation\n'),
            writeFixtureFile(fixtureRoot, '.windsurf/workflows/docs.md', 'documentation\n'),
            writeFixtureFile(fixtureRoot, 'src/assets/README.md', 'documentation\n'),
            writeFixtureFile(fixtureRoot, 'tasks/translations/README.md', 'documentation\n'),
        ]);
        commitFixtureChanges('Beta');
        runGit(['tag', BETA_TAG]);
    }, TEST_TIMEOUT_MS);

    afterEach(async () => {
        await fs.promises.rm(fixtureRoot, { recursive: true, force: true });
    }, TEST_TIMEOUT_MS);

    it('allows root and nested documentation changes after beta', async () => {
        await Promise.all([
            writeFixtureFile(fixtureRoot, 'README.md', 'updated documentation\n'),
            writeFixtureFile(fixtureRoot, '.windsurf/workflows/docs.md', 'updated documentation\n'),
            writeFixtureFile(fixtureRoot, 'src/assets/README.md', 'updated documentation\n'),
            writeFixtureFile(fixtureRoot, 'tasks/translations/README.md', 'updated documentation\n'),
        ]);
        commitFixtureChanges('Update documentation');

        const result = runResolver();

        expect(result.error).toBeUndefined();
        expect(result.status, result.stdout + result.stderr).toBe(0);
        expect(result.stdout).toContain(EXPECTED_VERSION);
    }, TEST_TIMEOUT_MS);

    it('rejects a packaged PERMISSIONS.md change after beta', async () => {
        await writeFixtureFile(fixtureRoot, 'src/PERMISSIONS.md', 'updated permissions\n');
        commitFixtureChanges('Update packaged permissions');

        const result = runResolver();

        expect(result.error).toBeUndefined();
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(`Code changed since ${BETA_TAG}`);
    }, TEST_TIMEOUT_MS);
});
