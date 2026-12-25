# CONTRIBUTING.zh-CN.md

感谢你参与 Orava。

## 开始之前

请先阅读 [AGENTS.md](./AGENTS.md)、[架构说明](docs/ARCHITECTURE.md) 和 `.claude/skills/` 中与改动相关的技能文件。一次改动只解决一个问题。新增依赖、连接器、进程边界或明显的界面方向前，先创建 Issue 讨论。

## 本地开发

需要 Node.js 22 或更高版本以及 npm。

```text
npm install
npm run dev
```

开发界面时优先使用确定性的 `demo` Agent，它不会访问网络或消耗模型额度。测试真实连接器时，可使用 `ORAVA_CLAUDE_PATH` 或 `ORAVA_CODEX_PATH` 指定 CLI。

## 提交前检查

```text
npm run format:check
npm run typecheck
npm test
npm run architecture:check
npm run build
```

界面改动需要检查浅色和深色主题、窄窗口和宽窗口、键盘焦点、长内容、空状态、错误状态、减少动画，以及真实演示任务。可见界面改动请在 PR 中附上前后截图。

## Pull Request

请使用专注的分支和 Conventional Commits 标题，例如 `feat(review): add evidence filtering` 或 `fix(host): stop a timed out run`。说明用户问题、实现方式、边界情况和验证结果。不要提交 `out/`、`dist/`、`.smoke/`、`references/` 或 `.claude/` 的生成内容。

PR 不得削弱 IPC 校验，不得把 Node API 暴露给渲染器，也不得绕过 Agent host。新增连接器需要在 [docs/CONNECTORS.md](docs/CONNECTORS.md) 记录命令、权限、认证、网络行为、输出事件和费用预期。

## 代码风格

项目使用 UTF-8、LF 换行、两个空格、单引号、无分号，目标行宽 100。优先使用职责清晰的小模块。所有用户可见文案放入语言目录，不要直接把中英文写在组件里。

## 许可证

Orava 使用 MIT 许可证。不要复制被忽略的 Kettu 参考目录中的源代码或资源。使用宽松许可证的第三方代码时保留原始声明并记录来源 URL。新增依赖前先检查许可证和维护状态。
