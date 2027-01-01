// CodeMirror 6 editors in place of the input textareas of the demo, and
// read-only viewers for the results of conversions.
//
// Each editor goes immediately after its textarea. The textarea is hidden, and
// the editor writes each change into it. Thus the textarea always has the text
// of the input.
//
// Each viewer goes immediately before the <pre> of its result. CSS hides the
// <pre>. demo.js writes the result in the <pre>, and the viewer shows it with
// the highlighting of the result format.

import { EditorState, Compartment, Prec } from "@codemirror/state";
import {
  EditorView,
  ViewPlugin,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  placeholder,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting, bracketMatching, indentOnInput, indentUnit } from "@codemirror/language";
import { search, searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { tags as t } from "@lezer/highlight";
import { loadLanguage } from "./languages/index.js";
import { prefixCompletion } from "./prefix-completion.js";
import { boxTools } from "./box-tools.js";
import { exampleText } from "./examples.js";
import { t as tr } from "./i18n.js";

// The colors and font are those of the page (demo.css), so the editors follow
// its light and dark schemes.
const theme = EditorView.theme({
  "&": {
    minHeight: "16rem",
    maxHeight: "40rem",
    resize: "vertical",
    overflow: "hidden",
    border: "1px solid var(--border)",
    borderRadius: "6px",
    background: "var(--surface)",
    color: "var(--text)",
    font: "13px/1.45 var(--mono)",
  },
  "&.short": { minHeight: "3.5rem" },
  "&.medium": { minHeight: "7.5rem" },
  "&.cm-focused": { outline: "2px solid var(--accent)", outlineOffset: "1px" },
  // The suggested example of an empty editor: faded, with a hint
  ".cm-placeholder": { whiteSpace: "pre-wrap" },
  ".cm-suggestion": { opacity: "0.55" },
  ".cm-suggestion-hint": { fontFamily: "var(--sans, system-ui)", fontStyle: "italic", color: "var(--accent)" },
  ".cm-scroller": { fontFamily: "inherit", lineHeight: "inherit" },
  ".cm-content": { padding: "0.6rem 0", caretColor: "var(--text)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--text)" },
  ".cm-gutters": { background: "var(--surface)", color: "var(--muted)", border: "none" },
  "&.cm-focused .cm-activeLine, &.cm-focused .cm-activeLineGutter": { background: "var(--cm-active-line)" },
  ".cm-activeLine, .cm-activeLineGutter": { background: "transparent" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    background: "var(--cm-selection)",
  },
  ".cm-selectionMatch": { background: "var(--cm-selection-match)" },
  "&.cm-focused .cm-matchingBracket": { background: "var(--cm-selection-match)", outline: "1px solid var(--muted)" },
  ".cm-panels": { background: "var(--bg)", color: "var(--text)" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--border)" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--border)" },
  ".cm-textfield": { border: "1px solid var(--border)", borderRadius: "4px", background: "var(--surface)", color: "var(--text)" },
  ".cm-button": { backgroundImage: "none", background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" },
  ".cm-searchMatch": { background: "var(--cm-search-match)" },
  ".cm-tooltip": { background: "var(--bg)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: "6px" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": { background: "var(--accent)", color: "var(--accent-text)" },
  ".cm-completionDetail": { color: "var(--muted)", marginLeft: "0.8em", fontStyle: "normal" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected] .cm-completionDetail": { color: "inherit" },
});

const highlighting = HighlightStyle.define([
  { tag: [t.keyword, t.definitionKeyword, t.operatorKeyword, t.modifier], color: "var(--cm-keyword)", fontWeight: "600" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "var(--cm-string)" },
  { tag: [t.number, t.bool, t.atom, t.null], color: "var(--cm-number)" },
  { tag: [t.comment, t.lineComment, t.blockComment, t.meta, t.processingInstruction], color: "var(--cm-comment)", fontStyle: "italic" },
  { tag: [t.variableName, t.special(t.variableName)], color: "var(--cm-variable)" },
  { tag: [t.url, t.link], color: "var(--cm-iri)" },
  { tag: [t.namespace, t.typeName, t.className, t.labelName], color: "var(--cm-prefix)" },
  { tag: [t.propertyName, t.attributeName], color: "var(--cm-property)" },
  { tag: [t.tagName, t.angleBracket], color: "var(--cm-tag)" },
  { tag: [t.operator, t.punctuation, t.bracket], color: "var(--muted)" },
  { tag: t.invalid, color: "var(--fail-text)" },
]);

// A viewer fits the box of its result: no border and no minimum height.
const viewerTheme = EditorView.theme({
  "&": { minHeight: "0", border: "none", borderRadius: "0", resize: "none" },
  "&.cm-focused": { outlineOffset: "-2px" },
});

// Ctrl+Enter (Mod-Enter) validates in the demo: the editors leave it alone.
const keys = [
  ...closeBracketsKeymap,
  ...defaultKeymap.filter((binding) => binding.key !== "Mod-Enter"),
  ...searchKeymap,
  ...historyKeymap,
  indentWithTab,
];

// What every editor of the demo has, whatever its language.
export function editorSetup() {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    drawSelection(),
    EditorState.allowMultipleSelections.of(true),
    EditorState.tabSize.of(2),
    indentUnit.of("  "),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    // Prefixes, in the formats that have them (prefix-completion.js)
    prefixCompletion(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    search({ top: true }),
    EditorView.lineWrapping,
    syntaxHighlighting(highlighting),
    theme,
    keymap.of(keys),
  ];
}

// What a viewer has: what an editor has to read and search the text, and
// nothing to change it.
export function viewerSetup() {
  return [
    lineNumbers(),
    highlightSpecialChars(),
    drawSelection(),
    bracketMatching(),
    highlightSelectionMatches(),
    search({ top: true }),
    EditorState.readOnly.of(true),
    EditorView.contentAttributes.of({ "aria-readonly": "true" }),
    EditorView.lineWrapping,
    syntaxHighlighting(highlighting),
    theme,
    Prec.high(viewerTheme),
    keymap.of([...defaultKeymap.filter((binding) => binding.key !== "Mod-Enter"), ...searchKeymap]),
  ];
}

// The editors, by the id of their textarea.
const editors = new Map();

// The language of each editor: the compartment that holds it, and the format
// last chosen.
const languages = new WeakMap();

export function editorFor(id) {
  return editors.get(id);
}

// Sets the value of a textarea as the browser keeps it.
function setTextareaValue(textarea, text) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(textarea, text);
}

// The textarea of an editor represents the editor, thus the rest of the demo
// can use the textarea as before. The value of the textarea is the text of the
// editor. You can read and set the value, and you can undo a set. When the
// textarea gets the focus, the editor gets the focus. The textarea is written
// when the text changes, and is back to normal when the editor is removed.
function textareaSync(textarea) {
  return [
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      setTextareaValue(textarea, update.state.doc.toString());
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    }),
    ViewPlugin.define((view) => {
      Object.defineProperties(textarea, {
        value: {
          configurable: true,
          get: () => view.state.doc.toString(),
          set: (text) => {
            text = String(text ?? "");
            if (text === view.state.doc.toString()) return;
            view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
          },
        },
        focus: { configurable: true, value: () => view.focus() },
      });
      if (textarea.id) editors.set(textarea.id, view);
      return {
        destroy() {
          delete textarea.value;
          delete textarea.focus;
          textarea.hidden = false;
          if (editors.get(textarea.id) === view) editors.delete(textarea.id);
          languages.delete(view);
        },
      };
    }),
  ];
}

