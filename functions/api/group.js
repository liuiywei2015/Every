// Cloudflare Pages Function: /api/group
// 好友群聊：建群（只能从好友列表拉人）、列群、群消息收发、成员、邀请、退群
//
// 动作（全部 POST，除注明外）：
//   { action: 'create', id, name, members: [friendId, ...] }        → { ok, group }
//   { action: 'list', id }                                          → { ok, groups: [...] }
//   { action: 'messages', id, gid, since? }                         → { ok, group, messages }
//   { action: 'send', id, gid, text }                               → { ok, msg }
//   { action: 'members', id, gid }                                  → { ok, members }
//   { action: 'invite', id, gid, members: [friendId, ...] }         → { ok, group }
//   { action: 'leave', id, gid }                                    → { ok }
//   { action: 'read', id, gid }                                     → { ok, ts }
//
// 键空间（KV 绑定 GUESTBOOK，沿用 friend: 前缀，与 dm / list / room / account 互不冲突）：
//   friend:group:{gid}            -> { id, name, ownerId, members: [{ id, name }], createdAt }
//   friend:group:index:{uid}      -> { gids: [...] }            成员所在群，最多 GROUP_MAX_KEEP 个
//   friend:group:msg:{gid}        -> 消息数组，正序，只保留最近 MSG_KEEP 条
//   friend:group:read:{gid}:{uid} -> { ts } 已读基准（ISO 时间）
//
// 约束：只有好友之间才能拉进同一个群；群成员上限 50；单个群消息保留最近 200 条。

const KV_ACCOUNT = 'account:';
const FRIEND_LIST = 'friend:list:';
const GROUP_PREFIX = 'friend:group:';
const GROUP_INDEX = 'friend:group:index:';
const GROUP_MSG = 'friend:group:msg:';
const GROUP_READ = 'friend:group:read:';

const ID_RE = /^[A-Za-z0-9@]{6,8}$/;
const TEXT_MAX = 1000;
const NAME_MAX = 20;
const MSG_KEEP = 200;
const MEMBER_MAX = 50;
const GROUP_MAX_KEEP = 60;                             // 单人在群索引里最多保留 60 个群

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

function randomHex(size) {
  const buf = new Uint8Array(size);
  crypto.getRandomValues(buf);
  let s = '';
  for (let i = 0; i < size; i++) s += (buf[i] < 16 ? '0' : '') + buf[i].toString(16);
  return s;
}

async function readAccount(kv, id) {
  if (!id) return null;
  let raw = await kv.get(KV_ACCOUNT + id, 'json');
  if (!raw && id.length === 6 && /^[a-z0-9]+$/.test(id)) {
    raw = await kv.get(KV_ACCOUNT + id.toUpperCase(), 'json');
  }
  if (!raw || typeof raw !== 'object') return null;
  return raw;
}

function nameOf(acc, id) {
  const n = acc && (acc.nick || acc.name || acc.nickname);
  return trim(n).slice(0, NAME_MAX) || trim(id);
}

async function friendIds(kv, id) {
  const raw = await kv.get(FRIEND_LIST + id, 'json');
  return raw && Array.isArray(raw.ids) ? raw.ids.map((v) => trim(v)).filter(Boolean) : [];
}

async function readGroup(kv, gid) {
  if (!gid) return null;
  const raw = await kv.get(GROUP_PREFIX + gid, 'json');
  return raw && typeof raw === 'object' && Array.isArray(raw.members) ? raw : null;
}

function isMember(group, id) {
  return !!group && group.members.some((m) => trim(m && m.id) === id);
}

async function writeIndex(kv, uid, gids) {
  await kv.put(GROUP_INDEX + uid, JSON.stringify({ gids: gids.slice(-GROUP_MAX_KEEP) }));
}

async function addIndex(kv, uid, gid) {
  const raw = await kv.get(GROUP_INDEX + uid, 'json');
  const list = raw && Array.isArray(raw.gids) ? raw.gids.map((v) => trim(v)).filter(Boolean) : [];
  if (list.indexOf(gid) === -1) list.push(gid);
  await writeIndex(kv, uid, list);
}

async function delIndex(kv, uid, gid) {
  const raw = await kv.get(GROUP_INDEX + uid, 'json');
  const list = raw && Array.isArray(raw.gids) ? raw.gids.map((v) => trim(v)).filter(Boolean) : [];
  const next = list.filter((v) => v !== gid);
  if (next.length !== list.length) await writeIndex(kv, uid, next);
}

function publicGroup(group) {
  return {
    id: group.id,
    name: group.name,
    ownerId: group.ownerId,
    memberCount: group.members.length,
    members: group.members.slice(0, MEMBER_MAX),
    createdAt: group.createdAt
  };
}

