// Cloudflare Pages Function: /api/upload-queue
// Cealin → B站 全自动投稿：任务队列（站点侧）
//
// 设计目标
//   站点只做"任务登记 + 状态查询 + 结果回写"，绝不接触任何 B站 登录凭据：
//   视频文件、封面文件、B站 Cookie 全部留在本机（drop 目录 / 浏览器 profile）。
//   本机 tools/bili-uploader/ 用 Playwright 驱动本机真实 Chromium 浏览器，
//   轮询队列领取任务 → 自动填表投稿 → 回写状态与 BV 号 → 站点自动建视频条目。
//
// KV key 约定（绑定名 GUESTBOOK，键前缀 biliup: 独立于 article: / account: 等既有域）
//   biliup:config              -> { owners: [uid...], tokenHash, tokenAt, tokenHint, autoApprove }
//   biliup:index               -> [taskId...]            新任务在前，最多 INDEX_MAX 条
//   biliup:task:{id}           -> 任务对象（见 makeTask）
//   biliup:lock                -> { by, at }             领取互斥锁（短锁，仅降低并发抢同一任务概率）
//
// 任务状态机
//   queued 排队 → claimed 领取中 → uploading 上传中 → ready 待提交 → done 已提交成功（含 BV 号）
//   任意阶段失败 → failed（带原因，可 retry 重新排队）；作者可主动 cancel 排队中的任务
//
// 权限
//   作者接口（create / list / detail / cancel / retry / stats / token）：校验 body.authorId 或
//     query authorId 对应的 account:{uid} 真实存在，且 uid 在 biliup:config.owners 白名单内。
//   本机接口（claim / progress / ready / complete / fail）：凭 x-biliup-token 请求头，
//     KV 只存 sha256 摘要，明文仅在生成时返回一次。
//   初始化接口（init）：凭站点管理员密码（与 admin-rooms.js / suggestions.js 同一套
//     env.GUESTBOOK.get('admin_pwd')），用于绑定作者 uid 白名单。
//
// 硬约束（违反即缺陷）
//   1) 不在任务、日志、KV 任何位置写入 B站 Cookie / SESSDATA / token / 账号密码。
//      入站字段一律白名单挑选（pickTaskInput），未知字段直接丢弃。
//   2) 服务端不主动访问 api.bilibili.com：线上边缘出口已被 B站风控（HTTP 412），
//      BV 元数据由本机脚本抓取后随 complete 回报，服务端只做清洗与落库。
//   3) 只创建"视频（B站嵌入）"条目，复用 articles.js 的 article:{id} + article:index 结构，
//      保证 article.html / feed.js / 个人主页无需改动即可播放。

const DEFAULT_ADMIN_PWD = 'liuyiwei150314';

const PREFIX = 'biliup:';
const KEY_CONFIG = PREFIX + 'config';
const KEY_INDEX = PREFIX + 'index';
const KEY_LOCK = PREFIX + 'lock';
const KEY_TASK = PREFIX + 'task:';

const INDEX_MAX = 200;              // 队列索引上限
const TASK_KEEP = 120;              // 单作者保留任务数上限（超出淘汰最旧的已完成任务）
const LEASE_MS = 10 * 60 * 1000;    // 领取租约：超时未续租视为中断，可被重新领取
const LOCK_MS = 15 * 1000;          // 领取短锁有效期

// 字段约束（接口侧二次校验，不依赖前端）
const TITLE_MIN = 2;
const TITLE_MAX = 80;               // B站标题上限 80 字
const DESC_MAX = 2000;              // B站简介上限 2000 字
const TAG_MAX_COUNT = 10;           // B站标签上限 10 个
const TAG_MAX_LEN = 20;             // B站单个标签上限 20 字
const FILE_NAME_MAX = 200;
const MSG_MAX = 300;
const REASON_MAX = 300;
const LOG_MAX = 20;                 // 单任务保留的进度日志条数

// 定时发布：B站要求定时时间在未来且不少于 2 小时、不超过 15 天
const SCHEDULE_MIN_GAP_MS = 2 * 60 * 60 * 1000;
const SCHEDULE_MAX_GAP_MS = 15 * 24 * 60 * 60 * 1000;

const STATUS_SET = {
  queued: 1, claimed: 1, uploading: 1, ready: 1, done: 1, failed: 1, canceled: 1
};

const ACCOUNT_PREFIX = 'account:';
const PREFIX_ARTICLE = 'article:';
const KEY_ARTICLE_INDEX = 'article:index';
const ARTICLE_INDEX_MAX = 500;
const KIND_VIDEO = 'video';

// ---------- 基础工具 ----------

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
  return json({ success: false, error: error, code: code || 'error' }, status);
}

