// The examples of the inputs (examples.js): the files of
// examples/inputs/<kind>/. Each file is an example in the Load examples menu
// of the inputs of its kind. Every example must be valid: rudof reads it with
// the version of rudof that the demo loads, as the page would.

import { readFileSync, readdirSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { Rudof, RudofConfig } from "@rudof/rudof";
import { BASE_CONFIG, dctapConfig, parsePrefixes } from "../../dctap.js";
import { EXAMPLE_KINDS, examplesOf, exampleOf, exampleText, labelOf } from "../../examples.js";
import { html } from "./page.js";

const root = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const INPUTS = "examples/inputs";
const folders = readdirSync(new URL(INPUTS, root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const files = folders.flatMap((folder) => readdirSync(new URL(`${INPUTS}/${folder}`, root)).sort().map((file) => `${folder}/${file}`));

const BASE = "http://example.org/";
const person = (kind) => exampleText(`${kind}/person.${{ rdf: "ttl", shex: "shex", "dctap-prefixes": "ttl" }[kind]}`);
const withData = () => {
  const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
  rudof.readData(person("rdf"), "turtle");
  return rudof;
};

// How rudof checks an example of each kind: (text, format) => nothing, or an
// error. A new kind of examples needs a check here.
const CHECKS = {
  rdf: (text, format) => {
    const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
    rudof.readData(text, format);
    expect(rudof.serializeData("nquads").trim().length).toBeGreaterThan(0);
  },
  shex: (text, format) => {
    const rudof = new Rudof();
    rudof.readShex(text, format);
    expect(rudof.serializeCurrentShex("shexc").trim().length).toBeGreaterThan(0);
  },
  shacl: (text, format) => new Rudof().readShacl(text, format),
  shapemap: (text) => {
    const rudof = withData();
    rudof.readShex(person("shex"), "shexc");
    rudof.readShapemap(text);
  },
  dctap: (text) => new Rudof(RudofConfig.fromToml(dctapConfig(person("dctap-prefixes")))).readDctap(text, "csv"),
  "dctap-prefixes": (text) => {
    expect(Object.keys(parsePrefixes(text).prefixes ?? parsePrefixes(text)).length).toBeGreaterThan(0);
    RudofConfig.fromToml(dctapConfig(text));
  },
  pg: (text) => new Rudof().readData(text, "pg"),
  pgschema: (text) => new Rudof().readPgschema(text),
  typemap: (text) => new Rudof().readTypemap(text),
  sparql: (text) => {
    const rudof = withData();
    rudof.readQuery(text);
    rudof.runQuery();
  },
  "shacl-rules": (text, format) => {
    const rudof = withData();
    rudof.readShacl(text, format);
    expect(rudof.inferShacl("ntriples").trim().length).toBeGreaterThan(0);
  },
  "srl-rules": (text) => {
    const rudof = withData();
    rudof.readRules(text, "srl");
    expect(rudof.infer("ntriples").trim().length).toBeGreaterThan(0);
  },
  coshamo: (text) => expect(new Rudof().convertSchemas(text, "coshamo", "shex", "yaml", "shexc", BASE)).toMatch(/\{/),
  "rdf-config": (text) => expect(new Rudof().convertSchemas(text, "rdf-config", "shex", "yaml", "shexc", BASE)).toMatch(/\{/),
  // The UML diagrams that rudof writes (rudof 0.3.53)
  uml: (text) => expect(new Rudof().convertSchemas(text, "uml", "shex", "plantuml", "shexc", BASE)).toMatch(/\{/),
};

describe("the folders of examples", () => {
  it("are the kinds of examples, and rudof can check each kind", () => {
    expect(EXAMPLE_KINDS).toEqual(folders);
    expect(Object.keys(CHECKS).sort()).toEqual(folders);
  });

  it("have every file in the catalog, with its text", () => {
    expect(folders.flatMap((kind) => examplesOf(kind).map((e) => e.path)).sort()).toEqual([...files].sort());
    for (const path of files) expect(exampleText(path), path).toBe(read(`${INPUTS}/${path}`).replace(/\r?\n$/, ""));
    expect(exampleText("rdf/missing.ttl")).toBeUndefined();
  });
});

describe("every example", () => {
  it.each(files)("%s is valid for rudof", (path) => {
    const { kind, format, text } = exampleOf(path);
    expect(text.trim().length).toBeGreaterThan(0);
    expect(format, `the format of ${path}`).toBeTruthy();
    CHECKS[kind](text, format);
  });
});

describe("the labels of the menu", () => {
  it("come from the first line (# label), or else from the name of the file", () => {
    expect(exampleOf("sparql/person.rq").label).toBe("SELECT: names and birth dates");
    expect(exampleOf("shacl/person.ttl").label).toBe("Person");
    expect(exampleOf("shex/person.shex").label).toBe("Person (ShExC)");
    expect(exampleOf("rdf/person-carol-birth-date.ttl").label).toBe("The persons, with a birth date for Carol (Turtle)");
    expect(labelOf("blank-nodes.ttl", "")).toBe("Blank nodes");
    expect(labelOf("person_with-email.shex", "# A person with an email\n:P {}")).toBe("A person with an email");
  });

  it("say the format, in a folder with several formats", () => {
    expect(exampleOf("rdf/blank-nodes.rdf").label).toBe("Blank nodes (RDF/XML)");
    expect(exampleOf("rdf/person.html").label).toBe("Person (HTML)");
    expect(exampleOf("shacl/person.ttl").label).toBe("Person");
  });

  it("are in the order of the labels", () => {
    const labels = examplesOf("sparql").map((e) => e.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
  });
});

// ShEx for RDF 1.2 (rudof 0.3.54): the reifiers say the source of each birth
// date. A reifier block of the schema checks them.
describe("the RDF 1.2 examples", () => {
  it("validate: Alice conforms, Bob has a source that is not an IRI, and Carol has no birth date", () => {
    const rudof = new Rudof();
    rudof.readData(exampleText("rdf/reifiers.ttl"), "turtle");
    rudof.readShex(exampleText("shex/reifiers.shex"), "shexc");
    rudof.readShapemap(exampleText("shapemap/reifiers.sm"));
    rudof.validateShex();
    const results = rudof.serializeShexValidationResults("details");
    const status = (node) => results.match(new RegExp(`${node}\\s*│ :Person\\s*│ (\\w+)`))?.[1];
    expect([status(":alice"), status(":bob"), status(":carol")]).toEqual(["OK", "FAIL", "FAIL"]);
    expect(results).toMatch(/:bob does not conform[^\n]*reifier block/);
    expect(results).toMatch(/:carol does not conform[^\n]*:birthDate/);
  });

  it("draw the reifier block of the schema as a node {| |} in the UML diagram (rudof 0.3.56)", () => {
    const rudof = new Rudof();
    rudof.readShex(exampleText("shex/reifiers.shex"), "shexc");
    expect(rudof.serializeCurrentShex("plantuml")).toMatch(/"\{\| \|\}" <<reifiers>>[^]*line\.dashed/);
  });

  it("have labels that say RDF 1.2", () => {
    for (const path of ["rdf/reifiers.ttl", "shex/reifiers.shex", "shapemap/reifiers.sm"]) {
      expect(exampleOf(path).label).toMatch(/RDF 1\.2/);
    }
  });
});

// The page has no input for SPARQL Update: its example is a fixture of the
// tests, and not an example of an input
describe("the SPARQL Update example", () => {
  it("is an update", () => {
    expect(read("tests/unit/fixtures/update.ru")).toMatch(/\b(INSERT|DELETE)\b/i);
  });
});

describe("the page", () => {
  const references = [...html.matchAll(/data-example="([^"]+)"/g)].map((m) => m[1]);

  it("names the examples of its inputs, which exist", () => {
    expect(references.length).toBeGreaterThan(20);
    for (const path of references) expect(exampleOf(path), path).toBeDefined();
  });

  it("has no example in its HTML: the textareas are empty", () => {
    for (const [, id, text] of html.matchAll(/<textarea id="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) expect(text.trim(), id).toBe("");
  });

  it("has no example query in its JavaScript", () => {
    expect(read("demo.js")).not.toMatch(/PREFIX : <http:\/\/example\.org\/>/);
  });
});

describe("node project", () => {
  // No version is written in these checks, so updating rudof does not break them.
  it("tests rudof with the version the demo loads", () => {
    expect(read("demo.js")).toMatch(/import \{ devDependencies \} from "\.\/package\.json"/);
    expect(read("demo.js")).toMatch(/const RUDOF_VERSION = devDependencies\["@rudof\/rudof"\]/);
  });

  it("pins rudof to an exact version, as jsDelivr caches ranges", () => {
    const pkg = JSON.parse(read("package.json"));
    expect(pkg.devDependencies["@rudof/rudof"]).toMatch(/^\d+\.\d+\.\d+(-[\w.]+)?$/);
  });

  it("has the rudof version of package.json in package-lock.json (npm ci fails otherwise)", () => {
    const pkg = JSON.parse(read("package.json"));
    const lock = JSON.parse(read("package-lock.json"));
    expect(lock.packages[""].devDependencies["@rudof/rudof"]).toBe(pkg.devDependencies["@rudof/rudof"]);
    expect(lock.packages["node_modules/@rudof/rudof"].version).toBe(pkg.devDependencies["@rudof/rudof"]);
  });
});
