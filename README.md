# Production Desk · IDEA BUILDER

暗黑流水线工作台：**ANALYZE → PLAN → ASSETS → PROMPT → GENERATE**

支持 **注册 / 登录**。每位用户使用自己的 147AI / 即梦密钥，镜头与配置相互隔离。

## 启动

```bash
npm install
npm run dev
```

- 前端：http://127.0.0.1:5173
- API：http://127.0.0.1:8787

生产：

```bash
npm run build
npm start
```

可用环境变量 `SESSION_SECRET` 固定会话签名；未设置时会写入 `.data/session.secret`。

## 使用流程

1. 注册账号并登录
2. 打开「工具设置」：
   - 填写 **147AI / 即梦 / 自定义 OpenAI 兼容** 等网站凭证
   - 给每个模块单独绑定来源（例如 ASSETS→147AI，GENERATE→即梦）
3. 按模块顺序运行：分析 → 方案 → 资产 → 提示词 → 生成

数据目录（已 gitignore）：

- `.data/users.json`
- `.data/sessions.json`
- `.data/users/<userId>/config.json`
- `.data/users/<userId>/shots.json`
