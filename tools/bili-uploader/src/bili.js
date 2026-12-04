'use strict';

// Playwright 驱动层：用本机真实 Chromium 内核浏览器 + 独立 user-data-dir。
// 硬约束：B站 登录态（Cookie）只存在于本机 profile 目录，本文件不读取、不打印、不上传任何 Cookie。

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { SEL, partText } = require('./selectors');

function uploadError(step, message, code) {
  const e = new Error(message);
  e.code = code || 'upload_failed';
  e.step = step;
  return e;
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

async function launch(cfg, log) {
  if (!cfg.browserPath || !fs.existsSync(cfg.browserPath)) {
    throw uploadError('launch', '未找到可用 Chromium 内核浏览器：装 Chrome 或 Edge 任一即可（用 Edge 也能跑，不是必须装 Chrome），也可用 BROWSER_PATH 指定', 'browser_missing');
  }
  log.info('启动浏览器：' + cfg.browserPath + '（Chromium 内核；Chrome/Edge 均可，用 Edge 也能跑）');
  log.info('登录态目录：' + cfg.profileDir);
  const context = await chromium.launchPersistentContext(cfg.profileDir, {
    executablePath: cfg.browserPath,
    headless: cfg.headless,
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    locale: 'zh-CN',
    args: [
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
      '--lang=zh-CN'
    ]
  });
  context.setDefaultTimeout(30000);
  context.setDefaultNavigationTimeout(60000);
  const pages = context.pages();
  const page = pages.length ? pages[0] : await context.newPage();

  // 记录 B站 侧可能回传的稿件信息（含 BV 号），用于投稿后回填站点
  const captured = [];
  context.on('response', async function (res) {
    const u = res.url();
    if (u.indexOf('web-interface/view') < 0 && u.indexOf('/x/vu/web/add') < 0 && u.indexOf('archive/add') < 0) return;
    try {
      const j = await res.json();
      if (j && j.data) captured.push(j.data);
    } catch (e) { /* 非 JSON，忽略 */ }
  });

  return { context, page, captured };
}

async function shot(page, cfg, tag) {
  try {
    const name = String(tag).replace(/[^\w.-]+/g, '_') + '-' + Date.now() + '.png';
    const file = path.join(cfg.shotDir, name);
    await page.screenshot({ path: file, fullPage: false });
    return file;
  } catch (e) {
    return '';
  }
}

async function countOf(page, selector) {
  try {
    return await page.locator(selector).count();
  } catch (e) {
    return 0;
  }
}

// 依次尝试候选选择器，返回第一个存在的定位器
async function firstAt(page, selectors, timeoutMs) {
  for (let i = 0; i < selectors.length; i++) {
    const s = selectors[i];
    try {
      if ((await countOf(page, s)) === 0) continue;
      const loc = page.locator(s).first();
      await loc.waitFor({ state: 'attached', timeout: timeoutMs || 5000 });
      return { loc: loc, selector: s };
    } catch (e) { /* 试下一个 */ }
  }
  return null;
}

async function hasAny(page, selectors) {
  const hit = await firstAt(page, selectors, 1500);
  return !!hit;
}

// 判断登录态：能打开创作中心且不出现登录入口
async function ensureLogin(page, cfg, log) {
  log.step('检查 B站 登录态');
  // 自测模式：登录态检查也指向本地 mock，避免访问公网
  const homeUrl = cfg.biliMockUploadUrl
    ? (new URL(cfg.biliMockUploadUrl).origin + '/bili/home')
    : 'https://member.bilibili.com/platform/home';
  await page.goto(homeUrl, { waitUntil: 'domcontentloaded' }).catch(function () { /* 忽略 */ });
  await sleep(1500);
  const url = page.url();
  if (url.indexOf('passport.bilibili.com') >= 0) {
    throw uploadError('login', 'B站 未登录（被重定向到登录页），请先运行 npm run login 扫码一次', 'login_required');
  }
  if (await hasAny(page, SEL.loginGate)) {
    throw uploadError('login', 'B站 未登录（页面出现登录入口），请先运行 npm run login 扫码一次', 'login_required');
  }
  if (!(await hasAny(page, SEL.loggedIn))) {
    log.warn('未识别到账号信息区域，按已登录继续（若后续填表失败请重新扫码登录）');
  } else {
    log.info('B站 登录态有效（复用本机 profile）');
  }
}

async function openUpload(page, cfg, log) {
  const target = cfg.biliMockUploadUrl || cfg.biliUploadUrl;
  log.step('打开投稿页：' + target);
  await page.goto(target, { waitUntil: 'domcontentloaded' });
  await sleep(1200);
  const got = await firstAt(page, SEL.videoInput, 20000);
  if (!got) {
    throw uploadError('open', '投稿页未出现视频选择控件，可能未登录或页面结构变更', 'no_video_input');
  }
}

async function uploadVideo(page, cfg, log, files) {
  log.step('上传视频：' + files.videoName);
  const got = await firstAt(page, SEL.videoInput, 15000);
  if (!got) throw uploadError('video', '找不到视频文件输入框', 'no_video_input');
  await got.loc.setInputFiles(files.videoPath);

  const deadline = Date.now() + cfg.uploadTimeoutMs;
  let done = false;
  let lastLog = 0;
  while (Date.now() < deadline) {
    if (await hasAny(page, SEL.uploadDone)) { done = true; break; }
    const btn = await firstAt(page, SEL.submit, 1000);
    if (btn) {
      const disabled = await btn.loc.isDisabled().catch(function () { return true; });
      if (!disabled) { done = true; break; }
    }
    if (Date.now() - lastLog > 20000) {
      lastLog = Date.now();
      const txt = await page.evaluate(function () {
        const el = document.querySelector('.upload-status, [class*="progress"]');
        return el ? String(el.innerText || '').replace(/\s+/g, ' ').slice(0, 60) : '';
      }).catch(function () { return ''; });
      log.info('上传中… ' + (txt || '(无进度文本)'));
    }
    await sleep(2000);
  }
  if (!done) throw uploadError('video', '视频上传超时（' + Math.round(cfg.uploadTimeoutMs / 1000) + ' 秒）', 'upload_timeout');
  log.info('视频上传完成');
}

async function fillTitle(page, log, title) {
  const got = await firstAt(page, SEL.title, 8000);
  if (!got) throw uploadError('title', '找不到标题输入框', 'no_title_input');
  await got.loc.click({ timeout: 5000 }).catch(function () { /* 忽略 */ });
  await got.loc.fill('');
  await got.loc.fill(title);
  const val = await got.loc.inputValue().catch(function () { return ''; });
  if (String(val).trim() !== String(title).trim()) {
    await got.loc.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type(title, { delay: 12 });
    const again = await got.loc.inputValue().catch(function () { return ''; });
    if (String(again).trim() !== String(title).trim()) {
      throw uploadError('title', '标题写入校验失败（当前值："' + again + '"）', 'title_mismatch');
    }
  }
  log.info('标题已填写：' + title);
}

async function fillDesc(page, log, desc) {
  if (!desc) { log.info('简介为空，跳过'); return; }
  const got = await firstAt(page, SEL.desc, 8000);
  if (!got) throw uploadError('desc', '找不到简介输入框', 'no_desc_input');
  const tagName = await got.loc.evaluate(function (el) { return el.tagName; }).catch(function () { return ''; });
  if (String(tagName).toLowerCase() === 'textarea') {
    await got.loc.click();
    await got.loc.fill(desc);
  } else {
    await got.loc.click({ timeout: 5000 }).catch(function () { /* 忽略 */ });
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Delete');
    await page.keyboard.type(desc, { delay: 8 });
  }
  const gotText = await got.loc.evaluate(function (el) {
    return el.tagName === 'TEXTAREA' ? el.value : (el.innerText || el.textContent || '');
  }).catch(function () { return ''; });
  if (String(gotText).indexOf(String(desc).slice(0, 8)) < 0) {
    throw uploadError('desc', '简介写入校验失败', 'desc_mismatch');
  }
  log.info('简介已填写（' + desc.length + ' 字）');
}

async function fillTags(page, log, tags) {
  if (!tags || !tags.length) { log.info('标签为空，跳过'); return; }
  const got = await firstAt(page, SEL.tagInput, 6000);
  if (!got) {
    log.warn('找不到标签输入框，跳过标签（B站 可能因缺标签拒绝投稿，请人工确认）');
    return;
  }
  let okCount = 0;
  for (let i = 0; i < tags.length; i++) {
    const tag = tags[i];
    try {
      await got.loc.click({ timeout: 4000 });
      await got.loc.fill('');
      await got.loc.type(tag, { delay: 20 });
      await sleep(400);
      await page.keyboard.press('Enter');
      await sleep(300);
      okCount++;
    } catch (e) {
      log.warn('标签写入失败：' + tag);
    }
  }
  const chips = await countOf(page, SEL.tagChip.join(', '));
  log.info('标签已提交 ' + okCount + ' 个，页面标签数 ' + chips);
}

async function selectPart(page, log, tid) {
  const names = partText(tid);
  const got = await firstAt(page, SEL.partSelect, 6000);
  if (!got) {
    log.warn('找不到分区选择器，跳过分区（tid ' + tid + '）');
    return false;
  }
  await got.loc.click({ timeout: 5000 }).catch(function () { /* 忽略 */ });
  await sleep(600);
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    let clicked = false;
    // 每一级都要先确保弹层展开（点选一级后弹层通常会收起）
    if (i > 0) {
      await got.loc.click({ timeout: 4000 }).catch(function () { /* 忽略 */ });
      await sleep(500);
    }
    for (let k = 0; k < SEL.partOption.length && !clicked; k++) {
      try {
        const opt = page.locator(SEL.partOption[k]).filter({ hasText: name }).first();
        if ((await opt.count()) > 0) {
          await opt.click({ timeout: 4000 });
          clicked = true;
        }
      } catch (e) {
        // 元素存在但不可见（弹层收起）时，重开弹层再点一次
        try {
          await got.loc.click({ timeout: 3000 });
          await sleep(400);
          const opt2 = page.locator(SEL.partOption[k]).filter({ hasText: name }).first();
          if ((await opt2.count()) > 0) { await opt2.click({ timeout: 4000 }); clicked = true; }
        } catch (e2) { /* 试下一个候选 */ }
      }
    }
    if (!clicked) {
      // 候选表未命中时，用任意含文本的列表项兜底
      try {
        const any = page.locator('li, span, div').filter({ hasText: name }).first();
        if ((await any.count()) > 0) { await any.click({ timeout: 3000 }); clicked = true; }
      } catch (e) { /* 忽略 */ }
    }
    log.info('分区选择「' + name + '」：' + (clicked ? '已点击' : '未命中'));
    await sleep(500);
  }
  await page.keyboard.press('Escape').catch(function () { /* 忽略 */ });
  return true;
}

