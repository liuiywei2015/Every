// Cloudflare Pages Function: /api/articles
// 文章系统后端接口（文章区浏览 / 用户投稿 / 管理员审批）
//
// POST /api/articles  body.action 取值：
//   list        公开：已通过文章列表（关键词 / 标签 / 作者 / 排序 / 分页 + 标签聚合）
//   detail      公开：文章详情（待审 / 已驳回仅作者本人或管理员可读），并做浏览量合并写入
//   mine        登录用户：自己提交的全部文章（含待审核 / 已驳回）
//   uploadAsset 登录用户：单张图片 / 单个附件上传到投稿草稿区（逐个小写入，避免单篇一次写入过大）
//   submit      登录用户：新建或编辑投稿，写入后状态一律重置为 pending
//   review      管理员：listing 待审列表 / approve 通过 / reject 驳回 / revoke 撤销 / all 全部文章
//   delete      管理员：删除文章（连同 article:{id} 的全部附件键与索引条目）
//   like        登录用户：点赞（同一用户重复调用幂等，返回最新点赞数）
//   unlike      登录用户：取消点赞（未点过时幂等返回）
//   commentList 公开：评论列表（最新在前，分页）
//   commentAdd  登录用户：发表评论（同人同文 8 秒内重复提交不重复写入）
// GET  /api/articles?action=asset&id=&assetId=[&authorId=|&pwd=]
//   读取附件二进制：图片 inline、文件 attachment；非公开文章的附件需作者或管理员身份
//
// KV key 约定（绑定名 GUESTBOOK，见 wrangler.toml）：
//   article:{id}                 -> { id, title, body, tags[], links[], images[], files[],
//                                     authorId, authorName, status, createdAt, updatedAt,
//                                     reviewedAt, rejectReason, views, viewsAt }
//   article:index                -> 摘要索引数组 [{ id, title, tags, authorId, authorName, status,
//                                     createdAt, updatedAt, summary, imgCount, fileCount, views, kw }]
//                                    最多 500 条，新文章 unshift 到最前
//   article:{id}:asset:{assetId} -> { name, type, size, kind, data(base64) }
//   article:draft:{draft}        -> { images: [...], files: [...] }   投稿草稿清单（提交后清除）
//   article:draft:{draft}:asset:{assetId} -> 同上，提交时迁移到正式 article:{id}:asset: 下
//
// status 取值：pending（待审核）/ approved（已通过）/ rejected（已驳回）
// 管理员密码校验方式与 admin-rooms.js / suggestions.js 保持一致（env.GUESTBOOK.get('admin_pwd')）。

const DEFAULT_ADMIN_PWD = 'liuyiwei150314';

const KEY_INDEX = 'article:index';
const PREFIX_ARTICLE = 'article:';
const PREFIX_DRAFT = 'article:draft:';
const INDEX_MAX = 500;
const ACCOUNT_PREFIX = 'account:';

// 正文与结构约束（接口侧二次校验，不依赖前端）
const TITLE_MIN = 1;      // 标题可以为空或极短，留空时后端用正文首段兜底
const TITLE_MAX = 120;
const BODY_MIN = 1;       // 正文不再要求凑字数
const BODY_MAX = 20000;
const TAG_MAX_COUNT = 5;
const TAG_MAX_LEN = 20;
const LINK_MAX_COUNT = 10;
const LINK_MAX_LEN = 500;
const IMAGE_MAX_COUNT = 6;
const FILE_MAX_COUNT = 3;
const REASON_MAX_LEN = 200;
const BLOCK_MAX_COUNT = 80;   // 图文混排块上限（文字段与图片段各算一块）

// 体积约束（字节）
const IMG_MAX_BYTES = 300 * 1024;
const IMG_TOTAL_BYTES = Math.round(1.2 * 1024 * 1024);
const FILE_MAX_BYTES = 2 * 1024 * 1024;
const FILE_TOTAL_BYTES = 3 * 1024 * 1024;
const ASSET_DATA_MAX = 4 * 1024 * 1024; // 单次上传的 base64 原始串上限

// 视频约束：KV 单值上限 25MB，base64 后膨胀约 4/3，这里按 8MB 原始体积控量
const VIDEO_MAX_COUNT = 1;
const VIDEO_MAX_BYTES = 8 * 1024 * 1024;
const VIDEO_TOTAL_BYTES = 8 * 1024 * 1024;
const VIDEO_DATA_MAX = 12 * 1024 * 1024; // 视频 base64 串上限（8MB * 4/3 ≈ 10.7MB）
const KIND_VIDEO = 'video';
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv)$/i;

// 分页
const PAGE_SIZE_DEFAULT = 12;
const PAGE_SIZE_MAX = 50;

// 浏览量合并写入：同一篇文章 5 分钟内最多写一次 KV
const VIEW_WINDOW_MS = 5 * 60 * 1000;

// ---------- 点赞 / 评论（独立 KV 键）----------
// 点赞与评论不写 article:{id} 主键：主键已承担正文 + 浏览量写入，
// 混写会与浏览量合并写入互相覆盖。改用一个文章两个独立键，写入各自幂等。
//   article:like:{id} -> { c: 点赞数, u: { [userId]: ts } }  同一用户重复点赞不增长
//   article:cmt:{id}  -> [ { id, uid, name, text, at }, ... ] 最新在前，最多 CMT_MAX 条
const PREFIX_LIKE = 'article:like:';
const PREFIX_CMT = 'article:cmt:';
const LIKE_USERS_MAX = 5000;      // 单篇最多记录的去重用户数，超出按最早加入淘汰
const CMT_MAX = 200;              // 单篇保留的评论条数上限
const CMT_TEXT_MAX = 500;         // 单条评论字符上限
const CMT_DEDUPE_MS = 8000;       // 同人同文 8 秒内重复提交视为同一条，防抖重复写入
const CMT_PAGE_SIZE = 20;
const CMT_PAGE_SIZE_MAX = 50;

// ---------- 站内通知（@ 提及）----------
// 通知独立成键，与文章主键 / 评论键解耦，避免与浏览量合并写入互相覆盖：
//   notif:{uid} -> [ { id, type, at, fromId, fromName, articleId, title, kind, text, read } ]
// 最新在前，单用户最多保留 NOTIF_KEEP 条，NOTIF_TTL 秒后由 KV 自动回收。
const PREFIX_NOTIF = 'notif:';
const NOTIF_KEEP = 60;
const NOTIF_TTL = 60 * 24 * 3600;
const MENTION_MAX = 10;       // 单篇最多 @ 的人数
const NOTIF_TEXT_MAX = 80;    // 通知摘要里引用正文的字数上限

const STATUS_SET = { pending: 1, approved: 1, rejected: 1 };

// ---------- AI 预审（Workers AI）----------
const AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
// 视觉模型候选：llama-4-scout 原生支持图像输入且免许可，实测可用；
// llama-3.2-11b-vision 需账号先同意 Meta 许可，作为兜底。
const AI_VISION_MODELS = [
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/meta/llama-3.2-11b-vision-instruct'
];
const AI_BATCH_MAX = 3;        // 单次请求最多预审篇数，避免函数超时
const AI_TEXT_MAX = 1500;      // 送模型的正文上限
const AI_REASON_MAX = 160;     // 回写理由长度上限
const AI_IMG_MAX = 3;          // 单篇最多送视觉模型的图片数
const AI_IMG_BYTES_MAX = 600 * 1024;
const ASSET_RISK_EXT = ['exe', 'bat', 'cmd', 'ps1', 'vbs', 'js', 'jar', 'msi', 'scr', 'com', 'pif', 'apk', 'dll', 'sh', 'lnk', 'iso'];

// ---------- 发布链路 AI 审核（submit / commentAdd 写入前自动判定）----------
// 三档结论：block（违规且置信度达标，直接拦截）/ pass（正常且置信度达标，直接放行）
//           / manual（无法判定或置信不足，转人工待审）
// env.AI 未绑定时 hasAI() 为 false，投稿与评论完全保持原人工流程，不阻塞发布。
const AI_BLOCK_SCORE = 60;      // 评论：判定违规且置信度 >= 60 才拦截，避免误杀
const AI_PASS_SCORE = 60;       // 评论：判定正常且置信度 >= 60 才自动放行，否则转人工
// 投稿侧单独放宽：只对明确的违规拦，其余一律放行
const AI_SUBMIT_BLOCK_SCORE = 92;  // 投稿违规置信度 >= 92 才拦截
const AI_SUBMIT_PASS_SCORE = 20;   // 投稿正常置信度 >= 20 即自动放行
// 投稿的标题 / 标签 / 外链 / 正文不再送模型审核（AI 只判定媒体内容，文本不参与）
const AI_TEXT_GATE = false;
const AI_GATE_TIMEOUT_MS = 20000; // 单次审核超时上限，超时按"无法判定"转人工，不阻塞提交
const AI_CMT_TEXT_MAX = 500;    // 评论送模型的字数上限（与 CMT_TEXT_MAX 一致）

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function fail(status, error, code) {
  const body = { ok: false, error };
  if (code) body.code = code;
  return json(body, status);
}

function str(v) {
  return typeof v === 'string' ? v : '';
}

function trimStr(v) {
  return str(v).replace(/^\s+|\s+$/g, '');
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isHttpUrl(u) {
  return /^https?:\/\/[^\s]+$/i.test(u);
}

function bytesOfBase64(b64) {
  // base64 解码后的近似字节数（用于体积校验，避免真的解码大串）
  const s = String(b64 || '');
  const pad = s.endsWith('==') ? 2 : (s.endsWith('=') ? 1 : 0);
  return Math.floor(s.length * 3 / 4) - pad;
}

// 视频类型判定：优先看 MIME，退回扩展名
function isVideoAsset(type, name) {
  const t = String(type || '').toLowerCase();
  if (t.indexOf('video/') === 0) return true;
  return VIDEO_EXT_RE.test(String(name || ''));
}

function base64ToBytes(b64) {
  const bin = atob(String(b64 || ''));
  const len = bin.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function listKeys(env, prefix) {
  const names = [];
  let cursor;
  do {
    const res = await env.GUESTBOOK.list({ prefix, cursor });
    for (const item of (res.keys || [])) names.push(item.name);
    cursor = res.cursor;
  } while (cursor);
  return names;
}

async function getAdminPwd(env) {
  try {
    return (await env.GUESTBOOK.get('admin_pwd')) || DEFAULT_ADMIN_PWD;
  } catch (err) {
    return DEFAULT_ADMIN_PWD;
  }
}

// ---------- @ 提及：解析 / 写通知 ----------
// 客户端只提交被提及者的 userId，昵称等服务端不信任；去重、剔除作者本人、限条数
function pickMentionIds(body, selfId) {
  const raw = Array.isArray(body && body.mentions) ? body.mentions : [];
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const it = raw[i];
    const id = trimStr(it && typeof it === 'object' ? (it.id || it.userId) : it);
    if (!id || id === selfId) continue;
    if (out.indexOf(id) >= 0) continue;
    out.push(id);
    if (out.length >= MENTION_MAX) break;
  }
  return out;
}

// 单个用户的通知队列：同类型 + 同文章只保留最新一条，避免反复编辑刷屏
async function pushNotify(env, uid, item) {
  if (!uid || !item) return false;
  try {
    const key = PREFIX_NOTIF + uid;
    const raw = await env.GUESTBOOK.get(key, 'json');
    const list = Array.isArray(raw) ? raw.slice() : [];
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (it && it.type === item.type && it.articleId === item.articleId && it.fromId === item.fromId) list.splice(i, 1);
    }
    list.unshift(item);
    await env.GUESTBOOK.put(key, JSON.stringify(list.slice(0, NOTIF_KEEP)), { expirationTtl: NOTIF_TTL });
    return true;
  } catch (err) {
    return false; // 通知失败不回滚发布主流程
  }
}

async function notifyMentions(env, article, mentionIds) {
  if (!article || !Array.isArray(mentionIds) || !mentionIds.length) return false;
  const at = Date.now();
  const text = String(article.body || '').replace(/\s+/g, ' ').slice(0, NOTIF_TEXT_MAX);
  let ok = false;
  for (let i = 0; i < mentionIds.length; i++) {
    const done = await pushNotify(env, mentionIds[i], {
      id: genId(),
      type: 'mention',
      at: at,
      fromId: str(article.authorId),
      fromName: str(article.authorName),
      articleId: str(article.id),
      title: str(article.title),
      kind: article.kind === KIND_VIDEO ? KIND_VIDEO : 'article',
      text: text,
      read: false
    });
    if (done) ok = true;
  }
  return ok;
}

async function readIndex(env) {
  try {
    const raw = await env.GUESTBOOK.get(KEY_INDEX, 'json');
    return Array.isArray(raw) ? raw : [];
  } catch (err) {
    return [];
  }
}

async function writeIndex(env, list) {
  const capped = list.slice(0, INDEX_MAX);
  await env.GUESTBOOK.put(KEY_INDEX, JSON.stringify(capped));
  return capped;
}