function str(v) {
  return v === null || v === undefined ? '' : String(v);
}

function trimStr(v) {
  return str(v).replace(/^\s+|\s+$/g, '');
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function nowMs() {
  return Date.now();
}

function clampInt(v, min, max, dft) {
  const n = Number(v);
  if (!isFinite(n)) return dft;
  const i = Math.floor(n);
  if (i < min) return min;
  if (i > max) return max;
  return i;
}

function oneLine(v, max) {
  return trimStr(v).replace(/\s+/g, ' ').slice(0, max);
}

function pushLog(task, msg) {
  const line = { at: nowMs(), msg: oneLine(msg, MSG_MAX) };
  const list = Array.isArray(task.logs) ? task.logs : [];
  list.push(line);
  task.logs = list.slice(-LOG_MAX);
}

// 文件名只允许纯文件名（不允许路径分隔符 / 上跳），drop 目录内定位由本机脚本负责
function safeFileName(v) {
  const raw = trimStr(v);
  if (!raw) return '';
  if (raw.length > FILE_NAME_MAX) return '';
  if (raw.indexOf('/') >= 0 || raw.indexOf('\\') >= 0) return '';
  if (raw.indexOf('..') >= 0) return '';
  if (/[\u0000-\u001f<>:"|?*]/.test(raw)) return '';
  return raw;
}

async function sha256Hex(text) {
  const buf = new TextEncoder().encode(str(text));
  const digest = await crypto.subtle.digest('SHA-256', buf);
  const bytes = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function randToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return 'bq_' + out;
}

// 定长比较，避免按字节提前返回
function sameHash(a, b) {
  const x = str(a);
  const y = str(b);
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function readConfig(env) {
  let cfg = null;
  try {
    cfg = await env.GUESTBOOK.get(KEY_CONFIG, 'json');
  } catch (err) {
    cfg = null;
  }
  const out = {
    owners: [],
    tokenHash: '',
    tokenAt: 0,
    tokenHint: '',
    autoApprove: true
  };
  if (cfg && typeof cfg === 'object') {
    if (Array.isArray(cfg.owners)) {
      out.owners = cfg.owners.map(function (v) { return trimStr(v); }).filter(Boolean).slice(0, 20);
    }
    out.tokenHash = trimStr(cfg.tokenHash);
    out.tokenAt = Number(cfg.tokenAt) || 0;
    out.tokenHint = trimStr(cfg.tokenHint);
    if (cfg.autoApprove === false) out.autoApprove = false;
  }
  // 环境变量优先：BILIUP_OWNER = "B2,B7"（便于不改 KV 直接锁定作者）
  try {
    const envOwner = trimStr(env.BILIUP_OWNER);
    if (envOwner) {
      const list = envOwner.split(',').map(function (v) { return trimStr(v); }).filter(Boolean);
      if (list.length) out.owners = list.slice(0, 20);
    }
  } catch (err) { /* 未配置时忽略 */ }
  return out;
}

async function writeConfig(env, cfg) {
  await env.GUESTBOOK.put(KEY_CONFIG, JSON.stringify(cfg));
  return cfg;
}

async function readIndex(env) {
  try {
    const raw = await env.GUESTBOOK.get(KEY_INDEX, 'json');
    return Array.isArray(raw) ? raw.filter(function (v) { return typeof v === 'string' && v; }) : [];
  } catch (err) {
    return [];
  }
}

async function writeIndex(env, list) {
  const capped = list.slice(0, INDEX_MAX);
  await env.GUESTBOOK.put(KEY_INDEX, JSON.stringify(capped));
  return capped;
}

async function readTask(env, id) {
  const tid = trimStr(id);
  if (!tid || !/^[a-z0-9]{4,40}$/i.test(tid)) return null;
  try {
    const task = await env.GUESTBOOK.get(KEY_TASK + tid, 'json');
    return task && typeof task === 'object' ? task : null;
  } catch (err) {
    return null;
  }
}

async function writeTask(env, task) {
  task.updatedAt = nowMs();
  await env.GUESTBOOK.put(KEY_TASK + task.id, JSON.stringify(task));
  return task;
}

// ---------- 身份校验 ----------

async function lookupAccount(env, uid) {
  const id = trimStr(uid);
  if (!id) return null;
  try {
    const acc = await env.GUESTBOOK.get(ACCOUNT_PREFIX + id, 'json');
    return acc && typeof acc === 'object' ? acc : null;
  } catch (err) {
    return null;
  }
}

// 作者接口统一鉴权：账号必须真实存在 + uid 必须在白名单内
async function requireOwner(env, rawUid) {
  const uid = trimStr(rawUid);
  if (!uid) return { error: fail(401, '请先登录后再操作', 'login_required') };
  const cfg = await readConfig(env);
  if (!cfg.owners.length) {
    return { error: fail(403, '投稿队列尚未初始化，请先用管理员密码绑定作者账号', 'not_initialized') };
  }
  if (cfg.owners.indexOf(uid) < 0) {
    return { error: fail(403, '只有站点作者本人可以使用投稿队列', 'not_owner') };
  }
  const acc = await lookupAccount(env, uid);
  if (!acc) return { error: fail(401, '账号不存在或已失效，请重新登录', 'bad_account') };
  const name = trimStr(acc.name) || (function () {
    const email = trimStr(acc.email);
    const at = email.indexOf('@');
    return at > 0 ? email.slice(0, at) : email;
  })() || uid;
  return { uid: uid, name: name, email: trimStr(acc.email), cfg: cfg };
}

// 本机脚本接口统一鉴权：请求头 token 的 sha256 必须与 KV 内摘要一致
async function requireToken(env, request) {
  const cfg = await readConfig(env);
  if (!cfg.tokenHash) {
    return { error: fail(403, '尚未生成上传令牌，请先在投稿页面生成令牌', 'no_token') };
  }
  let token = '';
  try {
    token = trimStr(request.headers.get('x-biliup-token'));
  } catch (err) {
    token = '';
  }
  if (!token) return { error: fail(401, '缺少 x-biliup-token 请求头', 'token_required') };
  const hash = await sha256Hex(token);
  if (!sameHash(hash, cfg.tokenHash)) return { error: fail(403, '上传令牌不正确', 'token_bad') };
  return { cfg: cfg };
}

async function getAdminPwd(env) {
  try {
    return trimStr(await env.GUESTBOOK.get('admin_pwd')) || DEFAULT_ADMIN_PWD;
  } catch (err) {
    return DEFAULT_ADMIN_PWD;
  }
}

// ---------- 任务结构 ----------

// 入站字段白名单：只挑这些字段，其余一律丢弃（防止 Cookie / 密码等敏感字段被带进 KV）
function pickTaskInput(body) {
  const out = {};
  out.title = oneLine(body.title, TITLE_MAX + 20);
  out.desc = str(body.desc).replace(/\r\n/g, '\n').replace(/^\s+|\s+$/g, '').slice(0, DESC_MAX + 100);
  out.tid = clampInt(body.tid, 0, 99999, 0);
  out.copyright = clampInt(body.copyright, 1, 2, 1);
  out.videoFile = safeFileName(body.videoFile);
  out.coverFile = safeFileName(body.coverFile);
  out.scheduleAt = clampInt(body.scheduleAt, 0, 4102444800000, 0);
  out.tags = [];
  if (Array.isArray(body.tags)) {
    for (const raw of body.tags) {
      const tag = oneLine(raw, TAG_MAX_LEN + 10);
      if (!tag) continue;
      if (out.tags.indexOf(tag) < 0) out.tags.push(tag);
    }
  }
  return out;
}

function validateTaskInput(input, forUpdate) {
  const title = trimStr(input.title);
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) {
    return { error: '标题需要 ' + TITLE_MIN + '-' + TITLE_MAX + ' 字（B站标题上限 80 字）', code: 'title_len' };
  }
  if (input.desc.length > DESC_MAX) {
    return { error: '简介不能超过 ' + DESC_MAX + ' 字', code: 'desc_len' };
  }
  if (!input.videoFile) {
    return { error: '请填写本机 drop 目录中的视频文件名（只能填文件名，不能带路径）', code: 'video_file' };
  }
  if (input.coverFile && input.coverFile === input.videoFile) {
    return { error: '封面文件名不能与视频文件名相同', code: 'cover_same' };
  }
  if (input.tags.length > TAG_MAX_COUNT) {
    return { error: '标签最多 ' + TAG_MAX_COUNT + ' 个', code: 'tag_max' };
  }
  for (const tag of input.tags) {
    if (tag.length > TAG_MAX_LEN) {
      return { error: '单个标签不能超过 ' + TAG_MAX_LEN + ' 字', code: 'tag_len' };
    }
  }
  if (input.tid <= 0) {
    return { error: '请选择投稿分区（tid）', code: 'tid_required' };
  }
  if (input.scheduleAt) {
    const gap = input.scheduleAt - nowMs();
    if (gap < SCHEDULE_MIN_GAP_MS) {
      return { error: '定时发布需晚于当前时间 2 小时以上（B站限制）', code: 'schedule_soon' };
    }
    if (gap > SCHEDULE_MAX_GAP_MS) {
      return { error: '定时发布不能超过 15 天（B站限制）', code: 'schedule_far' };
    }
  }
  return { input: input };
}

function makeTask(author, input) {
  const now = nowMs();
  return {
    id: genId(),
    authorId: author.uid,
    authorName: author.name,
    title: oneLine(input.title, TITLE_MAX),
    desc: str(input.desc).slice(0, DESC_MAX),
    tags: input.tags.slice(0, TAG_MAX_COUNT),
    tid: input.tid,
    copyright: input.copyright === 2 ? 2 : 1,
    videoFile: input.videoFile,
    coverFile: input.coverFile,
    scheduleAt: input.scheduleAt,
    status: 'queued',
    progress: 0,
    message: '排队中，等待本机上传器领取',
    bvid: '',
    aid: 0,
    cid: 0,
    duration: 0,
    cover: '',
    articleId: '',
    failReason: '',
    attempts: 0,
    claimedAt: 0,
    claimedBy: '',
    leaseUntil: 0,
    submittedAt: 0,
    createdAt: now,
    updatedAt: now,
    logs: [{ at: now, msg: '任务已创建，等待本机上传器领取' }]
  };
}

// 对外返回：不包含任何本机侧细节以外的敏感信息（任务本身不含凭据）
function publicTask(task) {
  return {
    id: task.id,
    authorId: task.authorId,
    authorName: task.authorName,
    title: task.title,
    desc: task.desc,
    tags: task.tags,
    tid: task.tid,
    copyright: task.copyright,
    videoFile: task.videoFile,
    coverFile: task.coverFile,
    scheduleAt: task.scheduleAt,
    status: task.status,
    progress: task.progress,
    message: task.message,
    bvid: task.bvid,
    duration: task.duration,
    cover: task.cover,
    articleId: task.articleId,
    failReason: task.failReason,
    attempts: task.attempts,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    submittedAt: task.submittedAt,
    logs: Array.isArray(task.logs) ? task.logs.slice(-LOG_MAX) : []
  };
}

// ---------- 站内视频条目（B站嵌入）----------

function normCover(u) {
  const s = trimStr(u);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 500);
  if (s.indexOf('//') === 0) return ('https:' + s).slice(0, 500);
  return '';
}

function pickBiliMeta(v) {
  if (!v || typeof v !== 'object') return null;
  const bvid = trimStr(v.bvid);
  if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) return null;
  const pages = Array.isArray(v.pages) ? v.pages.slice(0, 200) : [];
  const list = [];
  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i] || {};
    list.push({
      page: Number(pg.page) || (i + 1),
      cid: Number(pg.cid) || 0,
      part: oneLine(pg.part, 120),
      duration: Number(pg.duration) || 0
    });
  }
  return {
    source: 'bilibili',
    bvid: bvid,
    aid: Number(v.aid) || 0,
    cid: Number(v.cid) || 0,
    p: Math.max(1, Number(v.p) || 1),
    pageCount: list.length || Math.max(1, Number(v.pageCount) || 1),
    part: oneLine(v.part, 120),
    title: oneLine(v.title, 200),
    cover: normCover(v.cover),
    duration: Number(v.duration) || 0,
    pages: list
  };
}

