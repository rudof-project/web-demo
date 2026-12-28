// The localization of the pages (index.html and help.html).
//
// The messages of each language are in locales/<code>.json (for example,
// locales/es.json). To add a language, add its file: the language menu of
// the header shows it. English (en.json) is the default, and the page uses
// English for a message that a language does not have.
//
// The files have nested objects. A key is the path of a message, with dots:
// "header.language" is the "language" message of the "header" object.
//
// - Placeholders: "{name}". t("key", { name: "…" }) puts the values.
// - Plurals: an object with the plural forms of the language (zero, one,
//   two, few, many, other: Intl.PluralRules), and the value in "{count}".
//
// The HTML of the pages is in English. Its texts have these attributes:
//
// - data-i18n="key": the text of the element. The elements of a sentence
//   (links, code) have data-slot="name", and the message puts them with
//   "{name}". Thus each language can change the order of the words.
// - data-i18n-attr="title:key;aria-label:key": the attributes.
//
// The page reloads when the language changes, so the texts that the scripts
// make are in the new language too.

import { storageOrNone } from "./storage.js";

export const DEFAULT_LOCALE = "en";
export const LOCALE_KEY = "rudof-demo-locale";

const PLURAL_FORMS = ["zero", "one", "two", "few", "many", "other"];

// The nested objects of a file → { "a.b": message }
function flatten(object, prefix = "", into = {}) {
  for (const [key, value] of Object.entries(object)) {
    if (typeof value === "string") into[`${prefix}${key}`] = value;
    else flatten(value, `${prefix}${key}.`, into);
  }
  return into;
}

const FILES = import.meta.glob("./locales/*.json", { eager: true, import: "default" });

// The messages of each locale: { en: { "header.language": "Language", … } }
export const MESSAGES = Object.fromEntries(Object.entries(FILES).map(([path, messages]) => [path.match(/([\w-]+)\.json$/)[1], flatten(messages)]));

// The locales of the page: English first, then the others by their code
export const LOCALES = Object.keys(MESSAGES).sort((a, b) => (a === DEFAULT_LOCALE ? -1 : b === DEFAULT_LOCALE ? 1 : a.localeCompare(b)));

// The name of a language in that language (an autonym), such as "Español"
export function autonym(code) {
  return MESSAGES[code]?.["meta.name"] ?? code;
}

// The first locale of the page in a list of languages (such as
// navigator.languages): the same tag, or the same language ("es-MX" → "es")
export function negotiate(wanted = []) {
  for (const tag of wanted ?? []) {
    const lower = String(tag).toLowerCase();
    if (LOCALES.includes(lower)) return lower;
    const language = lower.split("-")[0];
    if (LOCALES.includes(language)) return language;
  }
  return DEFAULT_LOCALE;
}

// The locale kept in the browser, or undefined
export function storedLocale(storage) {
  try {
    const code = storage?.getItem(LOCALE_KEY);
    return LOCALES.includes(code) ? code : undefined;
  } catch {
    return undefined;
  }
}

function browserLanguages() {
  if (typeof navigator === "undefined") return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

let current = storedLocale(storageOrNone()) ?? negotiate(browserLanguages());

// The locale of the page
export function locale() {
  return current;
}

function lookup(code, key, params) {
  const messages = MESSAGES[code] ?? {};
  if (typeof messages[key] === "string") return messages[key];
  if (typeof params.count !== "number") return undefined;
  const form = new Intl.PluralRules(code).select(params.count);
  return messages[`${key}.${form}`] ?? messages[`${key}.other`];
}

// The message of a key in the locale of the page, with the values of its
// placeholders. A placeholder without a value stays as it is.
export function t(key, params = {}) {
  const message = lookup(current, key, params) ?? lookup(DEFAULT_LOCALE, key, params);
  if (message === undefined) return key;
  return message.replace(/\{(\w+)\}/g, (all, name) => (name in params ? String(params[name]) : all));
}

// A message with elements in it: the texts and the elements of `slots`, in
// the order of the language. For example, tParts("key", { shape: code }) for
// "Nodes of {shape}" is ["Nodes of ", code].
export function tParts(key, slots = {}, params = {}) {
  return t(key, params)
    .split(/\{(\w+)\}/)
    .map((part, i) => (i % 2 === 0 ? part : (slots[part] ?? `{${part}}`)))
    .filter((part) => part !== "");
}

// The text of a message with slots: text and the elements of the slots
function fill(element, message) {
  const slots = new Map([...element.children].filter((c) => c.dataset.slot).map((c) => [c.dataset.slot, c]));
  if (slots.size === 0) {
    element.textContent = message;
    return;
  }
  const doc = element.ownerDocument;
  const parts = message.split(/\{(\w+)\}/);
  const nodes = parts.map((part, i) => (i % 2 === 0 ? doc.createTextNode(part) : (slots.get(part) ?? doc.createTextNode(`{${part}}`))));
  element.replaceChildren(...nodes.filter((n) => n.nodeType !== 3 || n.data !== ""));
}

// Writes the texts of a page in the locale of the page
export function translatePage(doc = document) {
  const root = doc.documentElement;
  root.lang = current;
  root.dir = textDirection(current);
  for (const element of doc.querySelectorAll("[data-i18n]")) fill(element, t(element.dataset.i18n));
  for (const element of doc.querySelectorAll("[data-i18n-attr]")) {
    for (const pair of element.dataset.i18nAttr.split(";")) {
      const [name, key] = pair.split(":").map((s) => s.trim());
      if (name && key) element.setAttribute(name, t(key));
    }
  }
}

function textDirection(code) {
  try {
    const info = new Intl.Locale(code);
    return (info.getTextInfo?.() ?? info.textInfo)?.direction ?? "ltr";
  } catch {
    return "ltr";
  }
}

const beforeReload = [];

// Runs before the page reloads in another language (for example, to keep
// the inputs in the URL)
export function onLocaleReload(callback) {
  beforeReload.push(callback);
}

// Changes the locale of the page, keeps it in the browser and reloads the
// page (without reload, only for the tests)
export function setLocale(code, { reload = true, storage = storageOrNone() } = {}) {
  if (!LOCALES.includes(code)) return;
  current = code;
  try {
    storage?.setItem(LOCALE_KEY, code);
  } catch {
    // not kept
  }
  if (!reload) return;
  for (const callback of beforeReload) {
    try {
      callback();
    } catch (e) {
      console.warn(e);
    }
  }
  location.reload();
}

// The language menu of the header: <details class="language-menu">. Its
// summary has the icon of languages. The menu has the name of each language
// in that language (no flags: a language is not a country).
export function setupLanguageMenu(doc = document, options = {}) {
  const menu = doc.querySelector(".language-menu");
  if (!menu) return;
  const summary = menu.querySelector("summary");
  summary.setAttribute("aria-label", t("header.language"));
  summary.title = t("header.language");
  const panel = menu.querySelector(".menu-panel");
  panel.setAttribute("role", "radiogroup");
  panel.setAttribute("aria-label", t("header.language"));
  panel.replaceChildren(
    ...LOCALES.map((code) => {
      const radio = Object.assign(doc.createElement("input"), { type: "radio", name: "locale", value: code, checked: code === current });
      radio.addEventListener("change", () => {
        if (radio.checked && code !== current) setLocale(code, options);
      });
      const label = Object.assign(doc.createElement("label"), { lang: code });
      label.append(radio, ` ${autonym(code)}`);
      return label;
    }),
  );
}
