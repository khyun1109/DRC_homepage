/* @ds-bundle: {"format":4,"namespace":"DRC","components":[{"name":"Button"},{"name":"SectionHeading"},{"name":"Result"},{"name":"SiteHeader"},{"name":"StatBoard"},{"name":"HonoursBoard"},{"name":"CrewCard"},{"name":"RaceCard"},{"name":"BoatSeatMap"},{"name":"HistoryCourse"},{"name":"ResourceRow"},{"name":"JoinForm"}]} */
/*
 * DRC — behaviours for the components that move. Plain DOM, no framework, no network.
 * Markup and styling live in each component's preview.html and in bundle.css; these
 * functions take an element that already holds that markup and bring it to life:
 *
 *   DRC.StatBoard(el)                 count the numerals up once, when they scroll into view
 *   DRC.CrewCard(el)                  flip a member card (el: one card or a container of cards)
 *   DRC.BoatSeatMap(el, boats)        draw a regatta's boats and show who sat where
 *   DRC.HistoryCourse(el, course)     the scroll-driven course of DRC history
 *   DRC.ResourceRow(el)               filter the library list by its chips
 *   DRC.JoinForm(form)                track tabs and validation for the join inquiry
 *
 * Button, SectionHeading, Result, SiteHeader, HonoursBoard and RaceCard are CSS only.
 */
