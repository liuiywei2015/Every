# Cealin → B站 自动投稿（本机上传器）

站点（Cloudflare Pages）侧只负责**排队与状态**，本机侧用 Playwright 驱动本机真实浏览器（Chrome 或 Edge，Chromium 内核）完成**投稿表单**。
**用 Edge 也能跑，不是必须装 Chrome**：本机未安装 Chrome，实测由 Edge 完整跑通自测与投稿流程。
B站 登录态只存在于本机 `profile/` 目录，站点、KV、日志、代码里都不会出现任何 B站 凭据。

```
站点 upload.html ──创建任务──▶ KV: biliup:task:{id}（队列/状态）
                                      ▲            │
                         回写状态/BV号│            │领取（本站令牌鉴权）
                                      │            ▼
本机 tools/bili-uploader ── Playwright + 本机浏览器 Chrome/Edge（持久 profile）──▶ B站创作中心
                                      └──▶ 投稿成功自动创建站内 B站嵌入视频条目
```

## 0. 最小上手路径（本机实测，照抄可跑）

以下五步即完整可用闭环，本机环境：Windows 11 + Edge（Chromium 内核）+ Node v22.12.0。

| 步骤 | 操作 | 判定成功的样子 |
| --- | --- | --- |
| 准备 | 装依赖：`cd E:\cealin.pages.dev\every\tools\bili-uploader && npm install` | 生成 `node_modules/`，无报错 |
| 1 | **初始化白名单**：登录站点打开 `https://cealin.pages.dev/upload.html`，「初始化」填**站点管理员口令** + **自己的账号 uid**，点初始化 | 提示初始化成功，此后只有本人能建任务 |
| 2 | **生成令牌**：同页「本机上传令牌」点生成，复制一次性明文 | 拿到 51 位十六进制串（只显示这一次） |
| 3 | **写 .env 并扫码**：`Copy-Item .env.example .env`，填 `OWNER_UID` 与 `UPLOAD_TOKEN`（`BROWSER_PATH` 可留空自动探测），然后 `npm run login` 用手机 B站 App 扫码 | 日志出现登录成功、浏览器自动关闭，`profile/` 生成 |
| 4 | **干跑核对**：`npm run dry` | 视频与封面已上传、表单已填、任务停在「待提交」不点提交，`shots/` 有截图 |
| 5 | **正式常驻**：`npm start` | 领取任务 → 投稿 → 回写 BV 号 → 站内自动生成可播放条目 |

补充说明：

- **Node 位置**：本机 Node 在 `E:\marvis\Marvis\MarvisHost\1.60.3700.87\binaries\node\current\node.exe`（自带 npm 10.9.0）。若终端里 `npm` 不在 PATH，直接用这个完整路径调用，例如
  `& "E:\marvis\Marvis\MarvisHost\1.60.3700.87\binaries\node\current\npm.cmd" run dry`。
- **浏览器**：只需 Chrome 或 Edge 任一。本机无 Chrome，自动用 Edge（`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`），**不必为了本项目装 Chrome**；启动日志会打印实际使用的浏览器并标注「用 Edge 也能跑，不是必须装 Chrome」。
- **不影响日常浏览器**：脚本用独立 user-data-dir `tools\bili-uploader\profile\`，与你日常用的 Chrome/Edge 配置、书签、登录态完全隔离，可同时开着日常浏览器；该目录含 B站 Cookie，勿提交、勿拷贝给他人。
- **投视频**：把视频与封面文件放进 `drop/`，文件名与站点任务里填写的 `videoFile` / `coverFile` 一致（大小写不敏感）。

## 1. 前置条件

- Node.js 18+（本机实测 v22.12.0）
- 本机已安装 Chrome **或** Edge 任一（Chromium 内核即可）。**用 Edge 也能跑，不是必须装 Chrome**，默认按以下顺序自动探测，Chrome 缺失时自动落到 Edge：
  `C:\Program Files\Google\Chrome\Application\chrome.exe` → `Chrome (x86)` → `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` → `Edge`
  本机实测：两个 Chrome 路径均不存在，实际使用 `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
