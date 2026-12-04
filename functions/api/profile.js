/* Cealin 作者主页与关注关系接口（Cloudflare Pages Functions）
 * 路由：POST /api/profile（GET 支持只读的 view / works / following / followers）
 *
 * 为什么单独建一个文件：作者资料属于「账号」域，作品列表属于「文章」域，
 * 关注关系是新增域。放进 accounts.js 会让本已 1900 行的账号接口继续膨胀，
 * 放进 articles.js 会在文章接口里混入账号读改写。这里只读账号键与文章索引键，
 * 只写自己的 follow:* 键，不触碰 friend:*（朋友 / 私信）与 article:* 的任何键。
 *
 * 存储（与 friend:list / friend:req / friend:dm 完全隔离）：
 *   follow:following:{id} -> { ids: [被关注者编号，最近关注在前] }
 *   follow:followers:{id} -> { ids: [粉丝编号，最近关注在前] }
 * 计数不单独存键，直接取数组长度，避免计数与列表不一致。
 *
 * action 一览：
 *   view       公开  作者资料（昵称 / 简介 / 头像色 / 作品数 / 关注数 / 粉丝数 / 我是否已关注）
 *   works      公开  该作者作品分页列表（按 kind 过滤，供主页文章区 / 视频区两个 tab）
 *   follow     需登录 关注
 *   unfollow   需登录 取消关注
 *   following  公开  关注列表
 *   followers  公开  粉丝列表
 *   bio        需本人 编辑简介
 *
 * 权限口径：浏览放行；写操作要求 body.uid 能解析到真实账号（与 friends.js /
 * articles.js 现有约定一致：前端把 sessionStorage 里的账号编号作为 uid 传上来）。
 */

const KV_ACCOUNT = 'account:';
const KEY_INDEX = 'article:index';
const KIND_VIDEO = 'video';
const FOLLOWING_PREFIX = 'follow:following:';
const FOLLOWERS_PREFIX = 'follow:followers:';

const BIO_MAX = 120;              // 简介字符上限（按字符计，中文 / emoji 都算一个）
const FOLLOWING_MAX = 300;        // 单账号关注上限，防刷
const FOLLOWERS_MAX = 5000;       // 单账号粉丝记录上限（超出按最早粉丝淘汰）
const LIST_PAGE_SIZE = 20;
const LIST_PAGE_SIZE_MAX = 50;
const WORKS_PAGE_SIZE = 12;
const WORKS_PAGE_SIZE_MAX = 30;