// The suggestion of an empty editor: the example of its input
// (data-example, examples.js), shown faded, as a placeholder. Tab in the
// empty editor accepts it: the page writes the example (and chooses its
// format) with the handler of setSuggestionHandler, or else the editor
// writes its text. Other text replaces the suggestion. Without an example,
// the editor shows the placeholder of its textarea, if it has one.
//
// Phones and tablets often have no Tab key: the empty editor also has a
// button "Use example", which accepts the suggestion. The hint names Tab
// with a keyboard, and the button on touch screens (demo.css).
const suggestions = new WeakMap();
let suggestionHandler;

// handler(textarea, path, { focus }) writes the example `path` in the input
// of `textarea`, and gives it the focus when `focus` is true (not after a tap
// on Use example)
export function setSuggestionHandler(handler) {
  suggestionHandler = handler;
}

function suggestionOf(textarea) {
  const path = textarea.dataset.example;
  const text = path ? exampleText(path) : undefined;
  if (text === undefined) return textarea.placeholder ? placeholder(textarea.placeholder) : [];
  const doc = textarea.ownerDocument;
  const box = doc.createElement("span");
  box.className = "cm-suggestion";
  const hint = doc.createElement("span");
  hint.className = "cm-suggestion-hint";
  const keyboard = doc.createElement("span");
  keyboard.className = "hint-keyboard";
  keyboard.textContent = tr("editor.hint-keyboard");
  const touch = doc.createElement("span");
  touch.className = "hint-touch";
  touch.textContent = tr("editor.hint-touch");
  hint.append(keyboard, touch);
  box.append(hint, "\n", text);
  const accept = (view, focus = true) => {
    if (view.state.doc.length) return false;
    if (suggestionHandler) suggestionHandler(textarea, path, { focus });
    else view.dispatch({ changes: { from: 0, insert: text } });
    return true;
  };
  return [placeholder(box), Prec.highest(keymap.of([{ key: "Tab", run: accept }])), useExampleButton(accept)];
}

