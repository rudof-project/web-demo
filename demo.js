// rudof online demo. It converts, validates (ShEx, SHACL, PGSchema) and
// queries (SPARQL) RDF data and property graphs. It uses the @rudof/rudof npm
// package (rudof compiled to WebAssembly) from jsDelivr.

import { el } from "./dom.js";
import { count } from "./text.js";
import { storageOrNone, stored, store } from "./storage.js";
import { PANELS, hasState, panelOfParams, stateParams, queryString, inputsOfParams, permalinkQuery, unpackParams, PACKED_PARAM } from "./permalink.js";
import { setupLayout } from "./layout.js";
import { queryEndpoint, queryPrefixes, solutionsCsv, endpointError, endpointConfig, PAGE_ENDPOINT, KNOWN_ENDPOINTS } from "./endpoint.js";
import { dctapConfig, columnClass, parsePrefixes, BASIC_PREFIXES, BASE_CONFIG, profileToShacl } from "./dctap.js";
import { setupTableView } from "./table-view.js";
import { parseCsv } from "./csv.js";
import { makeTableTools } from "./table-tools.js";
import { COMMON_PREFIXES, endpointFileURL, endpointToml, declaredPrefixes } from "./prefixes.js";
import { iriLink, iriCode } from "./iri-links.js";
import { setPrefixSource } from "./prefix-completion.js";
import { loadSettings, saveSettings, configWithSettings, settingsEndpoints, settingsConfig, pageSetting, limitsOf, withSetting, settingOptions } from "./settings.js";
import { setupSettingsDialog } from "./settings-dialog.js";
import { DATA_TABS, setupExtraData, addData, extraData, clearExtraData } from "./extra-data.js";
import { parseBoxTable, parseShexDetails } from "./box-table.js";
import { setupInputSources, setSource, setText, isUrlSource, urlOf, resolvedUrlOf, urlInputsIn, readUrlInput, readUrlInputs, showResolved, formatOfFileName } from "./input-source.js";
import { setBoxToolsHandlers } from "./box-tools.js";
import { startLog, loggingFetch, logSummary, logTime, limitsText, renderQueries, isStopping } from "./endpoint-log.js";
import { BASE, LANGUAGES, TARGETS, DEFAULT_TARGET, canConvert, readSchema as readAnySchema, readShexSchema, hasShexImports, hasRelativeImports, convertSchema, sourceLabel, targetLabel, asSource } from "./schema-convert.js";
import { DATA_MODES, DATA_KINDS, SCHEMA_LANGUAGES, SCHEMA_FORMATS, readComparedSchema, compareShapes, dataVerdict, differencesView, compactTerm, shapeIri } from "./compare.js";
import { INFER_ENGINES, rulesFormats, readRules, inferredTriples, countTriples, inferVerdict } from "./infer.js";
import { GENERATE_LANGUAGES, GENERATE_TARGETS, GENERATE_MANIFEST, generateCatalog, generateData, validateWith, serializeGenerated, generatedFile } from "./generate.js";
import { INPUT_KINDS, inputsOf, visualOf, extractionOf } from "./inputs.js";
import { exampleText, exampleOf } from "./examples.js";
import { setupExamplesMenus, formatFor } from "./examples-menu.js";
import { setSuggestionHandler, refreshSuggestion } from "./codemirror-setup.js";
import { rdfInput, isHtml, extractionLabel } from "./html-data.js";
import { ENGINES, readEngine, storeEngine, engineLabel, isInteractive, dataDiagram, shexDiagram, pgDiagram, pgschemaDiagram, shaclDiagram, isDiagram, diagramSource, diagramFile, optionSections } from "./diagram-engine.js";
import { exportFormats, exportName, withExport, withoutHelp, requestExport, svgToPng, dataUrlBlob } from "./diagram-export.js";
import { devDependencies } from "./package.json";
import { onLocaleReload, t } from "./i18n.js";

// The exact version of package.json (the one the tests use), so that updating
// rudof is only a change of package.json. Use an exact version, not a range.
// jsDelivr keeps the release of a range (like 0.3) in its cache, thus a range
// can give an old release for many days. update-rudof.yml updates the version
// when npm has a new release of rudof.
const RUDOF_VERSION = devDependencies["@rudof/rudof"];
const RUDOF_MODULE = `https://cdn.jsdelivr.net/npm/@rudof/rudof@${RUDOF_VERSION}/web/rudof_wasm.js`;
// The same rudof, built with the `endpoints` feature: it validates and queries
// the data of SPARQL endpoints (useEndpoint, and the ...Async methods). Its
// .wasm only loads in browsers with JSPI (WebAssembly.Suspending: Chrome and
// Edge 137+), so the others load RUDOF_MODULE, and so do all browsers when
// it cannot be loaded. It is in the package since rudof 0.3.27.
const RUDOF_ENDPOINTS_MODULE = `https://cdn.jsdelivr.net/npm/@rudof/rudof@${RUDOF_VERSION}/endpoints/web/rudof_wasm.js`;
const HAS_JSPI = typeof WebAssembly.Suspending === "function";

// PlantUML, compiled to JavaScript with TeaVM, draws the diagrams. It is
// loaded the first time a diagram is shown.
const PLANTUML_VERSION = "1.2026.8";
const PLANTUML_BASE = `https://cdn.jsdelivr.net/npm/@plantuml/core@${PLANTUML_VERSION}/`;

const $ = (id) => document.getElementById(id);

// The last successful validation of each tab, so that changing the result
// format serializes it again without validating again.
const last = {};

// The tabs that can run on an endpoint (see Endpoints). Also the endpoint of a
// tab, if the tab does not run on the data of the page.
const ENDPOINT_TABS = ["shex", "shacl", "dctap", "sparql"];
// The inputs of RDF data, schemas and queries (inputs.js). All of them can
// also come from a URL (input-source.js). The RDF data, the ShEx schemas and
// (rudof 0.3.48 or later) the SHACL shapes graphs, the PG-Schemas and the
// property graphs (data-visual="pg") also have Visualize, which draws them.
const URL_INPUTS = inputsOf(document, ...INPUT_KINDS);
const VISUAL_INPUTS = Object.fromEntries([...document.querySelectorAll("textarea[id]")].map((t) => [t.id, visualOf(t)]).filter(([, kind]) => kind));
// The title of Visualize, for each kind of input
const VISUAL_TITLES = {
  rdf: t("demo.visual-rdf"),
  shex: t("demo.visual-shex"),
  shacl: t("demo.visual-shacl"),
  pgschema: t("demo.visual-pgschema"),
  pg: t("demo.visual-pg"),
};

// The engine that draws the diagrams (diagram-engine.js): the same for all
// of them. The browser keeps it.
let diagramEngine = readEngine(storageOrNone());
// The diagram shown in each box, to draw it again with another engine
const shownDiagrams = new Map();

// The prefixes of the prefixed names of the URL of an input: common ones,
// and those of the endpoint of its tab, which win
function urlPrefixes(id) {
  const tab = id.split("-")[0];
  const endpoint = ENDPOINT_TABS.includes(tab) ? endpointOf(tab) : "";
  const url = endpoint ? endpointUrlOf(endpoint) : "";
  return [...COMMON_PREFIXES, ...(url ? (settingsEndpointPrefixes.get(url) ?? endpointPrefixes.get(url) ?? []) : [])];
}

// Writes a text in an input (an example, a result used as input…): the
// input is text then, and no more a URL
function setInputText(id, text) {
  if (id in VISUAL_INPUTS) setVisual(id, false);
  if (URL_INPUTS.includes(id)) setText(document, id, text);
  else $(id).value = text;
}

// Writes an example of examples/inputs/ (examples.js) in an input, and
// chooses its format in the menu of formats of the input, when it has one.
// The input gets the focus, but not on touch screens, where the focus opens
// the keyboard over the example.
function loadExample(id, path, { focus = !matchMedia("(pointer: coarse)").matches } = {}) {
  const textarea = $(id);
  chooseFormat(textarea, formatFor(formatSelectOf(textarea), path));
  setInputText(id, exampleText(path));
  if (focus) textarea.focus();
}

const formatSelectOf = (textarea) => (textarea.dataset.formatSelect ? $(textarea.dataset.formatSelect) : null);

// Chooses a format in the menu of formats of an input, when the menu has it
function chooseFormat(textarea, format) {
  const select = formatSelectOf(textarea);
  if (!format || !select || select.value === format) return;
  if (![...select.options].some((o) => o.value === format && !o.disabled)) return;
  select.value = format;
  select.dispatchEvent(new Event("change"));
}

// The icon Upload of an input (box-tools.js) writes the text of a file, in
// the format that the extension of the file says
setBoxToolsHandlers({
  write(textarea, text, name) {
    chooseFormat(textarea, formatOfFileName(name));
    if (textarea.id) setInputText(textarea.id, text);
    else textarea.value = text;
  },
});

// Writes in each empty input its suggested example (the preference "start
// with the examples" was turned on)
function fillEmptyInputs() {
  for (const textarea of document.querySelectorAll("textarea[data-example]")) {
    if (!textarea.value && !isUrlSource(textarea.id)) loadExample(textarea.id, textarea.dataset.example, { focus: false });
  }
}

// Another suggested example of an input (its language changed). The input
// gets the new example when it has the example before.
function changeSuggestion(id, path) {
  const textarea = $(id);
  const before = textarea.dataset.example;
  if (before === path) return;
  textarea.dataset.example = path;
  refreshSuggestion(textarea);
  if (!isUrlSource(id) && before && textarea.value && textarea.value === exampleText(before)) loadExample(id, path);
}

// The fetch of the requests to endpoints, which logs them: rudof's
// (setFetch) and the page's (endpoint.js). Details of the log of a run on an
// endpoint stays open for the next runs when it is open.
const pageFetch = loggingFetch();
// The dialog of the settings (setupSettings), which the Options of the
// endpoints open
let settingsDialog;
// The log of the last run of each tab on an endpoint: only it is drawn
const currentLogs = {};
// How long a new run waits for a stopped run of its tab to end
const STOPPING_WAIT = 15_000;
const endpointOf = (prefix) => $(`${prefix}-endpoint`).value.trim();
// Whether a tab uses its RDF data with its endpoint
const withData = (prefix) => Boolean($(`${prefix}-endpoint-data`)?.checked);
// The endpoints of the Endpoint menus, as [name, url], and the item of the
// menus for any other endpoint
const OTHER_ENDPOINT = "other";
let knownEndpoints = KNOWN_ENDPOINTS;
// The settings of rudof that the user changed (settings.js), which the
// browser keeps
let settings = loadSettings(storageOrNone());

// The endpoints of the menus: those that rudof knows (the page knows some
// before rudof is loaded), and those of the settings, with their prefixes
let rudofKnownEndpoints = KNOWN_ENDPOINTS;
const settingsEndpointPrefixes = new Map();
// The limits of the requests to the endpoints, by their URLs. This is for the
// endpoints of the settings and the endpoints that rudof knows. The limits are
// in their TOML files, for example min_request_interval_ms of Wikidata.
const settingsEndpointLimits = new Map();
const endpointLimits = new Map();

// The names of the endpoints in rudof, by their URLs, and their prefixes
// (readEndpointPrefixes): being read, and read, as [alias, iri]
const endpointNames = new Map(KNOWN_ENDPOINTS.map(([name, url]) => [url, name]));
const endpointPrefixReads = new Map();
const endpointPrefixes = new Map();

// ---------------------------------------------------------------------------
// Tabs
//
// Two levels: the sections (Data, Validate, Query), and inside each one its
// own tabs (RDF and Property graph, ShEx, SHACL and PGSchema, SPARQL). The URL
// fragment names both, e.g. #validate/shacl.

const tabName = (tab) => tab.id.replace("tab-", "");
// The panel of a tab, for its permalinks and its run: tabs that share a panel
// (the languages of Generate) name it with data-panel
const panelOf = (name) => $(`tab-${name}`)?.dataset.panel ?? name;
const tabsOf = (tablist) => [...tablist.querySelectorAll(':scope > [role="tab"]')];
const sectionTabs = tabsOf(document.querySelector('.tabs:not(.subtabs)'));

// The tab selected inside a section.
function selectedSubtab(section) {
  return tabsOf($(`panel-${tabName(section)}`).querySelector(".subtabs")).find(
    (t) => t.getAttribute("aria-selected") === "true",
  );
}

function selectTab(tab, focus = false) {
  for (const t of tabsOf(tab.parentElement)) {
    const selected = t === tab;
    t.setAttribute("aria-selected", String(selected));
    t.tabIndex = selected ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = t.getAttribute("aria-controls") !== tab.getAttribute("aria-controls");
  }
  // A tab that chooses an option of its panel (data-select, data-value)
  const select = tab.dataset.select && $(tab.dataset.select);
  if (select && select.value !== tab.dataset.value) {
    select.value = tab.dataset.value;
    select.dispatchEvent(new Event("change"));
  }
  if (focus) tab.focus();
  const section = sectionTabs.find((t) => t.getAttribute("aria-selected") === "true");
  // A tab of a different section: the fragment does not change. A menu of the
  // panel selects this tab, for example the language of Generate when the page
  // reads a permalink.
  if (!sectionTabs.includes(tab) && !$(section.getAttribute("aria-controls")).contains(tab)) return;
  history.replaceState(null, "", `#${tabName(section)}/${tabName(selectedSubtab(section))}`);
}

// A tab chosen by the user. When the URL has the inputs of the tab before, it
// gets the ones of this tab instead.
function chooseTab(tab, focus = false) {
  selectTab(tab, focus);
  if (hasState(new URLSearchParams(location.search))) updatePermalink();
}

for (const tab of document.querySelectorAll('[role="tab"]')) {
  tab.addEventListener("click", () => chooseTab(tab));
  tab.addEventListener("keydown", (e) => {
    const tabs = tabsOf(tab.parentElement);
    const i = tabs.indexOf(tab);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    chooseTab(tabs[(next + tabs.length) % tabs.length], true);
  });
}

// Earlier links named only the tab: #shex, #shacl, #pgschema, #rdf.
const OLD_FRAGMENTS = { shex: "validate/shex", shacl: "validate/shacl", pgschema: "validate/pgschema", rdf: "data/rdf" };

// The URL fragment selects the tabs, on load and when it changes.
function selectTabFromHash() {
  const fragment = location.hash.slice(1);
  const [section, subtab] = (OLD_FRAGMENTS[fragment] ?? fragment).split("/");
  const sectionTab = sectionTabs.find((t) => tabName(t) === section);
  if (!sectionTab) return;
  const sub = subtab && $(`tab-${subtab}`);
  if (sub && $(`panel-${section}`).contains(sub)) selectTab(sub);
  selectTab(sectionTab);
}
// ---------------------------------------------------------------------------
// Permalinks
//
// After each operation, the query of the URL gets the inputs and options of
// the visible tab (see permalink.js). The Permalink button copies the URL.
// When the page opens, they are put back in their tab.

// The inputs of a long permalink are compressed (permalink.js)
const params = (() => {
  const given = new URLSearchParams(location.search);
  try {
    return unpackParams(given);
  } catch (e) {
    console.warn("The inputs of the permalink can't be read (is the link complete?):", e);
    given.delete(PACKED_PARAM);
    return given;
  }
})();

// A result format of SPARQL that is only there after a query is run
let pendingSparqlFormat;

function currentPanel() {
  const section = sectionTabs.find((t) => t.getAttribute("aria-selected") === "true");
  const tab = tabName(selectedSubtab(section));
  return { section: tabName(section), panel: panelOf(tab), tab };
}

// The value of an input in permalinks: checkboxes are true or false
const inputValue = (id) => ($(id).type === "checkbox" ? String($(id).checked) : $(id).value);

function permalinkURL() {
  const { section, panel, tab } = currentPanel();
  const url = new URL(location.href);
  const ids = PANELS[panel].params;
  // The inputs given by URLs: their URLs (schema-url=…), not their text
  const pairs = stateParams(panel, inputValue, url.searchParams).map(([name, value]) => (isUrlSource(ids[name]) ? [`${name}-url`, urlOf(ids[name])] : [name, value]));
  // The RDF data added to the tab: data-2, data-2-format…
  if (DATA_TABS.includes(panel)) {
    extraData(panel).forEach(({ text, format, extraction }, i) => {
      pairs.push([`data-${i + 2}`, text], [`data-${i + 2}-format`, format]);
      if (isHtml(format)) pairs.push([`data-${i + 2}-extraction`, extraction]);
    });
  }
  url.search = permalinkQuery(pairs);
  url.hash = `${section}/${tab}`;
  return url.href;
}

function updatePermalink() {
  history.replaceState(null, "", permalinkURL());
}

// The old values of the selects in permalinks, and their values now
const VALUE_ALIASES = {
  // rudof 0.3.28 calls cautious and brave lfp and gfp
  "shacl-recursion": { cautious: "lfp", brave: "gfp" },
  // Since rudof 0.3.53, the UML diagram via CoShaMo is the only UML diagram
  "convert-to": { "coshamo-uml": "uml" },
  "shex-schema-result-format": { "coshamo-uml": "plantuml" },
  "shacl-schema-result-format": { "coshamo-uml": "plantuml" },
};

