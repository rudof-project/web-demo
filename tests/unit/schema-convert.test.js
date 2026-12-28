// The conversions of the Schema tab (schema-convert.js). Each conversion in
// the menus works in rudof. The menus show the other conversions as not
// available.

import { describe, it, expect } from "vitest";
import { Rudof, RudofConfig } from "@rudof/rudof";
import { LANGUAGES, TARGETS, CONVERSIONS, DEFAULT_TARGET, canConvert, readSchema, convertSchema, sourceLabel, targetLabel, asSource, hasShexImports, hasRelativeImports, readShexSchema, IMPORTS_NEED_ENDPOINTS } from "../../schema-convert.js";
import { dctapConfig } from "../../dctap.js";
import { isDiagram, diagramSource } from "../../diagram-engine.js";
import { textarea } from "./page.js";
import { exampleText } from "../../examples.js";


// The examples of the page, as the Schema tab takes them
const SOURCES = {
  shex: { format: "shexc", text: textarea("shex-schema") },
  shacl: { format: "turtle", text: textarea("shacl-shapes") },
  dctap: { format: "dctap", text: textarea("dctap-schema"), config: () => RudofConfig.fromToml(dctapConfig(textarea("dctap-prefixes"))) },
  pgschema: { format: "pgschema", text: textarea("pgschema-schema") },
  // rudof 0.3.51: CoShaMo, the common model of the languages, and rdf-config
  coshamo: { format: "yaml", text: exampleText("coshamo/person.yaml") },
  "rdf-config": { format: "yaml", text: exampleText("rdf-config/person.yaml") },
  // rudof 0.3.53: the UML diagrams that rudof writes, in PlantUML
  uml: { format: "plantuml", text: exampleText("uml/person.puml") },
};

function convert(language, to, format, options) {
  const { config, ...rest } = SOURCES[language];
  const source = { language, ...rest, config: config?.() };
  const rudof = new Rudof();
  readSchema(rudof, source);
  return convertSchema(rudof, new Rudof(), source, { to, format }, options);
}

const available = Object.keys(LANGUAGES).flatMap((language) =>
  CONVERSIONS[language].flatMap((to) => TARGETS[to].formats.filter(([, , ok]) => ok).map(([format]) => [language, to, format])),
);

describe("the imports of ShEx schemas", () => {
  it("are found in ShExC, ShExJ and ShExR", () => {
    expect(hasShexImports("prefix : <http://e/>\nIMPORT <http://e/book.shex>\n:A {}", "shexc")).toBe(true);
    expect(hasShexImports("prefix : <http://e/>\nimport<book.shex>", "shexc")).toBe(true);
    expect(hasShexImports("prefix : <http://e/>\n:A { :importance . }", "shexc")).toBe(false);
    expect(hasShexImports('{"type": "Schema", "imports": ["http://e/book.shex"]}', "shexj")).toBe(true);
    expect(hasShexImports('{"type": "Schema", "imports": []}', "shexj")).toBe(false);
    expect(hasShexImports("not JSON", "shexj")).toBe(false);
    expect(hasShexImports("[] a shex:Schema ; shex:imports <http://e/book.shex> .", "turtle")).toBe(true);
  });

  it("can be relative to the base of the schema", () => {
    expect(hasRelativeImports("IMPORT <book.shex>")).toBe(true);
    expect(hasRelativeImports("IMPORT <https://e/book.shex>")).toBe(false);
  });

  it("need readShexAsync, which only rudof with endpoints has", () => {
    // The web build of rudof: a schema without imports is read as before
    const rudof = new Rudof();
    expect(readShexSchema(rudof, "prefix : <http://e/>\n:A {}", "shexc")).toBeUndefined();
    expect(() => readShexSchema(rudof, "prefix : <http://e/>\nIMPORT <http://e/b.shex>\n:A {}", "shexc")).toThrow(IMPORTS_NEED_ENDPOINTS);
    // With readShexAsync: a promise, with the base of the imports
    const calls = [];
    const promise = readShexSchema({ readShexAsync: async (...args) => calls.push(args) }, "IMPORT <b.shex>", "shexc", "https://e/a.shex");
    expect(promise).toBeInstanceOf(Promise);
    expect(calls).toEqual([["IMPORT <b.shex>", "shexc", "https://e/a.shex"]]);
  });
});

