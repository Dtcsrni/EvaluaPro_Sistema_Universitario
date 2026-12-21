# Pipeline Contract (Platform Agnostic)

Aplica la [política de ingeniería asistida por IA](../docs/POLITICA_INGENIERIA_IA_DORA.md) para aceptar cambios con evidencia y medir el costo total, sin reducir los gates vigentes.

## Purpose
Define a single CI/CD contract that any runner can execute 1:1 (GitHub Actions, GitLab CI, Jenkins, Azure, local orchestrator).

## Execution profiles

### Profile `core` (blocking for every PR and direct `main`/`release/*` push; gates are selected by affected modules)
1. `setup`
2. `contract-check`
3. `lint`
4. `typecheck`
5. `test`
6. `ux-quality-check`
7. `tdd-enforcement-check`
8. `build`
9. `docs-check`
10. `security-scan`
11. `legal-docs-check`
12. `pii-leak-check`
13. `retention-policy-check`

### Profile `extended` (blocking for `main`, `release/*`, `schedule`, or manual dispatch)
1. `setup`
2. `flujo-docente-check`
3. `dataset-prodlike-check`
4. `omr-tv-extended-gate`
5. `docente-alumno-e2e-check`
6. `global-grade-check`
7. `pdf-print-check`
8. `ux-visual-check`
9. `evaluaciones-policy-check`
10. `evaluaciones-e2e-check`
11. `perf-check`
12. `perf-business-check`
13. `clean-architecture-check`
14. `qa-manifest`
15. `dsr-flow-test`
16. `compliance-evidence`

### Profile `package`
1. `package`

## Modular execution
`CI Checks` is the canonical automatic orchestrator for pull requests, pushes to `main`, scheduled validation, and explicit full runs. It detects affected modules, runs the selected gates, and publishes one blocking Core result plus the applicable Extended result.

The module workflows remain available through `workflow_dispatch` for focused diagnosis:
- `CI Backend Module` -> backend OMR smoke and critical regression checks
- `CI Frontend Module` -> frontend lint/typecheck/tests/UX/build checks
- `CI Portal Module` -> portal typecheck
- `CI Docs Module` -> SDD audit

The affected-test map may use `excludePaths` to subtract a narrow set from a broad path group when a more specific group owns those files. Coverage runner changes select their focused contract tests through `coverage_runner`; they do not by themselves escalate to the full backend or OMR gates.

Policy:
- Automatic module validation runs only through `CI Checks`; the manual workflows must not duplicate automatic PR/main gates.
- Full coverage runs only on an explicit `workflow_dispatch` with `force_full_ci=true`; it is excluded from PR and scheduled runs due to its runtime.
- Coverage exclusion debt remains a blocking check; CI does not impose a fixed diff-coverage percentage.
- A module failure fails the canonical gate that selected it; independent module scopes continue to publish their own status.
- The OMR canonical real-data gate has one automatic owner (`CI Checks`). The backend module can run it manually for diagnosis.
- Shared Node setup uses the pinned Node/npm versions, setup-node cache keyed by lockfiles, and `npm ci`; native modules must resolve from the committed lockfile.
- Assertion failures are not retried as a way to obtain a green result. Any dedicated infrastructure retry must preserve an instability result in the gate and report.
- Pull-request and push runs may cancel obsolete work on the same source branch. Manual full runs, schedules, and releases are isolated from that cancellation group.
- Core and Extended aggregate jobs validate the detector result and the affected plan. A skipped job is accepted only when the successful plan marks it optional.

## Stage contract

### setup
- Install Node >=24
- Install dependencies with `npm ci`

### contract-check
- Command: `npm run pipeline:contract:check`

### lint
- Command: `npm run lint`

### typecheck
- Command: `npm run typecheck`

### test
- Commands:
  - `npm run test:backend:ci`
  - `npm run test:portal:ci`
  - `npm run test:frontend:ci`
  - `npm run test:client:proyectos:ci`

### ux-quality-check
- Command: `npm run test:ux-quality:ci`

### coverage-check
- Command: `npm run test:coverage:ci`
- Trigger: explicit `workflow_dispatch` with `force_full_ci=true`; not a per-PR or scheduled gate.

### tdd-enforcement-check
- Command: `npm run test:coverage:exclusions:debt`
- Changed-module tests are the per-PR regression gate; coverage percentages remain diagnostic unless a workflow explicitly configures a threshold.

### flujo-docente-check
- Command: `npm run test:flujo-docente:ci`

### dataset-prodlike-check
- Command: `npm run test:dataset-prodlike:ci`
- Output: `reports/qa/latest/dataset-prodlike.json`

### omr-tv-extended-gate
- Command: `npm run test:omr:canonical:gate:required`
- Output: `reports/qa/latest/omr-canonical-gate-wrapper.json`

### docente-alumno-e2e-check
- Command: `npm run test:e2e:docente-alumno:ci`
- Output: `reports/qa/latest/e2e-docente-alumno.json`

### global-grade-check
- Command: `npm run test:global-grade:ci`
- Output: `reports/qa/latest/global-grade.json`

### pdf-print-check
- Commands:
  - `npm run test:pdf-print:ci`
  - `npm run test:pdf-visual:ci`
