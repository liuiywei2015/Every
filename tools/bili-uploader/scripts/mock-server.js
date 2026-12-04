'use strict';

// 自测用 mock 服务：同时扮演
//   1) 站点投稿队列 /api/upload-queue（字段与状态机对齐 functions/api/upload-queue.js 的本机侧接口）
//   2) B站 创作中心投稿页 /bili/upload（DOM 结构刻意贴近真实页面，供同一套选择器命中）
// 仅用于本地自测，不连接任何真实服务，不含任何真实凭据。

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const MOCK_TOKEN = 'mock-token-0123456789abcdef0123456789abcdef';
const MOCK_PWD = 'mock-admin-pwd';
const MOCK_BVID = 'BV1MockA1234';
const MOCK_AID = 1700001;
const MOCK_CID = 1700002;

function json(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length });
  res.end(body);
}

function readBody(req) {
  return new Promise(function (resolve) {
    let raw = '';
    req.on('data', function (c) { raw += c; });
    req.on('end', function () {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { resolve({ __bad: true }); }
    });
  });
}

const UPLOAD_PAGE = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>mock 创作中心投稿页</title>
<style>
 body{font-family:system-ui,"Microsoft YaHei";margin:0;padding:24px;background:#f6f7f8}
 .wrap{max-width:880px;margin:0 auto}
 .row{margin:14px 0;background:#fff;padding:12px;border-radius:8px}
 input[type=text],textarea{width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:6px}
 .upload-status{color:#0a0}.hidden{display:none}
 .part-list{list-style:none;padding:8px;margin:6px 0;border:1px solid #ddd;background:#fff}
 .part-list li{padding:6px 10px;cursor:pointer}
 .part-list li:hover{background:#eef}
 .tag-item{display:inline-block;background:#e8f0ff;border-radius:10px;padding:2px 8px;margin:2px 4px}
 button.submit-add{padding:10px 24px;background:#00aeec;color:#fff;border:0;border-radius:6px}
 button.submit-add:disabled{background:#bbb}
</style></head><body>
<div class="wrap">
  <h2>mock 创作中心 · 投稿</h2>
  <div class="row">
    <div class="bcc-upload-wrapper"><label>上传视频</label><input type="file" accept="video/mp4,video/*" id="videoInput"></div>
    <div class="upload-status hidden" id="uploadStatus">等待上传</div>
  </div>
  <div class="row video-title"><label>标题</label><input class="input-val" type="text" placeholder="请输入稿件标题（不超过 80 字）"></div>
  <div class="row desc-box"><label>简介</label><div class="ql-editor" contenteditable="true" data-placeholder="简介"></div></div>
  <div class="row"><label>标签</label><input class="tag-input" type="text" placeholder="按回车创建标签"><div class="tag-list" id="tagList"></div></div>
  <div class="row"><label>分区</label>
    <div class="select-part" id="partSelect"><span id="partValue">请选择分区</span></div>
    <ul class="part-list hidden" id="partList">
      <li data-tid="4">游戏</li><li data-tid="17">单机游戏</li>
      <li data-tid="36">知识</li><li data-tid="201">科技科普</li>
      <li data-tid="188">科技</li><li data-tid="95">数码</li>
      <li data-tid="160">生活</li><li data-tid="21">日常</li>
    </ul>
  </div>
  <div class="row"><label>封面</label>
    <div class="cover-upload"><input type="file" accept="image/*" id="coverInput"></div>
    <span class="cover-auto" id="coverAuto">自动截取</span><span id="coverHint"></span>
  </div>
  <div class="row"><label>类型</label>
    <label><input type="radio" name="copyright" value="1" checked>自制（原创）</label>
    <label><input type="radio" name="copyright" value="2">转载</label>
  </div>
  <div class="row"><button class="submit-add" id="submitBtn" disabled>立即投稿</button></div>
</div>
<script>
window.__FORM__ = { title: '', desc: '', tags: [], tid: 0, cover: '', copyright: 1, video: '' };
function sync(){
  var t = document.querySelector('.video-title input.input-val');
  var d = document.querySelector('.desc-box .ql-editor');
  window.__FORM__.title = t ? t.value : '';
  window.__FORM__.desc = d ? (d.innerText || '') : '';
  var r = document.querySelector('input[name="copyright"]:checked');
  window.__FORM__.copyright = r ? Number(r.value) : 0;
}
document.getElementById('videoInput').addEventListener('change', function(e){
  var f = e.target.files && e.target.files[0];
  window.__FORM__.video = f ? f.name : '';
  var st = document.getElementById('uploadStatus');
  st.classList.remove('hidden');
  st.textContent = '上传中 12%';
  setTimeout(function(){
    st.textContent = '上传完成 100%';
    document.getElementById('submitBtn').disabled = false;
  }, 1200);
});
document.querySelector('.video-title input.input-val').addEventListener('input', sync);
document.querySelector('.desc-box .ql-editor').addEventListener('input', sync);
document.querySelector('.tag-input').addEventListener('keydown', function(e){
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var v = (this.value || '').trim();
  if (!v) return;
  window.__FORM__.tags.push(v);
  var chip = document.createElement('span');
  chip.className = 'tag-item';
  chip.textContent = v;
  document.getElementById('tagList').appendChild(chip);
  this.value = '';
});
document.getElementById('partSelect').addEventListener('click', function(){
  document.getElementById('partList').classList.toggle('hidden');
});
document.getElementById('partList').addEventListener('click', function(e){
  var li = e.target.closest('li');
  if (!li) return;
  window.__FORM__.tid = Number(li.getAttribute('data-tid'));
  window.__FORM__.partText = (window.__FORM__.partText ? (window.__FORM__.partText + ' / ') : '') + li.textContent;
  document.getElementById('partValue').textContent = li.textContent;
  document.getElementById('partList').classList.add('hidden');
});
document.getElementById('coverInput').addEventListener('change', function(e){
  var f = e.target.files && e.target.files[0];
  window.__FORM__.cover = f ? f.name : '';
  document.getElementById('coverHint').textContent = f ? ('已选择：' + f.name) : '';
});
document.getElementById('coverAuto').addEventListener('click', function(){
  window.__FORM__.cover = window.__FORM__.cover || 'auto-frame';
  document.getElementById('coverHint').textContent = '已自动截取';
});
document.getElementById('submitBtn').addEventListener('click', function(){
  sync();
  fetch('/mock/capture', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(window.__FORM__) }).then(function(){
    location.href = '/bili/edit?aid=${MOCK_AID}&bvid=${MOCK_BVID}&title=' + encodeURIComponent(window.__FORM__.title);
  });
});
</script></body></html>`;

function editPage(query) {
  const title = query.get('title') || '';
  const payload = {
    bvid: MOCK_BVID,
    aid: MOCK_AID,
    cid: MOCK_CID,
    title: title,
    pic: 'https://i0.hdslb.com/bfs/archive/mock-cover.jpg',
    duration: 42,
    pages: [{ cid: MOCK_CID, page: 1, part: title, duration: 42 }]
  };
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>稿件投递成功</title></head>
<body><h2>投稿成功</h2><p>BV 号：${MOCK_BVID}</p><p>稿件已进入审核队列。</p>
<script>window.__BILI_VIEW__ = ${JSON.stringify(payload)};</script></body></html>`;
}

function createServer(opts) {
  const tasks = new Map();
  const order = [];
  const captures = [];
  const config = { owners: [], token: MOCK_TOKEN, autoApprove: true };
  let seq = 0;

  function publicTask(t) {
    return Object.assign({}, t);
  }

  function createTask(body) {
    seq++;
    const now = Date.now();
    const task = {
      id: 'm' + seq + '-' + Math.random().toString(36).slice(2, 6),
      authorId: body.authorId || 'mock-uid',
      authorName: 'mock 作者',
      title: String(body.title || ''),
      desc: String(body.desc || ''),
      tags: Array.isArray(body.tags) ? body.tags : [],
      tid: Number(body.tid) || 4,
      copyright: Number(body.copyright) || 1,
      videoFile: String(body.videoFile || ''),
      coverFile: String(body.coverFile || ''),
      scheduleAt: Number(body.scheduleAt) || 0,
      status: 'queued',
      progress: 0,
      message: '',
      bvid: '',
      duration: 0,
      cover: '',
      articleId: '',
      failReason: '',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
      leaseUntil: 0,
      logs: []
    };
    tasks.set(task.id, task);
    order.unshift(task.id);
    return task;
  }

  function needToken(req, res) {
    const token = req.headers['x-biliup-token'];
    if (!token) { json(res, 401, { success: false, error: '缺少令牌', code: 'token_required' }); return false; }
    if (token !== MOCK_TOKEN) { json(res, 403, { success: false, error: '令牌不正确', code: 'token_bad' }); return false; }
    return true;
  }

  async function handleQueue(req, res, query) {
    const body = await readBody(req);
    if (body.__bad) return json(res, 400, { success: false, error: '非法 JSON', code: 'bad_json' });
    const action = String(query.get('action') || body.action || '');

    if (action === 'init') {
      if (String(body.pwd || '') !== MOCK_PWD) return json(res, 403, { success: false, error: '管理员密码不正确', code: 'pwd_bad' });
      const uid = String(body.uid || body.authorId || '');
      if (uid && config.owners.indexOf(uid) < 0) config.owners.push(uid);
      return json(res, 200, { success: true, owners: config.owners, autoApprove: config.autoApprove, hasToken: true });
    }
    if (action === 'token') {
      return json(res, 200, { success: true, token: MOCK_TOKEN, tokenHint: 'mock…cdef', tokenAt: Date.now() });
    }
    if (action === 'status') {
      return json(res, 200, { success: true, owner: { uid: body.authorId || '', name: 'mock 作者' }, owners: config.owners, autoApprove: config.autoApprove, hasToken: true, tokenHint: 'mock…cdef' });
    }
    if (action === 'create') {
      const t = createTask(body);
      return json(res, 200, { success: true, task: publicTask(t) });
    }
    if (action === 'list') {
      const list = order.map(function (id) { return tasks.get(id); }).filter(Boolean);
      return json(res, 200, { success: true, total: list.length, counts: {}, list: list.map(publicTask) });
    }
    if (action === 'detail') {
      const t = tasks.get(String(body.id || ''));
      if (!t) return json(res, 404, { success: false, error: '任务不存在', code: 'not_found' });
      return json(res, 200, { success: true, task: publicTask(t) });
    }
    if (action === 'claim') {
      if (!needToken(req, res)) return;
      const pool = order.map(function (id) { return tasks.get(id); })
        .filter(function (t) { return t && (t.status === 'queued' || t.status === 'claimed' || t.status === 'uploading'); });
      const t = pool[pool.length - 1];
      if (!t) return json(res, 200, { success: true, task: null, reason: 'empty' });
      t.status = 'claimed';
      t.attempts++;
      t.leaseUntil = Date.now() + 10 * 60 * 1000;
      t.message = '本机上传器已领取任务';
      return json(res, 200, { success: true, task: publicTask(t) });
    }
    if (['progress', 'ready', 'complete', 'article', 'fail'].indexOf(action) >= 0) {
      if (!needToken(req, res)) return;
      const t = tasks.get(String(body.id || ''));
      if (!t) return json(res, 404, { success: false, error: '任务不存在', code: 'not_found' });
      if (action === 'progress') {
        t.status = body.status === 'ready' ? 'ready' : 'uploading';
        t.progress = Number(body.progress) || 0;
        t.message = String(body.message || '');
        t.logs.push(t.message);
        return json(res, 200, { success: true, task: publicTask(t) });
      }
      if (action === 'ready') {
        t.status = 'ready';
        t.progress = Math.max(t.progress || 0, 90);
        t.message = String(body.message || '表单与文件已就绪（dry-run）');
        t.logs.push(t.message);
        return json(res, 200, { success: true, task: publicTask(t) });
      }
      if (action === 'complete' || action === 'article') {
        const bvid = String(body.bvid || '');
        if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) {
          return json(res, 400, { success: false, error: '缺少合法的 BV 号', code: 'bvid_bad' });
        }
        t.bvid = bvid;
        t.duration = Number(body.duration) || 0;
        t.cover = String(body.cover || '');
        if (action === 'complete') {
          t.status = 'done';
          t.progress = 100;
          t.articleId = 'art-mock-' + t.id;
          t.message = '投稿成功，BV 号 ' + bvid;
        }
        t.logs.push(t.message);
        return json(res, 200, { success: true, task: publicTask(t), articleId: t.articleId });
      }
      if (action === 'fail') {
        if (t.status === 'done') return json(res, 409, { success: false, error: '任务已投稿成功', code: 'already_done' });
        t.status = 'failed';
        t.failReason = String(body.reason || '本机上传失败');
        t.message = '投稿失败：' + t.failReason + (body.screenshot ? '（截图 ' + body.screenshot + '）' : '');
        t.logs.push(t.message);
        return json(res, 200, { success: true, task: publicTask(t) });
      }
    }
    return json(res, 400, { success: false, error: '未知操作', code: 'unknown_action' });
  }

  const server = http.createServer(function (req, res) {
    const u = new URL(req.url, 'http://127.0.0.1');
    const p = u.pathname;
    if (p === '/api/upload-queue') {
      handleQueue(req, res, u.searchParams).catch(function (e) {
        json(res, 500, { success: false, error: String(e && e.message), code: 'server' });
      });
      return;
    }
    if (p === '/bili/upload') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(UPLOAD_PAGE);
      return;
    }
    if (p === '/bili/edit') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(editPage(u.searchParams));
      return;
    }
    if (p === '/bili/home') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><div class="user-info">mock 已登录</div></body></html>');
      return;
    }
    if (p === '/mock/capture' && req.method === 'POST') {
      readBody(req).then(function (b) {
        captures.push(b);
        json(res, 200, { success: true });
      });
      return;
    }
    if (p === '/mock/state') {
      json(res, 200, {
        success: true,
        token: MOCK_TOKEN,
        pwd: MOCK_PWD,
        bvid: MOCK_BVID,
        tasks: order.map(function (id) { return tasks.get(id); }).filter(Boolean),
        captures: captures
      });
      return;
    }
    json(res, 404, { success: false, error: 'not found' });
  });

  return { server, tasks: tasks, captures: captures, MOCK_TOKEN: MOCK_TOKEN, MOCK_PWD: MOCK_PWD, MOCK_BVID: MOCK_BVID };
}

module.exports = { createServer };

if (require.main === module) {
  const port = parseInt(process.env.MOCK_PORT || '8799', 10);
  const api = createServer();
  api.server.listen(port, '127.0.0.1', function () {
    console.log('[mock] 队列与 mock 投稿页已启动：http://127.0.0.1:' + port);
    console.log('[mock] 管理密码：' + MOCK_PWD + ' ｜ 上传令牌：' + MOCK_TOKEN);
    console.log('[mock] 投稿页：/bili/upload ｜ 状态：/mock/state');
  });
}
