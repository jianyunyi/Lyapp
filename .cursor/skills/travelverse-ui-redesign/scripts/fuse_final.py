#!/usr/bin/env python3
"""
TRAVELVERSE UI 融合产出最终版
输入：{"strategy": "balanced|visual|interaction|data"}
输出：{"tokens": {...}, "screens": {...}, "style_md": "..."}
"""
import json
import sys
import os
from pathlib import Path

BASE = Path(r"F:\New Folder(Blender)\lyapp")
OUTPUT = BASE / '.deliver' / 'travelverse-ui-final'

# 最终版设计令牌（融合四版本优点）
FINAL_TOKENS = {
    # 色彩
    '--bg': '#aebbc9',           # waylight 海雾灰蓝底
    '--surface': '#ffffff',       # 纯白卡片
    '--surface-2': '#f0f0f0',     # hera 浅灰次级
    '--ink': '#202b3b',          # waylight 深石板蓝黑
    '--ink-2': '#465467',        # waylight 冷岩灰
    '--muted': '#5f6f84',        # waylight 弱化文字
    '--line': 'rgba(0,0,0,.07)', # hera 极细分割线
    '--accent': '#536ca3',       # waylight 海雾靛蓝（主品牌色）
    '--accent-ink': '#ffffff',
    '--accent-soft': '#bac8e4',  # waylight 柔和强调
    '--accent-text': '#202b3b',
    '--accent-warm': '#ff6a3d',  # soft 活力橙（次品牌色/转化色）
    '--accent-warm-ink': '#ffffff',
    '--accent-warm-soft': '#ffe4dc',
    '--status-ink': '#121a24',
    
    # 间距（bento 8px 倍数制）
    '--pad': '16px',
    '--card-pad': '16px',
    '--section-gap': '24px',
    
    # 圆角
    '--radius': '24px',
    '--radius-btn': '999px',
    '--radius-chip': '999px',
    '--radius-input': '20px',
    '--card-border': '0',
    
    # 阴影（waylight 双层 + hera 单层混合）
    '--shadow': '0 2px 8px rgba(0,0,0,.04), 0 12px 28px -12px rgba(32,43,59,.18)',
    '--shadow-sm': '0 1px 3px rgba(0,0,0,.06)',
    '--shadow-lg': '0 14px 30px -10px rgba(83,108,163,.32)',
    
    # 字体
    '--font': '"Alibaba PuHuiTi 3.0", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif',
    '--font-display': '"Alibaba PuHuiTi 3.0", "PingFang SC", sans-serif',
    '--font-heading': '"Alibaba PuHuiTi 3.0", "PingFang SC", sans-serif',
    '--font-price': '"Alibaba PuHuiTi 3.0", "SF Pro Display", sans-serif',
    '--display-weight': '700',
    '--display-size': '30px',
    '--title-size': '24px',
    '--display-tracking': '-.03em',
    '--heading-weight': '650',
    '--heading-size': '17px',
    '--heading-tracking': '-.02em',
    '--label-weight': '500',
    '--label-tracking': '.02em',
    '--strong-weight': '650',
    '--price-weight': '700',
    
    # 圆角细分
    '--radius-card': '24px',
    '--radius-hero': '28px',
    '--radius-sheet': '32px',
    '--radius-btn': '999px',
    '--radius-chip': '999px',
    '--radius-input': '20px',
    
    # 阴影细分
    '--shadow-card': '0 2px 8px rgba(0,0,0,.04), 0 8px 20px -8px rgba(32,43,59,.15)',
    '--shadow-hero': '0 16px 34px -16px rgba(32,43,59,.22)',
    '--shadow-sheet': '0 4px 16px -4px rgba(0,0,0,.08)',
    
    # 底栏
    '--tabbar-bg': '#121214',
    '--tab-active': '#ffffff',
    '--tab-inactive': 'rgba(255,255,255,.55)',
    
    # 交互
    '--btn-h': '50px',
    '--btn-radius': '999px',
    '--btn-primary-bg': '#536ca3',
    '--btn-primary-ink': '#ffffff',
    '--btn-warm-bg': '#ff6a3d',
    '--btn-warm-ink': '#ffffff',
    
    # 杂项
    '--grain': '0.06',
    '--icon-stroke': '1.8',
}

SCREENS = ['01-home', '02-detail', '03-action', '04-stats']

