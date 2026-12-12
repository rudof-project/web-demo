// Since rudof 0.3.48, rudof draws property graphs, PG-Schemas and SHACL shapes
// graphs. Visualize shows them as diagrams, and the result menus have
// "Diagram". Each diagram is drawn with the engine chosen, and its Options
// show the settings of its kind. PlantUML is not served in the tests: they
// read the PlantUML source that rudof writes.

import { test, expect, open, editor } from "./fixtures.js";

const frame = (page, box) => page.frameLocator(`${box} .diagram-image iframe`);
const drawWith = (page, box, engine) => page.locator(`${box} select.diagram-engine`).selectOption(engine);
const dialog = (page) => page.locator("#settings");
const shownSections = (page) => dialog(page).locator(".settings-fields > fieldset:visible > legend");
const LAYOUT = "Layout of the diagrams";

test("Visualize shows the property graph as a diagram, with a box for each node and edge", async ({ page }) => {
  await open(page, "#data/pg");
  const button = page.locator("#pg-data-visualize");
  await expect(button).toHaveText("Visualize");
  await expect(button).toHaveAttribute("title", "Show the property graph as a diagram");
  await button.click();
  await expect(button).toHaveText("Edit");
  await expect(editor(page, "pg-data")).toBeHidden();
  const box = page.locator("#pg-data-visual");
  await box.getByRole("button", { name: "Show PlantUML source" }).click();
  await expect(box.locator(".visual-source")).toContainText('class "alice : Person"');
  await expect(box.locator(".visual-source")).toContainText('class "k1 : knows"');
  await drawWith(page, "#pg-data-visual", "d3");
  await expect(frame(page, "#pg-data-visual").locator("svg text", { hasText: "alice : Person" }).first()).toBeVisible();
  // Edit
  await button.click();
  await expect(editor(page, "pg-data")).toBeVisible();
});

test("the property graph is converted to a diagram", async ({ page }) => {
  await open(page, "#data/pg");
  await page.locator("#pg-result-format").selectOption("plantuml");
  await page.locator("#pg-validate").click();
  await expect(page.locator("#pg-result")).toHaveAttribute("data-kind", "ok");
  await expect(page.locator("#pg-result .verdict")).toContainText("YARS-PG → Diagram");
  await drawWith(page, "#pg-result", "cytoscape");
  await expect(frame(page, "#pg-result").locator("canvas").first()).toBeVisible();
  await page.locator("#pg-result").getByRole("button", { name: "Show HTML source" }).click();
  await expect(page.locator("#pg-result .cm-viewer")).toContainText("alice : Person");
  // Use as input is not available for a diagram
  await expect(page.locator("#pg-use-as-input")).toBeDisabled();
});

test("Visualize shows the property graph and the PG-Schema of the PGSchema tab", async ({ page }) => {
  await open(page, "#validate/pgschema");
  await page.locator("#pgschema-data-visualize").click();
  await page.locator("#pgschema-data-visual").getByRole("button", { name: "Show PlantUML source" }).click();
  await expect(page.locator("#pgschema-data-visual .visual-source")).toContainText('class "bob : Person"');

  const button = page.locator("#pgschema-schema-visualize");
  await expect(button).toHaveAttribute("title", "Show the PG-Schema as a diagram");
  await button.click();
  await expect(editor(page, "pgschema-schema")).toBeHidden();
  const box = page.locator("#pgschema-schema-visual");
  await box.getByRole("button", { name: "Show PlantUML source" }).click();
  await expect(box.locator(".visual-source")).toContainText('class "PersonType : Person"');
  await expect(box.locator(".visual-source")).toContainText("OPTIONAL birthDate: DATE");
});

test("Visualize shows the SHACL shapes graph, or the shapes of the RDF data", async ({ page }) => {
  await open(page, "#validate/shacl");
  const button = page.locator("#shacl-shapes-visualize");
  await expect(button).toHaveAttribute("title", "Show the SHACL shapes graph as a diagram");
  await button.click();
  await expect(editor(page, "shacl-shapes")).toBeHidden();
  const box = page.locator("#shacl-shapes-visual");
  await box.getByRole("button", { name: "Show PlantUML source" }).click();
  const source = box.locator(".visual-source");
  await expect(source).toContainText('class ":PersonShape"');
  await expect(source).toContainText("targetClass=:Person");
  await expect(source).toContainText(":name : xsd:string");
  await drawWith(page, "#shacl-shapes-visual", "jointjs");
  await expect.poll(() => box.locator("iframe").getAttribute("srcdoc")).toContain(":PersonShape");
});

