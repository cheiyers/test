#!/usr/bin/env node
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const F = require(path.join(__dirname, "../assets/js/bom-order-fill.js"));

const tplRaw = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/jutong-bom-template.json"), "utf8"));
const tpl = F.parseTemplate(tplRaw);

assert.strictEqual(tpl.kits.length, 2, "two formula kits");
assert.strictEqual(tpl.kits[0].customerMat, "KM51872511V000");
assert.strictEqual(tpl.kits[0].rows.length, 19);
assert.strictEqual(tpl.kits[1].customerMat, "KM51872514V000");
assert.strictEqual(tpl.kits[1].rows.length, 10);
assert.strictEqual(tpl.accessories.length, 7);
assert.strictEqual(tpl.accessoryFrom, 31);
assert.strictEqual(F.detectAccessoryFrom(tplRaw.bomRows), 31);
assert.deepStrictEqual(tpl.extraLetters || [], []);
assert.strictEqual(F.colLetter(25), "Z");
assert.strictEqual(F.colIndex("Z"), 25);
assert.strictEqual(F.colLetter(26), "AA");

const moved = JSON.parse(JSON.stringify(tplRaw));
moved.bomRows[1][23] = 20;
moved.accessoryFromRow = 99;
const movedTpl = F.parseTemplate(moved);
assert.strictEqual(movedTpl.accessoryFrom, 21, "BOM X2 last kit row drives the split");
assert.strictEqual(movedTpl.kits.length, 1);
assert.ok(movedTpl.accessories.length > 7, "former car kit becomes accessories after the split");
assert.strictEqual(F.templateSummary(movedTpl).lastKitRow, 20);

assert.strictEqual(F.materialsMatch("KM51872511V000", "KM51872511V000"), true);
assert.strictEqual(F.materialsMatch("km52235917v001", "KM52235917V001"), true);
assert.strictEqual(F.materialsMatch("GKGGC2298C", "GKGGC2298C"), true);
assert.strictEqual(F.materialsMatch("GKGGC2298C", "GKGGC2298C-浪涌保护器：TA40-385P3N", ""), false);
assert.strictEqual(
  F.materialsMatch("GKGGC2298C", "GKGGC2298C-浪涌保护器：TA40-385P3N", "浪涌保护器：TA40-385P3N"),
  true
);

assert.strictEqual(F.shiftFormula("=M3-T2", 30), "=M33-T32");
assert.strictEqual(F.shiftFormula("=(T22+T23)*2+2", 10), "=(T32+T33)*2+2");
assert.strictEqual(F.shiftFormula("=IF($A$2>0,T6,0)", 30), "=IF($A$2>0,T36,0)");

function spec(key, value) {
  return { key, value };
}

const shaftItem = {
  pos: "10",
  material: "KM51872511V000",
  qty: 4,
  unit: "PC",
  price: "264.36",
  amount: "264.36",
  salesOrderRef: "9999041567",
  arrDate: "21.12.2026",
  description: "井道照明",
  specs: [
    spec("井道总高, [mm]", 60200),
    spec("额定载重,Q[kg]", 1250),
    spec("底坑深度, PH[mm]", 1600),
    spec("井道深度", 2000),
    spec("井道宽度", 2700),
    spec("是否贯通", "否"),
    spec("电梯产品平台", "MINI小机房"),
  ],
};
const carItem = {
  pos: "20",
  material: "KM51872514V000",
  qty: 2,
  price: "102.88",
  amount: "102.88",
  salesOrderRef: "9999041567",
  arrDate: "21.12.2026",
  specs: [
    spec("额定载重,Q[kg]", 1250),
    spec("轿厢深度", 1400),
    spec("轿厢宽度", 2100),
    spec("是否贯通", "否"),
    spec("电梯产品平台", "MINI小机房"),
  ],
};
const sockItem = {
  pos: "30",
  material: "GKGGC2298C",
  qty: 1,
  price: "12.60",
  amount: "12.60",
  salesOrderRef: "9999041567",
  arrDate: "04.12.2026",
  description: "俄标分体式插座",
};
const unknownItem = {
  pos: "40",
  material: "KM99999999",
  qty: 1,
  description: "未知",
};