function restoreInputs() {
  if (!hasState(params)) return;
  const fragment = location.hash.slice(1);
  let panel = panelOf((OLD_FRAGMENTS[fragment] ?? fragment).split("/")[1] ?? "");
  if (!PANELS[panel]) {
    // A URL without a tab: the tab of its parameters
    panel = panelOfParams(params);
    history.replaceState(null, "", `#${PANELS[panel].section}/${panel}`);
  }
  for (let [id, value] of inputsOfParams(panel, params)) {
    const input = $(id);
    if (input instanceof HTMLSelectElement) {
      // Values that have other names now
      value = VALUE_ALIASES[id]?.[value] ?? value;
      if (![...input.options].some((o) => o.value === value)) {
        if (id === "sparql-result-format") pendingSparqlFormat = value;
        continue;
      }
      input.value = value;
      // The editor highlights the text in its format
      input.dispatchEvent(new Event("change"));
    } else if (input.type === "checkbox") {
      input.checked = value === "true";
      input.dispatchEvent(new Event("change"));
    } else {
      input.value = value;
    }
  }
  // The inputs given by URLs
  for (const [name, id] of Object.entries(PANELS[panel].params)) {
    if (URL_INPUTS.includes(id) && params.has(`${name}-url`)) setSource(document, id, "url", { url: params.get(`${name}-url`) });
  }
  // The RDF data added to the tab, in their order
  if (DATA_TABS.includes(panel)) {
    clearExtraData(panel);
    const numbers = [...params.keys()].map((name) => name.match(/^data-(\d+)$/)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
    for (const n of numbers) {
      const [format, extraction] = [params.get(`data-${n}-format`) ?? undefined, params.get(`data-${n}-extraction`) ?? undefined];
      addData(document, panel, { text: params.get(`data-${n}`), format, extraction, onChange: updatePermalink });
    }
  }
}

// ---------------------------------------------------------------------------
// Schema: a schema of any language, converted to other formats and languages
// (schema-convert.js). The menus have the conversions rudof cannot do yet,
// which cannot be chosen.

const NOT_YET = ` ${t("demo.not-yet")}`;

// The example of each language: the schemas of the Validate tabs
// The suggested example of each language of the Schema tab (examples.js)
const SCHEMA_EXAMPLES = {
  shex: "shex/person.shex",
  shacl: "shacl/person.ttl",
  dctap: "dctap/person.csv",
  pgschema: "pgschema/person.pgs",
  coshamo: "coshamo/person.yaml",
  uml: "uml/person.puml",
  "rdf-config": "rdf-config/person.yaml",
};

const option = (value, text, enabled = true) => {
  const o = new Option(enabled ? text : text + NOT_YET, value);
  o.disabled = !enabled;
  return o;
};

// Options of a select, keeping its value when it is still one of them
function setOptions(select, options, preferred) {
  const value = select.value;
  select.replaceChildren(...options);
  const enabled = (v) => options.some((o) => o.value === v && !o.disabled);
  select.value = [value, preferred].find(enabled) ?? options.find((o) => !o.disabled)?.value ?? "";
  select.dispatchEvent(new Event("change"));
}

function convertSource() {
  const language = $("convert-language").value;
  const text = $("convert-schema").value;
  const config = rudofConfig(
    language === "dctap" ? dctapConfig($("convert-prefixes").value, { picklistSeparator: $("convert-picklist").value }) : BASE_CONFIG,
  );
  return { language, format: $("convert-format").value, text, config };
}

// The shape map of the conversion from ShEx to SHACL: it gives the targets of
// the shapes
function convertsTargets() {
  return $("convert-language").value === "shex" && $("convert-to").value === "shacl";
}

function showConvertShapemap() {
  $("convert-shapemap-options").hidden = !convertsTargets();
}

function updateTargetFormats() {
  const from = $("convert-language").value;
  const to = $("convert-to").value;
  const options = TARGETS[to].formats.map(([value, text, available]) => option(value, text, available && canConvert(from, to, value)));
  setOptions($("convert-result-format"), options, DEFAULT_TARGET[from][0] === to ? DEFAULT_TARGET[from][1] : undefined);
}

function updateTargets() {
  const from = $("convert-language").value;
  const options = Object.entries(TARGETS).map(([value, { label }]) => option(value, label, canConvert(from, value)));
  setOptions($("convert-to"), options, DEFAULT_TARGET[from][0]);
}

// Sets a new language of the schema: its formats, its example and its
// conversions. The example replaces the schema only when the schema is the
// example of the previous language.
function changeConvertLanguage() {
  const language = $("convert-language").value;
  setOptions(
    $("convert-format"),
    LANGUAGES[language].formats.map(([value, text]) => option(value, text)),
    exampleOf(SCHEMA_EXAMPLES[language])?.format,
  );
  changeSuggestion("convert-schema", SCHEMA_EXAMPLES[language]);
  $("convert-dctap-options").hidden = language !== "dctap";
  $("convert-view").hidden = language !== "dctap";
  if (language !== "dctap") convertTable.setView("csv");
  updateTargets();
  showConvertShapemap();
}

$("convert-language").addEventListener("change", changeConvertLanguage);
$("convert-to").addEventListener("change", () => {
  updateTargetFormats();
  showConvertShapemap();
  reformat("convert");
});

function readConvertSource() {
  const start = performance.now();
  const source = convertSource();
  const result = () => ({ kind: "ok", millis: performance.now() - start, verdict: convertVerdict(), source });
  // A ShEx schema with imports: rudof gets them first, in a new session
  if (source.language === "shex" && hasShexImports(source.text, source.format)) {
    source.base = importBase("convert", source.text);
    const fresh = freshSession();
    return waiting(
      Promise.resolve(readAnySchema(fresh, source)).then(() => ({ ...result(), session: fresh })),
      READING_IMPORTS,
    );
  }
  readAnySchema(session("convert"), source);
  return result();
}

function convertVerdict() {
  const source = { language: $("convert-language").value, format: $("convert-format").value };
  return `${sourceLabel(source)} → ${targetLabel({ to: $("convert-to").value, format: $("convert-result-format").value })}`;
}

function serializeConversion() {
  last.convert.verdict = convertVerdict();
  const target = { to: $("convert-to").value, format: $("convert-result-format").value };
  const shapemap = convertsTargets() ? $("convert-shapemap").value : undefined;
  // The result is kept for Use as input: a diagram shows its drawing, and
  // its PlantUML is the schema (rudof 0.3.53 reads its UML diagrams)
  last.convert.output = convertSchema(session("convert"), session("convert-shex"), last.convert.source, target, { shapemap });
  return last.convert.output;
}

// The result, read back as the schema: when it is a schema in a format of its language
function convertedAsSource() {
  return asSource({ to: $("convert-to").value, format: $("convert-result-format").value });
}

function updateConvertSchemaButtons() {
  const converted = Boolean(last.convert) && !crashed && $("convert-result").dataset.kind === "ok";
  $("convert-copy").disabled = !converted;
  $("convert-use-as-input").disabled = !converted || !convertedAsSource();
}

$("convert-copy").addEventListener("click", async (e) => {
  const button = e.currentTarget;
  try {
    await navigator.clipboard.writeText($("convert-output").textContent);
    button.textContent = t("demo.copied");
  } catch {
    button.textContent = t("demo.copy-failed");
  }
  setTimeout(() => (button.textContent = t("common.copy")), 1500);
});

$("convert-use-as-input").addEventListener("click", () => {
  const source = convertedAsSource();
  if (!source) return;
  const output = last.convert?.output;
  const text = isDiagram(output) ? output.plantuml : $("convert-output").textContent;
  $("convert-language").value = source.language;
  changeConvertLanguage();
  $("convert-format").value = source.format;
  $("convert-format").dispatchEvent(new Event("change"));
  setInputText("convert-schema", text);
  $("convert-schema").focus();
});

setupLayout();
// The DCTAP profile, as CSV or as a table
setupTableView({
  textarea: $("dctap-schema"),
  container: $("dctap-table"),
  toggle: document.querySelectorAll("#dctap-view button"),
  cellClass: columnClass,
});
// The schema of the Schema tab, when it is a DCTAP profile
const convertTable = setupTableView({
  textarea: $("convert-schema"),
  container: $("convert-table"),
  toggle: document.querySelectorAll("#convert-view button"),
  cellClass: columnClass,
});
// The formats and targets of the schema of the Schema tab
changeConvertLanguage();
refreshKnownEndpoints();
setupExtraData(document, { onChange: updatePermalink });
setupInputSources(document, URL_INPUTS, { prefixesOf: urlPrefixes, onChange: updatePermalink });
setupVisualInputs();
setupDiagramEngines();
// The menus of the Compare tab, which the inputs of a permalink choose in
setupDctapEngine();
setupCompare();
setupGenerate();
setupInfer();
// The suggested examples of the inputs: Tab writes them, and the Load
// examples menus (examples-menu.js) write any example of their kind
setSuggestionHandler((textarea, path, { focus }) => loadExample(textarea.id, path, focus ? {} : { focus: false }));
setupExamplesMenus(document, { load: loadExample, onPrefill: fillEmptyInputs });
setupShaclInferred();
restoreInputs();
// The examples of Generate, and the first one, unless a permalink gave the
// schema
setupGenerateExamples();
showEndpointUse();
showShaclOptions();
showShapesFromData();
showTargetsUsed();
selectTabFromHash();
window.addEventListener("hashchange", selectTabFromHash);

$("permalink").addEventListener("click", async (e) => {
  const button = e.currentTarget;
  updatePermalink();
  try {
    await navigator.clipboard.writeText(location.href);
    button.textContent = t("demo.copied");
  } catch {
    // The link is in the address bar anyway
    button.textContent = t("demo.copy-failed");
  }
  setTimeout(() => (button.textContent = t("page.permalink")), 1500);
});

// The page reloads in another language (i18n.js) with the inputs of the tab
// in its URL, as a permalink
onLocaleReload(() => history.replaceState(null, "", permalinkURL()));

// ---------------------------------------------------------------------------
// Results

// `output` is text, an element (a table built from a report), or a diagram
// (diagram-engine.js), which is drawn with the engine chosen.
function showResult(prefix, { verdict, kind, output, millis, readTriples }) {
  const box = $(`${prefix}-result`);
  box.hidden = false;
  showReadTriples(prefix, readTriples);
  box.dataset.kind = kind;
  box.querySelector(".verdict").textContent = verdict;
  box.querySelector(".timing").textContent = millis === undefined ? "" : `${millis.toFixed(0)} ms`;
  const pre = box.querySelector(".output");
  const table = box.querySelector(".table-output");
  const diagram = box.querySelector(".diagram");
  const isElement = output instanceof Element;
  const drawn = isDiagram(output);
  if (table) {
    table.hidden = !isElement;
    table.replaceChildren(...(isElement ? [output] : []));
  }
  if (diagram) diagram.hidden = !drawn;
  if (drawn) {
    pre.hidden = !diagram.classList.contains("show-source");
    drawDiagram(box, output);
    return;
  }
  forgetDiagram(box); // a diagram still being drawn is not shown
  pre.hidden = isElement;
  if (!isElement) pre.textContent = plain(output);
  showCsvView(box, prefix, kind !== "error" && kind !== "running" && !isElement);
}

// The subgraphs that a validation read (see readTriplesOn), below its result.
// They are hidden while the validation runs, after an error and without the
// option. rudof 0.3.42 and later divide the visited triples into two
// subgraphs. The valid subgraph has the triples that the conformant node/shape
// pairs matched. The invalid subgraph has the other visited triples. The two
// buttons of the switch select the subgraph to show. rudof gives the subgraphs
// in Turtle. A separate session converts them to the other formats, without a
// new validation.
const subgraphShown = { shex: "valid", shacl: "valid" };

// The subgraph shown of the triples read: { text, size }
function shownSubgraph(prefix, triples) {
  return triples[subgraphShown[prefix]];
}

function showReadTriples(prefix, triples) {
  const block = $(`${prefix}-result`).querySelector(".read-triples");
  if (!block) return;
  block.hidden = !triples;
  if (!triples) return;
  block.querySelector(":scope > summary").textContent =
    t("demo.subgraph-read", { distinct: count(triples.distinct, "distinct-triple"), read: count(triples.read, "triple"), valid: triples.valid.size, invalid: triples.invalid.size });
  for (const button of $(`${prefix}-subgraph-switch`).querySelectorAll("button")) {
    const which = button.dataset.subgraph;
    button.setAttribute("aria-pressed", String(which === subgraphShown[prefix]));
    button.textContent = t(`demo.visited-${which}`, { count: triples[which].size });
  }
  const shown = shownSubgraph(prefix, triples);
  block.querySelector(`#${prefix}-read-triples-output`).textContent = shown.size
    ? subgraphIn(prefix, shown.text, $(`${prefix}-read-triples-format`).value)
    : t(`demo.no-visited-${subgraphShown[prefix]}`);
  if (block.classList.contains("visual")) setSubgraphVisual(prefix, true, triples);
}

// The subgraph in another format (PlantUML too), in a session of its own
function convertSubgraph(prefix, turtle, format) {
  const rudof = session(`${prefix}-read-triples`);
  rudof.resetAll();
  rudof.readData(turtle, "turtle");
  return rudof.serializeData(format);
}

function subgraphIn(prefix, turtle, format) {
  if (format === "turtle") return turtle;
  try {
    return convertSubgraph(prefix, turtle, format);
  } catch (e) {
    return t("demo.subgraph-format", { format, error: e.message ?? e });
  }
}

// Shows a message in the place of a diagram: while PlantUML draws it, or an
// error
function diagramNote(image, text, className = "diagram-status") {
  image.replaceChildren(el("p", { className, textContent: text }));
}

// Visualize: the subgraph as a diagram, drawn with the engine chosen, which
// replaces the viewer, as for the inputs of RDF data (setVisual). Text shows
// the viewer again. If the diagram of the same subgraph is already there, the
// page does not draw it again.
async function setSubgraphVisual(prefix, visual, triples = last[prefix]?.readTriples) {
  const block = $(`${prefix}-result`).querySelector(".read-triples");
  const box = $(`${prefix}-read-triples-visual`);
  const button = $(`${prefix}-read-triples-visualize`);
  block.classList.toggle("visual", visual);
  box.hidden = !visual;
  button.textContent = visual ? t("demo.text") : t("validate.visualize");
  button.title = visual ? t("demo.subgraph-as-text") : t("validate.show-the-subgraph-as-a-diagram");
  button.setAttribute("aria-pressed", String(visual));
  if (!visual || !triples) {
    forgetDiagram(box); // a diagram still being drawn is not shown
    return;
  }
  const image = box.querySelector(".diagram-image");
  const sourcePre = box.querySelector(".visual-source");
  try {
    // With the prefixes of the tab (rudof writes the subgraph without them),
    // so that the diagram has prefixed names, as that of the RDF data
    const declarations = [...new Map(tabPrefixes(prefix))].map(([alias, iri]) => `PREFIX ${alias}: <${iri}>\n`).join("");
    const rudof = session(`${prefix}-read-triples`);
    rudof.resetAll();
    rudof.readData(declarations + shownSubgraph(prefix, triples).text, "turtle");
    const diagram = dataDiagram(rudof);
    if (sameDiagram(shownDiagrams.get(box), diagram) && image.querySelector("img, iframe")) return;
    await drawDiagram(box, diagram);
  } catch (e) {
    sourcePre.textContent = "";
    diagramNote(image, t("demo.cannot-visualize", { error: e.message ?? e }), "diagram-status error");
  }
}

for (const prefix of ["shex", "shacl"]) {
  $(`${prefix}-read-triples-format`).addEventListener("change", () => showReadTriples(prefix, last[prefix]?.readTriples));
  for (const button of $(`${prefix}-subgraph-switch`).querySelectorAll("button")) {
    button.addEventListener("click", () => {
      subgraphShown[prefix] = button.dataset.subgraph;
      showReadTriples(prefix, last[prefix]?.readTriples);
    });
  }
  const visualize = $(`${prefix}-read-triples-visualize`);
  visualize.addEventListener("click", () => setSubgraphVisual(prefix, visualize.getAttribute("aria-pressed") !== "true"));
  toggleVisualSource($(`${prefix}-read-triples-visual`));
}

// CSV results, as text (in the viewer of the result) or as a table. The switch
// of the result sets the view for all the results, and the browser keeps it.
const CSV_VIEW_KEY = "rudof-demo-view-results";
let csvView = stored(CSV_VIEW_KEY) === "table" ? "table" : "csv";

function csvTable(text, prefixes = []) {
  const [header = [], ...rows] = parseCsv(text);
  return makeTableTools(el(
    "table",
    { className: "report csv-result" },
    el("thead", {}, el("tr", {}, ...header.map((h) => el("th", {}, h)))),
    el("tbody", {}, ...rows.map((row) => el("tr", {}, ...row.map((cell) => el("td", {}, iriCode(document, cell, prefixes)))))),
  ));
}

// text: whether the result is text, which may be CSV (not an error or a table)
function showCsvView(box, prefix, text = box.dataset.csvText === "true") {
  const toggle = box.querySelector(".csv-switch");
  if (!toggle) return;
  box.dataset.csvText = String(text);
  const isCsv = text && $(`${prefix}-result-format`)?.value === "csv";
  const asTable = isCsv && csvView === "table";
  toggle.hidden = !isCsv;
  for (const button of toggle.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.view === csvView));
  box.classList.toggle("csv-as-table", asTable);
  const table = box.querySelector(".csv-output");
  table.hidden = !asTable;
  table.replaceChildren(...(asTable ? [csvTable(box.querySelector(".output").textContent, tabPrefixes(box.id.replace(/-result$/, "")))] : []));
}

for (const button of document.querySelectorAll(".csv-switch button")) {
  button.addEventListener("click", () => {
    csvView = button.dataset.view;
    store(CSV_VIEW_KEY, csvView);
    for (const box of document.querySelectorAll(".result:has(.csv-switch)")) showCsvView(box, box.id.replace(/-result$/, ""));
  });
}

// Diagrams

let plantuml;

function loadPlantuml() {
  plantuml ??= (async () => {
    // Graphviz (Viz.js), which PlantUML uses for layout, is a classic script.
    await new Promise((resolve, reject) => {
      const script = el("script", { src: `${PLANTUML_BASE}viz-global.js` });
      script.onload = resolve;
      script.onerror = () => reject(new Error(t("demo.no-graphviz")));
      document.head.append(script);
    });
    return import(/* @vite-ignore */ `${PLANTUML_BASE}plantuml.js`);
  })();
  plantuml.catch(() => (plantuml = undefined)); // try again next time
  return plantuml;
}

// PlantUML draws one diagram at a time: two at once, and one never ends
let plantumlQueue = Promise.resolve();

function plantumlSvg(source) {
  const svg = plantumlQueue.then(async () => {
    const { renderToString } = await loadPlantuml();
    return new Promise((resolve, reject) =>
      renderToString(source.split(/\r\n|\r|\n/), resolve, (message) => reject(new Error(message))),
    );
  });
  plantumlQueue = svg.catch(() => {});
  return svg;
}

// The diagram being drawn in each result box, so that only the last one is shown.
const diagrams = new WeakMap();

