/* Cealin 分区切换条（文章区 / 视频区）
 * 为什么单独成文件：articles.html 与 video.html 是两张独立页面，如果各自内联一份
 * 切换逻辑与样式，后续调间距、改文案、改动画都得改两处，很容易走样。这里统一注入
 * 与首页 home-tabs 同源的结构与视觉，只在「文章 / 视频」两个分区页生效。
 * 首页 index.html 已有自己的 home-tabs（视频/文章 在同一页面内互斥显隐），
 * 本文件不接管首页，避免影响首页原有行为。
 * 依赖：i18n.js（可选，缺失时用内置中文兜底）
 */
(function (w, d) {
  'use strict';

  if (w.CealinZoneTabs) return;

  var ZONES = [
    { zone: 'article', url: 'articles.html', key: 'idx.tabArticle', fallback: '\u6587\u7ae0' },
    { zone: 'video', url: 'video.html', key: 'idx.tabVideo', fallback: '\u89c6\u9891' }
  ];

  /* 与 index.html 的 .home-tabs 保持同一套数值，避免两处视觉漂移 */
  var CSS = ''
    + '.zone-tabs{position:fixed;top:0;left:0;right:0;z-index:72;display:flex;align-items:center;justify-content:center;gap:26px;'
    + 'height:calc(46px + env(safe-area-inset-top, 0px));padding-top:env(safe-area-inset-top, 0px);pointer-events:none;}'
    + '.zone-tabs::before{content:"";position:absolute;left:0;right:0;top:0;bottom:-18px;pointer-events:none;'
    + 'background:linear-gradient(180deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.34) 58%, rgba(0,0,0,0) 100%);}'
    + '.zone-tab{position:relative;pointer-events:auto;padding:6px 3px 9px;border:0;background:none;cursor:pointer;'
    + 'font-family:inherit;font-size:15px;font-weight:500;letter-spacing:0.02em;color:rgba(246,241,231,0.58);'
    + 'transition:color 0.22s ease, font-size 0.22s ease;-webkit-tap-highlight-color:transparent;}'
    + '.zone-tab.is-on{color:#ffffff;font-weight:700;font-size:16px;}'
    + '.zone-tab:focus-visible{outline:2px solid rgba(255,255,255,0.5);outline-offset:2px;border-radius:6px;}'
    + '.zone-tab-ink{position:absolute;bottom:0;left:0;width:0;height:2.5px;border-radius:2px;background:#fff;'
    + 'box-shadow:0 0 10px rgba(255,255,255,0.55);transition:left 0.22s cubic-bezier(0.22,1,0.36,1), width 0.22s cubic-bezier(0.22,1,0.36,1);}'
    /* 顶部让位：标签行与竖滑页的自定义头部整体下移一个 46px 的切换条高度 */
    + 'body.zone-tabs-on .feed-tags{padding-top:calc(48px + env(safe-area-inset-top, 0px));}'
    + 'body.zone-tabs-on.has-feed-tags .feed-top{padding-top:calc(106px + env(safe-area-inset-top, 0px));}'
    + 'body.zone-tabs-on.feed-mode .topbar{padding-top:calc(46px + env(safe-area-inset-top, 0px));}'
    + '@media (max-width:899px){.zone-tabs{height:calc(44px + env(safe-area-inset-top, 0px));gap:22px;}'
    + '.zone-tab{font-size:14px;}.zone-tab.is-on{font-size:15px;}}';

  var nodes = { nav: null, tabs: [], ink: null };

  function T(key, fallback) {
    var s = (typeof w.cealinT === 'function') ? w.cealinT(key) : '';
    return (!s || s === key) ? fallback : s;
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* 当前所处分区：以 URL 为准，data-zone 作为兜底 */
  function currentZone() {
    var p = String(location.pathname || '').toLowerCase();
    if (p.indexOf('video') >= 0) return 'video';
    if (p.indexOf('article') >= 0) return 'article';
    var attr = d.body ? String(d.body.getAttribute('data-zone') || '') : '';
    return attr === 'video' ? 'video' : 'article';
  }

  function ensureStyle() {
    if (d.getElementById('zoneTabsStyle')) return;
    var st = d.createElement('style');
    st.id = 'zoneTabsStyle';
    st.appendChild(d.createTextNode(CSS));
    (d.head || d.documentElement).appendChild(st);
  }

  function paintInk() {
    if (!nodes.ink) return;
    var on = null;
    for (var i = 0; i < nodes.tabs.length; i++) {
      if (nodes.tabs[i].getAttribute('aria-selected') === 'true') { on = nodes.tabs[i]; break; }
    }
    if (!on) return;
    nodes.ink.style.left = on.offsetLeft + 'px';
    nodes.ink.style.width = on.offsetWidth + 'px';
  }

  function paintLabels() {
    for (var i = 0; i < nodes.tabs.length; i++) {
      var btn = nodes.tabs[i];
      var z = btn.getAttribute('data-zone-name');
      btn.textContent = T(ZONES[i].key, ZONES[i].fallback);
      btn.setAttribute('aria-label', btn.textContent);
      btn.setAttribute('data-zone-name', z);
    }
    paintInk();
  }

  function go(zone) {
    if (zone === currentZone()) return;
    var target = null;
    for (var i = 0; i < ZONES.length; i++) {
      if (ZONES[i].zone === zone) { target = ZONES[i]; break; }
    }
    if (!target) return;
    /* 保留排序偏好，标签与分页属于各自分区，不跨区携带 */
    var qs = '';
    try {
      var q = new URLSearchParams(location.search);
      var sort = q.get('sort');
      if (sort === 'hot' || sort === 'new') qs = '?sort=' + sort;
    } catch (e) { /* URLSearchParams 不可用时忽略 */ }
    w.location.href = target.url + qs;
  }

  function build() {
    if (!d.body) return;
    if (d.getElementById('zoneTabs')) return;
    ensureStyle();

    var nav = d.createElement('nav');
    nav.className = 'zone-tabs';
    nav.id = 'zoneTabs';
    nav.setAttribute('role', 'tablist');
    nav.setAttribute('aria-label', T('idx.siteNav', '\u7ad9\u5185\u5bfc\u822a'));

    var on = currentZone();
    var html = '';
    for (var i = 0; i < ZONES.length; i++) {
      var z = ZONES[i];
      html += '<button type="button" class="zone-tab' + (z.zone === on ? ' is-on' : '') + '"'
        + ' role="tab" data-zone-name="' + esc(z.zone) + '"'
        + ' data-tab-url="' + esc(z.url) + '"'
        + ' aria-selected="' + (z.zone === on ? 'true' : 'false') + '">'
        + esc(T(z.key, z.fallback)) + '</button>';
    }
    html += '<i class="zone-tab-ink" aria-hidden="true"></i>';
    nav.innerHTML = html;

    /* 放在 body 最前面，避免被 fixed 层级的 DOM 顺序影响点击热区 */
    d.body.insertBefore(nav, d.body.firstChild);
    d.body.classList.add('zone-tabs-on');

    nodes.nav = nav;
    nodes.ink = nav.querySelector('.zone-tab-ink');
    nodes.tabs = nav.querySelectorAll('.zone-tab');

    for (var j = 0; j < nodes.tabs.length; j++) {
      nodes.tabs[j].addEventListener('click', function (ev) {
        ev.preventDefault();
        var btn = ev.currentTarget;
        go(btn.getAttribute('data-zone-name'));
      });
    }

    paintInk();
    /* 字体异步加载会改变按钮宽度，首次绘制后补两次量宽 */
    w.setTimeout(paintInk, 60);
    w.setTimeout(paintInk, 320);
    w.addEventListener('resize', paintInk);
    w.addEventListener('orientationchange', paintInk);

    if (typeof w.cealinOnLangChange === 'function') {
      w.cealinOnLangChange(function () {
        w.requestAnimationFrame ? w.requestAnimationFrame(paintLabels) : paintLabels();
      });
    }
  }

  w.CealinZoneTabs = {
    build: build,
    current: currentZone,
    go: go,
    repaint: paintInk
  };

  if (d.readyState === 'loading') {
    d.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})(window, document);
