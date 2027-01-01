// @vitest-environment jsdom
// box-tools.js: the icons in the corner of each editor and viewer, which
// load a file, save the text in a file, copy it and delete it.

import { describe, it, expect, afterEach, vi } from "vitest";
import { undo } from "@codemirror/commands";
import { runScopeHandlers } from "@codemirror/view";
import { createEditor, createViewer } from "../../codemirror-setup.js";
import { extensionOf, fileNameOf, keysLabel, setBoxToolsHandlers } from "../../box-tools.js";

function textarea(value = "", id = "rdf-data") {
  const area = Object.assign(document.createElement("textarea"), { id, value });
  document.body.append(area);
  return area;
}

function pre(text = "", id = "rdf-output") {
  const element = Object.assign(document.createElement("pre"), { id, textContent: text });
  document.body.append(element);
  return element;
}

const tools = (view) => view.dom.querySelector(".box-tools");
const button = (view, action) => tools(view).querySelector(`button[data-action="${action}"]`);
const visible = (view) => [...tools(view).querySelectorAll("button")].filter((b) => !b.hidden).map((b) => b.dataset.action);

afterEach(() => {
  document.body.replaceChildren();
  setBoxToolsHandlers({});
  vi.restoreAllMocks();
});

describe("the file of a text", () => {
  it("has the extension of its format", () => {
    expect(extensionOf("turtle")).toBe("ttl");
    expect(extensionOf("ntriples")).toBe("nt");
    expect(extensionOf("rdfxml")).toBe("rdf");
    expect(extensionOf("shexc")).toBe("shex");
    expect(extensionOf("shexj")).toBe("json");
    expect(extensionOf("sparql")).toBe("rq");
    expect(extensionOf("dctap")).toBe("csv");
    expect(extensionOf("plantuml")).toBe("puml");
    expect(extensionOf("toml")).toBe("toml");
    // A result in words, or no format
    expect(extensionOf("details")).toBe("txt");
    expect(extensionOf(undefined)).toBe("txt");
  });

  it("has the name of its box", () => {
    expect(fileNameOf("shex-schema", "shexc")).toBe("shex-schema.shex");
    expect(fileNameOf("", "turtle")).toBe("text.ttl");
  });
});

describe("the keys of a shortcut", () => {
  it("are Ctrl on most computers, and the command key on a Mac", () => {
    expect(keysLabel("S", { mac: false })).toBe("Ctrl+S");
    expect(keysLabel("S", { mac: true })).toBe("⌘S");
  });
});