function makeSummary(article) {
  const body = str(article.body).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  const summary = body.length > 80 ? body.slice(0, 80) + '…' : body;
  const tags = Array.isArray(article.tags) ? article.tags : [];
  const bili = article.bili || null;
  const cover = bili && bili.cover ? bili.cover : '';
  const kw = (str(article.title) + ' ' + str(article.body) + ' ' + tags.join(' ')).toLowerCase().slice(0, 400);
  return {
    id: article.id,
    title: article.title,
    kind: KIND_VIDEO,
    video: null,
    bili: bili,
    cover: cover ? { assetId: '', name: 'bili-cover.jpg', type: 'image/jpeg', url: cover } : null,
    tags: tags,
    authorId: article.authorId,
    authorName: article.authorName,
    authorEmail: article.authorEmail || '',
    status: article.status,
    createdAt: article.createdAt,
    updatedAt: article.updatedAt,
    summary: summary,
    imgCount: 0,
    fileCount: 0,
    views: typeof article.views === 'number' ? article.views : 0,
    kw: kw
  };
}

async function upsertArticleIndex(env, article) {
  let list = [];
  try {
    const raw = await env.GUESTBOOK.get(KEY_ARTICLE_INDEX, 'json');
    if (Array.isArray(raw)) list = raw;
  } catch (err) {
    list = [];
  }
  const summary = makeSummary(article);
  const next = list.filter(function (it) { return !(it && it.id === summary.id); });
  next.unshift(summary);
  await env.GUESTBOOK.put(KEY_ARTICLE_INDEX, JSON.stringify(next.slice(0, ARTICLE_INDEX_MAX)));
  return summary;
}

