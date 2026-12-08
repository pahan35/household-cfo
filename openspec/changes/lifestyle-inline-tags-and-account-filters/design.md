# Design

## Context

See `proposal.md`. `lifestyle-category-trend-links` implemented category deep-linking and label resolution in `TagCategoryExplorer` and is archived separately. This change holds the deferred exploration so the completed work can be archived.

## Goals / Non-Goals

**Goals:**
- Document how `MultiTagEditorPopover` could be reused on each `Matching Transactions` row, where `knownTags` come from, and how optimistic tag updates would work.
- Document an account filter control for `TagCategoryExplorer` and a representation for Smart Group multi-ID / unified-category deep links.

**Non-Goals:**
- Implementing either feature in this change.
- Modifying shared shadcn primitives such as `MultiTagEditorPopover` itself.

## Decisions

1. Track the two follow-ups in a dedicated change rather than keeping the archived deep-linking change open.
2. Reuse existing helpers (`useLifestyleData`, `MultiTagEditorPopover`, `normalizeLifestyleTag`) instead of introducing new tag primitives.
3. Treat Smart Group deep-link representation as an open design question; do not assume comma-separated IDs are correct.

## Open Questions

- Should `Matching Transactions` expose a household-wide `knownTags` list and an optimistic updater through `useLifestyleData`?
- Should `TagCategoryExplorer` have an account filter strip mirroring `CategoryExpenseTraceSheet` / `RecentTransactionsCard`?
- How should Smart Groups (multiple child IDs) be encoded in a `/lifestyle?categoryId=...` deep link?
