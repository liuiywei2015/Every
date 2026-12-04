'use strict';

// 主执行器：轮询站点队列 → 领取任务 → 本机浏览器投稿 → 回写结果。
// 支持 --once（只跑一轮）、--dry（干跑到提交前）、--limit N（最多处理 N 个任务）。

const fs = require('fs');
const path = require('path');
const config = require('./config');
const { createLogger } = require('./logger');
const { createQueueClient } = require('./queue');
const { createState } = require('./state');
const bili = require('./bili');

function argFlag(name) {
  return process.argv.indexOf(name) >= 0;
}

function argValue(name, dft) {
  const i = process.argv.indexOf(name);
  if (i < 0 || i + 1 >= process.argv.length) return dft;
  const v = parseInt(process.argv[i + 1], 10);
  return isFinite(v) ? v : dft;
}

// 在 drop 目录（含最多 3 层子目录）按文件名查找
function findInDrop(dropDir, fileName) {
  if (!fileName) return '';
  const want = String(fileName).toLowerCase();

  function walk(dir, depth) {
    if (depth > 3) return '';
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return ''; }
    // 先比同层文件，再递归子目录
    for (let i = 0; i < entries.length; i++) {
      const en = entries[i];
      if (en.isFile() && en.name.toLowerCase() === want) return path.join(dir, en.name);
    }
    for (let i = 0; i < entries.length; i++) {
      const en = entries[i];
      if (!en.isDirectory()) continue;
      const got = walk(path.join(dir, en.name), depth + 1);
      if (got) return got;
    }
    return '';
  }

  return walk(dropDir, 1);
}

async function processTask(ctx, task) {
  const cfg = ctx.cfg;
  const log = ctx.log;
  const queue = ctx.queue;
  const id = task.id;
  const tag = 'task-' + id;

  if (ctx.state.isDone(id)) {
    log.warn('任务 ' + id + ' 本地台账已记录投稿成功（BV ' + ctx.state.bvidOf(id) + '），跳过');
    return { skipped: true };
  }
  if (ctx.running.has(id)) {
    log.warn('任务 ' + id + ' 正在处理中，跳过重复领取');
    return { skipped: true };
  }
  ctx.running.add(id);

  let shotPath = '';
  try {
    log.step('=== 开始处理任务 ' + id + '：《' + task.title + '》（第 ' + task.attempts + ' 次尝试）');

    const videoPath = findInDrop(cfg.dropDir, task.videoFile);
    if (!videoPath) {
      throw bili.uploadError('prepare', 'drop 目录内找不到视频文件「' + task.videoFile + '」，请先放入 ' + cfg.dropDir, 'video_missing');
    }
    let coverPath = '';
    if (task.coverFile) {
      coverPath = findInDrop(cfg.dropDir, task.coverFile);
      if (!coverPath) log.warn('找不到封面文件「' + task.coverFile + '」，将使用自动截取封面');
    }
    log.info('视频：' + videoPath + (coverPath ? ('\n封面：' + coverPath) : ''));

    await queue.progress(id, 'uploading', 10, '本机已开始填写投稿表单').catch(function (e) {
      log.warn('进度回写失败（忽略）：' + e.message);
    });

    const session = ctx.session;
    const page = session.page;

    await bili.ensureLogin(page, cfg, log);
    await bili.openUpload(page, cfg, log);
    shotPath = await bili.shot(page, cfg, tag + '-01-open');
    log.info('已截图：' + shotPath);

    await bili.uploadVideo(page, cfg, log, { videoPath: videoPath, videoName: path.basename(videoPath) });
    await queue.progress(id, 'uploading', 45, '视频已上传，正在填写标题与简介').catch(function () { /* 忽略 */ });

    await bili.fillTitle(page, log, task.title);
    await bili.fillDesc(page, log, task.desc);
    await bili.fillTags(page, log, task.tags);
    await bili.selectPart(page, log, task.tid);
    await bili.setCopyright(page, log, task.copyright);
    await bili.setSchedule(page, log, task.scheduleAt);

    const coverMode = await bili.setCover(page, cfg, log, coverPath);
    shotPath = await bili.shot(page, cfg, tag + '-02-form');
    log.info('表单已就绪，截图：' + shotPath);

    await queue.progress(id, 'uploading', 88, '表单已填写完成（封面：' + (coverMode || '默认') + '）').catch(function () { /* 忽略 */ });

    if (cfg.dryRun) {
      const shot2 = await bili.shot(page, cfg, tag + '-03-dryrun-before-submit');
      log.info('干跑模式：已停在提交前，未点击「立即投稿」。截图：' + shot2);
      await queue.ready(id, '表单与文件已就绪，等待提交（dry-run 未提交）');
      log.info('已回写状态 ready（干跑）');
      return { dryRun: true, shot: shot2 };
    }

    await bili.submit(page, cfg, log);
    const meta = await bili.readMeta(page, session.captured, task, log);
    const shotAfter = await bili.shot(page, cfg, tag + '-04-submitted');

    if (!meta.bvid) {
      await queue.fail(id, '投稿已点击提交但未解析到 BV 号，请到 B站 创作中心「稿件管理」人工确认', path.basename(shotAfter));
      log.error('未解析到 BV 号，已回写失败状态');
      return { failed: true, reason: 'no_bvid' };
    }

    const done = await queue.complete(id, meta);
    ctx.state.markDone(id, meta.bvid);
    log.info('投稿成功：' + meta.bvid + '，站内条目：' + (done.articleId || '(未返回)'));
    return { bvid: meta.bvid, articleId: done.articleId };
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    log.error('任务 ' + id + ' 失败：' + msg);
    try {
      const page = ctx.session && ctx.session.page;
      if (page) shotPath = await bili.shot(page, cfg, tag + '-99-error');
    } catch (e2) { /* 忽略 */ }
    const reason = (e && e.step ? '[' + e.step + '] ' : '') + msg;
    await queue.fail(id, reason, shotPath ? path.basename(shotPath) : '').catch(function (e3) {
      log.error('失败状态回写失败：' + e3.message);
    });
    return { failed: true, reason: reason, shot: shotPath };
  } finally {
    ctx.running.delete(id);
  }
}