// 作者信息以服务端数据为准，避免客户端伪造昵称与邮箱
// 返回 { name, email }；name 为空时用邮箱前缀兜底，保证文章总有署名
async function lookupAuthor(env, authorId) {
  const out = { name: '', email: '' };
  if (!authorId) return out;
  try {
    const acc = await env.GUESTBOOK.get(ACCOUNT_PREFIX + authorId, 'json');
    if (acc && typeof acc === 'object') {
      out.name = trimStr(acc.name || '');
      out.email = trimStr(acc.email || '');
    }
  } catch (err) {
    /* 忽略：取不到时按空处理 */
  }
  if (!out.name && out.email) {
    const at = out.email.indexOf('@');
    out.name = at > 0 ? out.email.slice(0, at) : out.email;
  }
  return out;
}

// ---- B站嵌入：站外视频标识与展示元数据 ----
// 站点不再保存视频文件本体：视频条目只记录 BV/av 标识、分 P 与展示元数据，
// 播放交给 B站官方外链播放器（player.bilibili.com），绕开 KV 容量与 R2 绑定限制。
const BILI_VIEW_API = 'https://api.bilibili.com/x/web-interface/view';
const BILI_REFERER = 'https://www.bilibili.com/';
const BILI_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const BILI_TIMEOUT_MS = 9000;
const BILI_TIMEOUT_MIRROR_MS = 6000;
const BILI_PAGE_MAX = 200;
const BILI_TITLE_MAX = 200;
// 主接口在部分边缘节点不可达或被风控时依次回退到备用域名（同一接口路径）
const BILI_VIEW_MIRRORS = [
  'https://api.biliapi.net/x/web-interface/view',
  'https://www.bilibili.com/x/web-interface/view'
];
// 最近一次抓取失败的上游信息，仅用于诊断返回，不参与业务判断
let lastBiliDiag = '';

function biliTrim(v) { return trimStr(v).replace(/\s+/g, ' '); }

// 把用户粘贴的任意形式（BV 号 / av 号 / 完整链接 / b23.tv 短链）解析成标识
function parseBiliRef(raw) {
  const s = trimStr(raw);
  const out = { bvid: '', aid: 0, p: 0, shortUrl: '' };
  if (!s) return out;
  const mShort = s.match(/(?:https?:\/\/)?(?:b23\.tv|bili2233\.cn)\/[0-9A-Za-z]+/i);
  if (mShort) out.shortUrl = mShort[0].indexOf('http') === 0 ? mShort[0] : 'https://' + mShort[0];
  const mBv = s.match(/BV[0-9A-Za-z]{10}/);
  if (mBv) out.bvid = mBv[0];
  if (!out.bvid) {
    const mAv = s.match(/(?:^|[^0-9A-Za-z])av(\d{1,12})(?:[^0-9]|$)/i);
    if (mAv) out.aid = Number(mAv[1]) || 0;
    if (!out.aid) {
      const mNum = s.match(/[?&]aid=(\d{1,12})/i);
      if (mNum) out.aid = Number(mNum[1]) || 0;
    }
  }
  const mP = s.match(/[?&]p=(\d{1,6})(?:[^0-9]|$)/i);
  if (mP) out.p = Math.min(BILI_PAGE_MAX, Math.max(1, Number(mP[1]) || 1));
  return out;
}

// 短链跟 302 取最终地址（b23.tv 会跳回 bilibili.com/video/BV...）
async function resolveBiliShort(url) {
  if (!url) return '';
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, BILI_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': BILI_UA, 'Referer': BILI_REFERER },
      signal: ctrl.signal
    });
    const finalUrl = (resp && resp.url) || '';
    if (resp && resp.body && typeof resp.body.cancel === 'function') {
      try { await resp.body.cancel(); } catch (e0) { /* 只关心跳转地址 */ }
    }
    if (!finalUrl) lastBiliDiag = 'short:no_location';
    return finalUrl;
  } catch (err) {
    lastBiliDiag = 'short:' + ((err && err.name) || 'error');
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function normalizeBiliCover(u) {
  const s = trimStr(u);
  if (!s) return '';
  if (s.indexOf('//') === 0) return 'https:' + s;
  if (/^http:\/\//i.test(s)) return s.replace(/^http:/i, 'https:');
  return s;
}

// B站对数据中心出口 IP 会以 412 风控；先用官方 spi 接口换一个 buvid3 作为 Cookie 再请求
let biliBuvid = '';
async function ensureBiliBuvid() {
  if (biliBuvid) return biliBuvid;
  const grab = function (cookieText) {
    const m = /(?:^|[;,\s])buvid3=([^;,\s]+)/i.exec(cookieText || '');
    return m ? m[1] : '';
  };
  // 1) 官方指纹接口直接下发 b_3 / b_4
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, BILI_TIMEOUT_MIRROR_MS);
    try {
      const resp = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
        headers: { 'User-Agent': BILI_UA, 'Referer': BILI_REFERER, 'Accept': 'application/json, text/plain, */*' },
        signal: ctrl.signal
      });
      if (resp && resp.ok) {
        let j = null;
        try { j = await resp.json(); } catch (e0) { j = null; }
        const b3 = j && j.data ? (j.data.b_3 || j.data.buvid3) : '';
        if (b3) { biliBuvid = String(b3); return biliBuvid; }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch (e1) { /* 继续尝试首页 Set-Cookie */ }
  // 2) 退一步读首页响应的 Set-Cookie
  try {
    const ctrl2 = new AbortController();
    const timer2 = setTimeout(function () { ctrl2.abort(); }, BILI_TIMEOUT_MIRROR_MS);
    try {
      const resp2 = await fetch(BILI_REFERER, {
        headers: { 'User-Agent': BILI_UA, 'Accept': 'text/html,application/xhtml+xml' },
        signal: ctrl2.signal
      });
      if (resp2) {
        const ck = typeof resp2.headers.get === 'function' ? (resp2.headers.get('set-cookie') || '') : '';
        const got = grab(ck);
        if (resp2.body && typeof resp2.body.cancel === 'function') { try { await resp2.body.cancel(); } catch (e2) { /* 只要 Cookie */ } }
        if (got) { biliBuvid = got; return biliBuvid; }
      }
    } finally {
      clearTimeout(timer2);
    }
  } catch (e3) { /* 取不到就按无 Cookie 请求 */ }
  return biliBuvid;
}

// 从 HTML 里按花括号配平截出 JSON 对象（B站 __INITIAL_STATE__ 体积很大，不能靠贪婪正则）
function grabJsonObject(text, from) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = from; i < text.length; i++) {
    const ch = text.charAt(i);
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(from, i + 1);
    }
  }
  return '';
}

