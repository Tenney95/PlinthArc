# 原生组件画布与 H3 首帧

## ASSUMPTIONS

- 用户将执行路线交给助手选择。首条链沿用本机原生 H3、4B 与 ClipProj，明确标记实际采样器。原版 Turbo LoRA、专用采样器和 Kitchen INT8 另行适配。
- 我的节点保存在本机当前画布的节点库；多个实例独立编辑。复用上一张图要求上游请求一致且产物摘要匹配。

## HANDOFF-OK

| ID | statement | oracle | platform | path | source | status |
|---|---|---|---|---|---|---|
| AC-1 | 从 Z-Image 到 H3 一次执行并交付有声视频 | 图片回执摘要等于 H3 首帧资产 ID，FFprobe 报告视频与音频流 | desktop | happy | 用户要求先跑通 | OPEN |
| AC-2 | 模型、编码器、投影、VAE 和采样器分别接线并决定引擎参数 | 画布提交的角色摘要、采样器和回执一致 | desktop | happy | 用户要求独立接线 | OPEN |
| AC-3 | 缺线和不兼容接线报告对应端口 | 故障图显示错误且不提交生成 | desktop | error | 用户确认的三项验收 | OPEN |
| AC-4 | 组合可保存、重开、拖入、展开、修改和运行 | 重新打开后新实例有独立成员 ID，保留参数及可执行端口 | desktop | happy | 用户要求自己的节点 | OPEN |
| AC-5 | 旧画布和无 wiring 请求可继续使用 | 既有 HTTP 与画布回归通过 | desktop | happy | 旧工作流兼容 | OPEN |
| AC-6 | 12GB 模板的 Z-Image 默认按需从磁盘读取权重，旧画布继续支持 CPU 卸载 | 实机组合回执含 weight_storage=disk，CLI 参数含 --params-backend disk，旧画布 CPU 卸载开关和旧请求通过回归 | desktop | happy | Deviation：首轮 Qwen 编码超出可用 RAM | OPEN |

## 步骤与 ATTEMPT LOG

- done · 核对原始 12GB 图、本地专用节点源码、固定引擎与模型目录，执行基线。
- doing · 图模型、资源连线、串行执行、组件与组合编辑。
- pending · 桌面端到端、失效输入、回归和回执对账。
- 基线默认桌面目标已被运行中的桌面程序占用；使用独立构建目录成功，日志见 verify/graph12gb-baseline-desktop-isolated.log。
- 第一次真实组合提交，运行 6c1e54c1-9d98-4dce-83e8-f918ac95be0f。Z-Image 的 CPU 驻留配置因 Qwen 权重申请 7,843,445,760 字节、可用 5,562,019,840 字节而失败；未派发 H3。改为显式磁盘权重配置后重跑。
- 第二次真实组合提交，运行 98269b15-9bd5-4e06-9e04-d194bbe1e3e0。磁盘模式进入 CUDA 权重放置，已放置 3,017.50 MiB 时无法再分配。独立读取的 ComfyUI 队列为空，该服务占用 6,622 MiB 专用显存。保留失败回执；进一步使用单独编码探针检查固定显存预算的分段行为。

# H3 视频节点样式对齐

## ASSUMPTIONS

- 当前画布新增的视频节点是 H3，入口为「添加节点 → 视频生成 · H3」。参照既有 WorkspaceSelect 和 AI Canvas FileUploadButton。

## 验收清单 · HANDOFF-OK

| AC | 需求 | 判据 | 平台 | 路径 | 来源 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| AC-H3UI-1 | 视频节点使用紧凑 UI Kit 样式 | 浏览器实测表单 padding 8px，两个下拉和图片选择按钮高度 26px，键盘可选择模型和生成方式 | desktop | happy | 用户要求及已确认的全局 UI Kit 规范 | OPEN |
| AC-H3UI-2 | 首帧选择与预览使用紧凑样式，文件可移除 | 隔离浏览器上传 PNG，预览及移除可用，恢复空态 | desktop | happy | 复用 FileUploadButton，首帧现有行为 | OPEN |
| AC-H3UI-3 | 首帧失败沿用 UI Kit 告警 | 输入不支持的文件类型，显示错误且上传次数不变 | desktop | error | 首帧现有行为及 UI Kit 告警 | OPEN |

## 步骤

- done · 定位唯一视频入口，对照 UI Kit 源码，记录改前构建和浏览器产物。
- done · 复用紧凑下拉和上传控件。
- done · 运行首帧专项检查、前端构建、Rust 全量回归及 Windows Tauri 画布交互回归。

## ATTEMPT LOG

- 全界面重跑的 Chromium 初次连接在 `Page.navigate` 超时，未到达产品断言。日志 `target/verify/video-style-app-regression.log`，nonce `H3UI-REGRESSION-41fd3232bc664616b247990baa4e7335`。
- 从测试服务地址启动 Chromium 后，调试连接获得的是 `about:blank`，等待画布节点超时。日志 `target/verify/video-style-app-direct-origin.log`，nonce `H3UI-REGRESSION-fe1b58c552734e78be105f7d27b436d7`。转为隔离 WebView2 验证。
- 验证过程中工作树的 HEAD 前进到已存在的画布右键菜单提交 `004c98e`，重跑构建及 Rust 全量套件。前后两次改后前端产物的 JS 和 CSS 哈希文件名一致。
- 隐藏 WebView2 的深色切换过渡停在第 0 帧。测试中对有限 CSS 过渡调用 `finish()` 后，两个下拉、提示词和数字框均等于共享背景 `rgba(0, 0, 0, 0.25)`。

