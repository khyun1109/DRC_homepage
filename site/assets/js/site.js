/*
 * DRC 홈페이지 — 페이지를 그리는 스크립트.
 * 내용은 data.js(window.DRC_DATA), 움직이는 부품은 drc.js(window.DRC)에서 옵니다.
 * 이 파일은 데이터를 화면의 마크업으로 바꾸고, 각 페이지(<body data-page="…">)를 시작합니다.
 */
(function () {
  'use strict';

  var D = window.DRC_DATA, DRC = window.DRC;
  var page = document.body.dataset.page;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var members = {}, regattas = {};
  D.members.forEach(function (m) { members[m.id] = m; });
  // 크루 시트의 예시 명단에만 나오는 인물: 시트는 그릴 수 있지만 멤버 카드는 없습니다
  (D.sheetSample || []).forEach(function (m) { if (!members[m.id]) { m.sheetOnly = true; members[m.id] = m; } });
  D.regattas.forEach(function (r) { regattas[r.id] = r; });

  var SEAT_KO = { C: '콕스', S: '스트로크', B: '바우' };
  function seatName(s) { return SEAT_KO[s] || s + '번'; }
  function cohortOf(m) { return m.cohort + '학번'; }
  function medal(kind, rank) { return '<span class="drc-medal drc-medal--' + esc(kind || 'none') + ' data-md">' + esc(rank) + '</span>'; }
  function resultHTML(r) {
    return '<span class="drc-result">' + medal(r.medal, r.rank) + '<span class="text-body-sm"><span class="drc-result__event">' +
      esc(r.event) + '</span> · ' + esc(r.label) + '</span></span>';
  }
  function hasCrew(r) { return !!(r && r.boats && r.boats.length); }

  /* ================================================================== 공통: 머리말, 떠오르기, 예시 표시 */
  function initHeader() {
    var header = $('.site-header'), nav = $('.site-nav'), menu = $('.site-menu');
    if (menu && nav) {
      menu.addEventListener('click', function () {
        var open = menu.getAttribute('aria-expanded') !== 'true';
        menu.setAttribute('aria-expanded', open ? 'true' : 'false');
        menu.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
        nav.classList.toggle('is-open', open);
        header.classList.toggle('is-menu', open);
      });
      nav.addEventListener('click', function (e) {
        if (e.target.closest('a')) { menu.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open'); header.classList.remove('is-menu'); }
      });
    }
    // 메인: 맨 위에서는 히어로 위에 투명하게 얹히고, 내려가면 흰 머리말이 됩니다.
    if (header && header.hasAttribute('data-over-hero')) {
      var sync = function () {
        var top = window.pageYOffset < 24;
        header.classList.toggle('is-clear', top);
        header.dataset.theme = top ? 'night' : 'day';
      };
      window.addEventListener('scroll', sync, { passive: true });
      sync();
    }
  }

  function initReveal() {
    var els = $$('[data-reveal]');
    if (!('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
    // 안전장치: 화면이 가려진 채 열려도 내용이 숨은 채로 남지 않게 합니다.
    setTimeout(function () { els.forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in'); }); }, 1200);
  }

  function initSampleFlags() {
    $$('[data-sample]').forEach(function (el) { el.hidden = !(D.sample && D.sample[el.dataset.sample]); });
  }

  /* ================================================================== 스트로크: 노를 젓는 한 사람의 움직임 */
  // 옆에서 본 좌표를 씁니다. 길이 1 = 2cm, 수면이 y=100, 배는 오른쪽(+x)으로 가고 사람은 선미(왼쪽)를 봅니다. 자리마다 발판이 x=0.
  // 옆모습(히어로)과 위에서 본 모습(DRC history)이 같은 움직임을 나눠 씁니다.
  var Row = (function () {
    var RAD = Math.PI / 180;
    var DRIVE = 0.36, CATCH = 55, FINISH = 30;      // 드라이브가 차지하는 몫, 노의 각도(직각에서 캐치는 선수 쪽, 피니시는 선미 쪽)
    var INBOARD = 57, OUTBOARD = 130;               // 노걸이에서 손잡이 끝까지, 블레이드 끝까지
    var PIN = { x: 24, y: 79.5, z: 42 }, ANKLE = { x: 2, y: 92 }, SEAT = 88, HIP_MIN = 17, HIP_MAX = 44.6;
    var REACH = 28.4, DRAWN = 13;                   // 어깨에서 손까지: 팔을 편 길이, 당긴 길이
    var WET = -3.5, DRY = 11;                       // 블레이드 쪽 자루의 높이(수면에서): 물속, 물 위

    function lerp(a, b, t) { return a + (b - a) * t; }
    function smooth(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
    function n2(v) { return Math.round(v * 100) / 100; }
    // 길이 a, b인 두 마디가 p에서 q까지 닿을 때 꺾이는 점 (무릎, 팔꿈치)
    function joint(p, q, a, b, side) {
      var dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 0.001, dd = Math.min(d, a + b - 0.01);
      var k = (a * a - b * b + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, a * a - k * k)), ux = dx / d, uy = dy / d;
      return { x: p.x + ux * k - uy * h * side, y: p.y + uy * k + ux * h * side };
    }

    // 위상 t(0–1)의 노와 몸. a: 노의 각도(+가 선수 쪽), tip: 블레이드 쪽 자루의 높이, sq: 블레이드가 선 정도(1이면 물을 잡는 방향)
    // 드라이브는 다리 → 몸 → 팔, 리커버리는 팔 → 몸 → 슬라이드. 블레이드는 물에서 나와 눕고, 캐치 전에 미리 섭니다.
    function stroke(t) {
      var p, a, theta, reach, tip, sq, drive = t < DRIVE;
      if (drive) {
        p = t / DRIVE;
        a = lerp(CATCH, -FINISH, smooth(p));
        theta = lerp(-28, 22, smooth((p - 0.3) / 0.6));
        reach = lerp(REACH, DRAWN, smooth((p - 0.5) / 0.5));
        tip = WET; sq = 1;
      } else {
        p = (t - DRIVE) / (1 - DRIVE);
        a = lerp(-FINISH, CATCH, smooth(p));
        theta = lerp(22, -28, smooth((p - 0.1) / 0.45));
        reach = lerp(DRAWN, REACH, smooth(p / 0.3));
        tip = WET + (DRY - WET) * (smooth(p / 0.08) - smooth((p - 0.94) / 0.06));
        sq = 1 - smooth((p - 0.03) / 0.09) + smooth((p - 0.68) / 0.22);
      }
      return { a: a, theta: theta, reach: reach, tip: tip, sq: sq, drive: drive, p: p };
    }
    // 쉬는 자세: 노를 직각으로 뻗어 블레이드를 눕히고 앉아 있습니다.
    var EASY = { a: 0, theta: 4, reach: 27, tip: 6, sq: 0, drive: false, p: 0.5 };

    // 옆에서 본 관절. m: 체격, ox: 발판의 x, lift: 손의 y에 더할 값(카메라 높이 보정)
    function sidePose(s, m, ox, lift) {
      var T = 27 * m, sin = Math.sin(s.a * RAD), rise = ((100 - s.tip) - PIN.y) * INBOARD / OUTBOARD;
      var hand = { x: PIN.x - INBOARD * sin, y: PIN.y - rise + (lift || 0) };
      var th = s.theta * RAD, sy = SEAT - T * Math.cos(th), dy = sy - hand.y, r = s.reach * m;
      var sx = hand.x + Math.sqrt(Math.max(0, r * r - dy * dy)), hx = sx - T * Math.sin(th);
      hx = hx > HIP_MAX ? HIP_MAX : hx < HIP_MIN ? HIP_MIN : hx;
      sx = hx + T * Math.sin(th);
      var hip = { x: hx, y: SEAT }, sh = { x: sx, y: sy }, nod = (s.theta * 0.45 - 6) * RAD;
      var hand2 = { x: hand.x + 6 * sin, y: hand.y + rise * 6 / INBOARD }, sh2 = { x: sx + 1.6, y: sy + 0.9 };
      var q = {
        hip: hip, knee: joint(hip, ANKLE, 23 * m, 23 * m, 1), ankle: { x: ANKLE.x, y: ANKLE.y },
        shoulder: sh, elbow: joint(sh, hand, 15 * m, 14 * m, -1), hand: hand,
        shoulder2: sh2, elbow2: joint(sh2, hand2, 15 * m, 14 * m, -1), hand2: hand2,
        head: { x: sx + 9.6 * Math.sin(nod), y: sy - 9.6 * Math.cos(nod) }
      };
      if (ox) for (var k in q) q[k].x += ox;
      q.nod = nod;
      return q;
    }

    // 도형. 모두 같은 방향으로 감아서, 한 path에 이어 붙여도 겹친 곳이 비지 않습니다.
    // 굵기가 다른 두 끝을 잇는 둥근 마디 (팔, 다리, 몸통)
    function cap(a, b, ra, rb) {
      var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 0.001, nx = -dy / d, ny = dx / d;
      return 'M' + n2(a.x + nx * ra) + ' ' + n2(a.y + ny * ra) + 'L' + n2(b.x + nx * rb) + ' ' + n2(b.y + ny * rb) +
        'A' + rb + ' ' + rb + ' 0 0 0 ' + n2(b.x - nx * rb) + ' ' + n2(b.y - ny * rb) +
        'L' + n2(a.x - nx * ra) + ' ' + n2(a.y - ny * ra) + 'A' + ra + ' ' + ra + ' 0 0 0 ' + n2(a.x + nx * ra) + ' ' + n2(a.y + ny * ra) + 'Z';
    }
    function ellipse(c, rx, ry, deg) {
      var r = deg * RAD, ax = Math.cos(r) * rx, ay = Math.sin(r) * rx, arc = 'A' + rx + ' ' + ry + ' ' + n2(deg) + ' 1 0 ';
      return 'M' + n2(c.x + ax) + ' ' + n2(c.y + ay) + arc + n2(c.x - ax) + ' ' + n2(c.y - ay) + arc + n2(c.x + ax) + ' ' + n2(c.y + ay) + 'Z';
    }
    function disc(c, r) { return ellipse(c, r, r, 0); }
    function poly(pts) {
      var area = 0, i, j, d = '';
      for (i = 0; i < pts.length; i++) { j = (i + 1) % pts.length; area += pts[i].x * pts[j].y - pts[j].x * pts[i].y; }
      if (area > 0) pts = pts.slice().reverse();
      for (i = 0; i < pts.length; i++) d += (i ? 'L' : 'M') + n2(pts[i].x) + ' ' + n2(pts[i].y);
      return d + 'Z';
    }

    return { RAD: RAD, DRIVE: DRIVE, CATCH: CATCH, FINISH: FINISH, INBOARD: INBOARD, OUTBOARD: OUTBOARD, PIN: PIN, ANKLE: ANKLE, EASY: EASY,
      lerp: lerp, smooth: smooth, n2: n2, joint: joint, stroke: stroke, sidePose: sidePose, cap: cap, ellipse: ellipse, disc: disc, poly: poly };
  })();

  /* ================================================================== 그림: 위에서 본 크루 (메인의 두 척의 배, DRC history의 코스) */
  // 길이 1 = 4.4cm, 배는 오른쪽으로 갑니다. n: 노 젓는 사람 수, o.wide: 폭이 넓은 너클 보트.
  // 돌려주는 함수에 위상(0–1)을 주면 그 순간을, null을 주면 쉬는 모습을 그립니다.
  function crewAbove(svg, n, o) {
    o = o || {};
    var R = Row, cap = R.cap, disc = R.disc, n2 = R.n2, lerp = R.lerp, RAD = R.RAD, PIN = R.PIN;
    var M = 2 / 4.4, STEP = 34, X1 = 98, cy = 100, half = o.wide ? 10.2 : 6.9, pinY = 19.5, BL = 12.5;
    var IN = R.INBOARD * M, OUT = R.OUTBOARD * M, UP = 15 * M, FO = 14 * M;
    var last = X1 + (n - 1) * STEP, L = 18, RT = last + (o.wide ? 66 : 88), cs = 58, ce = last + 22, ch = half - 1.7, i;
    function shell(l, r, h, a, b) {
      return 'M' + l + ' ' + cy + 'Q' + (l + a * 0.3) + ' ' + (cy - h) + ' ' + (l + a) + ' ' + (cy - h) + 'H' + (r - b) + 'Q' + (r - b * 0.3) + ' ' + (cy - h) + ' ' + r + ' ' + cy +
        'Q' + (r - b * 0.3) + ' ' + (cy + h) + ' ' + (r - b) + ' ' + (cy + h) + 'H' + (l + a) + 'Q' + (l + a * 0.3) + ' ' + (cy + h) + ' ' + l + ' ' + cy + 'Z';
    }
    var hull = o.wide ? shell(L, RT, half, 40, 52) : shell(L, RT, half, 46, 70);
    var html = '<path class="ab-shadow" d="' + hull + '" transform="translate(3 5)"/><path class="ab-hull" d="' + hull + '"/>' +
      '<path class="ab-cockpit" d="' + shell(cs, ce, ch, 9, 10) + '"/>' +
      '<path class="ab-deck" d="M' + (L + 8) + ' ' + cy + 'H' + (cs - 5) + 'M' + (ce + 5) + ' ' + cy + 'H' + (RT - 8) + '"/><circle class="ab-ball" cx="' + (RT + 0.6) + '" cy="' + cy + '" r="1.5"/>';
    for (i = 0; i < n; i++) {
      var x = X1 + i * STEP, dir = i % 2 === 0 ? -1 : 1, gy = cy + dir * (half - 0.5);
      html += '<path class="ab-rig" d="M' + (x - 8) + ' ' + gy + 'L' + x + ' ' + (cy + dir * pinY) + 'L' + (x + 5) + ' ' + gy + '"/>';
    }
    // 콕스: 선미에 앉아 선수 쪽을 봅니다
    html += '<path class="ab-kit" d="' + cap({ x: 65, y: cy }, { x: 68.4, y: cy }, 3.6, 3.9) + cap({ x: 68.6, y: cy - 3.5 }, { x: 68.6, y: cy + 3.5 }, 2.5, 2.5) + '"/>' +
      '<path class="ab-skin" d="' + cap({ x: 68.6, y: cy - 3.9 }, { x: 74.6, y: cy - 5.4 }, 1.9, 1.5) + cap({ x: 68.6, y: cy + 3.9 }, { x: 74.6, y: cy + 5.4 }, 1.9, 1.5) + disc({ x: 71.9, y: cy }, 1.5) + '"/>' +
      '<path class="ab-hair" d="' + disc({ x: 70, y: cy }, 2.6) + cap({ x: 67.8, y: cy }, { x: 64.6, y: cy + 0.4 }, 1.2, 0.6) + '"/>';
    for (i = 0; i < n; i++) {
      html += '<g class="ab-rower"><path class="ab-leg"/><path class="ab-shaft"/><path class="ab-sleeve"/><path class="ab-blade"/><path class="ab-tip"/><path class="ab-foam"/>' +
        '<path class="ab-kit"/><path class="ab-skin' + (i % 3 === 1 ? ' ab-skin--b' : '') + '"/><path class="ab-hair ab-hair--' + (i % 4) + '"/></g>';
    }
    svg.setAttribute('viewBox', '0 0 ' + (RT + 16) + ' 200');
    svg.innerHTML = html;
    var crew = $$('.ab-rower', svg).map(function (g, k) {
      var o = { x: X1 + k * STEP, dir: k % 2 === 0 ? -1 : 1, pony: k % 3 === 2 };
      ['leg', 'shaft', 'sleeve', 'blade', 'tip', 'foam', 'kit', 'skin', 'hair'].forEach(function (c) { o[c] = $('.ab-' + c, g); });
      return o;
    });
    function at(p) { return n2(p.x) + ' ' + n2(p.y); }

    // 물을 그리는 쪽(boatWash)이 블레이드가 지나는 자리를 알 수 있게, 그림의 치수를 함께 내줍니다
    draw.geo = { n: n, cy: cy, x1: X1, step: STEP, pin: pinY, out: OUT, blade: BL, half: half, stern: L, bow: RT, width: RT + 16 };
    return draw;
    function draw(t) {
      var s = t == null ? R.EASY : R.stroke(t), q = R.sidePose(s, 1, 0, 0);
      var sin = Math.sin(s.a * RAD), cos = Math.cos(s.a * RAD), turn = 0.55 * s.a * RAD;
      crew.forEach(function (r) {
        var X = r.x, d = r.dir, ux = sin, uy = d * cos, pv = { x: X, y: cy + d * pinY };
        function tx(v) { return X + (v - PIN.x) * M; }
        function on(k) { return { x: pv.x + ux * k, y: pv.y + uy * k }; }     // 노 위의 한 점: 노걸이에서 블레이드 쪽으로 k
        // 다리: 엉덩이에서 무릎, 발판까지
        var hx = tx(q.hip.x), kx = tx(q.knee.x), ax = tx(R.ANKLE.x), legs = '';
        [-1, 1].forEach(function (e) {
          legs += cap({ x: hx, y: cy + e * 2.3 }, { x: kx, y: cy + e * 3.2 }, 2.3, 2) + cap({ x: kx, y: cy + e * 3.2 }, { x: ax, y: cy + e * 2 }, 1.9, 1.4);
        });
        r.leg.setAttribute('d', legs);
        // 노: 자루, 노걸이의 슬리브, 블레이드(누우면 넓게, 서면 날만 보입니다)
        var bs = on(OUT - BL), tp = on(OUT), nk = on(OUT - BL + 3.4), bd = on(OUT - 3.6), hw = lerp(2.9, 0.75, s.sq);
        var px = -uy, py = ux;
        function off(p, k) { return { x: p.x + px * k, y: p.y + py * k }; }
        r.shaft.setAttribute('d', 'M' + at(on(-IN)) + 'L' + at(bs));
        r.sleeve.setAttribute('d', 'M' + at(on(-2.4)) + 'L' + at(on(3.6)));
        r.blade.setAttribute('d', R.poly([off(bs, hw * 0.4), off(nk, hw), off(tp, hw * 0.92), off(tp, -hw * 0.92), off(nk, -hw), off(bs, -hw * 0.4)]));
        r.tip.setAttribute('d', R.poly([off(bd, hw * 0.96), off(tp, hw * 0.92), off(tp, -hw * 0.92), off(bd, -hw * 0.96)]));
        r.blade.setAttribute('opacity', s.drive ? 0.78 : 1);
        // 물거품: 드라이브 동안 블레이드 끝에
        var foam = s.drive ? Math.sin(Math.PI * s.p) : 0, ft = on(OUT + 2.8);
        r.foam.setAttribute('d', foam > 0.02 ? 'M' + at(off(tp, 3)) + 'Q' + at(ft) + ' ' + at(off(tp, -3)) : '');
        r.foam.setAttribute('opacity', n2(foam * 0.9));
        // 몸: 어깨는 노를 따라 돌고, 바깥손은 손잡이 끝을 잡습니다
        var ho = on(1.6 - IN), hi = on(6.4 - IN);
        var C = { x: tx(q.shoulder.x), y: cy + 0.3 * (on(3.5 - IN).y - cy) }, wx = Math.sin(turn) * 4.9, wy = d * Math.cos(turn) * 4.9;
        var So = { x: C.x - wx, y: C.y - wy }, Si = { x: C.x + wx, y: C.y + wy };
        function elbow(a, b, out) {
          var e1 = R.joint(a, b, UP, FO, 1), e2 = R.joint(a, b, UP, FO, -1);
          return e1.x + 0.6 * out * (e1.y - cy) > e2.x + 0.6 * out * (e2.y - cy) ? e1 : e2;
        }
        var eo = elbow(So, ho, -d), ei = elbow(Si, hi, d), head = { x: tx(q.head.x), y: C.y };
        r.kit.setAttribute('d', cap({ x: hx, y: cy }, C, 4.2, 4.5) + cap(So, Si, 2.9, 2.9));
        r.skin.setAttribute('d', cap(So, eo, 2.3, 1.9) + cap(eo, ho, 1.8, 1.5) + disc(ho, 1.6) + cap(Si, ei, 2.3, 1.9) + cap(ei, hi, 1.8, 1.5) + disc(hi, 1.6) +
          disc({ x: head.x - 2.2, y: head.y }, 1.6));
        r.hair.setAttribute('d', disc(head, 2.9) + (r.pony ? cap({ x: head.x + 2.3, y: head.y }, { x: head.x + 6.6, y: head.y + d * 0.8 }, 1.3, 0.6) : ''));
      });
    }
  }

  // 위에서 본 배들을 시간에 맞춰 젓게 합니다. 화면에 보일 때만 움직이고, 움직임을 줄인 환경에서는 한 장면으로 둡니다.
  // 배에 wash(boatWash)가 딸려 있으면 물도 함께 그립니다. 물은 뒤에 깔린 물결 무늬와 같은 빠르기로 흘러갑니다.
  function rowLoop(boats) {
    if (!boats.length) return;
    var FLOW = 72, TAU = Math.PI * 2;              // 물의 빠르기(px/초): .proof__water::before의 무늬가 720px을 10초에 흘러갑니다
    function show(b, t) {                          // t: 저어 온 횟수. 소수 부분이 지금 스트로크의 위상입니다.
      var ph = t - Math.floor(t);
      b.draw(ph);
      // 배는 피니시 직후에 가장 빠르고 캐치 앞에서 가장 느립니다. 선미 뒤의 물살도 그만큼 숨을 쉽니다.
      if (b.wash) b.wash.paint(t, FLOW * b.period / 1000, 0.8 + 0.1 * Math.sin(TAU * (ph - 0.18)));
    }
    boats.forEach(function (b) { show(b, 0.16); });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var on = false, t0 = null;
    function frame(now) {
      if (!on) return;
      if (t0 === null) t0 = now;
      boats.forEach(function (b) { show(b, (now - t0) / b.period); });
      requestAnimationFrame(frame);
    }
    function run(see) {
      if (see && !on) { on = true; requestAnimationFrame(frame); }
      else if (!see) on = false;
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { run(en[0].isIntersecting); }).observe(boats[0].svg.closest('section') || boats[0].svg);
    else run(true);
  }

  /* ================================================================== 그림: 옆에서 본 에이트 (히어로의 새벽 수면) */
  // 사람과 배는 역광의 실루엣으로 그리고, 가장자리에만 빛을 얹습니다. 여덟 사람은 체격과 머리 모양이 조금씩 다릅니다.
  // 카메라는 수면보다 조금 높습니다(3°). 그래서 가까운 쪽 노는 배 앞의 물에, 먼 쪽 노는 배 뒤의 물에 들어갑니다.
  function initDawn() {
    var svg = $('.dawn__boat'), hero = $('.hero');
    if (!svg) return;
    var R = Row, cap = R.cap, disc = R.disc, n2 = R.n2, lerp = R.lerp, RAD = R.RAD, PIN = R.PIN, INB = R.INBOARD, OUT = R.OUTBOARD;
    var N = 8, GAP = 70, X0 = 255;                  // 자리 수, 자리 간격, 스트로크 자리의 발판 위치
    var PERIOD = 2600, SPEED = 150;                 // 한 스트로크(ms), 배의 빠르기(단위/초)
    var K = 0.052, S = 0.8, PINH = 100 - PIN.y;     // 깊이 1마다 화면에서 내려가는 양, 물에 비친 그림자의 세로 비율
    var CREW = [{ m: 1, hair: 'short' }, { m: 1.04, hair: 'crop' }, { m: 0.96, hair: 'pony' }, { m: 1.03, hair: 'short' },
      { m: 0.99, hair: 'cap' }, { m: 0.95, hair: 'pony' }, { m: 1.03, hair: 'crop' }, { m: 0.98, hair: 'bun' }];
    var BANDS = [[101, 105.6, 0.62], [106.5, 112.4, 0.46], [113.5, 121, 0.33], [122.3, 131.5, 0.22], [133, 146, 0.12]];
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var feet = [], near = [], far = [], i, html;
    // 스트로크가 좌현(먼 쪽), 7번이 우현(가까운 쪽)
    for (i = 0; i < N; i++) { feet.push(X0 + i * GAP); (i % 2 ? near : far).push(i); }

    var EXIT = { x: PIN.x - OUT * Math.sin(R.FINISH * RAD), y: 100 + K * (PIN.z + OUT * Math.cos(R.FINISH * RAD)) };
    var ENTRY = { x: PIN.x + OUT * Math.sin(R.CATCH * RAD), y: 100 + K * (PIN.z + OUT * Math.cos(R.CATCH * RAD)) };

    html = '<defs><clipPath id="hb-above"><rect x="-900" y="-80" width="2800" height="180.6"/></clipPath>';
    BANDS.forEach(function (b, k) { html += '<clipPath id="hb-band-' + k + '"><rect x="-900" y="' + b[0] + '" width="2800" height="' + n2(b[1] - b[0]) + '"/></clipPath>'; });
    html += '<linearGradient id="hb-wake-g" x1="-340" y1="0" x2="30" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e6f7ff" stop-opacity="0"/><stop offset="1" stop-color="#e6f7ff" stop-opacity=".75"/></linearGradient>' +
      '<linearGradient id="hb-bow-g" x1="600" y1="0" x2="988" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e6f7ff" stop-opacity="0"/><stop offset="1" stop-color="#e6f7ff" stop-opacity=".8"/></linearGradient>';
    // 배와 사람 (물 위만)
    html += '<g id="hb-core" clip-path="url(#hb-above)"><path class="hb-fig hb-cox"/>';
    for (i = 0; i < N; i++) html += '<path class="hb-fig hb-rower"/>';
    html += '<path class="hb-hull" d="M22 99.4C62 97 118 93.4 176 91L188 89.8H806L818 90.8C880 92.4 940 95.6 985 98.3L987 100.6H22Z"/>' +
      '<path class="hb-deck" d="M27 99.3C66 97 120 93.7 177 91.5L188.5 90.4H805.5L817 91.4C880 93 940 96.2 983 98.6"/><circle class="hb-ball" cx="987.6" cy="98.5" r="1.5"/>';
    near.forEach(function (k) {
      var px = feet[k] + PIN.x, py = n2(PIN.y + K * PIN.z);
      html += '<path class="hb-rig" d="M' + (px - 11) + ' 90.6L' + px + ' ' + py + 'L' + (px + 7) + ' 90.6"/><circle class="hb-lock" cx="' + px + '" cy="' + py + '" r="1.3"/>';
    });
    html += '</g><g id="hb-mirror"><use href="#hb-core" transform="matrix(1 0 0 -' + S + ' 0 ' + n2(100 * (1 + S) + 1.2) + ')"/>';
    near.forEach(function () { html += '<path class="hb-mshaft"/><path class="hb-mblade"/>'; });
    html += '</g></defs>';
    // 물에 비친 그림자: 띠마다 좌우로 조금씩 어긋나 흔들립니다
    html += '<g class="hb-reflect">';
    BANDS.forEach(function (b, k) { html += '<g clip-path="url(#hb-band-' + k + ')" opacity="' + b[2] + '"><use class="hb-band" href="#hb-mirror"/></g>'; });
    html += '</g><path class="hb-wake" d="M-340 100.5H26M-250 102.4H30"/><path class="hb-bow" d="M985 101.1C900 102.6 800 103.2 600 103.4"/>';
    for (var g = 0; g < 3; g++) {
      html += '<g class="hb-puddles" opacity="0">';
      near.forEach(function (k) {
        var c = ' cx="' + n2(feet[k] + EXIT.x) + '" cy="' + n2(EXIT.y) + '"';
        html += '<ellipse class="hb-puddle"' + c + '/><ellipse class="hb-puddle"' + c + '/>';
      });
      html += '</g>';
    }
    html += '<g id="hb-boat"><g class="hb-far">';
    far.forEach(function (k) {
      var px = feet[k] + PIN.x;
      html += '<path class="hb-rig" d="M' + (px - 9) + ' 89.8L' + px + ' ' + n2(PIN.y - K * PIN.z) + 'L' + (px + 6) + ' 89.8"/><path class="hb-shaft"/><path class="hb-blade"/>';
    });
    html += '</g><use class="hb-rim" href="#hb-core" transform="translate(.5 -.9)"/><use href="#hb-core"/><g class="hb-near">';
    near.forEach(function () { html += '<path class="hb-shaft"/><path class="hb-blade"/><path class="hb-foam"/>'; });
    html += '</g><g class="hb-spray">';
    near.forEach(function () { html += '<circle r=".9"/><circle r=".7"/><circle r="1"/>'; });
    html += '</g></g>';
    svg.innerHTML = html;

    var figs = $$('.hb-rower', svg), coxEl = $('.hb-cox', svg), boat = $('#hb-boat', svg), reflect = $('.hb-reflect', svg);
    var bands = $$('.hb-band', svg), puddles = $$('.hb-puddles', svg), drops = $$('.hb-spray circle', svg);
    var farShafts = $$('.hb-far .hb-shaft', svg), farBlades = $$('.hb-far .hb-blade', svg);
    var nearShafts = $$('.hb-near .hb-shaft', svg), nearBlades = $$('.hb-near .hb-blade', svg), foams = $$('.hb-foam', svg);
    var mShafts = $$('.hb-mshaft', svg), mBlades = $$('.hb-mblade', svg);
    var DROP = [[26, -60], [44, -85], [12, -45]];   // 캐치에서 튀는 물방울의 처음 빠르기(단위/초)

    // 한 사람: 다리, 굽은 등, 두 팔, 목과 머리. 모두 한 path에 이어 붙입니다.
    function figure(s, who, ox, sd, swing) {
      var q = R.sidePose(s, who.m, ox, K * sd * (PIN.z - INB * Math.cos(s.a * RAD)));
      var hip = q.hip, sh = q.shoulder, dx = sh.x - hip.x, dy = sh.y - hip.y, len = Math.sqrt(dx * dx + dy * dy), bend = 1.5 - s.theta * 0.03;
      var mid = { x: (hip.x + sh.x) / 2 - dy / len * bend, y: (hip.y + sh.y) / 2 + dx / len * bend };
      var U = { x: Math.sin(q.nod), y: -Math.cos(q.nod) }, F = { x: -Math.cos(q.nod), y: -Math.sin(q.nod) }, hc = q.head, deg = q.nod / RAD;
      function at(f, u) { return { x: hc.x + F.x * f + U.x * u, y: hc.y + F.y * f + U.y * u }; }    // 머리 기준: 얼굴 쪽으로 f, 정수리 쪽으로 u
      var d = cap(hip, q.knee, 5.2, 3.9) + cap(q.knee, q.ankle, 3.7, 2.4) +
        cap(hip, mid, 6, 6.4) + cap(mid, sh, 6.4, 5.1) +
        cap(q.shoulder2, q.elbow2, 2.9, 2.4) + cap(q.elbow2, q.hand2, 2.3, 1.8) + disc(q.hand2, 2) +
        cap(sh, q.elbow, 3.1, 2.6) + cap(q.elbow, q.hand, 2.5, 1.9) + disc(q.hand, 2.1) +
        cap(sh, at(0, -3.2), 2.9, 2.5) + R.ellipse(hc, 4.6, 5.5, deg) + R.poly([at(4.2, 0.7), at(5.6, -0.6), at(4, -2)]);
      if (who.hair === 'pony') {
        var b = at(-3.6, 1.6), ang = (24 - 34 * swing) * RAD;
        d += R.ellipse(at(-0.6, 0.9), 4.8, 5.2, deg) + cap(b, { x: b.x + Math.sin(ang) * 8.6, y: b.y + Math.cos(ang) * 8.6 }, 1.9, 0.9);
      } else if (who.hair === 'cap') {
        d += R.ellipse(at(0, 1.3), 4.8, 4.6, deg) + R.poly([at(3.4, 2.9), at(8.6, 1.5), at(4, 0.9)]);
      } else if (who.hair === 'bun') {
        d += R.ellipse(at(-0.6, 0.9), 4.8, 5.2, deg) + disc(at(-3.6, 3.8), 2.3);
      } else {
        d += R.ellipse(at(-0.7, 0.9), who.hair === 'crop' ? 4.7 : 4.9, who.hair === 'crop' ? 5 : 5.3, deg);
      }
      return d;
    }
    // 콕스: 선미에 낮게 앉아 선수 쪽을 봅니다. 배가 나아갈 때 몸이 조금 뒤로 밀립니다.
    function coxFigure(t) {
      var lean = (9 + 4 * Math.sin(2 * Math.PI * (t - 0.2))) * RAD;
      var hip = { x: 203, y: 91 }, sh = { x: hip.x + 21 * Math.sin(lean), y: hip.y - 21 * Math.cos(lean) }, hc = { x: sh.x + 2.2, y: sh.y - 8.6 };
      var el = { x: sh.x + 6.5, y: sh.y + 9.5 };
      return cap(hip, sh, 5.4, 4.6) + cap(sh, el, 2.6, 2.2) + cap(el, { x: sh.x + 15, y: sh.y + 14 }, 2.1, 1.7) +
        cap(sh, { x: hc.x - 0.6, y: hc.y + 3 }, 2.6, 2.3) + R.ellipse(hc, 4.3, 5.1, 0) +
        R.poly([{ x: hc.x + 3.9, y: hc.y + 0.6 }, { x: hc.x + 5.2, y: hc.y - 0.4 }, { x: hc.x + 3.7, y: hc.y - 1.9 }]) +
        R.ellipse({ x: hc.x - 0.7, y: hc.y - 0.9 }, 4.6, 4.9, 0) + cap({ x: hc.x - 3.6, y: hc.y - 1 }, { x: hc.x - 6.4, y: hc.y + 6.4 }, 1.8, 0.9);
    }
    // 노 위의 한 점. d: 노걸이에서의 거리(손잡이 쪽이 −), sd: 가까운 쪽 +1, 먼 쪽 −1. h는 수면에서의 높이, w는 그 자리 수면의 y
    function pt(s, ox, sd, d) {
      var h = PINH + (s.tip - PINH) * d / OUT, z = sd * (PIN.z + d * Math.cos(s.a * RAD));
      return { x: ox + PIN.x + d * Math.sin(s.a * RAD), h: h, y: 100 - h + K * z, w: 100 + K * z };
    }
    function oar(s, ox, sd, shaft, blade, k) {
      var hd = pt(s, ox, sd, 4 - INB), bs = pt(s, ox, sd, OUT - 27), tp = pt(s, ox, sd, OUT), end = bs, wet = bs.h < 0, u;
      if (wet) { u = hd.h / (hd.h - bs.h); end = { x: lerp(hd.x, bs.x, u), y: lerp(hd.y, bs.y, u) }; end.w = end.y; }
      shaft.setAttribute('d', 'M' + n2(hd.x) + ' ' + n2(hd.y) + 'L' + n2(end.x) + ' ' + n2(end.y));
      // 블레이드: 섰을 때는 자루 아래로 길게, 누웠을 때는 얇게. 물에 잠긴 부분은 그리지 않습니다.
      var up = lerp(0.7, 3, s.sq), dn = lerp(0.7, 9, s.sq);
      var aT = Math.min(bs.y - up, bs.w), aB = Math.min(bs.y + dn, bs.w), bT = Math.min(tp.y - up, tp.w), bB = Math.min(tp.y + dn, tp.w);
      var shown = aB - aT > 0.05 || bB - bT > 0.05;
      blade.setAttribute('d', shown ? 'M' + n2(bs.x) + ' ' + n2(aT) + 'L' + n2(tp.x) + ' ' + n2(bT) + 'L' + n2(tp.x) + ' ' + n2(bB) +
        'L' + n2(lerp(bs.x, tp.x, 0.24)) + ' ' + n2(lerp(aB, bB, 0.24)) + 'Z' : '');
      if (k == null) return;
      // 가까운 쪽 노는 물에 비친 모습과 물거품도 그립니다
      var pn = pt(s, ox, sd, 0);
      function my(p, h) { return n2(p.w + S * Math.max(0, h)); }
      mShafts[k].setAttribute('d', 'M' + n2(pn.x) + ' ' + my(pn, pn.h) + 'L' + n2(end.x) + ' ' + my(end, wet ? 0 : bs.h));
      mBlades[k].setAttribute('d', shown ? 'M' + n2(bs.x) + ' ' + my(bs, bs.h - dn) + 'L' + n2(tp.x) + ' ' + my(tp, tp.h - dn) +
        'L' + n2(tp.x) + ' ' + my(tp, tp.h + up) + 'L' + n2(bs.x) + ' ' + my(bs, bs.h + up) + 'Z' : '');
      foams[k].setAttribute('d', wet ? 'M' + n2(end.x - 3.4) + ' ' + n2(end.y + 0.5) + 'h6.8' : '');
      foams[k].setAttribute('opacity', wet && s.drive ? n2(0.85 * Math.sin(Math.PI * s.p)) : 0);
    }

    function draw(t, elapsed) {
      var s = R.stroke(t), s2 = R.stroke((t + 0.01) % 1);
      var swing = Math.max(-1, Math.min(1, (R.sidePose(s2, 1, 0, 0).shoulder.x - R.sidePose(s, 1, 0, 0).shoulder.x) / 2.6));   // 어깨의 빠르기
      for (var k = 0; k < N; k++) figs[k].setAttribute('d', figure(s, CREW[k], feet[k], k % 2 ? 1 : -1, swing));
      coxEl.setAttribute('d', coxFigure(t));
      far.forEach(function (seat, j) { oar(s, feet[seat], -1, farShafts[j], farBlades[j]); });
      near.forEach(function (seat, j) { oar(s, feet[seat], 1, nearShafts[j], nearBlades[j], j); });
      // 배는 드라이브에서 조금 앞서고 리커버리에서 조금 처집니다.
      var surge = 'translate(' + n2(5 * Math.sin(2 * Math.PI * (t - 0.14))) + ' 0)';
      boat.setAttribute('transform', surge);
      reflect.setAttribute('transform', surge);
      bands.forEach(function (b, j) { b.setAttribute('x', n2((0.4 + j * 1.05) * Math.sin(2 * Math.PI * elapsed * (0.9 - j * 0.11) + j * 1.7))); });
      // 퍼들: 블레이드가 물에서 나온 자리에 남아 세 스트로크 동안 뒤로 흘러가며 퍼집니다.
      var u = elapsed - R.DRIVE, latest = Math.floor(u);
      puddles.forEach(function (grp, j) {
        var born = latest - (((latest - j) % 3) + 3) % 3, age = u - born;
        if (u < 0 || born < 0) { grp.setAttribute('opacity', '0'); return; }
        grp.setAttribute('transform', 'translate(' + n2(-SPEED * age * PERIOD / 1000) + ' 0)');
        grp.setAttribute('opacity', n2(0.75 * Math.pow(1 - age / 3, 1.4)));
        var grow = Math.min(1, age / 1.6);
        [].forEach.call(grp.children, function (e, m) {
          var rx = m % 2 ? 3 + grow * 6 : 6 + grow * 11;
          e.setAttribute('rx', n2(rx)); e.setAttribute('ry', n2(rx * 0.17));
        });
      });
      // 캐치의 물방울: 물에 남아 뒤로 처지며 떨어집니다.
      var sec = t * PERIOD / 1000, live = sec < 0.3;
      drops.forEach(function (c, j) {
        if (!live) { c.setAttribute('opacity', '0'); return; }
        var v = DROP[j % 3], seat = near[Math.floor(j / 3)];
        c.setAttribute('cx', n2(feet[seat] + ENTRY.x + (v[0] - SPEED) * sec));
        c.setAttribute('cy', n2(ENTRY.y + v[1] * sec + 150 * sec * sec));
        c.setAttribute('opacity', n2(0.9 * (1 - sec / 0.3)));
      });
    }

    // 물결이 배와 같은 빠르기로 흘러가도록, 그려진 크기에 맞춰 물결의 주기를 정합니다.
    function tune() {
      var scale = svg.getBoundingClientRect().width / 1000;
      if (scale > 0) hero.style.setProperty('--ripple-t', (640 / (SPEED * scale)).toFixed(2) + 's');
    }
    tune();
    window.addEventListener('resize', tune);

    if (reduce) { draw(0.93, 3.93); return; }
    var start = null, running = false;
    function frame(now) {
      if (!running) return;
      if (start === null) start = now;
      var elapsed = (now - start) / PERIOD;
      // 자세를 손볼 때: <svg class="dawn__boat" data-phase="0.2">처럼 적으면 그 위상에서 멈춥니다.
      draw(svg.dataset.phase ? +svg.dataset.phase : elapsed % 1, elapsed);
      requestAnimationFrame(frame);
    }
    function run(on) {
      if (on && !running) { running = true; requestAnimationFrame(frame); }
      else if (!on) running = false;
    }
    draw(0.93, 0);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { run(en[0].isIntersecting); }).observe(hero);
    else run(true);
    // 아래로 스크롤하면 배가 먼저 앞으로 나아갑니다.
    window.addEventListener('scroll', function () {
      if (running) svg.style.setProperty('--row', Math.round(window.pageYOffset * 0.4) + 'px');
    }, { passive: true });
  }

  /* ================================================================== 멤버: 기본 캐릭터와 카드 */
  // 선수 카드의 그림: 남색 바탕, 하늘색 원, 큰 자리 번호, 세워 든 노, 그리고 사람.
  // 사람은 경기복을 입은 상반신입니다. 빛은 오른쪽에서 들어오고, 얼굴과 목, 왼팔에 그늘이 집니다.
  // m.image(배경이 투명한 캐릭터 그림의 경로)가 있으면 기본 캐릭터 대신 그 그림을 씁니다.
  // 좌표는 얼굴 중심이 x=120, 턱 끝이 y=178인 그림이고, 통째로 조금 내려서 놓습니다.
  var HAIR = {
    short: { front: 'M84.5 131C80 100 96 79 121 79C147 79 160 100 155.5 131C154 119 150 110 144 103C130 110 110 111 97 105C91 111 86.5 120 84.5 131Z' },
    crop: { front: 'M85 129C82 100 97 80.5 120 80.5C143 80.5 158 100 155 129C153 118 149.5 109 144 103.5C136 100.5 128 102.5 120 101.5C112 100.5 104 101.5 96 104C90.5 109.5 87 118 85 129Z', gloss: 1 },
    side: { front: 'M84 132C79 100 95 78 122 78C148 78 161 100 156 131C154.5 119 151 110 146 101C128 114 108 115 94 108C89 114 85.5 122 84 132Z' },
    bob: { back: 'M80 176C68 132 80 79 120 79C160 79 172 132 160 176C156 183 147 182 146 175L143 140H97L94 175C93 182 84 183 80 176Z',
      front: 'M86 134C81 102 98 82 120 82C142 82 159 102 154 134C151 122 147 112 143 105C129 111 108 112 97 109C92 116 88 124 86 134Z', soft: true },
    long: { back: 'M74 214C62 156 76 78 120 78C164 78 178 156 166 214C150 220 90 220 74 214Z',
      front: 'M85 138C79 104 97 81 120 81C143 81 161 104 155 138C151 124 143 110 122 99C101 110 89 124 85 138Z', soft: true },
    pony: { back: 'M150 92C174 88 187 110 183 140C181 156 172 170 163 174C169 154 165 128 150 110Z',
      front: 'M86 128C82 101 98 82 120 82C142 82 158 101 154 128C150 114 141 103 120 101C99 103 90 114 86 128Z', soft: true }
  };
  var HAIR_INK = ['#1f2030', '#2a1f1c', '#3b2a20', '#14182b'];
  // 얼굴형: 갸름한 형, 턱이 넓은 형, 부드러운 형
  var FACE = [
    'M86.5 126C86.5 102 101 90 120 90C139 90 153.5 102 153.5 126C153.5 141 151.5 152 145.5 161C139.5 170 129 177 120 177C111 177 100.5 170 94.5 161C88.5 152 86.5 141 86.5 126Z',
    'M86 126C86 102 100.5 90 120 90C139.5 90 154 102 154 126C154 139 153 149 149.5 157.5C144.5 169 132 177 120 177C108 177 95.5 169 90.5 157.5C87 149 86 139 86 126Z',
    'M87.5 126C87.5 102 102 90 120 90C138 90 152.5 102 152.5 126C152.5 140 150 151 144 160C138 169 128 176 120 176C112 176 102 169 96 160C90 151 87.5 140 87.5 126Z'
  ];
  var TORSO = 'M18 300C17 272 21 250 32 238C44 226 66 219 86 211C97 206 104 199 105 188H135C136 199 143 206 154 211C174 219 196 226 208 238C219 250 223 272 222 300Z';
  var SINGLET = 'M50 300C50 282 55 268 60 257C67 243 70 228 71 214L96 204C99 226 108 240 120 240C132 240 141 226 144 204L169 214C170 228 173 243 180 257C185 268 190 282 190 300Z';
  var NECK = 'M104 150V192Q120 206 136 192V150Z';
  var TILT = [-3, 0, 2.5, -1.5, 3.5];
  var MIRROR = ' transform="translate(240 0) scale(-1 1)"';
  var SEAT_EN = { C: 'Cox', S: 'Stroke', B: 'Bow' };
  var BLADE = 'M206 18c-15 3-20 22-20 44 0 20 8 38 16 48h8c8-10 16-28 16-48 0-22-5-41-20-44Z';
  function hashOf(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function avatar(m, suffix) {
    var look = m.look || {}, hair = HAIR[look.hair] || HAIR.short, id = m.id + (suffix || ''), h = hashOf(look.seed || m.id);
    var skin = 'drc-crew__skin' + (look.skin === 'b' ? ' drc-crew__skin--b' : '');
    var face = FACE[hair.soft ? 2 : h % 2], ink = HAIR_INK[h % HAIR_INK.length];
    var build = hair.soft ? ' transform="translate(10.8 0) scale(.91 1)"' : '';   // 어깨 너비
    var turn = ' transform="translate(0 7) rotate(' + TILT[(h >>> 3) % TILT.length] + ' 120 178)"';
    var s = '<svg viewBox="0 0 240 300" aria-hidden="true"><defs><clipPath id="kit-' + id + '"><path d="' + SINGLET + '"/></clipPath>' +
      '<clipPath id="face-' + id + '"><path d="' + face + '"/></clipPath><clipPath id="neck-' + id + '"><path d="' + NECK + '"/></clipPath>' +
      '<clipPath id="blade-' + id + '"><path d="' + BLADE + '"/></clipPath></defs>' +
      '<circle class="avatar__ring" cx="120" cy="176" r="112"/><circle class="drc-crew__disc" cx="120" cy="176" r="100"/>' +
      '<g class="avatar__no"><text class="avatar__num" x="15" y="82">' + esc(m.seat) + '</text>' +
      '<text class="avatar__pos" x="18" y="101">' + (SEAT_EN[m.seat] || 'Seat') + '</text></g>';
    if (m.seat !== 'C' && m.visibility !== 'name') {
      s += '<g class="avatar__oar"><path class="avatar__shaft" d="M206 108V300"/><path class="avatar__blade" d="' + BLADE + '"/>' +
        '<g clip-path="url(#blade-' + id + ')"><path class="drc-crew__stripe" d="M176 72l60-34v18l-60 34Z"/><path class="avatar__tip" d="M176 97l60-34v7l-60 34Z"/></g>' +
        '<rect class="drc-crew__stripe" x="200.5" y="106" width="11" height="9" rx="2"/></g>';
    }
    if (m.visibility === 'name') {
      return s + '<g class="avatar__ghost" transform="translate(0 8)"><path d="' + TORSO + '"/><path d="' + NECK + '"/><g transform="translate(0 7)"><path d="' + FACE[0] + '"/><path d="' + HAIR.short.front + '"/></g></g></svg>';
    }
    if (m.image) {
      return s + '<image class="avatar__fig" data-member="' + esc(m.id) + '" data-suffix="' + esc(suffix || '') + '" href="' + esc(m.image) + '" x="0" y="26" width="240" height="274" preserveAspectRatio="xMidYMax meet"/></svg>';
    }
    if (look.style === '3d') return s + '<g class="avatar__fig">' + avatar3d(m, id, h) + '</g></svg>';
    s += '<g class="avatar__fig"><g transform="translate(0 8)">';
    // 뒤로 넘어가는 머리(단발, 긴 머리, 묶은 머리)
    if (hair.back) s += '<g' + turn + '><path d="' + hair.back + '" fill="' + ink + '"/></g>';
    // 어깨와 팔, 목
    s += '<g' + build + '><path class="' + skin + '" d="' + TORSO + '"/>' +
      '<path class="avatar__shade" d="M18 300C17 272 21 250 32 238C40 230 52 225 64 220C54 240 50 270 52 300Z"/>' +
      '<path class="avatar__crease" d="M92 214Q106 219.5 116 216.5M148 214Q134 219.5 124 216.5"/>' +
      '<path class="avatar__rim" d="M158 213C177 220 197 227 208 239C215 247 219 262 221 284"/></g>' +
      '<path class="' + skin + '" d="' + NECK + '"/>' +
      '<g clip-path="url(#neck-' + id + ')"><path class="avatar__shade" d="M100 150H110.5V204H100Z"/><path class="avatar__shade" d="' + face + '" transform="translate(0 15)"/></g>';
    // 경기복: 흰 바탕에 남색 테두리, 가슴의 DRC, 아래의 띠
    s += '<g' + build + '><path class="avatar__kit" d="' + SINGLET + '"/>' +
      '<g clip-path="url(#kit-' + id + ')"><path class="avatar__cool" d="M40 300V200H86C82 240 76 270 79 300Z"/>' +
      '<rect class="drc-crew__stripe" x="0" y="273" width="240" height="5"/><rect class="avatar__band" x="0" y="281" width="240" height="20"/></g>' +
      '<path class="avatar__trim" d="M96 204C99 226 108 240 120 240C132 240 141 226 144 204"/>' +
      '<path class="avatar__trim avatar__trim--arm" d="M71 214C70 228 67 243 60 257C55 268 50 282 50 300M169 214C170 228 173 243 180 257C185 268 190 282 190 300"/></g>' +
      '<text class="avatar__crest" x="120" y="264" text-anchor="middle">DRC</text>';
    // 머리: 조금 기울입니다
    s += '<g' + turn + '><ellipse class="' + skin + '" cx="85" cy="137.5" rx="5.2" ry="9"/><ellipse class="' + skin + '" cx="155" cy="137.5" rx="5.2" ry="9"/>' +
      '<path class="avatar__shade" d="M79.8 137.5a5.2 9 0 0 1 10.4 0a5.2 9 0 0 1-10.4 0Z"/>' +
      '<path class="' + skin + '" d="' + face + '"/>' +
      '<g clip-path="url(#face-' + id + ')"><path class="avatar__shade" d="M80 84H100C96 106 98 126 96 142C95 156 102 170 114 180H80Z"/>' +
      '<path class="avatar__shade" d="' + hair.front + '" transform="translate(0 4.5)"/></g>' +
      '<path class="avatar__rim" d="M153.5 124C153.5 141 151.5 151.5 146 160"/>' +
      '<path d="' + hair.front + '" fill="' + ink + '"/>' +
      '<path class="avatar__gloss" d="M103 ' + (89 + (hair.gloss || 0)) + 'C113 ' + (84.5 + (hair.gloss || 0)) + ' 127 ' + (84.5 + (hair.gloss || 0)) + ' 137 ' + (89.5 + (hair.gloss || 0)) + '"/>';
    // 눈과 눈썹은 한쪽을 그려 뒤집어 씁니다
    var eye = '<path class="avatar__white" d="M97.6 136Q105.4 127.4 113.2 136Q105.4 141.2 97.6 136Z"/><circle class="avatar__eye" cx="105.5" cy="135" r="3.8"/>' +
      '<path class="avatar__lid" d="M97 136.5Q105.4 126.2 113.8 135.8"/>' +
      '<path d="M95.4 123.8Q104 118.2 113 120.6L112.8 123.2Q104.4 121.4 96.2 125.8Z" fill="' + ink + '"/>';
    s += '<g>' + eye + '</g><g' + MIRROR + '>' + eye + '</g>' +
      '<circle class="avatar__glint" cx="107" cy="133.4" r="1.2"/><circle class="avatar__glint" cx="136" cy="133.4" r="1.2"/>' +
      '<path class="avatar__nose" d="M118.2 145C117.2 149.6 115.2 152.6 115.8 155.2C117 158.4 123.2 158.6 125.2 155.6"/>';
    var mood = h % 3;
    s += mood === 0
      ? '<path class="avatar__mouth" d="M108.6 163Q120 167.4 131.4 163Q129.4 174 120 174Q110.6 174 108.6 163Z"/><path class="avatar__teeth" d="M110.8 164.2Q120 167.8 129.2 164.2Q128.2 169.6 120 169.8Q111.8 169.6 110.8 164.2Z"/>'
      : '<path class="avatar__line" d="' + (mood === 1 ? 'M110 164.6Q120 171.4 130 164.6' : 'M110.6 166Q121 171 130.4 163.8') + '"/><path class="avatar__crease" d="M115.5 172Q120 173.8 124.5 172"/>';
    if (look.glasses) {
      s += '<rect class="avatar__glass" x="93" y="126" width="25" height="19" rx="7.5"/><rect class="avatar__glass" x="122" y="126" width="25" height="19" rx="7.5"/>' +
        '<path class="avatar__glass avatar__glass--bar" d="M118 134.4q2-1.6 4 0M93 132.6l-7-2M147 132.6l7-2"/>';
    }
    // 콕스의 헤드셋
    if (look.mic) {
      s += '<rect class="avatar__gear" x="150" y="129" width="7.5" height="15" rx="3.2"/><path class="avatar__mic" d="M155 141C157 158 148 168 135 169.5"/>' +
        '<ellipse class="avatar__gear" cx="132.5" cy="169.6" rx="4.4" ry="3.2"/>';
    }
    return s + '</g></g></g></svg>';
  }
  // m.image의 파일이 없거나 열리지 않으면, 깨진 그림 대신 look대로 그린 기본 캐릭터를 놓습니다
  document.addEventListener('error', function (e) {
    var img = e.target, m = img && img.getAttribute && members[img.getAttribute('data-member')], svg = m && img.ownerSVGElement;
    if (!svg) return;
    var plain = {}, key;
    for (key in m) plain[key] = m[key];
    plain.image = '';
    svg.outerHTML = avatar(plain, img.getAttribute('data-suffix')).replace('viewBox="0 0 240 300"', 'viewBox="' + svg.getAttribute('viewBox') + '"');
  }, true);

  /* ================================================================== 멤버: 3D 애니메이션 느낌의 캐릭터 */
  // look.style이 '3d'인 멤버에게 씁니다. 큰 머리와 큰 눈, 부드러운 명암(그라데이션과 흐림)으로 그립니다.
  // 빛은 오른쪽 위에서 들어오고, 왼쪽 가장자리에는 하늘색 원에서 되비친 빛이 얹힙니다.
  // 사람을 닮게 하려면 look의 값(hair, skin, glasses, lash)과 아래의 모양들을 그 사람에 맞춰 고칩니다.
  var SKIN3 = {   // 밝은 곳, 바탕, 어두운 곳, 그늘
    a: ['#ffe8d4', '#f8cba9', '#e3a37d', '#c26f48'],
    b: ['#f8d3b0', '#e2ad84', '#c2855b', '#a05a36']
  };
  var INK3 = [['#5a5474', '#262331', '#121019'], ['#86603f', '#4a2c1c', '#28160d'], ['#66524b', '#302422', '#171010'], ['#4e5378', '#1e2137', '#0d0f1c']];
  var FACE3 = {
    m: 'M74 134C73 100 94 77 120 77C146 77 167 100 166 134C165.5 152 161 168 151 180C142 190 131 197.5 120 197.5C109 197.5 98 190 89 180C79 168 74.5 152 74 134Z',
    f: 'M74 135C73 100 94 77 120 77C146 77 167 100 166 135C165.5 157 156 176 141 188.5C133 194.6 126 197 120 197C114 197 107 194.6 99 188.5C84 176 74.5 157 74 135Z'
  };
  var NECK3 = 'M106 182V204Q120 214 134 204V182Z';
  var TORSO3 = 'M26 300C26 270 30 250 42 238C56 226 78 220 96 214C103 211 106 206 106 198H134C134 206 137 211 144 214C162 220 184 226 198 238C210 250 214 270 214 300Z';
  var KIT3 = 'M58 300C58 280 62 266 67 256C72 245 75 234 76 222L98 214C101 232 109 243 120 243C131 243 139 232 142 214L164 222C165 234 168 245 173 256C178 266 182 280 182 300Z';
  var SCLERA3 = 'M84.5 145C86 137 94 132.6 102 133.2C109 133.8 113.5 139 113 146C112 152.5 105.5 156 98 155.6C91 155.2 85.5 151 84.5 145Z';
  var HAIR3 = {   // front: 앞머리, back: 머리 뒤로 넘어가는 부분, locks: 어깨 앞으로 내려오는 머리, cuts·ridges: 머리 덩어리의 골과 마루
    short: { front: 'M75 140C72 128 69 114 69 100C69 70 88 48 120 47C140 46.5 158 54 166 70C172 82 172 100 170 112C169 122 167 132 165 140C164 129 162 116 158 103C153 97 146 92 139 91C136 95 131 98 126 98C122 94 116 92 110 93C107 97 102 100 97 100C94 97 90 96 86 97C82 102 80 110 79 118C77.5 126 76 134 75 140Z',
      shine: 'M92 72C106 58 134 54 156 68C138 63 114 66 102 80Z',
      cuts: 'M139 91C142 80 148 70 158 64M110 93C112 80 120 68 134 60M86 97C86 84 92 70 104 60',
      ridges: 'M147 93C150 83 155 75 163 71M119 93C122 82 129 72 141 65M93 97C94 86 99 75 110 66' },
    side: { front: 'M75 140C72 128 69 114 69 100C69 70 88 49 120 48C142 47 160 56 167 72C172 84 172 100 170 112C169 122 167 132 165 140C164 130 163 120 160 110C150 109 134 106 118 99C108 95 100 93 93 94C87 97 83 104 81 112C78.5 121 76.5 131 75 140Z',
      shine: 'M104 70C118 58 142 56 160 70C143 65 120 68 110 80Z',
      cuts: 'M93 94C93 80 98 66 110 56M112 97C130 98 148 100 160 107',
      ridges: 'M101 89C118 84 142 87 161 99M101 76C119 70 144 73 165 89' },
    long: { back: 'M65 150C57 100 79 55 122 55C165 55 185 100 177 152C176 190 184 220 190 244C176 252 160 250 150 240L146 180H94L92 240C82 250 64 252 50 244C58 220 66 190 64 150Z',
      locks: 'M66 150C66 190 58 222 50 246C64 254 82 252 92 242C92 220 96 200 94 182C82 176 72 164 66 150ZM174 150C174 190 182 222 190 246C176 254 158 252 148 242C148 220 144 200 146 182C158 176 168 164 174 150Z',
      front: 'M70 148C62 100 84 60 122 60C160 60 180 98 172 148C168 127 160 110 140 99C134 96.5 129 96 125 97.5C114 104 98 107 85 108C78 116 73 132 70 148Z',
      shine: 'M88 86C102 71 133 66 155 81C137 77 110 81 96 96Z',
      cuts: 'M125 97.5C122 86 114 76 102 70',
      ridges: 'M133 97C147 101 158 111 166 128M118 100C106 104 94 106 86 107',
      strands: 'M62 190C60 208 60 226 56 242M178 190C180 208 180 226 184 242', lash: true, noEars: true },
    pony: { back: 'M160 57C174 50 192 64 196 94C200 126 196 160 186 196C183 208 180 218 175 228C176 208 174 190 170 172C173 150 174 126 169 104C167 92 165 84 165 77Z',
      tie: 'M163.6 60.5L167 73',
      front: 'M75 140C71 128 69 114 69 102C69 74 90 56 121 56C152 56 171 74 171 102C171 114 169 128 165 140C164 128 162 118 158 110C150 102 138 97 124 96C118 95.5 113 96 109 97C97 100 88 106 82 114C78.5 122 76.5 131 75 140Z',
      shine: 'M94 80C108 66 136 63 156 76C138 73 114 76 102 89Z',
      cuts: 'M109 97C118 86 134 74 156 66',
      ridges: 'M124 96C134 86 146 77 160 71M88 107C100 89 124 73 154 65M160 112C166 98 167 85 163 75',
      strands: 'M184 84C190 108 188 142 181 176', lash: true }
  };
  function avatar3d(m, id, h) {
    var look = m.look || {}, sk = SKIN3[look.skin === 'b' ? 'b' : 'a'], hk = INK3[h % INK3.length];
    var hair = HAIR3[look.hair] || HAIR3[look.hair === 'bob' ? 'long' : 'short'];
    var fem = look.lash != null ? !!look.lash : !!hair.lash, open = h % 2 === 0;
    var lipU = fem ? '#c4504f' : '#cc8571', lipL = fem ? '#e07673' : '#e6a596', face = FACE3[fem ? 'f' : 'm'];
    function u(n) { return 'url(#' + n + '-' + id + ')'; }
    function f(n) { return ' filter="url(#' + n + '-' + id + ')"'; }
    function blur(n, sd, pad) { return '<filter id="' + n + '-' + id + '" x="-' + pad + '%" y="-' + pad + '%" width="' + (100 + 2 * pad) + '%" height="' + (100 + 2 * pad) + '%"><feGaussianBlur stdDeviation="' + sd + '"/></filter>'; }
    var s = '<defs>' +
      '<radialGradient id="sk-' + id + '" gradientUnits="userSpaceOnUse" cx="142" cy="116" r="124"><stop offset="0" stop-color="' + sk[0] + '"/><stop offset=".5" stop-color="' + sk[1] + '"/><stop offset="1" stop-color="' + sk[2] + '"/></radialGradient>' +
      '<linearGradient id="hr-' + id + '" gradientUnits="userSpaceOnUse" x1="162" y1="48" x2="82" y2="214"><stop offset="0" stop-color="' + hk[0] + '"/><stop offset=".42" stop-color="' + hk[1] + '"/><stop offset="1" stop-color="' + hk[2] + '"/></linearGradient>' +
      '<radialGradient id="ir-' + id + '" cx=".5" cy=".68" r=".64"><stop offset="0" stop-color="#b9803f"/><stop offset=".5" stop-color="#66391a"/><stop offset="1" stop-color="#1f1009"/></radialGradient>' +
      '<linearGradient id="sc-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b4c0d4"/><stop offset=".55" stop-color="#ffffff"/></linearGradient>' +
      '<linearGradient id="kt-' + id + '" gradientUnits="userSpaceOnUse" x1="62" y1="0" x2="178" y2="0"><stop offset="0" stop-color="#c2d1e6"/><stop offset=".55" stop-color="#ffffff"/><stop offset="1" stop-color="#e8f0f9"/></linearGradient>' +
      blur('b1', 1.1, 40) + blur('b3', 3, 40) + blur('b6', 6.5, 60) +
      '<clipPath id="fc-' + id + '"><path d="' + face + '"/></clipPath>' +
      '<clipPath id="bd-' + id + '"><path d="' + TORSO3 + '"/><path d="' + NECK3 + '"/></clipPath>' +
      '<clipPath id="k3-' + id + '"><path d="' + KIT3 + '"/></clipPath>' +
      '<clipPath id="ey-' + id + '"><path d="' + SCLERA3 + '"/></clipPath>' +
      '<clipPath id="hf-' + id + '"><path d="' + hair.front + '"/></clipPath></defs>';
    var tilt = ' transform="rotate(' + TILT[(h >>> 3) % TILT.length] + ' 120 196)"';
    var build = fem ? ' transform="translate(9.6 0) scale(.92 1)"' : '';

    // 원판에 떨어지는 그림자
    s += '<g transform="translate(-9 8)" opacity=".3"' + f('b6') + '><path d="' + hair.front + '" fill="#012169"/><path d="' + face + '" fill="#012169"/><path d="' + TORSO3 + '" fill="#012169"/>' + (hair.locks ? '<path d="' + hair.locks + '" fill="#012169"/>' : '') + '</g>';
    // 뒤로 넘어가는 머리
    if (hair.back) s += '<g' + tilt + '><path d="' + hair.back + '" fill="' + u('hr') + '"/>' + (hair.tie ? '<path class="avatar__tie" d="' + hair.tie + '"/>' : '') + '</g>';
    // 어깨와 목
    s += '<g' + build + '><path d="' + TORSO3 + '" fill="' + u('sk') + '"/><path d="' + NECK3 + '" fill="' + u('sk') + '"/></g>' +
      '<g' + build + '><g clip-path="' + u('bd') + '"><path d="M20 300V232C44 236 56 260 60 300Z" fill="' + sk[3] + '" opacity=".4"' + f('b6') + '/>' +
      '<ellipse cx="120" cy="200" rx="22" ry="11" fill="' + sk[3] + '" opacity=".62"' + f('b3') + '/>' +
      '<path d="M94 220Q107 226 116 223M146 220Q133 226 124 223" fill="none" stroke="' + sk[3] + '" stroke-opacity=".4" stroke-width="2" stroke-linecap="round"' + f('b1') + '/>' +
      '<path d="M150 217C170 224 188 231 198 242" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"' + f('b1') + '/>' +
      '<ellipse cx="188" cy="256" rx="9" ry="15" fill="#ffffff" opacity=".22"' + f('b6') + '/></g></g>';
    // 경기복
    s += '<g' + build + '><path d="' + KIT3 + '" fill="' + u('kt') + '"/>' +
      '<g clip-path="' + u('k3') + '"><rect class="drc-crew__stripe" x="0" y="279" width="240" height="4.5"/><rect class="avatar__band" x="0" y="286.5" width="240" height="16"/></g>' +
      '<path class="avatar__trim avatar__trim--3d" d="M98 214C101 232 109 243 120 243C131 243 139 232 142 214"/>' +
      '<path class="avatar__trim avatar__trim--3d avatar__trim--arm" d="M76 222C75 234 72 245 67 256C62 266 58 280 58 300M164 222C165 234 168 245 173 256C178 266 182 280 182 300"/></g>' +
      '<text class="avatar__crest avatar__crest--3d" x="120" y="269" text-anchor="middle">DRC</text>';
    // 머리
    s += '<g' + tilt + '>';
    if (hair.locks) s += '<path d="' + hair.locks + '" fill="' + u('hr') + '"/>';
    if (!hair.noEars) s += '<ellipse cx="71.5" cy="148" rx="7.5" ry="12" fill="' + u('sk') + '"/><ellipse cx="168.5" cy="148" rx="7.5" ry="12" fill="' + u('sk') + '"/>' +
      '<ellipse cx="72.6" cy="148" rx="3.4" ry="7" fill="' + sk[3] + '" opacity=".5"' + f('b1') + '/><ellipse cx="167.4" cy="148" rx="3.4" ry="7" fill="' + sk[3] + '" opacity=".4"' + f('b1') + '/>';
    s += '<path d="' + face + '" fill="' + u('sk') + '"/>' +
      '<g clip-path="' + u('fc') + '"><path d="M60 96H76C74 130 78 160 94 181C103 191 112 196 120 198V214H60Z" fill="' + sk[3] + '" opacity=".42"' + f('b6') + '/>' +
      '<path d="' + hair.front + '" transform="translate(0 6)" fill="#6b2f18" opacity=".34"' + f('b3') + '/>' +
      '<ellipse cx="146" cy="116" rx="15" ry="20" fill="#ffffff" opacity=".26"' + f('b6') + '/>' +
      '<ellipse cx="88" cy="164" rx="11" ry="7" fill="#ff7a66" opacity=".3"' + f('b3') + '/><ellipse cx="152" cy="164" rx="11" ry="7" fill="#ff7a66" opacity=".3"' + f('b3') + '/>' +
      '<path d="M73 132C73 158 83 177 99 189" fill="none" stroke="#a8e0ff" stroke-opacity=".6" stroke-width="4"' + f('b1') + '/></g>';
    // 이목구비: 눈과 눈썹은 한쪽을 그려 뒤집어 씁니다
    var eye = '<ellipse cx="98" cy="142" rx="17" ry="15" fill="' + sk[3] + '" opacity=".22"' + f('b3') + '/>' +
      '<path d="' + SCLERA3 + '" fill="' + u('sc') + '"/>' +
      '<g clip-path="' + u('ey') + '"><circle cx="100" cy="144.8" r="10.2" fill="' + u('ir') + '"/><circle cx="100" cy="144.8" r="10.2" fill="none" stroke="#150a05" stroke-opacity=".75" stroke-width="1.5"/>' +
      '<circle cx="100" cy="144.4" r="4.8" fill="#0c0705"/><path d="M82 148V128H116V143C108 135.5 94 134.5 82 148Z" fill="#2a1a2e" opacity=".32"' + f('b1') + '/></g>' +
      '<path d="' + (fem ? 'M83 146.6C84 135.6 93.5 130.2 102.5 130.8C110 131.4 114.8 137 114.4 145C112.8 139 108.6 135.6 102 134.8C94.6 134.2 88 138 85.6 146Z' : 'M83.6 146.4C85 136.8 93.5 132 102.5 132.4C110 133 114.2 138 114 145C112.6 139.4 108.6 136 102 135.2C94.6 134.6 88 138.4 85.6 146Z') + '" fill="#1a1218"/>' +
      (fem ? '<path d="M83 146.8C80.6 144.8 78.4 142 77 138.6C80 141 83.4 142.4 86.6 142.6Z" fill="#1a1218"/>' : '') +
      '<path d="M86.5 135.4C91.5 129.2 100 126.8 108.5 129.4" fill="none" stroke="' + sk[3] + '" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M87.5 151C92.5 156.4 103 157.6 110 152" fill="none" stroke="' + sk[3] + '" stroke-opacity=".4" stroke-width="1" stroke-linecap="round"/>' +
      (fem ? '<path d="M84 122.6C90 116.6 99 114.8 109 118.2L108.6 120.9C100 118.3 91 119.6 85 124.8Z" fill="' + hk[1] + '"/>'
        : '<path d="M82 123.4C88 116 99 113.6 110 117.6L109.4 121.8C100 118.8 90.5 120.2 83.6 126.6Z" fill="' + hk[1] + '"/>');
    s += '<g transform="translate(0 -3)"><g>' + eye + '</g><g' + MIRROR + '>' + eye + '</g>' +
      '<circle cx="103.8" cy="140.8" r="3.1" fill="#ffffff"/><circle cx="96.4" cy="149" r="1.5" fill="#ffffff" opacity=".75"/>' +
      '<circle cx="143.8" cy="140.8" r="3.1" fill="#ffffff"/><circle cx="136.4" cy="149" r="1.5" fill="#ffffff" opacity=".75"/>' +
      // 코
      '<path d="M115.5 148C114 156 112.4 161 113.4 166" fill="none" stroke="' + sk[3] + '" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"' + f('b1') + '/>' +
      '<ellipse cx="120.5" cy="165" rx="7.5" ry="5.6" fill="' + sk[0] + '" opacity=".55"' + f('b1') + '/>' +
      '<path d="M110.6 168C113.4 172.6 126.6 172.6 129.4 168C125.6 170.4 114.4 170.4 110.6 168Z" fill="' + sk[3] + '" opacity=".75"' + f('b1') + '/>' +
      '<ellipse cx="115.3" cy="168.8" rx="2.1" ry="1.2" fill="#6e2f1c" opacity=".55"/><ellipse cx="124.9" cy="168.8" rx="2.1" ry="1.2" fill="#6e2f1c" opacity=".5"/>' +
      '<ellipse cx="122.4" cy="162.6" rx="2.1" ry="1.5" fill="#ffffff" opacity=".7"/>';
    // 입
    s += open
      ? '<path d="M105.5 177.4Q120 181.4 134.5 177.4C132.6 188.8 126.6 193 120 193C113.4 193 107.4 188.8 105.5 177.4Z" fill="#5a1f24"/>' +
        '<ellipse cx="120" cy="190.4" rx="6.4" ry="2.6" fill="#d86a6a"/>' +
        '<path d="M108 178.4Q120 181.8 132 178.4C131.2 183.6 126 185.2 120 185.2C114 185.2 108.8 183.6 108 178.4Z" fill="#ffffff"/>' +
        '<path d="M105.5 177.4C111 174.6 116.2 174.4 120 175.8C123.8 174.4 129 174.6 134.5 177.4Q120 181.4 105.5 177.4Z" fill="' + lipU + '"/>' +
        '<path d="M107.4 187.6C111.6 192.4 116 193.6 120 193.6C124 193.6 128.4 192.4 132.6 187.6C130.4 194 125.4 196.2 120 196.2C114.6 196.2 109.6 194 107.4 187.6Z" fill="' + lipL + '"/>' +
        (fem ? '<ellipse cx="121.5" cy="194.6" rx="4" ry="1" fill="#ffffff" opacity=".4"/>' : '')
      : '<path d="M106.5 178.9C111.5 176 116.3 175.6 120 177C123.7 175.6 128.5 176 133.5 178.9Q120 186 106.5 178.9Z" fill="' + lipU + '"/>' +
        '<path d="M108.5 180.1Q120 186.2 131.5 180.1C129.6 187.6 125 190.4 120 190.4C115 190.4 110.4 187.6 108.5 180.1Z" fill="' + lipL + '"' + (fem ? '' : ' opacity=".7"') + '/>' +
        '<path d="M105 178.2Q120 186.4 135 178.2" fill="none" stroke="#7a2f2a" stroke-width="1.4" stroke-linecap="round"/>' +
        (fem ? '<ellipse cx="121.5" cy="186.6" rx="4.4" ry="1.4" fill="#ffffff" opacity=".45"/>' : '');
    s += '<path d="M103.4 175.6q1 1.8 2.4 2.2M136.6 175.6q-1 1.8-2.4 2.2" fill="none" stroke="' + sk[3] + '" stroke-opacity=".6" stroke-width="1.3" stroke-linecap="round"/>';
    if (look.glasses) {
      s += '<rect x="79.5" y="126" width="38" height="33" rx="13.5" fill="#ffffff" fill-opacity=".1" stroke="#1b1c2b" stroke-width="2.8"/>' +
        '<rect x="122.5" y="126" width="38" height="33" rx="13.5" fill="#ffffff" fill-opacity=".1" stroke="#1b1c2b" stroke-width="2.8"/>' +
        '<path d="M117.5 140q2.5-3 5 0M79.5 139l-8-2.4M160.5 139l8-2.4" fill="none" stroke="#1b1c2b" stroke-width="2.8" stroke-linecap="round"/>' +
        '<path d="M86 136l8-6M130 135l8-6M134 137l5-3.8" fill="none" stroke="#ffffff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/>';
    }
    s += '</g>';
    // 앞머리: 윤기와 결
    s += '<path d="' + hair.front + '" fill="' + u('hr') + '"/>' +
      '<g clip-path="' + u('hf') + '"><path d="' + hair.shine + '" fill="' + hk[0] + '" opacity=".85"' + f('b3') + '/>' +
      '<path d="' + hair.cuts + '" fill="none" stroke="' + hk[2] + '" stroke-opacity=".6" stroke-width="2.6" stroke-linecap="round"' + f('b1') + '/>' +
      '<path d="' + hair.ridges + '" fill="none" stroke="' + hk[0] + '" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"' + f('b1') + '/>' +
      '<path d="M66 150C60 120 66 92 82 74" fill="none" stroke="#a8e0ff" stroke-opacity=".35" stroke-width="5"' + f('b3') + '/></g>';
    if (hair.strands) s += '<path d="' + hair.strands + '" fill="none" stroke="' + hk[0] + '" stroke-opacity=".4" stroke-width="1.5" stroke-linecap="round"/>';
    // 콕스의 헤드셋
    if (look.mic) {
      s += '<rect x="163.5" y="136" width="10" height="22" rx="4.6" fill="#23252f"/><rect x="165.6" y="139" width="3" height="10" rx="1.5" fill="#ffffff" opacity=".35"/>' +
        '<path d="M170 154C172 176 158 187 141 187.5" fill="none" stroke="#23252f" stroke-width="3" stroke-linecap="round"/>' +
        '<ellipse cx="138" cy="187.4" rx="5.6" ry="4" fill="#23252f"/><ellipse cx="136.8" cy="186.2" rx="2" ry="1.1" fill="#ffffff" opacity=".4"/>';
    }
    return s + '</g>';
  }

  function crewCard(m, o) {
    o = o || {};
    var hidden = m.visibility === 'name';
    var meta = [cohortOf(m), seatName(m.seat)].join(' · ');
    var facts = '';
    function fact(label, lines) {
      if (!lines || !lines.length) return;
      facts += '<dt class="text-label">' + label + '</dt>' + lines.map(function (l) { return '<dd class="text-body-sm">' + l + '</dd>'; }).join('');
    }
    if (hidden) {
      fact('Rowing', (m.rowing || []).map(esc));
      facts += '<dt class="text-label">공개 범위</dt><dd class="text-body-sm">이름만 공개한 멤버입니다.</dd>';
    } else {
      fact('Now', (m.career && m.career.length ? m.career : (m.now ? [m.now] : [])).map(esc));
      fact('Education', (m.education || []).map(esc));
      fact('Rowing', (m.rowing || []).map(esc));
      fact('Honours', (m.honours || []).map(function (h) {
        var r = regattas[h.regatta];
        return '<a href="history.html#' + esc(h.regatta) + '">' + esc((r ? r.year + ' ' + r.name + ' ' : '') + h.event + ' ' + h.result) + '</a>';
      }));
    }
    return '<article class="drc-crew" data-flipped="false"' + (o.copy ? '' : ' id="' + esc(m.id) + '"') + ' data-status="' + esc(m.status) + '" data-side="' + esc(m.side || '') + '"' +
      ' data-search="' + esc([m.name, cohortOf(m), m.now, seatName(m.seat), m.role].filter(Boolean).join(' ').toLowerCase()) + '">' +
      '<div class="drc-crew__inner"><div class="drc-crew__face"><div class="drc-crew__art">' + avatar(m, o.copy ? '-copy' : '') +
      '</div><div class="drc-crew__body"><div class="crew-name"><' + (o.tag || 'h3') + ' class="heading-md">' + esc(m.name) + '</' + (o.tag || 'h3') + '>' +
      '<span class="drc-crew__status text-label">' + (m.status === 'ob' ? 'OB' : '재학생') + '</span></div>' +
      '<p class="drc-crew__meta text-body-sm">' + esc(meta) + '</p>' +
      '<p class="drc-crew__now text-body-sm">' + (hidden || !m.now ? '&nbsp;' : esc(m.now)) + '</p></div></div>' +
      '<div class="drc-crew__face drc-crew__face--back"><div class="drc-crew__back-name"><span class="drc-seat drc-seat--badge data-md">' + esc(m.seat) + '</span>' +
      '<p class="heading-md">' + esc(m.name) + '</p></div><dl class="drc-crew__facts">' + facts + '</dl></div></div>' +
      '<button class="drc-crew__toggle" type="button" aria-pressed="false" aria-label="' + esc(m.name) + ' 이력 보기"></button></article>';
  }

  /* ================================================================== 메인 */
  function initHome() {
    initDawn();

    var stats = $('.drc-stats');
    if (stats) DRC.StatBoard(stats);

    // 같은 대회, 두 척의 배
    // 재학생의 너클포어와 졸업생의 에이트가 저마다의 박자로 젓습니다.
    rowLoop($$('[data-rowboat]').map(function (svg) {
      var n = +svg.dataset.rowboat, draw = crewAbove(svg, n, { wide: n === 4 }), water = svg.closest('.proof__water');
      svg.style.width = (svg.viewBox.baseVal.width / 440 * 100) + '%';   // 두 배의 축척을 맞춥니다
      // 물결과 물살: 레인마다 캔버스를 하나씩 깔고, 이름표 쪽으로 갈수록 스러지게 합니다
      return { svg: svg, draw: draw, period: n === 4 ? 2900 : 2500,
        wash: water ? boatWash({ stage: water, boat: svg, geo: draw.geo, cls: 'proof__wash', under: true, fade: true, life: 320, gain: 1.3 }) : null };
    }));

    // 수상: 메달이 있는 대회만
    var won = D.regattas.filter(function (r) { return r.results.some(function (x) { return x.medal && x.medal !== 'none'; }); });
    function overall(r) { return r.results.filter(function (x) { return x.event === '종합' && x.medal === 'gold'; })[0]; }

    // 종합 우승한 해를 크게 세웁니다
    var peat = $('#peat');
    if (peat) {
      var wins = won.filter(overall);
      peat.hidden = !wins.length;
      peat.style.setProperty('--n', wins.length);
      peat.innerHTML = wins.map(function (r, i) {
        var label = overall(r).label.split('·').map(function (t) { return t.trim(); });
        return '<li style="--i:' + i + '"><a href="history.html#' + esc(r.id) + '">' +
          '<span class="peat__year drc-tnum">' + r.year + '</span>' +
          '<span class="peat__what">' + medal('gold', 1) + '<span class="heading-md">종합 ' + esc(label[0]) + '</span>' +
          (label[1] ? '<span class="peat__run">' + esc(label[1]) + '</span>' : '') + '</span>' +
          '<span class="peat__where text-body-sm">' + esc(r.name) + (r.venue ? ' · ' + esc(r.venue) : '') + '</span></a></li>';
      }).join('');
    }

    // 1·2·3위를 한 번씩 셉니다
    var tally = $('#honours-tally');
    if (tally) {
      var count = { gold: 0, silver: 0, bronze: 0 };
      won.forEach(function (r) { r.results.forEach(function (x) { if (x.medal in count) count[x.medal]++; }); });
      tally.setAttribute('aria-label', '1위 ' + count.gold + '번, 2위 ' + count.silver + '번, 3위 ' + count.bronze + '번');
      tally.innerHTML = [['gold', 1], ['silver', 2], ['bronze', 3]].filter(function (k) { return count[k[0]]; }).map(function (k) {
        return '<span class="tally__item" aria-hidden="true">' + medal(k[0], k[1]) + '<span class="tally__n data-lg drc-tnum">' + count[k[0]] + '</span></span>';
      }).join('');
    }

    // 기록: 해마다 한 줄, 누르면 DRC history의 그 대회로 갑니다
    var rows = $('#honours-rows');
    if (rows) {
      rows.outerHTML = won.map(function (r) {
        return '<a class="drc-honours__row' + (r.results.some(function (x) { return x.medal === 'gold'; }) ? ' is-gold' : '') + '" href="history.html#' + esc(r.id) + '">' +
          '<p class="drc-honours__year data-lg drc-tnum">' + r.year + '</p>' +
          '<div><p class="heading-md">' + esc(r.name) + '</p>' + (r.venue ? '<p class="drc-honours__venue text-body-sm">' + esc(r.venue) + '</p>' : '') + '</div>' +
          '<div class="drc-results">' + r.results.filter(function (x) { return x.medal !== 'none'; }).map(resultHTML).join('') + '</div></a>';
      }).join('');
    }

    // 선배들: 전체 공개를 고른 OB만
    var rail = $('#seniors');
    if (rail) {
      rail.innerHTML = D.members.filter(function (m) { return m.status === 'ob' && m.visibility === 'full'; }).slice(0, 9).map(function (m) { return crewCard(m); }).join('');
      DRC.CrewCard(rail);
      var nav = $$('[data-rail]');
      var edge = function () {
        var max = rail.scrollWidth - rail.clientWidth;
        nav.forEach(function (b) { b.disabled = +b.dataset.rail < 0 ? rail.scrollLeft < 4 : rail.scrollLeft > max - 4; });
      };
      nav.forEach(function (b) {
        b.addEventListener('click', function () {
          var card = rail.firstElementChild, step = card ? card.getBoundingClientRect().width + (parseFloat(getComputedStyle(rail).columnGap) || 0) : 240;
          var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          rail.scrollBy({ left: +b.dataset.rail * step * Math.max(1, Math.floor(rail.clientWidth / step) - 1), behavior: still ? 'auto' : 'smooth' });
        });
      });
      rail.addEventListener('scroll', edge, { passive: true });
      window.addEventListener('resize', edge);
      edge();
    }

    // 훈련: 한 주, 한 해
    var week = $('#week');
    if (week) {
      week.innerHTML = D.training.week.map(function (d) {
        return '<li data-kind="' + esc(d.kind) + '"><p class="week__day data-md">' + esc(d.day) + '</p><p class="week__kind text-body-sm">' + esc(d.kind) + '</p>' +
          '<p class="week__what text-body-sm">' + esc(d.what) + '</p>' + (d.note ? '<p class="week__note text-body-sm">' + esc(d.note) + '</p>' : '') + '</li>';
      }).join('');
    }
    var season = $('#season');
    if (season) {
      season.innerHTML = D.training.season.map(function (s) {
        return '<li><p class="season__when data-md">' + esc(s.when) + '</p><p class="text-body-sm"><strong class="heading-md">' + esc(s.what) + '</strong>' + esc(s.note) + '</p></li>';
      }).join('');
    }

    initSeatRow($('.seatrow'));
  }

  // 입부 밴드: 에이트의 아홉 자리 가운데 하나가 비어 있고, 그 자리가 입부 문의로 가는 링크입니다.
  function initSeatRow(root) {
    if (!root) return;
    var open = root.dataset.open || '3', seats = ['C', 'S', '7', '6', '5', '4', '3', '2', 'B'];
    var xs = seats.map(function (s, i) { return i === 0 ? 132 : 204 + (i - 1) * 62; });
    var L = xs[0] - 92, R = xs[8] + 122, w = R - L, h = 28;
    var g = '';
    seats.forEach(function (s, i) {
      if (i === 0) return;
      var x = xs[i], dir = (i - 1) % 2 === 0 ? -1 : 1, none = s === open;
      g += '<g class="seatrow__sweep" style="transform-origin:' + (x + 5) + 'px ' + (120 + dir * 24) + 'px;--d:' + (-dir) + '">' +
        '<line class="seatrow__oar' + (none ? ' seatrow__oar--none' : '') + '" x1="' + (x + 5) + '" y1="' + (120 + dir * 24) + '" x2="' + (x - 12) + '" y2="' + (120 + dir * 98) + '"/>' +
        '<line class="seatrow__blade' + (none ? ' seatrow__blade--none' : '') + '" x1="' + (x - 8.6) + '" y1="' + (120 + dir * 83) + '" x2="' + (x - 12) + '" y2="' + (120 + dir * 98) + '"/></g>';
    });
    g += '<path class="seatrow__hull" d="M' + L + ',120 C' + (L + w * 0.135) + ',' + (120 - h * 0.85) + ' ' + (L + w * 0.31) + ',' + (120 - h) + ' 400,' + (120 - h) +
      ' C' + (R - w * 0.31) + ',' + (120 - h) + ' ' + (R - w * 0.135) + ',' + (120 - h * 0.85) + ' ' + R + ',120' +
      ' C' + (R - w * 0.135) + ',' + (120 + h * 0.85) + ' ' + (R - w * 0.31) + ',' + (120 + h) + ' 400,' + (120 + h) +
      ' C' + (L + w * 0.31) + ',' + (120 + h) + ' ' + (L + w * 0.135) + ',' + (120 + h * 0.85) + ' ' + L + ',120Z"/>';
    var html = '<svg viewBox="0 0 800 240" aria-hidden="true">' + g + '</svg>';
    seats.forEach(function (s, i) {
      var left = 'left:' + (xs[i] / 8) + '%';
      html += s === open
        ? '<a class="drc-seat drc-seat--empty data-md" style="' + left + '" href="join.html#form" aria-label="' + seatName(s) + ' 자리가 비어 있습니다. 입부 문의로 가기">+</a>'
        : '<span class="drc-seat data-md" style="' + left + '" aria-hidden="true">' + s + '</span>';
    });
    root.innerHTML = html;
  }

  /* ================================================================== 멤버 페이지 */
  function initCrew() {
    var root = $('#crew-root');
    if (!root) return;
    var lead = D.members.filter(function (m) { return m.role && m.status === 'student'; });
    var students = D.members.filter(function (m) { return m.status === 'student'; });
    var obs = D.members.filter(function (m) { return m.status === 'ob'; }).sort(function (a, b) { return a.cohort - b.cohort; });
    var ORDER = { '부장': 0, '차장': 1, '주장': 2 };
    lead.sort(function (a, b) { return (ORDER[a.role] || 9) - (ORDER[b.role] || 9); });
    // OB 임원: 대표부터 직책 순서대로. 목록에 없는 직책은 맨 뒤에 둡니다.
    var OB_ORDER = ['대표', '총무', '훈련부장', '홍보부장', '계획부장'];
    function obRank(m) { var i = OB_ORDER.indexOf(m.role); return i < 0 ? OB_ORDER.length : i; }
    var obLead = obs.filter(function (m) { return m.role; }).sort(function (a, b) { return obRank(a) - obRank(b); });

    function group(id, eyebrow, title, body, count) {
      return '<section class="crew-group" id="' + id + '" data-reveal><div class="crew-group__head"><div>' +
        '<p class="drc-eyebrow text-label"><span class="drc-speed" aria-hidden="true"></span>' + eyebrow + '</p>' +
        '<h2 class="drc-heading heading-lg">' + title + '<span class="drc-dot">.</span></h2></div>' +
        '<p class="crew-group__count data-md drc-tnum">' + count + '</p></div>' + body + '</section>';
    }
    // 임원 묶음: 직책을 위에 적고, 아래 명단에 있는 카드를 한 장 더 놓습니다
    function leadGrid(list) {
      return '<div class="crew-grid crew-grid--lead">' + list.map(function (m) {
        return '<div><p class="crew-role text-label"><span class="drc-speed" aria-hidden="true"></span>' + esc(m.role) + '</p>' + crewCard(m, { copy: true }) + '</div>';
      }).join('') + '</div>';
    }
    // 순서: OB(임원 → 학번별 명단)가 먼저, 재학생(임원 → 명단)이 그다음입니다
    var html = '';
    if (obLead.length) html += group('ob-officers', 'OB officers', 'OB 임원', leadGrid(obLead), obLead.length + '명');
    var byCohort = '', last = null;
    obs.forEach(function (m) {
      if (m.cohort !== last) { byCohort += (last === null ? '' : '</div>') + '<p class="crew-cohort data-md drc-tnum">' + m.cohort + '학번</p><div class="crew-grid">'; last = m.cohort; }
      byCohort += crewCard(m);
    });
    html += group('ob', 'Old boys &amp; girls', 'OB 크루', byCohort + (obs.length ? '</div>' : ''), obs.length + '명');
    html += group('officers', 'Student officers · 2026', '재학생 임원', leadGrid(lead), lead.length + '명');
    html += group('students', 'Current crew', '재학생 크루',
      '<div class="crew-grid">' + students.map(function (m) { return crewCard(m); }).join('') + '</div>', students.length + '명');
    html += '<p class="crew-empty text-lead" hidden>조건에 맞는 멤버가 없습니다.</p>';
    root.innerHTML = html;
    DRC.CrewCard(root);

    // 필터: 구분 · 자리 · 검색
    var state = { status: '', side: '', q: '' };
    function apply() {
      var shown = 0;
      $$('.drc-crew', root).forEach(function (card) {
        var on = (!state.status || card.dataset.status === state.status) && (!state.side || card.dataset.side === state.side) &&
          (!state.q || card.dataset.search.indexOf(state.q) >= 0);
        (card.parentNode.classList.contains('crew-grid') ? card : card.parentNode).hidden = !on;
        if (on) shown++;
      });
      $$('.crew-grid', root).forEach(function (grid) {
        var any = [].some.call(grid.children, function (c) { return !c.hidden; });
        grid.hidden = !any;
        var label = grid.previousElementSibling;
        if (label && label.classList.contains('crew-cohort')) label.hidden = !any;
      });
      $$('.crew-group', root).forEach(function (g) { g.hidden = !$$('.crew-grid', g).some(function (x) { return !x.hidden; }); });
      $('.crew-empty', root).hidden = shown > 0;
    }
    $$('.filters [data-filter]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var key = chip.dataset.filter;
        state[key] = chip.dataset.value || '';
        $$('.filters [data-filter="' + key + '"]').forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
        apply();
      });
    });
    var search = $('#crew-search');
    if (search) search.addEventListener('input', function () { state.q = search.value.trim().toLowerCase(); apply(); });

    // 크루 시트에서 넘어온 경우(crew.html#id): 그 사람의 카드로 가서 표시합니다.
    function target() {
      var id = decodeURIComponent(location.hash.slice(1)), card = id && document.getElementById(id);
      $$('.drc-crew.is-target', root).forEach(function (c) { c.classList.remove('is-target'); });
      if (card && card.classList.contains('drc-crew')) {
        card.classList.add('is-target');
        card.scrollIntoView({ block: 'center' });
      }
    }
    window.addEventListener('hashchange', target);
    if (location.hash) setTimeout(target, 60);
  }

  /* ================================================================== 그림: 위에서 본 물결과 물살 (DRC history의 코스, 메인의 두 척의 배) */
  // 위에서 본 물을 캔버스에 그립니다. 블레이드가 물에 닿은 자리에서 작은 물결이 일고, 물을 밀고 지나간 길에는 거품 띠가,
  // 물에서 나온 자리에는 소용돌이와 파문이 남아 뒤로 흘러가며 퍼지고 스러집니다. 선미 뒤로는 잔물결이 깃털처럼 벌어지는 물살이 남습니다.
  // 좌표는 배 그림(crewAbove)과 같고, 그리는 것은 모두 저어 온 횟수(t)의 함수라서 되감으면 물도 그대로 되돌아갑니다.
  // o: { stage(물이 펼쳐지는 곳: 캔버스의 왼쪽 끝과 폭), boat(배 그림), geo(crewAbove의 치수), cls(캔버스의 클래스),
  //      under(참이면 배의 부모 안에서 맨 아래에 깝니다), fade(참이면 배 뒤쪽으로 갈수록 스러지게 합니다),
  //      life(파문이 스러지기까지 흘러가는 거리, 기본 230칸), gain(밝기, 기본 1) }
  function boatWash(o) {
    var g = o.geo, RAD = Row.RAD, TAU = Math.PI * 2, smooth = Row.smooth, lerp = Row.lerp, DRIVE = Row.DRIVE;
    var canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    canvas.className = o.cls || 'course-wash';
    canvas.setAttribute('aria-hidden', 'true');
    var host = o.boat.parentNode;
    host.insertBefore(canvas, o.under ? host.firstChild : o.boat);
    var u = 0, dpr = 1, ox = 0, oy = 0, thick = 1, last = null;
    var LIFE = o.life || 230;           // 파문이 다 스러지기까지 뒤로 흘러가는 거리(그림의 칸)
    var GAIN = o.gain || 1;             // 밝기: 물빛이 밝은 곳에서는 조금 더 또렷하게 그립니다
    var FOAM = 0.85;                    // 거품 띠가 남아 있는 동안(스트로크)
    var K = g.out - g.blade * 0.55;     // 노걸이에서 블레이드 가운데까지
    var NS = 12, path = [], j;
    // 드라이브 동안 블레이드 가운데가 지나는 자리(노걸이 기준). p가 0이면 캐치, 1이면 피니시.
    function blade(p) {
      var a = lerp(Row.CATCH, -Row.FINISH, smooth(p)) * RAD;
      return { x: K * Math.sin(a), y: g.pin + K * Math.cos(a), p: p };
    }
    for (j = 0; j < NS; j++) path.push(blade(j / (NS - 1)));

    function rnd(a, b) { var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }
    function rgba(rgb, al) { al *= GAIN; return 'rgba(' + rgb + ',' + (al < 0 ? 0 : al > 1 ? 1 : al).toFixed(3) + ')'; }
    var FOAMY = '244,251,255', LIGHT = '226,245,255', PALE = '176,220,246', DEEP = '2,18,42';

    function size() {
      var s = o.stage.getBoundingClientRect(), b = o.boat.getBoundingClientRect(), hr = host.getBoundingClientRect();
      if (!b.width) return;
      u = b.width / g.width;
      thick = Math.min(1.5, Math.max(1, 1.2 / u));     // 배가 작게 그려지는 곳에서는 선이 너무 가늘어지지 않게 합니다
      var pad = 12 * u, w = Math.min(s.width, b.right - s.left + 24 * u), h = b.height + pad * 2;   // 물길 위아래로 조금 넘겨 그립니다
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.style.cssText = 'left:' + (s.left - hr.left - host.clientLeft).toFixed(1) + 'px;top:' + (b.top - hr.top - host.clientTop - pad).toFixed(1) + 'px;width:' + w.toFixed(1) + 'px;height:' + h.toFixed(1) + 'px';
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ox = b.left - s.left;
      oy = pad;
      if (last) paint.apply(null, last);            // 크기를 바꾸면 캔버스가 비워집니다: 마지막 장면을 다시 그립니다
    }

    // 고르지 않은 둥근 물결 하나. seed마다 모양이 다르고, 흘러가면서(turn) 천천히 일그러집니다.
    function ring(x, y, r, seed, turn) {
      var a1 = rnd(seed, 1) * TAU + turn, a2 = rnd(seed, 2) * TAU - turn * 0.7, a3 = rnd(seed, 3) * TAU + turn * 1.3, q, th, rr;
      ctx.beginPath();
      for (q = 0; q < 36; q++) {
        th = q / 36 * TAU;
        rr = r * (1 + 0.034 * Math.sin(2 * th + a1) + 0.022 * Math.sin(3 * th + a2) + 0.012 * Math.sin(5 * th + a3));
        if (q) ctx.lineTo(x + Math.cos(th) * rr * 1.06, y + Math.sin(th) * rr * 0.94);
        else ctx.moveTo(x + Math.cos(th) * rr * 1.06, y + Math.sin(th) * rr * 0.94);
      }
      ctx.closePath();
    }
    // 둘레를 따라 밝기가 달라지는 선. 빛은 왼쪽 위에서 옵니다: 물결의 그쪽 마루가 밝고(away면 반대쪽), 돌아가며 끊기듯 스러집니다.
    var SUN = -2.3;
    function arcInk(x, y, seed, al, rgb, away) {
      if (!ctx.createConicGradient) return rgba(rgb, al * 0.5);
      var gr = ctx.createConicGradient(SUN + (away ? Math.PI : 0) + (rnd(seed, 4) - 0.5) * 1.1, x, y), q, lit;
      for (q = 0; q <= 12; q++) {
        lit = Math.pow(0.5 + 0.5 * Math.cos(q / 12 * TAU), 1.7);
        gr.addColorStop(q / 12, rgba(rgb, al * (0.05 + 0.95 * lit) * (q % 12 ? 0.7 + 0.5 * rnd(seed, 10 + q) : 1)));
      }
      return gr;
    }

    // 한 자루의 노가 스트로크 한 번에 남기는 것. age: 그 스트로크의 캐치 뒤로 지난 스트로크 수, run: 한 스트로크에 물이 흘러가는 거리.
    function puddle(k, i, age, run, xmin) {
      var d = i % 2 ? 1 : -1, X = g.x1 + i * g.step, seed = k * 8 + i + 1, q, f, al, gr, pt, x, y;

      // 1) 물에 닿는 순간: 캐치 자리에서 작은 물결이 빠르게 퍼집니다
      if (age < 0.36) {
        f = Math.sqrt(age / 0.36);
        al = smooth(age / 0.03) * Math.pow(1 - age / 0.36, 1.6);
        x = X + path[0].x - age * run + 1.5;
        y = g.cy + d * (path[0].y - 1);
        ring(x, y, 1.5 + 8.5 * f, seed + 0.5, 0);
        ctx.lineWidth = thick * (1.1);
        ctx.strokeStyle = arcInk(x, y, seed + 0.6, al * 0.3, DEEP, true);
        ctx.stroke();
        ctx.lineWidth = thick * (0.7);
        ctx.strokeStyle = arcInk(x, y, seed + 0.5, al * 0.9, FOAMY);
        ctx.stroke();
        ctx.lineWidth = thick * (0.5);
        ctx.strokeStyle = arcInk(x, y, seed + 0.7, al * 0.55, LIGHT);
        ring(x, y, 0.8 + 4.4 * f, seed + 0.7, 0);
        ctx.stroke();
      }

      // 2) 물을 미는 동안: 블레이드가 지나간 길에 거품 띠가 남고, 뒤로 흘러가며 퍼지고 스러집니다
      if (age < DRIVE + FOAM) {
        var upto = Math.min(1, age / DRIVE), pts = [], stops = [], sp, since;
        for (q = 0; q < NS; q++) {
          pt = path[q].p >= upto ? blade(upto) : path[q];       // 마지막 점은 지금 블레이드가 있는 자리
          since = age - pt.p * DRIVE;                           // 이 자리를 지난 뒤로 흐른 시간
          f = 1 - since / FOAM;
          pts.push({ x: X + pt.x - since * run, y: g.cy + d * pt.y });
          stops.push(f > 0 ? Math.pow(f, 1.7) * (0.3 + 0.7 * Math.sin(Math.PI * pt.p)) : 0);
          if (pt.p >= upto) break;
        }
        var a0 = pts[0], a1 = pts[pts.length - 1], len = Math.sqrt((a1.x - a0.x) * (a1.x - a0.x) + (a1.y - a0.y) * (a1.y - a0.y));
        if (pts.length > 1 && len > 0.5) {
          ctx.beginPath();
          ctx.moveTo(a0.x, a0.y);
          for (q = 1; q < pts.length; q++) ctx.lineTo(pts[q].x, pts[q].y);
          var spread = 1 + 0.7 * Math.min(1, Math.max(0, age - DRIVE) / FOAM);
          [[4.6 * spread, 0.16, PALE], [1.5 * spread, 0.6, FOAMY]].forEach(function (pass) {
            gr = ctx.createLinearGradient(a0.x, a0.y, a1.x, a1.y);
            for (sp = 0; sp < stops.length; sp++) gr.addColorStop(sp / (stops.length - 1), rgba(pass[2], stops[sp] * pass[1]));
            ctx.lineWidth = thick * (pass[0]);
            ctx.strokeStyle = gr;
            ctx.stroke();
          });
        }
      }

      // 3) 물에서 나온 자리: 소용돌이가 풀리며 파문이 퍼져 나갑니다
      var out = age - DRIVE;
      if (out <= 0) return;
      var D = out * run;
      if (D >= LIFE) return;
      var end = path[NS - 1], R = 3 + 11.5 * (1 - Math.exp(-D / 62)) + 0.032 * D;
      var cx = X + end.x - D + (rnd(seed, 6) - 0.5) * 7, cy = g.cy + d * (end.y + (rnd(seed, 7) - 0.5) * 4);
      if (cx + R * 1.6 < xmin) return;
      var fade = smooth(D / 5) * Math.pow(1 - D / LIFE, 1.5), turn = D * 0.012;
      // 흐트러진 물: 고리 안쪽이 밝게 뜨고, 갓 생긴 소용돌이의 한가운데는 물이 패여 어둡습니다
      gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.2);
      var young = Math.exp(-D / 40);
      gr.addColorStop(0, rgba(DEEP, 0.3 * young * fade));
      gr.addColorStop(0.16, rgba('206,238,255', (0.05 + 0.1 * young) * fade));
      gr.addColorStop(0.46, rgba('206,238,255', (0.13 + 0.17 * young) * fade));
      gr.addColorStop(0.78, rgba(PALE, (0.06 + 0.05 * young) * fade));
      gr.addColorStop(1, rgba(PALE, 0));
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.2, 0, TAU);
      ctx.fill();
      // 파문: 빛을 받는 쪽 마루는 밝고 반대쪽은 그늘집니다. 안쪽 잔물결은 곧 잦아들고, 바깥으로 옅은 고리가 번져 나갑니다.
      ring(cx, cy, R, seed, turn);
      ctx.lineWidth = thick * (1.5);
      ctx.strokeStyle = arcInk(cx, cy, seed + 0.2, 0.42 * fade, DEEP, true);
      ctx.stroke();
      ctx.lineWidth = thick * (1 - 0.35 * D / LIFE);
      ctx.strokeStyle = arcInk(cx, cy, seed, 0.85 * fade, FOAMY);
      ctx.stroke();
      var inner = fade * (1 - smooth((D - 45) / 75));
      if (inner > 0.01) {
        ring(cx, cy, R * 0.56, seed + 0.4, -turn);
        ctx.lineWidth = thick * (1.1);
        ctx.strokeStyle = arcInk(cx, cy, seed + 0.3, 0.3 * inner, DEEP, true);
        ctx.stroke();
        ctx.lineWidth = thick * (0.65);
        ctx.strokeStyle = arcInk(cx, cy, seed + 0.4, 0.6 * inner, LIGHT);
        ctx.stroke();
      }
      if (D > 30) {
        ctx.lineWidth = thick * (0.55);
        ctx.strokeStyle = arcInk(cx, cy, seed + 0.6, 0.36 * fade * smooth((D - 30) / 40), LIGHT);
        ring(cx, cy, R * 1.48, seed + 0.6, turn * 0.6);
        ctx.stroke();
      }
      // 소용돌이: 막 나온 자리에서 감겨 있다가 풀립니다
      if (out < 0.95) {
        f = 1 - out / 0.95;
        var arm, part, s, th, rr;
        for (arm = 0; arm < 2; arm++) {
          for (part = 0; part < 3; part++) {          // 안쪽이 굵고 밝고, 바깥으로 풀리며 가늘어집니다
            ctx.lineWidth = thick * (1.1 - 0.3 * part);
            ctx.strokeStyle = rgba(FOAMY, (0.78 - 0.22 * part) * f * f * smooth(D / 3));
            ctx.beginPath();
            for (q = part * 7; q <= part * 7 + 7; q++) {
              s = q / 21;
              th = rnd(seed, 8) * TAU + arm * Math.PI - d * (s * (1.05 + 0.3 * arm) * TAU + out * 4.5);
              rr = R * (0.52 - 0.12 * arm) * (0.3 + 0.7 * s);
              if (q > part * 7) ctx.lineTo(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr); else ctx.moveTo(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr);
            }
            ctx.stroke();
          }
        }
      }
      // 거품 알갱이
      if (out < 1.1) {
        f = 1 - out / 1.1;
        ctx.fillStyle = rgba('248,253,255', 0.8 * f * f);
        ctx.beginPath();
        for (q = 0; q < 6; q++) {
          var an = rnd(seed, 20 + q) * TAU, rad = R * (0.25 + 0.8 * rnd(seed, 30 + q)), fr = 0.3 + 0.5 * rnd(seed, 40 + q);
          x = cx + Math.cos(an) * rad;
          y = cy + Math.sin(an) * rad;
          ctx.moveTo(x + fr, y);
          ctx.arc(x, y, fr, 0, TAU);
        }
        ctx.fill();
      }
    }

    // 선미 뒤의 물살과 선수의 물결. W: 세기(0–1), flow: 지금까지 물이 흘러간 거리.
    function drawWake(W, flow) {
      var xs = g.stern + 1.5, cy = g.cy, Lw = 110 + 170 * W, q, s, al, gr;
      function hw(s) { return 1 + 2.4 * (1 - Math.exp(-s / 22)) + 0.07 * s; }                    // 물살의 반폭
      function env(s) { return smooth(s / 12) * Math.pow(Math.max(0, 1 - s / Lw), 1.25); }       // 선미에서 일어나 뒤로 갈수록 스러집니다
      // 잔잔해진 띠: 배가 지나간 자리의 물이 밝게 남고, 가장자리는 물을 따라 굽이칩니다
      [1, 0.6, 0.28].forEach(function (k) {
        gr = ctx.createLinearGradient(xs, 0, xs - Lw, 0);
        gr.addColorStop(0, rgba('190,228,252', 0));
        gr.addColorStop(0.07, rgba('190,228,252', 0.12 * W));
        gr.addColorStop(1, rgba('190,228,252', 0));
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(xs, cy);
        for (s = 0; s <= Lw; s += 8) ctx.lineTo(xs - s, cy - hw(s) * k * (1 + 0.14 * Math.sin((s - flow) * 0.085 + k * 5)));
        for (s = Lw; s >= 0; s -= 8) ctx.lineTo(xs - s, cy + hw(s) * k * (1 + 0.14 * Math.sin((s - flow) * 0.07 + k * 9 + 2)));
        ctx.closePath();
        ctx.fill();
      });
      // 선미 바로 뒤에서 끓어오르는 물
      gr = ctx.createRadialGradient(xs - 3, cy, 0, xs - 3, cy, 9);
      gr.addColorStop(0, rgba(FOAMY, 0.26 * W));
      gr.addColorStop(1, rgba(FOAMY, 0));
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(xs - 3, cy, 9, 0, TAU);
      ctx.fill();
      // 선미가 가른 자리: 가운데에 거품 줄이 짧게 남습니다
      [[0, 46, 0.5, 0.8], [-1.1, 30, 0.3, 0.5], [1.2, 34, 0.3, 0.5]].forEach(function (c) {
        gr = ctx.createLinearGradient(xs, 0, xs - c[1] * (0.6 + 0.4 * W), 0);
        gr.addColorStop(0, rgba(FOAMY, 0));
        gr.addColorStop(0.12, rgba(FOAMY, c[2] * W));
        gr.addColorStop(1, rgba(FOAMY, 0));
        ctx.strokeStyle = gr;
        ctx.lineWidth = thick * (c[3]);
        ctx.beginPath();
        ctx.moveTo(xs, cy + c[0] * 0.3);
        ctx.quadraticCurveTo(xs - c[1] * 0.5, cy + c[0] * 1.6 + Math.sin(flow * 0.11 + c[0]) * 0.5, xs - c[1], cy + c[0] * 2.4);
        ctx.stroke();
      });
      // 물결의 결: 물에 남은 가는 줄들이 뒤로 흘러갑니다
      for (q = 0; q < 34; q++) {
        s = ((q * 53.7 + rnd(q, 1) * 40 + flow) % 300 + 300) % 300;
        if (s >= Lw) continue;
        al = env(s) * W * (0.22 + 0.5 * rnd(q, 2));
        var y = cy + (rnd(q, 3) - 0.5) * 2 * hw(s) * 0.9, len = 5 + 11 * rnd(q, 4);
        ctx.strokeStyle = rgba(LIGHT, al);
        ctx.lineWidth = thick * (0.4 + 0.45 * rnd(q, 5));
        ctx.beginPath();
        ctx.moveTo(xs - s, y);
        ctx.quadraticCurveTo(xs - s - len * 0.5, y + (rnd(q, 6) - 0.5) * 1.6, xs - s - len, y + (rnd(q, 7) - 0.5) * 1.2);
        ctx.stroke();
      }
      // 가로지르는 잔물결: 선미에서 생겨 뒤로 밀려나며 넓어집니다
      var SP2 = 13, base2 = Math.floor(flow * 0.75 / SP2), ph2 = flow * 0.75 - base2 * SP2;
      for (q = 0, s = ph2; s < Lw * 0.85; s += SP2, q++) {
        var h = hw(s) * (0.62 + 0.3 * rnd(base2 - q, 3));
        ctx.strokeStyle = rgba(LIGHT, env(s) * W * 0.32);
        ctx.lineWidth = thick * (0.5);
        ctx.beginPath();
        ctx.moveTo(xs - s, cy - h);
        ctx.quadraticCurveTo(xs - s - h * 0.9 - 1, cy + (rnd(base2 - q, 4) - 0.5) * h * 0.5, xs - s, cy + h);
        ctx.stroke();
      }
      // 깃털처럼 벌어지는 물결: 양쪽이 조금씩 어긋나고, 하나하나 길이와 밝기가 다릅니다
      var SP = 17;
      [-1, 1].forEach(function (e) {
        var fl = flow * 0.75 + (e > 0 ? SP * 0.45 : 0), base = Math.floor(fl / SP), n = 0, id, x0, y0, x1, y1, lng;
        for (s = fl - base * SP; s < Lw; s += SP, n++) {
          id = base - n;                                         // 물결마다 고유한 번호: 밀려나는 동안 모양이 바뀌지 않습니다
          al = env(s) * W * (0.46 + 0.42 * rnd(id, e));
          if (al < 0.01) continue;
          lng = 0.8 + 0.5 * rnd(id, e + 2);
          x0 = xs - s * 0.8;
          y0 = cy + e * (0.6 + 0.05 * s);
          x1 = xs - s * (0.8 + 0.32 * lng) - 5 * lng;
          y1 = cy + e * (0.6 + 0.05 * s + (1.6 + 0.15 * s) * lng);
          gr = ctx.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, rgba(LIGHT, 0));
          gr.addColorStop(0.68, rgba(LIGHT, al));
          gr.addColorStop(1, rgba(LIGHT, al * 0.15));
          ctx.strokeStyle = gr;
          ctx.lineWidth = thick * (0.55 + 0.004 * s);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.quadraticCurveTo((x0 + x1) / 2 + 2, (y0 + y1) / 2 + e * (1 + 0.035 * s), x1, y1);
          ctx.stroke();
        }
      });
      // 선수가 물을 가르며 양옆으로 내보내는 물결
      var xb = g.bow + 0.6;
      [-1, 1].forEach(function (e) {
        [0, 1].forEach(function (m) {
          var len = m ? 60 : 96, far = g.half + (m ? 4.5 : 9.5);
          gr = ctx.createLinearGradient(xb, 0, xb - len, 0);
          gr.addColorStop(0, rgba(LIGHT, 0));
          gr.addColorStop(0.16, rgba(LIGHT, (m ? 0.34 : 0.5) * W));
          gr.addColorStop(1, rgba(LIGHT, 0));
          ctx.strokeStyle = gr;
          ctx.lineWidth = thick * (m ? 0.5 : 0.75);
          ctx.setLineDash(m ? [9, 7] : []);
          ctx.lineDashOffset = -flow * 0.8;
          ctx.beginPath();
          ctx.moveTo(xb - 3, cy + e * 0.8);
          ctx.quadraticCurveTo(xb - len * 0.42, cy + e * (g.half + (far - g.half) * 0.25), xb - len, cy + e * far);
          ctx.stroke();
        });
      });
      ctx.setLineDash([]);
    }

    // t: 저어 온 횟수(소수 부분이 지금 스트로크의 위상), runPx: 한 스트로크에 물이 흘러가는 거리(px), wake: 물살의 세기(0–1),
    // skip(k): k번째 스트로크를 젓지 않았으면 참, first: 맨 처음 스트로크의 번호(주지 않으면 그 전부터 저어 온 것으로 봅니다).
    function paint(t, runPx, wake, skip, first) {
      last = [t, runPx, wake, skip, first];
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!u) return;
      ctx.setTransform(dpr * u, 0, 0, dpr * u, dpr * ox, dpr * oy);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var run = runPx / u, k, i;
      if (wake > 0.005) drawWake(wake, t * run);
      for (k = Math.max(first == null ? -Infinity : first, Math.floor(t - LIFE / run - 1.2)); k <= Math.floor(t); k++) {
        if (skip && skip(k)) continue;
        for (i = 0; i < g.n; i++) puddle(k, i, t - k, run, -ox / u - 4);
      }
      // 배 뒤쪽(캔버스의 왼쪽 끝)으로 갈수록 스러집니다: 그 자리에 놓인 글씨를 가리지 않습니다
      if (o.fade && ox > 1) {
        var gr = ctx.createLinearGradient(0, 0, ox, 0);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(0.55, 'rgba(0,0,0,0.3)');
        gr.addColorStop(1, '#000');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, canvas.width / dpr + 1, canvas.height / dpr + 1);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    size();
    window.addEventListener('load', size);
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(o.boat);   // 배 그림의 크기가 바뀌면 물도 따라갑니다
    return { paint: paint, size: size };
  }

  /* ================================================================== DRC history */
  function initHistory() {
    var courseEl = $('.drc-course');
    if (!courseEl) return;
    var course = D.course.map(function (c) {
      return { y: c.y, quiet: c.quiet, events: c.events.map(function (e) {
        return { n: e.n, r: e.r, m: e.m, id: hasCrew(regattas[e.regatta]) ? e.regatta : undefined };
      }) };
    });
    DRC.HistoryCourse(courseEl, course);
    courseEl.addEventListener('drc:regatta', function (e) { openSheet(e.detail.id); });

    // 연도가 바뀔 때: 큰 숫자가 굴러 들어오고, 우승한 해는 금빛, 멈춘 구간은 흐리게. 옆에는 창단 몇 년째인지 적습니다.
    var yearEl = $('.drc-course__year', courseEl), eyebrow = $('.drc-course__head .drc-eyebrow', courseEl);
    var since = document.createElement('span'), first = parseInt(D.course[0].y, 10), lastIdx = -1;
    since.className = 'course-since';
    since.lang = 'ko';
    eyebrow.appendChild(since);
    function mark() {
      var idx = D.course.findIndex(function (c) { return c.y === yearEl.textContent; });
      if (idx < 0 || idx === lastIdx) return;
      var c = D.course[idx], span = /(\d{4})\D+(\d{2,4})/.exec(c.y), a = parseInt(c.y, 10);
      var b = span ? (span[2].length === 2 ? Math.floor(a / 100) * 100 + +span[2] : +span[2]) : a;
      since.textContent = idx === 0 ? '창단 원년' : '창단 ' + (a - first + 1) + (b > a ? '–' + (b - first + 1) : '') + '년째';
      courseEl.classList.toggle('is-quiet', !!c.quiet);
      courseEl.classList.toggle('is-gold', c.events.some(function (e) { return e.m && e.m[0] === 'gold'; }));
      if (lastIdx >= 0) {
        yearEl.style.setProperty('--roll', idx > lastIdx ? '14%' : '-14%');
        yearEl.classList.remove('is-roll');
        void yearEl.offsetWidth;
        yearEl.classList.add('is-roll');
      }
      lastIdx = idx;
    }
    new MutationObserver(mark).observe(yearEl, { childList: true, characterData: true, subtree: true });
    mark();

    // 배와 물, 레일: 스크롤한 만큼 배가 젓고, 지나온 만큼(--p) 연도 레일이 채워집니다.
    var boatEl = $('.drc-course__boat', courseEl), track = $('.drc-course__track', courseEl), stage = $('.drc-course__stage', courseEl);
    // 배: 위에서 본 에이트. 스크롤 150px이 한 스트로크이고, 활동이 멈춘 구간에서는 노를 뻗고 쉽니다.
    var STROKE_PX = 150, GAP = 420, travel = (course.length - 1) * GAP + 120;   // 코스의 치수는 drc.js의 HistoryCourse와 같습니다
    var rowCrew = crewAbove(boatEl, 8), still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function scrollSpan() { return Math.max(1, track.offsetHeight - stage.offsetHeight); }
    // 물: 노가 지나간 자리의 파문과 선미 뒤의 물살. 움직임을 줄인 환경에서는 그리지 않습니다.
    var wash = still ? null : boatWash({ stage: stage, boat: boatEl, geo: rowCrew.geo });
    function quietAt(off) { return !!course[Math.min(course.length - 1, Math.floor((off + 1) / GAP))].quiet; }   // 코스의 이 지점이 쉬는 구간인지
    var lastY = window.pageYOffset, st = 0, v = 0, wake = 0, raf = 0, reach = 1 + 120 / ((course.length - 1) * GAP);   // 마지막 해에 닿는 지점까지를 1로 봅니다
    // v는 스크롤의 빠르기(0–1)로, 멈추면 잦아듭니다. 물살(wake)은 빠를수록 길고 또렷해지고, 쉬는 구간에서는 스러집니다.
    function frame() {
      raf = 0;
      v = v * 0.9 < 0.02 ? 0 : v * 0.9;
      var want = courseEl.classList.contains('is-quiet') ? 0 : Math.min(1, st / 160) * (0.5 + 0.5 * v);
      wake = Math.abs(want - wake) < 0.004 ? want : wake + (want - wake) * 0.16;
      if (wash) {
        var slip = travel / scrollSpan();           // 스크롤 1px에 코스가 흘러가는 양(px)
        wash.paint(st / STROKE_PX, STROKE_PX * slip, wake, function (k) { return quietAt(k * STROKE_PX * slip); }, 0);   // 쉬는 구간에서는 젓지 않습니다
      }
      if (v > 0 || wake !== want) raf = requestAnimationFrame(frame);
    }
    function moving() {
      var y = window.pageYOffset, total = scrollSpan();
      st = Math.min(total, Math.max(0, -track.getBoundingClientRect().top));
      courseEl.style.setProperty('--p', Math.min(1, st / total * reach).toFixed(4));
      rowCrew(still || courseEl.classList.contains('is-quiet') ? null : (st / STROKE_PX) % 1);
      courseEl.classList.toggle('is-moving', y > 60);
      v = Math.min(1, Math.max(v, Math.abs(y - lastY) / 45));
      lastY = y;
      if (!raf) raf = requestAnimationFrame(frame);
    }
    window.addEventListener('scroll', moving, { passive: true });
    window.addEventListener('resize', function () { if (wash) wash.size(); moving(); });
    moving();

    // 코스 아래의 글로 된 기록
    var records = $('#records');
    if (records) {
      records.innerHTML = D.course.map(function (c) {
        var year = parseInt(c.y, 10);
        var races = D.regattas.filter(function (r) { return !c.quiet && r.year === year; });
        var body = '';
        if (c.title) body += '<h3 class="heading-lg">' + esc(c.title) + '</h3>';
        if (c.story) body += '<p class="record-year__story text-body">' + esc(c.story) + '</p>';
        if (c.link) body += '<p class="record-source text-body-sm">출처 · <a href="' + esc(c.link.url) + '" target="_blank" rel="noopener">' + esc(c.link.label) + '</a></p>';
        races.forEach(function (r) {
          body += '<article class="drc-race" id="r-' + esc(r.id) + '"><div>' +
            '<p class="drc-race__meta text-label"><span>' + esc(r.date) + '</span>' + (r.en ? '<span>' + esc(r.en) + '</span>' : '') + '</p>' +
            '<h3 class="heading-lg">' + esc(r.name) + '</h3>' +
            (r.results.length ? '<div class="drc-results">' + r.results.map(resultHTML).join('') + '</div>' : '') +
            '<p class="record-year__story text-body" style="margin-top:var(--space-3)">' + esc(r.story) + '</p>' +
            (r.source ? '<p class="record-source text-body-sm" style="margin-top:var(--space-3)">출처 · <a href="' + esc(r.source.url) + '" target="_blank" rel="noopener">' + esc(r.source.label) + '</a></p>' : '') +
            '</div><div class="drc-race__side">' + (hasCrew(r)
              ? '<button class="drc-button drc-button--quiet text-button" type="button" data-sheet="' + esc(r.id) + '">크루 보기</button>'
              : '<p class="drc-race__wait text-body-sm">크루 명단을 찾고 있습니다. <a href="join.html#ob">알려 주기</a></p>') + '</div></article>';
        });
        return '<section class="record-year' + (c.quiet ? ' record-year--quiet' : '') + '" id="y-' + esc(c.y) + '" data-reveal>' +
          '<p class="record-year__y display-numeral drc-tnum">' + esc(c.y) + '</p><div class="record-year__body">' + body + '</div></section>';
      }).join('');
      records.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-sheet]');
        if (btn) openSheet(btn.dataset.sheet);
      });
    }

    // history.html#2018-univ-13 처럼 대회 id로 들어오면 그 크루 시트를 엽니다.
    function fromHash() {
      var id = decodeURIComponent(location.hash.slice(1)), r = regattas[id];
      if (!r) return;
      if (hasCrew(r)) openSheet(id);
      else { var el = document.getElementById('r-' + id); if (el) el.scrollIntoView({ block: 'center' }); }
    }
    window.addEventListener('hashchange', fromHash);
    if (location.hash) setTimeout(fromHash, 120);
  }

  /* ================================================================== 크루 시트: 비스듬히 내려다본 배 */
  // 배를 실제에 가까운 치수(미터)로 세운 다음, 선미 쪽 45도 위에서 원근으로 비춰 흰 선으로 그립니다.
  // 선체는 채우지 않아 안쪽의 자리와 레일, 반대편 뱃전이 비쳐 보입니다.
  // 좌표: x는 선미에서 선수 쪽, y는 좌현 쪽, z는 위쪽이고 수면이 z = 0입니다.
  // cls: '8+' | 'K4+' | '4+' | '4-' | '4x' | '2-' | '2x' | '1x'. tall: 좁은 화면에 맞춘, 더 가파르게 세운 구도.
  // keep: 그림 위에 얹힌 글이 차지한 네모들([x0, y0, x1, y1], 그림의 단위). 배가 그 밑으로 들어가지 않게 줄여 놓습니다.
  // 돌려주는 값: { w, h: 그림 크기, svg: svg 안쪽 마크업, seats: [{ seat, x, y }], stern, bow } — 위치는 그림 크기에 대한 %
  var CLASS_EN = { '8+': 'Eight', 'K4+': 'Knuckle four', '4+': 'Coxed four', '4-': 'Coxless four', '4x': 'Quad', '2-': 'Pair', '2x': 'Double', '1x': 'Single' };
  var SHELL_BOX = { wide: [1120, 500], tall: [640, 680] };   // 그림의 크기: 넓은 화면, 좁은 화면
  function shell3d(cls, tall, keep) {
    var m = /^(K)?(\d)(x)?([+-])?$/.exec(cls || '8+') || [0, '', '8', '', '+'];
    var n = +m[2] || 8, knuckle = !!m[1], scull = !!m[3], cox = m[4] === '+';
    var RAD = Math.PI / 180, GAP = 1.4, i, j;
    var aft = knuckle ? 1.4 : n >= 8 ? 2.3 : n >= 4 ? 2.9 : 3, fore = knuckle ? 2.2 : n >= 8 ? 2.9 : n >= 4 ? 3.4 : 3.3;
    var coxLen = cox ? 1.15 : 0.35, L = aft + coxLen + n * GAP + fore, x0 = aft, xb = L - fore;
    var B = knuckle ? 0.92 : n >= 8 ? 0.6 : n >= 4 ? 0.52 : n >= 2 ? 0.42 : 0.32;
    var HS = knuckle ? 0.3 : n >= 8 ? 0.21 : n >= 4 ? 0.19 : 0.16, DR = knuckle ? 0.12 : n >= 8 ? 0.13 : 0.1, zSeat = HS - 0.08;

    // 선체의 모양: 뱃전의 반폭, 뱃전 높이, 용골 깊이, 그리고 한 단면 위의 점
    function half(x) { var u = 2 * x / L - 1, a = Math.abs(u); return B / 2 * Math.pow(Math.max(0, 1 - Math.pow(a, u < 0 ? 3.6 : 3)), 1.1); }
    function sheer(x) { return HS * (1 - 0.3 * Math.pow(Math.abs(2 * x / L - 1), 3.5)); }
    function keel(x) { var a = Math.abs(2 * x / L - 1); return -DR * Math.pow(Math.max(0, 1 - Math.pow(a, 2.6)), 0.75) + 0.06 * Math.pow(a, 8); }
    function sect(x, t, s) {   // t: 0 = 뱃전, 1 = 용골. s: 좌현 1, 우현 -1
      var b = half(x), zs = sheer(x), zk = keel(x), a = t * Math.PI / 2;
      if (knuckle) {   // 너클: 옆판과 바닥이 꺾여 만나는 단면
        var zc = zk + 0.4 * (zs - zk);
        return t < 0.5 ? [x, s * b * (1 - 0.3 * t), zs + (zc - zs) * t * 2] : [x, s * b * 0.85 * (2 - 2 * t), zc + (zk - zc) * (2 * t - 1)];
      }
      return [x, s * b * Math.pow(Math.cos(a), 0.62), zs - (zs - zk) * Math.pow(Math.sin(a), 0.95)];
    }

    // 카메라: 배의 축과 psi만큼 어긋난 방향에서, eps만큼 내려다봅니다. 선미가 가깝고 선수가 멉니다.
    var W = SHELL_BOX[tall ? 'tall' : 'wide'][0], H = SHELL_BOX[tall ? 'tall' : 'wide'][1];
    var psi = (tall ? 27 : 45) * RAD, eps = (tall ? 40 : 29) * RAD, far = L * 1.05 + 6;
    var Fx = Math.cos(psi), Fy = Math.sin(psi), Rx = Math.sin(psi), Ry = -Math.cos(psi), ce = Math.cos(eps), se = Math.sin(eps);
    var cx = L / 2 - far * ce * Fx, cy = -far * ce * Fy, cz = 0.2 + far * se;
    function cam(p) {
      var vx = p[0] - cx, vy = p[1] - cy, vz = p[2] - cz, fh = vx * Fx + vy * Fy, d = fh * ce - vz * se;
      return [(vx * Rx + vy * Ry) / d, -(fh * se + vz * ce) / d, d];
    }
    var items = [], fit = [], box = [1e9, 1e9, -1e9, -1e9];
    function add(kind, pts, o) {   // o.close: 닫힌 도형, o.seat: 그 자리의 묶음에 넣기, o.loose: 그림 맞춤에서 빼기
      var q = pts.map(cam);
      o = o || {};
      if (!o.loose) q.forEach(function (p) { fit.push(p); box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); });
      items.push({ k: kind, q: q, o: o });
    }

    // 선체: 뱃전, 용골, 옆구리의 세로선, 물과 만나는 선
    var N = 60, xs = [];
    for (i = 0; i <= N; i++) xs.push(L * i / N);
    function along(t, s) { return xs.map(function (x) { return sect(x, t, s); }); }
    [1, -1].forEach(function (s) {
      add('edge', along(0, s));
      add(knuckle ? 'chine' : 'line', along(0.5, s));
      var wl = [];
      xs.forEach(function (x) {
        if (keel(x) >= 0) return;
        var lo = 0, hi = 1;
        for (j = 0; j < 16; j++) { var mid = (lo + hi) / 2; if (sect(x, mid, s)[2] > 0) lo = mid; else hi = mid; }
        wl.push([x, sect(x, lo, s)[1], 0]);
      });
      add('water', wl);
      // 조종석 안쪽 가장자리: 뱃전에 두께를 줍니다
      var rim = [];
      for (j = 0; j <= 30; j++) { var x = x0 + (xb - x0) * j / 30; rim.push([x, s * (half(x) - 0.035), sheer(x) - 0.012]); }
      add('line', rim);
    });
    add('line', along(1, 1));
    // 유리처럼 옅게 비치는 면: 선체 전체와, 조금 더 짙은 앞뒤 덮개
    add('glass', along(0, 1).concat(along(0, -1).reverse()), { close: 1 });
    [[0, x0], [xb, L]].forEach(function (e) {
      var side = [];
      for (j = 0; j <= 20; j++) side.push(e[0] + (e[1] - e[0]) * j / 20);
      add('glass', side.map(function (x) { return sect(x, 0, 1); }).concat(side.slice().reverse().map(function (x) { return sect(x, 0, -1); })), { close: 1 });
    });
    add('shade', xs.map(function (x) { return [x, half(x) * 1.5 + 0.06, 0]; }).concat(xs.slice().reverse().map(function (x) { return [x, -half(x) * 1.5 - 0.06, 0]; })), { close: 1, loose: 1 });
    function rib(x) {
      var p = [], t;
      for (t = 0; t <= 10; t++) p.push(sect(x, t / 10, 1));
      for (t = 9; t >= 0; t--) p.push(sect(x, t / 10, -1));
      return p;
    }
    // 덮개(캔버스): 가운데가 솟은 면이라, 가로 띠와 등줄기를 그어 둥근 느낌을 냅니다
    function crown(x) { return 0.18 * half(x) + 0.01; }
    function arc(x) {
      var p = [], b = half(x), zs = sheer(x), c = crown(x);
      for (j = 0; j <= 12; j++) p.push([x, b * Math.cos(Math.PI * j / 12), zs + c * Math.sin(Math.PI * j / 12)]);
      return p;
    }
    function ridge(a, b) {
      var p = [];
      for (j = 0; j <= 16; j++) { var x = a + (b - a) * j / 16; p.push([x, 0, sheer(x) + crown(x)]); }
      return p;
    }
    add('edge', arc(x0)); add('line', arc(x0 * 0.64)); add('line', arc(x0 * 0.3)); add('line', ridge(0, x0));
    add('edge', arc(xb)); add('line', arc(xb + fore * 0.34)); add('line', arc(xb + fore * 0.66)); add('line', ridge(xb, L));
    add('line', rib(x0)); add('line', rib(xb));
    add('edge', [[0, 0, keel(0)], [0, 0, sheer(0)]]); add('edge', [[L, 0, keel(L)], [L, 0, sheer(L)]]);
    var tip = cam([L + 0.05, 0, (keel(L) + sheer(L)) / 2]);
    items.push({ k: 'ball', q: [tip], o: { r: 0.055 / tip[2] } });
    if (!knuckle) add('edge', [[xb + 0.1, half(xb + 0.1) * 0.92, sheer(xb) + 0.02], [xb + 0.62, 0, sheer(xb + 0.62) + crown(xb + 0.62) + 0.1], [xb + 0.1, -half(xb + 0.1) * 0.92, sheer(xb) + 0.02]]);   // 물막이
    var xf = x0 - 0.75;   // 선미 밑의 핀
    add('line', [[xf - 0.16, 0, keel(xf - 0.16)], [xf + 0.02, 0, keel(xf) - 0.17], [xf + 0.2, 0, keel(xf) - 0.17], [xf + 0.28, 0, keel(xf + 0.28)]]);

    // 자리: 콕스는 선미에서 선수를 보고 앉고, 조수는 스트로크부터 바우까지 선미를 보고 앉습니다
    var seats = [], sp = scull ? 0.8 : 0.85, inb = scull ? 0.88 : 1.14, out = scull ? 2 : 2.58;
    if (cox) seats.push({ seat: 'C', x: x0 + 0.52 });
    for (i = 0; i < n; i++) seats.push({ seat: n === 1 ? '1' : i === 0 ? 'S' : i === n - 1 ? 'B' : String(n - i), x: x0 + coxLen + 0.85 + i * GAP, side: scull ? 0 : i % 2 === 0 ? 1 : -1, rower: true });

    // 레인 부표: 배와 나란히 양쪽에 한 줄씩
    [1, -1].forEach(function (s) {
      var rope = [];
      for (var x = -L; x <= L * 2; x += 1) {
        var c = cam([x, s * (sp + out + 1.5), 0]);
        if (c[2] < 3) continue;
        rope.push([x, s * (sp + out + 1.5), 0]);
        items.push({ k: 'buoy', q: [c], o: { r: 0.055 / c[2], fade: Math.max(0.12, Math.min(1, 1.7 - c[2] / far)) } });
      }
      add('rope', rope, { loose: 1 });
    });

    seats.forEach(function (st) {
      var x = st.x, key = st.seat, o = { seat: key }, oc = { seat: key, close: 1 };
      // 자리 표식이 서는 기둥과, 고른 자리를 밝히는 바닥의 원
      var spot = [];
      for (j = 0; j < 24; j++) spot.push([x + 0.34 * Math.cos(j / 12 * Math.PI), 0.34 * Math.sin(j / 12 * Math.PI), zSeat]);
      add('spot', spot, oc);
      st.top = cam([x, 0, zSeat + (tall ? 0.95 : 1.12)]);
      add('stem', [[x, 0, zSeat + 0.04], [x, 0, zSeat + (tall ? 0.95 : 1.12)]], o);
      if (!st.rower) {   // 콕스 자리: 앉는 판과 등받이
        var wc = Math.min(0.17, half(x) - 0.05);
        add('seat', [[x - 0.16, wc, zSeat - 0.05], [x + 0.22, wc, zSeat - 0.05], [x + 0.22, -wc, zSeat - 0.05], [x - 0.16, -wc, zSeat - 0.05]], oc);
        add('fit', [[x - 0.16, wc, zSeat - 0.05], [x - 0.3, wc, zSeat + 0.24], [x - 0.3, -wc, zSeat + 0.24], [x - 0.16, -wc, zSeat - 0.05]], o);
        return;
      }
      var ws = Math.min(0.15, half(x) - 0.05);
      add('fit', [[x - 0.42, 0.085, zSeat - 0.02], [x + 0.42, 0.085, zSeat - 0.02]], o);    // 레일
      add('fit', [[x - 0.42, -0.085, zSeat - 0.02], [x + 0.42, -0.085, zSeat - 0.02]], o);
      add('seat', [[x - 0.12, ws, zSeat], [x + 0.14, ws, zSeat], [x + 0.14, -ws, zSeat], [x - 0.12, -ws, zSeat]], oc);   // 구르는 시트
      add('fit', [[x - 0.56, 0.13, zSeat - 0.1], [x - 0.78, 0.13, zSeat + 0.1], [x - 0.78, -0.13, zSeat + 0.1], [x - 0.56, -0.13, zSeat - 0.1]], oc);   // 발판
      add('line', rib(x - 0.18));   // 리거가 붙는 자리의 늑골
      (st.side ? [st.side] : [1, -1]).forEach(function (s) {
        // 리거: 뱃전의 두 점에서 노걸이로 모이는 받침대와 뒤쪽 버팀대
        var xp = x - 0.18, zp = zSeat + 0.17, P = [xp, s * sp, zp];
        add('fit', [[xp - 0.32, s * half(xp - 0.32), sheer(xp - 0.32)], P, [xp + 0.32, s * half(xp + 0.32), sheer(xp + 0.32)]], o);
        add('fit', [[xp + 0.85, s * half(xp + 0.85), sheer(xp + 0.85)], [xp, s * sp, zp + 0.09]], o);
        add('fit', [[xp, s * sp, zp - 0.03], [xp, s * sp, zp + 0.11]], o);
        // 노: 배와 직각으로 내밀고, 날은 눕혀 물 위에 얹어 둔 모습
        var zo = zp + 0.04, r0 = out - 0.52;
        function on(d, w, z) { return [xp + (w || 0), s * (sp + d), z != null ? z : zo + (0.02 - zo) * d / r0]; }
        add('oar', [on(-inb), on(r0)], o);
        add('grip', [on(-inb), on(-inb + 0.24)], o);
        add('grip', [on(-0.13), on(0.13)], o);
        add('blade', [[r0, 0.03], [r0 + 0.1, 0.115], [r0 + 0.5, 0.125], [r0 + 0.53, 0], [r0 + 0.5, -0.125], [r0 + 0.1, -0.115], [r0, -0.03]].map(function (b) { return on(b[0], b[1], 0.02); }), oc);
        add('band', [[r0 + 0.27, 0.119], [r0 + 0.38, 0.122], [r0 + 0.38, -0.122], [r0 + 0.27, -0.119]].map(function (b) { return on(b[0], b[1], 0.02); }), oc);
        [0.44, 0.76].forEach(function (rad) {   // 날 둘레의 잔물결
          var ring = [];
          for (j = 0; j < 30; j++) ring.push([xp + rad * Math.cos(j / 15 * Math.PI), s * (sp + r0 + 0.3) + rad * Math.sin(j / 15 * Math.PI), 0]);
          add('ripple', ring, { close: 1 });
        });
      });
    });

    // 그림 크기에 맞춰 놓기
    // 넓은 화면에서는 왼쪽 위의 제목과 오른쪽 아래의 소개 칸이 그림 위에 얹히므로, 그 둘을 피하는 자리를 찾고 없으면 조금씩 줄입니다
    keep = keep || [];
    var pad = tall ? [34, 62, 34, 66] : [72, 64, 88, 62];   // 왼쪽, 위, 오른쪽, 아래. 아래에는 STERN 글자가 들어갑니다
    var k = Math.min((W - pad[0] - pad[2]) / (box[2] - box[0]), (H - pad[1] - pad[3]) / (box[3] - box[1])), ox, oy;
    var spots = [[0.5, 0.5], [0.38, 0.5], [0.62, 0.5], [0.5, 0], [0.5, 1], [0.25, 0.5], [0.75, 0.5], [0.38, 1], [0.62, 0], [0.25, 1], [0.75, 0], [0.1, 0.5], [0.9, 0.5], [0.1, 1], [0.9, 0]];
    function place(f) {   // f: 남는 자리 가운데 어디에 둘지(가로, 세로 0–1)
      ox = pad[0] + (W - pad[0] - pad[2] - k * (box[2] - box[0])) * f[0] - k * box[0]; oy = pad[1] + (H - pad[1] - pad[3] - k * (box[3] - box[1])) * f[1] - k * box[1];
      return !fit.some(function (p) {
        var X = ox + k * p[0], Y = oy + k * p[1];
        return keep.some(function (r) { return X > r[0] && Y > r[1] && X < r[2] && Y < r[3]; });
      });
    }
    for (i = 0; i < 18 && !spots.some(place); i++) { k *= 0.97; if (i === 17) place(spots[0]); }
    function at(p) { return [Math.round((ox + k * p[0]) * 10) / 10, Math.round((oy + k * p[1]) * 10) / 10]; }
    function pct(p) { var a = at(p); return { x: Math.round(a[0] / W * 1e4) / 100, y: Math.round(a[1] / H * 1e4) / 100 }; }
    var base = {}, crew = {}, order = [];
    items.forEach(function (it) {
      var el, a;
      if (it.k === 'buoy' || it.k === 'ball') {
        a = at(it.q[0]);
        el = '<circle class="shell__' + it.k + '" cx="' + a[0] + '" cy="' + a[1] + '" r="' + Math.round(k * it.o.r * 100) / 100 + '"' + (it.o.fade ? ' opacity="' + Math.round(it.o.fade * 50) / 100 + '"' : '') + '/>';
      } else {
        el = '<path class="shell__' + it.k + '" d="M' + it.q.map(function (p) { a = at(p); return a[0] + ' ' + a[1]; }).join('L') + (it.o.close ? 'Z' : '') + '"/>';
      }
      if (it.o.seat) {
        if (!(it.o.seat in crew)) { crew[it.o.seat] = ''; order.push(it.o.seat); }
        crew[it.o.seat] += el;
      } else base[it.k] = (base[it.k] || '') + el;
    });
    var a0 = at(cam([0, 0, 0])), a1 = at(cam([L, 0, 0])), ink = ' fill="none" stroke="url(#shell-fade)" stroke-linecap="round" stroke-linejoin="round"';
    return {
      w: W, h: H,
      svg: '<defs><linearGradient id="shell-fade" gradientUnits="userSpaceOnUse" x1="' + a0[0] + '" y1="' + a0[1] + '" x2="' + a1[0] + '" y2="' + a1[1] + '">' +
        '<stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient>' +
        '<filter id="shell-blur" x="-10%" y="-80%" width="120%" height="260%"><feGaussianBlur stdDeviation="' + (tall ? 5 : 8) + '"/></filter></defs>' +
        '<g class="shell__lane" fill="none">' + (base.rope || '') + (base.buoy || '') + '</g><g filter="url(#shell-blur)">' + (base.shade || '') + '</g>' +
        '<g class="shell__hull"' + ink + '>' + (base.ripple || '') + (base.glass || '') + (base.water || '') + (base.line || '') + (base.chine || '') + (base.edge || '') + (base.ball || '') + '</g>' +
        order.map(function (s, i) { return '<g class="shell__crew" data-seat="' + s + '" style="--i:' + i + '"' + ink + '>' + crew[s] + '</g>'; }).join(''),
      seats: seats.map(function (st) { var p = pct(st.top); return { seat: st.seat, x: p.x, y: p.y }; }),
      stern: pct(cam([-0.2, 0, 0])), bow: pct(cam([L + 0.2, 0, 0]))
    };
  }

  // 명단에 쓰는 둥근 얼굴 그림: 멤버 카드의 그림에서 머리 둘레만 잘라 씁니다
  function portrait(m, key) {
    if (!m) return '<span class="sheet__face sheet__face--none" aria-hidden="true">?</span>';
    return '<span class="sheet__face" aria-hidden="true">' + avatar(m, '-sheet-' + key).replace('viewBox="0 0 240 300"', 'viewBox="36 44 168 168"') + '</span>';
  }

  // 크루 시트: 대회에 나간 배를 그려 보이고, 자리마다 누가 탔는지 알려 줍니다.
  function openSheet(id) {
    var r = regattas[id], dialog = $('#sheet');
    if (!hasCrew(r) || !dialog) return;
    var sample = D.sample && D.sample.crews, narrow = window.matchMedia('(max-width: 44rem)');
    dialog.innerHTML = '<button class="sheet__close" type="button" aria-label="크루 시트 닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
      '<div class="sheet__stage"><header class="sheet__head">' +
      '<p class="drc-eyebrow text-label"><span class="drc-speed" aria-hidden="true"></span>Crew sheet · ' + esc(r.date) + (r.en ? ' · ' + esc(r.en) : '') + '</p>' +
      '<h2 class="sheet__title">' + esc(r.name) + '</h2><p class="sheet__result"></p></header>' +
      '<div class="sheet__view"><svg class="shell" aria-hidden="true"></svg><div class="sheet__pins" aria-hidden="true"></div>' +
      '<span class="sheet__end sheet__end--stern text-label" aria-hidden="true">Stern</span><span class="sheet__end sheet__end--bow text-label" aria-hidden="true">Bow</span></div>' +
      '<div class="sheet__who"></div></div>' +
      '<div class="sheet__bar"><div class="drc-tabs" role="tablist" aria-label="출전한 배"></div><p class="sheet__class text-label"></p></div>' +
      '<ol class="sheet__lineup" aria-label="크루 명단"></ol>' +
      '<p class="sheet__meta text-body-sm"><span>' + esc([r.venue, r.date].filter(Boolean).join(' · ')) + '</span>' +
      (sample ? '<span>예시 명단입니다. 실제 크루 명단이 모이면 바꿉니다.</span>' : '') +
      (r.source ? '<a href="' + esc(r.source.url) + '" target="_blank" rel="noopener">출처 · ' + esc(r.source.label) + '</a>' : '') + '</p>';

    var svg = $('.shell', dialog), view = $('.sheet__view', dialog), pins = $('.sheet__pins', dialog), who = $('.sheet__who', dialog);
    var lineup = $('.sheet__lineup', dialog), tabsEl = $('.drc-tabs', dialog), ORDER = ['C', 'S', '7', '6', '5', '4', '3', '2', '1', 'B'];
    var tabs = [], shown = 0, boat, current;

    // 한 자리를 고르면 그림의 자리와 노, 표식, 명단의 칸이 함께 밝아지고, 그 사람이 옆에 소개됩니다
    function pick(seat) {
      current = seat;
      $$('[data-seat]', dialog).forEach(function (el) { el.classList.toggle('is-on', el.getAttribute('data-seat') === seat); });
      $$('.sheet__seat', lineup).forEach(function (b) { if (b.dataset.seat === seat) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      var mm = members[boat.crew[seat]];
      who.innerHTML = portrait(mm, 'who') + '<div class="sheet__who-text"><p class="sheet__who-seat text-label">' + esc(SEAT_EN[seat] || 'Seat ' + seat) + ' · ' + esc(seatName(seat)) + '</p>' + (mm
        ? '<p class="sheet__who-name heading-md">' + esc(mm.name) + '</p>' +
          '<p class="sheet__who-now text-body-sm">' + esc([cohortOf(mm), mm.visibility === 'name' ? '' : mm.now].filter(Boolean).join(' · ')) + '</p>' +
          (mm.sheetOnly ? '' : '<a class="sheet__who-link text-button" href="crew.html#' + esc(mm.id) + '">멤버 카드 보기<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>')
        : '<p class="sheet__who-name heading-md is-unknown">기록을 찾고 있습니다</p>') + '</div>';
    }

    function draw(index) {
      shown = index;
      boat = r.boats[index];
      var res = boat.result, tall = narrow.matches, size = SHELL_BOX[tall ? 'tall' : 'wide'], keep = [];
      $('.sheet__result', dialog).innerHTML = (res ? medal(res.medal, res.rank) : '') +
        '<span class="text-body-sm"><span class="drc-result__event">' + esc(boat.event) + '</span>' + (res ? ' · ' + esc(res.label) : '') + '</span>';
      $('.sheet__class', dialog).textContent = (CLASS_EN[boat['class']] || 'Boat') + ' · ' + boat['class'];
      view.style.aspectRatio = size[0] + ' / ' + size[1];
      if (getComputedStyle(who).position === 'absolute') {   // 그림 위에 얹힌 제목과 소개 칸의 자리를 재서, 배가 그 밑으로 들어가지 않게 합니다
        var vr = view.getBoundingClientRect(), wr = who.getBoundingClientRect(), u = size[0] / vr.width, gap = 14;
        $$('.sheet__head > *', dialog).forEach(function (el) {
          var b = el.getBoundingClientRect();
          keep.push([0, 0, (b.right - vr.left + gap) * u, (b.bottom - vr.top + gap) * u]);
        });
        keep.push([(wr.left - vr.left - gap) * u, (wr.bottom - Math.max(wr.height, 116) - vr.top - gap) * u, size[0], size[1]]);
      }
      var art = shell3d(boat['class'], tall, keep);
      svg.setAttribute('viewBox', '0 0 ' + art.w + ' ' + art.h);
      svg.innerHTML = art.svg;
      pins.innerHTML = art.seats.map(function (s, i) {
        return '<button type="button" tabindex="-1" class="drc-seat data-md sheet__pin' + (members[boat.crew[s.seat]] ? '' : ' drc-seat--empty') +
          '" data-seat="' + s.seat + '" style="left:' + s.x + '%;top:' + s.y + '%;--i:' + i + '">' + s.seat + '</button>';
      }).join('');
      [['stern', art.stern], ['bow', art.bow]].forEach(function (e) {
        var el = $('.sheet__end--' + e[0], dialog);
        el.style.left = e[1].x + '%'; el.style.top = e[1].y + '%';
      });
      var row = ORDER.filter(function (s) { return s in boat.crew; });
      lineup.style.setProperty('--n', row.length);
      lineup.classList.toggle('sheet__lineup--many', row.length > 5);
      lineup.innerHTML = row.map(function (s, i) {
        var mm = members[boat.crew[s]];
        var label = ' data-seat="' + s + '" aria-label="' + esc(seatName(s) + ' — ' + (mm ? [mm.name, cohortOf(mm)].join(', ') : '기록을 찾고 있습니다')) + '">';
        var inner = portrait(mm, 'row-' + s) + '<span class="drc-seat drc-seat--badge data-md" aria-hidden="true">' + s + '</span>' + (mm
          ? '<span class="sheet__seat-name text-body-sm">' + esc(mm.name) + '</span><span class="sheet__seat-meta">' + esc(cohortOf(mm)) + '</span>'
          : '<span class="sheet__seat-name text-body-sm is-unknown">기록을 찾고<br>있습니다</span>');
        // 아는 사람의 칸은 그 사람의 멤버 카드로 가는 링크입니다. 올리거나 초점을 주면 배에서 그 자리가 밝아집니다.
        return '<li style="--i:' + i + '">' + (mm ? '<a class="sheet__seat" href="crew.html#' + esc(mm.id) + '"' + label + inner + '</a>'
          : '<button type="button" class="sheet__seat"' + label + inner + '</button>') + '</li>';
      }).join('');
      tabs.forEach(function (t, i) { t.setAttribute('aria-selected', i === index ? 'true' : 'false'); });
      pick('S' in boat.crew ? 'S' : art.seats[0].seat);
    }

    tabsEl.hidden = r.boats.length < 2;
    r.boats.forEach(function (b, i) {
      var t = document.createElement('button');
      t.type = 'button'; t.className = 'text-button'; t.setAttribute('role', 'tab'); t.textContent = b.event;
      t.addEventListener('click', function () { draw(i); });
      tabsEl.appendChild(t); tabs.push(t);
    });
    function over(e) {
      var el = e.target.closest('[data-seat]');
      if (el && el.getAttribute('data-seat') !== current) pick(el.getAttribute('data-seat'));
    }
    ['mouseover', 'click'].forEach(function (type) { view.addEventListener(type, over); lineup.addEventListener(type, over); });
    lineup.addEventListener('focusin', over);
    lineup.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var list = $$('.sheet__seat', lineup), next = list[list.indexOf(document.activeElement) + (e.key === 'ArrowRight' ? 1 : -1)];
      if (next && list.indexOf(document.activeElement) >= 0) { next.focus(); e.preventDefault(); }
    });
    // 화면 폭이 좁아지거나 넓어지면 구도를 바꿔 다시 그립니다
    if (dialog._narrow) dialog._narrow[0].removeEventListener('change', dialog._narrow[1]);
    dialog._narrow = [narrow, function () { if (dialog.open) draw(shown); }];
    if (narrow.addEventListener) narrow.addEventListener('change', dialog._narrow[1]);
    $('.sheet__close', dialog).addEventListener('click', function () { dialog.close(); });
    if (!dialog.open) dialog.showModal();   // 먼저 열어야 글의 자리를 잴 수 있습니다
    draw(0);
    dialog.scrollTop = 0;
  }
  function initSheet() {
    var dialog = $('#sheet');
    if (!dialog) return;
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', function () {
      if (regattas[decodeURIComponent(location.hash.slice(1))]) history.replaceState(null, '', location.pathname + location.search);
    });
  }

  /* ================================================================== 자료실 */
  var ICONS = {
    doc: '<path d="M5 2.7h9l4.7 4.7v13.9H5zM14 2.7v5h4.7M8 12h7.5M8 15.6h6"/>',
    video: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m10 8.5 5.2 3.5-5.2 3.5z"/>',
    article: '<path d="M3.5 3h14v17.5h-12a2 2 0 0 1-2-2zm14 4h3v11.5a2 2 0 0 1-2 2h-2M6.5 7h8M6.5 10.5H10v3.8H6.5zm5 0h3m-3 3h3m-8 4h8"/>',
    guide: '<circle cx="12" cy="12" r="9.3"/><path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4z"/>'
  };
  var GO = {
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/></g></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13 4h7v7m0-7-9 9"/><path d="M10 6H5v13h13v-5"/></g></svg>'
  };
  function initLibrary() {
    var list = $('#resources');
    if (!list) return;
    list.innerHTML = D.resources.map(function (x) {
      var action = x.url
        ? '<a class="drc-link text-button" href="' + esc(x.url) + '"' + (x.download ? ' download' : ' target="_blank" rel="noopener"') + '>' + esc(x.action) + (x.download ? GO.down : GO.out) + '</a>'
        : '<span class="drc-resource__wait text-body-sm">준비 중</span>';
      return '<li class="drc-resource" data-kind="' + esc(x.kind) + '" data-search="' + esc((x.title + ' ' + x.desc + ' ' + x.meta.join(' ')).toLowerCase()) + '">' +
        '<span class="drc-resource__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">' + (ICONS[x.icon] || ICONS.doc) + '</g></svg></span>' +
        '<div><p class="drc-resource__meta text-body-sm">' + x.meta.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</p>' +
        '<h2 class="heading-md">' + esc(x.title) + '</h2><p class="drc-resource__desc text-body-sm">' + esc(x.desc) + '</p></div>' + action + '</li>';
    }).join('');
    var state = { kind: '', q: '' }, rows = $$('.drc-resource', list), count = $('#lib-count'), empty = $('.drc-resources__empty');
    function apply() {
      var shown = 0;
      rows.forEach(function (row) {
        var on = (!state.kind || (' ' + row.dataset.kind + ' ').indexOf(' ' + state.kind + ' ') >= 0) && (!state.q || row.dataset.search.indexOf(state.q) >= 0);
        row.hidden = !on;
        if (on) shown++;
      });
      if (count) count.textContent = (state.kind || state.q ? '찾은 자료 ' : '전체 자료 ') + shown + '개';
      if (empty) empty.hidden = shown > 0;
    }
    $$('.lib-tools .drc-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.kind = chip.dataset.kind || '';
        $$('.lib-tools .drc-chip').forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
        apply();
      });
    });
    var search = $('#lib-search');
    if (search) search.addEventListener('input', function () { state.q = search.value.trim().toLowerCase(); apply(); });
    apply();
  }

  /* ================================================================== 입부 문의 */
  function initJoin() {
    var form = $('.drc-form');
    if (!form) return;
    var J = D.join || {};
    var month = $('#month');
    if (month && J.firstMonth) {
      month.innerHTML = J.firstMonth.map(function (s, i) {
        return '<li><p class="month__n data-lg drc-tnum">' + (i + 1) + '<span class="data-md">주</span></p><h3 class="heading-md">' + esc(s.title) + '</h3><p class="text-body-sm">' + esc(s.text) + '</p></li>';
      }).join('');
    }
    var faq = $('#faq');
    if (faq && J.faq) {
      faq.innerHTML = J.faq.map(function (f) {
        return '<details><summary class="heading-md">' + esc(f.q) + '</summary><p class="text-body">' + esc(f.a) + '</p></details>';
      }).join('');
    }

    // 다른 연락 방법: 채워진 것만 링크가 됩니다.
    var contacts = $('#contacts'), C = D.contact || {};
    if (contacts) {
      var items = [
        { kind: 'Portal', title: 'DGIST 학생포털', text: '게시판에서 ‘조정부’를 검색해 모집 소식을 확인하세요.', url: C.portal },
        { kind: 'Email', title: C.email || '이메일', text: C.email ? '메일로 문의하기' : '연결 준비 중입니다.', url: C.email ? 'mailto:' + C.email : '' },
        { kind: 'Instagram', title: '인스타그램', text: C.instagram ? '훈련과 대회 소식' : '연결 준비 중입니다.', url: C.instagram },
        { kind: 'Open chat', title: '오픈채팅', text: C.kakao ? '가볍게 물어보기' : '연결 준비 중입니다.', url: C.kakao }
      ];
      contacts.innerHTML = items.map(function (x) {
        var inner = '<span class="contact__kind text-label">' + x.kind + '</span><span class="heading-md">' + esc(x.title) + '</span><p class="text-body-sm">' + esc(x.text) + '</p>';
        return x.url ? '<a class="contact" href="' + esc(x.url) + '"' + (/^http/.test(x.url) ? ' target="_blank" rel="noopener"' : '') + '>' + inner + '</a>'
          : '<div class="contact contact--wait">' + inner + '</div>';
      }).join('');
    }

    DRC.JoinForm(form);
    var tabs = $$('.drc-tabs button', form), note = $('#form-note'), done = $('.drc-form__done', form);
    function track(name) {
      $$('[data-track-only]', form).forEach(function (el) { el.hidden = el.dataset.trackOnly !== name; });
      var msg = $('#jf-message-hint');
      if (msg) msg.textContent = name === 'ob' ? '함께 탔던 대회와 자리를 적어 주시면 크루 시트에 올립니다.' : '운동 경험이 없어도 됩니다. 궁금한 점을 편하게 적어 주세요.';
    }
    tabs.forEach(function (t) { t.addEventListener('click', function () { track(t.dataset.track); }); });
    if (location.hash === '#ob') { var ob = tabs.filter(function (t) { return t.dataset.track === 'ob'; })[0]; if (ob) ob.click(); }
    else track('student');

    // 문의를 실제로 보내는 곳. 받는 곳이 정해지기 전에는 "접수되었습니다"라고 말하지 않습니다.
    form.addEventListener('drc:join', function (e) {
      var d = e.detail;
      if (note) note.hidden = true;
      if (C.formEndpoint) {
        e.preventDefault();
        var button = $('button[type="submit"]', form);
        button.disabled = true;
        fetch(C.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(d) })
          .then(function (res) { if (!res.ok) throw new Error(res.status); done.hidden = false; form.reset(); })
          .catch(function () { note.textContent = '보내지 못했습니다. 잠시 뒤에 다시 시도하거나 아래의 다른 방법으로 연락해 주세요.'; note.hidden = false; })
          .then(function () { button.disabled = false; });
      } else if (C.email) {
        e.preventDefault();
        var lines = ['구분: ' + (d.track === 'ob' ? 'OB 등록' : '재학생 입부'), '이름: ' + d.name, (d.track === 'ob' ? '기수·활동 연도: ' : '학번·과정: ') + (d.cohort || '-')];
        if (d.track === 'ob') lines.push('주로 탄 자리: ' + (d.seat || '-'), '공개 범위: ' + (d.visibility || '-'));
        lines.push('이메일: ' + d.email, '', d.message || '');
        location.href = 'mailto:' + C.email + '?subject=' + encodeURIComponent('[DRC] ' + (d.track === 'ob' ? 'OB 등록' : '입부 문의') + ' — ' + d.name) + '&body=' + encodeURIComponent(lines.join('\n'));
        note.textContent = '메일 앱이 열립니다. 열린 메일을 보내면 문의가 전달됩니다.';
        note.hidden = false;
      } else {
        e.preventDefault();
        note.textContent = '문의를 받는 곳이 아직 연결되지 않아 보내지 못했습니다. 지금은 아래의 학생포털로 문의해 주세요.';
        note.hidden = false;
      }
    });
  }

  /* ================================================================== 시작 */
  /* ================================================================== 404: 레인을 벗어난 에이트 */
  function initLost() {
    var svg = $('[data-rowboat]');
    if (svg) rowLoop([{ svg: svg, draw: crewAbove(svg, 8), period: 2600 }]);
  }

  initHeader();
  initSampleFlags();
  if (page === 'home') initHome();
  if (page === 'crew') initCrew();
  if (page === 'history') { initSheet(); initHistory(); }
  if (page === 'library') initLibrary();
  if (page === 'join') initJoin();
  if (page === 'lost') initLost();
  initReveal();
})();