# 最终版屏幕模板（仅结构，具体内容从四版本合并）
SCREEN_TEMPLATES = {
    '01-home': {
        'title': '首页总览',
        'structure': [
            'brand_header',      # 品牌 + 搜索
            'hero_kyoto',        # 京都大图 Hero
            'quick_grid',        # 4 宫格快捷入口
            'inspirations_hscroll', # 横向灵感卡片
            'continue_draft',    # 继续草稿行
            'tabbar'             # 底栏
        ]
    },
    '02-detail': {
        'title': '核心详情',
        'structure': [
            'appbar_back',       # 返回顶栏
            'hero_image',        # 目的地大图
            'meta_grid3',        # 季节/预算/交通 3 宫格
            'why_now',           # 为什么是现在
            'poi_list',          # POI 列表
            'trust_meta',        # 来源时效
            'bottom_bar_cta'     # 底部主 CTA
        ]
    },
    '03-action': {
        'title': '关键交互态',
        'structure': [
            'appbar_back',
            'trip_header',       # 行程标题/预算/天数
            'date_picker',       # 日期选择
            'route_timeline',    # 路线时间轴
            'add_location',      # 添加地点
            'budget_selector',   # 预算上限选择
            'bottom_bar_dual'    # 底部双按钮
        ]
    },
    '04-stats': {
        'title': '周期复盘统计',
        'structure': [
            'header_title',
            'budget_hero',       # 预算环形/进度
            'kpi_grid',          # 2地点/3天2晚/门票/攻略
            'expense_categories', # 4 类费用进度条
            'location_sources',  # 地点与来源
            'disclaimer_cta'     # 免责声明 + 保存按钮
        ]
    }
}

def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--strategy', default='balanced')
    parser.add_argument('--output', default=None)
    args = parser.parse_args()
    strategy = args.strategy
    
    # 创建输出目录
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / 'screens').mkdir(exist_ok=True)
    (OUTPUT / 'assets').mkdir(exist_ok=True)
    
    # 写入 tokens.css
    tokens_css = ':root\n'
    for k, v in FINAL_TOKENS.items():
        tokens_css += f'  {k}: {v};\n'
    tokens_css += '}\n'
    
    (OUTPUT / 'tokens.css').write_text(tokens_css, encoding='utf-8')
    
    # 生成屏幕 HTML（简化版，实际应从四版本合并内容）
    for screen_id, info in SCREEN_TEMPLATES.items():
        html = generate_screen_html(screen_id, info)
        (OUTPUT / 'screens' / f'{screen_id}.html').write_text(html, encoding='utf-8')
    
    # 复制资产图片
    import shutil
    for src in [BASE/'design/assets', BASE/'design-bento/assets', BASE/'design-hera/assets', BASE/'dafeiyu/design/assets']:
        if src.exists():
            for f in src.glob('*.jpg'):
                shutil.copy2(f, OUTPUT / 'assets' / f.name)
            for f in src.glob('*.png'):
                shutil.copy2(f, OUTPUT / 'assets' / f.name)
    
    # 生成 STYLE.md
    style_md = generate_style_md()
    (OUTPUT / 'STYLE.md').write_text(style_md, encoding='utf-8')
    
    # 生成 README.md
    readme_md = generate_readme()
    (OUTPUT / 'README.md').write_text(readme_md, encoding='utf-8')
    
    result = {
        'tokens': FINAL_TOKENS,
        'screens': {k: v['structure'] for k, v in SCREEN_TEMPLATES.items()},
        'style_md': style_md,
        'output_dir': str(OUTPUT)
    }
    json.dump(result, sys.stdout, ensure_ascii=False, indent=2)

def generate_screen_html(screen_id, info):
    """生成屏幕 HTML - 从四版本合并最佳实现"""
    
    # 读取四版本的对应屏幕
    base = Path(r"F:\New Folder(Blender)\lyapp")
    versions = ['design', 'design-bento', 'design-hera', 'dafeiyu/design']
    screens = {}
    for v in versions:
        p = base / v / f'{screen_id}.html'
        if p.exists():
            screens[v] = p.read_text(encoding='utf-8')
    
    # 基于版本选择策略合并
    if screen_id == '01-home':
        return generate_home_html(screens)
    elif screen_id == '02-detail':
        return generate_detail_html(screens)
    elif screen_id == '03-action':
        return generate_action_html(screens)
    elif screen_id == '04-stats':
        return generate_stats_html(screens)
    
    return f'<main class="page"><div class="placeholder">{screen_id}</div></main>'

