// The icons in the corner of the editors and the viewers (box-tools.js):
// Upload, Download, Copy and Clear, with their shortcuts.

import { readFile } from "node:fs/promises";
import { test, expect, open, setInput, run, editor } from "./fixtures.js";

const DATA = "prefix : <http://example.org/>\n:alice :knows :bob .";
const icon = (box, action) => box.locator(`.box-tools button[data-action="${action}"]`);

test("the icons of an input say what they do, and only Upload shows when it is empty", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", "");
  const box = editor(page, "rdf-data");
  await expect(icon(box, "upload")).toBeVisible();
  await expect(icon(box, "download")).toBeHidden();
  // Use example is still there, at the left of the icons
  await expect(box.locator(".cm-use-example")).toBeVisible();
  const example = await box.locator(".cm-use-example").boundingBox();
  const upload = await icon(box, "upload").boundingBox();
  expect(example.x + example.width).toBeLessThanOrEqual(upload.x);
  await setInput(page, "rdf-data", DATA);
  for (const action of ["upload", "download", "copy", "clear"]) await expect(icon(box, action)).toBeVisible();
  await expect(icon(box, "download")).toHaveAttribute("title", "Download the text as a file (Ctrl+S)");
  await expect(icon(box, "upload")).toHaveAttribute("title", "Load a file from your computer (Ctrl+O)");
  await expect(icon(box, "copy")).toHaveAttribute("title", "Copy all the text");
  await expect(icon(box, "clear")).toHaveAttribute("title", "Delete all the text. Ctrl+Z gives it back.");
});

test("Download saves the text of an input in a file of its format, also with Ctrl+S", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", DATA);
  const box = editor(page, "rdf-data");
  let download = page.waitForEvent("download");
  await icon(box, "download").click();
  expect((await download).suggestedFilename()).toBe("rdf-data.ttl");
  expect(await readFile(await (await download).path(), "utf8")).toBe(DATA);
  download = page.waitForEvent("download");
  await box.locator(".cm-content").click();
  await page.keyboard.press("Control+s");
  expect((await download).suggestedFilename()).toBe("rdf-data.ttl");
});

test("Upload loads a file in an input, in the format of its extension", async ({ page }) => {
  await open(page, "#data/rdf");
  const box = editor(page, "rdf-data");
  await box.locator(".box-tools input[type=file]").setInputFiles({ name: "people.nt", mimeType: "text/plain", buffer: Buffer.from("<http://a> <http://b> <http://c> .\n") });
  await expect(box.locator(".cm-content")).toContainText("<http://a> <http://b> <http://c> .");
  await expect(page.locator("#rdf-data-format")).toHaveValue("ntriples");
  await expect(page.locator("#rdf-data")).toHaveValue("<http://a> <http://b> <http://c> .\n");
  // Ctrl+O opens the file chooser
  const chooser = page.waitForEvent("filechooser");
  await box.locator(".cm-content").click();
  await page.keyboard.press("Control+o");
  await chooser;
});

test("Clear deletes the text of an input, and Ctrl+Z gives it back", async ({ page }) => {
  await open(page, "#data/rdf");
  await setInput(page, "rdf-data", DATA);
  const box = editor(page, "rdf-data");
  await icon(box, "clear").click();
  await expect(page.locator("#rdf-data")).toHaveValue("");
  await expect(icon(box, "clear")).toBeHidden();
  await page.keyboard.press("Control+z");
  await expect(page.locator("#rdf-data")).toHaveValue(DATA);
});

test("a result has Download and Copy, and they copy and save the result", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "#data/rdf");
  const viewer = page.locator('.cm-viewer[data-viewer-for="rdf-output"]');
  await expect(viewer.locator(".box-tools")).toBeHidden();
  await setInput(page, "rdf-data", DATA);
  await page.locator("#rdf-result-format").selectOption("ntriples");
  await run(page, "rdf");
  await expect(icon(viewer, "copy")).toBeVisible();
  await expect(icon(viewer, "upload")).toHaveCount(0);
  await expect(icon(viewer, "clear")).toHaveCount(0);
  const result = await page.locator("#rdf-output").textContent();
  expect(result).toContain("<http://example.org/alice>");
  await icon(viewer, "copy").click();
  await expect(icon(viewer, "copy")).toHaveAttribute("title", "Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(result);
  const download = page.waitForEvent("download");
  await icon(viewer, "download").click();
  expect((await download).suggestedFilename()).toBe("rdf-output.nt");
});

test("the icons are in the other tabs too, in each editor and each result", async ({ page }) => {
  await open(page, "#validate/shex");
  for (const id of ["shex-schema", "shex-data", "shex-shapemap"]) await expect(icon(editor(page, id), "upload"), id).toBeVisible();
  await open(page, "#query");
  await expect(icon(editor(page, "sparql-query"), "upload")).toBeVisible();
});
