// Infer (infer.js): rudof (0.3.49 or later) applies rules to RDF data and
// infers new triples. The engines of the rules are SHACL 1.2 inference rules
// (the default) and SPARQL 1.2 RL. The tests use the version of rudof that
// the demo loads.

import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { Rudof, RudofConfig } from "@rudof/rudof";
import { INFER_ENGINES, DEFAULT_INFER_ENGINE, INFER_RESULT_FORMATS, rulesFormats, readRules, inferredTriples, countTriples, inferVerdict } from "../../infer.js";
import { RDF_FORMATS } from "../../schema-convert.js";
import { BASE_CONFIG } from "../../dctap.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const PERSON_INFERRED = [
  "<http://example.org/alice> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/Agent> .",
  "<http://example.org/bob> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/Agent> .",
  "<http://example.org/carol> <http://example.org/knows> <http://example.org/alice> .",
  "<http://example.org/carol> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/Agent> .",
];
const lines = (ntriples) => ntriples.split("\n").filter((l) => l.trim()).sort();

function withData(data = read("examples/inputs/rdf/person.ttl")) {
  const rudof = new Rudof(RudofConfig.fromToml(BASE_CONFIG));
  rudof.readData(data, "turtle");
  return rudof;
}

describe("the engines of the rules", () => {
  it("are SHACL 1.2 rules (the default) and SPARQL 1.2 RL", () => {
    expect(Object.keys(INFER_ENGINES)).toEqual(["shacl", "srl"]);
    expect(DEFAULT_INFER_ENGINE).toBe("shacl");
    expect(INFER_ENGINES.shacl.label).toBe("SHACL 1.2 rules");
    expect(INFER_ENGINES.srl.label).toBe("SPARQL 1.2 RL");
  });

  it("read their rules in their formats: a shapes graph in RDF, or SPARQL 1.2 RL", () => {
    expect(rulesFormats("shacl")).toEqual(RDF_FORMATS);
    expect(rulesFormats("srl")).toEqual([["srl", "SPARQL 1.2 RL"]]);
    // An unknown engine: the default one
    expect(rulesFormats("other")).toEqual(RDF_FORMATS);
  });

  it("have examples, for the person data of the other tabs", () => {
    for (const engine of Object.values(INFER_ENGINES)) expect(read(`examples/inputs/${engine.example}`)).toContain("Agent");
  });
});

describe("the inferred triples", () => {
  it.each([
    ["shacl", "examples/inputs/shacl-rules/person.ttl", "turtle"],
    ["srl", "examples/inputs/srl-rules/person.srl", "srl"],
  ])("with %s, are only the new triples", (engine, rules, format) => {
    const rudof = withData();
    readRules(rudof, engine, read(rules), format);
    const ntriples = inferredTriples(rudof, engine, "ntriples");
    expect(lines(ntriples)).toEqual(PERSON_INFERRED);
    expect(countTriples(ntriples)).toBe(4);
  });

  it("are in the formats of RDF", () => {
    const rudof = withData();
    readRules(rudof, "shacl", read("examples/inputs/shacl-rules/person.ttl"), "turtle");
    expect(INFER_RESULT_FORMATS.map(([value]) => value)).toEqual(RDF_FORMATS.map(([value]) => value));
    for (const [format] of INFER_RESULT_FORMATS) expect(inferredTriples(rudof, "shacl", format), format).toContain("Agent");
    expect(inferredTriples(rudof, "shacl", "turtle")).toMatch(/:alice a :Agent|:Agent/);
  });

  it("are none when the shapes graph has no rules", () => {
    const rudof = withData();
    readRules(rudof, "shacl", read("examples/inputs/shacl/person.ttl"), "turtle");
    expect(countTriples(inferredTriples(rudof, "shacl", "ntriples"))).toBe(0);
  });

  it("follow recursive rules until nothing new is inferred", () => {
    const rudof = withData("prefix : <http://example.org/>\n:a :parent :b .\n:b :parent :c .\n:c :parent :d .");
    readRules(rudof, "srl", "PREFIX : <http://example.org/>\nRULE { ?x :ancestor ?y } WHERE { ?x :parent ?y }\nRULE { ?x :ancestor ?z } WHERE { ?x :parent ?y . ?y :ancestor ?z }", "srl");
    expect(countTriples(inferredTriples(rudof, "srl", "ntriples"))).toBe(6);
  });

  it("are not inferred from rules with errors, and say why", () => {
    const rudof = withData();
    expect(() => readRules(rudof, "srl", "RULE { bad", "srl")).toThrow(/parse/i);
    expect(() => readRules(rudof, "shacl", "not turtle", "turtle")).toThrow();
  });

  it("have a verdict with their number and the engine", () => {
    expect(inferVerdict(4, "shacl", "Turtle")).toBe("4 triples inferred with SHACL 1.2 rules → Turtle");
    expect(inferVerdict(1, "srl", "N-Triples")).toBe("1 triple inferred with SPARQL 1.2 RL → N-Triples");
    expect(inferVerdict(0, "shacl", "Turtle")).toBe("No triples inferred with SHACL 1.2 rules");
  });
});