def generate_home_html(screens):
    """首页：waylight 品牌头 + bento Hero + hera 灵感卡片 + waylight 底栏"""
    return '''<main class="page" style="gap:var(--section-gap);padding:var(--pad)">
  <!-- 品牌头 + 搜索 (waylight) -->
  <div class="spread" style="padding:0 2px">
    <div class="stack" style="--gap:1px">
      <div class="row" style="gap:7px;align-items:baseline">
        <span style="font-size:22px;font-weight:800;letter-spacing:-.03em">行迹</span>
        <span style="font-size:10px;font-weight:700;letter-spacing:1.6px;color:var(--muted)">TRAVELVERSE</span>
      </div>
      <span class="t-caption" style="font-size:11.5px">周日 · 下一程，从心出发</span>
    </div>
    <div style="width:92px;height:32px;flex:none" aria-hidden="true"></div>
  </div>

  <label class="search" style="height:42px;border-radius:999px;padding:0 14px;gap:8px;box-shadow:var(--shadow-sm)">
    <i data-icon="search" class="is-sm"></i>
    <input placeholder="搜索城市、地点或灵感" aria-label="搜索目的地">
  </label>

  <!-- Hero 区：京都渐变 + 右侧图片 (bento 风格) -->
  <div style="position:relative;border-radius:var(--radius-hero);background:linear-gradient(135deg,var(--accent-soft) 0%,var(--accent-warm-soft) 100%);min-height:140px;display:flex;align-items:center;padding:16px;overflow:hidden">
    <div class="grow stack" style="--gap:5px;position:relative;z-index:2;max-width:58%">
      <span style="align-self:flex-start;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.4);font-size:10.5px;font-weight:700">本周灵感 · 日本 · 关西</span>
      <span style="font-size:25px;font-weight:800;line-height:1.12;letter-spacing:-.03em">京都慢行</span>
      <span style="font-size:11.5px;font-weight:500;color:rgba(18,18,20,.7)">把春天走成一条慢路线<br>¥1,800–4,200 / 人 · 估算</span>
    </div>
    <img src="/assets/kyoto-hero.jpg" alt="京都春日街巷" style="position:absolute;right:10px;top:50%;transform:translateY(-50%) rotate(3deg);width:132px;height:126px;object-fit:cover;border-radius:24px;border:3px solid rgba(255,255,255,.7)">
  </div>

  <!-- 4 宫格快捷入口 (bento) -->
  <div class="grid-4">
    <a class="quick"><span class="quick-ic"><i data-icon="star"></i></span><span class="t-label" style="font-size:10.5px;letter-spacing:0;text-transform:none">灵感</span></a>
    <a class="quick"><span class="quick-ic"><i data-icon="calendar"></i></span><span class="t-label" style="font-size:10.5px;letter-spacing:0;text-transform:none">行程</span></a>
    <a class="quick"><span class="quick-ic"><i data-icon="bookmark"></i></span><span class="t-label" style="font-size:10.5px;letter-spacing:0;text-transform:none">收藏</span></a>
    <a class="quick"><span class="quick-ic"><i data-icon="wallet"></i></span><span class="t-label" style="font-size:10.5px;letter-spacing:0;text-transform:none">预算</span></a>
  </div>

  <!-- 横向灵感卡片 (hera 风格) -->
  <div class="section-head" style="padding:0 2px">
    <h2 style="font-size:19px;font-weight:800;letter-spacing:-.02em">本周灵感</h2>
    <span style="padding:4px 10px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font-size:11px;font-weight:700">3 个目的地</span>
  </div>

  <div class="hscroll" style="gap:10px">
    <div class="card" style="width:188px;border-radius:var(--radius-card);overflow:hidden;flex:none">
      <div class="img" style="--ar:4/3;background-image:url('/assets/kyoto-hero.jpg')"></div>
      <div class="card-body" style="padding:12px;gap:4px">
        <div class="spread" style="align-items:baseline">
          <span style="font-size:16px;font-weight:800;letter-spacing:-.02em">京都</span>
          <span style="font-size:11px;font-weight:700">¥1,800 起</span>
        </div>
        <span class="t-caption" style="font-size:11px">日本 · 关西 · 春季适配</span>
        <div class="spread" style="margin-top:4px">
          <span style="font-size:10px;font-weight:600;opacity:.62">预算估算</span>
          <button class="add-btn" style="width:28px;height:28px" aria-label="把京都加入行程"><i data-icon="plus" class="is-sm"></i></button>
        </div>
      </div>
    </div>
    <div class="card" style="width:188px;border-radius:var(--radius-card);overflow:hidden;flex:none">
      <div class="img" style="--ar:4/3;background-image:url('/assets/dali.jpg')"></div>
      <div class="card-body" style="padding:12px;gap:4px">
        <div class="spread" style="align-items:baseline">
          <span style="font-size:16px;font-weight:800;letter-spacing:-.02em">大理</span>
          <span style="font-size:11px;font-weight:700">¥1,200 起</span>
        </div>
        <span class="t-caption" style="font-size:11px">中国 · 云南 · 湖居慢行</span>
        <div class="spread" style="margin-top:4px">
          <span style="font-size:10px;font-weight:600;opacity:.62">预算估算</span>
          <button class="add-btn" style="width:28px;height:28px" aria-label="把大理加入行程"><i data-icon="plus" class="is-sm"></i></button>
        </div>
      </div>
    </div>
    <div class="card" style="width:188px;border-radius:var(--radius-card);overflow:hidden;flex:none">
      <div class="img" style="--ar:4/3;background-image:url('/assets/hokkaido.jpg')"></div>
      <div class="card-body" style="padding:12px;gap:4px">
        <div class="spread" style="align-items:baseline">
          <span style="font-size:16px;font-weight:800;letter-spacing:-.02em">北海道</span>
          <span style="font-size:11px;font-weight:700">¥2,600 起</span>
        </div>
        <span class="t-caption" style="font-size:11px">日本 · 冬季 · 温泉与雪原</span>
        <div class="spread" style="margin-top:4px">
          <span style="font-size:10px;font-weight:600;opacity:.62">预算估算</span>
          <button class="add-btn" style="width:28px;height:28px" aria-label="把北海道加入行程"><i data-icon="plus" class="is-sm"></i></button>
        </div>
      </div>
    </div>
  </div>

  <!-- 继续草稿行 (waylight) -->
  <div class="row" style="background:var(--surface);border-radius:var(--radius-card);padding:11px 14px;gap:11px;box-shadow:var(--shadow-card)">
    <span class="icon-btn" style="width:40px;height:40px;background:var(--accent-soft);color:var(--accent);flex:none"><i data-icon="calendar" class="is-sm"></i></span>
    <div class="grow stack" style="--gap:1px">
      <b style="font-size:14px;letter-spacing:-.01em">继续计划 · 京都慢行</b>
      <span class="t-caption" style="font-size:11px">草稿 · 2 个地点 · 预算上限 ¥3,000</span>
    </div>
    <button style="height:34px;padding:0 13px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font-size:12px;font-weight:700">继续</button>
  </div>
</main>

<nav class="tabbar" style="background:var(--tabbar-bg);box-shadow:0 -1px 0 var(--line)">
  <a class="tab is-active"><i data-icon="map-pin"></i><span>发现</span></a>
  <a class="tab"><i data-icon="calendar"></i><span>行程</span></a>
  <a class="tab"><i data-icon="bookmark"></i><span>收藏</span></a>
  <a class="tab"><i data-icon="user"></i><span>我的</span></a>
</nav>'''