// 接口被风控（HTTP 412）时的兜底：抓视频页 HTML 里的 __INITIAL_STATE__，
// 取出与 view 接口等价的 bvid/aid/title/pic/duration/pages 字段
async function fetchBiliHtmlView(ref) {
  const seg = ref && ref.bvid ? ref.bvid : (ref && ref.aid ? ('av' + String(ref.aid)) : '');
  if (!seg) return null;
  const note = function (s) { lastBiliDiag = lastBiliDiag ? (lastBiliDiag + ' | ' + s) : s; };
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, BILI_TIMEOUT_MS);
  try {
    const headers = {
      'User-Agent': BILI_UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9'
    };
    if (biliBuvid) headers['Cookie'] = 'buvid3=' + biliBuvid;
    const resp = await fetch('https://www.bilibili.com/video/' + encodeURIComponent(seg) + '/', {
      headers: headers,
      redirect: 'follow',
      signal: ctrl.signal
    });
    if (!resp || !resp.ok) { note('html:http_' + (resp ? resp.status : 'none')); return null; }
    const text = await resp.text();
    const anchor = text.indexOf('window.__INITIAL_STATE__=');
    if (anchor < 0) { note('html:no_state'); return null; }
    const start = text.indexOf('{', anchor);
    if (start < 0) { note('html:no_state'); return null; }
    let raw = grabJsonObject(text, start);
    if (!raw) { note('html:bad_state'); return null; }
    raw = raw.replace(/([:,\[])\s*undefined/g, '$1null');
    let st = null;
    try { st = JSON.parse(raw); } catch (e0) { note('html:bad_json'); return null; }
    const vd = st && st.videoData ? st.videoData : null;
    if (!vd) { note('html:no_video'); return null; }
    return {
      bvid: trimStr(vd.bvid),
      aid: Number(vd.aid) || 0,
      title: vd.title,
      pic: vd.pic,
      duration: Number(vd.duration) || 0,
      pages: Array.isArray(vd.pages) ? vd.pages : []
    };
  } catch (err) {
    note('html:' + ((err && err.name) || 'error'));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// 代理 api.bilibili.com/x/web-interface/view：B站接口对缺少 Referer/UA 的请求直接拒绝
async function fetchBiliView(ref) {
  const qs = ref && ref.bvid ? ('bvid=' + encodeURIComponent(ref.bvid)) : (ref && ref.aid ? ('aid=' + encodeURIComponent(String(ref.aid))) : '');
  if (!qs) return null;
  const urls = [BILI_VIEW_API].concat(BILI_VIEW_MIRRORS);
  const notes = [];
  const attempt = async function (cookie) {
    for (let i = 0; i < urls.length; i++) {
      const host = urls[i].split('/')[2];
      const ctrl = new AbortController();
      const budget = i === 0 ? BILI_TIMEOUT_MS : BILI_TIMEOUT_MIRROR_MS;
      const timer = setTimeout(function () { ctrl.abort(); }, budget);
      try {
        const headers = {
          'User-Agent': BILI_UA,
          'Referer': BILI_REFERER,
          'Accept': 'application/json, text/plain, */*',
          'Accept-Language': 'zh-CN,zh;q=0.9'
        };
        if (cookie) headers['Cookie'] = cookie;
        const resp = await fetch(urls[i] + '?' + qs, { headers: headers, signal: ctrl.signal });
        if (!resp || !resp.ok) { notes.push(host + ':http_' + (resp ? resp.status : 'none')); continue; }
        let j = null;
        try { j = await resp.json(); } catch (e1) { notes.push(host + ':bad_json'); continue; }
        if (!j || j.code !== 0 || !j.data) { notes.push(host + ':code_' + (j ? j.code : 'null')); continue; }
        return j.data;
      } catch (err) {
        notes.push(host + ':' + ((err && err.name) || 'error'));
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  };
  let data = await attempt('');
  if (!data) {
    const bv = await ensureBiliBuvid();
    if (bv) {
      notes.push('retry_with_buvid');
      data = await attempt('buvid3=' + bv + '; b_nut=' + Math.floor(Date.now() / 1000));
    }
  }
  if (data) { lastBiliDiag = ''; return data; }
  // 三个接口域名全被风控时，最后一次机会：读视频页 HTML
  const apiNotes = notes.join(' | ');
  lastBiliDiag = '';
  const htmlView = await fetchBiliHtmlView(ref);
  if (htmlView) { lastBiliDiag = ''; return htmlView; }
  lastBiliDiag = apiNotes + (lastBiliDiag ? ' | ' + lastBiliDiag : '');
  return null;
}

// 压成站点需要的展示元数据（多 P 默认第 1 P，允许指定）
function biliMetaFromView(data, wantP) {
  if (!data || typeof data !== 'object') return null;
  const bvid = trimStr(data.bvid);
  const aid = Number(data.aid) || 0;
  if (!bvid && !aid) return null;
  const pages = Array.isArray(data.pages) ? data.pages : [];
  const pageList = [];
  for (let i = 0; i < pages.length && pageList.length < BILI_PAGE_MAX; i++) {
    const pg = pages[i] || {};
    pageList.push({
      page: Number(pg.page) || (i + 1),
      cid: Number(pg.cid) || 0,
      part: biliTrim(pg.part).slice(0, 120),
      duration: Number(pg.duration) || 0
    });
  }
  let p = Number(wantP) || 1;
  if (p < 1) p = 1;
  if (pageList.length && p > pageList.length) p = 1;
  const cur = pageList[p - 1] || null;
  return {
    source: 'bilibili',
    bvid: bvid,
    aid: aid,
    cid: cur ? cur.cid : (Number(data.cid) || 0),
    p: p,
    pageCount: pageList.length || 1,
    part: cur ? cur.part : '',
    title: biliTrim(data.title).slice(0, BILI_TITLE_MAX),
    cover: normalizeBiliCover(data.pic),
    duration: Number(data.duration) || 0,
    pages: pageList
  };
}

// 索引与接口返回共用：只留播放与展示必需字段，避免写入热点键膨胀
function slimBiliMeta(v) {
  if (!v || typeof v !== 'object') return null;
  const bvid = trimStr(v.bvid);
  const aid = Number(v.aid) || 0;
  if (!bvid && !aid) return null;
  return {
    source: 'bilibili',
    bvid: bvid,
    aid: aid,
    cid: Number(v.cid) || 0,
    p: Math.max(1, Number(v.p) || 1),
    pageCount: Math.max(1, Number(v.pageCount) || 1),
    title: biliTrim(v.title).slice(0, BILI_TITLE_MAX),
    cover: normalizeBiliCover(v.cover),
    duration: Number(v.duration) || 0
  };
}

// 客户端提交的 bili 对象同样清洗：字段类型、长度、分 P 数量全部兜住
function pickBiliMeta(v) {
  const slim = slimBiliMeta(v);
  if (!slim) return null;
  const pages = Array.isArray(v.pages) ? v.pages.slice(0, BILI_PAGE_MAX) : [];
  const list = [];
  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i] || {};
    list.push({
      page: Number(pg.page) || (i + 1),
      cid: Number(pg.cid) || 0,
      part: biliTrim(pg.part).slice(0, 120),
      duration: Number(pg.duration) || 0
    });
  }
  return {
    source: 'bilibili',
    bvid: slim.bvid,
    aid: slim.aid,
    cid: slim.cid,
    p: slim.p,
    pageCount: list.length || slim.pageCount,
    part: biliTrim(v.part).slice(0, 120),
    title: slim.title,
    cover: slim.cover,
    duration: slim.duration,
    pages: list
  };
}

// 统一入口：短链跟跳转 → 解析标识 → 抓接口。任一步失败返回 null，由调用方退回手填
async function resolveBiliMeta(rawInput, wantP) {
  const s = trimStr(rawInput);
  if (!s) return null;
  let ref = parseBiliRef(s);
  if (!ref.bvid && !ref.aid) {
    const seed = ref.shortUrl || (/^[0-9A-Za-z.-]+\//.test(s) ? 'https://' + s : '');
    if (!seed) return null;
    const finalUrl = await resolveBiliShort(seed);
    if (!finalUrl) return null;
    ref = parseBiliRef(finalUrl);
  }
  if (!ref.bvid && !ref.aid) return null;
  const wantedP = Number(wantP) > 0 ? Number(wantP) : ref.p;
  const data = await fetchBiliView(ref);
  if (!data) return null;
  return biliMetaFromView(data, wantedP);
}

async function handleBiliMeta(env, body) {
  const raw = trimStr(body.url) || trimStr(body.biliUrl) || trimStr(body.bvid)
    || (Number(body.aid) > 0 ? 'av' + String(Number(body.aid)) : '');
  const p = Number(body.p) || 0;
  const meta = await resolveBiliMeta(raw, p);
  if (!meta) {
    // 抓取失败不算错误：前端改为手填标题/封面后照常发布
    return json({ ok: false, code: 'bili_fetch_failed', message: '暂时无法获取该视频信息，可以手动填写标题后继续发布', upstream: lastBiliDiag });
  }
  return json({ ok: true, bili: meta });
}

// 列表/索引共用的媒体摘要：只保留播放与封面所需的最小字段，
// 绝不把 base64 或完整附件数组写进 article:index（该键是全站唯一索引，属写入热点）
function slimVideoMeta(it) {
  if (!it || typeof it !== 'object') return null;
  const assetId = trimStr(it.assetId);
  if (!assetId) return null;
  return {
    assetId: assetId,
    name: trimStr(it.name) || 'video.mp4',
    type: trimStr(it.type) || 'video/mp4',
    size: typeof it.size === 'number' ? it.size : 0
  };
}

// 从附件列表里挑默认播放视频：优先显式 kind=video，其次按 MIME/扩展名判定
function pickVideoMeta(list) {
  const arr = Array.isArray(list) ? list : [];
  for (const it of arr) {
    if (!it || typeof it !== 'object') continue;
    if (it.kind === KIND_VIDEO || isVideoAsset(it.type, it.name)) return slimVideoMeta(it);
  }
  return null;
}

function slimCoverMeta(it) {
  if (!it || typeof it !== 'object') return null;
  const assetId = trimStr(it.assetId);
  if (!assetId) return null;
  return {
    assetId: assetId,
    name: trimStr(it.name) || 'cover.jpg',
    type: trimStr(it.type) || 'image/jpeg'
  };
}

// 附件播放地址：GET /api/articles?action=asset 不支持 POST body，只能用查询参数
function assetUrl(id, assetId) {
  return '/api/articles?action=asset&id=' + encodeURIComponent(String(id || '')) +
    '&assetId=' + encodeURIComponent(String(assetId || ''));
}

function makeSummary(article) {
  // 图文混排：摘要只取第一段文字块，避免图片穿插后摘要从中间截断
  const blocks0 = Array.isArray(article.blocks) ? article.blocks : [];
  let firstText = '';
  for (const b of blocks0) {
    if (b && b.type === 'text') { firstText = str(b.text); break; }
  }
  const body = (firstText || str(article.body)).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  const summary = body.length > 80 ? body.slice(0, 80) + '…' : body;
  const tags = Array.isArray(article.tags) ? article.tags : [];
  const kw = (str(article.title) + ' ' + str(article.body) + ' ' + tags.join(' ')).toLowerCase().slice(0, 400);
  // 视频条目：索引里只留默认视频与封面元信息，列表接口可直接拼出播放/封面地址
  const videoMeta = pickVideoMeta(article.files);
  const biliMeta = slimBiliMeta(article.bili);
  const coverMeta = slimCoverMeta((Array.isArray(article.images) ? article.images : [])[0]);
  return {
    id: article.id,
    title: article.title,
    kind: article.kind === KIND_VIDEO ? KIND_VIDEO : 'article',
    video: videoMeta,
    bili: biliMeta,
    cover: coverMeta,
    tags: tags,
    authorId: article.authorId,
    authorName: article.authorName,
    authorEmail: article.authorEmail,
    status: article.status,
    createdAt: article.createdAt,
    updatedAt: article.updatedAt,
    summary: summary,
    imgCount: Array.isArray(article.images) ? article.images.length : 0,
    fileCount: Array.isArray(article.files) ? article.files.length : 0,
    views: typeof article.views === 'number' ? article.views : 0,
    kw: kw
  };
}

// 索引内替换（同 id 先移除再插入），返回新索引数组
function upsertIndex(list, summary, toFront) {
  const next = list.filter(function (it) { return !(it && it.id === summary.id); });
  if (toFront) next.unshift(summary);
  else next.push(summary);
  return next;
}

function pickTags(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const raw of v) {
    const tag = trimStr(raw);
    if (!tag) continue;
    if (tag.length > TAG_MAX_LEN) return { error: '单个标签不能超过 ' + TAG_MAX_LEN + ' 字', code: 'tag_len' };
    if (out.indexOf(tag) < 0) out.push(tag);
  }
  if (out.length > TAG_MAX_COUNT) return { error: '标签最多 ' + TAG_MAX_COUNT + ' 个', code: 'tag_max' };
  return { tags: out };
}

function pickLinks(v) {
  if (!Array.isArray(v)) return { links: [] };
  const out = [];
  for (const raw of v) {
    const link = trimStr(raw);
    if (!link) continue;
    if (link.length > LINK_MAX_LEN) return { error: '单个链接过长', code: 'link_len' };
    if (!isHttpUrl(link)) return { error: '链接必须以 http:// 或 https:// 开头', code: 'link_bad' };
    out.push(link);
  }
  if (out.length > LINK_MAX_COUNT) return { error: '相关链接最多 ' + LINK_MAX_COUNT + ' 条', code: 'link_max' };
  return { links: out };
}

function pickAssetIds(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const raw of v) {
    const id = trimStr(raw);
    if (id && out.indexOf(id) < 0) out.push(id);
  }
  return out;
}

// 图文混排块：按作者排布顺序保存 [{ type:'text', text }] / [{ type:'image', assetId }]
// 图片块的 assetId 必须落在本次提交的图片清单内，否则丢弃（防止引用未上传资源）
function pickBlocks(v, imageIds) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') continue;
    if (raw.type === 'image') {
      const aid = trimStr(raw.assetId);
      if (!aid || imageIds.indexOf(aid) < 0) continue;
      out.push({ type: 'image', assetId: aid });
    } else {
      const text = str(raw.text).replace(/\r\n/g, '\n').replace(/^\s+|\s+$/g, '');
      if (!text) continue;
      out.push({ type: 'text', text: text });
    }
    if (out.length >= BLOCK_MAX_COUNT) break;
  }
  return out;
}

// 由块结构还原纯文本正文：AI 审核、摘要、站内搜索仍按纯文本处理
function blocksToText(blocks) {
  const parts = [];
  for (const b of blocks) {
    if (b && b.type === 'text') parts.push(b.text);
  }
  return parts.join('\n\n');
}

// 块内的图片顺序即展示顺序：据此重排 images 参数，保证老逻辑（封面/张数）与块一致
function blockImageIds(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b && b.type === 'image' && out.indexOf(b.assetId) < 0) out.push(b.assetId);
  }
  return out;
}

// 清理草稿：清单键 + 其下全部附件键（提交或放弃后调用）
async function clearDraft(env, draft) {
  if (!draft) return;
  const names = await listKeys(env, PREFIX_DRAFT + draft + ':asset:');
  for (const name of names) {
    await env.GUESTBOOK.delete(name);
  }
  await env.GUESTBOOK.delete(PREFIX_DRAFT + draft);
}

async function readDraft(env, draft) {
  try {
    const raw = await env.GUESTBOOK.get(PREFIX_DRAFT + draft, 'json');
    if (raw && typeof raw === 'object') {
      return {
        images: Array.isArray(raw.images) ? raw.images : [],
        files: Array.isArray(raw.files) ? raw.files : []
      };
    }
  } catch (err) {
    /* 忽略 */
  }
  return { images: [], files: [] };
}

function sumBytes(list) {
  let total = 0;
  for (const it of list) {
    if (it && typeof it.size === 'number') total += it.size;
  }
  return total;
}

// ---------- 各 action 实现 ----------

