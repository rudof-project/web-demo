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
  pgDiagram,
  pgschemaDiagram,
  shaclDiagram,
  isDiagram,
  diagramSource,
  diagramFile,
  pageLibraries,
  diagramOptions,
  optionSections,
} from "../../diagram-engine.js";
import { BASE_CONFIG } from "../../dctap.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const pkg = JSON.parse(read("package.json"));

function person() {
  const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
  rudof.readData(read("examples/inputs/rdf/person.ttl"), "turtle");
  rudof.readShex(read("examples/inputs/shex/person.shex"), "shexc");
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

// Since rudof 0.3.45, [viz] of the configuration says how the interactive
// pages place the nodes and draw the edges. The page has these options as
// JSON (diagramOptions).
describe("the options of the interactive pages", () => {
  const withViz = (viz) => {
    const rudof = new Rudof(RudofConfig.fromToml(`${BASE_CONFIG}\n${viz}`));
    rudof.readData(read("examples/inputs/rdf/person.ttl"), "turtle");
    rudof.readShex(read("examples/inputs/shex/person.shex"), "shexc");
    return rudof;
  };

  it("are the defaults of rudof without [viz]", () => {
    expect(diagramOptions(diagramSource(dataDiagram(person()), "d3"))).toEqual({
      layout: "force",
      graphvizEngine: null,
      graphvizUrl: null,
      edges: "straight",
      direction: "TB",
      spacing: 40,
      physics: true,
    });
  });

  it("are those of [viz], for data and schemas, with each engine", () => {
    const rudof = withViz('[viz]\nlayout = "radial"\nedges = "curved"\ndirection = "left_to_right"\nspacing = 90\n[viz.d3]\nphysics = false');
    for (const diagram of [dataDiagram(rudof), shexDiagram(rudof)]) {
      for (const engine of ["d3", "cytoscape", "jointjs"]) {
        expect(diagramOptions(diagramSource(diagram, engine)), engine).toMatchObject({ layout: "radial", graphvizEngine: "twopi", edges: "curved", direction: "LR", spacing: 90 });
      }
      // Only D3 has physics
      expect(diagramOptions(diagramSource(diagram, "d3")).physics).toBe(false);
      expect(diagramOptions(diagramSource(diagram, "cytoscape"))).not.toHaveProperty("physics");
    }
  });

  it.each([
    ["layered", "dot"],
    ["circular", "circo"],
    ["radial", "twopi"],
  ])("place the nodes with Graphviz for the %s layout (%s)", (layout, engine) => {
    const options = diagramOptions(diagramSource(dataDiagram(withViz(`[viz]\nlayout = "${layout}"`)), "cytoscape"));
    expect(options.graphvizEngine).toBe(engine);
    // The browser tests serve Graphviz from node_modules: its version must be
    // that of package.json
    const version = options.graphvizUrl.match(/\/npm\/@hpcc-js\/wasm-graphviz@([^/]+)\//)?.[1];
    expect(pkg.devDependencies["@hpcc-js/wasm-graphviz"]).toBe(version);
  });

  it("are none for a PlantUML diagram, or a page without them", () => {
    expect(diagramOptions(dataDiagram(person()).plantuml)).toBeNull();
    expect(diagramOptions("<!DOCTYPE html><p>x</p>")).toBeNull();
  });
});

// Options, in the tools of a diagram, opens only the settings that change it
// Since rudof 0.3.48, rudof draws property graphs (serializeData of pg
// data), PG-Schemas (serializePgschema) and SHACL shapes graphs
// (serializeShacl), with PlantUML and the interactive engines.
describe("the diagram of a property graph", () => {
  const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
  rudof.readData(read("examples/inputs/pg/person.pg"), "pg");
  const diagram = pgDiagram(rudof);

  it("has a box for each node and edge, with its labels and keys", () => {
    expect(diagram.kind).toBe("pg");
    expect(diagram.plantuml).toContain('class "alice : Person"');
    expect(diagram.plantuml).toContain('class "k1 : knows"');
    expect(diagram.plantuml).toContain("name: Alice");
  });

  it.each(["d3", "cytoscape", "jointjs"])("with %s, is an HTML page with the graph", (engine) => {
    const page = diagramSource(diagram, engine);
    expect(page).toMatch(/^<!DOCTYPE html>/);
    expect(page).toContain("alice : Person");
  });
});

describe("the diagram of a PG-Schema", () => {
  const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
  rudof.readPgschema(read("examples/inputs/pgschema/person.pgs"));
  const diagram = pgschemaDiagram(rudof);

  it("has a box for each node type and edge type", () => {
    expect(diagram.kind).toBe("pgschema");
    expect(diagram.plantuml).toContain('class "PersonType : Person"');
    expect(diagram.plantuml).toContain('class "KnowsType : knows"');
    expect(diagram.plantuml).toContain("OPTIONAL birthDate: DATE");
  });

  it.each(["d3", "cytoscape", "jointjs"])("with %s, is an HTML page with the schema", (engine) => {
    expect(diagramSource(diagram, engine)).toContain("PersonType : Person");
  });
});

describe("the diagram of a SHACL shapes graph", () => {
  const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
  rudof.readShacl(read("examples/inputs/shacl/person.ttl"), "turtle");
  const diagram = shaclDiagram(rudof);

  it("has a box for each shape, with its targets and property shapes", () => {
    expect(diagram.kind).toBe("shacl");
    expect(diagram.plantuml).toContain('class ":PersonShape"');
    expect(diagram.plantuml).toContain("targetClass=:Person");
    expect(diagram.plantuml).toContain(":name : xsd:string");
  });

  it.each(["d3", "cytoscape", "jointjs"])("with %s, is an HTML page with the shapes", (engine) => {
    expect(diagramSource(diagram, engine)).toContain(":PersonShape");
  });
});

describe("the settings of a diagram", () => {
  it("know whether it shows RDF data or a schema", () => {
    expect(dataDiagram(person()).kind).toBe("data");
    expect(shexDiagram(person()).kind).toBe("schema");
  });

  it("are the colors of RDF diagrams or the UML settings, and the layout of the diagrams", () => {
    // The layout, the edges, the direction and the spacing change the
    // PlantUML diagrams too
    for (const engine of ["plantuml", "d3", "cytoscape", "jointjs"]) {
      expect(optionSections("data", engine)).toEqual(["rdf-diagrams", "diagrams"]);
      expect(optionSections("schema", engine)).toEqual(["uml-diagrams", "diagrams"]);
    }
  });

  it("are those of both kinds before a diagram is drawn", () => {
    expect(optionSections(undefined, "plantuml")).toEqual(["rdf-diagrams", "uml-diagrams", "pg-diagrams", "shacl-diagrams", "diagrams"]);
  });

  it("are the settings of property graph diagrams for property graphs and PG-Schemas, and of SHACL diagrams for shapes graphs", () => {
    for (const engine of ["plantuml", "d3"]) {
      expect(optionSections("pg", engine)).toEqual(["pg-diagrams", "diagrams"]);
      expect(optionSections("pgschema", engine)).toEqual(["pg-diagrams", "diagrams"]);
      expect(optionSections("shacl", engine)).toEqual(["shacl-diagrams", "diagrams"]);
    }
  });

  it("change the diagrams of property graphs, PG-Schemas and SHACL shapes graphs", () => {
    const toml = `${BASE_CONFIG}\n[pg.visualization]\nshow_ids = false\n[pg.visualization.node_style]\nline_color = "black"\nline_thickness = 1\nbackground_color = "yellow"\nround_corner = 0\nline_style = "normal"\n[shacl.visualization.shape_style]\nline_color = "red"\nline_thickness = 1\nbackground_color = "light_gray"\nround_corner = 10\nline_style = "normal"\n`;
    const rudof = new Rudof(RudofConfig.fromToml(toml));
    rudof.readData(read("examples/inputs/pg/person.pg"), "pg");
    rudof.readPgschema(read("examples/inputs/pgschema/person.pgs"));
    rudof.readShacl(read("examples/inputs/shacl/person.ttl"), "turtle");
    const pg = pgDiagram(rudof).plantuml;
    expect(pg).not.toContain("alice : Person");
    expect(pg).toMatch(/\.pg_node \{\s*BackGroundColor Yellow/);
    expect(pgschemaDiagram(rudof).plantuml).not.toContain("PersonType : Person");
    expect(shaclDiagram(rudof).plantuml).toMatch(/\.shacl_shape \{\s*BackGroundColor LightGray/);
  });

  it("change the interactive pages too: the colors of RDF data and of UML", () => {
    const toml = `${BASE_CONFIG}\n[rdf.visualization.literal_style]\nline_color = "red"\nline_thickness = 1\nbackground_color = "yellow"\nround_corner = 0\n[shex2uml.class_skin]\nbackground_color = "light_green"\nborder_color = "red"\narrow_color = "blue"\n`;
    const rudof = new Rudof(RudofConfig.fromToml(toml));
    rudof.readData('prefix : <http://example.org/>\n:a :p "x" .', "turtle");
    rudof.readShex("prefix : <http://example.org/>\n:A { :p @:B }\n:B { :q . }", "shexc");
    expect(diagramSource(dataDiagram(rudof), "d3")).toContain('"fill":"yellow","stroke":"red"');
    expect(diagramSource(shexDiagram(rudof), "d3")).toContain('"fill":"lightgreen","stroke":"red"');
  });
});