// What the examples have that the target cannot represent: rudof reports it
// (an error that lists the obstacles), or the result is empty
const LIMITS = {
  // The profile says that :knows is an IRI and a :Person, and rdf-config has
  // only one of the two
  "dctap rdf-config": /no conversion to rdf-config/,
  // rdf-config has no targets, so the shape map is empty
  "rdf-config shapemap": "",
  // The UML diagram of the ShEx example has no targets (see the UML diagram
  // of SHACL shapes, which has them)
  "uml shapemap": "",
};

describe("the limits of the examples", () => {
  it.each(Object.entries(LIMITS))("%s", (pair, limit) => {
    const [language, to] = pair.split(" ");
    const format = TARGETS[to].formats[0][0];
    if (limit === "") expect(convert(language, to, format).trim()).toBe("");
    else expect(() => convert(language, to, format)).toThrow(limit);
  });
});

describe("the conversions rudof can do", () => {
  it.each(available.filter(([language, to]) => !(`${language} ${to}` in LIMITS)))("%s → %s (%s)", (language, to, format) => {
    const result = convert(language, to, format);
    const text = typeof result === "string" ? result : result.plantuml;
    expect(text.trim().length).toBeGreaterThan(0);
    if (["uml", "diagram"].includes(to)) expect(text).toMatch(/^@startuml/);
    if (to === "sparql") expect(text).toMatch(/SELECT/);
  });

  it.each(available.filter(([, to]) => to === "uml"))("%s → UML is a diagram for each engine", (language) => {
    const diagram = convert(language, "uml", "plantuml");
    expect(isDiagram(diagram)).toBe(true);
    for (const engine of ["d3", "cytoscape", "jointjs"]) expect(diagramSource(diagram, engine), engine).toMatch(/^<!DOCTYPE html>/);
  });

  // Since rudof 0.3.48, rudof draws SHACL shapes graphs and PG-Schemas
  // directly, without ShEx
  it.each([
    ["shacl", "shacl", 'class ":PersonShape"'],
    ["pgschema", "pgschema", 'class "PersonType : Person"'],
  ])("%s → Diagram is the diagram of rudof for the schema, for each engine", (language, kind, box) => {
    expect(canConvert(language, "diagram", "plantuml")).toBe(true);
    const diagram = convert(language, "diagram", "plantuml");
    expect(isDiagram(diagram)).toBe(true);
    expect(diagram.kind).toBe(kind);
    expect(diagram.plantuml).toContain(box);
    for (const engine of ["d3", "cytoscape", "jointjs"]) expect(diagramSource(diagram, engine), engine).toMatch(/^<!DOCTYPE html>/);
    expect(targetLabel({ to: "diagram", format: "plantuml" })).toBe("Diagram");
    expect(asSource({ to: "diagram", format: "plantuml" })).toBeUndefined();
  });

  // rudof 0.3.53 draws all the UML diagrams from CoShaMo: there is one UML
  // diagram for each schema
  it.each(available.filter(([, to]) => to === "uml"))("%s → UML is drawn from CoShaMo", (language) => {
    const diagram = convert(language, "uml", "plantuml");
    expect(isDiagram(diagram)).toBe(true);
    expect(diagram.kind).toBe("schema");
    expect(diagram.plantuml).toContain(":name");
    for (const engine of ["d3", "cytoscape", "jointjs"]) expect(diagramSource(diagram, engine), engine).toMatch(/^<!DOCTYPE html>/);
  });

  it("the ShEx of a SHACL schema and of a DCTAP profile has their shapes", () => {
    expect(convert("shacl", "shex", "shexc")).toContain("PersonShape");
    expect(convert("dctap", "shex", "shexc")).toContain(":Person");
  });

  it("ShExR reads back as ShEx", () => {
    const turtle = convert("shex", "shex", "turtle");
    const rudof = new Rudof();
    readSchema(rudof, { language: "shex", format: "turtle", text: turtle });
    expect(rudof.serializeCurrentShex("shexc")).toContain(":Person");
  });
});