// 投稿成功后建站内视频条目：复用 article:{id} 结构，kind=video + bili 元数据，
// article.html / feed.js 直接按 B站 播放器渲染，无需任何前端改动。
async function upsertArticleForTask(env, task, meta, cfg) {
  const now = nowMs();
  let existing = null;
  const prevId = trimStr(task.articleId);
  if (prevId) {
    try {
      const raw = await env.GUESTBOOK.get(PREFIX_ARTICLE + prevId, 'json');
      if (raw && typeof raw === 'object') existing = raw;
    } catch (err) {
      existing = null;
    }
  }
  const articleId = existing ? existing.id : genId();
  const autoApprove = cfg && cfg.autoApprove === false ? false : true;
  const article = {
    id: articleId,
    title: oneLine(task.title, 200),
    kind: KIND_VIDEO,
    body: str(task.desc).slice(0, DESC_MAX),
    blocks: [],
    tags: Array.isArray(task.tags) ? task.tags.slice(0, TAG_MAX_COUNT) : [],
    links: [],
    images: [],
    files: [],
    videos: [],
    bili: meta,
    authorId: task.authorId,
    authorName: task.authorName,
    authorEmail: '',
    // 作者本人经 B站 审核后发布的内容，默认直接上架；如需人工把关可置 autoApprove=false
    status: autoApprove ? 'approved' : 'pending',
    createdAt: existing && existing.createdAt ? existing.createdAt : now,
    updatedAt: now,
    reviewedAt: autoApprove ? now : null,
    rejectReason: '',
    views: existing && typeof existing.views === 'number' ? existing.views : 0,
    viewsAt: existing && typeof existing.viewsAt === 'number' ? existing.viewsAt : 0,
    source: 'bili-uploader',
    sourceTaskId: task.id
  };
  await env.GUESTBOOK.put(PREFIX_ARTICLE + articleId, JSON.stringify(article));
  await upsertArticleIndex(env, article);
  return article;
}

