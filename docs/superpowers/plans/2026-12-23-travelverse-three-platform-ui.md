# Travelverse Three Platform UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将已选定的三端备选 UI 设计接入旅客 Web、桌面工作台和 Expo 手机应用，并保持现有 API 与运营后台能力。

**Architecture:** Web 旅客发现页使用独立 Vite/React 入口，与运营后台共用现有契约和 API。桌面端复用已有目的地、行程、预算领域逻辑，补齐松针绿工作台样式和京都演示路线状态。手机端继续使用 Expo Router，统一三端语义令牌并把今日路线、日期和预算作为行程入口。

**Tech Stack:** TypeScript, React 19, Vite, Expo Router, React Native, TanStack Query, shared contracts.

---

### Task 1: 创建旅客 Web 应用入口

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/index.html`
- Create: `apps/web/src/main.tsx`
- Create: `apps/web/src/api.ts`
- Create: `apps/web/src/styles.css`

- [ ] 创建 Vite React 应用，使用现有 `/api/v1/destinations` 与 `/api/v1/destinations/:id` 契约。
- [ ] 添加发现首页、搜索结果、目的地详情、空态、错误和演示数据提示。
- [ ] 使用 `design` 的松针绿、暖纸色、亮黄绿和京都图片作为首版视觉。
- [ ] 运行 `pnpm --dir apps/web run build`。

### Task 2: 接入桌面工作台视觉与演示状态

**Files:**
- Modify: `apps/desktop/src/App.tsx`
- Create: `apps/desktop/src/styles/app.css`
- Modify: `apps/desktop/index.html`

- [ ] 桌面默认显示京都慢行路线工作台，同时保留发现、创建、我的行程和预算摘要。
- [ ] 日期切换、路线调序和预算页使用会话状态，写清示例草稿限制。
- [ ] 使用 `design/assets/kyoto-canal.jpg` 作为轻量辅助图。
- [ ] 运行 `pnpm --dir apps/desktop run typecheck` 与 `pnpm --dir apps/desktop run build`。

### Task 3: 将手机首页改为今日路线，同时保留发现链路

**Files:**
- Modify: `apps/mobile/app/index.tsx`
- Modify: `apps/mobile/app/destination/[id].tsx`
- Modify: `apps/mobile/app/trip/[id].tsx`
- Modify: `apps/mobile/app/trip/new.tsx`

- [ ] 首页展示今日路线、日期切换、地点详情和预算入口，提供发现目的地链接。
- [ ] 加载、空结果、错误和演示数据状态可读，API 数据仍来自现有客户端。
- [ ] 详情与创建页使用一致的暖纸色和绿色 CTA。
- [ ] 运行 `pnpm --dir apps/mobile run typecheck`。

### Task 4: 联合验证与阶段记录

**Files:**
- Modify: `docs/phase1/three-platform-ui.md`
- Modify: `docs/phase1/stage-report.md`

- [ ] 运行 Web、桌面构建、手机类型检查以及现有 API 和移动流程测试。
- [ ] 用本地浏览器检查 Web 搜索、详情和空态，以及桌面日期、预算和调序交互。
- [ ] 记录 PASS、BLOCKED 和限制，保留现有未提交改动。
