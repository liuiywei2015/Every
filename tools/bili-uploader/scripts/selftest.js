'use strict';

// 自测脚本：mock 队列 + mock 创作中心页，跑通「领取 → 表单填写 → 文件上传 → 封面设置 → (dry-run 停/正式提交) → 回写」
// 全流程并断言，截图落在 shots/selftest 下。
// 运行：node scripts/selftest.js

const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { createServer } = require('./mock-server');
const config = require('../src/config');

const ROOT = path.resolve(__dirname, '..');
const WORK = path.join(ROOT, 'shots', 'selftest');
const DROP = path.join(WORK, 'drop');
const NODE = process.execPath;

const results = [];
function check(name, ok, detail) {
  results.push({ name: name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ('  « ' + detail + '»') : ''));
}

function findBrowser() {
  const list = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (let i = 0; i < list.length; i++) if (fs.existsSync(list[i])) return list[i];
  return '';
}

function makeAssets() {
  fs.mkdirSync(DROP, { recursive: true });
  const video = path.join(DROP, 'selftest-video.mp4');
  const cover = path.join(DROP, 'selftest-cover.jpg');
  let madeBy = 'placeholder';
  try {
    execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=#224466:s=640x360:d=2', '-pix_fmt', 'yuv420p', video], { stdio: 'ignore' });
    execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=#cc8844:s=640x360:d=1', '-frames:v', '1', cover], { stdio: 'ignore' });
    madeBy = 'ffmpeg';
  } catch (e) {
    fs.writeFileSync(video, 'mock video placeholder');
    fs.writeFileSync(cover, 'mock cover placeholder');
  }
  return { video: video, cover: cover, madeBy: madeBy };
}

async function api(base, action, body, withToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (withToken) headers['x-biliup-token'] = api.token;
  const r = await fetch(base + '/api/upload-queue', { method: 'POST', headers: headers, body: JSON.stringify(Object.assign({ action: action }, body || {})) });
  const j = await r.json();
  j.__status = r.status;
  return j;
}

