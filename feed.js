/* Cealin 内容流（抖音式竖向滑动）公共组件
 * 依赖：i18n.js（window.cealinT 可选）
 * 用法：
 *   var feed = CealinFeed.create({ mount: '#feedMount', items: list, kindDefault: 'video' });
 *   feed.render(items);
 * 说明：
 *   1) 每屏按需拉取 /api/articles?action=detail 获取附件 assetId，再拼 /api/articles?action=asset 播放
 *   2) 视频/音频用 IntersectionObserver 自动播放与暂停；离开当前屏立即暂停
 *   3) 双击点赞、右侧交互栏、静音切换、进度提示「第 n / N」内置
 *   4) 不写任何后端数据，点赞/收藏仅本地记忆（localStorage）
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

  function assetUrl(id, assetId, status) {
    var url = '/api/articles?action=asset&id=' + encodeURIComponent(id) + '&assetId=' + encodeURIComponent(assetId);
    if (status && status !== 'approved') {
      var uid = myId();
      if (uid) url += '&authorId=' + encodeURIComponent(uid);
    }
    return url;
  }

  /* 从 detail 返回的 article 中解析出可播放媒体 */
  function parseMedia(article) {
    var out = { video: null, audio: null, cover: null, images: [] };
    if (!article) return out;
    var images = Array.isArray(article.images) ? article.images : [];
    var files = Array.isArray(article.files) ? article.files : [];
    var i, it, type, name;

    for (i = 0; i < images.length; i++) {
      it = images[i] || {};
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
      var btn = ev.target;
      while (btn && btn !== self.nodes.track && !btn.getAttribute('data-act')) btn = btn.parentNode;
      var slide = ev.target;
      while (slide && slide !== self.nodes.track && !slide.classList.contains('feed-slide')) slide = slide.parentNode;

      if (btn && btn !== self.nodes.track && slide) {
        self.action(btn.getAttribute('data-act'), slide, btn, ev);
        return;
      }
      if (slide) self.togglePlay(slide);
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

  Feed.prototype.progressText = function (i) {
    return T('feed.progress', '第 ' + (i + 1) + ' / ' + this.items.length, { n: i + 1, t: this.items.length });
  };

  Feed.prototype.kindLabel = function (kind) {
    if (kind === 'music') return T('feed.kindMusic', '音乐');
    if (kind === 'video') return T('feed.kindVideo', '视频');
    return T('feed.kindArticle', '文章');
  };

  Feed.prototype.paintLabels = function (slide, i) {
    var pill = slide.querySelector('[data-role="progress"]');
    if (pill) pill.textContent = this.progressText(i);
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
    if (cmt) cmt.textContent = T('feed.comment', '评论');
    var fav = slide.querySelector('[data-act="fav"] span');
    if (fav) fav.textContent = T('feed.fav', '收藏');
    var shr = slide.querySelector('[data-act="share"] span');
    if (shr) shr.textContent = T('feed.share', '分享');
  };

  Feed.prototype.likeCount = function (id) {
    var base = num(this.viewsOf(id));
    if (lsGet(LIKE_KEY + id) === '1') base += 1;
    return base;
  };

  Feed.prototype.viewsOf = function (id) {
    for (var i = 0; i < this.items.length; i++) {
      if (String(this.items[i].id) === String(id)) return num(this.items[i].likes || this.items[i].views);
    }
    return 0;
  };

  Feed.prototype.slideHtml = function (it, i) {
    var kind = it.kind || 'article';
    var tags = Array.isArray(it.tags) ? it.tags : [];
    var tagHtml = '';
    for (var k = 0; k < tags.length && k < 4; k++) {
      tagHtml += '<span class="b-tag">#' + esc(tags[k]) + '</span>';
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
      + '  <div class="feed-top">'
      + '    <div class="top-left">'
      + '      <span class="feed-pill gold" data-role="kind">' + esc(this.kindLabel(kind)) + '</span>'
      + '      <span class="feed-pill" data-role="progress">' + esc(this.progressText(i)) + '</span>'
      + '    </div>'
      + '    <div class="top-right">'
      + '      <button type="button" class="feed-icon-btn" data-act="mute"></button>'
      + '      <button type="button" class="feed-icon-btn" data-act="close">' + SVG_CLOSE + '</button>'
      + '    </div>'
      + '  </div>'
      + '  <div class="feed-play-hint">' + SVG_PLAY + '</div>'
      + '  <div class="feed-bottom">'
      + '    <div class="b-author"><span>' + esc(author) + '</span>' + (it.official ? '<span class="b-crown">' + esc(T('feed.official', '官方')) + '</span>' : '') + '</div>'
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
      if (slides.length) this.activate(slides[0]);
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
    if (likeBtn && lsGet(LIKE_KEY + id) === '1') likeBtn.className = 'rail-btn like on';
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
    var v = slide.querySelector('video');
    if (v && !v.paused) v.pause();
    var a = slide.querySelector('audio');
    if (a && !a.paused) a.pause();
  };

  Feed.prototype.togglePlay = function (slide) {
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
  Feed.prototype.like = function (slide, force) {
    var id = slide.getAttribute('data-id');
    var btn = slide.querySelector('[data-act="like"]');
    var on = lsGet(LIKE_KEY + id) === '1';
    if (!on || force) {
      lsSet(LIKE_KEY + id, '1');
      if (btn) {
        btn.className = 'rail-btn like on';
        btn.innerHTML = SVG_HEART + '<span></span>';
        this.paintLabels(slide, this.indexOfNode(slide));
      }
    } else {
      lsSet(LIKE_KEY + id, '0');
      if (btn) {
        btn.className = 'rail-btn like';
        btn.innerHTML = SVG_HEART_LINE + '<span></span>';
        this.paintLabels(slide, this.indexOfNode(slide));
      }
    }
    if (typeof this.opts.onLike === 'function') this.opts.onLike(this.itemOf(slide), slide);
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
      this.open(item);
      return;
    }
    if (act === 'open' || act === 'author') { this.open(item); return; }
    if (act === 'follow') {
      if (typeof this.opts.onFollow === 'function') { this.opts.onFollow(item, btn); return; }
      if (btn) { btn.textContent = '\u2713'; btn.className = 'rail-dot rail-follow on'; }
      this.toast(T('feed.followed', '\u5df2\u5173\u6ce8'));
      return;
    }
    if (act === 'dm') {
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

  /* ================= 对外接口 ================= */
  w.CealinFeed = {
    create: function (opts) { return new Feed(opts); },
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