async function setCover(page, cfg, log, coverPath) {
  if (coverPath && fs.existsSync(coverPath)) {
    log.step('上传自定义封面：' + path.basename(coverPath));
    const got = await firstAt(page, SEL.coverInput, 8000);
    if (got) {
      await got.loc.setInputFiles(coverPath);
      await sleep(1200);
      log.info('封面已设置（自定义文件）');
      return 'file';
    }
    log.warn('未找到封面输入框，尝试「上传封面」流程');
    try {
      const chooser = page.waitForEvent('filechooser', { timeout: 8000 });
      await page.locator('text=上传封面').first().click({ timeout: 5000 });
      const fc = await chooser;
      await fc.setFiles(coverPath);
      await sleep(1200);
      log.info('封面已设置（文件选择器）');
      return 'file';
    } catch (e) {
      log.warn('自定义封面上传失败，回退自动截取');
    }
  }
  const auto = await firstAt(page, SEL.coverAuto, 4000);
  if (auto) {
    await auto.loc.click({ timeout: 5000 }).catch(function () { /* 忽略 */ });
    await sleep(800);
    log.info('封面已设置（自动截取）');
    return 'auto';
  }
  log.warn('未能设置封面，投稿页可能使用默认帧');
  return '';
}

async function setCopyright(page, log, copyright) {
  const want = Number(copyright) === 2 ? SEL.copyrightReprint : SEL.copyrightSelf;
  const got = await firstAt(page, want, 5000);
  if (!got) {
    log.warn('未找到原创/转载声明控件（copyright=' + copyright + '）');
    return false;
  }
  await got.loc.click({ timeout: 5000 }).catch(function () { /* 忽略 */ });
  log.info('类型声明：' + (Number(copyright) === 2 ? '转载' : '自制（原创）'));
  return true;
}