- 有一个可用的 Cealin 账号（作者本人），且该账号的 uid 会写进站点白名单

## 2. 安装

```powershell
cd E:\cealin.pages.dev\every\tools\bili-uploader
npm install
```

## 3. 首次配置（只做一次）

### 3.1 站点侧：初始化白名单 + 生成上传令牌

1. 用作者账号登录站点，打开 `https://cealin.pages.dev/upload.html`
2. 「初始化」区域填入**站点管理员口令**与**自己的账号 uid**，点初始化 —— 该 uid 即被写入本机上传白名单（`biliup:config`），此后只有本人能创建/查看任务
3. 「本机上传令牌」区域点生成，**令牌明文只显示这一次**，复制备用；KV 里只存 sha256 摘要，旧令牌生成新令牌后立即失效

### 3.2 本机侧：写 `.env`

```powershell
cd E:\cealin.pages.dev\every\tools\bili-uploader
Copy-Item .env.example .env
notepad .env
```

| 变量 | 说明 | 示例 |
| --- | --- | --- |
| `SITE_BASE` | 站点地址 | `https://cealin.pages.dev` |
| `OWNER_UID` | 作者本人 uid（与 3.1 白名单一致） | `B2` |
| `UPLOAD_TOKEN` | 3.1 生成的上传令牌 | `a1b2…`（51 位） |
| `DROP_DIR` | 本机视频投放目录 | `D:\bili-drop` |
| `BROWSER_PATH` | 浏览器可执行文件；**留空即自动探测 Chrome → Edge**（用 Edge 也能跑） | `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` |
| `POLL_MS` | 轮询间隔（毫秒） | `15000` |
| `DRY_RUN` | 干跑：只填表上传，不点提交 | `false` |
| `HEADLESS` | 无头模式（首次登录必须 `false`） | `false` |

`.env`、`profile/`、`drop/`、`logs/`、`shots/`、`state.json` 均已在 `.gitignore` 中忽略，不会进仓库。

`.env` 写法约定（解析器已按此实现，`npm run selftest` 有对应回归断言）：

- 一个键一行，注释单独成行；未加引号的值里出现 ` #`（或 tab + `#`）会被当作**行内注释剥掉**，例如 `UPLOAD_TOKEN=  # 站点上传文件生成` 解析为空串
- 值本身含 `#`（令牌、口令、带 `#` 的路径）请用引号包裹：`UPLOAD_TOKEN="ab#cd"`，引号内一律按原文取值
- 同名键后者覆盖前者，模板已去重；键名非法（含空格/连字符等）的行会被忽略

### 3.3 首次 B站 扫码登录（只做一次）

```powershell
npm run login
```

- 会打开一个**有头**浏览器（自动选用 Chrome 或 Edge，独立 `profile/` 目录），停在 B站 扫码登录页
- 用手机 B站 App 扫码并确认登录，脚本检测到登录成功后自动关闭浏览器
- 登录态（Cookie）保存在 `profile/`，后续每次运行直接复用，无需再次扫码
- 若登录态失效（B站 会周期性让 Cookie 过期），重跑 `npm run login` 即可

## 4. 日常使用

1. 站点 `/upload.html` 填标题、简介、标签、分区、封面路径、**本机视频文件名**、是否原创、定时发布（可空），提交任务 → 状态 `排队中`
2. 把视频文件放进 `DROP_DIR`（`drop/` 子目录最多 3 层），**文件名与任务里填写的一致**（大小写不敏感）
3. 本机启动上传器：

```powershell
npm start          # 常驻，按 POLL_MS 轮询队列
npm run once       # 只处理一轮，队列空则退出（适合手动/计划任务）
npm run dry        # 干跑一轮：上传+填表+设封面，停在「待提交」，不点提交
```

4. 上传器会自动：领取任务 → 取视频 → 打开创作中心 → 上传视频 → 填标题/简介/标签/分区/封面/原创声明（可选定时）→ 提交 → 抓取 BV 号 → 回写站点状态 → 自动创建站内 B站 嵌入视频条目（投稿成功后立即可在站内播放）