// Inputs as diagrams: Visualize, next to the RDF data, the schemas (ShEx,
// SHACL, PG-Schema) and the property graphs, shows a diagram of the input
// instead of its editor. rudof writes the input (serializeData,
// serializeCurrentShex, serializeShacl, serializePgschema), and the engine
// chosen draws it.
// Edit shows the editor again. The diagram of the RDF data of a tab also shows
// the RDF data added to the tab. The diagrams of the other RDF inputs
// (Compare, the target declarations of SHACL) show only that input. An input
// given by a URL is read first.
function setupVisualInputs() {
  for (const [id, kind] of Object.entries(VISUAL_INPUTS)) {
    const textarea = $(id);
    // The field of the input (inputs.js): a .field, or a .sub-field in one
    const field = textarea.parentElement;
    const head = field.querySelector(":scope > .field-head");
    const button = el("button", {
      type: "button",
      className: "secondary small visualize",
      id: `${id}-visualize`,
      textContent: t("validate.visualize"),
      title: VISUAL_TITLES[kind],
    });
    button.addEventListener("click", () => setVisual(id, !field.classList.contains("visual")));
    head.insertBefore(button, head.querySelector("select") ?? null);
    const box = document.createElement("div");
    box.className = "input-visual";
    box.id = `${id}-visual`;
    box.hidden = true;
    box.innerHTML = `<div class="diagram-tools"><button type="button" class="link" data-action="source">${t("common.show-plantuml-source")}</button><details class="menu diagram-download" data-name="${id}"><summary>${t("common.download")}</summary></details></div><pre class="visual-source" hidden></pre><div class="diagram-image"></div>`;
    toggleVisualSource(box);
    head.after(box);
    // Text or URL: the input, to edit
    $(`${id}-source`)?.addEventListener("click", () => setVisual(id, false));
  }
}

// Shows an input as a diagram, or its editor
async function setVisual(id, visual) {
  const field = $(id).parentElement;
  const box = $(`${id}-visual`);
  const button = $(`${id}-visualize`);
  if (!box) return;
  field.classList.toggle("visual", visual);
  box.hidden = !visual;
  button.textContent = visual ? t("demo.edit") : t("validate.visualize");
  button.title = visual ? t("demo.edit-title") : VISUAL_TITLES[VISUAL_INPUTS[id]];
  button.setAttribute("aria-pressed", String(visual));
  if (!visual) {
    forgetDiagram(box); // a diagram still being drawn is not shown
    return;
  }
  const image = box.querySelector(".diagram-image");
  const note = (text, className) => diagramNote(image, text, className);
  const token = {};
  diagrams.set(box, token);
  shownDiagrams.delete(box);
  box.querySelector(".visual-source").textContent = "";
  try {
    note(t("demo.reading-input"));
    if (isUrlSource(id)) await readUrlInput(document, id);
    const rudof = session(`${id}-visual`);
    rudof.resetAll();
    let diagram;
    const kind = VISUAL_INPUTS[id];
    if (kind === "pg") {
      rudof.readData($(id).value, "pg");
      diagram = pgDiagram(rudof);
    } else if (kind === "pgschema") {
      rudof.readPgschema($(id).value);
      diagram = pgschemaDiagram(rudof);
    } else if (kind === "shacl") {
      // The shapes graph of the SHACL tab, as the validation reads it: with
      // the target declarations, or the shapes of the RDF data
      if (id === "shacl-shapes") {
        if (shapesOfData()) readTabData(rudof, "shacl");
        readShaclShapes(rudof);
      } else {
        rudof.readShacl($(id).value, $(`${id}-format`).value);
      }
      diagram = shaclDiagram(rudof);
    } else if (kind === "rdf") {
      const tab = id.match(/^(\w+)-data$/)?.[1];
      if (DATA_TABS.includes(tab)) readTabData(rudof, tab);
      else rudof.readData(...dataInput(id));
      diagram = dataDiagram(rudof);
    } else {
      const schema = $(id).value;
      // The relative imports of a schema given by a URL are relative to it
      const base = id === "shex-schema" ? importBase("shex", schema) : hasRelativeImports(schema) && isUrlSource(id) ? resolvedUrlOf(id) : undefined;
      await readShexSchema(rudof, schema, $(`${id}-format`).value, base);
      diagram = shexDiagram(rudof);
    }
    if (diagrams.get(box) !== token) return;
    await drawDiagram(box, diagram);
  } catch (e) {
    if (diagrams.get(box) === token) note(t("demo.cannot-visualize", { error: e.message ?? e }), "diagram-status error");
  }
}

// A box does not show its diagram any more: a diagram still being drawn is
// not shown, and another engine does not draw it again
function forgetDiagram(box) {
  diagrams.set(box, null);
  shownDiagrams.delete(box);
}

// The element that shows the source of a diagram: the <pre> of the result,
// or the source of a diagram of an input or of a subgraph
function sourceOf(box) {
  return box.classList.contains("result") ? box.querySelector(":scope > .output") : box.querySelector(".visual-source");
}

function sourceShown(button) {
  const diagram = button.closest(".diagram");
  return diagram ? diagram.classList.contains("show-source") : !button.closest(".input-visual").querySelector(".visual-source").hidden;
}

// The text of the buttons that show the source: PlantUML or HTML
function labelSourceButtons() {
  const language = isInteractive(diagramEngine) ? "HTML" : "PlantUML";
  for (const button of document.querySelectorAll('.diagram-tools [data-action="source"]')) {
    button.textContent = t(sourceShown(button) ? "demo.hide-source" : "demo.show-source", { language });
  }
}

// Show source of a diagram of an input or of a subgraph
function toggleVisualSource(box) {
  box.querySelector('[data-action="source"]').addEventListener("click", () => {
    const pre = box.querySelector(".visual-source");
    pre.hidden = !pre.hidden;
    labelSourceButtons();
  });
}

// Draws a diagram in a box with the engine chosen. PlantUML draws an image.
// The other engines draw in the page that rudof writes, in a frame that can
// run its scripts and open links, and has no access to this page.
async function drawDiagram(box, diagram) {
  const engine = diagramEngine;
  const image = box.querySelector(".diagram-image");
  const token = {};
  diagrams.set(box, token);
  shownDiagrams.set(box, diagram);
  const source = diagramSource(diagram, engine);
  sourceOf(box).textContent = source;
  labelSourceButtons();
  // The file of the diagram: the HTML page, or the SVG image of PlantUML
  const file = diagramFile(box.dataset.diagramName, engine);
  if (box.dataset.file) URL.revokeObjectURL(box.dataset.file);
  delete box.dataset.file;
  const offer = (content) => {
    box.dataset.file = URL.createObjectURL(new Blob([content], { type: file.type }));
    return box.dataset.file;
  };
  showDownloadFormats(box, engine);
  if (isInteractive(engine)) {
    // The page of rudof, with the scripts that send its drawing (Download SVG
    // and PNG)
    // Without the help line of the page ("Drag the boxes…"): the file of
    // Download HTML keeps it
    const frame = el("iframe", { className: "diagram-page", title: t("demo.diagram-of", { engine: engineLabel(engine) }), srcdoc: withExport(withoutHelp(source)) });
    frame.setAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
    image.replaceChildren(frame);
    fitOnResize(frame);
    offer(source);
    return;
  }
  const note = (text, className) => diagramNote(image, text, className);
  note(plantuml ? t("demo.drawing") : t("demo.loading-plantuml"));
  try {
    const svg = await plantumlSvg(source);
    if (diagrams.get(box) !== token) return;
    // As an image, so that nothing in the SVG runs in the page
    image.replaceChildren(Object.assign(new Image(), { src: offer(svg), alt: t("common.diagram") }));
  } catch (e) {
    if (diagrams.get(box) === token) note(t("demo.cannot-draw", { error: e.message ?? e }), "diagram-status error");
  }
}

// The interactive pages fit the drawing to their size when they load. When
// the size of a frame changes much (Full screen, or back), the page loads
// again, and fits the drawing to the new size.
const frameSizes = new WeakMap();
const frameResizes = new ResizeObserver((entries) => {
  for (const { target: frame, contentRect } of entries) {
    const size = { width: contentRect.width, height: contentRect.height };
    const loaded = frameSizes.get(frame);
    frameSizes.set(frame, loaded ?? size);
    if (!loaded || !size.width || !size.height) continue;
    const changed = (a, b) => Math.abs(a - b) > 0.2 * Math.max(a, b);
    if (!changed(loaded.width, size.width) && !changed(loaded.height, size.height)) continue;
    clearTimeout(frame.refit);
    frame.refit = setTimeout(() => {
      frameSizes.set(frame, { width: frame.clientWidth, height: frame.clientHeight });
      frame.srcdoc = frame.srcdoc;
    }, 150);
  }
});

function fitOnResize(frame) {
  frameResizes.observe(frame);
}

// The formats of the menu Download for the engine of a diagram
// (diagram-export.js): HTML (the page of rudof), SVG and PNG
function showDownloadFormats(box, engine) {
  const formats = exportFormats(engine);
  const tools = box.querySelector(".diagram-tools");
  for (const button of tools.querySelectorAll(".diagram-download button[data-format]")) button.hidden = !formats.includes(button.dataset.format);
  const error = tools.querySelector(".diagram-export-error");
  error.hidden = true;
  error.textContent = "";
}

// Saves a file of the browser (a Blob) with a name
function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  el("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Download in a format: the HTML page of rudof, or the image of the diagram
// that the box shows, as it is now. The file of the box (box.dataset.file) is
// the HTML page or the SVG image of PlantUML.
async function downloadDiagram(box, format, button) {
  const engine = diagramEngine;
  const error = box.querySelector(".diagram-export-error");
  error.hidden = true;
  button.disabled = true;
  try {
    let blob;
    if (format === "html" || (format === "svg" && !isInteractive(engine))) {
      if (!box.dataset.file) throw new Error(t("demo.still-drawing"));
      blob = await (await fetch(box.dataset.file)).blob();
      const file = diagramFile(box.dataset.diagramName, engine);
      saveFile(new Blob([blob], { type: file.type }), file.name);
      return;
    }
    if (isInteractive(engine)) {
      const frame = box.querySelector(".diagram-image iframe.diagram-page");
      if (!frame) throw new Error(t("diagram.not-shown"));
      const drawing = await requestExport(frame, format);
      if (drawing.png) blob = await dataUrlBlob(drawing.png);
      else blob = format === "png" ? await svgToPng(drawing.svg) : new Blob([drawing.svg], { type: "image/svg+xml" });
    } else {
      // The SVG image that PlantUML drew
      if (!box.dataset.file) throw new Error(t("demo.still-drawing"));
      blob = await svgToPng(await (await fetch(box.dataset.file)).text());
    }
    saveFile(blob, exportName(box.dataset.diagramName, engine, format));
  } catch (e) {
    error.textContent = t("demo.cannot-download", { format: format.toUpperCase(), error: e.message ?? e });
    error.hidden = false;
  } finally {
    button.disabled = false;
  }
}

// The menu Download of a diagram: a button for each format. The name of the
// files is in data-name (index.html). (It runs before the constants below
// this line exist.)
function setupDownloadMenu(box, menu) {
  box.dataset.diagramName = menu.dataset.name ?? "diagram";
  menu.querySelector("summary").title = t("demo.download-title");
  const formats = [
    ["html", "HTML", t("demo.download-html")],
    ["svg", "SVG", t("demo.download-svg")],
    ["png", "PNG", t("demo.download-png")],
  ];
  const buttons = formats.map(([format, label, title]) => {
    const button = el("button", { type: "button", textContent: label, title, hidden: !exportFormats(diagramEngine).includes(format) });
    button.dataset.format = format;
    button.addEventListener("click", () => {
      menu.open = false;
      downloadDiagram(box, format, button);
    });
    return button;
  });
  menu.append(el("div", { className: "menu-panel" }, ...buttons));
}

// Only one menu Download is open. A click outside it or Escape closes it.
document.addEventListener("click", (e) => {
  for (const menu of document.querySelectorAll("details.diagram-download[open]")) if (!menu.contains(e.target)) menu.open = false;
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  for (const menu of document.querySelectorAll("details.diagram-download[open]")) {
    menu.open = false;
    menu.querySelector("summary").focus();
    // Not Full screen too (layout.js)
    e.preventDefault();
  }
}, true);

// Draws the diagrams shown again with another engine
function setDiagramEngine(engine) {
  diagramEngine = engine;
  storeEngine(storageOrNone(), engine);
  for (const select of document.querySelectorAll("select.diagram-engine")) select.value = engine;
  showLayoutMenus();
  for (const [box, diagram] of shownDiagrams) drawDiagram(box, diagram);
  labelSourceButtons();
}

// The menus Layout of the diagrams: the setting viz.layout. Only D3,
// Cytoscape and JointJS read it, thus PlantUML has no menu.
function showLayoutMenus() {
  const layout = pageSetting(settings, "viz.layout");
  for (const select of document.querySelectorAll("select.diagram-layout")) {
    select.value = layout;
    select.closest(".diagram-layout-label").hidden = !isInteractive(diagramEngine);
  }
}

// A layout of the menu: the settings keep it, as the dialog does, and the
// diagrams shown are drawn again
function setDiagramLayout(layout) {
  settings = withSetting(settings, "viz.layout", layout);
  settingsStamp += 1;
  saveSettings(storageOrNone(), settings);
  settingsDialog?.showBadge();
  showLayoutMenus();
  for (const box of [...shownDiagrams.keys()]) redrawDiagram(box);
}

// Two diagrams are the same when they have the same sources, for all the
// engines
function sameDiagram(a, b) {
  return Boolean(a && b) && JSON.stringify(a) === JSON.stringify(b);
}

// Draws a diagram shown again, from its input or its result: rudof writes it
// again, with the settings of [viz] (the options of the diagrams)
function redrawDiagram(box) {
  const id = box.id;
  const prefix = id.replace(/-result$/, "");
  if (box.classList.contains("result") && validators[prefix]) return reformat(prefix);
  const subgraph = id.match(/^(\w+)-read-triples-visual$/)?.[1];
  if (subgraph) return setSubgraphVisual(subgraph, true);
  const input = id.replace(/-visual$/, "");
  if (input in VISUAL_INPUTS) return setVisual(input, true);
}

// The menu "Draw with" in the tools of each diagram, and Options, which opens
// the settings of the diagrams ([viz]: layout, edges, direction…)
function setupDiagramEngines() {
  for (const tools of document.querySelectorAll(".diagram-tools")) {
    const select = el("select", { className: "diagram-engine" }, ...ENGINES.map(([value, text]) => new Option(text, value)));
    select.setAttribute("aria-label", t("demo.draw-with"));
    select.title = t("demo.draw-with-title");
    select.value = diagramEngine;
    select.addEventListener("change", () => setDiagramEngine(select.value));
    const options = el("button", {
      type: "button",
      className: "link diagram-options",
      textContent: t("common.options"),
      title: t("demo.diagram-options-title"),
    });
    const box = tools.closest(".input-visual, .result");
    // Only the settings that change this diagram
    options.addEventListener("click", () => settingsDialog?.open(null, { only: optionSections(shownDiagrams.get(box)?.kind, diagramEngine), title: t("demo.diagram-options") }));
    const layout = el("select", { className: "diagram-layout" }, ...settingOptions("viz.layout").map(([value, text]) => new Option(text, value)));
    layout.title = t("demo.layout-title");
    layout.addEventListener("change", () => setDiagramLayout(layout.value));
    tools.prepend(
      el("label", { className: "diagram-engine-label" }, `${t("demo.draw-with")} `, select),
      el("label", { className: "diagram-layout-label" }, `${t("settings.layout")} `, layout),
      options,
    );
    setupDownloadMenu(box, tools.querySelector("details.diagram-download"));
    tools.append(el("span", { className: "diagram-export-error error", role: "alert", hidden: true }));
  }
  showLayoutMenus();
  labelSourceButtons();
}

for (const diagram of document.querySelectorAll(".diagram")) {
  diagram.querySelector('[data-action="source"]').addEventListener("click", () => {
    const shown = diagram.classList.toggle("show-source");
    diagram.closest(".result").querySelector(".output").hidden = !shown;
    labelSourceButtons();
  });
}

let crashed = false;

// A stack overflow: "Maximum call stack size exceeded" (Chrome, Safari),
// "too much recursion" (Firefox)
const isStackOverflow = (e) => (e instanceof RangeError && /call stack/i.test(e.message)) || e?.name === "InternalError";

function showError(prefix, e, hint = "") {
  // A panic in Rust aborts the WebAssembly module, and a stack overflow in
  // it leaves its objects in use: it cannot be used again. The page loads
  // rudof again.
  if (e instanceof WebAssembly.RuntimeError || isStackOverflow(e)) {
    crashed = true;
    const why = isStackOverflow(e) ? t("demo.stack", { error: e.message }) : t("demo.crashed", { error: e.message });
    showResult(prefix, {
      verdict: t("demo.internal-error"),
      kind: "error",
      output: `${why}\n${t("demo.report", { url: "https://github.com/rudof-project/rudof/issues" })}`,
    });
    restartRudof();
    return;
  }
  showResult(prefix, {
    verdict: e.name && e.name !== "Error" ? e.name : t("demo.error"),
    kind: "error",
    output: (e.message ?? String(e)) + hint,
  });
}

// What an error says when inputs of the tab are empty, but suggest an
// example (the inputs are empty when the page starts, see examples-menu.js)
function emptyInputsHint(panel) {
  const empty = [...(panel?.querySelectorAll("textarea[data-example]") ?? [])].filter(
    (textarea) => !textarea.value.trim() && !isUrlSource(textarea.id) && !textarea.parentElement.closest("[hidden]"),
  );
  if (!empty.length) return "";
  const names = empty.map((textarea) => textarea.dataset.label ?? document.querySelector(`label[for="${textarea.id}"]`)?.textContent.trim() ?? textarea.id);
  return `\n\n${t("demo.empty-inputs", { count: empty.length, inputs: names.join(", ") })}`;
}

// Tables are made for terminals: remove their colors (ANSI escape codes) and
// hyperlinks (OSC 8), which browsers would show as stray characters.
const TERMINAL_ESCAPES = /\x1b\]8;[^\x1b\x07]*(?:\x1b\\|\x07)|\x1b\[[0-9;]*[A-Za-z]/g;

function plain(text) {
  return text.replace(TERMINAL_ESCAPES, "");
}

function setStatus(kind, text) {
  const status = $("status");
  status.className = `status ${kind}`;
  status.textContent = text;
}

// ---------------------------------------------------------------------------
// Validation

let rudofModule;
// Whether the loaded rudof can use endpoints (see RUDOF_ENDPOINTS_MODULE), and
// why rudof with endpoints could not be loaded, if it was tried
let rudofEndpoints = false;
let endpointsError;
// Settled when rudof is loaded, or could not be (see Loading)
let markRudofLoaded;
const rudofLoaded = new Promise((resolve) => (markRudofLoaded = resolve));
const sessions = {};

// The settings of rudof (settings.js) apply to every session: the
// configuration of an operation (TOML) with the settings over it. Each
// session has the configuration of the settings it was last given (stamp).
let settingsStamp = 0;
const configStamps = new WeakMap();

// The configuration of rudof for an operation, with the settings
function rudofConfig(toml = BASE_CONFIG) {
  return rudofModule.RudofConfig.fromToml(configWithSettings(toml, settings));
}

// Gives a session the configuration of an operation, with the settings
function configure(rudof, toml) {
  rudof.updateConfig(rudofConfig(toml));
  configStamps.set(rudof, settingsStamp);
  return rudof;
}

// A session of the page, with the settings
function session(name) {
  sessions[name] ??= new rudofModule.Rudof();
  if (configStamps.get(sessions[name]) !== settingsStamp) configure(sessions[name]);
  return sessions[name];
}

// ---------------------------------------------------------------------------
// Endpoints
//
// The ShEx, SHACL, DCTAP and SPARQL tabs can run on the data of a SPARQL
// endpoint instead of the RDF data of the tab. rudof (built with endpoints)
// sends the queries, with useEndpoint and the ...Async methods. Without such a
// rudof, the SPARQL tab sends the query itself (endpoint.js), and the
// validations cannot run on endpoints.

// How the results name an endpoint: by its host, or by its name in rudof
function endpointName(endpoint) {
  try {
    return new URL(endpoint).host;
  } catch {
    return endpoint;
  }
}

// Why the validations cannot use endpoints
function noEndpoints() {
  if (!HAS_JSPI) {
    return t("demo.no-jspi");
  }
  if (endpointsError) return t("demo.endpoints-error", { error: endpointsError });
  return t("demo.no-endpoints");
}

// The data is not used when the tab runs on an endpoint.
function showEndpointUse() {
  for (const prefix of ENDPOINT_TABS) {
    const onEndpoint = Boolean(endpointOf(prefix));
    const unused = onEndpoint && !withData(prefix);
    $(`${prefix}-data`).closest(".field").classList.toggle("unused", unused);
    $(`${prefix}-data-unused`).hidden = !unused;
    // "With the RDF data" is for endpoints
    $(`${prefix}-endpoint-data`).closest("label").hidden = !onEndpoint;
    $(`${prefix}-endpoint-options`).hidden = !onEndpoint;
    showEndpointPrefixes(prefix);
  }
  showEndpointChoices();
}

// The prefixes that rudof declares for the endpoints it knows (see
// prefixes.js), read once, with the limits of their requests. Endpoints that
// rudof does not know have none.
function readEndpointPrefixes(url) {
  if (settingsEndpointPrefixes.has(url)) return Promise.resolve(settingsEndpointPrefixes.get(url));
  const name = endpointNames.get(url);
  if (!name) return Promise.resolve([]);
  if (!endpointPrefixReads.has(url)) {
    const read = fetch(endpointFileURL(RUDOF_VERSION, name))
          .then((response) => (response.ok ? response.text() : ""))
          .then((text) => {
            if (!text) return [];
            const { prefixes, description } = endpointToml(text);
            endpointLimits.set(url, limitsOf(description));
            return prefixes;
          })
          .catch((e) => {
            console.info(`The prefixes of ${name} could not be read: ${e.message ?? e}`);
            return [];
          });
    endpointPrefixReads.set(url, read.then((prefixes) => (endpointPrefixes.set(url, prefixes), prefixes)));
  }
  return endpointPrefixReads.get(url);
}

// Under the Endpoint field: the prefixes that the endpoint declares, as
// SPARQL declarations, to read or copy (the editors offer them too).
async function showEndpointPrefixes(prefix) {
  const box = $(`${prefix}-endpoint-prefixes`);
  const endpoint = endpointOf(prefix);
  const prefixes = endpoint ? await readEndpointPrefixes(endpoint) : [];
  if (endpointOf(prefix) !== endpoint) return; // changed meanwhile
  box.hidden = prefixes.length === 0;
  const name = knownEndpoints.find(([, url]) => url === endpoint)?.[0] ?? endpointName(endpoint);
  box.querySelector("summary").textContent = t("demo.prefixes-of", { name, count: prefixes.length });
  box.querySelector("pre").textContent = prefixes.map(([alias, iri]) => `PREFIX ${alias}: <${iri}>`).join("\n");
  // The URLs of the inputs of the tab, with the prefixes of the endpoint
  for (const id of urlInputsIn($(`panel-${prefix}`))) showResolved(document, id);
}

// The prefixes that the editors offer: those of the endpoint of their tab,
// then common ones (prefix-completion.js adds those of their text)
setPrefixSource((view) => {
  const tab = (view.dom.dataset.editorFor ?? "").split("-")[0];
  const endpoint = ENDPOINT_TABS.includes(tab) ? endpointOf(tab) : "";
  return [
    ...prefixesOfEndpoint(endpoint).map(([alias, iri]) => [alias, iri, "endpoint"]),
    ...COMMON_PREFIXES.map(([alias, iri]) => [alias, iri, "common"]),
  ];
});

// The menu of each Endpoint field. The items are: none (the data of the page),
// the endpoints that rudof knows, and other (you write its URL in the field).
// The field has the URL of the endpoint chosen, and is what the tab uses.
function fillEndpointChoices() {
  for (const prefix of ENDPOINT_TABS) {
    $(`${prefix}-endpoint-choice`).replaceChildren(
      new Option(t("demo.endpoint-none"), ""),
      ...knownEndpoints.map(([name, url]) => new Option(`${name} (${endpointName(url)})`, url)),
      new Option(t("demo.endpoint-other"), OTHER_ENDPOINT),
    );
  }
  showEndpointChoices();
}

// The menus say the endpoint of their field
function showEndpointChoices() {
  for (const prefix of ENDPOINT_TABS) {
    const choice = $(`${prefix}-endpoint-choice`);
    const endpoint = endpointOf(prefix);
    if (!endpoint && choice.value === OTHER_ENDPOINT) continue; // to be written
    choice.value = !endpoint ? "" : knownEndpoints.some(([, url]) => url === endpoint) ? endpoint : OTHER_ENDPOINT;
  }
}

for (const prefix of ENDPOINT_TABS) {
  const input = $(`${prefix}-endpoint`);
  $(`${prefix}-endpoint-choice`).addEventListener("change", (e) => {
    const choice = e.currentTarget.value;
    if (choice === OTHER_ENDPOINT) {
      if (knownEndpoints.some(([, url]) => url === input.value.trim())) input.value = "";
      input.focus();
    } else {
      input.value = choice;
    }
    showEndpointUse();
    updatePermalink();
  });
  input.addEventListener("input", showEndpointUse);
  $(`${prefix}-endpoint-data`).addEventListener("change", () => {
    showEndpointUse();
    updatePermalink();
  });
  $(`${prefix}-endpoint`).addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !(e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run(prefix);
    }
  });
}

