// Отдаёт плееру и «Скачать» файлы, которые страничка на ходу берёт из Telegram.
// Адрес: …/f/<номер вкладки>/<номер файла>/<имя>. Ничего не хранит.
'use strict';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('message', function (e) {
  if (e.data === 'who') e.ports[0].postMessage(e.source && e.source.id);
  // «ping» — чтобы браузер не усыпил нас посреди долгой загрузки
});

function ask(client, msg) {
  return new Promise(function (ok, no) {
    var c = new MessageChannel();
    c.port1.onmessage = function (e) { c.port1.close(); if (e.data && e.data.error) no(new Error(e.data.error)); else ok(e.data); };
    client.postMessage(msg, [c.port2]);
  });
}

self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), base = new URL('f/', self.registration.scope);
  if (u.origin !== base.origin || u.pathname.indexOf(base.pathname) !== 0) return;
  var p = u.pathname.slice(base.pathname.length).split('/');
  e.respondWith(serve(e.request, p[0], p[1], u.searchParams.has('dl')).catch(function (er) { return new Response(String(er && er.message || er), { status: 502 }); }));
});

async function serve(req, tab, id, dl) {
  var client = await self.clients.get(tab);
  if (!client) return new Response('Страничка закрыта', { status: 410 });
  var h = await ask(client, { op: 'head', id: id });
  var head = {
    'Content-Type': h.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': (dl ? 'attachment' : 'inline') + "; filename*=UTF-8''" + encodeURIComponent(h.name).replace(/['()]/g, escape)
  };
  if (h.type !== 'application/pdf') head['Content-Security-Policy'] = 'sandbox';
  var from = 0, to = h.size, status = 200;
  if (h.size >= 0) {
    var m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
    if (!h.stream) head['Accept-Ranges'] = 'bytes';
    if (m && !h.stream && (m[1] || m[2])) {
      if (m[1]) { from = +m[1]; if (m[2]) to = Math.min(+m[2] + 1, h.size); } else from = Math.max(0, h.size - m[2]);
      if (from >= h.size) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + h.size } });
      status = 206; head['Content-Range'] = 'bytes ' + from + '-' + (to - 1) + '/' + h.size;
    }
    head['Content-Length'] = String(to - from);
  }
  if (req.method === 'HEAD') return new Response(null, { status: status, headers: head });
  var pos = from;
  var body = new ReadableStream({
    pull: async function (c) {
      try {
        if (h.stream) {
          var r = await ask(client, { op: 'next', id: id });
          if (r.done) c.close(); else c.enqueue(new Uint8Array(r.data));
          return;
        }
        if (pos >= to) { c.close(); return; }
        var n = Math.min(to - pos, pos === from ? 131072 : 524288), x = await ask(client, { op: 'read', id: id, off: pos, len: n });
        pos += x.data.byteLength;
        c.enqueue(new Uint8Array(x.data));
        if (pos >= to) c.close();
      } catch (er) { c.error(er); }
    },
    cancel: function () { client.postMessage({ op: 'cancel', id: id }); }
  }, { highWaterMark: 1 });
  return new Response(body, { status: status, headers: head });
}
