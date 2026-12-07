# Spec Delta

## Purpose

Defines the observable verification gates that decide whether the public branch and its private overlay are ready for cutover, so readiness can be reproduced and audited later.

## ADDED Requirements

### Requirement: Cutover readiness is a recorded matrix of gates
The release process SHALL record a verification matrix whose entries cover static checks, tests, production build, browser E2E, public token surface, history cleanliness, branch ancestry, and environment safety. A release SHALL be considered ready only when every entry passes; a failed entry MUST be listed with the command or check that produced it.

#### Scenario: All gates pass
- **WHEN** every recorded gate has a passing result for both branches
- **THEN** the release is marked ready for cutover and the matrix is retained as the verification record

#### Scenario: A gate fails
- **WHEN** any recorded gate fails on either branch
- **THEN** the release is marked not ready and the failing gate is identified before any publication step

### Requirement: Public tree and history are scanned for provider-specific tokens
Before publication, the public branch SHALL be scanned for provider-specific tokens in both the checked-out tree and every commit reachable from its tip, including commit messages. A single match MUST block publication.

#### Scenario: Clean public history
- **WHEN** no reachable tree or commit message contains a provider-specific token
- **THEN** the token-surface gate passes and publication is allowed to proceed

#### Scenario: Token found in history
- **WHEN** a provider-specific token appears in any reachable tree or commit message
- **THEN** the token-surface gate fails and publication is blocked until the history is rewritten or sanitized

### Requirement: Branch ancestry and private diff are bounded
The private overlay SHALL contain the public tip as an ancestor, and the path diff from that tip to the private tip SHALL contain only documented private-surface paths.

#### Scenario: Expected alignment
- **WHEN** the public tip is an ancestor and every differing path is in the private-surface allowlist
- **THEN** the alignment gate passes

#### Scenario: Unexpected shared drift
- **WHEN** the public tip is missing from the private history or a differing path is not in the allowlist
- **THEN** the alignment gate fails and the offending paths are listed

### Requirement: Browser E2E runs against a deployed mock environment
The browser E2E gate SHALL execute against a deployed mock-mode environment and reset its deterministic seed before the suite, rather than relying on a local development server.

#### Scenario: Deployed E2E passes
- **WHEN** the Develop deployment runs in mock mode, the seed reset succeeds with a bare Bearer token, and the Playwright suite passes
- **THEN** the E2E gate passes

#### Scenario: Local development server hangs
- **WHEN** a local dev server fails to deliver static chunks to the browser runner
- **THEN** the gate remains blocked and the deployed workflow result is used as the authoritative outcome
