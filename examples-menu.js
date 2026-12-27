// The Load examples menu of the inputs. Each input with a suggested example
// (data-example, examples.js) has a menu in its head with all the examples
// of its kind: the files of examples/inputs/<kind>/. Choosing one writes it
// in the input, with its format. The menu also has the preference that fills
// all the inputs with their examples when the page starts.

import { elementIn as el } from "./dom.js";
import { examplesOf, exampleOf } from "./examples.js";
import { PREFILL_KEY, prefilled } from "./inputs.js";
import { store, storageOrNone } from "./storage.js";

// The kind of the examples of an input: the folder of its suggested example
export const kindOf = (textarea) => textarea.dataset.example?.split("/")[0];

// The head of the field of an input
function headOf(textarea) {
  const before = textarea.previousElementSibling;
  if (before?.classList.contains("field-head")) return before;
  return textarea.closest(".field")?.querySelector(".field-head");
}

// The items of the menu of an input: a button for each example of its kind.
// The suggested example is marked.
function items(doc, textarea, load) {
  return examplesOf(kindOf(textarea)).map((example) => {
    const button = el(doc, "button", { type: "button", textContent: example.label });
    button.dataset.example = example.path;
    if (example.path === textarea.dataset.example) button.classList.add("suggested");
    button.title = `examples/inputs/${example.path}`;
    button.addEventListener("click", () => {
      button.closest("details").open = false;
      load(textarea.id, example.path);
    });
    return button;
  });
}

// The checkbox of the preference to start with the examples
function prefillOption(doc, onPrefill) {
  const box = el(doc, "input", { type: "checkbox", className: "examples-prefill" });
  box.checked = prefilled();
  box.addEventListener("change", () => {
    if (box.checked) store(PREFILL_KEY, "fill");
    else storageOrNone()?.removeItem(PREFILL_KEY);
    for (const other of doc.querySelectorAll("input.examples-prefill")) other.checked = box.checked;
    if (box.checked) onPrefill?.();
  });
  const label = el(doc, "label", { className: "examples-prefill-label" }, box, " Start with the examples in all the inputs");
  label.title = "When the page starts, the inputs have their examples, and not only suggest them";
  return label;
}

// Adds the menu to the head of each input with a suggested example. load(id,
// path) writes an example in an input; onPrefill() fills the empty inputs
// when the preference is turned on.
export function setupExamplesMenus(doc, { load, onPrefill }) {
  const menus = [];
  for (const textarea of doc.querySelectorAll("textarea[data-example]")) {
    const head = headOf(textarea);
    if (!head || !examplesOf(kindOf(textarea)).length) continue;
    const summary = el(doc, "summary", { textContent: "Load examples" });
    summary.title = "Write an example in this input";
    const panel = el(doc, "div", { className: "menu-panel" });
    const menu = el(doc, "details", { className: "menu examples-menu" }, summary, panel);
    menu.dataset.for = textarea.id;
    // The examples of the kind of the input now (it can change with the
    // language of the input)
    menu.addEventListener("toggle", () => {
      if (menu.open) panel.replaceChildren(...items(doc, textarea, load), prefillOption(doc, onPrefill));
    });
    const label = head.querySelector("label");
    const after = label?.nextElementSibling?.classList.contains("source-switch") ? label.nextElementSibling : label;
    if (after) after.after(menu);
    else head.prepend(menu);
    menus.push(menu);
  }
  // One menu open at a time. A click outside or Escape closes it.
  doc.addEventListener("click", (e) => {
    for (const menu of menus) if (menu.open && !menu.contains(e.target)) menu.open = false;
  });
  doc.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    for (const menu of menus.filter((m) => m.open)) {
      menu.open = false;
      menu.querySelector("summary").focus();
      e.preventDefault();
    }
  }, true);
  return menus;
}

// The format to choose for an example in the menu of formats of an input: its
// format, when the menu has it and it can be chosen
export function formatFor(select, path) {
  const format = exampleOf(path)?.format;
  return select && [...select.options].some((o) => o.value === format && !o.disabled) ? format : undefined;
}
