/* SkinwellAI landing — scroll engine. No dependencies.
   - hero: Welly frame sequence on a <canvas>, scrubbed by scroll (autoplays until the first scroll)
   - story: a pinned phone whose canvas scene is a pure function of scroll progress
   - reveals, parallax, word-by-word statement, count-ups, sticky mobile CTA
   Everything degrades to static content with no JS or with prefers-reduced-motion. */
(function () {
  'use strict';
  var SW = window.SW || {};
  var doc = document, root = doc.documentElement, win = window;
  root.classList.add('js');
  var reduce = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reduce) root.classList.add('rm');

  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var ss = function (a, b, v) { return clamp((v - a) / (b - a), 0, 1); };
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  var vh = function () { return win.innerHeight || root.clientHeight; };

  function trackP(el) {
    if (!el) return 0;
    var r = el.getBoundingClientRect(), h = r.height - vh();
    return h > 0 ? clamp(-r.top / h, 0, 1) : 0;
  }

  /* ---------- elements ---------- */
  var hdr = $('.hdr');
  var heroTrack = $('.hero-track'), heroBg = $('.hero-bg'), heroCopy = $('.hero-copy');
  var wellyWrap = $('.welly-wrap'), heroCanvas = $('#welly-canvas');
  var bubble = $('.bubble'), hint = $('.scrollhint');
  var props = $$('[data-depth]'), tags = $$('.tag[data-at]');
  var statement = $('.statement .big');
  var storyTrack = $('.story-track'), sceneCanvas = $('#scene');
  var stepEls = $$('.step'), mSteps = $$('.m-steps .ms'), peekImgs = $$('.peek img'), stepsList = $('.steps');
  var bar = $('.bar'), finalSec = $('.final');
  var pars = $$('[data-speed]');

  /* ---------- hero frame sequence ---------- */
  var FRAMES = 61, frames = [], loaded = 0, lastFrame = -1;
  function loadFrames() {
    var next = 0, active = 0, MAX = 5;
    function pump() {
      while (active < MAX && next < FRAMES) {
        (function (i) {
          var im = new Image();
          active++;
          im.onload = im.onerror = function () {
            active--;
            if (im.naturalWidth) { frames[i] = im; loaded++; lastFrame = -1; request(); }
            pump();
          };
          im.decoding = 'async';
          im.src = '/assets/welly/w' + (i < 10 ? '0' + i : i) + '.webp';
        })(next++);
      }
    }
    pump();
  }
  function fit(canvas) {
    var dpr = Math.min(win.devicePixelRatio || 1, 2);
    var w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; return true; }
    return false;
  }
  function drawHero(idx) {
    if (!heroCanvas) return;
    var resized = fit(heroCanvas);
    if (idx === lastFrame && !resized) return;
    var im = null, k;
    for (k = idx; k >= 0 && !im; k--) im = frames[k];
    for (k = idx; k < FRAMES && !im; k++) im = frames[k];
    if (!im) return;
    var c = heroCanvas.getContext('2d');
    c.clearRect(0, 0, heroCanvas.width, heroCanvas.height);
    c.drawImage(im, 0, 0, heroCanvas.width, heroCanvas.height);
    lastFrame = idx;
    if (wellyWrap && !wellyWrap.classList.contains('ready')) wellyWrap.classList.add('ready');
  }

  /* ---------- story scene (canvas, pure function of progress) ---------- */
  var W = 300, H = 620;
  var S = SW.scene || {};
  var imgs = {};
  ['tube', 'pump', 'dropper'].forEach(function (n) {
    var im = new Image(); im.onload = function () { sceneKey = -1; request(); }; im.src = '/assets/welly/' + n + '.webp'; imgs[n] = im;
  });
  var INK = '#232323', DIM = '#5C5753', CORAL = '#12786D', BAD = '#C65A47', WARN = '#B8862E', GOOD = '#2C8A63';
  var TONE = { 1: BAD, 3: WARN, 2: GOOD, 0: '#3b3139' };
  var words = [['Aqua', 0], ['Glycerin', 2], ['Alcohol Denat.', 1], ['Cetearyl Alcohol', 0], ['Parfum', 1], ['Limonene', 3], ['Phenoxyethanol', 0], ['Tocopherol', 2], ['Linalool', 3], ['Panthenol', 2], ['Sodium Hyaluronate', 2], ['Citric Acid', 0]];
  var layout = null;
  var SANS = '"Instrument Sans",-apple-system,"Segoe UI",sans-serif', SERIF = '"Instrument Sans",-apple-system,"Segoe UI",sans-serif';

  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function text(c, s, x, y, font, color, align) { c.font = font; c.fillStyle = color; c.textAlign = align || 'left'; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); }
  function fitFont(c, s, maxW, weight, size, family) {
    var f = size; c.font = weight + ' ' + f + 'px ' + family;
    while (c.measureText(s).width > maxW && f > 8) { f -= 0.5; c.font = weight + ' ' + f + 'px ' + family; }
    return f;
  }
  function chip(c, label, x, y, tone, align) {
    var f = fitFont(c, label, 120, 600, 11, SANS), w = c.measureText(label).width + 20;
    var left = align === 'right' ? x - w : x;
    c.fillStyle = tone + '22'; rr(c, left, y - 15, w, 22, 11); c.fill();
    text(c, label, left + w / 2, y, '600 ' + f + 'px ' + SANS, tone, 'center');
    return w;
  }
  function makeLayout(c) {
    var x0 = 54, maxX = 246, x = x0, y = 178, out = [];
    c.font = '500 12px ' + SANS;
    words.forEach(function (w, i) {
      var s = w[0] + (i < words.length - 1 ? ',' : '');
      var wd = c.measureText(s + ' ').width;
      if (x + wd > maxX && x > x0) { x = x0; y += 25; }
      out.push({ s: s, w: wd, x: x, y: y, tone: w[1] });
      x += wd;
    });
    return { items: out, bottom: y + 16 };
  }

  function drawCamera(c, a) {
    var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#16302c'); g.addColorStop(1, '#0a1715');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    var rg = c.createRadialGradient(150, 270, 20, 150, 270, 300); rg.addColorStop(0, 'rgba(46,196,170,.16)'); rg.addColorStop(1, 'rgba(46,196,170,0)');
    c.fillStyle = rg; c.fillRect(0, 0, W, H);
    // paper label
    var cx = 28, cy = 96, cw = 244, ch = layout.bottom - 96 + 26;
    c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 30; c.shadowOffsetY = 14;
    c.fillStyle = '#F4EFE6'; rr(c, cx, cy, cw, ch, 18); c.fill(); c.restore();
    text(c, S.ingredients || 'INGREDIENTS', cx + 26, cy + 38, '700 10px ' + SANS, '#9a8e86');
    c.fillStyle = 'rgba(60,35,25,.14)'; c.fillRect(cx + 26, cy + 48, 38, 1.5);
    var top = cy + 50, bot = cy + ch - 10, beamY = lerp(top, bot, a);
    var read = 0;
    layout.items.forEach(function (it) {
      var done = beamY > it.y - 4;
      var wv = c.measureText(it.s).width;
      if (done) {
        read++;
        var k = ss(it.y - 4, it.y + 22, beamY), col = TONE[it.tone];
        if (it.tone) { c.fillStyle = col + '24'; rr(c, it.x - 4, it.y - 14, wv + 2, 21, 7); c.fill(); }
        text(c, it.s, it.x, it.y, '600 12px ' + SANS, it.tone ? col : '#3b3139');
        if (it.tone) { c.fillStyle = col; c.globalAlpha = k; c.beginPath(); c.arc(it.x - 4 + wv + 2, it.y - 14, 3.2, 0, 7); c.fill(); c.globalAlpha = 1; }
      } else {
        text(c, it.s, it.x, it.y, '500 12px ' + SANS, '#a49a93');
      }
    });
    // beam
    if (a > 0 && a < 1) {
      var bg = c.createLinearGradient(0, beamY - 46, 0, beamY + 4);
      bg.addColorStop(0, 'rgba(46,196,170,0)'); bg.addColorStop(1, 'rgba(46,196,170,.42)');
      c.fillStyle = bg; c.fillRect(cx, beamY - 46, cw, 50);
      c.fillStyle = '#8FF0DC'; c.shadowColor = '#2EC4AA'; c.shadowBlur = 14; c.fillRect(cx + 6, beamY, cw - 12, 2); c.shadowBlur = 0;
    }
    // viewfinder corners
    c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = 3; c.lineCap = 'round';
    var o = 12, L = 24, bx = cx - o, by = cy - o, bw = cw + o * 2, bh = ch + o * 2;
    [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]].forEach(function (p) {
      c.beginPath(); c.moveTo(p[0], p[1] + p[3] * L); c.lineTo(p[0], p[1]); c.lineTo(p[0] + p[2] * L, p[1]); c.stroke();
    });
    // status pill
    var label = (S.reading || 'Reading label') + ' · ' + read + '/' + words.length;
    var f = fitFont(c, label, 190, 600, 12, SANS), pw = c.measureText(label).width + 34;
    c.fillStyle = 'rgba(255,255,255,.12)'; rr(c, 150 - pw / 2, 52, pw, 30, 15); c.fill();
    c.fillStyle = CORAL; c.beginPath(); c.arc(150 - pw / 2 + 15, 67, 3.5, 0, 7); c.fill();
    text(c, label, 150 - pw / 2 + 26, 71.5, '600 ' + f + 'px ' + SANS, '#fff');
  }

  function drawResult(c, b, t) {
    // t = time-ish progress inside the result phase for staggered rows
    var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FBF7F4'); g.addColorStop(1, '#F4ECE7');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    text(c, S.example || 'EXAMPLE PRODUCT', 24, 72, '600 10px ' + SANS, '#8c7f78');
    var score = Math.round(28 * easeOut(ss(0, .8, t)));
    var cx = 58, cy = 128, r = 34;
    c.lineWidth = 9; c.lineCap = 'round';
    c.strokeStyle = 'rgba(120,80,50,.13)'; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
    c.strokeStyle = BAD; c.beginPath(); c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (score / 100)); c.stroke();
    text(c, String(score), cx, cy + 9, '600 26px ' + SERIF, INK, 'center');
    var nm = S.product || 'Rose Lotion';
    var f = fitFont(c, nm, 150, 600, 21, SERIF);
    text(c, nm, 108, 118, '600 ' + f + 'px ' + SERIF, INK);
    chip(c, S.verdict || 'Not for you', 108, 146, BAD);
    text(c, S.formula || 'Formula score', 108, 168, '500 11px ' + SANS, DIM);
    var rows = S.rows || [['Parfum', 'Avoid', 1], ['Alcohol Denat.', 'Drying', 1], ['Limonene', 'Allergen', 3], ['Glycerin', 'Helpful', 2]];
    rows.forEach(function (row, i) {
      var k = easeOut(ss(.18 + i * .12, .4 + i * .12, t)), y = 214 + i * 56;
      c.save(); c.globalAlpha = k; c.translate(0, (1 - k) * 18);
      c.fillStyle = '#FFFDF9'; rr(c, 20, y, 260, 46, 14); c.fill();
      c.strokeStyle = 'rgba(60,35,25,.1)'; c.lineWidth = 1; rr(c, 20.5, y + .5, 259, 45, 14); c.stroke();
      var tone = TONE[row[2]];
      c.fillStyle = tone; c.beginPath(); c.arc(38, y + 23, 4, 0, 7); c.fill();
      text(c, row[0], 52, y + 27.5, '600 13.5px ' + SANS, INK);
      chip(c, row[1], 266, y + 28, tone, 'right');
      c.restore();
    });
    var k2 = ss(.7, 1, t);
    c.globalAlpha = k2;
    text(c, S.better || 'Better options from a verified catalog', 24, 470, '600 12px ' + SANS, INK);
    for (var j = 0; j < 3; j++) {
      c.fillStyle = '#FFFDF9'; rr(c, 20 + j * 88, 484, 80, 70, 14); c.fill();
      c.strokeStyle = 'rgba(60,35,25,.1)'; rr(c, 20.5 + j * 88, 484.5, 79, 69, 14); c.stroke();
      var im = imgs[['tube', 'pump', 'dropper'][j]];
      if (im && im.naturalWidth) { var ih = 52, iw = ih * im.naturalWidth / im.naturalHeight; c.drawImage(im, 20 + j * 88 + 40 - iw / 2, 493, iw, ih); }
    }
    c.globalAlpha = 1;
    text(c, S.disclaimer || 'Illustrative example, fictional product.', 150, 590, '500 9.5px ' + SANS, '#8c7f78', 'center');
  }

  function drawShelf(c, t) {
    var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FBF7F4'); g.addColorStop(1, '#F4ECE7');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    text(c, S.shelf || 'Your shelf', 24, 84, '600 28px ' + SERIF, INK);
    text(c, S.shelfSub || '3 products', 24, 104, '500 12px ' + SANS, DIM);
    var names = ['tube', 'pump', 'dropper'];
    names.forEach(function (n, i) {
      var k = easeOut(ss(i * .1, .3 + i * .1, t)), x = 20 + i * 88, y = 124;
      c.save(); c.globalAlpha = k; c.translate(0, (1 - k) * 22);
      c.fillStyle = '#FFFDF9'; rr(c, x, y, 80, 112, 16); c.fill();
      c.strokeStyle = 'rgba(60,35,25,.1)'; rr(c, x + .5, y + .5, 79, 111, 16); c.stroke();
      var im = imgs[n]; if (im && im.naturalWidth) { var ih = 86, iw = ih * im.naturalWidth / im.naturalHeight; c.drawImage(im, x + 40 - iw / 2, y + 12, iw, ih); }
      c.restore();
    });
    // clash alert
    var ka = easeOut(ss(.38, .58, t));
    c.save(); c.globalAlpha = ka; c.translate(0, (1 - ka) * 14);
    c.fillStyle = WARN + '1f'; rr(c, 20, 254, 260, 46, 14); c.fill();
    c.strokeStyle = WARN + '55'; rr(c, 20.5, 254.5, 259, 45, 14); c.stroke();
    c.fillStyle = WARN; c.beginPath(); c.moveTo(40, 268); c.lineTo(50, 287); c.lineTo(30, 287); c.closePath(); c.fill();
    text(c, '!', 40, 284.5, '700 11px ' + SANS, '#fff', 'center');
    var msg = S.clash || 'Retinol + acid: alternate evenings';
    var f = fitFont(c, msg, 196, 600, 12, SANS); text(c, msg, 60, 281, '600 ' + f + 'px ' + SANS, '#6b4d12');
    c.restore();
    // routine rows
    var rows = [[S.morning || 'Morning', S.am || 'Cleanser · Serum · SPF', 0], [S.evening || 'Evening', S.pm || 'Cleanser · Retinol · Cream', 1]];
    rows.forEach(function (row, i) {
      var k = easeOut(ss(.55 + i * .12, .8 + i * .12, t)), y = 330 + i * 96;
      c.save(); c.globalAlpha = k; c.translate(0, (1 - k) * 16);
      c.fillStyle = '#FFFDF9'; rr(c, 20, y, 260, 84, 18); c.fill();
      c.strokeStyle = 'rgba(60,35,25,.1)'; rr(c, 20.5, y + .5, 259, 83, 18); c.stroke();
      // icon
      c.fillStyle = i ? '#2A1E30' : '#FBE3C6'; c.beginPath(); c.arc(50, y + 28, 16, 0, 7); c.fill();
      if (!i) { c.fillStyle = '#E3A04E'; c.beginPath(); c.arc(50, y + 28, 6, 0, 7); c.fill(); c.strokeStyle = '#E3A04E'; c.lineWidth = 1.6; for (var a = 0; a < 8; a++) { var an = a * Math.PI / 4; c.beginPath(); c.moveTo(50 + Math.cos(an) * 9, y + 28 + Math.sin(an) * 9); c.lineTo(50 + Math.cos(an) * 12, y + 28 + Math.sin(an) * 12); c.stroke(); } }
      else { c.fillStyle = '#E9DDF7'; c.beginPath(); c.arc(50, y + 28, 7, 0, 7); c.fill(); c.fillStyle = '#2A1E30'; c.beginPath(); c.arc(53.5, y + 25.5, 6.2, 0, 7); c.fill(); }
      text(c, row[0], 76, y + 32, '600 15px ' + SERIF, INK);
      var parts = String(row[1]).split(' · '), px = 28;
      parts.forEach(function (p) { var f = '600 11px ' + SANS; c.font = f; var w = c.measureText(p).width + 18; c.fillStyle = 'rgba(190,116,73,.12)'; rr(c, px, y + 50, w, 22, 11); c.fill(); text(c, p, px + w / 2, y + 65, f, '#8a4f2c', 'center'); px += w + 6; });
      c.restore();
    });
  }

  var sceneKey = -1;
  function drawScene(p) {
    if (!sceneCanvas) return;
    var resized = fit(sceneCanvas);
    var key = Math.round(p * 600);
    if (key === sceneKey && !resized) return;
    sceneKey = key;
    var c = sceneCanvas.getContext('2d');
    c.setTransform(sceneCanvas.width / W, 0, 0, sceneCanvas.height / H, 0, 0);
    if (!layout) layout = makeLayout(c);
    c.clearRect(0, 0, W, H);
    var a = ss(.02, .3, p);
    var camA = 1 - ss(.31, .4, p);
    var resA = ss(.31, .4, p) * (1 - ss(.63, .7, p));
    var shA = ss(.63, .7, p);
    if (camA > 0.001) { c.save(); c.globalAlpha = camA; var sc = 1 + ss(.31, .4, p) * .05; c.translate(W / 2, H / 2); c.scale(sc, sc); c.translate(-W / 2, -H / 2); drawCamera(c, a); c.restore(); }
    if (resA > 0.001) { c.save(); c.globalAlpha = resA; c.translate(0, (1 - ss(.31, .42, p)) * 26 - ss(.63, .7, p) * 20); drawResult(c, resA, ss(.34, .62, p)); c.restore(); }
    if (shA > 0.001) { c.save(); c.globalAlpha = shA; c.translate(0, (1 - shA) * 26); drawShelf(c, ss(.66, .96, p)); c.restore(); }
  }

  /* ---------- statement words ---------- */
  var wordEls = [];
  if (statement && !reduce) {
    var raw = statement.textContent.trim().split(/\s+/);
    statement.setAttribute('aria-label', raw.join(' '));
    statement.textContent = '';
    raw.forEach(function (w, i) {
      var s = doc.createElement('span'); s.className = 'w'; s.textContent = w; s.setAttribute('aria-hidden', 'true');
      statement.appendChild(s); if (i < raw.length - 1) statement.appendChild(doc.createTextNode(' '));
      wordEls.push(s);
    });
  }

  /* ---------- per-frame update ---------- */
  var dirty = true, raf = 0, mx = 0, my = 0, userScrolled = false, lastBubble = -1, shown = { bar: null };
  function request() { if (!raf) raf = win.requestAnimationFrame(frame); }
  function frame(ts) {
    raf = 0;
    var y = win.pageYOffset || root.scrollTop;
    if (hdr) hdr.classList.toggle('scrolled', y > 24);

    // hero
    var hp = reduce ? 0 : trackP(heroTrack);
    var auto = !reduce && hp < 0.012 && y < 8;
    var fi = auto ? Math.floor((ts / 1000) * 12) % FRAMES : Math.round(hp * (FRAMES - 1));
    drawHero(fi);
    if (heroCopy && !reduce) {
      var out = ss(.62, .96, hp);
      heroCopy.style.opacity = String(1 - out);
      heroCopy.style.transform = 'translate3d(0,' + (-out * 70).toFixed(1) + 'px,0)';
    }
    if (wellyWrap && !reduce) {
      var out2 = ss(.7, 1, hp);
      wellyWrap.style.transform = 'translate3d(0,' + (-hp * 20 - out2 * 40).toFixed(1) + 'px,0) scale(' + (1 + hp * .06 - out2 * .08).toFixed(3) + ')';
    }
    props.forEach(function (el) {
      var d = parseFloat(el.getAttribute('data-depth')) || 0, r = parseFloat(el.getAttribute('data-rot')) || 0;
      var inFinal = el.closest('.final-art');
      var q = inFinal ? 0 : hp;
      el.style.transform = 'translate3d(' + (mx * d * .2).toFixed(1) + 'px,' + (-q * d * 1.4 + my * d * .2).toFixed(1) + 'px,0) rotate(' + (q * r).toFixed(1) + 'deg)';
    });
    tags.forEach(function (el) {
      var at = parseFloat(el.getAttribute('data-at')) || 0;
      el.style.setProperty('--t', reduce ? 1 : ss(at, at + .1, hp).toFixed(3));
    });
    if (bubble) {
      var bi = hp > .5 ? 1 : 0;
      if (bi !== lastBubble && SW.bubble) {
        lastBubble = bi; bubble.classList.add('swap');
        setTimeout(function () { bubble.textContent = SW.bubble[bi]; bubble.classList.remove('swap'); }, 160);
      }
    }
    if (hint) hint.style.opacity = String(1 - ss(0, .08, hp));
    if (heroBg) { heroBg.style.setProperty('--mx', mx.toFixed(3)); heroBg.style.setProperty('--my', my.toFixed(3)); }

    // statement
    if (wordEls.length) {
      var r = statement.getBoundingClientRect(), v = vh();
      var q2 = clamp((v * .82 - r.top) / (r.height + v * .3), 0, 1), n = wordEls.length;
      wordEls.forEach(function (w, i) { w.style.setProperty('--on', ss(i / n * .85, i / n * .85 + .16, q2).toFixed(3)); });
    }

    // story
    var sp = reduce ? .5 : trackP(storyTrack);
    drawScene(sp);
    var idx = sp < .33 ? 0 : sp < .66 ? 1 : 2;
    stepEls.forEach(function (el, i) { el.classList.toggle('on', reduce ? true : i === idx); });
    mSteps.forEach(function (el, i) { el.classList.toggle('on', i === idx); });
    peekImgs.forEach(function (el, i) { el.classList.toggle('on', i === idx); });
    if (stepsList) stepsList.style.setProperty('--sp', (sp).toFixed(3));

    // generic parallax
    if (!reduce) pars.forEach(function (el) {
      var b = el.getBoundingClientRect(), mid = b.top + b.height / 2 - vh() / 2;
      el.style.transform = 'translate3d(0,' + (mid * (parseFloat(el.getAttribute('data-speed')) || 0)).toFixed(1) + 'px,0)';
    });

    // sticky CTA (mobile)
    if (bar) {
      var show = y > vh() * 1.1;
      if (finalSec) { var fr = finalSec.getBoundingClientRect(); if (fr.top < vh() * .7) show = false; }
      if (show !== shown.bar) { shown.bar = show; bar.classList.toggle('show', show); }
    }

    if (auto) request();
  }

  /* ---------- reveals + count-ups ---------- */
  function setupObservers() {
    var els = $$('.rv, .rv-scale');
    if (!('IntersectionObserver' in win)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    els.forEach(function (e) { io.observe(e); });
    var ring = $('.ringbox');
    if (ring) {
      var io2 = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return; io2.disconnect();
        var num = $('b', ring), t0 = performance.now(), to = parseInt(num.getAttribute('data-to') || '82', 10);
        (function tick(now) { var k = easeOut(clamp((now - t0) / 1500, 0, 1)); ring.style.setProperty('--v', (k * to / 82).toFixed(3)); num.textContent = Math.round(k * to); if (k < 1) requestAnimationFrame(tick); })(t0);
      }, { threshold: .5 });
      io2.observe(ring);
    }
  }

  /* ---------- language hint (no auto-redirect: crawlers and ads stay on their URL) ---------- */
  function langHint() {
    var toast = $('.toast'); if (!toast) return;
    var saved; try { saved = localStorage.getItem('sw_lang'); } catch (e) {}
    var want = (navigator.language || 'en').toLowerCase().indexOf('tr') === 0 ? 'tr' : 'en';
    var have = root.lang === 'tr' ? 'tr' : 'en';
    if (!saved && want !== have && want === 'tr') toast.classList.add('show');
    $$('[data-setlang]').forEach(function (a) { a.addEventListener('click', function () { try { localStorage.setItem('sw_lang', a.getAttribute('data-setlang')); } catch (e) {} }); });
    var x = $('.toast button'); if (x) x.addEventListener('click', function () { toast.classList.remove('show'); try { localStorage.setItem('sw_lang', have); } catch (e) {} });
  }

  /* ---------- boot ---------- */
  win.addEventListener('scroll', function () { userScrolled = true; request(); }, { passive: true });
  win.addEventListener('resize', function () { lastFrame = -1; sceneKey = -1; request(); });
  if (!reduce && win.matchMedia && win.matchMedia('(pointer:fine)').matches) {
    win.addEventListener('pointermove', function (e) {
      mx = (e.clientX / win.innerWidth - .5) * 2; my = (e.clientY / win.innerHeight - .5) * 2; request();
    }, { passive: true });
  }
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { layout = null; sceneKey = -1; request(); });
  var yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();
  setupObservers(); langHint(); loadFrames(); request();
})();