(function () {
  'use strict';

  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function medalHTML(medal, rank) {
    return '<span class="drc-medal drc-medal--' + esc(medal || 'none') + ' data-md">' + esc(rank) + '</span>';
  }

  /* ---------- StatBoard ---------- */
  // <span data-count="3" data-from="0">3</span> — the markup already holds the final value,
  // so the numbers are right without script, with reduced motion, and if a frame never comes.
  function StatBoard(root) {
    var nums = root.querySelectorAll('[data-count]');
    if (!nums.length || reduced()) return;
    var DURATION = 900, started = false, done = false, t0 = null;
    function finish() { done = true; each(nums, function (n) { n.textContent = n.dataset.count; }); }
    function frame(t) {
      if (done) return;
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / DURATION), e = 1 - Math.pow(1 - p, 3);
      each(nums, function (n) {
        var to = +n.dataset.count, from = +(n.dataset.from || 0);
        n.textContent = Math.round(from + (to - from) * e);
      });
      if (p < 1) requestAnimationFrame(frame); else done = true;
    }
    function start() {
      if (started) return;
      started = true;
      requestAnimationFrame(frame);
      setTimeout(finish, DURATION + 400);
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (en) { return en.isIntersecting; })) { io.disconnect(); start(); }
      }, { threshold: 0.3 });
      io.observe(root);
    } else start();
  }

  /* ---------- CrewCard ---------- */
  function CrewCard(root) {
    var cards = root.matches && root.matches('.drc-crew') ? [root] : root.querySelectorAll('.drc-crew');
    each(cards, function (card) {
      var btn = card.querySelector('.drc-crew__toggle');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var on = card.dataset.flipped !== 'true';
        card.dataset.flipped = on ? 'true' : 'false';
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  }

  /* ---------- BoatSeatMap ---------- */
  // boats: [{ event, class, result: { medal, rank, label }, crew: { C: { name, cohort, now }, S: …, "7": …, B: … } }]
  // class: "8+" eight · "K4+" knuckle four · "4+" "4-" "4x" "2-" "2x" "1x". A seat with no entry stays empty.
  var SEAT_KO = { C: '콕스', S: '스트로크', B: '바우' }, SEAT_EN = { C: 'Cox', S: 'Stroke', B: 'Bow' };

  function boatLayout(cls) {
    var m = /^(K)?(\d)(x)?([+-])?$/.exec(cls || '8+') || [null, null, '8', null, '+'];
    var n = +m[2], cox = m[4] === '+', knuckle = !!m[1];
    var step = n >= 8 ? 62 : 80, coxGap = n >= 8 ? 72 : 80;
    var length = (n - 1) * step + (cox ? coxGap : 0), x = 385 - length / 2;   // the bow overhang is longer than the stern, so the seats sit 15 left of centre
    var seats = [];
    if (cox) { seats.push(['C', x]); x += coxGap; }
    for (var i = 0; i < n; i++) {
      seats.push([n === 1 ? '1' : i === 0 ? 'S' : i === n - 1 ? 'B' : String(n - i), x + i * step]);
    }
    var L = seats[0][1] - 92, R = seats[seats.length - 1][1] + 122, w = R - L, h = knuckle ? 36 : n >= 8 ? 28 : 30;
    var hull = 'M' + L + ',120 C' + (L + w * 0.135) + ',' + (120 - h * 0.85) + ' ' + (L + w * 0.31) + ',' + (120 - h) + ' 400,' + (120 - h) +
      ' C' + (R - w * 0.31) + ',' + (120 - h) + ' ' + (R - w * 0.135) + ',' + (120 - h * 0.85) + ' ' + R + ',120' +
      ' C' + (R - w * 0.135) + ',' + (120 + h * 0.85) + ' ' + (R - w * 0.31) + ',' + (120 + h) + ' 400,' + (120 + h) +
      ' C' + (L + w * 0.31) + ',' + (120 + h) + ' ' + (L + w * 0.135) + ',' + (120 + h * 0.85) + ' ' + L + ',120Z';
    return { seats: seats, hull: hull, sculls: !!m[3] };
  }

  function BoatSeatMap(root, boats) {
    var water = root.querySelector('.drc-boat__water'), svg = water.querySelector('svg');
    var seatsEl = water.querySelector('.drc-boat__seats'), tip = water.querySelector('.drc-boat__tip');
    var results = root.querySelector('.drc-boat__foot .drc-results'), tabsEl = root.querySelector('.drc-tabs');
    var tabs = [], boat;

    function show(btn) {
      each(seatsEl.children, function (b) { b.classList.toggle('is-active', b === btn); });
      var s = btn.dataset.seat, who = boat.crew && boat.crew[s];
      tip.innerHTML = '<p class="drc-boat__tip-seat text-label">' + esc(SEAT_EN[s] || 'Seat ' + s) + '</p>' + (who
        ? '<p class="heading-md">' + esc(who.name) + '</p><p class="drc-boat__tip-now text-body-sm">' +
          esc([who.cohort, who.now].filter(Boolean).join(' · ')) + '</p>'
        : '<p class="drc-boat__tip-now text-body-sm">기록을 찾고 있습니다</p>');
      tip.style.left = btn.style.left; tip.style.top = '50%'; tip.hidden = false;
    }

    function render(index) {
      boat = boats[index];
      var lay = boatLayout(boat['class']);
      var g = '<path class="drc-boat__lane" d="M4 14H796"/><path class="drc-boat__lane" d="M4 226H796"/>';
      var rower = 0;
      lay.seats.forEach(function (s) {
        if (s[0] === 'C') return;
        // sweep: stroke rows on the port side (drawn above), sides alternate toward the bow. sculls: both sides.
        var x = s[1], sides = lay.sculls ? [-1, 1] : [rower % 2 === 0 ? -1 : 1];
        rower++;
        sides.forEach(function (dir) {
          g += '<line class="drc-boat__oar" x1="' + (x + 5) + '" y1="' + (120 + dir * 24) + '" x2="' + (x - 12) + '" y2="' + (120 + dir * 98) + '"/>';
          g += '<line class="drc-boat__blade" x1="' + (x - 8.6) + '" y1="' + (120 + dir * 83) + '" x2="' + (x - 12) + '" y2="' + (120 + dir * 98) + '"/>';
        });
      });
      g += '<path class="drc-boat__hull" d="' + lay.hull + '"/>';
      g += '<text class="drc-boat__end text-label" x="12" y="200">STERN</text><text class="drc-boat__end text-label" x="788" y="200" text-anchor="end">BOW</text>';
      svg.innerHTML = g;

      seatsEl.innerHTML = '';
      lay.seats.forEach(function (s) {
        var b = document.createElement('button'), who = boat.crew && boat.crew[s[0]];
        b.type = 'button';
        b.className = 'drc-seat data-md' + (who ? '' : ' drc-seat--empty');
        b.dataset.seat = s[0]; b.textContent = s[0];
        b.style.left = (s[1] / 8) + '%'; b.style.top = '50%';
        b.setAttribute('aria-label', (SEAT_KO[s[0]] || s[0] + '번') + ' — ' +
          (who ? [who.name, who.cohort, who.now].filter(Boolean).join(', ') : '기록을 찾고 있습니다'));
        ['mouseenter', 'focus', 'click'].forEach(function (type) { b.addEventListener(type, function () { show(b); }); });
        seatsEl.appendChild(b);
      });

      var r = boat.result;
      results.innerHTML = r ? '<span class="drc-result">' + medalHTML(r.medal, r.rank) +
        '<span class="text-body-sm"><span class="drc-result__event">' + esc(boat.event) + '</span> · ' + esc(r.label) + '</span></span>' : '';
      tabs.forEach(function (t, i) { t.setAttribute('aria-selected', i === index ? 'true' : 'false'); });
      // open on the stroke seat so the sheet never starts empty
      var first = seatsEl.querySelector('[data-seat="S"]') || seatsEl.children[0];
      if (first) show(first);
    }

    if (tabsEl) {
      tabsEl.innerHTML = '';
      tabsEl.hidden = boats.length < 2;
      boats.forEach(function (b, i) {
        var t = document.createElement('button');
        t.type = 'button'; t.className = 'text-button'; t.setAttribute('role', 'tab'); t.textContent = b.event;
        t.addEventListener('click', function () { render(i); });
        tabsEl.appendChild(t); tabs.push(t);
      });
    }
    seatsEl.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var list = [].slice.call(seatsEl.children), i = list.indexOf(document.activeElement);
      var next = i < 0 ? null : list[i + (e.key === 'ArrowRight' ? 1 : -1)];
      if (next) { next.focus(); e.preventDefault(); }
    });
    render(0);
    return { show: render };
  }

  /* ---------- HistoryCourse ---------- */
  // course: [{ y: "2018", quiet?: true, events: [{ n: name, r: one line, m?: [medal, rank], id?: regatta id }] }]
  // The element scrolls itself when it is a scroll container (the preview card); with the
  // drc-course--page modifier it reads the page scroll instead, the stage held by position: sticky.
  // An event with an id is a button: it fires "drc:regatta" (detail.id) for the crew sheet to open.
  function HistoryCourse(root, course, options) {
    var o = options || {};
    var GAP = o.gap || 420;        // course px between year markers
    var STROKE = o.stroke || 150;  // scroll px per stroke
    var DRIVE = 0.38;              // share of a stroke spent on the drive; the recovery takes the rest
    var CATCH = 42, FINISH = -30;  // oar angles, degrees from square

    var track = root.querySelector('.drc-course__track'), stage = root.querySelector('.drc-course__stage');
    var strip = root.querySelector('.drc-course__strip'), boat = root.querySelector('.drc-course__boat');
    var yearEl = root.querySelector('.drc-course__year'), eventsEl = root.querySelector('.drc-course__events');
    var rail = root.querySelector('.drc-course__rail');
    var page = !/auto|scroll/.test(getComputedStyle(root).overflowY);
    var reduce = reduced();
    var travel = (course.length - 1) * GAP + 120;
    var current = -1, markers = [], puddles = [], oars = [], ticking = false;

    // the boat, seen from above: hull, cox, eight rowers, eight oars (stroke on the port side)
    var svg = '<path class="drc-course__hull" d="M20,100 C80,88 150,86 220,86 C290,86 360,88 420,100 C360,112 290,114 220,114 C150,114 80,112 20,100Z"/>';
    svg += '<circle class="drc-course__rower" cx="62" cy="100" r="4.5"/>';
    for (var i = 0; i < 8; i++) {
      var x = 98 + i * 34, dir = i % 2 === 0 ? -1 : 1;
      svg += '<g class="drc-course__oar" data-dir="' + dir + '" data-px="' + x + '" data-py="' + (100 + dir * 20) + '">' +
        '<line x1="' + x + '" y1="' + (100 + dir * 5) + '" x2="' + x + '" y2="' + (100 + dir * 86) + '"/>' +
        '<line class="drc-course__blade" x1="' + x + '" y1="' + (100 + dir * 70) + '" x2="' + x + '" y2="' + (100 + dir * 86) + '"/></g>';
      svg += '<circle class="drc-course__rower" cx="' + x + '" cy="100" r="5.5"/>';
    }
    boat.innerHTML = svg;
    each(boat.querySelectorAll('.drc-course__oar'), function (el) {
      oars.push({ el: el, dir: +el.dataset.dir, px: el.dataset.px, py: el.dataset.py });
    });

    function total() { return Math.max(1, track.offsetHeight - stage.offsetHeight); }
    function position() {
      return page ? Math.min(total(), Math.max(0, -track.getBoundingClientRect().top)) : root.scrollTop;
    }
    function jump(to) {
      var behavior = reduce ? 'auto' : 'smooth';
      if (page) window.scrollTo({ top: window.pageYOffset + track.getBoundingClientRect().top + to, behavior: behavior });
      else root.scrollTo({ top: to, behavior: behavior });
    }

    function build() {
      var boatLeft = boat.getBoundingClientRect().left - stage.getBoundingClientRect().left;
      var bow = boatLeft + boat.getBoundingClientRect().width * 420 / 440;
      strip.style.width = (bow + travel + stage.clientWidth) + 'px';
      var html = '<div class="drc-course__lane drc-course__lane--top"></div><div class="drc-course__lane drc-course__lane--bottom"></div>';
      course.forEach(function (c, i) {
        if (c.quiet) html += '<div class="drc-course__gap" style="left:' + (bow + i * GAP) + 'px;width:' + GAP + 'px"></div>';
      });
      course.forEach(function (c, i) {
        html += '<div class="drc-course__marker" style="left:' + (bow + i * GAP) + 'px"><span class="data-md">' + esc(c.y) + '</span></div>';
      });
      // puddles: one each side per stroke, left where the stroke pair's blades came out
      var perScroll = travel / total(), strokes = Math.floor(total() / STROKE), plan = [];
      for (var k = 0; k < strokes; k++) {
        var at = (k + DRIVE) * STROKE, off = k * STROKE * perScroll;
        var entry = course[Math.min(course.length - 1, Math.floor((off + 1) / GAP))];
        if (entry.quiet) continue;
        plan.push({ at: at, x: boatLeft + 98 + off, y: 22 }, { at: at, x: boatLeft + 132 + off, y: 178 });
      }
      plan.forEach(function (p) { html += '<div class="drc-course__puddle" hidden style="left:' + p.x + 'px;top:' + p.y + 'px"></div>'; });
      strip.innerHTML = html;
      markers = [].slice.call(strip.querySelectorAll('.drc-course__marker'));
      puddles = [].map.call(strip.querySelectorAll('.drc-course__puddle'), function (el, n) { return { el: el, at: plan[n].at }; });
    }

    rail.innerHTML = '';
    course.forEach(function (c, i) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.className = 'data-md drc-tnum'; b.textContent = c.y;
      b.addEventListener('click', function () { jump((i * GAP + 2) / travel * total()); });
      li.appendChild(b); rail.appendChild(li);
    });

    function setEntry(idx) {
      current = idx;
      var c = course[idx];
      yearEl.textContent = c.y;
      eventsEl.innerHTML = c.events.map(function (e) {
        var inner = (e.m ? medalHTML(e.m[0], e.m[1]) : '') +
          '<span><span class="drc-course__event-name heading-md">' + esc(e.n) + '</span><span class="drc-course__event-line text-body-sm">' + esc(e.r) + '</span></span>';
        return e.id
          ? '<li><button type="button" class="drc-course__event" data-regatta="' + esc(e.id) + '">' + inner + '</button></li>'
          : '<li><div class="drc-course__event">' + inner + '</div></li>';
      }).join('');
      each(rail.querySelectorAll('button'), function (b, i) { b.setAttribute('aria-current', i === idx ? 'true' : 'false'); });
      markers.forEach(function (m, i) { m.classList.toggle('is-passed', i <= idx); });
    }

    function ease(t) { return t * t * (3 - 2 * t); }

    function update() {
      ticking = false;
      var st = position(), off = st / total() * travel;
      strip.style.transform = 'translate3d(' + (-off) + 'px,0,0)';
      var idx = Math.max(0, Math.min(course.length - 1, Math.floor((off + 1) / GAP)));
      if (idx !== current) setEntry(idx);
      puddles.forEach(function (p) { p.el.hidden = st < p.at; });
      // the stroke: a fast drive from catch to finish, then a longer recovery with the blades feathered
      var quiet = !!course[idx].quiet, f = (st / STROKE) % 1, angle, feathered;
      if (reduce || quiet) { angle = 0; feathered = quiet; }
      else if (f < DRIVE) { angle = CATCH + (FINISH - CATCH) * ease(f / DRIVE); feathered = false; }
      else { angle = FINISH + (CATCH - FINISH) * ease((f - DRIVE) / (1 - DRIVE)); feathered = true; }
      oars.forEach(function (oar) {
        oar.el.setAttribute('transform', 'rotate(' + (oar.dir === -1 ? angle : -angle) + ' ' + oar.px + ' ' + oar.py + ')');
        oar.el.classList.toggle('is-feathered', feathered);
      });
    }

    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    (page ? window : root).addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { build(); current = -1; update(); });
    eventsEl.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-regatta]') : null;
      if (btn) root.dispatchEvent(new CustomEvent('drc:regatta', { bubbles: true, detail: { id: btn.dataset.regatta } }));
    });
    build(); update();
    return { update: update, jump: function (index) { jump((index * GAP + 2) / travel * total()); } };
  }

  /* ---------- ResourceRow ---------- */
  // chips: <button class="drc-chip" data-kind="pdf">  (data-kind="" shows everything)
  // rows:  <li class="drc-resource" data-kind="pdf guide">
  function ResourceRow(root) {
    var chips = root.querySelectorAll('.drc-chip'), rows = root.querySelectorAll('.drc-resource');
    var empty = root.querySelector('.drc-resources__empty');
    each(chips, function (chip) {
      chip.addEventListener('click', function () {
        var kind = chip.dataset.kind || '', shown = 0;
        each(chips, function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
        each(rows, function (row) {
          var on = !kind || (' ' + (row.dataset.kind || '') + ' ').indexOf(' ' + kind + ' ') >= 0;
          row.hidden = !on;
          if (on) shown++;
        });
        if (empty) empty.hidden = shown > 0;
      });
    });
  }

  /* ---------- JoinForm ---------- */
  // Checks on submit: every [required] control is filled (a checkbox: ticked) and the email looks like one.
  // A failing control gets aria-invalid, its .drc-field gets data-invalid and shows its .drc-field__error.
  // A valid submit fires "drc:join" (detail: the fields); call preventDefault() on it to keep the
  // done message back until your own request has succeeded.
  function JoinForm(form) {
    var tabs = [].slice.call(form.querySelectorAll('.drc-tabs button'));
    var cohort = form.querySelector('[name="cohort"]');
    var cohortLabel = cohort && form.querySelector('label[for="' + cohort.id + '"]');
    var done = form.querySelector('.drc-form__done');
    var trackName = (tabs[0] && tabs[0].dataset.track) || '';
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        tabs.forEach(function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
        trackName = t.dataset.track;
        var ob = trackName === 'ob';
        if (cohortLabel) cohortLabel.textContent = ob ? '기수 · 활동 연도' : '학번 · 과정';
        if (cohort) cohort.placeholder = ob ? '예: 14학번, 2014–2018' : '예: 26학번 학부';
      });
    });
    function valid(el) {
      if (el.type === 'checkbox') return !el.required || el.checked;
      var v = el.value.trim();
      if (el.required && !v) return false;
      return el.type !== 'email' || !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var firstBad = null, detail = { track: trackName };
      each(form.elements, function (el) {
        if (!el.name) return;
        detail[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
        var ok = valid(el), field = el.closest('.drc-field'), error = field && field.querySelector('.drc-field__error');
        el.setAttribute('aria-invalid', ok ? 'false' : 'true');
        if (field) field.dataset.invalid = ok ? 'false' : 'true';
        if (error) error.hidden = ok;
        if (!ok && !firstBad) firstBad = el;
      });
      if (firstBad) { if (done) done.hidden = true; firstBad.focus(); return; }
      var go = form.dispatchEvent(new CustomEvent('drc:join', { bubbles: true, cancelable: true, detail: detail }));
      if (done) done.hidden = !go;
    });
  }

  window.DRC = {
    StatBoard: StatBoard,
    CrewCard: CrewCard,
    BoatSeatMap: BoatSeatMap,
    HistoryCourse: HistoryCourse,
    ResourceRow: ResourceRow,
    JoinForm: JoinForm
  };
})();
