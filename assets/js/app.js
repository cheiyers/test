(function () {
  const PDFJS_BASE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/";
  const pdfjsLib = window["pdfjs-dist/build/pdf"] || window.pdfjsLib;
  if (pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + "build/pdf.worker.min.js";
  }

  const PARENT_FIELDS = [
    { id: "po", label: "PO" },
    { id: "purchaseOrderNo", label: "\u91c7\u8d2d\u8ba2\u5355\u53f7" },
    { id: "vendor", label: "\u4f9b\u5e94\u5546" },
    { id: "date", label: "\u8ba2\u5355\u65e5\u671f" },
    { id: "pos", label: "Pos" },
    { id: "material", label: "\u7269\u6599" },
    { id: "description", label: "\u63cf\u8ff0" },
    { id: "remarks", label: "\u5907\u6ce8\u680f" },
    { id: "arrDate", label: "\u5230\u8d27\u65e5" },
    { id: "qty", label: "\u6570\u91cf" },
    { id: "price", label: "\u5355\u4ef7" },
    { id: "amount", label: "\u91d1\u989d" },
    { id: "totalAmount", label: "\u5408\u8ba1\u4ef7\u683c" },
    { id: "salesOrderRef", label: "\u9500\u552e\u8ba2\u5355" },
    { id: "projectRef", label: "\u9879\u76ee\u53f7" },
    { id: "shippingInstruction", label: "\u53d1\u8d27\u8bf4\u660e" },
    { id: "rushFlag", label: "\u50ac\u8d27" },
    { id: "rushNote", label: "\u50ac\u8d27\u8bf4\u660e" },
    { id: "brand", label: "\u54c1\u724c" },
    { id: "rev", label: "REV" },
    { id: "page", label: "\u9875\u7801" },
    { id: "category", label: "\u7c7b\u522b" },
  ];
  const BOM_FIELDS = [
    { id: "bomPos", label: "\u5b50\u4ef6Pos" },
    { id: "bomMaterial", label: "\u5b50\u4ef6\u7269\u6599" },
    { id: "bomQty", label: "\u5b50\u4ef6\u6570\u91cf" },
    { id: "bomDescription", label: "\u5b50\u4ef6\u63cf\u8ff0" },
    { id: "remarkA", label: "\u5907\u6ce8 A" },
    { id: "remarkB", label: "\u5907\u6ce8 B" },
    { id: "remarkC", label: "\u5907\u6ce8 C" },
    { id: "remarkD", label: "\u5907\u6ce8 D" },
  ];
  const DEFAULT_PARENT = [
    "po",
    "purchaseOrderNo",
    "pos",
    "material",
    "description",
    "remarks",
    "arrDate",
    "qty",
    "price",
    "amount",
    "totalAmount",
    "salesOrderRef",
    "projectRef",
    "shippingInstruction",
    "rushFlag",
  ];
  const DEFAULT_BOM = BOM_FIELDS.map((f) => f.id);
  const DEFAULT_KEYWORDS = [
    "\u8f7f\u5185\u51c0\u9ad8",
    "\u8f7f\u53a2\u5bbd\u5ea6",
    "\u8f7f\u53a2\u6df1\u5ea6",
    "\u989d\u5b9a\u8f7d\u91cd",
    "Wire Length",
    "\u540a\u9876\u6750\u6599",
  ];

  const state = {
    docs: [],
    extractKeywords: DEFAULT_KEYWORDS.slice(),
    filterKeyword: "",
    expanded: new Set(),
    source: "demo",
    selectedCategories: new Set(),
    knownCategories: new Set(),
    selectedParentFields: new Set(DEFAULT_PARENT),
    selectedBomFields: new Set(DEFAULT_BOM),
    selectedBomDescs: [],
    viewMode: "nested",
    columnRules: {},
    activeCol: "p:material",
    displayPresets: [],
    activePresetId: "",
    exportMap: window.ExportMap ? ExportMap.normalize({}) : { enabled: false, fileName: "kone-po-selected", columns: [] },
    exportMapPresets: [],
    activeExportMapId: "",
    lastFormulaId: "",
    matCodes: "",
    bomTemplateRaw: null,
    bomTemplateMeta: null,
    jutongMapping: null,
    jutongPresets: [],
    activeJutongPresetId: "",
    jutongWbBuffer: null,
    jutongWbName: "",
  };

  const $ = (sel) => document.querySelector(sel);
  const PREFS_KEY = "kone-po-select-v1";
  const MAP_KEY = "kone-po-export-map-v1";
  const BOM_TPL_KEY = "kone-po-bom-template-v1";
  const JUTONG_MAP_KEY = "kone-po-jutong-map-v1";
  const JUTONG_XLSM = "data/jutong-xinguobiao.xlsm";

  function applyMapPack(pack, opts) {
    if (!window.ExportMap || !pack) return { added: 0, kept: 0 };
    opts = opts || {};
    const unpacked = ExportMap.unpackConfig(pack);
    const incomingCols = unpacked.exportMap && unpacked.exportMap.columns ? unpacked.exportMap.columns.length : 0;
    const haveCols = state.exportMap && state.exportMap.columns && state.exportMap.columns.length;
    if (incomingCols && (!opts.merge || !haveCols || opts.replaceMap)) {
      state.exportMap = unpacked.exportMap;
    }
    let added = 0;
    let kept = 0;
    if (unpacked.presets.length) {
      if (opts.replace) {
        state.exportMapPresets = unpacked.presets;
        added = unpacked.presets.length;
      } else {
        const merged = ExportMap.mergePresets(state.exportMapPresets, unpacked.presets);
        state.exportMapPresets = merged.list;
        added = merged.added;
        kept = merged.kept;
      }
    }
    if (unpacked.activeId) {
      const hit = state.exportMapPresets.find((p) => p.id === unpacked.activeId);
      if (hit) state.activeExportMapId = hit.id;
    }
    return { added, kept, incomingCols };
  }

  function currentMapPack() {
    if (!window.ExportMap) return null;
    return ExportMap.packConfig(state.exportMap, state.exportMapPresets, state.activeExportMapId);
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p.parentFields)) state.selectedParentFields = new Set(p.parentFields);
        if (Array.isArray(p.bomFields)) state.selectedBomFields = new Set(p.bomFields);
        if (Array.isArray(p.bomDescs)) {
          state.selectedBomDescs = p.bomDescs.filter((x) => typeof x === "string" && x);
        }
        if (Array.isArray(p.keywords)) state.extractKeywords = p.keywords;
        if (p.viewMode) state.viewMode = p.viewMode;
        if (p.columnRules && typeof p.columnRules === "object") state.columnRules = p.columnRules;
        if (p.activeCol) state.activeCol = p.activeCol;
        if (Array.isArray(p.displayPresets)) state.displayPresets = p.displayPresets;
        if (typeof p.activePresetId === "string") state.activePresetId = p.activePresetId;
        if (p.exportMap && window.ExportMap) state.exportMap = ExportMap.normalize(p.exportMap);
        if (Array.isArray(p.exportMapPresets)) state.exportMapPresets = p.exportMapPresets;
        if (typeof p.activeExportMapId === "string") state.activeExportMapId = p.activeExportMapId;
      }
    } catch (e) {}
    try {
      const mapRaw = localStorage.getItem(MAP_KEY);
      if (mapRaw) applyMapPack(JSON.parse(mapRaw), { merge: true });
    } catch (e) {}
    try {
      const bomRaw = localStorage.getItem(BOM_TPL_KEY);
      if (bomRaw) {
        const pack = JSON.parse(bomRaw);
        if (pack && pack.bomRows) {
          state.bomTemplateRaw = pack;
          state.bomTemplateMeta = pack.meta || { fileName: pack.fileName || "" };
        }
      }
    } catch (e) {}
    try {
      const mapRaw = localStorage.getItem(JUTONG_MAP_KEY);
      if (mapRaw) applyJutongPack(JSON.parse(mapRaw));
    } catch (e) {}
  }

  function prefsPayload() {
    return {
      parentFields: [...state.selectedParentFields],
      bomFields: [...state.selectedBomFields],
      bomDescs: state.selectedBomDescs.slice(),
      keywords: state.extractKeywords,
      viewMode: state.viewMode,
      columnRules: state.columnRules,
      activeCol: state.activeCol,
      displayPresets: state.displayPresets,
      activePresetId: state.activePresetId,
      exportMap: state.exportMap,
      exportMapPresets: state.exportMapPresets,
      activeExportMapId: state.activeExportMapId,
    };
  }

  function savePrefs() {
    const pack = currentMapPack();
    try {
      if (pack) localStorage.setItem(MAP_KEY, JSON.stringify(pack));
    } catch (err) {
      try {
        if (pack && pack.exportMap) {
          pack.exportMap.prefixRows = [];
          localStorage.setItem(MAP_KEY, JSON.stringify(pack));
        }
      } catch (e2) {}
    }
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefsPayload()));
    } catch (err) {
      try {
        const slim = prefsPayload();
        if (slim.exportMap) slim.exportMap.prefixRows = [];
        localStorage.setItem(PREFS_KEY, JSON.stringify(slim));
      } catch (e2) {
        toast("本机存不下完整配置，请点「导出映射配置」另存 JSON");
      }
    }
  }

  async function restoreBundledMap() {
    if (!window.ExportMap) return;
    if ((state.exportMap.columns && state.exportMap.columns.length) || state.exportMapPresets.length) return;
    try {
      const res = await fetch("data/export-map.json");
      if (!res.ok) return;
      const pack = await res.json();
      applyMapPack(pack, { merge: true });
      if (!ExportMap.hasMapping(state.exportMap) && !state.exportMapPresets.length) return;
      savePrefs();
    } catch (e) {}
  }

  function fmtMoney(v) {
    const n = Number(String(v ?? "").replace(/,/g, ""));
    if (Number.isNaN(n)) return v || "";
    return n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function setDocs(docs, source) {
    state.docs = KonePoParser.normalizeDocs(docs || []);
    state.source = source;
    state.expanded = new Set();
    const { list } = KonePoParser.collectCategories(state.docs);
    const ids = list.map((c) => c.id);
    if (!state.knownCategories.size) {
      state.selectedCategories = new Set(ids);
    } else {
      ids.forEach((id) => {
        if (!state.knownCategories.has(id)) state.selectedCategories.add(id);
      });
    }
    state.knownCategories = new Set(ids);
  }

  async function loadDemo() {
    const res = await fetch("data/demo.json");
    if (!res.ok) throw new Error("demo.json missing");
    setDocs(await res.json(), "demo");
    render();
  }

  async function pdfToWords(file) {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({
      data: buf,
      cMapUrl: PDFJS_BASE + "cmaps/",
      cMapPacked: true,
      standardFontDataUrl: PDFJS_BASE + "standard_fonts/",
    }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const words = content.items
        .filter((it) => it.str && String(it.str).trim())
        .map((it) => ({
          text: String(it.str).trim(),
          x: it.transform[4],
          y: viewport.height - it.transform[5],
          w: it.width || 0,
          h: it.height || 0,
        }));
      pages.push({ words, width: viewport.width, height: viewport.height });
      setProgress(i / pdf.numPages, file.name + "  " + i + "/" + pdf.numPages);
    }
    return pages;
  }

  async function parseFiles(fileList) {
    const files = [...fileList].filter((f) => /\.pdf$/i.test(f.name));
    if (!files.length) {
      toast("\u8bf7\u9009\u62e9 PDF \u6587\u4ef6");
      return;
    }
    $("#progressWrap").hidden = false;
    const docs = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgress(0, "\u8bc6\u522b " + file.name);
        const pages = await pdfToWords(file);
        docs.push(KonePoParser.parseDocument(file.name, pages));
      }
      setDocs(docs, "upload");
      render();
      const n = docs.reduce((s, d) => s + d.itemCount, 0);
      toast("\u5df2\u8bc6\u522b " + files.length + " \u4efd PO\uff0c\u5171 " + n + " \u884c");
    } catch (err) {
      console.error(err);
      toast("\u8bc6\u522b\u5931\u8d25\uff1a" + (err.message || err));
    } finally {
      $("#progressWrap").hidden = true;
    }
  }

  function setProgress(ratio, label) {
    $("#progressBar").style.width = Math.round(ratio * 100) + "%";
    $("#progressLabel").textContent = label || "";
  }

  function parentValue(doc, item, fieldId) {
    const h = doc.header || {};
    switch (fieldId) {
      case "po":
        return h.poNumber || "";
      case "purchaseOrderNo":
        return h.purchaseOrderNo || "";
      case "vendor":
        return h.vendorName || "";
      case "date":
        return h.date || "";
      case "pos":
        return item.pos || "";
      case "material":
        return item.material || "";
      case "description":
        return item.description || "";
      case "remarks": {
        const specs = item.specs || [];
        return specs
          .filter((s) => /备注/.test(String((s && s.key) || "") + String((s && s.code) || "")))
          .map((s) => [s.value, s.code].filter(Boolean).join(" "))
          .join("");
      }
      case "arrDate":
        return item.arrDate || "";
      case "qty":
        return item.qty != null ? item.qty + " " + (item.unit || "") : "";
      case "price":
        return item.price || "";
      case "amount":
        return item.amount || "";
      case "totalAmount":
        return h.totalAmount || (doc.sumAmount != null && doc.sumAmount !== "" ? String(doc.sumAmount) : "");
      case "salesOrderRef":
        return item.salesOrderRef || "";
      case "projectRef":
        return item.projectRef || "";
      case "shippingInstruction":
        return item.shippingInstruction || "";
      case "rushFlag":
        return (doc.header && doc.header.rushFlag) || "";
      case "rushNote":
        return (doc.header && doc.header.rushNote) || "";
      case "brand":
        return (doc.header && doc.header.brand) || "";
      case "rev":
        return item.rev || "";
      case "page":
        return item.page || "";
      case "category":
        return (item.family && item.family.name) || "";
      default:
        return "";
    }
  }

  function bomValue(bom, fieldId) {
    const rf = (bom && bom.remarkFields) || {};
    switch (fieldId) {
      case "bomPos":
        return bom.pos || "";
      case "bomMaterial":
        return bom.material || "";
      case "bomQty":
        return ((bom.qty || "") + " " + (bom.unit || "")).trim();
      case "bomDescription":
        return bom.description || "";
      case "remarkA":
        return rf.A || "";
      case "remarkB":
        return rf.B || "";
      case "remarkC":
        return rf.C || "";
      case "remarkD":
        return rf.D || "";
      default:
        return "";
    }
  }

  function visibleParents() {
    const filter = state.filterKeyword.trim().toLowerCase();
    const rows = [];
    state.docs.forEach((doc, di) => {
      (doc.items || []).forEach((item, ii) => {
        const cid = item.categoryId || KonePoParser.categoryId(item);
        if (!state.selectedCategories.has(cid)) return;
        if (filter) {
          const blob = KonePoParser.itemSearchBlob(item, doc.header);
          const bomBlob = (item.bom || [])
            .map((b) => [b.material, b.description, JSON.stringify(b.remarkFields || {})].join(" "))
            .join(" ");
          if (!(blob + " " + bomBlob).toLowerCase().includes(filter)) return;
        }
        rows.push({ doc, item, di, ii, key: di + ":" + ii });
      });
    });
    return rows;
  }

  function displayRows() {
    const parents = visibleParents();
    if (state.viewMode !== "flat") {
      return parents.map((p) => Object.assign({ kind: "parent" }, p));
    }
    const out = [];
    parents.forEach((p) => {
      const bom = p.item.bom || [];
      if (!bom.length) {
        out.push(Object.assign({ kind: "parent" }, p));
        return;
      }
      bom.forEach((b, bi) => {
        out.push(Object.assign({ kind: "bom", bom: b, bi, key: p.key + ":b" + bi }, p));
      });
    });
    return out;
  }

  function selectedParentFieldDefs() {
    return PARENT_FIELDS.filter((f) => state.selectedParentFields.has(f.id));
  }

  function selectedBomFieldDefs() {
    return BOM_FIELDS.filter((f) => state.selectedBomFields.has(f.id));
  }

  function columnOptions() {
    const opts = [];
    selectedParentFieldDefs().forEach((f) => opts.push({ key: "p:" + f.id, label: f.label, kind: "parent" }));
    selectedBomFieldDefs().forEach((f) =>
      opts.push({ key: "b:" + f.id, label: "\u5b50\u4ef6\u00b7" + f.label, kind: "bom" })
    );
    state.extractKeywords.forEach((k) => opts.push({ key: "k:" + k, label: k, kind: "kw" }));
    state.selectedBomDescs.forEach((d) =>
      opts.push({ key: "bd:" + d, label: "\u5b50\u4ef6\u00b7" + d, kind: "bomdesc" })
    );
    return opts;
  }

  function mapColumnOptions() {
    const opts = columnOptions();
    state.selectedBomDescs.forEach((d) => {
      BOM_FIELDS.forEach((f) => {
        opts.push({
          key: "bd:" + d + "::" + f.id,
          label: "\u5b50\u4ef6\u00b7" + d + "\u00b7" + f.label,
          kind: "bomdesc-field",
          desc: d,
          field: f.id,
        });
      });
    });
    return opts;
  }

  function splitBomDescKey(colKey) {
    const rest = String(colKey || "").slice(3);
    const parts = String(rest || "").split("::");
    return {
      desc: parts[0] || "",
      field: parts[1] || "",
      index: parts[2] ? Number(parts[2]) || 0 : 0,
    };
  }

  function resolveSourceKey(name) {
    const want = String(name == null ? "" : name).trim();
    if (!want) return "";
    if (/^(p|b|k):/.test(want) || want.indexOf("bd:") === 0 || want.indexOf("bm:") === 0 || want.indexOf("bk:") === 0)
      return want;
    const opts = mapColumnOptions();
    const exact = opts.find((o) => o.key === want || o.label === want);
    if (exact) return exact.key;
    const parent = PARENT_FIELDS.find((f) => f.id === want || f.label === want);
    if (parent) return "p:" + parent.id;
    const bom = BOM_FIELDS.find((f) => f.id === want || f.label === want || f.label === "\u5b50\u4ef6\u00b7" + want);
    if (bom) return "b:" + bom.id;
    if ((state.extractKeywords || []).indexOf(want) >= 0) return "k:" + want;
    const descHit = (state.selectedBomDescs || []).find((d) => d === want || "\u5b50\u4ef6\u00b7" + d === want);
    if (descHit) return "bd:" + descHit;
    return want;
  }

  function processValue(colKey, raw) {
    return ColumnTransform.applyPipeline(raw, (state.columnRules && state.columnRules[colKey]) || []);
  }

  function cellHtml(colKey, raw, extraClass) {
    const shown = processValue(colKey, raw);
    const changed = String(shown) !== String(raw == null ? "" : raw);
    const cls = [extraClass || "", changed ? "changed" : ""].filter(Boolean).join(" ");
    const title = changed ? "\u539f\u59cb\uff1a" + String(raw) : "";
    return `<td class="${cls}" title="${escapeHtml(title)}">${escapeHtml(shown)}</td>`;
  }

  function thHtml(label, colKey, extraClass) {
    const n = (state.columnRules[colKey] || []).length;
    const mark = n ? `<span class="rule-dot">${n}</span>` : "";
    const on = state.activeCol === colKey ? " active" : "";
    return `<th class="col-th ${extraClass || ""}${on}" data-col="${escapeHtml(colKey)}">${escapeHtml(
      label
    )}${mark}</th>`;
  }

  function rawFromRow(row, colKey) {
    if (colKey.startsWith("p:")) return parentValue(row.doc, row.item, colKey.slice(2));
    if (colKey.startsWith("b:")) {
      if (row.kind === "bom" && row.bom) return bomValue(row.bom, colKey.slice(2));
      if (row.item && row.item.bom && row.item.bom[0]) return bomValue(row.item.bom[0], colKey.slice(2));
      return "";
    }
    if (colKey.startsWith("k:")) return KonePoParser.specValueForKeyword(row.item, colKey.slice(2));
    if (colKey.startsWith("bd:")) {
      const parsed = splitBomDescKey(colKey);
      return KonePoParser.bomDescValue(row.item, parsed.desc, parsed.field, parsed.index);
    }
    if (colKey.startsWith("bm:")) {
      const parsed = splitBomDescKey(colKey);
      return KonePoParser.bomMaterialValue(row.item, parsed.desc, parsed.field, parsed.index);
    }
    if (colKey.startsWith("bk:")) {
      const parsed = splitBomDescKey(colKey);
      const keys = parsed.desc.split(/\|\|/).map((s) => s.trim()).filter(Boolean);
      return KonePoParser.bomKeywordValue(row.item, keys, parsed.field, parsed.index);
    }
    return "";
  }

  function sampleRaws(colKey, limit) {
    limit = limit || 6;
    const rows = displayRows();
    const out = [];
    for (let i = 0; i < rows.length && out.length < limit; i++) {
      const raw = rawFromRow(rows[i], colKey);
      if (!out.includes(raw)) out.push(raw);
    }
    return out.length ? out : [""];
  }

  function ensureActiveCol() {
    const opts = columnOptions();
    if (!opts.length) return;
    if (!opts.some((o) => o.key === state.activeCol)) state.activeCol = opts[0].key;
  }

  function inp(i, field, value, placeholder, wide) {
    return `<label class="${wide ? "wide" : ""}">${escapeHtml(placeholder || field)}
      <input data-idx="${i}" data-field="${field}" value="${escapeHtml(value == null ? "" : value)}" /></label>`;
  }

  function stepFields(step, i) {
    switch (step.type) {
      case "replace":
        return `<div class="step-grid">${inp(i, "find", step.find, "\u67e5\u627e")}${inp(i, "to", step.to, "\u66ff\u6362\u4e3a")}
          <label><input type="checkbox" data-idx="${i}" data-field="all" ${
            step.all === false ? "" : "checked"
          } /> \u5168\u90e8\u66ff\u6362</label>
          <label><input type="checkbox" data-idx="${i}" data-field="regex" ${
            step.regex ? "checked" : ""
          } /> \u6b63\u5219</label></div>`;
      case "extract":
        return `<div class="step-grid">${inp(i, "pattern", step.pattern, "\u6b63\u5219")}${inp(
          i,
          "group",
          step.group,
          "\u6355\u83b7\u7ec4\uff0c0=\u5168\u90e8"
        )}</div>`;
      case "split":
        return `<div class="step-grid">${inp(i, "sep", step.sep, "\u5206\u9694\u7b26")}${inp(
          i,
          "index",
          step.index,
          "\u7b2c\u51e0\u6bb5\uff081 \u8d77\uff09"
        )}</div>`;
      case "prefix":
      case "suffix":
      case "default":
        return `<div class="step-grid">${inp(i, "text", step.text, "\u6587\u672c", true)}</div>`;
      case "slice":
        return `<div class="step-grid">${inp(i, "from", step.from, "\u8d77\u59cb 1")}${inp(i, "to", step.to, "\u7ed3\u675f\u53ef\u7a7a")}</div>`;
      case "number":
        return `<div class="step-grid">${inp(i, "decimals", step.decimals, "\u5c0f\u6570\u4f4d\u53ef\u7a7a")}</div>`;
      case "date":
        return `<div class="step-grid">${inp(i, "format", step.format || "yyyy-mm-dd", "\u683c\u5f0f", true)}</div>`;
      case "map":
        return `<div class="step-grid"><label class="wide">\u6bcf\u884c \u539f\u503c -> \u65b0\u503c
          <textarea data-idx="${i}" data-field="table" rows="4">${escapeHtml(step.table || "")}</textarea></label></div>`;
      default:
        return "";
    }
  }

  function renderColumnProcessor() {
    ensureActiveCol();
    const sel = $("#colSelect");
    if (!sel) return;
    const opts = columnOptions();
    sel.innerHTML = opts
      .map((o) => {
        const n = (state.columnRules[o.key] || []).length;
        const mark = n ? " \u00b7 " + n + "\u6b65" : "";
        return `<option value="${escapeHtml(o.key)}" ${o.key === state.activeCol ? "selected" : ""}>${escapeHtml(
          o.label
        )}${mark}</option>`;
      })
      .join("");
    $("#colAddType").innerHTML = ColumnTransform.STEP_TYPES.map(
      (t) => `<option value="${t.id}">${escapeHtml(t.label)}</option>`
    ).join("");
    const steps = state.columnRules[state.activeCol] || [];
    $("#colSteps").innerHTML =
      steps
        .map((step, i) => {
          const typeLabel = (ColumnTransform.STEP_TYPES.find((t) => t.id === step.type) || {}).label || step.type;
          return `<article class="step-card"><header><strong>${i + 1}. ${escapeHtml(
            typeLabel
          )}</strong><button class="ghost" type="button" data-del="${i}">\u5220\u9664</button></header>${stepFields(
            step,
            i
          )}</article>`;
        })
        .join("") ||
      '<p class="muted">\u8fd9\u4e00\u5217\u8fd8\u6ca1\u6709\u5904\u7406\u6b65\u9aa4\u3002\u53ef\u6dfb\u52a0\u6b65\u9aa4\u6216\u70b9\u5e38\u7528\u6a21\u677f\u3002</p>';
    $("#colSteps").querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const list = state.columnRules[state.activeCol] || [];
        list.splice(Number(btn.dataset.del), 1);
        if (!list.length) delete state.columnRules[state.activeCol];
        else state.columnRules[state.activeCol] = list;
        savePrefs();
        render();
      });
    });
    $("#colSteps").querySelectorAll("[data-field]").forEach((el) => {
      el.addEventListener("input", () => {
        const list = state.columnRules[state.activeCol] || [];
        const step = list[Number(el.dataset.idx)];
        if (!step) return;
        if (el.type === "checkbox") step[el.dataset.field] = el.checked;
        else step[el.dataset.field] = el.value;
        savePrefs();
        renderPreviewOnly();
        renderTable();
      });
    });
    $("#colPresets").innerHTML = [
      { id: "split-so", label: "\u53d6 / \u524d\u4e00\u6bb5" },
      { id: "date-iso", label: "\u65e5\u671f \u2192 YYYY-MM-DD" },
      { id: "digits", label: "\u53ea\u7559\u6570\u5b57" },
      { id: "no-comma", label: "\u53bb\u5343\u5206\u4f4d" },
      { id: "trim", label: "\u53bb\u7a7a\u683c" },
    ]
      .map((p) => `<button class="suggest" type="button" data-preset="${p.id}">${p.label}</button>`)
      .join("");
    $("#colPresets").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
    });
    renderPreviewOnly();
  }

  function applyPreset(id) {
    const add = [];
    if (id === "split-so") add.push({ type: "split", sep: "/", index: 1 });
    if (id === "date-iso") add.push({ type: "date", format: "yyyy-mm-dd" });
    if (id === "digits") add.push({ type: "extract", pattern: "\\d+", group: 0 });
    if (id === "no-comma") add.push({ type: "replace", find: ",", to: "", all: true });
    if (id === "trim") add.push({ type: "trim" });
    if (!add.length) return;
    state.columnRules[state.activeCol] = (state.columnRules[state.activeCol] || []).concat(add);
    savePrefs();
    render();
  }

  function renderPreviewOnly() {
    const body = document.querySelector("#colPreview tbody");
    if (!body) return;
    body.innerHTML = sampleRaws(state.activeCol, 6)
      .map((raw) => {
        const shown = processValue(state.activeCol, raw);
        return `<tr><td class="mono">${escapeHtml(raw)}</td><td class="mono">${escapeHtml(shown)}</td></tr>`;
      })
      .join("");
  }

  function renderCategories() {
    const { families } = KonePoParser.collectCategories(state.docs);
    const box = $("#categoryList");
    if (!families.length) {
      box.innerHTML = '<p class="muted">\u5c1a\u65e0\u8bc6\u522b\u7ed3\u679c</p>';
      return;
    }
    box.innerHTML = families
      .map((fam) => {
        const allOn = fam.categories.every((c) => state.selectedCategories.has(c.id));
        const rows = fam.categories
          .map((c) => {
            const on = state.selectedCategories.has(c.id);
            const bom = c.bomCount
              ? ` \u00b7 ${c.bomCount} \u5b50\u4ef6`
              : "";
            return `<div class="cat-row">
              <input type="checkbox" data-cat="${escapeHtml(c.id)}" ${on ? "checked" : ""} />
              <label><code>${escapeHtml(c.material)}</code> ${escapeHtml(c.description)}
                <em>${c.count} \u884c${bom}</em></label>
            </div>`;
          })
          .join("");
        return `<div class="family">
          <div class="family-head">
            <input type="checkbox" data-family="${escapeHtml(fam.id)}" ${allOn ? "checked" : ""} />
            <div>${escapeHtml(fam.name)} <span>${fam.count} \u884c${
          fam.bomCount ? " \u00b7 " + fam.bomCount + " \u5b50\u4ef6" : ""
        }</span></div>
          </div>
          ${rows}
        </div>`;
      })
      .join("");
    box.querySelectorAll("input[data-cat]").forEach((el) => {
      el.addEventListener("change", () => {
        if (el.checked) state.selectedCategories.add(el.dataset.cat);
        else state.selectedCategories.delete(el.dataset.cat);
        render();
      });
    });
    box.querySelectorAll("input[data-family]").forEach((el) => {
      el.addEventListener("change", () => {
        const fam = families.find((f) => f.id === el.dataset.family);
        if (!fam) return;
        fam.categories.forEach((c) => {
          if (el.checked) state.selectedCategories.add(c.id);
          else state.selectedCategories.delete(c.id);
        });
        render();
      });
    });
  }

  function renderFieldPickers() {
    const parentBox = $("#parentFields");
    parentBox.innerHTML = PARENT_FIELDS.map((f) => {
      const on = state.selectedParentFields.has(f.id);
      return `<label><input type="checkbox" data-pf="${f.id}" ${on ? "checked" : ""} /> ${escapeHtml(
        f.label
      )}</label>`;
    }).join("");
    parentBox.querySelectorAll("input").forEach((el) => {
      el.addEventListener("change", () => {
        if (el.checked) state.selectedParentFields.add(el.dataset.pf);
        else state.selectedParentFields.delete(el.dataset.pf);
        savePrefs();
        render();
      });
    });

    const bomBox = $("#bomFields");
    bomBox.innerHTML = BOM_FIELDS.map((f) => {
      const on = state.selectedBomFields.has(f.id);
      return `<label><input type="checkbox" data-bf="${f.id}" ${on ? "checked" : ""} /> ${escapeHtml(
        f.label
      )}</label>`;
    }).join("");
    bomBox.querySelectorAll("input").forEach((el) => {
      el.addEventListener("change", () => {
        if (el.checked) state.selectedBomFields.add(el.dataset.bf);
        else state.selectedBomFields.delete(el.dataset.bf);
        savePrefs();
        render();
      });
    });

    document.querySelectorAll("input[name=viewMode]").forEach((el) => {
      el.checked = el.value === state.viewMode;
    });

    renderBomDescs();
    renderPresets();
  }

  function currentSnapshot() {
    return DisplayPresets.snapshot(state);
  }

  function applyPreset(id) {
    const preset = state.displayPresets.find((p) => p.id === id);
    if (!preset) return;
    DisplayPresets.apply(state, preset, state.knownCategories);
    state.activePresetId = id;
    savePrefs();
    render();
    toast("\u5df2\u5207\u6362\u5230\u300c" + preset.name + "\u300d");
  }

  function renderPresets() {
    const box = $("#presetList");
    if (!box) return;
    if (!state.displayPresets.length) {
      box.innerHTML = '<p class="muted">\u8fd8\u6ca1\u6709\u4fdd\u5b58\u7684\u65b9\u5f0f\u3002\u4e0b\u9762\u8f93\u5165\u540d\u79f0\u540e\u70b9\u300c\u6dfb\u52a0\u300d\u3002</p>';
      return;
    }
    const now = currentSnapshot();
    box.innerHTML = state.displayPresets
      .map((p) => {
        const on = state.activePresetId === p.id;
        const dirty = on && !DisplayPresets.sameSnapshot(now, p);
        return `<div class="preset-row ${on ? "on" : ""}" data-preset="${escapeHtml(p.id)}">
          <span class="name">${escapeHtml(p.name)}</span>
          ${dirty ? '<em class="dirty">\u5df2\u6539\u52a8</em>' : ""}
          <button type="button" data-del-preset="${escapeHtml(p.id)}" title="\u5220\u9664">\u00d7</button>
        </div>`;
      })
      .join("");
    box.querySelectorAll(".preset-row").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("[data-del-preset]")) return;
        applyPreset(row.dataset.preset);
      });
    });
    box.querySelectorAll("[data-del-preset]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.delPreset;
        state.displayPresets = DisplayPresets.removeById(state.displayPresets, id);
        if (state.activePresetId === id) state.activePresetId = "";
        savePrefs();
        render();
        toast("\u5df2\u5220\u9664\u8be5\u663e\u793a\u65b9\u5f0f");
      });
    });
  }

  function setBomDescSelected(desc, on) {
    const i = state.selectedBomDescs.indexOf(desc);
    if (on && i < 0) state.selectedBomDescs.push(desc);
    if (!on && i >= 0) state.selectedBomDescs.splice(i, 1);
  }

  function renderBomDescs() {
    const box = $("#bomDescList");
    if (!box) return;
    const list = KonePoParser.collectBomDescriptions(state.docs);
    if (!list.length) {
      box.innerHTML = '<p class="muted">\u5f53\u524d\u8ba2\u5355\u6ca1\u6709\u8bc6\u522b\u5230 BOM \u5b50\u4ef6\u63cf\u8ff0</p>';
      return;
    }
    box.innerHTML = list
      .map((c) => {
        const on = state.selectedBomDescs.includes(c.description);
        const mat = c.materials.length === 1 ? c.materials[0] : c.materials.length + " \u79cd\u7269\u6599";
        return `<div class="cat-row">
          <input type="checkbox" data-bdesc="${escapeHtml(c.description)}" ${on ? "checked" : ""} />
          <label><span>${escapeHtml(c.description)}</span>
            <em>${c.itemCount} \u884c \u00b7 ${escapeHtml(mat)}</em></label>
        </div>`;
      })
      .join("");
    box.querySelectorAll("input[data-bdesc]").forEach((el) => {
      el.addEventListener("change", () => {
        setBomDescSelected(el.dataset.bdesc, el.checked);
        savePrefs();
        render();
      });
    });
  }

  function renderKeywords() {
    const box = $("#keywordChips");
    box.innerHTML = state.extractKeywords
      .map(
        (k, i) =>
          `<span class="chip">${escapeHtml(k)}<button data-i="${i}" title="\u79fb\u9664">\u00d7</button></span>`
      )
      .join("");
    box.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.extractKeywords.splice(Number(btn.dataset.i), 1);
        savePrefs();
        render();
      });
    });

    const keys = KonePoParser.collectSpecKeys(state.docs);
    const sug = $("#suggestedKeys");
    if (!keys.length) {
      sug.innerHTML = "";
      return;
    }
    sug.innerHTML =
      `<span class="hint">\u6587\u6863\u4e2d\u7684\u89c4\u683c\uff0c\u70b9\u51fb\u52a0\u5165\u5217\uff1a</span>` +
      keys
        .map((k) => {
          const active = state.extractKeywords.some((x) => x === k.key);
          return `<button class="suggest ${active ? "on" : ""}" data-key="${escapeHtml(k.key)}">${escapeHtml(
            k.key
          )} <em>${k.count}</em></button>`;
        })
        .join("");
    sug.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.key;
        if (!state.extractKeywords.includes(key)) state.extractKeywords.push(key);
        savePrefs();
        render();
      });
    });
  }

  function renderSummary() {
    const docs = state.docs;
    const items = docs.reduce((s, d) => s + d.itemCount, 0);
    const amount = docs.reduce((s, d) => s + Number(d.sumAmount || 0), 0);
    const vis = visibleParents();
    const bomN = vis.reduce((s, r) => s + ((r.item.bom || []).length), 0);
    $("#summaryCards").innerHTML = `
      <article class="stat"><label>\u91c7\u8d2d\u8ba2\u5355</label><strong>${docs.length}</strong><span>\u4efd PDF</span></article>
      <article class="stat"><label>\u8ba2\u5355\u884c</label><strong>${items}</strong><span>\u5168\u91cf\u8bc6\u522b</span></article>
      <article class="stat"><label>\u5df2\u52fe\u9009\u7c7b\u522b</label><strong>${vis.length}</strong><span>\u884c \u00b7 ${bomN} \u5b50\u4ef6</span></article>
      <article class="stat"><label>\u91d1\u989d\u5408\u8ba1</label><strong>${fmtMoney(amount)}</strong><span>RMB</span></article>
    `;

    $("#poCards").innerHTML = docs
      .map((d) => {
        const h = d.header || {};
        const mats = {};
        (d.items || []).forEach((it) => {
          const material = it.material || "";
          const desc = it.description || "";
          const k = material + "||" + desc;
          if (!mats[k]) mats[k] = { material, desc, n: 0 };
          mats[k].n += 1;
        });
        const matHtml = Object.values(mats)
          .map((row) => {
            const cid = row.material + "||" + row.desc;
            const on = state.selectedCategories.has(cid);
            const matLabel = row.material || "\u2014";
            return `<li class="${on ? "" : "off"}"><code>${escapeHtml(matLabel)}</code> ${escapeHtml(
              row.desc
            )} \u00d7${row.n}</li>`;
          })
          .join("");
        const extraPo = h.purchaseOrderNo
          ? `<p class="kicker">${escapeHtml("\u91c7\u8d2d\u8ba2\u5355\u53f7")} ${escapeHtml(
              h.purchaseOrderNo
            )}</p>`
          : "";
        const rushBadge = h.rushFlag
          ? `<span class="rush" title="${escapeHtml(h.rushNote || h.rushFlag)}">${escapeHtml(h.rushFlag)}</span>`
          : "";
        return `<article class="po-card">
          <header>
            <div>
              <p class="kicker">${escapeHtml(h.brand || h.companyZh || "Purchase order")}</p>
              <h3>No. ${escapeHtml(h.poNumber || "-")}${rushBadge}</h3>
              ${extraPo}
            </div>
            <div class="po-total">${escapeHtml(h.currency || "RMB")} ${escapeHtml(
          h.totalAmount || fmtMoney(d.sumAmount)
        )}</div>
          </header>
          <dl>
            <div><dt>\u4f9b\u5e94\u5546</dt><dd>${escapeHtml(h.vendorName || "-")}</dd></div>
            <div><dt>\u4e70\u65b9</dt><dd>${escapeHtml(h.buyerName || "-")}</dd></div>
            <div><dt>\u65e5\u671f</dt><dd>${escapeHtml(h.date || "-")}</dd></div>
            <div><dt>\u8054\u7cfb\u4eba</dt><dd>${escapeHtml(h.buyerContact || "-")} / ${escapeHtml(
          h.supplierNumber || ""
        )}</dd></div>
            <div class="wide"><dt>\u9001\u8d27</dt><dd>${escapeHtml(h.deliveryAddress || "-")}</dd></div>
            <div><dt>\u8d26\u671f</dt><dd>${escapeHtml(h.termsOfPayment || "-")}</dd></div>
            ${
              h.rushFlag
                ? `<div class="wide"><dt>\u50ac\u8d27</dt><dd>${escapeHtml(h.rushFlag)}${
                    h.rushNote ? " · " + escapeHtml(h.rushNote) : ""
                  }</dd></div>`
                : ""
            }
            <div><dt>\u9875\u6570 / \u884c\u6570</dt><dd>${d.pages} \u9875 \u00b7 ${d.itemCount} \u884c \u00b7 \u8bc6\u522b\u5408\u8ba1 ${fmtMoney(
          d.sumAmount
        )}</dd></div>
          </dl>
          <p class="mat-title">\u7269\u6599\u6c47\u603b</p>
          <ul class="mats">${matHtml}</ul>
        </article>`;
      })
      .join("");
  }

  function colCount() {
    const p = selectedParentFieldDefs().length;
    const kw = state.extractKeywords.length;
    const b = state.viewMode === "flat" ? selectedBomFieldDefs().length : 0;
    return 1 + p + kw + b + state.selectedBomDescs.length;
  }

  function renderTable() {
    const rows = displayRows();
    const pdefs = selectedParentFieldDefs();
    const bdefs = selectedBomFieldDefs();
    const kw = state.extractKeywords;
    const bdCols = state.selectedBomDescs;
    const showBomCols = state.viewMode === "flat";
    const thead = $("#resultHead");
    thead.innerHTML =
      `<tr><th></th>` +
      pdefs.map((f) => thHtml(f.label, "p:" + f.id)).join("") +
      (showBomCols ? bdefs.map((f) => thHtml(f.label, "b:" + f.id, "kw")).join("") : "") +
      kw.map((k) => thHtml(k, "k:" + k, "kw")).join("") +
      bdCols.map((d) => thHtml(d, "bd:" + d, "bd")).join("") +
      `</tr>`;

    const body = $("#resultBody");
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="${colCount()}" class="empty">\u5f53\u524d\u7c7b\u522b\u6216\u8fc7\u6ee4\u6ca1\u6709\u5339\u914d\u884c\u3002\u53ef\u5728\u4e0a\u65b9\u91cd\u65b0\u52fe\u9009\u7c7b\u522b\u3002</td></tr>`;
      return;
    }

    body.innerHTML = rows
      .map((row) => {
        const { doc, item, key, kind } = row;
        const open = state.expanded.has(key);
        const parentCells = pdefs
          .map((f) => {
            const v = parentValue(doc, item, f.id);
            const cls = f.id === "material" || f.id === "po" || f.id === "salesOrderRef" ? "mono" : "";
            return cellHtml("p:" + f.id, v, cls);
          })
          .join("");
        const bomCells = showBomCols
          ? bdefs
              .map((f) => {
                const v = kind === "bom" ? bomValue(row.bom, f.id) : "";
                return cellHtml("b:" + f.id, v, "kw");
              })
              .join("")
          : "";
        const extraCells = kw
          .map((k) => cellHtml("k:" + k, KonePoParser.specValueForKeyword(item, k), "kw"))
          .join("");
        const bdCells = bdCols
          .map((d) => cellHtml("bd:" + d, KonePoParser.bomDescValue(item, d), "bd"))
          .join("");
        const specRows = (item.specs || [])
          .map(
            (s) =>
              `<tr><th>${escapeHtml(s.key)}</th><td>${escapeHtml(
                [s.code, s.value].filter(Boolean).join(" \u00b7 ")
              )}</td></tr>`
          )
          .join("");
        const bomHead =
          `<tr>` +
          bdefs.map((f) => `<th>${escapeHtml(f.label)}</th>`).join("") +
          `</tr>`;
        const bomBody = (item.bom || [])
          .map((b) => {
            return (
              `<tr>` +
              bdefs.map((f) => `<td>${escapeHtml(processValue("b:" + f.id, bomValue(b, f.id)))}</td>`).join("") +
              `</tr>`
            );
          })
          .join("");
        const canExpand = state.viewMode !== "flat";
        const detail =
          canExpand && open
            ? `<tr class="detail open" data-for="${key}">
          <td colspan="${colCount()}">
            <div class="detail-grid">
              <section>
                <h4>\u89c4\u683c\u53c2\u6570 ${item.specs.length}</h4>
                ${specRows ? `<table class="mini">${specRows}</table>` : `<p class="muted">\u65e0\u89c4\u683c\u53c2\u6570</p>`}
              </section>
              <section>
                <h4>BOM \u5b50\u4ef6 ${item.bom.length}<span class="badge">\u542b\u5907\u6ce8\u884c</span></h4>
                ${
                  item.bom.length && bdefs.length
                    ? `<table class="mini bom"><thead>${bomHead}</thead><tbody>${bomBody}</tbody></table>`
                    : `<p class="muted">\u65e0 BOM \u5b50\u4ef6\u6216\u672a\u52fe\u9009\u5b50\u4ef6\u5b57\u6bb5</p>`
                }
              </section>
            </div>
          </td>
        </tr>`
            : "";
        const tag = kind === "bom" ? `<span class="badge">\u5b50\u4ef6</span>` : "";
        return `<tr class="item ${kind === "bom" ? "bom-line" : ""} ${open ? "open" : ""}" data-key="${key}">
          <td>${
            canExpand
              ? `<button class="exp" data-key="${key}">${open ? "\u2212" : "+"}</button>`
              : tag
          }</td>
          ${parentCells}${bomCells}${extraCells}${bdCells}
        </tr>${detail}`;
      })
      .join("");

    body.querySelectorAll("button.exp").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.key;
        if (state.expanded.has(key)) state.expanded.delete(key);
        else state.expanded.add(key);
        renderTable();
      });
    });
    thead.querySelectorAll("th.col-th").forEach((th) => {
      th.addEventListener("click", () => {
        state.activeCol = th.dataset.col;
        savePrefs();
        renderColumnProcessor();
        renderTable();
        const panel = document.querySelector(".colproc");
        if (panel) panel.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parentExportObject(doc, item) {
    const row = {};
    selectedParentFieldDefs().forEach((f) => {
      row[f.label] = processValue("p:" + f.id, parentValue(doc, item, f.id));
    });
    state.extractKeywords.forEach((k) => {
      row[k] = processValue("k:" + k, KonePoParser.specValueForKeyword(item, k));
    });
    state.selectedBomDescs.forEach((d) => {
      row[d] = processValue("bd:" + d, KonePoParser.bomDescValue(item, d));
    });
    return row;
  }

  function bomExportObject(doc, item, bom) {
    const row = {
      PO: processValue("p:po", doc.header.poNumber),
      "\u6bcd\u4ef6Pos": processValue("p:pos", item.pos),
      "\u6bcd\u4ef6\u7269\u6599": processValue("p:material", item.material),
      "\u6bcd\u4ef6\u63cf\u8ff0": processValue("p:description", item.description),
      "\u9500\u552e\u8ba2\u5355": processValue("p:salesOrderRef", item.salesOrderRef),
      "\u9879\u76ee\u53f7": processValue("p:projectRef", item.projectRef),
    };
    selectedBomFieldDefs().forEach((f) => {
      row[f.label] = processValue("b:" + f.id, bomValue(bom, f.id));
    });
    return row;
  }

  function mappedGetValue(row, src) {
    const key = resolveSourceKey(src);
    if (!key) return "";
    if (/^(p|b|k):/.test(key) || key.indexOf("bd:") === 0 || key.indexOf("bm:") === 0 || key.indexOf("bk:") === 0) {
      return processValue(key, rawFromRow(row, key));
    }
    return processValue(src, rawFromRow(row, src));
  }

  function aoaToCsv(aoa) {
    const lines = (aoa || []).map((row) =>
      (row || [])
        .map((cell) => {
          const v = String(cell ?? "");
          return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        })
        .join(",")
    );
    return "\ufeff" + lines.join("\n");
  }

  function exportMappedAoa() {
    return ExportMap.exportAoa(
      state.exportMap.columns,
      displayRows(),
      mappedGetValue,
      state.exportMap.prefixRows
    );
  }

  function exportFileName(ext) {
    return ExportMap.ensureExt(state.exportMap.fileName || "kone-po-selected", ext);
  }

  function sourceOptionsHtml(selected) {
    const groups = [
      { kind: "parent", label: "订单行" },
      { kind: "bom", label: "当前行子件字段" },
      { kind: "kw", label: "规格关键字" },
      { kind: "bomdesc", label: "子件按描述（汇总）" },
      { kind: "bomdesc-field", label: "子件按描述取字段" },
    ];
    const list = mapColumnOptions();
    const parts = [`<option value="">（空）</option>`];
    parts.push(`<option value="const"${selected === "const" ? " selected" : ""}>固定值</option>`);
    groups.forEach((g) => {
      const items = list.filter((o) => o.kind === g.kind);
      if (!items.length) return;
      parts.push(`<optgroup label="${escapeHtml(g.label)}">`);
      items.forEach((o) => {
        parts.push(
          `<option value="${escapeHtml(o.key)}"${o.key === selected ? " selected" : ""}>${escapeHtml(o.label)}</option>`
        );
      });
      parts.push("</optgroup>");
    });
    return parts.join("");
  }

  function findMapCol(id) {
    return state.exportMap.columns.find((c) => c.id === id);
  }

  function renderMapPreview() {
    const box = $("#mapPreview");
    if (!box) return;
    const cols = state.exportMap.columns || [];
    if (!cols.length) {
      box.innerHTML = "<tbody><tr><td class='muted'>添加列后这里预览导出样子</td></tr></tbody>";
      return;
    }
    const rows = displayRows().slice(0, 4);
    const { header, body } = ExportMap.mappedMatrix(rows, cols, mappedGetValue);
    box.innerHTML =
      "<thead><tr>" +
      header.map((h) => `<th>${escapeHtml(h)}</th>`).join("") +
      "</tr></thead><tbody>" +
      (body.length
        ? body
            .map((r) => "<tr>" + r.map((c) => `<td>${escapeHtml(c)}</td>`).join("") + "</tr>")
            .join("")
        : "<tr><td class='muted' colspan='" + header.length + "'>当前没有可见订单行</td></tr>") +
      "</tbody>";
  }

  function applyMapScheme(id) {
    const scheme = state.exportMapPresets.find((p) => p.id === id);
    if (!scheme) return;
    ExportMap.apply(state.exportMap, scheme);
    state.activeExportMapId = id;
    savePrefs();
    renderExportMap();
    toast("已切换到映射方案「" + scheme.name + "」");
  }

  function renderMapSchemes() {
    const box = $("#mapSchemeList");
    if (!box || !window.ExportMap) return;
    if (!state.exportMapPresets.length) {
      box.innerHTML = '<p class="muted">还没有保存的映射方案。下面输入名称后点「添加」。</p>';
      return;
    }
    const now = ExportMap.snapshot(state.exportMap);
    box.innerHTML = state.exportMapPresets
      .map((p) => {
        const on = state.activeExportMapId === p.id;
        const dirty = on && !ExportMap.sameSnapshot(now, p);
        return `<div class="preset-row ${on ? "on" : ""}" data-map-scheme="${escapeHtml(p.id)}">
          <span class="name">${escapeHtml(p.name)}</span>
          ${dirty ? '<em class="dirty">已改动</em>' : ""}
          <button type="button" data-del-map-scheme="${escapeHtml(p.id)}" title="删除">×</button>
        </div>`;
      })
      .join("");
    box.querySelectorAll(".preset-row").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("[data-del-map-scheme]")) return;
        applyMapScheme(row.dataset.mapScheme);
      });
    });
    box.querySelectorAll("[data-del-map-scheme]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.delMapScheme;
        state.exportMapPresets = ExportMap.removeById(state.exportMapPresets, id);
        if (state.activeExportMapId === id) state.activeExportMapId = "";
        savePrefs();
        renderMapSchemes();
        toast("已删除该映射方案");
      });
    });
  }

  function renderExportMap() {
    if (!window.ExportMap) return;
    const map = state.exportMap;
    const en = $("#mapEnabled");
    if (en) en.checked = !!map.enabled;
    const fn = $("#mapFileName");
    if (fn && document.activeElement !== fn) fn.value = map.fileName || "";
    const hint = $("#mapTemplateHint");
    if (hint) {
      if (map.templateName) {
        hint.textContent =
          "已读取模板「" +
          map.templateName +
          "」· 表头第 " +
          map.headerRow +
          " 行 · " +
          map.columns.length +
          " 列。可改列名和映射。";
      } else if (map.columns.length) {
        hint.textContent = "手输 " + map.columns.length + " 列。上传模板可按表头覆盖。";
      } else {
        hint.textContent = "还没有模板。手输列名，或从当前识别列生成。";
      }
    }
    const body = $("#mapBody");
    if (!body) return;
    if (!map.columns.length) {
      body.innerHTML =
        '<tr><td colspan="6" class="empty">还没有映射列。添加一列，或从当前识别列生成。</td></tr>';
    } else {
      body.innerHTML = map.columns
        .map((col, i) => {
          const fillOff = col.source && col.source !== "const" ? "disabled" : "";
          return `<tr data-id="${escapeHtml(col.id)}">
          <td class="letter">${ExportMap.colLetter(i)}</td>
          <td><input data-map-name="${escapeHtml(col.id)}" value="${escapeHtml(col.name)}" placeholder="列名" /></td>
          <td><select data-map-source="${escapeHtml(col.id)}">${sourceOptionsHtml(col.source)}</select></td>
          <td><input data-map-fill="${escapeHtml(col.id)}" value="${escapeHtml(col.fill)}" placeholder="可选" ${fillOff} /></td>
          <td><textarea data-map-formula="${escapeHtml(col.id)}" placeholder="例如 IF(A=&quot;&quot;,B,A)" rows="2">${escapeHtml(
            col.formula || ""
          )}</textarea></td>
          <td><div class="map-row-actions">
            <button type="button" data-map-up="${escapeHtml(col.id)}" title="上移">↑</button>
            <button type="button" data-map-down="${escapeHtml(col.id)}" title="下移">↓</button>
            <button type="button" data-map-del="${escapeHtml(col.id)}" title="删除">×</button>
          </div></td>
        </tr>`;
        })
        .join("");
      body.querySelectorAll("[data-map-name]").forEach((el) => {
        el.addEventListener("input", () => {
          const col = findMapCol(el.dataset.mapName);
          if (col) col.name = el.value;
          savePrefs();
          renderMapPreview();
          renderMapSchemes();
        });
      });
      body.querySelectorAll("[data-map-source]").forEach((el) => {
        el.addEventListener("change", () => {
          const col = findMapCol(el.dataset.mapSource);
          if (!col) return;
          col.source = el.value;
          savePrefs();
          renderExportMap();
        });
      });
      body.querySelectorAll("[data-map-fill]").forEach((el) => {
        el.addEventListener("input", () => {
          const col = findMapCol(el.dataset.mapFill);
          if (col) col.fill = el.value;
          savePrefs();
          renderMapPreview();
          renderMapSchemes();
        });
      });
      body.querySelectorAll("[data-map-formula]").forEach((el) => {
        el.addEventListener("focus", () => {
          state.lastFormulaId = el.dataset.mapFormula;
        });
        el.addEventListener("input", () => {
          const col = findMapCol(el.dataset.mapFormula);
          if (col) col.formula = el.value;
          savePrefs();
          renderMapPreview();
          renderMapSchemes();
        });
      });
      body.querySelectorAll("[data-map-up]").forEach((el) => {
        el.addEventListener("click", () => {
          state.exportMap.columns = ExportMap.moveColumn(state.exportMap.columns, el.dataset.mapUp, -1);
          savePrefs();
          renderExportMap();
        });
      });
      body.querySelectorAll("[data-map-down]").forEach((el) => {
        el.addEventListener("click", () => {
          state.exportMap.columns = ExportMap.moveColumn(state.exportMap.columns, el.dataset.mapDown, 1);
          savePrefs();
          renderExportMap();
        });
      });
      body.querySelectorAll("[data-map-del]").forEach((el) => {
        el.addEventListener("click", () => {
          state.exportMap.columns = ExportMap.removeColumn(state.exportMap.columns, el.dataset.mapDel);
          savePrefs();
          renderExportMap();
        });
      });
    }
    renderMapPreview();
    renderMapSchemes();
    renderFormulaBar();
  }

  function insertAtCursor(el, text) {
    if (!el) return;
    const start = el.selectionStart == null ? el.value.length : el.selectionStart;
    const end = el.selectionEnd == null ? el.value.length : el.selectionEnd;
    el.value = el.value.slice(0, start) + text + el.value.slice(end);
    const pos = start + text.length;
    el.selectionStart = el.selectionEnd = pos;
    el.dispatchEvent(new Event("input"));
    el.focus();
  }

  function formulaQuote(s) {
    return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  }

  function renderFormulaBar() {
    const bar = $("#formulaBar");
    if (!bar || !window.MapFormula) return;
    const cols = state.exportMap.columns || [];
    const colBtns = cols
      .map((c, i) => {
        const letter = ExportMap.colLetter(i);
        return `<button class="suggest" type="button" data-insert="${escapeHtml(letter)}" title="${escapeHtml(
          c.name || letter
        )}">${letter}</button>`;
      })
      .join("");
    const recBtns = columnOptions()
      .filter((o) => o.kind === "parent" || o.kind === "kw")
      .map((o) => {
        const snippet = "FIELD(" + formulaQuote(o.label) + ")";
        return `<button class="suggest src" type="button" data-insert="${escapeHtml(snippet)}" title="${escapeHtml(
          o.key
        )}">${escapeHtml(o.label)}</button>`;
      })
      .join("");
    const bomBtns = (state.selectedBomDescs || [])
      .map((d) => {
        const sum = "BOM(" + formulaQuote(d) + ")";
        const fields = BOM_FIELDS.map((f) => {
          const snippet = "BOM(" + formulaQuote(d) + "," + formulaQuote(f.label.replace(/^\u5b50\u4ef6/, "") || f.label) + ")";
          const short = f.label.replace(/^\u5b50\u4ef6/, "") || f.label;
          return `<button class="suggest src" type="button" data-insert="${escapeHtml(snippet)}" title="${escapeHtml(
            d + " · " + f.label
          )}">${escapeHtml(short)}</button>`;
        }).join("");
        return `<span class="formula-bom-group"><button class="suggest src" type="button" data-insert="${escapeHtml(
          sum
        )}" title="该子件汇总">${escapeHtml(d)}</button>${fields}</span>`;
      })
      .join("");
    const descArgs = (state.selectedBomDescs || []).map(formulaQuote).join(",");
    const countBtns = descArgs
      ? `<button class="suggest src" type="button" data-insert="${escapeHtml(
          "BOMCOUNT(" + descArgs + ")"
        )}" title="勾选的子件里，有几种存在，结果就是几">存在几个</button>
         <button class="suggest src" type="button" data-insert="${escapeHtml(
           "BOMQTY(" + descArgs + ")"
         )}" title="勾选的子件数量相加">数量合计</button>`
      : "";
    const matRow = `<label class="mat-codes-label">物料号或关键字
      <input id="matCountCodes" type="text" value="${escapeHtml(
        state.matCodes || ""
      )}" placeholder="整号 KM52255324，或关键字 KM522、LED" />
    </label>
    <button class="suggest src" type="button" data-mat-fn="MATCOUNT" title="整号：指定物料号存在几个">这些物料有几个</button>
    <button class="suggest src" type="button" data-mat-fn="MATQTY" title="整号：同料号多行数量加总">这些物料数量合计</button>
    <button class="suggest src" type="button" data-mat-fn="MATHAS" title="整号：是否含此物料号">含此物料</button>
    <button class="suggest src" type="button" data-mat-fn="KEYCOUNT" title="关键字：有几个出现在子件物料或描述里">含关键字有几个</button>
    <button class="suggest src" type="button" data-mat-fn="KEYHITS" title="关键字：命中多少行子件">含关键字行数</button>
    <button class="suggest src" type="button" data-mat-fn="KEYQTY" title="关键字：命中子件的数量加总">含关键字数量合计</button>
    <button class="suggest src" type="button" data-mat-fn="BOMKEY" title="关键字：显示命中的子件内容">显示含关键字内容</button>`;
    const kwFieldDefs = [
      { field: "", label: "汇总" },
      { field: "物料", label: "物料" },
      { field: "数量", label: "数量" },
      { field: "描述", label: "描述" },
      { field: "Pos", label: "Pos" },
      { field: "备注A", label: "备注A" },
      { field: "备注B", label: "备注B" },
      { field: "备注C", label: "备注C" },
      { field: "备注D", label: "备注D" },
    ];
    const kwSplitBtns = kwFieldDefs
      .map((f) => {
        return `<span class="formula-bom-group">
          <button class="suggest src" type="button" data-kw-field="${escapeHtml(
            f.field
          )}" title="命中行的${escapeHtml(f.label)}">${escapeHtml(f.label)}</button>
          ${
            f.field
              ? `<button class="suggest src" type="button" data-kw-field="${escapeHtml(
                  f.field
                )}" data-kw-index="1" title="第 1 条命中的${escapeHtml(f.label)}">第1条</button>
                 <button class="suggest src" type="button" data-kw-field="${escapeHtml(
                   f.field
                 )}" data-kw-index="2" title="第 2 条命中的${escapeHtml(f.label)}">第2条</button>`
              : ""
          }
        </span>`;
      })
      .join("");
    const fnBtns = MapFormula.HELP.map(
      (h) =>
        `<button class="suggest" type="button" data-snippet="${escapeHtml(h.snippet)}" title="${escapeHtml(
          h.hint
        )}">${escapeHtml(h.id)}</button>`
    ).join("");
    bar.innerHTML =
      (cols.length ? `<span class="hint">插入导出列</span>${colBtns}` : "") +
      (recBtns ? `<span class="formula-break"></span><span class="hint">插入识别字段</span>${recBtns}` : "") +
      `<span class="formula-break"></span><span class="hint">插入子件</span>` +
      (countBtns ? countBtns : "") +
      (bomBtns || '<span class="muted">先在左侧勾选子件描述，再点公式框插入 BOM("描述","物料")</span>') +
      `<span class="formula-break"></span><span class="hint">按物料号</span>${matRow}` +
      `<span class="formula-break"></span><span class="hint">拆分命中内容</span>${kwSplitBtns}` +
      `<span class="formula-break"></span><span class="hint">插入函数</span>${fnBtns}`;
    bar.querySelectorAll("[data-insert]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const el = formulaTarget();
        if (!el) return toast("请先点选某一列的公式框");
        insertAtCursor(el, btn.dataset.insert);
      });
    });
    bar.querySelectorAll("[data-snippet]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const el = formulaTarget();
        if (!el) return toast("请先点选某一列的公式框");
        insertAtCursor(el, btn.dataset.snippet);
      });
    });
    const matInput = $("#matCountCodes");
    if (matInput) {
      matInput.addEventListener("input", () => {
        state.matCodes = matInput.value;
      });
    }
    bar.querySelectorAll("[data-mat-fn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const el = formulaTarget();
        if (!el) return toast("请先点选某一列的公式框");
        const raw = (matInput && matInput.value) || state.matCodes || "";
        const parts = raw.split(/[,，;；\s]+/).map((s) => s.trim()).filter(Boolean);
        if (!parts.length) return toast("先填物料号或关键字，用逗号分隔");
        const fn = btn.dataset.matFn;
        const one = fn === "MATHAS" || fn === "KEYHAS";
        const args = (one ? parts.slice(0, 1) : parts).map(formulaQuote).join(",");
        insertAtCursor(el, fn + "(" + args + ")");
      });
    });
    bar.querySelectorAll("[data-kw-field]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const el = formulaTarget();
        if (!el) return toast("请先点选某一列的公式框");
        const raw = (matInput && matInput.value) || state.matCodes || "";
        const parts = raw.split(/[,，;；\s]+/).map((s) => s.trim()).filter(Boolean);
        if (!parts.length) return toast("先填关键字，再点要拆出的字段");
        const args = parts.map(formulaQuote);
        const field = btn.dataset.kwField || "";
        const index = btn.dataset.kwIndex || "";
        if (field) args.push(formulaQuote(field));
        if (index) args.push(index);
        insertAtCursor(el, "BOMKEY(" + args.join(",") + ")");
      });
    });
  }

  function formulaTarget() {
    const id = state.lastFormulaId;
    if (id) {
      const el = document.querySelector('[data-map-formula="' + id + '"]');
      if (el) return el;
    }
    return document.querySelector("[data-map-formula]");
  }

  function applyTemplateAoa(name, aoa) {
    const parsed = ExportMap.parseTemplateAoa(aoa);
    if (!parsed.headers.length) return toast("模板里没有读到表头");
    state.exportMap.columns = ExportMap.columnsFromHeaders(parsed.headers, columnOptions());
    state.exportMap.prefixRows = parsed.prefixRows;
    state.exportMap.headerRow = parsed.headerRow;
    state.exportMap.templateName = name;
    state.exportMap.fileName = ExportMap.baseName(name) || state.exportMap.fileName;
    state.exportMap.enabled = true;
    const schemeName = ExportMap.baseName(name) || "导出模板";
    const saved = ExportMap.addOrUpdate(state.exportMapPresets, schemeName, state.exportMap);
    state.activeExportMapId = saved.id;
    savePrefs();
    renderExportMap();
    toast("已按模板「" + name + "」生成映射列，并保存为方案「" + schemeName + "」。换环境请再导出映射配置");
  }

  function readTemplateFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("无法读取模板"));
      reader.onload = () => {
        try {
          if (!window.XLSX) throw new Error("Excel 库未加载");
          const buf = new Uint8Array(reader.result);
          const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
          const wb = isCsv
            ? XLSX.read(ExportMap.decodeCsvBytes(buf), { type: "string", raw: false })
            : XLSX.read(buf, { type: "array" });
          const sheet = wb.Sheets[wb.SheetNames[0]];
          const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" });
          resolve({ name: file.name, aoa });
        } catch (err) {
          reject(err);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  function exportDisplayedObjects() {
    return displayRows().map((row) => {
      const o = parentExportObject(row.doc, row.item);
      if (state.viewMode === "flat") {
        o["\u884c\u7c7b\u578b"] = row.kind === "bom" ? "\u5b50\u4ef6" : "\u8ba2\u5355\u884c";
        selectedBomFieldDefs().forEach((f) => {
          o[f.label] = row.kind === "bom" ? processValue("b:" + f.id, bomValue(row.bom, f.id)) : "";
        });
      }
      return o;
    });
  }

  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function toCsv(rows) {
    if (!rows.length) return "";
    const cols = Object.keys(rows[0]);
    const lines = [cols.join(",")].concat(
      rows.map((r) =>
        cols
          .map((c) => {
            const v = String(r[c] ?? "");
            return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
          })
          .join(",")
      )
    );
    return "\ufeff" + lines.join("\n");
  }

  function exportCsv() {
    if (window.ExportMap && ExportMap.hasMapping(state.exportMap)) {
      if (!displayRows().length) return toast("\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684\u884c");
      downloadBlob(new Blob([aoaToCsv(exportMappedAoa())], { type: "text/csv;charset=utf-8" }), exportFileName("csv"));
      return;
    }
    const rows = exportDisplayedObjects();
    if (!rows.length) return toast("\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684\u884c");
    downloadBlob(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }), exportFileName("csv"));
  }

  function exportXlsx() {
    if (!window.XLSX) return toast("Excel \u5e93\u672a\u52a0\u8f7d\uff0c\u8bf7\u6539\u7528 CSV");
    if (window.ExportMap && ExportMap.hasMapping(state.exportMap)) {
      if (!displayRows().length) return toast("\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684\u884c");
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(exportMappedAoa()), "\u8ba2\u5355\u884c");
      XLSX.writeFile(wb, exportFileName("xlsx"));
      return;
    }
    const vis = visibleParents();
    if (!vis.length) return toast("\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684\u884c");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(vis.map((r) => parentExportObject(r.doc, r.item))),
      "\u8ba2\u5355\u884c"
    );
    if (state.selectedBomFields.size) {
      const bomRows = [];
      vis.forEach(({ doc, item }) => {
        (item.bom || []).forEach((b) => bomRows.push(bomExportObject(doc, item, b)));
      });
      if (bomRows.length) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bomRows), "BOM\u5b50\u4ef6");
      }
    }
    XLSX.writeFile(wb, exportFileName("xlsx"));
  }

  function formatShanghai(ts) {
    if (!ts) return "";
    try {
      return (
        new Date(ts).toLocaleString("zh-CN", { hour12: false, timeZone: "Asia/Shanghai" }) + "（北京时间）"
      );
    } catch (e) {
      return "";
    }
  }

  function rememberBomTemplate(raw, fileName) {
    if (!window.BomOrderFill || !raw) return null;
    const sum = BomOrderFill.templateSummary(raw);
    const meta = {
      fileName: fileName || "",
      savedAt: Date.now(),
      kitCount: sum.kitCount,
      accessoryCount: sum.accessoryCount,
      accessoryFrom: sum.accessoryFrom,
      lastKitRow: sum.lastKitRow,
      kitMats: sum.kitMats,
    };
    const pack = Object.assign({}, raw, { fileName: meta.fileName, meta: meta });
    state.bomTemplateRaw = pack;
    state.bomTemplateMeta = meta;
    try {
      localStorage.setItem(BOM_TPL_KEY, JSON.stringify(pack));
    } catch (e) {
      toast("BOM 模板较大，未写入本机缓存；填入时仍以所选工作簿为准");
    }
    renderBomTplHint();
    return meta;
  }

  function renderBomTplHint() {
    const el = $("#bomTplHint");
    if (!el) return;
    const meta = state.bomTemplateMeta;
    const base =
      "改过 BOM 里的公式物料后，请再点「选择本地工作簿」选一次该文件，系统会按新表重画套件、配件和按物料分列的映射。点「打开巨通新国标」读的是内置模板，不会自动读你硬盘上改过的文件。";
    if (!meta) {
      el.textContent = base;
      return;
    }
    const when = formatShanghai(meta.savedAt);
    const mats = (meta.kitMats || []).filter(Boolean).join("、") || "无";
    el.textContent =
      base +
      " 当前已读：" +
      (meta.fileName || "未命名") +
      (when ? " · " + when : "") +
      " · 公式物料 " +
      mats +
      "（套件至第 " +
      meta.lastKitRow +
      " 行）· 配件自第 " +
      meta.accessoryFrom +
      " 行共 " +
      meta.accessoryCount +
      " 条。";
  }

  function jutongPresetUid() {
    return "j" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function snapshotJutongMapping() {
    try {
      return JSON.parse(JSON.stringify(state.jutongMapping || {}));
    } catch (e) {
      return state.jutongMapping || {};
    }
  }

  function applyJutongPack(pack) {
    if (!pack || typeof pack !== "object") return;
    if (pack.mapping) state.jutongMapping = pack.mapping;
    else if (!pack.presets) state.jutongMapping = pack;
    if (Array.isArray(pack.presets)) state.jutongPresets = pack.presets;
    if (typeof pack.activeId === "string") state.activeJutongPresetId = pack.activeId;
  }

  function saveJutongMapping() {
    try {
      localStorage.setItem(
        JUTONG_MAP_KEY,
        JSON.stringify({
          mapping: state.jutongMapping || {},
          presets: state.jutongPresets || [],
          activeId: state.activeJutongPresetId || "",
        })
      );
    } catch (e) {}
  }

  function addJutongPreset(name) {
    const trimmed = String(name || "").trim();
    if (!trimmed) return { error: "empty" };
    readJutongMappingFromForm();
    const snap = snapshotJutongMapping();
    const existing = state.jutongPresets.find((p) => p.name === trimmed);
    if (existing) {
      existing.mapping = snap;
      state.activeJutongPresetId = existing.id;
      saveJutongMapping();
      return { id: existing.id, updated: true };
    }
    const item = { id: jutongPresetUid(), name: trimmed, mapping: snap };
    state.jutongPresets.push(item);
    state.activeJutongPresetId = item.id;
    saveJutongMapping();
    return { id: item.id, updated: false };
  }

  function applyJutongPreset(id) {
    const item = state.jutongPresets.find((p) => p.id === id);
    if (!item) return;
    state.activeJutongPresetId = id;
    const tpl = jutongTemplate();
    state.jutongMapping = BomOrderFill.normalizeMapping(item.mapping || {}, tpl || { kits: [], accessories: [] });
    saveJutongMapping();
    renderJutongMaps();
  }

  function jutongTemplate() {
    if (!window.BomOrderFill || !state.bomTemplateRaw) return null;
    try {
      return BomOrderFill.parseTemplate(state.bomTemplateRaw);
    } catch (e) {
      return null;
    }
  }

  function ensureJutongKeywords(tpl) {
    (tpl.keywords || []).forEach((k) => {
      const word = k && k.word;
      if (word && !state.extractKeywords.includes(word)) state.extractKeywords.push(word);
    });
  }

  function ensureJutongMapping(tpl) {
    state.jutongMapping = BomOrderFill.normalizeMapping(state.jutongMapping, tpl);
    return state.jutongMapping;
  }

  function renderJutongPresetList() {
    const box = $("#jutongPresetList");
    if (!box) return;
    if (!state.jutongPresets.length) {
      box.innerHTML = '<p class="muted">还没有保存的巨通方案</p>';
      return;
    }
    const now = snapshotJutongMapping();
    box.innerHTML = state.jutongPresets
      .map((p) => {
        const on = p.id === state.activeJutongPresetId;
        const dirty =
          on && JSON.stringify(p.mapping || {}) !== JSON.stringify(now) ? '<span class="dirty">已改</span>' : "";
        return `<div class="preset-row${on ? " on" : ""}" data-jutong-preset="${escapeHtml(p.id)}">
          <span class="name">${escapeHtml(p.name)}${dirty}</span>
          <button type="button" data-jutong-preset-del="${escapeHtml(p.id)}">删除</button>
        </div>`;
      })
      .join("");
  }

  function sourceSelectHtml(selected) {
    const opts = ['<option value="">（不映射，保留模板/公式默认）</option>'].concat(
      mapColumnOptions().map(
        (o) =>
          `<option value="${escapeHtml(o.key)}"${o.key === selected ? " selected" : ""}>${escapeHtml(o.label)}</option>`
      )
    );
    return opts.join("");
  }

  function renderJutongMaps() {
    const tpl = jutongTemplate();
    const matchSel = $("#jutongMatchSource");
    const colBody = $("#jutongColBody");
    const rowBody = $("#jutongRowBody");
    if (!matchSel || !colBody || !rowBody) return;
    if (!tpl) {
      colBody.innerHTML = "";
      rowBody.innerHTML = '<p class="muted">先打开巨通新国标</p>';
      return;
    }
    const mapping = ensureJutongMapping(tpl);
    const headers = tpl.header || [];
    matchSel.innerHTML = sourceSelectHtml(mapping.matchSource || "p:material");
    const prodSel = $("#jutongProductSource");
    if (prodSel) prodSel.innerHTML = sourceSelectHtml(mapping.productSource || "p:description");
    renderJutongPresetList();
    const sharedRows = BomOrderFill.SHARED_LETTERS.map((letter) => {
      const idx = letter.charCodeAt(0) - 65;
      const title = headers[idx] || letter;
      return `<tr>
        <td class="mono">${letter}</td>
        <td>${escapeHtml(title)}</td>
        <td><select data-jutong-col="${letter}">${sourceSelectHtml(mapping.columns[letter] || "")}</select></td>
      </tr>`;
    }).join("");
    const kitMaps = (tpl.kits || [])
      .map((kit) => {
        const name = (kit.rows[0] && kit.rows[0].cells[15]) || kit.customerMat;
        const cols = (mapping.materialColumns && mapping.materialColumns[kit.customerMat]) || {};
        const rows = BomOrderFill.KIT_SPEC_LETTERS.map((letter) => {
          const idx = letter.charCodeAt(0) - 65;
          const title = headers[idx] || letter;
          return `<tr>
            <td class="mono">${letter}</td>
            <td>${escapeHtml(title)}</td>
            <td><select data-jutong-mat-col="${escapeHtml(kit.customerMat)}" data-letter="${letter}">${sourceSelectHtml(
            cols[letter] || ""
          )}</select></td>
          </tr>`;
        }).join("");
        return `<tr class="jutong-mat-head"><td colspan="3">公式物料 ${escapeHtml(kit.customerMat)} · ${escapeHtml(
          String(name)
        )}（数量 T 用 BOM 公式，本表只填前面的判断列）</td></tr>${rows}`;
      })
      .join("");
    const extraRows = (tpl.extraLetters || [])
      .map((letter) => {
        const idx = BomOrderFill.colIndex(letter);
        const title = headers[idx] || letter;
        return `<tr>
          <td class="mono">${letter}</td>
          <td>${escapeHtml(title)}</td>
          <td><select data-jutong-col="${letter}">${sourceSelectHtml(mapping.columns[letter] || "")}</select></td>
        </tr>`;
      })
      .join("");
    const extraBlock = extraRows
      ? `<tr class="jutong-mat-head"><td colspan="3">BOM 新增列（上传表里多出来的列）</td></tr>${extraRows}`
      : "";
    colBody.innerHTML =
      `<tr class="jutong-mat-head"><td colspan="3">各订单共用列</td></tr>${sharedRows}${extraBlock}${kitMaps}`;
    const kitHtml = (tpl.kits || [])
      .map((kit) => {
        const on = mapping.kits[kit.customerMat] !== false;
        const name = (kit.rows[0] && kit.rows[0].cells[15]) || kit.customerMat;
        const last = kit.rows[kit.rows.length - 1];
        return `<label class="cat-row"><input type="checkbox" data-jutong-kit="${escapeHtml(
          kit.customerMat
        )}" ${on ? "checked" : ""}/> <span>套件 ${escapeHtml(kit.customerMat)} · ${escapeHtml(
          String(name)
        )}（BOM ${kit.rows[0].srcRow}–${last.srcRow} 行）</span></label>`;
      })
      .join("");
    const groups = {};
    (tpl.accessories || []).forEach((acc) => {
      const fam = BomOrderFill.familyCode(acc.customerMat) || acc.customerMat;
      if (!groups[fam]) groups[fam] = [];
      groups[fam].push(acc);
    });
    const accHtml = Object.keys(groups)
      .map((fam) => {
        const rows = groups[fam];
        const head =
          rows.length > 1
            ? `<p class="hint" style="margin:8px 0 4px">同一客户料号 ${escapeHtml(fam)}，按产品名称对照</p>`
            : "";
        const items = rows
          .map((acc) => {
            const on = mapping.accessoryRows
              ? mapping.accessoryRows[String(acc.srcRow)] !== false
              : mapping.accessories[acc.customerMat] !== false;
            const name = acc.productName || acc.cells[15] || acc.customerMat;
            return `<label class="cat-row"><input type="checkbox" data-jutong-acc-row="${acc.srcRow}" ${
              on ? "checked" : ""
            }/> <span>${escapeHtml(acc.customerMat)} · ${escapeHtml(String(name))}（第 ${acc.srcRow} 行）</span></label>`;
          })
          .join("");
        return head + items;
      })
      .join("");
    rowBody.innerHTML = kitHtml + accHtml || '<p class="muted">BOM 没有可映射的行</p>';
  }

  function readJutongMappingFromForm() {
    const tpl = jutongTemplate();
    if (!tpl) return;
    const mapping = ensureJutongMapping(tpl);
    const matchSel = $("#jutongMatchSource");
    if (matchSel) mapping.matchSource = matchSel.value || "p:material";
    const prodSel = $("#jutongProductSource");
    if (prodSel) mapping.productSource = prodSel.value || "p:description";
    document.querySelectorAll("[data-jutong-col]").forEach((el) => {
      mapping.columns[el.dataset.jutongCol] = el.value || "";
    });
    document.querySelectorAll("[data-jutong-mat-col]").forEach((el) => {
      const mat = el.getAttribute("data-jutong-mat-col");
      const letter = el.dataset.letter;
      if (!mat || !letter) return;
      if (!mapping.materialColumns[mat]) mapping.materialColumns[mat] = {};
      mapping.materialColumns[mat][letter] = el.value || "";
    });
    document.querySelectorAll("[data-jutong-kit]").forEach((el) => {
      mapping.kits[el.dataset.jutongKit] = el.checked;
    });
    document.querySelectorAll("[data-jutong-acc-row]").forEach((el) => {
      const key = String(el.dataset.jutongAccRow);
      mapping.accessoryRows[key] = el.checked;
    });
    document.querySelectorAll("[data-jutong-acc]").forEach((el) => {
      mapping.accessories[el.dataset.jutongAcc] = el.checked;
    });
    state.jutongMapping = mapping;
    saveJutongMapping();
  }

  function workbookFromBuffer(buf) {
    const data = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    try {
      return XLSX.read(data, { type: "array", cellFormula: true, bookVBA: true });
    } catch (err) {
      return XLSX.read(data, { type: "array", cellFormula: true });
    }
  }

  async function applyJutongRaw(raw, fileName) {
    if (!raw || !raw.bomRows || !raw.bomRows.length) throw new Error("文件里没有可用的 BOM 表");
    rememberBomTemplate(raw, fileName || "巨通新国标");
    const tpl = BomOrderFill.parseTemplate(raw);
    ensureJutongKeywords(tpl);
    ensureJutongMapping(tpl);
    savePrefs();
    render();
    return tpl;
  }

  async function applyJutongWorkbook(buf, fileName) {
    const wb = workbookFromBuffer(buf);
    const raw = BomOrderFill.rawTemplateFromWorkbook(wb);
    state.jutongWbBuffer = buf;
    state.jutongWbName = fileName || "jutong-xinguobiao.xlsx";
    await applyJutongRaw(raw, state.jutongWbName);
    return { wb };
  }

  async function applyJutongFile(file) {
    const name = file && file.name ? file.name : "巨通新国标";
    if (/\.json$/i.test(name)) {
      const text = await file.text();
      const raw = JSON.parse(text);
      state.jutongWbBuffer = null;
      state.jutongWbName = name;
      await applyJutongRaw(raw, name);
      return;
    }
    const buf = await file.arrayBuffer();
    await applyJutongWorkbook(buf, name);
  }

  async function openBundledJutong() {
    if (!window.BomOrderFill) throw new Error("未加载订单表模块");
    const panel = $("#jutongPanel");
    if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    const errors = [];
    try {
      const res = await fetch("data/jutong-bom-template.json", { cache: "no-store" });
      if (!res.ok) throw new Error("内置模板 HTTP " + res.status);
      const raw = await res.json();
      state.jutongWbBuffer = null;
      state.jutongWbName = "巨通新国标.xlsx";
      const tpl = await applyJutongRaw(raw, "巨通新国标");
      toast("已打开巨通新国标 BOM：套件 " + tpl.kits.length + " 组，配件 " + tpl.accessories.length + " 行");
      return;
    } catch (err) {
      errors.push(err.message || String(err));
    }
    try {
      const res = await fetch(JUTONG_XLSM, { cache: "no-store" });
      if (!res.ok) throw new Error("xlsm HTTP " + res.status);
      const buf = await res.arrayBuffer();
      await applyJutongWorkbook(buf, "jutong-xinguobiao.xlsm");
      toast("已打开巨通新国标工作簿，请映射行列后生成订单表");
      return;
    } catch (err) {
      errors.push(err.message || String(err));
    }
    toast("网页打不开内置文件（" + errors.join("；") + "）。请选择或拖入本地巨通新国标");
    $("#bomXlsm").click();
  }

  async function generateJutongOrder() {
    if (!window.XLSX || !window.BomOrderFill) return toast("未加载订单表模块");
    const vis = visibleParents();
    if (!vis.length) return toast("没有可导出的订单行");
    readJutongMappingFromForm();
    if (!state.bomTemplateRaw && !state.jutongWbBuffer) {
      await openBundledJutong();
    }
    const opts = {
      mapping: state.jutongMapping,
      getValue: mappedGetValue,
      exportProductText: function (item, doc) {
        if (!window.ExportMap || !ExportMap.hasMapping(state.exportMap)) {
          return parentValue(doc, item, "remarks");
        }
        try {
          const mapped = ExportMap.mappedObjects(
            [{ doc: doc, item: item, kind: "parent" }],
            state.exportMap.columns,
            mappedGetValue
          )[0];
          if (!mapped) return parentValue(doc, item, "remarks");
          const keys = Object.keys(mapped);
          const remarkCols = keys.filter((k) => /备注/.test(k)).map((k) => mapped[k]);
          const rest = keys.map((k) => mapped[k]);
          return remarkCols.concat(rest).concat(parentValue(doc, item, "remarks")).filter(Boolean).join(" ");
        } catch (e) {
          return parentValue(doc, item, "remarks");
        }
      },
    };
    let filled;
    let wb;
    if (state.jutongWbBuffer) {
      wb = workbookFromBuffer(state.jutongWbBuffer);
      filled = BomOrderFill.fillWorkbook(wb, vis, opts);
    } else if (state.bomTemplateRaw) {
      filled = BomOrderFill.fillRawWorkbook(state.bomTemplateRaw, vis, opts);
      wb = filled.wb;
    } else {
      throw new Error("还没有巨通 BOM，请先打开或选择文件");
    }
    const baseName = String(state.jutongWbName || "巨通新国标").replace(/\.(xlsm|xlsx|json)$/i, "") + "-订单";
    XLSX.writeFile(wb, baseName + ".xlsx");
    const extra = filled.unmatched.length ? "；未匹配物料 " + filled.unmatched.length + " 条" : "";
    toast("已生成可打开的 Excel「订单」" + filled.rowCount + " 行（" + vis.length + " 条识别订单行）" + extra);
  }

  function exportJson() {
    const vis = visibleParents();
    const payload = {
      processed: exportDisplayedObjects(),
      mapped:
        window.ExportMap && ExportMap.hasMapping(state.exportMap)
          ? ExportMap.mappedObjects(displayRows(), state.exportMap.columns, mappedGetValue)
          : null,
      raw: vis.map(({ doc, item }) => ({
        file: doc.file,
        header: doc.header,
        item,
      })),
    };
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), exportFileName("json"));
  }

  function render() {
    $("#sourceTag").textContent =
      state.source === "demo"
        ? "\u793a\u4f8b\u6587\u6863\uff08\u5df2\u9884\u8bc6\u522b\uff09"
        : "\u672c\u6b21\u4e0a\u4f20\u8bc6\u522b";
    renderCategories();
    renderFieldPickers();
    renderKeywords();
    renderSummary();
    renderColumnProcessor();
    renderTable();
    renderExportMap();
    renderBomTplHint();
    renderJutongMaps();
  }

  function bind() {
    $("#fileInput").addEventListener("change", (e) => parseFiles(e.target.files));
    const dz = $("#dropzone");
    ["dragenter", "dragover"].forEach((ev) =>
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.add("over");
      })
    );
    ["dragleave", "drop"].forEach((ev) =>
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.remove("over");
      })
    );
    dz.addEventListener("drop", (e) => parseFiles(e.dataTransfer.files));
    dz.addEventListener("click", () => $("#fileInput").click());

    $("#loadDemo").addEventListener("click", () =>
      loadDemo().then(() => toast("\u5df2\u52a0\u8f7d\u793a\u4f8b PO"))
    );
    $("#parseSamples").addEventListener("click", async () => {
      const names = [
        "samples/KONE_PO_4801006558__Please_Acknowledge_Receipt_cd19.pdf",
        "samples/KONE_PO_4801007230__Please_Acknowledge_Receipt_5025.pdf",
        "samples/KONE_PO_4801169630__Please_Acknowledge_Receipt_659c.pdf",
        "samples/KONE_PO_4801154682__Please_Acknowledge_Receipt_e3cd.pdf",
        "samples/PO_Number_4801355407_21a2.pdf",
      ];
      try {
        $("#progressWrap").hidden = false;
        const files = [];
        for (const n of names) {
          const res = await fetch(n);
          if (!res.ok) throw new Error("\u65e0\u6cd5\u8bfb\u53d6 " + n);
          const blob = await res.blob();
          files.push(new File([blob], n.split("/").pop(), { type: "application/pdf" }));
        }
        await parseFiles(files);
      } catch (err) {
        toast(err.message || String(err));
        $("#progressWrap").hidden = true;
      }
    });

    $("#addKeyword").addEventListener("click", addKeyword);
    $("#keywordInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addKeyword();
      }
    });
    $("#filterInput").addEventListener("input", (e) => {
      state.filterKeyword = e.target.value;
      renderSummary();
      renderTable();
    });
    $("#btnCsv").addEventListener("click", exportCsv);
    $("#btnXlsx").addEventListener("click", exportXlsx);
    $("#btnJson").addEventListener("click", exportJson);
    $("#btnJutongOpen").addEventListener("click", () => {
      openBundledJutong().catch((err) => toast(err.message || String(err)));
    });
    $("#btnJutongLoad").addEventListener("click", () => {
      openBundledJutong().catch((err) => toast(err.message || String(err)));
    });
    $("#btnJutongGen").addEventListener("click", () => {
      generateJutongOrder().catch((err) => {
        console.error(err);
        toast(err.message || String(err));
      });
    });
    $("#btnBomUpdate").addEventListener("click", () => $("#bomXlsm").click());
    $("#bomXlsm").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      try {
        await applyJutongFile(file);
        const mats = ((state.bomTemplateMeta && state.bomTemplateMeta.kitMats) || []).join("、") || "无";
        toast("已按「" + file.name + "」重读 BOM，公式物料：" + mats);
      } catch (err) {
        console.error(err);
        toast("打不开该文件：" + (err.message || err));
      }
    });
    const jutongDrop = $("#jutongDrop");
    if (jutongDrop) {
      ["dragenter", "dragover"].forEach((ev) =>
        jutongDrop.addEventListener(ev, (e) => {
          e.preventDefault();
          jutongDrop.classList.add("over");
        })
      );
      ["dragleave", "drop"].forEach((ev) =>
        jutongDrop.addEventListener(ev, (e) => {
          e.preventDefault();
          jutongDrop.classList.remove("over");
        })
      );
      jutongDrop.addEventListener("drop", async (e) => {
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        try {
          await applyJutongFile(file);
          const mats = ((state.bomTemplateMeta && state.bomTemplateMeta.kitMats) || []).join("、") || "无";
          toast("已按「" + file.name + "」重读 BOM，公式物料：" + mats);
        } catch (err) {
          toast("打不开该文件：" + (err.message || err));
        }
      });
      jutongDrop.addEventListener("click", () => $("#bomXlsm").click());
    }
    $("#jutongPresetAdd").addEventListener("click", () => {
      const name = ($("#jutongPresetName").value || "").trim();
      const result = addJutongPreset(name);
      if (result.error === "empty") return toast("请先输入方案名称");
      $("#jutongPresetName").value = "";
      renderJutongPresetList();
      toast(result.updated ? "已更新方案「" + name + "」" : "已保存方案「" + name + "」");
    });
    $("#jutongPresetUpdate").addEventListener("click", () => {
      if (!state.activeJutongPresetId) return toast("请先点选一个已保存的方案，或先保存");
      const cur = state.jutongPresets.find((p) => p.id === state.activeJutongPresetId);
      if (!cur) return toast("没有当前方案可更新");
      const result = addJutongPreset(cur.name);
      renderJutongPresetList();
      toast("已更新方案「" + cur.name + "」");
      return result;
    });
    $("#jutongPresetName").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        $("#jutongPresetAdd").click();
      }
    });
    const presetBox = $("#jutongPresetList");
    if (presetBox) {
      presetBox.addEventListener("click", (e) => {
        const del = e.target.closest("[data-jutong-preset-del]");
        if (del) {
          const id = del.getAttribute("data-jutong-preset-del");
          state.jutongPresets = state.jutongPresets.filter((p) => p.id !== id);
          if (state.activeJutongPresetId === id) state.activeJutongPresetId = "";
          saveJutongMapping();
          renderJutongPresetList();
          return;
        }
        const row = e.target.closest("[data-jutong-preset]");
        if (row) applyJutongPreset(row.getAttribute("data-jutong-preset"));
      });
    }
    const jutongPanel = $("#jutongPanel");
    if (jutongPanel) {
      jutongPanel.addEventListener("change", (e) => {
        if (
          e.target &&
          (e.target.id === "jutongMatchSource" ||
            e.target.id === "jutongProductSource" ||
            e.target.getAttribute("data-jutong-col") ||
            e.target.getAttribute("data-jutong-mat-col") ||
            e.target.getAttribute("data-jutong-kit") ||
            e.target.getAttribute("data-jutong-acc-row") ||
            e.target.getAttribute("data-jutong-acc"))
        ) {
          readJutongMappingFromForm();
        }
      });
    }
    $("#toggleStructure").addEventListener("click", () => {
      $("#structureBody").classList.toggle("collapsed");
      $("#toggleStructure").textContent = $("#structureBody").classList.contains("collapsed")
        ? "\u5c55\u5f00\u7ed3\u6784\u8bf4\u660e"
        : "\u6536\u8d77";
    });
    $("#catAll").addEventListener("click", () => {
      const { list } = KonePoParser.collectCategories(state.docs);
      state.selectedCategories = new Set(list.map((c) => c.id));
      render();
    });
    $("#catNone").addEventListener("click", () => {
      state.selectedCategories = new Set();
      render();
    });
    $("#bdAll").addEventListener("click", () => {
      const list = KonePoParser.collectBomDescriptions(state.docs);
      list.forEach((c) => setBomDescSelected(c.description, true));
      savePrefs();
      render();
    });
    $("#bdNone").addEventListener("click", () => {
      state.selectedBomDescs = [];
      savePrefs();
      render();
    });
    document.querySelectorAll("input[name=viewMode]").forEach((el) => {
      el.addEventListener("change", () => {
        if (!el.checked) return;
        state.viewMode = el.value;
        savePrefs();
        render();
      });
    });
    $("#presetAdd").addEventListener("click", () => {
      const name = ($("#presetName").value || "").trim();
      const result = DisplayPresets.addOrUpdate(state.displayPresets, name, currentSnapshot());
      if (result.error === "empty") return toast("\u8bf7\u5148\u8f93\u5165\u65b9\u5f0f\u540d\u79f0");
      state.activePresetId = result.id;
      $("#presetName").value = "";
      savePrefs();
      render();
      toast(result.updated ? "\u5df2\u66f4\u65b0\u300c" + name + "\u300d" : "\u5df2\u6dfb\u52a0\u300c" + name + "\u300d");
    });
    $("#presetName").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        $("#presetAdd").click();
      }
    });
    $("#presetUpdate").addEventListener("click", () => {
      if (!state.activePresetId) return toast("\u8bf7\u5148\u70b9\u9009\u4e00\u4e2a\u5df2\u4fdd\u5b58\u7684\u65b9\u5f0f\uff0c\u6216\u5148\u6dfb\u52a0");
      const result = DisplayPresets.updateById(state.displayPresets, state.activePresetId, currentSnapshot());
      if (result.error) return toast("\u6ca1\u6709\u5f53\u524d\u65b9\u5f0f\u53ef\u66f4\u65b0");
      savePrefs();
      render();
      const name = (state.displayPresets.find((p) => p.id === state.activePresetId) || {}).name || "";
      toast("\u5df2\u66f4\u65b0\u300c" + name + "\u300d");
    });
    $("#colSelect").addEventListener("change", (e) => {
      state.activeCol = e.target.value;
      savePrefs();
      renderColumnProcessor();
      renderTable();
    });
    $("#colAddStep").addEventListener("click", () => {
      const type = $("#colAddType").value || "trim";
      const step = { type };
      if (type === "split") {
        step.sep = "/";
        step.index = 1;
      }
      if (type === "replace") {
        step.find = "";
        step.to = "";
        step.all = true;
      }
      if (type === "extract") {
        step.pattern = "";
        step.group = 0;
      }
      if (type === "date") step.format = "yyyy-mm-dd";
      if (type === "slice") step.from = 1;
      state.columnRules[state.activeCol] = (state.columnRules[state.activeCol] || []).concat([step]);
      savePrefs();
      render();
    });
    $("#colClear").addEventListener("click", () => {
      delete state.columnRules[state.activeCol];
      savePrefs();
      render();
    });
    $("#colClearAll").addEventListener("click", () => {
      state.columnRules = {};
      savePrefs();
      render();
    });

    $("#mapEnabled").addEventListener("change", (e) => {
      state.exportMap.enabled = e.target.checked;
      savePrefs();
      renderExportMap();
    });
    $("#mapFileName").addEventListener("input", (e) => {
      state.exportMap.fileName = e.target.value;
      savePrefs();
      renderMapSchemes();
    });
    $("#mapSchemeAdd").addEventListener("click", () => {
      const name = ($("#mapSchemeName").value || "").trim();
      const result = ExportMap.addOrUpdate(state.exportMapPresets, name, state.exportMap);
      if (result.error === "empty") return toast("请先输入方案名称");
      state.activeExportMapId = result.id;
      $("#mapSchemeName").value = "";
      savePrefs();
      renderMapSchemes();
      toast(result.updated ? "已更新「" + name + "」" : "已添加「" + name + "」");
    });
    $("#mapSchemeName").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        $("#mapSchemeAdd").click();
      }
    });
    $("#mapSchemeUpdate").addEventListener("click", () => {
      if (!state.activeExportMapId) return toast("请先点选一个已保存的方案，或先添加");
      const result = ExportMap.updateById(state.exportMapPresets, state.activeExportMapId, state.exportMap);
      if (result.error) return toast("没有当前方案可更新");
      savePrefs();
      renderMapSchemes();
      const name = (state.exportMapPresets.find((p) => p.id === state.activeExportMapId) || {}).name || "";
      toast("已更新「" + name + "」");
    });
    const mapDz = $("#mapDrop");
    const mapFile = $("#mapFile");
    ["dragenter", "dragover"].forEach((ev) =>
      mapDz.addEventListener(ev, (e) => {
        e.preventDefault();
        mapDz.classList.add("over");
      })
    );
    ["dragleave", "drop"].forEach((ev) =>
      mapDz.addEventListener(ev, (e) => {
        e.preventDefault();
        mapDz.classList.remove("over");
      })
    );
    mapDz.addEventListener("click", () => mapFile.click());
    mapDz.addEventListener("drop", (e) => {
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) readTemplateFile(file).then((t) => applyTemplateAoa(t.name, t.aoa)).catch((err) => toast(err.message || String(err)));
    });
    mapFile.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) readTemplateFile(file).then((t) => applyTemplateAoa(t.name, t.aoa)).catch((err) => toast(err.message || String(err)));
      e.target.value = "";
    });
    $("#mapAddCol").addEventListener("click", () => {
      state.exportMap.columns.push(ExportMap.emptyColumn("新列"));
      state.exportMap.enabled = true;
      savePrefs();
      renderExportMap();
    });
    $("#mapExportCfg").addEventListener("click", () => {
      const pack = currentMapPack();
      const cols = pack && pack.exportMap && pack.exportMap.columns ? pack.exportMap.columns.length : 0;
      const schemes = pack && pack.presets ? pack.presets.length : 0;
      if (!cols && !schemes) return toast("还没有可导出的映射或方案");
      downloadBlob(
        new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" }),
        ExportMap.ensureExt(state.exportMap.fileName || "kone-po-export-map", "json")
      );
      toast("已导出映射配置（含 " + schemes + " 个方案）。新页面用「导入」合并，重名会保留原来的");
    });
    $("#mapImportCfg").addEventListener("click", () => $("#mapCfgFile").click());
    $("#mapCfgFile").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const result = applyMapPack(JSON.parse(String(reader.result || "{}")), { merge: true });
          savePrefs();
          renderExportMap();
          const bits = [];
          if (result.added) bits.push("新增 " + result.added + " 个方案");
          if (result.kept) bits.push("保留同名 " + result.kept + " 个");
          if (!result.added && !result.kept) bits.push("没有新方案（可能已全部在列表里）");
          toast("已合并导入。" + bits.join("，"));
        } catch (err) {
          toast("映射配置无法读取：" + (err.message || err));
        }
      };
      reader.readAsText(file, "utf-8");
    });
    $("#mapFromCurrent").addEventListener("click", () => {
      state.exportMap.columns = ExportMap.columnsFromSources(columnOptions());
      state.exportMap.prefixRows = [];
      state.exportMap.templateName = "";
      state.exportMap.headerRow = 1;
      state.exportMap.enabled = true;
      savePrefs();
      renderExportMap();
      toast("已按当前识别列生成映射");
    });
    $("#mapClear").addEventListener("click", () => {
      state.exportMap = ExportMap.normalize({ fileName: state.exportMap.fileName });
      savePrefs();
      renderExportMap();
      toast("已清空映射");
    });
  }

  function addKeyword() {
    const v = $("#keywordInput").value.trim();
    if (!v) return;
    if (!state.extractKeywords.includes(v)) state.extractKeywords.push(v);
    $("#keywordInput").value = "";
    savePrefs();
    render();
  }

  loadPrefs();
  bind();
  restoreBundledMap()
    .then(function () {
      return loadDemo();
    })
    .catch((err) => {
      console.warn(err);
      toast("\u793a\u4f8b\u6570\u636e\u672a\u52a0\u8f7d\uff0c\u8bf7\u76f4\u63a5\u4e0a\u4f20 PDF");
    });
})();
