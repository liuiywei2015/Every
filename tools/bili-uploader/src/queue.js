'use strict';

// 站点队列客户端：只与 /api/upload-queue 通信。
// 本机接口（claim/progress/ready/complete/fail）统一走 x-biliup-token 请求头；
// 任何调用都不会把 B站 Cookie 发送给站点。

function createQueueClient(cfg, log) {
  const url = cfg.siteBase + '/api/upload-queue';
  const timeoutMs = 20000;

  async function post(action, body, withToken) {
    const payload = Object.assign({ action: action }, body || {});
    const headers = { 'Content-Type': 'application/json' };
    if (withToken) {
      if (!cfg.uploadToken) {
        const e = new Error('缺少 UPLOAD_TOKEN，无法调用本机接口');
        e.code = 'token_missing';
        throw e;
      }
      headers['x-biliup-token'] = cfg.uploadToken;
      headers['x-biliup-worker'] = cfg.workerName;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs);
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
    } catch (e) {
      clearTimeout(timer);
      const err = new Error('队列请求失败：' + (e && e.message ? e.message : e));
      err.code = 'network';
      throw err;
    }
    clearTimeout(timer);
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      const err = new Error('队列返回非 JSON（HTTP ' + res.status + '）');
      err.code = 'bad_response';
      throw err;
    }
    if (!res.ok || data.success === false) {
      const err = new Error((data && data.error) || ('队列接口 HTTP ' + res.status));
      err.code = (data && data.code) || 'http_' + res.status;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  return {
    url: url,
    claim: async function () {
      return post('claim', { worker: cfg.workerName }, true);
    },
    progress: async function (id, status, progress, message) {
      return post('progress', { id: id, status: status, progress: progress, message: message || '' }, true);
    },
    ready: async function (id, message) {
      return post('ready', { id: id, message: message || '' }, true);
    },
    complete: async function (id, meta) {
      return post('complete', {
        id: id,
        bvid: meta.bvid,
        aid: meta.aid,
        cid: meta.cid,
        cover: meta.cover,
        duration: meta.duration,
        biliTitle: meta.title,
        pages: meta.pages || []
      }, true);
    },
    article: async function (id, meta) {
      return post('article', {
        id: id,
        bvid: meta.bvid,
        aid: meta.aid,
        cid: meta.cid,
        cover: meta.cover,
        duration: meta.duration,
        biliTitle: meta.title
      }, true);
    },
    fail: async function (id, reason, screenshot) {
      return post('fail', { id: id, reason: reason || '', screenshot: screenshot || '' }, true);
    }
  };
}

module.exports = { createQueueClient };
