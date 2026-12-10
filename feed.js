/* Cealin 内容流（抖音式竖向滑动）公共组件
 * 依赖：i18n.js（window.cealinT 可选）
 * 用法：
 *   var feed = CealinFeed.create({ mount: '#feedMount', items: list, kindDefault: 'video' });
 *   feed.render(items);
 * 说明：
 *   1) 每屏按需拉取 /api/articles?action=detail 获取附件 assetId，再拼 /api/articles?action=asset 播放
 *   2) 视频/音频用 IntersectionObserver 自动播放与暂停；离开当前屏立即暂停
 *   3) 双击点赞、右侧交互栏、静音切换、进度提示「第 n / N」内置
 *   4) 点赞 / 评论走 /api/articles 的 like / unlike / commentList / commentAdd（真实数据）；
 *      收藏仍只做本地记忆（localStorage），因为后端没有收藏接口
 *   5) 游客可看可滑，点赞 / 评论 / 收藏 / 关注 / 私信一律经 CealinAuth.require 拦截，
 *      未登录弹抖音式底部浮层，不在页面间强制跳转
 */
(function (w, d) {
  'use strict';

  var MUTE_KEY = 'cealin_feed_muted';
  var LIKE_KEY = 'cealin_feed_like_';
  var FAV_KEY = 'cealin_feed_fav_';
  var VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv|mkv|avi|flv|3gp)$/i;
  var AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus|weba)$/i;

  var SVG_HEART = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.6-4.7-9.6-9A5.6 5.6 0 0 1 12 5.7 5.6 5.6 0 0 1 21.6 12c-2 4.3-9.6 9-9.6 9z"/></svg>';
  var SVG_HEART_LINE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7.6-4.7-9.6-9A5.6 5.6 0 0 1 12 5.7 5.6 5.6 0 0 1 21.6 12c-2 4.3-9.6 9-9.6 9z"/></svg>';
  var SVG_COMMENT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.6a8 8 0 0 1-11.4 7.2L4 20.6l1.8-5.2A8 8 0 1 1 21 11.6z"/></svg>';
  var SVG_SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-7"/><path d="M12 15V3"/><path d="M8 7l4-4 4 4"/></svg>';
  var SVG_STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.8l5.9-.8z"/></svg>';
  var SVG_STAR_FILL = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.8l5.9-.8z"/></svg>';
  var SVG_MUTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3l4.5-3.6v12.2L7 14.5H4z"/><path d="M16 9l4 6"/><path d="M20 9l-4 6"/></svg>';
  var SVG_SOUND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3l4.5-3.6v12.2L7 14.5H4z"/><path d="M15.5 8.8a4.4 4.4 0 0 1 0 6.4"/><path d="M18 6.4a7.6 7.6 0 0 1 0 11.2"/></svg>';
  var SVG_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2l11 6.8-11 6.8z"/></svg>';
  var SVG_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function T(key, fallback, vars) {
    var s = (typeof w.cealinT === 'function') ? w.cealinT(key, vars) : '';
    if (!s || s === key) return fallback;
    return s;
  }

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num(v) {
    var n = parseInt(v, 10);
    return n > 0 ? n : 0;
  }

  function fmtCount(n) {
    n = num(n);
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n);
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtDate(ts) {
    if (!ts) return '';
    var dt = new Date(ts);
    if (isNaN(dt.getTime())) return '';
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
  }

  function lsGet(k) {
    try { return w.localStorage.getItem(k); } catch (e) { return null; }
  }

  function lsSet(k, v) {
    try { w.localStorage.setItem(k, v); } catch (e) { /* 隐私模式忽略 */ }
  }

  function myId() {
    try { return w.sessionStorage.getItem('cealin_account_id') || ''; } catch (e) { return ''; }
  }

  /* 统一登录拦截：已登录返回 true；未登录弹 auth-gate 浮层并返回 false */
  function needLogin(reason) {
    if (w.CealinAuth && typeof w.CealinAuth.require === 'function') return w.CealinAuth.require(reason);
    // 兜底：auth-gate.js 未加载时退回原行为，避免交互完全失效
    return !!myId();
  }

  /* 统一的 /api/articles POST 调用 */
  function apiPost(body) {
    return w.fetch('/api/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (resp) {
      return resp.json();
    });
  }

  /* 评论时间：1 分钟内「刚刚」，1 小时内「n 分钟前」，24 小时内「n 小时前」，再早显示日期 */
  function timeLabel(ts) {
    var t = num(ts);
    if (!t) return '';
    var gap = Date.now() - t;
    if (gap < 0) gap = 0;
    if (gap < 60 * 1000) return T('cmt.justNow', '刚刚');
    if (gap < 60 * 60 * 1000) return T('cmt.minAgo', Math.floor(gap / 60000) + ' 分钟前', { n: Math.floor(gap / 60000) });
    if (gap < 24 * 60 * 60 * 1000) return T('cmt.hourAgo', Math.floor(gap / 3600000) + ' 小时前', { n: Math.floor(gap / 3600000) });
    return fmtDate(t);
  }

  function assetUrl(id, assetId, status) {
    var url = '/api/articles?action=asset&id=' + encodeURIComponent(id) + '&assetId=' + encodeURIComponent(assetId);
    if (status && status !== 'approved') {
      var uid = myId();
      if (uid) url += '&authorId=' + encodeURIComponent(uid);
    }
    return url;
  }

  /* ---------- B站嵌入：站内用官方外链播放器，点击即播、不跳转 ---------- */
  function biliOf(o) {
    if (!o || typeof o !== 'object') return null;
    var bvid = String(o.bvid || '').replace(/\s+/g, '');
    var aid = Number(o.aid) || 0;
    if (!bvid && !aid) return null;
    return {
      bvid: bvid,
      aid: aid,
      cid: Number(o.cid) || 0,
      p: Math.max(1, Number(o.p) || 1),
      pageCount: Math.max(1, Number(o.pageCount) || 1),
      title: String(o.title || ''),
      cover: String(o.cover || ''),
      duration: Number(o.duration) || 0
    };
  }

  /* 官方播放器参数：弹幕默认开，autoplay 由调用方按用户手势决定 */
  function biliPlayerUrl(b, auto) {
    if (!b) return '';
    var q = [];
    if (b.bvid) q.push('bvid=' + encodeURIComponent(b.bvid));
    else if (b.aid) q.push('aid=' + encodeURIComponent(String(b.aid)));
    q.push('page=' + (b.p || 1));
    if (b.cid) q.push('cid=' + encodeURIComponent(String(b.cid)));
    q.push('autoplay=' + (auto ? '1' : '0'));
    q.push('danmaku=1');
    q.push('high_quality=1');
    q.push('muted=0');
    return 'https://player.bilibili.com/player.html?' + q.join('&');
  }

  function biliIframeEl(b, auto) {
    var f = d.createElement('iframe');
    f.className = 'feed-bili-frame';
    f.src = biliPlayerUrl(b, auto);
    f.setAttribute('frameborder', '0');
    f.setAttribute('scrolling', 'no');
    f.setAttribute('allowfullscreen', 'true');
    f.setAttribute('webkitallowfullscreen', 'true');
    f.setAttribute('mozallowfullscreen', 'true');
    f.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
    f.setAttribute('title', b && b.title ? b.title : 'Bilibili');
    return f;
  }

  /* 16:9 自适应：容器宽度优先，超过容器高度时按高度反推宽度，始终居中不变形 */
  function fitBiliStage(stage) {
    if (!stage) return;
    var frame = stage.querySelector('iframe');
    if (!frame) return;
    var cw = stage.clientWidth || 0;
    var ch = stage.clientHeight || 0;
    if (!cw || !ch) return;
    var fw = cw;
    var fh = Math.round(cw * 9 / 16);
    if (fh > ch) {
      fh = ch;
      fw = Math.round(ch * 16 / 9);
    }
    frame.style.width = fw + 'px';
    frame.style.height = fh + 'px';
  }

  function bindBiliResize() {
    if (w.__cealinBiliResize) return;
    w.__cealinBiliResize = 1;
    var timer = 0;
    w.addEventListener('resize', function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        var nodes = d.querySelectorAll('.feed-bili.is-mounted');
        for (var i = 0; i < nodes.length; i++) fitBiliStage(nodes[i]);
      }, 120);
    });
  }

  /* 从 detail 返回的 article 中解析出可播放媒体 */
  function parseMedia(article) {
    var out = { video: null, audio: null, cover: null, images: [], bili: null };
    if (!article) return out;
    var images = Array.isArray(article.images) ? article.images : [];
    var files = Array.isArray(article.files) ? article.files : [];
    var i, it, type, name;

    /* 图文混排：优先按块结构中的图片顺序排布，保证封面与正文首图一致 */
    var ordered = [];
    var blocks = Array.isArray(article.blocks) ? article.blocks : [];
    if (blocks.length) {
      var byId = {};
      for (i = 0; i < images.length; i++) {
        var cand = images[i] || {};
        if (cand.assetId) byId[cand.assetId] = cand;
      }
      for (i = 0; i < blocks.length; i++) {
        var blk = blocks[i] || {};
        if (blk.type !== 'image' || !blk.assetId) continue;
        if (byId[blk.assetId]) {
          ordered.push(byId[blk.assetId]);
          delete byId[blk.assetId];
        }
      }
      for (i = 0; i < images.length; i++) {
        var rest = images[i] || {};
        if (rest.assetId && byId[rest.assetId]) ordered.push(rest);
      }
    } else {
      ordered = images;
    }

    for (i = 0; i < ordered.length; i++) {
      it = ordered[i] || {};
      if (!it.assetId) continue;
      var src = assetUrl(article.id, it.assetId, article.status);
      out.images.push({ url: src, name: it.name || '' });
    }
    if (out.images.length) out.cover = out.images[0].url;

    for (i = 0; i < files.length; i++) {
      it = files[i] || {};
      if (!it.assetId) continue;
      type = String(it.type || '').toLowerCase();
      name = String(it.name || '');
      var furl = assetUrl(article.id, it.assetId, article.status);
      if (!out.video && (type.indexOf('video/') === 0 || VIDEO_EXT.test(name))) {
        out.video = { url: furl, name: name, type: type || 'video/mp4' };
        continue;
      }
      if (!out.audio && (type.indexOf('audio/') === 0 || AUDIO_EXT.test(name))) {
        out.audio = { url: furl, name: name, type: type || 'audio/mpeg' };
      }
    }
    out.bili = biliOf(article.bili);
    if (out.bili && out.bili.cover && !out.cover) {
      out.cover = out.bili.cover;
      out.images.push({ url: out.bili.cover, name: out.bili.title || '' });
    }
    return out;
  }

  /* 列表接口（handleList）已带 video/cover 字段时，直接合成媒体，省掉一次 detail 请求；
     详情请求失败或视频条目处于待审状态也不影响首屏播放。仅有视频条目会命中，图文条目仍走 detail。 */
  function inlineMedia(item) {
    if (!item) return null;
    var out = { video: null, audio: null, cover: null, images: [], bili: null };
    /* B站条目：列表已带 bvid/封面，直接合成媒体，滚动首屏零额外请求 */
    var b = biliOf(item.bili);
    if (b) {
      out.bili = b;
      var bc = b.cover || (item.cover && item.cover.url ? item.cover.url : '');
      if (bc) {
        out.cover = bc;
        out.images.push({ url: bc, name: b.title || '' });
      }
      return out;
    }
    var v = item.video;
    if (!v || !v.url) {
      /* 纯图文条目：列表已带封面时直接出图，省掉一次 detail 往返 */
      var cov = (item.cover && item.cover.url) ? item.cover.url : '';
      if (!cov) return null;
      out.cover = cov;
      out.images.push({ url: cov, name: (item.cover && item.cover.name) || item.title || '' });
      return out;
    }
    out.video = { url: v.url, name: v.name || '', type: String(v.type || 'video/mp4') };
    if (item.cover && item.cover.url) {
      out.cover = item.cover.url;
      out.images.push({ url: out.cover, name: item.cover.name || '' });
    }
    return out;
  }

  function detailOf(id) {
    return fetch('/api/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'detail', id: id, authorId: myId() })
    }).then(function (resp) {
      return resp.json();
    }).then(function (data) {
      if (!data || !data.ok || !data.article) throw new Error('detail_fail');
      return data.article;
    });
  }

  /* ================= 组件主体 ================= */
  function Feed(opts) {
    opts = opts || {};
    this.opts = opts;
    this.items = [];
    this.nodes = {};
    this.index = 0;
    this.muted = lsGet(MUTE_KEY) !== '0';
    this.wheelLock = 0;
    this.lastTap = 0;
    this.page = 1;
    this.totalPages = 1;
    this.loadingMore = false;

    var mount = opts.mount;
    if (typeof mount === 'string') mount = d.querySelector(mount);
    if (!mount) throw new Error('CealinFeed: mount 元素不存在');
    this.mount = mount;

    this.build();
    this.bind();
  }

  Feed.prototype.build = function () {
    var page = d.createElement('div');
    page.className = 'feed-page';

    var stage = d.createElement('div');
    stage.className = 'feed-stage';

    var track = d.createElement('div');
    track.className = 'feed-track';
    track.setAttribute('tabindex', '0');

    var state = d.createElement('div');
    state.className = 'feed-state';
    state.hidden = true;

    stage.appendChild(track);
    stage.appendChild(state);
    page.appendChild(stage);
    this.mount.appendChild(page);

    this.nodes.page = page;
    this.nodes.stage = stage;
    this.nodes.track = track;
    this.nodes.state = state;

    var self = this;
    this.observer = ('IntersectionObserver' in w) ? new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var en = entries[i];
        var slide = en.target;
        if (en.isIntersecting && en.intersectionRatio >= 0.55) {
          self.activate(slide);
        } else if (!en.isIntersecting || en.intersectionRatio < 0.35) {
          self.deactivate(slide);
        }
      }
    }, { root: track, threshold: [0, 0.35, 0.55, 0.75, 1] }) : null;
  };

  Feed.prototype.bind = function () {
    var self = this;

    /* 点击：交互栏 / 播放暂停 */
    this.nodes.track.addEventListener('click', function (ev) {
      /* 右键 / 长按菜单刚弹出时，吞掉随之而来的这一次点击，避免顺手打开详情 */
      if (self.suppressUntil && Date.now() < self.suppressUntil) return;
      var btn = ev.target;
      while (btn && btn !== self.nodes.track && !btn.getAttribute('data-act')) btn = btn.parentNode;
      var slide = ev.target;
      while (slide && slide !== self.nodes.track && !slide.classList.contains('feed-slide')) slide = slide.parentNode;

      if (btn && btn !== self.nodes.track && slide) {
        self.action(btn.getAttribute('data-act'), slide, btn, ev);
        return;
      }
      if (!slide) return;
      /* 图文条目没有播放概念：单击直接进详情，和抖音图文一致；视频/音乐保持暂停切换 */
      if (slide.getAttribute('data-kind') === 'article') { self.open(self.itemOf(slide)); return; }
      self.togglePlay(slide);
    });

    /* 双击点赞 */
    this.nodes.track.addEventListener('dblclick', function (ev) {
      var slide = ev.target;
      while (slide && slide !== self.nodes.track && !slide.classList.contains('feed-slide')) slide = slide.parentNode;
      if (!slide) return;
      self.like(slide, true);
      self.beat(slide);
    });

    /* 触摸设备双击识别 */
    this.nodes.track.addEventListener('touchend', function (ev) {
      if (self.suppressUntil && Date.now() < self.suppressUntil) return;
      var now = Date.now();
      var slide = ev.target;
      while (slide && slide !== self.nodes.track && !slide.classList.contains('feed-slide')) slide = slide.parentNode;
      if (slide && now - self.lastTap < 300) {
        if (ev.target.closest && ev.target.closest('[data-act]')) { self.lastTap = 0; return; }
        self.like(slide, true);
        self.beat(slide);
        self.lastTap = 0;
        return;
      }
      self.lastTap = now;
    }, { passive: true });

    /* 右键 / 长按菜单：只有外部传入 onItemMenu 时才启用（例如「我的」页管理自己的作品） */
    if (typeof this.opts.onItemMenu === 'function') {
      var slideOf = function (target) {
        var el = target;
        while (el && el !== self.nodes.track && !(el.classList && el.classList.contains('feed-slide'))) el = el.parentNode;
        if (!el || el === self.nodes.track) return null;
        return el;
      };

      /* 桌面端：鼠标右键 */
      this.nodes.track.addEventListener('contextmenu', function (ev) {
        var slide = slideOf(ev.target);
        if (!slide) return;
        ev.preventDefault();
        self.menuAt(slide, ev.clientX, ev.clientY);
      });

      /* 移动端：长按 0.5 秒；手指移动超过 12px 视为滚动，取消长按 */
      var pressTimer = null;
      var pressX = 0;
      var pressY = 0;
      var pressSlide = null;
      var clearPress = function () {
        if (pressTimer) { w.clearTimeout(pressTimer); pressTimer = null; }
        pressSlide = null;
      };

      this.nodes.track.addEventListener('touchstart', function (ev) {
        if (!ev.touches || ev.touches.length !== 1) { clearPress(); return; }
        var slide = slideOf(ev.target);
        if (!slide) { clearPress(); return; }
        pressSlide = slide;
        pressX = ev.touches[0].clientX;
        pressY = ev.touches[0].clientY;
        if (pressTimer) w.clearTimeout(pressTimer);
        pressTimer = w.setTimeout(function () {
          pressTimer = null;
          var target = pressSlide;
          pressSlide = null;
          if (!target) return;
          self.suppressUntil = Date.now() + 900;
          self.menuAt(target, pressX, pressY);
        }, 500);
      }, { passive: true });

      this.nodes.track.addEventListener('touchmove', function (ev) {
        if (!pressTimer || !ev.touches || !ev.touches[0]) return;
        if (Math.abs(ev.touches[0].clientX - pressX) > 12 || Math.abs(ev.touches[0].clientY - pressY) > 12) clearPress();
      }, { passive: true });

      this.nodes.track.addEventListener('touchcancel', clearPress);
      this.nodes.track.addEventListener('touchend', clearPress);
    }

    /* 滚轮逐屏 */
    this.nodes.track.addEventListener('wheel', function (ev) {
      if (Math.abs(ev.deltaY) < 6) return;
      ev.preventDefault();
      var now = Date.now();
      if (now < self.wheelLock) return;
      self.wheelLock = now + 520;
      self.go(ev.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    /* 键盘上下键 / 空格 */
    d.addEventListener('keydown', function (ev) {
      if (!self.nodes.page || !self.nodes.page.isConnected) return;
      var box = self.nodes.page.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return;
      var tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (ev.target && ev.target.isContentEditable)) return;
      var k = ev.key;
      if (k === 'ArrowDown' || k === 'PageDown') { ev.preventDefault(); self.go(1); }
      else if (k === 'ArrowUp' || k === 'PageUp') { ev.preventDefault(); self.go(-1); }
      else if (k === ' ') {
        if (self.nodes.track.contains(d.activeElement)) { ev.preventDefault(); self.go(ev.shiftKey ? -1 : 1); return; }
        var actSlide = self.nodes.track.querySelector('.feed-slide.is-active');
        if (actSlide) { ev.preventDefault(); self.togglePlay(actSlide); }
      }
    });

    /* 滚动结束后补一次激活判定（部分浏览器 IO 延迟） */
    this.nodes.track.addEventListener('scroll', function () {
      if (self.scrollTimer) w.clearTimeout(self.scrollTimer);
      self.scrollTimer = w.setTimeout(function () { self.syncByScroll(); }, 160);
    });

    if (w.cealinOnLangChange) {
      w.cealinOnLangChange(function () {
        self.refreshLabels();
      });
    }
  };

  Feed.prototype.refreshLabels = function () {
    var slides = this.nodes.track.querySelectorAll('.feed-slide');
    for (var i = 0; i < slides.length; i++) this.paintLabels(slides[i], i);
  };

  Feed.prototype.kindLabel = function (kind) {
    if (kind === 'music') return T('feed.kindMusic', '音乐');
    if (kind === 'video') return T('feed.kindVideo', '视频');
    return T('feed.kindArticle', '文章');
  };

  Feed.prototype.paintLabels = function (slide, i) {
    var kind = slide.getAttribute('data-kind');
    var kp = slide.querySelector('[data-role="kind"]');
    if (kp) kp.textContent = this.kindLabel(kind);
    var mbtn = slide.querySelector('[data-act="mute"]');
    if (mbtn) {
      mbtn.innerHTML = this.muted ? SVG_MUTE : SVG_SOUND;
      mbtn.setAttribute('aria-label', this.muted ? T('feed.unmute', '打开声音') : T('feed.mute', '静音'));
      mbtn.title = mbtn.getAttribute('aria-label');
    }
    var likeBtn = slide.querySelector('[data-act="like"] span');
    if (likeBtn) likeBtn.textContent = fmtCount(this.likeCount(slide.getAttribute('data-id')));
    var cmt = slide.querySelector('[data-act="comment"] span');
    if (cmt) cmt.textContent = fmtCount(this.commentCount(slide.getAttribute('data-id')));
    var fav = slide.querySelector('[data-act="fav"] span');
    if (fav) fav.textContent = T('feed.fav', '收藏');
    var shr = slide.querySelector('[data-act="share"] span');
    if (shr) shr.textContent = T('feed.share', '分享');
  };

  Feed.prototype.itemById = function (id) {
    for (var i = 0; i < this.items.length; i++) {
      if (String(this.items[i].id) === String(id)) return this.items[i];
    }
    return null;
  };

  /* 点赞数以服务端返回的 likes 为准（列表与详情接口都会回传） */
  Feed.prototype.likeCount = function (id) {
    var item = this.itemById(id);
    return item ? num(item.likes) : 0;
  };

  Feed.prototype.commentCount = function (id) {
    var item = this.itemById(id);
    return item ? num(item.comments) : 0;
  };

  Feed.prototype.viewsOf = function (id) {
    var item = this.itemById(id);
    return item ? num(item.views) : 0;
  };

  /* 只重画当前屏的交互栏计数，避免整轨重绘 */
  Feed.prototype.repaintOne = function (slide) {
    if (!slide) return;
    this.paintLabels(slide, this.indexOfNode(slide));
  };

  Feed.prototype.slideHtml = function (it, i) {
    var kind = it.kind || 'article';
    /* 服务端返回 liked 时以服务端为准，避免换设备后本地状态不一致 */
    if (it.liked === true || it.liked === false) lsSet(LIKE_KEY + it.id, it.liked ? '1' : '0');
    var tags = Array.isArray(it.tags) ? it.tags : [];
    var tagHtml = '';
    for (var k = 0; k < tags.length && k < 4; k++) {
      tagHtml += '<button type="button" class="b-tag" data-act="tag" data-tag="' + esc(tags[k]) + '">#' + esc(tags[k]) + '</button>';
    }
    var author = it.authorName || T('common.anonymous', '匿名');
    var first = String(author).slice(0, 1).toUpperCase();
    var metaBits = [];
    if (it.createdAt) metaBits.push('<span>' + esc(fmtDate(it.createdAt)) + '</span>');
    if (it.views) metaBits.push('<span class="dot">·</span><span>' + esc(T('feed.views', it.views + ' 次阅读', { n: it.views })) + '</span>');
    var dm = it.authorId
      ? '<button type="button" class="rail-dot" data-act="dm" aria-label="' + esc(T('feed.dm', '私信')) + '" title="' + esc(T('feed.dm', '私信')) + '">+</button>'
      : '';
    var follow = (this.opts.showFollow && it.authorId)
      ? '<button type="button" class="rail-dot rail-follow" data-act="follow" aria-label="' + esc(T('feed.follow', '关注')) + '" title="' + esc(T('feed.follow', '关注')) + '">+</button>'
      : '';

    return ''
      + '<section class="feed-slide" data-id="' + esc(it.id) + '" data-kind="' + esc(kind) + '">'
      + '  <div class="feed-media" data-role="media"></div>'
      + '  <div class="feed-shade"></div>'
      + '  <div class="feed-searchbar">'
      + '    <div class="fs-input" data-act="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.4"/><path d="M15.6 15.6 21 21"/></svg><span>' + esc(T('feed.searchHint', '搜索你感兴趣的内容')) + '</span></div>'
      + '    <button type="button" class="fs-live" data-act="live" aria-label="直播"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 8.5a11 11 0 0 1 0 7M20 8.5a11 11 0 0 1 0 7M7 11a6 6 0 0 1 0 3M17 11a6 6 0 0 1 0 3M12 12h.01"/></svg></button>'
      + '  </div>'
      + '  <div class="feed-top">'
      + '    <div class="top-left">'
      + '      <span class="feed-pill gold" data-role="kind">' + esc(this.kindLabel(kind)) + '</span>'
      + '    </div>'
      + '    <div class="top-right">'
      + '      <button type="button" class="feed-icon-btn" data-act="mute"></button>'
      + '      <button type="button" class="feed-icon-btn" data-act="close">' + SVG_CLOSE + '</button>'
      + '    </div>'
      + '  </div>'
      + '  <div class="feed-play-hint">' + SVG_PLAY + '</div>'
      + '  <div class="feed-bottom">'
      + '    <div class="b-author"' + (it.authorId ? ' data-act="author" role="button" tabindex="0"' : '') + '><span>' + esc(author) + '</span>' + (it.official ? '<span class="b-crown">' + esc(T('feed.official', '官方')) + '</span>' : '') + '</div>'
      + '    <div class="b-title" data-act="open">' + esc(it.title || T('mc.untitled', '未命名')) + '</div>'
      + '    <div class="b-desc">' + esc(it.summary || '') + '</div>'
      + (tagHtml ? '<div class="b-tags">' + tagHtml + '</div>' : '')
      + (metaBits.length ? '<div class="b-meta">' + metaBits.join('') + '</div>' : '')
      + '  </div>'
      + '  <div class="feed-rail">'
      + '    <button type="button" class="rail-avatar" data-act="author" title="' + esc(author) + '">' + esc(first) + '</button>'
      + '    ' + dm + follow
      + '    <button type="button" class="rail-btn like" data-act="like" aria-label="' + esc(T('feed.like', '点赞')) + '">' + SVG_HEART_LINE + '<span></span></button>'
      + '    <button type="button" class="rail-btn comment" data-act="comment" aria-label="' + esc(T('feed.comment', '评论')) + '">' + SVG_COMMENT + '<span></span></button>'
      + '    <button type="button" class="rail-btn fav" data-act="fav" aria-label="' + esc(T('feed.fav', '收藏')) + '">' + SVG_STAR + '<span></span></button>'
      + '    <button type="button" class="rail-btn share" data-act="share" aria-label="' + esc(T('feed.share', '分享')) + '">' + SVG_SHARE + '<span></span></button>'
      + '  </div>'
      + '  <div class="feed-heart">' + SVG_HEART + '</div>'
      + '</section>';
  };

  Feed.prototype.render = function (items, meta) {
    meta = meta || {};
    this.items = Array.isArray(items) ? items : [];
    this.page = meta.page || 1;
    this.totalPages = meta.totalPages || 1;
    var html = '';
    for (var i = 0; i < this.items.length; i++) html += this.slideHtml(this.items[i], i);
    this.nodes.track.innerHTML = html;

    if (this.observer) this.observer.disconnect();
    var slides = this.nodes.track.querySelectorAll('.feed-slide');
    for (var j = 0; j < slides.length; j++) {
      if (this.observer) this.observer.observe(slides[j]);
      this.paintLabels(slides[j], j);
      this.paintState(slides[j]);
    }

    if (!this.items.length) {
      this.showState(this.opts.emptyText || T('feed.empty', '这里还没有内容'));
    } else {
      this.hideState();
      this.nodes.track.scrollTop = 0;
      var startAt = (meta && typeof meta.startAt === 'number') ? Math.floor(meta.startAt) : 0;
      if (slides.length) {
        if (startAt > 0 && startAt < slides.length) {
          var target = slides[startAt];
          var self = this;
          var jump = function () {
            var track = self.nodes.track;
            var top = 0;
            if (target.offsetTop) top = target.offsetTop;
            if (!top) {
              var per = track.clientHeight || 0;
              if (!per && slides.length) per = (track.scrollHeight || 0) / slides.length;
              top = per * startAt;
            }
            var prev = track.style.scrollBehavior;
            track.style.scrollBehavior = 'auto';
            track.scrollTop = top;
            track.style.scrollBehavior = prev;
            self.activate(target);
          };
          jump();
          if (window.requestAnimationFrame) window.requestAnimationFrame(jump);
        } else {
          this.activate(slides[0]);
        }
      }
    }
  };

  Feed.prototype.append = function (items) {
    if (!Array.isArray(items) || !items.length) return;
    var start = this.items.length;
    var frag = d.createElement('div');
    var html = '';
    for (var i = 0; i < items.length; i++) {
      this.items.push(items[i]);
      html += this.slideHtml(items[i], start + i);
    }
    frag.innerHTML = html;
    while (frag.firstChild) this.nodes.track.appendChild(frag.firstChild);

    var slides = this.nodes.track.querySelectorAll('.feed-slide');
    for (var j = start; j < slides.length; j++) {
      if (this.observer) this.observer.observe(slides[j]);
      this.paintState(slides[j]);
    }
    /* 总数变化，刷新所有进度提示 */
    for (var k = 0; k < slides.length; k++) this.paintLabels(slides[k], k);
  };

  Feed.prototype.paintState = function (slide) {
    var id = slide.getAttribute('data-id');
    var likeBtn = slide.querySelector('[data-act="like"]');
    if (likeBtn) {
      if (lsGet(LIKE_KEY + id) === '1') { likeBtn.className = 'rail-btn like on'; likeBtn.innerHTML = SVG_HEART + '<span></span>'; }
      else { likeBtn.className = 'rail-btn like'; likeBtn.innerHTML = SVG_HEART_LINE + '<span></span>'; }
    }
    var favBtn = slide.querySelector('[data-act="fav"]');
    if (favBtn) {
      if (lsGet(FAV_KEY + id) === '1') { favBtn.className = 'rail-btn fav on'; favBtn.innerHTML = SVG_STAR_FILL + '<span></span>'; }
      else { favBtn.className = 'rail-btn fav'; favBtn.innerHTML = SVG_STAR + '<span></span>'; }
    }
    this.paintLabels(slide, this.indexOfNode(slide));
  };

  Feed.prototype.indexOfNode = function (slide) {
    var nodes = this.nodes.track.querySelectorAll('.feed-slide');
    for (var i = 0; i < nodes.length; i++) if (nodes[i] === slide) return i;
    return 0;
  };

  /* ---------- 媒体构建 ---------- */
  Feed.prototype.buildMedia = function (slide) {
    if (slide.getAttribute('data-loaded') === '1') return;
    slide.setAttribute('data-loaded', 'loading');

    var id = slide.getAttribute('data-id');
    var kind = slide.getAttribute('data-kind');
    var mediaEl = slide.querySelector('[data-role="media"]');
    var self = this;
    var item = null;
    for (var i = 0; i < this.items.length; i++) if (String(this.items[i].id) === String(id)) item = this.items[i];

    function paint(media) {
      slide.setAttribute('data-loaded', '1');

      /* B站条目：先渲染封面 + 播放键，点按时才注入官方外链播放器（避免滚动时堆叠 iframe） */
      var biliMeta = kind === 'music' ? null : biliOf(media.bili);
      if (biliMeta) {
        mediaEl.style.overflow = 'hidden';
        var stage = d.createElement('div');
        stage.className = 'feed-bili';
        stage.setAttribute('data-role', 'bili');
        if (biliMeta.cover) {
          var bimg = d.createElement('img');
          bimg.className = 'feed-bili-cover';
          bimg.src = biliMeta.cover;
          bimg.alt = biliMeta.title || (item && item.title) || '';
          bimg.setAttribute('referrerpolicy', 'no-referrer');
          bimg.setAttribute('loading', 'lazy');
          stage.appendChild(bimg);
        }
        var bmask = d.createElement('div');
        bmask.className = 'feed-bili-mask';
        stage.appendChild(bmask);
        var bplay = d.createElement('div');
        bplay.className = 'feed-bili-play';
        bplay.innerHTML = SVG_PLAY;
        stage.appendChild(bplay);
        var bbadge = d.createElement('div');
        bbadge.className = 'feed-bili-badge';
        bbadge.textContent = T('feed.bili', 'B站');
        stage.appendChild(bbadge);
        mediaEl.appendChild(stage);
        return;
      }

      var isMusic = (kind === 'music') || (!media.video && media.audio);
      if (kind === 'video' && !media.video && media.audio) isMusic = false;

      if (media.video && !isMusic) {
        var v = d.createElement('video');
        v.src = media.video.url;
        v.loop = true;
        v.muted = true;
        v.playsInline = true;
        v.setAttribute('playsinline', '');
        v.setAttribute('webkit-playsinline', '');
        v.setAttribute('preload', 'metadata');
        if (media.cover) v.poster = media.cover;
        mediaEl.appendChild(v);
        if (slide.classList.contains('is-active')) self.playMedia(slide);
        return;
      }

      if (isMusic) {
        var wrap = d.createElement('div');
        wrap.className = 'feed-music';
        var disc = d.createElement('div');
        disc.className = 'feed-disc';
        if (media.cover) {
          var im = d.createElement('img');
          im.src = media.cover;
          im.alt = '';
          disc.appendChild(im);
        } else {
          disc.innerHTML = '<div class="disc-fallback">MUSIC</div>';
        }
        var wave = d.createElement('div');
        wave.className = 'feed-wave';
        var bars = '';
        for (var k = 0; k < 26; k++) bars += '<span></span>';
        wave.innerHTML = bars;
        wrap.appendChild(disc);
        wrap.appendChild(wave);
        if (media.audio) {
          var a = d.createElement('audio');
          a.src = media.audio.url;
          a.loop = true;
          a.muted = true;
          a.setAttribute('preload', 'metadata');
          wrap.appendChild(a);
        }
        mediaEl.appendChild(wrap);

        /* 音符迹：把封面作为底部模糊背景 */
        if (media.cover) {
          var bg = d.createElement('div');
          bg.style.position = 'absolute';
          bg.style.inset = '0';
          bg.style.backgroundImage = 'url("' + media.cover.replace(/"/g, '%22') + '")';
          bg.style.backgroundSize = 'cover';
          bg.style.backgroundPosition = 'center';
          bg.style.filter = 'blur(28px) brightness(0.45)';
          bg.style.transform = 'scale(1.2)';
          bg.style.zIndex = '-1';
          mediaEl.insertBefore(bg, mediaEl.firstChild);
          mediaEl.style.overflow = 'hidden';
        }
        if (slide.classList.contains('is-active')) self.playMedia(slide);
        return;
      }

      /* 图文：封面大图或绘制兜底 */
      if (media.cover) {
        var cover = d.createElement('img');
        cover.className = 'feed-cover-img';
        cover.src = media.cover;
        cover.alt = (item && item.title) || '';
        mediaEl.appendChild(cover);
      } else {
        var fb = d.createElement('div');
        fb.className = 'feed-fallback';
        fb.innerHTML = '<span class="fb-glyph">' + esc(String((item && item.title) || 'CEALIN').slice(0, 2)) + '</span>';
        mediaEl.appendChild(fb);
      }
    }

    function fail() {
      slide.setAttribute('data-loaded', '1');
      var fb2 = d.createElement('div');
      fb2.className = 'feed-fallback';
      fb2.innerHTML = '<span class="fb-glyph">' + esc(String((item && item.title) || 'CEALIN').slice(0, 2)) + '</span>';
      mediaEl.appendChild(fb2);
    }

    if (item && item._media) { paint(item._media); return; }

    /* 视频条目：列表已给出播放地址与封面，直接渲染，不再等 detail 往返 */
    var inline = inlineMedia(item);
    if (inline) { if (item) item._media = inline; paint(inline); return; }

    var loader = (typeof this.opts.fetchMedia === 'function')
      ? this.opts.fetchMedia(item)
      : detailOf(id).then(function (art) { return parseMedia(art); });

    loader.then(function (media) {
      if (item) item._media = media;
      paint(media || { video: null, audio: null, cover: null, images: [] });
    }).catch(function () { fail(); });
  };

  Feed.prototype.playMedia = function (slide) {
    var v = slide.querySelector('video');
    if (v) {
      v.muted = this.muted;
      var p = v.play();
      if (p && p.catch) p.catch(function () { slide.classList.add('is-paused'); });
      slide.classList.remove('is-paused');
      return;
    }
    var a = slide.querySelector('audio');
    if (a) {
      a.muted = this.muted;
      var pa = a.play();
      if (pa && pa.catch) pa.catch(function () { slide.classList.add('is-paused'); });
      slide.classList.remove('is-paused');
    }
  };

  Feed.prototype.pauseMedia = function (slide) {
    /* B站播放器跨域无法暂停：离开该屏时卸载 iframe，回到封面态，避免后台串音 */
    var bstage = slide.querySelector('.feed-bili.is-mounted');
    if (bstage) {
      var bframe = bstage.querySelector('iframe');
      if (bframe && bframe.parentNode) bframe.parentNode.removeChild(bframe);
      bstage.removeAttribute('data-mounted');
      bstage.classList.remove('is-mounted');
    }
    var v = slide.querySelector('video');
    if (v && !v.paused) v.pause();
    var a = slide.querySelector('audio');
    if (a && !a.paused) a.pause();
  };

  /* 用户手势触发：注入 B站官方播放器（autoplay=1 属于显式点击播放，不算自动播放） */
  Feed.prototype.mountBili = function (slide, stage) {
    if (!slide || !stage) return;
    if (stage.getAttribute('data-mounted') === '1') return;
    var id = slide.getAttribute('data-id');
    var item = null;
    for (var i = 0; i < this.items.length; i++) if (String(this.items[i].id) === String(id)) item = this.items[i];
    var b = biliOf(item && item.bili) || (item && item._media ? biliOf(item._media.bili) : null);
    if (!b) return;
    stage.setAttribute('data-mounted', '1');
    stage.classList.add('is-mounted');
    stage.appendChild(biliIframeEl(b, true));
    slide.classList.remove('is-paused');
    bindBiliResize();
    fitBiliStage(stage);
  };

  Feed.prototype.togglePlay = function (slide) {
    var bstage = slide.querySelector('[data-role="bili"]');
    if (bstage) { this.mountBili(slide, bstage); return; }
    var v = slide.querySelector('video');
    var a = slide.querySelector('audio');
    if (!v && !a) return;
    if (v) {
      if (v.paused) { this.playMedia(slide); } else { v.pause(); slide.classList.add('is-paused'); }
      return;
    }
    if (a) {
      if (a.paused) { this.playMedia(slide); } else { a.pause(); slide.classList.add('is-paused'); }
    }
  };

  Feed.prototype.activate = function (slide) {
    if (!slide) return;
    if (this.current && this.current !== slide) this.deactivate(this.current);
    this.current = slide;
    slide.classList.add('is-active');
    var nodes = this.nodes.track.querySelectorAll('.feed-slide');
    this.index = this.indexOfNode(slide);
    /* 预加载相邻屏媒体 */
    this.buildMedia(slide);
    if (nodes[this.index + 1]) this.buildMedia(nodes[this.index + 1]);
    this.playMedia(slide);
    this.maybeLoadMore();
  };

  Feed.prototype.deactivate = function (slide) {
    if (!slide) return;
    slide.classList.remove('is-active');
    this.pauseMedia(slide);
  };

  Feed.prototype.syncByScroll = function () {
    var track = this.nodes.track;
    var h = track.clientHeight || 1;
    var idx = Math.round(track.scrollTop / h);
    var slides = track.querySelectorAll('.feed-slide');
    if (slides[idx]) this.activate(slides[idx]);
  };

  Feed.prototype.go = function (delta) {
    var track = this.nodes.track;
    var slides = track.querySelectorAll('.feed-slide');
    if (!slides.length) return;
    var idx = this.index + delta;
    if (idx < 0) idx = 0;
    if (idx > slides.length - 1) {
      if (this.opts.loadMore && this.page < this.totalPages) this.maybeLoadMore(true);
      idx = slides.length - 1;
      if (this.index === idx) return;
    }
    track.scrollTo({ top: idx * (track.clientHeight || 1), behavior: 'smooth' });
    this.activate(slides[idx]);
  };

  Feed.prototype.maybeLoadMore = function (force) {
    if (!this.opts.loadMore || this.loadingMore) return;
    if (!force && this.index < this.items.length - 2) return;
    if (this.page >= this.totalPages) return;
    this.loadingMore = true;
    var self = this;
    var next = this.page + 1;
    Promise.resolve(this.opts.loadMore(next)).then(function (res) {
      self.loadingMore = false;
      if (!res) return;
      if (res.page) self.page = res.page;
      if (res.totalPages) self.totalPages = res.totalPages;
      if (res.items && res.items.length) self.append(res.items);
    }).catch(function () { self.loadingMore = false; });
  };

  /* ---------- 交互 ---------- */
  /* 点赞：游客先过登录拦截；登录后本地先乐观切换，再以服务端 likes 回填
   * force=true 为双击/双击动画路径，只允许「点赞」不允许取消 */
  Feed.prototype.like = function (slide, force) {
    if (!slide) return;
    var id = slide.getAttribute('data-id');
    var item = this.itemById(id);
    var on = lsGet(LIKE_KEY + id) === '1';
    var want = force ? true : !on;
    if (want === on) return;                    // 双击已赞：外层已播动画，不重复请求

    if (!needLogin('like')) return;              // 未登录：只弹浮层，状态与计数都不动

    var self = this;
    var prevLikes = item ? num(item.likes) : 0;
    lsSet(LIKE_KEY + id, want ? '1' : '0');
    if (item) item.likes = Math.max(prevLikes + (want ? 1 : -1), 0);
    this.paintState(slide);

    apiPost({ action: want ? 'like' : 'unlike', id: id, userId: myId() }).then(function (data) {
      if (!data || !data.ok) throw new Error((data && data.error) || 'like_fail');
      if (item) item.likes = num(data.likes);
      self.repaintOne(slide);
      if (typeof self.opts.onLike === 'function') self.opts.onLike(item, slide);
    }).catch(function () {
      lsSet(LIKE_KEY + id, on ? '1' : '0');    // 失败回滚
      if (item) item.likes = prevLikes;
      self.paintState(slide);
      self.toast(T('feed.likeFail', '点赞失败，请稍后重试'));
    });
  };

  Feed.prototype.beat = function (slide) {
    var heart = slide.querySelector('.feed-heart');
    if (!heart) return;
    heart.classList.remove('beat');
    void heart.offsetWidth;
    heart.classList.add('beat');
    w.setTimeout(function () { heart.classList.remove('beat'); }, 1000);
  };

  Feed.prototype.itemOf = function (slide) {
    var id = slide ? slide.getAttribute('data-id') : '';
    for (var i = 0; i < this.items.length; i++) if (String(this.items[i].id) === String(id)) return this.items[i];
    return null;
  };

  /* 右键 / 长按触发：把命中的条目与屏幕坐标交给外部菜单层 */
  Feed.prototype.menuAt = function (slide, x, y) {
    var item = this.itemOf(slide);
    if (!item) return;
    try {
      this.opts.onItemMenu(item, { x: Number(x) || 0, y: Number(y) || 0 });
    } catch (err) { /* 外部菜单异常不影响列表本身 */ }
  };

  Feed.prototype.open = function (item) {
    if (!item) return;
    if (typeof this.opts.onOpen === 'function') { this.opts.onOpen(item); return; }
    w.location.href = 'article.html?id=' + encodeURIComponent(item.id);
  };

  Feed.prototype.toast = function (msg) {
    var t = this.nodes.page.querySelector('.feed-toast');
    if (!t) {
      t = d.createElement('div');
      t.className = 'feed-toast';
      t.style.cssText = 'position:absolute;left:50%;bottom:72px;transform:translateX(-50%);z-index:60;'
        + 'padding:8px 16px;border-radius:999px;background:rgba(0,0,0,0.72);color:#fff;font-size:12px;'
        + 'letter-spacing:0.08em;pointer-events:none;transition:opacity 0.3s ease;opacity:0;white-space:nowrap;';
      this.nodes.stage.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    w.clearTimeout(this.toastTimer);
    this.toastTimer = w.setTimeout(function () { t.style.opacity = '0'; }, 1800);
  };

  Feed.prototype.action = function (act, slide, btn) {
    var item = this.itemOf(slide);
    if (act === 'like') { this.like(slide, false); return; }
    if (act === 'fav') {
      if (!needLogin('fav')) return;
      var id = slide.getAttribute('data-id');
      var on = lsGet(FAV_KEY + id) === '1';
      lsSet(FAV_KEY + id, on ? '0' : '1');
      this.paintState(slide);
      this.toast(on ? T('feed.favOff', '已取消收藏') : T('feed.favOn', '已收藏'));
      if (typeof this.opts.onFav === 'function') this.opts.onFav(item, !on);
      return;
    }
    if (act === 'share') {
      var self = this;
      var url = w.location.origin && w.location.origin !== 'null'
        ? (w.location.origin + w.location.pathname.replace(/[^/]*$/, '') + 'article.html?id=' + encodeURIComponent(slide.getAttribute('data-id')))
        : w.location.href;
      if (typeof this.opts.onShare === 'function') { this.opts.onShare(item, url); return; }
      if (navigator.share) {
        navigator.share({ title: (item && item.title) || 'Cealin', url: url }).catch(function () { });
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          self.toast(T('feed.shareDone', '链接已复制'));
        }).catch(function () { self.toast(T('feed.shareFail', '复制失败')); });
      } else {
        self.toast(url);
      }
      return;
    }
    if (act === 'comment') {
      if (typeof this.opts.onComment === 'function') { this.opts.onComment(item); return; }
      this.openComments(item, slide);
      return;
    }
    /* 点头像 / 作者名：进该用户的抖音式主页，不再跳设置页 */
    if (act === 'author') {
      if (!item || !item.authorId) { this.toast(T('profile.noAuthor', '该内容没有作者信息')); return; }
      w.location.href = 'profile.html?id=' + encodeURIComponent(item.authorId);
      return;
    }
    if (act === 'open') { this.open(item); return; }
    /* 点话题：进独立话题聚合页（话题广场 + 该话题内容流 + 跟拍入口） */
    if (act === 'tag') {
      var tagName = btn ? (btn.getAttribute('data-tag') || '') : '';
      if (!tagName) return;
      w.location.href = 'topic.html?tag=' + encodeURIComponent(tagName);
      return;
    }
    if (act === 'follow') {
      if (!needLogin('follow')) return;
      if (typeof this.opts.onFollow === 'function') { this.opts.onFollow(item, btn); return; }
      if (btn) { btn.textContent = '\u2713'; btn.className = 'rail-dot rail-follow on'; }
      this.toast(T('feed.followed', '\u5df2\u5173\u6ce8'));
      return;
    }
    if (act === 'dm') {
      if (!needLogin('dm')) return;
      if (item && item.authorId) w.location.href = 'dm.html?peer=' + encodeURIComponent(item.authorId);
      return;
    }
    if (act === 'mute') {
      this.muted = !this.muted;
      lsSet(MUTE_KEY, this.muted ? '1' : '0');
      var slides = this.nodes.track.querySelectorAll('.feed-slide');
      for (var i = 0; i < slides.length; i++) {
        var v = slides[i].querySelector('video');
        if (v) v.muted = this.muted;
        var a = slides[i].querySelector('audio');
        if (a) a.muted = this.muted;
        if (slides[i] === slide) this.paintLabels(slides[i], i);
      }
      this.toast(this.muted ? T('feed.muted', '已静音') : T('feed.sounded', '声音已开启'));
      return;
    }
    /* 搜索：跳到独立搜索页（抖音顶部搜索入口） */
    if (act === 'search') {
      w.location.href = 'search.html';
      return;
    }
    /* 直播：提示暂未开放 */
    if (act === 'live') {
      this.toast(T('feed.liveSoon', '直播功能即将上线'));
      return;
    }
    if (act === 'close') {
      if (typeof this.opts.onClose === 'function') this.opts.onClose();
      else w.history.length > 1 ? w.history.back() : (w.location.href = 'index.html');
      return;
    }
  };

  Feed.prototype.showState = function (text) {
    this.nodes.state.hidden = false;
    this.nodes.state.innerHTML = '<span class="st-glyph">◍</span><span>' + esc(text) + '</span>';
  };

  Feed.prototype.hideState = function () {
    this.nodes.state.hidden = true;
    this.nodes.state.innerHTML = '';
  };

  Feed.prototype.destroy = function () {
    if (this.observer) this.observer.disconnect();
    if (this.nodes.page && this.nodes.page.parentNode) this.nodes.page.parentNode.removeChild(this.nodes.page);
  };

  /* ---------- 评论抽屉（抖音式：移动端底部滑出，桌面端右侧滑出） ---------- */
  var CMT_STYLE_ID = 'cealinCmtStyle';
  var CMT_MASK_ID = 'cealinCmtMask';
  var cmtUi = null;

  function ensureCmtStyle() {
    if (d.getElementById(CMT_STYLE_ID)) return;
    var css = ''
      + '#' + CMT_MASK_ID + '{position:fixed;inset:0;z-index:9960;display:none;background:rgba(0,0,0,.5);'
      + 'opacity:0;transition:opacity .22s ease;}'
      + '#' + CMT_MASK_ID + '.is-open{display:block;opacity:1;}'
      + '#' + CMT_MASK_ID + ' .cmt-panel{position:absolute;display:flex;flex-direction:column;'
      + 'left:0;right:0;bottom:0;height:68vh;max-height:640px;box-sizing:border-box;'
      + 'background:linear-gradient(180deg,#16191f 0%,#0d1116 100%);color:#f2ece0;'
      + 'border-radius:18px 18px 0 0;border-top:1px solid rgba(217,178,95,.22);'
      + 'box-shadow:0 -18px 48px rgba(0,0,0,.55);transform:translateY(100%);'
      + 'transition:transform .26s cubic-bezier(.22,.68,.32,1);font-family:inherit;}'
      + '#' + CMT_MASK_ID + '.is-open .cmt-panel{transform:translateY(0);}'
      + '#' + CMT_MASK_ID + ' .cmt-head{display:flex;align-items:center;justify-content:space-between;'
      + 'padding:14px 16px 10px;border-bottom:1px solid rgba(242,236,224,.08);}'
      + '#' + CMT_MASK_ID + ' .cmt-title{font-size:14px;font-weight:600;letter-spacing:.03em;}'
      + '#' + CMT_MASK_ID + ' .cmt-close{width:30px;height:30px;display:flex;align-items:center;'
      + 'justify-content:center;border:0;background:transparent;color:rgba(242,236,224,.7);cursor:pointer;}'
      + '#' + CMT_MASK_ID + ' .cmt-close svg{width:18px;height:18px;}'
      + '#' + CMT_MASK_ID + ' .cmt-list{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;'
      + 'padding:6px 16px 12px;}'
      + '#' + CMT_MASK_ID + ' .cmt-tip{padding:36px 0;text-align:center;font-size:13px;'
      + 'color:rgba(242,236,224,.45);}'
      + '#' + CMT_MASK_ID + ' .cmt-item{display:flex;gap:10px;padding:12px 0;'
      + 'border-bottom:1px solid rgba(242,236,224,.05);}'
      + '#' + CMT_MASK_ID + ' .cmt-ava{flex:0 0 32px;width:32px;height:32px;border-radius:50%;'
      + 'display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;'
      + 'color:#1a1408;background:linear-gradient(140deg,#e8c777,#c99a3e);}'
      + '#' + CMT_MASK_ID + ' .cmt-main{flex:1;min-width:0;}'
      + '#' + CMT_MASK_ID + ' .cmt-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}'
      + '#' + CMT_MASK_ID + ' .cmt-name{font-size:12.5px;color:rgba(242,236,224,.86);font-weight:500;}'
      + '#' + CMT_MASK_ID + ' .cmt-badge{font-size:10px;line-height:1;padding:3px 5px;border-radius:4px;'
      + 'color:#1a1408;background:linear-gradient(140deg,#e8c777,#c99a3e);}'
      + '#' + CMT_MASK_ID + ' .cmt-time{font-size:11px;color:rgba(242,236,224,.38);}'
      + '#' + CMT_MASK_ID + ' .cmt-text{margin-top:5px;font-size:13.5px;line-height:1.62;'
      + 'color:rgba(242,236,224,.9);word-break:break-word;white-space:pre-wrap;}'
      + '#' + CMT_MASK_ID + ' .cmt-item.is-author{background:rgba(217,178,95,.055);'
      + 'margin:0 -16px;padding:12px 16px;}'
      + '#' + CMT_MASK_ID + ' .cmt-item.is-author .cmt-name{color:#e8c777;}'
      + '#' + CMT_MASK_ID + ' .cmt-foot{display:flex;align-items:center;gap:8px;'
      + 'padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));'
      + 'border-top:1px solid rgba(242,236,224,.08);background:rgba(10,12,16,.9);}'
      + '#' + CMT_MASK_ID + ' .cmt-input{flex:1;min-width:0;padding:11px 14px;border-radius:999px;'
      + 'border:1px solid rgba(242,236,224,.14);background:rgba(255,255,255,.05);'
      + 'color:#f2ece0;font-size:13.5px;font-family:inherit;outline:none;}'
      + '#' + CMT_MASK_ID + ' .cmt-input:focus{border-color:rgba(217,178,95,.5);}'
      + '#' + CMT_MASK_ID + ' .cmt-send{flex:0 0 auto;padding:10px 18px;border:0;border-radius:999px;'
      + 'font-size:13.5px;font-weight:600;color:#1a1408;cursor:pointer;'
      + 'background:linear-gradient(140deg,#e8c777,#c99a3e);}'
      + '#' + CMT_MASK_ID + ' .cmt-send[disabled]{opacity:.55;cursor:default;}'
      + '#' + CMT_MASK_ID + ' .cmt-toast{position:absolute;left:50%;bottom:84px;transform:translateX(-50%);'
      + 'padding:7px 14px;border-radius:999px;background:rgba(0,0,0,.78);font-size:12px;'
      + 'color:#fff;opacity:0;transition:opacity .25s ease;pointer-events:none;white-space:nowrap;}'
      + '@media (min-width:860px){'
      + '#' + CMT_MASK_ID + ' .cmt-panel{left:auto;right:0;top:0;bottom:0;height:auto;max-height:none;'
      + 'width:380px;border-radius:0;border-top:0;border-left:1px solid rgba(217,178,95,.22);'
      + 'transform:translateX(100%);}'
      + '#' + CMT_MASK_ID + '.is-open .cmt-panel{transform:translateX(0);}}'
      + '@media (prefers-reduced-motion:reduce){'
      + '#' + CMT_MASK_ID + ',' + '#' + CMT_MASK_ID + ' .cmt-panel{transition:none;}}';

    var st = d.createElement('style');
    st.id = CMT_STYLE_ID;
    st.type = 'text/css';
    st.appendChild(d.createTextNode(css));
    (d.head || d.documentElement).appendChild(st);
  }

  function cmtItemHtml(c, authorId) {
    var isAuthor = authorId && String(c.uid || '') === String(authorId);
    var name = c.name || T('common.anonymous', '匿名');
    var first = String(name).slice(0, 1).toUpperCase();
    return ''
      + '<div class="cmt-item' + (isAuthor ? ' is-author' : '') + '">'
      + '  <div class="cmt-ava">' + esc(first) + '</div>'
      + '  <div class="cmt-main">'
      + '    <div class="cmt-row">'
      + '      <span class="cmt-name">' + esc(name) + '</span>'
      + (isAuthor ? '<span class="cmt-badge">' + esc(T('cmt.author', '作者')) + '</span>' : '')
      + '      <span class="cmt-time">' + esc(timeLabel(c.at)) + '</span>'
      + '    </div>'
      + '    <div class="cmt-text">' + esc(c.text) + '</div>'
      + '  </div>'
      + '</div>';
  }

  function cmtToast(ui, msg) {
    if (!ui || !ui.toast) return;
    ui.toast.textContent = msg;
    ui.toast.style.opacity = '1';
    w.clearTimeout(ui.toastTimer);
    ui.toastTimer = w.setTimeout(function () { ui.toast.style.opacity = '0'; }, 1800);
  }

  function buildCmtUi() {
    if (cmtUi) return cmtUi;
    ensureCmtStyle();

    var mask = d.getElementById(CMT_MASK_ID);
    if (!mask) {
      mask = d.createElement('div');
      mask.id = CMT_MASK_ID;
      mask.innerHTML = ''
        + '<div class="cmt-panel" role="dialog" aria-modal="true">'
        + '  <div class="cmt-head">'
        + '    <span class="cmt-title"></span>'
        + '    <button type="button" class="cmt-close" aria-label="' + esc(T('cmt.close', '关闭')) + '">' + SVG_CLOSE + '</button>'
        + '  </div>'
        + '  <div class="cmt-list"></div>'
        + '  <div class="cmt-toast"></div>'
        + '  <div class="cmt-foot">'
        + '    <input class="cmt-input" type="text" maxlength="500" autocomplete="off">'
        + '    <button type="button" class="cmt-send"></button>'
        + '  </div>'
        + '</div>';
      d.body.appendChild(mask);
    }

    cmtUi = {
      mask: mask,
      title: mask.querySelector('.cmt-title'),
      list: mask.querySelector('.cmt-list'),
      input: mask.querySelector('.cmt-input'),
      send: mask.querySelector('.cmt-send'),
      close: mask.querySelector('.cmt-close'),
      toast: mask.querySelector('.cmt-toast'),
      item: null,
      slide: null,
      feed: null,
      authorId: '',
      sending: false,
      page: 1,
      totalPages: 1
    };

    cmtUi.close.addEventListener('click', closeComments);
    mask.addEventListener('click', function (ev) {
      if (ev.target === mask) closeComments();
    });
    d.addEventListener('keydown', function (ev) {
      if ((ev.key === 'Escape' || ev.keyCode === 27) && mask.classList.contains('is-open')) closeComments();
    });

    // 未登录点输入框：不进入输入态，直接弹登录浮层
    cmtUi.input.addEventListener('focus', function () {
      if (!needLogin('comment')) { try { cmtUi.input.blur(); } catch (e) { /* 忽略 */ } }
    });

    // 已聚焦状态下再次点击输入框也要弹浮层（focus 不会重复触发）
    cmtUi.input.addEventListener('click', function () {
      if (!needLogin('comment')) { try { cmtUi.input.blur(); } catch (e) { /* 忽略 */ } }
    });

    cmtUi.input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.keyCode === 13) { ev.preventDefault(); submitComment(); }
    });

    cmtUi.send.addEventListener('click', submitComment);

    // 列表滚到底自动续拉
    cmtUi.list.addEventListener('scroll', function () {
      var box = cmtUi.list;
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 40) {
        if (cmtUi.page < cmtUi.totalPages) loadComments(cmtUi.page + 1, true);
      }
    });

    return cmtUi;
  }

  function paintCmtHead(ui) {
    var n = ui.item ? num(ui.item.comments) : 0;
    ui.title.textContent = T('cmt.title', '评论') + (n ? ' ' + fmtCount(n) : '');
    ui.send.textContent = T('cmt.send', '发送');
    ui.input.setAttribute('placeholder', T('cmt.placeholder', '说点什么…'));
  }

  function loadComments(page, append) {
    var ui = cmtUi;
    if (!ui || !ui.item || ui.loading) return;
    ui.loading = true;
    if (!append) ui.list.innerHTML = '<div class="cmt-tip">' + esc(T('cmt.loading', '正在加载评论…')) + '</div>';

    apiPost({ action: 'commentList', id: ui.item.id, page: page, pageSize: 20 }).then(function (data) {
      ui.loading = false;
      if (!data || !data.ok) throw new Error((data && data.error) || 'cmt_list_fail');
      ui.page = num(data.page) || page;
      ui.totalPages = num(data.totalPages) || 1;
      var list = Array.isArray(data.comments) ? data.comments : [];

      if (!append) {
        ui.list.innerHTML = '';
        if (!list.length) {
          ui.list.innerHTML = '<div class="cmt-tip">' + esc(T('cmt.empty', '还没有评论，来说两句')) + '</div>';
        }
      }
      if (list.length) {
        var frag = d.createElement('div');
        var html = '';
        for (var i = 0; i < list.length; i++) html += cmtItemHtml(list[i], ui.authorId);
        frag.innerHTML = html;
        while (frag.firstChild) ui.list.appendChild(frag.firstChild);
      }
      // 服务端总数回填到交互栏，保证「评论数」与列表一致
      var total = num(data.total);
      if (ui.item) {
        ui.item.comments = total;
        paintCmtHead(ui);
        if (ui.feed) ui.feed.repaintOne(ui.slide);
      }
      if (append && ui.page >= ui.totalPages) { /* 已到末页，不再续拉 */ }
    }).catch(function () {
      ui.loading = false;
      if (!append) {
        ui.list.innerHTML = '<div class="cmt-tip">' + esc(T('cmt.loadFail', '评论加载失败，请稍后重试')) + '</div>';
      }
    });
  }

  function submitComment() {
    var ui = cmtUi;
    if (!ui || !ui.item || ui.sending) return;
    if (!needLogin('comment')) return;

    var text = String(ui.input.value || '').replace(/^\s+|\s+$/g, '');
    if (!text) { try { ui.input.focus(); } catch (e) { /* 忽略 */ } return; }
    if (text.length > 500) { cmtToast(ui, T('cmt.tooLong', '评论最多 500 字')); return; }

    ui.sending = true;
    ui.send.disabled = true;
    ui.send.textContent = T('cmt.sending', '发送中…');

    apiPost({ action: 'commentAdd', id: ui.item.id, userId: myId(), text: text }).then(function (data) {
      ui.sending = false;
      ui.send.disabled = false;
      ui.send.textContent = T('cmt.send', '发送');
      // AI 审核拦截：原样展示模型给出的中文拒绝理由
      if (data && data.ok === false && data.code === 'ai_rejected') {
        // 后端 error 已含完整中文结论，优先原样展示，避免前缀重复
        var why = data.error || ((data.ai && data.ai.reason) || '');
        cmtToast(ui, why || T('cmt.aiRejected', '评论未通过 AI 审核'));
        return;
      }
      if (!data || !data.ok) throw new Error((data && data.error) || 'cmt_fail');

      // AI 判定置信不足：评论已入待复核队列，暂不公开
      if (data.pending) {
        ui.input.value = '';
        cmtToast(ui, T('cmt.aiPending', '评论已提交，AI 审核中，通过后自动公开'));
        return;
      }

      var c = data.comment || {};
      var total = num(data.total);
      ui.item.comments = total;

      // 去掉空状态提示后把新评论插到最前
      var tip = ui.list.querySelector('.cmt-tip');
      if (tip) tip.parentNode.removeChild(tip);
      var holder = d.createElement('div');
      holder.innerHTML = cmtItemHtml(c, ui.authorId);
      if (holder.firstChild) ui.list.insertBefore(holder.firstChild, ui.list.firstChild);
      ui.list.scrollTop = 0;

      ui.input.value = '';
      paintCmtHead(ui);
      if (ui.feed) ui.feed.repaintOne(ui.slide);
      cmtToast(ui, T('cmt.done', '评论已发布'));
    }).catch(function () {
      ui.sending = false;
      ui.send.disabled = false;
      ui.send.textContent = T('cmt.send', '发送');
      cmtToast(ui, T('cmt.fail', '发送失败，请重试'));
    });
  }

  function closeComments() {
    if (!cmtUi) return;
    cmtUi.mask.className = '';
    cmtUi.item = null;
    cmtUi.slide = null;
    cmtUi.feed = null;
  }

  /* 打开评论抽屉；item 具备 id / comments / authorId 即可 */
  Feed.prototype.openComments = function (item, slide) {
    if (!item) return;
    var ui = buildCmtUi();
    ui.item = item;
    ui.slide = slide || null;
    ui.feed = this;
    ui.authorId = item.authorId || '';
    ui.page = 1;
    ui.totalPages = 1;
    ui.input.value = '';
    ui.input.readOnly = !myId();   // 游客先只读，点一下就走登录拦截；登录后自动可输入
    ui.send.disabled = false;
    ui.sending = false;
    paintCmtHead(ui);
    ui.mask.className = 'is-open';
    loadComments(1, false);
  };

  Feed.prototype.closeComments = closeComments;

  /* ================= 对外接口 ================= */
  w.CealinFeed = {
    create: function (opts) { return new Feed(opts); },
    /* 供非竖滑页（如 article.html）复用评论抽屉：item 需含 id / comments / authorId */
    openComments: function (item, onChange) {
      var host = {
        repaintOne: function () {
          if (typeof onChange === 'function') onChange(item);
        }
      };
      Feed.prototype.openComments.call(host, item, null);
    },
    closeComments: function () { closeComments(); },
    esc: esc,
    parseMedia: parseMedia,
    assetUrl: assetUrl,
    fmtDate: fmtDate,
    isVideoTag: function (tag) {
      var t = String(tag || '').toLowerCase();
      return t === '视频' || t === 'video' || t === 'videos' || t === '動画' || t === '영상' || t === 'vídeo';
    },
    isMusicTag: function (tag) {
      var t = String(tag || '').toLowerCase();
      return t === '音乐' || t === 'music' || t === '音楽' || t === '音樂' || t === '음악' || t === 'música';
    }
  };
})(window, document);
