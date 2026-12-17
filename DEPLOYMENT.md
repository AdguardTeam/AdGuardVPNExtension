# Deployment — AdGuard VPN Browser Extension

AdGuard VPN browser extension is deployed via GitHub Actions. There is no
server infrastructure — deployment means publishing build artifacts
(signed CRX/XPI/ZIP files) to static file servers, submitting to browser
stores, creating the private GitHub Release of record, and creating a
GitHub Release draft on the public `AdguardTeam/AdGuardVPNExtension` mirror.

> **Channel model:** Tags containing `-beta.N` (e.g. `v2.11.2-beta.1`) go
> through the **beta** pipeline. Tags without a pre-release suffix
> (e.g. `v2.11.2`) go through the **release** pipeline. This matches the
> former Bamboo beta vs release plans. Both channels ship the same
> store-legal four-component `X.Y.Z.N`: a release reuses the number of the
> last beta it copies (see [Version Tagging](#version-tagging)).

## Table of Contents

- [Deployment Targets](#deployment-targets)
- [CI/CD Infrastructure](#cicd-infrastructure)
  - [CI Workflow](#ci-workflow)
  - [Release Preparation](#release-preparation)
  - [Publish Workflow](#publish-workflow)
    - [Release approvals](#release-approvals)
    - [Workflow artifacts](#workflow-artifacts)
    - [Cancelled run notifications](#cancelled-run-notifications)
  - [Failure recovery](#failure-recovery)
  - [Mirror](#mirror)
  - [Merged Branch Cleanup](#merged-branch-cleanup)
  - [Nightly E2E Workflow](#nightly-e2e-workflow)
- [Pipeline Flow](#pipeline-flow)
- [Docker Image](#docker-image)
- [Build Artifacts](#build-artifacts)
- [Version Tagging](#version-tagging)
- [Secrets and Variables](#secrets-and-variables)
- [Follow-ups](#follow-ups)
- [Additional Resources](#additional-resources)

## Deployment Targets

| Target | What is deployed | Channels |
| --- | --- | --- |
| **static.adtidy.net** (Chrome) | beta: `chrome.crx`, `chrome.zip`, `update.xml`; release: `chrome.zip` | beta, release |
| **static.adtidy.net** (Firefox) | beta: `firefox.xpi`, `firefox.zip`, `update.json`; release: `firefox.zip` | beta, release |
| **Chrome Web Store** | `chrome.zip` | beta, release |
| **Firefox AMO** (listed) | `firefox.zip` + `source.zip` | release only |
| **Edge Add-ons** | `edge.zip` | release only |
| **GitHub Release** (this repository) | Channel build assets, published automatically after the build and tag succeed (not gated by an approval) | beta, release |
| **GitHub Release draft** (`AdguardTeam/AdGuardVPNExtension`) | Channel build assets (draft, created after the build and tag succeed) | beta, release |
| **Opera add-ons** | `opera.zip` from the `opera-<channel>` workflow artifact; manual upload (no store API) | release |

Static uploads use the internal **deployer** service. Modules:

- `vpn-webext-chrome-beta` / `vpn-webext-chrome-release`
- `vpn-webext-firefox-beta` / `vpn-webext-firefox-release`

Store listing IDs live in `publish-release.yml` (source of truth — see the
`publish-chrome-webstore`, `publish-amo`, and `publish-edge` jobs). They are
public constants: the Chrome Web Store release and beta (separate unlisted)
item ids, the Edge Partner Center product id, and the AMO add-on id.

## CI/CD Infrastructure

All CI/CD is managed via **GitHub Actions**. Workflow definitions live in
`.github/workflows/`. Jobs run on the `team-extensions` self-hosted
runner group.

### CI Workflow

**File:** `.github/workflows/ci.yml`

Runs on pull requests and pushes to `master`. Stamps a `-dev` version
via `ext-shared-actions/set-dev-version`, then runs the Docker stages
`lint-output`, `unit-tests-output` (with `exit-code.txt` check), and
`dev-build-output` (builds both test- and prod-endpoint variants).
Uploads dev archives and JUnit test reports as workflow artifacts.

### Release Preparation

**File:** `.github/workflows/prepare-release.yml`

Triggered manually via `workflow_dispatch` with a `tag` input
(`v2.11.2` or `v2.11.2-beta.1`). Calls `create-release-pr.yml` to open a
release PR that finalizes `CHANGELOG.md`. A manual run shows the requested
tag in the Actions run list (e.g. `Prepare release v2.11.2-beta.1`).

When the release PR is merged to `master`, `publish-release.yml` takes
over.

### Publish Workflow

**File:** `.github/workflows/publish-release.yml`

Triggered when a `release-bump/*` PR from the release bot is merged, or
manually via `workflow_dispatch` (ref must be empty, `master`, or a
`vX.Y.Z[-beta.N]` tag — arbitrary SHAs/branches are rejected because
the build mounts CRX/AMO secrets).

The pipeline follows `checks → build → tag`: metadata is read first, the tag is
created only after the main build succeeds, and an existing tag is never
deleted or moved (`tag after build, never move a tag`). The `resolve` job
resolves the selected publish ref to a commit SHA (an empty input or `master`
resolves `origin/master` when the run starts); all jobs check out and tag that
resolved SHA.

1. **Metadata** — the `metadata` job parses `CHANGELOG.md` and exposes the
   tag (`v<version>` / `v<version>-beta.N`), version, channel and changelog. It
   validates the tag format (`v<M>.<m>.<p>` or `v<M>.<m>.<p>-beta.<N>`;
   nightly and rc are not supported) and runs a read-only preflight: an
   existing remote tag must point at the resolved commit, otherwise the job
   fails before build and AMO signing. It reads metadata only and creates no
   tag.
2. **Checks** — lint, unit tests, and critical translation validation on both
   channels. Release tags also require 100% readiness for required locales.
   Beta tags run one extra release build to validate the release bundle-size
   reference before the stable tag (former Bamboo "Checks" stage). Older beta
   refs without `locales-critical-check-output` keep the previous locale
   behavior. Refs without in-stage bundle checks use the legacy bundle-size
   step.
3. **Build** — Injects the full version into `package.json` (the build
   converts it per browser — see [Version Tagging](#version-tagging)),
   fetches the channel CRX certificate from Vault, builds
   `{beta|release}-build-output`, checks the artifacts against the channel's
   bundle-size reference, then prints the release contents that the QA
   approval reads: `Release contents` / `Changelog` annotations, the
   `Release notes` excerpt when the changelog section has entries, and a job
   summary (version, tag, channel, coverage, ungated jobs, release files).
   The preview is the shared
   `AdGuardSoftwareLimited/ext-shared-actions/.github/actions/show-release-contents@master`
   action (maintained there; tracks `master` by project convention), fed by a
   `Resolve release preview` step that computes the channel-dependent file
   list and the coverage text. The action gets the tag from `metadata` and
   `changelog-ref` (the resolved commit SHA) from `resolve`, because the tag
   does not exist yet when the build runs. The preview is deliberately fail-closed:
   if either step cannot produce the summary, the upload steps in this job do
   not run and the run stops before the approval. Differences from the former
   inline block: the annotation says `files:` instead of listing the
   repository (the repository is a summary row), the summary row is `Version`
   and adds `Product`, the listed paths are workspace-relative
   (`artifacts/out/...`), an empty changelog section also adds a non-failing
   `No release notes` warning, and the file list is a hand-maintained
   per-channel selector list instead of a scan of `artifacts/out`: a missing
   file still warns before the approval (the action warns per selector, as the
   old checklist did), but a newly published artifact appears in the preview
   only after `Resolve release preview` lists it. `approval-notes.txt` stays
   out of the list because it is internal; the **Read AMO approval notes** step
   fails the job when it is missing.
4. **Tag** — the `tag` job calls the shared
   `AdGuardSoftwareLimited/ext-shared-actions/.github/actions/create-git-tag@master`
   action with `tag` and `tag-message`, both equal to
   `metadata.outputs.tag` (an annotated tag); the tag format and existing-tag
   preflight were already checked in `metadata`. It runs after the main
   `build` and completes before approval and before the publish/release jobs;
   publication and both GitHub Releases depend on the build and tag
   succeeding. A missing tag is created and pushed without force. An existing
   tag on the same commit (compared by peeled commit for annotated tags)
   succeeds without a push, and a tag on a different commit fails without
   moving the tag. Tags are never deleted or moved (`tag after build, never
   move a tag`).
5. **Release approval** — the `approve-release` job waits in the
   `release-approval` environment and starts no deploy. The release jobs start
   after the build and tag succeed and are not gated by this approval, so the
   private release and the public draft (step 11) may already exist or still
   be running. Steps 6–10 and the static deploy of step 12 start only after
   the approval; see [Release approvals](#release-approvals).
6. **Static Chrome** — `deploy-to-static.yml` →
   `vpn-webext-chrome-{beta|release}`.
7. **Chrome Web Store** — `deploy-to-chrome-web-store.yml` (beta or
   release item id), staged: after review, publish the version manually
   from the Developer Dashboard and set the rollout percentage there.
8. **Release AMO** — `deploy-to-firefox-addons.yml` (listed) with
   `firefox.zip` + `source.zip` + approval notes.
9. **Release Edge** — `deploy-to-edge-addons.yml`.
10. **Release static Firefox** — `deploy-to-static.yml` →
    `vpn-webext-firefox-release`.
11. **GitHub Release draft** — `create-gh-release.yml` on
    `AdguardTeam/AdGuardVPNExtension` (Octopass). The draft runs after the
    build and tag succeed and waits for no approval.
    - **Private GitHub Release** — `create-gh-release.yml` in this
      repository, the release of record, published automatically after the
      build and tag succeed (not a draft). It is deliberately not gated by
      `approve-release` and does not wait for the store/static jobs; releases
      are forward-only, so older versions are not backfilled. Rollback must
      account for it (a published release cannot be un-published by the
      reusable workflow).
12. **Beta Firefox (isolated)** — Docker `firefox-beta-sign-output`
    signs via `go-webext`. The signed assets are attached to the private
    release and the public GitHub Release draft (`gh-release-firefox`,
    `create-release-firefox`) in parallel with the static deploy
    `vpn-webext-firefox-beta`; only the static deploy waits for the
    approval. Attaching the Firefox assets requires `tag`, `metadata`,
    `build-firefox-beta` and the corresponding `create-release` or
    `gh-release` job, so it is not parallel to `tag`.
13. **Slack** — `#adguard-extension-vcs`.
14. **Publish the draft** — after the workflow completes, review the
    notes and assets in the `AdguardTeam/AdGuardVPNExtension` GitHub
    Release draft and publish it manually. Both channels stay in draft
    until this step; attaching signed Firefox beta assets also preserves
    the draft state.

#### Release approvals

A deploy takes two decisions by two people. Both are made in the workflow
run (`Review deployments`) and are backed by GitHub environments with
approval rules:

1. QA approves the built release in the `release-approval` environment.
   For an urgent hotfix the team lead approves instead of QA. The person
   who started the run cannot approve it. The release jobs are not gated by
   this approval and may already exist or still be running; only the
   store/static deploys are gated. The approval prompt follows the
   release-contents preview of the `build` job (see step 3 of
   [Publish Workflow](#publish-workflow)).
2. The release manager approves the deploy environments. Each approval
   starts the deploy to that target, so the release manager chooses when
   to deploy and to which targets.

The QA approval does not wait for the Firefox beta signing. The static
deploy of the signed Firefox beta needs both the signed build and the QA
approval. The environments are listed in [Follow-ups](#follow-ups).

#### Workflow artifacts

`publish-release.yml` uploads a workflow artifact for every distribution of
every browser build, plus the GitHub Release bundles and the test reports.
Names carry the distribution and the channel:

| Artifact | Consumer |
| --- | --- |
| `chrome-<channel>` | Chrome Web Store (`publish-chrome-webstore`) |
| `chrome-standalone-<channel>` | Static deploy, module `vpn-webext-chrome-<channel>` |
| `firefox-release` | AMO (`publish-amo`) |
| `firefox-standalone-<channel>` | Static deploy, module `vpn-webext-firefox-<channel>` |
| `edge-release` | Edge Add-ons (`publish-edge`) |
| `opera-<channel>` | A person, by manual download |
| `release-assets-<channel>` | Private release (`gh-release`) and public draft (`create-release`) |
| `release-assets-firefox-beta` | Private release (`gh-release-firefox`) and public draft (`create-release-firefox`) |
| `tests-reports` | No automated consumer; a person reads the JUnit results in the Actions UI |

The name describes the way of distribution, not the manifest version.
`chrome-<channel>` and `chrome-standalone-<channel>` both carry the MV3
`chrome.zip`.

#### Cancelled run notifications

**File:** `.github/workflows/publish-release-cancelled.yml`

A `workflow_run` observer on `Publish release` (`completed`). When a
`Publish release` run started by `workflow_dispatch` or by a `release-bump/*`
PR is cancelled, the `Notify (cancelled)` job sends an alert to
`#adguard-extension-vcs` with the event, run ID and run link. Other runs,
including non-release PR closes, skip the job without a message.

### Failure recovery

- Prefer **Re-run failed jobs**, not **Re-run all jobs**. Re-running
  everything re-uploads store packages (CWS/AMO/Edge reject duplicate
  versions). Re-running failed jobs on the same commit keeps the existing tag:
  `tag` sees the tag on the same commit and succeeds without a push.
- A fresh dispatch on the same commit and tag also keeps the existing tag and
  accepts a new `amo-sign-timeout-s` value. A new commit requires a new tag. If
  the tag already points at a different commit, the read-only preflight in
  `metadata` fails before build and AMO signing without moving the tag; release
  a new tag instead of moving the existing one. If `metadata` or `build` fails,
  `tag` is skipped and the failure notification still runs.
- AMO sign can stay pending after a job timeout. Re-run the Firefox beta
  job later; a duplicate-version rejection usually means the first
  submission is still in review.
- The AMO wait is bounded by the `amo-sign-timeout-s` dispatch input
  (default 900 s, clamped to 9000 s to stay inside the 180-minute job
  cap). On a timeout, dispatch a fresh run for the same tag with a larger
  value — note that re-running an *existing* run reuses its original
  inputs.
- Publish runs are serialized (`cancel-in-progress: false`). A hung
  Firefox sign holds the next publish until it finishes or times out
  (job cap 180 minutes). A run that waits for an approval holds the next
  publish too. Non-release PR closes get a unique per-run concurrency
  group, so they do not occupy the release queue and cannot replace a
  pending release run.
- A rejected `release-approval` fails the run before any deploy. The tag
  already exists by then, and the private release may exist too: `gh-release`
  runs after the build and tag and is not gated by the approval.
- If the release-contents preview fails (`Resolve release preview` or the
  shared `Show release contents` action, which tracks `master` of
  `ext-shared-actions`), the upload steps in the `build` job do not run and
  `release-approval` is never requested. The preview is intentionally
  fail-closed so QA never approves without seeing the contents; fix the
  reported error and re-run. `build` needs `checks`, so only the parallel
  `build-firefox-beta` can still be running on beta; it uploads its own
  artifacts.
- The green “published” Slack message waits for the Firefox beta static
  deploy and the Firefox beta assets attached to the private release
  (`gh-release-firefox`) and the public draft (`create-release-firefox`) on
  beta tags; on release tags those beta-only jobs are skipped. The private
  release (`gh-release`) and the public draft (`create-release`) gate the
  message on both channels.

### Mirror

**File:** `.github/workflows/mirror.yml`

On every push to `master` and on `v*` tags, mirrors to the public
`AdguardTeam/AdGuardVPNExtension` repository.

Note: tags pushed by the pipeline (via `GITHUB_TOKEN`) do **not** trigger
`mirror.yml` — GitHub suppresses workflow triggers from token-pushed refs.
The public tag materializes through the GitHub Release draft created by
`create-gh-release.yml`, and only when the draft is published (step 14).
The tag is never deleted or moved: a repeated dispatch on the same commit
leaves it unchanged, and a new commit requires a new tag. The release assets
go to the commit the tag points at.

### Merged Branch Cleanup

**File:** `.github/workflows/cleanup-merged-branch.yml`

Triggered when a pull request is closed. Calls the reusable
`delete-merged-branch.yml` workflow from
`AdGuardSoftwareLimited/ext-shared-actions`. A same-repository branch that
still points at the merged head commit is deleted unless it matches the
keep-list (`release*`, `hotfix*`, `master`); a closed-unmerged pull request,
a fork head, and a branch that moved past the merged head are kept. The
`delete_branch_on_merge` repository setting stays disabled, because it is
all-or-nothing and cannot preserve release branches.

### Nightly E2E Workflow

**File:** `.github/workflows/e2e-nightly.yml`

Runs every day at 03:00 UTC and on `workflow_dispatch`. For each branch
of `NIGHTLY_BRANCHES` it stamps a `-dev.nightly` version and builds the
Docker stage `e2e-nightly-tests-output` once per target (`chrome`,
`firefox`), then checks its `exit-code.txt`. The stage builds the beta
extension with the prod endpoints and runs the E2E suite in headless
browsers. A full run sets the `e2e-nightly` commit status on the checked
commit. A scheduled run uploads the results to TestOPS. Nothing is
deployed.

The inputs, skip rules, results and artifacts are described in
[DEVELOPMENT.md](DEVELOPMENT.md#nightly-runs-on-ci). The secrets and
variables are listed in
[Nightly E2E secrets and variables](#nightly-e2e-secrets-and-variables).

## Pipeline Flow

```text
PR opened / push to master
  └─► ci.yml — set-dev-version + lint + unit tests + dev build

Manual: prepare-release.yml (tag input)
  └─► release PR (CHANGELOG.md)

Release PR merged to master
  └─► publish-release.yml
        resolve (resolves ref to commit SHA) ──► metadata (reads CHANGELOG.md; validates tag and preflights existing tag; no tag yet)
                        ├──► checks (on resolved SHA; lint, unit tests, critical locales)
                        │       ├─ release only: required-locale readiness
                        │       └─ beta only: extra release build + release size check
                        └──► version
                                │
        checks + version ──► build (on resolved SHA; needs metadata, version, checks)
                                └──► tag (create immutable tag after build; never move a tag)
                                        ├──► approve-release (QA approves the build; release jobs are not gated)
                                        │       └─ then one release manager approval per target:
                                        │             ├─ static chrome (+ static firefox on release)
                                        │             ├─ Chrome Web Store
                                        │             └─ release: AMO listed + Edge Add-ons
                                        ├──► create-release (public GitHub Release draft, no approval; after build and tag)
                                        └──► gh-release (private GitHub Release of record, no approval; after build and tag)
        beta only (parallel, after checks and version; may be slow):
          build-firefox-beta (size check + AMO sign) → release-assets-firefox-beta
            ├─ static firefox (also needs approve-release)
            ├─ create-release-firefox (needs tag, metadata, build-firefox-beta and create-release)
            └─ gh-release-firefox (needs tag, metadata, build-firefox-beta and gh-release)
               — attaching Firefox assets is not parallel to tag
```

## Docker Image

Build and test jobs use the image in the Dockerfile `FROM … AS base`
line. The Firefox beta sign stage uses `adguard/extension-builder`
(go-webext pre-installed).

The pnpm store is a BuildKit cache
(`--mount=type=cache,target=/pnpm-store`). Signing secrets are BuildKit
`--secret` mounts, symlinked into `private/AdguardVPN/` by the
`sign-src-beta` / `sign-src-release` stages so they never appear in
image layers. `CERT_DIGEST` (sha256 of the PEM) is passed as a build ARG
to bust the signed layers on certificate rotation; BuildKit cascades the
invalidation to the stages `FROM` the sign stages.

CI helper scripts live under `scripts/ci/` (source archive, AMO approval
notes, gitignore excludes for Docker).

## Build Artifacts

Exact file lists live in the Dockerfile `*-output` stages and
`publish-release.yml` upload steps. Conceptually:

- **Beta Chrome** — `chrome.crx`, `chrome.zip`, `edge.zip`, `opera.zip`,
  `update.xml`
- **Beta Firefox** — `firefox.xpi`, `firefox.zip`, `update.json`
- **Release** — `chrome.zip` / `chrome.crx`, `edge.zip`, `opera.zip`,
  `firefox.zip`, `source.zip`, `approval-notes.txt`
- **CI** — dev zips plus a test-certificate-signed `chrome.crx`, in both
  test- and prod-endpoint variants (not for distribution)

This section lists what the build produces, not what each channel uploads:
the release CRX is built but no release upload step consumes it, so the
pre-approval file list omits it. The published per-channel sets are the
`upload-artifact` paths in `publish-release.yml`.

`source.zip` contains a generated `.env` with the API endpoints —
**never upload it to public servers**; it is only submitted to AMO.
`approval-notes.txt` is internal reviewer notes for AMO.

## Version Tagging

- **Beta:** `v<version>-beta.N` (e.g. `v2.11.2-beta.1`)
- **Release:** `v<version>` (e.g. `v2.11.2`)
- Tags stay semver. The four-component version used by the builds lives
  only in the manifest: `N` is the build number inside `X.Y.Z` — the beta
  number for betas (`2.11.2-beta.1` → `2.11.2.1`), and a release copies the
  last beta build (`2.11.2` → `2.11.2.1`), so it never lands below the beta
  it ships.
- Version is parsed from `CHANGELOG.md` (three components). The `version`
  job in `publish-release.yml` resolves the four-component build version
  with `tasks/release/resolve-version.ts` and passes it to every build job,
  so `package.json`, both manifests, `update.xml` / `update.json`, the
  in-app About screen, telemetry and the stores share the same version.
- A release only reuses the beta number when the build code did not change
  since that beta; otherwise both `prepare-release` and `publish-release`
  fail and ask for one more beta first.
- `tasks/helpers.ts` converts semver input per browser for manual/dev
  builds.
- The Bamboo `build.txt`-driven tagging and the `increment` plan are
  gone — versions are managed through `prepare-release.yml` release PRs.

## Secrets and Variables

CI secrets are **organization-level** (HashiCorp Vault). Org variable:
`VAULT_URL`.

### Extension-specific Vault secrets

- Path: `secret/data/ci-secrets/extensions-private-adguard-vpn`
- Role: `extensions-private-adguard-vpn`
- Keys: `UNTRUSTED_certificate-beta` / `UNTRUSTED_certificate-release`
  (Chrome CRX signing PEMs; consumed by the `vault-action` step in
  `publish-release.yml`, which is the source of truth)

These replace the former Bamboo `extensions-private` checkout. **DevOps
must create the Vault role and keys before the first publish.**

### Shared store Vault secrets

Used via the shared reusable workflows (see the `publish-*` jobs in
`publish-release.yml`): `firefox-amo-deployer` (beta `go-webext` sign and
release AMO), `edge-addons-deployer`, and the Chrome Web Store deployer.

The public GitHub Release uses Octopass (`id-token: write`) against
`AdguardTeam/AdGuardVPNExtension`, not `GITHUB_TOKEN` on this private repo.
The private release uses `GITHUB_TOKEN` with `contents: write`; its job also
grants `id-token: write`, which `create-gh-release.yml` declares.

### Repository variables (API endpoints)

The build needs backend endpoints (test + prod). They are baked into the
public build output, so they are **variables**, not secrets. The
authoritative list is the `env:` block of `publish-release.yml` (prod
endpoints) and the dev-build step of `ci.yml` (test + prod):

- `VPN_API_URL_TEST` / `ACCOUNTS_API_URL_TEST` / `FORWARDER_DOMAIN_TEST`
- `VPN_API_URL_PROD` / `ACCOUNTS_API_URL_PROD` / `FORWARDER_DOMAIN_PROD`

These replace the former Bamboo plan variables (`devVpnApiUrl`,
`devAuthApiUrl`, `devVpnForwarderDomain`, `prodVpnApiUrl`,
`prodAuthApiUrl`, `prodVpnForwarderDomain`).

### Nightly E2E secrets and variables

The nightly E2E workflow reads **repository** secrets, not Vault. The
Docker stage gets them as BuildKit `--secret` mounts, so they stay out of
the build environment and the image history. The reports in
`tests-reports/`, `run.log` among them, are uploaded as they are: a
failure screenshot can show what was on the page, such as the bug report
text.

| Secret | Purpose | When empty |
| --- | --- | --- |
| `E2E_VPN_EMAIL`, `E2E_VPN_PASSWORD` | Account the suite logs in with | The suite cannot log in |
| `E2E_ZENDESK_EMAIL`, `E2E_ZENDESK_TOKEN`, `E2E_ZENDESK_SUBDOMAIN` | Zendesk API access the bug report tests find their tickets with | The two bug report tests fail |
| `E2E_BUG_REPORT_TEXT` | Text the bug report tests send | The two bug report tests fail |
| `TOKEN_TESTOPS` | TestOPS API token | Nothing is uploaded; the run shows a warning |

Besides the three `*_PROD` endpoints above, the workflow reads these
repository variables:

| Variable | Purpose |
| --- | --- |
| `ALLURE_ENDPOINT` | TestOPS address |
| `ALLURE_PROJECT_ID` | TestOPS project |
| `ALLURE_OWNER` | Owner the tests put into their Allure results |
| `E2E_NIGHTLY_NOTIFY` | `true` turns the Slack notifications on |

### Former Bamboo secret names (reference)

| Bamboo | Replacement |
| --- | --- |
| `extensions-private` repo checkout | Vault CRX PEMs |
| `bamboo_firefoxAmoClientId` / `bamboo_firefoxAmoClientSecret` | `firefox-amo-deployer` |
| Chrome Web Store client id/secret/refresh | shared CWS deployer in Vault |
| Edge client id / API key | `edge-addons-deployer` |
| `bamboo.githubPublicRepoPassword` | Octopass (`create-gh-release.yml`) |

## Follow-ups

- Provision Vault path/role `extensions-private-adguard-vpn` with
  `UNTRUSTED_certificate-beta` and `UNTRUSTED_certificate-release`.
- Set the six repository variables listed above.
- GitHub Environments (provisioned via terraform-github,
  `team_extensions.tf`):
    - `release-approval`. Its reviewers are QA and the team lead. It must
      prevent self-review, so the person who started the run needs a
      second person.
    - Deploy environments: `chrome-static-beta`, `chrome-static-release`,
      `firefox-static-beta`, `firefox-static-release`,
      `chrome-webstore-beta`, `chrome-webstore-release`,
      `firefox-amo-release`, `edge-addons-release`. Their reviewers are
      the team. They must allow self-review, so the release manager who
      started the run can start each deploy.
- Apply a new environment before the first publish run that uses it; a
  missing environment is created by GitHub without protection rules.
- `beta-static`, `production-static` and `github-release` stay declared.
  No job on `master` references them, but the workflows in the published
  tags do, and removing them would let those runs recreate the
  environments without reviewers.
- After the first beta static deploy, confirm existing update URLs still
  resolve (`https://static.adtidy.net/extensions/adguardvpn/beta/update.xml`
  and `update.json`). Deployer module names changed; paths must not.
- Disable the old Bamboo plans only after a green GHA CI run and a
  successful beta publish.
- Set `E2E_NIGHTLY_NOTIFY` to `true` once the nightly E2E runs are
  stable.

## Additional Resources

- [DEVELOPMENT.md](DEVELOPMENT.md) — local development
- [AGENTS.md](AGENTS.md) — agent / contributor guidelines
- [README.md](README.md) — product overview