def generate_detail_html(screens):
    return '''<header class="appbar" style="background:transparent">
  <div class="appbar-left"><button class="icon-btn" style="background:var(--surface)" aria-label="返回"><i data-icon="chevron-left"></i></button></div>
  <div class="appbar-title">京都</div>
  <div class="appbar-right" style="width:92px"></div>
</header>

<main class="page" style="gap:var(--section-gap);padding:6px var(--pad) 16px">
  <div style="position:relative;height:178px;border-radius:var(--radius-hero);overflow:hidden;box-shadow:var(--shadow-hero)">
    <img src="/assets/kyoto-hero.jpg" alt="京都春日街巷" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
    <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,18,20,.06) 0%,rgba(18,18,20,.68) 100%)"></div>
    <span style="position:absolute;left:14px;top:12px;padding:4px 10px;border-radius:999px;background:var(--accent-warm-soft);color:var(--accent-warm);font-size:11px;font-weight:700">春季 · 适宜</span>
    <div style="position:absolute;left:18px;right:18px;bottom:14px;display:flex;align-items:flex-end;justify-content:space-between;gap:10px">
      <div class="stack" style="--gap:2px">
        <span style="font-size:10.5px;letter-spacing:1.2px;color:rgba(255,255,255,.78);font-weight:700">JAPAN · KANSAI</span>
        <span style="font-size:30px;font-weight:800;letter-spacing:-.04em;line-height:1.05;color:#fff">京都</span>
        <span style="font-size:12.5px;color:rgba(255,255,255,.9)">把春天走成一条慢路线</span>
      </div>
      <button class="icon-btn" style="width:38px;height:38px;background:rgba(255,255,255,.92);color:var(--ink)" aria-label="收藏京都"><i data-icon="heart" class="is-sm"></i></button>
    </div>
  </div>

  <div class="grid-3" style="gap:8px">
    <div class="stack" style="--gap:3px;background:var(--accent-soft);border-radius:var(--radius-card);padding:11px 12px">
      <span style="font-size:10px;font-weight:700;opacity:.65">适宜季节</span>
      <b style="font-size:15px;font-weight:800;letter-spacing:-.02em">春季</b>
    </div>
    <div class="stack" style="--gap:3px;background:var(--accent-warm-soft);border-radius:var(--radius-card);padding:11px 12px">
      <span style="font-size:10px;font-weight:700;opacity:.65">预算 / 人 · 估算</span>
      <b style="font-size:13px;font-weight:800;letter-spacing:-.02em">¥1,800–4,200</b>
    </div>
    <div class="stack" style="--gap:3px;background:var(--accent-soft);border-radius:var(--radius-card);padding:11px 12px">
      <span style="font-size:10px;font-weight:700;opacity:.65">出行建议</span>
      <b style="font-size:14px;font-weight:800;letter-spacing:-.02em">步行 + 公交</b>
    </div>
  </div>

  <div class="stack" style="--gap:7px;background:var(--surface);border-radius:var(--radius-card);padding:13px 15px;box-shadow:var(--shadow-card)">
    <div class="spread">
      <b style="font-size:15px;font-weight:800;letter-spacing:-.02em">为什么是现在</b>
      <span class="t-caption" style="font-size:10.5px">样本数据</span>
    </div>
    <p style="margin:0;font-size:12px;line-height:1.55;color:var(--ink-2)">春季适配，步行与公共交通覆盖较好。先看季节和预算，再决定要不要把它排进行程。</p>
    <div class="row" style="gap:6px;flex-wrap:wrap">
      <span class="tag" style="background:var(--accent-warm-soft);font-size:10.5px;height:24px">春季适配</span>
      <span class="tag" style="background:var(--accent-warm-soft);font-size:10.5px;height:24px">步行友好</span>
      <span class="tag" style="background:var(--accent-warm-soft);font-size:10.5px;height:24px">公交可达</span>
    </div>
  </div>

  <div class="panel is-list" style="background:var(--surface);border-radius:var(--radius-card);padding:2px 14px;box-shadow:var(--shadow-card)">
    <div class="spread" style="padding:10px 0 4px">
      <b style="font-size:15px;font-weight:800;letter-spacing:-.02em">值得加入行程</b>
      <span class="t-caption" style="font-size:10.5px">2 个地点</span>
    </div>
    <div class="list">
      <div class="list-item" style="padding:9px 0;border-bottom:1px solid var(--line)">
        <div class="thumb" style="--size:42px;background-image:url('/assets/kyoto-hero.jpg')"></div>
        <div class="list-main">
          <span class="list-title" style="font-size:13.5px;font-weight:700">清水寺</span>
          <span class="list-sub" style="font-size:10.5px">景点 · 06:00–18:00 · ¥30 估算</span>
        </div>
        <i data-icon="chevron-right" class="is-sm" style="color:var(--muted)"></i>
      </div>
      <div class="list-item" style="padding:9px 0;border-bottom:0">
        <div class="thumb" style="--size:42px;background-image:url('/assets/kyoto-canal.jpg')"></div>
        <div class="list-main">
          <span class="list-title" style="font-size:13.5px;font-weight:700">祇园白川</span>
          <span class="list-sub" style="font-size:10.5px">街区 · 全天开放 · 免费</span>
        </div>
        <i data-icon="chevron-right" class="is-sm" style="color:var(--muted)"></i>
      </div>
    </div>
  </div>

  <div class="row" style="gap:6px;align-items:flex-start">
    <i data-icon="info" class="is-sm" style="color:var(--muted);margin-top:1px"></i>
    <span style="font-size:10px;line-height:1.45;color:var(--muted)">样本数据 · 时效未知 · 采集于 2026.12.20。价格用于规划参考，不代表实时报价。</span>
  </div>
</main>

<div class="bottom-bar" style="background:var(--tabbar-bg);border-top:1px solid var(--line);box-shadow:0 -4px 16px rgba(0,0,0,.08)">
  <button class="btn" style="width:52px;padding:0;background:var(--surface)" aria-label="收藏"><i data-icon="heart"></i></button>
  <button class="btn btn-primary grow">开始规划 · 把京都排进行程</button>
</div>'''