// ---------- 作者侧处理器 ----------

async function handleInit(env, body) {
  const pwd = trimStr(body.pwd);
  if (!pwd) return fail(400, '请填写管理员密码', 'pwd_required');
  const real = await getAdminPwd(env);
  if (!sameHash(await sha256Hex(pwd), await sha256Hex(real))) {
    return fail(403, '管理员密码不正确', 'pwd_bad');
  }
  const cfg = await readConfig(env);
  const add = trimStr(body.uid) || trimStr(body.authorId);
  if (add && cfg.owners.indexOf(add) < 0) cfg.owners.push(add);
  if (add && !(await lookupAccount(env, add))) {
    return fail(400, '该账号不存在，请先在账号页注册登录', 'bad_account');
  }
  if (Array.isArray(body.owners)) {
    for (const raw of body.owners) {
      const uid = trimStr(raw);
      if (uid && cfg.owners.indexOf(uid) < 0) cfg.owners.push(uid);
    }
  }
  if (body.autoApprove === false || body.autoApprove === true) cfg.autoApprove = body.autoApprove;
  await writeConfig(env, cfg);
  return json({
    success: true,
    owners: cfg.owners,
    autoApprove: cfg.autoApprove,
    hasToken: !!cfg.tokenHash
  });
}

async function handleStatus(env, body, query) {
  const uid = trimStr(body.authorId) || trimStr(query.get('authorId'));
  const auth = await requireOwner(env, uid);
  if (auth.error) return auth.error;
  const cfg = auth.cfg;
  return json({
    success: true,
    owner: { uid: auth.uid, name: auth.name },
    owners: cfg.owners,
    autoApprove: cfg.autoApprove,
    hasToken: !!cfg.tokenHash,
    tokenHint: cfg.tokenHint,
    tokenAt: cfg.tokenAt
  });
}

async function handleCreate(env, body) {
  const auth = await requireOwner(env, body.authorId);
  if (auth.error) return auth.error;
  const picked = pickTaskInput(body);
  const checked = validateTaskInput(picked, false);
  if (checked.error) return fail(400, checked.error, checked.code);

  const task = makeTask(auth, checked.input);
  await writeTask(env, task);
  const index = await readIndex(env);
  index.unshift(task.id);
  await writeIndex(env, index);
  return json({ success: true, task: publicTask(task) });
}

