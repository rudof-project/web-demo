// The Compare tab: two RDF graphs, or two schemas, compared by rudof.
//
// RDF data (rudof 0.3.36, diffData): rudof tells the relation between the two
// graphs. It ignores the names of the blank nodes. The relation is isomorphic,
// equivalent (each graph contains the other), subgraph, supergraph or
// different. rudof also gives the triples of each graph that the other graph
// does not have. The mode tells how rudof can map the blank nodes of a graph
// to the terms of the other graph. rudof uses this map when it checks if a
// graph contains the other graph.
//
// Schemas (compareSchemas): rudof compares two shapes of two schemas,
// property by property, and writes a report. Since rudof 0.3.51, rudof
// compares ShEx schemas and SHACL shapes graphs through CoShaMo, also a ShEx
// shape with a SHACL shape: each schema has its own language. It does not say
// yet whether the schemas are equivalent, or one contains the other, and it
// cannot compare the other languages yet.

import { count } from "./text.js";
import { elementIn as el } from "./dom.js";
import { makeTableTools } from "./table-tools.js";
import { iriCode } from "./iri-links.js";
import { t } from "./i18n.js";

// The modes of the comparison of RDF graphs: [value, label, title]
export const DATA_MODES = [
  ["injective", t("compare.injective"), t("compare.injective-title")],
  ["homomorphic", t("compare.homomorphic"), t("compare.homomorphic-title")],
  ["entailment", t("compare.entailment"), t("compare.entailment-title")],
];

// The kinds of data and the languages of schemas that can be compared. The
// others are in the menus, and cannot be chosen.
export const DATA_KINDS = [
  ["rdf", "RDF", true],
  ["pg", t("common.property-graph"), false],
];
export const SCHEMA_LANGUAGES = [
  ["shex", "ShEx", true],
  ["shacl", "SHACL", true],
  ["dctap", "DCTAP", false],
  ["pgschema", "PGSchema", false],
];
// The formats of the schemas of each language that rudof compares. rudof
// stops when it compares ShExR. The page reads SHACL in any RDF format, and
// rudof compares it in Turtle.
export const SCHEMA_FORMATS = {
  shex: [
    ["shexc", "ShExC", true],
    ["shexj", "ShExJ", true],
    ["turtle", "ShExR (Turtle)", false],
  ],
  shacl: [
    ["turtle", "Turtle", true],
    ["ntriples", "N-Triples", true],
    ["rdfxml", "RDF/XML", true],
    ["jsonld", "JSON-LD", true],
    ["trig", "TriG", true],
    ["n3", "N3", true],
    ["nquads", "N-Quads", true],
  ],
};
export const SHEX_FORMATS = SCHEMA_FORMATS.shex;

// The base of the IRIs of the schemas: rudof in WebAssembly needs one
const BASE = "http://example.org/";

// A schema to compare, read in a session of rudof to check it: the text and
// the format that rudof compares, and the IRI of its first shape (the shape
// compared when none is written). A SHACL shapes graph is compared in Turtle.
// Its first shape is the first one of its ShEx.
export function readComparedSchema(rudof, language, text, format) {
  if (language === "shex") {
    rudof.resetShex();
    rudof.readShex(text, format);
    return { schema: text, format, first: JSON.parse(rudof.serializeCurrentShex("shexj")).shapes?.[0]?.id };
  }
  if (language === "shacl") {
    rudof.resetShacl();
    rudof.readShacl(text, format);
    const turtle = rudof.serializeShacl("turtle");
    let first;
    try {
      first = JSON.parse(rudof.convertSchemas(turtle, "shacl", "shex", "turtle", "shexj", BASE)).shapes?.[0]?.id;
    } catch {
      // ShEx cannot have all the shapes: the shape must be written
    }
    return { schema: turtle, format: "turtle", first };
  }
  throw new Error(t("compare.no-language", { language }));
}

// The report of rudof on two shapes: { language, schema, format, iri } each
export function compareShapes(rudof, first, second) {
  return rudof.compareSchemas(first.schema, second.schema, first.language, second.language, first.format, second.format, BASE, BASE, first.iri, second.iri).trimEnd();
}

const RELATIONS = {
  isomorphic: [t("compare.isomorphic"), "ok"],
  equivalent: [t("compare.equivalent"), "ok"],
  subgraph: [t("compare.subgraph"), "fail"],
  supergraph: [t("compare.supergraph"), "fail"],
  different: [t("compare.different"), "fail"],
};


// The verdict of a comparison of graphs (a GraphDiff of rudof), and its kind
export function dataVerdict(diff) {
  const [text, kind] = RELATIONS[diff.relation] ?? [t("compare.relation", { relation: diff.relation }), "fail"];
  const differences = [];
  if (diff.onlyInFirst.length) differences.push(t("compare.only-in-first", { triples: count(diff.onlyInFirst.length, "triple") }));
  if (diff.onlyInSecond.length) differences.push(t("compare.only-in-second", { triples: count(diff.onlyInSecond.length, "triple") }));
  return { verdict: differences.length ? `${text} · ${differences.join(", ")}` : text, kind };
}

