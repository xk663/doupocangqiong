"""Remove CSS rules whose every selector targets a class the app never uses.

Usage: python tools/css-prune.py [--write] css-file ...

A class counts as used when its name appears as a whole word in index.html,
map.html, any assets/js/*.js file or any assets/data/*.json file, or when it
starts with a prefix that the JavaScript joins to a variable ('fire-shape-' + n).
Selectors that use :is() or :where() are always kept. Rules are removed only if
every selector in the list names at least one unused class; mixed selector
lists keep their used selectors untouched. @media blocks left empty are
dropped. Without --write the tool only reports.
"""
import glob
import re
import sys

ROOT_FILES = ['index.html', 'map.html']


def corpus():
    parts = [open(f, encoding='utf-8').read() for f in ROOT_FILES]
    parts += [open(f, encoding='utf-8').read() for f in sorted(glob.glob('assets/js/*.js'))]
    parts += [open(f, encoding='utf-8').read() for f in sorted(glob.glob('assets/data/*.json'))]
    text = '\n'.join(parts)
    prefixes = set(re.findall(r"""['"`\s]([a-z][\w-]*-)['"`]\s*\+""", text))
    prefixes |= set(re.findall(r"""['"`\s]([a-z][\w-]*-)\$\{""", text))
    return text, prefixes


TEXT, PREFIXES = corpus()


def used(name):
    if any(name.startswith(p) for p in PREFIXES):
        return True
    return re.search(r'(?<![\w-])' + re.escape(name) + r'(?![\w-])', TEXT) is not None


def split_selectors(selector_list):
    out, depth, start = [], 0, 0
    for i, ch in enumerate(selector_list):
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        elif ch == ',' and depth == 0:
            out.append(selector_list[start:i])
            start = i + 1
    out.append(selector_list[start:])
    return out


def selector_dead(selector):
    if ':is(' in selector or ':where(' in selector:
        return False
    # Classes inside :not(...) do not have to exist for the rule to match.
    positive = re.sub(r':not\([^()]*\)', '', selector)
    names = re.findall(r'\.(-?[A-Za-z_][\w-]*)', positive)
    return any(not used(n) for n in names)


def blocks(css):
    """Yield (start, end, prelude, body) for top-level blocks."""
    i, n = 0, len(css)
    while i < n:
        if css.startswith('/*', i):
            j = css.find('*/', i + 2)
            i = n if j < 0 else j + 2
            continue
        if css[i].isspace():
            i += 1
            continue
        brace = css.find('{', i)
        semi = css.find(';', i)
        if brace < 0:
            break
        if 0 <= semi < brace:  # @charset/@import style statement
            i = semi + 1
            continue
        depth, j = 1, brace + 1
        while j < n and depth:
            if css.startswith('/*', j):
                k = css.find('*/', j + 2)
                j = n if k < 0 else k + 2
                continue
            if css[j] in '"\'':
                quote, j = css[j], j + 1
                while j < n and css[j] != quote:
                    j += 2 if css[j] == '\\' else 1
            elif css[j] == '{':
                depth += 1
            elif css[j] == '}':
                depth -= 1
            j += 1
        yield i, j, css[i:brace], css[brace + 1:j - 1]
        i = j


def gap(lead):
    """What stays of the text before a removed block: its comments, without the
    whitespace that separated it from the block (the next block brings its own)."""
    return lead.rstrip() if lead.strip() else ''


def prune(css, removed, label=''):
    out, last = [], 0
    for start, end, prelude, body in blocks(css):
        head = prelude.strip()
        # Keep the comment/whitespace that precedes a block attached to it.
        lead = css[last:start]
        if head.startswith('@media') or head.startswith('@supports') or head.startswith('@container'):
            inner = prune(body, removed, label + head + ' ')
            if inner.strip():
                out.append(lead + css[start:start + len(prelude) + 1] + inner + '}')
            else:
                out.append(gap(lead))
            last = end
            continue
        if head.startswith('@'):
            out.append(css[last:end])
            last = end
            continue
        selectors = split_selectors(head)
        if all(selector_dead(s) for s in selectors):
            removed.append(label + ' '.join(head.split()))
            out.append(gap(lead))
            last = end
            continue
        out.append(css[last:end])
        last = end
    out.append(css[last:])
    return ''.join(out)


def main(argv):
    write = '--write' in argv
    files = [a for a in argv if not a.startswith('--')]
    total = 0
    for path in files:
        with open(path, encoding='utf-8', newline='') as f:
            css = f.read()
        removed = []
        pruned = prune(css, removed)
        total += len(removed)
        print(f'{path}: {len(removed)} rules, {len(css) - len(pruned)} bytes')
        for r in removed:
            print('   -', r[:150])
        if write and removed:
            with open(path, 'w', encoding='utf-8', newline='') as f:
                f.write(pruned)
    print('total rules', total, '(written)' if write else '(dry run)')


if __name__ == '__main__':
    main(sys.argv[1:])
