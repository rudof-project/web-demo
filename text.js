// Helpers for the text that the page shows.

import { locale, t } from "./i18n.js";

// A number and a word, in the singular or the plural of the language of the
// page: count(2, "triple") is "2 triples". The words are the plural forms of
// count.<key> in locales/. With `grouped`, the number has the thousands
// separators of the language ("1,200 nodes").
export function count(n, key, { grouped = false } = {}) {
  return t(`count.${key}`, { count: n }).replace(String(n), grouped ? n.toLocaleString(locale()) : String(n));
}
