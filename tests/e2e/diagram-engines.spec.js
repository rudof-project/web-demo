// The engines of the diagrams (diagram-engine.js): each diagram has the menu
// "Draw with": PlantUML (an image, the default), D3, Cytoscape or JointJS
// (interactive pages that rudof writes, in a sandboxed frame). The choice is
// the same for all the diagrams, and the browser keeps it. The libraries come
// from their packages (fixtures.js). PlantUML is not served in the tests.

import { test, expect, open, setInput, run } from "./fixtures.js";

const frame = (page, box) => page.frameLocator(`${box} .diagram-image iframe`);

// Chooses the engine in the menu of a diagram
async function drawWith(page, box, engine) {
  await page.locator(`${box} select.diagram-engine`).selectOption(engine);
}

test("Visualize draws the RDF data with each engine", async ({ page }) => {
  await open(page);
  await page.locator("#rdf-data-visualize").click();
  const box = "#rdf-data-visual";
  const menu = page.locator(`${box} select.diagram-engine`);
  await expect(menu.locator("option")).toHaveText(["PlantUML", "D3", "Cytoscape", "JointJS"]);
  await expect(menu).toHaveValue("plantuml");
  await expect(menu).toHaveAccessibleName("Draw with");
  await expect(page.locator(`${box} .diagram-image iframe`)).toHaveCount(0);

  // D3: an SVG with the nodes, in a frame without access to the page
  await drawWith(page, box, "d3");
  const iframe = page.locator(`${box} .diagram-image iframe`);
  await expect(iframe).toHaveAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
  await expect(iframe).toHaveAttribute("title", "Diagram (D3)");
  await expect(frame(page, box).locator("svg text", { hasText: ":alice" }).first()).toBeVisible();

  // Cytoscape draws on canvases
  await drawWith(page, box, "cytoscape");
  await expect(frame(page, box).locator("canvas").first()).toBeVisible();

  // JointJS: an SVG paper
  await drawWith(page, box, "jointjs");
  await expect(frame(page, box).locator("svg text", { hasText: ":carol" }).first()).toBeVisible();

  // The source is the HTML page, and Download gives it
  await page.locator(`${box}`).getByRole("button", { name: "Show HTML source" }).click();
  await expect(page.locator(`${box} .visual-source`)).toContainText("<!DOCTYPE html>");
  await expect(page.locator(`${box} .visual-source`)).toContainText("@joint/core@");
  const download = page.locator(`${box} [data-action="download"]`);
  await expect(download).toHaveText("Download HTML");
  await expect(download).toHaveAttribute("download", "rdf-data-jointjs.html");
  await expect(download).toHaveAttribute("href", /^blob:/);

  // Back to PlantUML: no frame, the PlantUML source
  await drawWith(page, box, "plantuml");
  await expect(page.locator(`${box} .diagram-image iframe`)).toHaveCount(0);
  await expect(page.locator(`${box} .visual-source`)).toContainText("@startuml");
  await expect(page.locator(`${box}`).getByRole("button", { name: "Hide PlantUML source" })).toBeVisible();
  await expect(download).toHaveText("Download SVG");
});

test("the engine is the same for all the diagrams, and the browser keeps it", async ({ page }) => {
  await open(page, "#validate/shex");
  await page.locator("#shex-schema-visualize").click();
  await page.locator("#shex-data-visualize").click();
  await drawWith(page, "#shex-schema-visual", "jointjs");
  // The other diagram is drawn again with JointJS
  await expect(page.locator("#shex-data-visual select.diagram-engine")).toHaveValue("jointjs");
  await expect(frame(page, "#shex-data-visual").locator("svg text", { hasText: ":alice" }).first()).toBeVisible();
  await expect(frame(page, "#shex-schema-visual").locator("svg text", { hasText: ":Person" }).first()).toBeVisible();

  await open(page, "#data/rdf");
  await page.locator("#rdf-data-visualize").click();
  await expect(page.locator("#rdf-data-visual select.diagram-engine")).toHaveValue("jointjs");
  await expect(frame(page, "#rdf-data-visual").locator("svg").first()).toBeVisible();
});

test("the diagram of the RDF tab is drawn with the engine", async ({ page }) => {
  await open(page, "#data/rdf");
  await page.locator("#rdf-result-format").selectOption("plantuml");
  await page.locator("#rdf-validate").click();
  await drawWith(page, "#rdf-result", "cytoscape");
  await expect(frame(page, "#rdf-result").locator("canvas").first()).toBeVisible();
  await page.locator("#rdf-result").getByRole("button", { name: "Show HTML source" }).click();
  await expect(page.locator("#rdf-result .cm-viewer")).toBeVisible();
  await expect(page.locator("#rdf-result .cm-viewer")).toContainText("cytoscape@");
  // Use as input is not available for a diagram
  await expect(page.locator("#rdf-use-as-input")).toBeDisabled();
});

test("the UML diagram of a schema is drawn with the engine", async ({ page }) => {
  await open(page, "#schema/convert");
  await page.locator("#convert-to").selectOption("uml");
  await page.locator("#convert-validate").click();
  await drawWith(page, "#convert-result", "d3");
  await expect(frame(page, "#convert-result").locator("svg text", { hasText: ":Person" }).first()).toBeVisible();

  // SHACL, through ShEx, in the SHACL tab
  await open(page, "#validate/shacl");
  await page.locator("#shacl-schema-result-format").selectOption("plantuml");
  await page.locator("#shacl-schema-validate").click();
  await expect(page.locator("#shacl-schema-result select.diagram-engine")).toHaveValue("d3");
  await expect(frame(page, "#shacl-schema-result").locator("svg text", { hasText: "Person" }).first()).toBeVisible();
});

test("the subgraph that a validation read is drawn with the engine", async ({ page }) => {
  await open(page, "#validate/shex");
  await page.locator("#shex-read-triples").check();
  await run(page, "shex");
  await page.locator("#shex-result .read-triples summary").click();
  await page.locator("#shex-read-triples-visualize").click();
  await drawWith(page, "#shex-read-triples-visual", "d3");
  await expect(frame(page, "#shex-read-triples-visual").locator("svg text", { hasText: "Alice" }).first()).toBeVisible();
  // A new validation draws its subgraph with the same engine
  await setInput(page, "shex-shapemap", ":carol@:Person");
  await run(page, "shex");
  await expect(frame(page, "#shex-read-triples-visual").locator("svg text", { hasText: "Carol" }).first()).toBeVisible();
  await expect(frame(page, "#shex-read-triples-visual").locator("svg text", { hasText: "Alice" })).toHaveCount(0);
});

test("an interactive diagram of RDF data in HTML", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", '<div vocab="http://example.org/" resource="http://example.org/dave" typeof="Person"><span property="name">Dave</span></div>');
  await page.locator("#rdf-data-format").selectOption("html");
  await page.locator("#rdf-data-visualize").click();
  await drawWith(page, "#rdf-data-visual", "d3");
  await expect(frame(page, "#rdf-data-visual").locator("svg text", { hasText: ":dave" }).first()).toBeVisible();
});