function runRunner(env, args) {
  return new Promise(function (resolve) {
    const child = spawn(NODE, [path.join(ROOT, 'src', 'runner.js')].concat(args || []), {
      cwd: ROOT,
      env: Object.assign({}, process.env, env),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    child.stdout.on('data', function (d) { out += String(d); });
    child.stderr.on('data', function (d) { out += String(d); });
    const timer = setTimeout(function () { try { child.kill(); } catch (e) { /* 忽略 */ } }, 240000);
    child.on('exit', function (code) {
      clearTimeout(timer);
      resolve({ code: code, output: out });
    });
  });
}

function readState(env) {
  try {
    return JSON.parse(fs.readFileSync(env.STATE_FILE, 'utf8'));
  } catch (e) {
    return { done: {} };
  }
}

function countShots() {
  try {
    return fs.readdirSync(path.join(WORK, 'shots')).filter(function (f) { return /\.png$/i.test(f); });
  } catch (e) {
    return [];
  }
}

async function main() {
  // 每次自测使用干净的私有目录
  ['drop', 'profile', 'logs', 'shots'].forEach(function (d) {
    const p = path.join(WORK, d);
    try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }
  });
  try { fs.rmSync(path.join(WORK, 'state.json'), { force: true }); } catch (e) { /* 忽略 */ }
  fs.mkdirSync(WORK, { recursive: true });

  const assets = makeAssets();
  console.log('[selftest] 测试素材：' + assets.madeBy + '（' + assets.video + '）');

  const browser = findBrowser();
  check('找到本机 Chromium 内核浏览器', !!browser, browser || '未找到 Chrome/Edge');

  // 配置解析回归：.env 里未加引号的行内 ` #` 必须剥除（否则令牌会变成注释文本导致 401），
  // 引号包裹的值保留原文；浏览器探测在 Chrome 缺失时自动落 Edge。
  const envProbe = path.join(WORK, 'env-probe.env');
  fs.writeFileSync(envProbe, [
    'UPLOAD_TOKEN=  # 站点上传文件生成',
    'OWNER_UID=B2   # 尾部注释',
    'QUOTED="ab#cd"  # 引号内 # 保留'
  ].join('\n'), 'utf8');
  const parsed = config.parseEnvFile(envProbe);
  try { fs.unlinkSync(envProbe); } catch (e) { /* 忽略 */ }
  check('行内注释不污染令牌值（剥除后为空）', parsed.UPLOAD_TOKEN === '', JSON.stringify(parsed.UPLOAD_TOKEN));
  check('未加引号值剥除行内注释', parsed.OWNER_UID === 'B2', JSON.stringify(parsed.OWNER_UID));
  check('引号包裹值保留 # 原文', parsed.QUOTED === 'ab#cd', JSON.stringify(parsed.QUOTED));
  const cfgProbe = config.load();
  check('配置模块探测到可用浏览器（Chrome 缺失自动落 Edge）', !!cfgProbe.browserPath && fs.existsSync(cfgProbe.browserPath), cfgProbe.browserPath || '未探测到');
  check('启动日志标注「用 Edge 也能跑」', config.describe(cfgProbe).indexOf('用 Edge 也能跑') >= 0, '');

  const api1 = createServer();
  await new Promise(function (r) { api1.server.listen(0, '127.0.0.1', r); });
  const port = api1.server.address().port;
  const base = 'http://127.0.0.1:' + port;
  api.token = api1.MOCK_TOKEN;
  console.log('[selftest] mock 服务：' + base);
  check('mock 队列与 mock 投稿页已启动', !!port, base);

  const env = {
    SITE_BASE: base,
    OWNER_UID: 'mock-uid',
    UPLOAD_TOKEN: api1.MOCK_TOKEN,
    DROP_DIR: DROP,
    PROFILE_DIR: path.join(WORK, 'profile'),
    BROWSER_PATH: browser,
    BILI_MOCK_UPLOAD_URL: base + '/bili/upload',
    POLL_MS: '1000',
    HEADLESS: 'true',
    MAX_ATTEMPTS: '3',
    LOG_DIR: path.join(WORK, 'logs'),
    SCREENSHOT_DIR: path.join(WORK, 'shots'),
    STATE_FILE: path.join(WORK, 'state.json')
  };

  try {
    const init = await api(base, 'init', { pwd: api1.MOCK_PWD, uid: 'mock-uid' });
    check('初始化白名单成功', init.success === true && init.__status === 200, 'HTTP ' + init.__status);

    const tA = await api(base, 'create', {
      authorId: 'mock-uid', title: '自测A-干跑任务', desc: '这是干跑任务的简介，用于验证简介写入。',
      tags: ['自测', '自动化'], tid: 188, copyright: 1, videoFile: 'selftest-video.mp4',
      coverFile: 'selftest-cover.jpg', scheduleAt: 0
    });
    check('创建任务A（干跑）成功', tA.success === true && !!tA.task && !!tA.task.id, tA.task ? tA.task.id : JSON.stringify(tA));

    const tB = await api(base, 'create', {
      authorId: 'mock-uid', title: '自测B-正式投稿任务', desc: '正式投稿任务的简介。',
      tags: ['投稿', '链路'], tid: 36, copyright: 1, videoFile: 'selftest-video.mp4',
      coverFile: 'selftest-cover.jpg', scheduleAt: 0
    });
    check('创建任务B（正式）成功', tB.success === true && !!tB.task, tB.task ? tB.task.id : '');

    const tC = await api(base, 'create', {
      authorId: 'mock-uid', title: '自测C-缺文件任务', desc: '故意缺少视频文件，验证失败回写。',
      tags: ['失败用例'], tid: 4, copyright: 1, videoFile: 'not-exists.mp4', coverFile: '', scheduleAt: 0
    });
    check('创建任务C（缺视频，验证失败回写）成功', tC.success === true && !!tC.task, tC.task ? tC.task.id : '');

    // 阶段一：dry-run，应停在提交前，不进 capture
    const dry = await runRunner(Object.assign({}, env, { DRY_RUN: 'true' }), ['--once', '--limit', '1']);
    check('dry-run 运行退出码为 0', dry.code === 0, 'exit=' + dry.code);
    const st1 = await (await fetch(base + '/mock/state')).json();
    const taskA = st1.tasks.filter(function (t) { return t.id === tA.task.id; })[0] || {};
    check('dry-run 后任务A状态为 ready（停在提交前）', taskA.status === 'ready', 'status=' + taskA.status);
    check('dry-run 后任务A进度 >= 90', Number(taskA.progress) >= 90, 'progress=' + taskA.progress);
    check('dry-run 未触发投稿提交（capture 数为 0）', st1.captures.length === 0, 'captures=' + st1.captures.length);
    const shots1 = countShots();
    check('dry-run 留有截图证据', shots1.some(function (f) { return f.indexOf('dryrun') >= 0; }), shots1.join(', '));
    check('dry-run 日志记录了表单就绪', /干跑模式|表单已就绪/.test(dry.output), '');

    // 阶段二：正式投稿，应提交并把 BV 号回写
    const real = await runRunner(Object.assign({}, env, { DRY_RUN: 'false' }), ['--once', '--limit', '1']);
    check('正式投稿运行退出码为 0', real.code === 0, 'exit=' + real.code);
    const st2 = await (await fetch(base + '/mock/state')).json();
    const taskB = st2.tasks.filter(function (t) { return t.id === tB.task.id; })[0] || {};
    check('正式投稿后任务B状态为 done', taskB.status === 'done', 'status=' + taskB.status + ' / ' + (taskB.failReason || taskB.message || ''));
    check('任务B回写了 BV 号', taskB.bvid === api1.MOCK_BVID, 'bvid=' + taskB.bvid);
    check('任务B回写了站内条目 id（站内可播）', !!taskB.articleId, 'articleId=' + taskB.articleId);
    check('任务B进度为 100', Number(taskB.progress) === 100, 'progress=' + taskB.progress);

    const cap = st2.captures[0] || {};
    check('投稿页收到标题', String(cap.title || '') === '自测B-正式投稿任务', 'title=' + cap.title);
    check('投稿页收到简介', String(cap.desc || '').indexOf('正式投稿任务的简介') >= 0, 'desc=' + String(cap.desc || '').slice(0, 30));
    check('投稿页收到两个标签', Array.isArray(cap.tags) && cap.tags.length === 2, JSON.stringify(cap.tags));
    check('投稿页按任务分区完成了两级点选', Number(cap.tid) > 0 && /知识/.test(String(cap.partText || '')) && /科技科普/.test(String(cap.partText || '')), 'tid=' + cap.tid + ' path=' + String(cap.partText || ''));
    check('投稿页收到视频文件名', String(cap.video || '') === 'selftest-video.mp4', 'video=' + cap.video);
    check('投稿页收到自定义封面文件名', String(cap.cover || '') === 'selftest-cover.jpg', 'cover=' + cap.cover);
    check('投稿页收到原创声明（自制）', Number(cap.copyright) === 1, 'copyright=' + cap.copyright);

    // 阶段三：缺视频任务应失败并回写原因与截图
    const failRun = await runRunner(Object.assign({}, env, { DRY_RUN: 'false' }), ['--once', '--limit', '1']);
    check('缺视频任务运行退出码为 0', failRun.code === 0, 'exit=' + failRun.code);
    const st3 = await (await fetch(base + '/mock/state')).json();
    const taskC = st3.tasks.filter(function (t) { return t.id === tC.task.id; })[0] || {};
    check('缺视频任务状态为 failed', taskC.status === 'failed', 'status=' + taskC.status);
    check('失败原因含视频缺失说明', /找不到视频文件|video_missing/.test(String(taskC.failReason || '')), String(taskC.failReason || '').slice(0, 60));
    check('失败时留有截图', /截图/.test(String(taskC.message || '')), String(taskC.message || '').slice(0, 80));

    // 阶段四：队列无任务时不应重复投稿
    const before = st3.captures.length;
    const idle = await runRunner(Object.assign({}, env, { DRY_RUN: 'false' }), ['--once']);
    check('队列为空时正常退出', idle.code === 0, 'exit=' + idle.code);
    const st4 = await (await fetch(base + '/mock/state')).json();
    check('单次运行不重复投稿（capture 数未增加）', st4.captures.length === before, before + ' -> ' + st4.captures.length);

    // 本地台账与日志
    const state = readState(env);
    check('本地台账记录了成功任务', !!state.done[tB.task.id] && state.done[tB.task.id].bvid === api1.MOCK_BVID, JSON.stringify(state.done).slice(0, 120));
    const logFiles = fs.existsSync(env.LOG_DIR) ? fs.readdirSync(env.LOG_DIR).filter(function (f) { return /\.log$/.test(f); }) : [];
    check('生成本机日志文件', logFiles.length > 0, logFiles.join(', '));
    let logText = '';
    logFiles.forEach(function (f) { logText += fs.readFileSync(path.join(env.LOG_DIR, f), 'utf8'); });
    check('日志不含令牌明文', logText.indexOf(api1.MOCK_TOKEN) < 0, '');
    check('日志不含 Cookie 明文', !/SESSDATA=[^\[;\s]/.test(logText), '');
    check('全过程共留有多张截图', countShots().length >= 3, countShots().length + ' 张');

    const pass = results.filter(function (r) { return r.ok; }).length;
    const fail = results.length - pass;
    console.log('\n[selftest] 结果：' + pass + ' PASS / ' + fail + ' FAIL');

    const report = {
      at: new Date().toISOString(),
      pass: pass,
      fail: fail,
      assets: assets,
      browser: browser,
      shots: countShots(),
      results: results,
      sampleTask: st2.tasks.filter(function (t) { return t.id === tB.task.id; })[0] || null,
      dryTask: st1.tasks.filter(function (t) { return t.id === tA.task.id; })[0] || null
    };
    const reportFile = path.join(WORK, 'selftest-report.json');
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2), 'utf8');
    console.log('[selftest] 报告：' + reportFile);
    process.exitCode = fail === 0 ? 0 : 1;
  } finally {
    api1.server.close();
  }
}

main().catch(function (e) {
  console.error('[selftest] 异常：' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