// When rudof is loaded: the endpoints it knows are suggested, or the
// validations say why they cannot use endpoints.
function setupEndpoints() {
  if (!rudofEndpoints) {
    for (const prefix of ENDPOINT_TABS.filter((p) => p !== "sparql")) {
      const input = $(`${prefix}-endpoint`);
      input.disabled = true;
      $(`${prefix}-endpoint-choice`).disabled = true;
      input.placeholder = t("demo.endpoint-unavailable");
      input.closest(".endpoint-row").querySelector(".endpoint-hint").textContent = noEndpoints();
    }
    refreshKnownEndpoints();
    return;
  }
  let known = [];
  try {
    // rudof lists them only when it has data
    const rudof = new rudofModule.Rudof();
    rudof.readData("", "turtle");
    known = rudof.listEndpoints();
  } catch (e) {
    console.info(`rudof did not list its endpoints: ${e.message ?? e}`);
  }
  const byUrl = new Map(rudofKnownEndpoints.map(([name, url]) => [url, name]));
  for (const [name, url] of known) {
    byUrl.set(url, name);
    endpointNames.set(url, name);
  }
  rudofKnownEndpoints = [...byUrl].map(([url, name]) => [name, url]);
  refreshKnownEndpoints();
}

// The endpoints of the menus, by name (Wikidata_qlever: Wikidata qlever),
// and the prefixes of those of the settings
function refreshKnownEndpoints() {
  const byUrl = new Map(rudofKnownEndpoints.map(([name, url]) => [url, name.replace(/_/g, " ")]));
  settingsEndpointPrefixes.clear();
  settingsEndpointLimits.clear();
  let fromSettings = [];
  try {
    fromSettings = settingsEndpoints(settings);
  } catch (e) {
    console.warn(`The endpoints of the settings can't be read: ${e.message ?? e}`);
  }
  for (const [name, url, prefixes, limits] of fromSettings) {
    byUrl.set(url, name);
    settingsEndpointPrefixes.set(url, prefixes);
    settingsEndpointLimits.set(url, limits);
  }
  knownEndpoints = [...byUrl].map(([url, name]) => [name, url]).sort(([a], [b]) => a.localeCompare(b, "en", { sensitivity: "base" }));
  fillEndpointChoices();
  // The prefixes of the endpoints chosen, which rudof or the settings name now
  for (const prefix of ENDPOINT_TABS) showEndpointPrefixes(prefix);
}

// The prefixes of an endpoint, when they are known
const prefixesOfEndpoint = (url) => settingsEndpointPrefixes.get(url) ?? endpointPrefixes.get(url) ?? [];

// The limits of the requests to one endpoint (from the settings or from
// rudof). These limits replace the limits of the settings for all the
// endpoints.
const limitsOfEndpoint = (url) => settingsEndpointLimits.get(url) ?? endpointLimits.get(url) ?? {};

// How validations get the data of the nodes (a setting): SPARQL queries, or
// dereferencing their IRIs. The SPARQL tab always queries the endpoint.
const strategyOf = (prefix) => (prefix === "sparql" ? "sparql" : pageSetting(settings, "endpoint_strategy"));

// The limits that rudof applies to the requests to an endpoint. They are the
// limits of the endpoint, or else the settings, or else the defaults of rudof
// (0 ms for localhost). rudof waits longer when the endpoint answers 429 Too
// Many Requests.
function endpointLimitsOf(endpoint) {
  const url = endpointUrlOf(endpoint);
  const general = settingsConfig(settings).rdf ?? {};
  const own = limitsOfEndpoint(url);
  let local = false;
  try {
    local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    // a name
  }
  const pick = (key, fallback) => own[key] ?? (Number.isInteger(general[key]) ? general[key] : fallback);
  // The limits that the endpoint sets itself (the others are the settings,
  // or the defaults of rudof)
  const names = { min_request_interval_ms: "interval", max_concurrent_requests: "concurrent", max_nodes_per_query: "nodes" };
  return {
    interval: pick("min_request_interval_ms", local ? 0 : 1100),
    concurrent: pick("max_concurrent_requests", 1),
    nodes: pick("max_nodes_per_query", 20),
    own: new Set(Object.keys(own).map((key) => names[key])),
  };
}

// An input of RDF data as rudof reads it: [text, format]. rudof extracts the
// RDF data of HTML first, in a session of its own, with the base IRI and the
// settings of the page (html-data.js).
function rdfInputOf(text, format, extraction) {
  return rdfInput(rudofModule, text, format, { extraction, config: configWithSettings(BASE_CONFIG, settings) });
}

// The RDF data of an input of the page (its id), as rudof reads it
const dataInput = (id) => rdfInputOf($(id).value, $(`${id}-format`).value, extractionOf(document, id));

// Reads the RDF data of a tab in a session: its data, and the data added to
// it (extra-data.js), merged. With merge, merged with the data the session
// has (the data of an endpoint).
function readTabData(rudof, prefix, merge = false) {
  rudof.readData(...dataInput(`${prefix}-data`), undefined, undefined, merge);
  for (const { text, format, extraction } of extraData(prefix)) rudof.readData(...rdfInputOf(text, format, extraction), undefined, undefined, true);
}

// The session of a tab with its data: the RDF data of the tab, or its
// endpoint. On an endpoint, it is a new session. It becomes the session of the
// tab when the page shows its result. A session that waits for an endpoint
// cannot do other work, and the endpoint can answer after the tab runs again.
//
// `config` is the configuration of rudof (TOML) for the tab, if the tab has
// one. `prefixes` is the prefixes of its schema. rudof uses the name
// PAGE_ENDPOINT for an endpoint from a URL. This endpoint has these prefixes,
// and its shape maps can use them. An endpoint can also be the name of one
// that rudof knows (such as wikidata), with the prefixes that rudof gives it.
// With `fresh`, the session on the RDF data of the tab is also a new session.
// A session that waits for the imports of a schema cannot do other work.
function dataSession(prefix, { config, prefixes, fresh = false } = {}) {
  const endpoint = endpointOf(prefix);
  if (!endpoint) {
    const rudof = fresh ? new rudofModule.Rudof() : session(prefix);
    rudof.resetAll();
    configure(rudof, config);
    readTabData(rudof, prefix);
    return { rudof };
  }
  if (!rudofEndpoints) throw new Error(noEndpoints());
  const byUrl = /^[a-z][\w+.-]*:/i.test(endpoint);
  // The prefixes of the endpoint, and those of the schema, which win
  const all = { ...Object.fromEntries(prefixesOfEndpoint(endpoint)), ...prefixes };
  // With the limits of the requests that the endpoint has, which win over the
  // settings
  const toml = byUrl ? `${config ?? BASE_CONFIG}\n${endpointConfig(endpoint, all, limitsOfEndpoint(endpoint))}` : config;
  const rudof = new rudofModule.Rudof(rudofConfig(toml));
  configStamps.set(rudof, settingsStamp);
  rudof.useEndpoint(byUrl ? PAGE_ENDPOINT : endpoint, strategyOf(prefix), {});
  // The RDF data of the tab too, merged with the data of the endpoint
  if (withData(prefix)) readTabData(rudof, prefix, true);
  return { rudof, endpoint };
}

// The prefixes declared in a schema (PREFIX or @prefix lines: ShExC, ShExR and
// SHACL in Turtle), for the shape maps of validations on endpoints
const schemaPrefixes = (text) => parsePrefixes(text).prefixes;

// Read triples: if true, a validation of the tab counts the triples that it
// reads and keeps their subgraphs (in Turtle). For SHACL, only the native
// engine can do this.
function readTriplesOn(prefix) {
  if (!$(`${prefix}-read-triples`)?.checked) return false;
  return prefix !== "shacl" || $("shacl-mode").value === "native";
}

// The triples that a report says were read, if it says them, with the valid
// and the invalid subgraphs (validated with `subgraphs`)
function readTriplesOf(report) {
  if (report.readTriples === undefined) return undefined;
  return {
    text: report.readTriples,
    read: report.triplesRead,
    distinct: report.distinctTriplesRead,
    valid: { text: report.validSubgraph ?? "", size: report.validTriples ?? 0 },
    invalid: { text: report.invalidSubgraph ?? "", size: report.invalidTriples ?? 0 },
  };
}

const readTriplesNote = (triples) => (triples ? ` · ${t("demo.triples-read", { read: count(triples.read, "triple"), distinct: triples.distinct })}` : "");

// The result of a validation: It uses `validate` on the data of the page, or
// `validateAsync` on an endpoint. `result` makes the result from the report.
// The result also has the triples that the validation read.
function validation({ rudof, endpoint }, validate, validateAsync, result) {
  const withTriples = (report, r) => {
    const readTriples = readTriplesOf(report);
    return { ...r, verdict: r.verdict + readTriplesNote(readTriples), readTriples };
  };
  if (!endpoint) {
    const report = validate();
    return withTriples(report, result(report));
  }
  return validateAsync().then(
    (report) => {
      const r = result(report);
      return withTriples(report, { ...r, verdict: t("demo.on-endpoint", { verdict: r.verdict, endpoint: endpointName(endpoint) }), session: rudof });
    },
    (e) => Promise.reject(endpointError(endpoint, e)),
  );
}

// What the result says while rudof gets the schemas that a schema imports
const READING_IMPORTS = t("demo.reading-imports");

// The base of the relative imports of a schema. When the schema comes from the
// example of a manifest in the tab, the base is the URL of its file.
function importBase(validator, text) {
  if (!hasRelativeImports(text)) return undefined;
  // The URL it was read from
  const id = validator === "convert" ? "convert-schema" : "shex-schema";
  if (isUrlSource(id)) return resolvedUrlOf(id);
  if (loadedExample?.validator !== validator) return undefined;
  return loadedExample.example.inputs.schema?.url;
}

// A new session with the settings, for the schemas with imports
function freshSession(config) {
  const rudof = new rudofModule.Rudof(rudofConfig(config));
  configStamps.set(rudof, settingsStamp);
  return rudof;
}

// A promise that the result shows while it waits, with its text
function waiting(promise, text) {
  promise.waiting = text;
  return promise;
}

function validateShex() {
  const start = performance.now();
  const schema = $("shex-schema").value;
  const format = $("shex-schema-format").value;
  // With imports, rudof gets them first (readShexAsync), in a new session
  const imports = hasShexImports(schema, format);
  const data = dataSession("shex", { prefixes: schemaPrefixes(schema), fresh: imports });
  const validate = () => {
    data.rudof.readShapemap($("shex-shapemap").value);
    const triples = readTriplesOn("shex");
    return validation(data, () => data.rudof.validateShex(triples, null, triples), () => data.rudof.validateShexAsync(triples, null, triples), (report) => shexResult(report, start));
  };
  if (!imports) {
    data.rudof.readShex(schema, format);
    return validate();
  }
  const read = readShexSchema(data.rudof, schema, format, importBase("shex", schema));
  return waiting(
    read.then(validate).then((result) => ({ ...result, session: data.rudof })),
    READING_IMPORTS,
  );
}

function shexResult(report, start) {
  const millis = performance.now() - start;
  const failed = report.entries.filter((e) => e.status !== "conformant").length;
  return {
    verdict: report.conforms
      ? t("demo.conforms-nodes", { nodes: count(report.entries.length, "node") })
      : t("demo.fails-nodes", { failed, nodes: count(report.entries.length, "node") }),
    kind: report.conforms ? "ok" : "fail",
    millis,
  };
}

// The results of a validation as a table that you can sort. It uses the
// details that rudof writes as text, with one row for each node and shape. The
// verdict of each row (Status of ShEx, Severity of SHACL) is marked.
const CONFORMS = new Set(["OK", "Conforms"]);

// The prefixes for the results of a tab: the prefixes of its inputs (its data,
// schema, shape map…), of its endpoint and the common prefixes. The prefixes
// of the inputs have priority.
function tabPrefixes(tab) {
  const panel = $(`panel-${tab}`);
  const declared = panel ? [...panel.querySelectorAll("textarea")].flatMap((t) => declaredPrefixes(t.value)) : [];
  const endpoint = ENDPOINT_TABS.includes(tab) ? endpointOf(tab) : "";
  return [...COMMON_PREFIXES, ...(endpoint ? prefixesOfEndpoint(endpointUrlOf(endpoint)) : []), ...declared];
}