function pad2(n) { return n < 10 ? '0' + n : String(n); }

async function setSchedule(page, log, scheduleAt) {
  if (!scheduleAt) { log.info('未设置定时发布（立即投稿）'); return false; }
  const sw = await firstAt(page, SEL.timingSwitch, 4000);
  if (!sw) {
    log.warn('未找到定时发布开关，改为立即投稿');
    return false;
  }
  await sw.loc.click({ timeout: 5000 }).catch(function () { /* 忽略 */ });
  await sleep(600);
  const dt = new Date(Number(scheduleAt));
  const text = dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) +
    ' ' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes());
  const input = await firstAt(page, SEL.timingInput, 5000);
  if (!input) {
    log.warn('定时发布时间输入框未找到，请在投稿页人工确认定时时间');
    return false;
  }
  try {
    await input.loc.fill(text);
  } catch (e) {
    await input.loc.click({ timeout: 4000 }).catch(function () { /* 忽略 */ });
    await page.keyboard.type(text, { delay: 20 });
  }
  await page.keyboard.press('Enter').catch(function () { /* 忽略 */ });
  log.info('定时发布：' + text);
  return true;
}

function padDate(dt) {
  return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) + ' ' +
    pad2(dt.getHours()) + ':' + pad2(dt.getMinutes());
}

