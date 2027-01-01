// The settings of rudof that the user changes (the gear of the header). They
// are the configuration of rudof (rudof.toml, see the configuration reference
// of rudof) for all the operations of the page.
//
// SETTINGS lists the settings that change what rudof does in the page, by
// sections. Any other setting can be written as TOML (`toml`), such as
// endpoints of [rdf.endpoints.<name>], with their prefixes. The browser keeps
// the settings (only those that differ from the defaults).
//
// Each operation has its own configuration (the base IRI of the page, the
// prefixes of a DCTAP profile, the options of SHACL…). The settings replace
// the values of this configuration (configWithSettings).

import { parse, stringify } from "smol-toml";
import { COMMON_PREFIXES } from "./prefixes.js";
import { t } from "./i18n.js";

const COLORS = ["black", "white", "gray", "red", "green", "blue", "yellow", "cyan", "light_blue", "light_green", "light_coral", "light_gray"];
const colorOptions = COLORS.map((c) => [c, t(`settings.color.${c}`)]);

// Tables that rudof reads as one item. A setting in one of these tables writes
// all the table, with the defaults of rudof for the other keys.
export const GROUPS = {
  "shex2uml.class_skin": { background_color: "light_blue", border_color: "black", arrow_color: "black" },
  "rdf.visualization.uri_style": { line_color: "blue", line_thickness: 1, background_color: "white", round_corner: 25 },
  "rdf.visualization.bnode_style": { line_color: "blue", line_thickness: 1, background_color: "gray", round_corner: 25 },
  "rdf.visualization.literal_style": { line_color: "black", line_thickness: 1, background_color: "cyan", round_corner: 0 },
  // The boxes of triple terms (rudof 0.3.46)
  "rdf.visualization.asserted_triple_term_style": { line_color: "blue", line_thickness: 1, background_color: "light_blue", round_corner: 10, line_style: "normal" },
  "rdf.visualization.non_asserted_triple_term_style": { line_color: "gray", line_thickness: 1, background_color: "light_gray", round_corner: 10, line_style: "dashed" },
  // The boxes of property graphs and PG-Schemas, and of SHACL shapes graphs (rudof 0.3.48)
  "pg.visualization.node_style": { line_color: "blue", line_thickness: 1, background_color: "light_blue", round_corner: 0, line_style: "normal" },
  "pg.visualization.edge_style": { line_color: "red", line_thickness: 1, background_color: "light_coral", round_corner: 0, line_style: "normal" },
  "shacl.visualization.shape_style": { line_color: "green", line_thickness: 1, background_color: "light_green", round_corner: 0, line_style: "normal" },
  "shacl.visualization.logical_style": { line_color: "black", line_thickness: 1, background_color: "white", round_corner: 0, line_style: "normal" },
};

// A color of a table of GROUPS
const groupColor = (group, key, label) => ({
  key: `${group}.${key}`,
  label,
  type: "select",
  default: GROUPS[group][key],
  options: colorOptions,
  group,
});

// The style of the lines of a table of GROUPS
const LINE_STYLES = [["normal", t("settings.option.normal")], ["bold", t("settings.option.bold")], ["dashed", t("settings.option.dashed")], ["dotted", t("settings.option.dotted")]];
const groupLine = (group, label) => ({ key: `${group}.line_style`, label, type: "select", default: GROUPS[group].line_style, options: LINE_STYLES, group });

// The operators of the UML diagrams of ShEx (rudof 0.3.53): AND, OR, NOT,
// and the groups of properties (EACH OF, ONE OF). Since rudof 0.3.56, also the
// node {| |} of a triple with reifiers (RDF 1.2). rudof reads their tables
// key by key, and their colors are numbers (#rrggbb) by default. Their menus
// have the color of rudof first, then the named colors.
const OPERATOR_SHAPES = [["hexagon", t("settings.option.hexagon")], ["barrel", t("settings.option.barrel")], ["ellipse", t("settings.option.ellipse")], ["rounded_rectangle", t("settings.option.rounded-rectangle")], ["rectangle", t("settings.option.rectangle")]];
const UML_OPERATORS = [
  ["and", "AND", "hexagon", "#156082", t("settings.color.dark_blue")],
  ["or", "OR", "barrel", "#E97132", t("settings.color.orange")],
  ["not", "NOT", "rounded_rectangle", "#C00000", t("settings.color.dark_red")],
  ["group", t("settings.each-of-and-one-of"), "ellipse", "#595959", t("settings.color.dark_gray")],
  ["reifiers", t("settings.reifier-blocks"), "ellipse", "#6A3D9A", t("settings.color.purple")],
];
const rudofColor = (key, label, color, name) => ({
  key,
  label,
  type: "select",
  default: color,
  options: [[color, t("settings.rudof-color", { color: name })], ...colorOptions],
});
const operatorSettings = () =>
  UML_OPERATORS.flatMap(([op, label, shape, color, name]) => [
    { key: `shex2uml.${op}.shape`, label: t("settings.shape-of", { operator: label }), type: "select", default: shape, options: OPERATOR_SHAPES },
    rudofColor(`shex2uml.${op}.background_color`, t("settings.color-of", { operator: label }), color, name),
  ]);

