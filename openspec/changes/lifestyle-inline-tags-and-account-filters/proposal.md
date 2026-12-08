# Proposal

## Why

Phase 1 of `lifestyle-category-trend-links` delivered deep links from Budget Overview categories and human-readable trend filter labels. Two follow-ups remain open for the Lifestyle Tag & Category Explorer: inline tag editing in `Matching Transactions`, and account filtering together with Smart Group deep-link representation. Tracking them separately lets the completed deep-linking work be archived without leaving unfinished tasks behind.

## What Changes

- Explore and design inline multi-tag editing (`MultiTagEditorPopover`) inside `Matching Transactions` on `/dashboard/family-budget/lifestyle`, including a `knownTags` source and optimistic updates.
- Explore and design account filtering in `TagCategoryExplorer`, including how Smart Group multi-ID / unified-category deep links should be represented.
- Record designs and open questions before any implementation; implementation is out of scope for this change.

## Capabilities

### New Capabilities

<!-- None yet — requirements will be added once the designs are agreed. -->

### Modified Capabilities

- `tag-and-category-statistics`: future additions once the inline tag editing and account filtering designs are confirmed.

## Impact

- `src/app/(main)/dashboard/family-budget/lifestyle/tag-category-explorer.tsx`
- `src/app/(main)/dashboard/family-budget/lifestyle/use-lifestyle-data.tsx`
- `src/app/(main)/dashboard/family-budget/_components/multi-tag-editor-popover.tsx` (reuse only, no primitive changes)