// The button "Use example" of an empty editor with a suggestion. It is out
// of the text of the editor, in its corner, and it is hidden when the editor
// has text. A tap does not give the focus to the editor, so the keyboard of a
// phone does not open over the example.
function useExampleButton(accept) {
  return ViewPlugin.define((view) => {
    const button = view.dom.ownerDocument.createElement("button");
    button.type = "button";
    button.className = "cm-use-example";
    button.textContent = tr("editor.use-example");
    button.title = tr("editor.use-example-title");
    button.addEventListener("mousedown", (e) => e.preventDefault());
    button.addEventListener("click", () => accept(view, false));
    button.hidden = view.state.doc.length > 0;
    view.dom.append(button);
    return {
      update(update) {
        if (update.docChanged) button.hidden = update.state.doc.length > 0;
      },
      destroy() {
        button.remove();
      },
    };
  });
}

// Shows the example of the textarea (data-example) as the suggestion of its
// editor again, after the page changed it
export function refreshSuggestion(textarea) {
  const view = editors.get(textarea.id);
  const compartment = view && suggestions.get(view);
  if (compartment) view.dispatch({ effects: compartment.reconfigure(suggestionOf(textarea)) });
}

// The text of the label of an element, if it has one.
function labelOf(element) {
  return element.labels?.[0]?.textContent.trim() ?? element.getAttribute("aria-label");
}

export function createEditor(textarea, { format, extensions = [] } = {}) {
  const label = labelOf(textarea);
  const language = new Compartment();
  const suggestion = new Compartment();
  const view = new EditorView({
    state: EditorState.create({
      doc: textarea.value,
      extensions: [
        editorSetup(),
        language.of([]),
        textareaSync(textarea),
        label ? EditorView.contentAttributes.of({ "aria-label": label }) : [],
        // What the editor shows when it is empty: the suggested example, or
        // the placeholder of the textarea
        suggestion.of(suggestionOf(textarea)),
        // The height of the textarea (classes short and medium). CodeMirror
        // writes the classes of its element, so they are given to it.
        textarea.classList.length ? EditorView.editorAttributes.of({ class: [...textarea.classList].join(" ") }) : [],
        // Upload, Download, Copy and Clear, in its corner (box-tools.js)
        boxTools({ source: textarea, editable: true, format: (view) => languages.get(view)?.format }),
        extensions,
      ],
    }),
  });
  view.dom.dataset.editorFor = textarea.id;
  textarea.after(view.dom);
  textarea.hidden = true;
  languages.set(view, { compartment: language, format: null });
  suggestions.set(view, suggestion);
  if (format) setFormat(view, format);
  return view;
}