// The shapes and outlines of triple terms
const TRIPLE_SHAPES = [["rectangle", t("settings.option.rectangle")], ["cloud", t("settings.option.cloud")]];

// Each setting: its key in the configuration (a path of keys), its label,
// its type (boolean, number, text, iri, char, select), its default, and help.
// A number can have a minimum (min). The settings with `page` are not in the
// configuration of rudof: the page uses them (pageSetting). A setting with
// `rudofDefault` has another default in the page: the configuration has its
// value when it is not the default of rudof.
export const SETTINGS = [
  {
    title: t("settings.general"),
    settings: [
      { key: "base_iri", label: t("settings.base-iri"), type: "iri", default: "", help: t("settings.help.the-base-of-relative-iris-in") },
      { key: "rdf.pretty_json", label: t("settings.indent-json-and-json-ld-results"), type: "boolean", default: true },
    ],
  },
  {
    title: t("settings.endpoints"),
    id: "endpoints",
    settings: [
      {
        key: "rdf.min_request_interval_ms",
        label: t("settings.milliseconds-between-two-requests"),
        type: "number",
        default: "",
        placeholder: "1100",
        help: t("settings.help.the-least-time-between-two-requests"),
      },
      {
        key: "rdf.max_concurrent_requests",
        label: t("settings.requests-at-the-same-time"),
        type: "number",
        min: 1,
        default: "",
        placeholder: "1",
        help: t("settings.help.when-rudof-gets-the-nodes-of"),
      },
      {
        key: "rdf.max_nodes_per_query",
        label: t("settings.nodes-in-one-query"),
        type: "number",
        min: 1,
        default: "",
        placeholder: "20",
        help: t("settings.help.the-nodes-of-a-shape-map"),
      },
      {
        key: "endpoint_strategy",
        page: true,
        label: t("settings.how-validations-get-the-data-of"),
        type: "select",
        default: "sparql",
        options: [["sparql", t("settings.option.sparql-queries-to-the-endpoint")], ["dereference", t("settings.option.the-rdf-of-the-iris-of")]],
        help: t("settings.help.dereference-gets-each-iri-as-turtle"),
      },
      {
        key: "shacl.fetch_strategy",
        label: t("settings.how-shacl-gets-the-data-of"),
        type: "select",
        default: "on-demand",
        options: [["on-demand", t("settings.option.node-by-node-when-the-validation")], ["by-shape", t("settings.option.shape-by-shape-before-the-validation")]],
        help: t("settings.help.by-shape-gets-many-focus-nodes"),
      },
      {
        key: "shacl.prefetch_batch_size",
        label: t("settings.shacl-by-shape-nodes-in-one"),
        type: "number",
        min: 1,
        default: "",
        placeholder: "50",
        help: t("settings.help.empty-50"),
      },
      {
        key: "shacl.prefetch_max_rounds",
        label: t("settings.shacl-by-shape-depth-of-the"),
        type: "number",
        default: "",
        placeholder: "16",
        help: t("settings.help.how-deep-rudof-gets-the-data"),
      },
    ],
  },
  {
    title: t("settings.shex-validation"),
    settings: [
      { key: "shex_validator.max_steps", label: t("settings.maximum-number-of-steps"), type: "number", default: "", help: t("settings.help.the-validation-stops-after-these-steps") },
      { key: "shex_validator.check_negation", label: t("settings.check-the-negation-requirement"), type: "boolean", default: true },
    ],
  },
  {
    title: t("settings.uml-diagrams-from-shex"),
    id: "uml-diagrams",
    settings: [
      { key: "shex2uml.direction", label: t("settings.direction"), type: "select", default: "top_to_bottom", options: [["top_to_bottom", t("settings.option.top-to-bottom")], ["left_to_right", t("settings.option.left-to-right")]] },
      { key: "shex2uml.line_type", label: t("settings.lines"), type: "select", default: "default", options: [["default", t("settings.option.default")], ["orthogonal", t("settings.option.orthogonal")], ["polyline", t("settings.option.polyline")]] },
      { key: "shex2uml.shadowing", label: t("settings.shadows"), type: "boolean", default: true },
      { key: "shex2uml.replace_iri", label: t("settings.replace-iris-by-their-labels"), type: "boolean", default: false },
      {
        key: "shex2uml.annotation_label",
        label: t("settings.properties-of-the-labels"),
        type: "iris",
        default: [],
        help: t("settings.help.the-annotations-that-are-the-labels"),
      },
      groupColor("shex2uml.class_skin", "background_color", t("settings.background-of-shapes")),
      groupColor("shex2uml.class_skin", "border_color", t("settings.border-of-shapes")),
      groupColor("shex2uml.class_skin", "arrow_color", t("settings.arrows")),
      // rudof 0.3.53: expressions, keywords and operators
      {
        key: "shex2uml.collapse_expressions",
        label: t("settings.short-expressions-as-text-in-the"),
        type: "boolean",
        default: true,
        help: t("settings.help.a-small-expression-without-shapes-such"),
      },
      {
        key: "shex2uml.max_collapsed_operands",
        label: t("settings.most-operands-of-a-short-expression"),
        type: "number",
        default: "",
        placeholder: "4",
        min: 1,
        help: t("settings.help.an-expression-with-more-operands-is"),
      },
      rudofColor("shex2uml.keyword_color", t("settings.color-of-keywords"), "#1F5F9F", "blue"),
      ...operatorSettings(),
    ],
  },
  {
    title: t("settings.rdf-diagrams"),
    id: "rdf-diagrams",
    settings: [
      groupColor("rdf.visualization.uri_style", "background_color", t("settings.background-of-iris")),
      groupColor("rdf.visualization.uri_style", "line_color", t("settings.border-of-iris")),
      groupColor("rdf.visualization.bnode_style", "background_color", t("settings.background-of-blank-nodes")),
      groupColor("rdf.visualization.bnode_style", "line_color", t("settings.border-of-blank-nodes")),
      groupColor("rdf.visualization.literal_style", "background_color", t("settings.background-of-literals")),
      groupColor("rdf.visualization.literal_style", "line_color", t("settings.border-of-literals")),
      {
        key: "rdf.visualization.embed_triple_terms",
        label: t("settings.triple-terms-as-boxes"),
        type: "boolean",
        // On in the page and in rudof (since 0.3.58)
        default: true,
        help: t("settings.help.each-rdf-1-2-triple-term"),
      },
      {
        key: "rdf.visualization.merge_reifiers",
        label: t("settings.reifiers-as-their-triple-terms"),
        type: "boolean",
        // Off, as in rudof
        default: false,
        help: t("settings.help.rudof-draws-a-reifier-as-its"),
      },
      {
        // rudof 0.3.58. On, as in rudof. The page always writes it: unset,
        // rudof has the opposite of merge_reifiers, and not what the dialog
        // shows. It goes before merge_reifiers.
        key: "rdf.visualization.attach_reifiers",
        label: t("settings.reifiers-on-the-border"),
        type: "boolean",
        default: true,
        rudofDefault: null,
        help: t("settings.help.each-reifier-is-a-small-hexagon"),
      },
      {
        // rudof 0.3.58: on by default, as in rudof
        key: "rdf.visualization.short_literals",
        label: t("settings.short-literals"),
        type: "boolean",
        default: true,
        help: t("settings.help.numbers-and-booleans-without-datatype"),
      },
      {
        // rudof 0.3.59: none (as in rudof), described or all
        key: "rdf.visualization.predicate_nodes",
        label: t("settings.predicates-as-nodes"),
        type: "select",
        default: "none",
        options: [
          ["none", t("settings.option.predicates-as-labels")],
          ["described", t("settings.option.described-predicates")],
          ["all", t("settings.option.all")],
        ],
        help: t("settings.help.a-predicate-node-joins"),
      },
      {
        key: "rdf.visualization.asserted_triple_term_outline",
        label: t("settings.outline-of-the-boxes-of-asserted"),
        type: "select",
        default: "rectangle",
        options: TRIPLE_SHAPES,
        help: t("settings.help.only-plantuml-draws-clouds-the-other"),
      },
      groupColor("rdf.visualization.asserted_triple_term_style", "background_color", t("settings.background-of-the-boxes-of-asserted")),
      groupColor("rdf.visualization.asserted_triple_term_style", "line_color", t("settings.border-of-the-boxes-of-asserted")),
      groupLine("rdf.visualization.asserted_triple_term_style", t("settings.line-of-the-boxes-of-asserted")),
      { key: "rdf.visualization.non_asserted_triple_term_outline", label: t("settings.outline-of-the-boxes-of-non"), type: "select", default: "rectangle", options: TRIPLE_SHAPES },
      groupColor("rdf.visualization.non_asserted_triple_term_style", "background_color", t("settings.background-of-the-boxes-of-non")),
      groupColor("rdf.visualization.non_asserted_triple_term_style", "line_color", t("settings.border-of-the-boxes-of-non")),
      groupLine("rdf.visualization.non_asserted_triple_term_style", t("settings.line-of-the-boxes-of-non")),
      {
        key: "rdf.visualization.asserted_triple_shape",
        label: t("settings.shape-of-asserted-triple-terms-not"),
        type: "select",
        default: "rectangle",
        options: TRIPLE_SHAPES,
        help: t("settings.help.without-boxes-a-triple-term-is"),
      },
      { key: "rdf.visualization.unasserted_triple_shape", label: t("settings.shape-of-non-asserted-triple-terms"), type: "select", default: "cloud", options: TRIPLE_SHAPES },
    ],
  },
  {
    title: t("settings.property-graph-diagrams"),
    id: "pg-diagrams",
    settings: [
      {
        key: "pg.visualization.show_ids",
        label: t("settings.show-the-identifiers"),
        type: "boolean",
        default: true,
        help: t("settings.help.each-box-shows-the-identifier-or"),
      },
      groupColor("pg.visualization.node_style", "background_color", t("settings.background-of-nodes")),
      groupColor("pg.visualization.node_style", "line_color", t("settings.border-of-nodes")),
      groupLine("pg.visualization.node_style", t("settings.line-of-nodes")),
      groupColor("pg.visualization.edge_style", "background_color", t("settings.background-of-edges")),
      groupColor("pg.visualization.edge_style", "line_color", t("settings.border-of-edges")),
      groupLine("pg.visualization.edge_style", t("settings.line-of-edges")),
    ],
  },
  {
    title: t("settings.shacl-diagrams"),
    id: "shacl-diagrams",
    settings: [
      groupColor("shacl.visualization.shape_style", "background_color", t("settings.background-of-shapes")),
      groupColor("shacl.visualization.shape_style", "line_color", t("settings.border-of-shapes")),
      groupLine("shacl.visualization.shape_style", t("settings.line-of-shapes")),
      groupColor("shacl.visualization.logical_style", "background_color", t("settings.background-of-sh-or-sh-and")),
      groupColor("shacl.visualization.logical_style", "line_color", t("settings.border-of-sh-or-sh-and")),
      groupLine("shacl.visualization.logical_style", t("settings.line-of-sh-or-sh-and")),
    ],
  },
  {
    title: t("settings.layout-of-the-diagrams"),
    id: "diagrams",
    settings: [
      {
        key: "viz.layout",
        label: t("settings.layout"),
        type: "select",
        default: "force",
        options: [["force", t("settings.option.force")], ["layered", t("settings.option.layered")], ["circular", t("settings.option.circular")], ["radial", t("settings.option.radial")]],
        help: t("settings.help.for-d3-cytoscape-and-jointjs-force"),
      },
      {
        key: "viz.edges",
        label: t("settings.edges"),
        type: "select",
        default: "",
        options: [["", t("settings.option.default")], ["straight", t("settings.option.straight")], ["curved", t("settings.option.curved")], ["spline", t("settings.option.spline")], ["polyline", t("settings.option.polyline")], ["orthogonal", t("settings.option.orthogonal")]],
        help: t("settings.help.default-straight-for-force-spline-for"),
      },
      {
        key: "viz.direction",
        label: t("settings.direction"),
        type: "select",
        default: "",
        options: [["", t("settings.option.default")], ["top_to_bottom", t("settings.option.top-to-bottom")], ["left_to_right", t("settings.option.left-to-right")]],
        help: t("settings.help.for-force-layered-and-plantuml-default"),
      },
      {
        key: "viz.spacing",
        label: t("settings.space-between-nodes"),
        type: "number",
        min: 1,
        default: "",
        placeholder: "40",
        help: t("settings.help.in-pixels-empty-40-or-the"),
      },
      { key: "viz.d3.physics", label: t("settings.d3-the-nodes-move-physics"), type: "boolean", default: true, help: t("settings.help.without-physics-the-nodes-of-d3") },
    ],
  },
  {
    title: t("settings.sparql-queries-from-shex"),
    settings: [{ key: "shex2sparql.this_variable_name", label: t("settings.variable-of-the-focus-node"), type: "text", default: "this" }],
  },
  {
    title: t("settings.shacl-to-shex"),
    settings: [
      { key: "shacl2shex.add_target_class", label: t("settings.add-the-target-classes-as-rdf"), type: "boolean", default: false },
      { key: "shacl2shex.embed_bnodes", label: t("settings.embed-the-shapes-that-are-blank"), type: "boolean", default: false },
    ],
  },
  {
    title: t("settings.dctap"),
    settings: [
      { key: "tap.delimiter", label: t("settings.delimiter-of-columns"), type: "char", default: "," },
      { key: "tap.quote", label: t("settings.quote"), type: "char", default: '"' },
      { key: "tap.flexible", label: t("settings.rows-can-have-fewer-or-more"), type: "boolean", default: true },
      { key: "tap.value_shape_delimiter", label: t("settings.delimiter-of-value-shapes"), type: "char", default: " ", help: t("settings.help.a-space-by-default") },
      { key: "tap2shex.datatype_base_iri", label: t("settings.base-of-datatypes"), type: "iri", default: "", help: t("settings.help.the-base-of-the-datatypes-of") },
    ],
  },
];

