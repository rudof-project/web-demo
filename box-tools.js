// The icons in the corner of each editor and viewer (codemirror-setup.js):
//
// - Upload (editors): loads a text file of the computer in the editor.
//   Ctrl+O (⌘O on a Mac).
// - Download: downloads the text as a file, with the extension of its format.
//   Ctrl+S (⌘S on a Mac).
// - Copy: copies all the text to the clipboard.
// - Clear (editors): deletes all the text. Undo (Ctrl+Z) gives it back.
//
// The title of each icon says what it does, and its shortcut. An empty editor
// shows only Upload, and an empty viewer shows no icons. The shortcuts work
// when the editor or the viewer has the focus.
//
// demo.js sets the handlers of the page (setBoxToolsHandlers): write puts the
// text of a file in an input, and can choose the format of the input by the
// name of the file.

import { EditorView, ViewPlugin, keymap } from "@codemirror/view";
import { Prec } from "@codemirror/state";
import { isolateHistory } from "@codemirror/commands";
import { t } from "./i18n.js";

// The extension of the file of each format. Other formats (results in words,
// such as "details") are text files.
const EXTENSIONS = {
  turtle: "ttl", "shacl-turtle": "ttl", shacl: "ttl", ntriples: "nt", rdfxml: "rdf", jsonld: "jsonld", trig: "trig",
  n3: "n3", nquads: "nq", html: "html", shexc: "shex", shex: "shex", shexj: "json", json: "json", sparql: "rq",
  dctap: "csv", "dctap-csv": "csv", csv: "csv", "dctap-json": "json", yaml: "yaml", "rdf-config": "yaml",
  plantuml: "puml", uml: "puml", pgschema: "pgs", pg: "pg", yarspg: "yarspg", srl: "srl", shapemap: "sm", toml: "toml",
};

export const extensionOf = (format) => EXTENSIONS[format] ?? "txt";

// The name of the file of a box: the id of its textarea or its <pre>
export const fileNameOf = (id, format) => `${id || "text"}.${extensionOf(format)}`;

const isMac = () => /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? "");

// The keys of a shortcut with Ctrl, or with the command key on a Mac
export const keysLabel = (key, { mac = isMac() } = {}) => (mac ? `⌘${key}` : `Ctrl+${key}`);

// The handlers of the page. download(name, text) saves a file, and
// write(textarea, text, fileName) writes the text of a file in an input.
const DEFAULTS = {
  download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  },
  write(textarea, text) {
    textarea.value = text;
  },
};
let handlers = { ...DEFAULTS };

export function setBoxToolsHandlers(given = {}) {
  handlers = { ...DEFAULTS, ...given };
}

const SVG = "http://www.w3.org/2000/svg";
const ICONS = {
  upload: "M12 16V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  download: "M12 4v12M7 11l5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  copy: "M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
  clear: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  done: "M5 12l5 5 9-10",
};

function icon(doc, name) {
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = doc.createElementNS(SVG, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

function setTitle(button, title) {
  button.title = title;
  button.setAttribute("aria-label", title);
}

// The titles of the icons, with the keys of their shortcuts
const titles = () => ({
  upload: t("box-tools.upload", { keys: keysLabel("O") }),
  download: t("box-tools.download", { keys: keysLabel("S") }),
  copy: t("box-tools.copy"),
  clear: t("box-tools.clear", { keys: keysLabel("Z") }),
});

// The icons of an editor (source: its textarea, editable) or a viewer
// (source: its <pre>). format(view) is the format of the text.
export function boxTools({ source, editable, format }) {
  const plugin = ViewPlugin.define((view) => {
    const doc = view.dom.ownerDocument;
    const bar = doc.createElement("div");
    bar.className = "box-tools";
    const text = () => view.state.doc.toString();
    const buttons = {};
    const add = (action, run) => {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "icon";
      button.dataset.action = action;
      setTitle(button, titles()[action]);
      button.append(icon(doc, action));
      // A click does not take the focus from the editor
      button.addEventListener("mousedown", (e) => e.preventDefault());
      button.addEventListener("click", run);
      bar.append(button);
      buttons[action] = button;
    };
    let file;
    const actions = {
      upload: () => file.click(),
      download: () => handlers.download(fileNameOf(source.id, format(view)), text()),
      copy: async () => {
        const button = buttons.copy;
        let said;
        try {
          await navigator.clipboard.writeText(text());
          said = t("box-tools.copied");
        } catch {
          said = t("box-tools.copy-failed");
        }
        setTitle(button, said);
        button.replaceChildren(icon(doc, "done"));
        button.classList.add("done");
        setTimeout(() => {
          setTitle(button, titles().copy);
          button.replaceChildren(icon(doc, "copy"));
          button.classList.remove("done");
        }, 1500);
      },
      clear: () => {
        // A step of its own in the history: undo gives back all the text
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "" }, userEvent: "delete", annotations: isolateHistory.of("full") });
        view.focus();
      },
    };
    if (editable) {
      file = Object.assign(doc.createElement("input"), { type: "file", hidden: true });
      file.addEventListener("change", async () => {
        const chosen = file.files?.[0];
        if (!chosen) return;
        handlers.write(source, await chosen.text(), chosen.name);
        file.value = "";
      });
      bar.append(file);
      add("upload", actions.upload);
    }
    add("download", actions.download);
    add("copy", actions.copy);
    if (editable) add("clear", actions.clear);
    const show = () => {
      const empty = view.state.doc.length === 0;
      for (const action of ["download", "copy", "clear"]) if (buttons[action]) buttons[action].hidden = empty;
      bar.hidden = empty && !editable;
    };
    show();
    view.dom.append(bar);
    return {
      actions,
      update(update) {
        if (update.docChanged) show();
      },
      destroy() {
        bar.remove();
      },
    };
  });
  const run = (action) => (view) => {
    const tools = view.plugin(plugin);
    if (!tools || (action === "download" && view.state.doc.length === 0)) return false;
    tools.actions[action]();
    return true;
  };
  const keys = [{ key: "Mod-s", run: run("download"), preventDefault: true }];
  if (editable) keys.push({ key: "Mod-o", run: run("upload"), preventDefault: true });
  // CodeMirror writes the classes of its element
  return [plugin, EditorView.editorAttributes.of({ class: "has-box-tools" }), Prec.high(keymap.of(keys))];
}