// `prefixes`: those of its IRIs, which are links
function validationTable(text, prefixes = []) {
  const parsed = parseBoxTable(text);
  if (!parsed) return text; // no results: rudof says so in text
  const verdict = parsed.header.findIndex((h) => h === "Status" || h === "Severity");
  // ShEx (rudof 0.3.40 or later): the Summary column is cut, and the full
  // details of the associations that fail follow the table
  const summary = parsed.header.indexOf("Summary");
  if (summary >= 0) {
    const full = parseShexDetails(text);
    const [node, shape] = ["Node", "Shape"].map((h) => parsed.header.indexOf(h));
    parsed.header[summary] = "Details";
    for (const row of parsed.rows) row[summary] = full.get(`${row[node]}@${row[shape]}`) ?? row[summary];
  }
  const details = parsed.header.indexOf("Details");
  const rows = parsed.rows.map((row) =>
    el(
      "tr",
      { className: CONFORMS.has(row[verdict]) ? "ok" : "fail" },
      ...row.map((cell, i) => {
        if (i === verdict) return el("td", { className: "verdict-cell" }, cell);
        if (i === details) return el("td", {}, el("div", { className: "details" }, cell));
        return el("td", {}, iriCode(document, cell, prefixes));
      }),
    ),
  );
  return makeTableTools(
    el("table", { className: "report" }, el("thead", {}, el("tr", {}, ...parsed.header.map((h) => el("th", {}, h)))), el("tbody", {}, ...rows)),
  );
}

function serializeShex() {
  const format = $("shex-result-format").value;
  if (format === "table") return validationTable(session("shex").serializeShexValidationResults("details"), tabPrefixes("shex"));
  return session("shex").serializeShexValidationResults(format);
}

// DCTAP: rudof converts the profile to ShEx, with the prefixes of the profile
// (dctap.js), and validates with the ShEx schema. Other engines (SHACL) will
// take their own schemas from the profile when rudof can convert it to them.
function dctapSession(name) {
  const rudof = session(name);
  rudof.resetAll();
  return configure(rudof, dctapConfig($("dctap-prefixes").value, { picklistSeparator: $("dctap-picklist").value }));
}

// The ShEx schema (ShExJ) of the profile
function dctapToShex(rudof, format = "shexj") {
  return rudof.convertSchemas($("dctap-schema").value, "dctap", "shex", "csv", format);
}

// The formats of the results of an engine of the DCTAP tab: [value, label].
// A function, because the page can change the engine while it starts.
function dctapResultFormatsOf(engine) {
  const table = ["table", t("common.table")];
  const compact = ["compact", t("validate.compact")];
  const details = ["details", t("validate.details")];
  if (engine === "shacl") return [table, compact, details, ["minimal", t("validate.minimal")], ["turtle", "Turtle"], ["ntriples", "N-Triples"], ["rdfxml", "RDF/XML"]];
  return [table, compact, details, ["json", "JSON"], ["csv", "CSV"]];
}

// The menu of the result formats has the formats of the engine
function dctapResultFormats() {
  const engine = $("dctap-engine").value;
  const select = $("dctap-result-format");
  if (select.dataset.engine === engine) return;
  select.dataset.engine = engine;
  setOptions(select, dctapResultFormatsOf(engine).map(([value, text]) => option(value, text)), select.value);
}

// Another engine: the result of the other engine is not shown. The
// permalink changes only after a result (not while a permalink is read).
function changeDctapEngine() {
  dctapResultFormats();
  if (last.dctap) {
    delete last.dctap;
    $("dctap-result").hidden = true;
    updatePermalink();
  }
}

function validateDctap() {
  dctapResultFormats();
  const engine = $("dctap-engine").value;
  const start = performance.now();
  const declarations = $("dctap-prefixes").value;
  const config = dctapConfig(declarations, { picklistSeparator: $("dctap-picklist").value });
  const data = dataSession("dctap", { config, prefixes: { ...BASIC_PREFIXES, ...schemaPrefixes(declarations) } });
  if (engine === "shacl") {
    // The profile as SHACL shapes (rudof 0.3.51 or later), with the shape map
    // as targets
    let shapes;
    try {
      shapes = profileToShacl(data.rudof, $("dctap-schema").value, $("dctap-shapemap").value);
    } catch (e) {
      throw new Error(t("demo.profile-to-shacl", { error: e.message ?? e }), { cause: e });
    }
    data.rudof.readShacl(shapes, "turtle");
    return validation(data, () => data.rudof.validateShacl(), () => data.rudof.validateShaclAsync(), (report) => ({ ...dctapShaclResult(report, start), engine }));
  }
  data.rudof.readShex(dctapToShex(data.rudof), "shexj");
  data.rudof.readShapemap($("dctap-shapemap").value);
  return validation(data, () => data.rudof.validateShex(), () => data.rudof.validateShexAsync(), (report) => ({ ...shexResult(report, start), engine }));
}

// The violations and the other results of SHACL: "2 violations, 1 other result"
function shaclCounts(violations, others) {
  return others ? t("demo.and-others", { violations: count(violations, "violation"), others: count(others, "other-result") }) : count(violations, "violation");
}

// The verdict of a SHACL validation of the DCTAP tab
function dctapShaclResult(report, start) {
  const violations = report.entries.filter((e) => e.severity === "Violation").length;
  const others = report.entries.length - violations;
  return {
    verdict: report.conforms ? t("demo.conforms-shacl") : t("demo.fails-shacl", { results: shaclCounts(violations, others) }),
    kind: report.conforms ? "ok" : "fail",
    millis: performance.now() - start,
  };
}

function serializeDctap() {
  const format = $("dctap-result-format").value;
  const rudof = session("dctap");
  if (last.dctap?.engine === "shacl") {
    if (format === "table") return validationTable(rudof.serializeShaclValidationResults("details"), tabPrefixes("dctap"));
    return rudof.serializeShaclValidationResults(format);
  }
  if (format === "table") return validationTable(rudof.serializeShexValidationResults("details"), tabPrefixes("dctap"));
  return rudof.serializeShexValidationResults(format);
}

// The profile converted: to ShEx (and what rudof makes from ShEx: diagrams,
// SPARQL queries), or written back as rudof reads it.
function readDctap() {
  const start = performance.now();
  const rudof = dctapSession("dctap-schema");
  rudof.readDctap($("dctap-schema").value, "csv");
  rudof.readShex(dctapToShex(rudof), "shexj");
  return { kind: "ok", millis: performance.now() - start, verdict: dctapVerdict() };
}

function dctapVerdict() {
  return `DCTAP → ${label("dctap-schema-result-format")}`;
}

function serializeDctapSchema() {
  const rudof = session("dctap-schema");
  const format = $("dctap-schema-result-format").value;
  last["dctap-schema"].verdict = dctapVerdict();
  // Through CoShaMo (rudof 0.3.51 or later)
  if (format === "shacl-turtle") return rudof.convertSchemas($("dctap-schema").value, "dctap", "shacl", "csv", "turtle", BASE);
  if (format === "coshamo") return rudof.convertSchemas($("dctap-schema").value, "dctap", "coshamo", "csv", "yaml", BASE);
  if (format === "internal") return rudof.serializeDctap("internal");
  if (format === "dctap-json") return rudof.serializeDctap("json");
  if (format === "plantuml") return shexDiagram(rudof);
  if (format === "sparql") return rudof.convertSchemas(rudof.serializeCurrentShex("shexj"), "shex", "sparql", "shexj", "internal");
  return rudof.serializeCurrentShex(format);
}

// The configuration of SHACL validation: the recursion semantics and the
// results that rudof keeps. The results are the errors and the evidences (why
// nodes conform), for all the constraints or only for the shapes.
function shaclConfig() {
  const flag = (id) => String($(id).checked);
  return [
    BASE_CONFIG,
    "[shacl]",
    `recursion_semantics = ${JSON.stringify($("shacl-recursion").value)}`,
    `store_errors = ${flag("shacl-errors")}`,
    `store_evidences = ${flag("shacl-evidences")}`,
    `evidence_shapes_only = ${flag("shacl-evidences-shapes")}`,
    "",
  ].join("\n");
}

// "of shapes only" is about evidences, and the menu of the recursion says
// what its choice means
function showShaclOptions() {
  $("shacl-evidences-shapes").disabled = !$("shacl-evidences").checked;
  const recursion = $("shacl-recursion");
  recursion.title = recursion.selectedOptions[0]?.title ?? "";
  // The SPARQL engine reads the data with queries, not triples
  const readTriples = $("shacl-read-triples");
  readTriples.disabled = $("shacl-mode").value !== "native";
  readTriples.parentElement.title = readTriples.disabled
    ? t("demo.read-triples-native")
    : t("validate.count-the-triples-that-the-validation");
}
$("shacl-evidences").addEventListener("change", showShaclOptions);
$("shacl-recursion").addEventListener("change", showShaclOptions);
$("shacl-mode").addEventListener("change", showShaclOptions);

// The shapes graph is optional: without it, rudof takes the shapes from the
// RDF data (readShacl without shapes)
function shapesOfData() {
  return !$("shacl-shapes").value.trim();
}
function showShapesFromData() {
  $("shacl-shapes-from-data").hidden = !shapesOfData();
}
$("shacl-shapes").addEventListener("input", showShapesFromData);
function shaclShapes() {
  return shapesOfData() ? null : $("shacl-shapes").value;
}

// The target declarations (optional): RDF triples, such as :PersonShape
// sh:targetNode :alice. The page merges them with the shapes graph before the
// validation. rudof reads both as RDF data in a separate session, and then
// reads the merged graph as the shapes.
function hasTargets() {
  return Boolean($("shacl-targets").value.trim());
}
function showTargetsUsed() {
  $("shacl-targets-used").hidden = !hasTargets();
  $("shacl-targets-used").textContent = shapesOfData() ? t("demo.merged-with-data-shapes") : t("validate.merged-with-the-shapes-graph");
}
$("shacl-targets").addEventListener("input", showTargetsUsed);
$("shacl-shapes").addEventListener("input", showTargetsUsed);

// Reads the shapes of the SHACL tab in a session: the shapes graph (or the
// shapes of the RDF data), merged with the target declarations
function readShaclShapes(rudof) {
  if (!hasTargets()) {
    rudof.readShacl(shaclShapes(), $("shacl-shapes-format").value);
    return;
  }
  const graph = session("shacl-targets");
  graph.resetAll();
  if (shapesOfData()) readTabData(graph, "shacl");
  else graph.readData($("shacl-shapes").value, $("shacl-shapes-format").value);
  try {
    graph.readData(...dataInput("shacl-targets"), undefined, undefined, true);
  } catch (e) {
    throw new Error(t("demo.targets-unreadable", { error: e.message ?? e }), { cause: e });
  }
  rudof.readShacl(graph.serializeData("turtle"), "turtle");
}

// What the shapes are, in the verdict, when they are not only the shapes graph
function shapesNote() {
  if (shapesOfData() && hasTargets()) return ` ${t("demo.with-data-shapes-and-targets")}`;
  if (shapesOfData()) return ` ${t("demo.with-data-shapes")}`;
  if (hasTargets()) return ` ${t("demo.with-targets")}`;
  return "";
}
for (const id of ["shacl-recursion", "shacl-errors", "shacl-evidences", "shacl-evidences-shapes"]) $(id).addEventListener("change", updatePermalink);
for (const id of ["shex-read-triples", "shex-read-triples-format", "shacl-read-triples", "shacl-read-triples-format"]) $(id).addEventListener("change", updatePermalink);

function validateShacl() {
  const start = performance.now();
  const data = dataSession("shacl", { config: shaclConfig(), prefixes: schemaPrefixes($("shacl-shapes").value) });
  const mode = $("shacl-mode").value;
  readShaclShapes(data.rudof);
  const note = shapesNote();
  // The fetch strategy of the configuration (null), and the triples read
  const triples = readTriplesOn("shacl");
  return validation(data, () => data.rudof.validateShacl(mode, null, triples, null, triples), () => data.rudof.validateShaclAsync(mode, null, triples, null, triples), (report) => {
    const result = shaclResult(report, start);
    return { ...result, verdict: result.verdict + note };
  });
}

function shaclResult(report, start) {
  const millis = performance.now() - start;
  const violations = report.entries.filter((e) => e.severity === "Violation").length;
  const others = report.entries.length - violations;
  // Without the errors, rudof does not say them
  return {
    verdict: report.conforms ? t("demo.conforms") : $("shacl-errors").checked ? t("demo.fails-with", { results: shaclCounts(violations, others) }) : t("demo.fails"),
    kind: report.conforms ? "ok" : "fail",
    millis,
  };
}

function serializeShacl() {
  const format = $("shacl-result-format").value;
  if (format === "table") return validationTable(session("shacl").serializeShaclValidationResults("details"), tabPrefixes("shacl"));
  return session("shacl").serializeShaclValidationResults(format);
}

// The triples that the SHACL 1.2 inference rules of the shapes graph infer
// from the data of the last validation (rudof 0.3.49 or later). The box shows
// only when "Inferred triples" is checked: most shapes graphs have no rules.
// rudof runs the rules again, in the session of the validation.
function showShaclInferred() {
  const box = $("shacl-inferred");
  box.hidden = !$("shacl-inferred-show").checked || !last.shacl;
  if (box.hidden) return;
  const verdict = box.querySelector(".verdict");
  const output = $("shacl-inferred-output");
  try {
    const rudof = session("shacl");
    const triples = countTriples(inferredTriples(rudof, "shacl", "ntriples"));
    verdict.textContent = triples
      ? t("demo.inferred", { triples: count(triples, "triple") })
      : t("demo.none-inferred");
    output.textContent = triples ? inferredTriples(rudof, "shacl", $("shacl-inferred-format").value) : "";
    output.hidden = !triples;
    box.dataset.kind = "ok";
  } catch (e) {
    verdict.textContent = t("demo.inferred-error");
    output.textContent = e.message ?? String(e);
    output.hidden = false;
    box.dataset.kind = "error";
  }
}

function setupShaclInferred() {
  for (const id of ["shacl-inferred-show", "shacl-inferred-format"]) {
    $(id).addEventListener("change", () => {
      showShaclInferred();
      // Not while the page restores a permalink, before it shows its tab
      if (last.shacl) updatePermalink();
    });
  }
}

function validatePgschema() {
  const rudof = session("pgschema");
  const start = performance.now();
  rudof.resetAll();
  rudof.readData($("pgschema-data").value, "pg");
  rudof.readPgschema($("pgschema-schema").value);
  rudof.readTypemap($("pgschema-typemap").value);
  const report = rudof.validatePgschema();
  const millis = performance.now() - start;
  const failed = report.entries.filter((e) => !e.conforms).length;
  return {
    verdict: report.conforms
      ? t("demo.conforms-nodes", { nodes: count(report.entries.length, "node-or-edge") })
      : t("demo.fails-nodes", { failed, nodes: count(report.entries.length, "node-or-edge") }),
    kind: report.conforms ? "ok" : "fail",
    millis,
    report,
  };
}

