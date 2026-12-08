/* Cealin 统一登录拦截组件 v2（原生 ES5，零依赖）
 * 游客模式：任何人可浏览内容，只有互动动作（点赞/取消点赞/评论/回复/收藏/关注/私信/投稿/发布/建议反馈）
 * 才要求登录。未登录时不跳转登录页、不静默失败、不整页遮罩，只弹一层轻提示卡片。
 *
 * 对外接口（挂到 window.CealinAuth）：
 *   uid()                      -> 当前登录账号 id，未登录返回 ''
 *   logged()                   -> 布尔
 *   require(reason, opts)      -> 已登录返回 true；未登录弹浮层、登记待续做动作并返回 false
 *   open(reason, opts)         -> 主动弹浮层
 *   close()                    -> 关闭浮层
 *   loginUrl()                 -> 带回到原页面参数的登录地址
 *   reasonOf(reason)           -> 该动作对应的提示文案（已按当前语言）
 *   onResume(fn)               -> 注册「登录回跳后自动续做」回调，返回 true 表示已处理
 *   stash(key, value)/take(key)-> 临时保存/取出已输入内容（如评论草稿），跨登录跳转不丢
 *
 * reason 取值：like / unlike / comment / reply / fav / follow / publish / submit / dm / feedback / admin
 * opts 可含：mode('click'|'fill')、sel(续做目标选择器)、draft(需保留的已输入内容)、id(业务主键)
 */
