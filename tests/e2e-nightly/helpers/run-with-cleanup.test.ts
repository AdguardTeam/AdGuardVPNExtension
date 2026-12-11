import {
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { logger } from '../utils/logger';

import { runWithCleanup } from './run-with-cleanup';

describe('runWithCleanup', () => {
    it('runs the body and every cleanup step in order', async () => {
        const calls: string[] = [];

        await runWithCleanup(
            async () => {
                calls.push('body');
            },
            async () => {
                calls.push('first cleanup');
            },
            async () => {
                calls.push('second cleanup');
            },
        );

        expect(calls).toEqual(['body', 'first cleanup', 'second cleanup']);
    });

    it('throws the body error when the body and a cleanup step fail', async () => {
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => true);

        await expect(runWithCleanup(
            async () => {
                throw new Error('body failed');
            },
            async () => {
                throw new Error('cleanup failed');
            },
        )).rejects.toThrow('body failed');

        expect(warn).toHaveBeenCalledWith(expect.stringContaining('cleanup failed'));
        warn.mockRestore();
    });

    it('throws the cleanup error when the body passed', async () => {
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => true);

        await expect(runWithCleanup(
            async () => {},
            async () => {
                throw new Error('cleanup failed');
            },
        )).rejects.toThrow('cleanup failed');

        warn.mockRestore();
    });

    it('runs the remaining cleanup steps after one fails', async () => {
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => true);
        const secondStep = vi.fn(async () => {});

        await expect(runWithCleanup(
            async () => {},
            async () => {
                throw new Error('first cleanup failed');
            },
            secondStep,
        )).rejects.toThrow('first cleanup failed');

        expect(secondStep).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    it('throws the first cleanup error when several steps fail', async () => {
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => true);

        await expect(runWithCleanup(
            async () => {},
            async () => {
                throw new Error('first cleanup failed');
            },
            async () => {
                throw new Error('second cleanup failed');
            },
        )).rejects.toThrow('first cleanup failed');

        warn.mockRestore();
    });
});
