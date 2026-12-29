// The examples of the inputs (examples.js, examples-menu.js). The inputs are
// empty when the page starts. Their editors suggest their example: Tab writes
// it, other text replaces it. The Load examples menus write the examples of
// examples/inputs/<kind>/, and have the preference to start with them.

import { readdirSync } from "node:fs";
import { devices } from "@playwright/test";
import { test, expect, open, run, editor } from "./fixtures.js";

test.use({ prefillExamples: false });

const menu = (page, id) => page.locator(`details.examples-menu[data-for="${id}"]`);
const verdict = (page, prefix) => page.locator(`#${prefix}-result .verdict`);
const content = (page, id) => editor(page, id).locator(".cm-content");
const files = (kind) => readdirSync(new URL(`../../examples/inputs/${kind}`, import.meta.url));

async function loadExample(page, id, label) {
  await menu(page, id).locator("summary").click();
  // (The suggested example is marked after its label)
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await menu(page, id).locator(".menu-panel button").filter({ hasText: new RegExp(`^${escaped}$`) }).click();
}

test("the inputs are empty at first, and suggest their examples", async ({ page }) => {
  await open(page, "#validate/shex");
  for (const id of ["shex-data", "shex-schema", "shex-shapemap"]) {
    await expect(page.locator(`#${id}`)).toHaveValue("");
    await expect(editor(page, id).locator(".cm-placeholder")).toContainText("Tab: write this example, or type your own");
  }
  await expect(editor(page, "shex-schema").locator(".cm-placeholder")).toContainText(":Person {");
});

test("Tab writes the suggested example, and the tab runs with it", async ({ page }) => {
  await open(page, "#validate/shex");
  for (const id of ["shex-data", "shex-schema", "shex-shapemap"]) {
    await content(page, id).click();
    await page.keyboard.press("Tab");
  }
  await expect(page.locator("#shex-schema")).toHaveValue(/^prefix : <http:\/\/example\.org\/>/);
  await expect(editor(page, "shex-schema").locator(".cm-placeholder")).toHaveCount(0);
  await run(page, "shex");
  await expect(verdict(page, "shex")).toHaveText(/Does not conform: 1 of 3 nodes failed/);
});

// ShEx for RDF 1.2 (rudof 0.3.54): reifiers, and a reifier block in the schema
test("the RDF 1.2 examples validate with ShEx: the reifiers say the sources", async ({ page }) => {
  await open(page, "#validate/shex");
  await loadExample(page, "shex-data", "RDF 1.2: the sources of the birth dates (Turtle)");
  await loadExample(page, "shex-schema", "RDF 1.2: each birth date has a source (ShExC)");
  await loadExample(page, "shex-shapemap", "RDF 1.2: the persons with the sources of their birth dates");
  await run(page, "shex");
  await expect(verdict(page, "shex")).toHaveText(/Does not conform: 2 of 3 nodes failed/);
  await expect(page.locator("#shex-result")).toContainText("reifier block");
});

test("other text replaces the suggestion, and Tab then indents", async ({ page }) => {
  await open(page, "#validate/shex");
  await content(page, "shex-shapemap").click();
  await page.keyboard.type(":alice@:Person");
  await expect(page.locator("#shex-shapemap")).toHaveValue(":alice@:Person");
  await page.keyboard.press("Tab");
  await expect(page.locator("#shex-shapemap")).not.toHaveValue(/bob/);
  await expect(editor(page, "shex-shapemap").locator(".cm-placeholder")).toHaveCount(0);
});

test("running with empty inputs says how to write their examples", async ({ page }) => {
  await open(page, "#validate/shex");
  await run(page, "shex");
  await expect(page.locator("#shex-result")).toContainText("Press Tab in an empty input to write its example");
  await expect(page.locator("#shex-result")).toContainText("Empty inputs:");
});

test("Load examples has all the examples of the kind of the input", async ({ page }) => {
  await open(page);
  await menu(page, "rdf-data").locator("summary").click();
  await expect(menu(page, "rdf-data").locator(".menu-panel button")).toHaveCount(files("rdf").length);
  await expect(menu(page, "rdf-data").locator("button.suggested")).toHaveAttribute("data-example", "rdf/person.ttl");
  await page.keyboard.press("Escape");
  await expect(menu(page, "rdf-data")).not.toHaveAttribute("open");
});

