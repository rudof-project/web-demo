// @vitest-environment jsdom
// The Load examples menus of the inputs (examples-menu.js)

import { describe, it, expect, vi } from "vitest";
import { JSDOM } from "jsdom";
import { setupExamplesMenus, formatFor, kindOf } from "../../examples-menu.js";
import { examplesOf } from "../../examples.js";

const page = () => {
  const { document } = new JSDOM(`<div class="field"><div class="field-head"><label for="data">RDF data</label><select id="data-format"><option value="turtle">Turtle</option><option value="rdfxml">RDF/XML</option><option value="trig" disabled>TriG</option></select></div><textarea id="data" data-example="rdf/person.ttl"></textarea></div><div class="field"><div class="field-head"><label for="free">Free</label></div><textarea id="free"></textarea></div>`, { url: "https://example.org/" }).window;
  return document;
};

describe("the Load examples menus", () => {
  it("are in the head of the inputs with a suggested example, after their label", () => {
    const doc = page();
    const menus = setupExamplesMenus(doc, { load: () => {} });
    expect(menus.map((m) => m.dataset.for)).toEqual(["data"]);
    expect(doc.querySelector(".field-head label").nextElementSibling).toBe(menus[0]);
    expect(menus[0].querySelector("summary").textContent).toBe("Load examples");
  });

  it("list the examples of the kind of the input, and load the one chosen", () => {
    const doc = page();
    const load = vi.fn();
    const [menu] = setupExamplesMenus(doc, { load });
    menu.open = true;
    menu.dispatchEvent(new doc.defaultView.Event("toggle"));
    const buttons = [...menu.querySelectorAll(".menu-panel button")];
    expect(buttons.map((b) => b.dataset.example)).toEqual(examplesOf("rdf").map((e) => e.path));
    expect(menu.querySelector("button.suggested").dataset.example).toBe("rdf/person.ttl");
    buttons.find((b) => b.dataset.example === "rdf/basic.rdf").click();
    expect(load).toHaveBeenCalledWith("data", "rdf/basic.rdf");
    expect(menu.open).toBe(false);
  });

  it("have the preference to start with the examples", () => {
    const doc = page();
    const onPrefill = vi.fn();
    const [menu] = setupExamplesMenus(doc, { load: () => {}, onPrefill });
    menu.open = true;
    menu.dispatchEvent(new doc.defaultView.Event("toggle"));
    const box = menu.querySelector("input.examples-prefill");
    expect(box.checked).toBe(false);
    box.checked = true;
    box.dispatchEvent(new doc.defaultView.Event("change"));
    expect(onPrefill).toHaveBeenCalled();
    expect(localStorage.getItem("rudof-demo-examples")).toBe("fill");
    box.checked = false;
    box.dispatchEvent(new doc.defaultView.Event("change"));
    expect(localStorage.getItem("rudof-demo-examples")).toBeNull();
  });
});

describe("the format of an example", () => {
  it("is chosen when the menu of formats has it, and it can be chosen", () => {
    const select = page().getElementById("data-format");
    expect(formatFor(select, "rdf/basic.rdf")).toBe("rdfxml");
    expect(formatFor(select, "rdf/named-graphs.trig")).toBeUndefined();
    expect(formatFor(select, "rdf/basic.jsonld")).toBeUndefined();
    expect(formatFor(null, "rdf/basic.rdf")).toBeUndefined();
  });

  it("the kind of an input is the folder of its example", () => {
    expect(kindOf(page().getElementById("data"))).toBe("rdf");
    expect(kindOf(page().getElementById("free"))).toBeUndefined();
  });
});
