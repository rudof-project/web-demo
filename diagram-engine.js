// The engines that draw the diagrams of the page: RDF data, ShEx schemas (and
// the UML of the other schemas, through ShEx) and the subgraphs that a
// validation read.
//
// - PlantUML (the default): rudof writes the diagram in PlantUML, and
//   PlantUML draws it as an SVG image (demo.js).
// - D3, Cytoscape and JointJS: rudof (0.3.44 or later) writes an interactive
//   page that draws the diagram with that library (serializeData and
//   serializeCurrentShex in the html format, with a vizEngine). The page
//   loads its library from jsDelivr. You can move the boxes, zoom and pan, and
//   double-click a box to open its IRI.
//
// A diagram has the source of each engine: { kind, plantuml, pages: { d3, … }
// }. Its kind is "data" (RDF data) or "schema" (a UML diagram).
// Thus another engine shows the same diagram without a new run, even when the
// session of rudof has other data now. The browser keeps the engine chosen.

export const ENGINES = [
  ["plantuml", "PlantUML"],
  ["d3", "D3"],
  ["cytoscape", "Cytoscape"],
  ["jointjs", "JointJS"],
];
export const DEFAULT_ENGINE = "plantuml";

// The key of the engine in the storage of the browser
export const ENGINE_KEY = "rudof-demo-diagram-engine";

const labels = new Map(ENGINES);
const INTERACTIVE = ENGINES.map(([engine]) => engine).filter((engine) => engine !== "plantuml");

export const isInteractive = (engine) => INTERACTIVE.includes(engine);

export function engineLabel(engine) {
  return labels.get(engine) ?? labels.get(DEFAULT_ENGINE);
}

// The engine kept by the browser (`storage` is localStorage, or undefined
// when the browser refuses access), or PlantUML
export function readEngine(storage) {
  let engine = null;
  try {
    engine = storage?.getItem(ENGINE_KEY);
  } catch {
    // The browser refuses access
  }
  return labels.has(engine) ? engine : DEFAULT_ENGINE;
}

export function storeEngine(storage, engine) {
  try {
    storage?.setItem(ENGINE_KEY, engine);
  } catch {
    // The browser does not keep the engine
  }
}

// A diagram from a function of rudof that writes it: serialize(format, engine)
function diagramOf(kind, serialize) {
  return {
    kind,
    plantuml: serialize("plantuml"),
    pages: Object.fromEntries(INTERACTIVE.map((engine) => [engine, serialize("html", engine)])),
  };
}

// The diagram of the RDF data of a session of rudof
export const dataDiagram = (rudof) => diagramOf("data", (format, engine) => rudof.serializeData(format, engine));

// The diagram of the ShEx schema of a session of rudof, or of one of its
// shapes
export const shexDiagram = (rudof, shape = null) => diagramOf("schema", (format, engine) => rudof.serializeCurrentShex(format, shape, engine));

export const isDiagram = (value) => typeof value === "object" && value !== null && typeof value.plantuml === "string" && typeof value.pages === "object";

// The sections of the settings (settings.js) that change a diagram of a kind
// drawn with an engine: the colors of RDF diagrams, or the settings of UML
// diagrams, and the options of the interactive diagrams ([viz]). Without a
// kind (nothing drawn yet), both kinds.
export function optionSections(kind, engine) {
  const sections = { data: ["rdf-diagrams"], schema: ["uml-diagrams"] }[kind] ?? ["rdf-diagrams", "uml-diagrams"];
  return isInteractive(engine) ? [...sections, "diagrams"] : sections;
}

// The source of a diagram for an engine: PlantUML, or an HTML page
export function diagramSource(diagram, engine) {
  return isInteractive(engine) ? diagram.pages[engine] : diagram.plantuml;
}

// The file that Download gives: the SVG image of PlantUML, or the HTML page
export function diagramFile(name, engine) {
  return isInteractive(engine) ? { name: `${name}-${engine}.html`, type: "text/html" } : { name: `${name}.svg`, type: "image/svg+xml" };
}

// The scripts that an interactive page loads (the URLs of its libraries)
export function pageLibraries(page) {
  return [...page.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
}

// The options of an interactive page (since rudof 0.3.45, from [viz] of the
// configuration): { layout, graphvizEngine, graphvizUrl, edges, direction,
// spacing, physics }, or null
export function diagramOptions(page) {
  const json = String(page ?? "").match(/<script id="rudof-diagram-options" type="application\/json">([^<]*)<\/script>/)?.[1];
  if (json === undefined) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}
