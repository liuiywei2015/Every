/* Cealin 登录态桥接（原生 ES5，零依赖）
 * 目标：
 *   1) 同一台设备重启浏览器 / 关闭标签页后仍保持登录（localStorage 持久化）；
 *   2) 多台设备各自独立登录、互不挤掉（服务端本就无会话互踢，本地登录态按设备隔离）；
 *   3) 完全兼容现有代码——站内几十处仍读写 sessionStorage.cealin_account_*，
 *      本脚本把它们与 localStorage 双向镜像，现有代码一行都不用改。
 *
 * 原理：
 *   - 页面最早期执行：若 localStorage 有账号数据而 sessionStorage 为空，回填 sessionStorage；
 *     若两者都有但 sessionStorage 更新（例如刚在其他标签登录），以较新的为准。
 *   - 劫持 sessionStorage 的 setItem / removeItem / clear：凡 cealin_account_ 前缀的键，
 *     写的同时写 localStorage，删的同时删 localStorage。
 *   - 反向：监听 storage 事件，其他标签页登录/退出时，本标签页同步更新 sessionStorage。
 *
 *  仅持久化账号类字段（前缀 cealin_account_），管理员标记、客户端标记等保持原样不动。
 *
 * 用法：在所有脚本之前 <script src="auth-store.js"></script>
 */
(function (w) {
  'use strict';

  var PREFIX = 'cealin_account_';
  var MIRROR_KEY = 'cealin_account_keys';           // 记录当前已持久化的账号键，便于退出时精确清除
  var ss, ls;
  try { ss = w.sessionStorage; } catch (e) { return; }
  try { ls = w.localStorage; } catch (e) { return; }
  if (!ss || !ls) return;

  function isAccountKey(k) {
    return typeof k === 'string' && k.indexOf(PREFIX) === 0 && k !== MIRROR_KEY;
  }

  function safeGet(store, k) {
    try { return store.getItem(k); } catch (e) { return null; }
  }
  function safeSet(store, k, v) {
    try { store.setItem(k, v); } catch (e) { /* 隐私模式 / 配额满：静默降级 */ }
  }
  function safeRemove(store, k) {
    try { store.removeItem(k); } catch (e) {}
  }

  /* 记录键名，供退出登录时同步清理 */
  function trackKey(k) {
    if (!isAccountKey(k)) return;
    var raw = safeGet(ls, MIRROR_KEY);
    var arr = [];
    if (raw) { try { arr = JSON.parse(raw) || []; } catch (e) { arr = []; } }
    if (arr.indexOf(k) < 0) { arr.push(k); safeSet(ls, MIRROR_KEY, JSON.stringify(arr)); }
  }
  function untrackKey(k) {
    var raw = safeGet(ls, MIRROR_KEY);
    if (!raw) return;
    var arr = [];
    try { arr = JSON.parse(raw) || []; } catch (e) { return; }
    var out = [], i;
    for (i = 0; i < arr.length; i++) if (arr[i] !== k) out.push(arr[i]);
    safeSet(ls, MIRROR_KEY, JSON.stringify(out));
  }

  /* ---- 启动回填：localStorage -> sessionStorage ---- */
  (function hydrate() {
    var raw = safeGet(ls, MIRROR_KEY);
    var keys = [];
    if (raw) { try { keys = JSON.parse(raw) || []; } catch (e) { keys = []; } }
    // 兜底：即使 MIRROR_KEY 缺失，也扫描常见账号键
    var base = ['cealin_account_id', 'cealin_account_name', 'cealin_account_created',
      'cealin_account_official', 'cealin_account_email'];
    var i, k;
    for (i = 0; i < base.length; i++) if (keys.indexOf(base[i]) < 0) keys.push(base[i]);
    for (i = 0; i < keys.length; i++) {
      k = keys[i];
      if (!isAccountKey(k)) continue;
      var persisted = safeGet(ls, k);
      if (persisted === null) continue;
      var current = safeGet(ss, k);
      // 会话里没有 -> 直接回填；有了则保留会话内的最新值
      if (current === null || current === '') safeSet(ss, k, persisted);
    }
  })();

  /* ---- 劫持 sessionStorage 写入：镜像到 localStorage ---- */
  var origSetItem = ss.setItem;
  try {
    ss.setItem = function (k, v) {
      origSetItem.call(ss, k, v);
      if (isAccountKey(k)) {
        safeSet(ls, k, v);
        trackKey(k);
      }
    };
  } catch (e) { /* 某些环境不允许覆盖，退化为仅启动回填 */ }

  /* ---- 劫持 sessionStorage 删除：同步删 localStorage ---- */
  var origRemoveItem = ss.removeItem;
  try {
    ss.removeItem = function (k) {
      origRemoveItem.call(ss, k);
      if (isAccountKey(k)) {
        safeRemove(ls, k);
        untrackKey(k);
      }
    };
  } catch (e) {}

  /* ---- 劫持 clear：账号键同步清除 ---- */
  var origClear = ss.clear;
  try {
    ss.clear = function () {
      var keys = [], i;
      for (i = 0; i < ss.length; i++) { var kk = ss.key(i); if (isAccountKey(kk)) keys.push(kk); }
      origClear.call(ss);
      for (i = 0; i < keys.length; i++) { safeRemove(ls, keys[i]); untrackKey(keys[i]); }
    };
  } catch (e) {}

  /* ---- 跨标签页同步：其他标签登录/退出时更新本页 ---- */
  try {
    w.addEventListener('storage', function (e) {
      if (!e) return;
      var k = e.key;
      if (k === MIRROR_KEY) {
        // 键列表变化（多为退出登录）：重新对齐账号键
        var raw = e.newValue;
        var keys = [];
        if (raw) { try { keys = JSON.parse(raw) || []; } catch (err) { keys = []; } }
        var base = ['cealin_account_id', 'cealin_account_name'];
        var i;
        for (i = 0; i < ss.length; i++) {
          var sk = ss.key(i);
          if (isAccountKey(sk) && keys.indexOf(sk) < 0) origRemoveItem.call(ss, sk);
        }
        for (i = 0; i < keys.length; i++) {
          var pv = safeGet(ls, keys[i]);
          if (pv !== null) safeSet(ss, keys[i], pv);
        }
        return;
      }
      if (!isAccountKey(k)) return;
      if (e.newValue === null) {
        origRemoveItem.call(ss, k);
      } else {
        safeSet(ss, k, e.newValue);
      }
    });
  } catch (e) {}

  w.CealinAuthStore = { hydrated: true, prefix: PREFIX };
})(window);