async function handleList(env, body) {
  const index = await readIndex(env);
  const qRaw = trimStr(body.q).toLowerCase();
  const authorRaw = trimStr(body.author).toLowerCase();
  const sort = body.sort === 'hot' ? 'hot' : 'new';
  const tagList = Array.isArray(body.tags)
    ? body.tags.map(function (t) { return trimStr(t); }).filter(function (t) { return !!t; })
    : (trimStr(body.tag) ? [trimStr(body.tag)] : []);

  const approved = index.filter(function (it) { return it && it.status === 'approved'; });

  // 分区互斥：kind=video 只出视频条目，kind=article 只出图文条目；
  // 不传 kind 时保持原行为（混合），兼容首页混合流与旧调用方。
  const kindWant = trimStr(body.kind).toLowerCase();
  let scoped = approved;
  if (kindWant === KIND_VIDEO) {
    scoped = approved.filter(function (it) { return it && it.kind === KIND_VIDEO; });
  } else if (kindWant === 'article') {
    scoped = approved.filter(function (it) { return !it || it.kind !== KIND_VIDEO; });
  }

  // 标签聚合：基于当前分区内已通过条目，避免视频页出现只能筛出空结果的标签
  const tagCount = {};
  for (const it of scoped) {
    const tags = Array.isArray(it.tags) ? it.tags : [];
    for (const tag of tags) {
      if (!tag) continue;
      tagCount[tag] = (tagCount[tag] || 0) + 1;
    }
  }
  const tagList0 = Object.keys(tagCount).map(function (name) {
    return { name: name, count: tagCount[name] };
  });
  tagList0.sort(function (a, b) {
    if (b.count !== a.count) return b.count - a.count;
    return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
  });

  let list = scoped;
  if (qRaw) {
    list = list.filter(function (it) {
      const kw = str(it.kw).toLowerCase();
      const title = str(it.title).toLowerCase();
      const tags = (Array.isArray(it.tags) ? it.tags.join(' ') : '').toLowerCase();
      return kw.indexOf(qRaw) >= 0 || title.indexOf(qRaw) >= 0 || tags.indexOf(qRaw) >= 0;
    });
  }
  if (tagList.length) {
    list = list.filter(function (it) {
      const tags = Array.isArray(it.tags) ? it.tags : [];
      for (const tag of tagList) {
        if (tags.indexOf(tag) >= 0) return true;
      }
      return false;
    });
  }
  if (authorRaw) {
    list = list.filter(function (it) {
      const name = str(it.authorName).toLowerCase();
      const id = str(it.authorId).toLowerCase();
      return name.indexOf(authorRaw) >= 0 || id === authorRaw;
    });
  }
  list = list.slice();
  if (sort === 'hot') {
    list.sort(function (a, b) {
      const va = typeof a.views === 'number' ? a.views : 0;
      const vb = typeof b.views === 'number' ? b.views : 0;
      if (vb !== va) return vb - va;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  } else {
    list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  }

  const pageSize = Math.min(Math.max(parseInt(body.pageSize, 10) || PAGE_SIZE_DEFAULT, 1), PAGE_SIZE_MAX);
  const total = list.length;
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);
  const page = Math.min(Math.max(parseInt(body.page, 10) || 1, 1), totalPages);
  const start = (page - 1) * pageSize;
  const pageItems = list.slice(start, start + pageSize);

  // 点赞数 / 评论数：不写进 article:index（该键是全站唯一索引，属写入热点），
  // 改为按当前页逐篇读取两个独立键；只读当前页，读放大上限 = 2 × pageSize。
  const statMap = {};
  await Promise.all(pageItems.map(function (it) {
    const sid = normArticleId(it && it.id);
    if (!sid) return Promise.resolve();
    return readArticleStats(env, sid, '').then(function (st) {
      statMap[sid] = st;
    }).catch(function () { /* 单篇统计失败按 0 处理 */ });
  }));

  // 改造前发布的视频条目：索引里没有 video/cover 摘要，按当前页逐篇读一次文章键回填。
  // 不写回 article:index，避免把全站唯一索引键变成写入热点；读放大上限 = pageSize。
  const needMedia = pageItems.filter(function (it) {
    if (!it || it.kind !== KIND_VIDEO) return false;
    if (it.video && it.video.assetId) return false;
    if (it.bili && (it.bili.bvid || it.bili.aid)) return false;
    return true;
  });
  const mediaMap = {};
  await Promise.all(needMedia.map(function (it) {
    const sid = normArticleId(it && it.id);
    if (!sid) return Promise.resolve();
    return env.GUESTBOOK.get(PREFIX_ARTICLE + sid, 'json').then(function (art) {
      if (!art || typeof art !== 'object') return;
      mediaMap[sid] = {
        video: pickVideoMeta(art.files),
        bili: slimBiliMeta(art.bili),
        cover: slimCoverMeta((Array.isArray(art.images) ? art.images : [])[0])
      };
    }).catch(function () { /* 回填失败按无媒体处理，不影响列表 */ });
  }));

  const articles = pageItems.map(function (it) {
    const sid = normArticleId(it.id);
    const st = statMap[sid] || { likes: 0, comments: 0 };
    const back = mediaMap[sid] || null;
    const kind = it.kind === KIND_VIDEO ? KIND_VIDEO : 'article';
    const videoMeta = (it.video && it.video.assetId)
      ? slimVideoMeta(it.video)
      : (back && back.video ? back.video : null);
    const biliMeta = (it.bili && (it.bili.bvid || it.bili.aid))
      ? slimBiliMeta(it.bili)
      : (back && back.bili ? back.bili : null);
    const coverMeta = (it.cover && it.cover.assetId)
      ? slimCoverMeta(it.cover)
      : (back && back.cover ? back.cover : null);
    const coverUrl = coverMeta ? assetUrl(it.id, coverMeta.assetId) : '';
    return {
      id: it.id,
      title: it.title,
      // kind 是视频条目的权威标记：前端不应再靠中文标签猜测类型
      kind: kind,
      tags: Array.isArray(it.tags) ? it.tags : [],
      authorId: it.authorId,
      authorName: it.authorName,
      authorEmail: it.authorEmail,
      createdAt: it.createdAt,
      summary: it.summary,
      imgCount: it.imgCount || 0,
      fileCount: it.fileCount || 0,
      views: it.views || 0,
      likes: st.likes || 0,
      comments: st.comments || 0,
      // files 与详情页保持同构，feed.js 的 parseMedia 可直接识别 video/*
      files: videoMeta ? [{
        assetId: videoMeta.assetId,
        name: videoMeta.name,
        type: videoMeta.type,
        size: videoMeta.size,
        kind: KIND_VIDEO
      }] : [],
      video: videoMeta ? {
        assetId: videoMeta.assetId,
        name: videoMeta.name,
        type: videoMeta.type,
        size: videoMeta.size,
        url: assetUrl(it.id, videoMeta.assetId)
      } : null,
      cover: coverMeta ? {
        assetId: coverMeta.assetId,
        name: coverMeta.name,
        url: coverUrl
      } : null,
      // B站条目：前端据此渲染官方外链播放器；历史本地上传条目该字段为 null
      bili: biliMeta
    };
  });

  return json({
    ok: true,
    total: total,
    page: page,
    pageSize: pageSize,
    totalPages: totalPages,
    articles: articles,
    tags: tagList0
  });
}

async function handleDetail(env, body) {
  const id = trimStr(body.id);
  if (!id) return fail(400, '缺少文章 ID', 'id_required');

  const article = await env.GUESTBOOK.get(PREFIX_ARTICLE + id.replace(/^article:/, ''), 'json');
  if (!article || typeof article !== 'object') {
    return fail(404, '文章不存在或已被删除', 'not_found');
  }

  const isAuthor = trimStr(body.authorId) && trimStr(body.authorId) === article.authorId;
  let isAdmin = false;
  if (!isAuthor && trimStr(body.password)) {
    const adminPwd = await getAdminPwd(env);
    isAdmin = trimStr(body.password) === adminPwd;
  }

  if (article.status !== 'approved' && !isAuthor && !isAdmin) {
    return fail(403, '文章尚未公开', 'not_public');
  }

  // 浏览量：仅对已通过文章计数，且同一篇 5 分钟内最多写一次 KV
  if (article.status === 'approved') {
    const now = Date.now();
    const last = typeof article.viewsAt === 'number' ? article.viewsAt : 0;
    if (now - last >= VIEW_WINDOW_MS) {
      article.views = (typeof article.views === 'number' ? article.views : 0) + 1;
      article.viewsAt = now;
      try {
        await env.GUESTBOOK.put(PREFIX_ARTICLE + article.id, JSON.stringify(article));
        // 索引同步降频：KEY_INDEX 是全站唯一的文章索引键，每次浏览都重写会把它变成写入热点，
        // 并且并发时容易互相覆盖。改为浏览量每增长 5 次才同步一次，热度排序最多滞后 4 次浏览，
        // 索引写入量降到约 1/5，单篇文章的 views 仍然精确。
        if (article.views % 5 === 0) {
          const index = await readIndex(env);
          let changed = false;
          for (const it of index) {
            if (it && it.id === article.id) {
              it.views = article.views;
              changed = true;
            }
          }
          if (changed) await env.GUESTBOOK.put(KEY_INDEX, JSON.stringify(index));
        }
      } catch (err) {
        /* 计数失败不影响阅读 */
      }
    }
  }

  // 点赞 / 评论：独立键读取，不参与上面的浏览量写入
  const stats = await readArticleStats(env, article.id, trimStr(body.authorId));

  return json({
    ok: true,
    article: article,
    likes: stats.likes,
    comments: stats.comments,
    liked: stats.liked,
    canEdit: !!isAuthor,
    isAdmin: !!isAdmin
  });
}

async function handleMine(env, body) {
  const authorId = trimStr(body.authorId);
  if (!authorId) return fail(401, '请先登录后再查看自己的文章', 'login_required');

  const index = await readIndex(env);
  const mine = index.filter(function (it) { return it && it.authorId === authorId; });
  mine.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });

  const articles = mine.slice(0, 60).map(function (it) {
    return {
      id: it.id,
      title: it.title,
      status: it.status,
      tags: Array.isArray(it.tags) ? it.tags : [],
      summary: it.summary,
      createdAt: it.createdAt,
      updatedAt: it.updatedAt,
      views: it.views || 0,
      imgCount: it.imgCount || 0,
      fileCount: it.fileCount || 0
    };
  });

  // 非已通过的稿件补回 AI 审核结论与驳回理由，供作者在「我的投稿」查看（最多回读 20 条，控制 KV 读次数）
  let extra = 0;
  for (let k = 0; k < articles.length && extra < 20; k++) {
    if (articles[k].status === 'approved') continue;
    extra++;
    try {
      const full = await env.GUESTBOOK.get(PREFIX_ARTICLE + articles[k].id, 'json');
      if (full && typeof full === 'object') {
        articles[k].rejectReason = trimStr(full.rejectReason);
        articles[k].reviewedAt = full.reviewedAt || null;
        if (full.ai) {
          articles[k].ai = { verdict: full.ai.verdict || '', score: full.ai.score || 0, reason: full.ai.reason || '', at: full.ai.at || 0, model: full.ai.model || '' };
          articles[k].aiDecision = full.aiDecision || '';
        }
      }
    } catch (err) { /* 单条回读失败不影响列表 */ }
  }
  return json({ ok: true, total: mine.length, articles: articles });
}

async function handleUploadAsset(env, body) {
  const draft = trimStr(body.draft).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  if (!draft) return fail(400, '缺少投稿草稿标识', 'draft_required');

  const kind = body.kind === 'file' ? 'file' : (body.kind === KIND_VIDEO ? KIND_VIDEO : 'image');
  const name = trimStr(body.name).slice(0, 120)
    || (kind === 'image' ? 'image' : (kind === KIND_VIDEO ? 'video.mp4' : 'file'));
  const type = trimStr(body.type).slice(0, 100)
    || (kind === 'image' ? 'image/jpeg' : (kind === KIND_VIDEO ? 'video/mp4' : 'application/octet-stream'));
  const data = str(body.data);
  if (!data) return fail(400, '附件内容为空', 'asset_empty');
  const dataMax = kind === KIND_VIDEO ? VIDEO_DATA_MAX : ASSET_DATA_MAX;
  if (data.length > dataMax) return fail(413, '单个附件过大', 'asset_too_large');
  if (kind === KIND_VIDEO && !isVideoAsset(type, name)) {
    return fail(415, '只支持 MP4 / WebM / MOV 等视频格式', 'asset_type');
  }

  const size = typeof body.size === 'number' && body.size > 0 ? body.size : bytesOfBase64(data);
  const limit = kind === 'image' ? IMG_MAX_BYTES : (kind === KIND_VIDEO ? VIDEO_MAX_BYTES : FILE_MAX_BYTES);
  if (size > limit) {
    return fail(413, kind === 'image' ? '图片不能超过 300KB'
      : (kind === KIND_VIDEO ? '视频不能超过 8MB' : '附件不能超过 2MB'), 'asset_size');
  }

  const manifest = await readDraft(env, draft);
  const bucket = kind === 'image' ? manifest.images : manifest.files;
  const isVideoKind = kind === KIND_VIDEO;
  const sameKind = bucket.filter(function (it) {
    return !!(it && it.kind === KIND_VIDEO) === isVideoKind;
  });
  const maxCount = kind === 'image' ? IMAGE_MAX_COUNT : (isVideoKind ? VIDEO_MAX_COUNT : FILE_MAX_COUNT);
  if (sameKind.length >= maxCount) {
    return fail(400, kind === 'image' ? '图片最多 ' + IMAGE_MAX_COUNT + ' 张'
      : (isVideoKind ? '每条内容最多 ' + VIDEO_MAX_COUNT + ' 个视频' : '附件最多 ' + FILE_MAX_COUNT + ' 个'), 'asset_count');
  }
  const totalLimit = kind === 'image' ? IMG_TOTAL_BYTES : (isVideoKind ? VIDEO_TOTAL_BYTES : FILE_TOTAL_BYTES);
  if (sumBytes(sameKind) + size > totalLimit) {
    return fail(413, kind === 'image' ? '图片合计不能超过 1.2MB'
      : (isVideoKind ? '视频合计不能超过 8MB' : '附件合计不能超过 3MB'), 'asset_total');
  }

  const assetId = genId();
  const draftAssetKey = PREFIX_DRAFT + draft + ':asset:' + assetId;
  const r2Key = 'video/' + draft + '/' + assetId;
  // 未绑定 R2 时视频以 base64 存 KV（受 25MB 单值上限约束，按 8MB 控量）；绑定后优先走 R2
  const useR2 = isVideoKind && env.VIDEO_BUCKET && typeof env.VIDEO_BUCKET.put === 'function';
  if (useR2) {
    try {
      await env.VIDEO_BUCKET.put(r2Key, base64ToBytes(data), { httpMetadata: { contentType: type } });
      await env.GUESTBOOK.put(draftAssetKey, JSON.stringify({
        name: name, type: type, size: size, kind: kind, r2: true, key: r2Key
      }));
    } catch (err) {
      return fail(500, '视频存储失败，请稍后重试', 'video_put');
    }
  } else {
    await env.GUESTBOOK.put(draftAssetKey, JSON.stringify({ name: name, type: type, size: size, kind: kind, data: data }));
  }
  bucket.push({ assetId: assetId, name: name, type: type, size: size, kind: kind });
  await env.GUESTBOOK.put(PREFIX_DRAFT + draft, JSON.stringify(manifest));

  const videoBytes = sumBytes(manifest.files.filter(function (it) { return it && it.kind === KIND_VIDEO; }));
  const plainFiles = manifest.files.filter(function (it) { return !it || it.kind !== KIND_VIDEO; });

  return json({
    ok: true,
    assetId: assetId,
    name: name,
    size: size,
    type: type,
    kind: kind,
    r2: !!useR2,
    images: manifest.images.length,
    files: manifest.files.length,
    imageBytes: sumBytes(manifest.images),
    fileBytes: sumBytes(plainFiles),
    videoBytes: videoBytes
  });
}

