// The files of a diagram: an SVG image, a PNG image, and for the interactive
// engines (D3, Cytoscape, JointJS) the HTML page that rudof writes.
//
// PlantUML draws an SVG image in the demo. The interactive page runs in a frame
// with the sandbox attribute: the demo has no access to its drawing. Thus the
// demo adds a script to the page in the frame (withExport). When the demo asks
// for it (requestExport), the script sends the drawing as it is now (with the
// boxes where you moved them):
//
// - D3 and JointJS draw an SVG. The script sends a copy of it, with the styles
//   of the page in each element, and the size of the drawing.
// - Cytoscape draws on canvases. The script sends a PNG image of the whole
//   graph (cy.png). The instance of Cytoscape is inside the script of the
//   page: a script after the libraries (hookScript) keeps it when the page
//   creates it.
//
// The demo makes the PNG image of an SVG (svgToPng). The page that Download
// HTML gives and the HTML source are the page of rudof, without the script.

import { t } from "./i18n.js";

export const EXPORT_REQUEST = "rudof-demo-export-request";
export const EXPORT_ANSWER = "rudof-demo-export-answer";

const FORMATS = {
  plantuml: ["svg", "png"],
  d3: ["html", "svg", "png"],
  cytoscape: ["html", "png"],
  jointjs: ["html", "svg", "png"],
};

// The files that Download gives for a diagram drawn with an engine
export function exportFormats(engine) {
  return FORMATS[engine] ?? FORMATS.plantuml;
}

// The name of the file of an image (svg or png) of a diagram: with the engine,
// except PlantUML (as diagramFile of diagram-engine.js)
export function exportName(name, engine, format) {
  return engine === "plantuml" ? `${name}.${format}` : `${name}-${engine}.${format}`;
}

// The script in the frame. It runs alone in the page (no references outside
// it): request and answer are the types of the messages.
function frameScript(request, answer, instance) {
  // The styles that the image needs, from the style sheet of the page
  const STYLES = [
    "fill",
    "fill-opacity",
    "stroke",
    "stroke-width",
    "stroke-opacity",
    "stroke-dasharray",
    "stroke-linejoin",
    "stroke-linecap",
    "paint-order",
    "opacity",
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "text-anchor",
    "dominant-baseline",
    "text-decoration",
    "visibility",
    "display",
  ];
  const PADDING = 16;
  const SVG_NS = "http://www.w3.org/2000/svg";

  // The SVG of the drawing: the largest one of the page
  function drawing() {
    let best = null;
    let area = 0;
    for (const svg of document.querySelectorAll("svg")) {
      if (svg.parentElement?.closest("svg")) continue;
      const box = svg.getBoundingClientRect();
      if (box.width * box.height > area) {
        best = svg;
        area = box.width * box.height;
      }
    }
    return best;
  }

  function svgImage() {
    const svg = drawing();
    if (!svg) throw new Error("The page has no SVG drawing");
    const box = svg.getBBox();
    const copy = svg.cloneNode(true);
    const originals = [svg, ...svg.querySelectorAll("*")];
    const copies = [copy, ...copy.querySelectorAll("*")];
    originals.forEach((element, i) => {
      const computed = getComputedStyle(element);
      const style = STYLES.map((name) => [name, computed.getPropertyValue(name)])
        .filter(([, value]) => value)
        .map(([name, value]) => `${name}:${value}`)
        .join(";");
      copies[i].setAttribute("style", style);
    });
    const width = Math.ceil(box.width + 2 * PADDING);
    const height = Math.ceil(box.height + 2 * PADDING);
    const x = box.x - PADDING;
    const y = box.y - PADDING;
    copy.setAttribute("xmlns", SVG_NS);
    copy.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    copy.setAttribute("width", String(width));
    copy.setAttribute("height", String(height));
    copy.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
    const background = document.createElementNS(SVG_NS, "rect");
    for (const [name, value] of Object.entries({ x, y, width, height, fill: "white" })) background.setAttribute(name, String(value));
    copy.prepend(background);
    return new XMLSerializer().serializeToString(copy);
  }

  function answerTo(format) {
    // Cytoscape: its canvases, as a PNG image
    const cytoscape = window[instance];
    if (cytoscape) {
      if (format === "svg") throw new Error("Cytoscape draws on canvases: it has no SVG image");
      return { png: cytoscape.png({ full: true, scale: 2, bg: "white", output: "base64uri" }) };
    }
    return { svg: svgImage() };
  }

  addEventListener("message", (e) => {
    if (e.source !== parent || e.data?.type !== request) return;
    let reply;
    try {
      reply = answerTo(e.data.format);
    } catch (error) {
      reply = { error: String(error?.message ?? error) };
    }
    parent.postMessage({ type: answer, id: e.data.id, ...reply }, "*");
  });
}

