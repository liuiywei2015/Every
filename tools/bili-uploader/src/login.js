'use strict';

// 首次登录助手：打开 B站 登录页，人工扫码一次，登录态写入本机 profile 目录长期复用。
// 本脚本不读取、不打印、不上传任何账号密码或 Cookie。

const config = require('./config');
const { createLogger } = require('./logger');
const bili = require('./bili');

async function main() {
  const cfg = config.load();
  cfg.headless = false; // 扫码必须有界面
  const log = createLogger(cfg.logDir);

  log.info('B站 登录助手启动');
  log.info('配置：\n  ' + config.describe(cfg));
  if (!cfg.browserPath) {
    log.error('未找到可用浏览器：装 Chrome 或 Edge 任一即可（用 Edge 也能跑，不是必须装 Chrome），也可用 BROWSER_PATH 指定');
    process.exitCode = 2;
    log.close();
    return;
  }

  const session = await bili.launch(cfg, log);
  const page = session.page;
  try {
    log.step('打开 B站 登录页，请用手机 B站 App 扫码');
    await page.goto('https://passport.bilibili.com/login', { waitUntil: 'domcontentloaded' }).catch(function () { /* 忽略 */ });
    log.info('等待登录完成（最长 5 分钟）…');

    const deadline = Date.now() + 5 * 60 * 1000;
    let ok = false;
    while (Date.now() < deadline) {
      await bili.sleep(2500);
      const url = page.url();
      const logged = url.indexOf('passport.bilibili.com') < 0 && !(await bili.hasAny(page, [
        'a[href*="passport.bilibili.com/login"]',
        '.login-btn'
      ]));
      if (logged) {
        // 再进创作中心复核一次
        await page.goto('https://member.bilibili.com/platform/home', { waitUntil: 'domcontentloaded' }).catch(function () { /* 忽略 */ });
        await bili.sleep(1500);
        if (page.url().indexOf('passport.bilibili.com') < 0) { ok = true; break; }
      }
    }

    if (ok) {
      const shot = await bili.shot(page, cfg, 'login-ok');
      log.info('登录成功，登录态已保存在 ' + cfg.profileDir + '（截图：' + shot + '）');
      log.info('后续直接运行 npm start 即可复用该登录态；请勿把 profile 目录提交或外传。');
    } else {
      log.error('登录未完成（超时），请重新运行 npm run login');
      process.exitCode = 5;
    }
  } finally {
    await bili.sleep(1500);
    await session.context.close().catch(function () { /* 忽略 */ });
    log.close();
  }
}

main().catch(function (e) {
  console.error('[ERROR] ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
