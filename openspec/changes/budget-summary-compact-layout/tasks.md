# Tasks

## 1. Layout Optimization

- [ ] 1.1 Update the category list container and `SortableBudgetRow` in `src/app/(main)/dashboard/family-budget/_components/budget-summary-card.tsx` to use a compact responsive layout on `lg+` viewports, and verify Smart Group expansion and badges do not overflow or clip.
- [ ] 1.2 Ensure `@dnd-kit/react` drag-and-drop reordering works smoothly with the new layout (removing `RestrictToVerticalAxis` if multi-column, or supporting a clean reorder flow) and verify order persistence.
- [ ] 1.3 Run `npm run verify` and `npm test` to confirm type safety, formatting, and unit tests pass.
