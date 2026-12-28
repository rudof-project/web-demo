// The conversions of the Schema tab. A schema in ShEx, SHACL, DCTAP,
// CoShaMo, rdf-config or PGSchema changes to a different format of its
// language, to a different language, to a UML diagram or to a SPARQL query.
//
// Since rudof 0.3.51, rudof converts ShEx, SHACL, DCTAP, CoShaMo and
// rdf-config to each other through CoShaMo, the common model of the
// languages (convertSchemas). It also draws UML diagrams and writes SPARQL
// queries from CoShaMo, and converts the targets of SHACL shapes to a shape
// map. From ShEx to SHACL, a shape map becomes the targets of the shapes.
// rudof still draws UML diagrams from ShEx (UML diagram via ShEx). For a
// different format of the same language, rudof writes the schema that it
// read. Since rudof 0.3.48, rudof also draws SHACL shapes graphs and
// PG-Schemas directly (Diagram). Since rudof 0.3.53, rudof reads the UML
// diagrams that it writes (PlantUML), and converts them through CoShaMo: a
// UML result can be the schema again. What rudof cannot do yet is in
// CONVERSIONS, marked as not available, so that the page can show it.

import { shexDiagram, shaclDiagram, pgschemaDiagram, coshamoDiagram } from "./diagram-engine.js";

// The formats of RDF data: [value, label]
export const RDF_FORMATS = [
  ["turtle", "Turtle"],
  ["ntriples", "N-Triples"],
  ["rdfxml", "RDF/XML"],
  ["jsonld", "JSON-LD"],
  ["trig", "TriG"],
  ["n3", "N3"],
  ["nquads", "N-Quads"],
];

// The languages of schemas, and their formats to read: [value, label]
export const LANGUAGES = {
  shex: {
    label: "ShEx",
    formats: [
      ["shexc", "ShExC"],
      ["shexj", "ShExJ"],
      ["turtle", "ShExR (Turtle)"],
      ["ntriples", "ShExR (N-Triples)"],
      ["rdfxml", "ShExR (RDF/XML)"],
      ["trig", "ShExR (TriG)"],
      ["nquads", "ShExR (N-Quads)"],
    ],
  },
  shacl: { label: "SHACL", formats: RDF_FORMATS },
  dctap: { label: "DCTAP", formats: [["dctap", "CSV"]] },
  coshamo: { label: "CoShaMo", formats: [["yaml", "YAML"]] },
  "rdf-config": { label: "rdf-config", formats: [["yaml", "YAML"]] },
  // The UML diagrams that rudof writes (rudof 0.3.53)
  uml: { label: "UML (PlantUML)", formats: [["plantuml", "PlantUML"]] },
  pgschema: { label: "PGSchema", formats: [["pgschema", "PGSchemaC"]] },
};

// The languages that rudof converts through CoShaMo
export const COSHAMO_LANGUAGES = ["shex", "shacl", "dctap", "coshamo", "rdf-config", "uml"];

// What a schema can be converted to, and its formats: [value, label,
// available]. A format that is not available is shown, and cannot be chosen.
export const TARGETS = {
  shex: {
    label: "ShEx",
    formats: [
      ["shexc", "ShExC", true],
      ["shexj", "ShExJ", true],
      ["turtle", "ShExR (Turtle)", true],
      ["ntriples", "ShExR (N-Triples)", true],
      ["rdfxml", "ShExR (RDF/XML)", true],
      ["trig", "ShExR (TriG)", true],
      ["n3", "ShExR (N3)", true],
      ["nquads", "ShExR (N-Quads)", true],
    ],
  },
  shacl: {
    label: "SHACL",
    formats: LANGUAGES.shacl.formats.map(([value, label]) => [value, label, true]),
  },
  dctap: {
    label: "DCTAP",
    formats: [
      ["internal", "As rudof reads it", true],
      ["dctap-json", "JSON", true],
      ["dctap-csv", "CSV", true],
    ],
  },
  coshamo: { label: "CoShaMo", formats: [["yaml", "YAML", true]] },
  "rdf-config": { label: "rdf-config", formats: [["yaml", "YAML", true]] },
  shapemap: {
    label: "Shape map, from the targets",
    formats: [
      ["shapemap", "Compact", true],
      ["shapemap-json", "JSON", true],
    ],
  },
  pgschema: {
    label: "PGSchema",
    formats: [
      ["pgschema-internal", "As rudof reads it", true],
      ["pgschemac", "PGSchemaC", false],
    ],
  },
  uml: { label: "UML diagram (via ShEx)", formats: [["plantuml", "PlantUML", true]] },
  "coshamo-uml": { label: "UML diagram (via CoShaMo)", formats: [["plantuml", "PlantUML", true]] },
  diagram: { label: "Diagram", formats: [["plantuml", "PlantUML", true]] },
  sparql: { label: "SPARQL query", formats: [["sparql", "SPARQL", true]] },
};