## 状态

DONE。H3 三条验收通过。

## 需求→证据矩阵

| AC | 结果 | 本次执行证据 |
| --- | --- | --- |
| AC-H3UI-1 | ✅ | `target/verify/h3-ui-kit-final-native.log` 的 `AC H3 compact form`、`AC H3 model and mode controls`、`AC unavailable model and unsupported operation disable options` 和 `AC stable dark H3 controls`，nonce `H3UI-1699363136`。 |
| AC-H3UI-2 | ✅ | 同日志的 `AC H3 first frame uploader`、`AC first frame PNG roundtrip`。文件选择器回传的 68 字节 PNG 在请求、预览和移除断言中通过，预览地址包含同一 nonce。 |
| AC-H3UI-3 | ✅ | 同日志的两条 `AC first frame rejects invalid file before request`。`text/plain` 与 16 MiB 加一字节的 PNG 都显示 UI Kit 告警，上传次数仍为零。 |

## 改动

- `ui/src/H3VideoNode.tsx:94` 接入现有 `WorkspaceSelect` 的紧凑模型与生成方式菜单。
- `ui/src/H3VideoNode.tsx:108` 和 `ui/src/ui-kit.css:212` 采用 AI Canvas UI Kit 的首帧选择按钮、状态文字与告警结构，空态提示与预览状态随选择变化。
- `ui/src/WorkflowApp.css:28` 移除旧文件输入的局部尺寸覆盖。其他节点已有 `WorkspaceSelect` 调用方包括模型节点和画布缩放。
- 本记录和 `implementation-notes.md` 记载参考和验证。专项脚本、截图和日志放在 Git 忽略的 `target/verify/`。

## 基线与回归

| 门槛 | 改前 | 改后 |
| --- | --- | --- |
| `pnpm --dir ui build`，取自 `ui/package.json` 与 `docs/QUICKSTART.md`，包括 TypeScript 检查 | EXIT=0，nonce 1372181459 | EXIT=0，nonce 293401361 |
| `cargo build --release --locked`，取自 `docs/QUICKSTART.md` | EXIT=0，nonce 1560176027 | EXIT=0，nonce 1047900828 |
| `cargo clippy --locked --all-targets -- -D warnings`，取自既有 Cargo 门槛 | 0 错误，0 警告，nonce 218638116 | 0 错误，0 警告，nonce 1915613163 |
| `cargo test --locked --target-dir target/ui-kit-rust`，Cargo 全量套件 | 6/6 通过，53.37 秒，nonce 121375004 | 6/6 通过，27.89 秒，nonce 1479046077 |

前端只有构建和桌面脚本，浏览器专项由验证脚本执行。既有测试源码未改动。

## 验证证据与回归

- `pwsh -NoProfile -File target/verify/h3-ui-kit-tauri.ps1 current`，EXIT=0，nonce 1699363136，HEAD `004c98e751684b02792c30b7053c57a2f8f26413`，UI 为 `index-zBW2vOR8.js`。
- 同脚本运行改前产物，严格断言收到 `'SELECT' !== 'BUTTON'`，EXIT=1，nonce 1525997423。改前行为另跑，合法 PNG 预览移除及两类非法文件拦截通过，nonce 1803936639。
- Windows 画布交互全量脚本覆盖模型、图像、H3 入口，以及模型选择、缩放、画布菜单和复制锁定路径，EXIT=0，nonce 804632829。该次加载的 JS 与最终构建哈希一致。
- `node target/verify/ui-kit-static.cjs` 解析 8 个样式表共 309 条规则，与 `git diff --check -- ui` 一并 EXIT=0，nonce 1034470339。
- 对抗复核执行了模型未就绪、仅支持文生视频、文件类型错误和超过尺寸上限四种输入。运行证据在验收矩阵。
- Deviations 为空，回灌空集。

## 未解决项与风险

无未解决验收项。浏览器无法导航时改用隔离 Windows Tauri WebView2，同一脚本验证改前和改后的真实页面。首帧服务采用测试数据。

## DoD 核对

- D0 ✅ 预检 `PROBE_1067718194_1796008340153`。
- D1 ✅ 上面 HANDOFF-OK 的三条 AC。
- D2 ✅ 改动清单。
- D3 ✅ 基线表及静态规则检查 nonce 1034470339。
- D4 ✅ 验收矩阵与 PNG 终端预览标记 `H3UI-1699363136`。
- D5 ✅ 同一专项脚本改前红、改后绿，nonce 1525997423 与 1699363136。
- D6 ✅ 同命令 Rust 改前改后各通过 6 项，相关画布回归见验证证据。
- D7 ✅ 两类非法文件和两个不可选分支实际执行，见 AC-H3UI-1、AC-H3UI-3。
- D8 ✅ 本次验收报告。
- D9 ✅ 三条 AC 各有执行结果。

# PlinthArc 全界面 UI Kit 对齐

## ASSUMPTIONS

- 小尺寸指 AI Canvas UI Kit 的 `--ui-pad-sm`（8px）。图标按钮、开关、菜单内部等已有组件规格沿用 UI Kit 自身定义。
- 样式保留在 PlinthArc 的前端构建内，复用 AI Canvas 的组件规则和主题变量。部署仍只需 PlinthArc。

## 验收清单 · HANDOFF-OK

