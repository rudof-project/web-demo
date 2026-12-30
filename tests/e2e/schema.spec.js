// The Schema tab: a schema of ShEx, SHACL, DCTAP or PGSchema, converted to
// other formats and languages. What rudof cannot do yet cannot be chosen.

import { test, expect, editor, open, setInput } from "./fixtures.js";

const viewer = (page) => page.locator('.cm-viewer[data-viewer-for="convert-output"]');
const verdict = (page) => page.locator("#convert-result .verdict");

test("is a section between Data and Validate", async ({ page }) => {
  await open(page, "#schema/convert");
  await expect(page.locator(".tabs:not(.subtabs) > [role=tab]")).toHaveText(["Data", "Schema", "Validate", "Query", "Infer", "Compare", "Generate"]);
  await expect(page.locator("#panel-convert")).toBeVisible();
  await expect(editor(page, "convert-schema")).toHaveAttribute("data-format", "shexc");
});

test("converts ShExC to ShExR", async ({ page }) => {
  await open(page, "#schema/convert");
  await expect(page.locator("#convert-to")).toHaveValue("shex");
  await expect(page.locator("#convert-result-format")).toHaveValue("turtle");
  await page.locator("#convert-validate").click();
  await expect(verdict(page)).toHaveText("ShEx (ShExC) → ShEx (ShExR (Turtle))");
  await expect(viewer(page).locator(".cm-content")).toContainText("sx:ShapeDecl");
  await page.locator("#convert-result-format").selectOption("rdfxml");
  await expect(viewer(page).locator(".cm-content")).toContainText("<rdf:RDF");
  await expect(verdict(page)).toHaveText("ShEx (ShExC) → ShEx (ShExR (RDF/XML))");
});

test("PGSchema to ShEx is in the menu, but can't be chosen yet", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("pgschema");
  const shex = page.locator('#convert-to option[value="shex"]');
  await expect(shex).toHaveJSProperty("disabled", true);
  await expect(shex).toHaveText("ShEx (not in rudof yet)");
  await expect(page.locator('#convert-to option[value="diagram"]')).toHaveJSProperty("disabled", false);
});

test("converts SHACL to ShEx, and the SHACL example comes with the language", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("shacl");
  await expect(page.locator("#convert-format")).toHaveValue("turtle");
  await expect.poll(() => page.locator("#convert-schema").inputValue()).toContain("sh:NodeShape");
  await expect(page.locator("#convert-to")).toHaveValue("shex");
  await expect(page.locator('#convert-to option[value="shacl"]')).toHaveJSProperty("disabled", false);
  await page.locator("#convert-result-format").selectOption("shexc");
  await page.locator("#convert-validate").click();
  await expect(viewer(page).locator(".cm-content")).toContainText("PersonShape");
});

test("converts a DCTAP profile, with its prefixes and its table view", async ({ page }) => {
  await open(page, "#schema/convert");
  await expect(page.locator("#convert-dctap-options")).toBeHidden();
  await page.locator("#convert-language").selectOption("dctap");
  await expect(page.locator("#convert-dctap-options")).toBeVisible();
  await expect(page.locator("#convert-view")).toBeVisible();
  await page.locator("#convert-result-format").selectOption("shexc");
  await page.locator("#convert-validate").click();
  await expect(viewer(page).locator(".cm-content")).toContainText(":Person {");
  await page.locator('#convert-view button[data-view="table"]').click();
  await expect(page.locator("#convert-table tbody tr")).toHaveCount(3);
  // Other languages have no table
  await page.locator("#convert-language").selectOption("shex");
  await expect(page.locator("#convert-view")).toBeHidden();
  await expect(editor(page, "convert-schema")).toBeVisible();
});

test("draws UML diagrams of the schemas", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-to").selectOption("uml");
  await page.locator("#convert-validate").click();
  await expect(page.locator("#convert-result .diagram")).toBeVisible();
  await expect(verdict(page)).toHaveText("ShEx (ShExC) → UML diagram");
});

test("PGSchema is only written as rudof reads it", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("pgschema");
  await expect(page.locator("#convert-to")).toHaveValue("pgschema");
  await expect(page.locator('#convert-result-format option[value="pgschemac"]')).toHaveJSProperty("disabled", true);
  await expect(page.locator('#convert-to option[value="shex"]')).toHaveJSProperty("disabled", true);
  await page.locator("#convert-validate").click();
  await expect(viewer(page).locator(".cm-content")).toContainText("Node Types");
});

test("Use as input reads the result as the schema", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-validate").click();
  await expect(page.locator("#convert-use-as-input")).toBeEnabled();
  await page.locator("#convert-use-as-input").click();
  await expect(page.locator("#convert-format")).toHaveValue("turtle");
  await expect.poll(() => page.locator("#convert-schema").inputValue()).toContain("sx:ShapeDecl");
  await page.locator("#convert-result-format").selectOption("shexc").catch(() => {});
  await page.locator("#convert-to").selectOption("shex");
  await page.locator("#convert-result-format").selectOption("shexc");
  await page.locator("#convert-validate").click();
  await expect(viewer(page).locator(".cm-content")).toContainText(":Person");
  // A diagram that is not UML is not a schema
  await page.locator("#convert-language").selectOption("shacl");
  await page.locator("#convert-validate").click();
  await page.locator("#convert-to").selectOption("diagram");
  await expect(page.locator("#convert-result .diagram")).toBeVisible();
  await expect(page.locator("#convert-use-as-input")).toBeDisabled();
});