// What rudof can convert each language to
export const CONVERSIONS = {
  shex: ["shex", "shacl", "dctap", "coshamo", "rdf-config", "uml", "coshamo-uml", "sparql"],
  shacl: ["shacl", "shex", "dctap", "coshamo", "rdf-config", "shapemap", "diagram", "uml", "coshamo-uml", "sparql"],
  dctap: ["dctap", "shex", "shacl", "coshamo", "rdf-config", "uml", "coshamo-uml", "sparql"],
  coshamo: ["coshamo", "shex", "shacl", "dctap", "rdf-config", "shapemap", "coshamo-uml", "sparql"],
  "rdf-config": ["rdf-config", "shex", "shacl", "dctap", "coshamo", "shapemap", "coshamo-uml", "sparql"],
  uml: ["shex", "shacl", "dctap", "coshamo", "rdf-config", "shapemap", "uml", "coshamo-uml", "sparql"],
  pgschema: ["pgschema", "diagram"],
};

export function canConvert(from, to, format) {
  if (!CONVERSIONS[from]?.includes(to)) return false;
  if (format === undefined) return true;
  return TARGETS[to].formats.some(([value, , available]) => value === format && available);
}

// The target that a schema is converted to when it is chosen: another
// format, or ShEx
export const DEFAULT_TARGET = {
  shex: ["shex", "turtle"],
  shacl: ["shex", "shexc"],
  dctap: ["shex", "shexc"],
  coshamo: ["shex", "shexc"],
  "rdf-config": ["coshamo", "yaml"],
  uml: ["shex", "shexc"],
  pgschema: ["pgschema", "pgschema-internal"],
};

const formatLabel = (formats, value) => formats.find(([v]) => v === value)?.[1] ?? value;

export function sourceLabel({ language, format }) {
  const { label, formats } = LANGUAGES[language];
  return formats.length > 1 ? `${label} (${formatLabel(formats, format)})` : label;
}

export function targetLabel({ to, format }) {
  const { label, formats } = TARGETS[to];
  return formats.length > 1 ? `${label} (${formatLabel(formats, format)})` : label;
}

// Whether a ShEx schema imports other schemas: IMPORT <iri> in ShExC,
// "imports" in ShExJ, shex:imports in ShExR (RDF)
export function hasShexImports(text, format) {
  if (format === "shexc") return /^\s*import\s*</im.test(text);
  if (format === "shexj") {
    try {
      const imports = JSON.parse(text).imports;
      return Array.isArray(imports) && imports.length > 0;
    } catch {
      return false;
    }
  }
  return /shex:imports\b|ns\/shex#imports>/.test(text);
}

// Whether a ShExC schema imports a schema by a relative IRI, which is
// resolved against the base of the schema
export const hasRelativeImports = (text) => /^\s*import\s*<(?![a-z][\w+.-]*:)/im.test(text);

// Why the schemas that a schema imports cannot be read: rudof gets them with
// readShexAsync, which only rudof with endpoints has (it needs JSPI)
export const IMPORTS_NEED_ENDPOINTS =
  "This schema imports other schemas (IMPORT). rudof can get them only in browsers with JSPI (Chrome and Edge 137 or later), with rudof with endpoints, which this page could not load.";

// Reads a ShEx schema in a rudof session: with its imports (a promise, when
// it has imports), which rudof gets with fetch. `base` resolves relative
// imports.
export function readShexSchema(rudof, text, format, base) {
  if (!hasShexImports(text, format)) return rudof.readShex(text, format);
  if (typeof rudof.readShexAsync !== "function") throw new Error(IMPORTS_NEED_ENDPOINTS);
  return rudof.readShexAsync(text, format, base);
}

// Reads a schema in a rudof session, to check it and then convert it. source
// is { language, format, text, config, base }. config is the configuration of
// rudof for DCTAP (its prefixes, see dctap.js). base is the base of the
// imports of a ShEx schema. A promise when a ShEx schema has imports.
export function readSchema(rudof, { language, format, text, config, base }) {
  rudof.resetAll();
  if (config) rudof.updateConfig(config);
  if (language === "shex") return readShexSchema(rudof, text, format, base);
  else if (language === "shacl") rudof.readShacl(text, format);
  else if (language === "dctap") rudof.readDctap(text, "csv");
  else if (language === "pgschema") rudof.readPgschema(text);
  // rudof keeps no CoShaMo model in a session: it checks the model with a
  // conversion
  else if (language === "coshamo" || language === "rdf-config") rudof.convertSchemas(text, language, "coshamo", "yaml", "yaml", BASE);
  else if (language === "uml") rudof.convertSchemas(text, "uml", "coshamo", "plantuml", "yaml", BASE);
  else throw new Error(`unknown schema language: ${language}`);
}

// The base of the IRIs of the conversions of rudof. rudof in WebAssembly
// needs one to read ShEx schemas.
export const BASE = "http://example.org/";

