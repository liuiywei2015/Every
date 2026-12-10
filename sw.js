/* Cealin Service Worker（离线兜底 / 主题即时生效）
 * v2 策略（修复「改了 CSS 用户端仍显示旧样式」）：
 *   1) 页面导航：network-first，断网回退缓存
 *   2) 样式与脚本（css/js/mjs）：network-first —— 主题类改动刷新即生效，绝不长期驻留旧文件
 *   3) 图片 / 字体 / 媒体：cache-first，后台静默更新（体积大、变化少）
 *   4) 接口（/api/、/functions/）：一律直连网络，不缓存账号与内容数据
 *   5) 版本号变更时删除全部旧缓存
 */
var VERSION = 'cealin-v4';
var CORE = [
  './',
  'index.html',
  'articles.html',
  'bike.html',
  'chat.html',
  'mine.html',
  'ui.css',
  'nav.js',
  'shell.js',
  'i18n.js',
  'notice-link.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(VERSION).then(function (c) {
      return Promise.all(CORE.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' }))['catch'](function () { /* 单个失败不影响安装 */ });
      }));
    })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== VERSION) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isApi(url) {
  var p = url.pathname;
  return p.indexOf('/api/') === 0 || p.indexOf('/functions/') >= 0;
}

/* 代码类资源：必须优先取网络，保证主题与逻辑改动立即生效 */
function isCode(pathname) {
  return /\.(css|js|mjs|webmanifest|json)$/i.test(pathname);
}

/* 静态媒体：缓存优先 */
function isMedia(pathname) {
  return /\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|mp3|mp4|webm)$/i.test(pathname);
}

function put(req, res) {
  if (!res || res.status !== 200 || res.type === 'opaque') return;
  var copy = res.clone();
  caches.open(VERSION).then(function (c) { c.put(req, copy); })['catch'](function () {});
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (isApi(url)) return;                              /* 账号、文章、聊天数据直连 */
  if (url.pathname.indexOf('sw.js') >= 0) return;      /* 自身脚本永不缓存，保证可更新 */

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        put(req, res);
        return res;
      })['catch'](function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match('index.html');
        });
      })
    );
    return;
  }

  if (isCode(url.pathname)) {
    e.respondWith(
      fetch(req).then(function (res) {
        put(req, res);
        return res;
      })['catch'](function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match(url.pathname.replace(/^\//, ''));
        });
      })
    );
    return;
  }

  if (isMedia(url.pathname)) {
    e.respondWith(
      caches.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) {
          put(req, res);
          return res;
        })['catch'](function () { return hit; });
        return hit || net;
      })
    );
  }
});

/* 支持页面主动触发更新 */
self.addEventListener('message', function (e) {
  if (e.data === 'skip-waiting') self.skipWaiting();
});