const doc = {
  file: "PO.pdf",
  header: {
    poNumber: "4802183526",
    date: "08.12.2026",
    companyZh: "巨人通力电梯有限公司",
  },
};

const filled = F.fillOrder(tpl, [
  { doc, item: shaftItem },
  { doc, item: carItem },
  { doc, item: sockItem },
  { doc, item: unknownItem },
]);

assert.strictEqual(filled.rowCount, 19 + 10 + 1, "kit blocks + matching accessory");
assert.strictEqual(filled.unmatched.length, 1);
assert.strictEqual(filled.unmatched[0].material, "KM99999999");

const aoa = filled.aoa;
assert.strictEqual(aoa[0][0], "采购单号");
assert.strictEqual(aoa[1][0], 4802183526);
assert.strictEqual(aoa[1][14], "KM51872511V000");
assert.strictEqual(aoa[1][5], 60200);
assert.strictEqual(aoa[1][6], 1250);
assert.strictEqual(aoa[1][12], 4);
assert.strictEqual(aoa[1][19], "=1");
assert.strictEqual(aoa[2][19], "=M3-T2");
assert.strictEqual(
  aoa[4][19],
  "=IF(T6>0,1,0)+IF(T7>0,1,0)+IF(T8>0,1,0)+IF(T9>0,1,0)+IF(T10>0,1,0)+IF(T11>0,1,0)+IF(T12>0,1,0)+IF(T13>0,1,0)+IF(T14>0,1,0)"
);
assert.strictEqual(aoa[1][21], "=U2*T2");
assert.strictEqual(aoa[1][22], 264.36);

const carStart = 20;
assert.strictEqual(aoa[carStart][14], "KM51872514V000");
assert.strictEqual(aoa[carStart][12], 2);
assert.strictEqual(aoa[carStart][8], 1400);
assert.strictEqual(aoa[carStart][19], "=1");
assert.strictEqual(aoa[carStart + 2][19], "=M23-T22");
assert.strictEqual(aoa[carStart + 9][19], "=(T22+T23)*2+2");

const acc = aoa[30];
assert.strictEqual(acc[14], "GKGGC2298C");
assert.strictEqual(acc[19], 1);
assert.strictEqual(acc[15], "俄标分体式插座");
assert.strictEqual(acc[22], 12.6);

const surgeOnly = F.fillOrder(tpl, [
  {
    doc,
    item: {
      pos: "50",
      material: "GKGGC2298C-浪涌保护器：TA40-385P3N",
      qty: 2,
      description: "浪涌保护器",
    },
  },
]);
assert.strictEqual(surgeOnly.rowCount, 1);
assert.ok(String(surgeOnly.aoa[1][14]).indexOf("浪涌") >= 0);
assert.strictEqual(surgeOnly.aoa[1][19], 2);

const sameMatDiffProduct = F.fillOrder(tpl, [
  {
    doc,
    item: {
      pos: "51",
      material: "GKGGC2298C",
      qty: 1,
      description: "浪涌保护器",
    },
  },
]);
assert.strictEqual(sameMatDiffProduct.rowCount, 1, "same customer mat picks the matching product");
assert.ok(String(sameMatDiffProduct.aoa[1][15]).indexOf("浪涌") >= 0);

const socketByName = F.accessoriesForItem(tpl, "GKGGC2298C", {
  material: "GKGGC2298C",
  description: "俄标分体式插座",
});
assert.strictEqual(socketByName.length, 1);
assert.strictEqual(socketByName[0].productName, "俄标分体式插座");

