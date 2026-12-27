/* Inspector's Toolbox — work-only toolbox.
   Strapping lookup + on-page TOV calculator (automatic critical zone),
   vessel-calculation intake, and the Work Toolbox (reference heights,
   barge info, contacts, converters) from data/work.json.
   No add/edit/delete controls anywhere. No API keys, nothing personal. */
(function () {
  'use strict';

  var TITLES = {
    strapping: 'Strapping Charts', inforef: 'Barge Info and Reference', vessel: 'Vessel Calculations', vesseldocs: 'Vessel Document Checklist', work: 'Converters',
    bargecalc: 'Reinauer Barge Calculations', vef: 'VEF', guides: 'Guides & Checklists',
    instruments: 'Instruments', equip: 'Equipment Inventory', contacts: 'Contacts', draftmarks: 'Draft Marks',
    apichapters: 'API Chapters', vocab: 'Vocabulary', more: 'More', termmaps: 'Terminal Maps', tankexamples: 'Shore Tank Examples', timelog: 'Time Log', water: 'Water History'
  };
  var DOCK = ['strapping', 'inforef', 'bargecalc', 'instruments', 'more'];
  var HOME = 'strapping';

  /* ---------- navigation (folder semantics, per the owner) ----------
     Pages are folders off the main page (HOME). The back arrow steps OUT
     to the main page in one press — it never walks the visit history. */
  var current = HOME;

  function show(page) {
    current = page;
    document.querySelectorAll('.page').forEach(function (p) { p.hidden = true; });
    var el = document.getElementById('page-' + page);
    if (el) el.hidden = false;
    document.getElementById('pageTitle').textContent = TITLES[page] || page;
    document.getElementById('backBtn').classList.toggle('show', current !== HOME);
    document.querySelectorAll('.nav-item').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-nav') === page);
    });
    var dockPage = favDockPages().indexOf(page) >= 0 ? page : 'more';
    document.querySelectorAll('.dock-item').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-nav') === dockPage);
    });
    document.getElementById('main').scrollTop = 0;
    window.scrollTo(0, 0);
    if (page === 'work') initWork();
    if (page === 'inforef') initWork();
    if (page === 'bargecalc') initBargeCalc();
    if (page === 'vef') initVef();
    if (page === 'instruments') initInstruments();
    if (page === 'equip') initEquip();
    if (page === 'guides') initGuides();
    if (page === 'draftmarks') initDm();
    if (page === 'apichapters') initApi();
    if (page === 'vocab') initVocab();
    if (page === 'contacts') initWork();
    if (page === 'termmaps') initTermMaps();
    if (page === 'tankexamples') initTankExamples();
    if (page === 'water') initWater();
    if (page === 'timelog') initTimelog();
  }

  function navigate(page) {
    if (page === current) { show(page); return; }
    history.pushState({ cc: page }, '');
    show(page);
  }

  function goBack() {
    if (current !== HOME) show(HOME);
  }

  // Re-armed trap: seed one state; every popstate steps back INSIDE the app
  // and re-arms, so phone/browser Back never leaves the app.
  history.replaceState({ cc: HOME }, '');
  history.pushState({ cc: HOME }, '');
  window.addEventListener('popstate', function () {
    goBack();
    history.pushState({ cc: current }, '');
  });
  document.getElementById('backBtn').addEventListener('click', function () {
    goBack();
  });
  document.querySelectorAll('[data-nav]').forEach(function (b) {
    b.addEventListener('click', function () { navigate(b.getAttribute('data-nav')); });
  });

  /* ---------- storage helpers ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* unavailable */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* unavailable */ } }
  function hasKey(k) { return !!lsGet(k); }
  function loadJSON(k, fallback) {
    try {
      var raw = lsGet(k);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return (v === null || v === undefined) ? fallback : v;
    } catch (e) { return fallback; }
  }
  function saveJSON(k, v) { lsSet(k, JSON.stringify(v)); }
  function natCmp(a, b) {
    var ax = String(a).split(/(\d+)/), bx = String(b).split(/(\d+)/);
    for (var i = 0; i < Math.max(ax.length, bx.length); i++) {
      if (ax[i] === undefined) return -1;
      if (bx[i] === undefined) return 1;
      var an = /^\d+$/.test(ax[i]) ? parseInt(ax[i], 10) : ax[i].toLowerCase();
      var bn = /^\d+$/.test(bx[i]) ? parseInt(bx[i], 10) : bx[i].toLowerCase();
      if (an < bn) return -1;
      if (an > bn) return 1;
    }
    return 0;
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---------- voice input (every data entry gets a voice option) ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function voiceHint(btn, text) {
    var hint = btn.parentElement.querySelector('.voice-hint');
    if (!hint) {
      hint = document.createElement('div');
      hint.className = 'voice-hint muted small';
      btn.parentElement.appendChild(hint);
    }
    hint.textContent = text;
  }
  function attachVoice(btn) {
    var target = document.getElementById(btn.getAttribute('data-voice'));
    if (!target) return;
    btn.addEventListener('click', function () {
      if (!SR) {
        voiceHint(btn, "Voice typing isn't available in this browser — use your keyboard's microphone key instead.");
        return;
      }
      if (btn._rec) { try { btn._rec.stop(); } catch (e) { /* already stopped */ } return; }
      var rec;
      try { rec = new SR(); } catch (e) {
        voiceHint(btn, "Voice typing isn't available in this browser — use your keyboard's microphone key instead.");
        return;
      }
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      btn._rec = rec;
      btn.classList.add('listening');
      btn.textContent = 'Listening…';
      rec.onresult = function (ev) {
        var text = '';
        for (var i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript;
        text = text.trim();
        if (text) {
          target.value = target.value ? (target.value.replace(/\s+$/, '') + ' ' + text) : text;
          target.dispatchEvent(new Event('input', { bubbles: true }));
        }
      };
      function done() {
        btn._rec = null;
        btn.classList.remove('listening');
        btn.textContent = 'Voice';
      }
      rec.onend = done;
      rec.onerror = function (ev) {
        done();
        if (ev && ev.error === 'not-allowed') {
          voiceHint(btn, 'Microphone is blocked for this site — allow microphone access in the browser, or use your keyboard\'s microphone key.');
        }
      };
      try { rec.start(); } catch (e) { done(); }
    });
  }
  document.querySelectorAll('.voice-btn').forEach(attachVoice);

  /* ---------- strapping data + TOV calculator ---------- */
  var LIB = null;        // strapping.json
  var TABLES = null;     // tables.json (loaded on demand; owned by the transcription pipeline)
  var termByName = {};

  function fillSelect(sel, items, placeholder) {
    sel.innerHTML = '';
    var o = document.createElement('option');
    o.value = ''; o.textContent = placeholder;
    sel.appendChild(o);
    items.forEach(function (it) {
      var op = document.createElement('option');
      op.value = it.value; op.textContent = it.label;
      sel.appendChild(op);
    });
  }

  function wireChain(tSel, kSel, cSel, onChart) {
    tSel.addEventListener('change', function () {
      var t = termByName[tSel.value];
      fillSelect(kSel, t ? t.tanks.map(function (tk) { return { value: tk.tank, label: 'Tank ' + tk.tank }; }) : [], 'Pick a tank…');
      kSel.disabled = !t;
      fillSelect(cSel, [], 'Pick a chart…');
      cSel.disabled = true;
      onChart(null);
    });
    kSel.addEventListener('change', function () {
      var t = termByName[tSel.value];
      var tk = t ? t.tanks.filter(function (x) { return x.tank === kSel.value; })[0] : null;
      fillSelect(cSel, tk ? tk.charts.map(function (ch) { return { value: ch.id, label: ch.label }; }) : [], 'Pick a chart…');
      cSel.disabled = !tk;
      onChart(null);
    });
    cSel.addEventListener('change', function () {
      var t = termByName[tSel.value];
      var tk = t ? t.tanks.filter(function (x) { return x.tank === kSel.value; })[0] : null;
      var ch = tk ? tk.charts.filter(function (x) { return x.id === cSel.value; })[0] : null;
      onChart(ch ? { terminal: t, tank: tk, chart: ch } : null);
    });
  }

  function loadTables() {
    if (TABLES) return Promise.resolve(TABLES);
    return fetch('data/tables.json').then(function (r) { return r.json(); })
      .then(function (j) { TABLES = j; return j; })
      .catch(function () { TABLES = { tables: {} }; return TABLES; });
  }

  var stSel = null;
  function renderStDetail() {
    var box = document.getElementById('stDetail');
    document.getElementById('stResult').hidden = true;
    var nd = document.getElementById('stNoData');
    nd.hidden = true;
    if (!stSel) { box.hidden = true; return; }
    var ch = stSel.chart;
    document.getElementById('stDetailTitle').textContent =
      stSel.terminal.name + ' Tank ' + stSel.tank.tank;
    var rows = [['Table type', ch.table || '—']];
    if (ch.roof) rows.push(['Roof', ch.roof]);
    if (ch.api) rows.push(['API gravity', ch.api]);
    if (ch.product) rows.push(['Product', ch.product]);
    if (ch.gaugeHt) rows.push(['Gauge height', ch.gaugeHt]);
    if (ch.strapped || ch.by) rows.push(['Strapped', (ch.strapped || '') + (ch.by ? (ch.strapped ? ' by ' : 'by ') + ch.by : '')]);
    var tbl = TABLES && TABLES.tables ? TABLES.tables[ch.id] : null;
    if (tbl && tbl.critZones && tbl.critZones.length) {
      rows.push(['Critical zone', tbl.critZones.map(function (z, zi) {
        var lbl = tbl.critZones.length === 2 ? (zi === 0 ? 'Low ' : 'High ') : '';
        return lbl + bgFmtGauge(z[0]) + ' to ' + bgFmtGauge(z[1]);
      }).join(' · ')]);
    }
    if (ch.corrections) rows.push(['Corrections', ch.corrections]);
    if (tbl && tbl.fractions && tbl.fractions.increments && tbl.fractions.increments['0.125'] != null) {
      // Volume of 1/8" of level on this tank — straight from the chart's
      // printed fractions table, never derived from the table's slope.
      rows.push(['Volume per 1/8″', fmtPer8(tbl.fractions.increments['0.125'], tbl.unit || '') + ' (fractions table)']);
    }
    var wh = stSel.tank.waterHistory;
    if (wh && wh.length) {
      var wSorted = wh.slice().sort(function (a, b) { return (b.date || '') < (a.date || '') ? -1 : 1; });
      wSorted.forEach(function (w, wi) {
        rows.push([wi === 0 ? 'History of Water' : (w.date || ''),
          (w.gauge || 'Unknown') + (w.date ? ' · ' + w.date : '') + (w.job ? ' · Job ' + w.job : '')]);
      });
    } else {
      rows.push(['History of Water', 'No record']);
    }
    rows.push(['Interpolation table', tbl ? 'On file — calculator live' : 'Not present']);
    document.getElementById('stDetailList').innerHTML = rows.map(function (r) {
      return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>';
    }).join('');
    box.hidden = false;
    if (TABLES && !tbl) {
      nd.innerHTML = 'This chart\'s gauge/volume table has not been transcribed yet, so the calculator has ' +
        'nothing to interpolate from. The chart itself is on record above — once its table is transcribed, ' +
        'the calculator works from it directly.';
      nd.hidden = false;
    }
  }
  wireChain(
    document.getElementById('stTerminal'), document.getElementById('stTank'), document.getElementById('stChart'),
    function (sel) { stSel = sel; renderStDetail(); });

  /* --- shown-work formatting for the TOV calculator ---
     Gauges render as feet'inches" with fraction glyphs for eighths;
     gallons render whole, barrels keep two decimals (the charts' own precision). */
  var FRAC_GLYPHS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
  function fmtInchesVal(v) {
    var whole = Math.floor(v + 1e-9);
    var frac = v - whole;
    var e = Math.round(frac * 8);
    if (e === 8) { whole += 1; e = 0; }
    if (Math.abs(frac * 8 - e) < 0.02) {
      if (whole === 0 && e === 0) return '0';
      return (whole > 0 ? String(whole) : '') + FRAC_GLYPHS[e];
    }
    return String(Math.round(v * 100) / 100);
  }
  /* Barge Calc house format (owner's spec, Nov 30 2026): feet-dash-inches
     with a written fraction — 3-9 1/4. No feet/inches words, no ' or " marks,
     no glyphs. Corrections render as a signed inch fraction: +3/8. */
  var BG_FRACS = ['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'];
  function bgFmtGauge(totalIn) {
    var e8 = Math.round(totalIn * 8);
    var feet = Math.floor(e8 / 96);
    var rem = e8 - feet * 96;
    var whole = Math.floor(rem / 8);
    var f = BG_FRACS[rem - whole * 8];
    return feet + '-' + whole + (f ? ' ' + f : '');
  }
  function bgFmtCorr(inches) {
    var e8 = Math.round(inches * 8);
    if (e8 === 0) return '0';
    var a = Math.abs(e8);
    var whole = Math.floor(a / 8);
    var f = BG_FRACS[a - whole * 8];
    return (e8 > 0 ? '+' : '-') + (whole ? String(whole) : '') + (f ? (whole ? ' ' : '') + f : '');
  }
  function bgTankLabel(t) {
    var m = String(t).match(/^(\d+)([PSC])$/);
    if (!m) return String(t);
    return m[1] + (m[2] === 'P' ? ' Port' : m[2] === 'S' ? ' Starboard' : ' Center');
  }
  function fmtGauge(totalIn) {
    var t = Math.round(totalIn * 10000) / 10000;
    var feet = Math.floor(t / 12);
    var s = fmtInchesVal(t - feet * 12);
    if (s === '12') { feet += 1; s = '0'; }
    if (!/\d/.test(s)) s = '0' + s; // glyph-only inches still show the 0: 4'0½"
    return feet + "'" + s + '"';
  }
  function shortUnit(unit) {
    var u = (unit || '').toLowerCase();
    if (u.indexOf('gallon') === 0) return 'gal';
    if (u.indexOf('barrel') === 0) return 'bbl';
    return unit || '';
  }
  function fmtExact(v) {
    return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function fmtBig(v, unit) {
    if (unit === 'barrels') return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return Math.round(v).toLocaleString('en-US');
  }
  function fmtInc(inc, unit) {
    if (unit === 'barrels') return (Math.round(inc * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return Math.round(inc).toLocaleString('en-US');
  }
  // A fractions-table increment shown his way: barrels first, gallons in
  // parentheses — "21 bbl (882 gal)". The printed value stays exact in its
  // own unit; the converted figure is rounded to whole gallons / 2dp bbl.
  function fmtPer8(inc, unit) {
    var LITERS_PER_BBL = 158.987294928, LITERS_PER_GAL = 3.785411784;
    var liters = null;
    if (unit === 'barrels') liters = Math.abs(inc) * LITERS_PER_BBL;
    else if (unit === 'gallons') liters = Math.abs(inc) * LITERS_PER_GAL;
    else if (unit === 'liters') liters = Math.abs(inc);
    if (liters === null) return fmtInc(Math.abs(inc), unit) + ' ' + shortUnit(unit);
    var bbl = liters / LITERS_PER_BBL, gal = liters / LITERS_PER_GAL;
    return fmtInc(bbl, 'barrels') + ' bbl (' + Math.round(gal).toLocaleString('en-US') + ' gal)';
  }
  // Breakdown block for one figure: the chart points the interpolation used,
  // then the step gain. Rendered above the figure's big number.
  function breakdownHTML(label, gaugeIn, r, unit) {
    var h = '<div class="work-block"><div class="work-head">' + esc(label) + ' — gauge ' +
      esc(fmtGauge(gaugeIn)) + '</div>';
    if (r.low[0] === r.high[0]) {
      h += '<div class="work-line">' + esc(fmtGauge(r.low[0])) + ' → ' + fmtExact(r.low[1]) + ' ' +
        esc(shortUnit(unit)) + ' (chart point)</div>';
    } else {
      h += '<div class="work-line">' + esc(fmtGauge(r.low[0])) + ' → ' + fmtExact(r.low[1]) + ' ' +
        esc(shortUnit(unit)) + '</div>';
      h += '<div class="work-line">' + esc(fmtGauge(r.high[0])) + ' → ' + fmtExact(r.high[1]) + ' ' +
        esc(shortUnit(unit)) + '</div>';
      h += '<div class="work-line">+' + fmtInchesVal(gaugeIn - r.low[0]) + '″ of the step → +' +
        fmtInc(r.volume - r.low[1], unit) + ' ' + esc(shortUnit(unit)) + '</div>';
    }
    return h + '</div>';
  }
  function nxCopyText(txt, btn) {
    var done = function () { if (btn) { var old = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = old; }, 1500); } };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback);
    else fallback();
  }
  function bigFigure(label, v, unit, cls) {
    return '<div class="tov' + (cls ? ' ' + cls : '') + '">' + esc(label) + ': ' +
      fmtBig(v, unit) + ' ' + esc(unit || '') + '</div>';
  }

  /* --- fractions-table volumes (owner's ruling, Dec 8 2026) ---
     A chart that prints a FRACTIONS box (stored as tbl.fractions) is worked
     the way the sheet is worked by hand: whole-inch chart point at
     floor(gauge) PLUS the box's printed signed increment for the fractional
     part. No interpolation in the main range. Interpolation stays in force
     inside the chart's critical zones and in the bottom-panel region — the
     fine sub-inch point runs at the ends of the point list, which are the
     chart's own printed bottom rows already merged into points (on an
     innage chart that run sits at the low gauges; on an ullage chart the
     bottom panel sits at the high gauges, so both ends are checked).
     A fractional part between printed box steps takes the largest printed
     step not exceeding it, plus the leftover fraction of an inch at the
     chart's whole-inch step rate (next whole-inch point minus base point,
     per inch) — the box's own steps are that same rate in 1/16 slices on a
     printed chart, so the remainder follows the chart rather than a
     bracket interpolation between whole-inch points. */
  function fineRunTop(pts) {
    var i = 0;
    while (i + 1 < pts.length && pts[i + 1][0] - pts[i][0] < 0.999) i++;
    return pts[i][0];
  }
  function fineRunBase(pts) {
    var j = pts.length - 1;
    while (j - 1 >= 0 && pts[j][0] - pts[j - 1][0] < 0.999) j--;
    return pts[j][0];
  }
  function fmtFracIn(v) {
    var e16 = Math.round(v * 16);
    var whole = Math.floor(e16 / 16), rem = e16 - whole * 16;
    if (rem === 0) return String(whole);
    var num = rem, den = 16;
    while (num % 2 === 0) { num /= 2; den /= 2; }
    return (whole ? whole + ' ' : '') + num + '/' + den;
  }
  // Volume at gauge g honouring the fractions ruling. Returns the
  // interpolate() result shape plus .method: 'fractions', 'interp-zone'
  // (fractions on file but a critical/bottom zone forced interpolation) or
  // 'interp-none' (no fractions table on file). The fractions path also
  // sets .base/.fracIn/.stepKey/.stepInc/.remIn/.remVol for the breakdown.
  function tovVolume(tbl, g) {
    var r = Interp.interpolate(tbl.points, g);
    if (!r) return null;
    var fr = tbl.fractions;
    r.method = fr ? 'interp-zone' : 'interp-none';
    if (!fr || !fr.increments) return r;
    var inZone = (tbl.critZones || []).some(function (z) { return g >= z[0] && g <= z[1]; });
    if (inZone) return r;
    var pts = tbl.points.slice().sort(function (a, b) { return a[0] - b[0]; });
    if (g <= fineRunTop(pts) || g >= fineRunBase(pts)) return r; // bottom-panel region
    var whole = Math.floor(g + 1e-9);
    var frac = g - whole;
    var base = null, next = null, i, p;
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      if (Math.abs(p[0] - whole) < 1e-9) base = p;
      if (Math.abs(p[0] - (whole + 1)) < 1e-9) next = p;
    }
    if (!base) return r; // no whole-inch point to hang the box on — interpolate
    var steps = Object.keys(fr.increments).map(function (k) {
      return { f: parseFloat(k), v: fr.increments[k] };
    }).filter(function (s) { return s.f > 0 && s.f < 1; })
      .sort(function (a, b) { return a.f - b.f; });
    var stepKey = 0, stepInc = 0;
    steps.forEach(function (s) { if (s.f <= frac + 1e-9) { stepKey = s.f; stepInc = s.v; } });
    var rem = frac - stepKey, remVol = 0;
    if (rem > 1e-9) {
      var rate = next ? (next[1] - base[1]) : (stepKey > 0 ? stepInc / stepKey : 0);
      remVol = rem * rate;
    }
    r.volume = base[1] + stepInc + remVol;
    r.method = 'fractions';
    r.base = base; r.fracIn = frac; r.stepKey = stepKey; r.stepInc = stepInc;
    r.remIn = rem; r.remVol = remVol;
    r.extrapolated = null;
    return r;
  }
  function signedInc(v, unit) {
    return (v < 0 ? '-' : '+') + fmtInc(Math.abs(v), unit);
  }
  function fractionsBreakdownHTML(label, gaugeIn, r, unit) {
    var h = '<div class="work-block"><div class="work-head">' + esc(label) + ' — gauge ' +
      esc(fmtGauge(gaugeIn)) + '</div>';
    h += '<div class="work-line">' + esc(fmtGauge(r.base[0])) + ' → ' + fmtExact(r.base[1]) + ' ' +
      esc(shortUnit(unit)) + ' (chart point)</div>';
    if (r.fracIn > 1e-9) {
      var parts = [];
      if (r.stepKey > 0) parts.push('+' + fmtFracIn(r.stepKey) + '″ per fractions table → ' + signedInc(r.stepInc, unit) + ' ' + esc(shortUnit(unit)));
      if (r.remIn > 1e-9) parts.push('+' + fmtFracIn(r.remIn) + '″ remainder at the whole-inch step rate → ' + signedInc(r.remVol, unit) + ' ' + esc(shortUnit(unit)));
      if (parts.length) h += '<div class="work-line">' + parts.join(' · ') + '</div>';
    }
    return h + '</div>';
  }
  function methodHTML(r) {
    var m = r.method === 'fractions' ? 'Fractions table'
      : r.method === 'interp-zone' ? 'Interpolated (critical/bottom zone)'
      : 'Interpolated (no fractions table on file)';
    return '<div class="calc-note">Method: ' + m + '</div>';
  }

  var stCopyBtn = document.getElementById('stCopyBtn');
  if (stCopyBtn) stCopyBtn.addEventListener('click', function () {
    var figs = document.querySelectorAll('#stResult .tov');
    var lines = [];
    figs.forEach(function (f) { lines.push(f.textContent); });
    if (lines.length) nxCopyText(lines.join('\n'), stCopyBtn);
    else { var old = stCopyBtn.textContent; stCopyBtn.textContent = 'No figures yet'; setTimeout(function () { stCopyBtn.textContent = old; }, 1500); }
  });
  document.getElementById('stCalc').addEventListener('click', function () {
    var res = document.getElementById('stResult');
    var nd = document.getElementById('stNoData');
    res.hidden = true;
    if (!stSel) { nd.textContent = 'Pick a terminal, tank and chart first.'; nd.hidden = false; return; }
    loadTables().then(function () {
      var tbl = TABLES.tables[stSel.chart.id];
      if (!tbl) {
        nd.innerHTML = 'No interpolation table is on file for this chart yet — lookup only for now. ' +
          'No number is estimated: the TOV appears here once the chart\'s own table is transcribed.';
        nd.hidden = false;
        return;
      }
      nd.hidden = true;
      var unit = tbl.unit || '';
      var g = Interp.parseGauge(document.getElementById('stGauge').value);
      if (g === null) { nd.textContent = 'Could not read that gauge. Use feet-inches, e.g. 12-6 1/2.'; nd.hidden = false; return; }
      var r = tovVolume(tbl, g);
      if (!r) { nd.textContent = 'That gauge could not be worked from this chart\'s table.'; nd.hidden = false; return; }
      var wRaw = document.getElementById('stWater').value.trim();
      var w = null;
      if (wRaw) {
        w = Interp.parseGauge(wRaw);
        if (w === null) { nd.textContent = 'Could not read that water cut. Use feet-inches, e.g. 0-3 1/4.'; nd.hidden = false; return; }
      }
      var zoneHit = null;
      (tbl.critZones || []).forEach(function (z) { if (g >= z[0] && g <= z[1]) zoneHit = z; });
      var inZone = !!zoneHit;
      // Near-zone warning (owner's spec, Dec 12, 2026): within 6 inches
      // below or above a printed critical-zone marker (and not inside it)
      // gets an orange warning; inside the zone is red; otherwise nothing.
      var nearZone = null;
      if (!inZone) (tbl.critZones || []).forEach(function (z) {
        if ((g >= z[0] - 6 && g < z[0]) || (g > z[1] && g <= z[1] + 6)) nearZone = z;
      });
      var html = '';
      if (inZone) html += '<div class="crit-flag">IN CRITICAL ZONE</div>';
      else if (nearZone) html += '<div class="crit-warn">WITHIN 6 IN OF CRITICAL ZONE</div>';
      if (r.method === 'fractions') html += fractionsBreakdownHTML('TOV', g, r, unit);
      else html += breakdownHTML('TOV', g, r, unit);
      html += methodHTML(r);
      html += bigFigure('TOV', r.volume, unit);
      // Value of 1/8" of level, taken straight from the chart's printed
      // fractions table — the line-displacement tolerance basis (1/4" on a
      // shore tank = 1/8" open + 1/8" close; 1/8" per vessel/barge
      // compartment, open and close). No fractions table on file, no
      // figure shown — never derived from the table's slope.
      var frInc = tbl.fractions && tbl.fractions.increments;
      if (frInc && frInc['0.125'] != null) {
        html += '<div class="calc-note">From the fractions table: 1/8″ = ' + fmtPer8(frInc['0.125'], unit) +
          ' — line-displacement tolerance basis.</div>';
      }
      if (r.extrapolated) html += '<div class="calc-note">Gauge runs past the chart\'s printed rows — extended on the chart\'s own end rate.</div>';
      // The two figures are shown separately and are NEVER combined into a
      // single total — the owner's downstream system takes them separately
      // (his ruling, Nov 27, 2026: a netted TOV is useless to him).
      if (w === null || w === 0) {
        html += '<div class="work-block"><div class="work-head">Water TOV</div>' +
          '<div class="work-line">' + (w === null ? 'No water cut entered' : 'Water gauge 0\'0" — no water') + '</div></div>';
        html += bigFigure('Water TOV', 0, unit);
      } else {
        // Chart direction from the table itself: volume falling as the gauge
        // rises means an ullage chart; rising means an innage chart.
        var sPts = tbl.points.slice().sort(function (a, b) { return a[0] - b[0]; });
        var isUllage = sPts[sPts.length - 1][1] < sPts[0][1];
        var wr = null, wGauge = w, wNote = '', wWarned = false;
        if (!isUllage) {
          if (w > g) {
            html += '<div class="calc-note">Water cut is higher than the total gauge — check the entries.</div>';
            wWarned = true;
          } else {
            wr = Interp.interpolate(tbl.points, w);
          }
        } else if (w > g) {
          // Ullage chart, water entered as the interface ullage itself.
          wr = Interp.interpolate(tbl.points, w);
        } else {
          // Ullage chart, water entered as a depth.
          var nP = sPts.length, lastP = sPts[nP - 1], prevP = sPts[nP - 2];
          // Charts whose printed innage bottom table is transcribed (the
          // 6-inch bottom zone ending at the table's last row, e.g. the
          // Buckeye Port Reading Saybolt charts): the bottom table IS the
          // authority — its volume does not run to zero at the datum (Tank
          // 7944: 18.60 bbl at 0 in), so read the volume straight at the
          // interface ullage (last row minus the water depth). Running the
          // bottom rate to zero instead overshoots the datum and understates
          // the water (7944 at a 5/8-in cut: 38.75 bbl instead of the printed
          // 57.36 bbl — owner's correction, Dec 25, 2026).
          var bz = null;
          (tbl.critZones || []).forEach(function (z) { if (Math.abs(z[1] - lastP[0]) < 1e-9 && Math.abs((z[1] - z[0]) - 6) < 1e-9) bz = z; });
          if (tbl.bottomTable || bz) {
            wGauge = lastP[0] - w;
            wr = Interp.interpolate(tbl.points, wGauge);
            wNote = 'Water cut ' + esc(fmtGauge(w)) + ' taken as a depth — read from this chart\'s printed bottom table; the interface reads ' +
              esc(fmtGauge(wGauge)) + '.';
          } else {
            // No bottom table on file: run the chart's bottom rate out to
            // zero volume to find the datum, then read the volume at the
            // interface ullage (datum minus the water depth).
            var rate = (prevP[1] - lastP[1]) / (lastP[0] - prevP[0]);
            if (rate > 0) {
              wGauge = lastP[0] + lastP[1] / rate - w;
              wr = Interp.interpolate(tbl.points, wGauge);
              wNote = 'Water cut ' + esc(fmtGauge(w)) + ' taken as a depth — on this ullage chart the interface reads ' +
                esc(fmtGauge(wGauge)) + '.';
            }
          }
        }
        if (wr) {
          html += breakdownHTML('Water TOV', wGauge, wr, unit);
          html += bigFigure('Water TOV', wr.volume, unit);
          if (wNote) html += '<div class="calc-note">' + wNote + '</div>';
          if (wr.extrapolated) html += '<div class="calc-note">Water figure runs past the chart\'s printed rows — extended on the chart\'s own end rate.</div>';
        } else if (!wWarned) {
          html += '<div class="calc-note">That water cut could not be worked from this chart\'s table.</div>';
        }
      }
      if (inZone) {
        html += '<div class="crit-line-red">The gauge falls inside this chart\'s critical zone (' + bgFmtGauge(zoneHit[0]) + ' to ' +
          bgFmtGauge(zoneHit[1]) + ') — report it: a dispute is possible.</div>';
      } else if (nearZone) {
        html += '<div class="crit-line-orange">The gauge is within 6 inches of this chart\'s critical zone (' + bgFmtGauge(nearZone[0]) + ' to ' +
          bgFmtGauge(nearZone[1]) + ') — report it: a dispute is possible.</div>';
      }
      res.innerHTML = html;
      res.hidden = false;
    });
  });

  /* ---------- vessel calculations (intake — interpolation runs from the prepared request) ----------
     Owner's redesign (Dec 10, 2026, prompted by Mohamed Elsawah's field feedback):
     sounding + UTI/standpipe correction + trim correction + list correction,
     each correction with its own photo of the book page it came from; Calculate
     produces the corrected gauge and the request text. Gross only — temperature
     and density are GONE on purpose: the net figures belong to the workbook.
     Free water is its own block below: value, innage/ullage, photo, calculate. */
  var VC_LABELS = {
    vessel: {
      system: 'Vessel — meters & cubic meters',
      gauge: 'Sounding / gauge (m)', uti: 'UTI / standpipe correction (m)',
      trim: 'Trim correction (m)', list: 'List correction (m)', water: 'Free water (mm)'
    },
    barge: {
      system: 'Barge — feet & barrels',
      gauge: 'Gauge (ft-in)', uti: 'UTI / standpipe correction (in)',
      trim: 'Trim correction (in)', list: 'List correction (in)', water: 'Free water (ft-in)'
    }
  };
  function vcApplyLabels() {
    var L = VC_LABELS[document.getElementById('vcSystem').value];
    document.getElementById('vcGaugeLabel').textContent = L.gauge;
    document.getElementById('vcUtiLabel').textContent = L.uti;
    document.getElementById('vcTrimLabel').textContent = L.trim;
    document.getElementById('vcListLabel').textContent = L.list;
    document.getElementById('vcWaterLabel').textContent = L.water;
  }
  document.getElementById('vcSystem').addEventListener('change', vcApplyLabels);
  vcApplyLabels();

  /* photo slots: chart, uti, trim, list, water — preview only, photo stays on device */
  var vcPhotos = { chart: false, uti: false, trim: false, list: false, water: false };
  function vcWirePhoto(slot, takeId, chooseId, camId, fileId, previewId) {
    function show(input) {
      var img = document.getElementById(previewId);
      var f = input.files && input.files[0];
      if (!f) { vcPhotos[slot] = false; img.hidden = true; return; }
      vcPhotos[slot] = true;
      var reader = new FileReader();
      reader.onload = function () { img.src = reader.result; img.hidden = false; };
      reader.readAsDataURL(f);
    }
    document.getElementById(fileId).addEventListener('change', function () { show(this); });
    document.getElementById(camId).addEventListener('change', function () { show(this); });
    document.getElementById(takeId).addEventListener('click', function () { document.getElementById(camId).click(); });
    document.getElementById(chooseId).addEventListener('click', function () { document.getElementById(fileId).click(); });
  }
  vcWirePhoto('chart', 'vcTakePhoto', 'vcChoosePhoto', 'vcPhotoCam', 'vcPhoto', 'vcPhotoPreview');
  vcWirePhoto('uti', 'vcUtiTake', 'vcUtiChoose', 'vcUtiPhotoCam', 'vcUtiPhoto', 'vcUtiPreview');
  vcWirePhoto('trim', 'vcTrimTake', 'vcTrimChoose', 'vcTrimPhotoCam', 'vcTrimPhoto', 'vcTrimPreview');
  vcWirePhoto('list', 'vcListTake', 'vcListChoose', 'vcListPhotoCam', 'vcListPhoto', 'vcListPreview');
  vcWirePhoto('water', 'vcWaterTake', 'vcWaterChoose', 'vcWaterPhotoCam', 'vcWaterPhoto', 'vcWaterPreview');

  function vcNum(s) {
    if (s == null) return null;
    s = ('' + s).trim().replace(',', '.');
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
  }
  function vcFtIn(s) {
    /* house gauge format "12-6 1/2" (or "12-6", or plain decimal feet) -> decimal feet */
    if (s == null) return null;
    s = ('' + s).trim();
    if (!s) return null;
    var plain = vcNum(s);
    if (plain != null && s.indexOf('-') < 0 && s.indexOf(' ') < 0) return plain;
    var m = s.match(/^([+-]?\d+)\s*-\s*(\d+(?:\.\d+)?)?\s*(?:(\d+)\s*\/\s*(\d+))?$/);
    if (!m) return null;
    var ft = parseFloat(m[1]), inch = m[2] ? parseFloat(m[2]) : 0;
    if (m[3] && m[4]) inch += parseFloat(m[3]) / parseFloat(m[4]);
    var sign = ft < 0 ? -1 : 1;
    return sign * (Math.abs(ft) + inch / 12);
  }
  function vcFmtFtIn(dec) {
    var sign = dec < 0 ? '-' : '';
    var totalIn = Math.round(Math.abs(dec) * 12 * 8) / 8;
    var ft = Math.floor(totalIn / 12);
    var inch = totalIn - ft * 12;
    var whole = Math.floor(inch), frac = inch - whole;
    var fr = '';
    if (frac > 0) {
      var e = Math.round(frac * 8), n = e, d = 8;
      while (n % 2 === 0 && d > 1) { n /= 2; d /= 2; }
      fr = ' ' + n + '/' + d;
    }
    return sign + ft + '-' + whole + fr;
  }
  function vcPhotoLine(label, taken) {
    return label + ': ' + (taken ? 'photo taken — send it together with this text.' : 'no photo — value typed in by hand.');
  }
  function vcCopyTo(outId, noteId, emptyMsg, doneMsg) {
    var out = document.getElementById(outId);
    var note = document.getElementById(noteId);
    if (!out.value) { note.textContent = emptyMsg; return; }
    function done() { note.textContent = doneMsg; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(out.value).then(done, function () {
        out.select(); document.execCommand('copy'); done();
      });
    } else {
      out.select(); document.execCommand('copy'); done();
    }
  }

  document.getElementById('vcPrepare').addEventListener('click', function () {
    var sys = document.getElementById('vcSystem').value;
    var L = VC_LABELS[sys];
    var note = document.getElementById('vcCopyNote');
    var corrEl = document.getElementById('vcCorrected');
    function raw(id) { return document.getElementById(id).value.trim(); }
    var gaugeTxt = raw('vcGauge'), utiTxt = raw('vcUti'), trimTxt = raw('vcTrimCorr'), listTxt = raw('vcListCorr');
    var g, u = 0, t = 0, li = 0, corrUnit;
    if (sys === 'vessel') {
      g = vcNum(gaugeTxt);
      u = vcNum(utiTxt) || 0; t = vcNum(trimTxt) || 0; li = vcNum(listTxt) || 0;
      corrUnit = ' m';
    } else {
      g = vcFtIn(gaugeTxt);
      u = (vcNum(utiTxt) || 0) / 12; t = (vcNum(trimTxt) || 0) / 12; li = (vcNum(listTxt) || 0) / 12;
      corrUnit = ' in';
    }
    if (g == null) {
      corrEl.textContent = '';
      document.getElementById('vcOutput').value = '';
      note.textContent = 'Enter the ' + (sys === 'vessel' ? 'sounding' : 'gauge') + ' first.';
      return;
    }
    var corrected = g + u + t + li;
    var corrDisp, gaugeDisp;
    if (sys === 'vessel') {
      corrDisp = corrected.toFixed(3) + ' m';
      gaugeDisp = gaugeTxt + ' m';
    } else {
      corrDisp = vcFmtFtIn(corrected) + ' (' + corrected.toFixed(3) + ' ft)';
      gaugeDisp = gaugeTxt;
    }
    corrEl.innerHTML = '<strong>Corrected gauge: ' + corrDisp + '</strong>';
    function sgn(v) { return (v > 0 ? '+' : '') + (sys === 'vessel' ? v.toFixed(3) : (v * 12).toFixed(3).replace(/\.0+$/, '')); }
    var lines = [
      'VESSEL CALCULATION REQUEST',
      'System: ' + L.system,
      L.gauge + ': ' + gaugeDisp,
      L.uti + ': ' + (utiTxt ? sgn(u) + corrUnit : '—'),
      L.trim + ': ' + (trimTxt ? sgn(t) + corrUnit : '—'),
      L.list + ': ' + (listTxt ? sgn(li) + corrUnit : '—'),
      'Corrected gauge: ' + corrDisp,
      vcPhotos.chart ? 'Strapping chart: photo taken — send it together with this text.' : 'Strapping chart: NOT attached yet — take a photo of the strapping chart and send it together with this text.',
      vcPhotoLine('UTI correction page', vcPhotos.uti),
      vcPhotoLine('Trim correction page', vcPhotos.trim),
      vcPhotoLine('List correction page', vcPhotos.list),
      'Interpolate the GROSS volume for the corrected gauge above from the strapping chart in the photo. Show the two bracketing chart rows and the interpolated result. A gauge almost never lands exactly on a printed row — always interpolate between the bracketing rows, to sixteenths of an inch or to millimeters as the gauge requires. If the gauge falls just outside the printed rows, extend the nearest step\'s rate and say that you did. Gross volume only — no temperature or density correction.'
    ];
    var vcNotesTxt = document.getElementById('vcNotes').value.trim();
    if (vcNotesTxt) lines.push('Special instructions from the inspector — follow these: ' + vcNotesTxt);
    document.getElementById('vcOutput').value = lines.join('\n');
    note.textContent = 'Corrected gauge calculated. Copy the request text, then paste it into your AI chat together with the photos.';
  });
  document.getElementById('vcCopy').addEventListener('click', function () {
    vcCopyTo('vcOutput', 'vcCopyNote', 'Calculate first.', 'Copied. Paste it into your AI chat and attach the photos — the interpolated number comes back there.');
  });

  document.getElementById('vcWaterCalc').addEventListener('click', function () {
    var sys = document.getElementById('vcSystem').value;
    var L = VC_LABELS[sys];
    var note = document.getElementById('vcWaterNote');
    var w = document.getElementById('vcWater').value.trim();
    if (!w) {
      document.getElementById('vcWaterOutput').value = '';
      note.textContent = 'Enter the free water first.';
      return;
    }
    var type = document.getElementById('vcWaterType').value;
    var lines = [
      'FREE WATER CALCULATION REQUEST',
      'System: ' + L.system,
      L.water + ': ' + w + ', measured as ' + type,
      vcPhotoLine('Water table', vcPhotos.water),
      'Find the free water volume for the ' + type + ' gauge above from the table in the photo. Show the two bracketing rows and the interpolated result. If the gauge falls just outside the printed rows, extend the nearest step\'s rate and say that you did.'
    ];
    var vcWaterNotesTxt = document.getElementById('vcWaterNotes').value.trim();
    if (vcWaterNotesTxt) lines.push('Special instructions from the inspector — follow these: ' + vcWaterNotesTxt);
    document.getElementById('vcWaterOutput').value = lines.join('\n');
    note.textContent = 'Copy the request text, then paste it into your AI chat together with the water table photo.';
  });
  document.getElementById('vcWaterCopy').addEventListener('click', function () {
    vcCopyTo('vcWaterOutput', 'vcWaterNote', 'Calculate the free water first.', 'Copied. Paste it into your AI chat and attach the water table photo.');
  });

  /* ---------- barge calculations (data/barges.json — RTC ullage books) ----------
     Multi-tank flow (owner's spec, Nov 29 2026): pick the barge, enter the two
     drafts once, then enter EVERY tank's gauge — typed, per-tank voice, or one
     long dictated transcript ("one port three feet three inches and a half,
     one starboard ...") that fills the whole grid at once. Per the books' own
     worked example (RTC 135, p.1): trim = |aft − fwd|, down by the deeper end;
     the printed trim correction is ADDED to the observed ullage; the corrected
     ullage is interpolated in the tank's table for the TOV. Books without a
     printed correction table for a tank: the gauge is used as read. */
  var BARGES = null;
  var bgInit = false;
  function loadBarges() {
    if (BARGES) return Promise.resolve(BARGES);
    return fetch('data/barges.json').then(function (r) { return r.json(); })
      .then(function (j) { BARGES = j; return j; })
      .catch(function () { BARGES = { barges: {} }; return BARGES; });
  }
  function bgTankList(barge) {
    if (!barge) return [];
    return Object.keys(barge.tanks).sort(function (a, b) {
      var na = parseInt(a, 10), nb = parseInt(b, 10);
      if (na !== nb) return na - nb;
      return a.slice(-1) < b.slice(-1) ? -1 : 1;
    });
  }
  function bgCorrection(barge, tName, fIn, aIn) {
    /* Returns { corr, applied, lines[] } — corr in inches, added to the ullage. */
    var out = { corr: 0, applied: false, lines: [] };
    if (fIn === null || aIn === null) return out;
    var trimIn = Math.abs(aIn - fIn);
    var dir = aIn > fIn ? 'stern' : (fIn > aIn ? 'bow' : null);
    out.lines.push('Forward ' + fmtGauge(fIn) + ' · Aft ' + fmtGauge(aIn) + ' → trim ' +
      fmtGauge(trimIn) + (dir ? ' down by the ' + dir : ' — even keel'));
    if (!dir) { out.lines.push('No trim — no correction.'); return out; }
    var tc = barge.trimCorrections && barge.trimCorrections[tName];
    if (!tc) {
      out.lines.push('This book prints no trim-correction table for tank ' + tName + ' — gauge used as read.');
      return out;
    }
    var arr = tc[dir]; // index 0..5 = trim 1..6 ft
    /* Printed-table practice (Tomasz, Dec 3 2026; restated Dec 10 2026):
       NO interpolation between columns — the single printed column for the
       trim, rounded the bargeman's way: look at the inches past the whole
       foot; 0–4 in stays down, 5 in and over rounds UP to the next foot.
       His examples: trim 2-4 → 2 ft column; trim 2-5 → 3 ft; trim 2-6 → 3 ft.
       (Plain nearest-foot rounding would put 2-5 in the 2 ft column — wrong.) */
    var wholeFt = Math.floor(trimIn / 12);
    var remIn = trimIn - wholeFt * 12;
    var col = wholeFt + (remIn >= 5 ? 1 : 0), clamped = false;
    if (col > 6) { col = 6; clamped = true; }
    out.corr = col === 0 ? 0 : arr[col - 1];
    out.applied = true;
    out.lines.push('Correction from the printed table (' + dir + '): ' +
      (col >= 1 ? fmtInchesVal(arr[col - 1]) + '″ at ' + col + ' ft' : '0″ at 0 ft') +
      ' → ' + (out.corr >= 0 ? '+' : '−') + fmtInchesVal(Math.abs(out.corr)) + '″' +
      (clamped ? ' (table ends at 6 ft — 6 ft value used)' : ''));
    return out;
  }
  function bgRenderTanks() {
    var grid = document.getElementById('bgTanks');
    var bName = document.getElementById('bgBarge').value;
    var barge = BARGES && BARGES.barges ? BARGES.barges[bName] : null;
    document.getElementById('bgResult').hidden = true;
    document.getElementById('bgNoData').hidden = true;
    if (!barge) { grid.innerHTML = ''; return; }
    grid.innerHTML = bgTankList(barge).map(function (t) {
      return '<div class="bg-row"><span class="bg-tank-name">' + esc(bgTankLabel(t)) + '</span>' +
        '<input class="bg-gauge" id="bgG-' + esc(t) + '" data-tank="' + esc(t) + '" type="text" placeholder="e.g. 7-10 1/2" autocomplete="off">' +
        '<button class="voice-btn" data-voice="bgG-' + esc(t) + '" type="button">Voice</button></div>';
    }).join('');
    grid.querySelectorAll('.voice-btn').forEach(function (b) { attachVoice(b); });
    grid.querySelectorAll('.bg-gauge').forEach(function (inp) {
      var bgNorm = function () {
        var raw = inp.value.trim();
        if (!raw) return;
        var v = Interp.parseGauge(raw);
        if (v === null) v = bgSpokenGauge(raw);
        if (v !== null) inp.value = bgFmtGauge(v);
      };
      var bgT = null;
      inp.addEventListener('input', function () { clearTimeout(bgT); bgT = setTimeout(bgNorm, 900); });
      inp.addEventListener('change', bgNorm);
    });
  }
  /* --- spoken-gauge transcript: "one port three feet three inches and a half" --- */
  var BG_NUMW = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
  function bgNum(tok) {
    if (/^\d+$/.test(tok)) return parseInt(tok, 10);
    return Object.prototype.hasOwnProperty.call(BG_NUMW, tok) ? BG_NUMW[tok] : null;
  }
  function bgSpokenGauge(seg) {
    /* One tank's spoken gauge segment → inches, or null. */
    var s = ' ' + seg.toLowerCase().replace(/,/g, ' ').replace(/\beven\b/g, ' ') + ' ';
    s = s.replace(/\b(twenty|thirty|forty|fifty)[\s-]+(one|two|three|four|five|six|seven|eight|nine)\b/g, function (m, t, u) { return String(BG_NUMW[t] + BG_NUMW[u]); });
    var direct = s.match(/(\d+)\s*(?:-|')\s*(\d+)(?:\s+(\d+)\s*\/\s*(\d+))?/);
    if (direct && /\d/.test(s)) {
      var dv = parseInt(direct[1], 10) * 12 + parseInt(direct[2], 10) +
        (direct[3] ? parseInt(direct[3], 10) / parseInt(direct[4], 10) : 0);
      if (dv > 0) return dv;
    }
    var frac = 0;
    var fm = s.match(/(zero|one|two|three|four|five|six|seven|\d+)\s+(eighths?|sixteenths?)/);
    if (fm) { frac = bgNum(fm[1]) / (fm[2].indexOf('eight') === 0 ? 8 : 16); s = s.replace(fm[0], ' '); }
    else if (/\bthree\s+quarters?\b/.test(s)) { frac = 0.75; s = s.replace(/\bthree\s+quarters?\b/, ' '); }
    else if (/\bquarter\b/.test(s)) { frac = 0.25; s = s.replace(/\bquarter\b/, ' '); }
    else if (/\bhalf\b/.test(s)) { frac = 0.5; s = s.replace(/\bhalf\b/, ' '); }
    var dfrac = null;
    var dfm = s.match(/(\d+)\s*\/\s*(\d+)/);
    if (dfm) { dfrac = parseInt(dfm[1], 10) / parseInt(dfm[2], 10); s = s.replace(dfm[0], ' '); }
    var feet = null, inches = null;
    var fMatch = s.match(/(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\s*(?:feet|foot|ft)\b/);
    if (fMatch) { feet = bgNum(fMatch[1]); s = s.replace(fMatch[0], ' '); }
    var iMatch = s.match(/(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\s*(?:inches|inch|in)\b/);
    if (iMatch) { inches = bgNum(iMatch[1]); s = s.replace(iMatch[0], ' '); }
    if (feet === null || inches === null) {
      var rawNums = [];
      s.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|oh|\d+)\b/g, function (m) { rawNums.push(m); return m; });
      var nums = rawNums.map(function (t) { return t === 'oh' ? 0 : bgNum(t); });
      /* One bare digit token: inspectors say "three ten" and speech recognition
         writes "310" — split it as feet + inches (39 = 3-9, 1206 = 12-6). */
      if (feet === null && inches === null && rawNums.length === 1 && /^\d{2,4}$/.test(rawNums[0])) {
        var tok = rawNums[0], f2 = null, i2 = null;
        if (tok.length === 2) { f2 = +tok[0]; i2 = +tok[1]; }
        else if (tok.length === 3 && +tok.slice(1) <= 11) { f2 = +tok[0]; i2 = +tok.slice(1); }
        else if (tok.length === 4 && +tok.slice(2) <= 11) { f2 = +tok.slice(0, 2); i2 = +tok.slice(2); }
        if (f2 !== null) { feet = f2; inches = i2; nums = []; }
      }
      if (feet === null && nums.length) feet = nums.shift();
      if (inches === null && nums.length) inches = nums.shift();
      /* A third spoken number is eighths: "three oh five" = 3-0 5/8. */
      if (nums.length && frac === 0 && nums[0] >= 1 && nums[0] <= 7) frac = nums[0] / 8;
    }
    if (feet === null && inches === null) return null;
    if (dfrac !== null && frac === 0) frac = dfrac;
    var total = (feet || 0) * 12 + (inches || 0) + frac;
    return total > 600 ? null : total;
  }
  function bgParseTranscript(text) {
    /* Full dictated run → { tankName: inches }. Labels: "one port", "1S", ... */
    var lower = ' ' + String(text).toLowerCase() + ' ';
    var marks = [];
    var re = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\s*(port|starboard|stbd|center|centre)\b/g;
    var m;
    while ((m = re.exec(lower)) !== null) {
      var side = m[2] === 'port' ? 'P' : (m[2] === 'center' || m[2] === 'centre') ? 'C' : 'S';
      marks.push({ idx: m.index, end: m.index + m[0].length, tank: bgNum(m[1]) + side });
    }
    var re2 = /\b(\d)\s*([psc])\b/g;
    while ((m = re2.exec(lower)) !== null) {
      marks.push({ idx: m.index, end: m.index + m[0].length, tank: m[1] + m[2].toUpperCase() });
    }
    marks.sort(function (a, b) { return a.idx - b.idx; });
    var out = {};
    for (var i = 0; i < marks.length; i++) {
      var segEnd = i + 1 < marks.length ? marks[i + 1].idx : lower.length;
      var inches = bgSpokenGauge(lower.slice(marks[i].end, segEnd));
      if (inches !== null) out[marks[i].tank] = inches;
    }
    return out;
  }
  function bgDictateAll() {
    var note = document.getElementById('bgDictateNote');
    var SR2 = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR2) { note.textContent = 'Voice is not available in this browser — type the gauges instead.'; return; }
    var rec = new SR2();
    rec.lang = 'en-US'; rec.interimResults = false; rec.continuous = true;
    note.textContent = 'Listening… dictate every tank in one go ("one port three eight and a half, one starboard …"). Tap again to stop.';
    var btn = document.getElementById('bgDictate');
    var running = true;
    btn.textContent = 'Stop listening';
    rec.onresult = function (ev) {
      var text = '';
      for (var i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript + ' ';
      var parsed = bgParseTranscript(text);
      var filled = [];
      Object.keys(parsed).forEach(function (t) {
        var input = document.getElementById('bgG-' + t);
        if (input) { input.value = bgFmtGauge(parsed[t]); filled.push(t); }
      });
      if (filled.length) note.textContent = 'Filled: ' + filled.join(', ') + '. Still listening — tap Stop when done.';
    };
    rec.onend = function () { running = false; btn.textContent = 'Dictate all gauges'; };
    rec.onerror = function () { running = false; btn.textContent = 'Dictate all gauges'; };
    btn.onclick = function () { if (running) { rec.stop(); } else { bgDictateAll(); } };
    try { rec.start(); } catch (e) { note.textContent = 'Could not start voice capture.'; }
  }
  function initBargeCalc() {
    if (bgInit) return;
    bgInit = true;
    loadBarges().then(function () {
      var names = Object.keys(BARGES.barges || {}).sort(natCmp);
      fillSelect(document.getElementById('bgBarge'),
        names.map(function (n) { return { value: n, label: n }; }), 'Pick a barge…');
    });
    document.getElementById('bgBarge').addEventListener('change', bgRenderTanks);
    document.getElementById('bgDictate').addEventListener('click', bgDictateAll);
    document.getElementById('bgCalc').addEventListener('click', bgCalculateAll);
    document.getElementById('bgClear').addEventListener('click', function () {
      document.querySelectorAll('.bg-gauge').forEach(function (i) { i.value = ''; });
      document.getElementById('bgDraftF').value = '';
      document.getElementById('bgDraftA').value = '';
      var res = document.getElementById('bgResult');
      res.hidden = true; res.innerHTML = '';
      document.getElementById('bgNoData').hidden = true;
      document.getElementById('bgDictateNote').textContent = 'Cleared — all gauges and drafts are empty.';
    });
  }
  function bgCalculateAll() {
    initBargeCalc();
    var res = document.getElementById('bgResult');
    var nd = document.getElementById('bgNoData');
    res.hidden = true; nd.hidden = true;
    var bName = document.getElementById('bgBarge').value;
    var barge = BARGES && BARGES.barges ? BARGES.barges[bName] : null;
    if (!barge) { nd.textContent = 'Pick a barge first.'; nd.hidden = false; return; }
    var fRaw = document.getElementById('bgDraftF').value.trim();
    var aRaw = document.getElementById('bgDraftA').value.trim();
    var fIn = fRaw ? Interp.parseGauge(fRaw) : null;
    if (fIn === null && fRaw) fIn = bgSpokenGauge(fRaw);
    var aIn = aRaw ? Interp.parseGauge(aRaw) : null;
    if (aIn === null && aRaw) aIn = bgSpokenGauge(aRaw);
    if ((fRaw && fIn === null) || (aRaw && aIn === null)) {
      nd.textContent = 'Could not read a draft. Use feet-inches, e.g. 3-0.'; nd.hidden = false; return;
    }
    var type = document.getElementById('bgType').value;
    var html = '', total = 0, counted = 0, problems = [], extended = 0;
    var copyRows = [];
    bgTankList(barge).forEach(function (tName) {
      var input = document.getElementById('bgG-' + tName);
      var raw = input ? input.value.trim() : '';
      if (!raw) return;
      var tk = barge.tanks[tName];
      var g = Interp.parseGauge(raw);
      if (g === null) g = bgSpokenGauge(raw);
      if (g !== null && input) input.value = bgFmtGauge(g);
      if (g === null) { problems.push(bgTankLabel(tName) + ': could not read "' + raw + '"'); return; }
      var block = '<div class="work-block"><div class="work-head">' + esc(bgTankLabel(tName)) + '</div>';
      var ull = g;
      if (type === 'innage') {
        var ghIn = Interp.parseGauge((tk.gaugeHeight || '').replace(/'-/g, '-'));
        if (ghIn === null) { problems.push(bgTankLabel(tName) + ': no book gauge height'); return; }
        ull = ghIn - g;
      }
      var c = bgCorrection(barge, tName, fIn, aIn);
      var corrected = ull + c.corr;
      var r = Interp.interpolate(tk.points, corrected);
      if (!r) {
        block += '<div class="work-line">Outside the printed table range (' + bgFmtGauge(tk.points[0][0]) + ' – ' +
          bgFmtGauge(tk.points[tk.points.length - 1][0]) + ')</div></div>';
        html += block; problems.push(bgTankLabel(tName) + ': outside the printed table range');
        return;
      }
      block += '<div class="work-line">Initial ' + bgFmtGauge(g) + ' · Corrected ' + bgFmtGauge(corrected) +
        ' · Correction ' + bgFmtCorr(c.corr) + ' · TOV ' +
        r.volume.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' bbl</div></div>';
      html += block;
      copyRows.push([bgTankLabel(tName), bgFmtGauge(g), bgFmtGauge(corrected), bgFmtCorr(c.corr), r.volume.toFixed(2)].join('\t'));
      total += r.volume; counted++;
      if (r.extrapolated) extended++;
    });
    if (!counted && !problems.length) {
      nd.textContent = 'Enter at least one tank gauge first.'; nd.hidden = false; return;
    }
    if (problems.length) {
      html += '<div class="work-block"><div class="work-head">Check entries</div>' +
        problems.map(function (p) { return '<div class="work-line">' + esc(p) + '</div>'; }).join('') + '</div>';
    }
    if (counted) html += bigFigure('Total TOV', total, 'barrels');
    if (extended) html += '<div class="calc-note">' + extended + (extended > 1 ? ' tanks' : ' tank') + ' past the book\'s printed range — extended on the end rate.</div>';
    if (counted) html += '<button class="btn" id="bgCopyBtn" type="button">Copy for Excel</button>';
    res.innerHTML = html;
    res.hidden = false;
    var bb = document.getElementById('bgCopyBtn');
    if (bb) bb.addEventListener('click', function () {
      nxCopyText(copyRows.concat(['Total TOV\t\t\t\t' + total.toFixed(2)]).join('\n'), bb);
    });
  }

  /* ---------- VEF (data/vef.json — AIMS East Coast Barge roster) ----------
     Owner forwards the monthly AIMS VEF email; Mika updates vef.json from it.
     The page shows the barge's VEF for loading or discharge, that side's own
     "last updated" date from AIMS, and the roster edition — so anyone can see
     at a glance whether the data is current. */
  var VEF = null;
  var vefInit = false;
  function loadVef() {
    if (VEF) return Promise.resolve(VEF);
    return fetch('data/vef.json').then(function (r) { return r.json(); })
      .then(function (j) { VEF = j; return j; })
      .catch(function () { VEF = { barges: [], edition: '' }; return VEF; });
  }
  function initVef() {
    if (vefInit) return;
    vefInit = true;
    loadVef().then(function () {
      fillSelect(document.getElementById('vefBarge'),
        (VEF.barges || []).map(function (b) { return { value: b.name, label: b.name }; }), 'Pick a barge…');
      document.getElementById('vefEdition').textContent =
        'Last updated: ' + (VEF.updated || '—') + ' · ' + (VEF.edition || '');
      renderVef();
      var vs = document.getElementById('vefSearch');
      if (vs) {
        var vefFilter = function () {
          var q = vs.value.trim().toUpperCase();
          var list = (VEF.barges || []).filter(function (b) { return !q || b.name.toUpperCase().indexOf(q) !== -1; });
          fillSelect(document.getElementById('vefBarge'),
            list.map(function (b) { return { value: b.name, label: b.name }; }),
            list.length ? 'Pick a barge…' : 'No barge matches');
          renderVef();
        };
        vs.addEventListener('input', vefFilter);
        vs.addEventListener('change', vefFilter);
      }
    });
    document.getElementById('vefBarge').addEventListener('change', renderVef);
    document.getElementById('vefOp').addEventListener('change', renderVef);
  }
  function renderVef() {
    var box = document.getElementById('vefResult');
    var name = document.getElementById('vefBarge').value;
    var op = document.getElementById('vefOp').value;
    var b = (VEF && VEF.barges || []).filter(function (x) { return x.name === name; })[0];
    if (!b) { box.hidden = true; return; }
    var vef = op === 'load' ? b.loadVef : b.dischargeVef;
    var upd = op === 'load' ? b.loadUpdated : b.dischargeUpdated;
    box.innerHTML = '<div class="work-block"><div class="work-head">' + esc(b.name) + ' — ' +
      (op === 'load' ? 'Loading' : 'Discharge') + '</div>' +
      '<div class="vef-big">' + esc(vef) + '</div>' +
      '<div class="work-line">VEF last updated by AIMS: ' + (upd ? esc(upd) : 'no qualifying trips on record') + '</div>' +
      '<div class="work-line">Roster edition: ' + esc(VEF.edition || '—') + '</div></div>';
    box.hidden = false;
  }

  /* ---------- guides & checklists (data/guides.json — trainee documents) ---------- */
  var GUIDES = null;
  var gdInit = false;
  function loadGuides() {
    if (GUIDES) return Promise.resolve(GUIDES);
    return fetch('data/guides.json').then(function (r) { return r.json(); })
      .then(function (j) { GUIDES = j; return j; })
      .catch(function () { GUIDES = { roles: [], verification: [], reference: [] }; return GUIDES; });
  }
  function gdSectionCard(s) {
    return '<div class="card"><h3>' + esc(s.title) + '</h3><ul class="plain-list">' +
      s.lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul></div>';
  }
  function renderVerList(filter) {
    var box = document.getElementById('gdVerList');
    if (!GUIDES) { box.innerHTML = ''; return; }
    var labels = ['Product', 'Empty draft', 'Notes', 'Max bbls'];
    var html = '', shown = 0;
    (GUIDES.verification || []).forEach(function (comp) {
      (comp.rows || []).forEach(function (row) {
        var name = row[0] || '';
        if (filter && name.toUpperCase().indexOf(filter.toUpperCase()) === -1) return;
        shown++;
        var parts = [];
        for (var i = 0; i < labels.length; i++) {
          var v = row[i + 1];
          if (v) parts.push(labels[i] + ': ' + v);
        }
        html += '<div class="work-block"><div class="work-head">' + esc(name) + '</div>' +
          parts.map(function (pt) { return '<div class="work-line">' + esc(pt) + '</div>'; }).join('') + '</div>';
      });
    });
    box.innerHTML = shown ? html : '<p class="muted small">No barges match.</p>';
  }
  function initGuides() {
    if (gdInit) return;
    gdInit = true;
    loadGuides().then(function () {
      (GUIDES.roles || []).forEach(function (role) {
        var panel = document.getElementById('gpanel-' + role.id);
        if (panel) panel.innerHTML = role.sections.map(gdSectionCard).join('');
      });
      var sn = document.getElementById('gdSheetNotes');
      if (sn) sn.innerHTML = (GUIDES.sheetNotes || []).map(function (n) {
        return '<div class="work-block"><div class="work-head">' + esc(n.title) + '</div>' +
          (n.text ? '<div class="work-line">' + esc(n.text) + '</div>' : '') +
          (n.items ? '<ul class="plain-list">' + n.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
      }).join('');
    });
  }
  document.querySelector('[data-nav="guides"]').addEventListener('click', initGuides);
  function setGuideMode(mode) {
    document.querySelectorAll('#guideModes .seg-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-gmode') === mode);
    });
    ['barge', 'ship', 'sampler', 'fieldbook', 'tags'].forEach(function (m) {
      document.getElementById('gpanel-' + m).hidden = (m !== mode);
    });
    document.getElementById('gpanel-extra').hidden = (mode !== 'barge');
  }
  document.querySelectorAll('#guideModes .seg-btn').forEach(function (b) {
    b.addEventListener('click', function () { setGuideMode(b.getAttribute('data-gmode')); });
  });
  document.querySelectorAll('[data-gmode-link]').forEach(function (b) {
    b.addEventListener('click', function () { setGuideMode(b.getAttribute('data-gmode-link')); });
  });
  setGuideMode('barge');

  /* ---------- work toolbox (data/work.json — from the Inspector's Toolbox) ----------
     Display-only data transcribed from the Inspector's Toolbox workbook
     (rev4). Four in-page panels: Reference Heights, Barge Info, Contacts,
     Converters. No add/edit/delete controls anywhere. */
  var WORK = null;
  var workInitDone = false;
  function loadWork() {
    if (WORK) return Promise.resolve(WORK);
    return fetch('data/work.json').then(function (r) { return r.json(); })
      .then(function (j) { WORK = j; return j; })
      .catch(function () {
        WORK = { refHeights: [], bargeInfo: [], contacts: { groups: [] }, rhNotes: [], methodNotes: [] };
        return WORK;
      });
  }


  function compLabel(lab) {
    var m = /^(\d+)([PSC])$/.exec(lab || '');
    if (!m) return lab;
    return m[1] + (m[2] === 'P' ? ' Port' : m[2] === 'S' ? ' Starboard' : ' Center');
  }
  function fmtCapacity(v) {
    return /^\d+$/.test(v) ? Number(v).toLocaleString('en-US') : v;
  }

  /* --- Reference Heights panel --- */
  var wkRhEntry = null;
  function renderRh() {
    var box = document.getElementById('wkRhResult');
    if (!wkRhEntry) { box.innerHTML = ''; return; }
    var sets = wkRhEntry.sets || [];
    var html = '';
    if (wkRhEntry.method) {
      html += '<div class="work-block"><div class="work-head">Gauging method (Barge INFO sheet)</div>' +
        '<div class="work-line">' + esc(wkRhEntry.method) + '</div></div>';
    }
    var refSets = sets.filter(function (s) { return !s.observed; });
    var obsSets = sets.filter(function (s) { return s.observed; });
    // Every barge presents the same way (owner's rule, Dec 3, 2026): reference
    // and observed heights as two separate copyable columns — never tank +
    // ref + obs together. All reference sets show (owner's rule, Dec 10,
    // 2026: the height-set dropdown is gone — both heights always show).
    var show = refSets;
    var wireList = [];
    show.forEach(function (refSet, blockIdx) {
      // Observed values for this set: its own observedRows first, else the
      // entry's single observed set. No observed on file renders no column of
      // dashes — the table shows reference only, with a plain line saying so.
      var obsMap = {};
      var src = null;
      if (Array.isArray(refSet.observedRows)) src = refSet.observedRows;
      else if (obsSets.length === 1) src = obsSets[0].rows;
      if (src) src.forEach(function (r) { if (r[1]) obsMap[r[0]] = r[1]; });
      var refMap = {}, order = [];
      refSet.rows.forEach(function (r) { refMap[r[0]] = r[1]; order.push(r[0]); });
      Object.keys(obsMap).forEach(function (t) { if (order.indexOf(t) < 0) order.push(t); });
      var hasObs = order.some(function (t) { return !!obsMap[t]; });
      var fullObs = refSet.rows.length > 0 && refSet.rows.every(function (r) { return !!obsMap[r[0]]; });
      var head = refSets.length > 1 ? esc(refSet.label) : 'Reference &amp; Observed Heights';
      html += '<div class="work-block"><div class="work-head">' + head + '</div>';
      if (refSet.note) html += '<div class="work-line">' + esc(refSet.note) + '</div>';
      if (!Array.isArray(refSet.observedRows) && obsSets.length === 1 && obsSets[0].note) {
        html += '<div class="work-line">' + esc(obsSets[0].note) + '</div>';
      }
      var colHtml = function (title, btnId, map) {
        return '<div class="rh-col"><div class="rh-col-head">' + title +
          '<button type="button" class="btn" id="' + btnId + '">Copy</button></div>' +
          order.map(function (t) {
            return '<div class="rh-val"><span class="rh-tank">' + esc(t) + '</span>' + esc(map[t] || '') + '</div>';
          }).join('') + '</div>';
      };
      if (fullObs) {
        html += '<div class="rh-cols">' +
          colHtml('Reference Heights', 'wkRhCopyRef' + blockIdx, refMap) +
          colHtml('Observed Heights', 'wkRhCopyObs' + blockIdx, obsMap) + '</div>';
        wireList.push({ n: blockIdx, order: order, refMap: refMap, obsMap: obsMap });
      } else {
        html += '<div class="rh-cols">' + colHtml('Reference Heights', 'wkRhCopyRef' + blockIdx, refMap) + '</div>' +
          '<div class="work-line"><strong>Data not available</strong> — the full observed heights for this barge are not on file yet.</div>' +
          '<div class="work-line">If you have documents or information for this barge, send them to Tomasz Nadolski and they will be uploaded right away. If you spot an error, report it to Tomasz and it will be fixed.</div>';
        wireList.push({ n: blockIdx, order: order, refMap: refMap, obsMap: obsMap, refOnly: true });
      }
      html += '</div>';
    });
    // VEF block (owner's rule, Dec 10, 2026): below the heights, the barge's
    // VEF for the direction picked in the VEF dropdown that replaced the
    // height-set dropdown.
    var vefDirSel = document.getElementById('wkVefDir');
    var vefDir = vefDirSel ? vefDirSel.value : 'load';
    var vb = null;
    if (VEF && VEF.barges) {
      var want = String(wkRhEntry.name || '').toUpperCase();
      vb = VEF.barges.filter(function (b) { return String(b.name).toUpperCase() === want; })[0] || null;
    }
    html += '<div class="work-block"><div class="work-head">VEF — ' + (vefDir === 'load' ? 'Loading' : 'Discharge') + '</div>';
    if (vb) {
      var vv = vefDir === 'load' ? vb.loadVef : vb.dischargeVef;
      var vu = vefDir === 'load' ? vb.loadUpdated : vb.dischargeUpdated;
      html += '<div class="rh-col"><div class="rh-col-head"><span>' + esc(vv || '—') + '</span>' +
        '<button type="button" class="btn" id="wkVefCopy">Copy</button></div>' +
        (vu ? '<div class="work-line">Updated ' + esc(vu) + '</div>' : '') + '</div>';
    } else {
      html += '<div class="work-line"><strong>Data not available</strong> — no VEF on file for this barge.</div>';
    }
    html += '</div>';
    box.innerHTML = html;
    var vefCopyBtn = document.getElementById('wkVefCopy');
    if (vefCopyBtn && vb) {
      var vefVal = vefDir === 'load' ? vb.loadVef : vb.dischargeVef;
      vefCopyBtn.addEventListener('click', function () {
        var done = function () { var old = vefCopyBtn.textContent; vefCopyBtn.textContent = 'Copied'; setTimeout(function () { vefCopyBtn.textContent = old; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(vefVal || '').then(done, done);
        else done();
      });
    }
    wireList.forEach(function (w) {
      var mkTsv = function (mode) {
        // One column, one value per line — no tank labels, no tabs. Pastes
        // straight down a single workbook column, in workbook format.
        return w.order.map(function (t) {
          return mode === 'ref' ? (w.refMap[t] || '') : (w.obsMap[t] || '');
        }).join('\n');
      };
      var wireCopy = function (id, mode) {
        var b = document.getElementById(id);
        if (!b) return;
        b.addEventListener('click', function () {
          var txt = mkTsv(mode);
          var done = function () { var old = b.textContent; b.textContent = 'Copied'; setTimeout(function () { b.textContent = old; }, 1500); };
          var fallback = function () {
            var ta = document.createElement('textarea');
            ta.value = txt; document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy'); done(); } catch (e) {}
            document.body.removeChild(ta);
          };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback);
          else fallback();
        });
      };
      wireCopy('wkRhCopyRef' + w.n, 'ref');
      if (!w.refOnly) wireCopy('wkRhCopyObs' + w.n, 'obs');
    });
  }

  /* --- Barge Info panel --- */
  var wkInfoCard = null;
  var wkRefName = null;
  function renderInfo() {
    var box = document.getElementById('wkInfoResult');
    if (!wkInfoCard) { box.innerHTML = ''; return; }
    var html = '';
    (wkInfoCard.entries || []).forEach(function (e, i) {
      if (wkInfoCard.entries.length > 1) {
        html += '<div class="work-block"><div class="work-head">Entry ' + (i + 1) + ' of ' +
          wkInfoCard.entries.length + ' in the sheet</div></div>';
      }
      html += '<dl class="detail-list">' + e.fields.map(function (f) {
        var v = f[0] === 'Max capacity (bbls)' ? fmtCapacity(f[1]) : f[1];
        return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(v) + '</dd>';
      }).join('') + '</dl>';
    });
    if (wkInfoCard.compartments && wkInfoCard.compartments.length) {
      html += '<div class="work-block"><div class="work-head">Compartments (from Reference Heights)</div>' +
        '<div class="work-line">' + esc(wkInfoCard.compartments.join(', ')) + '</div></div>';
    }
    box.innerHTML = html;
  }
  function fillInfoSelect(filter) {
    var sel = document.getElementById('wkInfoBarge');
    var q = (filter || '').trim().toLowerCase();
    var seenN = {}, names = [];
    (WORK.refHeights || []).forEach(function (e) { if (!seenN[e.name]) { seenN[e.name] = 1; names.push(e.name); } });
    (WORK.bargeInfo || []).forEach(function (c) { if (!seenN[c.name]) { seenN[c.name] = 1; names.push(c.name); } });
    names.sort(natCmp);
    names = names.filter(function (n) { return !q || n.toLowerCase().indexOf(q) >= 0; });
    fillSelect(sel, names.map(function (n) { return { value: n, label: n }; }), 'Pick a barge…');
    if (names.length === 1) { sel.value = names[0]; onInfoBarge(); }
    else if (wkRefName && names.indexOf(wkRefName) >= 0) { sel.value = wkRefName; }
    else { wkRefName = null; wkInfoCard = null; wkRhEntry = null; document.getElementById('wkVefField').hidden = true; renderInfo(); renderRh(); }
  }
  function onInfoBarge() {
    var name = document.getElementById('wkInfoBarge').value;
    wkRefName = name;
    wkInfoCard = (WORK.bargeInfo || []).filter(function (c) { return c.name === name; })[0] || null;
    wkRhEntry = (WORK.refHeights || []).filter(function (e) { return e.name === name; })[0] || null;
    document.getElementById('wkVefField').hidden = !name;
    loadVef().then(function () { renderRh(); });
    renderInfo();
    renderRh();
  }

  /* --- Contacts panel --- */
  function renderContacts() {
    var note = document.getElementById('wkContactsNote');
    if (WORK.contacts && WORK.contacts.note) note.textContent = WORK.contacts.note;
    var box = document.getElementById('wkContacts');
    var SECTIONS = [['AmSpec — Main Contacts', 'Office', 'wkc-office'], ['Inspectors', 'Inspectors', 'wkc-inspectors'], ['Drivers', 'Drivers', 'wkc-drivers'], ['Operations', 'Operations', 'wkc-operations'], ['Terminals', 'Terminals', 'wkc-terminals'], ['Barge Companies', 'Barge Companies', 'wkc-barge'], ['Agents', 'Agents', 'wkc-agents']];
    var secOf = function (title) { for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i][0] === title) return SECTIONS[i]; return null; };
    var chips = document.getElementById('wkChips');
    if (chips) {
      chips.innerHTML = SECTIONS.filter(function (s) { return ((WORK.contacts && WORK.contacts.groups) || []).some(function (g) { return g.title === s[0]; }); }).map(function (s) {
        return '<button class="wk-chip" type="button" data-target="' + s[2] + '">' + s[1] + '</button>';
      }).join('');
      chips.querySelectorAll('.wk-chip').forEach(function (b) {
        b.addEventListener('click', function () {
          var cs2 = document.getElementById('wkContactSearch');
          if (cs2 && cs2.value) { cs2.value = ''; cs2.dispatchEvent(new Event('input')); }
          var t = document.getElementById(b.dataset.target);
          if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }
    box.innerHTML = ((WORK.contacts && WORK.contacts.groups) || []).map(function (g) {
      var sec = secOf(g.title);
      var html = '<div class="card"' + (sec ? ' id="' + sec[2] + '"' : '') + '><h3>' + esc(sec ? sec[1] : g.title) + '</h3>';
      if (g.note) html += '<p class="muted small">' + esc(g.note) + '</p>';
      html += g.entries.map(function (e) {
        return '<div class="contact-entry"><div class="contact-name">' + esc(e.name) + '</div>' +
          '<div class="contact-lines">' + e.lines.map(function (l) { return esc(l); }).join('<br>') + '</div></div>';
      }).join('');
      return html + '</div>';
    }).join('');
    var cs = document.getElementById('wkContactSearch');
    if (cs && !cs.dataset.wired) {
      cs.dataset.wired = '1';
      cs.addEventListener('input', function () {
        var q = cs.value.trim().toUpperCase();
        document.querySelectorAll('#wkContacts .card').forEach(function (card) {
          var any = false;
          card.querySelectorAll('.contact-entry').forEach(function (e) {
            var nm = e.querySelector('.contact-name');
            var hit = !q || (nm && nm.textContent.toUpperCase().indexOf(q) !== -1);
            e.style.display = hit ? '' : 'none';
            if (hit) any = true;
          });
          card.style.display = any ? '' : 'none';
        });
      });
    }
  }

  function initWork() {
    if (workInitDone) return;
    workInitDone = true;
    loadWork().then(function () {
      document.getElementById('wkRhNote').textContent = WORK.rhNote || '';
      document.getElementById('wkRhNotes').innerHTML =
        (WORK.sheetNotes && WORK.sheetNotes.length)
          ? WORK.sheetNotes.map(function (n) {
              var h = '<li><strong>' + esc(n.title) + '</strong>';
              if (n.text) h += ' — ' + esc(n.text);
              if (n.items && n.items.length) h += '<ul class="plain-list">' + n.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
              return h + '</li>';
            }).join('')
          : (WORK.rhNotes || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
      fillInfoSelect('');
      renderContacts();
      cvPopulate();
    });
  }
  document.getElementById('wkVefDir').addEventListener('change', renderRh);
  document.getElementById('wkInfoBarge').addEventListener('change', onInfoBarge);
  document.getElementById('wkInfoSearch').addEventListener('input', function () {
    if (WORK) fillInfoSelect(this.value);
  });

  /* --- Converters --- */
  function parseNum(id) {
    var v = parseFloat(String(document.getElementById(id).value).replace(/,/g, ''));
    return isNaN(v) ? null : v;
  }
  function fmtNum(v, dp) {
    return v.toLocaleString('en-US', { maximumFractionDigits: dp === undefined ? 4 : dp });
  }
  function showResult(id, html) {
    var el = document.getElementById(id);
    el.innerHTML = html;
    el.hidden = false;
  }
  function resultHTML(line, big) {
    return '<div class="work-block"><div class="work-line">' + esc(line) + '</div></div>' +
      '<div class="tov">' + esc(big) + '</div>';
  }

  // (a) Volume — 1 bbl = 42 gal; 1 gal = 3.785411784 L; 1 bbl = 158.987294928 L.
  var VOL_TO_GAL = { gal: 1, bbl: 42, l: 1 / 3.785411784, m3: 1000 / 3.785411784 };
  var VOL_LABEL = { gal: 'US gallons', bbl: 'barrels', l: 'liters', m3: 'cubic meters' };
  var VOL_SHORT = { gal: 'gal', bbl: 'bbl', l: 'L', m3: 'm³' };
  document.getElementById('cvVolGo').addEventListener('click', function () {
    var v = parseNum('cvVolVal');
    if (v === null) { showResult('cvVolResult', '<div class="work-line">Enter a value first.</div>'); return; }
    var from = document.getElementById('cvVolFrom').value;
    var to = document.getElementById('cvVolTo').value;
    var out = v * VOL_TO_GAL[from] / VOL_TO_GAL[to];
    var factor = VOL_TO_GAL[from] / VOL_TO_GAL[to];
    showResult('cvVolResult', resultHTML(
      fmtNum(v) + ' ' + VOL_LABEL[from] + ' × ' + fmtNum(factor, 6) + ' = ' + fmtNum(out) + ' ' + VOL_LABEL[to],
      fmtNum(out) + ' ' + VOL_SHORT[to]));
  });

  // (b) Weight <-> volume. Two workbook methods:
  //  density15 — 'API to DENSITY': density @15C = 141.5/(API+131.5) - ((100-API)/100 x 0.0007) kg/L.
  //  mtair — 'MT (Air)': SG = 141.5/(API+131.5); buoyancy CF = (1 - 1.225/(SG x 999.016)) / (1 - 1.225/8000);
  //          MT(air) <-> gallons with the sheet's own factors (0.999016, 0.264172 gal/L).
  var W_UNITS = {
    density15: [
      { value: 'mt', label: 'Metric tons' }, { value: 'bbl', label: 'Barrels' },
      { value: 'gal', label: 'US gallons' }, { value: 'm3', label: 'Cubic meters' }
    ],
    mtair: [
      { value: 'mt', label: 'Metric tons (air)' }, { value: 'bbl', label: 'Barrels' },
      { value: 'gal', label: 'US gallons' }, { value: 'm3', label: 'Cubic meters' }
    ]
  };
  var W_SHORT = { mt: 'MT', bbl: 'bbl', gal: 'gal', m3: 'm³' };
  function fillWUnits() {
    var mode = document.getElementById('cvWMode').value;
    fillSelect(document.getElementById('cvWFrom'), W_UNITS[mode], 'From…');
    fillSelect(document.getElementById('cvWTo'), W_UNITS[mode], 'To…');
    document.getElementById('cvWFrom').value = 'mt';
    document.getElementById('cvWTo').value = mode === 'mtair' ? 'gal' : 'bbl';
  }
  document.getElementById('cvWMode').addEventListener('change', fillWUnits);
  fillWUnits();
  document.getElementById('cvWGo').addEventListener('click', function () {
    var api = parseNum('cvWApi');
    var v = parseNum('cvWVal');
    if (api === null || v === null) { showResult('cvWResult', '<div class="work-line">Enter the API gravity and a value first.</div>'); return; }
    var mode = document.getElementById('cvWMode').value;
    var from = document.getElementById('cvWFrom').value;
    var to = document.getElementById('cvWTo').value;
    var out, line;
    if (mode === 'density15') {
      var density = 141.5 / (api + 131.5) - ((100 - api) / 100 * 0.0007); // kg/L = t/m3
      var toM3 = { mt: function (x) { return x / density; }, bbl: function (x) { return x * 0.158987294928; },
        gal: function (x) { return x * 0.003785411784; }, m3: function (x) { return x; } };
      var fromM3 = { mt: function (x) { return x * density; }, bbl: function (x) { return x / 0.158987294928; },
        gal: function (x) { return x / 0.003785411784; }, m3: function (x) { return x; } };
      out = fromM3[to](toM3[from](v));
      line = 'API ' + fmtNum(api, 2) + ' → density @15°C ' + fmtNum(density, 4) + ' kg/L (API to DENSITY sheet). ' +
        fmtNum(v) + ' ' + W_SHORT[from] + ' = ' + fmtNum(out) + ' ' + W_SHORT[to];
    } else {
      var sg = 141.5 / (api + 131.5);
      var cf = (1 - 1.225 / (sg * 999.016)) / (1 - 1.225 / 8000);
      var toGal = { mt: function (x) { return ((x / cf) * 1000) / (sg * 0.999016) * 0.264172; },
        bbl: function (x) { return x * 42; }, gal: function (x) { return x; },
        m3: function (x) { return x * 264.172; } };
      var fromGal = { mt: function (x) { return ((x / 0.264172 * sg * 0.999016) / 1000) * cf; },
        bbl: function (x) { return x / 42; }, gal: function (x) { return x; },
        m3: function (x) { return x / 264.172; } };
      out = fromGal[to](toGal[from](v));
      line = 'API ' + fmtNum(api, 2) + ' → SG ' + fmtNum(sg, 5) + ', buoyancy CF ' + fmtNum(cf, 6) +
        ' (MT (Air) sheet). ' + fmtNum(v) + ' ' + W_SHORT[from] + ' = ' + fmtNum(out) + ' ' + W_SHORT[to];
    }
    showResult('cvWResult', resultHTML(line, fmtNum(out) + ' ' + W_SHORT[to]));
  });

  // (c) Caustic soda — factors from the workbook's Caustic Soda sheet
  // (defaults match the sheet; work.json carries the same values).
  document.getElementById('cvCGo').addEventListener('click', function () {
    var v = parseNum('cvCVal');
    if (v === null) { showResult('cvCResult', '<div class="work-line">Enter a value first.</div>'); return; }
    var cz = (WORK && WORK.caustic) || { concentration: 0.4986, densityLbPerGal: 12.75 };
    var from = document.getElementById('cvCFrom').value;
    var gal = from === 'dst' ? (v * 2000) / cz.concentration / cz.densityLbPerGal
      : from === 'bbl' ? v * 42 : from === 'm3' ? v * 264.172 : v;
    var dst = (gal * cz.densityLbPerGal * cz.concentration) / 2000;
    var bbl = gal / 42;
    var html = '<div class="work-block">' +
      '<div class="work-line">Gallons of solution = (DST × 2000) / ' + cz.concentration + ' / ' + cz.densityLbPerGal +
      ' — concentration ' + cz.concentration + ' NaOH by weight, solution density ' + cz.densityLbPerGal +
      ' lbs/gallon (Caustic Soda sheet)</div></div>' +
      '<div class="tov">' + fmtNum(dst, 2) + ' DST</div>' +
      '<div class="tov">' + fmtNum(gal, 2) + ' gallons of solution</div>' +
      '<div class="tov">' + fmtNum(bbl, 2) + ' barrels of solution</div>' +
      '<div class="tov">' + fmtNum(gal / 264.172, 2) + ' cubic meters of solution</div>';
    showResult('cvCResult', html);
  });

  // (d) Ullage <-> innage — other reading = gauge height - reading taken.
  document.getElementById('cvUGo').addEventListener('click', function () {
    var ref = Interp.parseGauge(document.getElementById('cvURef').value);
    var val = Interp.parseGauge(document.getElementById('cvUVal').value);
    if (ref === null || val === null) {
      showResult('cvUResult', '<div class="work-line">Enter both heights in feet-inches, e.g. 61-2 and 13-6.</div>');
      return;
    }
    var out = ref - val;
    if (out < 0) {
      showResult('cvUResult', '<div class="work-line">The reading is larger than the gauge height — check the entries.</div>');
      return;
    }
    var dir = document.getElementById('cvUDir').value;
    var taken = dir === 'ullage' ? 'ullage' : 'innage';
    var given = dir === 'ullage' ? 'innage' : 'ullage';
    showResult('cvUResult', resultHTML(
      'Gauge height ' + fmtGauge(ref) + ' − ' + taken + ' ' + fmtGauge(val) + ' = ' + given + ' ' + fmtGauge(out),
      fmtGauge(out) + ' ' + given));
  });


  /* ---------- converters picker: one conversion at a time ---------- */
  var cvPick = document.getElementById('cvPick');
  if (cvPick) {
    var showConv = function () {
      document.querySelectorAll('#wpanel-convert [data-conv]').forEach(function (c) {
        c.hidden = c.getAttribute('data-conv') !== cvPick.value;
      });
    };
    cvPick.addEventListener('change', showConv);
    showConv();
  }

  /* ---------- ullage <-> innage converter (top of Converters) ----------
     Uses the tank's reference height from the Work Toolbox data; the
     reference-height field stays editable for any tank not on file. */
  var cvWired = false;
  function cvPopulate() {
    var sel = document.getElementById('cvBarge');
    if (!sel || sel.options.length) return;
    fillSelect(sel, (WORK.refHeights || []).map(function (e) { return { value: e.name, label: e.name }; }), 'Pick a barge…');
    if (!cvWired) {
      cvWired = true;
      document.getElementById('cvBarge').addEventListener('change', cvTanks);
      document.getElementById('cvTank').addEventListener('change', cvRefFill);
      document.getElementById('cvUllage').addEventListener('input', function () { cvConvert('ullage'); });
      document.getElementById('cvInnage').addEventListener('input', function () { cvConvert('innage'); });
      document.getElementById('cvRef').addEventListener('input', function () { cvConvert('ullage'); });
    }
  }
  function cvEntry() {
    var name = document.getElementById('cvBarge').value;
    return (WORK.refHeights || []).filter(function (e) { return e.name === name; })[0] || null;
  }
  function cvTanks() {
    var e = cvEntry();
    var tanks = [];
    if (e) {
      var ref = e.sets.filter(function (s) { return !s.observed; })[0];
      if (ref) tanks = ref.rows.map(function (r) { return r[0]; });
    }
    fillSelect(document.getElementById('cvTank'), tanks.map(function (t) { return { value: t, label: 'Tank ' + t }; }), 'Pick a tank…');
    document.getElementById('cvRef').value = '';
  }
  function cvRefFill() {
    var e = cvEntry();
    var t = document.getElementById('cvTank').value;
    if (!e || !t) return;
    var ref = e.sets.filter(function (s) { return !s.observed; })[0];
    var row = ref ? ref.rows.filter(function (r) { return r[0] === t; })[0] : null;
    if (row) { document.getElementById('cvRef').value = row[1]; cvConvert('ullage'); }
  }
  function cvConvert(from) {
    var box = document.getElementById('cvUiResult');
    var refIn = Interp.parseGauge(document.getElementById('cvRef').value.replace(/'-/g, '-'));
    var src = Interp.parseGauge(document.getElementById(from === 'ullage' ? 'cvUllage' : 'cvInnage').value);
    if (refIn === null || src === null) { box.hidden = true; return; }
    var other = refIn - src;
    document.getElementById(from === 'ullage' ? 'cvInnage' : 'cvUllage').value = fmtGauge(other);
    box.innerHTML = '<div class="work-line">Reference height ' + esc(fmtGauge(refIn)) + ' − ' +
      (from === 'ullage' ? 'ullage ' : 'innage ') + esc(fmtGauge(src)) + ' = ' +
      (from === 'ullage' ? 'innage ' : 'ullage ') + '<strong>' + esc(fmtGauge(other)) + '</strong></div>';
    box.hidden = false;
  }

  /* ---------- instruments (descriptions from data/work.json methodNotes) ---------- */
  var instInitDone = false;

  var EQUIP = null;
  function initEquip() {
    var render = function () {
      if (!EQUIP) return;
      var fields = ['Serial #', 'Certified', 'Next cal.', 'Calibrated in', 'Product', 'Assigned to'];
      var unit = function (r) {
        var status = '', cls = '';
        var m = String(r[3] || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (m) {
          var due = new Date(+m[3], +m[1] - 1, +m[2]);
          var today = new Date(); today.setHours(0, 0, 0, 0);
          var days = Math.round((due - today) / 86400000);
          if (days <= 7) { status = 'Out of service'; cls = ' eq-out'; }
          else { status = 'In service'; cls = ' eq-in'; }
        }
        var h = '<div class="eq-unit' + cls + '"><div class="eq-name">' + esc(r[0]) + '</div>';
        for (var i = 0; i < fields.length; i++) h += '<div class="eq-line"><span>' + fields[i] + '</span><strong>' + esc(r[i + 1] || '—') + '</strong></div>';
        if (status) h += '<div class="eq-line"><span>Status</span><strong>' + status + '</strong></div>';
        return h + '</div>';
      };
      var el;
      el = document.getElementById('eqHerm');
      if (el) el.innerHTML = EQUIP.hermetic.map(unit).join('');
      el = document.getElementById('eqMmc');
      if (el) el.innerHTML = EQUIP.mmc.map(unit).join('');
      el = document.getElementById('eqNote');
      if (el && EQUIP.note) el.textContent = EQUIP.note;
    };
    if (EQUIP) { render(); return; }
    fetch('data/equip.json').then(function (r) { return r.json(); }).then(function (j) { EQUIP = j; render(); }).catch(function () {});
  }

  function initInstruments() {
    if (instInitDone) return;
    instInitDone = true;
    loadWork().then(function () {
      (WORK.methodNotes || []).forEach(function (n, i) {
        var el = document.getElementById('insNote' + i);
        if (el) el.innerHTML = (Array.isArray(n) ? n : [n]).map(function (l) { return esc(l); }).join('<br>');
      });
    });
  }

  /* ---------- boot ---------- */
  fetch('data/strapping.json').then(function (r) { return r.json(); }).then(function (j) {
    LIB = j;
    LIB.terminals.forEach(function (t) { termByName[t.name] = t; });
    var termItems = termFavSorted(LIB.terminals.map(function (t) { return t.name; }))
      .map(function (n) { return { value: n, label: termOptLabel(n) }; });
    fillSelect(document.getElementById('stTerminal'), termItems, 'Pick a terminal…');
    wireTermStar('stTermStar', 'stTerminal');
    var tot = LIB.totals || {};
    document.getElementById('libStat').textContent = (tot.charts || 0).toLocaleString('en-US');
    document.getElementById('libStatSub').textContent =
      'distinct charts · ' + (tot.tanks || 0) + ' tanks · ' + (tot.terminals || 0) + ' terminals';
    return loadTables();
  }).then(function () {
    if (stSel) renderStDetail();
  }).catch(function () {
    document.getElementById('libStatSub').textContent = 'Chart index failed to load.';
  });

  // ================= NX ADDITIONS (Nov 29 late round) =================
  function nxNum(id) { var el = document.getElementById(id); if (!el) return null; var v = parseFloat((el.value || '').replace(',', '.')); return isFinite(v) ? v : null; }
  function nxFmt(n, dp) { return n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  function nxDensityFromApi(api) { return 141.5 / (131.5 + api) - ((100 - api) / 100) * 0.0007; }
  function nxApiFromDensity(d) { var lo = -10, hi = 160, i, mid; for (i = 0; i < 80; i++) { mid = (lo + hi) / 2; if (nxDensityFromApi(mid) > d) lo = mid; else hi = mid; } return (lo + hi) / 2; }
  function nxSg(api) { return 141.5 / (api + 131.5); }
  function nxBuoyCF(api) { var sg = nxSg(api); return (1 - (1.225 / (sg * 999.016))) / (1 - (1.225 / 8000)); }
  function nxGalToMt(gal, api) { var sg = nxSg(api); return ((gal / 0.264172 * sg * 0.999016) / 1000) * nxBuoyCF(api); }
  function nxMtToGal(mt, api) { var sg = nxSg(api); return ((mt / nxBuoyCF(api)) * 1000) / (sg * 0.999016) * 0.264172; }

  function nxApiShow(api, den) {
    var box = document.getElementById('nxApiResult');
    if (!box) return;
    if (api === null || den === null) { box.hidden = true; return; }
    var mtbbl = den * 0.1589873;
    box.innerHTML = 'Density @ 15°C: <strong>' + den.toFixed(4) + '</strong><br>' +
      'MT / bbl: <strong>' + mtbbl.toFixed(5) + '</strong> · bbl / MT: <strong>' + nxFmt(1 / mtbbl, 3) + '</strong><br>' +
      'm³ / bbl: <strong>0.15899</strong> · bbl / m³: <strong>6.2898</strong>';
    box.hidden = false;
  }
  function nxWireApi() {
    var a = document.getElementById('nxApiIn'), d = document.getElementById('nxDenIn');
    if (!a || !d) return;
    a.addEventListener('input', function () { var api = nxNum('nxApiIn'); if (api === null) { nxApiShow(null, null); return; } var den = nxDensityFromApi(api); d.value = den.toFixed(4); nxApiShow(api, den); });
    d.addEventListener('input', function () { var den = nxNum('nxDenIn'); if (den === null || den <= 0) { nxApiShow(null, null); return; } var api = nxApiFromDensity(den); a.value = api.toFixed(2); nxApiShow(api, den); });
  }
  function nxWireTemp() {
    var f = document.getElementById('nxFIn'), c = document.getElementById('nxCIn');
    if (!f || !c) return;
    f.addEventListener('input', function () { var v = nxNum('nxFIn'); c.value = (v === null) ? '' : ((v - 32) / 1.8).toFixed(1); });
    c.addEventListener('input', function () { var v = nxNum('nxCIn'); f.value = (v === null) ? '' : (v * 1.8 + 32).toFixed(1); });
  }
  function nxWireBunker() {
    var go = document.getElementById('nxBkGo');
    if (!go) return;
    go.addEventListener('click', function () {
      var api = nxNum('nxBkApi'), val = nxNum('nxBkVal'), unit = document.getElementById('nxBkUnit').value;
      var box = document.getElementById('nxBkResult');
      if (api === null || val === null) { box.hidden = true; return; }
      var gal = (unit === 'gal') ? val : (unit === 'bbl') ? val * 42 : (unit === 'm3') ? val * 264.172 : nxMtToGal(val, api);
      var mt = nxGalToMt(gal, api);
      box.innerHTML = 'Gallons: <strong>' + nxFmt(gal, 1) + '</strong><br>Barrels: <strong>' + nxFmt(gal / 42, 3) + '</strong><br>Metric Tons (in air): <strong>' + nxFmt(mt, 3) + '</strong><br>Cubic meters: <strong>' + nxFmt(gal / 264.172, 3) + '</strong>';
      box.hidden = false;
    });
  }
  function nxWireTonnage() {
    var go = document.getElementById('nxTnGo');
    if (!go) return;
    go.addEventListener('click', function () {
      var api = nxNum('nxTnApi'), tnVal = nxNum('nxTnBbl');
      var tnUnit = document.getElementById('nxTnUnit').value;
      var bbl = (tnUnit === 'gal') ? tnVal / 42 : (tnUnit === 'm3') ? tnVal / 0.158987294928 : tnVal;
      var box = document.getElementById('nxTnResult');
      if (api === null || tnVal === null) { box.hidden = true; return; }
      var gal = bbl * 42;
      var mtAir = nxGalToMt(gal, api);
      var mtVac = mtAir / nxBuoyCF(api);
      box.innerHTML = 'Gallons @ 60°F: <strong>' + nxFmt(gal, 0) + '</strong><br>' +
        'Metric Tons (air): <strong>' + nxFmt(mtAir, 3) + '</strong> · Metric Tons (vac): <strong>' + nxFmt(mtVac, 3) + '</strong><br>' +
        'Long Tons (air): <strong>' + nxFmt(mtAir / 1.0160469, 3) + '</strong> · Short Tons (air): <strong>' + nxFmt(mtAir / 0.90718474, 3) + '</strong><br>' +
        'Pounds (air): <strong>' + nxFmt(mtAir * 2204.6226, 0) + '</strong> · Cubic meters: <strong>' + nxFmt(bbl * 0.1589873, 3) + '</strong>';
      box.hidden = false;
    });
  }


  var NX_DOCS = [
    { title: 'Before — loading / discharge', items: ['“Load Port Paperwork”', 'Bill of Lading', 'Load Port Ullage Report (inspector and vessel copy)', 'Clean Certificate (if empty)', 'Load Plan (if loading)', 'Stowage Plan', 'Last 3 Cargo', 'VEF', 'MMC/UTI Valid Calibration', 'Ship’s Particulars', 'Ship’s Top/Bottom Lines', 'Gauge Height Report', 'Bunker Report', 'Ballast Report', 'Ullage Report', 'Slop Tanks & ROT Report', 'Notice Of Readiness'] },
    { title: 'After — loading / discharge', items: ['Ullage Report', 'Slop Tanks & ROT Report', 'Bunker Report', 'Statement of Facts', 'Pumping Log', 'Letters of Protest', 'Ballast Report', 'AmSpec Cell'] },
    { title: 'Bunker survey — before', items: ['Last 3 Bunker Delivery Notes (per grade)', 'Last 3 Sludge Certificates', 'Engine Log Book pictures (previous day, arrival, departure)', 'Load Plan', 'Average Fuel Consumption (at sea; port; anchor)', 'Last port of call (date and time of departure)'] },
    { title: 'Bunker survey — after', items: ['Sign Bunker Report', 'Copy of BDN', 'Sign Time Log'] }
  ];
  function nxDocState() { try { return JSON.parse(localStorage.getItem('nxDocCheckV1') || '{}'); } catch (e) { return {}; } }
  function nxWireDocs() {
    var holder = document.getElementById('nxDocCheck');
    if (!holder) return;
    var state = nxDocState();
    var html = '';
    NX_DOCS.forEach(function (g, gi) {
      html += '<h4 class="nx-doc-h">' + g.title + '</h4>';
      g.items.forEach(function (it, ii) {
        var id = 'd' + gi + '_' + ii;
        html += '<label class="nx-doc-item"><input type="checkbox" data-nxdoc="' + id + '"' + (state[id] ? ' checked' : '') + '> <span>' + it + '</span></label>';
      });
    });
    holder.innerHTML = html;
    holder.addEventListener('change', function (ev) {
      var cb = ev.target.closest('[data-nxdoc]');
      if (!cb) return;
      var s = nxDocState();
      if (cb.checked) s[cb.getAttribute('data-nxdoc')] = 1; else delete s[cb.getAttribute('data-nxdoc')];
      try { localStorage.setItem('nxDocCheckV1', JSON.stringify(s)); } catch (e) {}
    });
    var clear = document.getElementById('nxDocClear');
    if (clear) clear.addEventListener('click', function () {
      try { localStorage.removeItem('nxDocCheckV1'); } catch (e) {}
      holder.querySelectorAll('input[type=checkbox]').forEach(function (cb) { cb.checked = false; });
    });
  }

  var NX_NOM_COLS = ['ULSD / ULSHO', 'HSDO', 'LS Kero', 'Ethanol', 'Jet Fuel', 'Gas'];
  var NX_NOM_ROWS = [
    ['ULSD / ULSHO', ['OK', 'OK', 'OK', 'Call', 'Call', 'OK']],
    ['HSDO', ['Call', 'OK', 'Call', 'Call', 'Call', 'OK']],
    ['LS Kero', ['Call', 'OK', 'OK', 'Call', 'Call', 'OK']],
    ['Jet Fuel', ['Call', 'OK', 'Call', 'Call', 'OK', 'OK']],
    ['Ethanol', ['OK', 'OK', 'OK', 'OK', 'Call', 'OK']],
    ['Gas', ['Call', 'Call', 'Call', 'Call', 'Call', 'OK']]
  ];
  function nxRenderNom(el) {
    if (!el) return;
    var html = '<table class="nx-matrix"><thead><tr><th>Previous cargo</th>';
    NX_NOM_COLS.forEach(function (c) { html += '<th>' + c + '</th>'; });
    html += '</tr></thead><tbody>';
    NX_NOM_ROWS.forEach(function (r) {
      html += '<tr><th>' + r[0] + '</th>';
      r[1].forEach(function (v) { html += '<td class="' + (v === 'OK' ? 'nx-ok' : 'nx-call') + '">' + v + '</td>'; });
      html += '</tr>';
    });
    el.innerHTML = '<div class="table-scroll">' + html + '</tbody></table></div>';
  }

  function nxRenderTags() {
    var t = document.getElementById('nxTagsTable');
    if (!t) return;
    fetch('data/tags.json').then(function (r) { return r.json(); }).then(function (data) {
      if (t) {
        var html = '<table class="nx-tagtable"><thead><tr><th>Product</th><th>Proper shipping name</th><th>Class</th><th>UN</th><th>PG</th><th>Tag</th><th>Bottle</th><th>Typ API</th></tr></thead><tbody>';
        var seenAll = false;
        data.rows.forEach(function (r, i) {
          if (r.top && i === 0) html += '<tr class="nx-tagsec"><td colspan="8">MOST USED</td></tr>';
          if (!r.top && !seenAll) { seenAll = true; html += '<tr class="nx-tagsec nx-tagsec-all"><td colspan="8">ALL PRODUCTS</td></tr>'; }
          html += '<tr><td>' + r.name + '</td><td>' + r.ship + '</td><td>' + r.cls + '</td><td>' + r.un + '</td><td>' + r.pg + '</td>' +
            '<td class="tagcell" style="background:' + r.hex + ';color:' + (r.dark ? '#1a1a1a' : '#ffffff') + '">' + r.tag + '</td><td>' + (r.bottle || '') + '</td><td>' + (r.api || '') + '</td></tr>';
        });
        t.innerHTML = '<div class="table-scroll">' + html + '</tbody></table></div>' +
          '<button class="btn" id="nxTagsCopy" type="button">Copy for Excel</button>';
        var tb = document.getElementById('nxTagsCopy');
        if (tb) tb.addEventListener('click', function () {
          var lines = [['Product', 'Proper shipping name', 'Class', 'UN', 'PG', 'Tag', 'Bottle', 'Typ API'].join('\t')];
          data.rows.forEach(function (r) { lines.push([r.name, r.ship, r.cls, r.un, r.pg, r.tag, r.bottle || '', r.api || ''].join('\t')); });
          nxCopyText(lines.join('\n'), tb);
        });
      }
    }).catch(function () {});
  }

  function initNx() {
    nxWireApi(); nxWireTemp(); nxWireBunker(); nxWireTonnage();
    nxWireDocs();
    nxRenderNom(document.getElementById('nxNomMatrixInfo'));
    nxRenderTags();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initNx); else initNx();

  /* --- Favorites: star any menu entry to pin it to the top of its menu
     group. Stored on this device only (localStorage 'tbFavorites').
     Starred entries keep their original relative order; the rest follow
     in their original order. Nothing leaves the device. --- */
  var FAV_KEY = 'tbFavorites';
  function favLoad() { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch (e) { return []; } }
  function favSave(list) { try { localStorage.setItem(FAV_KEY, JSON.stringify(list)); } catch (e) {} }
  function favKey(el) { return el.getAttribute('data-nav') + (el.getAttribute('data-gmode-link') ? ':' + el.getAttribute('data-gmode-link') : ''); }
  function favApply() {
    var favs = favLoad();
    var items = document.querySelectorAll('.nav-item, .tool-link');
    items.forEach(function (el) {
      var on = favs.indexOf(favKey(el)) !== -1;
      el.classList.toggle('is-fav', on);
      var star = el.querySelector('.fav-star');
      if (star) { star.textContent = on ? '\u2605' : '\u2606'; star.classList.toggle('on', on); }
    });
    var parents = [];
    items.forEach(function (el) { if (parents.indexOf(el.parentNode) === -1) parents.push(el.parentNode); });
    parents.forEach(function (p) {
      var kids = Array.prototype.slice.call(p.children).filter(function (c) {
        return c.classList && (c.classList.contains('nav-item') || c.classList.contains('tool-link'));
      });
      if (kids.length < 2) return;
      var starred = kids.filter(function (c) { return favs.indexOf(favKey(c)) !== -1; }).sort(function (a, b) { return favs.indexOf(favKey(a)) - favs.indexOf(favKey(b)); });
      var rest = kids.filter(function (c) { return favs.indexOf(favKey(c)) === -1; });
      starred.concat(rest).forEach(function (c) { p.appendChild(c); });
    });
  }
  function favInit() {
    document.querySelectorAll('.nav-item, .tool-link').forEach(function (el) {
      if (el.querySelector('.fav-star')) return;
      var s = document.createElement('span');
      s.className = 'fav-star';
      s.setAttribute('role', 'button');
      s.setAttribute('aria-label', 'Pin to top');
      s.textContent = '\u2606';
      s.addEventListener('click', function (ev) {
        ev.stopPropagation(); ev.preventDefault();
        var favs = favLoad(); var k = favKey(el);
        var i = favs.indexOf(k);
        if (i === -1) favs.push(k); else favs.splice(i, 1);
        favSave(favs); favApply(); renderDock();
      });
      el.appendChild(s);
      var mv = document.createElement('span');
      mv.className = 'fav-move';
      [['\u25B2', -1], ['\u25BC', 1]].forEach(function (pair) {
        var a = document.createElement('span');
        a.className = 'fav-arrow'; a.textContent = pair[0];
        a.setAttribute('role', 'button');
        a.addEventListener('click', function (ev) {
          ev.stopPropagation(); ev.preventDefault();
          favMove(favKey(el), pair[1]);
        });
        mv.appendChild(a);
      });
      el.appendChild(mv);
    });
    favApply(); renderDock();
  }
  function favMove(key, dir) {
    var favs = favLoad();
    var i = favs.indexOf(key);
    if (i === -1) return;
    var j = i + dir;
    if (j < 0 || j >= favs.length) return;
    var t = favs[i]; favs[i] = favs[j]; favs[j] = t;
    favSave(favs); favApply(); renderDock();
  }
  function favLabel(key, page) {
    var found = '';
    document.querySelectorAll('.nav-item, .tool-link').forEach(function (el) {
      if (found || favKey(el) !== key) return;
      var c = el.cloneNode(true);
      c.querySelectorAll('.fav-star, .fav-move').forEach(function (n) { n.remove(); });
      found = c.textContent.replace(/\s+/g, ' ').trim();
    });
    return found || (typeof TITLES !== 'undefined' && TITLES[page]) || page;
  }
  function favDockSlots() {
    var slots = [], seen = {};
    var existing = {};
    document.querySelectorAll('.nav-item, .tool-link').forEach(function (el) { existing[favKey(el)] = 1; });
    favLoad().forEach(function (k) {
      if (!existing[k]) return;
      var parts = k.split(':'); var page = parts[0]; var gmode = parts[1] || null;
      if (page === 'more' || seen[k]) return;
      seen[k] = 1;
      slots.push({ key: k, page: page, gmode: gmode, label: favLabel(k, page) });
    });
    DOCK.forEach(function (p) {
      if (p === 'more' || slots.length >= 4) return;
      var has = slots.some(function (s) { return s.page === p && !s.gmode; });
      if (!has) slots.push({ key: p, page: p, gmode: null, label: (renderDock._labels && renderDock._labels[p]) || favLabel(p, p) });
    });
    return slots.slice(0, 4);
  }
  function favDockPages() { return favDockSlots().map(function (s) { return s.page; }); }
  function renderDock() {
    var dock = document.getElementById('dock');
    if (!dock) return;
    if (!renderDock._labels) {
      renderDock._labels = {};
      dock.querySelectorAll('.dock-item').forEach(function (b) { renderDock._labels[b.getAttribute('data-nav')] = b.textContent.replace(/\s+/g, ' ').trim(); });
    }
    var slots = favDockSlots();
    dock.innerHTML = '';
    slots.forEach(function (s) {
      var b = document.createElement('button');
      b.className = 'dock-item';
      b.setAttribute('data-nav', s.page);
      if (s.gmode) b.setAttribute('data-gmode-link', s.gmode);
      b.textContent = s.label;
      b.addEventListener('click', function () { navigate(s.page); if (s.gmode) setGuideMode(s.gmode); });
      dock.appendChild(b);
    });
    var m = document.createElement('button');
    m.className = 'dock-item'; m.setAttribute('data-nav', 'more'); m.textContent = 'More';
    m.addEventListener('click', function () { navigate('more'); });
    dock.appendChild(m);
    var dp = slots.some(function (s) { return s.page === current; }) ? current : 'more';
    dock.querySelectorAll('.dock-item').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-nav') === dp); });
  }

  /* ---------- Terminal Maps + Shore Tank Examples ---------- */
  function openOverlay(src) {
    var o = document.getElementById('imgOverlay'), im = document.getElementById('imgOverlayImg');
    if (!o || !im) return;
    im.src = src; o.hidden = false;
  }
  (function () {
    var o = document.getElementById('imgOverlay');
    if (o) o.addEventListener('click', function () { o.hidden = true; var im = document.getElementById('imgOverlayImg'); if (im) im.removeAttribute('src'); });
  })();

  var TERMS = null, termFavs = [];
  try { termFavs = JSON.parse(localStorage.getItem('tbTermFavs') || '[]'); } catch (e) { termFavs = []; }
  function saveTermFavs() { try { localStorage.setItem('tbTermFavs', JSON.stringify(termFavs)); } catch (e) {} }
  /* Starred terminals (owner's request, Dec 12 2026): one favorites list for
     the whole app — star a terminal anywhere and it pins to the top of every
     terminal picker (Strapping, Water History, Terminal Maps), in star order,
     with the rest alphabetical. Stored per device in localStorage. */
  function termFavSorted(names) {
    var favs = termFavs.filter(function (n) { return names.indexOf(n) >= 0; });
    var rest = names.filter(function (n) { return termFavs.indexOf(n) < 0; })
      .sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });
    return favs.concat(rest);
  }
  function termOptLabel(name) { return (termFavs.indexOf(name) >= 0 ? '\u2605 ' : '') + name; }
  function syncTermStarBtn(btn, sel) {
    if (!btn || !sel) return;
    var v = sel.value;
    btn.textContent = (v && termFavs.indexOf(v) >= 0) ? '\u2605' : '\u2606';
    btn.disabled = !v;
  }
  function toggleTermFav(name) {
    if (!name) return;
    var i = termFavs.indexOf(name);
    if (i >= 0) termFavs.splice(i, 1); else termFavs.push(name);
    saveTermFavs();
    refreshTermPickers();
  }
  function refreshTermPickers() {
    var st = document.getElementById('stTerminal');
    if (st && LIB) {
      var cur = st.value;
      fillSelect(st, termFavSorted(LIB.terminals.map(function (t) { return t.name; }))
        .map(function (n) { return { value: n, label: termOptLabel(n) }; }), 'Pick a terminal\u2026');
      st.value = cur;
    }
    syncTermStarBtn(document.getElementById('stTermStar'), st);
    var wt = document.getElementById('waterTerm');
    if (wt && WATER) {
      var wcur = wt.value;
      wt.innerHTML = termFavSorted((WATER.terminals || []).map(function (t) { return t.name; }))
        .map(function (n) { return '<option value="' + esc(n) + '">' + esc(termOptLabel(n)) + '</option>'; }).join('');
      wt.value = wcur;
    }
    syncTermStarBtn(document.getElementById('waterTermStar'), wt);
    if (TERMS) tmFillPick();
    if (TERMS && document.getElementById('tmList')) renderTerms();
  }
  function wireTermStar(btnId, selId) {
    var btn = document.getElementById(btnId), sel = document.getElementById(selId);
    if (!btn || !sel || btn._wired) return;
    btn._wired = true;
    btn.addEventListener('click', function () { toggleTermFav(sel.value); });
    sel.addEventListener('change', function () { syncTermStarBtn(btn, sel); });
    syncTermStarBtn(btn, sel);
  }
  function escT(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function tmFillPick() {
    var s = document.getElementById('tmPick'); if (!s || !TERMS) return;
    var cur = s.value;
    var names = termFavSorted(TERMS.map(function (t) { return t.name; }));
    s.innerHTML = '<option value="">All terminals</option>' + names.map(function (n) { return '<option value="' + escT(n) + '">' + escT(termOptLabel(n)) + '</option>'; }).join('');
    s.value = cur;
  }
  function initTermMaps() {
    var s = document.getElementById('tmPick');
    if (s && !s._wired) { s._wired = true; s.addEventListener('change', renderTerms); }
    if (TERMS) { tmFillPick(); renderTerms(); return; }
    fetch('data/terminals.json').then(function (r) { return r.json(); }).then(function (j) { TERMS = j; tmFillPick(); renderTerms(); }).catch(function () {});
  }
  function renderTerms() {
    var list = document.getElementById('tmList'); if (!list || !TERMS) return;
    var pick = ((document.getElementById('tmPick') || {}).value || '');
    var items = TERMS.filter(function (t) { return !pick || t.name === pick; });
    items.sort(function (a, b) {
      var fa = termFavs.indexOf(a.name), fb = termFavs.indexOf(b.name);
      if (fa >= 0 && fb >= 0) return fa - fb;
      if (fa >= 0) return -1;
      if (fb >= 0) return 1;
      return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
    });
    list.innerHTML = items.map(function (t) {
      var fav = termFavs.indexOf(t.name) >= 0;
      var h = '<div class="card term-card"><div class="term-head"><h3>' + escT(t.name) + ' \u2014 ' + escT(t.state) + '</h3>' +
        '<button type="button" class="tm-star" data-term="' + escT(t.name) + '" aria-label="Pin terminal">' + (fav ? '\u2605' : '\u2606') + '</button></div>';
      if (t.address) h += '<div class="term-sec"><div class="term-sec-t">Address</div><div>' + escT(t.address) + '</div></div>';
      if (t.phones && t.phones.length) h += '<div class="term-sec"><div class="term-sec-t">Phone</div>' + t.phones.map(function (p) { return '<div>' + escT(p) + '</div>'; }).join('') + '</div>';
      if (t.pins && t.pins.length) h += '<div class="term-sec"><div class="term-sec-t">Gate PIN</div>' + t.pins.map(function (p) { return '<div>' + escT(p) + '</div>'; }).join('') + '</div>';
      if (t.notes && t.notes.length) h += '<div class="term-sec"><div class="term-sec-t">Notes</div><ul class="term-notes">' + t.notes.map(function (n) { return '<li>' + escT(n) + '</li>'; }).join('') + '</ul></div>';
      if (t.maps && t.maps.length) h += t.maps.map(function (m) {
        return '<figure class="term-map"><img loading="lazy" src="docs/maps/' + m.f + '" alt="' + escT(t.name + ' - ' + m.label) + '"><figcaption class="muted small">' + escT(m.label) + '</figcaption></figure>';
      }).join('');
      return h + '</div>';
    }).join('') || '<p class="muted">No terminals match.</p>';
    list.querySelectorAll('.tm-star').forEach(function (b) {
      b.addEventListener('click', function () {
        toggleTermFav(b.getAttribute('data-term'));
      });
    });
    list.querySelectorAll('.term-map img').forEach(function (im) {
      im.addEventListener('click', function () { openOverlay(im.getAttribute('src')); });
    });
  }

  var WATER = null;
  function initWater() {
    if (WATER) { renderWater(); return; }
    fetch('data/water.json').then(function (r) { return r.json(); }).then(function (j) {
      WATER = j;
      var ts = document.getElementById('waterTerm');
      ts.innerHTML = termFavSorted((WATER.terminals || []).map(function (t) { return t.name; }))
        .map(function (n) { return '<option value="' + esc(n) + '">' + esc(termOptLabel(n)) + '</option>'; }).join('');
      wireTermStar('waterTermStar', 'waterTerm');
      ts.addEventListener('change', renderWater);
      document.getElementById('waterTank').addEventListener('change', renderWaterResult);
      renderWater();
    }).catch(function () {});
  }
  function renderWater() {
    if (!WATER) return;
    var name = document.getElementById('waterTerm').value;
    var term = (WATER.terminals || []).filter(function (t) { return t.name === name; })[0];
    var sel = document.getElementById('waterTank');
    sel.innerHTML = term ? term.tanks.map(function (tk) { return '<option value="' + esc(tk.tank) + '">Tank ' + esc(tk.tank) + '</option>'; }).join('') : '';
    renderWaterResult();
  }
  function fmtWaterDate(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return String(iso || '');
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months[parseInt(p[1], 10) - 1] + ' ' + parseInt(p[2], 10) + ', ' + p[0];
  }
  function renderWaterResult() {
    var box = document.getElementById('waterResult');
    if (!WATER) { box.hidden = true; return; }
    var tname = document.getElementById('waterTerm').value;
    var term = (WATER.terminals || []).filter(function (t) { return t.name === tname; })[0];
    var tkname = document.getElementById('waterTank').value;
    var tk = term ? term.tanks.filter(function (x) { return x.tank === tkname; })[0] : null;
    if (!tk) { box.hidden = true; return; }
    var last = (tk.readings || []).slice(0, 2);
    var html = '<div class="work-block"><div class="work-head">' + esc(tname) + ' — Tank ' + esc(tk.tank) + '</div>';
    if (!last.length) {
      html += '<div class="work-line">No record</div>';
    } else {
      last.forEach(function (r) {
        html += '<div class="work-line"><strong>' + esc(r.gauge) + '</strong> — ' + esc(fmtWaterDate(r.date)) + '</div>';
      });
      html += '<div class="work-line muted small">' + tk.readings.length + ' reading' + (tk.readings.length === 1 ? '' : 's') + ' on file — last two shown.</div>';
    }
    html += '</div>';
    box.innerHTML = html;
    box.hidden = false;
  }

  var TEX = null, teIdx = 0, teSwipeAt = 0;
  function initTankExamples() {
    if (TEX) { renderTe(); return; }
    fetch('data/tankexamples.json').then(function (r) { return r.json(); }).then(function (j) { TEX = j; teIdx = 0; wireTe(); renderTe(); }).catch(function () {});
  }
  function renderTe() {
    if (!TEX || !TEX.length) return;
    if (teIdx < 0) teIdx = 0; if (teIdx >= TEX.length) teIdx = TEX.length - 1;
    var it = TEX[teIdx];
    var img = document.getElementById('teImg');
    img.src = 'docs/examples/' + it.f;
    document.getElementById('teTitle').textContent = it.title;
    document.getElementById('teCount').textContent = (teIdx + 1) + ' / ' + TEX.length;
  }
  function wireTe() {
    var p = document.getElementById('tePrev'), n = document.getElementById('teNext'), img = document.getElementById('teImg');
    if (p && !p._wired) { p._wired = true; p.addEventListener('click', function () { teIdx--; renderTe(); }); }
    if (n && !n._wired) { n._wired = true; n.addEventListener('click', function () { teIdx++; renderTe(); }); }
    if (img && !img._wired) { img._wired = true;
      img.addEventListener('click', function () { if (Date.now() - teSwipeAt < 350) return; openOverlay(img.getAttribute('src')); });
      var x0 = null;
      img.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      img.addEventListener('touchend', function (e) {
        if (x0 == null) return;
        var dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (dx < -40) { teSwipeAt = Date.now(); teIdx++; renderTe(); }
        else if (dx > 40) { teSwipeAt = Date.now(); teIdx--; renderTe(); }
      }, { passive: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', favInit); else favInit();


  // ================= NX DOCS (Draft Marks / Field Book / API / Vocab) =================
  var NXDOCS = null;
  function nxLoadDocs(cb) {
    if (NXDOCS) return cb(NXDOCS);
    fetch('data/docs.json').then(function (r) { return r.json(); }).then(function (d) { NXDOCS = d; cb(d); }).catch(function () {});
  }
  function nxOpenFrame(frameId, cardId, titleId, file, title, page) {
    var card = document.getElementById(cardId);
    if (card) card.hidden = false;
    if (titleId) document.getElementById(titleId).textContent = title || '';
    var f = document.getElementById(frameId);
    f.src = file + (page ? '#page=' + page : '');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  var dmInit = false;
  function initDm() {
    if (dmInit) return; dmInit = true;
    nxLoadDocs(function (d) {
      var holder = document.getElementById('dmList');
      var kinds = ['Lessons', 'Tests', 'Safety Meetings', 'Lessons Learned'];
      var html = '';
      kinds.forEach(function (k) {
        var items = d.dm.filter(function (e) { return e.k === k; });
        if (!items.length) return;
        html += '<h4 class="nx-doc-h">' + k + ' (' + items.length + ')</h4>';
        items.forEach(function (e, i) {
          html += '<button class="nx-doc-btn" type="button" data-dm="' + k + ':' + i + '">' + e.t + '</button>';
        });
      });
      holder.innerHTML = html;
      var dms = document.getElementById('dmSearch');
      if (dms) dms.addEventListener('input', function () {
        var q = dms.value.trim().toUpperCase();
        holder.querySelectorAll('.nx-doc-btn').forEach(function (b) {
          b.style.display = (!q || b.textContent.toUpperCase().indexOf(q) !== -1) ? '' : 'none';
        });
        holder.querySelectorAll('.nx-doc-h').forEach(function (h) {
          var n = h.nextElementSibling, any = false;
          while (n && !n.classList.contains('nx-doc-h')) { if (n.classList.contains('nx-doc-btn') && n.style.display !== 'none') any = true; n = n.nextElementSibling; }
          h.style.display = any ? '' : 'none';
        });
      });
      holder.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-dm]');
        if (!b) return;
        var parts = b.getAttribute('data-dm').split(':');
        var items = d.dm.filter(function (e) { return e.k === parts[0]; });
        var e = items[parseInt(parts[1], 10)];
        if (!e) return;
        holder.querySelectorAll('.nx-doc-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        nxOpenFrame('dmFrame', 'dmViewerCard', 'dmTitle', e.f, e.t, null);
        var qw = document.getElementById('dmQaWrap');
        if (e.qa) { document.getElementById('dmQa').textContent = e.qa; qw.hidden = false; }
        else qw.hidden = true;
      });
    });
  }
  var apiInit = false;
  function initApi() {
    if (apiInit) return; apiInit = true;
    nxLoadDocs(function (d) {
      var holder = document.getElementById('apiList');
      var html = '';
      d.api.forEach(function (e, i) {
        html += '<button class="nx-doc-btn" type="button" data-api="' + i + '">' + e.t + (e.pages ? ' · ' + e.pages + ' pages' : '') + '</button>';
      });
      holder.innerHTML = html;
      holder.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-api]');
        if (!b) return;
        var e = d.api[parseInt(b.getAttribute('data-api'), 10)];
        nxOpenFrame('apiFrame', 'apiViewerCard', 'apiTitle', e.f, e.t, null);
      });
      var search = document.getElementById('apiSearch');
      search.addEventListener('input', function () {
        var q = (search.value || '').toLowerCase().trim();
        var box = document.getElementById('apiResults');
        if (q.length < 3) { box.innerHTML = ''; return; }
        var toks = q.split(/\s+/);
        var hits = d.apiIndex.filter(function (x) {
          var hay = (x.ch + ' ' + x.sec + ' ' + x.title).toLowerCase();
          return toks.every(function (t) { return hay.indexOf(t) >= 0; });
        }).slice(0, 30);
        if (!hits.length) { box.innerHTML = '<p class="muted small">No section heading matches — try fewer words, or open the chapter and use Find.</p>'; return; }
        box.innerHTML = hits.map(function (x, i) {
          return '<button class="nx-doc-btn" type="button" data-apihit="' + i + '">' + x.ch + ' · §' + x.sec + ' — ' + x.title + ' (p. ' + x.page + ')</button>';
        }).join('');
        box.querySelectorAll('[data-apihit]').forEach(function (b) {
          b.addEventListener('click', function () {
            var x = hits[parseInt(b.getAttribute('data-apihit'), 10)];
            nxOpenFrame('apiFrame', 'apiViewerCard', 'apiTitle', x.f, x.ch + ' · §' + x.sec, x.page);
          });
        });
      });
    });
  }
  var vocInit = false;
  function initVocab() {
    if (vocInit) return; vocInit = true;
    fetch('data/vocab.json').then(function (r) { return r.json(); }).then(function (v) {
      var vb = document.getElementById('vocabBody');
      vb.innerHTML = (v.blocks || []).map(function (b) {
        return '<div class="vocab-block">' + (b.term ? '<div class="vocab-term">' + esc(b.term) + '</div>' : '') +
          (b.def ? '<div>' + esc(b.def) + '</div>' : '') + '</div>';
      }).join('');
      var vs = document.getElementById('vocabSearch');
      if (vs) vs.addEventListener('input', function () {
        var q = vs.value.trim().toUpperCase();
        vb.querySelectorAll('.vocab-block').forEach(function (b) {
          b.style.display = (!q || b.textContent.toUpperCase().indexOf(q) !== -1) ? '' : 'none';
        });
      });
    }).catch(function () {});
  }
  var tlInit = false;
  function initTimelog() {
    if (tlInit) return; tlInit = true;
    fetch('data/timelog.json').then(function (r) { return r.json(); }).then(function (j) {
      var body = document.getElementById('tlBody');
      if (!body) return;
      var status = document.getElementById('tlStatus');
      var entries = j.entries || [];
      body.innerHTML = entries.map(function (e, i) {
        return '<label class="tl-item"><input type="checkbox" class="tl-check" value="' + i + '"><span>' + esc(e) + '</span></label>';
      }).join('');
      var lop = document.getElementById('tlLop');
      if (lop) lop.innerHTML = (j.lop || []).map(function (l) { return '<div class="tl-lop-line">' + esc(l) + '</div>'; }).join('');
      function selected() {
        var out = [];
        body.querySelectorAll('.tl-check').forEach(function (c) { if (c.checked) out.push(entries[Number(c.value)]); });
        return out;
      }
      function upd() { if (status) status.textContent = selected().length + ' selected'; }
      body.addEventListener('change', upd);
      upd();
      function wire(id, fn) { var b = document.getElementById(id); if (b) b.addEventListener('click', fn); }
      wire('tlSelectAll', function () { body.querySelectorAll('.tl-check').forEach(function (c) { c.checked = true; }); upd(); });
      wire('tlClear', function () { body.querySelectorAll('.tl-check').forEach(function (c) { c.checked = false; }); upd(); });
      wire('tlCopy', function () {
        var sel = selected();
        if (!sel.length) { if (status) status.textContent = 'Nothing selected — tick at least one entry first.'; return; }
        var text = sel.join('\n');
        function done() { if (status) status.textContent = 'Copied ' + sel.length + ' entries — paste into the workbook, one entry per row.'; }
        function fallback() {
          var ta = document.createElement('textarea');
          ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); } catch (e) {}
          document.body.removeChild(ta); done();
        }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
        else fallback();
      });
    }).catch(function () {});
  }
  var dmNav = document.querySelector('[data-nav="draftmarks"]');
  if (dmNav) dmNav.addEventListener('click', initDm);
  var apiNav = document.querySelector('[data-nav="apichapters"]');
  if (apiNav) apiNav.addEventListener('click', initApi);
  var vocNav = document.querySelector('[data-nav="vocab"]');
  if (vocNav) vocNav.addEventListener('click', initVocab);

  show(HOME);
})();

// ---------- Access gate: registration + license status ----------
(function () {
  var norm = function (s) { return (s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(); };
  var digits = function (s) { return (s || '').replace(/\D/g, '').replace(/^1(\d{10})$/, '$1'); };
  function identity() { try { return JSON.parse(localStorage.getItem('itUser') || 'null'); } catch (e) { return null; } }
  function deviceId() {
    try {
      var d = localStorage.getItem('itDeviceId');
      if (!d) {
        var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', s = '';
        for (var i = 0; i < 8; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
        d = 'D-' + s;
        localStorage.setItem('itDeviceId', d);
      }
      return d;
    } catch (e) { return 'D-UNKNOWN'; }
  }
  function deviceLabel() {
    var ua = navigator.userAgent || '';
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua)) return 'iPad';
    if (/Android/.test(ua)) return 'Android phone';
    if (/Windows/.test(ua)) return 'Windows laptop/desktop';
    if (/Macintosh/.test(ua)) return 'Mac';
    if (/Linux/.test(ua)) return 'Linux computer';
    return 'Unknown device';
  }
  function mailtoLink(idt) {
    var body = encodeURIComponent('Inspector\'s Toolbox registration\n\nFirst name: ' + idt.first + '\nLast name: ' + idt.last + '\nWork phone: ' + idt.phone + '\nDevice code: ' + deviceId() + '\nDevice type: ' + (idt.kind || deviceLabel()) + '\nDetected: ' + deviceLabel() + '\nDisclaimer acknowledged: Yes\n\nPlease activate my access.');
    return 'mailto:tomasznadolski@live.com?subject=' + encodeURIComponent('Toolbox registration - ' + idt.first + ' ' + idt.last) + '&body=' + body;
  }
  async function check() {
    var reg = document.getElementById('gateReg'), lock = document.getElementById('gateLock'), disc = document.getElementById('gateDisc');
    if (!reg || !lock || !disc) return;
    var idt = identity();
    if (!idt) { reg.style.display = 'flex'; lock.style.display = 'none'; disc.style.display = 'none'; return; }
    reg.style.display = 'none';
    var lic = null;
    try { var r = await fetch('data/licenses.json', { cache: 'no-store' }); if (r.ok) lic = await r.json(); } catch (e) {}
    var status = null;
    if (lic && lic.users) {
      status = 'pending';
      for (var i = 0; i < lic.users.length; i++) {
        var u = lic.users[i];
        if (norm(u.first) === norm(idt.first) && norm(u.last) === norm(idt.last)) {
          var ph = (u.phones || []).map(digits);
          if (!ph.length || ph.indexOf(digits(idt.phone)) >= 0) {
            status = u.status;
            if (u.deviceLock && u.devices && u.devices.length) {
              var mine = deviceId(), ok = false;
              for (var k = 0; k < u.devices.length; k++) if (u.devices[k].id === mine) ok = true;
              if (!ok) status = 'pending';
            }
          }
        }
      }
      try { localStorage.setItem('itGateStatus', status); } catch (e) {}
    } else {
      try { status = localStorage.getItem('itGateStatus'); } catch (e) {}
      if (!status) status = 'pending';
    }
    if (status === 'allowed') {
      var acked = false;
      try { acked = localStorage.getItem('itDiscAck') === '1'; } catch (e) {}
      if (acked) { lock.style.display = 'none'; disc.style.display = 'none'; return; }
      lock.style.display = 'none';
      document.getElementById('gateDiscName').textContent = idt.first + ' ' + idt.last + ' · ' + idt.phone;
      disc.style.display = 'flex';
      return;
    }
    disc.style.display = 'none';
    document.getElementById('gateName').textContent = idt.first + ' ' + idt.last + ' · ' + idt.phone;
    document.getElementById('gateDev').textContent = 'Device code: ' + deviceId() + ' (' + (idt.kind || deviceLabel()) + ')';
    document.getElementById('gateStatus').textContent = status === 'denied' ? 'Access denied' : 'Awaiting activation';
    document.getElementById('gateMsg').textContent = status === 'denied'
      ? 'Your access is switched off. Contact Tomasz Nadolski.'
      : 'Your registration is in. The app unlocks as soon as Tomasz switches you on.';
    document.getElementById('gateReq').href = mailtoLink(idt);
    lock.style.display = 'flex';
  }
  document.addEventListener('DOMContentLoaded', function () {
    var form = document.getElementById('gateForm');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var kindEl = document.querySelector('input[name="gKind"]:checked');
      var idt = { first: document.getElementById('gFirst').value.trim(), last: document.getElementById('gLast').value.trim(), phone: document.getElementById('gPhone').value.trim(), kind: kindEl ? kindEl.value : '' };
      if (!idt.first || !idt.last || !idt.phone) return;
      try { localStorage.setItem('itUser', JSON.stringify(idt)); } catch (err) {}
      try { localStorage.setItem('itDiscAck', '1'); } catch (err) {}
      window.location.href = mailtoLink(idt);
      setTimeout(check, 600);
    });
    var rc = document.getElementById('gateRecheck');
    if (rc) rc.addEventListener('click', check);
    var ack = document.getElementById('gateAck');
    if (ack) ack.addEventListener('click', function () {
      try { localStorage.setItem('itDiscAck', '1'); } catch (e) {}
      window.location.reload();
    });
    check();
  });
})();
