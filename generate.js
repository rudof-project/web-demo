// Generate: synthetic data from a ShEx, SHACL or PGSchema schema (rudof
// generate). Optionally, the data has errors, and a report tells which errors
// a correct validator of the language of the schema must find. The data is
// validated with the schema it came from as soon as it is generated.

import { el } from "./dom.js";
import { count } from "./text.js";
import { locale, t, tParts } from "./i18n.js";
import { makeTableTools } from "./table-tools.js";

// A count with thousands separators: "1,200 nodes"
const countGrouped = (n, key) => count(n, key, { grouped: true });

// The format of the schema editor (the values of #gen-language) → the
// language rudof generate reads, and the extension of the examples
export const GENERATE_LANGUAGES = { turtle: "shacl", shexc: "shex", pgschema: "pgschema" };
const EXTENSIONS = { turtle: "ttl", shexc: "shex", pgschema: "pgs" };
// The other way round: the language → the format of its examples
export const GENERATE_TARGETS = { shacl: "turtle", shex: "shexc", pgschema: "pgschema" };

// The examples of the tab, in a manifest (manifest.js, action: generate),
// which the Examples menu opens too. Each section is an example in the three
// languages, over the RDF encoding of a property graph. The three schemas
// generate the same graph. Each entry of a section is a type of data: a
// configuration of the generator.
export const GENERATE_MANIFEST = "examples/generate/manifest.yml";

// The examples of the tab from the sections of its manifest (parseSections):
// [{ id, title, comment, kinds: [example] }], each example with its kind
export function generateCatalog(tree) {
  return tree
    .filter((item) => item.section)
    .map(({ section }) => ({ id: section.id, title: section.title, comment: section.comment, kinds: section.items.filter((item) => item.example).map((item) => item.example) }))
    .filter((section) => section.kinds.length);
}

const strip = (t) => (t ?? "").trim().replace(/^<(.*)>$/s, "$1");
const local = (t) => strip(t).replace(/^.*[/#]/, "");
const jsonl = (s) =>
  (s ?? "")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));

// The node/shape associations of a ShapeMap written by the generator
function associations(shapemap) {
  return shapemap
    .split(",")
    .map((a) => a.trim())
    .filter((a) => a.includes("@"))
    .map((a) => {
      const at = a.lastIndexOf("@");
      return { node: strip(a.slice(0, at)), shape: strip(a.slice(at + 1)) };
    });
}

// The generated data validated with the schema it came from: the failing
// nodes (and, for a property graph, edges), and the entries of the report
function validateGenerated(rudofModule, generated, language, schema) {
  if (language === "pgschema") {
    const rudof = new rudofModule.Rudof();
    try {
      rudof.readData(generated.propertyGraph, "pg");
      rudof.readPgschema(schema);
      rudof.readTypemap(generated.typeMap);
      const report = rudof.validatePgschema();
      return {
        validator: "PGSchema",
        failing: new Set(report.violations.map((e) => e.nodeId)),
        entries: report.entries.map((e) => ({ id: e.nodeId, type: e.typeName, conforms: e.conforms, details: e.details })),
      };
    } finally {
      rudof.free();
    }
  }
  if (language === "shacl") {
    const report = rudofModule.validateShacl(generated.data, schema);
    const violations = report.entries.filter((e) => e.severity === "Violation");
    return {
      validator: "SHACL",
      failing: new Set(violations.map((e) => strip(e.focusNode))),
      entries: violations.map((e) => ({
        id: strip(e.focusNode),
        type: local(e.sourceShape ?? ""),
        conforms: false,
        details: [e.path && `${local(e.path)}: `, e.messages.map((m) => m.text).join("; ") || local(e.constraintComponent)].join(""),
      })),
    };
  }
  const report = rudofModule.validateShex(generated.data, schema, generated.shapemap);
  return {
    validator: "ShEx",
    failing: new Set(report.violations.map((e) => strip(e.node))),
    entries: report.entries.map((e) => ({ id: strip(e.node), type: local(e.shape), conforms: e.status === "conformant", details: e.details ?? "" })),
  };
}


// Generates, validates and compares: the result of the tab (see run in demo.js)
export function generateData(rudofModule, { schema, format, config, entities, seed }) {
  if (typeof rudofModule.generate !== "function") {
    throw new Error(t("generate.no-generate"));
  }
  const language = GENERATE_LANGUAGES[format];
  const start = performance.now();
  const generated = rudofModule.generate(schema, language, config || undefined, entities, seed);
  const millis = performance.now() - start;
  return validateWith(rudofModule, { millis, generated, language, nodes: associations(generated.shapemap) }, language, schema);
}