- Output: `reports/qa/latest/pdf-print.json`

### ux-visual-check
- Commands:
  - `npm run test:ux-quality:ci`
  - `npm run test:ux-visual:ci`
  - `npm run test:e2e:journeys:ci`
- Output: `reports/qa/latest/ux-visual.json`

### evaluaciones-policy-check
- Command: `npm run test:evaluaciones:policy:ci`
- Output: `reports/qa/latest/evaluaciones-policy.json`

### evaluaciones-e2e-check
- Command: `npm run test:evaluaciones:e2e:ci`
- Output: `reports/qa/latest/evaluaciones-e2e.json`

### perf-check
- Command: `npm run perf:check`
- Runtime dependencies, incluido `sharp`, se instalan con `npm ci` desde el lockfile raíz; el chequeo de performance sirve también como smoke de la dependencia nativa.
- Input: `docs/perf/baseline.json`
- Output: `reports/perf/latest.json`

### perf-business-check
- Command: `npm run perf:check:business`
- Input: `docs/perf/baseline.business.json`
- Output: `reports/perf/business.latest.json`

### clean-architecture-check
- Commands: `npm run test:module-contracts`, `npm run qa:module-contracts:check`, `npm run qa:clean-architecture:strict`
- Outputs: `reports/qa/latest/module-contracts.json`, `reports/qa/latest/clean-architecture.json`

### qa-manifest
- Command: `npm run test:qa:manifest`
- Inputs: reports transferred from the functional and architecture jobs of the same workflow run.
- Required reports record the Git commit used when the gate ran; the manifest fails if any report is missing, lacks valid commit provenance, or does not match the manifest commit. File timestamps alone are not evidence of freshness.

### docs-check
- Commands:
  - `npm run docs:check`
  - `npm run diagramas:check`
  - `npm run diagramas:render`
  - `npm run diagramas:consistencia:check`
  - `npm run routes:check`

### security-scan
- Commands:
  - `NODE_ENV=production STRICT_ENV_CHECK=1 npm run security:env:check`
  - `npm audit --omit=dev --audit-level=critical --json > npm-audit-report.json`
  - `npm run security:audit`

### legal-docs-check
- Command: `npm run test:compliance:legal-docs`

### pii-leak-check
- Command: `npm run test:compliance:pii`

### retention-policy-check
- Command: `npm run test:compliance:retention`

### qa-manifest
- Command: `npm run test:qa:manifest`
- Output: `reports/qa/latest/manifest.json`

### dsr-flow-test
- Command: `npm run test:compliance:dsr-flow`
- Output: backend integration test evidence

### compliance-evidence
- Command: `npm run compliance:evidence:generate`
- Output:
  - `reports/qa/latest/compliance-manifest.json`
  - `reports/qa/latest/data-inventory.json`
  - `reports/qa/latest/security-controls-evidence.json`
  - `reports/qa/latest/legal-docs-version.json`

### build
- Command: `npm run build`

### package
- Build container images or archive artifacts for:
  - `apps/backend`
  - `apps/frontend`
  - `apps/portal_alumno_cloud`

### beta-release
- Command:
  - `npm run release:validate:beta -- --version=<version> --head-sha=<sha> --base-ref=<baseRef>`
- Semantics:
  - publica prerelease beta solo cuando el diff del corte es significativo
  - no bloquea la promocion estable
  - reutiliza la misma evidencia de CI completa como prerrequisito operacional
- Outputs:
  - `reports/release/beta/<betaVersion>/decision.json`

## Caches
- `~/.npm`
- Optional build caches (`*.tsbuildinfo`, test cache) without mutating source

## CI/CD security and publication integrity
- Read-only workflows must declare workflow-level `permissions: contents: read`; write permission is granted only to the individual workflow/job that publishes a release, package, or generated source.
- Workflows that mutate external release/package state must not cancel an in-progress publication. CI validation may cancel stale runs for the same source branch; installer tag builds must serialize instead.
- A versioned package publication must validate that the pushed tag (without the `v` prefix) equals the root `package.json` version before building or pushing mutable version tags.

## Artifacts
- Build outputs per workspace
- Test reports
- `reports/perf/latest.json`
- `reports/perf/business.latest.json`
- `reports/qa/latest/**`

## Quality gates policy
- Every PR, when used, should pass `core`.
- Direct updates to `main` or `release/*` should pass `core`; feature and stabilization branches are validated through PR to avoid duplicate push/PR check-runs.
- `main`/`release/*` should pass `core` + `extended` before stable promotion.
- `package` remains isolated in its own workflow.

## Exit criteria
- A PR, when used, is green only when all `core` stages pass.
- Mainline/release is green only when all `core` + `extended` stages pass.
- Stable release candidates require 10 consecutive green runs without flaky infra failures >10%.

## Stable release gate (post-CI)
Required:
1. 10 consecutive green CI runs.
2. Human production teacher flow completed.
3. Automated evidence package:
   - `npm run release:gate:prod-flow -- --version=<version> --periodo-id=<periodoId> --manual=docs/release/manual/prod-flow.json`
4. Evidence committed under:
   - `docs/release/evidencias/<version>/`