// 头像没有上传通道，全站统一用「首字母 + 确定性配色」的字母头像。
// 颜色由编号派生，保证同一个人在任何页面颜色一致。
const AVATAR_COLORS = [
  '#f0603a', '#e8407a', '#9b59d0', '#5a6cf0', '#2f9be0',
  '#21b3a6', '#3aa655', '#c9a227', '#d0693c', '#7f8c9b'
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status: status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function fail(status, error, code) {
  return json({ ok: false, error: error, code: code || '' }, status);
}

function trim(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function charLen(s) {
  return Array.from(String(s || '')).length;
}

function accountKeyOf(id) {
  return KV_ACCOUNT + id;
}

// 读账号：命中返回 { key, acc }；6 位历史编号小写写入时回退大写再查一次（与 accounts.js 同规则）
async function readAccount(kv, id) {
  const raw0 = trim(id);
  if (!raw0) return null;
  const key = accountKeyOf(raw0);
  let raw = await kv.get(key);
  let realKey = key;
  if (!raw && raw0.length === 6 && /^[a-z0-9]+$/.test(raw0)) {
    realKey = accountKeyOf(raw0.toUpperCase());
    raw = await kv.get(realKey);
  }
  if (!raw) return null;
  let acc = null;
  try {
    acc = JSON.parse(raw);
  } catch (err) {
    return null;
  }
  if (!acc || typeof acc !== 'object') return null;
  return { key: realKey, acc: acc };
}

function realIdOf(found, fallback) {
  const id = found && found.acc ? trim(found.acc.id) : '';
  return id || trim(fallback);
}

function displayName(acc, id) {
  const name = acc ? trim(acc.name) : '';
  if (name) return name;
  const mail = acc ? trim(acc.email) : '';
  if (mail) {
    const at = mail.indexOf('@');
    return at > 0 ? mail.slice(0, at) : mail;
  }
  return id ? id.slice(0, 1).toUpperCase() + id.slice(1) : '';
}

function avatarColorOf(id) {
  const s = String(id || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100000;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

// 关注 / 粉丝列表读写
async function readIds(kv, prefix, id) {
  if (!id) return [];
  try {
    const raw = await kv.get(prefix + id, 'json');
    const ids = raw && Array.isArray(raw.ids) ? raw.ids : [];
    const out = [];
    for (let i = 0; i < ids.length; i++) {
      const v = trim(ids[i]);
      if (v && out.indexOf(v) < 0) out.push(v);
    }
    return out;
  } catch (err) {
    return [];
  }
}

async function writeIds(kv, prefix, id, ids, max) {
  const capped = ids.slice(0, max);
  await kv.put(prefix + id, JSON.stringify({ ids: capped, at: Date.now() }));
  return capped;
}

// 作品统计：读一次全站索引，统计该作者已通过的图文 / 视频条数
async function readIndex(env) {
  try {
    const raw = await env.GUESTBOOK.get(KEY_INDEX, 'json');
    return Array.isArray(raw) ? raw : [];
  } catch (err) {
    return [];
  }
}

function countWorks(index, authorId) {
  const out = { works: 0, articles: 0, videos: 0 };
  const me = String(authorId || '');
  if (!me) return out;
  for (const it of index) {
    if (!it || it.status !== 'approved') continue;
    if (String(it.authorId || '') !== me) continue;
    out.works += 1;
    if (it.kind === KIND_VIDEO) out.videos += 1;
    else out.articles += 1;
  }
  return out;
}

// 公开字段：绝不外泄邮箱 / 密码哈希 / 盐
function cardOf(acc, id) {
  return {
    id: id,
    name: displayName(acc, id),
    bio: trim(acc && acc.bio),
    avatarColor: avatarColorOf(id),
    official: !!(acc && acc.official === true)
  };
}

async function memberRow(kv, id, myFollowing) {
  const found = await readAccount(kv, id);
  if (!found) return null;
  const realId = realIdOf(found, id);
  const card = cardOf(found.acc, realId);
  const following = await readIds(kv, FOLLOWING_PREFIX, realId);
  const followers = await readIds(kv, FOLLOWERS_PREFIX, realId);
  card.following = following.length;
  card.followers = followers.length;
  card.isFollowing = myFollowing.indexOf(realId) >= 0;
  return card;
}

async function meIdOf(kv, body) {
  const meRaw = trim(body.uid);
  if (!meRaw) return '';
  const me = await readAccount(kv, meRaw);
  return me ? realIdOf(me, meRaw) : '';
}

/* ================= action: view ================= */
async function handleView(env, body) {
  const kv = env.GUESTBOOK;
  const term = trim(body.id) || trim(body.author) || trim(body.target);
  if (!term) return fail(400, '缺少用户编号', 'id_required');

  const found = await readAccount(kv, term);
  if (!found) return fail(404, '用户不存在', 'no_user');
  const targetId = realIdOf(found, term);

  const meId = await meIdOf(kv, body);
  const index = await readIndex(env);
  const stat = countWorks(index, targetId);
  const [followingIds, followerIds, myFollowing] = await Promise.all([
    readIds(kv, FOLLOWING_PREFIX, targetId),
    readIds(kv, FOLLOWERS_PREFIX, targetId),
    meId ? readIds(kv, FOLLOWING_PREFIX, meId) : Promise.resolve([])
  ]);

  const profile = cardOf(found.acc, targetId);
  profile.works = stat.works;
  profile.worksArticle = stat.articles;
  profile.worksVideo = stat.videos;
  profile.following = followingIds.length;
  profile.followers = followerIds.length;
  profile.isFollowing = meId ? myFollowing.indexOf(targetId) >= 0 : false;
  profile.isSelf = meId === targetId;
  profile.createdAt = typeof found.acc.createdAt === 'number' ? found.acc.createdAt : 0;

  return json({ ok: true, profile: profile });
}

/* ================= action: works ================= */
// 作品列表直接读索引，不走文章接口的标签聚合与浏览量回读：
// 主页只需要卡片元信息，一次索引读取即可完成分页。
async function handleWorks(env, body) {
  const kv = env.GUESTBOOK;
  const term = trim(body.id) || trim(body.author);
  if (!term) return fail(400, '缺少用户编号', 'id_required');
  const found = await readAccount(kv, term);
  const targetId = found ? realIdOf(found, term) : term;

  const want = trim(body.kind).toLowerCase();
  const index = await readIndex(env);
  let list = index.filter(function (it) {
    if (!it || it.status !== 'approved') return false;
    return String(it.authorId || '') === targetId;
  });
  if (want === KIND_VIDEO) {
    list = list.filter(function (it) { return it.kind === KIND_VIDEO; });
  } else if (want === 'article') {
    list = list.filter(function (it) { return it.kind !== KIND_VIDEO; });
  }

  list = list.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });

  const pageSize = Math.min(Math.max(parseInt(body.pageSize, 10) || WORKS_PAGE_SIZE, 1), WORKS_PAGE_SIZE_MAX);
  const total = list.length;
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);
  const page = Math.min(Math.max(parseInt(body.page, 10) || 1, 1), totalPages);
  const start = (page - 1) * pageSize;

  const items = list.slice(start, start + pageSize).map(function (it) {
    const video = it.video && it.video.assetId ? it.video : null;
    const cover = it.cover && it.cover.assetId ? it.cover : null;
    /* B站嵌入条目：索引里只存标识与展示元数据，不占 KV 视频资产 */
    const bili = it.bili && (it.bili.bvid || it.bili.aid)
      ? {
        bvid: it.bili.bvid || '',
        aid: Number(it.bili.aid) || 0,
        cid: Number(it.bili.cid) || 0,
        p: Number(it.bili.p) || 1,
        pageCount: Number(it.bili.pageCount) || 1,
        title: it.bili.title || '',
        cover: it.bili.cover || '',
        duration: Number(it.bili.duration) || 0
      }
      : null;
    const base = '/api/articles?action=asset&id=' + encodeURIComponent(it.id) + '&assetId=';
    return {
      id: it.id,
      kind: it.kind === KIND_VIDEO ? KIND_VIDEO : 'article',
      title: it.title || '',
      summary: it.summary || '',
      tags: Array.isArray(it.tags) ? it.tags : [],
      createdAt: it.createdAt || 0,
      views: typeof it.views === 'number' ? it.views : 0,
      authorId: it.authorId || '',
      authorName: it.authorName || '',
      official: !!it.official,
      bili: bili,
      cover: cover ? { assetId: cover.assetId, url: base + encodeURIComponent(cover.assetId) } : null,
      video: video
        ? {
          assetId: video.assetId,
          name: video.name || 'video.mp4',
          type: video.type || 'video/mp4',
          url: base + encodeURIComponent(video.assetId)
        }
        : null
    };
  });

  return json({
    ok: true,
    total: total,
    page: page,
    totalPages: totalPages,
    kind: want === KIND_VIDEO ? KIND_VIDEO : 'article',
    items: items
  });
}

/* ================= action: follow / unfollow ================= */
async function handleFollow(env, body, on) {
  const kv = env.GUESTBOOK;
  const meRaw = trim(body.uid);
  if (!meRaw) return fail(401, '请先登录后再关注', 'login_required');
  const me = await readAccount(kv, meRaw);
  if (!me) return fail(401, '登录状态已失效，请重新登录', 'login_required');
  const meId = realIdOf(me, meRaw);

  const term = trim(body.id) || trim(body.target);
  if (!term) return fail(400, '缺少用户编号', 'id_required');
  const peer = await readAccount(kv, term);
  if (!peer) return fail(404, '用户不存在', 'no_user');
  const peerId = realIdOf(peer, term);

  if (peerId === meId) return fail(400, '不能关注自己', 'self_follow');

  const [mine, theirs] = await Promise.all([
    readIds(kv, FOLLOWING_PREFIX, meId),
    readIds(kv, FOLLOWERS_PREFIX, peerId)
  ]);

  if (on) {
    if (mine.indexOf(peerId) < 0) {
      if (mine.length >= FOLLOWING_MAX) return fail(413, '关注数量已达上限', 'following_full');
      mine.unshift(peerId);
      theirs.unshift(meId);
      await Promise.all([
        writeIds(kv, FOLLOWING_PREFIX, meId, mine, FOLLOWING_MAX),
        writeIds(kv, FOLLOWERS_PREFIX, peerId, theirs, FOLLOWERS_MAX)
      ]);
    }
  } else {
    const mIdx = mine.indexOf(peerId);
    if (mIdx >= 0) {
      mine.splice(mIdx, 1);
      const tIdx = theirs.indexOf(meId);
      if (tIdx >= 0) theirs.splice(tIdx, 1);
      await Promise.all([
        writeIds(kv, FOLLOWING_PREFIX, meId, mine, FOLLOWING_MAX),
        writeIds(kv, FOLLOWERS_PREFIX, peerId, theirs, FOLLOWERS_MAX)
      ]);
    }
  }

  return json({
    ok: true,
    following: on,
    followingCount: mine.length,
    followersCount: theirs.length
  });
}

/* ================= action: following / followers ================= */
async function handleList(env, body, mode) {
  const kv = env.GUESTBOOK;
  const term = trim(body.id) || trim(body.target);
  if (!term) return fail(400, '缺少用户编号', 'id_required');
  const found = await readAccount(kv, term);
  if (!found) return fail(404, '用户不存在', 'no_user');
  const targetId = realIdOf(found, term);

  const meId = await meIdOf(kv, body);
  const prefix = mode === 'followers' ? FOLLOWERS_PREFIX : FOLLOWING_PREFIX;
  const [ids, myFollowing] = await Promise.all([
    readIds(kv, prefix, targetId),
    meId ? readIds(kv, FOLLOWING_PREFIX, meId) : Promise.resolve([])
  ]);

  const pageSize = Math.min(Math.max(parseInt(body.pageSize, 10) || LIST_PAGE_SIZE, 1), LIST_PAGE_SIZE_MAX);
  const total = ids.length;
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);
  const page = Math.min(Math.max(parseInt(body.page, 10) || 1, 1), totalPages);
  const start = (page - 1) * pageSize;
  const slice = ids.slice(start, start + pageSize);

  const rows = await Promise.all(slice.map(function (id) { return memberRow(kv, id, myFollowing); }));

  return json({
    ok: true,
    mode: mode === 'followers' ? 'followers' : 'following',
    total: total,
    page: page,
    totalPages: totalPages,
    users: rows.filter(function (r) { return !!r; })
  });
}

