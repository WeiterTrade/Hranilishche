// Поиск лиц на снимке. Работает прямо в окне программы: снимок никуда не отправляется.
// HrFaces.scan(адрес или Blob) → {faces: [{d: отпечаток, q: качество, c: портрет}]}. Библиотека — face-api (MIT).
(function () {
  'use strict';
  var ready = null, F, SIDE = 1600, MIN = 40;

  function load() {
    if (!ready) {
      ready = new Promise(function (ok, no) {
        var s = document.createElement('script'); s.src = 'faces/face-api.js';
        s.onload = ok; s.onerror = function () { no(new Error('не загрузился поиск лиц')); };
        document.body.appendChild(s);
      }).then(function () {
        F = window.faceapi;
        return F.tf.setBackend('webgl').catch(function () { }).then(function () { return F.tf.ready(); });
      }).then(function () {
        if (F.tf.getBackend() !== 'webgl') throw new Error('этому устройству не хватает возможностей видеокарты');
        return Promise.all([F.nets.tinyFaceDetector.loadFromUri('faces'), F.nets.faceLandmark68Net.loadFromUri('faces'), F.nets.faceRecognitionNet.loadFromUri('faces')]);
      });
      ready.catch(function () { ready = null; });
    }
    return ready;
  }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function over(a, b) { // насколько рамки накрывают друг друга
    var w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w <= 0 || h <= 0 ? 0 : w * h / Math.min(a.area, b.area);
  }
  function mid(p) { var x = 0, y = 0; p.forEach(function (q) { x += q.x; y += q.y; }); return { x: x / p.length, y: y / p.length }; }
  // 1 — смотрит прямо, ближе к 0 — в профиль
  function front(l) {
    var a = mid(l.getLeftEye()), b = mid(l.getRightEye()), n = l.getNose()[3], d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    var t = ((n.x - a.x) * (b.x - a.x) + (n.y - a.y) * (b.y - a.y)) / (d * d);
    return Math.max(0, 1 - Math.abs(t - 0.5) * 2);
  }
  function pack(desc) {
    var s = '';
    for (var i = 0; i < desc.length; i++) s += String.fromCharCode(Math.max(-127, Math.min(127, Math.round(desc[i] * 256))) & 255);
    return btoa(s);
  }
  function portrait(src, b, k) { // квадрат вокруг лица, из полного снимка
    var side = Math.max(b.width, b.height) * 1.5 * k, x = (b.x + b.width / 2) * k - side / 2, y = (b.y + b.height * 0.46) * k - side / 2, c = canvas(96, 96), g = c.getContext('2d');
    side = Math.min(side, src.width, src.height);
    x = Math.max(0, Math.min(x, src.width - side)); y = Math.max(0, Math.min(y, src.height - side));
    g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, side, side, 0, 0, 96, 96);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  }

  async function scan(url) {
    await load();
    var blob = url;
    if (typeof url === 'string') {
      var r = await fetch(url);
      if (!r.ok) throw new Error('снимок не скачался');
      blob = await r.blob();
    }
    var img;
    try { img = await createImageBitmap(blob); } catch (e) { return { faces: [] }; } // не картинка
    try {
      var k = Math.max(1, Math.max(img.width, img.height) / SIDE), c = canvas(img.width / k, img.height / k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var all = [], sizes = [608, 1024];
      for (var i = 0; i < 2; i++) all = all.concat(await F.detectAllFaces(c, new F.TinyFaceDetectorOptions({ inputSize: sizes[i], scoreThreshold: 0.5 })));
      all.sort(function (a, b) { return b.score - a.score; });
      var det = [];
      all.forEach(function (d) { if (Math.min(d.box.width, d.box.height) >= MIN && !det.some(function (x) { return over(x.box, d.box) > 0.45; })) det.push(d); });
      var out = [], crops = det.length ? await F.extractFaces(c, det) : [];
      for (i = 0; i < det.length && i < 150; i++) {
        var l = await F.nets.faceLandmark68Net.detectLandmarks(crops[i]), x = F.extendWithFaceLandmarks({ detection: det[i] }, l), f = front(x.landmarks);
        if (f < 0.25) continue; // почти затылок или профиль: по такому человека не узнать
        var one = await F.extractFaces(c, [x.alignedRect]), b = det[i].box;
        out.push({ d: pack(await F.nets.faceRecognitionNet.computeFaceDescriptor(one[0])), q: +(Math.min(200, Math.min(b.width, b.height)) * det[i].score * f).toFixed(1), c: portrait(img, b, k) });
      }
      return { faces: out };
    } finally { img.close(); }
  }
  window.HrFaces = { scan: scan, load: load };
})();