| AC | 需求 | 判据 | 平台 | 路径 | 来源 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| AC-UI-1 | 画布、工具栏、节点及上下文菜单使用 UI Kit 和小尺寸间距 | 浏览器确认紧凑间距，打开节点选项、缩放和右键菜单 | desktop | happy | 全界面范围及 AI Canvas 参照 | OPEN |
| AC-UI-2 | 设置使用同一套弹窗、卡片和表单控件 | 浏览器确认标题栏与设置内容 padding 为 8px，切换浅色和深色 | desktop | happy | 全界面范围及 AI Canvas 参照 | OPEN |
| AC-UI-3 | 运行历史使用同一套卡片和小尺寸内边距 | 浏览器确认历史列表、详情 padding 为 8px，选中记录并打开详情 | desktop | happy | 全界面范围及 AI Canvas 参照 | OPEN |
| AC-UI-4 | 插件管理使用 UI Kit 弹窗、页签、表格与紧凑表单 | 浏览器确认内容、安装卡片和表格单元格 padding 为 8px，验证搜索与键盘切换 | desktop | happy | 全界面范围及 AI Canvas 参照 | OPEN |
| AC-UI-5 | 插件失败使用 UI Kit 错误提示 | 让隔离测试服务返回错误，浏览器可见告警和测试标记 | desktop | error | 全界面范围，对齐反馈样式 | OPEN |
| AC-UI-6 | 各界面在窄窗口继续使用紧凑样式 | 320px 视口下设置与插件可打开，内容和表格支持滚动 | mobile | happy | 全界面范围及已有窄屏布局 | OPEN |
| AC-UI-7 | 连接或读取失败的反馈使用 UI Kit 告警 | 模拟本机 API 失败，主界面显示可交互重试入口和 UI Kit 告警 | desktop | error | 全界面范围，对齐反馈样式 | OPEN |

## 步骤

- done · 对照 AI Canvas UI Kit 源码、PlinthArc 当前界面及用户确认的范围。
- done · 在现有 UI Kit 中整理共享样式，接入画布、设置、历史和插件管理。
- done · 运行浏览器验收、Windows Tauri 画布回归、构建及 Rust 全量回归。

## ATTEMPT LOG

- 原 Rust 测试输出目录的 `plintharc.exe` 正被使用，错误为 `拒绝访问。 (os error 5)`，nonce 790317126。已改用隔离的 Cargo 输出目录。
- 改前前端产物在同一浏览器验证脚本上按预期收到 `'12px' !== '8px'`，定位于模型节点内容。浏览器基线日志 nonce `UIKIT-f1820c7959174907983c6252807e2346`。
- 浏览器边缘右键复核同时使用了真实指针和 DOM 事件。Chromium 的真实指针检查覆盖 320px 视口，综合脚本的 DOM 事件检查覆盖 430px 视口。Windows Tauri 的指针与 WebGPU 检查另有验证。

## 状态

DONE。七条样式及交互验收通过。

## 需求→证据矩阵

| AC | 结果 | 本次执行证据 |
| --- | --- | --- |
| AC-UI-1 | ✅ | `target/verify/workflow-kit-chromium-regression.log` 的 `Canvas compact surfaces`、`Toolbar add menu`、`Context menu styles, focus and operation`、`Canvas ports connected`，nonce `0f63753ff79c48b88a01a6e810c1d5ce`。Tauri DOM 及 WebGPU 补充证据 nonce `1681076908`、`451958176`。 |
| AC-UI-2 | ✅ | `target/verify/ui-kit-browser.log` 的 `AC settings small padding` 和 `AC live theme switch`，nonce `UIKIT-ddf962791b204997bda45042adee8230`。 |
| AC-UI-3 | ✅ | 同浏览器日志的 `AC history small padding`，选择经隔离服务提供的历史记录后检查列表与详情。 |
| AC-UI-4 | ✅ | 同浏览器日志的 `AC plugin small padding`、`AC plugin install form small padding`、`AC plugin small input`，脚本同时检查搜索和箭头键页签切换。 |
| AC-UI-5 | ✅ | 同浏览器日志的 `AC plugin rejected oversized install path`。312 字符路径内的随机标记从 POST 请求经 422 响应出现在告警里。 |
| AC-UI-6 | ✅ | 同浏览器日志的 `AC narrow compact plugin table` 和 `AC narrow settings sections and footer`，320px 下核对三类设置分区、保存区域和插件横向滚动。 |
| AC-UI-7 | ✅ | 同浏览器日志的 `AC connection 503 and retry recovery`。告警显示服务端标记，点击重试后请求计数由 2 到 3，提示消失。 |

## 改动

- `ui/src/ui-kit.css:1` 与 `ui/src/workspace-theme.css:1` 复用 AI Canvas UI Kit 的小尺寸、浮层、按钮、输入、页签、表格、告警与布局规则。
- `ui/src/App.tsx:191`、`ui/src/SettingsDialog.css:1` 与 `ui/src/styles.css:107` 将标题、侧栏、目录表单、主题卡片、历史列表、详情与连接告警改用共享组件。
- `ui/src/WorkflowApp.css:9`、`ui/src/WorkflowCanvas.css:148`、`ui/src/WorkflowCanvas.tsx:786`、`ui/src/WorkflowToolbar.css:9`、`ui/src/WorkflowToolbar.tsx:68`、`ui/src/WorkflowContextMenu.tsx:43`、`ui/src/WorkflowNodeOptions.tsx:10`、`ui/src/H3VideoNode.tsx:79` 与 `ui/src/WorkspaceSelect.tsx:101` 对齐画布浮层、菜单、连接节点和紧凑控件。节点连接目标沿用 24px 命中宽度。
- `ui/src/PluginManager.tsx:141` 与 `ui/src/PluginManager.css:1` 将插件弹窗、标签页、搜索、列表、提示和安装表单接到共享组件。
- 在本记录和 `implementation-notes.md` 记载本次范围与证据。验证脚本和日志放在 Git 忽略的 `target/`。

