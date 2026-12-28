// Infer (rudof 0.3.49 or later): rules applied to RDF data infer new
// triples. The tabs choose the engine of the rules: SHACL 1.2 rules (the
// default) or SPARQL 1.2 RL. Apply shows only the inferred triples.

import { test, expect, open, setInput, editor } from "./fixtures.js";

const verdict = (page) => page.locator("#inference-result .verdict");
const output = (page) => page.locator("#inference-result .cm-viewer");

test("Infer has the RDF data and the SHACL 1.2 rules, and Apply shows the inferred triples", async ({ page }) => {
  await open(page);
  await page.locator("#tab-infer").click();
  await expect(page).toHaveURL(/#infer\/infer-shacl$/);
  await expect(page.locator("#tab-infer-shacl")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("label[for=inference-data]")).toHaveText("RDF data");
  await expect(page.locator("label[for=inference-rules]")).toHaveText("Rules");
  await expect(editor(page, "inference-rules")).toContainText("sh:TripleRule");
  await expect(page.locator("#inference-rules-format")).toHaveValue("turtle");
  // No result before Apply
  await expect(page.locator("#inference-result")).toBeHidden();
  await page.locator("#inference-validate").click();
  await expect(page.locator("#inference-validate")).toHaveText("Apply");
  await expect(page.locator("#inference-result")).toBeVisible();
  await expect(page.locator("#inference-result")).toHaveAttribute("data-kind", "ok");
  await expect(verdict(page)).toContainText("4 triples inferred with SHACL 1.2 rules → Turtle");
  await expect(output(page)).toContainText(":Agent");
  // (rudof 0.3.53 groups the triples of a subject: `:carol a :Agent ; :knows :alice .`)
  await expect(output(page)).toContainText(/:carol\b[^.]*:knows :alice/);
  // Only the inferred triples, not the data
  await expect(output(page)).not.toContainText("Alice");
  // Another format, without applying the rules again
  await page.locator("#inference-result-format").selectOption("ntriples");
  await expect(verdict(page)).toContainText("→ N-Triples");
  await expect(output(page)).toContainText("<http://example.org/carol> <http://example.org/knows> <http://example.org/alice> .");
});

test("the tab of SPARQL 1.2 RL has its rules, which infer the same triples", async ({ page }) => {
  await open(page, "#infer/infer-shacl");
  await page.locator("#tab-infer-srl").click();
  await expect(page).toHaveURL(/#infer\/infer-srl$/);
  await expect(editor(page, "inference-rules")).toContainText("RULE {");
  // The only format of the rules
  await expect(page.locator("#inference-rules-format option")).toHaveText(["SPARQL 1.2 RL"]);
  await page.locator("#inference-validate").click();
  await expect(verdict(page)).toContainText("4 triples inferred with SPARQL 1.2 RL");
  // Back to SHACL: its example again
  await page.locator("#tab-infer-shacl").click();
  await expect(editor(page, "inference-rules")).toContainText("sh:TripleRule");
});

test("edited rules stay when the engine changes, and recursive rules infer until nothing is new", async ({ page }) => {
  await open(page, "#infer/infer-srl");
  await setInput(page, "inference-data", "prefix : <http://example.org/>\n:a :parent :b .\n:b :parent :c .");
  const rules = "PREFIX : <http://example.org/>\nRULE { ?x :ancestor ?y } WHERE { ?x :parent ?y }\nRULE { ?x :ancestor ?z } WHERE { ?x :parent ?y . ?y :ancestor ?z }";
  await setInput(page, "inference-rules", rules);
  await page.locator("#inference-validate").click();
  await expect(verdict(page)).toContainText("3 triples inferred");
  await page.locator("#tab-infer-shacl").click();
  await expect(editor(page, "inference-rules")).toContainText("?x :ancestor ?z");
});

test("Infer says why rules can't be read", async ({ page }) => {
  await open(page, "#infer/infer-srl");
  await setInput(page, "inference-rules", "RULE { bad");
  await page.locator("#inference-validate").click();
  await expect(page.locator("#inference-result")).toHaveAttribute("data-kind", "error");
  await expect(page.locator("#inference-result")).toContainText("rudof cannot read the rules");
});

test("Infer merges the RDF data added to the tab", async ({ page }) => {
  await open(page, "#infer/infer-shacl");
  await page.locator("#inference-add-data").click();
  const more = page.locator("#inference-extra-data textarea").first();
  const id = await more.getAttribute("id");
  await setInput(page, id, "prefix : <http://example.org/>\n:dave a :Person .");
  await page.locator("#inference-validate").click();
  await expect(verdict(page)).toContainText("5 triples inferred");
  await expect(output(page)).toContainText(":dave a :Agent");
});

test("a permalink of Infer has the engine and the rules", async ({ page }) => {
  await open(page, "#infer/infer-srl");
  const rules = "PREFIX : <http://example.org/>\nRULE { ?x a :Human } WHERE { ?x a :Person }";
  await setInput(page, "inference-rules", rules);
  await page.locator("#inference-validate").click();
  await expect(verdict(page)).toContainText("3 triples inferred");
  const url = page.url();
  expect(url).toContain("engine=srl");
  await page.goto("about:blank");
  await page.goto(url);
  await expect(page.locator("#tab-infer-srl")).toHaveAttribute("aria-selected", "true");
  await expect(editor(page, "inference-rules")).toContainText(":Human");
  await expect(page.locator("#inference-rules-format")).toHaveValue("srl");
});
