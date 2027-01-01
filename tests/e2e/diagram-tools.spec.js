// The tools of a diagram: Options (only the settings that change the
// diagram), Full screen, and the files (HTML, SVG and PNG). The interactive
// pages send their drawing to the demo (diagram-export.js).

import { readFile } from "node:fs/promises";
import { test, expect, open, setInput } from "./fixtures.js";

const frame = (page, box) => page.frameLocator(`${box} .diagram-image iframe`);
const drawWith = (page, box, engine) => page.locator(`${box} select.diagram-engine`).selectOption(engine);
const dialog = (page) => page.locator("#settings");
const shownSections = (page) => dialog(page).locator(".settings-fields > fieldset:visible > legend");
const LAYOUT = "Layout of the diagrams";

// Download, in the tools of a diagram, is a menu of the formats that its
// engine has
const downloadMenu = (box) => box.locator(".diagram-tools details.diagram-download");
const formatsOf = (box) => downloadMenu(box).locator(".menu-panel button:visible");

// Opens Download and chooses a format: the file, { name, body }
async function download(page, box, format) {
  const menu = downloadMenu(box);
  await menu.locator("summary").click();
  const [file] = await Promise.all([page.waitForEvent("download"), menu.getByRole("button", { name: format, exact: true }).click()]);
  // The menu closes
  await expect(menu).not.toHaveAttribute("open");
  return { name: file.suggestedFilename(), body: await readFile(await file.path()) };
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test.describe("Options of a diagram", () => {
  test("of RDF data shows the colors of RDF diagrams, and the options of interactive diagrams for D3", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-data-visualize").click();
    await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).locator("#settings-title")).toHaveText("Options of the diagram");
    await expect(shownSections(page)).toHaveText(["RDF diagrams", LAYOUT]);
    // Not the other settings of rudof
    await expect(dialog(page).locator(".settings-more")).toBeHidden();
    await expect(dialog(page).getByText("The configuration that rudof gets")).toBeHidden();
    await dialog(page).getByRole("button", { name: "Cancel" }).click();

    await drawWith(page, "#rdf-data-visual", "d3");
    await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
    await expect(shownSections(page)).toHaveText(["RDF diagrams", LAYOUT]);
    await page.locator("#setting-rdf-visualization-literal_style-background_color").selectOption("yellow");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect.poll(() => page.locator("#rdf-data-visual iframe").getAttribute("srcdoc")).toContain('"fill":"yellow"');

    // The gear of the header has all the settings
    await page.locator("#settings-open").click();
    await expect(dialog(page).locator("#settings-title")).toHaveText("Settings of rudof");
    await expect(shownSections(page).first()).toHaveText("General");
    expect(await shownSections(page).count()).toBeGreaterThan(5);
    await expect(dialog(page).locator(".settings-more")).toBeVisible();
  });

  test("of a ShEx schema shows the settings of UML diagrams", async ({ page }) => {
    await open(page, "#validate/shex");
    await page.locator("#shex-schema-visualize").click();
    await page.locator("#shex-schema-visual").getByRole("button", { name: "Options" }).click();
    await expect(shownSections(page)).toHaveText(["UML diagrams (from ShEx)", LAYOUT]);
    await dialog(page).getByRole("button", { name: "Cancel" }).click();
    await drawWith(page, "#shex-schema-visual", "jointjs");
    await page.locator("#shex-schema-visual").getByRole("button", { name: "Options" }).click();
    await expect(shownSections(page)).toHaveText(["UML diagrams (from ShEx)", LAYOUT]);
  });

  // rudof 0.3.53: the keywords and the operators of UML diagrams
  test("of a ShEx schema has the keywords and the operators, which change the diagram", async ({ page }) => {
    await open(page, "#validate/shex");
    await page.locator("#shex-schema").evaluate((textarea) => (textarea.value = "prefix : <http://example.org/>\n:Person CLOSED { :knows @:Person OR @:Org }\n:Org {}"));
    await page.locator("#shex-schema-visualize").click();
    const box = page.locator("#shex-schema-visual");
    await box.getByRole("button", { name: "Options" }).click();
    await expect(page.locator("#setting-shex2uml-collapse_expressions")).toBeChecked();
    await expect(page.locator("#setting-shex2uml-and-shape")).toHaveValue("hexagon");
    await expect(page.locator("#setting-shex2uml-keyword_color")).toHaveValue("#1F5F9F");
    await page.locator("#setting-shex2uml-keyword_color").selectOption("red");
    await page.locator("#setting-shex2uml-or-shape").selectOption("ellipse");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await box.getByRole("button", { name: "Show PlantUML source" }).click();
    await expect(box.locator(".visual-source")).toContainText("<color:Red>CLOSED</color>");
    await expect(box.locator(".visual-source")).toContainText('usecase "OR"');
  });

  test("Reset to defaults resets only the options shown", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#settings-open").click();
    await page.locator("#setting-rdf-pretty_json").uncheck();
    await page.locator("#setting-rdf-visualization-uri_style-line_color").selectOption("red");
    await dialog(page).getByRole("button", { name: "Save" }).click();

    await page.locator("#rdf-data-visualize").click();
    await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
    await expect(page.locator("#setting-rdf-visualization-uri_style-line_color")).toHaveValue("red");
    await dialog(page).getByRole("button", { name: "Reset to defaults" }).click();
    await expect(page.locator("#setting-rdf-visualization-uri_style-line_color")).toHaveValue("blue");
    await dialog(page).getByRole("button", { name: "Save" }).click();

    await page.locator("#settings-open").click();
    await expect(page.locator("#setting-rdf-pretty_json")).not.toBeChecked();
    await expect(page.locator("#setting-rdf-visualization-uri_style-line_color")).toHaveValue("blue");
  });
});