## 基线与回归

| 门槛 | 改前 | 改后 |
| --- | --- | --- |
| `pnpm --dir ui build`，来自 `docs/QUICKSTART.md` 和 `ui/package.json`，包含 `tsc --noEmit && vite build` | EXIT=0，nonce 365415414 | EXIT=0，nonce 1071706612 |
| `cargo build --release --locked`，来自 `docs/QUICKSTART.md` | EXIT=0，nonce 2006418880 | EXIT=0，nonce 247478806 |
| `cargo clippy --locked --all-targets -- -D warnings`，Cargo 清单及既有验收记录 | EXIT=0，0 错误，0 警告，nonce 690082768 | EXIT=0，0 错误，0 警告，nonce 23924375 |
| `cargo test --locked --target-dir target/ui-kit-rust`，Cargo 测试目录 | 6 通过，0 失败，50.38s，nonce 1194312063 | 6 通过，0 失败，21.85s，nonce 104703280 |

两次前端构建各出现一条 GPUCanvas `"use client" … was ignored` 的 Vite 打包提示。前端 `ui/package.json` 只有 `build`、`tauri` 脚本。前端样式用真实 Chromium 脚本做改前红、改后绿验证。既有测试修改或删除项为无。

## 验证证据

- `node target/verify/ui-kit-static.cjs` 解析 8 个样式表与 304 条规则，检查了 6 个功能样式内边距声明，EXIT=0，nonce 936046870。
- `target/verify/ui-kit-browser-baseline.log` 和 `target/verify/ui-kit-browser.log` 记录同一脚本的改前与改后结果。新样式产物 SHA-256 为 `D6151162B8F24B769FA31D8261CEF312C7C69953391518955F1B6167EA0CC2CA`。
- `pwsh -NoProfile -File target/verify/canvas-menu-tauri.ps1 current`，EXIT=0，nonce 1681076908。GPU 模式的同一脚本 EXIT=0，nonce 451958176。
- 对抗复核执行了插件长路径 422、设置接口 503 后恢复以及 320px 视口溢出检查。画布回归还检查了运行中删除禁用、连线命中和键盘焦点恢复。
- 共享依赖沿 `main.tsx` 到 `App.tsx` 的入口，覆盖 `WorkflowCanvas`、`WorkflowToolbar`、`WorkflowContextMenu`、`WorkflowNodeOptions`、`H3VideoNode`、`WorkspaceSelect` 和 `PluginManager`。设置与历史在 `App.tsx` 内，浏览器脚本从真实入口验证。
- Deviations 为空，回灌空集。

## 未解决项与风险

样式场景使用隔离的浏览器接口数据和 Tauri 工作目录。平台覆盖 Windows Tauri 与 Chromium 窄视口。未解决验收项为无。

## DoD 核对

- D0 ✅ 探针 `PROBE_1339021661_1796006208821`，工作目录为 PlinthArc。
- D1 ✅ 上方 HANDOFF-OK 七条 AC。
- D2 ✅ 上方改动清单。
- D3 ✅ 基线与回归表，样式解析 nonce 936046870。
- D4 ✅ 需求→证据矩阵，422 与 503 的浏览器告警包含 nonce。
- D5 ✅ 同一浏览器脚本改前红、改后绿，日志见验证证据。
- D6 ✅ Cargo 全量改前和改后均收集 6 个用例，全部通过。依赖面与入口对应见验证证据。
- D7 ✅ 真实执行 422、503、窄视口检查，见 AC-UI-5 至 AC-UI-7。
- D8 ✅ 本报告各节。
- D9 ✅ 七条 AC 逐项覆盖，见上方矩阵。

# PlinthArc 插件管理

## ASSUMPTIONS

- 按用户确认的范围验收 Windows Tauri 桌面应用。本地测试包和测试引擎放在隔离目录，保护日常应用数据。

## 验收清单

| AC | 要验证的行为 | 判据 | 平台 | 路径 | 来源 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| AC-1 | 左侧「插件管理」打开弹窗，默认显示「已装插件」，可切换到「安装插件」 | Tauri 中点击和键盘操作均可用，关闭后焦点回到入口 | desktop | happy | 用户要求并确认 | OPEN |
| AC-2 | 从本地目录真实安装模型适配器包 | 合法包出现在列表，重启后仍在 | desktop | happy | 用户要求并确认 | OPEN |
| AC-3 | 安装失败时保留原有状态 | 无效清单和重复安装均显示明确错误，列表和登记不变 | desktop | error | 用户确认 | OPEN |
| AC-4 | 启用、停用和卸载已装插件 | 状态重启后可核对，卸载需要确认，源文件和运行历史仍在 | desktop | happy | 用户要求并确认 | OPEN |
| AC-5 | 启用的插件可用于现有生成流程 | 画布选中测试包后，生成任务使用对应清单并产出可验证的结果 | desktop | happy | 用户要求并确认 | OPEN |
| AC-6 | 停用、卸载或失效的插件无法继续用于新任务 | 已引用该插件的节点提示重新选择，提交失败时不回退到另一模型 | desktop | error | 用户确认 | OPEN |
| AC-7 | 既有模型流程及画布入口继续可用 | 内置模型的旧草稿可打开，设置、历史和添加节点通过桌面回归 | desktop | happy | 用户确认 | OPEN |
| AC-8 | 旧运行记录复用后使用内置模型 | 对连接插件的节点应用旧记录，恢复到内置模型并保留原插件节点 | desktop | happy | Deviation · 复核发现的历史回归 | OPEN |
| AC-9 | 损坏的插件登记不阻止桌面服务启动 | 插件接口返回 503，原登记文件字节不变，设置和历史接口仍返回 200 | desktop | error | Deviation · 复核发现的启动回归 | OPEN |

