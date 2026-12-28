// RDF data in HTML (html-data.js): each input of RDF data has the format
// HTML. A second menu chooses the RDF data to extract: Any, Microdata, RDFa or
// JSON-LD. The page converts, validates, queries and compares the RDF data
// extracted.
//
// The example has Alice in Microdata, Bob in RDFa and Carol in JSON-LD.

import { readFileSync } from "node:fs";
import { test, expect, open, setInput, run, editor } from "./fixtures.js";

const PERSON = readFileSync(new URL("../../examples/inputs/rdf/person.html", import.meta.url), "utf8");

// Puts the example in HTML in an input, with an extraction
async function useHtml(page, id, extraction = "any") {
  await setInput(page, id, PERSON);
  await page.locator(`#${id}-format`).selectOption("html");
  await page.locator(`#${id}-extraction`).selectOption(extraction);
}

test("the menu of the extraction shows only for HTML, and the editor highlights HTML", async ({ page }) => {
  await open(page, "#data/rdf");
  const extraction = page.locator("#rdf-data-extraction");
  await expect(extraction).toBeHidden();
  await page.locator("#rdf-data-format").selectOption("html");
  await expect(extraction).toBeVisible();
  await expect(extraction.locator("option")).toHaveText(["Any", "Microdata", "RDFa", "JSON-LD"]);
  await expect(extraction).toHaveValue("any");
  await expect(editor(page, "rdf-data")).toHaveAttribute("data-format", "html");
  await setInput(page, "rdf-data", PERSON);
  // The tags of HTML are highlighted
  await expect(editor(page, "rdf-data").locator(".cm-content span", { hasText: /^div$/ }).first()).toBeVisible();
  await page.locator("#rdf-data-format").selectOption("turtle");
  await expect(extraction).toBeHidden();
});

for (const [extraction, label, people] of [
  ["any", "Any", ["alice", "bob", "carol"]],
  ["microdata", "Microdata", ["alice"]],
  ["rdfa", "RDFa", ["bob"]],
  ["jsonld", "JSON-LD", ["carol"]],
]) {
  test(`the RDF tab converts the RDF data extracted from HTML with ${label}`, async ({ page }) => {
    await open(page, "#data/rdf");
    await useHtml(page, "rdf-data", extraction);
    await page.locator("#rdf-result-format").selectOption("ntriples");
    await page.locator("#rdf-validate").click();
    await expect(page.locator("#rdf-result .verdict")).toHaveText(new RegExp(`^\\d+ triples, HTML \\(${label}\\) → N-Triples$`));
    for (const name of ["alice", "bob", "carol"]) {
      const subject = page.locator("#rdf-output");
      if (people.includes(name)) await expect(subject).toContainText(`<http://example.org/${name}> <http://example.org/name>`);
      else await expect(subject).not.toContainText(`<http://example.org/${name}> <http://example.org/name>`);
    }
  });
}

test("the permalink keeps the extraction of HTML", async ({ page }) => {
  await open(page, "#data/rdf");
  expect(new URL(page.url()).searchParams.has("data-extraction")).toBe(false);
  await useHtml(page, "rdf-data", "rdfa");
  await page.locator("#rdf-validate").click();
  const params = new URL(page.url()).searchParams;
  expect([params.get("data-format"), params.get("data-extraction")]).toEqual(["html", "rdfa"]);
  await open(page, `?${params}#data/rdf`);
  await expect(page.locator("#rdf-data-format")).toHaveValue("html");
  await expect(page.locator("#rdf-data-extraction")).toBeVisible();
  await expect(page.locator("#rdf-data-extraction")).toHaveValue("rdfa");
});

test("ShEx validates the RDF data extracted from HTML", async ({ page }) => {
  await open(page, "#validate/shex");
  await useHtml(page, "shex-data", "any");
  await run(page, "shex");
  // As the example in Turtle: Bob has a birth date that is not a date
  await expect(page.locator("#shex-result .verdict")).toHaveText(/^Does not conform/);
  await page.locator("#shex-result-format").selectOption("compact");
  await expect(page.locator("#shex-output")).toContainText("bob");

  // Only the JSON-LD: Carol conforms
  await page.locator("#shex-data-extraction").selectOption("jsonld");
  await setInput(page, "shex-shapemap", ":carol@:Person");
  await run(page, "shex");
  await expect(page.locator("#shex-result .verdict")).toHaveText("Conforms: 1 node validated");

  // Only the Microdata: Alice does not conform, as Carol, whom she knows, is
  // not in the data
  await page.locator("#shex-data-extraction").selectOption("microdata");
  await setInput(page, "shex-shapemap", ":alice@:Person");
  await run(page, "shex");
  await expect(page.locator("#shex-result .verdict")).toHaveText(/^Does not conform/);
});