test.describe("Full screen", () => {
  test.use({ viewport: { width: 1200, height: 800 } });

  // The height of the drawing of D3 (its nodes and edges) in the frame
  const drawingHeight = async (page, box) => (await frame(page, box).locator("#diagram svg > g").first().boundingBox()).height;

  test("shows the diagram of an input on the whole window, and the interactive page fits it", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-data-visualize").click();
    await drawWith(page, "#rdf-data-visual", "d3");
    await expect(frame(page, "#rdf-data-visual").locator("svg text", { hasText: ":alice" }).first()).toBeVisible();
    const before = await drawingHeight(page, "#rdf-data-visual");

    await page.locator(":has(> #rdf-data-visual) > .field-head > .maximize").click();
    const iframe = page.locator("#rdf-data-visual iframe");
    await expect.poll(async () => (await iframe.boundingBox()).height).toBeGreaterThan(600);
    // The page fits the drawing to the new size
    await expect.poll(() => drawingHeight(page, "#rdf-data-visual")).toBeGreaterThan(before * 1.3);

    await page.keyboard.press("Escape");
    await expect.poll(async () => (await iframe.boundingBox()).height).toBeLessThan(600);
  });

  test("shows the diagram of a result on the whole window", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-result-format").selectOption("plantuml");
    await page.locator("#rdf-validate").click();
    await drawWith(page, "#rdf-result", "d3");
    await expect(frame(page, "#rdf-result").locator("svg text", { hasText: ":alice" }).first()).toBeVisible();
    const before = await drawingHeight(page, "#rdf-result");
    await page.locator(".field:has(#rdf-result) > .field-head > .maximize").click();
    await expect.poll(async () => (await page.locator("#rdf-result iframe").boundingBox()).height).toBeGreaterThan(600);
    await expect.poll(() => drawingHeight(page, "#rdf-result")).toBeGreaterThan(before * 1.3);
  });
});

