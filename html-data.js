// RDF data in HTML. rudof (0.3.43 or later) extracts the RDF data of an HTML
// page. The page reads HTML as one more format of RDF data, in all the inputs
// of RDF data. When an input is in HTML, a second menu chooses what rudof
// extracts:
//
// - Any: all the RDF data of the page (Microdata, RDFa and JSON-LD).
// - Microdata: the items of the page (itemscope, itemprop…).
// - RDFa: the RDFa attributes (vocab, typeof, property…).
// - JSON-LD: the scripts of type application/ld+json.
//
// rudof reads the extraction in its configuration ([rdf] html_extraction).
// The configuration applies to a whole session. Thus a separate session
// extracts the RDF data of each HTML input, and gives it as TriG. The other
// sessions of the page read this TriG as any other RDF data. So the RDF data
// of an HTML page can be converted, validated, queried and compared, and can
// be merged with other RDF data.
//
// The RDF data that rudof extracts has no prefixes. The TriG starts with the
// prefixes that the HTML declares (htmlPrefixes). Thus shape maps and queries
// can use them, as with the prefixes of Turtle (:alice@:Person).

import { parse, stringify } from "smol-toml";
import { RDF_FORMATS } from "./schema-convert.js";

export const HTML_FORMAT = "html";

// The ways to extract RDF data from HTML: [value, label]. The values are those
// of rudof (html_extraction).
export const HTML_EXTRACTIONS = [
  ["any", "Any"],
  ["microdata", "Microdata"],
  ["rdfa", "RDFa"],
  ["jsonld", "JSON-LD"],
];
export const DEFAULT_EXTRACTION = "any";

// The formats of the inputs of RDF data: [value, label]. The RDF formats of
// schemas (SHACL) do not have HTML.
export const DATA_FORMATS = [...RDF_FORMATS, [HTML_FORMAT, "HTML"]];

// The format of the RDF data that is extracted from HTML
const EXTRACTED_FORMAT = "trig";

export const isHtml = (format) => format === HTML_FORMAT;

const extractions = new Map(HTML_EXTRACTIONS);

// The label of a way to extract RDF data (Any for an unknown one)
export function extractionLabel(extraction) {
  return extractions.get(extraction) ?? extractions.get(DEFAULT_EXTRACTION);
}

// A configuration of rudof (TOML) with the extraction of RDF data from HTML
// over it
export function htmlConfig(toml, extraction = DEFAULT_EXTRACTION) {
  if (!extractions.has(extraction)) {
    throw new Error(`Unknown extraction of RDF data from HTML: '${extraction}'. It must be one of: ${[...extractions.keys()].join(", ")}`);
  }
  const config = parse(toml);
  config.rdf = { ...config.rdf, html_extraction: extraction };
  return stringify(config);
}

// The prefixes that an HTML page declares: [alias, iri]. The empty prefix is
// first. It is the first vocabulary of the page: the vocab of RDFa, else the
// @vocab of JSON-LD, else the namespace of the first item type of Microdata.
// The other prefixes are those of RDFa (prefix and xmlns:) and the terms of
// the contexts of JSON-LD whose IRIs end with / or #. The first declaration
// of an alias wins.
const IRI = /^[a-z][\w+.-]*:[^\s<>"{}|^`\\]+$/i;
const NAMESPACE = /^[a-z][\w+.-]*:[^\s<>"{}|^`\\]*[/#]$/i;
const ALIAS = /^[A-Za-z][\w-]*(\.[\w-]+)*$/;

// The values of an attribute in an HTML text
const attributes = (html, name) => [...html.matchAll(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "gi"))].map((m) => m[1] ?? m[2]);

function jsonLdContexts(html) {
  const contexts = [];
  for (const [, text] of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      continue; // rudof says why it cannot read it
    }
    for (const item of [json].flat()) {
      for (const context of [item?.["@context"]].flat()) if (context && typeof context === "object") contexts.push(context);
    }
  }
  return contexts;
}

export function htmlPrefixes(html) {
  const prefixes = new Map();
  const add = (alias, iri) => {
    if (!prefixes.has(alias) && (alias === "" || ALIAS.test(alias)) && IRI.test(iri ?? "")) prefixes.set(alias, iri);
  };
  const contexts = jsonLdContexts(html);
  // The empty prefix
  const vocab = attributes(html, "vocab")[0]?.trim();
  const jsonVocab = contexts.map((c) => c["@vocab"]).find((v) => typeof v === "string");
  const itemType = attributes(html, "itemtype")[0]?.trim().split(/\s+/)[0];
  const itemNamespace = itemType?.match(/^(.*[/#])[^/#]+$/)?.[1];
  add("", [vocab, jsonVocab, itemNamespace].find((iri) => iri && IRI.test(iri)));
  // RDFa: prefix="foaf: http://xmlns.com/foaf/0.1/ dc: …"
  for (const value of attributes(html, "prefix")) {
    for (const [, alias, iri] of value.matchAll(/([A-Za-z][\w.-]*):\s+(\S+)/g)) add(alias, iri);
  }
  for (const [, alias, iri] of html.matchAll(/\sxmlns:([A-Za-z][\w.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) add(alias, iri);
  // JSON-LD: the terms whose IRIs are namespaces
  for (const context of contexts) {
    for (const [term, iri] of Object.entries(context)) if (!term.startsWith("@") && typeof iri === "string" && NAMESPACE.test(iri)) add(term, iri);
  }
  return [...prefixes];
}

// The RDF data of an HTML text, as TriG with the prefixes of the HTML.
// `rudofModule` is the module of rudof. `config` is the configuration of rudof
// (TOML), with its base IRI.
export function extractRdf(rudofModule, html, { extraction = DEFAULT_EXTRACTION, config } = {}) {
  const rudof = new rudofModule.Rudof(rudofModule.RudofConfig.fromToml(htmlConfig(config, extraction)));
  try {
    rudof.readData(html, HTML_FORMAT);
    const declarations = htmlPrefixes(html).map(([alias, iri]) => `PREFIX ${alias}: <${iri}>\n`).join("");
    return `${declarations}\n${rudof.serializeData(EXTRACTED_FORMAT)}`;
  } catch (e) {
    throw new Error(`The RDF data can't be extracted from the HTML (${extractionLabel(extraction)}): ${e.message ?? e}`, { cause: e });
  } finally {
    rudof.free();
  }
}

// An input of RDF data as rudof reads it: [text, format]. HTML becomes the
// RDF data extracted from it, in TriG. The other formats stay the same.
export function rdfInput(rudofModule, text, format, options = {}) {
  return isHtml(format) ? [extractRdf(rudofModule, text, options), EXTRACTED_FORMAT] : [text, format];
}
