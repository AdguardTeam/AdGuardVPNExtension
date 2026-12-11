import { describe, expect, it } from 'vitest';

import { Env } from '../../tasks/consts';

import { parseE2ENightlyArgs } from './runner';
import { E2ENightlyTargetId } from './targets';

describe('parseE2ENightlyArgs', () => {
    it('parses the build env and the target', () => {
        const args = parseE2ENightlyArgs(['beta', '--target', 'firefox']);

        expect(args.env).toBe(Env.Beta);
        expect(args.targetId).toBe(E2ENightlyTargetId.Firefox);
        expect(args.vitestArgs).toEqual([]);
    });

    it('forwards the remaining arguments to Vitest unchanged', () => {
        const args = parseE2ENightlyArgs(['dev', '--target', 'chrome', '-t', '4571']);

        expect(args.vitestArgs).toEqual(['-t', '4571']);
    });

    it('rejects a run without a target', () => {
        expect(() => parseE2ENightlyArgs(['dev'])).toThrow();
    });

    it('rejects an unknown target', () => {
        expect(() => parseE2ENightlyArgs(['dev', '--target', 'opera'])).toThrow();
    });

    it('rejects an unknown build env', () => {
        expect(() => parseE2ENightlyArgs(['staging', '--target', 'chrome'])).toThrow();
    });
});
