#!/usr/bin/env python3
"""
TRAVELVERSE UI 版本对比脚本
输入：{"projects": ["design","design-bento","design-hera","dafeiyu"]}
输出：{"comparison": {...}, "recommendations": [...]}
"""
import json
import sys
import os
import re
from pathlib import Path
from bs4 import BeautifulSoup

BASE = Path(r"F:\New Folder(Blender)\lyapp")

def extract_tokens(css_path):
    """从 tokens.css 提取设计令牌"""
    tokens = {}
    if not css_path.exists():
        return tokens
    content = css_path.read_text(encoding='utf-8')
    # 简单提取 --var: value 模式
    for m in re.finditer(r'--([\w-]+):\s*([^;]+);', content):
        tokens[m.group(1)] = m.group(2).strip()
    return tokens

def extract_screen_tokens(html_path, screen_name):
    """从屏幕 HTML 提取内联样式/类名用法"""
    if not html_path.exists():
        return {}
    soup = BeautifulSoup(html_path.read_text(encoding='utf-8'), 'html.parser')
    
    # 提取内联 style
    inline_styles = []
    for tag in soup.find_all(style=True):
        inline_styles.append(tag['style'][:200])
    
    # 提取类名
    classes = set()
    for tag in soup.find_all(class_=True):
        for c in tag.get('class', []):
            classes.add(c)
    
    # 提取背景图
    bg_images = []
    for tag in soup.find_all(style=re.compile(r'background-image')):
        m = re.search(r'url\([\'"]?(/assets/[^\'"]+)[\'"]?\)', tag['style'])
        if m:
            bg_images.append(m.group(1))
    
    return {
        'inline_styles': inline_styles[:10],
        'classes': sorted(classes),
        'bg_images': bg_images
    }

def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--projects', nargs='+', default=['design','design-bento','design-hera','dafeiyu'])
    parser.add_argument('--screens', nargs='+', default=['01-home','02-detail','03-action','04-stats'])
    args = parser.parse_args()
    projects = args.projects
    screens = args.screens
    
    result = {'comparison': {}, 'recommendations': []}
    
    for proj in projects:
        proj_dir = BASE / proj
        if not proj_dir.exists():
            continue
            
        result['comparison'][proj] = {
            'tokens': extract_tokens(proj_dir / 'design' / 'tokens.css') if (proj_dir / 'design').exists() 
                      else extract_tokens(proj_dir / 'tokens.css'),
            'screens': {}
        }
        
        for screen in screens:
            html_path = proj_dir / 'design' / f'{screen}.html' if (proj_dir / 'design').exists() \
                        else proj_dir / f'{screen}.html'
            result['comparison'][proj]['screens'][screen] = extract_screen_tokens(html_path, screen)
    
    # 生成建议
    result['recommendations'] = [
        "主色建议统一为 waylight 的 --accent #536ca3 + soft 的 --accent #ff6a3d 双色制",
        "间距体系建议采用 bento 的 8px 倍数制 (--pad:16px, --section-gap:24px)",
        "圆角规范建议: 卡片 24px / 胶囊 999px / Hero 28px / Sheet 32px",
        "底栏建议采用 bento 的纯黑悬浮胶囊 + 白胶囊选中态",
        "字体统一 Alibaba PuHuiTi 3.0 回退系统字体栈"
    ]
    
    json.dump(result, sys.stdout, ensure_ascii=False, indent=2)

if __name__ == '__main__':
    main()