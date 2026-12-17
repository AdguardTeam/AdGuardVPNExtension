# Development Guide

This guide covers setting up your development environment, building the
extension, running tests, and contributing code to the AdGuard VPN Browser
Extension.

## Prerequisites

### Required Tools

| Tool | Version | Notes |
|------|---------|-------|
| [Node.js](https://nodejs.org/) | 22.23.5 | Use [nvm](https://github.com/nvm-sh/nvm) to manage versions |
| [pnpm](https://pnpm.io/) | 12.26.0 | Package manager |
| [Git](https://git-scm.com/) | Latest | Version control |

> **Warning**: Node.js 24 is not supported. Node 24 introduced breaking changes
> that affect test dependencies (`util.isRegExp` removal, `AbortSignal` changes).
> Use Node 22.23.5 until upstream dependencies are updated.

> **Note**: Development is tested on macOS and Linux. Windows users should use
> WSL or a virtual machine.

### Recommended IDE Setup

- **VS Code** or **WebStorm** with TypeScript and ESLint plugins
- Configure your editor to use 4-space indentation
- Enable ESLint auto-fix on save

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/AdguardTeam/AdGuardVPNExtension.git
cd AdGuardVPNExtension
```

### 2. Install Dependencies

```bash
pnpm install
```

### 3. Configure Environment Variables

Copy the example environment file and fill in the required values:

```bash
cp .env.example .env
```

Environment variables:

| Variable | Description |
|----------|-------------|
| `STAGE_ENV` | Environment stage (`test`, `dev`, `prod`) |
| `VPN_API_URL` | VPN backend API URL |
| `AUTH_API_URL` | Authentication API URL |
| `FORWARDER_DOMAIN` | Forwarder service domain |

You can also pass environment variables inline:

```bash
STAGE_ENV=test VPN_API_URL="..." pnpm dev chrome
```

### 4. Build the Extension

```bash
# Build development version for all browsers
pnpm dev

# Build for a specific browser
pnpm dev chrome
```

Build output: `build/dev/<browser>/`

### 5. Load the Extension in Your Browser

**Chrome:**
1. Navigate to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `build/dev/chrome/` directory

**Firefox:**
1. Navigate to `about:debugging#/runtime/this-firefox`
2. Click "Load Temporary Add-on..."
3. Select any file in the `build/dev/firefox/` directory

**Edge:**
1. Navigate to `edge://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `build/dev/edge/` directory

## Development Workflow

### Available Commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Build development version (all browsers) |
| `pnpm dev <browser>` | Build dev version for specific browser |
| `pnpm beta` | Build beta version |
| `pnpm release` | Build release version |
| `pnpm lint` | Run ESLint + TypeScript type checking |
| `pnpm check-types` | TypeScript type checking only |
| `pnpm test` | Run all tests |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm test:e2e:nightly <env> --target <target>` | Run the nightly E2E suite |
| `pnpm compile-proto` | Compile protobuf schemas |
| `pnpm bundle-size check <env> [browser]` | Check bundle sizes |

> **Note on versioning:** `package.json` intentionally carries no `version`
> field (same model as AGLint) — nothing on `master` maintains it. CI always
> stamps the version before building: `ci.yml` sets a `-dev` version via
> `ext-shared-actions/set-dev-version`, and `publish-release.yml` injects the
> tag version. Local dev builds fall back to `0.0.0` in the manifest.

Supported browsers: `chrome`, `firefox`, `edge`, `opera`

### Before Committing

Run these checks before every commit:

```bash
# 1. Lint and type check
pnpm lint

# 2. Run tests
pnpm test
```

Both must pass with no errors. Husky pre-commit hooks will run `lint-staged`
automatically.

### Branching Strategy

1. Create a feature branch from `master`
2. Make your changes
3. Ensure `pnpm lint` and `pnpm test` pass
4. Submit a pull request to `master`

## Common Tasks

### Building for Different Environments

```bash
# Development (unminified, source maps)
pnpm dev chrome

# Beta (minified, includes beta features)
pnpm beta chrome

# Release (minified, production)
pnpm release chrome
```

### Building CRX Files

For Chrome `.crx` package files:

```bash
# Development (uses test certificate)
pnpm crx:dev

# Beta/Release (requires certificates in ./private/AdguardVPN/)
pnpm crx:beta
pnpm crx:release
```

Certificates required for beta/release:
- `./private/AdguardVPN/certificate-beta.pem`
- `./private/AdguardVPN/certificate-release.pem`

In CI the certificates are loaded from Vault and mounted as BuildKit
secrets (never stored in the repo); see [DEPLOYMENT.md](DEPLOYMENT.md).
Pipelines live under `.github/workflows/` — Bamboo is no longer used.

Generate your own certificate:

```bash
pnpm crx keygen ./private/AdguardVPN
```

### Updating Protobuf Schemas

After modifying `src/background/connectivity/connectivity.proto`:

```bash
pnpm compile-proto
```

This regenerates `src/background/connectivity/protobufCompiled.js`.

### Managing Translations

```bash
# Upload base English locale
pnpm locales upload

# Download all locales
pnpm locales download

# Validate all locales
pnpm locales validate

# Check critical errors in all locales and readiness in the required ones
pnpm locales validate --min
```

A stable release requires 100% translation readiness for the locales in
`required_locales` in `tasks/translations/config.json`. Beta tags run
`pnpm locales validate --critical-only` and skip this readiness check.
`--min` fails on invalid translations in any locale. Only the readiness check
is limited to the required ones. The threshold is `threshold_percentage` in
the same file.

See [tasks/translations/README.md](tasks/translations/README.md) for the
script options.

Configure locale settings in `tasks/translations/config.json` and
`.twosky.json`.

### Bundle Size Monitoring

The project includes a bundle size monitoring system in `tasks/bundle-size/` that:

- Tracks and compares bundle sizes across build types and browser targets
- Detects significant size increases (default threshold: 10%)
- Checks for duplicate package versions
- Stores reference sizes in `.bundle-sizes.json`
- Enforces Firefox Add-ons Store limits: 4MB per `.js` file, 200MB total

**How it works:** On beta/release builds, current sizes are compared against
`.bundle-sizes.json`. The build fails if any size exceeds the threshold or
Firefox limits. Publish build stages check the artifacts they produce. Beta
also builds the release bundles once during pre-build checks to validate the
release reference. This detects stable-only size failures without building
beta artifacts twice.

Check bundle sizes after building:

```bash
# Check all browsers for an environment
pnpm bundle-size check beta

# Check specific browser
pnpm bundle-size check release chrome
pnpm bundle-size check beta firefox

# Custom threshold (default: 10%)
pnpm bundle-size check beta --threshold 5
```

> **Note:** `pnpm bundle-size check beta` does not check Firefox. Run
> `pnpm bundle-size check beta firefox` separately.

After building the affected targets, update reference sizes when increases are
justified:

```bash
pnpm bundle-size update release chrome
pnpm bundle-size update beta chrome
pnpm bundle-size update beta firefox
```

Repeat the release and beta commands for each affected browser. If a change
affects both channels, update both references before the next beta tag. Commit the updated
`.bundle-sizes.json` with justification in your PR.

### Updating Resources

Before releasing, update exclusions-services data:

```bash
pnpm resources
```

## Testing

### Running Tests

```bash
# Run all tests once
pnpm test

# Watch mode (re-runs on file changes)
pnpm test:watch

# CI mode (generates JUnit XML report)
pnpm test:ci
```

### Test Configuration

- **Framework**: Vitest with jsdom environment
- **Setup files**: `tests/__setups__/mocks.ts`, `tests/__setups__/chrome.ts`
- **Config**: `vitest.config.ts`

Test files are located in `tests/` and mirror the `src/` structure.

### Running Nightly E2E Tests

The suite in `tests/e2e-nightly/` loads an unpacked build of the extension
into a real browser and logs in to a real AdGuard VPN account. It runs on two
targets, `chrome` and `firefox`, and uses one browser and one login per run.
`pnpm test` does not run it.

1. Build the target against the production backend, because the test account
   lives there. Put the production values of `VPN_API_URL`, `AUTH_API_URL`
   and `FORWARDER_DOMAIN` into `.env`, set `STAGE_ENV=prod`, then build:

    ```bash
    pnpm beta chrome
    pnpm beta firefox
    ```

2. Install the browsers Playwright drives:

    ```bash
    pnpm exec playwright install chromium firefox
    ```

3. Add the test account to `.env`:

    ```bash
    E2E_VPN_EMAIL=<e2e_account_email>
    E2E_VPN_PASSWORD=<e2e_account_password>
    ```

4. Run the suite on a target:

    ```bash
    pnpm test:e2e:nightly beta --target chrome
    pnpm test:e2e:nightly beta --target firefox
    ```

Arguments after the target go to Vitest. To run one test, filter by its
Allure id:

```bash
pnpm test:e2e:nightly beta --target chrome -t "4597"
```

The browser runs headless. To watch a run, open a window:

```bash
E2E_HEADLESS=false pnpm test:e2e:nightly beta --target chrome
```

Environment variables of the suite:

| Variable | Required | Description |
|----------|----------|-------------|
| `E2E_VPN_EMAIL` | Yes | E-mail of the test account |
| `E2E_VPN_PASSWORD` | Yes | Password of the test account |
| `E2E_ZENDESK_EMAIL`, `E2E_ZENDESK_TOKEN`, `E2E_ZENDESK_SUBDOMAIN` | For 4685, 4687 | Zendesk API access used to find the submitted bug report |
| `E2E_BUG_REPORT_TEXT` | For 4685, 4687 | Text of the bug report; the run label is appended to it |
| `E2E_RUN_ID` | No | Part of the bug report label; a local timestamp when not set |
| `E2E_HEADLESS` | No | `false` opens a browser window |
| `ALLURE_OWNER` | No | Owner set on the tests in the Allure report |

Reports are written to `tests-reports/e2e-nightly/<target>/`: Allure results
in `allure-results/`, the JUnit report in `junit.xml`, and screenshots of
failed tests in `screenshots/`.

The first `firefox` run patches the Firefox build in the Playwright browser
cache, outside the repository. Without the patch Playwright cannot open
extension pages in Firefox. After a Playwright upgrade the patch is applied
again to the new build.

The suite makes at most two login attempts per run. After the second failure
the remaining tests fail at once with the same reason instead of calling the
authorization service again.

#### Running the nightly suite in Docker

The `e2e-nightly-tests-output` stage builds the beta extension of one target
with the endpoints you pass, installs the browsers and runs the suite headless.
It needs no local build. Pass the test account as BuildKit secrets, so the
values stay out of the image history:

```bash
E2E_VPN_EMAIL=<e2e_account_email> E2E_VPN_PASSWORD=<e2e_account_password> \
DOCKER_BUILDKIT=1 docker build --progress plain \
  --build-arg TEST_RUN_ID="local-$(date +%s)" \
  --build-arg E2E_NIGHTLY_TARGET=chrome \
  --build-arg VPN_API_URL=<vpn_api_url> \
  --build-arg ACCOUNTS_API_URL=<auth_api_url> \
  --build-arg FORWARDER_DOMAIN=<forwarder_domain> \
  --secret id=E2E_VPN_EMAIL,env=E2E_VPN_EMAIL \
  --secret id=E2E_VPN_PASSWORD,env=E2E_VPN_PASSWORD \
  --no-cache-filter=e2e-nightly-tests \
  --target e2e-nightly-tests-output \
  --output type=local,dest=output/e2e-nightly .
```

Build arguments of the stage:

| Argument | Description |
|----------|-------------|
| `E2E_NIGHTLY_TARGET` | `chrome` or `firefox` |
| `E2E_NIGHTLY_FILTER` | Vitest test name filter, for example `4597`; empty runs the whole suite |
| `VPN_API_URL`, `ACCOUNTS_API_URL`, `FORWARDER_DOMAIN` | Production endpoints the extension is built with |
| `TEST_RUN_ID` | Any new value reruns the suite instead of taking it from the build cache |
| `E2E_RUN_ID` | Part of the bug report label; give each parallel run its own value |

The stage also accepts the optional secrets `E2E_ZENDESK_EMAIL`,
`E2E_ZENDESK_TOKEN`, `E2E_ZENDESK_SUBDOMAIN`, `E2E_BUG_REPORT_TEXT` and
`ALLURE_OWNER`.

The reports land in `output/e2e-nightly/tests-reports/`, with the full output
of the suite in `run.log` next to them, and the exit code of the run in
`output/e2e-nightly/exit-code.txt`:

| Code | Meaning |
|------|---------|
| `0` | All tests passed |
| `1` | Some tests failed, or the extension build failed |
| `2` | Unknown `E2E_NIGHTLY_TARGET` |
| `124` | The suite ran into its two-hour timeout |

A failed extension build records its own exit code, which can be `1` too. A
failure that leaves no `tests-reports/e2e-nightly/<target>/junit.xml` happened
before the tests: a failed build, an unknown target or a suite that could not
start. A test failure leaves the JUnit report. To fail a shell step on a
non-zero code:

```bash
bash scripts/ci/check-exit-code.sh output/e2e-nightly/exit-code.txt
```

The base image is built for `linux/amd64` only. On an Apple Silicon Mac add
`--platform linux/amd64`; the browsers then run under emulation and are slower.

#### Nightly runs on CI

The `E2E nightly` workflow (`.github/workflows/e2e-nightly.yml`) runs the
suite every day at 03:00 UTC. For each branch listed in `NIGHTLY_BRANCHES` at
the top of the workflow file, it builds the beta extension from the HEAD of
the branch with the production endpoints and runs both targets through the
Docker stage above. A scheduled run takes the workflow file from `master`. A
manual run takes it from the branch it is started on, `master` unless another
one is chosen. The tests and the `Dockerfile` always come from the checked
branch.

A scheduled run skips a branch when:

- the branch does not exist or has no `tests/e2e-nightly/` — the run shows a
  warning;
- the HEAD of the branch already has a green `e2e-nightly` status;
- the branch points at the same commit as a branch earlier in the list.

A branch with a red HEAD runs again the next night.

A full run — both targets, no test filter — sets the `e2e-nightly` commit
status on the checked commit. The status is green only when both targets
passed, and it links to the run. The run summary lists the branches with the
reason for every skipped one, the result of every target and the links to the
TestOPS launches. The results are:

- `passed`;
- `tests failed`;
- `timeout` — the suite did not finish within its two-hour limit;
- `failed before the tests` — the suite left no JUnit report: the target is
  unknown, the extension build failed or the suite could not start;
- `no result` — the job did not get as far as recording an exit code.

The build of a run carries a version like `2.12.1-dev.nightly`, so the bug
reports its tests send are told apart from the reports of a release.

To run the suite by hand, start the workflow on the Actions tab or with `gh`:

```bash
gh workflow run e2e-nightly.yml -f ref=my-branch -f target=chrome -f test_filter=4597
```

| Input | Value |
|-------|-------|
| `ref` | Branch to check, even when its HEAD is green; empty checks the branches of `NIGHTLY_BRANCHES`. A branch that does not exist or has no `tests/e2e-nightly/` fails the run |
| `target` | `all` (default), `chrome` or `firefox` |
| `test_filter` | Vitest test name filter, for example `4597`; empty runs all tests |
| `publish_allure` | Upload the results to TestOPS; off by default, a scheduled run always uploads |

A run with one target or with a test filter sets no commit status and sends no
notification.

Every target job keeps the artifact `e2e-nightly-<branch>-<target>` for 7
days; a `/` in the branch name is replaced with `-`. It holds:

- `tests-reports/` — the same reports as a local run and `run.log`;
- `docker-build.log` — the output of the Docker build;
- `exit-code.txt` — the exit code of the build or of the test run.

The workflow runs in `AdGuardSoftwareLimited/vpn-extension` only: in the
public mirror its jobs are skipped.

The secrets and variables the workflow reads are listed in
[DEPLOYMENT.md](DEPLOYMENT.md#nightly-e2e-secrets-and-variables). While
`TOKEN_TESTOPS` is empty, nothing is uploaded and the run shows a warning.

A failed upload to TestOPS shows a warning and does not make the run red.

With `E2E_NIGHTLY_NOTIFY` set to `true`, a full run of a branch from
`NIGHTLY_BRANCHES` posts to `#adguard-extension-vcs` when the branch is red,
and once more when the branch is green again.

The decisions of the workflow — which branches and targets to run, how a
target finished, the commit status and the notification — live in
`scripts/ci/e2e-nightly/` and are covered by the unit tests in
`tests/scripts/ci/e2e-nightly/`.

## Troubleshooting

### Node.js Version Issues

**Problem**: Tests fail with errors about `util.isRegExp` or `AbortSignal`.

**Solution**: Use Node.js 22.23.5. Check your version:

```bash
node --version  # Should be v22.23.5
```

If using nvm:

```bash
nvm use  # Uses version from .nvmrc
```

### pnpm Not Found

**Problem**: `pnpm: command not found`

**Solution**: Install pnpm globally:

```bash
npm install -g pnpm@12.26.0
# or
corepack enable
corepack prepare pnpm@12.26.0 --activate
```

### ESLint Errors on Import Order

**Problem**: ESLint reports import order violations.

**Solution**: ESLint enforces strict import ordering:
1. Built-in modules
2. External packages (React first, then `@adguard/*`)
3. Internal modules
4. Parent/sibling imports
5. Styles (`.pcss` files last)

Auto-fix with:

```bash
pnpm lint --fix
```

### Build Fails with Bundle Size Error

**Problem**: Build fails because bundle size exceeds limits.

**Solution**:
1. Investigate the cause (new dependencies, large assets)
2. If justified, update reference sizes:
   ```bash
   pnpm bundle-size update <env> <browser>
   ```
3. Commit `.bundle-sizes.json` with justification

### Firefox-Specific Build Errors

**Problem**: Firefox build fails with 4MB file limit error.

**Solution**: Individual `.js` files cannot exceed 4MB for Firefox Add-ons Store.
Split large modules or lazy-load code.

### Extension Not Loading

**Problem**: Browser shows errors when loading the extension.

**Solution**:
1. Check the browser console for specific errors
2. Ensure you built for the correct browser
3. Verify manifest version compatibility:
   - Chrome, Firefox, Edge, Opera: MV3

## Additional Resources

- [AGENTS.md](AGENTS.md) — Code guidelines and contribution rules
- [README.md](README.md) — Project overview and user documentation
- [CHANGELOG.md](CHANGELOG.md) — Version history
- [src/PERMISSIONS.md](src/PERMISSIONS.md) — Extension permissions documentation
