/* Project page behavior: theme, navigation, tabs, figure viewer, and the
   results explorer. No dependencies. Data comes from data.js, which
   tools/build_data.py generates from the paper's LaTeX tables. */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var SVGNS = 'http://www.w3.org/2000/svg';
  var root = document.documentElement;

  function h(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var kid = arguments[i];
      if (kid == null) continue;
      node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return node;
  }
  function s(tag, attrs) {
    var node = document.createElementNS(SVGNS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) node.appendChild(arguments[i]);
    return node;
  }
  function mq(query) { return window.matchMedia ? window.matchMedia(query) : { matches: false }; }

  /* ------------------------------------------------------------------ theme */
  var themeBtn = $('#theme-toggle');
  var THEME_COLOR = { light: '#ffffff', dark: '#0f1114' };
  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    if (themeBtn) themeBtn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    // An explicit choice must win over the OS setting for the browser chrome as well.
    $$('meta[name="theme-color"]').forEach(function (m) { m.removeAttribute('media'); m.setAttribute('content', THEME_COLOR[theme]); });
  }
  if (themeBtn) {
    themeBtn.setAttribute('aria-label', root.getAttribute('data-theme') === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem('theme', next); } catch (e) { /* private mode */ }
    });
  }
  var schemeQuery = mq('(prefers-color-scheme: dark)');
  if (schemeQuery.addEventListener) schemeQuery.addEventListener('change', function (e) {
    var stored = null;
    try { stored = localStorage.getItem('theme'); } catch (err) { /* ignore */ }
    if (stored !== 'light' && stored !== 'dark') root.setAttribute('data-theme', e.matches ? 'dark' : 'light');
  });

  /* -------------------------------------------------------------------- nav */
  var navLinks = $('#nav-links');
  var navMenu = $('#nav-menu');
  if (navMenu && navLinks) {
    var setMenu = function (open, focus) {
      navLinks.classList.toggle('open', open);
      navMenu.setAttribute('aria-expanded', String(open));
      navMenu.setAttribute('aria-label', open ? 'Close section menu' : 'Open section menu');
      if (open && focus) { var first = $('a', navLinks); if (first) first.focus(); }
    };
    navMenu.addEventListener('click', function () { setMenu(!navLinks.classList.contains('open'), true); });
    navLinks.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && navLinks.classList.contains('open')) { setMenu(false); navMenu.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (navLinks.classList.contains('open') && !e.target.closest('#nav-links, #nav-menu')) setMenu(false);
    });
  }

  // Scroll spy. The four finding sections share one nav entry; Limitations has none.
  var spyMap = { guide: '#guide', harness: '#harness', f1: '#f1', f2: '#f1', f3: '#f1', f4: '#f1', behavior: '#behavior', results: '#results', limitations: null, cite: '#cite' };
  var spySections = Object.keys(spyMap).map(function (id) { return document.getElementById(id); }).filter(Boolean);
  var spyTicking = false;
  function spy() {
    spyTicking = false;
    var line = 150, current = null;
    spySections.forEach(function (sec) { if (sec.getBoundingClientRect().top <= line) current = sec.id; });
    // The last section may be too short to reach the line on tall screens.
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = 'cite';
    var target = current ? spyMap[current] : null;
    $$('a', navLinks).forEach(function (a) {
      if (a.getAttribute('href') === target) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }
  if (navLinks) {
    window.addEventListener('scroll', function () { if (!spyTicking) { spyTicking = true; requestAnimationFrame(spy); } }, { passive: true });
    spy();
  }

  /* ------------------------------------------------------------------- tabs */
  $$('[data-tabs]').forEach(function (box) {
    var tabs = $$('[role="tab"]', box);
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) { panel.hidden = !on; panel.removeAttribute('data-initial'); }
      });
      if (focus) tab.focus();
    }
    select(tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0], false);
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
        if (next === null) return;
        e.preventDefault();
        select(tabs[(next + tabs.length) % tabs.length], true);
      });
    });
  });

  /* ----------------------------------------------------- segmented controls */
  // Groups inside `container` that share a data-key stay in sync.
  function bindSegments(container, onChange) {
    var state = {};
    var groups = $$('.segctl', container);
    function set(key, val, focusBtn) {
      state[key] = val;
      groups.forEach(function (g) {
        if (g.getAttribute('data-key') !== key) return;
        $$('button', g).forEach(function (b) {
          var on = b.getAttribute('data-val') === val;
          b.setAttribute('aria-checked', String(on));
          b.tabIndex = on ? 0 : -1;
        });
      });
      if (focusBtn) focusBtn.focus();
    }
    groups.forEach(function (group) {
      var key = group.getAttribute('data-key');
      var buttons = $$('button', group);
      buttons.forEach(function (b, i) {
        if (b.getAttribute('aria-checked') === 'true' && !(key in state)) state[key] = b.getAttribute('data-val');
        b.addEventListener('click', function () { set(key, b.getAttribute('data-val')); onChange(state); });
        b.addEventListener('keydown', function (e) {
          var d = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          var next = buttons[(i + d + buttons.length) % buttons.length];
          set(key, next.getAttribute('data-val'), next);
          onChange(state);
        });
      });
    });
    Object.keys(state).forEach(function (k) { set(k, state[k]); });
    return { state: state, set: set };
  }

  /* ---------------------------------------------------------------- details */
  // The setup details are open by default (and without JS); on phones they start closed.
  var setupBox = $('#setup-box');
  if (setupBox && mq('(max-width: 760px)').matches) setupBox.removeAttribute('open');
  // A link to a collapsed block opens it.
  function openTarget() {
    var id = location.hash.slice(1);
    if (!id) return;
    var el = document.getElementById(id);
    var box = el && el.closest('details');
    if (box && !box.open) { box.open = true; el.scrollIntoView(); }
  }
  window.addEventListener('hashchange', openTarget);
  openTarget();

  /* ---------------------------------------------------------- figure viewer */
  var lb = $('#lightbox');
  var lbImg = $('#lb-img');
  var lbStage = $('#lb-stage');
  var lbOpen = $('#lb-open');
  var lbHint = $('#lb-hint');
  var canDialog = !!(lb && typeof lb.showModal === 'function');
  var IMG_PAD = 24; // the viewer image has 12px of white padding on each side
  var lbAspect = 1.5, lbNatural = 0;
  function isSmall() { return lbStage.clientWidth < 700; }
  function isSvg() { return /\.svg(\?|#|$)/.test(lbImg.getAttribute('src') || ''); }
  // Width at which the whole figure fits the stage. An SVG reports a small intrinsic
  // size, so the fitted size has to come from the stage and the aspect ratio.
  function fitWidth() {
    var cs = getComputedStyle(lbStage);
    var availW = lbStage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var availH = lbStage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    var w = Math.min(availW, (availH - IMG_PAD) * lbAspect + IMG_PAD);
    if (!isSvg() && lbNatural) w = Math.min(w, lbNatural + IMG_PAD);
    return Math.max(160, Math.floor(w));
  }
  function fit() { lbStage.style.setProperty('--fw', fitWidth() + 'px'); }
  function zoomWidth() {
    var w = lbStage.clientWidth;
    if (isSmall()) return Math.round(Math.max(w * 3, 1000));
    var base = fitWidth();
    if (isSvg()) return Math.round(base * 1.6);
    return Math.round(Math.max(base * 1.6, Math.min(lbNatural || base * 2, base * 2.4)));
  }
  function setZoom(width, fx, fy) {
    lbStage.style.setProperty('--zw', Math.round(width) + 'px');
    lbStage.classList.add('zoomed');
    requestAnimationFrame(function () {
      lbStage.scrollLeft = fx * lbImg.offsetWidth - lbStage.clientWidth / 2;
      lbStage.scrollTop = fy * lbImg.offsetHeight - lbStage.clientHeight / 2;
    });
  }
  function unzoom() { lbStage.classList.remove('zoomed'); }
  function openLightbox(img) {
    unzoom();
    var src = img.currentSrc || img.getAttribute('src');
    lbImg.src = src;
    lbImg.alt = img.alt;
    lbOpen.href = src;
    // Size the fitted view straight away from the inline image, then confirm once the viewer image has loaded.
    var aw = img.naturalWidth || +img.getAttribute('width'), ah = img.naturalHeight || +img.getAttribute('height');
    lbAspect = aw && ah ? aw / ah : 1.5;
    lbNatural = img.naturalWidth || 0;
    lb.showModal();
    fit();
    var small = isSmall();
    lbHint.textContent = small ? 'Drag to pan. Tap the figure to fit it to the screen.' : 'Click the figure to zoom in, then drag or scroll to pan. Esc closes.';
    // On a phone the fitted view is as unreadable as the inline one, so start zoomed in.
    if (small) setZoom(zoomWidth(), 0, 0);
  }
  if (canDialog) {
    $$('[data-zoom]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        var img = document.getElementById(link.getAttribute('data-zoom'));
        if (!img) return;
        e.preventDefault();
        openLightbox(img);
      });
    });
    $$('.fig-frame').forEach(function (frame) {
      frame.addEventListener('click', function () { var img = $('img', frame); if (img) openLightbox(img); });
    });
    $('#lb-close').addEventListener('click', function () { lb.close(); });
    lbImg.addEventListener('load', function () {
      if (!lbImg.naturalWidth || !lbImg.naturalHeight) return;
      lbAspect = lbImg.naturalWidth / lbImg.naturalHeight;
      lbNatural = lbImg.naturalWidth;
      fit();
    });
    window.addEventListener('resize', function () { if (lb.open) fit(); });

    // Drag to pan while zoomed; a drag must not count as the click that zooms out.
    var drag = null, dragged = false;
    var onDragMove = function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; lbStage.classList.add('dragging'); }
      lbStage.scrollLeft = drag.left - dx;
      lbStage.scrollTop = drag.top - dy;
    };
    var onDragEnd = function () {
      if (!drag) return;
      dragged = drag.moved;
      drag = null;
      lbStage.classList.remove('dragging');
      window.removeEventListener('pointermove', onDragMove);
      window.removeEventListener('pointerup', onDragEnd);
    };
    lbStage.addEventListener('pointerdown', function (e) {
      dragged = false;
      if (e.pointerType === 'touch' || e.button !== 0 || !lbStage.classList.contains('zoomed')) return;
      drag = { x: e.clientX, y: e.clientY, left: lbStage.scrollLeft, top: lbStage.scrollTop, moved: false };
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragEnd);
    });
    lbStage.addEventListener('click', function (e) {
      if (dragged) { dragged = false; return; }
      var zoomed = lbStage.classList.contains('zoomed');
      if (e.target !== lbImg) { if (!zoomed) lb.close(); return; }
      if (zoomed) { unzoom(); return; }
      var rect = lbImg.getBoundingClientRect();
      setZoom(zoomWidth(), (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    });
    lb.addEventListener('keydown', function (e) {
      var zoomed = lbStage.classList.contains('zoomed');
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        if (!zoomed) setZoom(zoomWidth(), 0.5, 0.5);
        else lbStage.style.setProperty('--zw', Math.min(lbStage.clientWidth * 4, lbImg.offsetWidth * 1.25) + 'px');
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        if (!zoomed) return;
        var w = lbImg.offsetWidth * 0.8;
        if (w <= fitWidth() * 1.1) unzoom(); else lbStage.style.setProperty('--zw', w + 'px');
      } else if (e.key === '0') { e.preventDefault(); unzoom(); }
    });
    lb.addEventListener('close', function () { lbImg.removeAttribute('src'); unzoom(); });
  }

  /* ------------------------------------------------- tier-profile switcher */
  var tierBox = $('#tier-filters');
  if (tierBox) {
    var tierImg = $('#tier-img');
    var tierTitle = $('#tier-title');
    var tierOpen = $('#tier-open');
    var tierFig = tierImg.closest('.fig');
    var benchNames = { swe: 'SWE-Bench Verified', tb: 'Terminal-Bench 2.1' };
    var doneLoading = function () { tierFig.classList.remove('is-loading'); };
    tierImg.addEventListener('load', doneLoading);
    tierImg.addEventListener('error', doneLoading);
    bindSegments(tierBox, function (st) {
      var src = 'assets/img/behavior-' + st.bench + '-tiers-' + st.win + '.webp';
      if (tierImg.getAttribute('src') === src) return;
      tierFig.classList.add('is-loading');
      tierImg.src = src;
      tierOpen.href = src;
      var unit = st.bench === 'swe' ? 'turn' : 'step';
      tierImg.alt = benchNames[st.bench] + ' trajectory profiles at a ' + st.win + ' context window: a grid of stacked-area charts with one row per context strategy, T0 to T4, and one column per model, showing the share of runs still active at each ' + unit + ' by behavior phase.';
      tierTitle.textContent = benchNames[st.bench] + ' trajectory profiles at a ' + st.win + ' window';
    });
  }

  /* ------------------------------------------- scroll hints for wide tables */
  function watchScroller(box) {
    var update = function () {
      var max = box.scrollWidth - box.clientWidth;
      var scrollable = max > 8;
      box.classList.toggle('can-left', box.scrollLeft > 8);
      box.classList.toggle('can-right', max - box.scrollLeft > 8);
      // A scrollable region must be reachable from the keyboard.
      if (scrollable) { box.tabIndex = 0; box.setAttribute('role', 'region'); if (!box.hasAttribute('aria-label')) box.setAttribute('aria-label', 'Scrollable table'); }
      else { box.removeAttribute('tabindex'); box.removeAttribute('role'); }
    };
    box.addEventListener('scroll', update, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(update).observe(box);
    else window.addEventListener('resize', update);
    update();
    return update;
  }
  var scrollerUpdates = $$('.table-scroll').map(watchScroller);

  /* ------------------------------------------------------------ copy bibtex */
  var bibBtn = $('#bib-copy');
  if (bibBtn) {
    bibBtn.addEventListener('click', function () {
      var text = $('#bibtex').textContent;
      var label = $('span', bibBtn);
      var done = function () {
        bibBtn.classList.add('done');
        label.textContent = 'Copied';
        setTimeout(function () { bibBtn.classList.remove('done'); label.textContent = 'Copy BibTeX'; }, 2000);
      };
      var fallback = function () {
        var ta = h('textarea', { 'aria-hidden': 'true' });
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    });
  }

  /* ================================================================ explorer */
  var DATA = window.HARNESS_DATA;
  var explorer = $('#explorer');
  if (!DATA || !explorer) return;

  var TIERS = DATA.tiers.map(function (t) { return t.id; });
  var TIER_LABEL = { T0: 'No management', T1: 'Elision', T2: 'Elision + recall', T3: 'Summarization', T4: 'All three, staged' };
  var DRAW_ORDER = ['T1', 'T2', 'T3', 'T0', 'T4'];
  // The success-rate axis starts at zero and follows the selected model in 15-point
  // steps. It never ends below 30, so that a weak model's small gaps are not blown up.
  function srScale(max) {
    var top = Math.max(30, Math.ceil((max + 1) / 15) * 15);
    return ticksFor(top <= 30 ? 10 : 15, top);
  }
  var tooltip = $('#tooltip');
  var state = { bench: 'swe', model: 'n550' };

  function modelById(id) { return DATA.models.filter(function (m) { return m.id === id; })[0]; }
  function res(bench, model) { return DATA.benchmarks[bench].results[model]; }
  function fmtSR(v) { return v.toFixed(1); }
  function fmtCost(v) { return '$' + v.toFixed(2); }

  /* ---- one marker shape per strategy, so identity never rests on colour alone ---- */
  function marker(tier, x, y, r, cls) {
    var f = function (v) { return v.toFixed(1); };
    if (tier === 'T0') return s('rect', { class: cls, x: f(x - r * 0.9), y: f(y - r * 0.9), width: f(r * 1.8), height: f(r * 1.8), rx: 1.5 });
    if (tier === 'T1') return s('path', { class: cls, d: 'M' + f(x) + ' ' + f(y - r * 1.2) + 'L' + f(x + r * 1.15) + ' ' + f(y + r * 0.85) + 'L' + f(x - r * 1.15) + ' ' + f(y + r * 0.85) + 'Z' });
    if (tier === 'T2') return s('path', { class: cls, d: 'M' + f(x) + ' ' + f(y + r * 1.2) + 'L' + f(x + r * 1.15) + ' ' + f(y - r * 0.85) + 'L' + f(x - r * 1.15) + ' ' + f(y - r * 0.85) + 'Z' });
    if (tier === 'T3') return s('path', { class: cls, d: 'M' + f(x) + ' ' + f(y - r * 1.25) + 'L' + f(x + r * 1.1) + ' ' + f(y) + 'L' + f(x) + ' ' + f(y + r * 1.25) + 'L' + f(x - r * 1.1) + ' ' + f(y) + 'Z' });
    return s('circle', { class: cls, cx: f(x), cy: f(y), r: r });
  }
  function keySwatch(tier) {
    return s('svg', { class: 'key ' + tier.toLowerCase(), viewBox: '0 0 26 12', 'aria-hidden': 'true' },
      s('line', { x1: 1, y1: 6, x2: 25, y2: 6 }), marker(tier, 13, 6, 3.6, 'mkr'));
  }

  /* ---- legend: hover previews a strategy, click pins it ---- */
  var legend = $('#tier-legend');
  var pinnedTier = null;
  TIERS.forEach(function (t) {
    var btn = h('button', { type: 'button', class: t.toLowerCase(), 'data-tier': t, 'aria-pressed': 'false' }, keySwatch(t), h('b', { text: t }), TIER_LABEL[t]);
    btn.addEventListener('pointerenter', function () { highlight(t); });
    btn.addEventListener('pointerleave', function () { highlight(pinnedTier); });
    btn.addEventListener('focus', function () { highlight(t); });
    btn.addEventListener('blur', function () { highlight(pinnedTier); });
    btn.addEventListener('click', function () {
      pinnedTier = pinnedTier === t ? null : t;
      $$('button', legend).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tier') === pinnedTier)); });
      highlight(pinnedTier);
    });
    legend.appendChild(h('li', null, btn));
  });
  function highlight(tier) {
    $$('.chart', explorer).forEach(function (c) {
      c.classList.toggle('dim', !!tier);
      $$('.ch-series', c).forEach(function (g) { g.classList.toggle('hot', g.getAttribute('data-tier') === tier); });
    });
    $$('button', legend).forEach(function (b) { b.classList.toggle('hot', b.getAttribute('data-tier') === tier); });
  }

  /* ---- scales ---- */
  function niceScale(max) {
    var bases = [1, 1.5, 2, 2.5, 3, 5, 10];
    var pow = Math.pow(10, Math.floor(Math.log10(max / 6)));
    var step = null;
    for (var p = pow; step === null; p *= 10) {
      for (var i = 0; i < bases.length; i++) {
        var cand = bases[i] * p;
        if (Math.ceil(max / cand - 1e-9) <= 6) { step = cand; break; }
      }
    }
    return ticksFor(step, Math.max(2, Math.ceil(max / step - 1e-9)) * step);
  }
  function ticksFor(step, top) {
    var ticks = [];
    for (var v = 0; v <= top + step / 1e6; v += step) ticks.push(+v.toFixed(6));
    return { step: step, top: ticks[ticks.length - 1], ticks: ticks };
  }
  function tickFormat(metric, step) {
    if (metric === 'sr') return function (v) { return String(Math.round(v * 10) / 10); };
    var d = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
    return function (v) { return '$' + v.toFixed(d); };
  }

  /* ---- tooltips: follow the pointer, or dock above the plot for touch and keyboard ---- */
  var pinnedChart = null;
  function hideTooltip() { tooltip.hidden = true; if (pinnedChart) { pinnedChart.clear(); pinnedChart = null; } }
  document.addEventListener('pointerdown', function (e) {
    if (pinnedChart && !e.target.closest('.chart')) hideTooltip();
  });
  function fillTooltip(metric, wi) {
    var r = res(state.bench, state.model);
    tooltip.textContent = '';
    tooltip.appendChild(h('div', { class: 'tt-head' }, h('b', { text: DATA.windows[wi] }), ' window · ' + (metric === 'sr' ? 'success rate' : 'cost per task')));
    var anySig = false;
    TIERS.forEach(function (t) {
      var c = r.grid[t][wi];
      var star = metric === 'sr' && c.sig;
      if (star) anySig = true;
      tooltip.appendChild(h('div', { class: 'tt-row' },
        keySwatch(t),
        h('span', { class: 'tt-name' }, h('b', { text: t }), TIER_LABEL[t]),
        h('span', { class: 'tt-val', text: (metric === 'sr' ? fmtSR(c.sr) + '%' : fmtCost(c.cost)) + (star ? '*' : '') })));
    });
    if (anySig) tooltip.appendChild(h('div', { class: 'tt-foot', text: '* differs significantly from T0 (q < 0.05)' }));
    tooltip.hidden = false;
  }
  function placeAtPointer(cx, cy) {
    var tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
    var left = cx + 16;
    if (left + tw > window.innerWidth - 8) left = cx - tw - 16;
    tooltip.style.left = Math.max(8, left) + 'px';
    tooltip.style.top = Math.max(8, Math.min(window.innerHeight - th - 8, cy - th / 2)) + 'px';
  }
  function dockAbove(rect, cx) {
    var tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
    var top = rect.top - th - 6;
    if (top < 68) top = Math.min(window.innerHeight - th - 8, rect.bottom + 6);
    tooltip.style.left = Math.max(8, Math.min(window.innerWidth - tw - 8, cx - tw / 2)) + 'px';
    tooltip.style.top = top + 'px';
  }

  /* ---- line chart ---- */
  function drawChart(host, metric) {
    var r = res(state.bench, state.model);
    var W = Math.max(280, Math.round(host.clientWidth));
    var H = W < 430 ? 280 : 316;
    var m = { l: metric === 'sr' ? 34 : 46, r: 40, t: 14, b: 44 };
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var vals = {};
    var max = 0;
    TIERS.forEach(function (t) {
      vals[t] = r.grid[t].map(function (c) { return c[metric]; });
      max = Math.max(max, Math.max.apply(null, vals[t]));
    });
    var sc = metric === 'sr' ? srScale(max) : niceScale(max);
    var fmtTick = tickFormat(metric, sc.step);
    var pad = Math.min(26, pw * 0.07);
    var x = function (i) { return m.l + pad + i * (pw - 2 * pad) / 3; };
    var y = function (v) { return m.t + ph - (v / sc.top) * ph; };

    var benchName = DATA.benchmarks[state.bench].name;
    var modelName = modelById(state.model).name;
    var t0 = vals.T0, t4 = vals.T4;
    var fmt = metric === 'sr' ? function (v) { return fmtSR(v) + '%'; } : fmtCost;
    var summary = (metric === 'sr' ? 'Success rate' : 'Mean cost per task') + ' by context window for ' + modelName + ' on ' + benchName +
      '. Without management (T0) it goes from ' + fmt(t0[0]) + ' at 32k to ' + fmt(t0[3]) + ' at 128k; with the full strategy (T4) from ' + fmt(t4[0]) + ' to ' + fmt(t4[3]) +
      '. Use the left and right arrow keys to read each window; all values are in the table below.';

    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', tabindex: '0', 'aria-label': summary });

    sc.ticks.forEach(function (tv) {
      var yy = Math.round(y(tv)) + 0.5;
      svg.appendChild(s('line', { class: tv === 0 ? 'ch-base' : 'ch-grid', x1: m.l, x2: W - m.r, y1: yy, y2: yy }));
      svg.appendChild(s('text', { class: 'ch-tick', x: m.l - 8, y: yy + 4, 'text-anchor': 'end', text: fmtTick(tv) }));
    });
    DATA.windows.forEach(function (w, i) {
      svg.appendChild(s('text', { class: 'ch-xtick', x: x(i), y: m.t + ph + 19, 'text-anchor': 'middle', text: w }));
    });
    svg.appendChild(s('text', { class: 'ch-axis-title', x: m.l + pw / 2, y: H - 6, 'text-anchor': 'middle', text: 'Context-window budget (tokens)' }));

    var cross = s('line', { class: 'ch-cross', y1: m.t, y2: m.t + ph, visibility: 'hidden' });
    svg.appendChild(cross);

    DRAW_ORDER.forEach(function (t) {
      var g = s('g', { class: 'ch-series ' + t.toLowerCase(), 'data-tier': t });
      var d = vals[t].map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' ');
      g.appendChild(s('path', { class: 'ch-line', d: d }));
      vals[t].forEach(function (v, i) {
        // Only the success-rate chart carries the significance test; T0 is the reference.
        var hollow = metric === 'sr' && t !== 'T0' && !r.grid[t][i].sig;
        g.appendChild(marker(t, x(i), y(v), hollow ? 4 : 4.6, 'ch-dot' + (hollow ? ' hollow' : '')));
      });
      svg.appendChild(g);
    });

    // Direct labels at the line ends, pushed apart and joined by leader lines.
    var labels = TIERS.map(function (t) { return { t: t, y0: y(vals[t][3]), y: y(vals[t][3]) }; }).sort(function (a, b) { return a.y - b.y; });
    var gap = 14;
    for (var pass = 0; pass < 12; pass++) {
      for (var i = 1; i < labels.length; i++) {
        var over = labels[i - 1].y + gap - labels[i].y;
        if (over > 0) { labels[i - 1].y -= over / 2; labels[i].y += over / 2; }
      }
      labels.forEach(function (L) { L.y = Math.max(m.t + 5, Math.min(m.t + ph - 2, L.y)); });
    }
    var lx = x(3) + 10;
    labels.forEach(function (L) {
      var g = s('g', { class: 'ch-series ' + L.t.toLowerCase(), 'data-tier': L.t });
      if (Math.abs(L.y - L.y0) > 2) g.appendChild(s('path', { class: 'ch-leader', d: 'M' + (lx - 2) + ' ' + L.y0.toFixed(1) + ' L' + (lx + 7) + ' ' + L.y.toFixed(1) }));
      g.appendChild(s('text', { class: 'ch-lab', x: lx + 10, y: L.y + 4, text: L.t }));
      svg.appendChild(g);
    });

    // A crosshair that snaps to the nearest window, for pointer, touch and keyboard.
    var hit = s('rect', { class: 'ch-hit', x: m.l, y: m.t, width: pw, height: ph + 26 });
    svg.appendChild(hit);
    var active = -1;
    var self = { clear: function () { active = -1; cross.setAttribute('visibility', 'hidden'); } };
    function show(i) {
      active = i;
      var xx = Math.round(x(i)) + 0.5;
      cross.setAttribute('x1', xx); cross.setAttribute('x2', xx); cross.setAttribute('visibility', 'visible');
      fillTooltip(metric, i);
    }
    function showDocked(i) {
      show(i);
      var rect = svg.getBoundingClientRect();
      dockAbove(rect, rect.left + x(i) * (rect.width / W));
    }
    function nearest(clientX) {
      var rect = svg.getBoundingClientRect();
      var px = (clientX - rect.left) * (W / rect.width);
      var best = 0, bd = Infinity;
      for (var i = 0; i < 4; i++) { var dd = Math.abs(px - x(i)); if (dd < bd) { bd = dd; best = i; } }
      return best;
    }
    hit.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      if (pinnedChart && pinnedChart !== self) hideTooltip();
      show(nearest(e.clientX));
      placeAtPointer(e.clientX, e.clientY);
    });
    hit.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      if (pinnedChart && pinnedChart !== self) hideTooltip();
      pinnedChart = self;
      showDocked(nearest(e.clientX));
    });
    hit.addEventListener('pointerleave', function () { if (pinnedChart !== self) { self.clear(); tooltip.hidden = true; } });
    svg.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { hideTooltip(); self.clear(); return; }
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      if (pinnedChart && pinnedChart !== self) hideTooltip();
      pinnedChart = self;
      showDocked(active < 0 ? (d > 0 ? 0 : 3) : Math.max(0, Math.min(3, active + d)));
    });
    svg.addEventListener('blur', function () { if (pinnedChart === self) hideTooltip(); });

    host.textContent = '';
    host.appendChild(svg);
  }

  /* ---- full table: all four models on wide screens, the selected one on phones ---- */
  var narrowTable = mq('(max-width: 760px)');
  function drawTable() {
    var bench = DATA.benchmarks[state.bench];
    var wrap = $('#full-table-wrap');
    var narrow = narrowTable.matches;
    var models = narrow ? [modelById(state.model)] : DATA.models;
    var sel = function (id) { return !narrow && id === state.model ? ' sel' : ''; };

    var top = h('tr', null, h('th', { scope: 'col', colspan: '2', class: 'l', text: 'Setting' }));
    var sub = h('tr', null, h('th', { scope: 'col', class: 'l', text: narrow ? 'Win.' : 'Window' }), h('th', { scope: 'col', class: 'l', text: 'Strategy' }));
    models.forEach(function (mo) {
      top.appendChild(h('th', { scope: 'colgroup', colspan: '2', class: 'msep' + sel(mo.id), text: mo.name }));
      sub.appendChild(h('th', { scope: 'col', class: 'msep' + sel(mo.id), text: 'SR' }));
      sub.appendChild(h('th', { scope: 'col', class: sel(mo.id).trim(), text: 'Cost' }));
    });
    var tbody = h('tbody');
    function cells(tr, getCell) {
      models.forEach(function (mo) {
        var c = getCell(bench.results[mo.id]);
        var td = h('td', { class: 'msep' + sel(mo.id) + (c.best ? ' best' : '') }, fmtSR(c.sr));
        td.appendChild(h('sup', { class: c.sig ? '' : 'star-pad', text: '*' }));
        tr.appendChild(td);
        tr.appendChild(h('td', { class: 'cost' + sel(mo.id), text: c.cost.toFixed(2) }));
      });
    }
    DATA.windows.forEach(function (w, wi) {
      TIERS.forEach(function (t, ti) {
        var tr = h('tr', { class: ti === 0 && wi > 0 ? 'gsep' : '' });
        if (ti === 0) tr.appendChild(h('th', { scope: 'rowgroup', rowspan: wi === 3 ? '7' : '5', class: 'win', text: w }));
        tr.appendChild(h('th', { scope: 'row' }, h('span', { class: 'tier ' + t.toLowerCase(), text: t })));
        cells(tr, function (r) { return r.grid[t][wi]; });
        tbody.appendChild(tr);
      });
    });
    [[narrow ? 'T4 no plan' : 'T4, planning off', 'noplan'], [narrow ? 'T4 bash-only' : 'T4, bash-only', 'bash']].forEach(function (row) {
      var tr = h('tr');
      tr.appendChild(h('th', { scope: 'row' }, h('span', { class: 'tier t4', text: row[0] })));
      cells(tr, function (r) { return r[row[1]]; });
      tbody.appendChild(tr);
    });
    var who = narrow ? modelById(state.model).name : 'four models';
    var table = h('table', { class: 'full' },
      h('caption', { class: 'sr-only', text: bench.name + ': success rate (percent) and mean cost per task (US dollars) for all 22 settings, ' + who + '.' }),
      h('thead', null, top, sub), tbody);
    wrap.textContent = '';
    wrap.appendChild(table);
    $('#table-sub').textContent = bench.name + ', ' + bench.tasks + ' tasks' + (narrow ? ', ' + modelById(state.model).name : '') +
      '. Success rate (SR, %) and mean cost per task ($).' + (narrow ? '' : ' The selected model is highlighted.');
    scrollerUpdates.forEach(function (fn) { fn(); });
  }

  /* ---- wire up ---- */
  var chartSR = $('#chart-sr'), chartCost = $('#chart-cost');
  function drawCharts() {
    drawChart(chartSR, 'sr');
    drawChart(chartCost, 'cost');
    highlight(pinnedTier);
    $('#sr-note').textContent = state.bench === 'tb' ? 'Terminal-Bench has 89 tasks, so one task is 1.1 points.' : '';
  }
  function drawAll() { hideTooltip(); drawCharts(); drawTable(); }

  var validBench = function (v) { return Object.prototype.hasOwnProperty.call(DATA.benchmarks, v); };
  var validModel = function (v) { return !!modelById(v); };
  var seg = bindSegments(explorer, function (st) {
    state.bench = st.bench; state.model = st.model;
    drawAll();
    // Keep the view shareable: ?bench=tb&model=n30#results
    try { history.replaceState(null, '', '?bench=' + state.bench + '&model=' + state.model + location.hash); } catch (e) { /* file:// */ }
  });
  state.bench = seg.state.bench || state.bench;
  state.model = seg.state.model || state.model;
  try {
    var params = new URLSearchParams(location.search);
    if (validBench(params.get('bench'))) { state.bench = params.get('bench'); seg.set('bench', state.bench); }
    if (validModel(params.get('model'))) { state.model = params.get('model'); seg.set('model', state.model); }
  } catch (e) { /* old browser */ }
  drawAll();

  var lastW = chartSR.clientWidth;
  var raf = 0;
  var onResize = function () {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      if (chartSR.clientWidth !== lastW) { lastW = chartSR.clientWidth; hideTooltip(); drawCharts(); }
    });
  };
  if (window.ResizeObserver) new ResizeObserver(onResize).observe(chartSR);
  else window.addEventListener('resize', onResize);
  if (narrowTable.addEventListener) narrowTable.addEventListener('change', drawTable);
  window.addEventListener('scroll', function () { if (!tooltip.hidden && !pinnedChart) tooltip.hidden = true; }, { passive: true });
})();
