/* Cealin 游客模式守卫 v2（原生 ES5，零依赖）
 * 旧行为（v1）：未登录立即隐藏整页并跳转 account.html —— 启动即登录墙。
 * 新行为（v2）：不隐藏、不跳转，游客可直接浏览；仅同步标记 html[data-login]，
 *              并即刻引入 auth-gate.js，由统一登录浮层在点赞/评论等写操作时接管。
 * 受限页面清单保留在 AGENTS.md 中；account.html（登录页）不引用本文件。
 */
(function (w, d) {
  'use strict';

  var id = '';
  try {
    id = String(sessionStorage.getItem('cealin_account_id') || '').replace(/^\s+|\s+$/g, '');
  } catch (e) {
    id = '';
  }

  d.documentElement.setAttribute('data-login', id ? 'ok' : 'guest');

  if (id) return;

  w.CealinGuest = true;

  function inject() {
    if (w.CealinAuth) return;
    var s = d.createElement('script');
    s.src = 'auth-gate.js';
    s.async = false;
    (d.head || d.documentElement).appendChild(s);
  }

  if (d.readyState === 'loading') {
    /* 解析期同步写入，保证后续页面脚本拿得到 window.CealinAuth */
    try {
      d.write('<script src="auth-gate.js"><\/script>');
      return;
    } catch (e1) {
      /* 回退到动态插入 */
    }
    d.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }
})(window, document);
