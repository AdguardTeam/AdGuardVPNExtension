#!/bin/bash

# Fails the step with the exit code recorded by a Docker test stage.
# The stage always exits 0 (writing the real code to exit-code.txt) so the
# JUnit report is extracted even when tests fail; this script restores the
# real result. Used by ci.yml and publish-release.yml.
# Takes an optional path to the exit-code file; defaults to the unit-tests
# stage output.
set -euo pipefail

EXIT_CODE_FILE="${1:-output/unit-tests/exit-code.txt}"

if [[ -f "${EXIT_CODE_FILE}" ]]; then
  exit "$(cat "${EXIT_CODE_FILE}")"
fi
echo "::error::${EXIT_CODE_FILE} not found"
exit 1