// What rudof converts through CoShaMo: the text of a schema read in rudof,
// and its mode and format for convertSchemas. rudof converts SHACL in Turtle
// only, and ShEx in ShExC and ShExJ.
function coshamoInput(rudof, { language, format, text }) {
  if (language === "shex") {
    if ((format === "shexc" || format === "shexj") && !hasShexImports(text, format)) return [text, "shex", format];
    return [rudof.serializeCurrentShex("shexc"), "shex", "shexc"];
  }
  if (language === "shacl") return format === "turtle" ? [text, "shacl", "turtle"] : [rudof.serializeShacl("turtle"), "shacl", "turtle"];
  if (language === "dctap") return [text, "dctap", "csv"];
  if (language === "uml") return [text, "uml", "plantuml"];
  return [text, language, "yaml"];
}

// The schema read in rudof (readSchema), converted by rudof through CoShaMo.
// From ShEx to SHACL, a shape map gives the targets of the shapes.
function throughCoshamo(rudof, source, to, format, shapemap) {
  const [text, mode, inputFormat] = coshamoInput(rudof, source);
  const targets = mode === "shex" && to === "shacl" && shapemap?.trim() ? shapemap : null;
  return rudof.convertSchemas(text, mode, to, inputFormat, format, BASE, null, null, null, targets);
}

// The UML diagram of the schema read in rudof, drawn from CoShaMo
function umlThroughCoshamo(rudof, source) {
  const [text, mode, inputFormat] = coshamoInput(rudof, source);
  return coshamoDiagram(rudof, text, mode, inputFormat, BASE);
}

// The ShEx schema (ShExJ) of the schema read in rudof
function toShexj(rudof, source) {
  if (source.language === "shex") return rudof.serializeCurrentShex("shexj");
  return throughCoshamo(rudof, source, "shex", "shexj");
}

// Converts the schema in rudof (readSchema). The result is text, or a diagram
// (diagram-engine.js) for UML. shexSession is a second rudof session, for the
// formats that rudof writes only from a schema that it read: ShExR, SHACL in
// other RDF formats than Turtle, and DCTAP as rudof reads it. options:
// shapemap, the shape map that gives the targets of SHACL shapes from ShEx.
export function convertSchema(rudof, shexSession, source, { to, format }, { shapemap } = {}) {
  if (!canConvert(source.language, to, format)) {
    throw new Error(`rudof can't convert ${sourceLabel(source)} to ${targetLabel({ to, format })} yet`);
  }
  const same = source.language === to;
  if (to === "pgschema") return rudof.serializePgschema("compact");
  if (to === "diagram") return source.language === "shacl" ? shaclDiagram(rudof) : pgschemaDiagram(rudof);
  if (to === "coshamo-uml") return umlThroughCoshamo(rudof, source);
  if (to === "sparql") return throughCoshamo(rudof, source, "sparql", "internal");
  if (to === "shapemap") return throughCoshamo(rudof, source, "shapemap", format === "shapemap-json" ? "json" : "default");
  if (to === "coshamo" || to === "rdf-config") return throughCoshamo(rudof, source, to, "yaml");
  if (to === "shacl") {
    if (same) return rudof.serializeShacl(format);
    const turtle = throughCoshamo(rudof, source, "shacl", "turtle", shapemap);
    if (format === "turtle") return turtle;
    shexSession.resetAll();
    shexSession.readShacl(turtle, "turtle");
    return shexSession.serializeShacl(format);
  }
  if (to === "dctap") {
    if (same && format !== "dctap-csv") return rudof.serializeDctap(format === "dctap-json" ? "json" : "internal");
    if (format === "dctap-json") return throughCoshamo(rudof, source, "dctap", "json");
    const csv = throughCoshamo(rudof, source, "dctap", "csv");
    if (format === "dctap-csv") return csv;
    shexSession.resetAll();
    shexSession.readDctap(csv, "csv");
    return shexSession.serializeDctap("internal");
  }
  // A ShEx schema to ShEx or UML: from the schema read (with its imports)
  if (source.language === "shex" && to === "uml") return shexDiagram(rudof);
  if (source.language === "shex" && to === "shex") return rudof.serializeCurrentShex(format);
  // ShEx, and the UML diagram of ShEx
  const shexj = toShexj(rudof, source);
  if (to === "shex" && (format === "shexc" || format === "shexj")) return throughCoshamo(rudof, source, "shex", format);
  shexSession.resetAll();
  shexSession.readShex(shexj, "shexj");
  if (to === "uml") return shexDiagram(shexSession);
  return shexSession.serializeCurrentShex(format);
}

// Whether a result (to, format) can be read back as a source: its language
// and format, or undefined
export function asSource({ to, format }) {
  if (to === "dctap" && format === "dctap-csv") return { language: "dctap", format: "dctap" };
  // Both UML diagrams of a schema (rudof 0.3.53)
  if ((to === "uml" || to === "coshamo-uml") && format === "plantuml") return { language: "uml", format: "plantuml" };
  const language = LANGUAGES[to];
  if (!language) return undefined;
  return language.formats.some(([value]) => value === format) ? { language: to, format } : undefined;
}
