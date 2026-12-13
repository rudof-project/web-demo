// The SHACL tab of Validate can show the triples that the SHACL 1.2
// inference rules of the shapes graph infer (rudof 0.3.49 or later). The box
// is hidden by default: most validations infer nothing. "Inferred triples"
// shows it.

import { test, expect, open, setInput, run } from "./fixtures.js";

const box = (page) => page.locator("#shacl-inferred");
const RULES = `prefix : <http://example.org/>
prefix sh: <http://www.w3.org/ns/shacl#>
prefix xsd: <http://www.w3.org/2001/XMLSchema#>
prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>

<> sh:entailment sh:RulesEntailment .

:PersonShape a sh:NodeShape ;
  sh:targetClass :Person ;
  sh:rule [ a sh:TripleRule ; sh:predicate rdf:type ; sh:object :Agent ] .

:AgentShape a sh:NodeShape ;
  sh:targetClass :Agent ;
  sh:property [ sh:path :name ; sh:minCount 1 ] .`;

test("the inferred triples are hidden by default, and shown when asked for", async ({ page }) => {
  await open(page, "#validate/shacl");
  const toggle = page.locator("#shacl-inferred-show");
  await expect(toggle).not.toBeChecked();
  await setInput(page, "shacl-shapes", RULES);
  await run(page, "shacl");
  await expect(page.locator("#shacl-result")).toHaveAttribute("data-kind", "ok");
  await expect(box(page)).toBeHidden();

  // Shown for the last validation, without validating again
  await toggle.check();
  await expect(box(page)).toBeVisible();
  await expect(box(page).locator(".verdict")).toHaveText("3 triples inferred by the SHACL 1.2 rules of the shapes graph");
  await expect(box(page).locator(".cm-viewer")).toContainText(":alice a :Agent");
  // In another format
  await page.locator("#shacl-inferred-format").selectOption("ntriples");
  await expect(box(page).locator(".cm-viewer")).toContainText("<http://example.org/bob> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/Agent> .");

  // Hidden again
  await toggle.uncheck();
  await expect(box(page)).toBeHidden();
});

test("the inferred triples follow each validation, and say when there are none", async ({ page }) => {
  await open(page, "#validate/shacl");
  await page.locator("#shacl-inferred-show").check();
  // Nothing validated yet
  await expect(box(page)).toBeHidden();
  // The shapes of the example have no rules
  await run(page, "shacl");
  await expect(box(page)).toBeVisible();
  await expect(box(page).locator(".verdict")).toHaveText("No triples inferred: the shapes graph has no SHACL 1.2 rules, or they infer nothing new");
  await setInput(page, "shacl-shapes", RULES);
  await run(page, "shacl");
  await expect(box(page).locator(".verdict")).toContainText("3 triples inferred");
  // A validation with an error: no inferred triples
  await setInput(page, "shacl-shapes", "not turtle");
  await run(page, "shacl");
  await expect(page.locator("#shacl-result")).toHaveAttribute("data-kind", "error");
  await expect(box(page)).toBeHidden();
});

test("a permalink of the SHACL tab keeps the choice to show the inferred triples", async ({ page }) => {
  await open(page, "#validate/shacl");
  await page.locator("#shacl-inferred-show").check();
  await run(page, "shacl");
  expect(page.url()).toContain("inferred=true");
});
