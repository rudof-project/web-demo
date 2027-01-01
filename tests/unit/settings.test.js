// The settings of rudof (settings.js): their values, the configuration they
// make, which rudof reads, and how the browser keeps them.

import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parse } from "smol-toml";
import { Rudof, RudofConfig } from "@rudof/rudof";
import {
  SETTINGS,
  ALL_SETTINGS,
  settingValue,
  settingsConfig,
  configWithSettings,
  settingsEndpoints,
  pageSetting,
  mergeConfig,
  loadSettings,
  saveSettings,
  changedCount,
  emptySettings,
  withSetting,
  settingOptions,
  SETTINGS_KEY,
  PAGE_DEFAULTS,
  GROUPS,
} from "../../settings.js";
import { BASE_CONFIG, dctapConfig } from "../../dctap.js";
import { exampleText } from "../../examples.js";

const setting = (key) => ALL_SETTINGS.find((s) => s.key === key);

// A storage of the browser, in memory
function memoryStorage() {
  const items = new Map();
  return {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, String(v)),
    removeItem: (k) => items.delete(k),
    items,
  };
}

describe("SETTINGS", () => {
  it("has sections of settings with unique keys, labels and defaults", () => {
    const keys = ALL_SETTINGS.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const section of SETTINGS) expect(section.title).toBeTruthy();
    for (const s of ALL_SETTINGS) {
      expect(s.label, s.key).toBeTruthy();
      expect(["boolean", "number", "text", "iri", "iris", "char", "select"]).toContain(s.type);
      if (s.type === "select") expect(s.options.map(([v]) => v)).toContain(s.default);
    }
  });

  it("are all read by rudof, with values that are not the defaults", () => {
    const values = {};
    for (const s of ALL_SETTINGS) {
      values[s.key] = s.type === "boolean" ? !s.default : s.type === "select" ? s.options.at(-1)[0] : s.type === "number" ? 10 : s.type === "char" ? ";" : s.type === "iri" ? "http://example.org/" : s.type === "iris" ? ["http://example.org/label"] : "x";
    }
    const toml = configWithSettings(BASE_CONFIG, { values, toml: "" });
    expect(() => new Rudof(RudofConfig.fromToml(toml))).not.toThrow();
  });
});

describe("settingValue", () => {
  it("reads numbers, characters and IRIs, and says what is wrong", () => {
    expect(settingValue(setting("shex_validator.max_steps"), "100")).toBe(100);
    expect(settingValue(setting("shex_validator.max_steps"), " ")).toBe("");
    expect(() => settingValue(setting("shex_validator.max_steps"), "abc")).toThrow(/whole number/);
    expect(() => settingValue(setting("tap.delimiter"), ";;")).toThrow(/one character/);
    expect(settingValue(setting("tap.delimiter"), ";")).toBe(";");
    expect(() => settingValue(setting("base_iri"), "not an iri")).toThrow(/not an IRI/);
    expect(settingValue(setting("base_iri"), " http://example.org/ ")).toBe("http://example.org/");
    expect(settingValue(setting("rdf.pretty_json"), false)).toBe(false);
    // IRIs, or prefixed names of common prefixes
    expect(settingValue(setting("shex2uml.annotation_label"), "rdfs:label, <http://example.org/name>  skos:prefLabel")).toEqual([
      "http://www.w3.org/2000/01/rdf-schema#label",
      "http://example.org/name",
      "http://www.w3.org/2004/02/skos/core#prefLabel",
    ]);
    expect(settingValue(setting("shex2uml.annotation_label"), " ")).toEqual([]);
    expect(() => settingValue(setting("shex2uml.annotation_label"), "unknown:label")).toThrow(/not an IRI/);
  });
});

