export const ACCOUNTING_EXEMPTION_TAGS: ReadonlySet<string> = new Set([
  "zus",
  "vat",
  "vat-7",
  "pit",
  "pit-5",
  "pit-28",
  "pit-36",
  "cit",
  "ppe",
  "jdg",
  "nfz",
  "pcc",
  "kpir",
  "ryczalt",
  "us",
  "kantor",
]);

export const POLISH_TAG_SUGGESTIONS: Readonly<Record<string, string>> = {
  // Destinations
  malediwy: "maldives",
  wlochy: "italy",
  hiszpania: "spain",
  grecja: "greece",
  chorwacja: "croatia",
  niemcy: "germany",
  francja: "france",
  turcja: "turkey",
  egipt: "egypt",
  szwajcaria: "switzerland",
  norwegia: "norway",
  szwecja: "sweden",
  portugalia: "portugal",
  czechy: "czechia",
  slowacja: "slovakia",
  wegry: "hungary",
  tajlandia: "thailand",
  japonia: "japan",
  wieden: "vienna",
  rzym: "rome",
  paryz: "paris",
  londyn: "london",
  wenecja: "venice",
  mazury: "masuria",
  tatry: "tatras",
  gory: "mountains",
  morze: "sea",

  // Travel & lifestyle
  wakacje: "vacation",
  urlop: "vacation",
  podroz: "travel",
  podroze: "travel",
  wycieczka: "trip",
  wyjazd: "trip",
  nocleg: "lodging",
  noclegi: "lodging",
  lot: "flight",
  loty: "flights",
  samolot: "flight",
  pociag: "train",
  bilet: "ticket",
  bilety: "tickets",
  jedzenie: "food",
  restauracja: "restaurant",
  zdrowie: "health",
  lekarz: "doctor",
  apteka: "pharmacy",
  nauka: "learning",
  edukacja: "education",
  prezenty: "gifts",
  prezent: "gift",
  zakupy: "shopping",
  ubrania: "clothes",
  dom: "home",
  mieszkanie: "apartment",
  czynsz: "rent",
  rachunki: "bills",
  samochod: "car",
  paliwo: "fuel",
  koncert: "concert",
  koncerty: "concerts",
  kino: "cinema",
  rozrywka: "entertainment",
};

const POLISH_DIACRITIC_REGEX = /[ąćęłńóśźż]/i;

const POLISH_DIACRITIC_MAP: Readonly<Record<string, string>> = {
  ą: "a",
  ć: "c",
  ę: "e",
  ł: "l",
  ń: "n",
  ó: "o",
  ś: "s",
  ź: "z",
  ż: "z",
};

export function normalizeBareTag(rawTag: string): string {
  return rawTag.trim().replace(/^#+/, "").toLowerCase();
}

export function stripPolishDiacritics(value: string): string {
  return value.replace(/[ąćęłńóśźż]/gi, (ch) => POLISH_DIACRITIC_MAP[ch.toLowerCase()] ?? ch);
}

export interface TagLanguageValidationResult {
  normalized: string;
  valid: boolean;
  reason?: "diacritics" | "polish_word";
  suggestion?: string;
  isAccountingExempt: boolean;
}

export function validateTagLanguage(rawTag: string): TagLanguageValidationResult {
  const normalized = normalizeBareTag(rawTag);
  if (!normalized) {
    return { normalized: "", valid: true, isAccountingExempt: false };
  }

  if (ACCOUNTING_EXEMPTION_TAGS.has(normalized)) {
    return { normalized, valid: true, isAccountingExempt: true };
  }

  if (POLISH_DIACRITIC_REGEX.test(normalized)) {
    const ascii = stripPolishDiacritics(normalized);
    if (ACCOUNTING_EXEMPTION_TAGS.has(ascii)) {
      return {
        normalized,
        valid: false,
        reason: "diacritics",
        suggestion: ascii,
        isAccountingExempt: false,
      };
    }

    const mapped = Object.hasOwn(POLISH_TAG_SUGGESTIONS, ascii) ? POLISH_TAG_SUGGESTIONS[ascii] : undefined;
    const suggestion = mapped ?? (ascii !== normalized ? ascii : undefined);
    return {
      normalized,
      valid: false,
      reason: "diacritics",
      suggestion,
      isAccountingExempt: false,
    };
  }

  if (Object.hasOwn(POLISH_TAG_SUGGESTIONS, normalized)) {
    return {
      normalized,
      valid: false,
      reason: "polish_word",
      suggestion: POLISH_TAG_SUGGESTIONS[normalized],
      isAccountingExempt: false,
    };
  }

  return { normalized, valid: true, isAccountingExempt: false };
}

export interface NonEnglishTagCandidate {
  tag: string;
  count: number;
  reason: "diacritics" | "polish_word";
  suggestion?: string;
}

export function findNonEnglishTags(
  tags: Iterable<string> | Array<{ tag: string; count?: number }>,
): NonEnglishTagCandidate[] {
  const counts = new Map<string, number>();

  for (const entry of tags) {
    const raw = typeof entry === "string" ? entry : entry.tag;
    const delta = typeof entry === "string" ? 1 : (entry.count ?? 1);
    const bare = normalizeBareTag(raw);
    if (!bare) continue;
    counts.set(bare, (counts.get(bare) ?? 0) + delta);
  }

  const candidates: NonEnglishTagCandidate[] = [];
  for (const [tag, count] of counts.entries()) {
    const validation = validateTagLanguage(tag);
    if (!validation.valid && validation.reason) {
      candidates.push({
        tag,
        count,
        reason: validation.reason,
        ...(validation.suggestion ? { suggestion: validation.suggestion } : {}),
      });
    }
  }

  return candidates.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
