<h1 align="center">
  <a href="https://github.com/aletheics/orava"><img src="build/icons/512x512.png" alt="Orava" width="64" valign="middle" /></a> Orava
</h1>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-08C?style=flat" alt="许可证：MIT" />
  <img src="https://img.shields.io/badge/Node.js-22.16%2B-339933?style=flat&amp;logo=nodedotjs&amp;logoColor=white" alt="需要 Node.js 22.16 或更高版本" />
  <img src="https://img.shields.io/badge/Electron-44-47848F?style=flat&amp;logo=electron&amp;logoColor=white" alt="基于 Electron 构建" />
  <img src="https://img.shields.io/badge/PRs-welcome-08C?style=flat" alt="欢迎提交 Pull Request" />
</p>

<p align="center">
  <sub><a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></sub>
</p>

<h2 align="center">从 Agent 输出到可批准的结果。</h2>

<p align="center">
  Orava 是一个本地优先的桌面工作台，用来运行、对比和审阅编码 Agent 的工作。<br />
  目标、项目、每次运行、交接内容和最终决定，都放在一个安静的工作空间里。
</p>

<p align="center">
  <strong>目标</strong> → <strong>运行</strong> → <strong>对比</strong> → <strong>交接</strong> → <strong>审阅</strong> → <strong>批准</strong>
</p>

大多数 Agent 工具让发起对话变得很简单，但复杂工作仍然需要规划、交接、审阅，以及一份可追溯的过程记录。Orava 把这些步骤收进同一个桌面工作台，而不是让它们散落在终端、笔记和聊天记录里。

## 功能

<table>
<tr>
<td width="30%" valign="top"><strong>任务优先的工作流</strong></td>
<td>目标、项目、模式、Agent 运行、交接文本、批准状态和导出结果都归属于同一条任务记录。任务是根对象，对话只是任务中的一种活动。</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>单独运行、并行对比、交接复核</strong></td>
<td>可以只运行一个 Agent，也可以把同一任务同时发给两个 Agent 对比，或把结果连同可编辑的交接提示词交给独立的审阅者。</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>基于证据的审阅</strong></td>
<td>输出、工具调用、耗时、失败状态和下一步决定集中在一个审阅面板里，让你依据证据判断结果，而不是靠猜。</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>本地优先的持久化</strong></td>
<td>任务历史保存在本地 SQLite 数据库中。应用重启时，原先处于运行状态的运行会被恢复为已停止，不会假装仍在进行。</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>受控的连接器</strong></td>
<td>Claude Code 和 Codex 在受监督的 utility 进程中启动，默认只读，并带有超时和终止处理。</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>克制的桌面界面</strong></td>
<td>紧凑的项目侧栏、居中的任务输入框、纸张式工作区和可折叠的审阅面板，支持浅色/深色主题以及简体中文/英文界面。</td>
</tr>
</table>

**还有这些：**

- **批准与导出**：批准等待审阅的任务，并把任务记录导出为 JSON。
- **重试、停止与继续**：停止正在运行的任务，重试失败的任务；并行运行中部分失败时保留已有结果，而不是阻塞整个任务。
- **默认只读**：Claude Code 以计划模式启动，仅开放 `Read,Glob,Grep`；Codex 以 `--sandbox read-only` 启动。
- **单次授权**：在输入框切换本机模型和推理强度。「请求批准」可选择只读或允许本轮编辑项目。「完全访问权限」需单独确认，可执行命令并修改项目外的文件。并行对比保持只读。
- 每轮最多 6 项附件，文本共 128 KiB，图片共 12 MiB。
- **可信项目提示**：Orava 会提醒你，所选 CLI 可能把任务和项目内容发送给对应服务商，并可能产生费用。
- **外观与语言**：可随时切换浅色、深色或跟随系统，以及英文和简体中文。

## 支持的 Agent

Orava 是图形界面与编排层，本身不实现模型；它启动的是你本机已经安装好的 Agent CLI。

<p>
  <kbd>Claude Code</kbd> &nbsp;
  <kbd>Codex</kbd> &nbsp;
  <kbd>+ 你自行添加的连接器</kbd>
</p>

| Agent           | Orava 如何运行它                                                                                | 默认安全策略   |
| --------------- | ----------------------------------------------------------------------------------------------- | -------------- |
| **Claude Code** | `claude -p --verbose --output-format stream-json --include-partial-messages --no-session-persistence --permission-mode plan --tools Read,Glob,Grep` | 只读计划模式。 |
| **Codex**       | `codex exec --sandbox read-only --skip-git-repo-check --ephemeral --json -`，提示词通过标准输入写入。       | 只读沙箱。     |

Orava 会在 `PATH` 和常见本地 bin 目录中查找 `claude` 与 `codex`。需要时可以指定路径覆盖：

```powershell
$env:ORAVA_CLAUDE_PATH = 'C:\tools\claude.exe'
$env:ORAVA_CODEX_PATH = 'C:\tools\codex.exe'
```

> **只选择你信任的项目。** 提示词和项目内容可能会发送给所选 CLI 对应的服务商，并可能产生相应费用。

## 快速开始

环境要求：Node.js 22.16 或更高版本，以及 npm（也可以使用 pnpm）。

```bash
npm install
npm run dev
```

创建第一个任务：

1. 在终端安装并登录 Claude Code 或 Codex，然后在 Orava 中添加或选择项目文件夹。
2. 输入一个目标，例如 `梳理这个项目的架构`。
3. 选择 **单独运行**、**并行对比** 或 **交接复核**（英文界面为 Solo / Compare / Handoff）。
4. 开始任务，然后从任务列表中打开结果。
5. 在输入框中修改交接提示词或审阅提示词。
6. 批准任务，或者导出它的 JSON 记录。