def generate_action_html(screens):
    return '''<header class="appbar" style="background:transparent">
  <div class="appbar-left"><button class="icon-btn" style="background:var(--surface)" aria-label="返回"><i data-icon="chevron-left"></i></button></div>
  <div class="appbar-title">创建行程</div>
  <div class="appbar-right" style="width:92px"></div>
</header>

<main class="page" style="gap:var(--section-gap);padding:6px var(--pad) 14px">
  <div style="position:relative;height:122px;border-radius:var(--radius-hero);overflow:hidden;box-shadow:var(--shadow-hero)">
    <img src="/assets/kyoto-canal.jpg" alt="京都慢行" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
    <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,18,20,.06) 0%,rgba(18,18,20,.72) 100%)"></div>
    <span style="position:absolute;left:12px;top:10px;padding:4px 10px;border-radius:999px;background:var(--accent-warm-soft);color:var(--accent-warm);font-size:10.5px;font-weight:700">草稿</span>
    <div style="position:absolute;left:16px;bottom:12px;display:flex;flex-direction:column;gap:2px">
      <span style="font-size:22px;font-weight:800;letter-spacing:-.03em;color:#fff;line-height:1.1">京都慢行</span>
      <span style="font-size:11.5px;color:rgba(255,255,255,.9)">3 天 2 晚 · 2 个地点 · 预算上限 ¥3,000</span>
    </div>
  </div>

  <div class="spread" style="padding:0 2px">
    <span style="font-size:10.5px;font-weight:700;letter-spacing:.8px;color:var(--muted)">选择日期</span>
    <span class="t-caption" style="font-size:10.5px">3 天 2 晚</span>
  </div>
  <div class="grid-3" style="gap:8px">
    <button class="stack" style="--gap:2px;align-items:center;padding:9px 4px;border-radius:18px;background:var(--accent);color:var(--accent-ink)"><span style="font-size:10px;opacity:.68">周五</span><b style="font-size:14px;color:var(--accent-ink)">28</b></button>
    <button class="stack" style="--gap:2px;align-items:center;padding:9px 4px;border-radius:18px;background:var(--surface)"><span class="t-caption" style="font-size:10px">周六</span><b style="font-size:14px">29</b></button>
    <button class="stack" style="--gap:2px;align-items:center;padding:9px 4px;border-radius:18px;background:var(--surface)"><span class="t-caption" style="font-size:10px">周日</span><b style="font-size:14px">30</b></button>
  </div>

  <div class="spread" style="padding:0 2px">
    <span style="font-size:10.5px;font-weight:700;letter-spacing:.8px;color:var(--muted)">路线顺序</span>
    <span class="t-caption" style="font-size:10.5px">已选 2 / 2</span>
  </div>
  <div class="panel is-list" style="background:var(--surface);border-radius:var(--radius-card);padding:2px 14px;box-shadow:var(--shadow-card)">
    <div class="list">
      <div class="list-item" style="padding:9px 0;border-bottom:1px solid var(--line)">
        <span class="icon-btn" style="width:38px;height:38px;background:var(--accent-soft);color:var(--accent);flex:none"><i data-icon="camera" class="is-sm"></i></span>
        <div class="list-main">
          <span class="list-title" style="font-size:13.5px;font-weight:700">清水寺</span>
          <span class="list-sub" style="font-size:10.5px">09:00 · 景点 · ¥30 估算</span>
        </div>
        <i data-icon="chevron-right" class="is-sm" style="color:var(--muted)"></i>
      </div>
      <div class="list-item" style="padding:9px 0;border-bottom:1px solid var(--line)">
        <span class="icon-btn" style="width:38px;height:38px;background:var(--accent-warm-soft);color:var(--accent-warm);flex:none"><i data-icon="compass" class="is-sm"></i></span>
        <div class="list-main">
          <span class="list-title" style="font-size:13.5px;font-weight:700">祇园白川</span>
          <span class="list-sub" style="font-size:10.5px">12:30 · 街区 · 免费</span>
        </div>
        <i data-icon="chevron-right" class="is-sm" style="color:var(--muted)"></i>
      </div>
      <div class="list-item" style="padding:9px 0;border-bottom:0">
        <span class="icon-btn" style="width:38px;height:38px;background:var(--accent-warm-soft);color:var(--accent-warm);flex:none"><i data-icon="plus" class="is-sm"></i></span>
        <div class="list-main">
          <span class="list-title" style="font-size:13.5px;font-weight:700">添加地点</span>
          <span class="list-sub" style="font-size:10.5px">更多地点待补充</span>
        </div>
        <span class="t-caption" style="font-size:10px">可选</span>
      </div>
    </div>
  </div>

  <div class="stack" style="--gap:7px;background:var(--accent-warm-soft);border-radius:var(--radius-card);padding:11px 14px">
    <div class="spread">
      <span style="font-size:10.5px;font-weight:700;opacity:.68">预算上限</span>
      <span style="font-size:10.5px;font-weight:700;opacity:.68">CNY · 估算</span>
    </div>
    <div class="row" style="gap:6px">
      <button class="tag" style="height:30px;padding:0 12px;background:rgba(255,255,255,.5);color:var(--ink);font-size:11.5px;font-weight:700">¥2,000</button>
      <button class="tag" style="height:30px;padding:0 12px;background:var(--accent);color:var(--accent-ink);font-size:11.5px;font-weight:700">¥3,000</button>
      <button class="tag" style="height:30px;padding:0 12px;background:rgba(255,255,255,.5);color:var(--ink);font-size:11.5px;font-weight:700">¥5,000</button>
      <span class="grow" style="text-align:right;font-size:10.5px;font-weight:600;opacity:.72">已计划 ¥2,250</span>
    </div>
  </div>
</main>

<div class="bottom-bar" style="background:var(--tabbar-bg);border-top:1px solid var(--line);box-shadow:0 -4px 16px rgba(0,0,0,.08)">
  <button class="btn" style="flex:none;padding:0 16px;background:var(--surface);font-size:13px">保存草稿</button>
  <button class="btn btn-primary grow">创建行程 · 先存草稿</button>
</div>'''