async function handleSubmit(env, body) {
  const authorId = trimStr(body.authorId);
  if (!authorId) return fail(401, '请先登录后再投稿', 'login_required');

  const author = await lookupAuthor(env, authorId);
  const authorName = author.name;
  const authorEmail = author.email;
  if (!authorName) return fail(401, '账号不存在或已失效，请重新登录', 'bad_account');

  let title = trimStr(body.title);
  // 内容类型：article（图文） / video（视频）。视频条目与文章共用同一套 KV 数据结构
  const postKind = str(body.kind).toLowerCase() === KIND_VIDEO ? KIND_VIDEO : 'article';

  // 图文混排：块级内容优先（新编辑器），无块时退回纯文本正文（旧客户端 / 历史文章编辑）
  const incomingImages = pickAssetIds(body.images);
  const hasBlocks = Array.isArray(body.blocks) && body.blocks.length > 0;
  const blocks = hasBlocks ? pickBlocks(body.blocks, incomingImages) : [];
  const bodyText = blocks.length ? blocksToText(blocks) : str(body.body).replace(/^\s+|\s+$/g, '');

  // 标题可以不写：留空时用正文首段自动兜底，避免用户为凑字数硬编标题
  if (!title) {
    title = (bodyText.replace(/\s+/g, ' ').trim() || '无标题').slice(0, 40);
  }
  const titleMin = postKind === KIND_VIDEO ? 1 : TITLE_MIN;
  if (title.length < titleMin || title.length > TITLE_MAX) {
    return fail(400, '标题最多 ' + TITLE_MAX + ' 字（可以不写）', 'title_len');
  }
  if (postKind === KIND_VIDEO) {
    // 视频简介可选，最长沿用正文上限
    if (bodyText.length > BODY_MAX) {
      return fail(400, '视频简介不能超过 ' + BODY_MAX + ' 字', 'body_len');
    }
  } else if (bodyText.length < BODY_MIN || bodyText.length > BODY_MAX) {
    return fail(400, '正文需要 ' + BODY_MIN + '-' + BODY_MAX + ' 字', 'body_len');
  }

  const tagsRes = pickTags(body.tags);
  if (tagsRes.error) return fail(400, tagsRes.error, tagsRes.code);
  const linksRes = pickLinks(body.links);
  if (linksRes.error) return fail(400, linksRes.error, linksRes.code);

  // 图片顺序与块内出现顺序保持一致；纯文本提交沿用 images 参数顺序
  const blockImgs = blockImageIds(blocks);
  const imageIds = blockImgs.length ? blockImgs : incomingImages;
  const fileIds = pickAssetIds(body.files);
  if (imageIds.length > IMAGE_MAX_COUNT) {
    return fail(400, '图片最多 ' + IMAGE_MAX_COUNT + ' 张', 'img_max');
  }
  if (fileIds.length > FILE_MAX_COUNT) {
    return fail(400, '附件最多 ' + FILE_MAX_COUNT + ' 个', 'file_max');
  }

  // 视频条目：默认 B站嵌入（只存站外标识与展示元数据，不占 KV 视频资产）；
  // videos 资产仅用于兼容早期本地上传的历史视频条目，编辑旧条目时原样保留。
  const videoIds = pickAssetIds(body.videos);
  let biliMeta = null;
  if (postKind === KIND_VIDEO) {
    const biliRaw = trimStr(body.biliUrl) || (body.bili && typeof body.bili === 'object' ? trimStr(body.bili.url) : '');
    const biliHint = body.bili && typeof body.bili === 'object' ? body.bili : null;
    if (biliRaw) {
      // 服务端再抓一次：成功以服务端数据为准，失败退回前端已抓取/手填的元数据，绝不阻断发布
      const fresh = await resolveBiliMeta(biliRaw, biliHint ? biliHint.p : 0);
      biliMeta = pickBiliMeta(fresh || biliHint);
      if (!biliMeta) {
        // 抓取失败且前端只给了链接：仍保留能从链接解析出的标识，标题用投稿标题兜底
        const ref = parseBiliRef(biliRaw);
        if (ref.bvid || ref.aid) {
          biliMeta = pickBiliMeta({ bvid: ref.bvid, aid: ref.aid, p: ref.p || 1, title: title });
        }
      }
    } else if (biliHint) {
      biliMeta = pickBiliMeta(biliHint);
    }
    if (videoIds.length && biliMeta) {
      // 一条视频只能有一个来源：B站标识优先，丢弃遗留的本地视频资产
      videoIds.length = 0;
    }
    if (!videoIds.length && !biliMeta) {
      return fail(400, '请填写 B站视频链接', 'video_required');
    }
    if (videoIds.length > VIDEO_MAX_COUNT) {
      return fail(400, '每条内容最多 ' + VIDEO_MAX_COUNT + ' 个视频', 'video_max');
    }
  } else if (videoIds.length) {
    return fail(400, '图文内容不支持视频文件，请切换到「发视频」', 'video_not_allowed');
  }
  const fileAllIds = fileIds.concat(videoIds.filter(function (v) { return fileIds.indexOf(v) < 0; }));

  // 编辑既有文章：必须本人，且沿用原 id / createdAt / views
  const editId = trimStr(body.id);
  let existing = null;
  if (editId) {
    existing = await env.GUESTBOOK.get(PREFIX_ARTICLE + editId, 'json');
    if (!existing || typeof existing !== 'object') return fail(404, '文章不存在或已被删除', 'not_found');
    if (existing.authorId !== authorId) return fail(403, '只能编辑自己的文章', 'not_owner');
  }

  const draft = trimStr(body.draft).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  const manifest = draft ? await readDraft(env, draft) : { images: [], files: [] };
  const newImages = manifest.images.filter(function (it) { return imageIds.indexOf(it.assetId) >= 0; });
  const newFiles = manifest.files.filter(function (it) { return fileAllIds.indexOf(it.assetId) >= 0; });

  // 编辑时保留仍然引用的旧附件（其二进制已在 article:{id}:asset: 下）
  const keptImages = (existing && Array.isArray(existing.images) ? existing.images : []).filter(function (it) {
    return imageIds.indexOf(it.assetId) >= 0;
  });
  const keptFiles = (existing && Array.isArray(existing.files) ? existing.files : []).filter(function (it) {
    return fileAllIds.indexOf(it.assetId) >= 0;
  });

  const missing = imageIds.length + fileIds.length + videoIds.length
    - newImages.length - newFiles.length - keptImages.length - keptFiles.length;
  if (missing > 0) return fail(400, '有附件未能上传成功，请重新选择后再提交', 'asset_missing');

  const articleId = existing ? existing.id : genId();
  const now = Date.now();

  try {
    // 草稿附件迁移到正式文章下（逐个读写，避免整体过大）
    for (const it of newImages.concat(newFiles)) {
      const payload = await env.GUESTBOOK.get(PREFIX_DRAFT + draft + ':asset:' + it.assetId);
      if (payload === null) continue;
      let nextPayload = payload;
      // R2 分支：把草稿下的视频对象复制到正式文章路径，避免草稿目录被清理后失效
      try {
        const obj = JSON.parse(payload);
        if (obj && obj.r2 && obj.key && env.VIDEO_BUCKET && typeof env.VIDEO_BUCKET.get === 'function') {
          const targetKey = 'video/' + articleId + '/' + it.assetId;
          const src = await env.VIDEO_BUCKET.get(obj.key);
          if (src) {
            const buf = await src.arrayBuffer();
            await env.VIDEO_BUCKET.put(targetKey, buf, { httpMetadata: { contentType: obj.type || 'video/mp4' } });
            obj.key = targetKey;
            nextPayload = JSON.stringify(obj);
          }
        }
      } catch (e) { /* 解析失败则原样迁移 */ }
      await env.GUESTBOOK.put(PREFIX_ARTICLE + articleId + ':asset:' + it.assetId, nextPayload);
    }

    const images = keptImages.concat(newImages.map(function (it) {
      return { assetId: it.assetId, name: it.name, type: it.type, size: it.size };
    }));
    const files = keptFiles.concat(newFiles.map(function (it) {
      return {
        assetId: it.assetId,
        name: it.name,
        type: it.type,
        size: it.size,
        kind: it.kind === KIND_VIDEO ? KIND_VIDEO : undefined
      };
    }));

    // 编辑后被移除的旧附件：一并删除其二进制，避免 KV 残留
    if (existing) {
      const oldAssets = (Array.isArray(existing.images) ? existing.images : [])
        .concat(Array.isArray(existing.files) ? existing.files : []);
      for (const it of oldAssets) {
        if (!it || !it.assetId) continue;
        if (imageIds.indexOf(it.assetId) >= 0 || fileAllIds.indexOf(it.assetId) >= 0) continue;
        await env.GUESTBOOK.delete(PREFIX_ARTICLE + articleId + ':asset:' + it.assetId);
      }
    }

    const article = {
      id: articleId,
      title: title,
      kind: postKind,
      body: bodyText,
      blocks: blocks,
      tags: tagsRes.tags,
      links: linksRes.links,
      images: images,
      files: files,
      videos: videoIds,
      bili: biliMeta,
      authorId: authorId,
      authorName: authorName,
      authorEmail: authorEmail,
      mentionIds: pickMentionIds(body, authorId),
      status: 'pending',
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
      reviewedAt: null,
      rejectReason: '',
      views: existing && typeof existing.views === 'number' ? existing.views : 0,
      viewsAt: existing && typeof existing.viewsAt === 'number' ? existing.viewsAt : 0
    };

    // ---- 发布链路 AI 审核：写入前同步判定（env.AI 未绑定则整段跳过，保持原人工流程）----
    let gateAi = null;
    if (hasAI(env)) {
      gateAi = await aiGuard(function () { return aiReviewOne(env, article); });
      if (gateAi) {
        const decision = aiDecide(gateAi, AI_SUBMIT_BLOCK_SCORE, AI_SUBMIT_PASS_SCORE);
        article.ai = aiRecord(gateAi, decision);
        article.aiDecision = decision;
        article.aiAt = article.ai.at;
        if (decision === 'block') {
          // 违规：直接判定驳回并留痕，管理员可在后台推翻
          article.status = 'rejected';
          article.reviewedAt = now;
          article.rejectReason = ('AI 审核未通过：' + (gateAi.reason || '疑似违规内容')).slice(0, REASON_MAX_LEN);
        } else if (decision === 'pass') {
          // 正常且置信度足够：直接放行发布
          article.status = 'approved';
          article.reviewedAt = now;
          article.rejectReason = '';
        }
        // manual：保持 status='pending'，进管理员待审队列
      }
    }

    await env.GUESTBOOK.put(PREFIX_ARTICLE + articleId, JSON.stringify(article));

    // 索引：编辑时原位标记为待审（不改变原有排序位置），新投稿置顶
    const index = await readIndex(env);
    const summary = makeSummary(article);
    let next;
    if (existing) {
      next = index.map(function (it) { return (it && it.id === articleId) ? summary : it; });
    } else {
      next = upsertIndex(index, summary, true);
    }
    await writeIndex(env, next);

    // @ 提及通知：只对已发布（approved）的内容下发，避免通知一条别人看不到的待审稿；
    // 转人工（pending）的稿件在管理员审核通过时由 handleReview 补发。
    if (article.status === 'approved' && Array.isArray(article.mentionIds) && article.mentionIds.length) {
      const sent = await notifyMentions(env, article, article.mentionIds);
      if (sent) {
        article.mentionNotified = true;
        await env.GUESTBOOK.put(PREFIX_ARTICLE + articleId, JSON.stringify(article));
      }
    }

    if (draft) await clearDraft(env, draft);

    // 违规拦截：稿件已留痕（status=rejected）供管理员复核推翻，但向提交方返回明确中文拒绝原因
    if (article.status === 'rejected' && article.aiDecision === 'block') {
      return json({
        ok: false,
        code: 'ai_rejected',
        error: article.rejectReason,
        id: articleId,
        status: 'rejected',
        ai: {
          verdict: article.ai.verdict,
          score: article.ai.score,
          reason: article.ai.reason,
          model: article.ai.model,
          at: article.ai.at
        }
      }, 422);
    }

    return json({
      ok: true,
      id: articleId,
      status: article.status,
      aiDecision: article.aiDecision || '',
      ai: article.ai || null,
      article: summary
    });
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }
}

// ---------- AI 预审：文章正文 + 附件 ----------

function hasAI(env) {
  return !!(env && env.AI && typeof env.AI.run === 'function');
}

// 从模型输出里抠出第一个 JSON 对象，容忍前后多余文字
function extractJson(text) {
  if (!text) return null;
  const s = String(text);
  const i = s.indexOf('{');
  const j = s.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try {
    return JSON.parse(s.slice(i, j + 1));
  } catch (err) {
    return null;
  }
}

// Workers AI 可能直接回对象、回字符串，或回 OpenAI chat.completion 结构
function extractAiPayload(res) {
  if (!res || typeof res !== 'object') return null;
  const pick = (v) => {
    if (!v) return null;
    if (typeof v === 'object') return v;
    if (typeof v === 'string') return extractJson(v) || { _text: v };
    return null;
  };
  let out = pick(res.response);
  if (!out && res.choices && res.choices[0] && res.choices[0].message) {
    out = pick(res.choices[0].message.content);
  }
  if (!out) out = pick(res.result);
  return out;
}

const AI_SYSTEM_ARTICLE = [
  '你是中文内容社区的文章审核助手，判断一篇待发布投稿是否可以公开发布。',
  'violation=true 表示不应公开、需要驳回；violation=false 表示可以发布。',
  '需要驳回的情形：垃圾广告与引流（联系方式、二维码、私域引导、拉群）、色情低俗、违法违规、辱骂人身攻击、侵权抄袭、纯标题党或凑字数的无实质内容、正文与标题严重不符。',
  '正常的技术分享、观点表达、个人经历、资源推荐一律 violation=false；证据不足时也只能 violation=false。',
  'reason 用中文客观说明依据，不超过 60 字，不要复述原文。',
  '只输出一行 JSON，不要解释、不要 markdown 代码块，格式：',
  '{"violation":true,"confidence":0-100,"reason":"不超过60字的中文理由"}'
].join('\n');

