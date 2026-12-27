// RDF data in HTML (html-data.js). Since rudof 0.3.43, rudof extracts the
// RDF data of an HTML page: its Microdata, its RDFa, its JSON-LD scripts, or
// all of them (Any). The page reads HTML as one more format of RDF data. The
// tests use the version of rudof that the demo loads.

import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import * as rudofModule from "@rudof/rudof";
import { Rudof } from "@rudof/rudof";
import { parse } from "smol-toml";
import {
  HTML_FORMAT,
  HTML_EXTRACTIONS,
  DEFAULT_EXTRACTION,
  DATA_FORMATS,
  isHtml,
  extractionLabel,
  htmlConfig,
  extractRdf,
  rdfInput,
  htmlPrefixes,
} from "../../html-data.js";
import { RDF_FORMATS } from "../../schema-convert.js";
import { BASE_CONFIG } from "../../dctap.js";

const PERSON = readFileSync(new URL("../../examples/inputs/rdf/person.html", import.meta.url), "utf8");
const EX = "http://example.org/";
const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";

// The RDF data extracted (TriG), read by rudof, in N-Triples
function ntriples(trig) {
  const rudof = new Rudof(rudofModule.RudofConfig.fromToml(BASE_CONFIG));
  rudof.readData(trig, "trig");
  return rudof.serializeData("ntriples");
}
// The subjects of the triples, without duplicates
const subjects = (nt) => [...new Set(nt.split("\n").filter((l) => l.trim()).map((l) => l.split(" ")[0]))].sort();
const people = (trig) => {
  const nt = ntriples(trig);
  return subjects(nt).filter((s) => nt.includes(`${s} <${RDF_TYPE}> <${EX}Person>`));
};

describe("the formats of RDF data", () => {
  it("are the RDF formats and HTML, last", () => {
    expect(DATA_FORMATS.slice(0, -1)).toEqual(RDF_FORMATS);
    expect(DATA_FORMATS.at(-1)).toEqual([HTML_FORMAT, "HTML"]);
    expect(HTML_FORMAT).toBe("html");
  });

  it("do not change the RDF formats of schemas (SHACL)", () => {
    expect(RDF_FORMATS.map(([value]) => value)).not.toContain("html");
  });

  it("know which one is HTML", () => {
    expect(isHtml("html")).toBe(true);
    expect(isHtml("turtle")).toBe(false);
    expect(isHtml(undefined)).toBe(false);
  });
});

describe("the ways to extract RDF from HTML", () => {
  it("are Any, Microdata, RDFa and JSON-LD, with Any first and the default", () => {
    expect(HTML_EXTRACTIONS).toEqual([
      ["any", "Any"],
      ["microdata", "Microdata"],
      ["rdfa", "RDFa"],
      ["jsonld", "JSON-LD"],
    ]);
    expect(DEFAULT_EXTRACTION).toBe("any");
  });

  it("have labels", () => {
    expect(extractionLabel("rdfa")).toBe("RDFa");
    expect(extractionLabel("jsonld")).toBe("JSON-LD");
    // An unknown one is Any
    expect(extractionLabel("other")).toBe("Any");
  });
});

describe("the configuration of rudof to extract RDF from HTML", () => {
  it("sets html_extraction in [rdf], and keeps the rest", () => {
    const config = parse(htmlConfig(BASE_CONFIG, "rdfa"));
    expect(config.rdf.html_extraction).toBe("rdfa");
    expect(config.rdf.base_iri).toBe(parse(BASE_CONFIG).rdf.base_iri);
    expect(config.shex).toEqual(parse(BASE_CONFIG).shex);
  });

  it("is Any without an extraction", () => {
    expect(parse(htmlConfig(BASE_CONFIG)).rdf.html_extraction).toBe("any");
  });

  it("does not accept an unknown extraction", () => {
    expect(() => htmlConfig(BASE_CONFIG, "rdfxml")).toThrow(/rdfxml/);
  });

  it("is accepted by rudof, for each extraction", () => {
    for (const [extraction] of HTML_EXTRACTIONS) {
      expect(() => rudofModule.RudofConfig.fromToml(htmlConfig(BASE_CONFIG, extraction))).not.toThrow();
    }
  });
});

