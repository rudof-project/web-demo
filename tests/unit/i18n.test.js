// The localization of the page (i18n.js and locales/)

import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_KEY,
  MESSAGES,
  autonym,
  locale,
  negotiate,
  setLocale,
  storedLocale,
  t,
  translatePage,
  setupLanguageMenu,
} from "../../i18n.js";

afterEach(() => setLocale(DEFAULT_LOCALE, { reload: false }));

// The languages written without spaces between words
const NO_SPACES = ["ja", "zh"];

// The placeholders of a message: {name}
const placeholders = (message) => [...message.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();

describe("the locales", () => {
  it("are English, Spanish, Japanese and Chinese, English first", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    expect(LOCALES[0]).toBe("en");
    expect(LOCALES).toEqual(expect.arrayContaining(["es", "ja", "zh"]));
  });

  it("have each the name of their language, in that language", () => {
    expect(autonym("en")).toBe("English");
    expect(autonym("es")).toBe("Español");
    expect(autonym("ja")).toBe("日本語");
    expect(autonym("zh")).toBe("中文");
  });

  it("choose Chinese for all the Chinese tags of the browser", () => {
    expect(negotiate(["zh-CN"])).toBe("zh");
    expect(negotiate(["zh-Hans-CN"])).toBe("zh");
    expect(negotiate(["ja-JP"])).toBe("ja");
  });

  it.each(LOCALES.filter((l) => l !== DEFAULT_LOCALE))("%s has every message of English, and no other", (code) => {
    const english = Object.keys(MESSAGES.en).map((k) => k.replace(/\.(zero|one|two|few|many|other)$/, ""));
    const other = Object.keys(MESSAGES[code]).map((k) => k.replace(/\.(zero|one|two|few|many|other)$/, ""));
    expect([...new Set(other)].sort()).toEqual([...new Set(english)].sort());
  });

  it.each(LOCALES.filter((l) => l !== DEFAULT_LOCALE))("%s has the placeholders of English in each message", (code) => {
    for (const [key, message] of Object.entries(MESSAGES[code])) {
      const base = key.replace(/\.(zero|one|two|few|many|other)$/, "");
      const english = MESSAGES.en[key] ?? MESSAGES.en[`${base}.other`];
      expect(placeholders(message), key).toEqual(placeholders(english));
    }
  });

  it.each(LOCALES)("%s has no empty message", (code) => {
    for (const [key, message] of Object.entries(MESSAGES[code])) expect(message.trim(), key).not.toBe("");
  });

  // Japanese and Chinese have no spaces between words: count the characters
  it.each(NO_SPACES)("%s has short messages: at most 80 characters in each sentence", (code) => {
    for (const [key, message] of Object.entries(MESSAGES[code])) {
      for (const sentence of message.split(/[。！？]/)) expect(sentence.replace(/\{\w+\}/g, "X").length, `${key}: ${sentence}`).toBeLessThanOrEqual(80);
    }
  });

  it("have short messages: at most 25 words in each sentence", () => {
    for (const code of LOCALES.filter((c) => !NO_SPACES.includes(c))) {
      for (const [key, message] of Object.entries(MESSAGES[code])) {
        for (const sentence of message.split(/[.:?!]\s/)) expect(sentence.split(/\s+/).length, `${code} ${key}: ${sentence}`).toBeLessThanOrEqual(25);
      }
    }
  });
});

describe("the choice of the locale", () => {
  it("is the first language of the browser that the page has", () => {
    expect(negotiate(["es-ES", "en"])).toBe("es");
    expect(negotiate(["fr", "es-MX", "en"])).toBe("es");
    expect(negotiate(["en-GB", "es"])).toBe("en");
  });

  it("is English when the page has none of the languages of the browser", () => {
    expect(negotiate(["fr", "de"])).toBe("en");
    expect(negotiate([])).toBe("en");
    expect(negotiate(undefined)).toBe("en");
  });

  it("is the locale kept in the browser, before the languages of the browser", () => {
    const storage = new Map([[LOCALE_KEY, "es"]]);
    const asStorage = { getItem: (k) => storage.get(k) ?? null };
    expect(storedLocale(asStorage)).toBe("es");
    expect(storedLocale({ getItem: () => "xx" })).toBeUndefined();
    expect(storedLocale({ getItem: () => { throw new Error("denied"); } })).toBeUndefined();
  });
});