def generate_stats_html(screens):
    return '''<main class="page" style="gap:var(--section-gap);padding:4px var(--pad) 16px">
  <div class="spread" style="padding:0 2px">
    <div class="stack" style="--gap:1px">
      <span style="font-size:10.5px;font-weight:700;letter-spacing:1px;color:var(--muted)">TRIP RECAP</span>
      <h1 style="font-size:21px;font-weight:800;letter-spacing:-.03em;line-height:1.2">行程复盘</h1>
    </div>
    <div style="width:92px;height:32px;flex:none" aria-hidden="true"></div>
  </div>

  <div style="position:relative;border-radius:var(--radius-hero);background:linear-gradient(135deg,var(--accent-soft) 0%,var(--accent-warm-soft) 100%);padding:15px 16px;overflow:hidden;box-shadow:var(--shadow-hero)">
    <div style="position:absolute;right:-10px;top:-14px;width:96px;height:96px;border-radius:50%;background:rgba(255,255,255,.22)"></div>
    <div class="spread" style="position:relative;z-index:2">
      <span style="padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.42);font-size:10.5px;font-weight:700">京都慢行 · 3 天 2 晚</span>
      <span style="font-size:10.5px;font-weight:700;opacity:.66">预算使用</span>
    </div>
    <div class="spread" style="align-items:flex-end;margin-top:9px;position:relative;z-index:2">
      <div class="stack" style="--gap:1px">
        <span style="font-size:10.5px;font-weight:700;opacity:.64">已计划</span>
        <b style="font-size:31px;font-weight:800;letter-spacing:-.04em;line-height:1.05">¥2,250</b>
      </div>
      <b style="font-size:30px;font-weight:800;letter-spacing:-.04em;line-height:1">75%</b>
    </div>
    <div class="progress" style="height:8px;margin-top:10px;background:rgba(18,18,20,.14);position:relative;z-index:2"><i style="width:75%;background:var(--accent)"></i></div>
    <div class="spread" style="margin-top:6px;position:relative;z-index:2">
      <span style="font-size:10.5px;font-weight:600;opacity:.7">上限 ¥3,000</span>
      <span style="font-size:10.5px;font-weight:600;opacity:.7">还剩 ¥750 · 估算</span>
    </div>
  </div>

  <div class="grid-2" style="gap:10px">
    <div class="stack" style="--gap:4px;background:var(--accent-warm-soft);border-radius:var(--radius-card);padding:12px 14px;min-height:82px;justify-content:space-between">
      <span style="font-size:10.5px;font-weight:700;opacity:.66">地点</span>
      <b style="font-size:19px;font-weight:800;letter-spacing:-.02em">2 个地点</b>
      <span style="font-size:10px;font-weight:600;opacity:.66">清水寺 · 祇园白川</span>
    </div>
    <div class="stack" style="--gap:4px;background:var(--accent-soft);border-radius:var(--radius-card);padding:12px 14px;min-height:82px;justify-content:space-between">
      <span style="font-size:10.5px;font-weight:700;opacity:.66">行程周期</span>
      <b style="font-size:19px;font-weight:800;letter-spacing:-.02em">3 天 2 晚</b>
      <span style="font-size:10px;font-weight:600;opacity:.66">周五 28 – 周日 30</span>
    </div>
    <div class="stack" style="--gap:4px;background:var(--accent-warm-soft);border-radius:var(--radius-card);padding:12px 14px;min-height:82px;justify-content:space-between">
      <span style="font-size:10.5px;font-weight:700;opacity:.66">门票估算</span>
      <b style="font-size:19px;font-weight:800;letter-spacing:-.02em">¥30</b>
      <span style="font-size:10px;font-weight:600;opacity:.66">清水寺 · 样本</span>
    </div>
    <div class="stack" style="--gap:4px;background:var(--surface);border-radius:var(--radius-card);padding:12px 14px;min-height:82px;justify-content:space-between">
      <span class="t-caption" style="font-size:10.5px">待核实</span>
      <b style="font-size:19px;font-weight:800;letter-spacing:-.02em">1 条攻略</b>
      <span class="t-caption" style="font-size:10px">采集于 2026.12.20</span>
    </div>
  </div>

  <div class="panel stack" style="background:var(--surface);border-radius:var(--radius-card);padding:12px 14px;gap:7px;box-shadow:var(--shadow-card)">
    <div class="spread">
      <b style="font-size:14px;font-weight:800;letter-spacing:-.02em">费用分类</b>
      <span class="t-caption" style="font-size:10.5px">4 项 · 估算</span>
    </div>
    <div class="stack" style="--gap:4px">
      <div class="spread"><span style="font-size:11.5px;font-weight:600">住宿 <span style="font-size:10px;font-weight:500;opacity:.55">· 2 晚</span></span><span style="font-size:11.5px;font-weight:700">¥1,200 <span style="font-size:10px;font-weight:500;opacity:.55">40%</span></span></div>
      <div class="progress" style="height:5px;background:rgba(18,18,20,.1)"><i style="width:40%;background:var(--accent)"></i></div>
    </div>
    <div class="stack" style="--gap:4px">
      <div class="spread"><span style="font-size:11.5px;font-weight:600">交通</span><span style="font-size:11.5px;font-weight:700">¥380 <span style="font-size:10px;font-weight:500;opacity:.55">13%</span></span></div>
      <div class="progress" style="height:5px;background:rgba(18,18,20,.1)"><i style="width:13%;background:var(--accent)"></i></div>
    </div>
    <div class="stack" style="--gap:4px">
      <div class="spread"><span style="font-size:11.5px;font-weight:600">餐饮</span><span style="font-size:11.5px;font-weight:700">¥520 <span style="font-size:10px;font-weight:500;opacity:.55">17%</span></span></div>
      <div class="progress" style="height:5px;background:rgba(18,18,20,.1)"><i style="width:17%;background:var(--accent)"></i></div>
    </div>
    <div class="stack" style="--gap:4px">
      <div class="spread"><span style="font-size:11.5px;font-weight:600">门票与其他</span><span style="font-size:11.5px;font-weight:700">¥150 <span style="font-size:10px;font-weight:500;opacity:.55">5%</span></span></div>
      <div class="progress" style="height:5px;background:rgba(18,18,20,.1)"><i style="width:5%;background:var(--accent)"></i></div>
    </div>
  </div>

  <div class="row" style="background:var(--surface);border-radius:var(--radius-card);padding:10px 14px;gap:10px;box-shadow:var(--shadow-card)">
    <div class="grow stack" style="--gap:1px">
      <b style="font-size:12.5px;font-weight:700">金额用于规划参考</b>
      <span class="t-caption" style="font-size:10px">样本数据 · 时效未知 · 不代表实时报价</span>
    </div>
    <button class="btn btn-primary" style="height:36px;padding:0 14px;font-size:12px;flex:none">保存行程</button>
  </div>
</main>

<nav class="tabbar" style="background:var(--tabbar-bg);box-shadow:0 -1px 0 var(--line)">
  <a class="tab"><i data-icon="map-pin"></i><span>发现</span></a>
  <a class="tab is-active"><i data-icon="calendar"></i><span>行程</span></a>
  <a class="tab"><i data-icon="bookmark"></i><span>收藏</span></a>
  <a class="tab"><i data-icon="user"></i><span>我的</span></a>
</nav>'''

