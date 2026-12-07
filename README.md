# 成片台 · AI 视频一条龙

把 **147AI / Nano Banana** 出图与 **Seedance / 即梦** 出视频接到同一网页流水线：

构思脚本 → 自动分镜 → 批量出图 → 图生视频 → 成片预览下载

## 本地启动

```bash
npm install
npm run dev
```

- 前端：http://127.0.0.1:5173
- API：http://127.0.0.1:8787

生产构建：

```bash
npm run build
npm start
```

## 首次配置

打开页面后点「首次配置」：

1. 填写 `147AI / Banana API Key`（`sk-...`），Base URL 默认 `https://api.147ai.cn`
2. （可选）填写火山引擎即梦 `AK/SK`，供后期切换官方视频通道
3. 保存后密钥写在本地 `.data/config.json`（已 gitignore）

## 能力说明

| 步骤 | 实现 |
|------|------|
| 分镜 | 本地按主题拆镜头与提示词 |
| 出图 | 147AI Gemini / OpenAI 兼容图片接口 |
| 出视频 | 默认 147AI `Seedance`；可选即梦异步任务接口（预留） |

密钥只保存在服务端配置文件，浏览器不长期存明文。
