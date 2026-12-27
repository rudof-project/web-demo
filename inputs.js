// The inputs of the page for RDF data, a schema or a query: one component for
// each type. index.html writes only the textarea of an input in its .field,
// with its type, its label and its example:
//
//   <div class="field">
//     <span class="hint" id="shex-data-unused" data-head hidden>…</span>
//     <textarea data-input="rdf" id="shex-data" data-label="RDF data">…</textarea>
//   </div>
//
// expandInputs makes the head of each input. The head has the label, the
// elements of the field with data-head (in their order), and the menu of the
// formats (the select ${id}-format) or the name of the only format. The
// textarea becomes an editor (codemirror-setup.js) in the format of the menu.
// demo.js adds the source of each input (Text | URL, input-source.js). It also
// adds Visualize to the inputs that it can draw (visualOf).
//
// - data-input="rdf": RDF data, in the formats of DATA_FORMATS (the RDF
//   formats and HTML). After the menu of the formats, a second menu (the
//   select ${id}-extraction) chooses the RDF data to extract from HTML
//   (html-data.js). This menu shows only when the format is HTML.
// - data-input="schema": a schema. data-language says its language (shex,
//   shacl, dctap or pgschema), with the formats of LANGUAGES. Without
//   data-language, the page sets the language. The menu is empty and the page
//   fills it, or the textarea refers to its own menu (data-format-select, an
//   element with data-head).
// - data-input="query": a query, in data-language (sparql).
// - data-input="rules": the rules of the Infer tab (infer.js). The page fills
//   the menu of their formats with the formats of the rule engine chosen.
//
// The suggested example of an input is a file in examples/inputs/
// (data-example="rdf/person.ttl", see examples.js). All the tabs suggest the
// same person examples. Any textarea can have one, also those that are not
// one of these inputs. By default, the inputs are empty, and their editors
// show the example as a suggestion (Tab writes it). With the preference
// "start with the examples" (PREFILL_KEY), the inputs have their examples.
//
// Other attributes: data-label-title (the title of the label),
// data-format-tag="none" (do not show the name of the only format) and
// data-visual (the diagram type, for a schema whose language the page sets).
//
// It runs as a module of its own, before codemirror-setup.js, which makes the
// editors as soon as it runs.

import { elementIn as el } from "./dom.js";
import { LANGUAGES, RDF_FORMATS } from "./schema-convert.js";
import { DATA_FORMATS, HTML_EXTRACTIONS, DEFAULT_EXTRACTION, isHtml } from "./html-data.js";
import { exampleText } from "./examples.js";
import { stored } from "./storage.js";

export { exampleText };

// The key of the preference that fills the inputs with their examples when
// the page starts ("fill"), in the storage of the browser
export const PREFILL_KEY = "rudof-demo-examples";
export const prefilled = () => stored(PREFILL_KEY) === "fill";

// Checks that each textarea with data-example has its example, and gives it
// the text of its example when `fill` is true
export function fillExamples(doc = document, { fill = prefilled() } = {}) {
  for (const textarea of doc.querySelectorAll("textarea[data-example]")) {
    const text = exampleText(textarea.dataset.example);
    if (text === undefined) throw new Error(`No example ${textarea.dataset.example} for #${textarea.id}`);
    if (fill) textarea.textContent = text;
  }
}

export const INPUT_KINDS = ["rdf", "schema", "query", "rules"];

// The languages of queries, and their formats: [value, label]
export const QUERY_LANGUAGES = { sparql: { label: "SPARQL", formats: [["sparql", "SPARQL"]] } };


// The formats of an input: [value, label], or undefined when the page
// chooses them
function formatsOf(textarea) {
  const { input, language } = textarea.dataset;
  if (input === "rdf") return DATA_FORMATS;
  if (input === "schema") return language ? LANGUAGES[language]?.formats : undefined;
  if (input === "query") return QUERY_LANGUAGES[language ?? "sparql"]?.formats;
  return undefined;
}

// The menu of the formats of an input
export function formatSelect(doc, id, label, formats = RDF_FORMATS) {
  const select = el(doc, "select", { id: `${id}-format` }, ...formats.map(([value, text]) => el(doc, "option", { value }, text)));
  select.setAttribute("aria-label", `${label} format`);
  return select;
}

