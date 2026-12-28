// CoShaMo (rudof 0.3.51): rudof converts ShEx, SHACL, DCTAP, CoShaMo and
// rdf-config to each other through CoShaMo, the common model of the
// languages. It draws UML diagrams from CoShaMo. The targets of SHACL shapes
// become a shape map, and from ShEx to SHACL a shape map becomes the targets.

import { test, expect, open, setInput, editor } from "./fixtures.js";

const verdict = (page, id = "convert-result") => page.locator(`#${id} .verdict`);
const viewer = (page, id = "convert-result") => page.locator(`#${id} .cm-viewer`);

test("the Schema tab converts ShEx to SHACL, with a shape map for the targets", async ({ page }) => {
  await open(page, "#schema/convert");
  await expect(page.locator("#convert-shapemap-options")).toBeHidden();
  await page.locator("#convert-to").selectOption("shacl");
  await expect(page.locator("#convert-shapemap-options")).toBeVisible();
  await expect(page.locator("#convert-result-format")).toHaveValue("turtle");
  await page.locator("#convert-validate").click();
  await expect(verdict(page)).toHaveText("ShEx (ShExC) → SHACL (Turtle)");
  await expect(viewer(page)).toContainText("sh:NodeShape");
  await expect(viewer(page)).not.toContainText("sh:targetNode");
  // The shape map gives the targets
  await setInput(page, "convert-shapemap", ":alice@:Person");
  await page.locator("#convert-validate").click();
  await expect(viewer(page)).toContainText("sh:targetNode :alice");
  // Only from ShEx to SHACL
  await page.locator("#convert-to").selectOption("coshamo");
  await expect(page.locator("#convert-shapemap-options")).toBeHidden();
});

test("CoShaMo is a language of the Schema tab, with its example, and a result can be the schema again", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("coshamo");
  await expect(page.locator("#convert-format")).toHaveValue("yaml");
  await expect(editor(page, "convert-schema")).toContainText("targetClass");
  await expect(page.locator("#convert-to")).toHaveValue("shex");
  await page.locator("#convert-result-format").selectOption("shexc");
  await page.locator("#convert-validate").click();
  await expect(verdict(page)).toHaveText("CoShaMo → ShEx (ShExC)");
  await expect(viewer(page)).toContainText(":Person {");
  // ShEx back to CoShaMo
  await page.locator("#convert-use-as-input").click();
  await expect(page.locator("#convert-language")).toHaveValue("shex");
  await page.locator("#convert-to").selectOption("coshamo");
  await page.locator("#convert-validate").click();
  await expect(verdict(page)).toHaveText("ShEx (ShExC) → CoShaMo");
  await expect(viewer(page)).toContainText("shapes:");
});

test("the targets of SHACL shapes become a shape map", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("shacl");
  await page.locator("#convert-to").selectOption("shapemap");
  await page.locator("#convert-validate").click();
  await expect(verdict(page)).toHaveText("SHACL (Turtle) → Shape map, from the targets (Compact)");
  await expect(viewer(page)).toContainText("@<http://example.org/PersonShape>");
  await expect(page.locator("#convert-use-as-input")).toBeDisabled();
});

test("rudof draws the UML diagram of each language from CoShaMo", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("dctap");
  await page.locator("#convert-to").selectOption("uml");
  await page.locator("#convert-validate").click();
  await expect(verdict(page)).toHaveText("DCTAP → UML diagram");
  await expect(page.locator("#convert-result .diagram")).toBeVisible();
  await page.locator('#convert-result [data-action="source"]').click();
  await expect(viewer(page)).toContainText("@startuml");
});

test("the ShEx tab converts the schema to SHACL, with the shape map of the tab as targets", async ({ page }) => {
  await open(page, "#validate/shex");
  await page.locator("#shex-schema-result-format").selectOption("shacl-turtle");
  await page.locator("#shex-schema-validate").click();
  await expect(viewer(page, "shex-schema-result")).toContainText("sh:NodeShape");
  await expect(viewer(page, "shex-schema-result")).not.toContainText("sh:targetNode");
  await page.locator("#shex-schema-result-format").selectOption("shacl-targets");
  await expect(viewer(page, "shex-schema-result")).toContainText("sh:targetNode");
  await expect(viewer(page, "shex-schema-result")).toContainText(":alice");
  await page.locator("#shex-schema-result-format").selectOption("coshamo");
  await expect(viewer(page, "shex-schema-result")).toContainText("shapes:");
  // One UML diagram (rudof 0.3.53 draws ShEx from CoShaMo too)
  await expect(page.locator('#shex-schema-result-format option[value="coshamo-uml"]')).toHaveCount(0);
  await page.locator("#shex-schema-result-format").selectOption("plantuml");
  await expect(page.locator("#shex-schema-result .diagram")).toBeVisible();
});

test("the SHACL tab draws the UML diagram of the shapes from CoShaMo", async ({ page }) => {
  await open(page, "#validate/shacl");
  await page.locator("#shacl-schema-result-format").selectOption("plantuml");
  await page.locator("#shacl-schema-validate").click();
  await expect(page.locator("#shacl-schema-result .diagram")).toBeVisible();
  await expect(page.locator("#shacl-schema-result .verdict")).toContainText("UML diagram");
});

test("an old permalink with the UML diagram via CoShaMo opens the UML diagram", async ({ page }) => {
  await open(page, "?to=coshamo-uml#schema/convert");
  await expect(page.locator("#convert-to")).toHaveValue("uml");
});

test("the SHACL tab gives the shape map of the targets, and CoShaMo", async ({ page }) => {
  await open(page, "#validate/shacl");
  await page.locator("#shacl-schema-result-format").selectOption("shapemap");
  await page.locator("#shacl-schema-validate").click();
  await expect(viewer(page, "shacl-schema-result")).toContainText("@<http://example.org/PersonShape>");
  await page.locator("#shacl-schema-result-format").selectOption("coshamo");
  await expect(viewer(page, "shacl-schema-result")).toContainText("targetClass");
  await page.locator("#shacl-schema-result-format").selectOption("dctap-csv");
  await expect(viewer(page, "shacl-schema-result")).toContainText("shapeID");
});

test("a permalink of the Schema tab keeps the shape map", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-to").selectOption("shacl");
  await setInput(page, "convert-shapemap", ":bob@:Person");
  await page.locator("#convert-validate").click();
  await expect(viewer(page)).toContainText("sh:targetNode :bob");
  const url = new URL(page.url());
  expect(url.searchParams.get("shapemap")).toBe(":bob@:Person");
  await open(page, `${url.search}${url.hash}`);
  await expect(page.locator("#convert-shapemap-options")).toBeVisible();
  await expect(editor(page, "convert-shapemap")).toContainText(":bob@:Person");
  await page.locator("#convert-validate").click();
  await expect(viewer(page)).toContainText("sh:targetNode :bob");
});