test.describe("the files of a diagram", () => {
  test("Download is one menu with the formats of the engine", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-data-visualize").click();
    const box = page.locator("#rdf-data-visual");
    const menu = downloadMenu(box);
    await expect(menu.locator("summary")).toHaveText("Download");
    // Only one Download in the tools
    await expect(box.locator(".diagram-tools").getByText(/^Download/)).toHaveCount(1);
    await menu.locator("summary").click();
    await expect(formatsOf(box)).toHaveText(["SVG", "PNG"]);
    // Escape closes it
    await page.keyboard.press("Escape");
    await expect(menu).not.toHaveAttribute("open");

    for (const [engine, formats] of [["d3", ["HTML", "SVG", "PNG"]], ["jointjs", ["HTML", "SVG", "PNG"]], ["cytoscape", ["HTML", "PNG"]]]) {
      await drawWith(page, "#rdf-data-visual", engine);
      await menu.locator("summary").click();
      await expect(formatsOf(box), engine).toHaveText(formats);
      // A click outside closes it
      await page.locator("#rdf-data-visual .diagram-engine-label").click();
      await expect(menu).not.toHaveAttribute("open");
    }
  });

  test("D3: the HTML page, an SVG image and a PNG image of the drawing", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-data-visualize").click();
    await drawWith(page, "#rdf-data-visual", "d3");
    const box = page.locator("#rdf-data-visual");
    await expect(frame(page, "#rdf-data-visual").locator("svg text", { hasText: ":alice" }).first()).toBeVisible();

    const html = await download(page, box, "HTML");
    expect(html.name).toBe("rdf-data-d3.html");
    // The page of rudof, without the scripts of the demo
    expect(html.body.toString()).toMatch(/^<!DOCTYPE html>/);
    expect(html.body.toString()).not.toContain("rudof-demo-export");

    const svg = await download(page, box, "SVG");
    expect(svg.name).toBe("rdf-data-d3.svg");
    const text = svg.body.toString();
    expect(text).toMatch(/^<svg[^>]* viewBox="/);
    expect(text).toContain(":alice");
    // With the styles of the page
    expect(text).toContain("font-size:");

    const png = await download(page, box, "PNG");
    expect(png.name).toBe("rdf-data-d3.png");
    expect(png.body.subarray(0, 8)).toEqual(PNG);
    expect(png.body.length).toBeGreaterThan(5000);
  });

  test("JointJS: an SVG image of the drawing", async ({ page }) => {
    await open(page, "#validate/shex");
    await page.locator("#shex-schema-visualize").click();
    await drawWith(page, "#shex-schema-visual", "jointjs");
    await expect(frame(page, "#shex-schema-visual").locator("svg text", { hasText: ":Person" }).first()).toBeVisible();
    const svg = await download(page, page.locator("#shex-schema-visual"), "SVG");
    expect(svg.name).toBe("shex-schema-jointjs.svg");
    expect(svg.body.toString()).toContain(":Person");
  });

  test("Cytoscape: a PNG image of the whole graph", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-result-format").selectOption("plantuml");
    await page.locator("#rdf-validate").click();
    await drawWith(page, "#rdf-result", "cytoscape");
    await expect(frame(page, "#rdf-result").locator("canvas").first()).toBeVisible();
    const png = await download(page, page.locator("#rdf-result"), "PNG");
    expect(png.name).toBe("rdf-cytoscape.png");
    expect(png.body.subarray(0, 8)).toEqual(PNG);
    const html = await download(page, page.locator("#rdf-result"), "HTML");
    expect(html.name).toBe("rdf-cytoscape.html");
  });
});

