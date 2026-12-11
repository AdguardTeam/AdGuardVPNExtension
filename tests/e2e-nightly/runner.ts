import { spawn } from 'node:child_process';
import fs from 'node:fs';

import { Argument, Command, Option } from 'commander';
import dotenv from 'dotenv';

import { Env, isValidBuildEnv } from '../../tasks/consts';

import {
    E2E_NIGHTLY_ENV_KEY,
    E2E_NIGHTLY_TARGET_KEY,
    E2ENightlyTargetId,
    getReportDir,
    isE2ENightlyTargetId,
} from './targets';
import { logger } from './utils/logger';

const TARGET_OPTION = '--target';

const VITEST_CONFIG_PATH = 'tests/e2e-nightly/vitest.config.ts';

/**
 * Parsed nightly E2E runner arguments.
 */
export type E2ENightlyArgs = {
    /**
     * Build env the extension build is taken from.
     */
    env: Env;

    /**
     * Target the suite runs against.
     */
    targetId: E2ENightlyTargetId;

    /**
     * Arguments forwarded to Vitest unchanged.
     */
    vitestArgs: string[];
};

type E2ENightlyOptions = {
    target?: string;
};

/**
 * Spawns Vitest with inherited stdio.
 *
 * @param command Command to run.
 * @param args Command arguments.
 * @param env Environment variables.
 *
 * @returns Process exit code.
 */
const spawnVitest = (command: string, args: string[], env: NodeJS.ProcessEnv): Promise<number> => {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            env,
            stdio: 'inherit',
        });

        child.on('error', reject);
        child.on('exit', (code) => {
            resolve(code ?? 1);
        });
    });
};

/**
 * Creates Commander parser for nightly E2E runner arguments.
 *
 * @returns Configured command parser.
 */
const createE2ENightlyCommand = (): Command => {
    return new Command('pnpm test:e2e:nightly')
        .exitOverride()
        .configureOutput({
            writeOut: (str) => process.stdout.write(str),
            writeErr: (str) => process.stderr.write(str),
        })
        .showHelpAfterError(
            `Available envs: ${Object.values(Env).map((env) => `"${env}"`).join(', ')}. `
            + 'Run with --help for full usage.',
        )
        .allowUnknownOption()
        .addArgument(
            new Argument('<env>', 'Build env the extension build is taken from.')
                .choices(Object.values(Env)),
        )
        .addOption(
            new Option(`${TARGET_OPTION} <target>`, 'Target the nightly suite runs against.')
                .choices(Object.values(E2ENightlyTargetId))
                .makeOptionMandatory(),
        )
        .addHelpText('after', () => [
            '',
            'Examples:',
            '  pnpm test:e2e:nightly dev --target chrome',
            '  pnpm test:e2e:nightly beta --target firefox -t "4571"',
        ].join('\n'));
};

/**
 * Parses nightly E2E runner arguments and leaves Vitest arguments untouched.
 *
 * @param args Raw command arguments without node executable and script path.
 *
 * @returns Parsed nightly E2E runner arguments.
 *
 * @throws Error if the arguments are invalid.
 */
export const parseE2ENightlyArgs = (args: string[]): E2ENightlyArgs => {
    const program = createE2ENightlyCommand();

    program.parse(args, { from: 'user' });

    const [envArg, ...restArgs] = program.args;
    const options = program.opts<E2ENightlyOptions>();

    if (!isValidBuildEnv(envArg)) {
        throw new Error(`Unknown build env: ${envArg}`);
    }

    if (!isE2ENightlyTargetId(options.target)) {
        throw new Error(`Unknown target: ${options.target}`);
    }

    return {
        env: envArg,
        targetId: options.target,
        vitestArgs: restArgs,
    };
};

/**
 * Removes the reports of the previous run of the target and runs the suite.
 *
 * @param rawArgs Raw command arguments without node executable and script path.
 *
 * @returns Vitest process exit code.
 */
export const runE2ENightly = async (rawArgs: string[]): Promise<number> => {
    let args: E2ENightlyArgs;

    try {
        args = parseE2ENightlyArgs(rawArgs);
    } catch (error: unknown) {
        if (error instanceof Error && 'exitCode' in error) {
            const { exitCode } = error;

            if (typeof exitCode === 'number') {
                return exitCode;
            }
        }

        throw error;
    }

    // Without this, allure-results of every past run accumulate in one directory.
    fs.rmSync(getReportDir(args.targetId), { recursive: true, force: true });

    const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
    const vitestArgs = [
        'exec',
        'vitest',
        'run',
        '--config',
        VITEST_CONFIG_PATH,
        ...args.vitestArgs,
    ];

    return spawnVitest(command, vitestArgs, {
        ...process.env,
        [E2E_NIGHTLY_ENV_KEY]: args.env,
        [E2E_NIGHTLY_TARGET_KEY]: args.targetId,
    });
};

/**
 * Checks whether this module is executed directly.
 *
 * @returns True for direct CLI execution.
 */
const isDirectRun = (): boolean => {
    if (typeof require === 'undefined') {
        return false;
    }

    return require.main === module;
};

if (isDirectRun()) {
    dotenv.config();

    runE2ENightly(process.argv.slice(2))
        .then((exitCode) => {
            process.exitCode = exitCode;
        })
        .catch((error: unknown) => {
            logger.error(error instanceof Error ? error.message : String(error));
            process.exitCode = 1;
        });
}
