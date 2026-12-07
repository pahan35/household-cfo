# Spec Delta

## MODIFIED Requirements

### Requirement: Automated pre-test deterministic mock database reset
The E2E test workflow SHALL support resetting the target Develop environment to the deterministic seed snapshot before test execution by issuing an authenticated `POST /api/v1/external-provider/mock/reset` HTTP request. The Bearer credential SHALL be the bare token from `MOBILE_API_TOKENS`: when the secret is stored as `label:token`, the label prefix MUST be removed before the header is sent.

#### Scenario: Successful pre-test state reset
- **WHEN** the workflow executes the pre-test reset step against a Develop instance running in `EXTERNAL_API_ADAPTER="mock"` mode
- **THEN** the server returns `200 OK` with the deterministic seed snapshot, restoring account balances, categories, and transactions to their baseline state

#### Scenario: Labeled token secret
- **WHEN** `MOBILE_API_TOKENS` is configured as `phone:test-token` and the reset step runs
- **THEN** the reset request sends `Authorization: Bearer test-token` and receives `200 OK`

#### Scenario: Bare token secret
- **WHEN** `MOBILE_API_TOKENS` is configured as a bare token without a label prefix and the reset step runs
- **THEN** the reset request sends the unchanged token as the Bearer credential and receives `200 OK`

#### Scenario: Reset failure halts test workflow
- **WHEN** the reset endpoint fails or returns a non-200 status code
- **THEN** the workflow terminates immediately and does not proceed to test execution