### 构建与检查

```bash
npm run build            # 类型检查，并构建主进程、preload 和渲染进程产物
npm run dist:win         # 打包未压缩的 Windows 应用目录
```

```bash
npm run format:check
npm run typecheck
npm test
npm run architecture:check
npm run build
```

| 命令              | 用途                                                 |
| ----------------- | ---------------------------------------------------- |
| `npm run dev`     | 以热更新模式启动 Electron 应用。                     |
| `npm run preview` | 预览生产构建。                                       |
| `npm run lint`    | 运行架构检查和 TypeScript 类型检查。                 |
| `npm run smoke`   | 在临时 Electron 配置中离线验证中断恢复、批准、重启与 JSON 导出。 |
| `npm test`        | 使用 `tsx --test` 运行领域测试。                     |

### 验证本机 Agent

在 Windows 上，`npm run dist:win` 会复用已安装的 Windows 版 Electron，生成 `dist/win-unpacked/Orava.exe`。请保留整个目录。运行 `npm run test:packaged` 可验证打包版启动和 CLI 检测。追加 `-- --live` 可通过附件确认窗口验证只读并行对比，测试会向两家服务商发送合成附件，可能产生费用。

构建后运行 `npm run test:ui`，在临时工作区检查输入框。运行 `npm run test:live` 可在本机检查 CLI 识别情况。检测到程序不代表账号已登录或有权使用当前模型。

如需验证真实回复，请先在 CLI 登录，再运行 `npm run test:live -- --live`。测试会在隔离的临时工作区启动 Electron，以只读模式将生成的文本文件和图片发给两个已配置的服务商，可能产生费用。可在命令末尾追加 `codex` 或 `claude`，只测试其中一个。

## 架构

```text
Electron 主进程
  ├─ BrowserWindow、原生对话框、受信任 IPC、Agent host 监督
  └─ 沙箱化的 preload

渲染进程
  ├─ 任务输入框、侧栏、任务列表、审阅和设置
  └─ 任务状态的本地缓存视图

Agent host
  ├─ SQLite 持久化与状态流转
  ├─ Claude Code 连接器
  └─ Codex 连接器
```

通过「+」可添加文本、图片、文件夹结构、项目产物、窗口截图或文件提及，也可选择快捷命令、委派和独立旁聊。粘贴同名图片时会自动编号。文件提及会在消息中插入项目相对路径。确认后附件会传给所选 CLI 及其服务商，并行对比时双方都会收到。附件记录只保留名称和大小，回复中可能引用内容。

IPC 动作会先在共享契约中校验，再在主进程边界再次校验。preload 暴露 `send`、`subscribe` 和 `pick`。Agent 进程运行在 utility host 中，使用 `shell: false`，并带有超时和终止处理。渲染进程启用 `sandbox: true`、`contextIsolation: true` 和 `nodeIntegration: false`。外部导航、新窗口和权限请求默认被阻止。

详细文档：

- [架构说明](docs/ARCHITECTURE.md)
- [连接器契约](docs/CONNECTORS.md)
- [产品方向与规划](docs/ORAVA_STRATEGY.md)
- [English contributing guide](CONTRIBUTING.md)
- [中文贡献指南](CONTRIBUTING.zh-CN.md)
- [安全策略](SECURITY.md)
- [Agent 协作说明](AGENTS.md)

## 项目结构

```text
src/main/          Electron 生命周期、原生对话框、IPC、host 监督
src/preload/       带类型的 contextBridge API
src/renderer/      React 界面、主题、本地化、任务审阅
src/shared/        领域契约、状态辅助函数、语言目录
src/agent-host/    SQLite 状态和 Agent 适配器
public/            提供给渲染进程的静态资源
scripts/           架构检查
tests/             领域测试和冒烟测试
docs/              架构、连接器和产品文档
build/             安装包资源与应用图标
```

本地 `references/` 目录存放调研资料，已被 Git 忽略。本地 `.claude/` 下的技能文件属于项目规范，同样被 Git 忽略。

## 路线图

### 0.1 — 工作流基础

- 任务工作台与任务持久化
- Claude Code 和 Codex 连接器
- 单独运行、并行对比和交接复核模式
- 批准与 JSON 导出
- 浅色/深色主题与简体中文/英文文案

### 0.2 — 证据与项目上下文

- 带源码位置的文件与 Diff 证据
- 分阶段预算、token 和耗时汇总
- 可显式编辑和删除的项目记忆
- 重试、停止与阶段回滚
- 更完善的连接器测试夹具与 GUI 冒烟覆盖

### 后续

- 浏览器与文档调研 Worker
- 远程开发主机
- 定时任务
- 团队工作区与审计记录
- 模板与连接器市场
- 移动端审批入口

## 社区与支持

- **问题与建议**：在 [GitHub](https://github.com/aletheics/orava/issues) 上提交 Issue。
- **安全**：请勿公开发布漏洞细节，遵循[安全策略](SECURITY.md)。
- **参与贡献**：提交 Pull Request 前请阅读 [中文贡献指南](CONTRIBUTING.zh-CN.md) 或 [CONTRIBUTING.md](CONTRIBUTING.md)。
- **参与本仓库开发的 Agent**：请阅读 [AGENTS.md](AGENTS.md)。

## 许可证

Orava 使用 MIT 许可证，详见 [LICENSE](LICENSE)。