// Highlights the text of an editor as written in a format (turtle, rdfxml…),
// once its language is loaded. If another format is chosen in the meantime,
// the last one chosen wins.
export async function setFormat(view, format) {
  const language = languages.get(view);
  if (!language) return;
  language.format = format;
  view.dom.dataset.format = format;
  const support = await loadLanguage(format);
  if (languages.get(view) !== language || language.format !== format) return;
  view.dispatch({ effects: language.compartment.reconfigure(support) });
}

// Editors in place of the textareas marked with data-editor, by id. The
// format of their text is fixed (data-language), or chosen in a select of the
// page (data-format-select, its id).
export function setupEditors(root = document) {
  for (const textarea of root.querySelectorAll("textarea[data-editor]")) {
    if (editors.has(textarea.id)) continue;
    const select = textarea.dataset.formatSelect && textarea.ownerDocument.getElementById(textarea.dataset.formatSelect);
    const view = createEditor(textarea, { format: select ? select.value : textarea.dataset.language });
    select?.addEventListener("change", () => setFormat(view, select.value));
  }
  return new Map([...root.querySelectorAll("textarea[data-editor]")].map((t) => [t.id, editors.get(t.id)]));
}

// A read-only viewer of the text of a <pre>, put before it. The viewer follows
// the <pre>: its text, its hidden state and the format of its result. A select
// of the page sets the format (data-format-select has the id of the select),
// or data-language sets a fixed format. Errors are not highlighted.
export function createViewer(pre) {
  const select = pre.dataset.formatSelect && pre.ownerDocument.getElementById(pre.dataset.formatSelect);
  const result = pre.closest(".result");
  const label = pre.dataset.viewer || (select && labelOf(select)) || tr("generate.result");
  const language = new Compartment();
  const view = new EditorView({
    state: EditorState.create({
      doc: pre.textContent,
      extensions: [
        viewerSetup(),
        language.of([]),
        EditorView.contentAttributes.of({ "aria-label": label }),
        EditorView.editorAttributes.of({ class: "cm-viewer" }),
        // Download and Copy, in its corner (box-tools.js)
        boxTools({ source: pre, editable: false, format: (view) => languages.get(view)?.format }),
      ],
    }),
  });
  if (pre.id) view.dom.dataset.viewerFor = pre.id;
  pre.before(view.dom);
  pre.classList.add("has-viewer");
  languages.set(view, { compartment: language, format: null });
  const update = () => {
    const text = pre.textContent;
    if (text !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    view.dom.hidden = pre.hidden;
    const format = result?.dataset.kind === "error" ? "text" : (select?.value ?? pre.dataset.language ?? "text");
    if (languages.get(view).format !== format) setFormat(view, format);
  };
  update();
  new MutationObserver(update).observe(pre, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  viewers.set(pre, view);
  return view;
}

// The viewers, by their <pre>.
const viewers = new WeakMap();

export function viewerFor(pre) {
  return viewers.get(pre);
}

// Viewers for the <pre> marked with data-viewer.
export function setupViewers(root = document) {
  return [...root.querySelectorAll("pre[data-viewer]")].map((pre) => viewers.get(pre) ?? createViewer(pre));
}

// In the page, the textareas become editors as soon as it is loaded (a module
// runs once the page has been parsed).
if (typeof document !== "undefined") {
  if (document.querySelector("textarea[data-editor]")) setupEditors();
  if (document.querySelector("pre[data-viewer]")) setupViewers();
}