(function (w, d) {
  'use strict';

  var SID_KEY = 'cealin_account_id';
  var NEXT_KEY = 'cealin_login_next';
  var PENDING_KEY = 'cealin_auth_pending';
  var DRAFT_PREFIX = 'cealin_auth_draft:';
  var SCROLL_PREFIX = 'cealin_auth_scroll:';
  var STYLE_ID = 'cealinAuthStyle';
  var MASK_ID = 'cealinAuthMask';
  var PENDING_TTL = 30 * 60 * 1000;

  var REASON_KEYS = {
    like: ['auth.like', '点赞需要登录'],
    unlike: ['auth.like', '取消点赞需要登录'],
    comment: ['auth.comment', '评论需要登录'],
    reply: ['auth.reply', '回复评论需要登录'],
    fav: ['auth.fav', '收藏需要登录'],
    follow: ['auth.follow', '关注需要登录'],
    publish: ['auth.publish', '发布需要登录'],
    submit: ['auth.submit', '投稿需要登录'],
    dm: ['auth.dm', '私信需要登录'],
    feedback: ['auth.feedback', '提交建议需要登录'],
    admin: ['auth.admin', '该管理操作需要管理员登录'],
    page: ['auth.page', '该页面需要登录才能访问']
  };

  /* 公开只读页：只有文章与视频的浏览链路不需要登录 */
  var OPEN_PAGES = ['index.html', 'articles.html', 'article.html', 'video.html', 'account.html', 'profile.html'];

  /* 需要登录才能进入的页面：其余一切页面 */
  var GATED_PAGES = ['write.html', 'mine.html', 'settings.html', 'chat.html', 'friends.html',
    'dm.html', 'notice-admin.html', 'project.html', 'platform.html', 'download.html',
    'admin.html', 'suggestion.html', 'game.html', 'bike.html', 'tender.html',
    'guest.html', 'client.html'];

  /* 当前页是否已被整页门控（未登录时内容不可见，只能登录或回首页） */
  var pageLocked = false;

  function pageName() {
    try {
      var p = String(w.location.pathname || '');
      /* 去掉结尾斜杠，/articles/ 与 /articles 视为同一页面 */
      p = p.replace(/\/+$/, '');
      var n = p.substring(p.lastIndexOf('/') + 1);
      n = (n || 'index.html').toLowerCase();
      /* 兼容 Cloudflare Pages 的无扩展名友好 URL：/articles -> articles.html、/ -> index.html */
      if (n.indexOf('.') < 0) n = n + '.html';
      return n;
    } catch (e) {
      return 'index.html';
    }
  }

  function goHome() {
    try { w.location.replace('index.html'); } catch (e) { /* 忽略 */ }
  }

  /* 整页门控：未登录访问受限页时隐藏页面内容并弹登录浮层，不静默失败 */
  function gatePage() {
    if (logged()) return;
    var n = pageName();
    if (OPEN_PAGES.indexOf(n) >= 0) return;
    pageLocked = true;
    var root = d.documentElement;
    if (root) {
      var cur = String(root.className || '');
      if (cur.indexOf('ca-page-lock') < 0) root.className = (cur ? cur + ' ' : '') + 'ca-page-lock';
    }
    open('page');
  }

  function T(key, fallback) {
    var s = (typeof w.cealinT === 'function') ? w.cealinT(key) : '';
    if (!s || s === key) return fallback;
    return s;
  }

  function ssGet(k) {
    try { return w.sessionStorage.getItem(k); } catch (e) { return null; }
  }

  function ssSet(k, v) {
    try { w.sessionStorage.setItem(k, v); } catch (e) { /* 隐私模式忽略 */ }
  }

  function ssDel(k) {
    try { w.sessionStorage.removeItem(k); } catch (e) { /* 忽略 */ }
  }

  function trim(s) {
    return String(s == null ? '' : s).replace(/^\s+|\s+$/g, '');
  }

  function uid() {
    return trim(ssGet(SID_KEY));
  }

  function logged() {
    return !!uid();
  }

  function locPath() {
    try {
      return w.location.pathname + (w.location.search || '');
    } catch (e) {
      return '';
    }
  }

  function currentUrl() {
    try {
      return w.location.pathname + (w.location.search || '') + (w.location.hash || '');
    } catch (e) {
      return '';
    }
  }

  function loginUrl() {
    var next = currentUrl();
    if (next) ssSet(NEXT_KEY, next);
    return 'account.html?redirect=' + encodeURIComponent(next || 'index.html');
  }

  function reasonText(reason) {
    var pair = REASON_KEYS[reason];
    if (!pair) pair = ['auth.default', '该操作需要登录'];
    return T(pair[0], pair[1]);
  }

  /* ---------- 已输入内容与滚动位置暂存（跨登录跳转不丢） ---------- */

  function stash(key, value) {
    if (!key) return;
    ssSet(DRAFT_PREFIX + key, String(value == null ? '' : value));
  }

  function take(key) {
    if (!key) return '';
    var v = ssGet(DRAFT_PREFIX + key);
    if (v === null) return '';
    ssDel(DRAFT_PREFIX + key);
    return v;
  }

  function saveScroll() {
    var y = 0;
    try { y = w.pageYOffset || (d.documentElement && d.documentElement.scrollTop) || 0; } catch (e) { y = 0; }
    ssSet(SCROLL_PREFIX + locPath(), String(y));
  }

  function restoreScroll() {
    var v = ssGet(SCROLL_PREFIX + locPath());
    if (v === null) return;
    ssDel(SCROLL_PREFIX + locPath());
    var y = parseInt(v, 10);
    if (!y || isNaN(y)) return;
    try { w.scrollTo(0, y); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 待续做动作 ---------- */

  function savePending(p) {
    try { ssSet(PENDING_KEY, JSON.stringify(p)); } catch (e) { /* 忽略 */ }
  }

  function loadPending() {
    var raw = ssGet(PENDING_KEY);
    if (!raw) return null;
    ssDel(PENDING_KEY);
    var p = null;
    try { p = JSON.parse(raw); } catch (e) { return null; }
    if (!p || typeof p !== 'object') return null;
    if (p.t && (Date.now() - Number(p.t)) > PENDING_TTL) return null;
    return p;
  }

  var handlers = [];

  function onResume(fn) {
    if (typeof fn !== 'function') return;
    handlers.push(fn);
  }

  function fireInput(el) {
    try {
      var ev = d.createEvent('HTMLEvents');
      ev.initEvent('input', true, true);
      el.dispatchEvent(ev);
    } catch (e) { /* 忽略 */ }
    try {
      var ev2 = d.createEvent('HTMLEvents');
      ev2.initEvent('change', true, true);
      el.dispatchEvent(ev2);
    } catch (e2) { /* 忽略 */ }
  }

  function runResume(p) {
    var i, handled = false;
    for (i = 0; i < handlers.length; i++) {
      try {
        if (handlers[i](p) === true) { handled = true; break; }
      } catch (e) { /* 单个回调异常不影响其它 */ }
    }
    if (handled) return;
    /* 通用续做：按页面登记的选择器回填草稿或重新触发被拦截的点击 */
    try {
      if (p.mode === 'fill' && p.sel) {
        var field = d.querySelector(p.sel);
        if (field) {
          if (p.draft) {
            field.value = p.draft;
            fireInput(field);
          }
          if (field.focus) {
            try { field.focus({ preventScroll: true }); } catch (e3) { try { field.focus(); } catch (e4) {} }
          }
        }
      } else if (p.mode === 'click' && p.sel) {
        var btn = d.querySelector(p.sel);
        if (btn && typeof btn.click === 'function') btn.click();
      }
    } catch (e5) { /* 忽略 */ }
  }

  var resuming = false;

  function resume() {
    if (resuming) return;
    var p = loadPending();
    if (!p) return;
    if (!logged()) { savePending(p); return; }
    if (p.page && p.page !== locPath()) { savePending(p); return; }
    resuming = true;
    restoreScroll();
    w.setTimeout(function () { runResume(p); }, 90);
  }

  /* ---------- 浮层 ---------- */

  function ensureStyle() {
    if (d.getElementById(STYLE_ID)) return;
    var css = ''
      + '#' + MASK_ID + '{position:fixed;inset:0;z-index:9990;display:none;'
      + 'align-items:center;justify-content:center;padding:24px;box-sizing:border-box;'
      + 'background:rgba(6,8,13,.60);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);'
      + 'opacity:0;transition:opacity .2s ease;}'
      + '#' + MASK_ID + '.is-open{display:flex;opacity:1;}'
      + '#cealinAuthMask .ca-sheet{position:relative;box-sizing:border-box;width:min(400px,100%);'
      + 'padding:34px 30px 22px;border-radius:18px;background:#fff;border:1px solid rgba(0,0,0,.04);'
      + 'box-shadow:0 28px 80px rgba(0,0,0,.55);transform:translateY(12px) scale(.98);opacity:0;'
      + 'transition:transform .26s cubic-bezier(.22,.68,.32,1),opacity .22s ease;'
      + 'text-align:center;color:#161823;font-family:inherit;}'
      + '#' + MASK_ID + '.is-open .ca-sheet{transform:translateY(0) scale(1);opacity:1;}'
      + '#cealinAuthMask .ca-grip{display:none;}'
      + '#cealinAuthMask .ca-ico{width:46px;height:46px;margin:0 auto 14px;border-radius:50%;'
      + 'display:flex;align-items:center;justify-content:center;color:#fff;'
      + 'background:linear-gradient(135deg,#ff6b4a,#f2503a);box-shadow:0 8px 20px rgba(242,80,58,.28);}'
      + '#cealinAuthMask .ca-ico svg{width:22px;height:22px;}'
      + '#cealinAuthMask .ca-title{font-size:17px;font-weight:600;letter-spacing:.01em;line-height:1.5;color:#161823;}'
      + '#cealinAuthMask .ca-sub{margin-top:8px;font-size:12.5px;line-height:1.65;color:#8a8b91;}'
      + '#cealinAuthMask .ca-qr{display:flex;justify-content:center;margin:18px 0 2px;}'
+ '#cealinAuthMask .ca-qr img{width:132px;height:132px;border-radius:12px;background:#fff;padding:6px;box-sizing:content-box;}'
+ '#cealinAuthMask .ca-go{display:block;width:100%;height:48px;margin-top:22px;padding:0;border:0;'
      + 'border-radius:8px;font-size:16px;font-weight:600;letter-spacing:.02em;cursor:pointer;'
      + 'color:#fff;background:linear-gradient(135deg,#ff6b4a,#f2503a);'
      + 'box-shadow:0 10px 24px rgba(242,80,58,.28);'
      + 'transition:filter .18s ease,box-shadow .18s ease,transform .16s ease;}'
      + '#cealinAuthMask .ca-go:hover{filter:brightness(1.05);box-shadow:0 12px 30px rgba(242,80,58,.34);}'
      + '#cealinAuthMask .ca-go:active{transform:scale(.985);}'
      + '#cealinAuthMask .ca-later{display:block;width:100%;margin-top:6px;padding:12px 0;border:0;'
      + 'background:transparent;color:#8a8b91;font-size:13.5px;cursor:pointer;}'
      + '#cealinAuthMask .ca-later:hover{color:#4a4b54;}'
      + '@media (max-width:359px){#' + MASK_ID + ' .ca-sheet{padding:26px 20px 18px;}'
      + '#cealinAuthMask .ca-title{font-size:15px;}}'
      + '@media (prefers-reduced-motion:reduce){#' + MASK_ID + ',' + '#' + MASK_ID
      + ' .ca-sheet{transition:none;}}'
      /* 整页门控：未登录访问受限页时隐藏页面内容，只保留登录浮层 */
      + 'html.ca-page-lock body{overflow:hidden;}'
      + 'html.ca-page-lock body>*:not(#' + MASK_ID + '){display:none!important;}'
      + 'html.ca-page-lock #' + MASK_ID + '{display:flex!important;opacity:1;}';

    var st = d.createElement('style');
    st.id = STYLE_ID;
    st.type = 'text/css';
    st.appendChild(d.createTextNode(css));
    (d.head || d.documentElement).appendChild(st);
  }

  var nodes = null;
  var cur = null;

  function build() {
    if (nodes) return nodes;
    ensureStyle();

    var mask = d.getElementById(MASK_ID);
    if (!mask) {
      mask = d.createElement('div');
      mask.id = MASK_ID;
      mask.className = '';
      mask.setAttribute('role', 'dialog');
      mask.setAttribute('aria-modal', 'true');
      mask.innerHTML = ''
        + '<div class="ca-sheet">'
        + '  <div class="ca-grip"></div>'
        + '  <div class="ca-ico"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'
        + '    <path d="M12 21s-7.6-4.7-9.6-9A5.6 5.6 0 0 1 12 5.7 5.6 5.6 0 0 1 21.6 12c-2 4.3-9.6 9-9.6 9z"/></svg></div>'
        + '  <div class="ca-title"></div>'
        + '  <div class="ca-sub"></div>'
        + '  <div class="ca-qr"><img src="assets/brand/qr-login.png" alt="扫码登录" width="132" height="132"></div>'
+ '  <button type="button" class="ca-go"></button>'
        + '  <button type="button" class="ca-later"></button>'
        + '</div>';
      d.body.appendChild(mask);
    }

    nodes = {
      mask: mask,
      title: mask.querySelector('.ca-title'),
      sub: mask.querySelector('.ca-sub'),
      go: mask.querySelector('.ca-go'),
      later: mask.querySelector('.ca-later')
    };

    nodes.go.addEventListener('click', goLogin);
    nodes.later.addEventListener('click', function () {
      if (pageLocked) { goHome(); return; }
      close();
    });

    nodes.mask.addEventListener('click', function (ev) {
      if (ev.target !== nodes.mask) return;
      /* 整页门控下浮层不可关闭，只能登录或返回首页 */
      if (pageLocked) return;
      close();
    });

    d.addEventListener('keydown', function (ev) {
      if (!(ev.key === 'Escape' || ev.keyCode === 27)) return;
      if (pageLocked) return;
      close();
    });

    return nodes;
  }

  function goLogin() {
    var o = cur || {};
    var draft = o.draft == null ? '' : String(o.draft);
    /* 未显式传草稿时，自动从续做目标输入框里抓取当前已输入内容 */
    if (!draft && o.sel) {
      try {
        var el = d.querySelector(o.sel);
        if (el && typeof el.value === 'string') draft = el.value;
      } catch (e) { /* 忽略 */ }
    }
    savePending({
      reason: o.reason || 'default',
      mode: o.mode || '',
      sel: o.sel || '',
      draft: draft,
      id: o.id || '',
      page: locPath(),
      t: Date.now()
    });
    saveScroll();
    /* 客户端外壳内不跳网页版登录页：交给外壳原地拉起原生登录浮层，
       登录成功后外壳刷新当前页，续做逻辑回到原位置继续被拦截的动作 */
    if (clientShell()) {
      var handled = false;
      try {
        if (w.CealinBridge && typeof w.CealinBridge.postMessage === 'function') {
          w.CealinBridge.postMessage(JSON.stringify({
            cealin: 'open-login',
            reason: (cur && cur.reason) || 'default'
          }));
          handled = true;
        }
      } catch (e3) { handled = false; }
      if (!handled) {
        try {
          var shellMsg = { cealin: 'open-login', reason: (cur && cur.reason) || 'default' };
          if (w.parent) w.parent.postMessage(shellMsg, '*');
          w.postMessage(shellMsg, '*');
        } catch (e4) { /* 忽略 */ }
      }
      close();
      return;
    }
    var url = loginUrl();
    close();
    try { w.location.href = url; } catch (e2) { /* 忽略 */ }
  }

  /* 是否运行在客户端外壳内（桌面 CealinDesktop / 安卓 CealinMobile） */
  function clientShell() {
    try {
      if (w.CEALIN_IS_CLIENT) return true;
    } catch (e) { /* 忽略 */ }
    try {
      return /Cealin(Desktop|Mobile)/i.test(String(w.navigator.userAgent || ''));
    } catch (e2) {
      return false;
    }
  }

  var lastFocus = null;

  function open(reason, opts) {
    var n = build();
    cur = { reason: reason || 'default', mode: '', sel: '', draft: '', id: '' };
    if (opts && typeof opts === 'object') {
      if (opts.mode) cur.mode = opts.mode;
      if (opts.sel) cur.sel = String(opts.sel);
      if (opts.id != null) cur.id = String(opts.id);
      if (opts.draft != null) cur.draft = String(opts.draft);
    }
    lastFocus = d.activeElement;
    n.title.textContent = reasonText(reason);
    n.sub.textContent = (reason === 'page')
      ? T('auth.pageSub', '登录后即可访问。文章与视频无需登录即可浏览。')
      : T('auth.sub', '游客可以自由浏览，登录后即可点赞、评论与关注。');
    n.go.textContent = T('auth.go', '登录');
    n.later.textContent = T('auth.later', '取消');
    n.mask.className = 'is-open';
    try { n.go.focus({ preventScroll: true }); } catch (e) { /* 旧浏览器 */ }
  }

  function close() {
    if (!nodes) return;
    nodes.mask.className = '';
    var t = lastFocus;
    lastFocus = null;
    if (!t || typeof t.focus !== 'function') return;
    var tag = String(t.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable) return;
    try { t.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
  }

  function require(reason, opts) {
    if (logged()) return true;
    open(reason, opts);
    return false;
  }

  /* ---------- 未登录写请求守卫 ----------
   * 个人页（好友/私信/我的/设置/建议等）的写操作各自直接 fetch，未登录时后端只返回
   * {ok:false}，页面往往静默失败或只提示"失败"。这里在请求发出前统一拦截：
   * 未登录且不是只读动作（list/search/read/detail 等）时，弹统一登录浮层并阻止请求。
   */
  /* 未登录可用的接口动作：仅文章/视频浏览链路（列表、详情、评论列表、附件读取） */
  var READ_ACTIONS = ['list', 'detail', 'commentlist', 'asset'];

  /* 登录/注册/找回密码等身份类接口本身必须免登录 */
  var AUTH_ACTIONS = ['login', 'loginbycode', 'register', 'registerstart', 'registerfinish',
    'resetsendcode', 'resetfinish', 'sendcode', 'challenge', 'official', 'check',
    'setname', 'search'];

  function actionOf(url, action) {
    var a = String(action || '').toLowerCase();
    if (a) return a;
    var m = /[?&]action=([A-Za-z0-9_]+)/.exec(String(url || ''));
    return m ? m[1].toLowerCase() : '';
  }

  /* 未登录时是否放行该请求：文章/视频浏览 + 身份接口 + AI 状态探测 */
  function isOpenRequest(url, action) {
    var u = String(url || '').toLowerCase();
    var a = actionOf(u, action);
    if (AUTH_ACTIONS.indexOf(a) >= 0) return true;
    if (u.indexOf('/api/ai-status') >= 0) return true;
    /* 个人主页：浏览资料 / 作品 / 关注粉丝列表属只读，未登录放行；
       关注、取关、改简介仍走登录闸门 */
    if (u.indexOf('/api/profile') >= 0) {
      return ['view', 'works', 'following', 'followers'].indexOf(a) >= 0;
    }
    if (u.indexOf('/api/articles') >= 0) {
      if (u.indexOf('action=asset') >= 0) return true;
      return READ_ACTIONS.indexOf(a) >= 0;
    }
    return false;
  }

  function reasonOfRequest(url, action) {
    var u = String(url || '').toLowerCase();
    var a = String(action || '').toLowerCase();
    if (/\/api\/friends/.test(u)) return 'follow';
    if (/\/api\/profile/.test(u)) return a === 'bio' ? 'default' : 'follow';
    if (/\/api\/dm/.test(u)) return 'dm';
    if (/\/api\/rooms/.test(u)) return 'default';
    if (/\/api\/notice/.test(u)) return 'default';
    if (/\/api\/suggestions/.test(u)) return 'feedback';
    if (/\/api\/reports/.test(u)) return 'feedback';
    if (/\/api\/messages/.test(u)) return 'feedback';
    if (/\/api\/articles/.test(u)) {
      if (a === 'like' || a === 'unlike') return 'like';
      if (a === 'comment' || a === 'reply') return 'comment';
      return 'publish';
    }
    if (/\/api\/accounts/.test(u)) return 'default';
    if (a === 'like' || a === 'unlike') return 'like';
    if (a === 'comment' || a === 'reply') return 'comment';
    if (a === 'follow' || a === 'unfollow') return 'follow';
    return 'default';
  }

  function parseAction(body) {
    if (!body) return '';
    try {
      var o = typeof body === 'string' ? JSON.parse(body) : body;
      if (!o || typeof o !== 'object') return '';
      if (o.action) return String(o.action).toLowerCase();
      var keys = ['method', 'op', 'type'];
      for (var i = 0; i < keys.length; i++) {
        if (o[keys[i]]) return String(o[keys[i]]).toLowerCase();
      }
    } catch (e) { /* 非 JSON 体不解析 */ }
    return '';
  }

  var rawFetch = w.fetch;

  function installWriteGuard() {
    if (typeof rawFetch !== 'function' || rawFetch.__cealin) return;
    var wrapped = function (input, init) {
      try {
        if (!logged()) {
          var url = typeof input === 'string' ? input : ((input && input.url) || '');
          var action = parseAction(init && init.body);
          if (!isOpenRequest(url, action)) {
            if (!nodes || nodes.mask.className !== 'is-open') {
              open(reasonOfRequest(url, action));
            }
            var err = new Error('cealin_login_required');
            err.cealinLoginRequired = true;
            return Promise.reject(err);
          }
        }
      } catch (e1) { /* 守卫异常时放行，不影响正常请求 */ }
      return rawFetch.apply(this, arguments);
    };
    wrapped.__cealin = true;
    w.fetch = wrapped;
  }

  /* 未登录点击需要登录的入口页时统一拦截（捕获阶段，早于页面自身绑定） */
  function bindEntryGuard() {
    if (!GATED_PAGES.length) return;
    d.addEventListener('click', function (ev) {
      if (logged()) return;
      var node = ev.target;
      while (node && node !== d.body && node.tagName !== 'A') node = node.parentNode;
      if (!node || node.tagName !== 'A') return;
      var href = String(node.getAttribute('href') || '');
      if (!href || href.charAt(0) === '#' || /^(javascript|mailto|tel):/i.test(href)) return;
      var path = href.split('?')[0].split('#')[0].replace(/\/+$/, '').replace(/^.*\//, '').toLowerCase();
      if (path.indexOf('.') < 0) path = path + '.html';
      if (GATED_PAGES.indexOf(path) < 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      open('page');
    }, true);
  }

  w.CealinAuth = {
    uid: uid,
    logged: logged,
    require: require,
    open: open,
    close: close,
    loginUrl: loginUrl,
    reasonOf: reasonText,
    onResume: onResume,
    stash: stash,
    take: take,
    resume: resume,
    gatePage: gatePage
  };

  bindEntryGuard();
  installWriteGuard();

  /* 整页门控：未登录访问受限页立即锁定页面；已登录则正常放行
     登录回跳后恢复滚动位置并自动续做被拦截的动作 */
  function boot() {
    gatePage();
    w.setTimeout(resume, 60);
  }

  if (d.readyState === 'loading') {
    d.addEventListener('DOMContentLoaded', boot);
  } else {
    w.setTimeout(boot, 0);
  }
})(window, document);