describe("settingsConfig", () => {
  it("has only the settings that are not the defaults, and the defaults of the page that are not those of rudof", () => {
    // The page always writes attach_reifiers: unset, rudof has the opposite
    // of merge_reifiers, and not what the dialog shows
    expect(PAGE_DEFAULTS).toEqual({ rdf: { visualization: { attach_reifiers: true } } });
    expect(settingsConfig(emptySettings())).toEqual(PAGE_DEFAULTS);
    expect(settingsConfig({ values: { "rdf.pretty_json": true, "shex_validator.max_steps": "" }, toml: "" })).toEqual(PAGE_DEFAULTS);
    expect(settingsConfig({ values: { "shex_validator.max_steps": 5 }, toml: "" })).toEqual({ ...PAGE_DEFAULTS, shex_validator: { max_steps: 5 } });
  });

  it("gives the base IRI to the sections that read IRIs", () => {
    expect(settingsConfig({ values: { base_iri: "http://example.org/" }, toml: "" })).toEqual({
      rdf: { base_iri: "http://example.org/", ...PAGE_DEFAULTS.rdf },
      shex: { base_iri: "http://example.org/" },
      service: { base_iri: "http://example.org/" },
    });
  });

  it("writes the three colors of shapes together", () => {
    expect(settingsConfig({ values: { "shex2uml.class_skin.border_color": "red" }, toml: "" }).shex2uml.class_skin).toEqual({
      background_color: "light_blue",
      border_color: "red",
      arrow_color: "black",
    });
  });

  it("writes the styles of RDF diagrams whole, with the defaults of rudof", () => {
    const config = settingsConfig({ values: { "rdf.visualization.literal_style.background_color": "light_green" }, toml: "" });
    expect(config.rdf.visualization).toEqual({ ...PAGE_DEFAULTS.rdf?.visualization, literal_style: { line_color: "black", line_thickness: 1, background_color: "light_green", round_corner: 0 } });
    const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values: { "rdf.visualization.literal_style.background_color": "light_green" }, toml: "" })));
    rudof.readData('<http://example.org/a> <http://example.org/b> "c" .', "turtle");
    expect(rudof.serializeData("plantuml")).toMatch(/\.literal \{\n\s*BackGroundColor LightGreen\n\s*LineThickness 1\n/);
  });

  it("labels shapes with the properties of the labels", () => {
    const values = { "shex2uml.replace_iri": true, "shex2uml.annotation_label": ["http://www.w3.org/2004/02/skos/core#prefLabel"] };
    const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values, toml: "" })));
    rudof.readShex('prefix : <http://example.org/>\nprefix skos: <http://www.w3.org/2004/02/skos/core#>\n:P { :name . } // skos:prefLabel "A person"');
    expect(rudof.serializeCurrentShex("plantuml")).toContain('class "A person"');
  });

  it("puts the TOML over the fields", () => {
    const config = settingsConfig({ values: { "shex2uml.direction": "left_to_right" }, toml: '[shex2uml]\nline_type = "polyline"\ndirection = "top_to_bottom"\n' });
    expect(config.shex2uml).toEqual({ direction: "top_to_bottom", line_type: "polyline" });
  });
});

describe("configWithSettings", () => {
  it("puts the settings over the configuration of an operation", () => {
    const dctap = dctapConfig("PREFIX : <http://example.org/>");
    const toml = configWithSettings(dctap, { values: { base_iri: "http://other.example/", "tap.delimiter": ";" }, toml: "" });
    const config = parse(toml);
    expect(config.rdf.base_iri).toBe("http://other.example/");
    expect(config.tap.delimiter).toBe(";");
    // What the operation sets and the settings do not
    expect(config.tap2shex.prefixmap[""]).toBe("http://example.org/");
    expect(() => RudofConfig.fromToml(toml)).not.toThrow();
  });

  it("changes what rudof does", () => {
    const toml = configWithSettings(BASE_CONFIG, { values: { "shex2sparql.this_variable_name": "node" }, toml: "" });
    const rudof = new Rudof(RudofConfig.fromToml(toml));
    rudof.readShex("prefix : <http://example.org/>\n:P { :name . }");
    expect(rudof.convertSchemas(rudof.serializeCurrentShex("shexj"), "shex", "sparql", "shexj", "internal")).toContain("?node :name");
  });

  it("merges tables, and replaces values", () => {
    expect(mergeConfig({ a: { b: 1, c: 2 }, d: [1] }, { a: { c: 3 }, d: [2] })).toEqual({ a: { b: 1, c: 3 }, d: [2] });
  });
});

describe("settingsEndpoints", () => {
  it("are the endpoints of the TOML, with their prefixes", () => {
    const toml = '[rdf.endpoints.Mine]\nname = "My endpoint"\nquery_url = "https://mine.example/sparql"\n[rdf.endpoints.Mine.prefixmap]\nmine = "http://mine.example/"\n[rdf.endpoints.Bad]\nname = "No URL"\n';
    expect(settingsEndpoints({ values: {}, toml })).toEqual([["My endpoint", "https://mine.example/sparql", [["mine", "http://mine.example/"]], {}]]);
    expect(settingsEndpoints(emptySettings())).toEqual([]);
  });

  it("have the limits of their requests", () => {
    const toml = '[rdf.endpoints.Mine]\nquery_url = "https://mine.example/sparql"\nmin_request_interval_ms = 0\nmax_nodes_per_query = 5\nmax_concurrent_requests = "many"\n';
    expect(settingsEndpoints({ values: {}, toml })[0][3]).toEqual({ min_request_interval_ms: 0, max_nodes_per_query: 5 });
  });
});

