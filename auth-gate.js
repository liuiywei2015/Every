/* Cealin 统一登录拦截组件（原生 ES5，零依赖）
 * 借鉴抖音的游客模式：任何人可浏览内容，只有互动动作（点赞 / 评论 / 收藏 / 关注 / 发布 / 私信）
 * 才要求登录，未登录时从底部滑出一层轻提示，而不是整页跳转。
 *
 * 对外接口（挂到 window.CealinAuth）：
 *   CealinAuth.uid()           -> 当前登录账号 id，未登录返回 ''
 *   CealinAuth.logged()        -> 布尔
 *   CealinAuth.require(reason) -> 已登录返回 true；未登录弹浮层并返回 false
 *   CealinAuth.open(reason)    -> 主动弹浮层
 *   CealinAuth.close()         -> 关闭浮层
 *   CealinAuth.loginUrl()      -> 带回到原页面参数的登录地址
 *   CealinAuth.reasonOf(reason)-> 该动作对应的提示文案（已按当前语言）
 *
 * reason 取值：like / comment / fav / follow / publish / dm，缺省为通用文案。
 * 注意：
 *   1) 浮层 DOM 与样式全部由本文件注入，页面无需改 css，避免影响既有排版；
 *   2) 「去登录」跳 account.html?redirect=当前地址，登录成功后回跳原页面；
 *   3) 未登录点击 write.html / dm.html 等需要登录的入口，也会被本组件统一拦截。
 */
(function (w, d) {
  'use strict';

  var SID_KEY = 'cealin_account_id';
  var NEXT_KEY = 'cealin_login_next';
  var STYLE_ID = 'cealinAuthStyle';
  var MASK_ID = 'cealinAuthMask';

  var REASON_KEYS = {
    like: ['auth.like', '登录后即可点赞'],
    comment: ['auth.comment', '登录后即可评论'],
    fav: ['auth.fav', '登录后即可收藏'],
    follow: ['auth.follow', '登录后即可关注'],
    publish: ['auth.publish', '登录后即可发布'],
    dm: ['auth.dm', '登录后即可私信']
  };

  // 需要登录才能进入的入口页（未登录点击时统一拦下）
  var GATED_PAGES = ['write.html', 'dm.html'];

  function T(key, fallback) {
    var s = (typeof w.cealinT === 'function') ? w.cealinT(key) : '';
    if (!s || s === key) return fallback;
    return s;
  }

  function uid() {
    var id = '';
    try {
      id = String(w.sessionStorage.getItem(SID_KEY) || '');
    } catch (e) {
      id = '';
    }
    return id.replace(/^\s+|\s+$/g, '');
  }

  function logged() {
    return !!uid();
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
    try {
      if (next) w.sessionStorage.setItem(NEXT_KEY, next);
    } catch (e) { /* 隐私模式忽略 */ }
    return 'account.html?redirect=' + encodeURIComponent(next || 'index.html');
  }

  function reasonText(reason) {
    var pair = REASON_KEYS[reason];
    if (!pair) return T('auth.default', '登录后即可使用该功能');
    return T(pair[0], pair[1]);
  }

  function ensureStyle() {
    if (d.getElementById(STYLE_ID)) return;
    var css = ''
      + '#' + MASK_ID + '{position:fixed;inset:0;z-index:9990;display:none;background:rgba(0,0,0,.52);'
      + '-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);opacity:0;transition:opacity .22s ease;}'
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
      + '@media (prefers-reduced-motion:reduce){#' + MASK_ID + ','
      + '#' + MASK_ID + ' .ca-sheet{transition:none;}}';

    var st = d.createElement('style');
    st.id = STYLE_ID;
    st.type = 'text/css';
    st.appendChild(d.createTextNode(css));
    (d.head || d.documentElement).appendChild(st);
  }

  var nodes = null;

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

    nodes.go.addEventListener('click', function () {
      var url = loginUrl();
      close();
      try {
        w.location.href = url;
      } catch (e) { /* 忽略 */ }
    });

    nodes.later.addEventListener('click', close);

    nodes.mask.addEventListener('click', function (ev) {
      if (ev.target === nodes.mask) close();
    });

    d.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.keyCode === 27) close();
    });

    return nodes;
  }

  var lastFocus = null;

  function open(reason) {
    var n = build();
    lastFocus = d.activeElement;
    n.title.textContent = reasonText(reason);
    n.sub.textContent = T('auth.sub', '登录后点赞、评论、收藏与关注都会记在你的账号里');
    n.go.textContent = T('auth.go', '去登录');
    n.later.textContent = T('auth.later', '暂不登录');
    n.mask.className = 'is-open';
    try {
      n.go.focus({ preventScroll: true });
    } catch (e) { /* 旧浏览器不支持 focus 参数 */ }
  }

  function close() {
    if (!nodes) return;
    nodes.mask.className = '';
    /* 焦点回填：输入类元素不回填，否则会再次触发其 focus 拦截，导致关闭后立刻又弹出来 */
    var t = lastFocus;
    lastFocus = null;
    if (!t || typeof t.focus !== 'function') return;
    var tag = String(t.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable) return;
    try {
      t.focus({ preventScroll: true });
    } catch (e) { /* 忽略 */ }
  }

  function require(reason) {
    if (logged()) return true;
    open(reason);
    return false;
  }

  // 未登录点击需要登录的入口页时统一拦截（捕获阶段，早于页面自身绑定）
  function bindEntryGuard() {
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
    reasonOf: reasonText
  };

  bindEntryGuard();
})(window, document);
