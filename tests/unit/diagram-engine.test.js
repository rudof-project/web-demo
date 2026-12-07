// The engines that draw the diagrams of the page (diagram-engine.js). PlantUML
// draws an image. Since rudof 0.3.44, rudof also writes interactive pages,
// drawn with D3, Cytoscape.js or JointJS. The tests use the version of rudof
// that the demo loads.

import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { Rudof, RudofConfig } from "@rudof/rudof";
import {
  ENGINES,
  DEFAULT_ENGINE,
  ENGINE_KEY,
  isInteractive,
  engineLabel,
  readEngine,
  storeEngine,
  dataDiagram,
  shexDiagram,
  isDiagram,
  diagramSource,
  diagramFile,
  pageLibraries,
} from "../../diagram-engine.js";
import { BASE_CONFIG } from "../../dctap.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const pkg = JSON.parse(read("package.json"));

function person() {
  const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
  rudof.readData(read("examples/person/data.ttl"), "turtle");
  rudof.readShex(read("examples/person/schema.shex"), "shexc");
  return rudof;
}

// A storage of the browser, in memory
function memoryStorage() {
  const items = new Map();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
}

describe("the engines of the diagrams", () => {
  it("are PlantUML (the default), D3, Cytoscape and JointJS", () => {
    expect(ENGINES).toEqual([
      ["plantuml", "PlantUML"],
      ["d3", "D3"],
      ["cytoscape", "Cytoscape"],
      ["jointjs", "JointJS"],
    ]);
    expect(DEFAULT_ENGINE).toBe("plantuml");
  });

  it("are interactive, except PlantUML", () => {
    expect(isInteractive("plantuml")).toBe(false);
    for (const engine of ["d3", "cytoscape", "jointjs"]) expect(isInteractive(engine)).toBe(true);
  });

  it("have labels", () => {
    expect(engineLabel("jointjs")).toBe("JointJS");
    expect(engineLabel("unknown")).toBe("PlantUML");
  });

  it("are kept by the browser, and are PlantUML when nothing or something unknown is kept", () => {
    const storage = memoryStorage();
    expect(readEngine(storage)).toBe("plantuml");
    storeEngine(storage, "cytoscape");
    expect(storage.getItem(ENGINE_KEY)).toBe("cytoscape");
    expect(readEngine(storage)).toBe("cytoscape");
    storage.setItem(ENGINE_KEY, "graphviz");
    expect(readEngine(storage)).toBe("plantuml");
    // Without storage (private windows)
    expect(readEngine(undefined)).toBe("plantuml");
    expect(() => storeEngine(undefined, "d3")).not.toThrow();
  });
});

describe("the diagram of RDF data", () => {
  const diagram = dataDiagram(person());

  it("is a diagram, with the PlantUML source", () => {
    expect(isDiagram(diagram)).toBe(true);
    expect(isDiagram("text")).toBe(false);
    expect(isDiagram(null)).toBe(false);
    expect(diagram.plantuml).toMatch(/^@startuml/);
    expect(diagramSource(diagram, "plantuml")).toBe(diagram.plantuml);
  });

  it.each([
    ["d3", "https://cdn.jsdelivr.net/npm/d3@"],
    ["cytoscape", "https://cdn.jsdelivr.net/npm/cytoscape@"],
    ["jointjs", "https://cdn.jsdelivr.net/npm/@joint/core@"],
  ])("with %s, is an HTML page that loads its library and has the data", (engine, library) => {
    const page = diagramSource(diagram, engine);
    expect(page).toMatch(/^<!DOCTYPE html>/);
    expect(pageLibraries(page)).toEqual([expect.stringMatching(new RegExp(`^${library.replace(/[.]/g, "\\.")}`))]);
    expect(page).toContain(":alice");
    expect(page).toContain(":carol");
  });
});

describe("the diagram of a ShEx schema", () => {
  it("has the shapes of the schema, with each engine", () => {
    const diagram = shexDiagram(person());
    expect(diagram.plantuml).toContain(":Person");
    for (const engine of ["d3", "cytoscape", "jointjs"]) expect(diagramSource(diagram, engine), engine).toContain(":Person");
  });

  it("can have only one shape", () => {
    const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
    rudof.readShex("prefix : <http://example.org/>\n:A { :p @:B }\n:B { :q . }\n:C { :r . }", "shexc");
    const diagram = shexDiagram(rudof, ":C");
    expect(diagramSource(diagram, "d3")).toContain(":C");
    expect(diagramSource(diagram, "d3")).not.toContain(":A");
  });
});

describe("the file of a diagram", () => {
  it("is an SVG image for PlantUML, and an HTML page for the other engines", () => {
    expect(diagramFile("rdf-data", "plantuml")).toEqual({ name: "rdf-data.svg", type: "image/svg+xml" });
    expect(diagramFile("rdf-data", "cytoscape")).toEqual({ name: "rdf-data-cytoscape.html", type: "text/html" });
  });
});

describe("the libraries of the interactive pages", () => {
  // The browser tests serve them from node_modules (tests/e2e/fixtures.js):
  // the versions that rudof loads must be those of package.json.
  it.each([
    ["d3", "d3"],
    ["cytoscape", "cytoscape"],
    ["jointjs", "@joint/core"],
  ])("%s: rudof loads %s at the version of package.json", (engine, name) => {
    const [url] = pageLibraries(diagramSource(dataDiagram(person()), engine));
    const version = url.match(new RegExp(`/npm/${name.replace("/", "\\/")}@([^/]+)/`))?.[1];
    expect(version, url).toBeDefined();
    expect(pkg.devDependencies[name]).toBe(version);
  });
});