async function handleList(env, body) {
  const auth = await requireOwner(env, body.authorId);
  if (auth.error) return auth.error;
  const wantStatus = trimStr(body.status);
  if (wantStatus && !STATUS_SET[wantStatus]) return fail(400, '状态参数不合法', 'bad_status');
  const limit = clampInt(body.limit, 1, 60, 30);
  const offset = clampInt(body.offset, 0, 5000, 0);

  const index = await readIndex(env);
  const mine = [];
  const counts = { queued: 0, claimed: 0, uploading: 0, ready: 0, done: 0, failed: 0, canceled: 0, total: 0 };
  for (const id of index) {
    const task = await readTask(env, id);
    if (!task || task.authorId !== auth.uid) continue;
    counts.total++;
    if (counts[task.status] !== undefined) counts[task.status]++;
    if (wantStatus && task.status !== wantStatus) continue;
    mine.push(task);
  }
  mine.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  const page = mine.slice(offset, offset + limit).map(publicTask);
  return json({ success: true, total: mine.length, counts: counts, list: page });
}

async function handleDetail(env, body, query) {
  const auth = await requireOwner(env, trimStr(body.authorId) || trimStr(query.get('authorId')));
  if (auth.error) return auth.error;
  const id = trimStr(body.id) || trimStr(query.get('id'));
  const task = await readTask(env, id);
  if (!task) return fail(404, '任务不存在或已被清理', 'not_found');
  if (task.authorId !== auth.uid) return fail(403, '只能查看自己的任务', 'not_owner');
  return json({ success: true, task: publicTask(task) });
}

async function handleCancel(env, body) {
  const auth = await requireOwner(env, body.authorId);
  if (auth.error) return auth.error;
  const task = await readTask(env, trimStr(body.id));
  if (!task) return fail(404, '任务不存在', 'not_found');
  if (task.authorId !== auth.uid) return fail(403, '只能取消自己的任务', 'not_owner');
  if (task.status === 'done') return fail(400, '任务已投稿成功，无法取消', 'already_done');
  if (task.status === 'canceled') return json({ success: true, task: publicTask(task) });
  if (task.status === 'uploading' || task.status === 'ready') {
    return fail(409, '本机正在上传，请等本轮结束后再操作', 'busy');
  }
  task.status = 'canceled';
  task.message = '作者已取消';
  pushLog(task, '作者取消任务');
  await writeTask(env, task);
  return json({ success: true, task: publicTask(task) });
}

async function handleRetry(env, body) {
  const auth = await requireOwner(env, body.authorId);
  if (auth.error) return auth.error;
  const task = await readTask(env, trimStr(body.id));
  if (!task) return fail(404, '任务不存在', 'not_found');
  if (task.authorId !== auth.uid) return fail(403, '只能重试自己的任务', 'not_owner');
  if (task.status === 'done') return fail(400, '任务已投稿成功，无需重试', 'already_done');
  if (task.status === 'queued' || task.status === 'claimed' || task.status === 'uploading') {
    return fail(409, '任务正在处理中', 'busy');
  }
  task.status = 'queued';
  task.progress = 0;
  task.failReason = '';
  task.message = '已重新排队，等待本机上传器领取';
  task.claimedAt = 0;
  task.claimedBy = '';
  task.leaseUntil = 0;
  pushLog(task, '作者点击重试，重新排队');
  await writeTask(env, task);
  return json({ success: true, task: publicTask(task) });
}

async function handleToken(env, body) {
  const auth = await requireOwner(env, body.authorId);
  if (auth.error) return auth.error;
  const cfg = auth.cfg;
  // body.rotate === false 只查询现状，不覆盖旧令牌；默认每次调用都重新生成（旧令牌立即失效）
  if (body.rotate === false) {
    return json({ success: true, hasToken: !!cfg.tokenHash, tokenHint: cfg.tokenHint, tokenAt: cfg.tokenAt });
  }
  const token = randToken();
  cfg.tokenHash = await sha256Hex(token);
  cfg.tokenAt = nowMs();
  cfg.tokenHint = token.slice(0, 6) + '…' + token.slice(-4);
  await writeConfig(env, cfg);
  // 明文只在本次返回中出现一次，KV 里只有 sha256 摘要
  return json({ success: true, token: token, tokenHint: cfg.tokenHint, tokenAt: cfg.tokenAt });
}

// ---------- 本机侧处理器 ----------

function leaseExpired(task) {
  const until = Number(task.leaseUntil) || 0;
  return !until || until < nowMs();
}

async function acquireLock(env, who) {
  try {
    await env.GUESTBOOK.put(KEY_LOCK, JSON.stringify({ by: who, at: nowMs() }), { expirationTtl: 60 });
    const cur = await env.GUESTBOOK.get(KEY_LOCK, 'json');
    return !!(cur && cur.by === who);
  } catch (err) {
    return false;
  }
}

