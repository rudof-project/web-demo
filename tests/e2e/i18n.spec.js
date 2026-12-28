// The page in other languages: the browser chooses the language, and the
// language menu of the header changes it. The messages are in locales/.

import { test, expect, open, setInput } from "./fixtures.js";

test.describe("in a browser in Spanish", () => {
  test.use({ locale: "es-ES" });

  test("the page is in Spanish", async ({ page }) => {
    await open(page, "#validate/shex");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page).toHaveTitle("Demo en línea de rudof");
    await expect(page.locator("#shex-validate")).toHaveText("Validar");
    await expect(page.locator("#status")).toContainText("listo");
    await expect(page.locator("header .links > a, header .links > details:not(.menu-icon) > summary")).toHaveText(["Ejemplos", "Ayuda", "Acerca de"]);
  });

  test("the messages of rudof stay as they are, and the verdicts are in Spanish", async ({ page }) => {
    await open(page, "#validate/shex");
    await setInput(page, "shex-schema", "PREFIX : <http://e/>\n:S { :p . }");
    await setInput(page, "shex-data", "PREFIX : <http://e/>\n:x :p 1 .");
    await setInput(page, "shex-shapemap", ":x@:S");
    await page.locator("#shex-validate").click();
    await expect(page.locator("#shex-result .verdict")).toContainText("Cumple");
  });

  test("the help page is in Spanish", async ({ page }) => {
    await page.goto("./help.html");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.locator("main h1")).toHaveText("Manifiestos de ejemplos");
  });
});

test("the language menu shows the languages by their own names, without flags", async ({ page }) => {
  await open(page);
  const menu = page.locator("header .language-menu");
  await expect(menu.locator("summary")).toHaveAccessibleName("Language");
  await expect(menu.locator("summary svg")).toBeVisible();
  await menu.locator("summary").click();
  await expect(menu.getByRole("radio")).toHaveCount(2);
  await expect(menu.getByRole("radio", { name: "English" })).toBeChecked();
  await expect(menu.locator('label[lang="es"]')).toHaveText("Español");
});

test("choosing a language shows the page in it, keeps the inputs, and the browser keeps it", async ({ page }) => {
  await open(page, "#validate/shex");
  await setInput(page, "shex-shapemap", ":alice@:Person");
  await page.locator("header .language-menu summary").click();
  await page.getByRole("radio", { name: "Español" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator("#status")).toHaveClass(/ready/, { timeout: 30_000 });
  await expect(page.locator("#shex-validate")).toHaveText("Validar");
  await expect(page.locator("#shex-shapemap")).toHaveValue(":alice@:Person");
  expect(await page.evaluate(() => localStorage.getItem("rudof-demo-locale"))).toBe("es");
  // Another page of the site is in Spanish too
  await page.goto("./help.html");
  await expect(page.locator("main h1")).toHaveText("Manifiestos de ejemplos");
  // And back to English
  await page.locator("header .language-menu summary").click();
  await page.getByRole("radio", { name: "English" }).click();
  await expect(page.locator("main h1")).toHaveText("Manifests of examples");
});
