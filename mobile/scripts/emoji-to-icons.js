/**
 * Codemod: thay emoji dùng làm icon trong giao diện (JSX) bằng <AppIcon name="..." /> (Material Design Icons).
 *
 *  - <Text style={s}>💊</Text>            → <AppIcon name="pill" style={s} standalone />
 *  - <Text>📷 Chụp ảnh</Text>              → <Text><AppIcon name="camera-outline" /> Chụp ảnh</Text>
 *  - {ok ? '✅' : '⚠️'} (con của JSX)      → {ok ? <AppIcon name="check-circle-outline" /> : <AppIcon name="alert-outline" />}
 *  - {ok ? '💊 Thuốc' : …} (con của JSX)   → {ok ? <><AppIcon name="pill" />{' Thuốc'}</> : …}
 *
 * KHÔNG đụng tới: chuỗi trong props (placeholder, title…), toast/thông báo/tin nhắn, template string, file .ts.
 * Chạy: node scripts/emoji-to-icons.js [--dry]
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const DRY = process.argv.includes('--dry');
const SRC = path.join(__dirname, '..', 'src');

const MAP = {
  '✕': 'close', '✖': 'close', '❌': 'close-circle-outline', '✓': 'check', '✔': 'check', '✅': 'check-circle-outline',
  '⚠': 'alert-outline', '🚨': 'alarm-light-outline', '🛑': 'hand-back-right-outline', '❗': 'exclamation-thick', '❓': 'help-circle-outline',
  'ℹ': 'information-outline', '💡': 'lightbulb-on-outline', '✨': 'star-four-points-outline', '⭐': 'star-outline', '🎉': 'party-popper',
  '💊': 'pill', '💉': 'needle', '🩺': 'stethoscope', '🏥': 'hospital-building', '🧪': 'test-tube', '🩸': 'water-outline',
  '🩻': 'radiology-box-outline', '🫁': 'lungs', '🫀': 'heart-pulse', '💓': 'heart-pulse', '❤': 'heart-outline', '🌡': 'thermometer',
  '⚖': 'scale-bathroom', '📏': 'ruler', '🦴': 'bone', '🧠': 'brain', '💧': 'water-outline', '🫧': 'water-opacity', '🛌': 'bed-outline',
  '📅': 'calendar-month-outline', '📆': 'calendar-month-outline', '🗓': 'calendar-outline', '⏰': 'alarm', '⏱': 'timer-outline',
  '⏳': 'timer-sand', '🕒': 'clock-outline', '🔔': 'bell-outline', '🔕': 'bell-off-outline',
  '📷': 'camera-outline', '📸': 'camera-outline', '🖼': 'image-outline', '🎙': 'microphone-outline', '🗣': 'account-voice',
  '🔊': 'volume-high', '🔇': 'volume-off', '📋': 'clipboard-text-outline', '📄': 'file-document-outline', '📁': 'folder-outline',
  '📝': 'note-edit-outline', '✏': 'pencil-outline', '✍': 'pencil-outline', '📖': 'book-open-page-variant-outline', '📚': 'bookshelf',
  '📌': 'pin-outline', '📎': 'paperclip', '📍': 'map-marker-outline', '🗺': 'map-outline', '🏷': 'tag-outline',
  '🗑': 'trash-can-outline', '🔍': 'magnify', '🔄': 'refresh', '📤': 'export-variant', '💾': 'content-save-outline', '➕': 'plus',
  '🔐': 'lock-outline', '🔑': 'key-outline', '👁': 'eye-outline', '👀': 'eye-outline', '🔦': 'flashlight', '⚡': 'lightning-bolt-outline',
  '🔥': 'fire', '🚀': 'rocket-launch-outline', '🎯': 'bullseye-arrow', '🏁': 'flag-checkered', '🏆': 'trophy-outline', '👑': 'crown-outline',
  '🛡': 'shield-check-outline', '💳': 'credit-card-outline', '🪪': 'card-account-details-outline', '💵': 'cash', '💰': 'cash-multiple',
  '🛒': 'cart-outline', '📊': 'chart-bar', '📈': 'trending-up', '📉': 'trending-down',
  '🤖': 'robot-outline', '💬': 'message-text-outline', '📞': 'phone-outline', '📱': 'cellphone', '📲': 'cellphone-arrow-down',
  '📡': 'access-point', '📩': 'email-outline', '📭': 'email-open-outline',
  '👤': 'account-outline', '👥': 'account-group-outline', '👨': 'face-man-outline', '👩': 'face-woman-outline', '👦': 'human-male-boy',
  '👧': 'human-female-girl', '👶': 'baby-face-outline', '👵': 'human-cane', '👋': 'hand-wave-outline', '✋': 'hand-back-right-outline',
  '🤝': 'handshake-outline', '♂': 'gender-male', '♀': 'gender-female', '⚧': 'gender-male-female', '🎂': 'cake-variant-outline',
  '🏠': 'home-outline', '🚪': 'door-open', '🏭': 'factory', '☀': 'white-balance-sunny', '🌅': 'weather-sunset-up',
  '🌆': 'weather-sunset-down', '🌙': 'weather-night', '🌤': 'weather-partly-cloudy', '🍵': 'tea-outline', '🥄': 'silverware-spoon',
  '🔢': 'numeric', '⏸': 'pause', '⏹': 'stop',
  '🔴': 'circle', '🟠': 'circle', '🟡': 'circle', '🟢': 'circle', '🟣': 'circle', '⚪': 'circle-outline',
};
// Màu riêng cho các icon mang nghĩa trạng thái
const COLOR = {
  '🔴': '#DC2626', '🟠': '#F97316', '🟡': '#EAB308', '🟢': '#16A34A', '🟣': '#8B5CF6',
  '⚠': '#D97706', '🚨': '#DC2626', '❌': '#DC2626', '✅': '#16A34A', '❤': '#E11D48', '🛑': '#DC2626',
};

const EMOJI_RE = new RegExp(`(${Object.keys(MAP).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\uFE0F?`, 'gu');
const ONLY_EMOJI_RE = new RegExp(`^\\s*(${Object.keys(MAP).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\uFE0F?\\s*$`, 'u');

const iconJsx = (emoji, extra = '') => {
  const name = MAP[emoji];
  const color = COLOR[emoji] ? ` color="${COLOR[emoji]}"` : '';
  return `<AppIcon name="${name}"${color}${extra} />`;
};

/** Chuỗi có emoji → các mảnh JSX: emoji thành <AppIcon/>, chữ giữ nguyên */
const textToJsxPieces = (text, asExpr) => {
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(EMOJI_RE)) {
    if (m.index > last) parts.push({ t: 'text', v: text.slice(last, m.index) });
    parts.push({ t: 'icon', v: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ t: 'text', v: text.slice(last) });
  return parts
    .map((p) => (p.t === 'icon' ? iconJsx(p.v) : asExpr ? `{${JSON.stringify(p.v)}}` : p.v))
    .join('');
};