async function main() {
  const cfg = config.load();
  if (argFlag('--dry')) cfg.dryRun = true;
  const once = argFlag('--once');
  const limit = argValue('--limit', 0);

  const log = createLogger(cfg.logDir);
  log.info('Cealin → B站 投稿执行器启动');
  log.info('配置：\n  ' + config.describe(cfg));

  try {
    config.requireReady(cfg, true);
  } catch (e) {
    log.error(e.message);
    process.exitCode = 2;
    log.close();
    return;
  }

  const queue = createQueueClient(cfg, log);
  const state = createState(cfg);
  let session = null;
  let stopping = false;

  try {
    session = await bili.launch(cfg, log);
  } catch (e) {
    log.error('浏览器启动失败：' + e.message);
    process.exitCode = 3;
    log.close();
    return;
  }

  const ctx = { cfg, log, queue, state, session, running: new Set() };

  process.on('SIGINT', function () {
    stopping = true;
    log.warn('收到中断信号，本轮结束后退出');
  });

  try {
    await bili.ensureLogin(session.page, cfg, log);
  } catch (e) {
    log.error(e.message);
    if (session) await session.context.close().catch(function () { /* 忽略 */ });
    process.exitCode = 4;
    log.close();
    return;
  }

  let handled = 0;
  let idleRounds = 0;

  while (!stopping) {
    let claimed = null;
    try {
      const res = await queue.claim();
      claimed = res.task || null;
      if (!claimed) {
        idleRounds++;
        log.info('队列暂无待处理任务（' + (res.reason || 'empty') + '），' + Math.round(cfg.pollMs / 1000) + ' 秒后再试');
      }
    } catch (e) {
      log.error('领取任务失败：' + e.message);
      if (e.code === 'token_bad' || e.code === 'token_required') {
        log.error('上传令牌无效，请到站点 upload.html 重新生成后写入 .env 的 UPLOAD_TOKEN');
        break;
      }
      if (e.code === 'not_initialized' || e.code === 'not_owner') {
        log.error('站点投稿队列未初始化或当前 uid 不在作者白名单，请先在站点 upload.html 完成初始化');
        break;
      }
      await bili.sleep(Math.min(cfg.pollMs, 30000));
      continue;
    }

    if (claimed) {
      idleRounds = 0;
      const result = await processTask(ctx, claimed);
      if (!result.skipped) handled++;
      if (limit && handled >= limit) {
        log.info('已达到本次上限 ' + limit + ' 个任务，退出');
        break;
      }
      continue;
    }

    if (once) {
      log.info('--once 模式且队列为空，退出');
      break;
    }
    await bili.sleep(cfg.pollMs);
  }

  log.info('本次运行结束，共处理 ' + handled + ' 个任务；本地台账 ' + state.size() + ' 条');
  if (session) await session.context.close().catch(function () { /* 忽略 */ });
  log.close();
}

main().catch(function (e) {
  console.error('[ERROR] 未捕获异常：' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
