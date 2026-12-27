// Text helpers for apps used in Hebrew, Arabic, Russian and English.
// No dependencies. Copy this file into a project and adapt it.

const ARABIC_ZERO = 0x0660, PERSIAN_ZERO = 0x06f0;

/** ٠٥٠ and ۰۵۰ become 050. */
export const latinDigits = (s) =>
  s.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => {
    const c = d.codePointAt(0);
    return String(c - (c >= PERSIAN_ZERO ? PERSIAN_ZERO : ARABIC_ZERO));
  });

/**
 * Reads an amount as typed and returns whole minor units (agorot, cents), or null.
 * "10,5" is 1050 and "1,234" is 123400. "1.234" returns null: it could mean either, so ask.
 */
export function parseAmount(input, { max = 1_000_000_000 } = {}) {
  let s = latinDigits(String(input)).replace(/[\s\u00a0\u202f\u200e\u200f\u2066-\u2069₪$€]/g, "").replaceAll("٬", ",").replaceAll("٫", ".");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const dot = s.lastIndexOf("."), comma = s.lastIndexOf(",");
  const grouped = (whole, sep) => new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(whole) || /^\d+$/.test(whole);
  let whole = s, part = "";
  if (dot >= 0 && comma >= 0) {
    // Both are present: the last one is the decimal sign.
    const at = Math.max(dot, comma), thousands = dot > comma ? "," : ".";
    whole = s.slice(0, at); part = s.slice(at + 1);
    if (!grouped(whole, thousands)) return null;
    whole = whole.replaceAll(thousands, "");
  } else if (comma >= 0) {
    if (/^\d{1,3}(,\d{3})+$/.test(s)) whole = s.replaceAll(",", "");
    else { whole = s.slice(0, comma); part = s.slice(comma + 1); }
  } else if (dot >= 0) { whole = s.slice(0, dot); part = s.slice(dot + 1); }
  if (!/^\d+$/.test(whole) || !/^\d{0,2}$/.test(part)) return null;
  const minor = Number(whole) * 100 + Number(part.padEnd(2, "0"));
  return Number.isSafeInteger(minor) && minor <= max * 100 ? minor : null;
}

const HEBREW_FINALS = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };

/** A key for search and duplicate checks: احمد finds أحمد, and ٠٥٠ finds 050. Never show it to people. */
export const searchKey = (s) =>
  latinDigits(String(s))
    .normalize("NFKD")
    .replace(/\p{M}/gu, "") // vowel marks, hamza above and below, accents
    .replace(/[\u0640\u200b-\u200f\u2066-\u2069]/g, "") // tatweel and invisible direction marks
    .replaceAll("ى", "ي")
    .replaceAll("ة", "ه")
    .replace(/[ךםןףץ]/g, (c) => HEBREW_FINALS[c])
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Keeps an email, phone number or Latin name from turning the Arabic or Hebrew line around it. */
export const isolate = (s) => `\u2068${s}\u2069`;

/** Digits for a wa.me link, or null. Handles 050…, 50…, +972 (0)50… and Arabic digits. */
export function whatsappNumber(input, { country = "972", nationalLength = 9 } = {}) {
  let d = latinDigits(String(input)).trim();
  const international = /^[\u200e\u200f\u2066-\u2069]*(\+|00)/.test(d);
  d = d.replace(/\D/g, "");
  if (international) {
    d = d.replace(/^00/, "");
    if (!d.startsWith(country)) return d.length >= 8 && d.length <= 15 ? d : null;
  }
  if (d.startsWith(country) && d.length >= country.length + nationalLength) d = d.slice(country.length);
  d = d.replace(/^0/, "");
  return d.length === nationalLength ? country + d : null;
}
