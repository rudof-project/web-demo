// The examples of the inputs: the files of examples/inputs/<kind>/. Each
// folder is a kind of input (rdf, shex, shacl, shapemap, sparql…), and each
// file in it is an example in the Load examples menu of the inputs of that
// kind. To add an example, add a file to the folder of its kind.
//
// - The extension of a file gives its format (EXTENSION_FORMATS).
// - The label in the menu is the first line of the file, when it is a comment
//   (`# SELECT: names and birth dates`). Otherwise it comes from the name of
//   the file: blank-nodes.ttl is "Blank nodes". In a folder with several
//   formats, the label also has the format: "Blank nodes (RDF/XML)".
// - An input of the page names its suggested example, by its path in
//   examples/inputs/ (data-example="rdf/person.ttl"). The page has no example
//   text of its own.
//
// The build puts the files in the page (import.meta.glob), and also publishes
// them (vite.config.js), so manifests can use them by URL.

const FILES = import.meta.glob("./examples/inputs/*/*", { query: "?raw", import: "default", eager: true });

// The format of a file, by its extension: the values of the format menus
export const EXTENSION_FORMATS = {
  ttl: "turtle",
  nt: "ntriples",
  nq: "nquads",
  n3: "n3",
  rdf: "rdfxml",
  jsonld: "jsonld",
  trig: "trig",
  html: "html",
  shex: "shexc",
  shexj: "shexj",
  csv: "dctap",
  pg: "yarspg",
  pgs: "pgschema",
  sm: "shapemap",
  tm: "typemap",
  rq: "sparql",
  srl: "srl",
  yaml: "yaml",
  puml: "plantuml",
};

// The names of the formats, for the labels
const FORMAT_NAMES = {
  turtle: "Turtle",
  ntriples: "N-Triples",
  nquads: "N-Quads",
  n3: "N3",
  rdfxml: "RDF/XML",
  jsonld: "JSON-LD",
  trig: "TriG",
  html: "HTML",
  shexc: "ShExC",
  shexj: "ShExJ",
};

const extensionOf = (file) => file.split(".").pop().toLowerCase();

// The label of an example: its first line, when it is a comment, or its name
export function labelOf(file, text) {
  const comment = text.match(/^#\s*(.+?)\s*$/m);
  if (comment && text.trimStart().startsWith("#")) return comment[1];
  const name = file.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// The examples by kind, each one { path, kind, file, label, format, text }
const CATALOG = {};
for (const [key, raw] of Object.entries(FILES)) {
  const [kind, file] = key.replace("./examples/inputs/", "").split("/");
  const text = raw.replace(/\r?\n$/, "");
  (CATALOG[kind] ??= []).push({ path: `${kind}/${file}`, kind, file, format: EXTENSION_FORMATS[extensionOf(file)], text, label: labelOf(file, text) });
}
for (const examples of Object.values(CATALOG)) {
  const formats = new Set(examples.map((e) => e.format));
  if (formats.size > 1) for (const e of examples) e.label += ` (${FORMAT_NAMES[e.format] ?? e.format})`;
  examples.sort((a, b) => a.label.localeCompare(b.label));
}

// The kinds of examples: the folders of examples/inputs/
export const EXAMPLE_KINDS = Object.keys(CATALOG).sort();

// The examples of a kind, in the order of their labels
export const examplesOf = (kind) => CATALOG[kind] ?? [];

// An example by its path (rdf/person.ttl), or undefined
export const exampleOf = (path) => {
  const [kind] = String(path).split("/");
  return examplesOf(kind).find((e) => e.path === path);
};

// The text of an example, without its last line end, or undefined
export const exampleText = (path) => exampleOf(path)?.text;
