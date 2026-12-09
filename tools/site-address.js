/*
 * 사이트 주소를 페이지에 적어 넣고, 검색에 잡히게 할지를 정합니다.
 *
 *   node tools/site-address.js https://이름.vercel.app             주소만 적습니다. 검색 차단은 그대로 둡니다.
 *   node tools/site-address.js https://drc.example --public       공개합니다. 검색 차단을 풀고 robots.txt와 sitemap.xml을 만듭니다.
 *   node tools/site-address.js https://drc.example --private      다시 막습니다. robots.txt와 sitemap.xml을 지웁니다.
 *
 * 왜 주소가 필요한가: 카카오톡과 SNS는 미리보기 그림(og:image)의 주소가 https://로 시작해야 그림을 띄웁니다.
 * 처음 배포해서 주소가 정해지면 한 번, 도메인을 바꾸면 다시 한 번 돌리고, 바뀐 파일을 올리면 됩니다.
 * 고치는 곳은 site/ 안의 페이지 머리(<head>)에 있는 주소와 robots 줄뿐입니다. 404.html은 건드리지 않습니다.
 */
var fs = require('fs'), path = require('path');

var site = path.join(__dirname, '..', 'site');
var args = process.argv.slice(2);
var address = args.filter(function (a) { return a.indexOf('--') !== 0; })[0];
var open = args.indexOf('--public') >= 0, shut = args.indexOf('--private') >= 0;

var base;
try {
  var u = new URL(address);
  if (!/^https?:$/.test(u.protocol)) throw new Error();
  base = u.origin + u.pathname.replace(/\/+$/, '');
} catch (e) {
  console.error('주소를 https://부터 적어 주세요.  예: node tools/site-address.js https://drc.vercel.app');
  process.exit(1);
}
if (open && shut) { console.error('--public과 --private는 함께 쓸 수 없습니다.'); process.exit(1); }

var ROBOTS = '<meta name="robots" content="noindex"><!-- 공개 전이라 검색에 잡히지 않게 막아 둡니다. 푸는 법은 tools/site-address.js에 있습니다. -->';
var pages = fs.readdirSync(site).filter(function (f) { return /\.html$/.test(f) && f !== '404.html'; });
pages.sort(function (a, b) { return (a === 'index.html' ? -1 : b === 'index.html' ? 1 : 0) || a.localeCompare(b); });

// 있으면 그 줄을 바꾸고, 없으면 anchor 줄 앞에 넣습니다
function put(s, re, line, anchor, nl, file) {
  if (re.test(s)) return s.replace(re, function () { return line; });
  if (!anchor.test(s)) { console.error(file + ': ' + anchor + ' 줄을 찾지 못했습니다.'); process.exit(1); }
  return s.replace(anchor, function (m) { return line + nl + m; });
}

var blocked = 0;
pages.forEach(function (file) {
  var p = path.join(site, file), s = fs.readFileSync(p, 'utf8'), nl = s.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
  var here = base + '/' + (file === 'index.html' ? '' : file);
  var image = /<meta property="og:image" content="[^"]*">/;
  if (!image.test(s)) { console.error(file + ': og:image 줄이 없습니다.'); process.exit(1); }

  s = s.replace(image, function () { return '<meta property="og:image" content="' + base + '/assets/img/og.png">'; });
  s = put(s, /<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="' + here + '">', image, nl, file);
  s = put(s, /<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + here + '">', /<meta property="og:type"/, nl, file);

  var robots = /<meta name="robots" content="noindex">[^\r\n]*\r?\n/;
  if (open) s = s.replace(robots, '');
  if (shut && !robots.test(s)) s = s.replace(/<meta property="og:type"/, function (m) { return ROBOTS + nl + m; });
  if (robots.test(s)) blocked++;
  fs.writeFileSync(p, s);
});

var robotsTxt = path.join(site, 'robots.txt'), sitemap = path.join(site, 'sitemap.xml');
if (open) {
  fs.writeFileSync(robotsTxt, 'User-agent: *\nAllow: /\n\nSitemap: ' + base + '/sitemap.xml\n');
  fs.writeFileSync(sitemap, '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map(function (f) { return '  <url><loc>' + base + '/' + (f === 'index.html' ? '' : f) + '</loc></url>\n'; }).join('') + '</urlset>\n');
}
if (shut) [robotsTxt, sitemap].forEach(function (f) { if (fs.existsSync(f)) fs.unlinkSync(f); });

console.log('주소: ' + base + '  (' + pages.length + '쪽에 적었습니다)');
console.log(blocked === pages.length ? '검색: 막혀 있습니다. 공개하려면 같은 명령 끝에 --public을 붙입니다.'
  : blocked === 0 ? '검색: 열려 있습니다.' + (open ? ' robots.txt와 sitemap.xml을 만들었습니다.' : '')
  : '검색: ' + blocked + '쪽만 막혀 있습니다. --public이나 --private로 맞춰 주세요.');
console.log('바뀐 파일을 올려야(배포해야) 적용됩니다.');
