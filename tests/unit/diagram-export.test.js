// The files of a diagram (diagram-export.js): SVG and PNG images, and the HTML
// page of the interactive engines. The interactive page runs in a frame
// without access to the demo: a script added to it sends its drawing to the
// demo when the demo asks for it.

import { describe, it, expect } from "vitest";
import { Rudof } from "@rudof/rudof";
import { exportFormats, exportName, withExport, withoutHelp, EXPORT_REQUEST, EXPORT_ANSWER } from "../../diagram-export.js";

describe("the files of a diagram", () => {
  it("are SVG and PNG for PlantUML, and also HTML for the interactive engines", () => {
    expect(exportFormats("plantuml")).toEqual(["svg", "png"]);
    expect(exportFormats("d3")).toEqual(["html", "svg", "png"]);
    expect(exportFormats("jointjs")).toEqual(["html", "svg", "png"]);
  });

  it("have the engine in their names, except PlantUML", () => {
    expect(exportName("rdf-data", "d3", "png")).toBe("rdf-data-d3.png");
    expect(exportName("rdf-data", "plantuml", "png")).toBe("rdf-data.png");
  });

  it("are not SVG for Cytoscape, which draws on canvases", () => {
    expect(exportFormats("cytoscape")).toEqual(["html", "png"]);
  });
});

describe("the page of an interactive diagram in the frame", () => {
  const page = '<!DOCTYPE html>\n<html><head><script src="https://cdn.jsdelivr.net/npm/cytoscape@3.30.2/dist/cytoscape.min.js"></script>\n</head><body><div id="diagram"></div>\n<script>draw();</script>\n</body>\n</html>\n';
  const scripts = /<script id="rudof-demo-export(-hook)?">[\s\S]*?<\/script>/g;

  it("has the script that answers the demo, at the end of the body", () => {
    const framed = withExport(page);
    expect(framed.indexOf("</body>")).toBeGreaterThan(framed.indexOf(EXPORT_REQUEST));
    expect(framed.indexOf(EXPORT_REQUEST)).toBeGreaterThan(framed.indexOf("draw();"));
    expect(framed).toContain(EXPORT_ANSWER);
    // Only the scripts are new
    expect(framed.replace(scripts, "")).toBe(page);
  });

  it("keeps the Cytoscape instance of the page: a script after the libraries, before the drawing", () => {
    const framed = withExport(page);
    const hook = framed.indexOf('<script id="rudof-demo-export-hook">');
    expect(hook).toBeGreaterThan(framed.indexOf("cytoscape.min.js"));
    expect(hook).toBeLessThan(framed.indexOf("draw();"));
  });

  it("has the script once, also when the page has no body end", () => {
    expect(withExport(withExport(page)).split(EXPORT_REQUEST).length).toBe(withExport(page).split(EXPORT_REQUEST).length);
    expect(withExport("<p>x</p>")).toContain(EXPORT_REQUEST);
  });
});

// The pages of rudof have a help line at the bottom ("Drag the boxes to move
// them…"). The frame of the demo does not show it.
describe("the help line of an interactive page", () => {
  const rudof = new Rudof();
  rudof.readData("prefix : <http://example.org/>\n:a :p :b .", "turtle");

  it.each(["d3", "cytoscape", "jointjs"])("is not in the page of %s in the frame, and the rest is the same", (engine) => {
    const page = rudof.serializeData("html", engine);
    expect(page).toContain('<div id="help">Drag the boxes');
    const shown = withoutHelp(page);
    expect(shown).not.toContain("Drag the boxes");
    expect(shown).toBe(page.replace(/<div id="help">[^<]*<\/div>\n?/, ""));
    // Its scripts look for the line, and do nothing without it
    expect(shown).toContain('if (help)');
  });

  it("does not change a page without it", () => {
    expect(withoutHelp("<p>x</p>")).toBe("<p>x</p>");
  });
});
