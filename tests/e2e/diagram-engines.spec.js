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
  const download = page.locator(`${box} details.diagram-download`);
  await download.locator("summary").click();
  await expect(download.locator(".menu-panel button:visible")).toHaveText(["HTML", "SVG", "PNG"]);
  await download.locator("summary").click();

  // Back to PlantUML: no frame, the PlantUML source
  await drawWith(page, box, "plantuml");
  await expect(page.locator(`${box} .diagram-image iframe`)).toHaveCount(0);
  await expect(page.locator(`${box} .visual-source`)).toContainText("@startuml");
  await expect(page.locator(`${box}`).getByRole("button", { name: "Hide PlantUML source" })).toBeVisible();
  await download.locator("summary").click();
  await expect(download.locator(".menu-panel button:visible")).toHaveText(["SVG", "PNG"]);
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
  await page.locator("#shex-result .read-triples > summary").click();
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

// The options of the interactive diagrams (rudof 0.3.45 and later, [viz] of the
// settings): the layout, the edges, the direction, the space between nodes,
// and the physics of D3. Options, beside "Draw with", opens them in the
// settings. Saving them draws the diagrams again.
const options = async (page, box) =>
  JSON.parse(await page.locator(`${box} .diagram-image iframe`).evaluate((f) => f.srcdoc.match(/<script id="rudof-diagram-options" type="application\/json">([^<]*)<\/script>/)[1]));

test("Options of a diagram opens its settings, and saving them draws the diagrams again", async ({ page }) => {
  await open(page, "#validate/shex");
  await page.locator("#shex-schema-visualize").click();
  await page.locator("#shex-data-visualize").click();
  await drawWith(page, "#shex-data-visual", "d3");
  expect(await options(page, "#shex-data-visual")).toMatchObject({ layout: "force", physics: true });

  await page.locator("#shex-data-visual").getByRole("button", { name: "Options" }).click();
  const dialog = page.locator("#settings");
  await expect(dialog).toBeVisible();
  // The first setting of the diagram (the colors of RDF data) has the focus
  await expect(page.locator("#setting-rdf-visualization-uri_style-background_color")).toBeFocused();
  await page.locator("#setting-viz-layout").selectOption("layered");
  await page.locator("#setting-viz-edges").selectOption("orthogonal");
  await page.locator("#setting-viz-direction").selectOption("left_to_right");
  await page.locator("#setting-viz-spacing").fill("80");
  await page.locator("#setting-viz-d3-physics").uncheck();
  await expect(dialog.locator(".settings-preview")).toContainText('layout = "layered"');
  await dialog.getByRole("button", { name: "Save" }).click();

  // Both diagrams are drawn again, with the options
  for (const box of ["#shex-data-visual", "#shex-schema-visual"]) {
    await expect.poll(() => options(page, box)).toMatchObject({ layout: "layered", graphvizEngine: "dot", edges: "orthogonal", direction: "LR", spacing: 80, physics: false });
  }
  // Graphviz places the nodes
  await expect(frame(page, "#shex-data-visual").locator("svg text", { hasText: ":alice" }).first()).toBeVisible();
  await expect(frame(page, "#shex-schema-visual").locator("svg text", { hasText: ":Person" }).first()).toBeVisible();
  await expect(page.locator("#shex-data-visual .visual-source")).toContainText('"layout":"layered"');

  // The browser keeps them
  await open(page, "#data/rdf");
  await page.locator("#rdf-data-visualize").click();
  await drawWith(page, "#rdf-data-visual", "cytoscape");
  await expect.poll(() => options(page, "#rdf-data-visual")).toMatchObject({ layout: "layered", edges: "orthogonal" });
  await expect(frame(page, "#rdf-data-visual").locator("canvas").first()).toBeVisible();
});

test.describe("each layout", () => {
  for (const [layout, engine] of [["circular", "jointjs"], ["radial", "cytoscape"], ["force", "d3"]]) {
    test(`${layout} draws the RDF data of a result with ${engine}`, async ({ page }) => {
      await open(page, "#data/rdf");
      await page.locator("#rdf-result-format").selectOption("plantuml");
      await page.locator("#rdf-validate").click();
      await drawWith(page, "#rdf-result", engine);
      await page.locator("#rdf-result").getByRole("button", { name: "Options" }).click();
      await page.locator("#setting-viz-layout").selectOption(layout);
      await page.locator("#setting-viz-edges").selectOption("curved");
      await page.locator("#settings").getByRole("button", { name: "Save" }).click();
      await expect.poll(() => options(page, "#rdf-result")).toMatchObject({ layout, edges: "curved" });
      const drawn = engine === "cytoscape" ? "canvas" : "svg text";
      await expect(frame(page, "#rdf-result").locator(drawn).first()).toBeVisible();
    });
  }
});

test("the options also change the PlantUML source of RDF data", async ({ page }) => {
  await open(page, "#data/rdf");
  await page.locator("#rdf-data-visualize").click();
  await page.locator("#rdf-data-visual").getByRole("button", { name: "Show PlantUML source" }).click();
  await expect(page.locator("#rdf-data-visual .visual-source")).not.toContainText("left to right direction");
  // Options of a PlantUML diagram has only its colors: [viz] is in the gear
  await page.locator("#settings-open").click();
  await page.locator("#setting-viz-direction").selectOption("left_to_right");
  await page.locator("#settings").getByRole("button", { name: "Save" }).click();
  await expect(page.locator("#rdf-data-visual .visual-source")).toContainText("left to right direction");
});