async function handleClaim(env, body, request) {
  const auth = await requireToken(env, request);
  if (auth.error) return auth.error;
  const who = oneLine(body.worker || request.headers.get('x-biliup-worker'), 60) || 'local-uploader';
  const lockId = who + ':' + Math.random().toString(36).slice(2, 8);
  const locked = await acquireLock(env, lockId);
  if (!locked) return json({ success: true, task: null, reason: 'locked' });

  const index = await readIndex(env);
  const queued = [];
  const stale = [];
  for (const id of index) {
    const task = await readTask(env, id);
    if (!task) continue;
    if (task.status === 'queued') { queued.push(task); continue; }
    // 领取/上传中但租约过期：视为本机中断，允许重新领取（断点重试）
    if ((task.status === 'claimed' || task.status === 'uploading') && leaseExpired(task)) stale.push(task);
  }
  const pool = queued.concat(stale);
  pool.sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
  const task = pool[0] || null;
  if (!task) return json({ success: true, task: null, reason: 'empty' });

  task.status = 'claimed';
  task.claimedBy = who;
  task.claimedAt = nowMs();
  task.leaseUntil = nowMs() + LEASE_MS;
  task.attempts = (Number(task.attempts) || 0) + 1;
  task.progress = Math.max(task.progress || 0, 5);
  task.message = '本机上传器已领取任务';
  pushLog(task, '已领取（第 ' + task.attempts + ' 次尝试）');
  await writeTask(env, task);

  return json({
    success: true,
    task: {
      id: task.id,
      title: task.title,
      desc: task.desc,
      tags: task.tags,
      tid: task.tid,
      copyright: task.copyright,
      videoFile: task.videoFile,
      coverFile: task.coverFile,
      scheduleAt: task.scheduleAt,
      status: task.status,
      attempts: task.attempts,
      authorName: task.authorName,
      authorId: task.authorId,
      leaseUntil: task.leaseUntil
    }
  });
}

async function loadClaimedTask(env, id) {
  const task = await readTask(env, id);
  if (!task) return { error: fail(404, '任务不存在', 'not_found') };
  if (task.status === 'done') return { error: fail(409, '任务已投稿成功，拒绝重复提交', 'already_done') };
  if (task.status === 'canceled') return { error: fail(409, '任务已被作者取消', 'canceled') };
  return { task: task };
}

async function handleProgress(env, body, request) {
  const auth = await requireToken(env, request);
  if (auth.error) return auth.error;
  const loaded = await loadClaimedTask(env, trimStr(body.id));
  if (loaded.error) return loaded.error;
  const task = loaded.task;
  const status = trimStr(body.status);
  if (status && ['uploading', 'ready'].indexOf(status) < 0) {
    return fail(400, 'progress 只支持 uploading / ready', 'bad_status');
  }
  if (status) task.status = status;
  if (body.progress !== undefined) task.progress = clampInt(body.progress, 0, 100, task.progress || 0);
  if (trimStr(body.message)) task.message = oneLine(body.message, MSG_MAX);
  task.leaseUntil = nowMs() + LEASE_MS; // 续租
  pushLog(task, task.message);
  await writeTask(env, task);
  return json({ success: true, task: publicTask(task) });
}

// dry-run：表单已填好、文件已选，停在"待提交"等人工确认
async function handleReady(env, body, request) {
  const auth = await requireToken(env, request);
  if (auth.error) return auth.error;
  const loaded = await loadClaimedTask(env, trimStr(body.id));
  if (loaded.error) return loaded.error;
  const task = loaded.task;
  task.status = 'ready';
  task.progress = Math.max(task.progress || 0, 90);
  task.message = oneLine(body.message, MSG_MAX) || '表单与文件已就绪，等待提交（dry-run 未提交）';
  task.leaseUntil = nowMs() + LEASE_MS;
  pushLog(task, task.message);
  await writeTask(env, task);
  return json({ success: true, task: publicTask(task) });
}

