/* Expand recognized PO lines into the 巨通 BOM 「订单」 sheet. */
(function (global) {
  var ACCESSORY_FROM = 31;
  var COL = {
    A: 0,
    B: 1,
    C: 2,
    D: 3,
    E: 4,
    F: 5,
    G: 6,
    H: 7,
    I: 8,
    J: 9,
    K: 10,
    L: 11,
    M: 12,
    N: 13,
    O: 14,
    P: 15,
    Q: 16,
    R: 17,
    S: 18,
    T: 19,
    U: 20,
    V: 21,
    W: 22,
    X: 23,
    Y: 24,
  };

  var DEFAULT_KEYWORDS = [
    { word: "井道总高", code: "H" },
    { word: "额定载重", code: "Q" },
    { word: "底坑深度", code: "PH" },
    { word: "井道深度", code: "WD" },
    { word: "井道宽度", code: "WW" },
    { word: "是否贯通", code: "TR" },
    { word: "电梯产品平台", code: "PL" },
    { word: "轿厢深度", code: "DD" },
    { word: "轿厢宽度", code: "BB" },
    { word: "Sales order ref.", code: "SA" },
    { word: "日期", code: "DA" },
  ];

  var SHARED_LETTERS = ["A", "B", "C", "E", "W", "X", "Y"];
  var KIT_SPEC_LETTERS = ["F", "G", "H", "I", "J", "K", "L", "M"];
  var FILLABLE_LETTERS = SHARED_LETTERS.concat(KIT_SPEC_LETTERS);
  var SKIP_MAP_LETTERS = { D: 1, N: 1, O: 1, P: 1, Q: 1, R: 1, S: 1, T: 1, U: 1, V: 1 };
  var NUMERIC_LETTERS = { F: 1, G: 1, H: 1, I: 1, J: 1, M: 1, T: 1, W: 1, X: 1 };

  function colLetter(idx) {
    var s = "";
    var x = Number(idx) + 1;
    if (!(x > 0)) return "";
    while (x > 0) {
      var r = (x - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      x = Math.floor((x - 1) / 26);
    }
    return s;
  }

  function colIndex(letter) {
    if (COL[letter] != null) return COL[letter];
    var s = String(letter || "").toUpperCase();
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code < 65 || code > 90) return -1;
      n = n * 26 + (code - 64);
    }
    return n - 1;
  }

  function mergeHeaders(orderHeader, bomHeader) {
    var order = orderHeader && orderHeader.length ? orderHeader : DEFAULT_ORDER_HEADER;
    var bom = bomHeader || [];
    var n = Math.max(order.length, bom.length, DEFAULT_ORDER_HEADER.length);
    var out = [];
    for (var i = 0; i < n; i++) {
      var ot = order[i] != null && String(order[i]).trim() !== "" ? order[i] : "";
      var bt = bom[i] != null && String(bom[i]).trim() !== "" ? bom[i] : "";
      if (i < DEFAULT_ORDER_HEADER.length) out[i] = ot || DEFAULT_ORDER_HEADER[i] || bt;
      else out[i] = bt || ot;
    }
    return out;
  }

  function extraMapLetters(header) {
    var shown = {};
    SHARED_LETTERS.concat(KIT_SPEC_LETTERS).forEach(function (l) {
      shown[l] = 1;
    });
    var out = [];
    (header || []).forEach(function (title, i) {
      var letter = colLetter(i);
      if (!letter || shown[letter] || SKIP_MAP_LETTERS[letter]) return;
      var t = String(title == null ? "" : title).trim();
      if (!t || /最后一行|中间一行/.test(t)) return;
      out.push(letter);
    });
    return out;
  }

  function looksNumericHeader(title) {
    return /金额|价格|合计|数量|高\[|宽|深|载重/.test(String(title || ""));
  }
  var DEFAULT_COL_SOURCES = {
    A: "p:po",
    B: "p:salesOrderRef",
    C: "p:date",
    W: "p:price",
    X: "p:amount",
    Y: "p:arrDate",
  };
  var SHAFT_SPEC_SOURCES = {
    F: "k:井道总高",
    G: "k:额定载重",
    H: "k:底坑深度",
    I: "k:井道深度",
    J: "k:井道宽度",
    K: "k:是否贯通",
    L: "k:电梯产品平台",
    M: "p:qty",
  };
  var CAR_SPEC_SOURCES = {
    G: "k:额定载重",
    I: "k:轿厢深度",
    J: "k:轿厢宽度",
    K: "k:是否贯通",
    M: "p:qty",
  };

  var DEFAULT_ORDER_HEADER = [
    "采购单号",
    "销售订单号",
    "订单日期",
    "月",
    "客户名称",
    "井道总高H[mm]",
    "额定载重Q[kg]",
    "底坑深度PH",
    "井道深度__WD[mm]/轿厢深度__DD",
    "井道宽度_WW[mm] /轿厢宽度_BB",
    "是否贯通",
    "电梯产品平台",
    "井道照明灯/  轿顶照明灯",
    "HL物料号",
    "客户物料号",
    "产品名称",
    "巨通规格型号",
    "海联规格型号",
    "单位",
    "数量",
    "单价（未税）",
    "金额（未税）",
    "识别单价（未税）",
    "识别金额（未税）",
    "客户预交期",
  ];

  function cellVal(cell) {
    if (cell == null) return null;
    if (typeof cell === "object" && !Array.isArray(cell)) {
      if (cell.f != null && String(cell.f).trim()) {
        var f = String(cell.f).trim();
        return f.charAt(0) === "=" ? f : "=" + f;
      }
      if (cell.v != null) return cell.v;
    }
    return cell;
  }

  function isFormula(v) {
    return typeof v === "string" && v.charAt(0) === "=";
  }

  function shiftFormula(formula, rowDelta) {
    if (!isFormula(formula) || !rowDelta) return formula;
    return String(formula).replace(/(\$?)([A-Za-z]{1,3})(\$?)(\d+)/g, function (_, absCol, col, absRow, row) {
      if (absRow === "$") return absCol + col + absRow + row;
      return absCol + col + absRow + (Number(row) + rowDelta);
    });
  }

  function normMat(s) {
    return String(s || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "");
  }

  function materialsMatch(poMat, bomO, poDesc) {
    var a = normMat(poMat);
    var b = normMat(bomO);
    if (!a || !b) return false;
    if (a === b) return true;
    var cut = b.search(/[-：:]/);
    if (cut > 0 && a === b.slice(0, cut)) {
      var suffix = String(bomO || "").slice(String(bomO).search(/[-：:]/) + 1);
      var blob = String(poDesc || "");
      if (!suffix) return true;
      return blob.indexOf(suffix) >= 0 || blob.indexOf(String(bomO || "")) >= 0;
    }
    return false;
  }

  function firstNumber(s) {
    if (typeof s === "number" && isFinite(s)) return s;
    var m = String(s == null ? "" : s)
      .replace(/,/g, "")
      .match(/-?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : "";
  }

  function parseKeywords(rows) {
    var out = DEFAULT_KEYWORDS.slice();
    (rows || []).forEach(function (row, i) {
      if (i === 0) return;
      var word = row && row[0];
      var code = row && row[1];
      if (!word || !code) return;
      var item = { word: String(word).split(",")[0].trim(), code: String(code).trim() };
      var idx = out.findIndex(function (k) {
        return k.code === item.code;
      });
      if (idx >= 0) out[idx] = item;
      else out.push(item);
    });
    return out;
  }

  function wordsForCode(keywords, code) {
    var list = [];
    (keywords || DEFAULT_KEYWORDS).forEach(function (k) {
      if (k.code === code && k.word) list.push(k.word);
    });
    return list;
  }

  function specRaw(item, needles) {
    var specs = (item && item.specs) || [];
    for (var i = 0; i < needles.length; i++) {
      var n = String(needles[i] || "").toLowerCase();
      if (!n) continue;
      for (var j = 0; j < specs.length; j++) {
        var s = specs[j] || {};
        var key = String(s.key || "").toLowerCase();
        var code = String(s.code || "").toLowerCase();
        if (key.indexOf(n) >= 0 || code === n) return s.value || s.code || "";
      }
    }
    return "";
  }

  function specFor(item, keywords, code, extra) {
    var needles = wordsForCode(keywords, code).concat(extra || []);
    return specRaw(item, needles);
  }

  function ynThrough(v) {
    var s = String(v || "").trim();
    if (!s) return "";
    if (/否|非贯通|no|n\b|false/i.test(s)) return "否";
    if (/是|贯通|yes|y\b|true|through/i.test(s)) return "是";
    return s;
  }

  function platformOf(v) {
    var s = String(v || "").trim();
    if (!s) return "";
    if (/\bMONO\b/i.test(s)) return /小机房|MINI/i.test(s) ? s : "MONO";
    return s;
  }

  function parseLooseDate(v) {
    if (!v) return "";
    if (v instanceof Date && !isNaN(v.getTime())) return v;
    var s = String(v).trim();
    var m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return s;
  }

  function rowCells(src, len) {
    var out = [];
    var n = len || 25;
    for (var i = 0; i < n; i++) out.push(src && src[i] != null ? cellVal(src[i]) : null);
    return out;
  }

  function headerCol(header, re, fallback) {
    var row = header || [];
    for (var i = 0; i < row.length; i++) {
      if (re.test(String(row[i] || ""))) return i;
    }
    return fallback;
  }

  function detectAccessoryFrom(bomRows) {
    var rows = bomRows || [];
    if (rows.length < 2) return ACCESSORY_FROM;
    var xCol = headerCol(rows[0], /最后一行/, COL.X);
    var marker = firstNumber(cellVal(rows[1][xCol]));
    if (marker >= 2) return marker + 1;
    var sawFormula = false;
    for (var i = 1; i < rows.length; i++) {
      var t = cellVal(rows[i] && rows[i][COL.T]);
      if (isFormula(t)) sawFormula = true;
      else if (sawFormula && t !== null && t !== "") return i + 1;
    }
    return ACCESSORY_FROM;
  }

  function parseTemplate(raw) {
    var bomRows = (raw && raw.bomRows) || [];
    if (!bomRows.length) throw new Error("BOM 表为空");
    var accessoryFrom = detectAccessoryFrom(bomRows) || Number(raw.accessoryFromRow) || ACCESSORY_FROM;
    var keywords = parseKeywords(raw.keywords);
    var header = mergeHeaders(raw.orderHeader, bomRows[0]);
    var width = header.length;
    var extraLetters = extraMapLetters(header);
    var body = bomRows.slice(1);
    var kits = [];
    var accessories = [];
    var i = 0;
    while (i < body.length) {
      var excelRow = i + 2;
      var cells = rowCells(body[i], width);
      var o = cells[COL.O];
      if (excelRow >= accessoryFrom) {
        accessories.push({
          srcRow: excelRow,
          cells: cells,
          customerMat: String(o || ""),
          productName: String(cells[COL.P] || ""),
          specQ: String(cells[COL.Q] || ""),
          specR: String(cells[COL.R] || ""),
        });
        i += 1;
        continue;
      }
      var block = [];
      while (i < body.length) {
        var r = i + 2;
        if (r >= accessoryFrom) break;
        var c = rowCells(body[i], width);
        if (String(c[COL.O] || "") !== String(o || "")) break;
        block.push({ srcRow: r, cells: c });
        i += 1;
      }
      if (block.length && o) {
        kits.push({ customerMat: String(o), rows: block });
      }
    }
    return {
      header: header,
      kits: kits,
      accessories: accessories,
      keywords: keywords,
      accessoryFrom: accessoryFrom,
      extraLetters: extraLetters,
    };
  }

  function kitForMaterial(template, poMat) {
    var hits = [];
    (template.kits || []).forEach(function (kit) {
      if (materialsMatch(poMat, kit.customerMat, "")) hits.push(kit);
    });
    return hits;
  }

  function familyCode(mat) {
    var n = normMat(mat);
    var cut = n.search(/[-：:]/);
    return cut > 0 ? n.slice(0, cut) : n;
  }

  function familyMatch(poMat, bomO) {
    var a = normMat(poMat);
    var b = normMat(bomO);
    if (!a || !b) return false;
    if (a === b) return true;
    if (familyCode(a) === familyCode(b)) return true;
    return b.indexOf(a) === 0 && /[-：:]/.test(b.slice(a.length, a.length + 1));
  }

  function compactText(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/\s+/g, "");
  }

  function isRemarkKey(s) {
    return /备注/.test(String(s || ""));
  }

  function remarkText(item) {
    var parts = [];
    ((item && item.specs) || []).forEach(function (s) {
      if (isRemarkKey(s && s.key) || isRemarkKey(s && s.code)) {
        parts.push(s.key, s.code, s.value);
      }
    });
    ((item && item.bom) || []).forEach(function (b) {
      parts.push.apply(parts, b.remarks || []);
      var rf = b.remarkFields || {};
      Object.keys(rf).forEach(function (k) {
        parts.push(rf[k]);
      });
    });
    return parts.filter(Boolean).join(" ");
  }

  function containsProductName(row, hay) {
    var name = compactText(row && row.productName);
    return name.length >= 2 && compactText(hay).indexOf(name) >= 0;
  }

  function productScore(row, blob) {
    var hay = compactText(blob);
    if (!hay) return 0;
    var score = 0;
    var fields = [row.productName, row.specQ, row.specR];
    fields.forEach(function (field) {
      var t = compactText(field);
      if (t && hay.indexOf(t) >= 0) score += 4;
    });
    String(row.productName || "")
      .split(/[/，,、\s]+/)
      .forEach(function (tok) {
        var t = compactText(tok);
        if (t.length >= 2 && hay.indexOf(t) >= 0) score += 2;
      });
    var suffix = String(row.customerMat || "");
    var cut = suffix.search(/[-：:]/);
    if (cut > 0) {
      var rest = compactText(suffix.slice(cut + 1));
      if (rest.length >= 2 && hay.indexOf(rest) >= 0) score += 3;
    }
    return score;
  }

  function itemProductText(item, mapping, getValue, doc, extra) {
    var parts = [item && item.description, item && item.material, remarkText(item), extra];
    ((item && item.specs) || []).forEach(function (s) {
      parts.push(s.key, s.code, s.value);
    });
    ((item && item.bom) || []).forEach(function (b) {
      parts.push(b.material, b.description);
      var rf = b.remarkFields || {};
      Object.keys(rf).forEach(function (k) {
        parts.push(rf[k]);
      });
    });
    if (mapping && mapping.productSource && typeof getValue === "function") {
      parts.push(getValue({ doc: doc, item: item, kind: "parent" }, mapping.productSource));
    }
    return parts.filter(Boolean).join(" ");
  }

  function accessoriesForMaterial(template, poMat, poDesc) {
    return accessoriesForItem(template, poMat, { description: poDesc || "", material: poMat }, null, null, null);
  }

  function accessoriesForItem(template, poMat, item, mapping, getValue, doc, extraText) {
    var family = (template.accessories || []).filter(function (row) {
      return familyMatch(poMat, row.customerMat);
    });
    if (!family.length) {
      return (template.accessories || []).filter(function (row) {
        return materialsMatch(poMat, row.customerMat, (item && item.description) || "");
      });
    }
    var extra = extraText;
    if (extra == null && mapping && typeof mapping.exportProductText === "function") {
      extra = mapping.exportProductText(item, doc);
    }
    extra = extra || "";
    var remarkHay = compactText(remarkText(item) + " " + extra);
    var remarkHits = family.filter(function (row) {
      return containsProductName(row, remarkHay);
    });
    if (remarkHits.length) return remarkHits;
    var blob = itemProductText(item || {}, mapping, getValue, doc, extra);
    var nameHits = family.filter(function (row) {
      return containsProductName(row, blob);
    });
    if (nameHits.length) return nameHits;
    var ranked = family
      .map(function (row) {
        return { row: row, score: productScore(row, blob) };
      })
      .sort(function (a, b) {
        return b.score - a.score;
      });
    var hits = ranked.filter(function (x) {
      return x.score > 0 && containsProductName(x.row, blob);
    });
    if (hits.length) {
      return hits.map(function (x) {
        return x.row;
      });
    }
    var exact = family.filter(function (row) {
      return normMat(row.customerMat) === normMat(poMat);
    });
    if (exact.length) return exact;
    return [];
  }

  function accessoryEnabled(mapping, row) {
    if (!mapping) return true;
    var key = String(row.srcRow);
    if (mapping.accessoryRows && Object.prototype.hasOwnProperty.call(mapping.accessoryRows, key)) {
      return !!mapping.accessoryRows[key];
    }
    if (mapping.accessories && Object.prototype.hasOwnProperty.call(mapping.accessories, row.customerMat)) {
      return !!mapping.accessories[row.customerMat];
    }
    return true;
  }

  function poCell(po) {
    var s = String(po || "").trim();
    if (/^\d+$/.test(s)) return Number(s);
    return s;
  }

  function groupByPo(parents) {
    var map = [];
    var index = {};
    (parents || []).forEach(function (row) {
      var doc = row.doc || {};
      var item = row.item || {};
      var po = String((doc.header && doc.header.poNumber) || item.po || "");
      if (!po) po = "_";
      if (!index[po]) {
        index[po] = { po: po, doc: doc, items: [] };
        map.push(index[po]);
      }
      index[po].items.push(item);
    });
    return map;
  }

  function isCarKit(kit) {
    var name = kit && kit.rows && kit.rows[0] ? String(kit.rows[0].cells[COL.P] || "") : "";
    var mat = kit && kit.customerMat ? kit.customerMat : kit;
    return /51872514/.test(String(mat || "")) || /轿顶/.test(name);
  }

  function defaultSpecSources(kit) {
    return isCarKit(kit) ? Object.assign({}, CAR_SPEC_SOURCES) : Object.assign({}, SHAFT_SPEC_SOURCES);
  }

  function sourceForLetter(mapping, letter, material) {
    if (!mapping) return "";
    if (material && mapping.materialColumns && mapping.materialColumns[material] && mapping.materialColumns[material][letter]) {
      return mapping.materialColumns[material][letter];
    }
    if (mapping.columns && mapping.columns[letter]) return mapping.columns[letter];
    return "";
  }

  function mappingHas(mapping, letter, material) {
    return !!sourceForLetter(mapping, letter, material);
  }

  function mappedValue(item, doc, mapping, letter, getValue, asNumber, material) {
    var src = sourceForLetter(mapping, letter, material);
    if (!src || typeof getValue !== "function") return "";
    var v = getValue({ doc: doc, item: item, kind: "parent" }, src);
    if (v == null || v === "") return "";
    if (letter === "C" || letter === "Y") return parseLooseDate(v);
    if (letter === "A") return poCell(v);
    return asNumber ? firstNumber(v) : v;
  }

  function isDefaultRecognizedSource(letter, src) {
    if (letter === "W") return !src || src === "p:price";
    if (letter === "X") return !src || src === "p:amount";
    return false;
  }

  function writeRecognizedWX(cells, opts) {
    var mapping = opts.mapping;
    var material = opts.material || "";
    var idx = opts.idx || 0;
    var wSrc = sourceForLetter(mapping, "W", material);
    var xSrc = sourceForLetter(mapping, "X", material);
    if (isDefaultRecognizedSource("W", wSrc)) {
      cells[COL.W] = idx === 0 ? opts.price : null;
    }
    if (isDefaultRecognizedSource("X", xSrc)) {
      cells[COL.X] = idx === 0 ? opts.amount : null;
    }
  }

  function overlayHeader(dest, item, doc, specs, opts) {
    var h = (doc && doc.header) || {};
    var mapping = opts.mapping;
    var getValue = opts.getValue;
    var material = opts.material || "";
    function put(letter, fallback) {
      var idx = colIndex(letter);
      if (idx < 0) return;
      var title = opts.header && opts.header[idx];
      var asNumber = !!NUMERIC_LETTERS[letter] || looksNumericHeader(title);
      if (mappingHas(mapping, letter, material) && typeof getValue === "function") {
        dest[idx] = mappedValue(item, doc, mapping, letter, getValue, asNumber, material);
        return;
      }
      dest[idx] = fallback;
    }
    put("A", poCell(opts.po));
    put("B", item.salesOrderRef || h.salesOrderRef || dest[COL.B] || "");
    put("C", parseLooseDate(h.date || specFor(item, opts.keywords, "DA", ["日期"])));
    dest[COL.D] = isFormula(dest[COL.D]) ? dest[COL.D] : "=MONTH(C" + opts.destRow + ")";
    put("E", h.companyZh || h.buyerName || dest[COL.E] || "巨人通力电梯有限公司");
    if (opts.fillKitSpecs) {
      put("F", specs.H !== "" ? specs.H : dest[COL.F]);
      put("G", specs.Q !== "" ? specs.Q : dest[COL.G]);
      put("H", specs.PH !== "" ? specs.PH : dest[COL.H]);
      put("I", specs.I !== "" ? specs.I : dest[COL.I]);
      put("J", specs.J !== "" ? specs.J : dest[COL.J]);
      put("K", specs.TR !== "" ? specs.TR : dest[COL.K]);
      put("L", specs.PL !== "" ? specs.PL : dest[COL.L]);
      put("M", specs.M !== "" && specs.M != null ? specs.M : dest[COL.M]);
    }
    put("Y", parseLooseDate(item.arrDate || item.reqShippingDate || ""));
    put("W", opts.recogPrice != null ? opts.recogPrice : null);
    put("X", opts.recogAmount != null ? opts.recogAmount : null);
    (opts.extraLetters || []).forEach(function (letter) {
      var idx = colIndex(letter);
      put(letter, idx >= 0 ? dest[idx] : "");
    });
  }

  function normalizeMapping(raw, template) {
    var tpl = template && template.kits ? template : parseTemplate(template || { bomRows: [] });
    var src = raw && typeof raw === "object" ? raw : {};
    var columns = {};
    SHARED_LETTERS.concat(tpl.extraLetters || []).forEach(function (letter) {
      if (src.columns && src.columns[letter] != null) columns[letter] = String(src.columns[letter] || "");
      else columns[letter] = DEFAULT_COL_SOURCES[letter] || "";
    });
    var materialColumns = {};
    (tpl.kits || []).forEach(function (kit) {
      var defs = defaultSpecSources(kit);
      var fromMat = (src.materialColumns && src.materialColumns[kit.customerMat]) || {};
      var cols = {};
      KIT_SPEC_LETTERS.forEach(function (letter) {
        if (fromMat[letter] != null) cols[letter] = String(fromMat[letter] || "");
        else if (src.columns && src.columns[letter] != null && !isCarKit(kit)) cols[letter] = String(src.columns[letter] || "");
        else cols[letter] = defs[letter] || "";
      });
      materialColumns[kit.customerMat] = cols;
    });
    var kits = {};
    (tpl.kits || []).forEach(function (kit) {
      var on = true;
      if (src.kits && Object.prototype.hasOwnProperty.call(src.kits, kit.customerMat)) on = !!src.kits[kit.customerMat];
      kits[kit.customerMat] = on;
    });
    var accessories = {};
    var accessoryRows = {};
    (tpl.accessories || []).forEach(function (row) {
      var rowOn = true;
      var key = String(row.srcRow);
      if (src.accessoryRows && Object.prototype.hasOwnProperty.call(src.accessoryRows, key)) {
        rowOn = !!src.accessoryRows[key];
      } else if (src.accessories && Object.prototype.hasOwnProperty.call(src.accessories, row.customerMat)) {
        rowOn = !!src.accessories[row.customerMat];
      }
      accessoryRows[key] = rowOn;
      accessories[row.customerMat] = rowOn;
    });
    return {
      matchSource: src.matchSource || "p:material",
      productSource: src.productSource || "p:description",
      columns: columns,
      materialColumns: materialColumns,
      kits: kits,
      accessories: accessories,
      accessoryRows: accessoryRows,
    };
  }

  function itemMatchKey(item, doc, mapping, getValue) {
    var src = (mapping && mapping.matchSource) || "p:material";
    if (src === "p:material" || typeof getValue !== "function") return item.material || "";
    var v = getValue({ doc: doc, item: item, kind: "parent" }, src);
    return v == null || v === "" ? item.material || "" : String(v);
  }

  function specsFromItem(item, keywords, kitKind) {
    var H = firstNumber(specFor(item, keywords, "H", ["井道总高"]));
    var Q = firstNumber(specFor(item, keywords, "Q", ["额定载重"]));
    var PH = firstNumber(specFor(item, keywords, "PH", ["底坑"]));
    var WD = firstNumber(specFor(item, keywords, "WD", ["井道深度"]));
    var WW = firstNumber(specFor(item, keywords, "WW", ["井道宽度"]));
    var DD = firstNumber(specFor(item, keywords, "DD", ["轿厢深度"]));
    var BB = firstNumber(specFor(item, keywords, "BB", ["轿厢宽度"]));
    var TR = ynThrough(specFor(item, keywords, "TR", ["是否贯通", "贯通"]));
    var PL = platformOf(specFor(item, keywords, "PL", ["电梯产品平台", "产品平台"]));
    var I = kitKind === "car" ? (DD !== "" ? DD : WD) : WD !== "" ? WD : DD;
    var J = kitKind === "car" ? (BB !== "" ? BB : WW) : WW !== "" ? WW : BB;
    return { H: H, Q: Q, PH: PH, I: I, J: J, TR: TR, PL: PL, M: firstNumber(item.qty) };
  }

  function emitKit(outRows, kit, item, doc, template, firstPrice, options) {
    options = options || {};
    var destStart = outRows.length + 2;
    var rowDelta = destStart - kit.rows[0].srcRow;
    var kind = isCarKit(kit) ? "car" : "shaft";
    var specs = specsFromItem(item, template.keywords, kind);
    kit.rows.forEach(function (src, idx) {
      var destRow = destStart + idx;
      var cells = src.cells.slice();
      if (isFormula(cells[COL.T])) cells[COL.T] = shiftFormula(cells[COL.T], rowDelta);
      cells[COL.D] = shiftFormula(cells[COL.D], rowDelta) || "=MONTH(C" + destRow + ")";
      var v = cells[COL.V];
      cells[COL.V] = isFormula(v) ? shiftFormula(v, rowDelta) : "=U" + destRow + "*T" + destRow;
      (template.extraLetters || []).forEach(function (letter) {
        var ei = colIndex(letter);
        if (ei >= 0 && isFormula(cells[ei])) cells[ei] = shiftFormula(cells[ei], rowDelta);
      });
      overlayHeader(cells, item, doc, specs, {
        po: (doc.header && doc.header.poNumber) || "",
        destRow: destRow,
        keywords: template.keywords,
        recogPrice: idx === 0 ? firstPrice.price : null,
        recogAmount: idx === 0 ? firstPrice.amount : null,
        mapping: options.mapping,
        getValue: options.getValue,
        material: kit.customerMat,
        fillKitSpecs: true,
        extraLetters: template.extraLetters,
        header: template.header,
      });
      while (cells.length < (template.header || []).length) cells.push(null);
      writeRecognizedWX(cells, {
        mapping: options.mapping,
        material: kit.customerMat,
        idx: idx,
        price: firstPrice.price,
        amount: firstPrice.amount,
      });
      outRows.push(cells);
    });
  }

  function emitAccessory(outRows, acc, item, doc, template, options) {
    options = options || {};
    var destRow = outRows.length + 2;
    var cells = acc.cells.slice();
    if (isFormula(cells[COL.T])) {
      cells[COL.T] = shiftFormula(cells[COL.T], destRow - acc.srcRow);
    } else {
      var qty = firstNumber(item.qty);
      cells[COL.T] = qty === "" ? item.qty : qty;
    }
    cells[COL.D] = isFormula(cells[COL.D])
      ? shiftFormula(cells[COL.D], destRow - acc.srcRow)
      : "=MONTH(C" + destRow + ")";
    if (isFormula(cells[COL.V])) {
      cells[COL.V] = shiftFormula(cells[COL.V], destRow - acc.srcRow);
    } else if (cells[COL.U] != null && cells[COL.U] !== "") {
      cells[COL.V] = "=U" + destRow + "*T" + destRow;
    }
    var specs = specsFromItem(item, template.keywords, "acc");
    overlayHeader(cells, item, doc, specs, {
      po: (doc.header && doc.header.poNumber) || "",
      destRow: destRow,
      keywords: template.keywords,
      recogPrice: item.price,
      recogAmount: item.amount,
      mapping: options.mapping,
      getValue: options.getValue,
      material: acc.customerMat,
      fillKitSpecs: false,
      extraLetters: template.extraLetters,
      header: template.header,
    });
    while (cells.length < (template.header || []).length) cells.push(null);
    writeRecognizedWX(cells, {
      mapping: options.mapping,
      material: acc.customerMat,
      idx: 0,
      price: item.price != null ? firstNumber(item.price) : item.price,
      amount: item.amount != null ? firstNumber(item.amount) : item.amount,
    });
    outRows.push(cells);
  }

  function fillOrder(template, parents, options) {
    options = options || {};
    var tpl = template.kits ? template : parseTemplate(template);
    var mapping = normalizeMapping(options.mapping, tpl);
    mapping.exportProductText = options.exportProductText;
    var ctx = { mapping: mapping, getValue: options.getValue };
    var groups = groupByPo(parents);
    var outRows = [];
    var unmatched = [];
    groups.forEach(function (g) {
      var poKey = g.po;
      var kitEmitted = {};
      function itemMat(item) {
        return itemMatchKey(item, g.doc, mapping, options.getValue);
      }
      function kitsFor(item) {
        return kitForMaterial(tpl, itemMat(item)).filter(function (kit) {
          return mapping.kits[kit.customerMat] !== false;
        });
      }
      g.items.forEach(function (item) {
        kitsFor(item).forEach(function (kit) {
          var mark = poKey + "||" + kit.customerMat;
          if (kitEmitted[mark]) return;
          kitEmitted[mark] = true;
          emitKit(
            outRows,
            kit,
            item,
            g.doc,
            tpl,
            {
              price: firstNumber(item.price),
              amount: firstNumber(item.amount),
            },
            ctx
          );
        });
      });
      g.items.forEach(function (item) {
        if (kitsFor(item).length) return;
        var mat = itemMat(item);
        var extra =
          typeof options.exportProductText === "function" ? options.exportProductText(item, g.doc) : "";
        var accs = accessoriesForItem(tpl, mat, item, mapping, options.getValue, g.doc, extra).filter(function (acc) {
          return accessoryEnabled(mapping, acc);
        });
        if (accs.length) {
          accs.forEach(function (acc) {
            emitAccessory(outRows, acc, item, g.doc, tpl, ctx);
          });
          return;
        }
        if (normMat(mat)) unmatched.push({ po: poKey, material: mat, pos: item.pos });
      });
    });
    var aoa = [tpl.header.slice()];
    outRows.forEach(function (r) {
      aoa.push(r.slice(0, tpl.header.length));
    });
    return { aoa: aoa, unmatched: unmatched, rowCount: outRows.length };
  }

  function recognizeAoa(parents) {
    var aoa = [["文件名", "采购单号", "项目物料", "交货期", "数量"]];
    (parents || []).forEach(function (row) {
      var doc = row.doc || {};
      var item = row.item || {};
      aoa.push([
        doc.file || "",
        (doc.header && doc.header.poNumber) || "",
        item.material || "",
        item.arrDate || "",
        item.qty != null ? item.qty : "",
      ]);
    });
    return aoa;
  }

  function sheetToRows(ws) {
    if (!ws) return [];
    var ref = ws["!ref"];
    if (!ref) return [];
    var XLSX = global.XLSX;
    var range = XLSX.utils.decode_range(ref);
    var rows = [];
    for (var r = range.s.r; r <= range.e.r; r++) {
      var row = [];
      for (var c = range.s.c; c <= range.e.c; c++) {
        var addr = XLSX.utils.encode_cell({ r: r, c: c });
        var cell = ws[addr];
        if (!cell) row.push(null);
        else if (cell.f) row.push({ f: cell.f, v: cell.v });
        else row.push(cell.v != null ? cell.v : null);
      }
      rows.push(row);
    }
    return rows;
  }

  function templateFromWorkbook(wb) {
    return parseTemplate(rawTemplateFromWorkbook(wb));
  }

  function rawTemplateFromWorkbook(wb) {
    var XLSX = global.XLSX;
    if (!wb || !XLSX) throw new Error("缺少工作簿");
    var bomWs = wb.Sheets["BOM"];
    if (!bomWs) throw new Error("工作簿没有 BOM 表");
    var orderWs = wb.Sheets["订单"];
    var kwWs = wb.Sheets["关键字"];
    var bomRows = sheetToRows(bomWs);
    return {
      bomRows: bomRows,
      keywords: sheetToRows(kwWs),
      orderHeader: orderWs ? sheetToRows(orderWs)[0] : DEFAULT_ORDER_HEADER,
      accessoryFromRow: detectAccessoryFrom(bomRows),
    };
  }

  function templateSummary(tpl) {
    tpl = tpl && tpl.kits ? tpl : parseTemplate(tpl);
    return {
      kitCount: (tpl.kits || []).length,
      kitMats: (tpl.kits || []).map(function (k) {
        return k.customerMat;
      }),
      accessoryCount: (tpl.accessories || []).length,
      accessoryFrom: tpl.accessoryFrom,
      lastKitRow: tpl.accessoryFrom - 1,
    };
  }

  function asExcelCell(v) {
    if (v == null || v === "") return null;
    if (typeof v === "object" && !(v instanceof Date) && v.f) {
      return { t: "n", f: String(v.f).replace(/^=/, "") };
    }
    if (typeof v === "string" && v.charAt(0) === "=") return { t: "n", f: v.slice(1) };
    return v;
  }

  function writeSheet(wb, name, aoa) {
    var XLSX = global.XLSX;
    var rows = (aoa || []).map(function (row) {
      return (row || []).map(asExcelCell);
    });
    var ws = XLSX.utils.aoa_to_sheet(rows);
    var ref = ws["!ref"];
    if (ref) {
      var range = XLSX.utils.decode_range(ref);
      for (var r = range.s.r; r <= range.e.r; r++) {
        for (var c = range.s.c; c <= range.e.c; c++) {
          var addr = XLSX.utils.encode_cell({ r: r, c: c });
          var cell = ws[addr];
          if (cell && cell.t === "s" && typeof cell.v === "string" && cell.v.charAt(0) === "=") {
            cell.f = cell.v.slice(1);
            cell.t = "n";
            delete cell.v;
            delete cell.w;
          }
        }
      }
    }
    wb.Sheets[name] = ws;
    if (wb.SheetNames.indexOf(name) < 0) wb.SheetNames.push(name);
  }

  function fillWorkbook(wb, parents, options) {
    var tpl = templateFromWorkbook(wb);
    var filled = fillOrder(tpl, parents, options);
    var sum = templateSummary(tpl);
    filled.accessoryFrom = sum.accessoryFrom;
    filled.kitCount = sum.kitCount;
    filled.accessoryCount = sum.accessoryCount;
    writeSheet(wb, "订单", filled.aoa);
    writeSheet(wb, "识别表", recognizeAoa(parents));
    return filled;
  }

  function workbookFromRaw(raw) {
    var XLSX = global.XLSX;
    if (!XLSX) throw new Error("缺少 Excel 库");
    var wb = XLSX.utils.book_new();
    writeSheet(wb, "BOM", (raw && raw.bomRows) || []);
    if (raw && raw.keywords) writeSheet(wb, "关键字", raw.keywords);
    writeSheet(wb, "订单", [(raw && raw.orderHeader) || DEFAULT_ORDER_HEADER]);
    writeSheet(wb, "识别表", [["文件名", "采购单号", "项目物料", "交货期", "数量"]]);
    return wb;
  }

  function fillRawWorkbook(raw, parents, options) {
    var filled = fillOrder(raw, parents, options);
    var wb = workbookFromRaw(raw);
    var sum = templateSummary(raw);
    filled.accessoryFrom = sum.accessoryFrom;
    filled.kitCount = sum.kitCount;
    filled.accessoryCount = sum.accessoryCount;
    writeSheet(wb, "订单", filled.aoa);
    writeSheet(wb, "识别表", recognizeAoa(parents));
    filled.wb = wb;
    return filled;
  }

  var api = {
    ACCESSORY_FROM: ACCESSORY_FROM,
    parseTemplate: parseTemplate,
    detectAccessoryFrom: detectAccessoryFrom,
    fillOrder: fillOrder,
    fillWorkbook: fillWorkbook,
    workbookFromRaw: workbookFromRaw,
    fillRawWorkbook: fillRawWorkbook,
    templateFromWorkbook: templateFromWorkbook,
    rawTemplateFromWorkbook: rawTemplateFromWorkbook,
    templateSummary: templateSummary,
    normalizeMapping: normalizeMapping,
    accessoriesForItem: accessoriesForItem,
    accessoriesForMaterial: accessoriesForMaterial,
    familyCode: familyCode,
    productScore: productScore,
    remarkText: remarkText,
    containsProductName: containsProductName,
    FILLABLE_LETTERS: FILLABLE_LETTERS,
    SHARED_LETTERS: SHARED_LETTERS,
    KIT_SPEC_LETTERS: KIT_SPEC_LETTERS,
    DEFAULT_COL_SOURCES: DEFAULT_COL_SOURCES,
    asExcelCell: asExcelCell,
    materialsMatch: materialsMatch,
    shiftFormula: shiftFormula,
    recognizeAoa: recognizeAoa,
    DEFAULT_KEYWORDS: DEFAULT_KEYWORDS,
    colLetter: colLetter,
    colIndex: colIndex,
    extraMapLetters: extraMapLetters,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.BomOrderFill = api;
})(typeof window !== "undefined" ? window : globalThis);