describe("the icons of an editor", () => {
  it("load a file, save the text, copy it and delete it, with what they do in their title", () => {
    const view = createEditor(textarea(":a :b :c ."), { format: "turtle" });
    expect(visible(view)).toEqual(["upload", "download", "copy", "clear"]);
    for (const b of tools(view).querySelectorAll("button")) {
      expect(b.title, b.dataset.action).not.toBe("");
      expect(b.getAttribute("aria-label")).toBe(b.title);
      expect(b.type).toBe("button");
    }
    expect(button(view, "download").title).toContain("Ctrl+S");
    expect(button(view, "upload").title).toContain("Ctrl+O");
    // Delete says that undo gives the text back
    expect(button(view, "clear").title).toContain("Ctrl+Z");
  });

  it("only load a file when the editor is empty", () => {
    const view = createEditor(textarea(""));
    expect(visible(view)).toEqual(["upload"]);
    view.dispatch({ changes: { from: 0, insert: "x" } });
    expect(visible(view)).toEqual(["upload", "download", "copy", "clear"]);
  });

  it("save the text in a file with the extension of the format of the editor", () => {
    const download = vi.fn();
    setBoxToolsHandlers({ download });
    const view = createEditor(textarea(":a :b :c ."), { format: "turtle" });
    button(view, "download").click();
    expect(download).toHaveBeenCalledWith("rdf-data.ttl", ":a :b :c .");
  });

  it("save the text in a file by default with a link", () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      expect(this.download).toBe("rdf-data.ttl");
    });
    URL.createObjectURL ??= () => "";
    URL.revokeObjectURL ??= () => {};
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const view = createEditor(textarea(":a :b :c ."), { format: "turtle" });
    button(view, "download").click();
    expect(click).toHaveBeenCalledOnce();
  });

  it("copy all the text, and say it", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const view = createEditor(textarea(":a :b :c ."));
    button(view, "copy").click();
    expect(writeText).toHaveBeenCalledWith(":a :b :c .");
    await vi.waitFor(() => expect(button(view, "copy").title).toBe("Copied"));
  });

  it("delete the text, and undo gives it back", () => {
    const area = textarea("");
    const view = createEditor(area);
    // A change just before the deletion stays
    view.dispatch({ changes: { from: 0, insert: ":a :b :c ." } });
    button(view, "clear").click();
    expect(view.state.doc.toString()).toBe("");
    expect(area.value).toBe("");
    undo(view);
    expect(view.state.doc.toString()).toBe(":a :b :c .");
  });

  it("write the text of the file that the user loads, with its name", async () => {
    const write = vi.fn();
    setBoxToolsHandlers({ write });
    const area = textarea("");
    const view = createEditor(area);
    const input = tools(view).querySelector("input[type=file]");
    expect(input.hidden).toBe(true);
    const click = vi.spyOn(input, "click").mockImplementation(() => {});
    button(view, "upload").click();
    expect(click).toHaveBeenCalledOnce();
    const file = new File([":x :y :z ."], "people.ttl");
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    input.dispatchEvent(new Event("change"));
    await vi.waitFor(() => expect(write).toHaveBeenCalledWith(area, ":x :y :z .", "people.ttl"));
  });

  it("write the text of the file in the editor by default", async () => {
    const view = createEditor(textarea(""));
    const input = tools(view).querySelector("input[type=file]");
    Object.defineProperty(input, "files", { configurable: true, value: [new File(["abc"], "a.txt")] });
    input.dispatchEvent(new Event("change"));
    await vi.waitFor(() => expect(view.state.doc.toString()).toBe("abc"));
  });

  it("have shortcuts: Ctrl+S saves the text and Ctrl+O loads a file", () => {
    const download = vi.fn();
    setBoxToolsHandlers({ download });
    const view = createEditor(textarea("abc"));
    const click = vi.spyOn(tools(view).querySelector("input[type=file]"), "click").mockImplementation(() => {});
    const key = (k) => runScopeHandlers(view, new KeyboardEvent("keydown", { key: k, ctrlKey: true }), "editor");
    expect(key("s")).toBe(true);
    expect(download).toHaveBeenCalledWith("rdf-data.txt", "abc");
    expect(key("o")).toBe(true);
    expect(click).toHaveBeenCalledOnce();
  });
});

describe("the icons of a viewer", () => {
  it("save and copy the result, in the format of the result, and do not change it", async () => {
    const download = vi.fn();
    setBoxToolsHandlers({ download });
    const select = document.createElement("select");
    select.id = "rdf-format";
    select.append(new Option("N-Triples", "ntriples"));
    document.body.append(select);
    const output = pre("<a> <b> <c> .");
    output.dataset.formatSelect = "rdf-format";
    const view = createViewer(output);
    expect(visible(view)).toEqual(["download", "copy"]);
    expect(tools(view).querySelector("input[type=file]")).toBeNull();
    button(view, "download").click();
    expect(download).toHaveBeenCalledWith("rdf-output.nt", "<a> <b> <c> .");
  });

  it("hide when there is no result", async () => {
    const output = pre("");
    const view = createViewer(output);
    expect(tools(view).hidden).toBe(true);
    output.textContent = "result";
    await vi.waitFor(() => expect(tools(view).hidden).toBe(false));
  });
});