// A table of the report: one row per node or edge of the type map.
function pgschemaTable(report) {
  const rows = report.entries.map((e) =>
    el(
      "tr",
      { className: e.conforms ? "ok" : "fail" },
      el("td", {}, el("code", {}, e.nodeId)),
      el("td", {}, el("code", {}, e.typeName)),
      el("td", { className: "verdict-cell" }, e.conforms ? t("generate.conforms") : t("generate.fails")),
      el("td", {}, el("div", { className: "details" }, e.details)),
    ),
  );
  return makeTableTools(
    el(
      "table",
      { className: "report" },
      el("thead", {}, el("tr", {}, ...[t("generate.id"), t("demo.type"), t("generate.result"), t("generate.details")].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...rows),
    ),
  );
}

function serializePgschema() {
  const format = $("pgschema-result-format").value;
  if (format === "table") return pgschemaTable(last.pgschema.report);
  return session("pgschema").serializePgschemaValidationResults(format);
}

const label = (id) => $(id).selectedOptions[0].text;

// The name of the format of an input of RDF data. For HTML, it also says
// what is extracted: HTML (RDFa).
function dataFormatLabel(id) {
  const format = label(`${id}-format`);
  return isHtml($(`${id}-format`).value) ? `${format} (${extractionLabel(extractionOf(document, id))})` : format;
}

function rdfVerdict(triples) {
  const to = label("rdf-result-format");
  const more = extraData("rdf").length;
  const from = more ? t("demo.and-more-data", { format: dataFormatLabel("rdf-data"), more: count(more, "more-rdf-data") }) : dataFormatLabel("rdf-data");
  return `${count(triples, "triple")}, ${from} → ${to}`;
}

function convertRdf() {
  const rudof = session("rdf");
  const start = performance.now();
  rudof.resetAll();
  readTabData(rudof, "rdf");
  // Counted in N-Triples, one triple per line.
  const triples = rudof.serializeData("ntriples").split("\n").filter((l) => l.trim()).length;
  const millis = performance.now() - start;
  return {
    verdict: rdfVerdict(triples),
    kind: "ok",
    millis,
    triples,
  };
}

function serializeRdf() {
  const format = $("rdf-result-format").value;
  const rudof = session("rdf");
  const output = format === "plantuml" ? dataDiagram(rudof) : rudof.serializeData(format);
  // The verdict names the output format, which may have just changed.
  last.rdf.verdict = rdfVerdict(last.rdf.triples);
  return output;
}

// Property graph data, written back in YARS-PG, as JSON, or as a diagram.
function convertPg() {
  const rudof = session("pg");
  const start = performance.now();
  rudof.resetAll();
  rudof.readData($("pg-data").value, "pg");
  let size = "";
  try {
    const graph = JSON.parse(rudof.serializeData("json"));
    size = `${t("demo.nodes-and-edges", { nodes: count(graph.nodes.length, "node"), edges: count(graph.edges.length, "edge") })}, `;
  } catch {
    // rudof versions before 0.3.23 do not write property graphs as JSON.
  }
  const millis = performance.now() - start;
  return { size, kind: "ok", millis, verdict: `${size}YARS-PG → ${label("pg-result-format")}` };
}

function serializePg() {
  const format = $("pg-result-format").value;
  last.pg.verdict = `${last.pg.size}YARS-PG → ${label("pg-result-format")}`;
  // A diagram, with a box for each node and edge (rudof 0.3.48 or later)
  return format === "plantuml" ? pgDiagram(session("pg")) : session("pg").serializeData(format);
}

// SPARQL queries. The result formats depend on the kind of query: SELECT gives
// a table of solutions, ASK true or false, CONSTRUCT and DESCRIBE a graph.
const SPARQL_FORMATS = {
  select: [["table", "Table"], ["json", "JSON"], ["csv", "CSV"]],
  ask: [["text", "Text"]],
  graph: [
    ["turtle", "Turtle"],
    ["ntriples", "N-Triples"],
    ["rdfxml", "RDF/XML"],
    ["jsonld", "JSON-LD"],
    ["trig", "TriG"],
    ["n3", "N3"],
    ["nquads", "N-Quads"],
  ],
};


function setSparqlFormats(kind) {
  const select = $("sparql-result-format");
  const formats = SPARQL_FORMATS[kind];
  if ([...select.options].map((o) => o.value).join() === formats.map(([v]) => v).join()) return;
  select.replaceChildren(...formats.map(([value, text]) => new Option(text, value)));
  // The format of a permalink, once the query gives results it has
  if (formats.some(([value]) => value === pendingSparqlFormat)) {
    select.value = pendingSparqlFormat;
    pendingSparqlFormat = undefined;
  }
}

function sparqlVerdict(results) {
  if (results.kind === "select") return count(results.rows.length, "result");
  if (results.kind === "ask") return `ASK: ${results.boolean}`;
  return count(results.graph.split("\n").filter((l) => l.trim()).length, "triple");
}

// A query on the data of the page, or on an endpoint through rudof. The
// prefixes of the results are those of the data, or of the query.
function runSparql() {
  const endpoint = endpointOf("sparql");
  if (endpoint && !rudofEndpoints) {
    if (withData("sparql")) {
      throw new Error(t("demo.query-with-data", { why: noEndpoints() }));
    }
    return runSparqlOnEndpoint(endpoint);
  }
  const start = performance.now();
  const query = $("sparql-query").value;
  const data = dataSession("sparql");
  data.rudof.readQuery(query);
  const result = (results) => {
    const millis = performance.now() - start;
    setSparqlFormats(results.kind);
    if (!endpoint) return { verdict: sparqlVerdict(results), kind: "ok", millis, results, prefixes: dataPrefixes(data.rudof) };
    const verdict = t("demo.from-endpoint", { verdict: sparqlVerdict(results), endpoint: endpointName(endpoint) });
    return { verdict, kind: "ok", millis, results, prefixes: queryPrefixes(query), session: data.rudof };
  };
  if (!endpoint) return result(data.rudof.runQuery());
  return data.rudof.runQueryAsync().then(result, (e) => Promise.reject(endpointError(endpoint, e)));
}

// A query that the page sends to an endpoint itself (see endpoint.js), when
// rudof cannot. Its graphs are read with rudof, and written in N-Triples, as
// rudof gives the graphs of local queries.
async function runSparqlOnEndpoint(endpoint) {
  const query = $("sparql-query").value;
  const start = performance.now();
  const results = await queryEndpoint(endpoint, query, pageFetch);
  const millis = performance.now() - start;
  if (results.kind === "graph") {
    const rudof = session("sparql-endpoint");
    rudof.resetAll();
    rudof.readData(results.text, results.format);
    results.graph = rudof.serializeData("ntriples");
  }
  setSparqlFormats(results.kind);
  const verdict = t("demo.from-endpoint", { verdict: sparqlVerdict(results), endpoint: new URL(endpoint).host });
  return { verdict, kind: "ok", millis, results, prefixes: queryPrefixes(query) };
}

// The prefixes declared in the loaded data, as [alias, IRI] pairs, read from
// its Turtle serialization.
function dataPrefixes(rudof) {
  return [...rudof.serializeData("turtle").matchAll(/^@prefix ([^:\s]*): <([^>]*)> \.$/gm)].map((m) => [m[1], m[2]]);
}

const XSD = "http://www.w3.org/2001/XMLSchema#";

// An RDF term (as rudof writes it: <iri>, "literal"@lang, "literal"^^<type>,
// _:blank) shown as a reader would write it: IRIs as prefixed names when a
// prefix of the data matches, literals by their value with a note for a
// language or an unusual datatype. The full term is the tooltip.
function termCell(term, prefixes) {
  const td = document.createElement("td");
  if (term == null) return td;
  const qualify = (iri) => {
    for (const [alias, ns] of [...prefixes, ["xsd", XSD]]) {
      if (iri.startsWith(ns) && /^[\w-]*$/.test(iri.slice(ns.length))) return `${alias}:${iri.slice(ns.length)}`;
    }
    return `<${iri}>`;
  };
  let text = term;
  let note = "";
  const iri = term.match(/^<(.*)>$/s);
  const literal = term.match(/^"(.*)"(?:@([\w-]+)|\^\^<(.*)>)?$/s);
  if (iri) {
    text = qualify(iri[1]);
  } else if (literal) {
    text = literal[1].replace(/\\(["\\])/g, "$1").replace(/\\n/g, "\n");
    const [, , lang, datatype] = literal;
    const plain = ["string", "integer", "decimal", "double", "boolean"].map((t) => XSD + t);
    if (lang) note = `@${lang}`;
    else if (datatype && !plain.includes(datatype)) note = qualify(datatype);
  }
  const code = el("code", { title: term });
  // An IRI is a link (of the http and https IRIs)
  code.append(iri && /^https?:\/\//i.test(iri[1]) ? iriLink(document, iri[1], text) : text);
  // Sorted by the value, without its note
  td.dataset.sort = text;
  td.append(code);
  if (note) td.append(" ", el("span", { className: "term-note", textContent: note }));
  return td;
}

// Solutions of a SELECT query as a table; unbound values are left empty.
function sparqlTable({ variables, rows }, prefixes) {
  return makeTableTools(
    el(
      "table",
      { className: "report solutions" },
      el("thead", {}, el("tr", {}, ...variables.map((v) => el("th", {}, v)))),
      el(
        "tbody",
        {},
        ...rows.map((row) => el("tr", {}, ...row.map((value) => termCell(value, prefixes)))),
      ),
    ),
  );
}

function serializeSparql() {
  const { results, prefixes } = last.sparql;
  const format = $("sparql-result-format").value;
  if (results.kind === "select") {
    if (format === "table") return sparqlTable(results, prefixes);
    // The results of an endpoint, as it gave them
    if (results.json) return format === "csv" ? solutionsCsv(results.json) : JSON.stringify(results.json, null, 2);
    return session("sparql").serializeQueryResults(format);
  }
  if (results.kind === "ask") return String(results.boolean);
  // The graph of CONSTRUCT and DESCRIBE, written with the prefixes of the data.
  const declarations = prefixes.map(([alias, iri]) => `prefix ${alias}: <${iri}>\n`).join("");
  const graph = session("sparql-graph");
  graph.resetAll();
  graph.readData(declarations + results.graph, "turtle");
  return graph.serializeData(format);
}

// Schemas converted to other formats (and diagrams), in their own sessions so
// that validation results are kept.
const schemaInput = { shex: "shex-schema-format", shacl: "shacl-shapes-format" };

function schemaVerdict(language) {
  return `${label(schemaInput[language])} → ${label(`${language}-schema-result-format`)}`;
}

function readSchema(language) {
  const rudof = session(`${language}-schema`);
  const start = performance.now();
  rudof.resetAll();
  if (language === "shex") {
    const schema = $("shex-schema").value;
    const format = $("shex-schema-format").value;
    if (hasShexImports(schema, format)) {
      // With its imports, in a new session (see validateShex)
      const fresh = freshSession();
      const result = () => ({ kind: "ok", millis: performance.now() - start, verdict: schemaVerdict(language), session: fresh });
      return waiting(readShexSchema(fresh, schema, format, importBase("shex", schema)).then(result), READING_IMPORTS);
    }
    rudof.readShex(schema, format);
  } else {
    // The shapes of the RDF data, when there is no shapes graph
    if (shapesOfData()) readTabData(rudof, "shacl");
    readShaclShapes(rudof);
  }
  return { kind: "ok", millis: performance.now() - start, verdict: schemaVerdict(language) };
}

// SHACL shapes converted to ShEx (ShExJ), through Turtle.
function shaclToShex(format) {
  const turtle = session("shacl-schema").serializeShacl("turtle");
  return session("shacl-convert").convertSchemas(turtle, "shacl", "shex", "turtle", format);
}

// The conversions of rudof through CoShaMo (rudof 0.3.51): the results of
// the ShEx and SHACL tabs in other languages, and their targets. The value of
// the menu → the target of schema-convert.js, and whether the shape map of
// the ShEx tab gives the targets of the SHACL shapes.
const THROUGH_COSHAMO = {
  "shacl-turtle": { to: "shacl", format: "turtle" },
  "shacl-targets": { to: "shacl", format: "turtle", targets: true },
  coshamo: { to: "coshamo", format: "yaml" },
  "dctap-csv": { to: "dctap", format: "dctap-csv" },
  shapemap: { to: "shapemap", format: "shapemap" },
};

// The schema of a tab converted through CoShaMo. ShEx: the schema of the tab
// (rudof reads it again when it has imports). SHACL: the shapes that rudof
// read, in Turtle.
function schemaThroughCoshamo(language, rudof, { to, format, targets }) {
  const source =
    language === "shex"
      ? { language, format: $("shex-schema-format").value, text: $("shex-schema").value }
      : { language, format: "turtle", text: rudof.serializeShacl("turtle") };
  const shapemap = targets ? $("shex-shapemap").value : undefined;
  return convertSchema(rudof, session(`${language}-convert`), source, { to, format }, { shapemap });
}

function serializeSchema(language) {
  const rudof = session(`${language}-schema`);
  const format = $(`${language}-schema-result-format`).value;
  last[`${language}-schema`].verdict = schemaVerdict(language);
  if (THROUGH_COSHAMO[format]) return schemaThroughCoshamo(language, rudof, THROUGH_COSHAMO[format]);
  if (language === "shex") {
    if (format === "plantuml") return shexDiagram(rudof);
    if (format === "sparql") {
      return rudof.convertSchemas(rudof.serializeCurrentShex("shexj"), "shex", "sparql", "shexj", "internal");
    }
    return rudof.serializeCurrentShex(format);
  }
  // SHACL. rudof draws it (rudof 0.3.48 or later), or its UML diagram (from
  // CoShaMo, rudof 0.3.53)
  if (format === "shacl-diagram") return shaclDiagram(rudof);
  if (format === "shexc") return shaclToShex("shexc");
  if (format === "plantuml") return schemaThroughCoshamo(language, rudof, { to: "uml", format: "plantuml" });
  return rudof.serializeShacl(format);
}

// ---------------------------------------------------------------------------
// Compare: two RDF graphs, or two schemas (compare.js). What rudof cannot
// compare yet (property graphs, the schemas of other languages) is in the
// menus, and cannot be chosen.

function setupDctapEngine() {
  $("dctap-engine").addEventListener("change", changeDctapEngine);
}

function setupCompare() {
  setOptions($("compare-data-kind"), DATA_KINDS.map(([value, text, enabled]) => option(value, text, enabled)));
  setOptions($("compare-data-mode"), DATA_MODES.map(([value, text, title]) => Object.assign(option(value, text), { title })));
  // Each schema has its language (rudof 0.3.51 compares ShEx with SHACL)
  for (const n of [1, 2]) {
    const language = $(`compare-schemas-${n}-language`);
    setOptions(language, SCHEMA_LANGUAGES.map(([value, text, enabled]) => option(value, text, enabled)));
    language.dataset.shown = language.value;
    compareSchemaFormats(n);
    language.addEventListener("change", () => changeCompareLanguage(n));
  }
  // Swap the two inputs, their formats (and the extraction of HTML), where
  // they come from and the shapes
  for (const [prefix, ids] of [["compare-data", ["", "-format", "-extraction"]], ["compare-schemas", ["", "-language", "-format", "-label"]]]) {
    $(`${prefix}-swap`).addEventListener("click", () => {
      const state = (n) => ({ url: isUrlSource(`${prefix}-${n}`) ? urlOf(`${prefix}-${n}`) : undefined, values: ids.map((id) => $(`${prefix}-${n}${id}`).value) });
      const [first, second] = [state(1), state(2)];
      for (const [n, { url, values }] of [[1, second], [2, first]]) {
        const id = `${prefix}-${n}`;
        if (url !== undefined) {
          setVisual(id, false);
          setSource(document, id, "url", { url });
        } else setInputText(id, values[0]);
        ids.slice(1).forEach((suffix, i) => {
          const input = $(`${id}${suffix}`);
          input.value = values[i + 1];
          input.dispatchEvent(new Event("change"));
        });
      }
      updatePermalink();
    });
  }
}

const DATA_UNREADABLE = { 1: "demo.first-data-unreadable", 2: "demo.second-data-unreadable" };
const SCHEMA_UNREADABLE = { 1: "demo.first-schema-unreadable", 2: "demo.second-schema-unreadable" };
const NO_SHAPES = { 1: "demo.first-schema-no-shapes", 2: "demo.second-schema-no-shapes" };

// Two RDF graphs: how they are related, and their differences
function compareRdfData() {
  const start = performance.now();
  const rudof = session("compare-data");
  const input = (n) => {
    try {
      return dataInput(`compare-data-${n}`);
    } catch (e) {
      throw new Error(t(DATA_UNREADABLE[n], { error: e.message ?? e }), { cause: e });
    }
  };
  const [[data1, format1], [data2, format2]] = [input(1), input(2)];
  let diff;
  try {
    diff = rudof.diffData(data1, data2, format1, format2, null, null, null, $("compare-data-mode").value);
  } catch (e) {
    // rudof does not say which one cannot be read
    for (const n of [1, 2]) {
      try {
        rudof.resetData();
        rudof.readData(...input(n));
      } catch {
        throw new Error(t(DATA_UNREADABLE[n], { error: e.message ?? e }), { cause: e });
      } finally {
        rudof.resetData();
      }
    }
    throw e;
  }
  return { ...dataVerdict(diff), millis: performance.now() - start, diff };
}

function serializeCompareData() {
  const { diff } = last["compare-data"];
  const format = $("compare-data-result-format").value;
  if (format === "table") return differencesView(document, diff, tabPrefixes("compare-data"));
  if (format === "report") return diff.report;
  const { report, ...rest } = diff;
  return JSON.stringify(rest, null, 2);
}

// The suggested examples of the schemas of Compare, by language
function compareExample(n, language) {
  if (language === "shacl") return n === 1 ? "shacl/person.ttl" : "shacl/person-email.ttl";
  return n === 1 ? "shex/person.shex" : "shex/person-email.shex";
}

// The formats of the language of a schema
function compareSchemaFormats(n) {
  const language = $(`compare-schemas-${n}-language`).value;
  setOptions($(`compare-schemas-${n}-format`), SCHEMA_FORMATS[language].map(([value, text, enabled]) => option(value, text, enabled)));
}

// Another language of a schema: its formats, how Visualize draws it, and its
// example, when the schema is the example of the language before
function changeCompareLanguage(n) {
  const id = `compare-schemas-${n}`;
  const select = $(`${id}-language`);
  const before = select.dataset.shown;
  const language = select.value;
  select.dataset.shown = language;
  compareSchemaFormats(n);
  setVisual(id, false);
  $(id).dataset.visual = language;
  if (before !== language) changeSuggestion(id, compareExample(n, language));
  // Not while a permalink is read
  if (last["compare-schemas"]) updatePermalink();
}

// A schema that is compared, read first to say which one has an error, and
// its shape: the one written, or its first one
function comparedShape(rudof, n) {
  const text = $(`compare-schemas-${n}`).value;
  const language = $(`compare-schemas-${n}-language`).value;
  let schema;
  try {
    schema = readComparedSchema(rudof, language, text, $(`compare-schemas-${n}-format`).value);
  } catch (e) {
    throw new Error(t(SCHEMA_UNREADABLE[n], { error: e.message ?? e }), { cause: e });
  }
  const prefixes = declaredPrefixes(text);
  const iri = shapeIri($(`compare-schemas-${n}-label`).value, prefixes) ?? schema.first;
  if (!iri) throw new Error(t(NO_SHAPES[n]));
  return { ...schema, language, iri, prefixes };
}

// Two shapes of two schemas, compared property by property
function compareSchemasOf() {
  const start = performance.now();
  const rudof = session("compare-schemas");
  const [first, second] = [comparedShape(rudof, 1), comparedShape(rudof, 2)];
  const report = compareShapes(rudof, first, second);
  const name = ({ iri, prefixes }) => compactTerm(`<${iri}>`, prefixes);
  // The languages, when they are different
  const label = (language) => SCHEMA_LANGUAGES.find(([value]) => value === language)[1];
  const [l1, l2] = first.language === second.language ? ["", ""] : [` (${label(first.language)})`, ` (${label(second.language)})`];
  return {
    verdict: t("demo.shapes-compared", { first: name(first), second: name(second), l1, l2 }),
    kind: "ok",
    millis: performance.now() - start,
    report: report.includes("\n") ? report : `${report}\n${t("demo.no-shape-differences")}`,
  };
}

// ---------------------------------------------------------------------------
// Generate (generate.js): synthetic data from the schema of the tab, validated
// with it right away. As in Validate, the schema is the first box and the
// generated data is the second box. You can edit the data. The validations,
// Open in and Download use its text. The result under them has the summary,
// the type map, the ShapeMap, the error report and the validation.

// What the box of the generated data has: [the key of the generated data,
// its view]
const GENERATED_VIEWS = { turtle: "data", yarspg: "propertyGraph" };
let generatedView = $("gen-data-view").value;

// The generated data, with the text of its box
function currentGenerated() {
  if (!last.gen) return undefined;
  const generated = { ...last.gen.generated, [GENERATED_VIEWS[generatedView]]: $("gen-data").value };
  return (last.gen = { ...last.gen, generated });
}

// Shows a view of the generated data in its box: RDF data, or the property
// graph of a PGSchema
function showGenerated(view) {
  const { generated } = last.gen;
  const yarspg = $("gen-data-view").querySelector('option[value="yarspg"]');
  yarspg.disabled = !generated.propertyGraph;
  if (view === "yarspg" && !generated.propertyGraph) view = "turtle";
  generatedView = view;
  $("gen-data-view").value = view;
  $("gen-data-view").dispatchEvent(new Event("change"));
  setInputText("gen-data", generated[GENERATED_VIEWS[view]] ?? "");
}

function generateTab() {
  const schema = $("gen-schema").value;
  const result = generateData(rudofModule, {
    schema,
    format: $("gen-language").value,
    config: $("gen-config").value.trim(),
    entities: Number($("gen-entities").value),
    seed: Number($("gen-seed").value),
  });
  // What the data came from, for the other languages of its example: the
  // example of the manifest, when the schema is still its own
  const loaded = generateLoaded;
  const edited = !loaded || loaded.language !== GENERATE_LANGUAGES[$("gen-language").value] || loaded.schema !== schema;
  last.gen = { ...result, schema, entry: edited ? undefined : loaded.entry };
  // A property graph from a PGSchema, else RDF data
  showGenerated($("gen-language").value === "pgschema" ? "yarspg" : "turtle");
  return last.gen;
}

// The schema of the generated data's example in a language: the one it came
// from, or the example in that language. A schema of your own (written, or
// edited) has no other.
async function generatedSchemaIn(target) {
  const { language, schema, entry } = last.gen;
  if (target === language) return schema;
  return entry?.inputs[target] ? await generateText(entry.inputs[target]) : null;
}

function serializeGenerateTab() {
  const { generated, language, entry } = last.gen;
  for (const target of Object.keys(GENERATE_TARGETS)) {
    const pgOnly = target === "pgschema" && !generated.propertyGraph;
    $(`gen-to-${target}`).disabled = pgOnly;
    $(`gen-check-${target}`).disabled = pgOnly || (target !== language && !entry?.inputs[target]);
  }
  $("gen-download").disabled = false;
  return serializeGenerated(last.gen, $("gen-result-format").value);
}

// The examples of the tab: the sections of its manifest (generate.js), read
// once, with manifest.js
let generateExamples;
function generateManifest() {
  generateExamples ??= (async () => {
    const manifest = await import("./manifest.js");
    const url = new URL(GENERATE_MANIFEST, location.href).href;
    const { tree } = manifest.parseSections(await manifest.defaultFetchText(url), url);
    return { manifest, url, sections: generateCatalog(tree) };
  })();
  return generateExamples;
}

// The texts of the files of the examples, by their URLs
const generateTexts = new Map();
async function generateText(input) {
  if (input.text != null) return input.text;
  if (!generateTexts.has(input.url)) {
    const { manifest } = await generateManifest();
    generateTexts.set(input.url, manifest.defaultFetchText(input.url).catch((e) => (generateTexts.delete(input.url), Promise.reject(e))));
  }
  return generateTexts.get(input.url);
}

// A schema in the tab: without its last line end, as the examples of the
// other tabs (inputs.js)
const schemaText = (text) => text.replace(/\r?\n$/, "");

// The example of the manifest that the tab has (an entry of action:
// generate), and the schema it wrote in the tab: { entry, language, schema }
let generateEntry;
let generateLoaded;

// The schema of the example in the language of the tab, and its
// configuration
async function loadGenerateEntry() {
  const entry = generateEntry;
  if (!entry) return;
  const format = $("gen-language").value;
  const language = GENERATE_LANGUAGES[format];
  try {
    const config = await generateText(entry.inputs.config ?? { text: "version = 2\n" });
    const text = entry.inputs[language] ? schemaText(await generateText(entry.inputs[language])) : "";
    // Another example or language may have been chosen meanwhile
    if (entry !== generateEntry || format !== $("gen-language").value) return;
    setInputText("gen-schema", text);
    generateLoaded = { entry, language, schema: text };
    setInputText("gen-config", config);
  } catch (e) {
    showResult("gen", { verdict: t("demo.cannot-load-example"), kind: "error", output: e.message ?? String(e) });
  }
}

// The examples of the tab. This is the first example, or the example of the
// schema when the schema comes from a permalink (with the type of data of its
// configuration). Thus the other languages also have it.
async function setupGenerateExamples() {
  try {
    const { sections } = await generateManifest();
    // An example of a manifest was chosen meanwhile
    if (generateEntry) return;
    const schema = $("gen-schema").value;
    if (!schema.trim()) {
      generateEntry = sections[0].kinds[0];
      await loadGenerateEntry();
      return;
    }
    const language = GENERATE_LANGUAGES[$("gen-language").value];
    for (const { kinds } of sections) {
      if (!kinds[0].inputs[language] || schemaText(await generateText(kinds[0].inputs[language])) !== schema) continue;
      const configs = await Promise.all(kinds.map((e) => generateText(e.inputs.config ?? { text: "version = 2\n" })));
      generateEntry = kinds[configs.indexOf($("gen-config").value)] ?? kinds[0];
      generateLoaded = { entry: generateEntry, language, schema };
      break;
    }
  } catch (e) {
    showResult("gen", { verdict: t("demo.cannot-load-examples"), kind: "error", output: e.message ?? String(e) });
  }
}

function setupGenerate() {
  // Another language: the schema of the example in it
  $("gen-language").addEventListener("change", () => loadGenerateEntry());
  // The language of a permalink selects its tab
  $("gen-language").addEventListener("change", () => {
    const tab = document.querySelector(`#panel-generate [role="tab"][data-value="${$("gen-language").value}"]`);
    if (tab && tab.getAttribute("aria-selected") !== "true") selectTab(tab);
  });
  // The generated data validated here with the schema of its example in
  // another language
  const check = async (target) => {
    const schema = await generatedSchemaIn(target);
    if (schema === null || !last.gen) return;
    try {
      last.gen = validateWith(rudofModule, currentGenerated(), target, schema);
      $("gen-result-format").value = "validation";
      reformat("gen");
    } catch (e) {
      showResult("gen", { verdict: t("demo.error"), kind: "error", output: e.message ?? String(e) });
    }
  };
  // The generated data, with the schema of its example, in the tabs of the
  // validators
  const open = async (target) => {
    const { generated } = currentGenerated();
    const schema = await generatedSchemaIn(target);
    if (target === "pgschema") {
      setInputText("pgschema-data", generated.propertyGraph);
      setInputText("pgschema-typemap", generated.typeMap);
      if (schema) setInputText("pgschema-schema", schema);
    } else {
      setInputText(`${target}-data`, generated.data);
      $(`${target}-data-format`).value = "turtle";
      $(`${target}-data-format`).dispatchEvent(new Event("change"));
      if (schema) setInputText(target === "shacl" ? "shacl-shapes" : "shex-schema", schema);
      if (target === "shex") setInputText("shex-shapemap", generated.shapemap.trim());
    }
    location.hash = `validate/${target}`;
  };
  for (const target of Object.keys(GENERATE_TARGETS)) {
    $(`gen-to-${target}`).addEventListener("click", () => open(target));
    $(`gen-check-${target}`).addEventListener("click", () => check(target));
  }
  // The box of the generated data shows the other view, and keeps the text
  // of the one it showed
  $("gen-data-view").addEventListener("change", () => {
    if (!last.gen || $("gen-data-view").value === generatedView) return;
    currentGenerated();
    showGenerated($("gen-data-view").value);
  });
  // Download: what Show shows, or the generated data of its box
  $("gen-download").addEventListener("click", () => {
    const view = $("gen-result-format").value;
    const [name, text] = generatedFile(currentGenerated(), view === "summary" ? generatedView : view);
    const a = el("a", { href: URL.createObjectURL(new Blob([text ?? ""], { type: "text/plain" })), download: name });
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

// ---------------------------------------------------------------------------
// Infer: rules applied to the RDF data of the tab, which infer new triples
// (infer.js, rudof 0.3.49 or later). The tabs of the engines (SHACL 1.2 rules,
// SPARQL 1.2 RL) share their panel and choose the engine (the hidden menu
// inference-engine). The result is only the inferred triples.

function setupInfer() {
  const engine = $("inference-engine");
  const formats = $("inference-rules-format");
  let shown = engine.value;
  const fillFormats = () => {
    formats.replaceChildren(...rulesFormats(engine.value).map(([value, text]) => new Option(text, value)));
    // The editor highlights the rules in their format
    formats.dispatchEvent(new Event("change"));
  };
  engine.addEventListener("change", () => {
    if (engine.value === shown) return;
    shown = engine.value;
    fillFormats();
    // The example of the other engine, unless the rules were edited or come
    // from a URL
    changeSuggestion("inference-rules", INFER_ENGINES[engine.value].example);
    // The engine of a permalink selects its tab
    const tab = document.querySelector(`#panel-infer [role="tab"][data-value="${engine.value}"]`);
    if (tab && tab.getAttribute("aria-selected") !== "true") selectTab(tab);
  });
  fillFormats();
}

function applyRules() {
  const rudof = session("inference");
  const start = performance.now();
  rudof.resetAll();
  rudof.resetRules();
  readTabData(rudof, "inference");
  const engine = $("inference-engine").value;
  try {
    readRules(rudof, engine, $("inference-rules").value, $("inference-rules-format").value);
  } catch (e) {
    throw new Error(t("demo.rules-unreadable", { error: e.message ?? e }), { cause: e });
  }
  const triples = countTriples(inferredTriples(rudof, engine, "ntriples"));
  return { kind: "ok", millis: performance.now() - start, engine, triples, verdict: inferVerdict(triples, engine, label("inference-result-format")) };
}

function serializeInference() {
  const { engine, triples } = last.inference;
  // The verdict names the format, which may have just changed
  last.inference.verdict = inferVerdict(triples, engine, label("inference-result-format"));
  return inferredTriples(session("inference"), engine, $("inference-result-format").value);
}

const validators = {
  convert: { validate: readConvertSource, serialize: serializeConversion },
  shex: { validate: validateShex, serialize: serializeShex },
  shacl: { validate: validateShacl, serialize: serializeShacl },
  dctap: { validate: validateDctap, serialize: serializeDctap },
  "dctap-schema": { validate: readDctap, serialize: serializeDctapSchema },
  pgschema: { validate: validatePgschema, serialize: serializePgschema },
  rdf: { validate: convertRdf, serialize: serializeRdf },
  pg: { validate: convertPg, serialize: serializePg },
  sparql: { validate: runSparql, serialize: serializeSparql },
  "compare-data": { validate: compareRdfData, serialize: serializeCompareData },
  "compare-schemas": { validate: compareSchemasOf, serialize: () => last["compare-schemas"].report },
  gen: { validate: generateTab, serialize: serializeGenerateTab },
  inference: { validate: applyRules, serialize: serializeInference },
};
// PGSchema has one syntax, PGSchemaC, which rudof cannot write yet.
for (const language of ["shex", "shacl"]) {
  validators[`${language}-schema`] = { validate: () => readSchema(language), serialize: () => serializeSchema(language) };
}

// Data tabs: copy the result, or use it as the new input.
const CONVERTERS = ["rdf", "pg"];

function updateConvertButtons() {
  updateConvertSchemaButtons();
  for (const prefix of CONVERTERS) {
    const converted = Boolean(last[prefix]) && !crashed;
    const format = $(`${prefix}-result-format`).value;
    $(`${prefix}-copy`).disabled = !converted;
    // Only data in a format that can be read back
    $(`${prefix}-use-as-input`).disabled = !converted || format === "plantuml" || (prefix === "pg" && format === "json");
  }
}

for (const prefix of CONVERTERS) {
  const output = () => $(`${prefix}-result`).querySelector(".output").textContent;
  $(`${prefix}-copy`).addEventListener("click", async (e) => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(output());
      button.textContent = t("demo.copied");
    } catch {
      button.textContent = t("demo.copy-failed");
    }
    setTimeout(() => (button.textContent = t("common.copy")), 1500);
  });
  $(`${prefix}-use-as-input`).addEventListener("click", () => {
    // The result has the RDF data added to the tab already
    if (prefix === "rdf") clearExtraData("rdf");
    setInputText(`${prefix}-data`, output());
    if (prefix === "rdf") {
      $("rdf-data-format").value = $("rdf-result-format").value;
      // The editor highlights the data in its new format
      $("rdf-data-format").dispatchEvent(new Event("change"));
    }
    $(`${prefix}-data`).focus();
  });
}


// The last run of each tab. The page shows only its result, because a query on
// an endpoint can take a long time, and the tab can run again during that
// time.
const running = {};

// ---------------------------------------------------------------------------
// The requests of the runs on endpoints (endpoint-log.js). Below the verdict,
// the page shows the number of queries and the duration of the run, with
// Details (the queries and the answers) and Stop.


// The URL of an endpoint, also of one that rudof knows by its name
function endpointUrlOf(endpoint) {
  if (/^[a-z][\w+.-]*:/i.test(endpoint)) return endpoint;
  return [...knownEndpoints, ...rudofKnownEndpoints].find(([name]) => name === endpoint || name.replace(/_/g, " ") === endpoint)?.[1] ?? endpoint;
}

// The view of the queries in the result of a tab: the progress, the limits of
// the requests, and the table of the queries. While the run waits, the result
// shows it. After the run, the switch "Result | Queries" of the result shows
// it.
function queriesViewOf(prefix) {
  const box = $(`${prefix}-result`);
  let view = box.querySelector(".queries-view");
  if (view) return view;
  const stop = el("button", { type: "button", className: "link queries-stop", title: t("demo.stop-title") }, t("demo.stop"));
  const options = el("button", { type: "button", className: "link queries-options", title: t("demo.limits-title") }, t("common.options"));
  options.addEventListener("click", () => settingsDialog?.open("endpoints"));
  view = el(
    "div",
    { className: "queries-view" },
    el("div", { className: "queries-progress" }, el("span", { className: "queries-summary" }), stop),
    el("div", { className: "queries-limits" }, el("span", {}), options),
    el("div", { className: "queries-table" }),
  );
  box.querySelector(".result-head").after(view);
  // The switch of the views, in the head of the result
  const button = (name, text) => {
    const b = el("button", { type: "button" }, text);
    b.dataset.view = name;
    return b;
  };
  const toResult = button("result", t("generate.result"));
  const toQueries = button("queries", t("demo.queries"));
  const viewSwitch = el("div", { className: "view-switch queries-switch", hidden: true }, toResult, toQueries);
  viewSwitch.setAttribute("role", "group");
  viewSwitch.setAttribute("aria-label", t("demo.result-or-queries"));
  viewSwitch.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) showView(prefix, b.dataset.view);
  });
  box.querySelector(".result-head .timing").before(viewSwitch);
  return view;
}

// Shows the result of a tab, or the queries of its run
function showView(prefix, name) {
  const box = $(`${prefix}-result`);
  if (name === "queries") box.dataset.view = "queries";
  else delete box.dataset.view;
  for (const b of box.querySelectorAll(".queries-switch button")) b.setAttribute("aria-pressed", String(b.dataset.view === (name === "queries" ? "queries" : "result")));
}

// Starts the log of a run of a tab on its endpoint, shown in its result.
// `onStop`: when the user stops it, with the number of queries that wait for
// an answer.
function showEndpointLog(prefix, endpoint, onStop) {
  const view = queriesViewOf(prefix);
  const box = $(`${prefix}-result`);
  const viewSwitch = box.querySelector(".queries-switch");
  viewSwitch.hidden = true;
  showView(prefix, "queries");
  let frame;
  const draw = (log) => {
    frame = undefined;
    if (currentLogs[prefix] !== log) return; // the tab runs again
    const running = log.end === undefined;
    let summary = logSummary(log);
    if (log.rudofCount !== undefined && log.rudofCount !== log.entries.length) {
      summary += ` ${t("demo.rudof-counted", { count: log.rudofCount })}`;
    }
    view.querySelector(".queries-summary").textContent = summary;
    view.querySelector(".queries-stop").hidden = !running;
    // The limits of rudof (the page sends the query of the SPARQL tab itself
    // when rudof cannot)
    const limits = endpointLimitsOf(endpoint);
    const strategy = (strategyOf(prefix) === "dereference" ? ` · ${t("demo.dereference")}` : "") + shaclFetchText(prefix);
    view.querySelector(".queries-limits span").textContent = rudofEndpoints
      ? t("demo.limits", { limits: limitsText(limits, { parts: limitsOfTab(prefix), owner: knownEndpoints.find(([, url]) => url === endpointUrlOf(endpoint))?.[0] ?? endpointName(endpoint) }) }) + strategy
      : t("demo.page-sends-query");
    view.querySelector(".queries-options").hidden = !rudofEndpoints;
    // The request that has the focus keeps it
    const focused = view.contains(document.activeElement) ? document.activeElement.dataset?.n : undefined;
    view.querySelector(".queries-table").replaceChildren(renderQueries(document, log));
    if (focused !== undefined) view.querySelector(`tr.query-row[data-n="${focused}"]`)?.focus();
    viewSwitch.querySelector('[data-view="queries"]').textContent = `Queries (${log.entries.length})`;
    if (running && box.dataset.kind === "running") box.querySelector(".timing").textContent = logTime(log);
  };
  const log = startLog(endpointUrlOf(endpoint), {
    onChange: (l) => {
      frame ??= requestAnimationFrame(() => draw(l));
    },
  });
  currentLogs[prefix] = log;
  // The time, while it waits
  const ticker = setInterval(() => log.end === undefined && draw(log), 500);
  view.querySelector(".queries-stop").onclick = () => {
    const waiting = log.entries.filter((e) => e.millis === undefined).length;
    // rudof goes on until it gives up (log.finish), without sending requests
    log.stop();
    clearInterval(ticker);
    viewSwitch.hidden = false;
    onStop(waiting);
  };
  const finish = log.finish;
  log.finish = () => {
    clearInterval(ticker);
    finish();
    if (currentLogs[prefix] !== log) return;
    draw(log);
    // Then the result (the queries, when the user stopped the run), and the
    // switch between them
    viewSwitch.hidden = false;
    if (!log.stopped) showView(prefix, "result");
  };
  draw(log);
  return log;
}

// The limits that apply to the requests of a tab. The SPARQL tab sends one
// query. SHACL gets the data as its settings tell (shaclFetchText). The nodes
// of a query are the nodes of a shape map, and dereferencing gets them one at
// a time.
function limitsOfTab(prefix) {
  if (prefix === "sparql" || prefix === "shacl") return ["interval"];
  if (strategyOf(prefix) === "dereference") return ["interval", "concurrent"];
  return ["interval", "concurrent", "nodes"];
}

// How SHACL gets the data of the endpoint (the settings of [shacl])
function shaclFetchText(prefix) {
  if (prefix !== "shacl") return "";
  const shacl = settingsConfig(settings).shacl ?? {};
  if (shacl.fetch_strategy !== "by-shape") return ` · ${t("demo.shacl-node-by-node")}`;
  return ` · ${t("demo.shacl-by-shape", { nodes: shacl.prefetch_batch_size ?? 50, depth: shacl.prefetch_max_rounds ?? 16 })}`;
}

function hideEndpointLog(prefix) {
  delete currentLogs[prefix];
  const box = $(`${prefix}-result`);
  showView(prefix, "result");
  const viewSwitch = box.querySelector(".queries-switch");
  if (viewSwitch) viewSwitch.hidden = true;
}

async function run(prefix) {
  if (!rudofModule || crashed) return;
  const { validate, serialize } = validators[prefix];
  const token = (running[prefix] = {});
  // A stopped run of the tab ends first (at most STOPPING_WAIT): its
  // requests and those of the new run cannot be told apart
  const previous = currentLogs[prefix];
  if (previous && isStopping(previous)) {
    showResult(prefix, { verdict: t("demo.stopping-previous"), kind: "running", output: "" });
    await Promise.race([previous.finished, new Promise((resolve) => setTimeout(resolve, STOPPING_WAIT))]);
    if (running[prefix] !== token) return;
  }
  // A run on an endpoint has its log
  // (with rudof with endpoints, or the SPARQL tab, which sends the query)
  const endpoint = ENDPOINT_TABS.includes(prefix) && (rudofEndpoints || prefix === "sparql") && endpointOf(prefix);
  const log = endpoint
    ? showEndpointLog(prefix, endpoint, (waiting) => {
        if (running[prefix] !== token) return;
        running[prefix] = {};
        delete last[prefix];
        showResult(prefix, {
          verdict: t("endpoint.stopped"),
          kind: "error",
          output: waiting ? t("demo.run-stopped-waiting", { endpoint: endpointName(endpoint), count: waiting }) : t("demo.run-stopped", { endpoint: endpointName(endpoint) }),
        });
        updateConvertButtons();
      })
    : hideEndpointLog(prefix);
  try {
    // The inputs of the tab given by URLs (with the prefixes of its endpoint)
    const panel = $(`${prefix}-result`).closest('[role="tabpanel"]');
    if (urlInputsIn(panel).length) {
      showResult(prefix, { verdict: t("demo.reading-urls"), kind: "running", output: "" });
      const tab = prefix.split("-")[0];
      if (ENDPOINT_TABS.includes(tab) && endpointOf(tab)) await readEndpointPrefixes(endpointUrlOf(endpointOf(tab)));
      await readUrlInputs(document, panel);
      if (running[prefix] !== token) return;
    }
    if (endpoint) showResult(prefix, { verdict: t("demo.waiting-for", { endpoint: endpointName(endpoint) }), kind: "running", output: "" });
    // The limits of an endpoint that rudof knows are in its TOML file, read
    // with its prefixes
    if (endpoint && rudofEndpoints) {
      await readEndpointPrefixes(endpointUrlOf(endpoint));
      if (running[prefix] !== token) return;
    }
    let result = validate();
    if (result instanceof Promise) {
      if (!endpoint) showResult(prefix, { verdict: result.waiting ?? t("demo.waiting-endpoint"), kind: "running", output: "" });
      result = await result;
      if (running[prefix] !== token) return;
    }
    // The session that ran on an endpoint has the results now, and the
    // number of requests it sent (rudof cannot say it while it waits)
    if (log && result.session?.requestCount) log.rudofCount = Number(result.session.requestCount());
    if (result.session) {
      sessions[prefix] = result.session;
      delete result.session;
    }
    last[prefix] = result;
    last[prefix].verdict += expectation(prefix, last[prefix].kind);
    const output = serialize();
    showResult(prefix, { ...last[prefix], output });
  } catch (e) {
    if (running[prefix] !== token) return;
    delete last[prefix];
    showError(prefix, e, emptyInputsHint($(`${prefix}-result`).closest('[role="tabpanel"]')));
  } finally {
    if (prefix === "shacl") showShaclInferred();
    log?.finish();
  }
  updateConvertButtons();
  updatePermalink();
}

function reformat(prefix) {
  if (!last[prefix] || crashed) return;
  try {
    const output = validators[prefix].serialize();
    showResult(prefix, { ...last[prefix], output });
  } catch (e) {
    showError(prefix, e);
  }
  updateConvertButtons();
  updatePermalink();
}

for (const prefix of Object.keys(validators)) {
  $(`${prefix}-validate`).addEventListener("click", () => run(prefix));
  $(`${prefix}-result-format`).addEventListener("change", () => reformat(prefix));
  $(`panel-${prefix}`)?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run(prefix);
    }
  });
}

