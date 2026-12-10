/* ============================================================
   tabs.js —— 抖音式底部 Tab 导航（第一阶段：骨架）
   ------------------------------------------------------------
   设计要点：
   1) 自注入：页面只加 <script src="tabs.js"></script>，样式自动带出；
   2) 四项骨架：首页 / 朋友 / 发布 / 我的；
      - 文章、视频不再作为独立入口，统一并入首页混流；
      - 聊天室、私信与群聊全部并入「朋友」模块，不再单列消息 Tab；
   3) 当前页高亮按 pathname 精确匹配，别名页（dm/chat）归到同一 Tab；
   4) 提供 window.CealinTabs：show / hide / setActive / refresh / on；
   5) 全站 ES5 IIFE，不依赖构建工具，兼容旧 Safari。
   ============================================================ */
(function () {
  'use strict';

  if (window.CealinTabs && window.CealinTabs.__ready) return;

  var CSS_HREF = 'tabs.css';
  var HIDE_ATTR = 'data-ctb';
  /* 顶层立即捕获，DOMContentLoaded 之后 currentScript 会变成 null */
  var SELF = document.currentScript;

  /* ---------- 图标（24x24 stroke 线性图标） ---------- */
  var ICONS = {
    home: '<path d="M3.5 10.6 12 3.7l8.5 6.9"/><path d="M5.6 9.7V20h12.8V9.7"/><path d="M9.6 20v-5.6h4.8V20"/>',
    friends: '<circle cx="9" cy="8.4" r="3.4"/><path d="M2.8 20c0-3.4 2.8-5.6 6.2-5.6s6.2 2.2 6.2 5.6"/><circle cx="17.2" cy="9.4" r="2.6"/><path d="M15.4 14.6c3 .2 5.4 2.2 5.4 5.1"/>',
    plus: '<path d="M12 5.4v13.2"/><path d="M5.4 12h13.2"/>',
    message: '<path d="M20.4 12.2c0 4.2-3.8 7.6-8.4 7.6-1 0-2-.2-2.9-.5L4.4 21l1.3-3.7c-1.4-1.4-2.3-3.2-2.3-5.1 0-4.2 3.8-7.6 8.6-7.6s8.4 3.4 8.4 7.6Z"/>',
    mine: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20.2c0-3.7 3.2-6.2 7.2-6.2s7.2 2.5 7.2 6.2"/>'
  };

  /* ---------- Tab 定义：抖音式五栏（首页 / 朋友 / +发布 / 消息 / 我） ---------- */
  var ITEMS = [
    { key: 'home', href: 'index.html', label: '首页', i18n: 'nav.home', icon: 'home', match: ['', 'index.html', '/'] },
    { key: 'friends', href: 'friends.html', label: '朋友', i18n: 'nav.friends', icon: 'friends', match: ['friends.html', 'friend-feed.html', 'group.html'] },
    { key: 'publish', href: 'publish.html', label: '发布', i18n: 'pub.entry', icon: 'plus', pub: true, match: ['publish.html', 'write.html', 'upload.html'] },
    { key: 'message', href: 'chat.html', label: '消息', i18n: 'nav.message', icon: 'message', match: ['chat.html', 'dm.html'] },
    { key: 'mine', href: 'profile.html', label: '我', i18n: '', icon: 'mine', match: ['mine.html', 'profile.html', 'settings.html', 'security.html', 'account.html'] }
  ];

  function currentFile() {
    var p = (window.location && window.location.pathname) ? window.location.pathname : '';
    var seg = p.split('/');
    var last = seg[seg.length - 1];
    return last || 'index.html';
  }

  function activeKey(file) {
    for (var i = 0; i < ITEMS.length; i++) {
      var m = ITEMS[i].match || [];
      for (var j = 0; j < m.length; j++) {
        if (m[j] && m[j] === file) return ITEMS[i].key;
      }
    }
    return '';
  }

  function T(key, fallback) {
    if (!key) return fallback;
    var s = (typeof window.cealinT === 'function') ? window.cealinT(key) : '';
    return (!s || s === key) ? fallback : s;
  }

  function injectCss() {
    if (document.getElementById('cealinTabsCss')) return;
    var link = document.createElement('link');
    link.id = 'cealinTabsCss';
    link.rel = 'stylesheet';
    link.href = CSS_HREF;
    (document.head || document.documentElement).appendChild(link);
  }

  function svgOf(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  }

  var bar = null;
  var file = currentFile();
  var active = activeKey(file);
  var listeners = [];

  function build() {
    injectCss();
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);

    var nav = document.createElement('nav');
    nav.className = 'ctb';
    nav.id = 'cealinTabBar';
    nav.setAttribute('role', 'navigation');
    nav.setAttribute('aria-label', '主导航');

    var html = '';
    for (var i = 0; i < ITEMS.length; i++) {
      var it = ITEMS[i];
      var on = (it.key === active);
      var cls = 'ctb-item' + (it.pub ? ' ctb-pub' : '') + (on ? ' is-on' : '');
      var label = T(it.i18n, it.label);
      if (it.pub) {
        html += '<a class="' + cls + '" href="' + it.href + '" data-tab="' + it.key + '"'
          + (on ? ' aria-current="page"' : '') + '>'
          + '<i class="ctb-pub-btn">' + svgOf(it.icon) + '</i>'
          + '<span data-ctb-label>' + label + '</span></a>';
      } else {
        html += '<a class="' + cls + '" href="' + it.href + '" data-tab="' + it.key + '"'
          + (on ? ' aria-current="page"' : '') + '>'
          + svgOf(it.icon)
          + '<span data-ctb-label>' + label + '</span></a>';
      }
    }
    nav.innerHTML = html;

    (document.body || document.documentElement).appendChild(nav);
    bar = nav;
    document.body.classList.add('ctb-on');

    nav.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('.ctb-item') : null;
      if (!a) return;
      var key = a.getAttribute('data-tab');
      for (var k = 0; k < listeners.length; k++) {
        try { listeners[k](key, a); } catch (err) { /* 忽略监听异常 */ }
      }
      /* 当前页同 Tab 点击不跳转，避免无意义整页刷新 */
      if (key === active) e.preventDefault();
    });
  }

  function repaint() {
    if (!bar) return;
    var nodes = bar.querySelectorAll('.ctb-item');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-tab');
      var def = null;
      for (var j = 0; j < ITEMS.length; j++) { if (ITEMS[j].key === key) { def = ITEMS[j]; break; } }
      var span = nodes[i].querySelector('[data-ctb-label]');
      if (span && def) span.textContent = T(def.i18n, def.label);
    }
  }

  function setActive(key) {
    active = key || '';
    if (!bar) return;
    var nodes = bar.querySelectorAll('.ctb-item');
    for (var i = 0; i < nodes.length; i++) {
      var on = nodes[i].getAttribute('data-tab') === active;
      nodes[i].classList.toggle('is-on', on);
      if (on) nodes[i].setAttribute('aria-current', 'page');
      else nodes[i].removeAttribute('aria-current');
    }
  }

  function show() {
    if (!bar) build();
    document.body.classList.remove('ctb-hide');
  }

  function hide() {
    document.body.classList.add('ctb-hide');
  }

  function boot() {
    /* 页面可通过 <script src="tabs.js" data-ctb="off"> 声明本页不使用底部 Tab */
    var off = false;
    if (SELF && SELF.getAttribute) off = SELF.getAttribute(HIDE_ATTR) === 'off';
    if (!off) {
      var meta = document.body ? document.body.getAttribute(HIDE_ATTR) : null;
      if (meta === 'off') off = true;
    }
    if (off) return;
    build();
    if (window.cealinOnLangChange) {
      window.cealinOnLangChange(function () { repaint(); });
    }
  }

  window.CealinTabs = {
    __ready: true,
    items: ITEMS,
    show: show,
    hide: hide,
    setActive: setActive,
    refresh: function () { file = currentFile(); active = activeKey(file); build(); },
    current: function () { return active; },
    on: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