describe("the messages", () => {
  it("are in the locale of the page, and in English when the locale has none", () => {
    expect(t("header.language")).toBe("Language");
    setLocale("es", { reload: false });
    expect(locale()).toBe("es");
    expect(t("header.language")).toBe("Idioma");
    MESSAGES.es["test.only-english"] = undefined;
    MESSAGES.en["test.only-english"] = "Only in English";
    expect(t("test.only-english")).toBe("Only in English");
    delete MESSAGES.en["test.only-english"];
    delete MESSAGES.es["test.only-english"];
  });

  it("are the key when no locale has the message", () => {
    expect(t("no.such.key")).toBe("no.such.key");
  });

  it("put the values of their placeholders", () => {
    MESSAGES.en["test.hello"] = "Hello, {name}! {name} has {n} new {missing}.";
    expect(t("test.hello", { name: "Ana", n: 3 })).toBe("Hello, Ana! Ana has 3 new {missing}.");
    delete MESSAGES.en["test.hello"];
  });

  it("have the plural forms of the language", () => {
    MESSAGES.en["test.files.one"] = "{count} file";
    MESSAGES.en["test.files.other"] = "{count} files";
    expect(t("test.files", { count: 1 })).toBe("1 file");
    expect(t("test.files", { count: 0 })).toBe("0 files");
    expect(t("test.files", { count: 7 })).toBe("7 files");
    delete MESSAGES.en["test.files.one"];
    delete MESSAGES.en["test.files.other"];
  });
});

describe("the translation of a page", () => {
  const page = (body) => new JSDOM(`<!doctype html><html lang="en"><head><title data-i18n="test.title">Title</title></head><body>${body}</body></html>`).window.document;

  afterEach(() => {
    for (const code of ["en", "es"]) for (const key of Object.keys(MESSAGES[code])) if (key.startsWith("test.")) delete MESSAGES[code][key];
  });

  it("changes the texts and the attributes, and the language of <html>", () => {
    Object.assign(MESSAGES.es, { "test.title": "Título", "test.button": "Botón", "test.tip": "Una ayuda" });
    const doc = page(`<button data-i18n="test.button" data-i18n-attr="title:test.tip" title="A tip">Button</button>`);
    setLocale("es", { reload: false });
    translatePage(doc);
    expect(doc.documentElement.lang).toBe("es");
    expect(doc.title).toBe("Título");
    const button = doc.querySelector("button");
    expect(button.textContent).toBe("Botón");
    expect(button.title).toBe("Una ayuda");
  });

  it("keeps the elements of a sentence (its slots) and their order in the language", () => {
    Object.assign(MESSAGES.es, { "test.sentence": "Lee {link} con {code}.", "test.link": "la guía" });
    const doc = page(`<p data-i18n="test.sentence">Use <code data-slot="code">x</code> with <a data-slot="link" data-i18n="test.link" href="g.html">the guide</a>.</p>`);
    const link = doc.querySelector("a");
    setLocale("es", { reload: false });
    translatePage(doc);
    expect(doc.querySelector("p").innerHTML).toBe('Lee <a data-slot="link" data-i18n="test.link" href="g.html">la guía</a> con <code data-slot="code">x</code>.');
    expect(doc.querySelector("a")).toBe(link);
  });

  it("translates again from the English of the page", () => {
    Object.assign(MESSAGES.en, { "test.button": "Button" });
    Object.assign(MESSAGES.es, { "test.button": "Botón" });
    const doc = page(`<button data-i18n="test.button">Button</button>`);
    setLocale("es", { reload: false });
    translatePage(doc);
    setLocale("en", { reload: false });
    translatePage(doc);
    expect(doc.querySelector("button").textContent).toBe("Button");
  });
});