// The menu of the RDF data to extract from an input in HTML. It shows only
// when the menu of the formats (`format`) is HTML.
function extractionSelect(doc, id, label, format) {
  const select = el(doc, "select", { id: `${id}-extraction`, className: "html-extraction" }, ...HTML_EXTRACTIONS.map(([value, text]) => el(doc, "option", { value }, text)));
  select.setAttribute("aria-label", `${label}: RDF data to extract from the HTML`);
  select.title = "The RDF data to extract from the HTML: all (Any), or only its Microdata, its RDFa or its JSON-LD";
  select.value = DEFAULT_EXTRACTION;
  const show = () => (select.hidden = !isHtml(format.value));
  format.addEventListener("change", show);
  show();
  return select;
}

// The RDF data to extract from an input of RDF data in HTML: the value of its
// menu, or Any
export function extractionOf(doc, id) {
  return doc.getElementById(`${id}-extraction`)?.value || DEFAULT_EXTRACTION;
}

// The head and the editor of an input: `textarea` has its kind and its label,
// and is in its field
export function expandInput(textarea) {
  const doc = textarea.ownerDocument;
  if (textarea.dataset.expanded !== undefined) return textarea;
  const { id } = textarea;
  const label = textarea.dataset.label ?? id;
  const labelEl = el(doc, "label", { htmlFor: id }, label);
  if (textarea.dataset.labelTitle) labelEl.title = textarea.dataset.labelTitle;
  const head = el(doc, "div", { className: "field-head" }, labelEl);
  // The language of a schema or a query (data-language becomes the format of
  // the editor)
  if (textarea.dataset.language && textarea.dataset.input !== "rdf") textarea.dataset.inputLanguage = textarea.dataset.language;
  head.append(...[...textarea.parentElement.children].filter((e) => e.hasAttribute("data-head")));
  const formats = formatsOf(textarea);
  if (formats?.length === 1) {
    // One format: the editor has it, and the head says its name, unless the
    // label already does
    const [[value, name]] = formats;
    textarea.dataset.language = value;
    if (textarea.dataset.formatTag !== "none" && !label.includes(name)) head.append(el(doc, "span", { className: "format-tag" }, name));
  } else if (formats) {
    const select = formatSelect(doc, id, label, formats);
    head.append(select);
    if (formats === DATA_FORMATS) head.append(extractionSelect(doc, id, label, select));
    textarea.dataset.formatSelect = select.id;
    delete textarea.dataset.language;
  } else if (!textarea.dataset.formatSelect) {
    // The page fills the menu
    const select = formatSelect(doc, id, label, []);
    head.append(select);
    textarea.dataset.formatSelect = select.id;
  }
  textarea.before(head);
  textarea.dataset.editor = "";
  textarea.spellcheck = false;
  textarea.dataset.expanded = "";
  return textarea;
}

// The fields of all the inputs of a page, and their examples
export function expandInputs(doc = document, options = {}) {
  fillExamples(doc, options);
  return [...doc.querySelectorAll("textarea[data-input]")].map(expandInput);
}

// The ids of the inputs of some kinds, in the order of the page
export function inputsOf(doc, ...kinds) {
  return [...doc.querySelectorAll("textarea[data-input]")].filter((t) => kinds.includes(t.dataset.input)).map((t) => t.id);
}

// How an input is drawn by Visualize: "rdf" (RDF data), "shex" (a ShEx
// schema), "shacl" (a SHACL shapes graph), "pgschema" (a PG-Schema), the
// value of data-visual (such as "pg", a property graph), or undefined
export function visualOf(textarea) {
  if (textarea.dataset.visual) return textarea.dataset.visual;
  if (textarea.dataset.input === "rdf") return "rdf";
  // ShEx schemas, and (rudof 0.3.48 or later) SHACL shapes graphs and PG-Schemas
  if (textarea.dataset.input === "schema" && ["shex", "shacl", "pgschema"].includes(textarea.dataset.inputLanguage)) return textarea.dataset.inputLanguage;
  return undefined;
}

// In the page: before the editors are made
if (typeof document !== "undefined" && document.querySelector("textarea[data-input], textarea[data-example]")) expandInputs(document);
