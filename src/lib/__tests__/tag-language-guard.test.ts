import { describe, expect, it } from "vitest";

import {
  ACCOUNTING_EXEMPTION_TAGS,
  findNonEnglishTags,
  POLISH_TAG_SUGGESTIONS,
  validateTagLanguage,
} from "../tag-language-guard";

describe("tag-language-guard", () => {
  it("exempts Polish accounting tags regardless of casing or leading hashes", () => {
    for (const tag of ["zus", "#vat-7", "PIT-36", "##ppe", "kantor", "ryczalt"]) {
      const result = validateTagLanguage(tag);
      expect(result.valid).toBe(true);
      expect(result.isAccountingExempt).toBe(true);
    }
    expect(ACCOUNTING_EXEMPTION_TAGS.has("zus")).toBe(true);
    expect(ACCOUNTING_EXEMPTION_TAGS.has("vat-7")).toBe(true);
  });

  it("rejects Polish diacritics and provides English or ASCII suggestions", () => {
    const podroz = validateTagLanguage("#podróż");
    expect(podroz).toEqual({
      normalized: "podróż",
      valid: false,
      reason: "diacritics",
      suggestion: "travel",
      isAccountingExempt: false,
    });

    const wlochy = validateTagLanguage("Włochy");
    expect(wlochy).toEqual({
      normalized: "włochy",
      valid: false,
      reason: "diacritics",
      suggestion: "italy",
      isAccountingExempt: false,
    });

    const composite = validateTagLanguage("noclegi-góry");
    expect(composite).toEqual({
      normalized: "noclegi-góry",
      valid: false,
      reason: "diacritics",
      suggestion: "noclegi-gory",
      isAccountingExempt: false,
    });

    const ryczaltWithDiacritic = validateTagLanguage("ryczałt");
    expect(ryczaltWithDiacritic).toEqual({
      normalized: "ryczałt",
      valid: false,
      reason: "diacritics",
      suggestion: "ryczalt",
      isAccountingExempt: false,
    });
  });

  it("flags known ASCII Polish words with English dictionary suggestions", () => {
    expect(validateTagLanguage("malediwy")).toEqual({
      normalized: "malediwy",
      valid: false,
      reason: "polish_word",
      suggestion: "maldives",
      isAccountingExempt: false,
    });

    expect(validateTagLanguage("#Wakacje")).toEqual({
      normalized: "wakacje",
      valid: false,
      reason: "polish_word",
      suggestion: "vacation",
      isAccountingExempt: false,
    });

    expect(validateTagLanguage("nocleg").suggestion).toBe("lodging");
    expect(validateTagLanguage("bilety").suggestion).toBe("tickets");
    expect(POLISH_TAG_SUGGESTIONS.malediwy).toBe("maldives");
  });

  it("allows English tags, blank tags, and unknown ASCII proper nouns", () => {
    for (const tag of ["maldives", "#austria", "coldplay", "end-travel", "hotel", "sport", ""]) {
      const result = validateTagLanguage(tag);
      expect(result.valid).toBe(true);
      expect(result.isAccountingExempt).toBe(false);
    }
  });

  it("finds and aggregates non-English tags sorted by count descending", () => {
    const candidates = findNonEnglishTags([
      "#malediwy",
      "maldives",
      "malediwy",
      "#zus",
      "#wakacje",
      "#podróż",
      "#malediwy",
      "#wakacje",
      "vat-7",
    ]);

    expect(candidates).toEqual([
      { tag: "malediwy", count: 3, reason: "polish_word", suggestion: "maldives" },
      { tag: "wakacje", count: 2, reason: "polish_word", suggestion: "vacation" },
      { tag: "podróż", count: 1, reason: "diacritics", suggestion: "travel" },
    ]);

    const aggregatedObjects = findNonEnglishTags([
      { tag: "#nocleg", count: 5 },
      { tag: "austria", count: 10 },
      { tag: "malediwy", count: 12 },
    ]);
    expect(aggregatedObjects).toEqual([
      { tag: "malediwy", count: 12, reason: "polish_word", suggestion: "maldives" },
      { tag: "nocleg", count: 5, reason: "polish_word", suggestion: "lodging" },
    ]);
  });
});
