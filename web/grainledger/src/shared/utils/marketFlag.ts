export type MarketFlagKey =
  | "VN"
  | "EU"
  | "US"
  | "JP"
  | "KR"
  | "CN"
  | "GB"
  | "AU"
  | "SG"
  | "TH"
  | "PH"
  | "MY"
  | "ID"
  | "CA"
  | "DE"
  | "FR"
  | "NL"
  | "IT"
  | "CH"
  | "TW"
  | "HK"
  | "AE"
  | "SA"
  | "IN"
  | "NZ"
  | "KH"
  | "LA"
  | "GH"
  | "CI"
  | "ASEAN"
  | "GLOBAL";

const CODE_ALIAS_MAP: Record<string, MarketFlagKey> = {
  VN: "VN",
  VNM: "VN",
  EU: "EU",
  EUR: "EU",
  US: "US",
  USA: "US",
  JP: "JP",
  JPN: "JP",
  KR: "KR",
  KOR: "KR",
  CN: "CN",
  CHN: "CN",
  GB: "GB",
  UK: "GB",
  GBR: "GB",
  AU: "AU",
  AUS: "AU",
  SG: "SG",
  SGP: "SG",
  TH: "TH",
  THA: "TH",
  PH: "PH",
  PHL: "PH",
  MY: "MY",
  MYS: "MY",
  ID: "ID",
  IDN: "ID",
  CA: "CA",
  CAN: "CA",
  DE: "DE",
  DEU: "DE",
  FR: "FR",
  FRA: "FR",
  NL: "NL",
  NLD: "NL",
  IT: "IT",
  ITA: "IT",
  CH: "CH",
  CHE: "CH",
  TW: "TW",
  TWN: "TW",
  HK: "HK",
  HKG: "HK",
  AE: "AE",
  ARE: "AE",
  UAE: "AE",
  SA: "SA",
  SAU: "SA",
  IN: "IN",
  IND: "IN",
  NZ: "NZ",
  NZL: "NZ",
  KH: "KH",
  KHM: "KH",
  LA: "LA",
  LAO: "LA",
  GH: "GH",
  GHA: "GH",
  CI: "CI",
  CIV: "CI",
  ASEAN: "ASEAN",
  CODEX: "GLOBAL",
  INTL: "GLOBAL",
  GLOBAL: "GLOBAL",
  UN: "GLOBAL",
  FAO: "GLOBAL",
};

const NAME_KEYWORDS: ReadonlyArray<[MarketFlagKey, readonly string[]]> = [
  ["VN", ["vietnam", "viet nam"]],
  ["EU", ["european union", "europe", "chau au", "lien minh chau au"]],
  ["US", ["united states", "america", "hoa ky", "nuoc my", "my", "u.s."]],
  ["JP", ["japan", "nhat ban", "nhat"]],
  ["KR", ["south korea", "korea", "han quoc"]],
  ["CN", ["china", "trung quoc"]],
  ["GB", ["united kingdom", "britain", "england", "vuong quoc anh", "anh"]],
  ["AU", ["australia", "nuoc uc", "uc"]],
  ["SG", ["singapore"]],
  ["TH", ["thailand", "thai lan"]],
  ["PH", ["philippines"]],
  ["MY", ["malaysia"]],
  ["ID", ["indonesia"]],
  ["CA", ["canada"]],
  ["DE", ["germany", "nuoc duc", "duc"]],
  ["FR", ["france", "nuoc phap", "phap"]],
  ["NL", ["netherlands", "holland", "ha lan"]],
  ["IT", ["italy", "italia", "nuoc y"]],
  ["CH", ["switzerland", "thuy si"]],
  ["TW", ["taiwan", "dai loan"]],
  ["HK", ["hong kong"]],
  ["AE", ["united arab emirates", "uae", "emirates", "tieu vuong quoc"]],
  ["SA", ["saudi arabia", "a rap xe ut"]],
  ["IN", ["india", "an do"]],
  ["NZ", ["new zealand"]],
  ["KH", ["cambodia", "campuchia"]],
  ["LA", ["laos", "nuoc lao", "lao"]],
  ["GH", ["ghana"]],
  ["CI", ["ivory coast", "cote d'ivoire", "cote divoire", "bo bien nga"]],
  ["ASEAN", ["asean", "dong nam a"]],
  ["GLOBAL", ["codex", "global", "international", "quoc te"]],
];

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function resolveMarketFlagKey(
  code?: string | null,
  name?: string | null,
): MarketFlagKey {
  if (code) {
    const normalizedCode = code.trim().toUpperCase();
    if (normalizedCode in CODE_ALIAS_MAP) {
      return CODE_ALIAS_MAP[normalizedCode];
    }
    const tokens = normalizedCode.split(/[^A-Z0-9]+/).filter(Boolean);
    for (const token of tokens) {
      if (token in CODE_ALIAS_MAP) {
        return CODE_ALIAS_MAP[token];
      }
    }
  }

  if (name) {
    const normalizedName = normalizeForMatch(name);
    if (normalizedName) {
      const words = normalizedName.split(/[^a-z0-9.]+/).filter(Boolean);
      for (const [key, keywords] of NAME_KEYWORDS) {
        for (const keyword of keywords) {
          if (keyword.includes(" ")) {
            if (normalizedName.includes(keyword)) return key;
          } else if (words.includes(keyword)) {
            return key;
          }
        }
      }
    }
  }

  return "GLOBAL";
}
