// Cloudflare Pages Function: /api/alerts
// 站内通知（@ 提及）读取与已读标记。写入在主流程内完成（articles.js 投稿 / 审核通过时），
// 本接口只负责读、标记已读、清空，保证通知失败不影响发布。
//
// POST /api/alerts  body.action 取值：
//   list   { id }                       → { ok, items, unread, total }   最新在前
//   read   { id, nid? , all? }          → { ok, unread }                 nid 为单条，all=true 全部
//   clear  { id }                       → { ok }                          清空全部通知
//
// 身份：与 dm.js / friends.js 一致，用账号 id 作为凭据（id 由服务端随机生成，不可枚举），
// 并要求 account:{id} 存在，避免对任意键写入。
//
// KV 键（绑定名 GUESTBOOK）：
//   notif:{uid} -> [ { id, type, at, fromId, fromName, articleId, title, kind, text, read } ]
//   与 articles.js 共用，写入侧负责去重与 TTL。

const KV_ACCOUNT = 'account:';
const PREFIX_NOTIF = 'notif:';
const ID_RE = /^[A-Za-z0-9@]{4,24}$/;
const READ_MAX = 200;
const NOTIF_TTL = 60 * 24 * 3600;   // 与 articles.js 写入侧一致：60 天

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function fail(status, error, code) {
  return json({ ok: false, error: error, code: code }, status);
}

function trim(v) {
  return String(v === undefined || v === null ? '' : v).replace(/^\s+|\s+$/g, '');
}

async function readAll(env, uid) {
  const raw = await env.GUESTBOOK.get(PREFIX_NOTIF + uid, 'json');
  const list = Array.isArray(raw) ? raw : [];
  // 防御脏数据：非对象条目直接丢弃，保证前端渲染不会报错
  return list.filter(function (it) { return it && typeof it === 'object' && it.id; });
}

function unreadOf(list) {
  let n = 0;
  for (let i = 0; i < list.length; i++) if (!list[i].read) n++;
  return n;
}

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return fail(400, '请求格式错误', 'bad_json');
  }
  if (!body || typeof body !== 'object') return fail(400, '请求格式错误', 'bad_json');

  const uid = trim(body.id);
  if (!uid || !ID_RE.test(uid)) return fail(400, '缺少用户标识', 'id_required');

  const action = trim(body.action) || 'list';

  try {
    const acc = await env.GUESTBOOK.get(KV_ACCOUNT + uid, 'json');
    if (!acc || typeof acc !== 'object') return fail(401, '账号不存在或已登录失效', 'no_account');

    if (action === 'list') {
      const list = await readAll(env, uid);
      return json({ ok: true, items: list.slice(0, READ_MAX), unread: unreadOf(list), total: list.length });
    }

    if (action === 'read') {
      const list = await readAll(env, uid);
      if (body.all === true) {
        for (let i = 0; i < list.length; i++) list[i].read = true;
      } else {
        const nid = trim(body.nid);
        if (!nid) return fail(400, '缺少通知 ID', 'nid_required');
        for (let i = 0; i < list.length; i++) {
          if (list[i].id === nid) list[i].read = true;
        }
      }
      // 已读状态回写时沿用写入侧的过期策略，避免键因回写而永不过期
      await env.GUESTBOOK.put(PREFIX_NOTIF + uid, JSON.stringify(list), { expirationTtl: NOTIF_TTL });
      return json({ ok: true, unread: unreadOf(list) });
    }

    if (action === 'clear') {
      await env.GUESTBOOK.delete(PREFIX_NOTIF + uid);
      return json({ ok: true, unread: 0 });
    }

    return fail(400, '未知操作', 'action_bad');
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }
}

// 只读查询也走 POST，GET 明确拒绝，避免被当作可缓存资源
export async function onRequestGet() {
  return fail(405, '请使用 POST', 'method');
}