// Validates the generated data with a schema in one of the three languages:
// the source schema, or the same example in another language. Then it compares
// the errors of the validator with the report of the generator.
export function validateWith(rudofModule, result, language, schema) {
  const { generated, nodes } = result;
  const shapes = new Set(nodes.map((a) => a.shape)).size;
  const validation = validateGenerated(rudofModule, generated, language, schema);
  // What the validator must report: the property graph's report for PGSchema,
  // else the report of the RDF copy when the generator wrote one
  const labels = jsonl(language === "pgschema" ? generated.labels : (generated.rdfLabels ?? generated.labels));
  const expected = new Set(labels.filter((l) => l.kind !== "trap").map((l) => strip(l.node)));
  const what = language === "pgschema" ? "node-or-edge" : "node";
  const head = t("generate.head", { nodes: countGrouped(nodes.length, "node"), shapes: countGrouped(shapes, "shape") });
  let verdict;
  let kind;
  if (generated.labels) {
    const common = [...validation.failing].filter((n) => expected.has(n)).length;
    const exact = common === expected.size && common === validation.failing.size;
    const values = { head, broken: countGrouped(expected.size, what), validator: validation.validator, expected: expected.size, failing: validation.failing.size, common };
    verdict = exact ? t("generate.broken-exact", values) : t("generate.broken-not-exact", values);
    kind = exact ? "ok" : "fail";
  } else {
    verdict = validation.failing.size
      ? t("generate.fail", { head, failing: countGrouped(validation.failing.size, what), validator: validation.validator })
      : t(language === "pgschema" ? "generate.valid-pg" : "generate.valid", { head, validator: validation.validator });
    kind = validation.failing.size ? "fail" : "ok";
  }
  return { ...result, verdict, kind, labels, validation, validatedWith: language };
}


function table(headers, rows) {
  return makeTableTools(
    el("table", { className: "report" }, el("thead", {}, el("tr", {}, ...headers.map((h) => el("th", {}, h)))), el("tbody", {}, ...rows)),
  );
}

// The view of the result chosen in #gen-result-format: a text, or a table
export function serializeGenerated(result, view) {
  const { generated, labels, validation } = result;
  switch (view) {
    case "summary": {
      const row = (what, value) => el("tr", {}, el("td", {}, what), el("td", { className: "number" }, value));
      const number = (n) => n.toLocaleString(locale());
      const rows = [row(t("generate.nodes-generated"), number(result.nodes.length))];
      if (generated.propertyGraph) {
        const lines = generated.propertyGraph.split("\n").filter((l) => l.trim());
        const edges = lines.filter((l) => l.includes(")->")).length;
        rows.push(row(t("generate.pg-nodes-edges"), `${number(lines.length - edges)} / ${number(edges)}`));
      }
      if (generated.labels) {
        const broken = labels.filter((l) => l.kind !== "trap");
        rows.push(row(t("generate.report-counts"), `${number(broken.length)} (${number(broken.filter((l) => l.kind === "direct").length)}, ${number(broken.filter((l) => l.kind === "induced").length)}) / ${number(labels.length - broken.length)}`));
      }
      rows.push(row(t("generate.rejects", { validator: validation.validator }), number(validation.failing.size)));
      rows.push(row(t("generate.time"), `${Math.max(1, Math.round(result.millis)).toLocaleString(locale())} ms`));
      const perShape = new Map();
      for (const { shape } of result.nodes) perShape.set(local(shape), (perShape.get(local(shape)) ?? 0) + 1);
      for (const [shape, n] of [...perShape].sort((a, b) => b[1] - a[1])) rows.push(row(el("span", {}, ...tParts("generate.nodes-of", { shape: el("code", {}, shape) })), number(n)));
      return table([t("generate.item"), t("generate.value")], rows);
    }
    case "turtle":
      return generated.data;
    case "yarspg":
      return generated.propertyGraph ?? t("generate.no-property-graph");
    case "typemap":
      return generated.typeMap ?? t("generate.no-type-map");
    case "shapemap":
      return generated.shapemap.split(",").map((s) => s.trim()).join(",\n");
    case "report":
      if (!generated.labels) return t("generate.no-report");
      return table(
        [t("generate.node-or-edge"), t("generate.shape-or-type"), t("generate.kind"), t("generate.error"), t("generate.property")],
        labels.map((l) =>
          el(
            "tr",
            { className: l.kind === "trap" ? "ok" : "fail" },
            el("td", {}, el("code", {}, local(l.node))),
            el("td", {}, el("code", {}, local(l.shape))),
            el("td", {}, l.kind),
            el("td", {}, l.operator ?? (l.cause ? t("generate.through", { cause: local(l.cause) }) : "")),
            el("td", {}, el("code", {}, local(l.property))),
          ),
        ),
      );
    case "validation":
      if (!validation.entries.length) return t("generate.no-violations", { validator: validation.validator });
      return table(
        [t("generate.id"), t("generate.shape-or-type"), t("generate.result"), t("generate.details")],
        validation.entries.map((e) =>
          el(
            "tr",
            { className: e.conforms ? "ok" : "fail" },
            el("td", {}, el("code", {}, local(e.id))),
            el("td", {}, el("code", {}, e.type)),
            el("td", { className: "verdict-cell" }, e.conforms ? t("generate.conforms") : t("generate.fails")),
            el("td", {}, el("div", { className: "details" }, e.details)),
          ),
        ),
      );
    default:
      return "";
  }
}

// The file of a view of the result, to download it
export function generatedFile(result, view) {
  const { generated, validation } = result;
  const labels = result.validatedWith === "pgschema" ? generated.labels : (generated.rdfLabels ?? generated.labels);
  return {
    turtle: ["data.ttl", generated.data],
    yarspg: ["data.pg", generated.propertyGraph],
    typemap: ["data.typemap", generated.typeMap],
    shapemap: ["shapemap.txt", generated.shapemap],
    report: ["labels.jsonl", labels],
    validation: ["validation.json", JSON.stringify(validation.entries, null, 2)],
  }[view] ?? ["data.ttl", generated.data];
}
