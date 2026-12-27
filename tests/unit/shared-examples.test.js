// All the tabs suggest the same examples: the person files of
// examples/inputs/<kind>/ (data-example, examples.js). rudof validates them with the results that the
// tabs expect. Bob has two names and a birth date that is not a date.

import { describe, it, expect } from "vitest";
import { JSDOM } from "jsdom";
import { Rudof } from "@rudof/rudof";
import { expandInputs } from "../../inputs.js";
import { exampleText } from "../../examples.js";
import { html } from "./page.js";

const { document } = new JSDOM(html).window;
expandInputs(document, { fill: true });
const exampleOf = (id) => document.getElementById(id).dataset.example;

describe("the examples of the tabs", () => {
  it("are the same RDF data, schemas, shape map, property graph and query", () => {
    for (const id of ["rdf-data", "shex-data", "shacl-data", "dctap-data", "sparql-data", "compare-data-1"]) expect(exampleOf(id), id).toBe("rdf/person.ttl");
    for (const id of ["convert-schema", "shex-schema", "compare-schemas-1"]) expect(exampleOf(id), id).toBe("shex/person.shex");
    for (const id of ["shex-shapemap", "dctap-shapemap"]) expect(exampleOf(id), id).toBe("shapemap/person.sm");
    for (const id of ["pg-data", "pgschema-data"]) expect(exampleOf(id), id).toBe("pg/person.pg");
    expect([exampleOf("shacl-shapes"), exampleOf("dctap-schema"), exampleOf("pgschema-schema"), exampleOf("pgschema-typemap"), exampleOf("sparql-query")]).toEqual([
      "shacl/person.ttl", "dctap/person.csv", "pgschema/person.pgs", "typemap/person.tm", "sparql/person.rq",
    ]);
  });

  it("are in the textareas of the page only with the preference to start with them", () => {
    expect(document.getElementById("shex-data").value).toBe(exampleText("rdf/person.ttl"));
    expect(document.getElementById("shex-schema").textContent).toContain(":Person {");
    const clean = new JSDOM(html).window.document;
    expandInputs(clean, { fill: false });
    expect(clean.getElementById("shex-data").value).toBe("");
    expect(clean.getElementById("shex-data").dataset.example).toBe("rdf/person.ttl");
  });

  it("say the same in ShEx, SHACL and PGSchema: Alice and Carol conform, Bob doesn't", () => {
    const shex = new Rudof();
    shex.readData(exampleText("rdf/person.ttl"), "turtle");
    shex.readShex(exampleText("shex/person.shex"), "shexc");
    shex.readShapemap(exampleText("shapemap/person.sm"));
    shex.validateShex();
    expect(shex.serializeShexValidationResults("compact").replace(/[│╭╮╰╯├┤─┬┴┼]/g, " ")).toMatch(/:alice\s+:Person\s+OK[\s\S]*:bob\s+:Person\s+FAIL[\s\S]*:carol\s+:Person\s+OK/);

    const shacl = new Rudof();
    shacl.readData(exampleText("rdf/person.ttl"), "turtle");
    shacl.readShacl(exampleText("shacl/person.ttl"), "turtle");
    shacl.validateShacl();
    const report = shacl.serializeShaclValidationResults("compact");
    expect(report).toContain(":bob");
    expect(report).not.toMatch(/:alice|:carol/);

    const pg = new Rudof();
    pg.readData(exampleText("pg/person.pg"), "pg");
    pg.readPgschema(exampleText("pgschema/person.pgs"));
    pg.readTypemap(exampleText("typemap/person.tm"));
    const entries = pg.validatePgschema().entries.filter((e) => ["alice", "bob", "carol"].includes(e.nodeId));
    expect(entries.map((e) => [e.nodeId, e.conforms])).toEqual([["alice", true], ["bob", false], ["carol", true]]);
  });
});