describe("the settings of endpoints", () => {
  it("are in [rdf] of the configuration, and empty is the default of rudof", () => {
    const values = { "rdf.min_request_interval_ms": 0, "rdf.max_concurrent_requests": 4, "rdf.max_nodes_per_query": "" };
    expect(settingsConfig({ values }).rdf).toEqual({ ...PAGE_DEFAULTS.rdf, min_request_interval_ms: 0, max_concurrent_requests: 4 });
    expect(new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values })))).toBeTruthy();
  });

  it("need at least one request at a time and one node in a query", () => {
    expect(() => settingValue(setting("rdf.max_concurrent_requests"), "0")).toThrow(/whole number from 1/);
    expect(() => settingValue(setting("rdf.max_nodes_per_query"), "0")).toThrow(/whole number from 1/);
    expect(settingValue(setting("rdf.min_request_interval_ms"), "0")).toBe(0);
  });

  it("of SHACL are in [shacl], over the options of the SHACL tab", () => {
    const values = { "shacl.fetch_strategy": "by-shape", "shacl.prefetch_batch_size": 10, "shacl.prefetch_max_rounds": "" };
    expect(settingsConfig({ values }).shacl).toEqual({ fetch_strategy: "by-shape", prefetch_batch_size: 10 });
    const config = parse(configWithSettings(`${BASE_CONFIG}\n[shacl]\nstore_errors = true\n`, { values }));
    expect(config.shacl).toEqual({ store_errors: true, fetch_strategy: "by-shape", prefetch_batch_size: 10 });
    expect(new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values })))).toBeTruthy();
    // The default is not written
    expect(settingsConfig({ values: { "shacl.fetch_strategy": "on-demand" } })).toEqual(PAGE_DEFAULTS);
    expect(() => settingValue(setting("shacl.prefetch_batch_size"), "0")).toThrow(/whole number from 1/);
  });

  it("have the strategy of the page, which is not in the configuration of rudof", () => {
    const values = { endpoint_strategy: "dereference" };
    expect(settingsConfig({ values })).toEqual(PAGE_DEFAULTS);
    expect(pageSetting({ values }, "endpoint_strategy")).toBe("dereference");
    expect(pageSetting(emptySettings(), "endpoint_strategy")).toBe("sparql");
  });
});

// Since rudof 0.3.45, [viz] says how the interactive diagrams (D3, Cytoscape,
// JointJS) place the nodes and draw the edges
describe("the sections of the settings of diagrams", () => {
  it("have ids, for Options of the diagrams", () => {
    const ids = Object.fromEntries(SETTINGS.filter((s) => s.id).map((s) => [s.id, s.settings.map((x) => x.key)]));
    expect(ids["rdf-diagrams"]).toContain("rdf.visualization.literal_style.background_color");
    expect(ids["uml-diagrams"]).toContain("shex2uml.direction");
    expect(ids.diagrams).toContain("viz.layout");
  });
});

