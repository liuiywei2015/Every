/*!
 * Cealin · 我的页动态模块
 * 1) 我的内容：文章 / 视频 分类查看（视频可原地小窗播放）
 * 2) 好友动态：好友发布的文章与视频，点了直接看
 * 依赖：articles.js（POST /api/articles）、friends.js（POST /api/friends）
 */
(function (w, d) {
  'use strict';

  var myId = '';
  try { myId = sessionStorage.getItem('cealin_account_id') || ''; } catch (e) { myId = ''; }
  if (!myId) return;

  var myListEl = d.getElementById('myList');
  var friendListEl = d.getElementById('friendList');
  if (!myListEl && !friendListEl) return;

  var VIDEO_TAGS = ['视频', 'video', 'Videos', '音乐', '音楽', '音樂'];
  var myCache = null;
  var myKind = 'article';

  /* ---------------- 基础工具 ---------------- */
  function T(key, fallback) {
    var s = '';
    try { s = w.cealinT ? (w.cealinT(key) || '') : ''; } catch (e) { s = ''; }
    if (!s || s === key) return fallback || '';
    return s;
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function post(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().then(function (j) { return j; }, function () { return null; });
    }).catch(function () { return null; });
  }
  function assetUrl(id, assetId) {
    return '/api/articles?action=asset&id=' + encodeURIComponent(id) + '&assetId=' + encodeURIComponent(assetId);
  }
  function detailUrl(id) {
    return 'article.html?id=' + encodeURIComponent(id);
  }
  function fmtTime(ts) {
    var n = typeof ts === 'number' ? ts : Date.parse(ts);
    if (!n || isNaN(n)) return '';
    var t = new Date(n);
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate());
  }
  function hasVideoTag(it) {
    var tags = it && Array.isArray(it.tags) ? it.tags : [];
    for (var i = 0; i < tags.length; i++) {
      if (VIDEO_TAGS.indexOf(String(tags[i])) >= 0) return true;
    }
    return false;
  }
  function videoAsset(art) {
    var fs = art && Array.isArray(art.files) ? art.files : [];
    for (var i = 0; i < fs.length; i++) {
      if (fs[i] && /^video\//i.test(String(fs[i].type || ''))) return fs[i];
    }
    return null;
  }
  function loadingHtml() {
    return '<p class="hint">' + esc(T('common.loading', '正在加载…')) + '</p>';
  }

  /* ---------------- 列表渲染 ---------------- */
  function entryHtml(it, withAuthor) {
    var vid = hasVideoTag(it);
    var title = esc(it.title || T('mc.untitled', '无标题'));
    var subs = [];
    if (withAuthor) subs.push(esc(it.authorName || ''));
    var tm = fmtTime(it.createdAt);
    if (tm) subs.push(tm);
    if (it.views) subs.push(it.views + ' ' + T('mc.views', '浏览'));
    if (it.status && it.status !== 'published') subs.push(T('mc.draft', '草稿'));

    var cls = 'mc-item' + (vid ? ' mc-item-video' : '');
    var attrs = ' data-id="' + esc(it.id) + '" data-video="' + (vid ? '1' : '0') + '"'
      + ' data-title="' + esc(it.title || '') + '" role="button" tabindex="0"';
    var badge = vid ? '<span class="mc-badge">' + esc(T('mc.play', '播放')) + '</span>' : '';
    var sum = it.summary ? '<p class="mc-sum">' + esc(it.summary) + '</p>' : '';

    return '<div class="' + cls + '"' + attrs + '>'
      + badge
      + '<span class="mc-title">' + title + '</span>'
      + sum
      + (subs.length ? '<div class="mc-sub">' + subs.join(' · ') + '</div>' : '')
      + '</div>';
  }

  function render(el, items, withAuthor, emptyKey, emptyText) {
    if (!el) return;
    if (!items.length) {
      el.innerHTML = '<p class="hint">' + esc(T(emptyKey, emptyText)) + '</p>';
      return;
    }
    el.innerHTML = items.map(function (it) { return entryHtml(it, withAuthor); }).join('');
  }

  /* ---------------- 视频小窗播放 ---------------- */
  var modal = null;
  function closeModal() {
    if (!modal) return;
    var v = modal.querySelector('video');
    if (v) { try { v.pause(); v.src = ''; } catch (e) {} }
    if (modal.parentNode) modal.parentNode.removeChild(modal);
    modal = null;
    d.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') closeModal(); }

  function openPlayer(id, title) {
    closeModal();
    modal = d.createElement('div');
    modal.className = 'mc-modal';
    modal.innerHTML = '<div class="mc-modal-inner">'
      + '<div class="mc-modal-head"><span class="mc-modal-title">' + esc(title || '') + '</span>'
      + '<button type="button" class="mc-modal-x" aria-label="close">&times;</button></div>'
      + '<div class="mc-modal-body">' + loadingHtml() + '</div>'
      + '</div>';
    d.body.appendChild(modal);
    d.addEventListener('keydown', onKey);
    modal.addEventListener('click', function (e) {
      if (e.target === modal || (e.target.classList && e.target.classList.contains('mc-modal-x'))) closeModal();
    });

    post('/api/articles', { action: 'detail', id: id, authorId: myId }).then(function (res) {
      if (!modal) return;
      var body = modal.querySelector('.mc-modal-body');
      var art = res && res.article ? res.article : null;
      if (!art) {
        body.innerHTML = '<p class="hint">' + esc(T('mc.loadFail', '内容加载失败')) + '</p>';
        return;
      }
      var v = videoAsset(art);
      if (!v) {
        body.innerHTML = '<p class="hint">' + esc(T('mc.noMedia', '该内容暂无视频文件')) + '</p>'
          + '<p class="mc-sub"><a href="' + esc(detailUrl(id)) + '">' + esc(T('mc.openDetail', '查看详情')) + '</a></p>';
        return;
      }
      var video = d.createElement('video');
      video.className = 'mc-modal-video';
      video.controls = true;
      video.autoplay = true;
      video.setAttribute('playsinline', '');
      video.preload = 'metadata';
      video.src = assetUrl(id, v.assetId);
      body.innerHTML = '';
      body.appendChild(video);
    });
  }

  function bindList(el) {
    if (!el) return;
    el.addEventListener('click', function (e) {
      var item = e.target.closest ? e.target.closest('.mc-item') : null;
      if (!item) return;
      var id = item.getAttribute('data-id');
      if (!id) return;
      if (item.getAttribute('data-video') === '1') {
        openPlayer(id, item.getAttribute('data-title'));
      } else {
        location.href = detailUrl(id);
      }
    });
    el.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var item = e.target.closest ? e.target.closest('.mc-item') : null;
      if (!item) return;
      e.preventDefault();
      item.click();
    });
  }

  /* ---------------- 我的内容 ---------------- */
  function pickMine(kind) {
    var items = myCache || [];
    return items.filter(function (it) {
      return kind === 'video' ? hasVideoTag(it) : !hasVideoTag(it);
    });
  }
  function paintMine() {
    if (!myListEl) return;
    if (myCache === null) { myListEl.innerHTML = loadingHtml(); return; }
    render(myListEl, pickMine(myKind), false,
      myKind === 'video' ? 'mc.emptyVideo' : 'mc.emptyArticle',
      myKind === 'video' ? '还没有发布视频' : '还没有发布文章');
  }
  function loadMine() {
    if (!myListEl) return;
    myListEl.innerHTML = loadingHtml();
    post('/api/articles', { action: 'mine', authorId: myId }).then(function (res) {
      var items = res && Array.isArray(res.articles) ? res.articles : null;
      if (items === null) {
        myCache = [];
        myListEl.innerHTML = '<p class="hint">' + esc(T('mc.loadFail', '内容加载失败')) + '</p>';
        return;
      }
      items.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      myCache = items;
      paintMine();
    });
  }
  function bindTabs() {
    var tabs = d.querySelectorAll('.mc-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        for (var j = 0; j < tabs.length; j++) tabs[j].classList.remove('active');
        this.classList.add('active');
        myKind = this.getAttribute('data-kind') === 'video' ? 'video' : 'article';
        paintMine();
      });
    }
  }

  /* ---------------- 好友动态 ---------------- */
  function loadFriends() {
    if (!friendListEl) return;
    friendListEl.innerHTML = loadingHtml();
    post('/api/friends', { action: 'list' }).then(function (fr) {
      var list = fr && Array.isArray(fr.friends) ? fr.friends : [];
      var names = {};
      list.forEach(function (f) { if (f && f.id) names[f.id] = f.name || f.id; });
      var ids = Object.keys(names);
      if (!ids.length) {
        friendListEl.innerHTML = '<p class="hint">' + esc(T('mc.noFriend', '还没有好友，去朋友页添加吧')) + '</p>';
        return;
      }
      post('/api/articles', { action: 'list', page: 1, pageSize: 50, sort: 'new' }).then(function (res) {
        var all = res && Array.isArray(res.articles) ? res.articles : [];
        var items = all.filter(function (it) { return it && names[it.authorId]; });
        items.forEach(function (it) { if (!it.authorName) it.authorName = names[it.authorId]; });
        render(friendListEl, items, true, 'mc.emptyFriendFeed', '好友还没有发布内容');
      });
    });
  }

  /* ---------------- 初始化 ---------------- */
  bindList(myListEl);
  bindList(friendListEl);
  bindTabs();
  loadMine();
  loadFriends();

  w.cealinMineFeed = { reload: function () { loadMine(); loadFriends(); } };
})(window, document);
