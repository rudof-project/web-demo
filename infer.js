// Infer: rudof (0.3.49 or later) applies rules to RDF data and infers new
// triples. Each engine reads its rules in its own formats:
//
// - shacl: the SHACL 1.2 inference rules of a shapes graph (sh:rule, triple
//   rules, SPARQL rules, rule sets…), in an RDF format. rudof runs them with
//   inferShacl.
// - srl: a SPARQL 1.2 RL rule set (RULE { head } WHERE { body }). rudof
//   reads it with readRules and runs it with infer.
//
// The result is only the inferred triples, not the triples of the data. Other
// engines can be added to INFER_ENGINES, with their formats, their example
// and the functions of rudof that read and run their rules.

import { RDF_FORMATS } from "./schema-convert.js";
import { count } from "./text.js";
import { t } from "./i18n.js";

export const INFER_ENGINES = {
  shacl: {
    label: t("infer.shacl-1-2-rules"),
    formats: RDF_FORMATS,
    example: "shacl-rules/person.ttl",
    read: (rudof, text, format) => rudof.readShacl(text, format),
    infer: (rudof, format) => rudof.inferShacl(format),
  },
  srl: {
    label: "SPARQL 1.2 RL",
    formats: [["srl", "SPARQL 1.2 RL"]],
    example: "srl-rules/person.srl",
    read: (rudof, text) => rudof.readRules(text, "srl"),
    infer: (rudof, format) => rudof.infer(format),
  },
};
export const DEFAULT_INFER_ENGINE = "shacl";

// The formats of the inferred triples
export const INFER_RESULT_FORMATS = RDF_FORMATS;

const engineOf = (engine) => INFER_ENGINES[engine] ?? INFER_ENGINES[DEFAULT_INFER_ENGINE];

// The formats of the rules of an engine: [value, label]
export const rulesFormats = (engine) => engineOf(engine).formats;

// Reads the rules of an engine in a session of rudof, which has the data
export function readRules(rudof, engine, text, format) {
  engineOf(engine).read(rudof, text, format);
}

// The triples that the rules of the session infer from its data, in an RDF
// format
export function inferredTriples(rudof, engine, format = "turtle") {
  return engineOf(engine).infer(rudof, format);
}

// The number of triples of N-Triples: one triple a line
export const countTriples = (ntriples) => ntriples.split("\n").filter((line) => line.trim() && !line.trim().startsWith("#")).length;

export function inferVerdict(triples, engine, formatLabel) {
  const { label } = engineOf(engine);
  if (triples === 0) return t("infer.none", { engine: label });
  return t("infer.verdict", { triples: count(triples, "triple"), engine: label, format: formatLabel });
}