export const ALL_SETTINGS = SETTINGS.flatMap((section) => section.settings);
const byKey = new Map(ALL_SETTINGS.map((s) => [s.key, s]));

// The sections of rudof that read IRIs, which take the base IRI: rudof only
// gives them the top-level base_iri when they have none
const BASE_SECTIONS = ["rdf", "shex", "service"];

export const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);

// `over` over `under`, table by table: a new object
export function mergeConfig(under, over) {
  const merged = { ...under };
  for (const [key, value] of Object.entries(over)) {
    merged[key] = isObject(value) && isObject(merged[key]) ? mergeConfig(merged[key], value) : value;
  }
  return merged;
}

function setPath(object, path, value) {
  const keys = path.split(".");
  let table = object;
  for (const key of keys.slice(0, -1)) table = table[key] ??= {};
  table[keys.at(-1)] = value;
}

// Changes the value of a setting from the text of the form to its type. If
// this is not possible, gives an error.
export function settingValue(setting, text) {
  if (setting.type === "boolean") return Boolean(text);
  const value = String(text ?? "");
  if (setting.type === "number") {
    if (value.trim() === "") return "";
    const n = Number(value);
    const min = setting.min ?? 0;
    if (!Number.isInteger(n) || n < min) throw new Error(min ? t("settings.whole-number-from", { setting: setting.label, min }) : t("settings.whole-number", { setting: setting.label }));
    return n;
  }
  if (setting.type === "char" && [...value].length !== 1) throw new Error(t("settings.one-character", { setting: setting.label }));
  if (setting.type === "iris") return iris(setting, value);
  if (setting.type === "iri" && value.trim()) {
    try {
      new URL(value.trim());
    } catch {
      throw new Error(t("settings.not-iri", { setting: setting.label, value }));
    }
    return value.trim();
  }
  return value;
}