async function submit(page, cfg, log) {
  log.step('点击「立即投稿」');
  const got = await firstAt(page, SEL.submit, 8000);
  if (!got) throw uploadError('submit', '找不到提交按钮', 'no_submit_button');
  await got.loc.click({ timeout: 8000 });

  // 逐个候选文本探测成功反馈（text= 选择器不能拼成逗号列表），同时看 URL 是否跳到稿件编辑页
  const deadline = Date.now() + 40000;
  let ok = false;
  while (Date.now() < deadline && !ok) {
    if (/\/platform\/upload\/(text|video)\/edit|\/platform\/archive|\/platform\/upload\/text/.test(page.url())) { ok = true; break; }
    for (let i = 0; i < SEL.submitOk.length && !ok; i++) {
      if ((await countOf(page, SEL.submitOk[i])) > 0) ok = true;
    }
    if (!ok) await sleep(800);
  }
  await sleep(1500);
  log.info('提交结果：' + (ok ? '页面出现成功反馈' : '未捕获成功反馈（继续尝试解析稿件信息）'));
  return ok;
}

// 从页面/网络里解析 BV 号与稿件元数据
async function readMeta(page, captured, task, log) {
  let bvid = '';
  let aid = 0;

  try {
    const u = new URL(page.url());
    bvid = u.searchParams.get('bvid') || '';
    aid = Number(u.searchParams.get('aid')) || 0;
  } catch (e) { /* 忽略 */ }

  if (!bvid && captured && captured.length) {
    for (let i = captured.length - 1; i >= 0; i--) {
      const d = captured[i];
      if (d && d.bvid) { bvid = d.bvid; if (!aid && d.aid) aid = Number(d.aid); break; }
    }
  }

  if (!bvid) {
    const text = await page.evaluate(function () { return document.body ? document.body.innerText : ''; }).catch(function () { return ''; });
    const m = String(text).match(/BV[0-9A-Za-z]{10}/);
    if (m) bvid = m[0];
  }

  if (!bvid) {
    log.warn('未能从投稿页解析出 BV 号，将由站点按「待人工确认」处理');
    return { bvid: '', aid: aid, cid: 0, title: task.title, cover: '', duration: 0, pages: [] };
  }

  const view = await page.evaluate(async function (arg) {
    if (window.__BILI_VIEW__ && window.__BILI_VIEW__.bvid === arg.bvid) return window.__BILI_VIEW__;
    try {
      const q = arg.bvid ? ('bvid=' + arg.bvid) : ('aid=' + arg.aid);
      const r = await fetch('https://api.bilibili.com/x/web-interface/view?' + q, { credentials: 'include' });
      const j = await r.json();
      return j && j.data ? j.data : null;
    } catch (e) { return null; }
  }, { bvid: bvid, aid: aid }).catch(function () { return null; });

  const meta = {
    bvid: bvid,
    aid: (view && view.aid) || aid || 0,
    cid: (view && view.cid) || 0,
    title: (view && view.title) || task.title,
    cover: (view && view.pic) || '',
    duration: (view && view.duration) || 0,
    pages: []
  };
  if (view && Array.isArray(view.pages)) {
    meta.pages = view.pages.slice(0, 200).map(function (p) {
      return { cid: p.cid, page: p.page, part: p.part, duration: p.duration };
    });
  }
  log.info('稿件信息：' + meta.bvid + ' aid=' + meta.aid + ' cid=' + meta.cid + ' 时长=' + meta.duration + 's');
  return meta;
}

module.exports = {
  launch,
  shot,
  ensureLogin,
  openUpload,
  uploadVideo,
  fillTitle,
  fillDesc,
  fillTags,
  selectPart,
  setCover,
  setCopyright,
  setSchedule,
  submit,
  readMeta,
  hasAny,
  firstAt,
  sleep,
  uploadError,
  padDate
};
