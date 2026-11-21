/**
 * Codemod lượt 2: emoji nằm trong DỮ LIỆU rồi được render trong <Text> (vd. icon: '🩺', label: '🧪 Xét nghiệm',
 * hoặc template `👤 ${name}`).
 *
 *  - <Text style={s}>{opt.icon}</Text>   → <AppIcon name={opt.icon} style={s} standalone />
 *  - <Text>{f.label}</Text>              → <Text>{withIcons(f.label)}</Text>
 *  - <Text>{`👤 ${name}`}</Text>         → <Text>{withIcons(`👤 ${name}`)}</Text>
 *
 * withIcons() trả nguyên giá trị nếu không có emoji, nên bọc an toàn cả khi giá trị là số.
 * Chạy: node scripts/emoji-data-to-icons.js [--dry]
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const DRY = process.argv.includes('--dry');
const SRC = path.join(__dirname, '..', 'src');
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{23F0}-\u{23FF}]/u;
// Tên thuộc tính/biến thường chứa emoji trong dữ liệu
const ICON_NAME_RE = /(^|\.)(icon|emoji|symbol|iconStr|typeIcon|statusIcon)$/i;
const LABEL_NAME_RE = /(^|\.)(label|title|name|text|urgencyTitle|shortLabel|displayLabel|badge|tag)$/i;

const walk = (dir, out = []) => {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.tsx') && !p.endsWith('AppIcon.tsx')) out.push(p);
  }
  return out;
};

const isTextEl = (el) => ts.isJsxElement(el) && el.openingElement.tagName.getText() === 'Text';
const exprName = (e) => (ts.isIdentifier(e) || ts.isPropertyAccessExpression(e) ? e.getText() : null);

let files = 0;
let edits = 0;
for (const file of walk(SRC)) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  // Chỉ xử lý file có dữ liệu emoji (trong chuỗi/template) để tránh bọc thừa
  if (!EMOJI_RE.test(src)) continue;
  const list = [];
  let needWithIcons = false;

  const visit = (node) => {
    if (isTextEl(node)) {
      const meaningful = node.children.filter((c) => !(ts.isJsxText(c) && c.containsOnlyTriviaWhiteSpaces));
      // Text chỉ chứa {x.icon} → AppIcon độc lập
      if (meaningful.length === 1 && ts.isJsxExpression(meaningful[0]) && meaningful[0].expression) {
        const e = meaningful[0].expression;
        const n = exprName(e);
        if (n && ICON_NAME_RE.test(n)) {
          const styleAttr = node.openingElement.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === 'style');
          list.push({ start: node.getStart(), end: node.getEnd(), text: `<AppIcon name={${n}}${styleAttr ? ' ' + styleAttr.getText() : ''} standalone />` });
          return;
        }
      }
      for (const c of node.children) {
        if (!ts.isJsxExpression(c) || !c.expression) continue;
        const e = c.expression;
        const n = exprName(e);
        const isTemplateWithEmoji = (ts.isTemplateExpression(e) || ts.isNoSubstitutionTemplateLiteral(e)) && EMOJI_RE.test(e.getText());
        const isCondWithEmoji = ts.isConditionalExpression(e) && EMOJI_RE.test(e.getText()) && !/<[A-Z]/.test(e.getText());
        if ((n && (ICON_NAME_RE.test(n) || LABEL_NAME_RE.test(n))) || isTemplateWithEmoji || isCondWithEmoji) {
          if (/^withIcons\(/.test(e.getText())) continue;
          list.push({ start: e.getStart(), end: e.getEnd(), text: `withIcons(${e.getText()})` });
          needWithIcons = true;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!list.length) continue;

  let out = src;
  for (const e of list.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);

  const rel = path.relative(path.dirname(file), path.join(SRC, 'components', 'common', 'AppIcon')).replace(/\\/g, '/');
  const from = rel.startsWith('.') ? rel : './' + rel;
  const importRe = new RegExp(`import \\{([^}]*)\\} from '${from.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}';`);
  const want = ['AppIcon', ...(needWithIcons ? ['withIcons'] : [])];
  const m = out.match(importRe);
  if (m) {
    const names = new Set(m[1].split(',').map((x) => x.trim()).filter(Boolean));
    want.forEach((w) => names.add(w));
    out = out.replace(importRe, `import { ${[...names].join(', ')} } from '${from}';`);
  } else {
    const imports = [...out.matchAll(/^import [\s\S]*?from ['"][^'"]+['"];\s*$/gm)];
    const at = imports.length ? imports[imports.length - 1].index + imports[imports.length - 1][0].length + 1 : 0;
    out = out.slice(0, at) + `import { ${want.join(', ')} } from '${from}';\n` + out.slice(at);
  }
  files++;
  edits += list.length;
  console.log(`${String(list.length).padStart(3)}  ${path.relative(SRC, file)}`);
  if (!DRY) fs.writeFileSync(file, out, 'utf8');
}
console.log(`\n${DRY ? '[dry] ' : ''}${edits} chỗ thay trong ${files} file`);