站点状态含义：`排队中` → `领取中` → `上传中` → `待提交`（干跑停在此）→ `已提交成功`（含 BV 号、站内条目链接）/ `失败`（含原因与截图文件名）

## 5. 干跑（dry-run）与自测

**干跑**：`DRY_RUN=true` 或 `npm run dry`。上传视频、填完表单、设好封面后**不点提交**，把任务置为「待提交」，方便人工确认表单是否填写正确。确认无误后把 `DRY_RUN` 改回 `false` 正常跑。

**全链路自测（不碰真实 B站）**：

```powershell
npm run selftest
```

会用内置 mock 队列（本地 HTTP）+ mock 投稿页跑完整流程：创建任务 → 干跑停在待提交 → 正式投稿回写 BV 号与站内条目 → 缺视频任务回写失败 → 台账去重 → 日志脱敏，并在 `shots/selftest/` 留截图与 `selftest-report.json`。实测 40 项断言全部通过（末尾 5 项为配置解析与浏览器回退回归）。

自测同样按 Chrome → Edge 顺序探测浏览器，**本机无 Chrome，实际由 Edge 跑通全部断言**（`findBrowser()` 与 `src/config.js` 的候选顺序一致），因此 CI/新机器上不装 Chrome 也能做回归。

## 6. 断点重试与失败排查

- **任务租约**：领取后 10 分钟内未回写会被视为中断，可被重新领取（`attempts` 累加），本机崩溃/断电后重启 `npm start` 即可续跑
- **单次运行不重复投稿**：本机台账 `state.json` 记录已成功的任务 id，同一任务不会被重复投稿
- **失败留证**：任务置为「失败」并写入原因；截图在 `shots/`，日志在 `logs/uploader-YYYYMMDD.log`（站点令牌与 Cookie 已脱敏）
- **人工重试**：站点任务列表点「重试」即重新排队；失败原因里会带截图文件名，对照截图排查（常见：视频文件名不符、分区页面改版、B站 让二次验证）

## 7. 安全说明

- B站 账号 Cookie 只存在本机 `profile/`，**不写站点、不写 KV、不写日志、不写代码**
- 代码内不硬编码任何账号密码；站点管理员口令与上传令牌只从 `.env` / 站点输入读取
- 上传令牌在 KV 只存 sha256 摘要，明文仅在生成时返回一次；本机请求带 `x-biliup-token` 头，日志按 48+ 位十六进制串打码
- 任务元数据里不接收、不回显任何凭据字段（`SESSDATA` / `bili_jct` / `cookie` 等），已用接口实测覆盖

## 8. 目录结构

```
tools/bili-uploader/
├─ package.json          # npm scripts: login / start / once / dry / mock / selftest
├─ .env.example          # 配置模板（复制为 .env）
├─ src/
│  ├─ config.js          # 配置装载（.env > 环境变量 > 默认值）、浏览器探测、启动校验
│  ├─ logger.js          # 日志与脱敏
│  ├─ queue.js           # 站点队列客户端（claim/progress/ready/complete/article/fail）
│  ├─ state.js           # 本机台账（防重复投稿）
│  ├─ selectors.js       # 创作中心选择器候选表 + 分区映射
│  ├─ bili.js            # Playwright：登录检测、上传、填表、提交、读 BV 号、截图
│  ├─ runner.js          # 主循环：轮询领取 → 处理 → 回写
│  └─ login.js           # 首次人工扫码登录（保存 profile）
└─ scripts/
   ├─ mock-server.js     # 自测用 mock 队列 + mock 投稿页
   └─ selftest.js        # 全链路自测（生成视频/封面试料，断言 + 报告）
```

## 9. 已知限制

- 站点侧接口（`functions/api/upload-queue.js`）本机无 wrangler，用内存 KV 直接调用真实函数做了 42 项断言实测；线上 Functions 行为需部署后复验
- 登录态过期需人工重扫；B站 若要求滑块/短信二次验证，脚本会停在截图并回写失败原因，需要人工介入一次
- 分区名称依赖 B站 创作中心当前文案，页面改版时需更新 `src/selectors.js`