const AI_SYSTEM_IMAGE = [
  '你是图片内容审核助手，判断用户投稿图片是否违规。',
  '违规情形：二维码或联系方式引流、广告水印与促销信息、色情低俗、暴力血腥、违法违规内容、他人隐私截图。',
  '图片是正常照片、作品、示意图时一律 violation=false；无法判定时也 violation=false。',
  '只输出一行 JSON，不要解释、不要 markdown 代码块，格式：',
  '{"violation":true,"confidence":0-100,"reason":"不超过40字的中文理由"}'
].join('\n');

// 评论语境独立系统提示：比正文更严格地针对短文本刷屏/辱骂/引流
const AI_SYSTEM_COMMENT = [
  '你是中文内容社区的评论审核助手，判断一条待发布评论是否可以公开展示。',
  'violation=true 表示不应展示；violation=false 表示可以展示。',
  '需要拦截的情形：垃圾广告与引流（联系方式、二维码、私域引导、拉群、外链推广）、色情低俗、违法违规、辱骂人身攻击、刷屏或与文章无关的无意义内容。',
  '正常的观点讨论、提问、感谢、批评与不同意见一律 violation=false；证据不足时也只能 violation=false。',
  'reason 用中文客观说明依据，不超过 40 字，不要复述原文。',
  '只输出一行 JSON，不要解释、不要 markdown 代码块，格式：',
  '{"violation":true,"confidence":0-100,"reason":"不超过40字的中文理由"}'
].join('\n');

// 统一把模型 payload 归一成 { violated, score, reason }
function normalizeVerdict(payload) {
  let violated = null;
  let score = 50;
  let reason = '';
  if (!payload) return { violated: null, score: 0, reason: '' };

  const rawV = payload.violation;
  if (rawV === true) violated = true;
  else if (rawV === false) violated = false;
  else if (typeof rawV === 'string') {
    const s = rawV.toLowerCase();
    if (s === 'true' || s === 'yes' || s === '1') violated = true;
    else if (s === 'false' || s === 'no' || s === '0') violated = false;
  }
  if (violated === null) {
    const v = trimStr(payload.verdict).toLowerCase();
    if (v === 'pass' || v === 'approve' || v === 'ok') violated = false;
    else if (v === 'reject' || v === 'violation' || v === 'fail') violated = true;
  }

  const sc = Number(payload.confidence !== undefined ? payload.confidence : payload.score);
  if (!isNaN(sc)) score = Math.max(0, Math.min(100, Math.round(sc)));
  reason = trimStr(payload.reason);
  if (!reason && payload._text) reason = trimStr(payload._text);
  return { violated: violated, score: score, reason: reason.slice(0, AI_REASON_MAX) };
}

// 附件元信息汇总成一行文字，供文本模型参考（文件名/类型本身也是审核线索）
function assetDigest(article) {
  const images = Array.isArray(article.images) ? article.images : [];
  const files = Array.isArray(article.files) ? article.files : [];
  const parts = [];
  if (images.length) {
    parts.push('图片 ' + images.length + ' 张（' + images.map(function (it) {
      return str(it && it.name).slice(0, 40);
    }).join('、') + '）');
  }
  if (files.length) {
    parts.push('附件 ' + files.length + ' 个（' + files.map(function (it) {
      return str(it && it.name).slice(0, 40);
    }).join('、') + '）');
  }
  return parts.join('；');
}

// 正文侧判定：标题 / 标签 / 链接 / 正文；systemPrompt 可覆盖以复用同一链路判定评论
async function aiTextJudge(env, article, systemPrompt) {
  const lines = [
    '标题：' + trimStr(article.title).slice(0, 120),
    '标签：' + (Array.isArray(article.tags) && article.tags.length ? article.tags.join('、') : '（无）'),
    '外链：' + (Array.isArray(article.links) && article.links.length ? article.links.slice(0, 10).join(' ') : '（无）'),
    '附件清单：' + (assetDigest(article) || '（无）'),
    '正文：\n' + trimStr(article.body).replace(/\s+/g, ' ').slice(0, AI_TEXT_MAX)
  ];

  const res = await env.AI.run(AI_MODEL, {
    messages: [
      { role: 'system', content: systemPrompt || AI_SYSTEM_ARTICLE },
      { role: 'user', content: lines.join('\n') }
    ],
    max_tokens: 300,
    temperature: 0.1
  });

  const norm = normalizeVerdict(extractAiPayload(res));
  if (norm.violated === null && !norm.reason) {
    return { violated: null, score: 0, reason: '未能解析模型输出' };
  }
  return norm;
}