const po4802187449 = {
  file: "PO Number 4802187449.pdf",
  header: { poNumber: "4802187449", date: "08.12.2026", companyZh: "巨人通力电梯有限公司" },
};
const switchItem = {
  pos: "10",
  material: "KM52235917V003",
  qty: 1,
  unit: "PC",
  price: "54.91",
  amount: "54.91",
  description: "隔离开关盒,TGH1N-125 3P/63A PG19",
  specs: [],
};
const shaftFromPo = Object.assign({}, shaftItem, {
  pos: "20",
  material: "KM51872511V000",
  qty: 1,
  price: "291.57",
  amount: "291.57",
  description: "井道照明,HN205407",
  specs: shaftItem.specs.concat([{ key: "LED灯总数量 [PC]", value: "5.0" }]),
});
const carFromPo = Object.assign({}, carItem, {
  pos: "30",
  material: "KM51872514V000",
  qty: 1,
  price: "100.80",
  amount: "100.80",
  description: "轿顶照明,HN205407 2",
});
const spotlightItem = {
  pos: "40",
  material: "GKGGC2298C",
  qty: 1,
  unit: "PC",
  price: "55.00",
  amount: "55.00",
  description: "装箱车间部件",
  specs: [
    { key: "备注栏01", value: "【井道顶部射灯（海联型号：ZD" },
    { key: "备注栏02", value: "L3020-LED50）】" },
  ],
};
const poFilled = F.fillOrder(tpl, [
  { doc: po4802187449, item: switchItem },
  { doc: po4802187449, item: shaftFromPo },
  { doc: po4802187449, item: carFromPo },
  { doc: po4802187449, item: spotlightItem },
]);
assert.strictEqual(poFilled.unmatched.length, 0);
assert.strictEqual(poFilled.rowCount, 19 + 10 + 2, "kits then two accessories");
assert.strictEqual(poFilled.aoa[1][14], "KM51872511V000", "kits stay above accessories");
assert.strictEqual(poFilled.aoa[20][14], "KM51872514V000");
const switchRow = poFilled.aoa[30];
assert.strictEqual(switchRow[14], "KM52235917V003");
assert.strictEqual(switchRow[15], "隔离开关盒 带膨胀管螺钉");
assert.strictEqual(switchRow[19], 1, "accessory qty is PO qty");
assert.strictEqual(switchRow[12], 2, "non-kit does not copy 1 into 井道照明灯/轿顶照明灯");
assert.strictEqual(poFilled.aoa[31][14], "GKGGC2298C-井道顶部射灯");
assert.strictEqual(poFilled.aoa[31][15], "井道顶部射灯");

const lampHits = F.accessoriesForItem(tpl, "GKGGC2298C", spotlightItem);
assert.strictEqual(lampHits.length, 1);
assert.strictEqual(lampHits[0].productName, "井道顶部射灯");

const mappedRemarkHits = F.accessoriesForItem(
  tpl,
  "GKGGC2298C",
  { material: "GKGGC2298C", description: "装箱车间部件", specs: [] },
  null,
  null,
  null,
  "井道顶部射灯 ZDL3020"
);
assert.strictEqual(mappedRemarkHits.length, 1);
assert.strictEqual(mappedRemarkHits[0].productName, "井道顶部射灯");

const kitOnce = F.fillOrder(tpl, [
  { doc, item: shaftItem },
  { doc, item: Object.assign({}, shaftItem, { pos: "11" }) },
]);
assert.strictEqual(kitOnce.rowCount, 19, "same customer mat on one PO expands once");

const secondPo = {
  file: "PO2.pdf",
  header: { poNumber: "4802183539", date: "08.12.2026", companyZh: "巨人通力电梯有限公司" },
};
const twoPo = F.fillOrder(tpl, [
  { doc, item: shaftItem },
  { doc: secondPo, item: Object.assign({}, shaftItem, { qty: 5 }) },
]);
assert.strictEqual(twoPo.rowCount, 38);
assert.strictEqual(twoPo.aoa[20][0], 4802183539);
assert.strictEqual(twoPo.aoa[21][19], "=M22-T21");
assert.strictEqual(twoPo.aoa[20][12], 5);

const mapped = F.fillOrder(tpl, [{ doc, item: shaftItem }], {
  mapping: {
    columns: { F: "k:井道总高", M: "p:qty" },
    kits: { KM51872511V000: true, KM51872514V000: false },
    accessories: { GKGGC2298C: false },
  },
  getValue: function (row, src) {
    if (src === "k:井道总高") return "60200";
    if (src === "p:qty") return row.item.qty;
    return "";
  },
});
assert.strictEqual(mapped.rowCount, 19);
assert.strictEqual(mapped.aoa[1][5], 60200);
assert.strictEqual(mapped.aoa[1][12], 4);