/* ---------------- create：从好友列表建群 ---------------- */
async function handleCreate(env, me, body) {
  const kv = env.GUESTBOOK;
  const name = trim(body.name).slice(0, NAME_MAX);
  const rawMembers = Array.isArray(body.members) ? body.members : [];
  const wanted = [];
  for (let i = 0; i < rawMembers.length; i++) {
    const v = trim(rawMembers[i]);
    if (!v || v === me) continue;
    if (wanted.indexOf(v) === -1) wanted.push(v);
  }
  if (!wanted.length) return fail(400, '请至少选择一位好友', 'nomember');
  if (wanted.length + 1 > MEMBER_MAX) return fail(400, '群成员不能超过 50 人', 'toomany');

  // 只能从好友列表拉人
  const mine = await friendIds(kv, me);
  const notFriend = wanted.filter((v) => mine.indexOf(v) === -1);
  if (notFriend.length) return fail(403, '只能邀请好友加入群聊', 'notfriend');

  const myAcc = await readAccount(kv, me);
  const members = [{ id: me, name: nameOf(myAcc, me) }];
  for (let i = 0; i < wanted.length; i++) {
    const acc = await readAccount(kv, wanted[i]);
    if (!acc) return fail(404, '好友账号不存在', 'notfound');
    members.push({ id: acc.id || wanted[i], name: nameOf(acc, wanted[i]) });
  }

  const gid = 'g' + Date.now().toString(36) + randomHex(4);
  const group = {
    id: gid,
    name: name || ('群聊 ' + members.length + ' 人'),
    ownerId: me,
    members: members,
    createdAt: new Date().toISOString()
  };
  await kv.put(GROUP_PREFIX + gid, JSON.stringify(group));
  for (let i = 0; i < members.length; i++) await addIndex(kv, members[i].id, gid);

  return json({ ok: true, group: publicGroup(group) });
}

/* ---------------- list：我加入的群 ---------------- */
async function handleList(env, me) {
  const kv = env.GUESTBOOK;
  const raw = await kv.get(GROUP_INDEX + me, 'json');
  const gids = raw && Array.isArray(raw.gids) ? raw.gids.map((v) => trim(v)).filter(Boolean) : [];
  const groups = [];
  for (let i = 0; i < gids.length; i++) {
    const g = await readGroup(kv, gids[i]);
    if (!g || !isMember(g, me)) continue;
    const msgs = await kv.get(GROUP_MSG + gids[i], 'json');
    const last = Array.isArray(msgs) && msgs.length ? msgs[msgs.length - 1] : null;
    const readRaw = await kv.get(GROUP_READ + gids[i] + ':' + me, 'json');
    const readTs = readRaw && readRaw.ts ? String(readRaw.ts) : '';
    const unread = last && last.from !== me && String(last.time) > readTs ? 1 : 0;
    const item = publicGroup(g);
    item.last = last ? { from: last.from, name: last.name, text: last.text, time: last.time } : null;
    item.unread = unread;
    groups.push(item);
  }
  groups.sort((a, b) => {
    const ta = a.last ? String(a.last.time) : '';
    const tb = b.last ? String(b.last.time) : '';
    if (ta === tb) return String(b.createdAt).localeCompare(String(a.createdAt));
    return tb.localeCompare(ta);
  });
  return json({ ok: true, groups: groups.slice(0, GROUP_MAX_KEEP) });
}

/* ---------------- messages：拉取群消息 ---------------- */
async function handleMessages(env, me, body) {
  const kv = env.GUESTBOOK;
  const gid = trim(body.gid);
  const group = await readGroup(kv, gid);
  if (!group) return fail(404, '群不存在或已解散', 'notfound');
  if (!isMember(group, me)) return fail(403, '你不在这个群里', 'notmember');

  const raw = await kv.get(GROUP_MSG + gid, 'json');
  const all = Array.isArray(raw) ? raw : [];
  const since = trim(body.since);
  const messages = since ? all.filter((m) => m && String(m.time) > since) : all;
  return json({ ok: true, group: publicGroup(group), messages: messages, total: all.length });
}

/* ---------------- send：发群消息 ---------------- */
async function handleSend(env, me, body) {
  const kv = env.GUESTBOOK;
  const gid = trim(body.gid);
  const group = await readGroup(kv, gid);
  if (!group) return fail(404, '群不存在或已解散', 'notfound');
  if (!isMember(group, me)) return fail(403, '你不在这个群里', 'notmember');

  const text = trim(body.text).slice(0, TEXT_MAX);
  if (!text) return fail(400, '消息内容不能为空', 'empty');

  const myAcc = await readAccount(kv, me);
  const msg = {
    id: Date.now().toString(36) + '-' + randomHex(5),
    from: me,
    name: nameOf(myAcc, me),
    text: text,
    time: new Date().toISOString()
  };

  const key = GROUP_MSG + gid;
  const raw = await kv.get(key, 'json');
  const list = Array.isArray(raw) ? raw : [];
  list.push(msg);
  await kv.put(key, JSON.stringify(list.slice(-MSG_KEEP)));

  return json({ ok: true, msg: msg });
}

