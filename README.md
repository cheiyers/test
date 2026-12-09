# 通力 / 巨人通力采购订单批量识别

浏览器端 HTML 工具，用于批量解析 KONE / GiantKONE 采购订单 PDF，把每一行 Pos 识别成可筛选、可导出的表格。

## 使用

```bash
python3 -m http.server 8080
```

浏览器打开 http://localhost:8080

- 页面先展示样张的预识别结果；也可上传 PDF
- 按类别勾选；可自定义订单行字段、规格关键字、子件字段
- 订单结果映射：模板列、公式（FIELD / BOM / MATCOUNT / KEYHAS / BOMKEY 等）、方案可导出导入
- 巨人通力表头 **3F催货** 会识别为催货标记和催货说明
- **巨通新国标**：点按钮读取内置 BOM（`data/jutong-bom-template.json`）。网页若拦 `.xlsm`，可拖入本地工作簿。映射行列后生成可打开的 `.xlsx`「订单」表（多张采购单一起写出）

## 命令行提取

```bash
python3 -m pip install pymupdf
python3 tools/extract_po.py samples/*.pdf -o data/demo.json
```