// IRIs, or prefixed names of the common prefixes, separated by spaces or
// commas: their IRIs
const PREFIXES = new Map(COMMON_PREFIXES);

function iris(setting, text) {
  return text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((name) => {
      const wrong = () => new Error(t("settings.not-iri-nor-prefixed", { setting: setting.label, value: name }));
      const prefixed = name.match(/^([A-Za-z][\w.-]*):(.*)$/);
      let iri = name.replace(/^<(.*)>$/, "$1");
      if (iri === name && prefixed && PREFIXES.has(prefixed[1])) iri = PREFIXES.get(prefixed[1]) + prefixed[2];
      else if (iri === name && !/^(https?:\/\/|urn:)/i.test(name)) throw wrong();
      try {
        new URL(iri);
      } catch {
        throw wrong();
      }
      return iri;
    });
}

// The settings that differ from their defaults: { values: { key: value }, toml }
export const emptySettings = () => ({ values: {}, toml: "" });

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function changedValues(values) {
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => byKey.has(key) && !same(value, byKey.get(key).default)));
}

// The configuration of the defaults of the page that are not those of rudof
export const PAGE_DEFAULTS = Object.freeze(settingsConfig(emptySettings()));

// The configuration of the settings, as an object of TOML tables: the
// settings of the form, then the TOML, over them
export function settingsConfig({ values = {}, toml = "" } = {}) {
  const config = {};
  const changed = changedValues(values);
  for (const [key, value] of Object.entries(changed)) {
    if ("rudofDefault" in byKey.get(key)) continue; // below
    if (key === "base_iri") {
      for (const section of BASE_SECTIONS) setPath(config, `${section}.base_iri`, value);
      continue;
    }
    if (value === "") continue; // empty: rudof's default
    if (byKey.get(key).page) continue; // not for rudof
    setPath(config, key, value);
  }
  // The defaults of the page that are not those of rudof
  for (const s of ALL_SETTINGS.filter((s) => "rudofDefault" in s)) {
    const value = s.key in changed ? changed[s.key] : s.default;
    if (!same(value, s.rudofDefault)) setPath(config, s.key, value);
  }
  // The tables that rudof reads whole
  for (const [group, defaults] of Object.entries(GROUPS)) {
    const members = ALL_SETTINGS.filter((s) => s.group === group);
    if (!members.some((s) => s.key in changed)) continue;
    const table = { ...defaults };
    for (const s of members) table[s.key.slice(group.length + 1)] = changed[s.key] ?? s.default;
    setPath(config, group, table);
  }
  return toml.trim() ? mergeConfig(config, parse(toml)) : config;
}

