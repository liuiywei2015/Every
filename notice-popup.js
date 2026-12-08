// Cealin 开屏公告弹窗
// 规则：每次打开站点都展示最新公告；勾选「下次不再提醒」并点确定后，
//       同一版公告不再打扰；未勾选则下次开屏继续展示。
// 公告更新（updatedAt 变化）后即使勾过提醒也会重新展示一次。
(function (w, d) {
  'use strict';

  var SEEN_KEY = 'cealin_notice_seen';   // 存用户勾选「不再提醒」时的公告版本（updatedAt）
  var MASK_ID = 'cealinNoticePop';

  var TXT = {
    zh: { title: '公告', ok: '确定', noMore: '下次不再提醒', close: '关闭公告' },
    en: { title: 'Notice', ok: 'OK', noMore: "Don't remind me again", close: 'Close' },
    ja: { title: 'お知らせ', ok: '確定', noMore: '次回から表示しない', close: '閉じる' },
    ko: { title: '공지사항', ok: '확인', noMore: '다음에 다시 알리지 않음', close: '닫기' },
    es: { title: 'Aviso', ok: 'Aceptar', noMore: 'No volver a mostrar', close: 'Cerrar' }
  };

  var CSS = ''
    + '#' + MASK_ID + '{position:fixed;inset:0;z-index:9980;display:flex;align-items:center;justify-content:center;'
    + 'padding:18px;background:rgba(6,8,13,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);'
    + 'opacity:0;transition:opacity .22s ease;box-sizing:border-box;}'
    + '#' + MASK_ID + '.on{opacity:1;}'
    + '#' + MASK_ID + ' .cnp-card{width:100%;max-width:430px;max-height:86vh;display:flex;flex-direction:column;'
    + 'background:#16171c;color:#f2f3f5;border:1px solid rgba(255,255,255,.08);border-radius:18px;'
    + 'box-shadow:0 28px 80px rgba(0,0,0,.6);padding:20px 18px 16px;box-sizing:border-box;'
    + 'transform:translateY(14px) scale(.985);transition:transform .24s ease;}'
    + '#' + MASK_ID + '.on .cnp-card{transform:none;}'
    + '#' + MASK_ID + ' .cnp-head{display:flex;align-items:center;gap:9px;padding-right:30px;position:relative;}'
    + '#' + MASK_ID + ' .cnp-ico{width:26px;height:26px;border-radius:8px;display:flex;align-items:center;'
    + 'justify-content:center;background:linear-gradient(135deg,#ff6b4a,#f2503a);color:#fff;flex:0 0 auto;}'
    + '#' + MASK_ID + ' .cnp-ico svg{width:15px;height:15px;display:block;}'
    + '#' + MASK_ID + ' .cnp-title{margin:0;font-size:17px;font-weight:650;letter-spacing:.2px;}'
    + '#' + MASK_ID + ' .cnp-x{position:absolute;right:0;top:-4px;width:30px;height:30px;padding:0;border:0;'
    + 'background:transparent;color:#8a8b91;font-size:20px;line-height:1;cursor:pointer;border-radius:8px;}'
    + '#' + MASK_ID + ' .cnp-x:hover{color:#d7d8dc;background:rgba(255,255,255,.06);}'
    + '#' + MASK_ID + ' .cnp-body{margin:14px 0 0;font-size:14.5px;line-height:1.72;color:#d9dadf;'
    + 'white-space:pre-wrap;word-break:break-word;overflow-y:auto;-webkit-overflow-scrolling:touch;'
    + 'max-height:52vh;padding-right:2px;}'
    + '#' + MASK_ID + ' .cnp-check{display:flex;align-items:center;gap:8px;margin:16px 0 0;font-size:13.5px;'
    + 'color:#9d9fa6;cursor:pointer;user-select:none;}'
    + '#' + MASK_ID + ' .cnp-check input{width:16px;height:16px;margin:0;accent-color:#f2503a;cursor:pointer;}'
    + '#' + MASK_ID + ' .cnp-ok{display:block;width:100%;height:48px;margin-top:14px;padding:0;border:0;'
    + 'border-radius:12px;background:linear-gradient(135deg,#ff6b4a,#f2503a);color:#fff;font-size:15.5px;'
    + 'font-weight:600;letter-spacing:.5px;cursor:pointer;box-shadow:0 8px 20px rgba(242,80,58,.28);}'
    + '#' + MASK_ID + ' .cnp-ok:hover{filter:brightness(1.05);}'
    + '#' + MASK_ID + ' .cnp-ok:active{transform:scale(.985);}'
    + '@media (max-width:420px){'
    + '#' + MASK_ID + ' .cnp-card{max-height:90vh;padding:18px 15px 14px;}'
    + '#' + MASK_ID + ' .cnp-body{max-height:56vh;font-size:14px;}'
    + '}';

  var data = null;
  var mask = null;
  var nodes = null;
  var prevOverflow = '';
  var busy = false;

  function lang() {
    var code = '';
    try {
      code = (w.cealinLang && w.cealinLang()) || '';
    } catch (e) {
      code = '';
    }
    code = String(code || 'zh');
    return TXT[code] ? code : 'zh';
  }

  function t(key) {
    return TXT[lang()][key];
  }

  function noticeText() {
    if (!data) return '';
    var byLang = data.noticeByLang || {};
    var code = lang();
    var text = byLang[code] || byLang.zh || data.notice || '';
    return String(text || '').replace(/^\s+|\s+$/g, '');
  }

  function version() {
    return String((data && data.updatedAt) || 0);
  }

  function readSeen() {
    try {
      return String(w.localStorage.getItem(SEEN_KEY) || '');
    } catch (e) {
      return '';
    }
  }

  function writeSeen(v) {
    try {
      if (v) w.localStorage.setItem(SEEN_KEY, v);
      else w.localStorage.removeItem(SEEN_KEY);
    } catch (e) {}
  }

  function injectCss() {
    if (d.getElementById(MASK_ID + '-css')) return;
    var st = d.createElement('style');
    st.id = MASK_ID + '-css';
    st.textContent = CSS;
    (d.head || d.documentElement).appendChild(st);
  }

  function build() {
    injectCss();
    mask = d.createElement('div');
    mask.id = MASK_ID;
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    mask.innerHTML = ''
      + '<div class="cnp-card">'
      + '  <div class="cnp-head">'
      + '    <span class="cnp-ico"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'
      + '      <path d="M12 2a7 7 0 0 0-7 7v3.6L3.3 16a1 1 0 0 0 .9 1.5h15.6a1 1 0 0 0 .9-1.5L19 12.6V9a7 7 0 0 0-7-7zm0 20a3 3 0 0 0 3-3H9a3 3 0 0 0 3 3z"/></svg></span>'
      + '    <h2 class="cnp-title"></h2>'
      + '    <button type="button" class="cnp-x" aria-label="">&times;</button>'
      + '  </div>'
      + '  <div class="cnp-body"></div>'
      + '  <label class="cnp-check"><input type="checkbox"><span></span></label>'
      + '  <button type="button" class="cnp-ok"></button>'
      + '</div>';
    (d.body || d.documentElement).appendChild(mask);

    nodes = {
      mask: mask,
      title: mask.querySelector('.cnp-title'),
      x: mask.querySelector('.cnp-x'),
      body: mask.querySelector('.cnp-body'),
      check: mask.querySelector('.cnp-check input'),
      checkText: mask.querySelector('.cnp-check span'),
      ok: mask.querySelector('.cnp-ok')
    };

    nodes.x.addEventListener('click', function () { close(); });
    nodes.ok.addEventListener('click', function () {
      if (nodes.check.checked) writeSeen(version());
      close();
    });
    /* 点遮罩不关闭：开屏公告需要用户明确处理一次 */
    mask.addEventListener('click', function (ev) {
      if (ev.target === mask) ev.stopPropagation();
    });
  }

  function paint() {
    if (!nodes) return;
    nodes.title.textContent = t('title');
    nodes.x.setAttribute('aria-label', t('close'));
    nodes.checkText.textContent = t('noMore');
    nodes.ok.textContent = t('ok');
    nodes.body.textContent = noticeText();
  }

  function open() {
    if (busy || mask) return;
    if (!d.body) return;
    busy = true;
    build();
    paint();
    prevOverflow = d.body.style.overflow || '';
    d.body.style.overflow = 'hidden';
    requestAnimationFrame(function () {
      mask.classList.add('on');
      busy = false;
    });
  }

  function close() {
    if (!mask) return;
    mask.classList.remove('on');
    d.body.style.overflow = prevOverflow;
    var el = mask;
    mask = null;
    nodes = null;
    setTimeout(function () {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }, 260);
  }

  /* 登录门控优先：登录层正在拦截时不叠着弹，等它处理完再弹公告 */
  function gateVisible() {
    var g = d.getElementById('cealinAuthMask');
    if (!g) return false;
    var cs = null;
    try {
      cs = w.getComputedStyle ? w.getComputedStyle(g) : null;
    } catch (e) {
      cs = null;
    }
    if (!cs) return false;
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (parseFloat(cs.opacity || '1') === 0) return false;
    return true;
  }

  function tryOpen(tries) {
    if (!noticeText()) return;
    if (gateVisible() && tries > 0) {
      setTimeout(function () { tryOpen(tries - 1); }, 700);
      return;
    }
    /* 门控迟迟不消失时也照常弹出，登录层关闭后公告自然可见 */
    open();
  }

  function start() {
    var seen = readSeen();
    fetch('/api/notice', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.ok) return;
        data = res;
        if (!noticeText()) return;
        /* 用户已勾选「下次不再提醒」，且公告没更新 → 本次不打扰 */
        if (seen && seen === version()) return;
        tryOpen(80);
      })
      .catch(function () {});
  }

  function boot() {
    start();
    try {
      if (w.cealinOnLangChange) {
        w.cealinOnLangChange(function () {
          if (mask) paint();
        });
      }
    } catch (e) {}
  }

  if (d.readyState === 'loading') {
    d.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  w.CealinNoticePop = { open: function () { start(); }, close: close };
})(window, document);
