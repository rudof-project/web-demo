// More RDF data in a tab. Below the RDF data of the RDF, ShEx, SHACL, DCTAP,
// SPARQL and Infer tabs, "Add RDF data" adds one more editor with its own format.
// rudof merges all the data (readData with merge) before it converts,
// validates or queries it.

import { elementIn as el } from "./dom.js";
import { setupEditors, editorFor } from "./codemirror-setup.js";
import { expandInput, extractionOf } from "./inputs.js";
import { t } from "./i18n.js";

export const DATA_TABS = ["rdf", "shex", "shacl", "dctap", "sparql", "inference"];

// The editors added to each tab: [{ block, textarea, select }]
const extras = new Map(DATA_TABS.map((prefix) => [prefix, []]));
let added = 0;


// Their labels say their order: RDF data 2, 3…
function renumber(prefix) {
  extras.get(prefix).forEach(({ block }, i) => {
    block.querySelector("label").textContent = `RDF data ${i + 2}`;
  });
}

// Adds an editor of more RDF data to a tab, with its text and format, and the
// RDF data to extract when the format is HTML (html-data.js). The default
// format is the format of the RDF data of the tab. onChange runs after the
// page adds or removes the editor.
export function addData(doc, prefix, { text = "", format, extraction, onChange } = {}) {
  const main = doc.getElementById(`${prefix}-data-format`);
  added += 1;
  const id = `${prefix}-data-more${added}`;
  // The input of RDF data of the page (inputs.js), with Remove in its head
  const remove = el(doc, "button", { type: "button", className: "link remove-data", title: t("extra.remove-title") }, t("extra.remove"));
  remove.dataset.head = "";
  const textarea = el(doc, "textarea", { id, className: "medium", placeholder: t("extra.placeholder") });
  Object.assign(textarea.dataset, { input: "rdf", label: t("extra.label") });
  textarea.value = text;
  const block = el(doc, "div", { className: "extra-data" }, remove, textarea);
  doc.getElementById(`${prefix}-extra-data`).append(block);
  expandInput(textarea);
  const select = doc.getElementById(`${id}-format`);
  select.value = format && [...select.options].some((o) => o.value === format) ? format : main.value;
  const extractionSelect = doc.getElementById(`${id}-extraction`);
  if (extraction && [...extractionSelect.options].some((o) => o.value === extraction)) extractionSelect.value = extraction;
  // The menu of the extraction shows for HTML
  select.dispatchEvent(new doc.defaultView.Event("change"));
  const entry = { block, textarea, select };
  extras.get(prefix).push(entry);
  setupEditors(block);
  renumber(prefix);
  remove.addEventListener("click", () => {
    editorFor(id)?.destroy();
    block.remove();
    extras.set(prefix, extras.get(prefix).filter((e) => e !== entry));
    renumber(prefix);
    onChange?.();
  });
  return entry;
}

// The RDF data added to a tab: [{ text, format, extraction }]
export function extraData(prefix) {
  return (extras.get(prefix) ?? []).map(({ textarea, select }) => ({ text: textarea.value, format: select.value, extraction: extractionOf(textarea.ownerDocument, textarea.id) }));
}

// Removes the RDF data added to a tab
export function clearExtraData(prefix) {
  for (const { block, textarea } of extras.get(prefix) ?? []) {
    editorFor(textarea.id)?.destroy();
    block.remove();
  }
  extras.set(prefix, []);
}

// The button "Add RDF data", and the place of the editors, under the RDF data
// of each tab
export function setupExtraData(doc, { onChange } = {}) {
  for (const prefix of DATA_TABS) {
    const field = doc.getElementById(`${prefix}-data`).closest(".field");
    const list = el(doc, "div", { id: `${prefix}-extra-data`, className: "extra-data-list" });
    const add = el(doc, "button", { type: "button", className: "link add-data", id: `${prefix}-add-data` }, t("extra.add"));
    add.title = t("extra.add-title");
    add.addEventListener("click", () => {
      const { textarea } = addData(doc, prefix, { onChange });
      textarea.focus();
      onChange?.();
    });
    field.append(list, add);
  }
}
