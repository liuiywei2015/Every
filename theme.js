/* Cealin 全站主题引导（原生 ES5，零依赖）
 * 放在 <head> 最前面同步执行，先于样式表与首屏渲染决定 <html class="light">，
 * 避免从暗色闪到明亮模式（或反向）的闪烁。
 *
 * 优先级：用户手动选择 > 系统 prefers-color-scheme > 默认深色
 *   1) 手动选择：localStorage 键 cealin_theme = 'light' | 'dark'
 *   2) 未手动选择（键不存在 / 值非法）：跟随系统深色、浅色偏好
 *   3) 系统偏好变化（手机日落切换深色、桌面改设置）时，未手动选择则实时跟随
 *
 * 对外接口：
 *   cealinTheme.get()        -> 'light' | 'dark'   当前实际生效的模式
 *   cealinTheme.preference() -> 'light' | 'dark' | 'system'  用户选择
 *   cealinTheme.isLight()    -> boolean
 *   cealinTheme.set('light'|'dark')  写入手动选择并立即生效
 *   cealinTheme.set('system')        清除手动选择，改为跟随系统
 *   cealinTheme.clear()              同 set('system')
 *   cealinTheme.toggle()             在当前实际模式上反转并写入手动选择
 */
(function (w, d) {
  'use strict';

  var KEY = 'cealin_theme';
  var root = d.documentElement;
  var MQ = null;
  var COLORS = { dark: '#0d1117', light: '#efece3' };

  try {
    MQ = w.matchMedia ? w.matchMedia('(prefers-color-scheme: dark)') : null;
  } catch (e) {
    MQ = null;
  }

  /* 系统偏好：无 matchMedia（极老内核）时按深色兜底 */
  function systemMode() {
    if (!MQ) return 'dark';
    return MQ.matches ? 'dark' : 'light';
  }

  /* 用户手动选择：只有明确的 'light' / 'dark' 才算数 */
  function stored() {
    try {
      var v = localStorage.getItem(KEY);
      return (v === 'light' || v === 'dark') ? v : '';
    } catch (e) {
      return '';
    }
  }

  function resolve() {
    return stored() || systemMode();
  }

  /* 同步移动端浏览器状态栏 / 地址栏配色（meta 可能在 theme.js 之后才解析到） */
  function syncMeta(mode) {
    try {
      var metas = d.querySelectorAll('meta[name="theme-color"]');
      for (var i = 0; i < metas.length; i++) {
        metas[i].setAttribute('content', COLORS[mode] || COLORS.dark);
      }
    } catch (e) { /* 忽略 */ }
  }

  function apply(mode) {
    if (mode === 'light') {
      if (root.classList) root.classList.add('light');
      else if ((' ' + root.className + ' ').indexOf(' light ') < 0) root.className = (root.className + ' light').replace(/^\s+/, '');
    } else {
      if (root.classList) root.classList.remove('light');
      else root.className = (' ' + root.className + ' ').replace(/\s+light\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    }
    root.setAttribute('data-theme', mode);
    syncMeta(mode);
  }

  /* 首屏渲染前立即落定主题 */
  apply(resolve());

  w.cealinTheme = {
    get: function () { return resolve(); },
    preference: function () { return stored() || 'system'; },
    isLight: function () { return resolve() === 'light'; },
    set: function (mode) {
      var v = '';
      if (mode === 'light' || mode === 'dark') v = mode;
      try {
        if (v) localStorage.setItem(KEY, v);
        else localStorage.removeItem(KEY);
      } catch (e) { /* 隐私模式忽略 */ }
      apply(resolve());
      return resolve();
    },
    clear: function () {
      try { localStorage.removeItem(KEY); } catch (e) { /* 忽略 */ }
      apply(resolve());
      return resolve();
    },
    toggle: function () {
      return w.cealinTheme.set(resolve() === 'light' ? 'dark' : 'light');
    }
  };

  /* 系统偏好实时跟随（仅在用户未手动选择时生效） */
  function followSystem() {
    if (!stored()) apply(systemMode());
  }
  try {
    if (MQ && MQ.addEventListener) MQ.addEventListener('change', followSystem);
    else if (MQ && MQ.addListener) MQ.addListener(followSystem);
  } catch (e) { /* 忽略 */ }

  /* 多标签页 / 多窗口同步手动选择 */
  w.addEventListener('storage', function (ev) {
    if (ev && ev.key === KEY) apply(resolve());
  });

  /* bfcache 前进/后退回来时再校准一次，避免沿用上一页残留状态 */
  w.addEventListener('pageshow', function (ev) {
    if (ev && ev.persisted) apply(resolve());
  });

  /* meta theme-color 通常位于 theme.js 之后，解析完成后再同步一次 */
  if (d.readyState === 'loading') {
    d.addEventListener('DOMContentLoaded', function () { apply(resolve()); });
  } else {
    apply(resolve());
  }
})(window, document);
