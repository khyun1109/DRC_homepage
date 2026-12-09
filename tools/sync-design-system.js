// 디자인 시스템(design-system/project)의 토큰과 컴포넌트를 사이트(site/assets)로 옮깁니다.
// 디자인 시스템을 고친 뒤에 한 번 실행하세요:  node tools/sync-design-system.js
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const ds = path.join(root, 'design-system', 'project');
const out = path.join(root, 'site', 'assets');

const t = JSON.parse(fs.readFileSync(path.join(ds, 'tokens.json'), 'utf8'));
const themes = t.color.themes.map((x) => x.id);
const pick = (tok, th) => (typeof tok.value === 'string' ? tok.value : tok.value[th] ?? tok.value[themes[0]]);
const block = (sel, pairs) => `${sel} {\n${pairs.map(([k, v]) => `  --${k}: ${v};`).join('\n')}\n}\n`;

let css = '/* tokens.json에서 만든 파일입니다. 직접 고치지 말고 tools/sync-design-system.js를 다시 실행하세요. */\n';
const themed = [...t.color.tokens, ...t.shadow.tokens];
css += block(`:root, [data-theme="${themes[0]}"]`, themed.map((k) => [k.name, pick(k, themes[0])]));
for (const th of themes.slice(1)) css += block(`[data-theme="${th}"]`, themed.map((k) => [k.name, pick(k, th)]));
css += block(':root', [
  ...[...t.spacing.tokens, ...t.radius.tokens, ...t.size.tokens].map((k) => [k.name, k.value]),
  ...Object.entries(t.type.families).map(([k, v]) => [`font-${k}`, v]),
]);
for (const g of t.type.groups) {
  for (const s of g.styles) {
    css += `.${s.name} { font-family: var(--font-${s.family || g.family}); font-size: ${s.fontSize}; line-height: ${s.lineHeight}; font-weight: ${s.fontWeight};` +
      (s.fontStyle ? ` font-style: ${s.fontStyle};` : '') + (s.letterSpacing ? ` letter-spacing: ${s.letterSpacing};` : '') + ' }\n';
  }
}

fs.mkdirSync(path.join(out, 'css'), { recursive: true });
fs.mkdirSync(path.join(out, 'js'), { recursive: true });
fs.writeFileSync(path.join(out, 'css', 'tokens.css'), css);
fs.copyFileSync(path.join(ds, 'components', 'bundle.css'), path.join(out, 'css', 'components.css'));
fs.copyFileSync(path.join(ds, 'components', 'bundle.js'), path.join(out, 'js', 'drc.js'));
console.log('tokens.css', css.length, 'bytes · components.css · drc.js →', out);