// ---------------------------------------------------------------------------
// Manifests
//
// ?manifestURL=<url> shows the examples of a manifest (see manifest.js) above
// the tabs. ?example=<n> loads the example number n (from 1). It does not load
// it if the URL also has the inputs (a permalink of the example, possibly with
// changes). The page loads an example in the tab of its action (data,
// validate, query or schema). Then the example waits for the button of the tab
// (Validate, Run query, Convert). The page loads manifest.js and its YAML
// parser only at that time.

// The last example that the page loaded, and the text that it put in each
// input. While the inputs do not change, the page compares the result with the
// result that the manifest expects.
let loadedExample;
let choosing;

function manifestNote(parts, kind = "") {
  const note = $("manifest-note");
  note.className = `manifest-note ${kind}`.trim();
  note.replaceChildren(...parts);
  note.hidden = parts.length === 0;
}

const STATUS_MARKS = { conformant: "✓ ", nonconformant: "✗ " };

// The text of an example of a manifest, and its title
const manifestExampleText = (example) => `${STATUS_MARKS[example.status] ?? ""}${example.label}${example.unsupported ? ` ${t("demo.not-supported")}` : ""}`;
const exampleTitle = (example) =>
  example.unsupported ? `${t("manifest.this-example", { reason: example.unsupported })} ${example.hint ?? ""}`.trim() : (example.dataLabel ?? "");

