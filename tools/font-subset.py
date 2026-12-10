#!/usr/bin/env python3
"""Build the self-hosted Noto SC font slices used by index.html.

Usage:
    python tools/font-subset.py --sans <NotoSansSC[wght].ttf> --serif <NotoSerifSC[wght].ttf>

Sources are the Google Fonts variable fonts (SIL OFL 1.1), kept outside the
repository because of their size. Only the characters the application can
render are shipped. Slices are listed from the most to the least specific:

    core       title screen, read-only dialog, every non-CJK character in use
    creation   character creation view
    world      map, residence and scene strings
    panels     rankings, portraits, summary, personnel, journal, cultivation
    settings   presets, API, background, lore, regex, saves, chat wiring
    app        every remaining static string
    text       GB2312 level-1 characters for model and player prose (serif only)

Each slice is a variable font limited to wght 400-700. `assets/css/fonts.css`
declares the slices with exact unicode ranges, so the browser downloads only
the slices a view actually renders. Characters outside every slice fall back
to the system fonts named in --font-serif and --font-sans.

Run it again after changing visible text; it rewrites `assets/css/fonts.css`
and the font links in `index.html`, and repeated runs are byte-identical.
"""
import argparse
import glob
import hashlib
import io
import json
import os
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FONT_DIR = os.path.join(ROOT, 'assets', 'fonts')
CSS_PATH = os.path.join(ROOT, 'assets', 'css', 'fonts.css')
WEIGHT_RANGE = (400, 700)
CJK = (0x4E00, 0x9FA5)

GROUPS = {
    'core': ['assets/js/title-menu.js', 'assets/js/title-motion.js', 'assets/js/game-tabs.js'],
    'creation': ['assets/js/creation-ui.js', 'assets/js/creation-rules.js', 'assets/js/doupo-content.js'],
    'world': ['assets/js/world-*.js', 'assets/js/place-*.js', 'assets/js/residence-*.js',
              'assets/js/scene-dialogue.js', 'assets/js/journey-notes.js'],
    'panels': ['assets/js/flame-ui.js', 'assets/js/beauty-*.js', 'assets/js/summary-*.js', 'assets/js/personnel-ui.js',
               'assets/js/journal-panels.js', 'assets/js/cultivation-ui.js', 'assets/js/wutan-journey-ui.js',
               'assets/js/progression-runtime.js', 'assets/js/memory-ui.js', 'assets/js/model-*-ui.js'],
    'settings': ['assets/js/preset-*.js', 'assets/js/api-settings.js', 'assets/js/background-settings.js',
                 'assets/js/lore-*.js', 'assets/js/lorebook-core.js', 'assets/js/regex-ui.js',
                 'assets/js/tavern-inspector.js', 'assets/js/save-manager.js', 'assets/js/tavern-wiring.js',
                 'assets/js/tavern-core.js', 'assets/js/tavern-failure-ui.js'],
}
ORDER = ['core', 'creation', 'world', 'panels', 'settings', 'app', 'text']


def read(relative):
    try:
        with open(os.path.join(ROOT, relative), encoding='utf-8') as handle:
            return handle.read()
    except (OSError, UnicodeDecodeError):
        return ''


def expand(patterns):
    files = []
    for pattern in patterns:
        files.extend(sorted(glob.glob(os.path.join(ROOT, pattern))))
    return [os.path.relpath(path, ROOT).replace(os.sep, '/') for path in files]


def block(html, start, end):
    match = re.search(re.escape(start) + r'.*?(?=' + re.escape(end) + r')', html, re.S)
    return match.group(0) if match else ''


def is_cjk(char):
    return CJK[0] <= ord(char) <= CJK[1]


def gb2312_level1():
    chars = set()
    for high in range(0xB0, 0xD8):
        for low in range(0xA1, 0xFF):
            try:
                chars.add(bytes([high, low]).decode('gb2312'))
            except UnicodeDecodeError:
                pass
    return chars


def collect():
    html = read('index.html')
    title_html = block(html, '<div id="view-title"', '<!-- VIEW: Character Creation -->')
    dialog_html = block(html, '<dialog id="game-tab-reader"', '</dialog>')
    creation_html = block(html, '<div id="view-creation"', '<!-- VIEW: Game World -->')
    rest_html = html.replace(title_html, '').replace(dialog_html, '').replace(creation_html, '')

    def cjk(sources):
        return {char for source in sources for char in source if is_cjk(char)}

    def scripts(patterns):
        return cjk(read(path) for path in expand(patterns))

    raw = {
        'core': cjk([title_html, dialog_html]) | scripts(GROUPS['core']),
        'creation': cjk([creation_html]) | scripts(GROUPS['creation']),
        'world': scripts(GROUPS['world']),
        'panels': scripts(GROUPS['panels']),
        'settings': scripts(GROUPS['settings']),
        'app': cjk([rest_html, read('map.html')]) | scripts(['assets/js/*.js'])
               | cjk(read(path) for path in expand(['assets/battle/*'])),
    }
    # Non-CJK characters in use anywhere are shared by every view, so they belong to core.
    everything = read('index.html') + read('map.html') + ''.join(read(path) for path in expand(['assets/js/*.js', 'assets/battle/*']))
    shared = {char for char in everything if not is_cjk(char) and ord(char) >= 0x20}
    # Punctuation, symbols and arrows are shared by every view; emoji and box
    # drawing are never in Noto SC and stay on the system fallback.
    shared = {char for char in shared if ord(char) < 0x2E80 or 0x3000 <= ord(char) < 0x3040 or 0xFE30 <= ord(char) < 0xFF00}
    shared |= {chr(code) for code in range(0x20, 0x7F)}

    slices, taken = {}, set()
    for name in ORDER[:-1]:
        chars = (raw[name] | shared) if name == 'core' else raw[name]
        slices[name] = chars - taken
        taken |= slices[name]
    slices['text'] = gb2312_level1() - taken
    return slices


