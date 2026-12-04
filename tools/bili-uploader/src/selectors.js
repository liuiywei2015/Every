'use strict';

// B站 创作中心投稿页选择器候选表。
// B站 前端改版频繁，这里每类都给多个候选，按顺序尝试，命中即用。
// 真机微调时只改本文件即可，不必动流程代码。

const SEL = {
  // 登录态判定：出现用户头像/昵称即视为已登录
  loggedIn: [
    '.user-info',
    '.nav-user',
    '#app .user-avatar',
    '.bili-avatar',
    '.header-entry .user-entry'
  ],
  // 未登录判定
  loginGate: [
    'a[href*="passport.bilibili.com/login"]',
    '.login-btn',
    '.bcc-login'
  ],
  videoInput: [
    '.bcc-upload-wrapper input[type="file"]',
    'input[type="file"][accept*="video"]',
    'input[type="file"][accept*="mp4"]',
    'input[type="file"]'
  ],
  uploadDone: [
    '.upload-status:has-text("上传完成")',
    '.upload-status:has-text("100%")',
    'text=上传完成',
    'text=上传成功'
  ],
  title: [
    '.video-title input.input-val',
    'input.input-val[placeholder*="标题"]',
    'input[placeholder*="稿件标题"]',
    '.video-title input',
    'input[name="title"]'
  ],
  desc: [
    '.desc-box .ql-editor',
    '.desc-box [contenteditable="true"]',
    '[contenteditable="true"]',
    'textarea[placeholder*="简介"]',
    'textarea[name="desc"]'
  ],
  tagInput: [
    'input.tag-input',
    '.tag-input input',
    'input[placeholder*="标签"]',
    'input[placeholder*="回车"]'
  ],
  tagChip: [
    '.tag-item',
    '.tag-list .tag',
    '.tag-content'
  ],
  partSelect: [
    '.select-part',
    '.video-part .bcc-select',
    '[class*="select-part"]',
    '.part-select'
  ],
  partOption: [
    '.part-list li',
    '.bcc-select-list li',
    '.select-list li',
    'li[data-tid]'
  ],
  coverInput: [
    '.cover-upload input[type="file"]',
    '.cover-box input[type="file"]',
    'input[type="file"][accept*="image"]'
  ],
  coverAuto: [
    'text=自动截取',
    'text=智能截取',
    '.cover-auto'
  ],
  copyrightSelf: [
    '.copyright-item input[type="radio"][value="1"]',
    'input[type="radio"][value="1"]',
    'input[name="copyright"][value="1"]',
    'text=自制'
  ],
  copyrightReprint: [
    '.copyright-item input[type="radio"][value="2"]',
    'input[type="radio"][value="2"]',
    'input[name="copyright"][value="2"]',
    'text=转载'
  ],
  timingSwitch: [
    '.timing-button',
    '.timing-switch',
    'text=定时发布'
  ],
  timingInput: [
    'input[type="datetime-local"]',
    '.timing-input input',
    '.bcc-timing input',
    'input[placeholder*="选择日期"]'
  ],
  submit: [
    '.submit-add',
    'button.submit-add',
    '.submit-btn',
    'button:has-text("立即投稿")',
    'button:has-text("投稿")',
    '[class*="submit"]'
  ],
  submitOk: [
    'text=投稿成功',
    'text=稿件投递成功',
    'text=稿件已投递',
    'text=提交成功'
  ]
};

// 分区 tid -> 文案（用于在分区弹层里按文本点选，按顺序匹配）
const PART_TREE = {
  4: ['游戏', '单机游戏'],
  36: ['知识', '科技科普'],
  188: ['科技', '数码'],
  160: ['生活', '日常'],
  211: ['美食', '美食制作'],
  1: ['动画', '综合'],
  3: ['音乐', '原创音乐'],
  129: ['舞蹈', '宅舞'],
  181: ['影视', '影视剪辑'],
  155: ['时尚', '美妆护肤'],
  223: ['汽车', '汽车生活'],
  235: ['运动', '篮球'],
  217: ['动物', '喵星人'],
  138: ['搞笑', '搞笑'],
  202: ['资讯', '热点'],
  177: ['纪录片', '纪录片']
};

function partText(tid) {
  const t = PART_TREE[Number(tid)];
  return t ? t : [];
}

module.exports = { SEL, PART_TREE, partText };