test("SHACL validates the RDF data extracted from HTML", async ({ page }) => {
  await open(page, "#validate/shacl");
  await useHtml(page, "shacl-data", "jsonld");
  await run(page, "shacl");
  // Only Carol, who conforms
  await expect(page.locator("#shacl-result .verdict")).toHaveText(/^Conforms/);
  await page.locator("#shacl-data-extraction").selectOption("rdfa");
  await run(page, "shacl");
  await expect(page.locator("#shacl-result .verdict")).toHaveText(/^Does not conform/);
});

test("SPARQL queries the RDF data extracted from HTML", async ({ page }) => {
  await open(page, "#query/sparql");
  await useHtml(page, "sparql-data", "any");
  await setInput(page, "sparql-query", "PREFIX : <http://example.org/>\nSELECT ?name WHERE { ?p a :Person ; :name ?name } ORDER BY ?name");
  await run(page, "sparql");
  await expect(page.locator("#sparql-result .verdict")).toHaveText("4 results");
  await page.locator("#sparql-data-extraction").selectOption("microdata");
  await run(page, "sparql");
  await expect(page.locator("#sparql-result .verdict")).toHaveText("1 result");
});

test("more RDF data in HTML is merged with the data of the tab", async ({ page }) => {
  await open(page, "#query/sparql");
  await setInput(page, "sparql-data", "");
  await page.locator("#sparql-add-data").click();
  const id = await page.locator("#sparql-extra-data textarea").getAttribute("id");
  await useHtml(page, id, "jsonld");
  await setInput(page, "sparql-query", "PREFIX : <http://example.org/>\nSELECT ?p WHERE { ?p a :Person }");
  await run(page, "sparql");
  await expect(page.locator("#sparql-result .verdict")).toHaveText("1 result");
  // In the permalink
  const params = new URL(page.url()).searchParams;
  expect([params.get("data-2-format"), params.get("data-2-extraction")]).toEqual(["html", "jsonld"]);
});

test("Compare finds the RDF data of HTML equal to the same data in Turtle", async ({ page }) => {
  await open(page, "#compare/compare-data");
  await setInput(page, "compare-data-1", PERSON);
  await page.locator("#compare-data-1-format").selectOption("html");
  await page.locator("#compare-data-1-extraction").selectOption("jsonld");
  await setInput(page, "compare-data-2", 'prefix : <http://example.org/>\n:carol a :Person ; :name "Carol" .');
  await page.locator("#compare-data-2-format").selectOption("turtle");
  await run(page, "compare-data");
  await expect(page.locator("#compare-data-result .verdict")).toHaveText(/isomorphic/);

  // Swap moves the format and the extraction with the data
  await page.locator("#compare-data-swap").click();
  await expect(page.locator("#compare-data-2-format")).toHaveValue("html");
  await expect(page.locator("#compare-data-2-extraction")).toHaveValue("jsonld");
  await expect(page.locator("#compare-data-2-extraction")).toBeVisible();
  await expect(page.locator("#compare-data-1-extraction")).toBeHidden();
  await run(page, "compare-data");
  await expect(page.locator("#compare-data-result .verdict")).toHaveText(/isomorphic/);
});

test("an error says that the RDF data can't be extracted from the HTML", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", '<script type="application/ld+json">{ not JSON }</script>');
  await page.locator("#rdf-data-format").selectOption("html");
  await page.locator("#rdf-data-extraction").selectOption("jsonld");
  await page.locator("#rdf-validate").click();
  await expect(page.locator("#rdf-result")).toHaveAttribute("data-kind", "error");
  await expect(page.locator("#rdf-output")).toContainText("rudof cannot extract the RDF data from the HTML (JSON-LD)");
});