// rudof 0.3.51 converts each language to the others through CoShaMo
describe("the conversions through CoShaMo", () => {
  const LANGUAGES_OF_COSHAMO = ["shex", "shacl", "dctap", "coshamo", "rdf-config"];

  it("each language converts to all the others, to UML and to SPARQL", () => {
    for (const from of LANGUAGES_OF_COSHAMO) {
      for (const to of [...LANGUAGES_OF_COSHAMO, "uml", "sparql"]) expect(canConvert(from, to), `${from} → ${to}`).toBe(true);
    }
  });

  it("ShEx converts to SHACL", () => {
    const turtle = convert("shex", "shacl", "turtle");
    expect(turtle).toContain("sh:NodeShape");
    expect(turtle).not.toContain("sh:targetNode");
    // In the other RDF formats too
    expect(convert("shex", "shacl", "ntriples")).toContain("<http://www.w3.org/ns/shacl#NodeShape>");
  });

  it("a shape map becomes the targets of the SHACL shapes of a ShEx schema", () => {
    const turtle = convert("shex", "shacl", "turtle", { shapemap: ":alice@:Person, :bob@:Person" });
    expect(turtle).toMatch(/sh:targetNode (:alice , :bob|:bob , :alice)/);
    // An empty shape map adds no targets
    expect(convert("shex", "shacl", "turtle", { shapemap: "  " })).not.toContain("sh:targetNode");
    // Only from ShEx to SHACL
    expect(convert("shex", "coshamo", "yaml", { shapemap: ":alice@:Person" })).not.toContain("alice");
    expect(() => convert("shex", "shacl", "turtle", { shapemap: "{ FOCUS :p :o }@:Person" })).toThrow(/node selector/);
  });

  it("the targets of SHACL shapes become a shape map", () => {
    expect(canConvert("shacl", "shapemap", "shapemap")).toBe(true);
    expect(canConvert("coshamo", "shapemap", "shapemap-json")).toBe(true);
    expect(canConvert("shex", "shapemap")).toBe(false);
    expect(canConvert("dctap", "shapemap")).toBe(false);
    expect(convert("shacl", "shapemap", "shapemap")).toContain("@<http://example.org/PersonShape>");
    expect(JSON.parse(convert("shacl", "shapemap", "shapemap-json")).associations).toHaveLength(1);
    expect(targetLabel({ to: "shapemap", format: "shapemap" })).toBe("Shape map, from the targets (Compact)");
  });

  it("CoShaMo reads back as a schema", () => {
    const yaml = convert("shex", "coshamo", "yaml");
    expect(yaml).toContain('":Person":');
    expect(asSource({ to: "coshamo", format: "yaml" })).toEqual({ language: "coshamo", format: "yaml" });
    const rudof = new Rudof();
    readSchema(rudof, { language: "coshamo", format: "yaml", text: yaml });
    expect(convertSchema(rudof, new Rudof(), { language: "coshamo", format: "yaml", text: yaml }, { to: "shex", format: "shexc" })).toContain(":Person {");
  });

  it("an invalid CoShaMo model is an error when it is read", () => {
    expect(() => readSchema(new Rudof(), { language: "coshamo", format: "yaml", text: "bad: [" })).toThrow(/CoShaMo/);
  });

  it("DCTAP is written in CSV", () => {
    expect(canConvert("dctap", "dctap", "dctap-csv")).toBe(true);
    expect(convert("shex", "dctap", "dctap-csv")).toMatch(/^shapeID,/);
    expect(convert("shacl", "dctap", "internal").length).toBeGreaterThan(0);
    expect(asSource({ to: "dctap", format: "dctap-csv" })).toEqual({ language: "dctap", format: "dctap" });
  });

  it("has one UML diagram, the same as the UML diagram of ShEx", () => {
    expect(TARGETS["coshamo-uml"]).toBeUndefined();
    expect(targetLabel({ to: "uml", format: "plantuml" })).toBe("UML diagram");
    const rudof = new Rudof();
    readSchema(rudof, { language: "shex", ...SOURCES.shex });
    expect(convert("shex", "uml", "plantuml").plantuml).toBe(rudof.serializeCurrentShex("plantuml"));
  });
});