test("the SHACL shapes graph is converted to a diagram, or to UML through ShEx", async ({ page }) => {
  await open(page, "#validate/shacl");
  const menu = page.locator("#shacl-schema-result-format");
  await expect(menu.locator("option[value=shacl-diagram]")).toHaveText("Diagram");
  await menu.selectOption("shacl-diagram");
  await page.locator("#shacl-schema-validate").click();
  await page.locator("#shacl-schema-result").getByRole("button", { name: "Show PlantUML source" }).click();
  await expect(page.locator("#shacl-schema-result .cm-viewer")).toContainText(".shacl_shape");
  await expect(page.locator("#shacl-schema-result .cm-viewer")).toContainText("targetClass=:Person");
  // UML, through ShEx
  await menu.selectOption("plantuml");
  await expect(page.locator("#shacl-schema-result .cm-viewer")).not.toContainText(".shacl_shape");
  await expect(page.locator("#shacl-schema-result .cm-viewer")).toContainText(":PersonShape");
});

test("Convert draws SHACL and PG-Schemas as diagrams", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-language").selectOption("shacl");
  await page.locator("#convert-to").selectOption("diagram");
  await page.locator("#convert-validate").click();
  await drawWith(page, "#convert-result", "d3");
  await expect(frame(page, "#convert-result").locator("svg text", { hasText: ":PersonShape" }).first()).toBeVisible();

  await page.locator("#convert-language").selectOption("pgschema");
  await page.locator("#convert-to").selectOption("diagram");
  await page.locator("#convert-validate").click();
  await expect(frame(page, "#convert-result").locator("svg text", { hasText: "PersonType : Person" }).first()).toBeVisible();
});

test.describe("Options of a diagram", () => {
  test("of a property graph shows the settings of property graph diagrams", async ({ page }) => {
    await open(page, "#data/pg");
    await page.locator("#pg-data-visualize").click();
    await drawWith(page, "#pg-data-visual", "d3");
    const srcdoc = () => page.locator("#pg-data-visual iframe").getAttribute("srcdoc");
    await expect.poll(srcdoc).toContain("alice : Person");
    await page.locator("#pg-data-visual").getByRole("button", { name: "Options" }).click();
    await expect(shownSections(page)).toHaveText(["Property graph diagrams", LAYOUT]);
    await expect(page.locator("#setting-pg-visualization-show_ids")).toBeChecked();
    await page.locator("#setting-pg-visualization-show_ids").uncheck();
    await page.locator("#setting-pg-visualization-node_style-background_color").selectOption("yellow");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect.poll(srcdoc).not.toContain("alice : Person");
    await expect.poll(srcdoc).toContain('"fill":"yellow"');
  });

  test("of a PG-Schema shows the settings of property graph diagrams", async ({ page }) => {
    await open(page, "#validate/pgschema");
    await page.locator("#pgschema-schema-visualize").click();
    await page.locator("#pgschema-schema-visual").getByRole("button", { name: "Options" }).click();
    await expect(shownSections(page)).toHaveText(["Property graph diagrams", LAYOUT]);
  });

  test("of a SHACL shapes graph shows the settings of SHACL diagrams", async ({ page }) => {
    await open(page, "#validate/shacl");
    await page.locator("#shacl-shapes-visualize").click();
    await drawWith(page, "#shacl-shapes-visual", "d3");
    const srcdoc = () => page.locator("#shacl-shapes-visual iframe").getAttribute("srcdoc");
    await expect.poll(srcdoc).toContain(":PersonShape");
    await page.locator("#shacl-shapes-visual").getByRole("button", { name: "Options" }).click();
    await expect(shownSections(page)).toHaveText(["SHACL diagrams", LAYOUT]);
    await page.locator("#setting-shacl-visualization-shape_style-background_color").selectOption("yellow");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect.poll(srcdoc).toContain('"fill":"yellow"');
  });
});
