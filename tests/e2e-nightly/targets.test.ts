import path from 'node:path';

import {
    afterEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { Env } from '../../tasks/consts';

import {
    E2E_NIGHTLY_ENV_KEY,
    E2E_NIGHTLY_TARGETS,
    E2E_NIGHTLY_TARGET_KEY,
    E2ENightlyBrowser,
    E2ENightlyTargetId,
    ExtensionUrlScheme,
    getExtensionPath,
    getReportDir,
    getSelectedEnv,
    getSelectedTarget,
    isFirefoxTarget,
} from './targets';

describe('getExtensionPath', () => {
    it('resolves the chrome build directory', () => {
        const target = E2E_NIGHTLY_TARGETS[E2ENightlyTargetId.Chrome];

        expect(getExtensionPath(Env.Beta, target).endsWith(path.join('build', 'beta', 'chrome'))).toBe(true);
    });

    it('resolves the firefox build directory', () => {
        const target = E2E_NIGHTLY_TARGETS[E2ENightlyTargetId.Firefox];

        expect(getExtensionPath(Env.Beta, target).endsWith(path.join('build', 'beta', 'firefox'))).toBe(true);
    });
});

describe('getSelectedTarget', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('returns the target selected through the environment', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Firefox);

        const target = getSelectedTarget();

        expect(target.browser).toBe(E2ENightlyBrowser.Firefox);
        expect(target.extensionUrlScheme).toBe(ExtensionUrlScheme.Firefox);
    });

    it('throws when no target is selected', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, '');

        expect(() => getSelectedTarget()).toThrow('pnpm test:e2e:nightly');
    });
});

describe('getSelectedEnv', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('returns the build env selected through the environment', () => {
        vi.stubEnv(E2E_NIGHTLY_ENV_KEY, Env.Beta);

        expect(getSelectedEnv()).toBe(Env.Beta);
    });

    it('throws when no build env is selected', () => {
        vi.stubEnv(E2E_NIGHTLY_ENV_KEY, '');

        expect(() => getSelectedEnv()).toThrow('pnpm test:e2e:nightly');
    });
});

describe('getReportDir', () => {
    it('places reports under tests-reports/e2e-nightly/<target>', () => {
        expect(getReportDir(E2ENightlyTargetId.Chrome))
            .toBe(path.join('tests-reports', 'e2e-nightly', 'chrome'));
    });
});

describe('isFirefoxTarget', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('reports a Firefox target', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Firefox);

        expect(isFirefoxTarget()).toBe(true);
    });

    it('reports a Chromium target', () => {
        vi.stubEnv(E2E_NIGHTLY_TARGET_KEY, E2ENightlyTargetId.Chrome);

        expect(isFirefoxTarget()).toBe(false);
    });
});