// rudof 0.3.46 draws each RDF 1.2 triple term as one box, when the RDF diagrams
// have "Triple terms as boxes"
test("the triple terms are boxes by default, and Options can draw them as nodes", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", "prefix : <http://example.org/>\n:alice :knows :bob ~ :r {| :since 2020 |} .\n:carol :says <<( :bob :age 23 )>> .");
  await page.locator("#rdf-data-visualize").click();
  await drawWith(page, "#rdf-data-visual", "d3");
  const srcdoc = () => page.locator("#rdf-data-visual iframe").getAttribute("srcdoc");
  await expect.poll(srcdoc).toContain(":carol");
  // The page writes < as \u003c in its JSON
  expect(await srcdoc()).toContain('"label":"\\u003c\\u003c :alice :knows :bob \\u003e\\u003e","shape":"triple"');

  await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
  // The edges and the direction of each engine by default
  await expect(page.locator("#setting-viz-edges")).toHaveValue("");
  await expect(page.locator("#setting-viz-direction")).toHaveValue("");
  await expect(page.locator("#setting-rdf-visualization-embed_triple_terms")).toBeChecked();
  await page.locator("#setting-rdf-visualization-non_asserted_triple_term_style-line_style").selectOption("dotted");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect.poll(srcdoc).toContain('"lineStyle":"dotted"');

  // Off: a small node for each triple term
  await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
  await page.locator("#setting-rdf-visualization-embed_triple_terms").uncheck();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect.poll(srcdoc).not.toContain('"shape":"triple"');
  await expect(frame(page, "#rdf-data-visual").locator("svg text", { hasText: ":carol" }).first()).toBeVisible();
});

// rudof 0.3.47 can draw a reifier as the triple term that it reifies
test("Options of RDF data merges the reifiers with their triple terms", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", "prefix : <http://example.org/>\n:alice :knows :bob ~ :r {| :since 2020 |} .");
  await page.locator("#rdf-data-visualize").click();
  await drawWith(page, "#rdf-data-visual", "d3");
  const srcdoc = () => page.locator("#rdf-data-visual iframe").getAttribute("srcdoc");
  await expect.poll(srcdoc).toContain('"label":":r"');
  await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
  await expect(page.locator("#setting-rdf-visualization-merge_reifiers")).not.toBeChecked();
  await page.locator("#setting-rdf-visualization-merge_reifiers").check();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  // Reifiers on the border goes before it: the reifier stays on the border
  await expect.poll(srcdoc).toContain('"shape":"hexagon"');
  expect(await srcdoc()).toContain('"label":":r"');
  await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
  await page.locator("#setting-rdf-visualization-attach_reifiers").uncheck();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect.poll(srcdoc).not.toContain('"label":":r"');
  expect(await srcdoc()).toContain('"label":":since"');
  await expect(frame(page, "#rdf-data-visual").locator("svg text", { hasText: ":since" }).first()).toBeVisible();
});

// rudof 0.3.58: by default, a reifier is on the border of the box of its
// triple term, and numbers are short (2020, not "2020"^^xsd:integer)
test("the reifiers are on the border of their triple terms and the numbers are short, unless Options turns them off", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", "prefix : <http://example.org/>\n:alice :knows :bob ~ :r {| :since 2020 |} .");
  await page.locator("#rdf-data-visualize").click();
  await drawWith(page, "#rdf-data-visual", "d3");
  const srcdoc = () => page.locator("#rdf-data-visual iframe").getAttribute("srcdoc");
  await expect.poll(srcdoc).toContain('"label":"2020"');
  expect(await srcdoc()).toContain('"shape":"hexagon"');
  await expect(frame(page, "#rdf-data-visual").locator("svg text", { hasText: ":r" }).first()).toBeVisible();
  await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
  await expect(page.locator("#setting-rdf-visualization-attach_reifiers")).toBeChecked();
  await expect(page.locator("#setting-rdf-visualization-short_literals")).toBeChecked();
  await page.locator("#setting-rdf-visualization-attach_reifiers").uncheck();
  await page.locator("#setting-rdf-visualization-short_literals").uncheck();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect.poll(srcdoc).not.toContain('"shape":"hexagon"');
  expect(await srcdoc()).toContain('"label":"\\"2020\\"^^xsd:integer"');
  expect(await srcdoc()).toContain('"label":":r"');
});