async function handleComplete(env, body, request) {
  const auth = await requireToken(env, request);
  if (auth.error) return auth.error;
  const loaded = await loadClaimedTask(env, trimStr(body.id));
  if (loaded.error) return loaded.error;
  const task = loaded.task;

  const meta = pickBiliMeta(body.bili || { bvid: body.bvid, aid: body.aid, cid: body.cid, cover: body.cover, duration: body.duration, title: body.biliTitle || task.title });
  if (!meta) return fail(400, '缺少合法的 BV 号（形如 BV1xx411x7xx）', 'bvid_bad');

  task.bvid = meta.bvid;
  task.aid = meta.aid;
  task.cid = meta.cid;
  task.cover = meta.cover;
  task.duration = meta.duration;
  task.status = 'done';
  task.progress = 100;
  task.submittedAt = nowMs();
  task.failReason = '';
  task.message = '投稿成功，BV 号 ' + meta.bvid;

  // 建/更新站内视频条目：让站内立即可播（失败不回收投稿结果，仅记录原因）
  let article = null;
  try {
    article = await upsertArticleForTask(env, task, meta, auth.cfg);
    task.articleId = article.id;
    pushLog(task, '站内视频条目已生成：' + article.id);
  } catch (err) {
    task.message = '投稿成功（' + meta.bvid + '），但站内条目创建失败，请重试回写';
    pushLog(task, '站内条目创建失败，可调用 action=article 重试');
  }

  pushLog(task, '投稿成功：' + meta.bvid);
  await writeTask(env, task);
  return json({ success: true, task: publicTask(task), articleId: task.articleId });
}

// 站内条目补建（投稿已成功但条目创建失败时可由本机重试）
async function handleArticle(env, body, request) {
  const auth = await requireToken(env, request);
  if (auth.error) return auth.error;
  const task = await readTask(env, trimStr(body.id));
  if (!task) return fail(404, '任务不存在', 'not_found');
  if (task.status !== 'done' || !task.bvid) return fail(409, '任务尚未投稿成功', 'not_done');
  const meta = pickBiliMeta({
    bvid: task.bvid, aid: task.aid, cid: task.cid, cover: task.cover,
    duration: task.duration, title: task.title
  });
  if (!meta) return fail(400, '任务缺少合法 BV 号', 'bvid_bad');
  const article = await upsertArticleForTask(env, task, meta, auth.cfg);
  task.articleId = article.id;
  task.message = '站内视频条目已生成';
  pushLog(task, '站内视频条目已生成：' + article.id);
  await writeTask(env, task);
  return json({ success: true, articleId: article.id, task: publicTask(task) });
}

async function handleFail(env, body, request) {
  const auth = await requireToken(env, request);
  if (auth.error) return auth.error;
  const task = await readTask(env, trimStr(body.id));
  if (!task) return fail(404, '任务不存在', 'not_found');
  if (task.status === 'done') return fail(409, '任务已投稿成功，不能标记失败', 'already_done');
  task.status = 'failed';
  task.failReason = oneLine(body.reason, REASON_MAX) || '本机上传失败，原因未提供';
  task.message = '投稿失败：' + task.failReason;
  // 失败截图只记录文件名（截图本体留在本机 shots 目录，不上传）
  const shot = safeFileName(body.screenshot);
  if (shot) task.message += '（截图 ' + shot + '）';
  task.leaseUntil = 0;
  pushLog(task, task.message);
  await writeTask(env, task);
  return json({ success: true, task: publicTask(task) });
}

// ---------- 入口 ----------

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  const url = new URL(request.url);

  if (method === 'GET') {
    const query = url.searchParams;
    const action = trimStr(query.get('action')) || 'status';
    try {
      if (action === 'status') return await handleStatus(env, {}, query);
      if (action === 'list') return await handleList(env, {
        authorId: query.get('authorId'),
        status: query.get('status'),
        limit: query.get('limit'),
        offset: query.get('offset')
      });
      if (action === 'detail') return await handleDetail(env, {}, query);
    } catch (err) {
      return fail(500, '服务异常，请稍后重试', 'server');
    }
    return fail(400, 'GET 仅支持 action=status / list / detail', 'method_bad');
  }

  if (method !== 'POST') return fail(405, '不支持的请求方法', 'method');

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return fail(400, '请求体不是合法的 JSON', 'bad_json');
  }
  if (!body || typeof body !== 'object') body = {};

  const action = trimStr(body.action) || 'status';
  try {
    if (action === 'init') return await handleInit(env, body);
    if (action === 'status') return await handleStatus(env, body, url.searchParams);
    if (action === 'create') return await handleCreate(env, body);
    if (action === 'list') return await handleList(env, body);
    if (action === 'detail') return await handleDetail(env, body, url.searchParams);
    if (action === 'cancel') return await handleCancel(env, body);
    if (action === 'retry') return await handleRetry(env, body);
    if (action === 'token') return await handleToken(env, body);
    if (action === 'claim') return await handleClaim(env, body, request);
    if (action === 'progress') return await handleProgress(env, body, request);
    if (action === 'ready') return await handleReady(env, body, request);
    if (action === 'complete') return await handleComplete(env, body, request);
    if (action === 'article') return await handleArticle(env, body, request);
    if (action === 'fail') return await handleFail(env, body, request);
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }

  return fail(400, '未知操作', 'unknown_action');
}