describe("the RDF data extracted from HTML", () => {
  // The example has Alice in Microdata, Bob in RDFa and Carol in JSON-LD
  it.each([
    ["any", ["alice", "bob", "carol"]],
    ["microdata", ["alice"]],
    ["rdfa", ["bob"]],
    ["jsonld", ["carol"]],
  ])("with %s, has the people of the example in that syntax", (extraction, names) => {
    const nquads = extractRdf(rudofModule, PERSON, { extraction, config: BASE_CONFIG });
    expect(people(nquads)).toEqual(names.map((name) => `<${EX}${name}>`).sort());
  });

  it("is TriG that rudof reads", () => {
    const trig = extractRdf(rudofModule, PERSON, { config: BASE_CONFIG });
    expect(ntriples(trig)).toContain(`<${EX}alice> <${EX}name> "Alice"`);
  });

  it("keeps the datatypes of the HTML", () => {
    const trig = extractRdf(rudofModule, PERSON, { extraction: "microdata", config: BASE_CONFIG });
    expect(ntriples(trig)).toContain(`<${EX}alice> <${EX}birthDate> "1995-03-12"^^<http://www.w3.org/2001/XMLSchema#date>`);
  });

  it("has the prefixes of the HTML, thus shape maps can use them", () => {
    const trig = extractRdf(rudofModule, PERSON, { config: BASE_CONFIG });
    expect(trig).toMatch(/^PREFIX : <http:\/\/example\.org\/>$/m);
    const rudof = new Rudof(rudofModule.RudofConfig.fromToml(BASE_CONFIG));
    rudof.readData(trig, "trig");
    rudof.readShex(readFileSync(new URL("../../examples/inputs/shex/person.shex", import.meta.url), "utf8"), "shexc");
    rudof.readShapemap(":alice@:Person, :carol@:Person", "compact");
    expect(rudof.validateShex().conforms).toBe(true);
  });

  it("has no triples for HTML without RDF data", () => {
    expect(ntriples(extractRdf(rudofModule, "<p>No data</p>", { config: BASE_CONFIG })).trim()).toBe("");
    // The example has no Microdata in this text
    expect(ntriples(extractRdf(rudofModule, '<div vocab="http://schema.org/" typeof="Thing"></div>', { extraction: "microdata", config: BASE_CONFIG })).trim()).toBe("");
  });

  it("does not keep the data of a previous extraction", () => {
    extractRdf(rudofModule, PERSON, { config: BASE_CONFIG });
    expect(ntriples(extractRdf(rudofModule, "<p>No data</p>", { config: BASE_CONFIG })).trim()).toBe("");
  });

  it("says why it can't be extracted", () => {
    const broken = '<script type="application/ld+json">{ not JSON }</script>';
    expect(() => extractRdf(rudofModule, broken, { extraction: "jsonld", config: BASE_CONFIG })).toThrow(/HTML/);
  });
});

describe("the prefixes of an HTML page", () => {
  it("are those of RDFa: prefix, xmlns: and vocab (the empty prefix)", () => {
    const html = `<html prefix="foaf: http://xmlns.com/foaf/0.1/  dc: http://purl.org/dc/terms/" xmlns:ex="http://ex.org/ns#">
      <body vocab="http://schema.org/"><div vocab="http://other.org/"></div></body></html>`;
    expect(htmlPrefixes(html)).toEqual([
      ["", "http://schema.org/"],
      ["foaf", "http://xmlns.com/foaf/0.1/"],
      ["dc", "http://purl.org/dc/terms/"],
      ["ex", "http://ex.org/ns#"],
    ]);
  });

  it("are those of the contexts of JSON-LD: @vocab and the terms that are namespaces", () => {
    const html = `<script type="application/ld+json">
      { "@context": [{ "@vocab": "http://schema.org/", "ex": "http://ex.org/", "name": "http://schema.org/name", "knows": { "@id": "ex:knows" } }], "name": "A" }
    </script>`;
    expect(htmlPrefixes(html)).toEqual([
      ["", "http://schema.org/"],
      ["ex", "http://ex.org/"],
    ]);
  });

  it("have the namespace of the first item type of Microdata as the empty prefix", () => {
    expect(htmlPrefixes('<div itemscope itemtype="http://schema.org/Person"></div>')).toEqual([["", "http://schema.org/"]]);
  });

  it("of the example, are the empty prefix of example.org", () => {
    expect(htmlPrefixes(PERSON)).toEqual([["", EX]]);
  });

  it("are none for HTML without them, or with scripts that are not JSON", () => {
    expect(htmlPrefixes("<p>No data</p>")).toEqual([]);
    expect(htmlPrefixes('<script type="application/ld+json">{ not JSON }</script>')).toEqual([]);
    // Not an IRI
    expect(htmlPrefixes('<div prefix="bad: notAnIri"></div>')).toEqual([]);
  });
});

describe("an input of RDF data, for rudof", () => {
  it("is the same text and format when it is not HTML", () => {
    expect(rdfInput(rudofModule, ":a :b :c .", "turtle", { config: BASE_CONFIG })).toEqual([":a :b :c .", "turtle"]);
  });

  it("is the RDF data extracted, in TriG, when it is HTML", () => {
    const [text, format] = rdfInput(rudofModule, PERSON, "html", { extraction: "rdfa", config: BASE_CONFIG });
    expect(format).toBe("trig");
    expect(people(text)).toEqual([`<${EX}bob>`]);
  });
});
