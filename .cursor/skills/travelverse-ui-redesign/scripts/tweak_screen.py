#!/usr/bin/env python3
"""
TRAVELVERSE UI 单屏微调脚本
输入：{"screen": "02-detail", "params": {"section-gap": 24}}
输出：{"updated_files": [...], "tokens_diff": {...}}
"""
import json
import sys
from pathlib import Path

BASE = Path(r"F:\New Folder(Blender)\lyapp")

# 可调参数白名单（仅允许通过 tokens.css 调整的参数）
ALLOWED_TOKENS = {
    'pad', 'card-pad', 'section-gap', 'radius', 'radius-card', 'radius-hero', 
    'radius-sheet', 'radius-btn', 'radius-chip', 'radius-input',
    'shadow', 'shadow-sm', 'shadow-lg', 'shadow-card', 'shadow-hero', 'shadow-sheet',
    'btn-h', 'btn-radius', 'grain', 'icon-stroke',
    'heading-size', 'title-size', 'display-size', 'heading-weight', 'display-weight',
    'accent', 'accent-warm', 'accent-soft', 'accent-warm-soft'
}

# 屏幕到项目的映射（默认用 waylight 版本作为基准）
SCREEN_PROJECTS = {
    '01-home': 'design',
    '02-detail': 'design', 
    '03-action': 'design',
    '04-stats': 'design'
}

def main():
    data = json.load(sys.stdin)
    screen = data.get('screen')
    params = data.get('params', {})
    
    if not screen or screen not in SCREEN_PROJECTS:
        json.dump({'error': f'Unknown screen: {screen}'}, sys.stdout)
        return
    
    project_dir = Path(r"F:\New Folder(Blender)\lyapp") / SCREEN_PROJECTS[screen]
    tokens_path = project_dir / 'tokens.css'
    html_path = project_dir / f'{screen}.html'
    
    if not tokens_path.exists():
        json.dump({'error': f'Tokens not found: {tokens_path}'}, sys.stdout)
        return
    
    # 读取现有 tokens
    tokens_content = tokens_path.read_text(encoding='utf-8')
    tokens = {}
    for line in tokens_content.split('\n'):
        line = line.strip()
        if line.startswith('--') and ':' in line:
            k, v = line.split(':', 1)
            tokens[k.strip()] = v.strip().rstrip(';')
    
    # 应用参数变更
    tokens_diff = {}
    for param, value in params.items():
        if param not in ALLOWED_TOKENS:
            continue
        token_key = f'--{param}'
        old = tokens.get(token_key)
        if old != value:
            tokens[token_key] = value
            tokens_diff[token_key] = {'old': old, 'new': value}
    
    if not tokens_diff:
        json.dump({'updated_files': [], 'tokens_diff': {}, 'message': 'No valid changes'}, sys.stdout)
        return
    
    # 重写 tokens.css（保持原有格式和注释结构）
    new_tokens_lines = []
    for line in tokens_content.split('\n'):
        stripped = line.strip()
        if stripped.startswith('--') and ':' in stripped:
            k = stripped.split(':')[0].strip()
            if k in tokens:
                new_tokens_lines.append(f'  {k}: {tokens[k]};')
            else:
                new_tokens_lines.append(line)
        else:
            new_tokens_lines.append(line)
    
    tokens_path.write_text('\n'.join(new_tokens_lines), encoding='utf-8')
    
    updated = [str(tokens_path)]
    
    # 如果有 HTML，也可能需要微调内联样式（可选）
    if html_path.exists():
        # 这里可以扩展：根据参数调整 HTML 内联 style
        pass
    
    result = {
        'updated_files': updated,
        'tokens_diff': tokens_diff,
        'message': f'Applied {len(tokens_diff)} token changes to {screen}'
    }
    json.dump(result, sys.stdout, ensure_ascii=False, indent=2)

if __name__ == '__main__':
    main()