// rudof 0.3.59: the predicates with their own triples can be nodes
test("Options of RDF data draws the described predicates as nodes", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", 'prefix : <http://example.org/>\nprefix rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n:alice :knows :bob .\n:knows rdfs:label "knows" .');
  await page.locator("#rdf-data-visualize").click();
  await drawWith(page, "#rdf-data-visual", "d3");
  const srcdoc = () => page.locator("#rdf-data-visual iframe").getAttribute("srcdoc");
  await expect.poll(srcdoc).toContain('"label":":knows"');
  expect(await srcdoc()).not.toContain('"shape":"text"');
  await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
  const menu = page.locator("#setting-rdf-visualization-predicate_nodes");
  await expect(menu).toHaveValue("none");
  await expect(menu.locator("option")).toHaveText(["No: labels of the arrows", "Only the predicates with their own triples", "All"]);
  await menu.selectOption("described");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect.poll(srcdoc).toContain('"label":":knows","shape":"text"');
});

// The pages of rudof have a help line ("Drag the boxes to move them…"). The
// frame does not show it. The file of Download HTML keeps it.
test("an interactive diagram has no help line", async ({ page }) => {
  await open(page, "#data/rdf");
  await page.locator("#rdf-data-visualize").click();
  for (const engine of ["d3", "cytoscape", "jointjs"]) {
    await drawWith(page, "#rdf-data-visual", engine);
    const srcdoc = () => page.locator("#rdf-data-visual iframe").getAttribute("srcdoc");
    await expect.poll(srcdoc, engine).toContain(":carol");
    expect(await srcdoc(), engine).not.toContain("Drag the boxes");
    await expect(frame(page, "#rdf-data-visual").locator("#help")).toHaveCount(0);
  }
  const { body } = await download(page, page.locator("#rdf-data-visual"), "HTML");
  expect(body.toString()).toContain("Drag the boxes");
});

// A small menu Layout in the tools of each diagram: the setting viz.layout,
// for D3, Cytoscape and JointJS (PlantUML does not read it)
test.describe("the menu Layout of a diagram", () => {
  const layout = (page, box) => page.locator(`${box} select.diagram-layout`);
  const srcdoc = (page, box) => () => page.locator(`${box} iframe`).getAttribute("srcdoc");

  test("draws the diagrams again with the layout, which the dialog and the browser keep", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-data-visualize").click();
    await drawWith(page, "#rdf-data-visual", "d3");
    const menu = layout(page, "#rdf-data-visual");
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAccessibleName("Layout");
    await expect(menu).toHaveValue("force");
    await expect(menu.locator("option")).toHaveText(["Force", "Layered", "Circular", "Radial"]);
    await expect.poll(srcdoc(page, "#rdf-data-visual")).toContain('"layout":"force"');
    await menu.selectOption("circular");
    await expect.poll(srcdoc(page, "#rdf-data-visual")).toContain('"layout":"circular"');
    // The same setting as in Options
    await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
    await expect(page.locator("#setting-viz-layout")).toHaveValue("circular");
    await dialog(page).getByRole("button", { name: "Cancel" }).click();
    // All the menus show it, and the browser keeps it
    await page.reload();
    await page.locator("#rdf-data-visualize").click();
    await expect(layout(page, "#rdf-data-visual")).toHaveValue("circular");
    await expect.poll(srcdoc(page, "#rdf-data-visual")).toContain('"layout":"circular"');
    await expect(layout(page, "#shex-schema-visual")).toHaveValue("circular");
  });

  test("follows the layout of Options", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-data-visualize").click();
    await drawWith(page, "#rdf-data-visual", "cytoscape");
    await page.locator("#rdf-data-visual").getByRole("button", { name: "Options" }).click();
    await page.locator("#setting-viz-layout").selectOption("layered");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(layout(page, "#rdf-data-visual")).toHaveValue("layered");
  });

  test("is hidden for PlantUML", async ({ page }) => {
    await open(page, "#data/rdf");
    await page.locator("#rdf-data-visualize").click();
    await drawWith(page, "#rdf-data-visual", "plantuml");
    await expect(layout(page, "#rdf-data-visual")).toBeHidden();
    await drawWith(page, "#rdf-data-visual", "jointjs");
    await expect(layout(page, "#rdf-data-visual")).toBeVisible();
  });
});