// The configuration of an operation (TOML) with the settings over it (TOML)
export function configWithSettings(toml, settings) {
  return stringify(mergeConfig(parse(toml), settingsConfig(settings)));
}

// A setting of the page (`page`): its value, or its default
export function pageSetting(settings, key) {
  return changedValues(settings?.values ?? {})[key] ?? byKey.get(key).default;
}

// The limits of the requests to an endpoint, from its description: {
// min_request_interval_ms, … }, only the numbers. The description is
// [rdf.endpoints.<name>] of a configuration, or the TOML file of an endpoint
// that rudof knows.
export const LIMIT_KEYS = ["min_request_interval_ms", "max_concurrent_requests", "max_nodes_per_query"];

export function limitsOf(description) {
  return Object.fromEntries(LIMIT_KEYS.filter((key) => Number.isInteger(description?.[key]) && description[key] >= 0).map((key) => [key, description[key]]));
}

// The endpoints of the settings ([rdf.endpoints.<name>] of the TOML):
// [name, url, prefixes as [alias, iri], limits]
export function settingsEndpoints(settings) {
  const endpoints = settingsConfig(settings).rdf?.endpoints ?? {};
  return Object.entries(endpoints)
    .filter(([, e]) => isObject(e) && typeof e.query_url === "string")
    .map(([key, e]) => [
      String(e.name ?? key),
      e.query_url,
      Object.entries(isObject(e.prefixmap) ? e.prefixmap : {}).filter(([, iri]) => typeof iri === "string"),
      limitsOf(e),
    ]);
}

// The settings with one value changed (out of the dialog: the menu Layout of
// a diagram). A default is not kept.
export function withSetting(settings, key, value) {
  return { ...settings, values: changedValues({ ...settings.values, [key]: value }) };
}

// The options of a setting of type select: [[value, label]]
export const settingOptions = (key) => byKey.get(key).options;

// The settings kept in the browser
export const SETTINGS_KEY = "rudof-demo-settings";

export function loadSettings(storage) {
  try {
    const saved = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? "null");
    if (saved && typeof saved === "object") return { values: changedValues(saved.values ?? {}), toml: String(saved.toml ?? "") };
  } catch {
    // not kept, or not readable
  }
  return emptySettings();
}

export function saveSettings(storage, settings) {
  const kept = { values: changedValues(settings.values), toml: settings.toml };
  try {
    if (!Object.keys(kept.values).length && !kept.toml.trim()) storage?.removeItem(SETTINGS_KEY);
    else storage?.setItem(SETTINGS_KEY, JSON.stringify(kept));
  } catch {
    // not kept
  }
}

// How many settings differ from the defaults
export function changedCount(settings) {
  return Object.keys(changedValues(settings.values)).length + (settings.toml.trim() ? 1 : 0);
}
