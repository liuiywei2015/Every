/* Cealin 侧边导航（GitHub 风格抽屉）
 * 引入方式：所有页面在 </body> 前引入 <script src="nav.js"></script>
 * 行为：
 *   1) 接管顶部 .topbar 内的 .menu 条目，顶部横排菜单收起为左上角三条横杠按钮
 *   2) 点击横杠 → 左侧抽屉滑出，展示全站功能快捷方式；点击条目直接跳转对应功能页
 *   3) 点击遮罩 / 关闭按钮 / Esc 均可收起；自动高亮当前页
 *   4) 页面没有 .topbar（如 bike.html）时使用悬浮按钮 + 内置默认条目
 * 依赖：i18n.js 的 cealinT / cealinOnLangChange（存在则同步多语言，不存在则用中文兜底）
 */
(function (w, d) {
  'use strict';

  var DEFAULT_ITEMS = [
    ['index.html', 'nav.home', '首页'],
    ['friends.html', 'nav.friends', '朋友'],
    ['chat.html', 'nav.chat', '消息'],
    ['alerts.html', 'nav.alerts', '通知'],
    ['mine.html', 'nav.mine', '我的'],
    ['settings.html', 'nav.settings', '设置'],
    ['project.html', 'nav.project', '项目'],
    ['platform.html', 'nav.platform', '平台'],
    ['notice-admin.html', 'nav.notice', '公告'],
    ['download.html', 'nav.download', '下载']
  ];

  /* 抖音式改版：文章 / 视频已并入首页混流，聊天室已并入朋友模块，
     旧页面文件保留以兼容旧链接，但导航不再单列 */
  var HIDDEN_HREFS = { 'articles.html': 1, 'video.html': 1, 'chat.html': 1, 'publish.html': 1 };

  var ICONS = {
    'index.html': 'M3 11l9-8 9 8M5 10v10h14V10',
    'project.html': 'M3 7h6l2 2h10v10H3z',
    'platform.html': 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
    'game.html': 'M7 12h4M9 10v4M15 11h.01M17 13h.01M6 8h12a3 3 0 013 3v4a3 3 0 01-3 3H6a3 3 0 01-3-3v-4a3 3 0 013-3z',
    'bike.html': 'M6 18a4 4 0 100-8 4 4 0 000 8zM18 18a4 4 0 100-8 4 4 0 000 8zM6 14l4-6h5l3 6',
    'chat.html': 'M21 12a8 8 0 01-8 8H8l-4 3v-6a8 8 0 118-8',
    'friends.html': 'M16 20v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M9 11a4 4 0 100-8 4 4 0 000 8zM22 20v-1a4 4 0 00-3-3.9M16 4.1A4 4 0 0116 11',
    'articles.html': 'M5 3h11l4 4v14H5zM15 3v5h5M9 13h7M9 17h7',
    'suggestion.html': 'M21 11a8 8 0 01-8 8H8l-4 3v-7a8 8 0 018-8h1a8 8 0 018 4z',
    'alerts.html': 'M18 16v-5a6 6 0 10-12 0v5l-2 3h16l-2-3zM10 19a2 2 0 004 0',
    'notice-admin.html': 'M3 10v4h4l7 5V5L7 10H3zM17 8a5 5 0 010 8',
    'download.html': 'M12 4v11m0 0l-4-4m4 4l4-4M4 20h16',
    'mine.html': 'M20 21v-2a5 5 0 00-5-5H9a5 5 0 00-5 5v2M12 11a4 4 0 100-8 4 4 0 000 8z',
    'profile.html': 'M20 21v-2a5 5 0 00-5-5H9a5 5 0 00-5 5v2M12 11a4 4 0 100-8 4 4 0 000 8z',
    'settings.html': 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 00-.1-1l2-1.5-2-3.5-2.3 1a7 7 0 00-1.7-1L14.5 3h-4l-.4 2.5a7 7 0 00-1.7 1L6 5.5l-2 3.5L6.1 11a7 7 0 000 2L4 14.5l2 3.5 2.4-1a7 7 0 001.7 1l.4 2.5h4l.4-2.5a7 7 0 001.7-1l2.4 1 2-3.5-2.1-1.5a7 7 0 00.1-1z',
    'study.html': 'M4 5.5A2.5 2.5 0 016.5 3H11a2 2 0 012 2v14a2 2 0 00-2-2H6.5A2.5 2.5 0 014 14.5v-9zM20 5.5A2.5 2.5 0 0017.5 3H13a2 2 0 00-2 2v14a2 2 0 012-2h4.5a2.5 2.5 0 002.5-2.5v-9z'
  };

  function svg(path) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>';
  }

  function label(key, fallback) {
    try {
      var v = w.cealinT ? w.cealinT(key) : '';
      return (v && v !== key) ? v : (fallback || '');
    } catch (e) {
      return fallback || '';
    }
  }

  function currentFile() {
    var p = (w.location.pathname || '').split('/').pop();
    return p || 'index.html';
  }

  function collect() {
    var topbar = d.querySelector('header.topbar');
    var out = [];
    if (topbar) {
      var links = topbar.querySelectorAll('.menu a');
      for (var i = 0; i < links.length; i++) {
        var a = links[i];
        var href = a.getAttribute('href') || '';
        if (!href || href.charAt(0) === '#') continue;
        out.push({
          href: href,
          key: a.getAttribute('data-i18n') || '',
          text: (a.textContent || '').replace(/\s+/g, ' ').trim()
        });
      }
    }
    if (!out.length) {
      for (var j = 0; j < DEFAULT_ITEMS.length; j++) {
        out.push({ href: DEFAULT_ITEMS[j][0], key: DEFAULT_ITEMS[j][1], text: DEFAULT_ITEMS[j][2] });
      }
    }
    /* 设置入口原在顶栏头像上，补进侧栏 */
    var hasSettings = false;
    for (var k = 0; k < out.length; k++) {
      if (out[k].href === 'settings.html') hasSettings = true;
    }
    if (!hasSettings) {
      out.push({ href: 'settings.html', key: 'nav.settings', text: '设置' });
    }
    /* 通知入口：顶栏菜单里通常没有，统一补到「消息」之后，保证全站可进 */
    var hasAlerts = false;
    for (var n = 0; n < out.length; n++) {
      if (out[n].href === 'alerts.html') hasAlerts = true;
    }
    if (!hasAlerts) {
      var putAt = -1;
      for (var p = 0; p < out.length; p++) {
        if (out[p].href === 'chat.html') putAt = p + 1;
      }
      if (putAt < 0) {
        for (var p2 = 0; p2 < out.length; p2++) {
          if (out[p2].href === 'mine.html' && putAt < 0) putAt = p2;
        }
      }
      if (putAt < 0) putAt = out.length;
      out.splice(putAt, 0, { href: 'alerts.html', key: 'nav.alerts', text: '通知' });
    }
    /* 学习资料入口：全站侧栏统一补项，免登录 */
    var hasStudy = false;
    for (var s = 0; s < out.length; s++) {
      if (String(out[s].href || '').indexOf('study.html') === 0) hasStudy = true;
    }
    if (!hasStudy) {
      out.push({ href: 'study.html', key: '', text: '学习资料' });
    }

    /* 「我的」直达本人主页：已登录时把入口指向 profile.html?id=uid（显示视频 / 文章），
       未登录保持 mine.html，由守卫引导登录。头像入口同样在 bindAvatarEntry 中指向主页。 */
    var myUid = '';
    try { myUid = w.sessionStorage.getItem('cealin_account_id') || ''; } catch (e) { myUid = ''; }
    if (myUid) {
      for (var mi = 0; mi < out.length; mi++) {
        if (String(out[mi].href || '').split('?')[0].split('#')[0] === 'mine.html') {
          out[mi].href = 'profile.html?id=' + encodeURIComponent(myUid);
          out[mi].key = 'profile.openMine';
          out[mi].text = '我的主页';
        }
      }
    }

    /* 抖音式改版：过滤掉文章 / 视频独立入口（页面文件保留，仅导航不再列出） */
    var kept = [];
    for (var m = 0; m < out.length; m++) {
      var file = String(out[m].href || '').split('?')[0].split('#')[0];
      if (HIDDEN_HREFS[file]) continue;
      kept.push(out[m]);
    }
    return { items: kept, topbar: topbar };
  }

  function build(meta) {
    var items = meta.items;
    var topbar = meta.topbar;
    var cur = currentFile();

    /* ---- 三条横杠按钮 ---- */
    var toggle = d.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-toggle' + (topbar ? '' : ' nav-toggle-floating');
    toggle.setAttribute('aria-label', '导航菜单');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>';

    if (topbar) {
      topbar.insertBefore(toggle, topbar.firstChild);
    } else {
      d.body.appendChild(toggle);
    }

    /* ---- 抽屉 ---- */
    var aside = d.createElement('aside');
    aside.className = 'sidenav';
    aside.id = 'cealinSidenav';
    aside.setAttribute('aria-hidden', 'true');

    var html = '<div class="sn-head"><a class="sn-brand" href="index.html">' +
      '<img class="sn-brand-mark" src="assets/brand/logo-mark.svg" alt="Cealin" width="24" height="24">' +
      '<span data-brand="1">新林元素网</span></a>' +
      '<button type="button" class="sn-close" aria-label="收起菜单">&#10005;</button></div>' +
      '<nav class="sn-body"><div class="sn-group">功能</div>';

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var href = it.href;
      var file = href.split('/').pop().split('?')[0].split('#')[0];
      var on = (file === cur || (cur === '' && file === 'index.html')) ? ' on' : '';
      var icon = ICONS[file] || 'M4 4h16v16H4z';
      /* 通知入口带未读角标，数量由 /api/alerts 拉取后填充 */
      var badge = (file === 'alerts.html') ? '<span class="sn-badge" data-sn-badge hidden></span>' : '';
      html += '<a class="sn-item' + on + '" href="' + href + '" data-sn-key="' + (it.key || '') + '" data-sn-text="' + (it.text || '').replace(/"/g, '&quot;') + '">' +
        svg(icon) + '<span class="sn-text">' + (it.text || '') + '</span>' + badge + '</a>';
    }

    var pubOn = (cur === 'write.html') ? ' on' : '';
    html += '</nav><div class="sn-foot">' +
      '<a class="sn-item sn-pub' + pubOn + '" href="write.html">' +
      svg('M12 5v14M5 12h14') + '<span class="sn-text">\u53d1\u5e03</span></a>' +
      '<a class="sn-item" href="index.html">' + svg(ICONS['index.html']) + '<span class="sn-text">\u8fd4\u56de\u9996\u9875</span></a></div>';
    aside.innerHTML = html;

    var backdrop = d.createElement('div');
    backdrop.className = 'sn-backdrop';

    d.body.appendChild(backdrop);
    d.body.appendChild(aside);

    /* ---- 交互 ---- */
    function open() {
      d.body.classList.add('nav-open');
      aside.setAttribute('aria-hidden', 'false');
      toggle.setAttribute('aria-expanded', 'true');
    }
    function close() {
      d.body.classList.remove('nav-open');
      aside.setAttribute('aria-hidden', 'true');
      toggle.setAttribute('aria-expanded', 'false');
    }
    function isOpen() {
      return d.body.classList.contains('nav-open');
    }

    toggle.addEventListener('click', function (e) {
      e.preventDefault();
      isOpen() ? close() : open();
    });
    backdrop.addEventListener('click', close);
    var closeBtn = aside.querySelector('.sn-close');
    if (closeBtn) closeBtn.addEventListener('click', close);

    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) close();
    });

    /* 跳转前先收起，避免返回时仍展开 */
    var links = aside.querySelectorAll('a');
    for (var n = 0; n < links.length; n++) {
      links[n].addEventListener('click', function () { close(); });
    }

    /* ---- 多语言同步 ---- */
    function repaint() {
      var nodes = aside.querySelectorAll('[data-sn-key]');
      for (var m = 0; m < nodes.length; m++) {
        var key = nodes[m].getAttribute('data-sn-key');
        if (!key) continue;
        var t = label(key, nodes[m].getAttribute('data-sn-text'));
        var span = nodes[m].querySelector('.sn-text');
        if (span && t) span.textContent = t;
      }
      var brand = aside.querySelector('[data-brand]');
      if (brand) brand.textContent = label('brand.name', '新林元素网');
    }
    if (w.cealinOnLangChange) {
      try { w.cealinOnLangChange(repaint); } catch (e) {}
    }
    repaint();

    /* ---- 通知未读角标：登录后拉取，进页面即可见，抽屉展开时再刷一次 ---- */
    function refreshBadge() {
      var badge = aside.querySelector('[data-sn-badge]');
      if (!badge) return;
      var uid = '';
      try { uid = w.sessionStorage.getItem('cealin_account_id') || ''; } catch (e) { uid = ''; }
      if (!uid) { badge.hidden = true; return; }
      w.fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'list', id: uid })
      }).then(function (r) { return r.json(); }).then(function (data) {
        if (!data || !data.ok) { badge.hidden = true; return; }
        var n = data.unread || 0;
        if (n > 0) {
          badge.textContent = n > 99 ? '99+' : String(n);
          badge.hidden = false;
        } else {
          badge.hidden = true;
        }
      }).catch(function () { badge.hidden = true; });
    }
    refreshBadge();
    w.setInterval(refreshBadge, 120000);
    d.addEventListener('visibilitychange', function () {
      if (!d.hidden) refreshBadge();
    });

    /* ---- 深链 / 调试：?nav=open 或 #nav-open 时默认展开 ---- */
    try {
      if (/(?:^|[?&])nav=open/.test(w.location.search) || w.location.hash === '#nav-open') open();
    } catch (e) {}
  }

  /* ---- 全站头像入口：已登录进自己的抖音式主页，未登录仍回设置页登录 ---- */
  function bindAvatarEntry() {
    var heads = d.querySelectorAll('.topbar .avatar');
    if (!heads || !heads.length) return;
    var uid = '';
    try { uid = w.sessionStorage.getItem('cealin_account_id') || ''; } catch (e) { uid = ''; }
    for (var i = 0; i < heads.length; i++) {
      var a = heads[i];
      if (a.getAttribute('data-avatar-bound') === '1') continue;
      if (uid && a.tagName === 'A') {
        /* 已登录：头像即本人主页入口；未登录保持原 href（settings.html 登录引导） */
        a.setAttribute('data-avatar-bound', '1');
        a.setAttribute('href', 'profile.html?id=' + encodeURIComponent(uid));
        a.setAttribute('title', label('profile.mineEntry', '我的主页'));
        a.removeAttribute('data-i18n-title');
      }
    }
  }

  /* ---- 全站回到顶部：轻量、可复用；页面若已有 .to-top 则不重复注入 ---- */
  function bindBackToTop() {
    if (d.querySelector('.to-top')) return;
    var btn = d.createElement('button');
    btn.type = 'button';
    btn.className = 'to-top';
    btn.setAttribute('aria-label', '回到顶部');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    d.body.appendChild(btn);
    if (!d.getElementById('cealinToTopStyle')) {
      var st = d.createElement('style');
      st.id = 'cealinToTopStyle';
      st.textContent = '.to-top{position:fixed;right:22px;bottom:22px;z-index:60;width:42px;height:42px;border-radius:50%;' +
        'cursor:pointer;border:1px solid var(--ui-border,#30363d);background:var(--ui-surface,#16191d);' +
        'color:var(--ui-accent,#6d93e8);box-shadow:0 8px 24px rgba(0,0,0,.18);display:flex;align-items:center;' +
        'justify-content:center;opacity:0;visibility:hidden;transform:translateY(8px);transition:opacity .2s,transform .2s,visibility .2s}' +
        '.to-top.show{opacity:1;visibility:visible;transform:translateY(0)}' +
        '.to-top:hover{transform:translateY(-3px)}.to-top svg{width:18px;height:18px}' +
        '@media(prefers-reduced-motion:reduce){.to-top{transition:none}.to-top:hover{transform:none}}';
      d.head.appendChild(st);
    }
    btn.addEventListener('click', function () {
      try { w.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { w.scrollTo(0, 0); }
    });
    var onScroll = function () {
      if (w.scrollY > 320) btn.classList.add('show'); else btn.classList.remove('show');
    };
    w.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function start() {
    build(collect());
    bindAvatarEntry();
    bindBackToTop();
    if (w.cealinOnLangChange) {
      try { w.cealinOnLangChange(function () { w.setTimeout(bindAvatarEntry, 30); }); } catch (e) {}
    }
  }

  if (d.readyState === 'loading') {
    d.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})(window, document);