// The terms of a triple in N-Triples (without the final "."): subject,
// predicate and object. A triple term (<<( s p o )>>) is one term.
export function splitTriple(line) {
  const terms = [];
  let i = 0;
  const text = line.trim().replace(/\s*\.$/, "");
  while (i < text.length) {
    if (/\s/.test(text[i])) {
      i += 1;
      continue;
    }
    const start = i;
    if (text.startsWith("<<(", i)) {
      let depth = 0;
      for (; i < text.length; i++) {
        if (text.startsWith("<<(", i)) depth += 1;
        else if (text.startsWith(")>>", i) && --depth === 0) {
          i += 3;
          break;
        }
      }
    } else if (text[i] === "<") {
      i = text.indexOf(">", i) + 1 || text.length;
    } else if (text[i] === '"') {
      for (i += 1; i < text.length && text[i] !== '"'; i++) if (text[i] === "\\") i += 1;
      i += 1;
      // A language tag or a datatype
      if (text[i] === "@") while (i < text.length && !/\s/.test(text[i])) i += 1;
      else if (text.startsWith("^^<", i)) i = text.indexOf(">", i) + 1 || text.length;
    } else {
      while (i < text.length && !/\s/.test(text[i])) i += 1;
    }
    terms.push(text.slice(start, i));
  }
  return terms.length === 3 ? terms : [text, "", ""];
}

// An IRI of N-Triples (<…>) as a prefixed name, when a prefix ([alias, iri])
// has it, else as it is. The datatype of a literal too. The longest
// namespace wins, and the last prefix of the same namespace (those of the
// documents come after the common ones).
export function compactTerm(term, prefixes = []) {
  const compact = (iri) => {
    let best;
    for (const [alias, namespace] of prefixes) {
      if (namespace && iri.startsWith(namespace) && /^[A-Za-z_][\w-]*$|^$/.test(iri.slice(namespace.length)) && (!best || namespace.length >= best[1].length)) best = [alias, namespace];
    }
    return best ? `${best[0]}:${iri.slice(best[1].length)}` : `<${iri}>`;
  };
  const iri = term.match(/^<([^<>]*)>$/);
  if (iri) return compact(iri[1]);
  const typed = term.match(/^(".*")\^\^<([^<>]*)>$/s);
  if (typed) return `${typed[1]}^^${compact(typed[2])}`;
  return term;
}


// A table of the triples of each graph that the other graph does not have. You
// can sort and filter the table. Also the blank nodes of the first graph that
// match terms in the second graph. `prefixes`: those of the names of the IRIs.
export function differencesView(doc, diff, prefixes = []) {
  const box = el(doc, "div", { className: "compare-differences" });
  const rows = [
    ...diff.onlyInFirst.map((t) => ["First", t]),
    ...diff.onlyInSecond.map((t) => ["Second", t]),
  ];
  if (!rows.length) {
    box.append(el(doc, "p", { className: "hint" }, t("compare.no-differences")));
  } else {
    const cell = (term) => el(doc, "td", {}, iriCode(doc, compactTerm(term, prefixes), prefixes));
    const table = el(
      doc,
      "table",
      { className: "report compare-table" },
      el(doc, "thead", {}, el(doc, "tr", {}, ...[t("compare.only-in"), t("compare.subject"), t("compare.predicate"), t("compare.object")].map((h) => el(doc, "th", {}, h)))),
      el(doc, "tbody", {}, ...rows.map(([graph, triple]) => el(doc, "tr", {}, el(doc, "td", {}, graph), ...splitTriple(triple).map(cell)))),
    );
    box.append(makeTableTools(table));
  }
  if (diff.firstToSecond.length) {
    box.append(
      el(doc, "p", { className: "hint compare-bnodes" }, diff.exact ? t("compare.blank-nodes-matched") : t("compare.blank-nodes-maybe")),
      el(doc, "ul", { className: "compare-bnodes" }, ...diff.firstToSecond.map(([from, to]) => el(doc, "li", {}, el(doc, "code", {}, `${from} → ${compactTerm(to, prefixes)}`)))),
    );
  }
  return box;
}

// Changes a shape label to an IRI. The label is a prefixed name, an <iri> or
// an IRI, and the prefixes of its schema are [alias, iri]. Gives undefined
// when the label is empty.
export function shapeIri(label, prefixes = []) {
  const value = label.trim();
  if (!value) return undefined;
  const angle = value.match(/^<(.*)>$/);
  if (angle) return angle[1];
  if (/^[a-z][\w+.-]*:\/\//i.test(value)) return value;
  const prefixed = value.match(/^([A-Za-z][\w.-]*)?:(.*)$/);
  const namespace = prefixed && new Map(prefixes).get(prefixed[1] ?? "");
  if (namespace === undefined || namespace === null) throw new Error(t("compare.no-prefix", { shape: value }));
  return namespace + prefixed[2];
}