// The script after the libraries: Cytoscape (the function of its library)
// keeps the instance that it makes in window[instance]
function hookScript(instance) {
  if (typeof window.cytoscape !== "function") return;
  window.cytoscape = new Proxy(window.cytoscape, {
    apply(target, self, args) {
      const made = Reflect.apply(target, self, args);
      if (made && typeof made.png === "function") window[instance] = made;
      return made;
    },
  });
}

const SCRIPT_ID = "rudof-demo-export";
const INSTANCE = "rudofDemoCytoscape";
const json = JSON.stringify;

// Puts a text before the last `end` of a page, or at its end
function before(page, end, text) {
  const at = page.lastIndexOf(end);
  return at < 0 ? page + text : page.slice(0, at) + text + page.slice(at);
}

// The page of rudof, with the scripts: the hook at the end of its head (after
// the libraries), and the answers at the end of its body
// The page without its help line at the bottom ("Drag the boxes to move
// them…"). The scripts of the page look for it, and do nothing without it.
export function withoutHelp(page) {
  return page.replace(/<div id="help">[^<]*<\/div>\n?/, "");
}

export function withExport(page) {
  if (page.includes(`<script id="${SCRIPT_ID}">`)) return page;
  const hook = `<script id="${SCRIPT_ID}-hook">(${hookScript})(${json(INSTANCE)});</script>`;
  const script = `<script id="${SCRIPT_ID}">(${frameScript})(${json(EXPORT_REQUEST)}, ${json(EXPORT_ANSWER)}, ${json(INSTANCE)});</script>`;
  const head = page.indexOf("</head>");
  const hooked = head < 0 ? hook + page : page.slice(0, head) + hook + page.slice(head);
  return before(hooked, "</body>", script);
}

let requests = 0;

// Asks the page in a frame for its drawing in a format (svg or png): {
// svg } or { png } (a data URL)
export function requestExport(frame, format, { timeout = 5000 } = {}) {
  const target = frame.contentWindow;
  const view = frame.ownerDocument.defaultView;
  const id = `export-${++requests}`;
  return new Promise((resolve, reject) => {
    if (!target) return reject(new Error(t("diagram.not-shown")));
    const done = () => {
      view.removeEventListener("message", listen);
      clearTimeout(timer);
    };
    const listen = (e) => {
      if (e.source !== target || e.data?.type !== EXPORT_ANSWER || e.data.id !== id) return;
      done();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve({ svg: e.data.svg, png: e.data.png });
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error(t("diagram.no-answer")));
    }, timeout);
    view.addEventListener("message", listen);
    // The frame has no origin of its own (sandbox)
    target.postMessage({ type: EXPORT_REQUEST, id, format }, "*");
  });
}

// The size of an SVG image, from its width and height, or its viewBox
function svgSize(svg) {
  const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  const number = (name) => parseFloat(root.getAttribute(name) ?? "") || 0;
  const viewBox = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  return { width: number("width") || viewBox[2] || 800, height: number("height") || viewBox[3] || 600 };
}

// The PNG image of an SVG image (a Blob), `scale` times its size
export async function svgToPng(svg, { scale = 2, doc = document } = {}) {
  const { width, height } = svgSize(svg);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = doc.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t("diagram.no-png")))), "image/png"));
}

// A PNG data URL as a Blob
export async function dataUrlBlob(url) {
  return (await fetch(url)).blob();
}
