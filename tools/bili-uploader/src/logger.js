'use strict';

// 日志：控制台 + 文件双写，统一脱敏。
// 硬约束：任何 B站 凭据（Cookie / SESSDATA / bili_jct / access_key）与站点上传令牌都不得落盘。

const fs = require('fs');
const path = require('path');

const SECRET_KEYS = ['SESSDATA', 'bili_jct', 'DedeUserID__ckMd5', 'access_key', 'refresh_token', 'cookie'];

function mask(text) {
  let s = String(text === null || text === undefined ? '' : text);
  // Cookie 头整体打码
  s = s.replace(/(cookie\s*[:=]\s*)([^\r\n]+)/gi, function (m, p1) { return p1 + '[已脱敏]'; });
  SECRET_KEYS.forEach(function (k) {
    const re = new RegExp('(' + k + '\\s*[=:]\\s*)([^;\\s,]+)', 'gi');
    s = s.replace(re, function (m2, p1) { return p1 + '[已脱敏]'; });
  });
  // 站点上传令牌（64 位十六进制或长随机串）
  s = s.replace(/\b[a-f0-9]{48,128}\b/gi, '[令牌已脱敏]');
  return s;
}

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function stamp(dt) {
  const d = dt || new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
    pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
}

function fileStamp(dt) {
  const d = dt || new Date();
  return String(d.getFullYear()) + pad(d.getMonth() + 1) + pad(d.getDate());
}

function createLogger(logDir) {
  try { fs.mkdirSync(logDir, { recursive: true }); } catch (e) { /* 忽略 */ }
  const file = path.join(logDir, 'uploader-' + fileStamp() + '.log');
  let stream = null;
  try { stream = fs.createWriteStream(file, { flags: 'a', encoding: 'utf8' }); } catch (e) { stream = null; }

  function write(level, msg) {
    const line = '[' + stamp() + '] [' + level + '] ' + mask(msg);
    if (level === 'ERROR') console.error(line);
    else if (level === 'WARN') console.warn(line);
    else console.log(line);
    if (stream) {
      try { stream.write(line + '\n'); } catch (e) { /* 忽略 */ }
    }
  }

  return {
    file: file,
    info: function (m) { write('INFO', m); },
    warn: function (m) { write('WARN', m); },
    error: function (m) { write('ERROR', m); },
    step: function (m) { write('STEP', m); },
    mask: mask,
    close: function () { if (stream) { try { stream.end(); } catch (e) { /* 忽略 */ } } }
  };
}

module.exports = { createLogger, mask };
