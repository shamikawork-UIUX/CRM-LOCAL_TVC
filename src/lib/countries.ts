/** Common destinations → ISO 3166-1 alpha-2, so new countries get their real code. */
const ISO2: Record<string, string> = {
  afghanistan: "AF", argentina: "AR", armenia: "AM", australia: "AU", austria: "AT", azerbaijan: "AZ", bahrain: "BH", bangladesh: "BD",
  belgium: "BE", bhutan: "BT", brazil: "BR", bulgaria: "BG", cambodia: "KH", canada: "CA", chile: "CL", china: "CN", colombia: "CO",
  croatia: "HR", cyprus: "CY", czechia: "CZ", "czech republic": "CZ", denmark: "DK", dubai: "AE", egypt: "EG", estonia: "EE", finland: "FI",
  france: "FR", georgia: "GE", germany: "DE", greece: "GR", "hong kong": "HK", hungary: "HU", iceland: "IS", india: "IN", indonesia: "ID",
  iran: "IR", iraq: "IQ", ireland: "IE", israel: "IL", italy: "IT", japan: "JP", jordan: "JO", kazakhstan: "KZ", kenya: "KE", kuwait: "KW",
  laos: "LA", latvia: "LV", lebanon: "LB", lithuania: "LT", luxembourg: "LU", malaysia: "MY", maldives: "MV", malta: "MT", mauritius: "MU",
  mexico: "MX", morocco: "MA", myanmar: "MM", nepal: "NP", netherlands: "NL", "new zealand": "NZ", nigeria: "NG", norway: "NO", oman: "OM",
  pakistan: "PK", philippines: "PH", poland: "PL", portugal: "PT", qatar: "QA", romania: "RO", russia: "RU", "saudi arabia": "SA",
  schengen: "EU", "schengen area": "EU", serbia: "RS", seychelles: "SC", singapore: "SG", slovakia: "SK", slovenia: "SI", "south africa": "ZA",
  "south korea": "KR", korea: "KR", spain: "ES", "sri lanka": "LK", sweden: "SE", switzerland: "CH", taiwan: "TW", tanzania: "TZ",
  thailand: "TH", turkey: "TR", "türkiye": "TR", uae: "AE", "united arab emirates": "AE", uk: "GB", "united kingdom": "GB", "great britain": "GB",
  ukraine: "UA", usa: "US", "united states": "US", "united states of america": "US", uzbekistan: "UZ", vietnam: "VN", "viet nam": "VN",
};

const clean = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** The ISO code for a known country name, or null. */
export const isoCode = (name: string) => ISO2[clean(name)] ?? null;

/**
 * A 2-letter code for a new country that doesn't clash with codes already in use:
 * the real ISO code when known, otherwise letters taken from the name.
 */
export function suggestCode(name: string, taken: string[] = []) {
  const used = new Set(taken.map((c) => c.toUpperCase()));
  const known = isoCode(name);
  if (known && !used.has(known)) return known;
  const letters = clean(name).replace(/[^a-z]/g, "").toUpperCase();
  if (!letters) return "";
  for (let i = 1; i < letters.length; i++) {
    const c = letters[0] + letters[i];
    if (!used.has(c)) return c;
  }
  return known ?? letters.slice(0, 2);
}
