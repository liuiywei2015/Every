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
    admin: ['auth.admin', '该管理操作需要管理员登录']
  };

  /* 需要登录才能进入的入口页：游客模式下全部放行，仅保留空表以便后续扩展 */
  var GATED_PAGES = [];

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
      + '#' + MASK_ID + '{position:fixed;inset:0;z-index:9990;display:none;background:rgba(0,0,0,.42);'
      + '-webkit-backdrop-filter:blur(1.5px);backdrop-filter:blur(1.5px);opacity:0;transition:opacity .2s ease;}'
      + '#' + MASK_ID + '.is-open{display:block;opacity:1;}'
      + '#cealinAuthMask .ca-sheet{position:absolute;left:0;right:0;bottom:0;box-sizing:border-box;'
      + 'padding:10px 20px calc(20px + env(safe-area-inset-bottom,0px));'
      + 'border-radius:22px 22px 0 0;background:linear-gradient(180deg,#171b21 0%,#0e1116 100%);'
      + 'border-top:1px solid rgba(217,178,95,.24);box-shadow:0 -18px 48px rgba(0,0,0,.55);'
      + 'transform:translateY(100%);transition:transform .26s cubic-bezier(.22,.68,.32,1);'
      + 'text-align:center;color:#f2ece0;font-family:inherit;}'
      + '#' + MASK_ID + '.is-open .ca-sheet{transform:translateY(0);}'
      + '#cealinAuthMask .ca-grip{width:38px;height:4px;border-radius:999px;margin:0 auto 16px;'
      + 'background:rgba(242,236,224,.22);}'
      + '#cealinAuthMask .ca-ico{width:52px;height:52px;margin:0 auto 12px;border-radius:50%;'
      + 'display:flex;align-items:center;justify-content:center;color:#1a1408;'
      + 'background:linear-gradient(140deg,#e8c777,#c99a3e);}'
      + '#cealinAuthMask .ca-ico svg{width:26px;height:26px;}'
      + '#cealinAuthMask .ca-title{font-size:16px;font-weight:600;letter-spacing:.02em;line-height:1.5;}'
      + '#cealinAuthMask .ca-sub{margin-top:6px;font-size:12.5px;line-height:1.6;color:rgba(242,236,224,.62);}'
      + '#cealinAuthMask .ca-go{display:block;width:100%;margin-top:18px;padding:13px 0;border:0;'
      + 'border-radius:12px;font-size:15px;font-weight:600;letter-spacing:.04em;cursor:pointer;'
      + 'color:#1a1408;background:linear-gradient(140deg,#e8c777,#c99a3e);}'
      + '#cealinAuthMask .ca-go:active{transform:scale(.99);}'
      + '#cealinAuthMask .ca-later{display:block;width:100%;margin-top:10px;padding:12px 0;border:0;'
      + 'background:transparent;color:rgba(242,236,224,.58);font-size:13.5px;cursor:pointer;}'
      + '#cealinAuthMask .ca-later:active{color:rgba(242,236,224,.85);}'
      + '@media (min-width:720px){#' + MASK_ID + ' .ca-sheet{left:auto;right:50%;'
      + 'width:360px;margin-right:-180px;bottom:24px;border-radius:18px;'
      + 'border:1px solid rgba(217,178,95,.24);box-shadow:0 20px 60px rgba(0,0,0,.6);}}'
      + '@media (max-width:359px){#' + MASK_ID + ' .ca-sheet{padding-left:14px;padding-right:14px;}'
      + '#cealinAuthMask .ca-title{font-size:15px;}}'
      + '@media (prefers-reduced-motion:reduce){#' + MASK_ID + ',' + '#' + MASK_ID
      + ' .ca-sheet{transition:none;}}';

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
    nodes.later.addEventListener('click', close);

    nodes.mask.addEventListener('click', function (ev) {
      if (ev.target === nodes.mask) close();
    });

    d.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.keyCode === 27) close();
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
    n.sub.textContent = T('auth.sub', '游客可以自由浏览，登录后即可点赞、评论与关注。');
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
  var READ_ACTIONS = ['list', 'search', 'read', 'messages', 'mine', 'detail', 'stats',
    'secinfo', 'challenge', 'unread', 'recent', 'check', 'status', 'session', 'query',
    'load', 'index', 'drafts', 'get', 'info', 'config', 'public', 'tags'];

  function reasonOfRequest(url, action) {
    var u = String(url || '').toLowerCase();
    var a = String(action || '').toLowerCase();
    if (/\/api\/(dm|friends)/.test(u)) return a === 'send' || a === 'messages' ? 'dm' : 'follow';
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
        var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (method === 'POST' && !logged()) {
          var url = typeof input === 'string' ? input : ((input && input.url) || '');
          var action = parseAction(init && init.body);
          /* 登录/注册/查重接口本身不拦 */
          var isAuthApi = (action === 'login' || action === 'register' || action === 'check')
            || /action=(login|register|check)/.test(url);
          if (!isAuthApi) {
            if (!action || READ_ACTIONS.indexOf(action) < 0) {
              if (!nodes || nodes.mask.className !== 'is-open') {
                open(reasonOfRequest(url, action));
              }
              var err = new Error('cealin_login_required');
              err.cealinLoginRequired = true;
              return Promise.reject(err);
            }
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
      var path = href.split('?')[0].split('#')[0].replace(/^.*\//, '');
      if (GATED_PAGES.indexOf(path) < 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      open(path === 'dm.html' ? 'dm' : 'publish');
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
    resume: resume
  };

  bindEntryGuard();
  installWriteGuard();

  /* 登录回跳后：恢复滚动位置 + 自动续做被拦截的动作 */
  if (d.readyState === 'loading') {
    d.addEventListener('DOMContentLoaded', function () { w.setTimeout(resume, 60); });
  } else {
    w.setTimeout(resume, 60);
  }
})(window, document);