// Since rudof 0.3.46, [rdf.visualization] can draw each RDF 1.2 triple term
// as one box (embed_triple_terms), with its own style and outline
describe("the settings of the triple terms of RDF diagrams", () => {
  const DATA = "prefix : <http://example.org/>\n:alice :knows :bob ~ :r {| :since 2020 |} .\n:carol :says <<( :bob :age 23 )>> .";
  const page = (values) => {
    const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values })));
    rudof.readData(DATA, "turtle");
    return JSON.parse(rudof.serializeData("html", "d3").match(/<script id="rudof-diagram-data" type="application\/json">([^<]*)<\/script>/)[1]);
  };
  const boxes = (diagram) => diagram.nodes.filter((n) => n.shape === "triple");

  it("are in the section of RDF diagrams", () => {
    const keys = SETTINGS.find((s) => s.id === "rdf-diagrams").settings.map((s) => s.key);
    for (const key of [
      "rdf.visualization.embed_triple_terms",
      "rdf.visualization.merge_reifiers",
      "rdf.visualization.attach_reifiers",
      "rdf.visualization.short_literals",
      "rdf.visualization.predicate_nodes",
      "rdf.visualization.asserted_triple_term_outline",
      "rdf.visualization.non_asserted_triple_term_outline",
      "rdf.visualization.asserted_triple_term_style.background_color",
      "rdf.visualization.asserted_triple_term_style.line_color",
      "rdf.visualization.asserted_triple_term_style.line_style",
      "rdf.visualization.non_asserted_triple_term_style.background_color",
      "rdf.visualization.non_asserted_triple_term_style.line_color",
      "rdf.visualization.non_asserted_triple_term_style.line_style",
      "rdf.visualization.asserted_triple_shape",
      "rdf.visualization.unasserted_triple_shape",
    ]) {
      expect(keys, key).toContain(key);
    }
    // On in the page and in rudof (since 0.3.58)
    expect(setting("rdf.visualization.embed_triple_terms").default).toBe(true);
    expect(setting("rdf.visualization.short_literals").default).toBe(true);
    // The reifiers are on the border of their triple terms, as in rudof
    expect(setting("rdf.visualization.attach_reifiers").default).toBe(true);
    expect(setting("rdf.visualization.merge_reifiers").default).toBe(false);
    expect(setting("rdf.visualization.unasserted_triple_shape").default).toBe("cloud");
    expect(setting("rdf.visualization.asserted_triple_shape").default).toBe("rectangle");
    // The color of rudof 0.3.46
    expect(setting("rdf.visualization.non_asserted_triple_term_style.background_color").options.map(([v]) => v)).toContain("light_gray");
  });

  it("write the style of a box whole, with the defaults of rudof", () => {
    const config = settingsConfig({ values: { "rdf.visualization.non_asserted_triple_term_style.line_style": "dotted" } });
    expect(config.rdf.visualization.non_asserted_triple_term_style).toEqual({ line_color: "gray", line_thickness: 1, background_color: "light_gray", round_corner: 10, line_style: "dotted" });
  });

  it("draw the triple terms as boxes by default, and as nodes when it is off", () => {
    expect(boxes(page({})).map((b) => b.label)).toEqual(["<< :alice :knows :bob >>", "<< :bob :age 23 >>"]);
    // On is the default of rudof 0.3.58: off is written
    expect(settingsConfig({ values: {} }).rdf?.visualization?.embed_triple_terms).toBeUndefined();
    const off = { "rdf.visualization.embed_triple_terms": false, "rdf.visualization.merge_reifiers": false };
    expect(settingsConfig({ values: off })).toEqual({ rdf: { visualization: { embed_triple_terms: false, attach_reifiers: true } } });
    expect(boxes(page({ "rdf.visualization.embed_triple_terms": false }))).toEqual([]);
  });

  // rudof 0.3.47. Off by default, as in rudof.
  it("draw a reifier as the triple term that it reifies, when Merge reifiers is on", () => {
    expect(setting("rdf.visualization.merge_reifiers").default).toBe(false);
    const labels = (values) => page(values).nodes.map((n) => n.label);
    for (const embed of [true, false]) {
      expect(labels({ "rdf.visualization.embed_triple_terms": embed }), `embedded: ${embed}`).toContain(":r");
      // Reifiers on the border goes before it, thus it is off
      const merged = page({ "rdf.visualization.embed_triple_terms": embed, "rdf.visualization.merge_reifiers": true, "rdf.visualization.attach_reifiers": false });
      expect(merged.nodes.map((n) => n.label), `embedded: ${embed}`).not.toContain(":r");
      // :since starts at the triple term
      const since = merged.edges.find((e) => e.label === ":since");
      expect(merged.nodes.find((n) => n.id === since.source).label).toMatch(/:alice :knows :bob|^\s*$/);
    }
    expect(settingsConfig({ values: {} }).rdf.visualization.merge_reifiers).toBeUndefined();
    expect(settingsConfig({ values: { "rdf.visualization.merge_reifiers": true } }).rdf.visualization).toEqual({ merge_reifiers: true, attach_reifiers: true });
  });

  // rudof 0.3.58: a reifier is a small hexagon on the border of the box of
  // its triple term. On by default, as in rudof.
  it("draw a reifier on the border of its triple term by default", () => {
    const reifier = (values) => page(values).nodes.find((n) => n.label === ":r");
    expect(reifier({}).shape).toBe("hexagon");
    expect(reifier({}).attachedTo).toBeTruthy();
    // Off: a node with an arrow reifies
    const off = { "rdf.visualization.attach_reifiers": false };
    expect(reifier(off).shape).not.toBe("hexagon");
    expect(reifier(off).attachedTo).toBeFalsy();
    expect(settingsConfig({ values: off }).rdf.visualization).toEqual({ attach_reifiers: false });
    expect(settingsConfig({ values: {} }).rdf.visualization).toEqual({ attach_reifiers: true });
  });

  // The diagram follows the dialog: with Reifiers as their triple terms on
  // too, the reifiers stay on the border. rudof has attach_reifiers = false
  // when the configuration has only merge_reifiers = true.
  it("draw the reifiers on the border when Reifiers as their triple terms is on too", () => {
    const TWO = 'prefix : <http://example.org/>\n:timbl :employer :CERN {| :start 1984 ; :end 1994 |} {| :start 1980 ; :end 1980 |} .';
    const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values: { "rdf.visualization.merge_reifiers": true } })));
    rudof.readData(TWO, "turtle");
    const diagram = JSON.parse(rudof.serializeData("html", "d3").match(/<script id="rudof-diagram-data" type="application\/json">([^<]*)<\/script>/)[1]);
    const reifiers = diagram.nodes.filter((n) => n.shape === "hexagon" && n.attachedTo);
    expect(reifiers).toHaveLength(2);
    expect(diagram.edges.filter((e) => e.label === "reifies")).toEqual([]);
  });

  // rudof 0.3.59: a predicate can be a node, between the subject and the
  // object. "described": only the predicates with their own triples.
  it("draw the predicates as nodes, with Predicates as nodes", () => {
    const DESCRIBED = 'prefix : <http://example.org/>\nprefix rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n:alice :knows :bob .\n:knows rdfs:label "knows" .\n:alice a :Person .';
    const diagram = (values) => {
      const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values })));
      rudof.readData(DESCRIBED, "turtle");
      return JSON.parse(rudof.serializeData("html", "d3").match(/<script id="rudof-diagram-data" type="application\/json">([^<]*)<\/script>/)[1]);
    };
    const predicates = (values) => diagram(values).nodes.filter((n) => n.shape === "text").map((n) => n.label);
    expect(setting("rdf.visualization.predicate_nodes").default).toBe("none");
    expect(setting("rdf.visualization.predicate_nodes").options.map(([v]) => v)).toEqual(["none", "described", "all"]);
    expect(settingsConfig({ values: {} }).rdf.visualization.predicate_nodes).toBeUndefined();
    expect(predicates({})).toEqual([]);
    expect(predicates({ "rdf.visualization.predicate_nodes": "described" })).toEqual([":knows"]);
    expect(predicates({ "rdf.visualization.predicate_nodes": "all" })).toContain("rdfs:label");
    expect(settingsConfig({ values: { "rdf.visualization.predicate_nodes": "described" } }).rdf.visualization).toEqual({ attach_reifiers: true, predicate_nodes: "described" });
  });

  // rudof 0.3.58: 23, and not "23"^^xsd:integer
  it("draw numbers and booleans in their short form, unless Short literals is off", () => {
    const labels = (values) => page(values).nodes.map((n) => n.label);
    expect(labels({})).toContain("2020");
    expect(settingsConfig({ values: {} }).rdf?.visualization?.short_literals).toBeUndefined();
    const long = { "rdf.visualization.short_literals": false };
    expect(labels(long)).toContain('"2020"^^xsd:integer');
    expect(settingsConfig({ values: long }).rdf.visualization.short_literals).toBe(false);
  });

  it("draw the triple terms as boxes, with their style", () => {
    const values = {
      "rdf.visualization.non_asserted_triple_term_outline": "cloud",
      "rdf.visualization.non_asserted_triple_term_style.line_color": "red",
      "rdf.visualization.asserted_triple_term_style.background_color": "yellow",
    };
    const [asserted, quoted] = boxes(page(values));
    expect(asserted).toMatchObject({ label: "<< :alice :knows :bob >>", outline: "rectangle", fill: "yellow", stroke: "blue" });
    expect(quoted).toMatchObject({ outline: "cloud", stroke: "red", lineStyle: "dashed" });
  });
});

