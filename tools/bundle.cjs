/* Release-time concatenation of an entry page's eager scripts and stylesheets.
 *
 * The source tree keeps one file per module and loads each with its own
 * <script defer> or <link rel="stylesheet"> tag, so development needs no build
 * step. A release copy joins them, in document order, into one script and one
 * stylesheet. Order is the only thing either depends on: deferred classic
 * scripts run in document order in one shared global scope, and the cascade
 * follows stylesheet order. bundle() refuses any page whose tags it cannot
 * reproduce exactly instead of guessing.
 *
 * One difference remains by design: an uncaught exception thrown while a file
 * is first evaluated now stops the files after it as well. The page already
 * depends on that order (later modules read globals set by earlier ones), so
 * a load-time failure is treated as a release blocker, not something to skip.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const SCRIPT_TAG = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
const DEFER_SCRIPT = /^<script defer src="(assets\/(?:js|vendor)\/[\w.-]+\.js)(?:\?[\w.=&-]*)?"><\/script>$/;
const STYLE_TAG = /<link\b[^>]*\brel="stylesheet"[^>]*>/gi;
const PLAIN_STYLE = /^<link rel="stylesheet" href="(assets\/css\/[\w.-]+\.css)(?:\?[\w.=&-]*)?">$/;
const LEADING_DIRECTIVE = /^\uFEFF?(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*(['"])use strict\1/;
const HOLE = '\u0000';

const digest = text => crypto.createHash('sha256').update(text).digest('hex');

function collect(html, entry, tag, form, kind) {
 return [...html.matchAll(tag)].map(([markup]) => {
  const match = form.exec(markup);
  if (!match) throw Error(`Cannot bundle ${entry}: unsupported ${kind} tag ${markup.slice(0, 120)}`);
  return match[1];
 });
}

function bundle(root, { entry = 'index.html', script = 'assets/js/app.js', style = 'assets/css/app.css' } = {}) {
 const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/^\uFEFF/, '');
 const html = read(entry);
 const scripts = collect(html, entry, SCRIPT_TAG, DEFER_SCRIPT, 'script');
 const styles = collect(html, entry, STYLE_TAG, PLAIN_STYLE, 'stylesheet');
 if (!scripts.length || !styles.length) throw Error(`Cannot bundle ${entry}: no deferred scripts or stylesheets`);
 if (new Set(scripts).size !== scripts.length || new Set(styles).size !== styles.length) throw Error(`Cannot bundle ${entry}: a resource is listed twice`);

 const js = scripts.map(file => {
  const source = read(file);
  // A directive at the top of one file would change strictness for all of them once joined.
  if (LEADING_DIRECTIVE.test(source)) throw Error(`Cannot bundle ${file}: top-level "use strict" would not survive concatenation`);
  // Joined files share one source-map slot; vendor map comments would point at the wrong file.
  return `/* ${file} */\n${source.replace(/^\/\/# sourceMappingURL=.*$/gm, '')}\n;\n`;
 }).join('');
 try { new vm.Script(js, { filename: script }); }
 catch (error) { throw Error(`Cannot bundle ${entry}: the joined scripts do not parse (${error.message})`); }

 const css = styles.map(file => {
  const source = read(file);
  if (/@(?:import|charset)\b/i.test(source)) throw Error(`Cannot bundle ${file}: @import and @charset must stay first in their own file`);
  // Relative url() values stay valid only if the bundle sits beside its sources.
  if (path.posix.dirname(file) !== path.posix.dirname(style)) throw Error(`Cannot bundle ${file}: it is not in ${path.posix.dirname(style)}`);
  return `/* ${file} */\n${source}\n`;
 }).join('');

 const files = { [script]: js, [style]: css };
 const href = (file, text) => file + '?v=' + digest(text).slice(0, 8);
 // The first tag of each kind becomes the bundle; the rest are removed with their emptied lines.
 let firstScript = true, firstStyle = true;
 const output = html
  .replace(SCRIPT_TAG, () => firstScript ? (firstScript = false, `<script defer src="${href(script, js)}"></script>`) : HOLE)
  .replace(STYLE_TAG, () => firstStyle ? (firstStyle = false, `<link rel="stylesheet" href="${href(style, css)}">`) : HOLE)
  .split('\n').filter(line => !line.includes(HOLE) || line.replaceAll(HOLE, '').trim()).join('\n').replaceAll(HOLE, '');
 return { html: output, files, scripts, styles, sha256: Object.fromEntries(Object.entries(files).map(([file, text]) => [file, digest(text)])) };
}

/* Writes a bundle into a release directory, replacing its copy of the entry page. */
function writeBundle(directory, options = {}) {
 const result = bundle(directory, options);
 for (const [file, text] of Object.entries(result.files)) fs.writeFileSync(path.join(directory, file), text);
 fs.writeFileSync(path.join(directory, options.entry || 'index.html'), result.html);
 return result;
}

module.exports = { bundle, writeBundle };
