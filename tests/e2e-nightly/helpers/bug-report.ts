import { getBugReportText, getRunId } from '../env';
import { getSelectedTarget } from '../targets';

/**
 * Builds the label that makes a bug report of the nightly run unique.
 *
 * @param testId Id of the test that sends the report.
 *
 * @returns Label in the `e2e-<run id>-<target>-<test id>` form.
 */
export const buildBugReportLabel = (testId: string): string => {
    return `e2e-${getRunId()}-${getSelectedTarget().id}-${testId}`;
};

/**
 * Builds the bug report text: the shared text followed by the run label.
 *
 * @param testId Id of the test that sends the report.
 *
 * @returns Bug report text with the label.
 */
export const buildBugReportMessage = (testId: string): string => {
    return `${getBugReportText()} ${buildBugReportLabel(testId)}`;
};