// Since rudof 0.3.48, rudof draws property graphs and PG-Schemas
// ([pg.visualization]) and SHACL shapes graphs ([shacl.visualization])
describe("the settings of property graph and SHACL diagrams", () => {
  const ex = (name) => readFileSync(new URL(`../../examples/inputs/${name}`, import.meta.url), "utf8");
  const rudofWith = (values) => {
    const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values })));
    rudof.readData(ex("pg/person.pg"), "pg");
    rudof.readPgschema(ex("pgschema/person.pgs"));
    rudof.readShacl(ex("shacl/person.ttl"), "turtle");
    return rudof;
  };

  it("are sections, with the colors and lines of the boxes, and the identifiers", () => {
    const keys = (id) => SETTINGS.find((s) => s.id === id).settings.map((s) => s.key);
    expect(keys("pg-diagrams")).toEqual([
      "pg.visualization.show_ids",
      "pg.visualization.node_style.background_color",
      "pg.visualization.node_style.line_color",
      "pg.visualization.node_style.line_style",
      "pg.visualization.edge_style.background_color",
      "pg.visualization.edge_style.line_color",
      "pg.visualization.edge_style.line_style",
    ]);
    expect(keys("shacl-diagrams")).toEqual([
      "shacl.visualization.shape_style.background_color",
      "shacl.visualization.shape_style.line_color",
      "shacl.visualization.shape_style.line_style",
      "shacl.visualization.logical_style.background_color",
      "shacl.visualization.logical_style.line_color",
      "shacl.visualization.logical_style.line_style",
    ]);
    // The defaults of rudof
    expect(setting("pg.visualization.show_ids").default).toBe(true);
    expect(GROUPS["pg.visualization.node_style"]).toEqual({ line_color: "blue", line_thickness: 1, background_color: "light_blue", round_corner: 0, line_style: "normal" });
    expect(GROUPS["pg.visualization.edge_style"]).toEqual({ line_color: "red", line_thickness: 1, background_color: "light_coral", round_corner: 0, line_style: "normal" });
    expect(GROUPS["shacl.visualization.shape_style"]).toEqual({ line_color: "green", line_thickness: 1, background_color: "light_green", round_corner: 0, line_style: "normal" });
    expect(GROUPS["shacl.visualization.logical_style"]).toEqual({ line_color: "black", line_thickness: 1, background_color: "white", round_corner: 0, line_style: "normal" });
  });

  it("are not in the configuration when they are the defaults", () => {
    const config = settingsConfig({ values: {} });
    expect(config.pg).toBeUndefined();
    expect(config.shacl?.visualization).toBeUndefined();
  });

  it("change the diagrams of property graphs, PG-Schemas and shapes graphs", () => {
    const defaults = rudofWith({});
    expect(defaults.serializeData("plantuml")).toContain('class "alice : Person"');
    const rudof = rudofWith({
      "pg.visualization.show_ids": false,
      "pg.visualization.edge_style.background_color": "yellow",
      "shacl.visualization.shape_style.line_style": "dashed",
    });
    const pg = rudof.serializeData("plantuml");
    expect(pg).not.toContain("alice : Person");
    expect(pg).toContain('class "Person"');
    expect(pg).toMatch(/\.pg_edge \{\s*BackGroundColor Yellow/);
    expect(rudof.serializePgschema("plantuml")).not.toContain("PersonType : Person");
    expect(rudof.serializeShacl("plantuml")).not.toBe(defaults.serializeShacl("plantuml"));
    expect(settingsConfig({ values: { "pg.visualization.show_ids": false } })).toEqual({ ...PAGE_DEFAULTS, pg: { visualization: { show_ids: false } } });
  });
});