## 步骤

- done · 用户确认首版包格式、卸载语义和七条验收条件。
- done · 执行 Rust 测试、Clippy 和前端构建基线。Tauri 开发版已在改动前编译并启动。
- done · 通过本地服务接口登记并管理模型包，将已装模型包接入现有推理流程。
- done · 在左侧工具栏加入插件管理弹窗，补充画布模型选择。
- done · 整理 Tauri 实机验证及入门说明。
- done · 运行完整回归并核对各条验收记录。

## ATTEMPT LOG

- 验证日志写入 Git 忽略的 `target/`。基线日志为 `plugin-manager-baseline-rust.log`、`plugin-manager-baseline-clippy.log` 和 `plugin-manager-baseline-ui.log`。
- 原后端红证据 · 插件集成测试断言列表返回 200，实际 `HTTP/1.1 404 Not Found`。EXIT=101，nonce 174894413。
- Tauri 构建尝试 1 · 旧桌面进程占用可执行文件。构建报 `拒绝访问。 (os error 5)`，nonce 825718153。正常退出旧窗口后复跑通过，nonce 1878110845。
- 桌面脚本修正 · GPU 模型节点文本从 `textContent` 读取，页面重载后等待新文档，关闭后等弹窗卸载。第一阶段重跑通过，nonce 1787574018。
- 桌面脚本修正 · 为画布输入显式启用 DevTools Page 域后使用应用原有 DOM 渲染模式。首轮已验证模型包生成 PNG，后续错误来自仅按按钮文本检查启停，已改为直接等待提交按钮的禁用状态。
- 损坏登记的红证据 · `malformed_plugin_registry_does_not_block_existing_app_routes` 在启动断言失败，报 `cannot read plugin registry`。EXIT=101，nonce 444764404。修复后同一测试通过，集成测试 nonce 1739841810。
- 最终反向验证 · 在原提交源码快照上跑当前全部服务用例，原用例通过，新增用例分别在预期 200 和 503 的断言收到 404 和 400。1 通过 / 2 失败，Cargo EXIT=101，反向验证脚本 EXIT=0，nonce 577592511。

## 状态

DONE。已恢复正常 PlinthArc 窗口。窗口和本地监听同为 PID 23140，插件接口 HTTP 200，测试调试端口无监听。启动验收 nonce 512728951。

## 需求→证据矩阵

| AC | 结果 | 证据 |
| --- | --- | --- |
| AC-1 | ✅ | 桌面第一阶段 nonce 725001244。核对鼠标入口、键盘切换、Esc、关闭后焦点。 |
| AC-2 | ✅ | 桌面第一和第二阶段 nonce 725001244、52532879。安装的变体在重启后仍显示。 |
| AC-3 | ✅ | 桌面第一阶段 nonce 725001244。非法包和重复安装各显示错误，列表数量 0 → 1 → 1。 |
| AC-4 | ✅ | 桌面第二阶段 nonce 52532879。重启保留停用态，重新启用，确认后卸载，原清单和权重、历史记录仍在。 |
| AC-5 | ✅ | 桌面第二阶段 nonce 52532879。运行记录摘要等于所选插件摘要，测试版 sd-cli 收到同一变体的权重路径，PNG 下载返回 200。 |
| AC-6 | ✅ | 桌面第二阶段 nonce 52532879。停用时 UI 禁止提交，停用或卸载后服务返回 409。集成测试 nonce 1739841810 覆盖清单修改和权重缺失。 |
| AC-7 | ✅ | 桌面第一阶段 nonce 725001244。旧版草稿、设置、历史、添加节点均可用。第二阶段 nonce 52532879 验证内置模型生成。 |
| AC-8 | ✅ | 桌面第二阶段 nonce 52532879。旧历史复用恢复内置模型，原插件节点保留。 |
| AC-9 | ✅ | 实际 Tauri 进程测试使用 nonce 1565868262 的损坏登记，插件、设置、历史响应为 503 / 200 / 200，文件内容与输入逐字一致。 |

## 改动

