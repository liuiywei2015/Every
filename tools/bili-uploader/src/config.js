'use strict';

// 配置装载：.env（若有） > 环境变量 > 默认值
// 硬约束：这里只处理站点令牌与本机路径，绝不读取/写入任何 B站 账号密码。

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// 取值清洗：未加引号的值剥掉行内 ` #`（或 tab + #）之后的注释；
// 引号包裹的值原样保留（引号内的 # 是正文，例如令牌/口令里带 #）。
function cleanValue(raw) {
  const s = String(raw).trim();
  const q = s.charAt(0);
  if (q === '"' || q === "'") {
    const end = s.indexOf(q, 1);
    if (end > 0) return s.slice(1, end);
  }
  for (let i = 0; i < s.length; i++) {
    if (s.charAt(i) === '#' && (i === 0 || s.charAt(i - 1) === ' ' || s.charAt(i - 1) === '\t')) {
      return s.slice(0, i).trim();
    }
  }
  return s;
}

function parseEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  const text = fs.readFileSync(file, 'utf8');
  text.split(/\r?\n/).forEach(function (line) {
    const s = line.trim();
    if (!s || s.charAt(0) === '#') return;
    const eq = s.indexOf('=');
    if (eq < 0) return;
    const key = s.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return;
    out[key] = cleanValue(s.slice(eq + 1));
  });
  return out;
}

const ENV_FILE = parseEnvFile(path.join(ROOT, '.env'));

function get(key, dft) {
  if (Object.prototype.hasOwnProperty.call(ENV_FILE, key) && ENV_FILE[key] !== '') return ENV_FILE[key];
  const v = process.env[key];
  if (v !== undefined && v !== '') return v;
  return dft;
}

function getBool(key, dft) {
  const v = get(key, null);
  if (v === null) return dft;
  const s = String(v).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].indexOf(s) >= 0) return true;
  if (['0', 'false', 'no', 'off'].indexOf(s) >= 0) return false;
  return dft;
}

function getInt(key, dft, min, max) {
  const n = parseInt(get(key, ''), 10);
  if (!isFinite(n)) return dft;
  if (min !== undefined && n < min) return min;
  if (max !== undefined && n > max) return max;
  return n;
}

function absPath(p, base) {
  if (!p) return '';
  if (path.isAbsolute(p)) return p;
  return path.resolve(base || ROOT, p);
}

function ensureDir(dir) {
  if (!dir) return dir;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// 浏览器候选：优先用户指定（BROWSER_PATH），其次 Chrome，最后 Edge。
// Chrome 与 Edge 同为 Chromium 内核，装哪一个都能跑，**不是必须装 Chrome**：
// Chrome 缺失（或 BROWSER_PATH 指向不存在的路径）时会自动落到 Edge。
const BROWSER_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];

function browserName(p) {
  const s = String(p || '').toLowerCase();
  if (s.indexOf('msedge') >= 0) return 'Edge';
  if (s.indexOf('chrome') >= 0) return 'Chrome';
  return 'Chromium';
}

function resolveBrowser() {
  const want = get('BROWSER_PATH', '');
  const tried = [];
  const list = want ? [want].concat(BROWSER_CANDIDATES) : BROWSER_CANDIDATES;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p) continue;
    if (tried.indexOf(p) >= 0) continue;
    tried.push(p);
    try {
      if (fs.existsSync(p)) return { path: p, candidates: tried };
    } catch (e) { /* 忽略 */ }
  }
  return { path: '', candidates: tried };
}

function load() {
  const browser = resolveBrowser();
  const cfg = {
    root: ROOT,
    siteBase: String(get('SITE_BASE', 'https://cealin.pages.dev')).replace(/\/+$/, ''),
    ownerUid: String(get('OWNER_UID', '')).trim(),
    uploadToken: String(get('UPLOAD_TOKEN', '')).trim(),
    dropDir: absPath(get('DROP_DIR', './drop')),
    profileDir: absPath(get('PROFILE_DIR', './profile')),
    browserPath: browser.path,
    browserCandidates: browser.candidates,
    pollMs: getInt('POLL_MS', 15000, 1000, 600000),
    dryRun: getBool('DRY_RUN', false),
    headless: getBool('HEADLESS', false),
    maxAttempts: getInt('MAX_ATTEMPTS', 3, 1, 20),
    biliUploadUrl: String(get('BILI_UPLOAD_URL', 'https://member.bilibili.com/platform/upload/video/frame')).trim(),
    biliMockUploadUrl: String(get('BILI_MOCK_UPLOAD_URL', '')).trim(),
    logDir: absPath(get('LOG_DIR', './logs')),
    shotDir: absPath(get('SCREENSHOT_DIR', './shots')),
    stateFile: absPath(get('STATE_FILE', './state.json')),
    workerName: String(get('WORKER_NAME', 'local-uploader')).trim(),
    uploadTimeoutMs: getInt('UPLOAD_TIMEOUT_MS', 30 * 60 * 1000, 30000, 4 * 60 * 60 * 1000),
    formTimeoutMs: getInt('FORM_TIMEOUT_MS', 60000, 5000, 600000)
  };
  ensureDir(cfg.dropDir);
  ensureDir(cfg.profileDir);
  ensureDir(cfg.logDir);
  ensureDir(cfg.shotDir);
  return cfg;
}

// 只暴露不泄密的信息用于启动自检
function describe(cfg) {
  const tip = cfg.browserPath
    ? '（' + browserName(cfg.browserPath) + '，Chromium 内核；用 Edge 也能跑，不是必须装 Chrome）'
    : '（未找到：装 Chrome 或 Edge 任一即可，用 Edge 也能跑；也可用 BROWSER_PATH 指定）';
  return [
    '站点: ' + cfg.siteBase,
    '作者 uid: ' + (cfg.ownerUid || '(未配置)'),
    '上传令牌: ' + (cfg.uploadToken ? '已配置(' + cfg.uploadToken.length + ' 位)' : '(未配置)'),
    'drop 目录: ' + cfg.dropDir,
    'profile 目录: ' + cfg.profileDir,
    '浏览器: ' + (cfg.browserPath || '(未找到)') + tip,
    '投稿地址: ' + (cfg.biliMockUploadUrl || cfg.biliUploadUrl),
    '干跑模式: ' + (cfg.dryRun ? '开启' : '关闭'),
    '有头模式: ' + (cfg.headless ? '关闭' : '开启')
  ].join('\n  ');
}

function requireReady(cfg, needToken) {
  const errs = [];
  if (!cfg.ownerUid) errs.push('缺少 OWNER_UID（站点 settings/登录后可见的账号 ID）');
  if (needToken && !cfg.uploadToken) errs.push('缺少 UPLOAD_TOKEN（在站点 upload.html 生成）');
  if (!cfg.browserPath) errs.push('未找到可用浏览器：装 Chrome 或 Edge 任一即可（用 Edge 也能跑，不是必须装 Chrome），或用 BROWSER_PATH 指定可执行文件');
  if (errs.length) {
    const e = new Error('配置不完整：\n - ' + errs.join('\n - '));
    e.code = 'config';
    throw e;
  }
}

module.exports = { load, describe, requireReady, parseEnvFile, cleanValue, browserName, ROOT };