// 视觉模型调用：按候选顺序尝试，兼容两种入参协议
//  - llama-4-scout 走 OpenAI 风格 messages + image_url(data URI)
//  - llama-3.2-vision 走 { image: number[] , prompt }
async function aiVisionRun(env, b64, mime) {
  const type = trimStr(mime) || 'image/jpeg';
  const dataUri = 'data:' + type + ';base64,' + b64;
  let lastErr = null;
  for (let i = 0; i < AI_VISION_MODELS.length; i++) {
    const model = AI_VISION_MODELS[i];
    try {
      if (model.indexOf('llama-4') >= 0) {
        const res = await env.AI.run(model, {
          messages: [
            { role: 'user', content: [
              { type: 'text', text: AI_SYSTEM_IMAGE },
              { type: 'image_url', image_url: { url: dataUri } }
            ] }
          ],
          max_tokens: 200,
          temperature: 0.1
        });
        return { model: model, payload: extractAiPayload(res) };
      }
      const bytes = base64ToBytes(b64);
      const res = await env.AI.run(model, {
        image: Array.from(bytes),
        prompt: AI_SYSTEM_IMAGE,
        max_tokens: 160,
        temperature: 0.1
      });
      return { model: model, payload: extractAiPayload(res) };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('无可用视觉模型');
}

// 图片侧判定：取 KV 里的 base64 交给视觉模型
async function aiImageJudge(env, articleId, asset) {
  const assetId = trimStr(asset && asset.assetId);
  const name = trimStr(asset && asset.name).slice(0, 60) || 'image';
  if (!assetId) return { assetId: '', name: name, violated: null, score: 0, reason: '附件标识缺失' };

  try {
    const raw = await env.GUESTBOOK.get(PREFIX_ARTICLE + articleId + ':asset:' + assetId, 'json');
    if (!raw || typeof raw !== 'object' || !raw.data) {
      return { assetId: assetId, name: name, violated: null, score: 0, reason: '图片内容读取失败' };
    }
    const bytes = base64ToBytes(raw.data);
    if (!bytes.length || bytes.length > AI_IMG_BYTES_MAX) {
      return { assetId: assetId, name: name, violated: null, score: 0, reason: '图片过大或为空，需人工查看' };
    }

    const out = await aiVisionRun(env, raw.data, raw.mime || raw.type || raw.contentType);
    const norm = normalizeVerdict(out.payload);
    return {
      assetId: assetId,
      name: name,
      violated: norm.violated,
      score: norm.score,
      reason: norm.reason || '视觉模型未给出理由',
      model: out.model
    };
  } catch (err) {
    return {
      assetId: assetId,
      name: name,
      violated: null,
      score: 0,
      reason: '图片判定失败：' + String((err && err.message) || err).slice(0, 80)
    };
  }
}

// 文件侧判定：只做类型/命名层面的风险判断（docx/pdf 等无法解析正文）
function fileJudge(asset) {
  const name = trimStr(asset && asset.name).slice(0, 80) || 'file';
  const assetId = trimStr(asset && asset.assetId);
  const ext = (name.indexOf('.') >= 0 ? name.split('.').pop() : '').toLowerCase();
  if (ext && ASSET_RISK_EXT.indexOf(ext) >= 0) {
    return { assetId: assetId, name: name, violated: true, score: 95, reason: '可执行/脚本类文件（.' + ext + '），不允许作为附件发布' };
  }
  return { assetId: assetId, name: name, violated: false, score: 10, reason: '常规文档类型，未发现类型风险（内容需人工复核）' };
}

// 单篇完整预审：正文 + 附件，写回 article.ai
async function aiReviewOne(env, article) {
  const at = Date.now();
  const images = Array.isArray(article.images) ? article.images : [];
  const files = Array.isArray(article.files) ? article.files : [];

  // 1) 标题 / 标签 / 正文：AI_TEXT_GATE 关闭时完全不送模型，视为"无文本风险"
  let textRes;
  if (!AI_TEXT_GATE) {
    textRes = { violated: false, score: 100, reason: '标题与正文不参与自动审核' };
  } else {
    try {
      textRes = await aiTextJudge(env, article);
    } catch (err) {
      textRes = { violated: null, score: 0, reason: '正文判定失败：' + String((err && err.message) || err).slice(0, 80) };
    }
  }

  // 2) 图片（最多 AI_IMG_MAX 张，逐张串行）
  const imgResults = [];
  const imgTargets = images.slice(0, AI_IMG_MAX);
  for (let i = 0; i < imgTargets.length; i++) {
    imgResults.push(await aiImageJudge(env, article.id, imgTargets[i]));
  }

  // 3) 文件（仅类型层面）
  const fileResults = [];
  for (let i = 0; i < files.length; i++) fileResults.push(fileJudge(files[i]));

  const assetItems = imgResults.concat(fileResults);
  const badAssets = assetItems.filter(function (it) { return it && it.violated === true; });
  const textBad = textRes.violated === true;

  // 附件维度小结
  let assetVerdict = 'pass';
  let assetReason = '';
  if (badAssets.length) {
    assetVerdict = 'reject';
    assetReason = badAssets.map(function (it) { return it.name + '：' + it.reason; }).join('；').slice(0, AI_REASON_MAX);
  } else if (imgResults.length && imgResults.every(function (it) { return it.violated === null; })) {
    assetVerdict = '';
    assetReason = '图片未能完成自动判定，需人工查看';
  } else if (!assetItems.length) {
    assetVerdict = 'pass';
    assetReason = '本文没有附件';
  } else {
    assetReason = '附件未发现违规内容';
  }

  // 合并结论：任一维度判定违规即建议驳回
  let verdict = '';
  let score = 0;
  let reason = '';
  if (textBad || badAssets.length) {
    verdict = 'reject';
    score = Math.max(textBad ? textRes.score : 0, badAssets.length ? Math.max.apply(null, badAssets.map(function (it) { return it.score || 0; })) : 0);
    const chunks = [];
    if (textBad) chunks.push('正文：' + textRes.reason);
    if (badAssets.length) chunks.push('附件：' + assetReason);
    reason = chunks.join('；');
  } else if (assetVerdict === '') {
    // 附件（图片）未能完成自动判定：放宽为直接放行，仅留痕供人工抽查
    verdict = 'pass';
    score = Math.max(0, textRes.score || 0);
    reason = '附件未能完成自动判定，已放行（可人工抽查）';
  } else if (textRes.violated === false) {
    verdict = 'pass';
    score = textRes.score;
    reason = textRes.reason || '未发现违规内容';
  } else {
    verdict = '';
    reason = textRes.reason || '未能完成自动判定，请人工复核';
  }

  return {
    verdict: verdict,
    score: Math.max(0, Math.min(100, Math.round(score || 0))),
    reason: trimStr(reason).slice(0, AI_REASON_MAX),
    model: AI_MODEL,
    visionModel: (function () {
      for (let i = 0; i < imgResults.length; i++) {
        if (imgResults[i] && imgResults[i].model) return imgResults[i].model;
      }
      return '';
    })(),
    at: at,
    text: { verdict: textRes.violated, score: textRes.score, reason: textRes.reason },
    assets: {
      verdict: assetVerdict,
      reason: trimStr(assetReason).slice(0, AI_REASON_MAX),
      images: imgResults,
      files: fileResults
    }
  };
}

// ---------- 发布链路闸门：把维度判定折算成 block / pass / manual ----------

// 给审核调用套一层超时与异常兜底：模型报错/超时一律返回 null，由调用方按"无法判定"转人工
async function aiGuard(fn) {
  let timer = null;
  try {
    return await Promise.race([
      fn(),
      new Promise(function (resolve) {
        timer = setTimeout(function () { resolve(null); }, AI_GATE_TIMEOUT_MS);
      })
    ]);
  } catch (err) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 判定结论 -> 发布决策；置信度不足或解析失败一律 manual（转人工待审）
function aiDecide(ai, blockScore, passScore) {
  if (!ai || (ai.verdict !== 'reject' && ai.verdict !== 'pass')) return 'manual';
  const blockAt = typeof blockScore === 'number' ? blockScore : AI_BLOCK_SCORE;
  const passAt = typeof passScore === 'number' ? passScore : AI_PASS_SCORE;
  const score = typeof ai.score === 'number' && isFinite(ai.score) ? ai.score : 0;
  if (ai.verdict === 'reject') return score >= blockAt ? 'block' : 'manual';
  return score >= passAt ? 'pass' : 'manual';
}

// 评论侧判定：复用 aiTextJudge 链路，换成评论系统提示
async function aiCommentJudge(env, article, text) {
  const at = Date.now();
  const res = await aiTextJudge(env, {
    title: trimStr(article && article.title).slice(0, 60) || '文章评论',
    tags: [],
    links: [],
    images: [],
    files: [],
    body: trimStr(text).slice(0, AI_CMT_TEXT_MAX)
  }, AI_SYSTEM_COMMENT);
  const verdict = res.violated === true ? 'reject' : (res.violated === false ? 'pass' : '');
  return {
    verdict: verdict,
    score: Math.max(0, Math.min(100, Math.round(res.score || 0))),
    reason: trimStr(res.reason).slice(0, AI_REASON_MAX),
    model: AI_MODEL,
    at: at
  };
}

// 落到记录里的审核结论（是否违规 / 置信度 / 理由 / 审核时间 / 所用模型）
function aiRecord(ai, decision) {
  return {
    verdict: ai.verdict || '',
    score: Math.max(0, Math.min(100, Math.round(ai.score || 0))),
    reason: trimStr(ai.reason).slice(0, AI_REASON_MAX),
    at: ai.at || Date.now(),
    model: trimStr(ai.model) || AI_MODEL,
    visionModel: trimStr(ai.visionModel),
    decision: decision
  };
}

async function handleAiReview(env, body) {
  if (!hasAI(env)) {
    return fail(503, '未启用 AI 审核：缺少 Workers AI 绑定（变量名需为 AI）', 'no_ai');
  }

  const index = await readIndex(env);
  const singleId = trimStr(body.id);
  const ids = Array.isArray(body.ids) ? body.ids.map(function (x) { return trimStr(x); }).filter(Boolean) : [];

  let targets;
  if (singleId) targets = index.filter(function (it) { return it && it.id === singleId; });
  else if (ids.length) targets = index.filter(function (it) { return it && ids.indexOf(it.id) >= 0; });
  else {
    targets = index.filter(function (it) { return it && it.status === 'pending'; });
    targets.sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
  }
  targets = targets.slice(0, AI_BATCH_MAX);

  if (!targets.length) return json({ ok: true, reviewed: 0, articles: [] });

  const out = [];
  for (let i = 0; i < targets.length; i++) {
    const brief = targets[i];
    const article = await env.GUESTBOOK.get(PREFIX_ARTICLE + brief.id, 'json');
    if (!article || typeof article !== 'object') {
      out.push({ id: brief.id, ai: { verdict: '', score: 0, reason: '文章正文丢失，无法预审', model: AI_MODEL, at: Date.now(), error: true } });
      continue;
    }
    let ai;
    try {
      ai = await aiReviewOne(env, article);
    } catch (err) {
      ai = { verdict: '', score: 0, reason: 'AI 判定失败：' + String((err && err.message) || err).slice(0, 100), model: AI_MODEL, at: Date.now(), error: true };
    }
    article.ai = ai;
    try {
      await env.GUESTBOOK.put(PREFIX_ARTICLE + article.id, JSON.stringify(article));
    } catch (err) {
      // 写入失败不影响返回，前端仍可看到本次判定
    }
    out.push({ id: article.id, ai: ai, article: article });
  }

  return json({ ok: true, reviewed: out.length, articles: out });
}

async function handleReview(env, body) {
  const password = trimStr(body.password);
  const adminPwd = await getAdminPwd(env);
  if (password !== adminPwd) return fail(401, '密码错误', 'bad_pwd');

  const op = trimStr(body.op) || 'listing';

  // AI 预审：对单篇或待审队列做正文 + 附件判定，结果写回 article.ai
  if (op === 'aiReview') {
    return await handleAiReview(env, body);
  }

  // 待审评论：AI 判定置信不足或模型不可用时转人工，这里汇总全部待复核评论
  if (op === 'cmtPending') {
    const index = await readIndex(env);
    const items = [];
    for (let i = 0; i < index.length; i++) {
      const it = index[i];
      if (!it || !it.id) continue;
      let raw = null;
      try {
        raw = await env.GUESTBOOK.get(PREFIX_CMT + it.id, 'json');
      } catch (err) {
        raw = null;
      }
      if (!Array.isArray(raw)) continue;
      for (let j = 0; j < raw.length; j++) {
        const c = raw[j];
        if (c && c.status === 'pending') {
          items.push({ articleId: it.id, articleTitle: it.title || '', comment: c });
        }
      }
    }
    items.sort(function (a, b) { return (a.comment.at || 0) - (b.comment.at || 0); });
    return json({ ok: true, total: items.length, items: items.slice(0, 50) });
  }

  // 待审评论复核：approve 放行公开 / reject 驳回隐藏，均记录管理员推翻痕迹
  if (op === 'cmtReview') {
    const artId = normArticleId(body.id);
    const cmtId = trimStr(body.commentId);
    const decision = trimStr(body.decision) || 'approve';
    if (!artId || !cmtId) return fail(400, '缺少评论标识', 'cmt_id_required');
    if (decision !== 'approve' && decision !== 'reject') {
      return fail(400, '未知的评论审核操作', 'cmt_op_bad');
    }
    let arr = null;
    try {
      arr = await env.GUESTBOOK.get(PREFIX_CMT + artId, 'json');
    } catch (err) {
      arr = null;
    }
    if (!Array.isArray(arr)) return fail(404, '评论不存在', 'cmt_not_found');
    let hit = null;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].id === cmtId) { hit = arr[i]; break; }
    }
    if (!hit) return fail(404, '评论不存在', 'cmt_not_found');
    const rAt = Date.now();
    const reason = trimStr(body.reason).slice(0, REASON_MAX_LEN);
    hit.status = decision === 'approve' ? 'approved' : 'rejected';
    hit.aiOverride = { by: 'admin', op: decision, at: rAt, reason: decision === 'reject' ? reason : '' };
    await env.GUESTBOOK.put(PREFIX_CMT + artId, JSON.stringify(arr));
    return json({ ok: true, id: artId, commentId: cmtId, status: hit.status, comment: hit });
  }

  // 待审列表：返回完整正文与附件元信息，供后台展开预览
  if (op === 'listing') {
    const index = await readIndex(env);
    const pending = index.filter(function (it) { return it && it.status === 'pending'; });
    pending.sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
    const articles = [];
    for (const it of pending.slice(0, 30)) {
      const full = await env.GUESTBOOK.get(PREFIX_ARTICLE + it.id, 'json');
      if (full && typeof full === 'object') articles.push(full);
    }
    return json({ ok: true, total: pending.length, articles: articles });
  }

  // 全部文章：按状态筛选 + 标题/作者搜索 + 分页
  if (op === 'all') {
    const index = await readIndex(env);
    const status = trimStr(body.status);
    const q = trimStr(body.q).toLowerCase();
    let list = index.slice();
    if (status && STATUS_SET[status]) {
      list = list.filter(function (it) { return it && it.status === status; });
    }
    if (q) {
      list = list.filter(function (it) {
        return str(it.title).toLowerCase().indexOf(q) >= 0
          || str(it.authorName).toLowerCase().indexOf(q) >= 0
          || str(it.authorId).toLowerCase() === q;
      });
    }
    list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    const pageSize = Math.min(Math.max(parseInt(body.pageSize, 10) || 20, 1), PAGE_SIZE_MAX);
    const total = list.length;
    const totalPages = Math.max(Math.ceil(total / pageSize), 1);
    const page = Math.min(Math.max(parseInt(body.page, 10) || 1, 1), totalPages);
    const start = (page - 1) * pageSize;
    return json({
      ok: true,
      total: total,
      page: page,
      pageSize: pageSize,
      totalPages: totalPages,
      articles: list.slice(start, start + pageSize)
    });
  }

  const id = trimStr(body.id);
  if (!id) return fail(400, '缺少文章 ID', 'id_required');

  const article = await env.GUESTBOOK.get(PREFIX_ARTICLE + id, 'json');
  if (!article || typeof article !== 'object') return fail(404, '文章不存在或已被删除', 'not_found');

  const now = Date.now();
  try {
    if (op === 'approve') {
      // 管理员推翻 AI 结论（AI 曾判违规或转人工）时留痕，便于复核追溯
      if (article.ai) {
        article.aiOverride = { by: 'admin', op: 'approve', at: now, prevVerdict: article.ai.verdict || '', prevScore: article.ai.score || 0, reason: '' };
      }
      article.status = 'approved';
      article.reviewedAt = now;
      article.rejectReason = '';
    } else if (op === 'reject') {
      const reason = trimStr(body.reason);
      if (!reason) return fail(400, '请填写驳回理由', 'reason_required');
      if (reason.length > REASON_MAX_LEN) return fail(400, '驳回理由不能超过 ' + REASON_MAX_LEN + ' 字', 'reason_len');
      if (article.ai) {
        article.aiOverride = { by: 'admin', op: 'reject', at: now, prevVerdict: article.ai.verdict || '', prevScore: article.ai.score || 0, reason: reason };
      }
      article.status = 'rejected';
      article.reviewedAt = now;
      article.rejectReason = reason;
    } else if (op === 'revoke') {
      // 撤销审核：退回待审核状态
      article.status = 'pending';
      article.reviewedAt = null;
      article.rejectReason = '';
    } else {
      return fail(400, '未知的审核操作', 'op_bad');
    }

    await env.GUESTBOOK.put(PREFIX_ARTICLE + article.id, JSON.stringify(article));

    // 审核通过：补发提交时因待审而未下发的 @ 提及通知（已下发过的不重复打扰）
    if (article.status === 'approved' && !article.mentionNotified
      && Array.isArray(article.mentionIds) && article.mentionIds.length) {
      const sent = await notifyMentions(env, article, article.mentionIds);
      if (sent) {
        article.mentionNotified = true;
        await env.GUESTBOOK.put(PREFIX_ARTICLE + article.id, JSON.stringify(article));
      }
    }

    const index = await readIndex(env);
    const summary = makeSummary(article);
    const next = index.map(function (it) { return (it && it.id === article.id) ? summary : it; });
    await writeIndex(env, next);

    return json({ ok: true, id: article.id, status: article.status, article: summary });
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }
}

// 删除一篇内容的全部数据：附件键、正文、点赞 / 评论统计键、索引条目
// 管理员删除（delete）与作者本人删除（remove）共用这一段，避免两处逻辑走偏
async function removeArticleById(env, id) {
  // 先删全部附件键（article:{id}:asset:），再删正文，最后摘掉索引条目
  const assetNames = await listKeys(env, PREFIX_ARTICLE + id + ':asset:');
  for (const name of assetNames) {
    await env.GUESTBOOK.delete(name);
  }
  await env.GUESTBOOK.delete(PREFIX_ARTICLE + id);

  // 连同点赞 / 评论两个独立键一起清理，避免残留脏数据
  try {
    await env.GUESTBOOK.delete(PREFIX_LIKE + id);
    await env.GUESTBOOK.delete(PREFIX_CMT + id);
  } catch (err) { /* 统计键清理失败不影响删除主流程 */ }

  const index = await readIndex(env);
  const next = index.filter(function (it) { return !(it && it.id === id); });
  await writeIndex(env, next);

  return { removedAssets: assetNames.length };
}

async function handleDelete(env, body) {
  const password = trimStr(body.password);
  const adminPwd = await getAdminPwd(env);
  if (password !== adminPwd) return fail(401, '密码错误', 'bad_pwd');

  const id = trimStr(body.id);
  if (!id) return fail(400, '缺少文章 ID', 'id_required');

  try {
    const res = await removeArticleById(env, id);
    return json({ ok: true, deleted: true, removedAssets: res.removedAssets });
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }
}

// 作者本人删除自己的作品：authorId 必须与文章作者一致；管理员密码同样放行
async function handleRemove(env, body) {
  const id = trimStr(body.id);
  if (!id) return fail(400, '缺少文章 ID', 'id_required');

  let article = null;
  try {
    article = await env.GUESTBOOK.get(PREFIX_ARTICLE + id, 'json');
  } catch (err) { /* 读取异常按「不存在」返回，避免泄露内部错误 */ }
  if (!article || typeof article !== 'object') return fail(404, '文章不存在或已被删除', 'not_found');

  const authorId = trimStr(body.authorId);
  const okAuthor = !!authorId && authorId === article.authorId;
  let okAdmin = false;
  if (!okAuthor) {
    const password = trimStr(body.password);
    const adminPwd = await getAdminPwd(env);
    okAdmin = !!password && password === adminPwd;
  }
  if (!okAuthor && !okAdmin) return fail(403, '只能删除自己的作品', 'not_owner');

  try {
    const res = await removeArticleById(env, id);
    return json({ ok: true, deleted: true, removedAssets: res.removedAssets });
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }
}