/* ---------------- members / invite / leave / read ---------------- */
async function handleMembers(env, me, body) {
  const kv = env.GUESTBOOK;
  const group = await readGroup(kv, trim(body.gid));
  if (!group) return fail(404, '群不存在或已解散', 'notfound');
  if (!isMember(group, me)) return fail(403, '你不在这个群里', 'notmember');
  return json({ ok: true, members: group.members, ownerId: group.ownerId });
}

async function handleInvite(env, me, body) {
  const kv = env.GUESTBOOK;
  const gid = trim(body.gid);
  const group = await readGroup(kv, gid);
  if (!group) return fail(404, '群不存在或已解散', 'notfound');
  if (!isMember(group, me)) return fail(403, '你不在这个群里', 'notmember');

  const rawMembers = Array.isArray(body.members) ? body.members : [];
  const mine = await friendIds(kv, me);
  const added = [];
  for (let i = 0; i < rawMembers.length; i++) {
    const v = trim(rawMembers[i]);
    if (!v || isMember(group, v)) continue;
    if (mine.indexOf(v) === -1) return fail(403, '只能邀请自己的好友进群', 'notfriend');
    if (group.members.length >= MEMBER_MAX) return fail(400, '群成员不能超过 50 人', 'toomany');
    const acc = await readAccount(kv, v);
    if (!acc) return fail(404, '好友账号不存在', 'notfound');
    const entry = { id: acc.id || v, name: nameOf(acc, v) };
    group.members.push(entry);
    added.push(entry);
  }
  if (!added.length) return json({ ok: true, group: publicGroup(group), added: [] });

  await kv.put(GROUP_PREFIX + gid, JSON.stringify(group));
  for (let i = 0; i < added.length; i++) await addIndex(kv, added[i].id, gid);
  return json({ ok: true, group: publicGroup(group), added: added });
}

async function handleLeave(env, me, body) {
  const kv = env.GUESTBOOK;
  const gid = trim(body.gid);
  const group = await readGroup(kv, gid);
  if (!group) return fail(404, '群不存在或已解散', 'notfound');
  if (!isMember(group, me)) return fail(403, '你不在这个群里', 'notmember');

  const rest = group.members.filter((m) => trim(m && m.id) !== me);
  await delIndex(kv, me, gid);

  if (!rest.length) {
    await kv.delete(GROUP_PREFIX + gid);
    await kv.delete(GROUP_MSG + gid);
    return json({ ok: true, dissolved: true });
  }

  group.members = rest;
  if (trim(group.ownerId) === me) group.ownerId = rest[0].id;
  await kv.put(GROUP_PREFIX + gid, JSON.stringify(group));
  return json({ ok: true, dissolved: false, group: publicGroup(group) });
}

async function handleRead(env, me, body) {
  const kv = env.GUESTBOOK;
  const gid = trim(body.gid);
  const group = await readGroup(kv, gid);
  if (!group) return fail(404, '群不存在或已解散', 'notfound');
  if (!isMember(group, me)) return fail(403, '你不在这个群里', 'notmember');
  const ts = new Date().toISOString();
  await kv.put(GROUP_READ + gid + ':' + me, JSON.stringify({ ts: ts }));
  return json({ ok: true, ts: ts });
}

export async function onRequest(context) {
  const { env, request } = context;
  if (request.method !== 'POST') return fail(405, '不支持的请求方法', 'method');

  let body = null;
  try {
    body = await request.json();
  } catch (err) {
    return fail(400, '请求体不是合法的 JSON', 'badjson');
  }
  if (!body || typeof body !== 'object') return fail(400, '请求体不是合法的 JSON', 'badjson');

  const kv = env.GUESTBOOK;
  const me = trim(body.id);
  if (!ID_RE.test(me)) return fail(401, '请先登录', 'nologin');
  const acc = await readAccount(kv, me);
  if (!acc) return fail(401, '请先登录', 'nologin');
  const myId = acc.id || me;

  const action = trim(body.action).toLowerCase();
  try {
    if (action === 'create') return await handleCreate(env, myId, body);
    if (action === 'list') return await handleList(env, myId);
    if (action === 'messages') return await handleMessages(env, myId, body);
    if (action === 'send') return await handleSend(env, myId, body);
    if (action === 'members') return await handleMembers(env, myId, body);
    if (action === 'invite') return await handleInvite(env, myId, body);
    if (action === 'leave') return await handleLeave(env, myId, body);
    if (action === 'read') return await handleRead(env, myId, body);
    return fail(400, '不支持的操作', 'action');
  } catch (err) {
    return fail(500, '服务异常，请稍后重试', 'server');
  }
}