describe("the settings of interactive diagrams", () => {
  const section = SETTINGS.find((s) => s.id === "diagrams");

  it("are a section, with the layout, the edges, the direction, the spacing and the physics of D3", () => {
    expect(section.settings.map((s) => s.key)).toEqual(["viz.layout", "viz.edges", "viz.direction", "viz.spacing", "viz.d3.physics"]);
    expect(setting("viz.layout").options.map(([v]) => v)).toEqual(["force", "layered", "circular", "radial"]);
    // Since rudof 0.3.46, the edges and the direction are unset by default:
    // each engine and kind of diagram has its own default
    expect(setting("viz.edges").options.map(([v]) => v)).toEqual(["", "straight", "curved", "spline", "polyline", "orthogonal"]);
    expect(setting("viz.direction").options.map(([v]) => v)).toEqual(["", "top_to_bottom", "left_to_right"]);
    expect(setting("viz.layout").default).toBe("force");
    expect(setting("viz.edges").default).toBe("");
    expect(setting("viz.direction").default).toBe("");
    expect(setting("viz.d3.physics").default).toBe(true);
    expect(() => settingValue(setting("viz.spacing"), "0")).toThrow(/whole number from 1/);
  });

  it("are in [viz] of the configuration, only when they are not the defaults", () => {
    expect(settingsConfig({ values: { "viz.layout": "force", "viz.edges": "", "viz.direction": "", "viz.spacing": "", "viz.d3.physics": true } }).viz).toBeUndefined();
    // A value that was the default before rudof 0.3.46 is written
    expect(settingsConfig({ values: { "viz.edges": "straight" } }).viz).toEqual({ edges: "straight" });
    const values = { "viz.layout": "layered", "viz.edges": "orthogonal", "viz.direction": "left_to_right", "viz.spacing": 80, "viz.d3.physics": false };
    expect(settingsConfig({ values }).viz).toEqual({ layout: "layered", edges: "orthogonal", direction: "left_to_right", spacing: 80, d3: { physics: false } });
  });

  it("change the pages that rudof writes", () => {
    const values = { "viz.layout": "circular", "viz.edges": "spline", "viz.direction": "left_to_right", "viz.spacing": 70, "viz.d3.physics": false };
    const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values })));
    rudof.readData("prefix : <http://example.org/>\n:a :p :b .", "turtle");
    const page = rudof.serializeData("html", "d3");
    const options = JSON.parse(page.match(/<script id="rudof-diagram-options" type="application\/json">([^<]*)<\/script>/)[1]);
    expect(options).toMatchObject({ layout: "circular", graphvizEngine: "circo", edges: "spline", direction: "LR", spacing: 70, physics: false });
  });
});

