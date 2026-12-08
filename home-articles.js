/* 首页「文章」区：微博式信息流卡片（普通滚动列表，非全屏竖滑）
   - 数据取自 /api/articles 列表接口，前端排除视频 / 音乐类条目
   - 卡片外层直接展示标题 + 正文摘要（超过 90 字折行省略，可点「展开全部」就地展开）
   - 配图优先用列表自带 images，缺失时卡片进入视口后再拉详情补图（最多 9 张）
   - 点击卡片（或评论）→ article.html?id=… 全屏阅读 */
(function (w) {
  'use strict';

  var API = '/api/articles';
  var PAGE_SIZE = 12;
  var LIKED_KEY = 'cealin_home_liked';

  var host = document.getElementById('articleHost');
  var feedEl = document.getElementById('articleFeed');
  var stateEl = document.getElementById('articleState');
  var moreEl = document.getElementById('articleMore');
  var sentinel = document.getElementById('articleSentinel');
  if (!host || !feedEl) return;

  var S = { page: 0, totalPages: 1, loading: false, started: false, count: 0, cards: {} };

  function T(key, fallback, vars) {
    var s = (typeof w.cealinT === 'function') ? w.cealinT(key, vars) : '';
    return (!s || s === key) ? fallback : s;
  }

  function esc(v) {
    if (w.CealinFeed && w.CealinFeed.esc) return w.CealinFeed.esc(v);
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtDate(ts) {
    if (w.CealinFeed && w.CealinFeed.fmtDate) return w.CealinFeed.fmtDate(ts);
    var dt = new Date(ts);
    if (!ts || isNaN(dt.getTime())) return '';
    return dt.getFullYear() + '-' + (dt.getMonth() + 1) + '-' + dt.getDate();
  }

  function fmtNum(n) {
    n = Number(n) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n);
  }

  function post(body) {
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }

  /* 视频 / 音乐类条目一律排除（判定规则与 feed.js、video.html 保持一致） */
  function isVideoOrMusic(tags) {
    for (var i = 0; i < tags.length; i++) {
      var t = tags[i];
      if (w.CealinFeed) {
        if (w.CealinFeed.isVideoTag(t) || w.CealinFeed.isMusicTag(t)) return true;
      } else {
        var v = String(t || '').toLowerCase();
        if (v === '视频' || v === 'video' || v === '音乐' || v === 'music') return true;
      }
    }
    return false;
  }

  function norm(a) {
    var tags = Array.isArray(a.tags) ? a.tags : [];
    return {
      id: a.id,
      title: a.title || '',
      summary: a.summary || '',
      tags: tags,
      authorId: a.authorId || '',
      authorName: a.authorName || a.author || a.authorEmail || '',
      authorAvatar: a.authorAvatar || a.avatar || '',
      official: !!a.official,
      createdAt: a.createdAt,
      views: a.views || 0,
      likes: a.likes || 0,
      comments: a.comments || 0,
      status: a.status || '',
      images: Array.isArray(a.images) ? a.images : null
    };
  }

  function fetchList(page) {
    return post({ action: 'list', tags: [], sort: 'new', page: page, pageSize: PAGE_SIZE, kind: 'article' })
      .then(function (data) {
        if (!data || !data.ok) throw new Error('list_fail');
        var raw = data.articles || [];
        var items = [];
        for (var i = 0; i < raw.length; i++) {
          var it = norm(raw[i]);
          if (isVideoOrMusic(it.tags)) continue;
          if (it.id === undefined || it.id === null) continue;
          if (S.cards[it.id]) continue;
          items.push(it);
        }
        return { items: items, page: data.page || page, totalPages: data.totalPages || 1 };
      });
  }

  function renderState(kind) {
    if (!stateEl) return;
    if (!kind) { stateEl.hidden = true; stateEl.textContent = ''; return; }
    stateEl.hidden = false;
    if (kind === 'loading') stateEl.textContent = T('idx.articleLoading', '正在加载…');
    else if (kind === 'empty') stateEl.textContent = T('idx.articleEmpty', '还没有文章');
    else stateEl.textContent = T('idx.articleFail', '加载失败，请稍后重试');
  }

  function svg(path) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  }

  function likedOf(id) {
    try {
      var o = JSON.parse(localStorage.getItem(LIKED_KEY) || '{}');
      return !!(o && o[String(id)]);
    } catch (e) { return false; }
  }

  function setLiked(id, on) {
    try {
      var o = JSON.parse(localStorage.getItem(LIKED_KEY) || '{}') || {};
      if (on) o[String(id)] = 1; else delete o[String(id)];
      localStorage.setItem(LIKED_KEY, JSON.stringify(o));
    } catch (e) { /* 隐私模式忽略 */ }
  }

  function cardHtml(it) {
    var author = it.authorName || T('common.anonymous', '匿名');
    var first = String(author).slice(0, 1).toUpperCase();
    var ava = it.authorAvatar
      ? '<img src="' + esc(it.authorAvatar) + '" alt="" loading="lazy">'
      : esc(first);
    var meta = fmtDate(it.createdAt);
    if (it.tags.length) meta += (meta ? ' · ' : '') + '#' + esc(it.tags[0]);
    var badge = it.official ? '<span class="ha-badge" data-i18n="idx.official">官方</span>' : '';
    var summary = it.summary || '';
    var longText = summary.length > 90;

    var html = '<article class="ha-card" data-id="' + esc(it.id) + '" tabindex="0">'
      + '<div class="ha-head">'
      + '<div class="ha-ava">' + ava + '</div>'
      + '<div class="ha-meta">'
      + '<div class="ha-name">' + esc(author) + badge + '</div>'
      + '<div class="ha-time">' + esc(meta) + '</div>'
      + '</div>'
      + '</div>'
      + '<div class="ha-body">';
    if (it.title) html += '<h3 class="ha-title">' + esc(it.title) + '</h3>';
    if (summary) {
      html += '<p class="ha-text' + (longText ? ' ha-ellipsis' : '') + '">' + esc(summary) + '</p>';
      if (longText) {
        html += '<button type="button" class="ha-expand" data-i18n="idx.expand">' + esc(T('idx.expand', '展开全部')) + '</button>';
      }
    }
    html += '</div>'
      + '<div class="ha-acts">'
      + '<button type="button" class="ha-act' + (likedOf(it.id) ? ' is-on' : '') + '" data-act="like" data-i18n-aria="idx.like" aria-label="' + esc(T('idx.like', '点赞')) + '">'
      + svg('<path d="M12 20s-7-4.6-7-9.2A4 4 0 0 1 12 8a4 4 0 0 1 7 2.8C19 15.4 12 20 12 20z"/>')
      + '<span data-i18n="idx.like">' + esc(T('idx.like', '点赞')) + '</span>'
      + (it.likes ? '<em class="ha-cnt">' + esc(fmtNum(it.likes + (likedOf(it.id) ? 1 : 0))) + '</em>' : '')
      + '</button>'
      + '<button type="button" class="ha-act" data-act="comment">'
      + svg('<path d="M20 15.5A2.5 2.5 0 0 1 17.5 18H8l-4 3V6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5z"/>')
      + '<span data-i18n="idx.comment">' + esc(T('idx.comment', '评论')) + '</span>'
      + (it.comments ? '<em class="ha-cnt">' + esc(fmtNum(it.comments)) + '</em>' : '')
      + '</button>'
      + '<button type="button" class="ha-act" data-act="repost">'
      + svg('<path d="M17 2.5 21 6.5l-4 4"/><path d="M21 6.5H8A3 3 0 0 0 5 9.5v2"/><path d="M7 21.5 3 17.5l4-4"/><path d="M3 17.5h13a3 3 0 0 0 3-3v-2"/>')
      + '<span data-i18n="idx.repost">' + esc(T('idx.repost', '转发')) + '</span>'
      + '</button>'
      + '<span class="ha-views">' + svg('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>')
      + esc(fmtNum(it.views)) + '<span data-i18n="idx.views">' + esc(T('idx.views', '阅读')) + '</span></span>'
      + '</div>'
      + '</article>';
    return html;
  }

  function paintImages(card, it) {
    if (!card) return;
    var body = card.querySelector('.ha-body');
    if (!body || body.querySelector('.ha-imgs')) return;
    var all = Array.isArray(it.images) ? it.images : [];
    var imgs = all.slice(0, 9);
    if (!imgs.length) return;
    var n = imgs.length;
    var cls = 'ha-imgs';
    if (n === 1) cls += ' n1';
    else if (n === 2) cls += ' n2';
    else if (n === 4) cls += ' n4';
    var h = '<div class="' + cls + '">';
    for (var i = 0; i < n; i++) {
      var assetId = imgs[i] && imgs[i].assetId;
      if (!assetId) continue;
      var src = (w.CealinFeed && w.CealinFeed.assetUrl)
        ? w.CealinFeed.assetUrl(it.id, assetId, it.status)
        : '/api/articles?action=asset&id=' + encodeURIComponent(it.id) + '&assetId=' + encodeURIComponent(assetId);
      h += '<figure class="ha-img"><img src="' + esc(src) + '" alt="" loading="lazy">';
      if (i === 8 && all.length > 9) h += '<span class="ha-img-more">+' + (all.length - 9) + '</span>';
      h += '</figure>';
    }
    h += '</div>';
    body.insertAdjacentHTML('beforeend', h);
  }

  /* 配图懒加载：卡片进入视口后才为缺图的条目拉一次详情，串行执行避免并发冲击 */
  var imgJobs = [];
  var imgBusy = false;

  function queueImages(card, it) {
    if (!it || it.imgQueued) return;
    if (Array.isArray(it.images) && it.images.length) { paintImages(card, it); return; }
    it.imgQueued = true;
    imgJobs.push({ card: card, it: it });
    pumpImages();
  }

  function pumpImages() {
    if (imgBusy || !imgJobs.length) return;
    imgBusy = true;
    var job = imgJobs.shift();
    post({ action: 'detail', id: job.it.id }).then(function (d) {
      if (d && d.ok && d.article && Array.isArray(d.article.images) && d.article.images.length) {
        job.it.images = d.article.images;
        job.it.status = d.article.status || job.it.status;
        paintImages(job.card, job.it);
      }
    }).catch(function () { /* 无图或失败时保持纯文字卡片 */ }).then(function () {
      imgBusy = false;
      setTimeout(pumpImages, 60);
    });
  }

  var cardIO = ('IntersectionObserver' in w)
    ? new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          var el = entries[i].target;
          var it = S.cards[el.getAttribute('data-id')];
          if (it) queueImages(el, it);
          cardIO.unobserve(el);
        }
      }, { rootMargin: '300px 0px' })
    : null;

  function appendItems(items) {
    var html = '';
    for (var i = 0; i < items.length; i++) {
      S.cards[items[i].id] = items[i];
      html += cardHtml(items[i]);
    }
    if (!html) return;
    feedEl.insertAdjacentHTML('beforeend', html);
    S.count += items.length;
    var cards = feedEl.querySelectorAll('.ha-card');
    for (var k = 0; k < cards.length; k++) {
      if (cards[k].dataset.bound) continue;
      cards[k].dataset.bound = '1';
      if (cardIO) cardIO.observe(cards[k]);
    }
  }

  function load(page, depth) {
    depth = depth || 0;
    if (S.loading) return;
    S.loading = true;
    if (moreEl) moreEl.hidden = page === 1;
    fetchList(page).then(function (res) {
      S.loading = false;
      S.page = res.page;
      S.totalPages = res.totalPages;
      appendItems(res.items);
      renderState(S.count ? '' : (page === 1 ? 'loading' : 'empty'));
      /* 整页被视频条目占满时继续往后翻，最多补 3 页 */
      if (!S.count && res.page < res.totalPages && depth < 3) {
        load(res.page + 1, depth + 1);
        return;
      }
      if (!S.count) renderState('empty');
      if (moreEl) moreEl.hidden = true;
    }).catch(function () {
      S.loading = false;
      if (moreEl) moreEl.hidden = true;
      if (!S.count) renderState('fail');
    });
  }

  function start() {
    if (!host) return;
    host.hidden = false;
    if (S.started) return;
    S.started = true;
    renderState('loading');
    load(1);
  }

  function stop() {
    /* 卡片本身不含内联媒体，离开文章模式只需停止后续加载 */
    S.loading = false;
  }

  /* 无限滚动：底部哨兵进入视口时继续翻页 */
  if (sentinel && 'IntersectionObserver' in w) {
    new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        if (S.page < S.totalPages) load(S.page + 1);
      }
    }, { rootMargin: '400px 0px' }).observe(sentinel);
  }

  function goDetail(id) {
    if (id === undefined || id === null || id === '') return;
    location.href = 'article.html?id=' + encodeURIComponent(id);
  }

  function copyText(text, done) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { legacy(); });
        return;
      }
    } catch (e) { /* 继续降级 */ }
    legacy();
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) { /* 忽略 */ }
      done();
    }
  }

  function toast(text) {
    var el = document.createElement('div');
    el.className = 'ha-toast';
    el.textContent = text;
    el.style.cssText = 'position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:950;'
      + 'padding:9px 16px;border-radius:999px;background:rgba(20,24,30,.92);color:#f2ece0;'
      + 'font-size:13px;letter-spacing:.04em;box-shadow:0 8px 26px rgba(0,0,0,.45);pointer-events:none;'
      + 'transition:opacity .2s ease;';
    document.body.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; }, 1400);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1700);
  }

  function repost(id) {
    var url = location.origin + '/article.html?id=' + encodeURIComponent(id);
    if (navigator.share) {
      navigator.share({ title: document.title, url: url }).catch(function () {
        copyText(url, function () { toast(T('idx.shareDone', '链接已复制')); });
      });
      return;
    }
    copyText(url, function () { toast(T('idx.shareDone', '链接已复制')); });
  }

  function toggleLike(btn, id) {
    var on = !btn.classList.contains('is-on');
    btn.classList.toggle('is-on', on);
    setLiked(id, on);
    var it = S.cards[id];
    var cnt = btn.querySelector('.ha-cnt');
    if (cnt && it) cnt.textContent = fmtNum((Number(it.likes) || 0) + (on ? 1 : 0));
  }

  function toggleExpand(btn) {
    var wrap = btn.parentNode;
    var text = wrap ? wrap.querySelector('.ha-text') : null;
    if (!text) return;
    var open = text.classList.toggle('is-open');
    if (open) text.classList.remove('ha-ellipsis'); else text.classList.add('ha-ellipsis');
    var key = open ? 'idx.fold' : 'idx.expand';
    btn.setAttribute('data-i18n', key);
    btn.textContent = T(key, open ? '收起' : '展开全部');
  }

  feedEl.addEventListener('click', function (e) {
    var t = e.target;
    var expand = t.closest ? t.closest('.ha-expand') : null;
    if (expand) { e.preventDefault(); e.stopPropagation(); toggleExpand(expand); return; }
    var act = t.closest ? t.closest('[data-act]') : null;
    var card = t.closest ? t.closest('.ha-card') : null;
    if (act && card) {
      e.preventDefault(); e.stopPropagation();
      var kind = act.getAttribute('data-act');
      var id = card.getAttribute('data-id');
      if (kind === 'like') toggleLike(act, id);
      else if (kind === 'comment') goDetail(id);
      else if (kind === 'repost') repost(id);
      return;
    }
    if (card) goDetail(card.getAttribute('data-id'));
  });

  feedEl.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var card = e.target.closest ? e.target.closest('.ha-card') : null;
    if (!card || e.target !== card) return;
    e.preventDefault();
    goDetail(card.getAttribute('data-id'));
  });

  w.CealinHomeArticles = { start: start, stop: stop, reload: function () { S.started = false; S.page = 0; S.cards = {}; S.count = 0; feedEl.innerHTML = ''; load(1); } };
})(window);