const skipped = F.fillOrder(tpl, [{ doc, item: shaftItem }], {
  mapping: { kits: { KM51872511V000: false } },
});
assert.strictEqual(skipped.rowCount, 0);

assert.deepStrictEqual(F.asExcelCell("=M3-T2"), { t: "n", f: "M3-T2" });
assert.deepStrictEqual(F.asExcelCell("=U2*T2"), { t: "n", f: "U2*T2" });
assert.strictEqual(F.asExcelCell(4), 4);

const bothKits = F.fillOrder(
  tpl,
  [
    { doc, item: shaftItem },
    { doc, item: carItem },
  ],
  {
    mapping: {
      materialColumns: {
        KM51872511V000: { I: "k:井道深度", M: "p:qty" },
        KM51872514V000: { I: "k:轿厢深度", M: "p:qty" },
      },
    },
    getValue: function (row, src) {
      if (src === "k:井道深度") return 2000;
      if (src === "k:轿厢深度") return 1400;
      if (src === "p:qty") return row.item.qty;
      return "";
    },
  }
);
assert.strictEqual(bothKits.aoa[1][8], 2000, "shaft kit maps hoistway depth");
assert.strictEqual(bothKits.aoa[1][19], "=1");
assert.ok(String(bothKits.aoa[1][19]).charAt(0) === "=", "qty stays a formula");
assert.strictEqual(bothKits.aoa[20][8], 1400, "car-top kit maps car depth");
assert.strictEqual(bothKits.aoa[20][19], "=1");

const totalDoc = {
  file: "PO.pdf",
  header: { poNumber: "4802187449", date: "08.12.2026", companyZh: "巨人通力电梯有限公司", totalAmount: "502.28" },
  sumAmount: 502.28,
};
function totalGetValue(row, src) {
  if (src === "p:totalAmount") return row.doc.header.totalAmount;
  if (src === "p:amount") return row.item.amount;
  if (src === "p:price") return row.item.price;
  return "";
}
const accTotal = F.fillOrder(tpl, [{ doc: totalDoc, item: switchItem }], {
  mapping: { columns: { X: "p:totalAmount" } },
  getValue: totalGetValue,
});
assert.strictEqual(accTotal.aoa[1][23], 502.28, "mapped 识别金额 uses 合计价格");
assert.strictEqual(accTotal.aoa[1][22], 54.91);
assert.notStrictEqual(String(accTotal.aoa[1][23]), String(switchItem.amount));

const kitTotal = F.fillOrder(tpl, [{ doc: totalDoc, item: shaftItem }], {
  mapping: { columns: { X: "p:totalAmount" } },
  getValue: totalGetValue,
});
assert.strictEqual(kitTotal.aoa[1][23], 502.28, "kit 识别金额 keeps 合计价格");
assert.strictEqual(kitTotal.aoa[2][23], 502.28, "kit child rows keep mapped 合计价格");
assert.strictEqual(kitTotal.aoa[1][22], 264.36);

const extraRaw = JSON.parse(JSON.stringify(tplRaw));
extraRaw.bomRows.forEach(function (row, i) {
  row.push(i === 0 ? "项目备注" : "模板备注");
});
const extraTpl = F.parseTemplate(extraRaw);
assert.deepStrictEqual(extraTpl.extraLetters, ["Z"]);
assert.strictEqual(extraTpl.header[25], "项目备注");
const extraFilled = F.fillOrder(extraTpl, [{ doc, item: sockItem }], {
  mapping: { columns: { Z: "p:description" } },
  getValue: function (row, src) {
    if (src === "p:description") return row.item.description;
    return "";
  },
});
assert.strictEqual(extraFilled.aoa[0][25], "项目备注");
assert.strictEqual(extraFilled.aoa[1][25], "俄标分体式插座");

console.log("test_bom_order_fill.js ok");