test("an example of the menu is written with its format", async ({ page }) => {
  await open(page);
  await loadExample(page, "rdf-data", "Blank nodes (RDF/XML)");
  await expect(page.locator("#rdf-data-format")).toHaveValue("rdfxml");
  await expect(page.locator("#rdf-data")).toHaveValue(/<rdf:RDF/);
  await expect(content(page, "rdf-data")).toBeFocused();
  await run(page, "rdf");
  await expect(page.locator("#rdf-result")).toHaveAttribute("data-kind", "ok");
});

test("each example of the query menu runs on the person data", async ({ page }) => {
  await open(page, "#query/sparql");
  await content(page, "sparql-data").click();
  await page.keyboard.press("Tab");
  await menu(page, "sparql-query").locator("summary").click();
  const labels = await menu(page, "sparql-query").locator(".menu-panel button").allTextContents();
  expect(labels).toHaveLength(files("sparql").length);
  expect(labels).toContain("DESCRIBE: Carol");
  await page.keyboard.press("Escape");
  for (const label of labels) {
    await loadExample(page, "sparql-query", label);
    await run(page, "sparql");
    await expect(page.locator("#sparql-result"), label).not.toHaveAttribute("data-kind", "error");
  }
});

test("another language suggests its example", async ({ page }) => {
  await open(page, "#schema");
  await expect(editor(page, "convert-schema").locator(".cm-placeholder")).toContainText(":Person {");
  await page.locator("#convert-language").selectOption("shacl");
  await expect(editor(page, "convert-schema").locator(".cm-placeholder")).toContainText("sh:NodeShape");
  await menu(page, "convert-schema").locator("summary").click();
  await expect(menu(page, "convert-schema").locator("button.suggested")).toHaveAttribute("data-example", "shacl/person.ttl");
});

test("an example of a language goes with the language", async ({ page }) => {
  await open(page, "#compare/compare-schemas");
  await content(page, "compare-schemas-1").click();
  await page.keyboard.press("Tab");
  await page.locator("#compare-schemas-1-language").selectOption("shacl");
  await expect(page.locator("#compare-schemas-1")).toHaveValue(/sh:NodeShape/);
});

test("the preference to start with the examples, which the browser keeps", async ({ page }) => {
  await open(page, "#validate/shex");
  await menu(page, "shex-data").locator("summary").click();
  const prefill = menu(page, "shex-data").locator("input.examples-prefill");
  await expect(prefill).not.toBeChecked();
  await prefill.check();
  // The empty inputs get their examples
  await expect(page.locator("#shex-schema")).toHaveValue(/:Person \{/);
  await page.reload();
  await expect(page.locator("#status")).toHaveClass(/ready/, { timeout: 30_000 });
  await expect(page.locator("#shacl-shapes")).toHaveValue(/sh:NodeShape/);
  await menu(page, "shex-schema").locator("summary").click();
  await menu(page, "shex-schema").locator("input.examples-prefill").uncheck();
  await page.reload();
  await expect(page.locator("#status")).toHaveClass(/ready/, { timeout: 30_000 });
  await expect(page.locator("#shex-schema")).toHaveValue("");
});

test("Use example writes the suggested example, and is hidden with text", async ({ page }) => {
  await open(page, "#validate/shex");
  const use = (id) => editor(page, id).locator("button.cm-use-example");
  await expect(use("shex-schema")).toBeVisible();
  await expect(editor(page, "shex-schema").locator(".hint-keyboard")).toBeVisible();
  await expect(editor(page, "shex-schema").locator(".hint-touch")).toBeHidden();
  for (const id of ["shex-data", "shex-schema", "shex-shapemap"]) await use(id).click();
  await expect(page.locator("#shex-schema")).toHaveValue(/:Person \{/);
  await expect(use("shex-schema")).toBeHidden();
  await run(page, "shex");
  await expect(verdict(page, "shex")).toHaveText(/Does not conform: 1 of 3 nodes failed/);
  await page.locator("#shex-shapemap").evaluate((textarea) => (textarea.value = ""));
  await expect(use("shex-shapemap")).toBeVisible();
});

test.describe("on a phone", () => {
  const { defaultBrowserType, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("a tap on Use example writes the example, without the keyboard", async ({ page }) => {
    await open(page, "#query/sparql");
    const use = editor(page, "sparql-query").locator("button.cm-use-example");
    await expect(editor(page, "sparql-query").locator(".hint-touch")).toBeVisible();
    await expect(editor(page, "sparql-query").locator(".hint-keyboard")).toBeHidden();
    // A target for a finger
    expect((await use.boundingBox()).height).toBeGreaterThanOrEqual(40);
    await use.tap();
    await expect(page.locator("#sparql-query")).toHaveValue(/SELECT/);
    await expect(editor(page, "sparql-query").locator(".cm-content")).not.toBeFocused();
  });
});