const walk = (dir, out = []) => {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.tsx') && !p.endsWith('AppIcon.tsx')) out.push(p);
  }
  return out;
};

const isJsxChildContext = (node) => {
  // Chuỗi nằm trong {…} là con trực tiếp của một phần tử JSX (không phải giá trị prop)
  let n = node.parent;
  while (n) {
    if (ts.isJsxAttribute(n) || ts.isCallExpression(n) || ts.isPropertyAssignment(n) || ts.isVariableDeclaration(n) ||
        ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken || ts.isTemplateSpan(n) ||
        ts.isArrowFunction(n) || ts.isReturnStatement(n) || ts.isArrayLiteralExpression(n) || ts.isElementAccessExpression(n)) return false;
    if (ts.isJsxExpression(n)) return ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent);
    if (!(ts.isConditionalExpression(n) || ts.isParenthesizedExpression(n) ||
          ts.isBinaryExpression(n) && (n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
                                       n.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
                                       n.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken))) return false;
    n = n.parent;
  }
  return false;
};

const tagName = (el) => (ts.isJsxElement(el) ? el.openingElement.tagName.getText() : null);

let totalFiles = 0;
let totalEdits = 0;
for (const file of walk(SRC)) {
  const src = fs.readFileSync(file, 'utf8');
  if (!EMOJI_RE.test(src)) continue;
  EMOJI_RE.lastIndex = 0;
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = [];

  const visit = (node) => {
    // 1) <Text …>EMOJI</Text> chỉ chứa đúng một emoji → <AppIcon … standalone />
    if (ts.isJsxElement(node) && tagName(node) === 'Text' && node.children.length >= 1) {
      const meaningful = node.children.filter((c) => !(ts.isJsxText(c) && c.containsOnlyTriviaWhiteSpaces));
      if (meaningful.length === 1 && ts.isJsxText(meaningful[0]) && ONLY_EMOJI_RE.test(meaningful[0].text)) {
        const emoji = meaningful[0].text.match(ONLY_EMOJI_RE)[1];
        // Chỉ giữ prop style (AppIcon lấy cỡ chữ & màu từ style)
        const styleAttr = node.openingElement.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === 'style');
        const attrs = styleAttr ? styleAttr.getText() : '';
        const color = COLOR[emoji] ? ` color="${COLOR[emoji]}"` : '';
        edits.push({ start: node.getStart(), end: node.getEnd(), text: `<AppIcon name="${MAP[emoji]}"${color}${attrs ? ' ' + attrs : ''} standalone />` });
        return;
      }
    }
    // 2) Chữ JSX có emoji → icon nằm trong dòng chữ
    if (ts.isJsxText(node) && EMOJI_RE.test(node.text)) {
      EMOJI_RE.lastIndex = 0;
      edits.push({ start: node.getStart(), end: node.getEnd(), text: textToJsxPieces(node.getText(), false) });
      return;
    }
    EMOJI_RE.lastIndex = 0;
    // 3) Chuỗi trong {…} là con JSX
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && EMOJI_RE.test(node.text) && isJsxChildContext(node)) {
      EMOJI_RE.lastIndex = 0;
      const only = node.text.match(ONLY_EMOJI_RE);
      const replacement = only ? iconJsx(only[1]) : `<>${textToJsxPieces(node.text, true)}</>`;
      edits.push({ start: node.getStart(), end: node.getEnd(), text: replacement });
      return;
    }
    EMOJI_RE.lastIndex = 0;
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!edits.length) continue;

  let out = src;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);

  if (!/import \{ AppIcon \}/.test(out)) {
    const rel = path.relative(path.dirname(file), path.join(SRC, 'components', 'common', 'AppIcon')).replace(/\\/g, '/');
    const importLine = `import { AppIcon } from '${rel.startsWith('.') ? rel : './' + rel}';\n`;
    const imports = [...out.matchAll(/^import [\s\S]*?from ['"][^'"]+['"];\s*$/gm)];
    const at = imports.length ? imports[imports.length - 1].index + imports[imports.length - 1][0].length + 1 : 0;
    out = out.slice(0, at) + importLine + out.slice(at);
  }
  totalFiles++;
  totalEdits += edits.length;
  console.log(`${edits.length.toString().padStart(3)}  ${path.relative(SRC, file)}`);
  if (!DRY) fs.writeFileSync(file, out, 'utf8');
}
console.log(`\n${DRY ? '[dry] ' : ''}${totalEdits} chỗ thay trong ${totalFiles} file`);