// Since rudof 0.3.53, rudof reads the UML diagrams that it writes (the input
// mode uml, with the format plantuml), and converts them through CoShaMo
describe("UML diagrams as schemas", () => {
  it("are a language of the schemas, in PlantUML", () => {
    expect(LANGUAGES.uml).toEqual({ label: "UML (PlantUML)", formats: [["plantuml", "PlantUML"]] });
    expect(sourceLabel({ language: "uml", format: "plantuml" })).toBe("UML (PlantUML)");
    expect(DEFAULT_TARGET.uml).toEqual(["shex", "shexc"]);
  });

  it("convert to the other languages through CoShaMo", () => {
    for (const to of ["shex", "shacl", "dctap", "coshamo", "rdf-config", "shapemap", "uml", "sparql"]) expect(canConvert("uml", to), to).toBe(true);
    expect(canConvert("uml", "pgschema")).toBe(false);
    expect(canConvert("uml", "diagram")).toBe(false);
    expect(convert("uml", "shex", "shexc")).toMatch(/:Person \{ :name xsd:string; :birthDate xsd:date \?; :knows @:Person \* \}/);
    expect(convert("uml", "shacl", "turtle")).toContain("sh:NodeShape");
    expect(convert("uml", "dctap", "dctap-csv")).toMatch(/^shapeID,/);
  });

  it("are the UML diagrams of rudof, which read back as the same schema", () => {
    const shex = convert("shex", "shex", "shexc");
    for (const to of ["uml"]) {
      const { plantuml } = convert("shex", to, "plantuml");
      expect(asSource({ to, format: "plantuml" })).toEqual({ language: "uml", format: "plantuml" });
      const source = { language: "uml", format: "plantuml", text: plantuml };
      const rudof = new Rudof();
      readSchema(rudof, source);
      const back = convertSchema(rudof, new Rudof(), source, { to: "shex", format: "shexc" });
      expect(back.replace(/\s+/g, " "), to).toContain(":Person { :name xsd:string; :birthDate xsd:date ?; :knows @:Person * }");
    }
    expect(shex).toContain(":Person");
  });

  it("keep the target classes of SHACL shapes: their shape map", () => {
    const { plantuml } = convert("shacl", "uml", "plantuml");
    expect(plantuml).toContain("TARGET CLASS");
    const source = { language: "uml", format: "plantuml", text: plantuml };
    const rudof = new Rudof();
    readSchema(rudof, source);
    const shapemap = convertSchema(rudof, new Rudof(), source, { to: "shapemap", format: "shapemap" });
    expect(shapemap).toContain("<http://example.org/Person> }");
    expect(shapemap).toContain("@<http://example.org/PersonShape>");
  });

  it("keep the logical operators", () => {
    const source = { language: "uml", format: "plantuml", text: exampleText("uml/logical-operators.puml") };
    const rudof = new Rudof();
    readSchema(rudof, source);
    const shex = convertSchema(rudof, new Rudof(), source, { to: "shex", format: "shexc" });
    expect(shex).toContain(":Employee @:Person AND { :salary xsd:decimal }");
    expect(shex).toContain(":NotEmployee NOT @:Employee");
    expect(shex).toContain(":Person CLOSED {");
  });

  it("other PlantUML is an error", () => {
    expect(() => readSchema(new Rudof(), { language: "uml", format: "plantuml", text: "@startuml\nfoo bar baz\n@enduml" })).toThrow();
  });
});

describe("the conversions rudof can't do yet", () => {
  it.each([
    ["shex", "shapemap"],
    ["dctap", "shapemap"],
    ["coshamo", "diagram"],
    ["pgschema", "coshamo"],
    ["pgschema", "shex"],
    ["pgschema", "uml"],
    ["shex", "diagram"],
    ["dctap", "diagram"],
  ])("%s → %s is not available", (from, to) => {
    expect(canConvert(from, to)).toBe(false);
    expect(() => convert(from, to, TARGETS[to].formats[0][0])).toThrow(/cannot convert .* yet/);
  });

  it("some formats are not available", () => {
    expect(canConvert("pgschema", "pgschema", "pgschemac")).toBe(false);
    expect(canConvert("dctap", "dctap", "dctap-json")).toBe(true);
  });
});

describe("the menus", () => {
  it("each language converts by default to something it can", () => {
    for (const [language, [to, format]] of Object.entries(DEFAULT_TARGET)) expect(canConvert(language, to, format), language).toBe(true);
  });

  it("names the source and the target", () => {
    expect(sourceLabel({ language: "shex", format: "turtle" })).toBe("ShEx (ShExR (Turtle))");
    expect(sourceLabel({ language: "dctap", format: "dctap" })).toBe("DCTAP");
    expect(targetLabel({ to: "shacl", format: "ntriples" })).toBe("SHACL (N-Triples)");
  });

  it("knows which results can be the schema again", () => {
    expect(asSource({ to: "shex", format: "turtle" })).toEqual({ language: "shex", format: "turtle" });
    expect(asSource({ to: "shacl", format: "jsonld" })).toEqual({ language: "shacl", format: "jsonld" });
    expect(asSource({ to: "uml", format: "plantuml" })).toEqual({ language: "uml", format: "plantuml" });
    expect(asSource({ to: "dctap", format: "internal" })).toBeUndefined();
    expect(asSource({ to: "rdf-config", format: "yaml" })).toEqual({ language: "rdf-config", format: "yaml" });
    expect(asSource({ to: "shapemap", format: "shapemap" })).toBeUndefined();
    // ShExR in N3 is written, not read
    expect(asSource({ to: "shex", format: "n3" })).toBeUndefined();
  });
});
