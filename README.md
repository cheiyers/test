# Production Desk · IDEA BUILDER

仿「实拍 × AI 工作台」的暗黑流水线：在一个页面串联

**ANALYZE → PLAN → ASSETS → PROMPT → GENERATE**

每个模块配置好对应 API 后，可直接调用；上游输出会自动带到下游。

## 启动

```bash
npm install
npm run dev
```

- 前端：http://127.0.0.1:5173
- API：http://127.0.0.1:8787

## 首次连接

点击「▶ 连接 147AI API 令牌」或「工具设置」：

1. 填写 `147AI` 的 `sk-...`（对话 / 出图 / Seedance 视频）
2. 可选填写即梦 / 火山 `AK/SK`（GENERATE 切官方通道）

密钥保存在 `.data/config.json`（已 gitignore）。

## 模块与能力

| 模块 | 作用 | API |
|------|------|-----|
| ANALYZE | 画面 / 风险分析 | 147AI Chat |
| PLAN | 沟通与落地计划 | 147AI Chat |
| ASSETS | 参考静帧出图 | 147AI Image |
| PROMPT | 成片提示词 | 147AI Chat |
| GENERATE | 图生 / 文生视频 | 147AI Seedance 或即梦 |
