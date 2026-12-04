'use strict';

// 本地台账：记录已投稿成功的任务，避免单次运行内重复投稿同一任务。
// 文件不含任何凭据，只有 taskId / bvid / 时间戳。

const fs = require('fs');
const path = require('path');

function createState(cfg) {
  let data = { done: {}, updatedAt: 0 };
  try {
    if (fs.existsSync(cfg.stateFile)) {
      const raw = fs.readFileSync(cfg.stateFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        data = {
          done: parsed.done && typeof parsed.done === 'object' ? parsed.done : {},
          updatedAt: Number(parsed.updatedAt) || 0
        };
      }
    }
  } catch (e) {
    data = { done: {}, updatedAt: 0 };
  }

  function save() {
    data.updatedAt = Date.now();
    try {
      fs.mkdirSync(path.dirname(cfg.stateFile), { recursive: true });
      fs.writeFileSync(cfg.stateFile, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) { /* 台账写入失败不影响主流程 */ }
  }

  return {
    file: cfg.stateFile,
    isDone: function (id) {
      return !!data.done[id];
    },
    bvidOf: function (id) {
      return data.done[id] ? data.done[id].bvid : '';
    },
    markDone: function (id, bvid) {
      data.done[id] = { bvid: bvid || '', at: Date.now() };
      save();
    },
    forget: function (id) {
      if (data.done[id]) {
        delete data.done[id];
        save();
      }
    },
    size: function () {
      return Object.keys(data.done).length;
    }
  };
}

module.exports = { createState };
