# PRD · Marketeam AI Video Desk

| Field | Value |
|-------|--------|
| Product | Marketeam AI Video Desk |
| Version | 1.0 |
| Status | In progress (MVP live, private publish) |
| Live URL | https://marketeam-studio.apps.grok.bot |
| Repo / PR | `cheiyers/test` · branch `cursor/marketeam-studio-7f85` · [#17](https://github.com/cheiyers/test/pull/17) |
| Related skill | `.cursor/skills/marketeam-studio/SKILL.md` |

---

## 1. Problem

营销团队需要快速把 brief / 脚本变成可生成的分镜、素材清单、提示词与成片任务，但现有工具要么是散装 API 调用，要么工作台信息过载。Marketeam 需要一条 **落地页获客 → 登录工作台 → 按模块跑通 AI 视频流水线** 的完整产品路径，并支持自备 API Key、可控安全与可发布托管。

## 2. Goals

1. 提供品牌感落地页 + 全屏 AI 视频 Desk 一体体验。
2. 支持五段模块流水线：ANALYZE → PLAN → ASSETS → PROMPT → GENERATE。
3. 按模块绑定多 Provider（banana / jimeng / custom / pollinations / local_motion）。
4. **免登录进入 Desk**：自动访客会话；可选 Cursor 身份；会话在发布域名下稳定可用。
5. 可发布到 Cursor Apps（`marketeam-studio`），并具备基础安全护栏（SSRF 白名单、限流、JSON API）。

### Non-goals（本期不做）

- 邮箱登录 / 注册 UI（已关闭；接口返回 410）。
- 账号 reclaim / 用 Cursor 身份强制接管已有邮箱密码。
- 强制绕过发布审核把应用设为 Public（由用户在 Publish Settings 操作）。
- 计费、多租户组织、持久化云数据库（当前数据在 ephemeral `/tmp`）。
- 完整成片剪辑时间线编辑器。

## 3. Users & Jobs

| Persona | Job to be done |
|---------|----------------|
| 营销 / 内容同学 | 从 brief 走到可生成的视频提示与任务 |
| 创作者 | 配置自己的模型 API，按镜头迭代生成 |
| 产品 / Agent | 在可复现的约束下扩展模块与 Provider |

## 4. Product experience

### 4.1 Landing

- 品牌优先的 **orbit / 环形构图**，首屏是一个完整构图，不是 dashboard。
- 首屏预算：品牌、一句主标题、一句支持文案、一组 CTA、一个主导视觉。
- CTA（Log In / Join Now / Start Project）进入 Desk；未登录先走认证。

### 4.2 Desk（工作台）

- 全屏工作台；模块导航为可滑动的 **颗粒 / 节点图轨道**（`GraphModuleRail`），不是密集卡片墙。
- 模块运行结果以 **运行时舞台弹层（stage modal / portal）** 展示，不污染主画布。
- API 配置通过 overlay / `SetupModal` 完成；Key 仅存服务端 store。
- UI 文案：中文标签 + 英文模块 ID（ANALYZE、PROMPT 等）。

### 4.3 Module pipeline

| Module | 用户价值 | 典型 Provider |
|--------|----------|---------------|
| ANALYZE | Brief / 脚本分析 | banana, custom, pollinations |
| PLAN | 分镜 / shot plan | banana, custom, pollinations |
| ASSETS | 素材清单与引用 | banana, custom, pollinations |
| PROMPT | IMAGE_PROMPT + VIDEO_PROMPT（Skill 提示词） | banana, custom, pollinations |
| GENERATE | 图像 / 视频任务创建 轮询状态 | banana, jimeng, custom, pollinations, local_motion |

辅助能力：shots 看板读写；按模块 setup 读写。

## 5. Auth & access

### Must

- 免登录：进入 Desk 自动 `guest` 会话；可选 Cursor 身份。
- Session：`desk_session` cookie **且** `x-desk-session` / localStorage，保证跨域发布场景可用。
- `/api/*` 一律 JSON（含 404）；禁止 SPA HTML 吞掉 API。
- 登录/注册 UI 与可用入口已移除；`/api/auth/login|register` → 410。
- **禁止** password reclaim / Cursor 接管已有邮箱密码（若日后恢复邮箱认证）。
- Private 发布时仅 Cursor 已登录观众可进应用壳；Public 需用户在发布设置中开启。

### Auth API surface

- `POST /api/auth/guest`
- `POST /api/auth/cursor`
- `POST /api/auth/logout`
- `GET /api/me`
- `POST /api/auth/login|register` → 410 AUTH_DISABLED

## 6. Technical requirements

| Layer | Requirement |
|-------|-------------|
| Frontend | Vite + React + TypeScript（`src/landing`, `src/desk`） |
| API | Express（`server/index.js`） |
| Auth / store | `server/auth.js`, `server/store.js` |
| Security | SSRF host allowlist、auth/module 限流、ffmpeg 并发队列 |
| Identity | `cursor/identity.ts` soft-load；缺失时不拖垮 boot |
| Data | `/tmp/marketeam-desk-data`（ephemeral；republish 会清空） |
| Prod start | `NODE_ENV=production node --import tsx server/index.js` |

### Security hard rules

- Provider 出站仅允许 `server/security.js` 白名单主机。
- API Key 不得写入前端源码或仓库明文。
- 不重新引入 reclaim 类账号接管逻辑。

## 7. Success metrics（定性 / 可测）

| Metric | Pass criteria |
|--------|----------------|
| Landing → Desk | CTA 可进入；未登录强制认证 |
| Guest enter | 无登录墙；`/api/auth/guest` 返回 JSON session；login/register 为 410 |
| Module happy path | 绑定可用 Provider 后，ANALYZE→…→GENERATE 可跑通至少一条路径 |
| API hygiene | 任意未知 `/api/*` 返回 JSON 404，非 HTML |
| Publish | `marketeam-studio` 可启动；Private gate 行为符合预期 |

## 8. Milestones & status

| Milestone | Status |
|-----------|--------|
| Landing + Desk 合体 | Done |
| Overlay API setup + 多 Provider | Done |
| GraphModuleRail + stage modal 结果 | Done |
| Auth 加固（JSON 404、无 reclaim） | Done |
| 项目 Cursor Skill | Done |
| Public 访问（用户 Publish Settings） | Pending · 需用户操作 / 审核通过 |
| 持久化存储 / 邮件重置密码（无 reclaim） | Backlog |
| Soft security hardening（CORS 细调、XFF、/tmp 加密等） | Backlog · 按需 |

## 9. Risks & open decisions

1. **Ephemeral storage**：republish 丢用户与 Key；若要长期运营需持久化。
2. **Public vs Private**：公开访问依赖发布设置与安全审核，Agent 无法强推 make-public。
3. **Provider 稳定性**：第三方 API 失败需在 Desk toast / modal 中可理解地提示。
4. **密码找回**：已移除 reclaim 后，需另定「邮件重置」方案（不得再做身份接管）。

## 10. Acceptance checklist（发布前）

- [ ] 落地页品牌构图符合首屏预算，无 dashboard 化
- [ ] Desk 模块轨道为图节点滑动，结果为弹层
- [ ] 访客进入 / 登出 / me 全链路 JSON；login/register 410
- [ ] 无登录墙；Desk 可直接使用
- [ ] SSRF 白名单覆盖当前 Provider 主机
- [ ] 生产启动命令可拉起 API + 静态资源
- [ ] Skill 与本 PRD 与实现一致
- [ ] 若需对外：用户将 Publish Settings 设为 Public

---

*Source of truth for agent extensions: `.cursor/skills/marketeam-studio/SKILL.md`. This PRD is the product contract derived from stakeholder requirements through 2026-12-08 (Asia/Shanghai).*