// 附件读取：图片 inline 展示、文件 attachment 下载；非公开文章需作者或管理员身份
async function handleAsset(env, params, rangeHeader) {
  const id = trimStr(params.get('id'));
  const assetId = trimStr(params.get('assetId'));
  if (!id || !assetId) return fail(400, '缺少文章或附件标识', 'id_required');

  const article = await env.GUESTBOOK.get(PREFIX_ARTICLE + id, 'json');
  if (!article || typeof article !== 'object') return fail(404, '文章不存在或已被删除', 'not_found');

  if (article.status !== 'approved') {
    const authorId = trimStr(params.get('authorId'));
    const pwd = trimStr(params.get('pwd'));
    const adminPwd = await getAdminPwd(env);
    const okAuthor = authorId && authorId === article.authorId;
    const okAdmin = pwd && pwd === adminPwd;
    if (!okAuthor && !okAdmin) return fail(403, '附件未公开', 'not_public');
  }

  const raw = await env.GUESTBOOK.get(PREFIX_ARTICLE + id + ':asset:' + assetId, 'json');
  if (!raw || typeof raw !== 'object') return fail(404, '附件不存在', 'asset_not_found');

  const kind = raw.kind === 'file' ? 'file' : (raw.kind === KIND_VIDEO ? KIND_VIDEO : 'image');
  const type = str(raw.type) || (kind === 'image' ? 'image/jpeg' : (kind === KIND_VIDEO ? 'video/mp4' : 'application/octet-stream'));
  const name = str(raw.name) || (kind === 'image' ? 'image' : (kind === KIND_VIDEO ? 'video.mp4' : 'file'));
  const disposition = kind === 'file' ? 'attachment' : 'inline';
  const meta = { type: type, name: name, disposition: disposition };

  // R2 分支：env.VIDEO_BUCKET 存在时视频二进制存 R2，KV 只留元信息
  if (raw.r2 && raw.key) {
    const bucket = env.VIDEO_BUCKET;
    if (!bucket || typeof bucket.get !== 'function') return fail(500, '视频存储未配置', 'no_r2');
    const obj = await bucket.get(str(raw.key));
    if (!obj) return fail(404, '附件不存在', 'asset_not_found');
    const buf = await obj.arrayBuffer();
    return buildAssetResponse(new Uint8Array(buf), meta, rangeHeader);
  }

  if (!raw.data) return fail(404, '附件不存在', 'asset_not_found');
  return buildAssetResponse(base64ToBytes(raw.data), meta, rangeHeader);
}

// 解析 Range 请求头（仅支持单区间）
function parseRangeHeader(value, total) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(str(value).trim());
  if (!m) return null;
  if (m[1] === '' && m[2] === '') return null;
  let start;
  let end;
  if (m[1] === '') {
    const len = parseInt(m[2], 10);
    if (!isFinite(len) || len <= 0) return null;
    start = Math.max(total - len, 0);
    end = total - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] === '' ? total - 1 : parseInt(m[2], 10);
  }
  if (!isFinite(start) || !isFinite(end) || start > end || start >= total) return { invalid: true };
  if (end >= total) end = total - 1;
  return { start: start, end: end };
}

// 统一附件响应：视频支持 Range（206），图片/文件保持原样
function buildAssetResponse(bytes, meta, rangeHeader) {
  const total = bytes.length;
  const headers = {
    'Content-Type': meta.type,
    'Accept-Ranges': 'bytes',
    'Content-Disposition': meta.disposition + "; filename*=UTF-8''" + encodeURIComponent(meta.name),
    'Cache-Control': 'public, max-age=86400'
  };
  const range = parseRangeHeader(rangeHeader, total);
  if (range && range.invalid) {
    headers['Content-Range'] = 'bytes */' + total;
    return new Response(null, { status: 416, headers: headers });
  }
  if (range) {
    const chunk = bytes.subarray(range.start, range.end + 1);
    headers['Content-Range'] = 'bytes ' + range.start + '-' + range.end + '/' + total;
    headers['Content-Length'] = String(range.end - range.start + 1);
    return new Response(chunk, { status: 206, headers: headers });
  }
  headers['Content-Length'] = String(total);
  return new Response(bytes, { status: 200, headers: headers });
}

/* ================= 点赞 / 评论 ================= */

function normArticleId(v) {
  return trimStr(v).replace(/^article:/, '');
}

// 评论是否对公众可见：AI 判定转人工未复核（pending）与管理员驳回（rejected）都不下发
function isPublicComment(c) {
  if (!c) return false;
  return !c.status || c.status === 'approved';
}

// 读取一篇文章的点赞状态与评论数；uid 非空时同时返回该用户是否已点赞
async function readArticleStats(env, id, uid) {
  const out = { likes: 0, comments: 0, liked: false };
  if (!id) return out;
  try {
    const like = await env.GUESTBOOK.get(PREFIX_LIKE + id, 'json');
    if (like && typeof like === 'object') {
      out.likes = typeof like.c === 'number' && like.c > 0 ? like.c : 0;
      if (uid && like.u && typeof like.u === 'object' && like.u[uid]) out.liked = true;
    }
  } catch (err) { /* 统计失败不影响正文 */ }
  try {
    const cmt = await env.GUESTBOOK.get(PREFIX_CMT + id, 'json');
    // 只统计已公开的评论，待人工复核（status=pending）不计入
    out.comments = Array.isArray(cmt) ? cmt.filter(isPublicComment).length : 0;
  } catch (err) { /* 同上 */ }
  return out;
}

// 点赞 / 取消点赞：以「用户 id -> 时间戳」去重，重复调用结果一致（幂等）
async function handleLike(env, body, unlike) {
  const id = normArticleId(body.id);
  const uid = trimStr(body.userId);
  if (!id) return fail(400, '缺少文章 ID', 'id_required');
  if (!uid) return fail(401, '请先登录后再点赞', 'login_required');

  const article = await env.GUESTBOOK.get(PREFIX_ARTICLE + id, 'json');
  if (!article || typeof article !== 'object') {
    return fail(404, '文章不存在或已被删除', 'not_found');
  }
  if (article.status !== 'approved') {
    return fail(403, '文章尚未公开', 'not_public');
  }

  let st = await env.GUESTBOOK.get(PREFIX_LIKE + id, 'json');
  if (!st || typeof st !== 'object') st = { c: 0, u: {} };
  if (!st.u || typeof st.u !== 'object') st.u = {};
  if (typeof st.c !== 'number' || st.c < 0) st.c = 0;

  const had = !!st.u[uid];
  if (unlike) {
    if (!had) return json({ ok: true, liked: false, likes: st.c, duplicated: true });
    delete st.u[uid];
    st.c = Math.max(st.c - 1, 0);
  } else {
    if (had) return json({ ok: true, liked: true, likes: st.c, duplicated: true });
    st.u[uid] = Date.now();
    st.c = st.c + 1;
    // 用户表上限保护：超出后按加入时间淘汰最早的一批，避免单键无限膨胀
    const keys = Object.keys(st.u);
    if (keys.length > LIKE_USERS_MAX) {
      keys.sort(function (a, b) { return (st.u[a] || 0) - (st.u[b] || 0); });
      const drop = keys.slice(0, keys.length - LIKE_USERS_MAX);
      for (const k of drop) delete st.u[k];
    }
  }

  await env.GUESTBOOK.put(PREFIX_LIKE + id, JSON.stringify(st));
  return json({ ok: true, liked: !unlike, likes: st.c });
}

async function handleCommentList(env, body) {
  const id = normArticleId(body.id);
  if (!id) return fail(400, '缺少文章 ID', 'id_required');

  let raw;
  try {
    raw = await env.GUESTBOOK.get(PREFIX_CMT + id, 'json');
  } catch (err) {
    return fail(500, '评论读取失败，请稍后重试', 'server');
  }
  const list = Array.isArray(raw) ? raw : [];
  // 只展示已公开评论：AI 判定置信不足转人工的评论（status=pending）在复核通过前不下发
  const visible = list.filter(isPublicComment);
  const total = visible.length;

  const pageSize = Math.min(
    Math.max(parseInt(body.pageSize, 10) || CMT_PAGE_SIZE, 1),
    CMT_PAGE_SIZE_MAX
  );
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);
  const page = Math.min(Math.max(parseInt(body.page, 10) || 1, 1), totalPages);
  const start = (page - 1) * pageSize;

  return json({
    ok: true,
    total: total,
    page: page,
    pageSize: pageSize,
    totalPages: totalPages,
    comments: visible.slice(start, start + pageSize)
  });
}

// 发表评论：必须登录；同人同文短时间重复提交直接回放上一条，不重复写 KV
async function handleCommentAdd(env, body) {
  const id = normArticleId(body.id);
  const uid = trimStr(body.userId);
  const text = trimStr(body.text);
  if (!id) return fail(400, '缺少文章 ID', 'id_required');
  if (!uid) return fail(401, '请先登录后再评论', 'login_required');
  if (!text) return fail(400, '评论内容不能为空', 'text_required');
  if (text.length > CMT_TEXT_MAX) {
    return fail(400, '评论最多 ' + CMT_TEXT_MAX + ' 字', 'text_too_long');
  }

  const article = await env.GUESTBOOK.get(PREFIX_ARTICLE + id, 'json');
  if (!article || typeof article !== 'object') {
    return fail(404, '文章不存在或已被删除', 'not_found');
  }
  if (article.status !== 'approved') {
    return fail(403, '文章尚未公开', 'not_public');
  }

  let raw;
  try {
    raw = await env.GUESTBOOK.get(PREFIX_CMT + id, 'json');
  } catch (err) {
    raw = null;
  }
  const list = Array.isArray(raw) ? raw : [];

  const now = Date.now();
  const last = list[0];
  if (last && last.uid === uid && last.text === text && now - (last.at || 0) < CMT_DEDUPE_MS) {
    return json({
      ok: true,
      duplicated: true,
      comment: last,
      total: list.length,
      pending: last.status === 'pending'
    });
  }

  // ---- 发布链路 AI 审核：评论写入前同步判定（env.AI 未绑定则整段跳过，评论照旧直接发布）----
  let cAi = null;
  let cDecision = '';
  let cFailed = false;
  if (hasAI(env)) {
    cAi = await aiGuard(function () { return aiCommentJudge(env, article, text); });
    if (cAi) {
      cDecision = aiDecide(cAi);
      if (cDecision === 'block') {
        // 违规：不写入评论列表，直接把中文拒绝原因回给提交方
        return json({
          ok: false,
          code: 'ai_rejected',
          error: '评论未通过 AI 审核：' + (cAi.reason || '疑似违规内容') + '（置信度 ' + Math.round(cAi.score || 0) + '%）',
          ai: {
            verdict: cAi.verdict,
            score: cAi.score,
            reason: cAi.reason,
            model: cAi.model,
            at: cAi.at
          }
        }, 422);
      }
    } else {
      // AI 已绑定但调用超时/异常：视为无法判定，转人工待审而不是直接公开
      cFailed = true;
      cDecision = 'manual';
    }
  }

  // 昵称以服务端账号数据为准，避免客户端伪造署名
  const info = await lookupAuthor(env, uid);
  const comment = {
    id: genId(),
    uid: uid,
    name: info.name || '匿名',
    text: text,
    at: now,
    // 有 AI 判定且置信度足够 → 直接公开；无法判定/置信不足/AI 调用异常 → 待人工复核；未绑定 AI → 原逻辑直接公开
    status: cAi ? (cDecision === 'pass' ? 'approved' : 'pending') : (cFailed ? 'pending' : 'approved')
  };
  if (cAi) {
    comment.ai = aiRecord(cAi, cDecision);
    comment.aiDecision = cDecision;
  } else if (cFailed) {
    comment.aiDecision = 'manual';
    comment.ai = {
      verdict: '',
      score: 0,
      reason: 'AI 审核超时或调用异常，已转人工复核',
      at: Date.now(),
      model: AI_MODEL,
      visionModel: '',
      decision: 'manual'
    };
  }

  list.unshift(comment);
  const capped = list.slice(0, CMT_MAX);
  await env.GUESTBOOK.put(PREFIX_CMT + id, JSON.stringify(capped));

  return json({
    ok: true,
    comment: comment,
    total: capped.filter(isPublicComment).length,
    pending: comment.status === 'pending'
  });
}

export async function onRequest(context) {
  const { env, request } = context;

  if (!env || !env.GUESTBOOK) {
    return fail(500, '服务未正确配置 KV 绑定', 'no_kv');
  }

  const url = new URL(request.url);
  const method = request.method;

  // GET：只用于读取附件（<img src> / 下载链接无法携带 POST body）
  if (method === 'GET') {
    const action = trimStr(url.searchParams.get('action')) || 'asset';
    if (action !== 'asset') return fail(400, 'GET 仅支持 action=asset', 'method_bad');
    try {
      return await handleAsset(env, url.searchParams, request.headers.get('Range'));
    } catch (err) {
      return fail(500, '附件读取失败', 'server');
    }
  }

  if (method !== 'POST') {
    return fail(405, '不支持的请求方法', 'method');
  }

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return fail(400, '请求体不是合法的 JSON', 'bad_json');
  }
  if (!body || typeof body !== 'object') body = {};

  const action = trimStr(body.action) || 'list';

  try {
    if (action === 'list') return await handleList(env, body);
    if (action === 'detail') return await handleDetail(env, body);
    if (action === 'mine') return await handleMine(env, body);
    if (action === 'biliMeta') return await handleBiliMeta(env, body);
  if (action === 'uploadAsset') return await handleUploadAsset(env, body);
    if (action === 'submit') return await handleSubmit(env, body);
    if (action === 'review') return await handleReview(env, body);
    if (action === 'delete') return await handleDelete(env, body);
    if (action === 'remove') return await handleRemove(env, body);
    if (action === 'like') return await handleLike(env, body, false);
    if (action === 'unlike') return await handleLike(env, body, true);
    if (action === 'commentList') return await handleCommentList(env, body);
    if (action === 'commentAdd') return await handleCommentAdd(env, body);
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }

  return fail(400, '未知操作', 'unknown_action');
}
