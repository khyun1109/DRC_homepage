/*
 * 공유용 미리보기 그림을 다시 찍습니다:  node tools/make-og-image.js
 *
 * tools/og-image.html을 설치된 Chrome(없으면 Edge)으로 화면 없이 열어 1200×630으로 찍고,
 * site/assets/img/og.png에 저장합니다. 글꼴을 받아 와야 하므로 인터넷에 연결되어 있어야 합니다.
 */
var fs = require('fs'), os = require('os'), path = require('path'), url = require('url');
var run = require('child_process').spawnSync;

var root = path.join(__dirname, '..');
var out = path.join(root, 'site', 'assets', 'img', 'og.png');
var W = 1200, H = 630, EXTRA = 200;   // 창 높이에는 여유를 두고, 그림은 위쪽 630만 남깁니다

var browsers = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(function (p) { return p && fs.existsSync(p); });
if (!browsers.length) { console.error('Chrome이나 Edge를 찾지 못했습니다. CHROME_PATH에 실행 파일 경로를 넣어 주세요.'); process.exit(1); }

var profile = fs.mkdtempSync(path.join(os.tmpdir(), 'drc-og-'));
var shot = path.join(profile, 'shot.png');
var r = run(browsers[0], [
  '--headless', '--disable-gpu', '--hide-scrollbars', '--force-prefers-reduced-motion', '--force-device-scale-factor=1',
  '--user-data-dir=' + profile, '--window-size=' + W + ',' + (H + EXTRA), '--virtual-time-budget=8000',
  '--screenshot=' + shot, url.pathToFileURL(path.join(__dirname, 'og-image.html')).href
], { encoding: 'utf8' });
if (!fs.existsSync(shot)) { console.error('찍지 못했습니다.\n' + (r.stderr || r.error || '')); process.exit(1); }

// 찍은 그림에서 위쪽 1200×630만 잘라 냅니다. PNG를 풀고 다시 묶는 데에는 Node에 들어 있는 zlib만 씁니다.
var zlib = require('zlib');
var png = fs.readFileSync(shot), pos = 8, chunks = [], ihdr;
while (pos < png.length) {
  var len = png.readUInt32BE(pos), type = png.toString('latin1', pos + 4, pos + 8), data = png.slice(pos + 8, pos + 8 + len);
  if (type === 'IHDR') ihdr = data; else if (type === 'IDAT') chunks.push(data);
  pos += 12 + len;
}
var w = ihdr.readUInt32BE(0), h = ihdr.readUInt32BE(4), depth = ihdr[8], colour = ihdr[9];
var bpp = { 2: 3, 6: 4 }[colour];
if (depth !== 8 || !bpp || ihdr[12] || w < W || h < H) { console.error('예상하지 못한 그림 형식입니다: ' + w + '×' + h + ', 색 형식 ' + colour); process.exit(1); }

// 줄마다 걸린 필터를 풀어 순수한 픽셀로 되돌립니다
var raw = zlib.inflateSync(Buffer.concat(chunks)), stride = w * bpp, px = Buffer.alloc(stride * H);
var prev = Buffer.alloc(stride);
for (var y = 0; y < H; y++) {
  var f = raw[y * (stride + 1)], line = raw.slice(y * (stride + 1) + 1, (y + 1) * (stride + 1)), cur = px.slice(y * stride, (y + 1) * stride);
  for (var i = 0; i < stride; i++) {
    var a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0, v = line[i];
    if (f === 1) v += a;
    else if (f === 2) v += b;
    else if (f === 3) v += (a + b) >> 1;
    else if (f === 4) { var p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
    cur[i] = v & 255;
  }
  prev = cur;
}

// 불투명한 RGB로 다시 묶습니다. 줄마다 윗줄과의 차이만 적어(Up 필터) 하늘과 물의 그라데이션이 잘 눌리게 합니다.
var rows = Buffer.alloc((W * 3 + 1) * H);
for (y = 0; y < H; y++) {
  var at = y * (W * 3 + 1);
  rows[at] = 2;
  for (var x = 0; x < W; x++) {
    for (var ch = 0; ch < 3; ch++) rows[at + 1 + x * 3 + ch] = (px[y * stride + x * bpp + ch] - (y ? px[(y - 1) * stride + x * bpp + ch] : 0)) & 255;
  }
}
var table = [];
for (var n = 0; n < 256; n++) { var k = n; for (var j = 0; j < 8; j++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; table[n] = k >>> 0; }
function crc(buf) { var c2 = 0xffffffff; for (var q = 0; q < buf.length; q++) c2 = table[(c2 ^ buf[q]) & 255] ^ (c2 >>> 8); return (c2 ^ 0xffffffff) >>> 0; }
function chunk(type2, data2) {
  var head = Buffer.alloc(8), tail = Buffer.alloc(4);
  head.writeUInt32BE(data2.length, 0); head.write(type2, 4, 'latin1');
  tail.writeUInt32BE(crc(Buffer.concat([head.slice(4), data2])), 0);
  return Buffer.concat([head, data2, tail]);
}
var head2 = Buffer.alloc(13);
head2.writeUInt32BE(W, 0); head2.writeUInt32BE(H, 4); head2[8] = 8; head2[9] = 2;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([png.slice(0, 8), chunk('IHDR', head2), chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
try { fs.rmdirSync(profile, { recursive: true }); } catch (e) { /* 임시 폴더는 남아도 괜찮습니다 */ }
console.log('저장했습니다: ' + path.relative(root, out) + ' (' + W + '×' + H + ', ' + Math.round(fs.statSync(out).size / 1024) + 'KB)');