describe("the settings that the browser keeps", () => {
  it("keeps only what differs from the defaults, and forgets the rest", () => {
    const storage = memoryStorage();
    saveSettings(storage, { values: { "rdf.pretty_json": true, "shex2uml.direction": "left_to_right" }, toml: "" });
    expect(JSON.parse(storage.getItem(SETTINGS_KEY))).toEqual({ values: { "shex2uml.direction": "left_to_right" }, toml: "" });
    expect(loadSettings(storage)).toEqual({ values: { "shex2uml.direction": "left_to_right" }, toml: "" });
    expect(changedCount(loadSettings(storage))).toBe(1);
    saveSettings(storage, emptySettings());
    expect(storage.items.has(SETTINGS_KEY)).toBe(false);
  });

  it("are the defaults when the browser has none, or can't read them", () => {
    expect(loadSettings(undefined)).toEqual(emptySettings());
    const storage = memoryStorage();
    storage.setItem(SETTINGS_KEY, "not JSON");
    expect(loadSettings(storage)).toEqual(emptySettings());
    storage.setItem(SETTINGS_KEY, JSON.stringify({ values: { unknown: 1 }, toml: "x = 1" }));
    expect(loadSettings(storage)).toEqual({ values: {}, toml: "x = 1" });
  });
});