- [左侧工具栏](ui/src/WorkflowToolbar.tsx) 加入插件管理入口，沿用现有工具栏图标按钮。
- [插件管理](ui/src/PluginManager.tsx) 和[样式](ui/src/PluginManager.css) 实现原生弹窗、搜索、管理操作和本地安装表单。
- [App](ui/src/App.tsx)、[工作流](ui/src/workflow.ts) 和[本地 API](ui/src/api.ts) 接上插件列表、模型节点选择、提交和历史复用，复用原设置和目录选择逻辑。
- [服务](src/server.rs)、[登记](src/plugins.rs)、[模块入口](src/lib.rs)、[模型校验](src/model.rs) 和 [sd-cli](src/sd_cli.rs) 实现登记持久化、可用性检查和生成绑定，保留旧版请求格式。
- [集成测试](tests/server.rs) 新增两项回归覆盖，既有测试未修改、未删除。
- [快速开始](docs/QUICKSTART.md) 补充安装、选模和卸载步骤，[实施笔记](implementation-notes.md) 记录设计和回灌。

## 基线与回归

| 检查 | 基线 | 改后 |
| --- | --- | --- |
| `pnpm --dir ui build`，`ui/package.json` 定义 TypeScript 和 Vite | nonce 1889964468，EXIT=0 | nonce 783993868，EXIT=0。gpucanvas 打包提示与基线相同。 |
| `cargo test --locked`，根 Cargo 包和 `tests/` | nonce 937263925，1 通过 / 0 失败，构建 19.69s | nonce 698348609，3 收集 / 3 通过 / 0 失败，测试 1.18s。 |
| `cargo clippy --locked --all-targets`，根 Cargo 包 | nonce 1948214371，EXIT=0 | nonce 1569349465，EXIT=0，源码无警告。 |
| `cargo build --locked --manifest-path ui/src-tauri/Cargo.toml`，桌面 Cargo 包 | nonce 1508240379，EXIT=0 | nonce 151800020，EXIT=0。 |

生成调用方面，Tauri 和独立 Web 服务共享 `LocalServer`，历史、设置和插件路由均通过服务集成测试。旧 CLI 仍调用原公开生成函数。Windows 用 Tauri 端验证旧模型和插件模型的生成，仓库原 CLI 测试在 Windows 的收集数为 0，改前和改后一致。日志及两阶段桌面脚本保存在 Git 忽略的 `target/verify/`。

## 未解决项与验证边界

验收项均有证据。生成路径用隔离的测试版 sd-cli 和微型包验证参数传递及 PNG 产物。真实 GPU 推理需本机配置实际引擎和权重，本轮未运行该硬件负载。

## DoD 核对

- D0 ✅ 预检输出 `PROBE_106658848_1796001527800`，实际构建和桌面取证都在 PlinthArc 工作目录。
- D1 ✅ 用户确认 AC-1 到 AC-7，AC-8 与 AC-9 按实施笔记回灌一次。
- D2 ✅ 本文「改动」和最终 Git 状态列出文件，另含本台账。
- D3 ✅ 基线与回归表记录 TypeScript、Vite、Clippy 和桌面构建。
- D4 ✅ 矩阵每条引用独立证据。夹具 nonce 1565868262 从输入出现在安装列表、sd-cli 回执和运行历史。
- D5 ✅ 两条新增测试的红绿及反向验证证据在尝试记录和集成用例中，最终反向验证 nonce 577592511。
- D6 ✅ 完整 Cargo 套件由 1 条增至 3 条，原有测试继续通过。
- D7 ✅ 执行无效清单、重复摘要、失效模型、旧历史复用和损坏登记。
- D8 ✅ 本文记录验收矩阵、文件范围、基线回归和验证边界。
- D9 ✅ AC-1 到 AC-9 均在矩阵逐条覆盖。

---

# MiniMax H3 原生兼容

## ASSUMPTIONS

- 本轮验收设备为用户当前的 Windows RTX 4070 Ti 12 GiB。仓库文档的 Linux RTX 4090 结论需独立验证。
- 首轮按架构文档使用 864×480、56 帧、24 fps。对照时明确记录冷进程、权重、采样配置和两边实际显存及主机内存。

## 状态

IN-PROGRESS。用户已确认文生视频、首帧图生视频、AC-1 到 AC-5，并允许取得官方引擎。Windows 诊断配置的两条 Tauri 链路均交付和播放，ComfyUI 同配置对照也已出片。对照的峰值采样存在缺口，架构正式尺寸和长片验证保持开放。

## H3 验收清单

| AC | 验收项 | 判据 | 平台 | 路径 | 来源 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| AC-1 | 登记并预检 H3 本地权重 | 实际加载所选组件，遇到缺件或摘要不符时给出明确错误 | desktop | happy / error | 用户确认 | OPEN |
| AC-2 | 本地文生视频 | 从 Tauri 提交，产出可播放、有音轨的 MP4，并核对尺寸、帧率和帧数 | desktop | happy | 用户确认 | OPEN |
| AC-3 | 本地首帧图生视频 | 选取本地图片后提交，核实该图片传入引擎，产出可播放的 MP4 | desktop | happy | 用户确认 | OPEN |
| AC-4 | 保留现有图片流程 | 旧草稿、图片生成和历史回放通过回归，视频失败时不发布半成品 | desktop | happy / error | 用户确认 | OPEN |
| AC-5 | 对比 ComfyUI | 用共同支持的权重配置、输入和输出规格测两边的耗时、峰值显存和内存 | desktop | happy | 用户确认 | OPEN |

## 步骤

