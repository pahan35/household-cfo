import { describe, expect, it } from "vitest";

import {
  buildLedgerLink,
  mergeCategoryAndHouseholdTags,
  parseLedgerCategoryIds,
  resolveCategoryIdsForTrace,
} from "../category-expense-trace-helpers";
import type { ExternalProviderTransaction } from "../external-provider-data";

describe("buildLedgerLink", () => {
  it("includes every resolved category id and the optional account", () => {
    const ids = resolveCategoryIdsForTrace({
      id: "group",
      name: "Transport & Taxi",
      isSmartGroup: true,
      children: [{ id: "c1" }, { id: "c2" }],
    } as never);
    expect(buildLedgerLink(ids)).toBe("/dashboard/family-budget?categoryId=group,c1,c2");
    expect(buildLedgerLink(ids, "acc 1")).toBe("/dashboard/family-budget?categoryId=group,c1,c2&accountId=acc%201");
  });

  it("falls back to the plain ledger without categories", () => {
    expect(buildLedgerLink([])).toBe("/dashboard/family-budget");
  });
});

describe("parseLedgerCategoryIds", () => {
  it("splits, trims and de-duplicates", () => {
    expect(parseLedgerCategoryIds("a, b,,a")).toEqual(["a", "b"]);
    expect(parseLedgerCategoryIds(null)).toEqual([]);
  });
});

describe("mergeCategoryAndHouseholdTags", () => {
  const active: ExternalProviderTransaction[] = [
    { id: "a1", tags: ["#travel", "groceries"] },
    { id: "a2", tags: ["#TRAVEL", "#coffee"] },
  ];
  const baseline: ExternalProviderTransaction[] = [{ id: "b1", tags: ["#previous", "#coffee"] }];
  const allTime: ExternalProviderTransaction[] = [{ id: "c1", tags: ["#old", "#travel"] }];

  it("prioritizes category-local tags ahead of household tags and de-duplicates them", () => {
    expect(
      mergeCategoryAndHouseholdTags([active, baseline, allTime], ["#travel", "#groceries", "#household", "#COFFEE"]),
    ).toEqual(["#travel", "#groceries", "#coffee", "#previous", "#old", "#household"]);
  });

  it("normalizes leading hashes, surrounding whitespace and casing", () => {
    expect(
      mergeCategoryAndHouseholdTags(
        [[{ id: "a1", tags: ["##Travel ", "coffee"] }]],
        ["  #travel", "#COFFEE", "#", "   "],
      ),
    ).toEqual(["#travel", "#coffee"]);
  });

  it("handles missing lists and empty household tags", () => {
    expect(mergeCategoryAndHouseholdTags([], [])).toEqual([]);
    expect(mergeCategoryAndHouseholdTags([null, undefined], ["#solo"])).toEqual(["#solo"]);
    expect(mergeCategoryAndHouseholdTags([[{ id: "a1" }]])).toEqual([]);
  });
});
