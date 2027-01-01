---
name: travelverse-ui-redesign
description: 基于 TRAVELVERSE 四版本设计资产（waylight/bento/hera/soft）进行界面重设计。使用当你要对比、融合、迭代或产出最终版 UI 时。覆盖四屏闭环：首页总览、核心详情、关键交互态、周期复盘统计。
---

# TRAVELVERSE UI 重设计技能

## 核心资产速览

| 版本 | 风格 ID | 目录 | 视觉关键词 |
|------|--------|------|------------|
| A | `waylight` | `F:\New Folder(Blender)\lyapp\design` | 海雾灰蓝渐变、冰雾玻璃、石板蓝、城市漫步 |
| B | `bento` | `F:\New Folder(Blender)\lyapp\design-bento` | 暖白网格、薰衣草/琥珀/天蓝色块、纯黑底栏 |
| C | `hera` | `F:\New Folder(Blender)\lyapp\design-hera` | 纯白留白、莫兰迪色卡、纯黑胶囊 CTA、美术馆感 |
| D | `soft` | `F:\deepseek hermes\dafeiyu\design` | 奶油暖底、圆角白卡、活力橙、亲切烘焙感 |

**四屏闭环（数据源 `docs/phase1/p0-fixture.json`）：**
1. `01-home` 首页总览 — 品牌+搜索 → 京都 Hero → 灵感卡片
2. `02-detail` 核心详情 — 京都详情/季节预算交通 → POI → 来源时效 → 主 CTA
3. `03-action` 关键交互态 — 创建行程：选日期/路线/预算上限 → 创建草稿
3. `04-stats` 周期复盘 — 预算 75%/分类费用/地点来源/保存行程

**统一数据（p0-fixture.json）：**
- 京都：日本·关西，春季适配，步行+公交，¥1,800–4,200/人·估算
- POI：清水寺（¥30 估算），祇园白川（免费）
- 行程：京都慢行，3天2晚，2地点，预算¥3000，已用¥2250(75%)

---

## 使用方法

### 1. 对比模式：四版本同屏审视
```
遍历 4 个项目目录，读取同名屏幕 HTML，提取：
- 色值体系（主色/辅助色/中性色/强调色）
- 间距节奏（pad/gap/section-gap/radius）
- 字号层级（display/title/heading/body/caption）
- 组件风格（卡片/按钮/输入/底栏/卡片阴影）
输出对比表，标记「一致性高/可融合/冲突」项
```

### 2. 融合模式：取长补短产出「最终版」
```
原则：
- 交互流程以 waylight/bento 为准（已验证可用性）
- 视觉层级以 hera 为准（信息架构最清晰）
- 色彩情感以 soft/waylight 为准（旅行产品需温暖/信任感）
- 组件规范以 bento 为准（模块化最强）

产出物：
- 最终版 tokens.css（合并去重）
- 最终版 4 屏 HTML（ScreenBench 可直接加载）
- STYLE.md（最终版设计规范）
```

### 3. 迭代模式：单屏微调
```
输入：屏幕名 + 调整意图（如 "02-detail 的 POI 列表太挤，改用 hera 的卡片间距"）
步骤：
1. 定位目标屏幕在 4 版本中的实现
2. 选取最优实现作为基准
3. 应用调整，保持 tokens.css 一致性
4. 回写对应项目的 HTML + tokens.css
5. 验证：ScreenBench 4 屏联动无回归
```

### 4. 交付模式：生成最终交付包
```
输出目录：.deliver/travelverse-ui-final/
├── tokens.css           # 最终版设计令牌
├── STYLE.md             # 最终版设计规范
├── screens/
│   ├── 01-home.html
│   ├── 02-detail.html
│   ├── 03-action.html
│   └── 04-stats.html
├── assets/              # 4 张核心图片
└── README.md            # 使用说明 + 风格决策记录
```

---

## 关键决策记录（决策即代码）

| 决策点 | 选择 | 理由 |
|--------|------|------|
| 主色调 | waylight 的海雾蓝 `#536ca3` + soft 的活力橙 `#ff6a3d` 双色制 | 蓝=信任/科技/旅行；橙=温暖/行动/转化 |
| 间距体系 | bento 的 8px 倍数制（8/16/24/32） | 模块化最强，响应式友好 |
| 圆角 | 24px 卡片 / 999px 胶囊 / 28px Hero | hera 26px + bento 24px 取中 |
| 阴影 | waylight 双层柔影 + hera 单层硬影混合 | 层次感不依赖边框 |
| 底栏 | bento 纯黑悬浮胶囊（选中白胶囊） | 视觉锚点最强，微信胶囊不冲突 |
| 字体 | Alibaba PuHuiTi 3.0 回退系统字体 | 中文阅读最优，品牌识别度高 |

---

## 常用命令速查

```bash
# 1. 对比四版本同屏
cd F:\New Folder(Blender)\lyapp
python .cursor/skills/travelverse-ui-redesign/scripts/compare_versions.py

# 2. 融合产出最终版
python .cursor/skills/travelverse-ui-redesign/scripts/fuse_final.py --output .deliver/travelverse-ui-final

# 3. 单屏微调（示例：调整 02-detail POI 间距）
python .cursor/skills/travelverse-ui-redesign/scripts/tweak_screen.py --screen 02-detail --param section-gap=24

# 4. 验证 4 屏联动
screenbench validate --project travelverse-ui-final
```

---

## 脚本接口规范

所有脚本统一接口：
```python
# 输入：JSON stdin
# 输出：JSON stdout
# 错误：stderr + 非零退出码

# compare_versions.py
输入：{"projects": ["design","design-bento","design-hera","dafeiyu"]}
输出：{"comparison": {...}, "recommendations": [...]}

# fuse_final.py
输入：{"strategy": "balanced|visual|interaction|data"}
输出：{"tokens": {...}, "screens": {...}, "style_md": "..."}

# tweak_screen.py
输入：{"screen": "02-detail", "params": {"section-gap": 24}}
输出：{"updated_files": [...], "tokens_diff": {...}}
```

---

## 验收清单（每次产出必过）

- [ ] 4 屏在 ScreenBench 390×844 无横向溢出/纵向超 844px
- [ ] 微信右上角胶囊预留 92px 安全区
- [ ] 主色 `#536ca3` / 辅助色 `#ff6a3d` 仅用于 CTA/价格/关键数字
- [ ] 间距均为 8px 倍数，圆角为 {8,16,24,28,999} 集合内
- [ ] 字号层级：display(30) > title(24) > heading(17) > body(14) > caption(11)
- [ ] 4 屏数据一致：京都/POI/预算/行程零差异
- [ ] 无内联 style / 硬编码色值 / 硬编码间距
- [ ] ScreenBench 一键切换 37 风格无报错

---

## 反模式避坑

| ❌ 避免 | ✅ 推荐 |
|--------|--------|
| 硬编码 `#536ca3` 写在 HTML 里 | 用 `var(--accent)` |
| `style="padding:17px"` 非 8 倍数 | 用 `var(--pad)` / `var(--section-gap)` |
| 四版本各自维护一套 tokens.css | 单一源头 `tokens.css` + 变量覆盖 |
| 直接改 HTML 不改 tokens.css | 先改 tokens.css，HTML 只改结构 |
| 忽略微信胶囊安全区 | 顶部 `padding-top: calc(var(--pad) + 46px)` |