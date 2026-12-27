// DCTAP (https://www.dublincore.org/specifications/dctap/): tabular
// application profiles, which rudof converts to ShEx. The names of DCTAP are
// prefixed names (foaf:name) or names without a prefix (Person). Thus rudof
// needs the prefixes and the base IRI of the profile. The demo gives them as
// Turtle declarations,
//
//   BASE <http://example.org/>
//   PREFIX foaf: <http://xmlns.com/foaf/0.1/>
//
// which this module turns into the configuration of rudof (TOML).

// The style of the cells of each column of DCTAP, for the highlighting of
// profiles (languages/dctap) and their table view (table-view.js). The names
// are in lower case because DCTAP headers can be in any case.
export const COLUMNS = {
  shapeid: "typeName",
  shapelabel: "string",
  propertyid: "propertyName",
  propertylabel: "string",
  mandatory: "bool",
  repeatable: "bool",
  valuenodetype: "keyword",
  valuedatatype: "typeName",
  valueconstraint: "string",
  valueconstrainttype: "keyword",
  valueshape: "typeName",
  note: "comment",
  extends: "typeName",
};

// The class of the cells of a column of a profile in its table view
export const columnClass = (header) => `cell-${COLUMNS[String(header).trim().toLowerCase()] ?? "plain"}`;

// The prefixes that rudof knows without being told (PrefixMap::basic)
export const BASIC_PREFIXES = {
  rdf: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  rdfs: "http://www.w3.org/2000/01/rdf-schema#",
  xsd: "http://www.w3.org/2001/XMLSchema#",
  sh: "http://www.w3.org/ns/shacl#",
  dc: "http://purl.org/dc/elements/1.1/",
};

// The base IRI of the rest of rudof: there is no current directory to take it
// from in a browser.
const RUDOF_BASE = "http://base/";

// The base and the prefixes of Turtle declarations (PREFIX, @prefix, BASE,
// @base, in any case), and the lines that are not declarations.
export function parsePrefixes(text) {
  const prefixes = {};
  let base;
  const errors = [];
  text.split(/\r?\n/).forEach((line, i) => {
    // A comment starts with a # out of an IRI
    const code = line.replace(/^((?:[^#<]|<[^>]*>)*)#.*$/, "$1").trim();
    if (!code) return;
    const prefix = code.match(/^@?prefix\s+([A-Za-z][\w.-]*)?:\s*<([^<>\s]*)>\s*\.?$/i);
    if (prefix) {
      prefixes[prefix[1] ?? ""] = prefix[2];
      return;
    }
    const baseIri = code.match(/^@?base\s+<([^<>\s]*)>\s*\.?$/i);
    if (baseIri) {
      base = baseIri[1];
      return;
    }
    errors.push(`line ${i + 1}: "${code}" is not a PREFIX or BASE declaration`);
  });
  return { base, prefixes, errors };
}

const toml = (value) => JSON.stringify(value);

// The configuration of rudof (TOML) for a profile with these declarations. It
// has the base IRI of names without a prefix, the prefixes (with the basic
// prefixes of rudof) and the separator of the values of picklists. The base of
// the sections of the configuration of rudof that read IRIs. Without a base,
// rudof uses the current directory, but it cannot do this in WebAssembly.
export const BASE_CONFIG = ["rdf", "shex", "service"].map((section) => `[${section}]\nbase_iri = ${toml(RUDOF_BASE)}\n`).join("\n");

export function dctapConfig(declarations, { picklistSeparator = " " } = {}) {
  const { base, prefixes, errors } = parsePrefixes(declarations);
  if (errors.length) throw new Error(`The prefixes of the DCTAP profile can't be read: ${errors.join("; ")}`);
  const all = { ...BASIC_PREFIXES, ...prefixes };
  const separator = { picklist_delimiter: picklistSeparator };
  const lines = [
    BASE_CONFIG,
    "[tap]",
    ...Object.entries(separator).map(([key, value]) => `${key} = ${toml(value)}`),
    "",
    "[tap2shex]",
    `base_iri = ${toml(base ?? prefixes[""] ?? "http://example.org/")}`,
    "",
    "[tap2shex.dctap]",
    ...Object.entries(separator).map(([key, value]) => `${key} = ${toml(value)}`),
    "",
    "[tap2shex.prefixmap]",
    ...Object.entries(all).map(([alias, iri]) => `${toml(alias)} = ${toml(iri)}`),
  ];
  return `${lines.join("\n")}\n`;
}

// The profile as a SHACL shapes graph in Turtle (rudof 0.3.51 or later), to
// validate data with SHACL. A profile has no targets. Thus rudof converts it
// to ShEx, and then the ShEx schema to SHACL, with the shape map as the
// targets of the shapes. rudof is a session with the configuration of the
// profile (dctapConfig).
export function profileToShacl(rudof, profile, shapemap) {
  const shexc = rudof.convertSchemas(profile, "dctap", "shex", "csv", "shexc", RUDOF_BASE);
  return rudof.convertSchemas(shexc, "shex", "shacl", "shexc", "turtle", RUDOF_BASE, null, null, null, shapemap?.trim() ? shapemap : null);
}