describe("the language menu", () => {
  it("has the name of each language in that language, and the current one checked", () => {
    const doc = new JSDOM(`<details class="menu language-menu"><summary></summary><div class="menu-panel"></div></details>`).window.document;
    setLocale("es", { reload: false });
    setupLanguageMenu(doc, { reload: false });
    const items = [...doc.querySelectorAll(".language-menu label")];
    expect(items.map((l) => l.textContent.trim())).toEqual(LOCALES.map(autonym));
    expect(items.map((l) => l.lang)).toEqual(LOCALES);
    expect(doc.querySelector('input[value="es"]').checked).toBe(true);
    expect(doc.querySelector("summary").getAttribute("aria-label")).toBe("Idioma");
  });

  it("changes the locale and keeps it", () => {
    const doc = new JSDOM(`<details class="menu language-menu"><summary></summary><div class="menu-panel"></div></details>`).window.document;
    const kept = new Map();
    const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
    setupLanguageMenu(doc, { reload: false, storage });
    const spanish = doc.querySelector('input[value="es"]');
    spanish.checked = true;
    spanish.dispatchEvent(new doc.defaultView.Event("change"));
    expect(locale()).toBe("es");
    expect(kept.get(LOCALE_KEY)).toBe("es");
  });
});

// The English of the pages is the English of en.json: the template of each
// text, with its slots
function template(element) {
  const slots = [...element.children].filter((c) => c.dataset.slot);
  if (slots.length === 0) return element.textContent;
  return [...element.childNodes].map((n) => (n.nodeType === 1 && n.dataset.slot ? `{${n.dataset.slot}}` : n.textContent)).join("");
}
const normal = (text) => text.replace(/\s+/g, " ").trim();

describe.each(["index.html", "help.html"])("the English of %s", (file) => {
  const doc = new JSDOM(readFileSync(new URL(`../../${file}`, import.meta.url), "utf8")).window.document;

  it("is the English of en.json", () => {
    for (const element of doc.querySelectorAll("[data-i18n]")) {
      const key = element.dataset.i18n;
      expect(MESSAGES.en[key], key).toBeDefined();
      expect(normal(template(element)), key).toBe(MESSAGES.en[key]);
    }
    for (const element of doc.querySelectorAll("[data-i18n-attr]")) {
      for (const pair of element.dataset.i18nAttr.split(";")) {
        const [name, key] = pair.split(":");
        expect(MESSAGES.en[key], key).toBeDefined();
        expect(normal(element.getAttribute(name)), key).toBe(MESSAGES.en[key]);
      }
    }
  });

  it("translates the labels, titles and placeholders, also of the editors", () => {
    // Names of formats and languages (one word, or with capitals only) stay as they are
    const isName = (text) => !/\s[a-z]/.test(text);
    for (const name of ["data-label", "data-label-title", "data-viewer", "placeholder", "title", "aria-label"]) {
      for (const element of doc.querySelectorAll(`[${name}]`)) {
        const text = element.getAttribute(name);
        if (isName(text) || text.startsWith("[")) continue;
        expect(element.dataset.i18nAttr ?? "", `${name}="${text}"`).toContain(`${name}:`);
      }
    }
  });

  it("has the language menu in the header", () => {
    expect(doc.querySelector("header .language-menu summary svg")).not.toBeNull();
  });
});

describe("the messages with elements", () => {
  it("give the texts and the elements in the order of the language", async () => {
    const { tParts } = await import("../../i18n.js");
    MESSAGES.en["test.nodes"] = "Nodes of {shape} ({n})";
    MESSAGES.es["test.nodes"] = "({n}) nodos de {shape}";
    const code = { tag: "code" };
    expect(tParts("test.nodes", { shape: code }, { n: 3 })).toEqual(["Nodes of ", code, " (3)"]);
    setLocale("es", { reload: false });
    expect(tParts("test.nodes", { shape: code }, { n: 3 })).toEqual(["(3) nodos de ", code]);
    delete MESSAGES.en["test.nodes"];
    delete MESSAGES.es["test.nodes"];
  });
});