// Since rudof 0.3.53, rudof reads the UML diagrams that it writes
test("converts a UML diagram (PlantUML) to the other languages", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("uml");
  await expect(page.locator("#convert-format")).toHaveValue("plantuml");
  await expect.poll(() => page.locator("#convert-schema").inputValue()).toMatch(/^@startuml/);
  await expect(page.locator("#convert-to")).toHaveValue("shex");
  await expect(page.locator('#convert-to option[value="pgschema"]')).toHaveJSProperty("disabled", true);
  await page.locator("#convert-result-format").selectOption("shexc");
  await page.locator("#convert-validate").click();
  await expect(verdict(page)).toHaveText("UML (PlantUML) → ShEx (ShExC)");
  await expect(viewer(page).locator(".cm-content")).toContainText(":Person { :name xsd:string; :birthDate xsd:date ?; :knows @:Person * }");
  await page.locator("#convert-to").selectOption("shacl");
  await expect(viewer(page).locator(".cm-content")).toContainText("sh:NodeShape");
});

test("a UML diagram of a schema is the schema again with Use as input", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-to").selectOption("uml");
  await page.locator("#convert-validate").click();
  await expect(page.locator("#convert-result .diagram")).toBeVisible();
  await expect(page.locator("#convert-use-as-input")).toBeEnabled();
  await page.locator("#convert-use-as-input").click();
  await expect(page.locator("#convert-language")).toHaveValue("uml");
  await expect.poll(() => page.locator("#convert-schema").inputValue()).toMatch(/^@startuml[\s\S]*class ":Person"/);
  await page.locator("#convert-to").selectOption("shex");
  await page.locator("#convert-result-format").selectOption("shexc");
  await page.locator("#convert-validate").click();
  await expect(viewer(page).locator(".cm-content")).toContainText(":Person {");
});

test("the examples of UML diagrams keep the logical operators", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("uml");
  await page.locator('details.examples-menu[data-for="convert-schema"] > summary').click();
  await page.locator('details.examples-menu[data-for="convert-schema"] button', { hasText: "Logical operators" }).click();
  await page.locator("#convert-result-format").selectOption("shexc");
  await page.locator("#convert-validate").click();
  await expect(viewer(page).locator(".cm-content")).toContainText(":Employee @:Person AND { :salary xsd:decimal }");
  await expect(viewer(page).locator(".cm-content")).toContainText(":NotEmployee NOT @:Employee");
});

// Since rudof 0.3.56, the UML diagrams draw the reifier blocks of RDF 1.2 as a
// node {| |}, and rudof reads them again
test("the UML diagram of the RDF 1.2 example has the node of its reifiers, and is the schema again", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator('details.examples-menu[data-for="convert-schema"] > summary').click();
  await page.locator('details.examples-menu[data-for="convert-schema"] button', { hasText: "RDF 1.2: each birth date has a source" }).click();
  await page.locator("#convert-to").selectOption("uml");
  await page.locator("#convert-validate").click();
  await expect(page.locator("#convert-result .diagram")).toBeVisible();
  await page.locator("#convert-use-as-input").click();
  await expect.poll(() => page.locator("#convert-schema").inputValue()).toContain('usecase "{| |}" <<reifiers>>');
  await page.locator("#convert-to").selectOption("shex");
  await page.locator("#convert-result-format").selectOption("shexc");
  await page.locator("#convert-validate").click();
  await expect(viewer(page).locator(".cm-content")).toContainText("{|");
  await expect(viewer(page).locator(".cm-content")).toContainText(":source @:Source");
});

test("says why a schema can't be read", async ({ page }) => {
  await open(page, "#schema/convert");
  await setInput(page, "convert-schema", "not ShEx {");
  await page.locator("#convert-validate").click();
  await expect(page.locator("#convert-result")).toHaveAttribute("data-kind", "error");
});

test("the schema and the conversion are in the permalink", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("shacl");
  await page.locator("#convert-result-format").selectOption("shexj");
  await page.locator("#convert-validate").click();
  await expect(verdict(page)).toHaveText("SHACL (Turtle) → ShEx (ShExJ)");
  const url = new URL(page.url());
  expect(url.searchParams.get("schema-language")).toBe("shacl");
  expect(url.searchParams.get("to-format")).toBe("shexj");
  await open(page, url.search + url.hash);
  await expect(page.locator("#convert-language")).toHaveValue("shacl");
  await expect(page.locator("#convert-format")).toHaveValue("turtle");
  await expect(page.locator("#convert-result-format")).toHaveValue("shexj");
  await expect.poll(() => page.locator("#convert-schema").inputValue()).toContain("sh:NodeShape");
});