def to_ranges(chars):
    codes = sorted(ord(char) for char in chars)
    ranges, start, previous = [], None, None
    for code in codes:
        if start is None:
            start = previous = code
        elif code == previous + 1:
            previous = code
        else:
            ranges.append((start, previous))
            start = previous = code
    if start is not None:
        ranges.append((start, previous))
    return ','.join('U+%X' % a if a == b else 'U+%X-%X' % (a, b) for a, b in ranges)


def build(source, chars):
    # Keep the source timestamp so repeated runs produce byte-identical slices.
    font = TTFont(source, recalcTimestamp=False)
    options = subset.Options()
    options.layout_features = []
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.notdef_outline = True
    options.drop_tables += ['DSIG', 'vhea', 'vmtx', 'VORG', 'BASE']
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=''.join(sorted(chars)))
    subsetter.subset(font)
    instancer.instantiateVariableFont(font, {'wght': WEIGHT_RANGE}, inplace=True)
    buffer = io.BytesIO()
    font.flavor = 'woff2'
    font.save(buffer)
    return buffer.getvalue()


def update_html(block):
    """Replace the generated font links in index.html, keeping its line endings."""
    path = os.path.join(ROOT, 'index.html')
    with open(path, 'rb') as handle:
        raw = handle.read().decode('utf-8')
    newline = '\r\n' if '\r\n' in raw else '\n'
    pattern = re.compile(r'[ \t]*<!-- fonts:begin.*?<!-- fonts:end -->', re.S)
    if not pattern.search(raw):
        raise SystemExit('index.html has no fonts:begin/fonts:end block')
    raw = pattern.sub(lambda match: newline.join(block), raw, count=1)
    with open(path, 'wb') as handle:
        handle.write(raw.encode('utf-8'))


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--sans', required=True, help='Noto Sans SC variable TTF')
    parser.add_argument('--serif', required=True, help='Noto Serif SC variable TTF')
    args = parser.parse_args()
    os.makedirs(FONT_DIR, exist_ok=True)
    for stale in glob.glob(os.path.join(FONT_DIR, 'noto-*-sc-*.woff2')):
        os.remove(stale)

    slices = collect()
    report, hashes = {}, {}
    # text is declared first: for a character in several slices the later, more specific rule wins.
    faces = {'Noto Serif SC': ('noto-serif-sc', args.serif, ['text'] + ORDER[:-1]),
             'Noto Sans SC': ('noto-sans-sc', args.sans, ORDER[:-1])}
    css = ['/* Generated by tools/font-subset.py. Self-hosted Noto SC slices, SIL OFL 1.1 (assets/fonts). */']
    for family, (prefix, source, order) in faces.items():
        for name in order:
            chars = slices[name]
            if not chars:
                continue
            data = build(source, chars)
            filename = '%s-%s.woff2' % (prefix, name)
            with open(os.path.join(FONT_DIR, filename), 'wb') as handle:
                handle.write(data)
            digest = hashlib.sha256(data).hexdigest()[:8]
            hashes[filename] = digest
            report[filename] = {'chars': len(chars), 'bytes': len(data)}
            unicode_range = to_ranges(chars)
            css.append(
                "@font-face{font-family:'%s';font-style:normal;font-weight:%d %d;font-display:swap;"
                "src:url('../fonts/%s?v=%s') format('woff2');unicode-range:%s}"
                % (family, WEIGHT_RANGE[0], WEIGHT_RANGE[1], filename, digest, unicode_range))
    with open(CSS_PATH, 'w', encoding='utf-8', newline='\n') as handle:
        handle.write('\n'.join(css) + '\n')
    block = [
        '<!-- fonts:begin Generated by tools/font-subset.py; edit the tool, not these lines. -->',
        '<link rel="stylesheet" href="assets/css/fonts.css">',
    ]
    for filename in ('noto-serif-sc-core.woff2', 'noto-sans-sc-core.woff2'):
        if filename in report:
            block.append("<link rel=\"preload\" as=\"font\" type=\"font/woff2\" href=\"assets/fonts/%s?v=%s\" crossorigin>"
                         % (filename, hashes[filename]))
    block.append('<!-- fonts:end -->')
    update_html(block)
    print(json.dumps({'fonts': report, 'totalBytes': sum(item['bytes'] for item in report.values()),
                      'css': os.path.relpath(CSS_PATH, ROOT), 'cssBytes': os.path.getsize(CSS_PATH)},
                     ensure_ascii=False, indent=2))


if __name__ == '__main__':
    sys.exit(main())