def generate_style_md():
    return '''# TRAVELVERSE 最终版设计规范

## 核心决策
- **双色制**：海雾靛蓝 `#536ca3`（信任/品牌）+ 活力橙 `#ff6a3d`（温暖/转化）
- **间距**：8px 倍数制 (16/24/32/40...)
- **圆角**：卡片 24 / 胶囊 999 / Hero 28 / Sheet 32
- **底栏**：纯黑 `#121214` 悬浮胶囊，选中白胶囊

## 数据一致性
- 京都：日本·关西，春季适配，步行+公交，¥1,800–4,200/人·估算
- POI：清水寺 ¥30 估算 / 祇园白川免费
- 行程：京都慢行，3天2晚，2地点，预算¥3000，已用¥2250(75%)
'''

def generate_readme():
    return '''# TRAVELVERSE UI 最终版交付包

## 目录结构
```
travelverse-ui-final/
├── tokens.css          # 最终版设计令牌
├── STYLE.md            # 最终版设计规范
├── screens/            # 4 屏 HTML
│   ├── 01-home.html
│   ├── 02-detail.html
│   ├── 03-action.html
│   └── 04-stats.html
├── assets/             # 核心图片
└── README.md
```

## 使用方法
1. 将 `tokens.css` 引入项目全局样式
2. 将 `screens/*.html` 作为页面模板接入框架
3. `assets/` 图片放入静态资源目录
4. 参考 `STYLE.md` 进行二次开发

## 风格决策记录
见 `STYLE.md` 完整记录
'''

if __name__ == '__main__':
    main()