/**
 * Categorized log levels written to the process streams.
 */
export const logger = {
    info: (msg: string) => process.stdout.write(`[INFO] ${msg}\n`),
    error: (msg: string) => process.stderr.write(`[ERROR] ${msg}\n`),
    debug: (msg: string) => {
        if (process.env.DEBUG) {
            process.stdout.write(`[DEBUG] ${msg}\n`);
        }
    },
    warn: (msg: string) => process.stderr.write(`[WARN] ${msg}\n`),
    step: (msg: string) => process.stdout.write(`[STEP] ${msg}\n`),
};
