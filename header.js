// The header of the pages (index.html and help.html). It has the menus
// Examples and About, the language of the page (i18n.js) and the theme of the
// page (light, dark or the theme of the system). The menus are <details>
// elements, thus they also open without JavaScript.
//
// This module is the first module of the pages: it writes the texts of the
// page in its language before the other modules read them.
//
// An inline script in the <head> of the pages applies the theme kept in the
// browser before the page is drawn; this module changes it.

import { elementIn } from "./dom.js";
import { storageOrNone } from "./storage.js";
import { DEFAULT_LOCALE, locale, setupLanguageMenu, t, translatePage } from "./i18n.js";
import { devDependencies } from "./package.json";
// The version of the demo: the VERSION file
import VERSION from "./VERSION?raw";

export const DEMO_VERSION = VERSION.trim();

export const THEME_KEY = "rudof-demo-theme";
export const THEMES = ["system", "light", "dark"];

// The theme kept in the browser: system when there is none
export function storedTheme(storage) {
  try {
    const theme = storage?.getItem(THEME_KEY);
    return THEMES.includes(theme) ? theme : "system";
  } catch {
    return "system";
  }
}

// Applies a theme to the page with data-theme of <html>. No data-theme means
// the theme of the system.
export function applyTheme(doc, theme) {
  if (theme === "light" || theme === "dark") doc.documentElement.dataset.theme = theme;
  else delete doc.documentElement.dataset.theme;
}

function keepTheme(storage, theme) {
  try {
    if (theme === "system") storage?.removeItem(THEME_KEY);
    else storage?.setItem(THEME_KEY, theme);
  } catch {
    // not kept
  }
}

// The commit of the demo, given by the build (vite.config.js)
// eslint-disable-next-line no-undef
const COMMIT = typeof __DEMO_COMMIT__ === "string" ? __DEMO_COMMIT__ : "";

export function setupHeader(doc = document, storage = storageOrNone()) {
  // The texts of the page, in its language. The HTML is in English.
  if (locale() === DEFAULT_LOCALE) doc.documentElement.lang = DEFAULT_LOCALE;
  else translatePage(doc);
  doc.documentElement.classList.remove("i18n-pending");
  setupLanguageMenu(doc);

  const menus = [...doc.querySelectorAll("header details.menu")];

  // Only one menu is open at a time. A click outside the menu or Escape closes
  // it.
  for (const menu of menus) {
    menu.addEventListener("toggle", () => {
      if (menu.open) for (const other of menus) if (other !== menu) other.open = false;
    });
  }
  doc.addEventListener("click", (e) => {
    for (const menu of menus) if (menu.open && !menu.contains(e.target)) menu.open = false;
  });
  doc.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    for (const menu of menus) {
      if (!menu.open) continue;
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });

  // The theme: the radio buttons of its menu
  const theme = storedTheme(storage);
  applyTheme(doc, theme);
  for (const radio of doc.querySelectorAll('input[name="theme"]')) {
    radio.checked = radio.value === theme;
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      applyTheme(doc, radio.value);
      keepTheme(storage, radio.value);
    });
  }

  // The versions, in About: rudof (demo.js says the one it loads) and the demo
  const rudof = doc.getElementById("about-rudof-version");
  if (rudof && !rudof.textContent.trim()) rudof.textContent = devDependencies["@rudof/rudof"];
  const demo = doc.getElementById("about-demo-version");
  if (demo) demo.textContent = DEMO_VERSION;
  const commit = doc.getElementById("about-demo-commit");
  if (commit && COMMIT) {
    const link = elementIn(doc, "a", {
      href: `https://github.com/rudof-project/web-demo/commit/${COMMIT}`,
      textContent: COMMIT,
      title: t("header.commit"),
    });
    commit.replaceChildren("(", link, ")");
  }
}


if (typeof document !== "undefined" && document.querySelector("header.topbar")) setupHeader();
