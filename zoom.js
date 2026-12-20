// Приближение: два пальца, двойное касание, колёсико с Ctrl (или кнопки − + на компьютере).
// HrZoom(где, {el: что увеличивать, get: сейчас, set: поставить, min, max, tap: масштаб по двойному касанию,
// wheel: колёсико и без Ctrl, flow: после изменения текст перетекает — точку под пальцами не удержать}).
(function () {
  'use strict';
  window.HrZoom = function (box, o) {
    var min = o.min || 1, max = o.max || 6, st = null, off = [], pill = null, tapAt = 0, tapX = 0, tapY = 0, moved = false, ended = 0;
    function on(t, f, p) { box.addEventListener(t, f, p ? { passive: false } : undefined); off.push([t, f]); }
    function clamp(k) { return Math.max(min, Math.min(max, k)); }
    function what() { return typeof o.el === 'function' ? o.el() : o.el; }
    function mark() { var k = o.get(); box.classList[k > 1.02 && !o.flow ? 'add' : 'remove']('hr-zoomed'); if (pill) pill.children[1].textContent = Math.round(k * 100) + '%'; }
    function apply(k, x, y) {
      k = clamp(k); if (k > 0.96 && k < 1.04) k = 1;
      var e = what(), a = e.getBoundingClientRect(), fx = (x - a.left) / (a.width || 1), fy = (y - a.top) / (a.height || 1);
      if (k === o.get()) return;
      o.set(k, x, y);
      if (!o.own) {
        var b = e.getBoundingClientRect();
        box.scrollLeft += b.left + fx * b.width - x; box.scrollTop += b.top + fy * b.height - y;
      }
      mark();
    }
    function pair(ev) {
      var a = ev.touches[0], b = ev.touches[1];
      return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
    }
    on('touchstart', function (ev) {
      moved = false;
      if (ev.touches.length !== 2) return;
      ev.preventDefault();
      var p = pair(ev), e = what(), r = e.getBoundingClientRect();
      st = { p: p, q: p, k0: o.get(), k: o.get(), e: e };
      e.style.transformOrigin = (p.x - r.left) + 'px ' + (p.y - r.top) + 'px';
    }, true);
    on('touchmove', function (ev) {
      moved = true;
      if (!st || ev.touches.length < 2) return;
      ev.preventDefault();
      var q = pair(ev); st.q = q;
      st.k = clamp(st.k0 * q.d / st.p.d);
      st.e.style.transform = 'translate(' + (q.x - st.p.x) + 'px,' + (q.y - st.p.y) + 'px) scale(' + st.k / st.k0 + ')';
    }, true);
    function end(ev) {
      if (st) {
        if (ev.touches.length > 1) return;
        var s = st; st = null; ended = Date.now();
        s.e.style.transform = ''; s.e.style.transformOrigin = '';
        apply(s.k, s.p.x, s.p.y);
        if (!o.own && !o.flow) { box.scrollLeft -= s.q.x - s.p.x; box.scrollTop -= s.q.y - s.p.y; }
        tapAt = 0; return;
      }
      if (!o.tap || moved || ev.touches.length || ev.changedTouches.length !== 1 || Date.now() - ended < 400) return;
      var t = ev.changedTouches[0], now = Date.now();
      if (now - tapAt < 320 && Math.abs(t.clientX - tapX) < 30 && Math.abs(t.clientY - tapY) < 30) { tapAt = 0; ev.preventDefault(); apply(o.get() > 1.02 ? 1 : o.tap, t.clientX, t.clientY); return; }
      tapAt = now; tapX = t.clientX; tapY = t.clientY;
    }
    on('touchend', end, true); on('touchcancel', end);
    on('wheel', function (ev) {
      if (!ev.ctrlKey && !o.wheel) return;
      ev.preventDefault();
      apply(o.get() * Math.exp(-Math.max(-60, Math.min(60, ev.deltaY * (ev.deltaMode ? 30 : 1))) * 0.004), ev.clientX, ev.clientY);
    }, true);
    if (o.pill && window.matchMedia && matchMedia('(pointer: fine)').matches) {
      pill = document.createElement('div'); pill.className = 'hr-zoom noic';
      pill.innerHTML = '<button type="button" title="Отдалить (Ctrl и колёсико)">−</button><button type="button" title="Обычный размер">100%</button><button type="button" title="Приблизить (Ctrl и колёсико)">+</button>';
      var by = function (f) { return function (ev) { ev.stopPropagation(); var r = box.getBoundingClientRect(); apply(f(o.get()), r.left + (o.own ? 1 : r.width / 2), r.top + (o.own ? 1 : r.height / 2)); }; };
      pill.children[0].onclick = by(function (k) { return k / 1.25; }); pill.children[1].onclick = by(function () { return 1; }); pill.children[2].onclick = by(function (k) { return k * 1.25; });
      pill.onmousedown = function (ev) { ev.preventDefault(); };
      o.pill.appendChild(pill);
    }
    mark();
    return { mark: mark, close: function () { off.forEach(function (x) { box.removeEventListener(x[0], x[1]); }); if (pill && pill.parentNode) pill.parentNode.removeChild(pill); } };
  };
})();
