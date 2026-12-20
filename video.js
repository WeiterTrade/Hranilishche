// Видеоплеер программы и странички для ссылок: все кнопки внизу — пауза, перемотка, скорость, звук,
// «вписать / заполнить / растянуть» (как в VLC) и «на весь экран».
// HrVideo(video) — вызвать, когда видео уже на странице.
(function () {
  'use strict';
  var MODES = [['contain', 'Вписать в экран'], ['cover', 'Заполнить экран'], ['fill', 'Растянуть на весь экран']], SPEEDS = [1, 1.25, 1.5, 2, 0.5, 0.75];
  var ICON = {
    play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
    fit: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M9.5 9 6.5 12l3 3M14.5 9l3 3-3 3"/>',
    full: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    small: '<path d="M8 3v3a2 2 0 0 1-2 2H3M16 3v3a2 2 0 0 0 2 2h3M8 21v-3a2 2 0 0 0-2-2H3M16 21v-3a2 2 0 0 1 2-2h3"/>',
    sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'
  };
  var TOUCH = 'ontouchstart' in window;
  function get() { try { return +localStorage.getItem('hrFit') % 3 || 0; } catch (e) { return 0; } }
  function css(el, o) { for (var k in o) el.style[k] = o[k]; return el; }
  function el(tag, o, parent) { var d = css(document.createElement(tag), o); if (parent) parent.appendChild(d); return d; }
  function svg(n, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 24) + '" height="' + (s || 24) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none">' + ICON[n] + '</svg>'; }
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function time(s) {
    s = Math.max(0, Math.floor(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }

  window.HrVideo = function (v) {
    v.controls = false; v.removeAttribute('controls');
    if (!v.poster) v.poster = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; // иначе Android рисует серую заставку
    var box = el('div', { position: 'relative', width: '100%', height: '100%', background: '#000', overflow: 'hidden', color: '#fff', userSelect: 'none', webkitUserSelect: 'none', webkitTapHighlightColor: 'transparent', fontFamily: 'inherit' });
    box.className = 'hrvideo';
    v.parentNode.insertBefore(box, v); box.appendChild(v);
    var canFull = !!(box.requestFullscreen || box.webkitRequestFullscreen || v.webkitEnterFullscreen);
    var mode = get(), shown = true, timer, nt, drag = false, touched = 0, tapT = 0, tapTimer, dead = false;

    var wait = el('div', { position: 'absolute', left: '50%', top: '50%', width: '54px', height: '54px', margin: '-27px 0 0 -27px', borderRadius: '50%', border: '4px solid rgba(255,255,255,.25)', borderTopColor: '#fff', boxSizing: 'border-box', pointerEvents: 'none', display: 'none' }, box);
    if (wait.animate) wait.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 900, iterations: Infinity });
    var note = el('div', { position: 'absolute', top: '16%', left: '50%', transform: 'translateX(-50%)', zIndex: 3, padding: '9px 16px', borderRadius: '12px', background: 'rgba(0,0,0,.72)', fontSize: '16px', whiteSpace: 'nowrap', pointerEvents: 'none', opacity: 0, transition: 'opacity .25s' }, box);
    var mid = button('play', 'Смотреть', box, toggle);
    css(mid, { position: 'absolute', left: '50%', top: '50%', width: '72px', height: '72px', margin: '-36px 0 0 -36px', borderRadius: '50%', background: 'rgba(0,0,0,.55)', transition: 'opacity .25s' });
    var bar = el('div', { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 2, boxSizing: 'border-box', padding: '34px 10px 6px', background: 'linear-gradient(transparent, rgba(0,0,0,.78))', transition: 'opacity .25s' }, box);
    css(bar, { paddingLeft: 'max(10px, env(safe-area-inset-left))', paddingRight: 'max(10px, env(safe-area-inset-right))' });
    var pos = el('input', { display: 'block', width: '100%', height: '26px', margin: 0, cursor: 'pointer', accentColor: '#4d8dff' }, bar);
    pos.type = 'range'; pos.min = 0; pos.max = 1000; pos.step = 'any'; pos.value = 0; pos.setAttribute('aria-label', 'Перемотка');
    var row = el('div', { display: 'flex', alignItems: 'center' }, bar);
    var bPlay = button('play', 'Смотреть', row, toggle);
    var clock = el('span', { fontSize: '14px', padding: '0 6px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }, row);
    el('span', { flex: 1 }, row);
    var bSpeed = button('', 'Скорость', row, function () {
      var i = (SPEEDS.indexOf(v.playbackRate) + 1) % SPEEDS.length; v.playbackRate = SPEEDS[i]; speed(); say('Скорость ' + String(SPEEDS[i]).replace('.', ','));
    });
    css(bSpeed, { fontSize: '14px', fontWeight: 700 });
    var bMute = button('sound', 'Звук', row, function () { v.muted = !v.muted; if (!v.muted && !v.volume) v.volume = 1; });
    var vol = null;
    if (!TOUCH) { // на телефоне громкость — кнопками телефона
      vol = el('input', { width: '80px', height: '24px', margin: '0 6px 0 0', cursor: 'pointer', accentColor: '#fff' }, row);
      vol.type = 'range'; vol.min = 0; vol.max = 1; vol.step = 0.02; vol.setAttribute('aria-label', 'Громкость');
      vol.oninput = function () { v.volume = +vol.value; v.muted = !v.volume; wake(); };
    }
    button('fit', 'Вписать, заполнить или растянуть', row, function () {
      mode = (mode + 1) % 3; apply();
      try { localStorage.setItem('hrFit', mode); } catch (e) { }
      say(MODES[mode][1]);
    });
    var bFull = canFull ? button('full', 'На весь экран', row, full) : null;

    function button(icon, title, parent, fn) {
      var b = el('button', { width: '42px', height: '42px', flex: 'none', padding: 0, border: 0, borderRadius: '10px', background: 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', font: 'inherit' }, parent);
      b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); if (icon) b.innerHTML = svg(icon);
      b.onclick = function (e) { e.stopPropagation(); fn(); wake(); };
      return b;
    }
    function say(t) { note.textContent = t; note.style.opacity = 1; clearTimeout(nt); nt = setTimeout(function () { note.style.opacity = 0; }, 1400); }
    function apply() { v.style.objectFit = MODES[mode][0]; }
    function speed() { bSpeed.textContent = String(v.playbackRate).replace('.', ',') + '×'; }
    function toggle() { if (v.paused) { var p = v.play(); if (p && p['catch']) p['catch'](function () { }); } else v.pause(); }
    function seek(d) { if (isFinite(v.duration)) { v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + d)); say((d > 0 ? '+' : '−') + Math.abs(d) + ' секунд'); } }
    function full() {
      if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      var f = box.requestFullscreen || box.webkitRequestFullscreen;
      if (!f) { v.webkitEnterFullscreen(); return; } // iPhone: только свой плеер
      var p = f.call(box); if (p && p['catch']) p['catch'](function () { });
    }
    function paint() {
      var on = shown || v.paused;
      css(bar, { opacity: on ? 1 : 0, pointerEvents: on ? '' : 'none' });
      var m = on && (TOUCH || v.paused) && wait.style.display === 'none';
      css(mid, { opacity: m ? 1 : 0, pointerEvents: m ? '' : 'none' });
      box.style.cursor = on ? '' : 'none';
      document.body.classList[on ? 'remove' : 'add']('vidle'); // стрелки «другой файл» прячутся вместе с кнопками
    }
    function wake() { shown = true; paint(); clearTimeout(timer); timer = setTimeout(function () { if (drag) { wake(); return; } shown = false; paint(); }, 3200); }
    function state() {
      var i = v.paused ? 'play' : 'pause', t = v.paused ? 'Смотреть' : 'Пауза';
      bPlay.innerHTML = svg(i); mid.innerHTML = svg(i, 34); bPlay.title = mid.title = t; bPlay.setAttribute('aria-label', t); mid.setAttribute('aria-label', t); paint();
    }
    function tick() {
      var d = isFinite(v.duration) ? v.duration : 0;
      if (!drag) pos.value = d ? v.currentTime / d * 1000 : 0;
      clock.textContent = time(drag ? pos.value / 1000 * d : v.currentTime) + (d ? ' / ' + time(d) : '');
    }
    function sound() { bMute.innerHTML = svg(v.muted || !v.volume ? 'mute' : 'sound'); if (vol) vol.value = v.muted ? 0 : v.volume; }
    function busy(on) { return function () { wait.style.display = on && !v.paused ? '' : 'none'; paint(); }; }

    pos.oninput = function () { drag = true; tick(); wake(); };
    pos.onchange = function () { drag = false; if (isFinite(v.duration)) v.currentTime = pos.value / 1000 * v.duration; tick(); };
    var on = function (l, f) { l = l.split(' '); for (var i = 0; i < l.length; i++) v.addEventListener(l[i], f); };
    on('play pause ended', function () { state(); wake(); }); on('timeupdate durationchange seeked loadedmetadata', tick); on('volumechange', sound); on('ratechange', speed);
    on('waiting seeking', busy(true)); on('playing canplay seeked pause', busy(false));

    // Палец: касание показывает и прячет кнопки, двойное слева и справа — на 10 секунд назад и вперёд.
    // Мышь: щелчок — пауза, двойной — на весь экран.
    box.addEventListener('touchstart', function () { touched = Date.now(); }, { passive: true });
    box.addEventListener('mousemove', function () { if (Date.now() - touched > 800) wake(); });
    box.addEventListener('click', function (e) {
      if (bar.contains(e.target) || mid.contains(e.target)) { if (bar.contains(e.target)) wake(); return; }
      var now = Date.now(), twice = now - tapT < 320, finger = now - touched < 800;
      tapT = twice ? 0 : now; clearTimeout(tapTimer);
      if (twice) {
        if (!finger) { if (canFull) full(); return; }
        var r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
        if (x < 0.4) seek(-10); else if (x > 0.6) seek(10); else toggle();
        return;
      }
      tapTimer = setTimeout(function () {
        if (!finger) { toggle(); wake(); return; }
        if (shown && !v.paused) { clearTimeout(timer); shown = false; paint(); } else wake();
      }, finger ? 260 : 220);
    });
    // ползунки — не смахивание к следующему файлу
    var stop = function (e) { touched = Date.now(); e.stopPropagation(); };
    bar.addEventListener('touchstart', stop, { passive: true }); bar.addEventListener('touchmove', stop, { passive: true }); bar.addEventListener('touchend', stop, { passive: true });
    function gone() {
      if (dead || document.body.contains(box)) return dead;
      dead = true; document.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', ch); document.removeEventListener('webkitfullscreenchange', ch);
      return true;
    }
    function ch() { if (gone()) return; if (bFull) bFull.innerHTML = svg(fsEl() === box ? 'small' : 'full'); wake(); }
    function key(e) {
      if (gone() || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return;
      if (e.key === ' ') { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); toggle(); wake(); } else if (canFull && /^[fа]$/i.test(e.key)) full();
      else if (fsEl() === box && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target.type !== 'range') { e.preventDefault(); e.stopPropagation(); seek(e.key === 'ArrowLeft' ? -10 : 10); wake(); }
    }
    document.addEventListener('keydown', key, true);
    document.addEventListener('fullscreenchange', ch); document.addEventListener('webkitfullscreenchange', ch);
    apply(); state(); speed(); sound(); tick(); wake();
    return box;
  };
})();