/* ================= action: bio（仅本人可改）================= */
async function handleBio(env, body) {
  const kv = env.GUESTBOOK;
  const meRaw = trim(body.uid);
  if (!meRaw) return fail(401, '请先登录后再编辑资料', 'login_required');
  const me = await readAccount(kv, meRaw);
  if (!me) return fail(401, '登录状态已失效，请重新登录', 'login_required');
  const meId = realIdOf(me, meRaw);

  // 允许显式传 id，但必须等于自己，否则视作越权修改他人资料
  const term = trim(body.id) || meId;
  const target = await readAccount(kv, term);
  const targetId = target ? realIdOf(target, term) : term;
  if (targetId !== meId) return fail(403, '只能编辑自己的简介', 'not_self');

  const bioRaw = typeof body.bio === 'string' ? body.bio : '';
  const bio = bioRaw.trim();
  if (charLen(bio) > BIO_MAX) return fail(400, '简介最多 ' + BIO_MAX + ' 个字符', 'bio_too_long');

  me.acc.bio = bio;
  me.acc.bioUpdatedAt = Date.now();
  await kv.put(me.key, JSON.stringify(me.acc));

  return json({ ok: true, id: meId, bio: bio, max: BIO_MAX });
}

/* ================= 入口 ================= */
export async function onRequest(context) {
  const { env, request } = context;

  if (!env || !env.GUESTBOOK) {
    return fail(500, '服务未正确配置 KV 绑定', 'no_kv');
  }

  const url = new URL(request.url);
  const method = request.method;

  // GET 只开放只读的资料与列表，方便 <a href> 直接跳转与无 JS 场景兜底
  if (method === 'GET') {
    const action = trim(url.searchParams.get('action')) || 'view';
    const body = {
      action: action,
      id: trim(url.searchParams.get('id')),
      uid: trim(url.searchParams.get('uid')),
      kind: trim(url.searchParams.get('kind')),
      page: url.searchParams.get('page') || '',
      pageSize: url.searchParams.get('pageSize') || ''
    };
    try {
      if (action === 'view') return await handleView(env, body);
      if (action === 'works') return await handleWorks(env, body);
      if (action === 'following') return await handleList(env, body, 'following');
      if (action === 'followers') return await handleList(env, body, 'followers');
    } catch (err) {
      return fail(500, '服务异常，请稍后重试', 'server');
    }
    return fail(400, 'GET 不支持该操作', 'method_bad');
  }

  if (method !== 'POST') return fail(405, '不支持的请求方法', 'method');

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return fail(400, '请求体不是合法的 JSON', 'bad_json');
  }
  if (!body || typeof body !== 'object') body = {};

  const action = trim(body.action) || 'view';

  try {
    if (action === 'view') return await handleView(env, body);
    if (action === 'works') return await handleWorks(env, body);
    if (action === 'follow') return await handleFollow(env, body, true);
    if (action === 'unfollow') return await handleFollow(env, body, false);
    if (action === 'following') return await handleList(env, body, 'following');
    if (action === 'followers') return await handleList(env, body, 'followers');
    if (action === 'bio') return await handleBio(env, body);
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }

  return fail(400, '未知操作', 'unknown_action');
}