// Since rudof 0.3.53, the UML diagrams of ShEx have nodes for AND, OR, NOT
// and the groups of properties (EACH OF, ONE OF), and keywords in color.
// [shex2uml] has collapse_expressions, max_collapsed_operands and
// keyword_color, and the tables and, or, not and group, which rudof reads
// key by key (the other keys keep their defaults). Since rudof 0.3.56, the
// table reifiers is the node {| |} of a triple with reifiers (RDF 1.2).
describe("the settings of the operators of UML diagrams", () => {
  const SCHEMA = `prefix : <http://example.org/>
prefix xsd: <http://www.w3.org/2001/XMLSchema#>
:Person CLOSED { :name xsd:string OR xsd:integer ; :knows @:Person OR @:Org * }
:Org { :name xsd:string }
:Employee @:Person AND { :salary xsd:decimal }
:Other NOT @:Person`;
  const uml = (values) => {
    const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values })));
    rudof.readShex(SCHEMA, "shexc");
    return rudof.serializeCurrentShex("plantuml");
  };
  const OPERATORS = ["and", "or", "not", "group", "reifiers"];

  it("are in the section of UML diagrams, with the defaults of rudof", () => {
    const keys = SETTINGS.find((s) => s.id === "uml-diagrams").settings.map((s) => s.key);
    expect(keys).toEqual(expect.arrayContaining([
      "shex2uml.collapse_expressions",
      "shex2uml.max_collapsed_operands",
      "shex2uml.keyword_color",
      ...OPERATORS.flatMap((op) => [`shex2uml.${op}.shape`, `shex2uml.${op}.background_color`]),
    ]));
    expect(setting("shex2uml.collapse_expressions").default).toBe(true);
    expect(setting("shex2uml.max_collapsed_operands").placeholder).toBe("4");
    expect(setting("shex2uml.keyword_color").default).toBe("#1F5F9F");
    expect(OPERATORS.map((op) => setting(`shex2uml.${op}.shape`).default)).toEqual(["hexagon", "barrel", "rounded_rectangle", "ellipse", "ellipse"]);
    expect(OPERATORS.map((op) => setting(`shex2uml.${op}.background_color`).default)).toEqual(["#156082", "#E97132", "#C00000", "#595959", "#6A3D9A"]);
  });

  it("have the colors of rudof and its own colors in their menus", () => {
    const options = setting("shex2uml.or.background_color").options.map(([value]) => value);
    expect(options[0]).toBe("#E97132");
    expect(options).toContain("light_green");
    expect(setting("shex2uml.or.shape").options.map(([value]) => value)).toEqual(["hexagon", "barrel", "ellipse", "rounded_rectangle", "rectangle"]);
  });

  it("are not in the configuration when they are the defaults, and the diagram is the one of rudof", () => {
    expect(settingsConfig({ values: {} }).shex2uml).toBeUndefined();
    const defaults = Object.fromEntries(ALL_SETTINGS.filter((s) => s.key.startsWith("shex2uml.")).map((s) => [s.key, s.default]));
    expect(settingsConfig({ values: defaults }).shex2uml).toBeUndefined();
    const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
    rudof.readShex(SCHEMA, "shexc");
    expect(uml({})).toBe(rudof.serializeCurrentShex("plantuml"));
  });

  it("change the diagram", () => {
    const before = uml({});
    expect(before).toContain("<color:#1F5F9F>CLOSED</color>");
    expect(before).toContain('hexagon "AND"');
    // A short expression is text in the box, or a node
    expect(before).toMatch(/xsd:string\]\] <color:#1F5F9F>OR<\/color>/);
    expect(uml({ "shex2uml.collapse_expressions": false })).not.toMatch(/xsd:string\]\] <color:#1F5F9F>OR<\/color>/);
    expect(uml({ "shex2uml.max_collapsed_operands": 1 })).not.toMatch(/xsd:string\]\] <color:#1F5F9F>OR<\/color>/);
    expect(uml({ "shex2uml.keyword_color": "red" })).toContain("<color:Red>CLOSED</color>");
    const operators = uml({ "shex2uml.and.shape": "ellipse", "shex2uml.or.background_color": "light_green" });
    expect(operators).toContain('usecase "AND"');
    expect(operators).toMatch(/\.or \{\nBackGroundColor LightGreen\nLineColor #7F350F/);
  });

  it("change the node {| |} of the reifiers in the RDF 1.2 example", () => {
    const reifiers = (values) => {
      const rudof = new Rudof(RudofConfig.fromToml(configWithSettings(BASE_CONFIG, { values })));
      rudof.readShex(exampleText("shex/reifiers.shex"), "shexc");
      return rudof.serializeCurrentShex("plantuml");
    };
    expect(reifiers({})).toContain('usecase "{| |}" <<reifiers>>');
    const changed = reifiers({ "shex2uml.reifiers.shape": "rectangle", "shex2uml.reifiers.background_color": "light_coral" });
    expect(changed).toContain('rectangle "{| |}" <<reifiers>>');
    expect(changed).toMatch(/\.reifiers \{\nBackGroundColor LightCoral/);
  });
});

// The menu Layout of the tools of a diagram changes the setting viz.layout,
// as the dialog of the settings does
describe("a setting changed out of the dialog", () => {
  it("gives new settings with the value, and keeps the others", () => {
    const before = { values: { "viz.spacing": 60 }, toml: "x = 1" };
    const after = withSetting(before, "viz.layout", "circular");
    expect(after).toEqual({ values: { "viz.spacing": 60, "viz.layout": "circular" }, toml: "x = 1" });
    expect(before.values).toEqual({ "viz.spacing": 60 });
    expect(settingsConfig(after).viz).toEqual({ spacing: 60, layout: "circular" });
    // The default is not kept
    expect(withSetting(after, "viz.layout", "force").values).toEqual({ "viz.spacing": 60 });
  });

  it("has the options of the menu Layout", () => {
    expect(settingOptions("viz.layout").map(([value]) => value)).toEqual(["force", "layered", "circular", "radial"]);
  });
});