- done · 对照 `docs/ARCHITECTURE.md`、`docs/SPEC.md`、`docs/PLAN.md`、`docs/UI-PLAN.md`。模式 ID 为 `video.text_to_video@1` 与 `video.image_to_video@1`，使用现有模型清单和原地登记。输入以资产 ID 绑定，媒体输出核对后发布。
- done · 获取并核对固定提交 `52491bd` 的 Windows CUDA 引擎，先用独立引擎生成有声视频诊断样片，再接入 Rust 和 Tauri。
- done · 校验本地模型文件与发布方摘要，登记同一组文件。独立首帧诊断确认图像条件进入引擎并出片。
- done · 接入 Rust 预检、运行、媒体资产与 Arc 视频节点。Tauri 构建通过。新旧路径的路由测试与已有图片桌面回归已执行，等待一轮整体验收。
- done · 在 Tauri 实机验收两种生成模式。
- done · 同权重和生成参数下，在已运行的 ComfyUI 采集文生对照。全量回归复跑，恢复用户正常 Tauri 窗口。

## 架构对照

- 模型仍使用规范中的 `model.json`。通过 `model_digest` 绑定各文件的 SHA-256 和大小，原地登记 F 盘组件，模型文件保持数据格式。[模型包与原地登记](docs/SPEC.md#1-模型包和版本)
- H3 采用结构化的 `model_digest`、`profile_id`、`operation`、`inputs` 与 `params`。首帧上传后用资产 ID 绑定，老版图片入口继续接受当前请求格式。[请求与交付](docs/SPEC.md#5-请求进度和交付)
- 按照固定引擎、一条任务一个独立子进程的执行边界。有声 AVI 经过封装和规格检查后再发布 MP4，同时记录设备、实际参数与耗时。[引擎执行](docs/ARCHITECTURE.md#3-第一个-pillar-采用-sd-cli)
- 界面复用当前画布、任务状态和历史。视频播放器在普通 DOM 中，产物读取支持 Range。[本机 API 与交付](docs/UI-PLAN.md#4-本机-api-与交付)
- 比测对齐实际采样时间表。已运行的原生诊断使用默认 `discrete`，ComfyUI 示例默认 `simple`，对照须配置等价时间表再采集数据。

## ATTEMPT LOG

- 本机当前 PlinthArc 仅支持单张 PNG。ComfyUI 有 H3 节点和 INT8 主模型组件，现有工作流的 32B 文本编码器缺失，原生备选包互用性以实际加载为准。
- 官方固定构建验收目录及冒烟日志位于被 Git 忽略的 `target/verify/h3-engine-52491bd/`。
- 官方 Windows CUDA 包与发行 SHA-256 一致（413198691 字节，nonce 1576182006）。引擎实报提交 `52491bd`，枚举到 `CUDA0 NVIDIA GeForce RTX 4070 Ti`（nonce 1387009538）。
- 主模型 SHA-256 与发布方一致，`MATCH_UPSTREAM=True`（nonce 1970089259）。
- 原生冒烟尝试 1 · 864×480、56 帧、24 fps、Euler 12 步。成功走过文本编码和进入采样。运行 403.14 秒后主动停止本次引擎，未产出视频。采样峰值总显存 11815 MiB，基线 4333 MiB，进程峰值工作集 7502 MiB（nonce 1796004178274349400）。不能据此判断推理完成耗时。
- 原生冒烟尝试 2 · 512×288、22 帧、24 fps、Euler 1 步。主机内存图缓存耗尽，报 `RAM graph capacity exceeded`，扩散第 34/54 段中止，EXIT=1。耗时 404.14 秒，总显存采样峰值 11649 MiB，进程峰值工作集 13914 MiB（nonce 1796004586609790200）。
- 原生冒烟尝试 3 · 使用同一权重和小样参数，依据上游后端说明改为磁盘按需加载，设 CUDA 受管预算 7 GiB。独立文生视频产生 512×288、22 个可解码帧、24 fps、AAC 双声道 MP4。引擎 511.85 秒，封装检查 1.10 秒，采样总显存峰值 11038 MiB，sd-cli 峰值工作集 1508 MiB（nonce 1796005069002553700）。
- 独立首帧图生使用同一小样参数，日志包含对应图片条件 `<Picture 1>`，原生引擎 909.21 秒。有声 MP4 通过复验，两段样片都是 512×288、22 个可解码帧、24 fps 和 32 kHz 双声道 AAC（首帧 nonce 1796005713145011000，媒体复验 nonce 1789198836）。首帧运行时权重登记同时读取模型盘，耗时不可用作双应用对照。
- 真实 CLI 对空目录登记返回 `cannot resolve H3 component diffusion_model`，登记索引未创建（nonce 1772808476）。
- Tauri 现有图片验证覆盖草稿、设置、旧图片和插件图片生成及回放（重启前 nonce 522163602，重启后 nonce 1937427653）。新 H3 节点从添加菜单可用，首帧上传得到 SHA-256 资产 ID 并可预览，缺少已登记模型时生成按钮禁用（nonce 808997539）。
- 在最终配置前增加 FFprobe、编码器和输出文件系统硬链接预检，Tauri 重建通过（nonce 1177236357）。
- 五个真实组件已通过发布摘要校验并原地登记，`model_digest` 为 `ddfe5281166d0d31a7d52d842d957d1e020229db1bc5658356293ed68d80970a`（nonce 583374328）。桌面 API 返回两种操作均可用，文生请求预检为 `{"ready":true}`（nonce 329060344）。
- 点击 Tauri 文生视频节点的生成按钮，受理记录 `1e405ed4-3e45-42ea-bd9b-46a8b343ece6` 明确使用 `video.text_to_video@1`，进入 `running`（nonce 1796007197658）。
- 同一 Tauri 记录已交付 H.264/双声道 AAC MP4，从节点打开历史并实际推进播放时钟。后端总耗时 630.641 秒，整卡峰值显存 11418 MiB（基线 2961 MiB），后端峰值工作集 1411 MiB（nonce 1796007195721595300）。
- 首次桌面首帧自动操作未提交。调试测得按钮中心在视口外，任务库只有已成功的文生记录（启动 nonce 1337377383，DOM 探针 nonce 9238081）。验收脚本改用应用的「适配工作流」再点击，真实首帧任务 `7ea2771e-fea0-4d6f-a674-a383b1c4470e` 已受理并绑定资产 `698f0b4610958e71e653847597cac00c44fbc4ea680e2dcf22a51e5eb6820665`（nonce 1796007916622）。
- 正在运行的 `sd-cli` 带 `-i first-frame.png`（nonce 1914994829），暂存首帧 SHA-256 与实际请求一致（nonce 1784560394）。已交付 512×288、22 帧、24 fps 的双声道 MP4，Tauri 历史实际播放。后端用时 323.580 秒，采样总显存峰值 10882 MiB，后端峰值工作集 1998 MiB（nonce 1796007915258261700）。单次首帧用时受文件缓存状态影响。
- ComfyUI 同权重文生对照已受理，任务 ID `4ca72ecd-4e92-41cd-9fa4-74a598283b45`（nonce 1796008244473642100）。
- 对照监控第一次 `nvidia-smi` 单次查询超过 5 秒，包装命令退出 1（nonce 1021911395）；本机 API 仍显示原任务在跑。恢复监控同一任务，缺失区间的显存及工作集峰值仅按观测下限报告。
- ComfyUI 后端完成时间 551.493 秒，整卡显存观测峰值至少 11455 MiB（基线 2902 MiB），进程 RSS 至少 11443 MiB。ComfyUI 的产物同样为 H.264、512×288、22 个可解码帧、24 fps 和 32 kHz 双声道 AAC（nonce 1826776432，三个产物同命令复查 nonce 205189485）。

## H3 验收矩阵

| 需求 | 结果 | 核对证据 |
| --- | --- | --- |
| AC-1 登记并预检 H3 本地权重 | 诊断档通过 | 真权重登记 `583374328`，缺件 `1772808476`，桌面预检 `329060344` |
| AC-2 本地文生视频 | 诊断档通过 | Tauri 点击、播放、MP4 回执 `1796007195721595300`，解码复验 `205189485` |
| AC-3 本地首帧图生视频 | 诊断档通过 | 引擎首帧实参 `1914994829`、暂存图片摘要 `1784560394`、播放与结果 `1796007915258261700` |
| AC-4 保留现有图片流程 | 通过 | 既有图片两轮桌面测试 `522163602`、`1937427653`，失败资产不可读取和全量工具测试 `58930203` |
| AC-5 对比 ComfyUI | 双方出片，ComfyUI 峰值有部分遗漏 | PlinthArc T2 回执 `1796007195721595300`，ComfyUI 原任务回执 `1826776432`，同规格核验 `205189485` |
| AC-6 复核架构文档的正式短片尺寸和长片 | 未覆盖 | `864×480` 首次尝试没有产物（nonce 1796004178274349400）。Windows 12 GiB 诊断档的结果记录在上方。 |

## H3 回归与重启

- Rust `cargo test --locked` 从基线 3 通过、0 失败到 6 通过、0 失败，末次 1.41 秒（基线 nonce 2010597161，复跑 nonce 58930203）。H3 新增 Windows 子进程回收用例和两条 HTTP 集成用例。H3 没有删除既有测试。
- `pnpm --dir ui build` 覆盖 `tsc --noEmit && vite build`，原有 GPUCanvas 打包提示出现一次，改前与改后均返回 0（nonce 242563792、539109399）。`cargo fmt --check`、`cargo clippy --locked --all-targets` 和 `git diff --check` 返回 0（nonce 1116036184）。
- Tauri 在最新工作树重建（nonce 348876144）。正常用户窗口已恢复，模型可用，两条已交付历史在重启后都成功返回 HTTP 206 的 16 字节响应（nonce 172878078）。
- 本轮单次对照的工作集是进程 RSS。显存是整卡总量，带入系统和常驻应用的基线占用。文件缓存与后端实现未做冷暖归一化。诊断配置没有用于认证画质或多步正式尺寸性能。
- Hindsight 项目事实已同步提炼，返回 5 个记忆 ID（nonce 684460544）。

## H3 验收核对

- D0/D1：用户确认的原清单与本机独立引擎证据见上文。D2：`src/h3.rs`、`src/h3_model.rs`、`src/h3_routes.rs` 与 `src/server.rs`、`src/model.rs`、`src/main.rs`、`src/lib.rs` 承接运行、模型清单与 API；`ui/src/H3VideoNode.tsx`、`ui/src/App.tsx`、`ui/src/workflow.ts`、画布菜单、节点样式与图层承接交互；`tests/h3_server.rs` 回归新旧接口。使用说明见 `docs/QUICKSTART.md`。
- D3/D5/D6：以回归段的 Rust、TypeScript、构建及测试命令为证，未见新增失败。D4/D7：按矩阵运行两条模式、缺件、非法请求和失败资产读取。D8：本节与上方证据是验收记录。D9：ComfyUI 峰值缺口和正式规格尚未覆盖，因此整体标为 IN-PROGRESS。
