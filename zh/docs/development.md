# 开发指南

[English](../../docs/development.md) · **简体中文**

读完本页，你能从全新克隆的仓库跑通构建与测试，并知道仓库各部分放在哪里。前提是 Node 22 及以上，pnpm 版本以根 [`package.json`](../../package.json) 的 `packageManager` 为准。只想使用 Jotl 而不参与开发，请从 [README](../README.md) 开始。

## 从全新克隆跑通构建与测试

以下命令都在仓库根运行。

1. 按 lockfile 安装依赖：

    ```sh
    pnpm install --frozen-lockfile
    ```

2. 把固定版本的官方 JSON-Schema-Test-Suite 下载到 `vendor/json-schema-test-suite/`（不入库）。`@jotl/convert` 与 `@jotl/data` 的测试依赖它，缺少时这些测试失败；已是固定版本时重跑脚本会跳过下载。

    ```sh
    bash scripts/test/fetch-json-schema-test-suite.sh
    ```

3. 先检查仓库约定和发布脚本，再按依赖顺序构建、检查类型、测试各包和应用，最后运行包内专属检查：

    ```sh
    pnpm run check:repo
    pnpm run check:packages
    ```

推送到 main 或提交 PR 时，只有 `packages/`、`apps/` 下的非文档改动触发仓库检查和对应项目测试。修改 `packages/_shared` 的共享代码会测试全部项目。只改根配置或锁文件时，请手动运行 [CI](../../.github/workflows/ci.yml)，把 `target` 设为 `all` 或单个目录名（例如 `form`、`playground`）。

## 命令

- 只构建某个包和它的依赖：`pnpm --filter '@jotl/core...' run build`。随后用 `pnpm --filter @jotl/core test` 测试。
- 验证 React 兼容性：`pnpm --filter @jotl/form run test:compat`。
- 只检查代码和格式：`pnpm lint:check`、`pnpm fmt:check`。需要修复时依次执行 `pnpm lint`、`pnpm fmt`。
- 构建完成后用 `pnpm --filter @jotl/playground dev` 启动 [playground](../../apps/playground/zh/README.md)，或用 `pnpm --filter ./packages/vscode run package` [打包插件](../../packages/vscode/DEVELOPMENT.md)。

## 各部分的位置

包目录名即去掉 `@jotl/` 前缀的包名。

| 包                                               | 目录                       | 源码结构                                                                                                                                                                                      |
| ------------------------------------------------ | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@jotl/core`                                     | `packages/core`            | `src/schema/`：schema 与 `x-ui` 类型、`Result` 与诊断、JSON Pointer、数据能力接口；`src/syntax/`：Jotl 的解析、编译到 JSON Schema、打印回 Jotl 与格式化                                       |
| `@jotl/convert`                                  | `packages/convert`         | `src/ts/`：JSON Schema 与 TS 声明互转，TSDoc / ESLint 预设；`src/migrate/`：旧版 JSON Schema 与 OpenAPI 升级，凤蝶迁移。`tsToSchema` 依赖 `typescript`，从子路径 `@jotl/convert/from-ts` 导出 |
| `@jotl/data`                                     | `packages/data`            | 默认数据、校验、迁移与 Mock                                                                                                                                                                   |
| `@jotl/form`                                     | `packages/form`            | `src/react/`：React 渲染器；`src/html/`：原生 HTML widget 与样式；`src/core/`：与框架无关的 `x-ui` 解析、widget 注册与渲染规划，以 `@jotl/form/core` 导出                                     |
| `@jotl/antd`                                     | `packages/antd`            | `@jotl/form` 的 Ant Design widget                                                                                                                                                             |
| `@jotl/language-server`                          | `packages/language-server` | 语言服务（LSP）                                                                                                                                                                               |
| `vscode-jotl`（市场 ID `heavensky.vscode-jotl`） | `packages/vscode`          | VS Code 插件及其预览面板                                                                                                                                                                      |
| `@jotl/cli`                                      | `packages/cli`             | 命令行                                                                                                                                                                                        |
| `@jotl/playground`                               | `apps/playground`          | 浏览器 playground                                                                                                                                                                             |

其他目录：

- 对外契约：[Jotl 语法](spec/jotl.md)、[`x-ui`](spec/x-ui.md)、[原生 HTML widget](spec/html-widgets.md)、[关键字对照](spec/keyword-mapping.md)；中文版在 `zh/docs/spec/`
- [共享样例](../../packages/_shared/fixtures/zh/README.md)在 `packages/_shared/fixtures/`，读取工具在 `packages/_shared/test/`。
- 各包自行管理测试配置，按需继承 `packages/_shared/tsconfig.base.json`。仓库脚本按职责放在 `scripts/`，下载的测试集放在 `vendor/`，不提交。

## 发布

**推送 main 只运行检查，不发布。** 先更新包版本和该包 CHANGELOG，推送到 main。在同一提交上推送一个 `目录名@版本` 标签，例如 `core@1.2.3` 发布 `@jotl/core`，`core@1.3.0-beta.1` 发布到 next。本地先用 `TARGET=core pnpm run release:dry` 验证打包、安装、导入和 CLI 帮助。

不想自己打标签时，在 main 上手动运行 [Release](../../.github/workflows/npm-release.yml)。`targets` 填单个包目录、目录列表（如 `core,convert`）或 `all`（未打标签的版本）。默认只预演。取消 `dry_run` 后，工作流才会创建缺少的标签并按依赖顺序发布。`workspace:~` 会换成对应的版本范围，同批安装验证使用本次打出的归档。单独发布下游包时，上游版本必须已在 npm 可用。

默认情况下，目标提交在 main 上的成功 CI 必须覆盖每个待发布包。缺少的包可在同一提交上手动补跑。

仅在确认可以接受未通过 CI 的风险时，才从 main 手动勾选 `skip_ci`（默认关闭）。`targets` 必须指定单个版本，例如 `core@1.2.3`。已有标签绑定原提交；没有标签时，版本必须与 main 上的包清单一致。跳过 CI 不会关闭预演或产物校验。

工作流将产物和当前版本说明保存在 GitHub Release 草稿，渠道成功后公开。失败时重跑失败的任务，或在 main 手动运行并输入一个已有完整标签补发。补发按标签定位提交，复用已保存的附件。不要移动标签。

npm 通过 Trusted Publishing 发布。为每个包登记 `HeavenSky/jotl` 和 `npm-release.yml`，允许直接发布。插件使用 `vscode@1.2.3`（正式）或 `vscode@1.2.3-pre`（预览），清单版本只写数字，同一版本不可跨渠道。保留历史 `vscode-v*` 标签。Marketplace 需要 `VSCE_PAT`，配置 `OVSX_PAT` 后同时发布到 Open VSX。

## 待解决事项

问题反馈与待办跟踪见 [GitHub Issues](https://github.com/HeavenSky/jotl/issues)。