function exampleOption(example) {
  const option = new Option(manifestExampleText(example), String(example.index));
  option.disabled = Boolean(example.unsupported);
  option.title = exampleTitle(example);
  return option;
}

// The examples that cannot be run, and why: below the list, closed until the
// user opens it. Each one has the reason, a hint, a link to the help page,
// and the entry as the demo read it.
function showProblems(examples) {
  const problems = examples.filter((e) => e.unsupported);
  const box = $("manifest-problems");
  box.hidden = problems.length === 0;
  if (!problems.length) return;
  box.querySelector("summary").textContent =
    t("demo.why-not-run", { count: problems.length });
  box.querySelector("ul").replaceChildren(
    ...problems.map((example) =>
      el(
        "li",
        { id: `manifest-problem-${example.index + 1}` },
        el("p", { className: "problem-title" }, el("strong", {}, example.label), ` (${[t("demo.entry", { n: example.index + 1 }), example.sections?.length && t("demo.in-sections", { sections: example.sections.join(" › ") }), example.group].filter(Boolean).join(", ")})`),
        el("p", { className: "problem-reason" }, t("manifest.this-example", { reason: example.unsupported })),
        el(
          "p",
          { className: "problem-hint" },
          example.hint ?? "",
          example.help ? " " : "",
          ...(example.help ? [el("a", { href: `help.html#${example.help}`, target: "_blank", rel: "noopener" }, t("header.help"))] : []),
        ),
        el("details", { className: "problem-source" }, el("summary", {}, t("demo.entry-in-manifest")), el("pre", {}, example.source)),
      ),
    ),
  );
}

async function loadManifest(manifestURL) {
  $("manifest").hidden = false;
  const link = $("manifest-link");
  link.textContent = manifestURL;
  // The page with only the manifest (choosing an example adds its inputs
  // to the URL), to start again from the list of examples
  const home = $("manifest-home");
  home.href = `${location.pathname}?${queryString([["manifestURL", manifestURL]])}`;
  home.title = t("demo.home-title", { url: home.href.replace(location.origin, "") });
  const select = $("manifest-examples");
  let manifest;
  let examples;
  let tree;
  try {
    const url = new URL(manifestURL, location.href).href;
    link.href = url;
    manifest = await import("./manifest.js");
    const text = await manifest.defaultFetchText(url);
    // Which rudof is loaded says whether examples can validate endpoints
    await rudofLoaded;
    tree = manifest.parseSections(text, url, { endpoints: rudofEndpoints });
    examples = tree.examples;
  } catch (e) {
    select.options[0].text = t("demo.no-examples");
    manifestNote([t("demo.cannot-load-manifest", { error: e.message ?? e })], "error");
    return;
  }
  showProblems(examples);
  const n = Number(params.get("example"));
  const first = Number.isInteger(n) && examples[n - 1] && !examples[n - 1].unsupported ? examples[n - 1] : undefined;
  if (tree.hasSections) {
    // The sections, which open and close, instead of the menu
    select.hidden = true;
    showSections(manifest, tree.tree, first);
  } else {
    const items = manifest.groupExamples(examples).flatMap(({ name, examples }) => {
      const options = examples.map(exampleOption);
      if (!name) return options;
      const group = el("optgroup", { label: name });
      group.append(...options);
      return [group];
    });
    select.replaceChildren(new Option(t("demo.choose-example", { examples: count(examples.length, "example") }), ""), ...items);
    select.disabled = false;
    select.addEventListener("change", () => {
      if (select.value) chooseExample(manifest, examples[Number(select.value)]);
    });
    if (first) select.value = String(first.index);
  }
  if (first && !hasState(params)) chooseExample(manifest, first);
}

// The examples of a manifest with sections, as a tree. A click on the title of
// a section opens or closes it. A click on an example loads it. The sections
// are closed, but those of the example of the URL.
function showSections(manifest, tree, chosen) {
  const box = $("manifest-sections");
  const examplesIn = (items) => items.reduce((n, item) => n + (item.example ? 1 : examplesIn(item.section.items)), 0);
  const itemOf = (item) => {
    if (item.example) {
      const example = item.example;
      const button = el(
        "button",
        { type: "button", className: "manifest-example", disabled: Boolean(example.unsupported) },
        manifestExampleText(example),
      );
      button.dataset.index = String(example.index);
      button.title = exampleTitle(example);
      button.addEventListener("click", () => {
        markChosen(example);
        chooseExample(manifest, example);
      });
      return el("li", {}, button);
    }
    const { title, comment, items } = item.section;
    const n = examplesIn(items);
    const details = el(
      "details",
      { className: "manifest-section" },
      el("summary", {}, el("span", { className: "section-title" }, title), el("span", { className: "section-count" }, count(n, "example"))),
    );
    if (comment) details.append(el("p", { className: "section-comment" }, comment));
    details.append(el("ul", {}, ...items.map(itemOf)));
    return el("li", {}, details);
  };
  const list = box.querySelector(".manifest-tree");
  list.replaceChildren(...tree.map(itemOf));
  // The example chosen: marked, and its sections open
  const markChosen = (example) => {
    for (const b of list.querySelectorAll(".manifest-example")) {
      const current = Boolean(example) && b.dataset.index === String(example.index);
      b.classList.toggle("chosen", current);
      if (current) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    }
    const button = example && list.querySelector(`.manifest-example[data-index="${example.index}"]`);
    for (let d = button?.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
  };
  markChosen(chosen);
  const all = (open) => () => {
    for (const d of list.querySelectorAll("details")) d.open = open;
  };
  $("manifest-expand").onclick = all(true);
  $("manifest-collapse").onclick = all(false);
  box.hidden = false;
}

// An example of action: generate in the Generate tab: its schema in its
// language, its configuration, and its entities and seed
async function chooseGenerateExample(example) {
  generateEntry = example;
  for (const name of ["entities", "seed"]) {
    if (example.inputs[name]?.text) $(`gen-${name}`).value = example.inputs[name].text;
  }
  // The language of the example (its tab, and the format of the editor)
  $("gen-language").value = GENERATE_TARGETS[example.language];
  $("gen-language").dispatchEvent(new Event("change"));
  await loadGenerateEntry();
}

// Puts the inputs of an example in the editors, and shows its tab.
async function chooseExample(manifest, example) {
  const token = (choosing = {});
  manifestNote([t("demo.loading-example", { example: example.label })]);
  let inputs;
  try {
    inputs = example.action === "generate" ? (await chooseGenerateExample(example), []) : await manifest.loadExample(example);
  } catch (e) {
    if (choosing === token) manifestNote([t("demo.cannot-load-named", { example: example.label, error: e.message ?? e })], "error");
    return;
  }
  if (choosing !== token) return; // another example was chosen meanwhile
  // The prefix of the ids of the tab, and the selects to set before the
  // inputs. The Schema tab has a target for each language.
  const { tab, validator = example.target, selects = {} } = manifest.TARGETS[example.target];
  for (const [id, value] of Object.entries(selects)) {
    $(id).value = value;
    $(id).dispatchEvent(new Event("change"));
  }
  for (const { textarea, text, formatSelect, format } of inputs) {
    const select = formatSelect && $(formatSelect);
    if (select && [...select.options].some((o) => o.value === format)) {
      select.value = format;
      // The editor highlights the text in its format
      select.dispatchEvent(new Event("change"));
    }
    setInputText(textarea, text);
  }
  showEndpointUse();
  // The result of the inputs before is not the result of these. The result
  // of a conversion stays next to its input, and waits for the button again.
  delete last[validator];
  const box = $(`${validator}-result`);
  if (box.classList.contains("converted")) {
    showResult(validator, { verdict: t("demo.press", { button: $(`${validator}-validate`).textContent }), output: "" });
    delete box.dataset.kind;
    updateConvertButtons();
  } else {
    box.hidden = true;
  }
  // The data of the example replaces the RDF data added to the tab
  if (DATA_TABS.includes(validator)) clearExtraData(validator);
  const endpointData = $(`${validator}-endpoint-data`);
  if (endpointData) endpointData.checked = false;
  loadedExample = { example, validator, texts: inputs.map(({ textarea }) => [textarea, $(textarea).value]) };

  const url = new URL(location.href);
  url.searchParams.set("example", String(example.index + 1));
  url.hash = tab;
  history.replaceState(null, "", url);
  selectTabFromHash();
  updatePermalink();

  const parts = [];
  if (example.status) {
    parts.push(el("span", { className: "expected", textContent: `Expected: ${example.status}.` }), " ");
  }
  if (example.comment) parts.push(example.comment);
  for (const note of example.notes) parts.push("\n", note);
  manifestNote(parts);
}

// Whether a validation gives the result the manifest expects, while the inputs
// are those of the example: appended to the verdict.
function expectation(prefix, kind) {
  const status = loadedExample?.example.status;
  if (!status || loadedExample.validator !== prefix) return "";
  if (loadedExample.texts.some(([id, text]) => $(id).value !== text)) return "";
  const result = kind === "ok" ? "conformant" : "nonconformant";
  return ` ${result === status ? t("demo.as-expected") : t("demo.expects", { status })}`;
}

if (params.has("manifestURL")) loadManifest(params.get("manifestURL"));

// ---------------------------------------------------------------------------
// Loading

// The dialog of the settings, once rudof can check them. Saving them gives
// the sessions the new configuration, and the endpoints of the settings to
// the menus.
function setupSettings() {
  settingsDialog = setupSettingsDialog({
    dialog: $("settings"),
    opener: $("settings-open"),
    badge: $("settings-badge"),
    getSettings: () => settings,
    preview: (s) => configWithSettings(BASE_CONFIG, s),
    check: (s) => rudofModule.RudofConfig.fromToml(configWithSettings(BASE_CONFIG, s)),
    onSave: (s) => {
      settings = s;
      settingsStamp += 1;
      saveSettings(storageOrNone(), s);
      refreshKnownEndpoints();
      // The options of the diagrams can have changed
      showLayoutMenus();
      for (const box of [...shownDiagrams.keys()]) redrawDiagram(box);
    },
  });
  $("settings-open").disabled = false;
  for (const prefix of ENDPOINT_TABS) $(`${prefix}-endpoint-options`).addEventListener("click", () => settingsDialog.open("endpoints"));
}

// A module of rudof, initialized
async function loadRudof(url) {
  const module = await import(/* @vite-ignore */ url);
  await module.default();
  return module;
}

// The URL of the module of rudof that the page uses, and the times it was
// loaded again
let rudofUrl;
let restarts = 0;

// The status of rudof when it is ready
const readyText = (version) => (rudofEndpoints ? t("demo.ready-with-endpoints", { version }) : t("demo.ready", { version }));

// Loads a new instance of rudof after a crash. The same URL with a different
// fragment is a different module, with its own WebAssembly memory. Its files
// come from the cache. The sessions and the results of the old one are
// dropped.
async function restartRudof() {
  for (const b of document.querySelectorAll('button[id$="-validate"]')) b.disabled = true;
  setStatus("loading", t("demo.reloading"));
  try {
    restarts += 1;
    const module = await loadRudof(`${rudofUrl}#restart-${restarts}`);
    module.setFetch?.(pageFetch);
    rudofModule = module;
    for (const name of Object.keys(sessions)) delete sessions[name];
    for (const prefix of Object.keys(last)) delete last[prefix];
    crashed = false;
    setStatus("ready", `${readyText(new rudofModule.Rudof().getVersion())} ${t("demo.loaded-again")}`);
    for (const b of document.querySelectorAll('button[id$="-validate"]')) b.disabled = false;
  } catch (e) {
    console.error(e);
    setStatus("error", t("demo.reload-page"));
  }
  updateConvertButtons();
}

try {
  let url = RUDOF_ENDPOINTS_MODULE;
  if (HAS_JSPI) {
    try {
      rudofModule = await loadRudof(url);
    } catch (e) {
      endpointsError = `${e.name ?? "Error"}: ${e.message ?? e}`;
      console.warn(`rudof with endpoints could not be loaded from ${url}:`, e);
    }
  }
  if (!rudofModule) {
    url = RUDOF_MODULE;
    rudofModule = await loadRudof(url);
  }
  rudofUrl = url;
  rudofEndpoints = typeof rudofModule.Rudof.prototype.useEndpoint === "function";
  // The requests of rudof to endpoints are logged (endpoint-log.js)
  rudofModule.setFetch?.(pageFetch);
  // The version reported by the loaded module, not the one requested
  const version = new rudofModule.Rudof().getVersion();
  setStatus("ready", readyText(version));
  // About says the version of rudof that the page uses
  $("about-rudof-version").textContent = rudofEndpoints ? t("demo.version-with-endpoints", { version }) : version;
  $("status").title = t("demo.loaded-from", { url }) + (endpointsError ? `\n${t("demo.endpoints-not-loaded", { error: endpointsError })}` : "");
  for (const b of document.querySelectorAll('button[id$="-validate"]')) b.disabled = false;
  setupEndpoints();
  setupSettings();
} catch (e) {
  console.error(e);
  setStatus("error", t("demo.cannot-load-rudof", { error: e.message ?? e }));
} finally {
  markRudofLoaded();
}
