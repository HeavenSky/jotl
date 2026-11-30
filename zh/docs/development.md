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
    bash scripts/fetch-json-schema-test-suite.sh
    ```

3. 构建全部包到各自的 `dist/`：

    ```sh
    pnpm build
    ```

4. 运行全部测试：

    ```sh
    pnpm test
    ```

## 命令

| 命令                                          | 作用                                                                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`                                  | `tsc -b`：构建全部包到各自的 `dist/`                                                                                         |
| `pnpm test`                                   | 运行 `packages/*/test/` 与 `apps/*/test/` 下的全部用例                                                                       |
| `pnpm lint`                                   | 用 oxlint 做 lint 并自动修复；`pnpm lint:check` 只检查                                                                       |
| `pnpm fmt`                                    | 用 oxfmt 格式化；`pnpm fmt:check` 只检查。配置是仓库根目录的 `.oxfmtrc.json`                                                 |
| `pnpm check`                                  | lint、格式检查、构建、各包测试代码的类型检查（`typecheck:test`）、全部测试，最后生产构建 playground                          |
| `pnpm clean`                                  | 清除构建产物                                                                                                                 |
| `pnpm --filter @jotl/playground dev`          | 启动 playground 开发服务器，需先 `pnpm build`。详见 [playground README](../../apps/playground/zh/README.md)                  |
| `pnpm --filter ./packages/vscode run package` | 把 VS Code 插件打包为 vsix，需先 `pnpm build`。详见 [`packages/vscode/DEVELOPMENT.md`](../../packages/vscode/DEVELOPMENT.md) |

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

| 目录          | 内容                                                                                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/spec/`  | 对外契约：[Jotl 语法](spec/jotl.md)、[`x-ui`](spec/x-ui.md)、[原生 HTML widget](spec/html-widgets.md)、[关键字对照](spec/keyword-mapping.md)；中文版在 `zh/docs/spec/` |
| `fixtures/`   | 各包测试共用的样例与期望值，约定见 [fixtures/zh/README.md](../../fixtures/zh/README.md)                                                                                |
| `test-utils/` | 测试读取样例的工具                                                                                                                                                     |
| `scripts/`    | 仓库脚本                                                                                                                                                               |
| `vendor/`     | JSON-Schema-Test-Suite 的下载位置，不入库                                                                                                                              |

## 发布

**改版本号并推送到 `main`，其余自动完成。** 推送到 `main` 且改动了 `packages/*/package.json` 时，`.github/workflows/npm-release.yml` 按依赖顺序发布 npm 上还没有的版本，并为每个包推送 `<包目录名>@<版本>` 标签。随后调度 `.github/workflows/vscode-release.yml`，有 GitHub Release 的 VSIX 时直接复用，并在发布前检查各已配置市场。在 `main` 上手动运行 npm-release 并把 `packages` 填为 `all` 效果相同。勾选 `dry_run` 时只构建并做冒烟测试。

单个包仍可推送各自的标签单独发布：`<包目录名>@<版本>` 经 `.github/workflows/npm-release.yml` 发布 `packages/<包目录名>`，`vscode-v<版本>` 经 `.github/workflows/vscode-release.yml` 发布插件。两者都会等标签所在提交的 CI 通过，并跳过已发布的版本（npm 包查 npm，插件查各个市场），所以失败后重跑是安全的。自上一个 `vscode-v*` 标签以来，打包进插件的源码有改动时，CI 会给出警告。插件在构建时把 `@jotl/language-server`、`@jotl/form` 及其依赖的工作区源码打进包里，运行时不从 npm 加载，所以发布 npm 包从不要求重发插件；想让插件用户拿到这些包的改动时再发插件。

按标签发布单个包：

1. 改该包 `package.json` 的 `version`，提交并推送到 `main`；这一步已经会发布它，只有自动运行被跳过或失败时才需要推标签。
2. 推送标签，以 `packages/core` 为例：

    ```sh
    git tag core@0.0.2 && git push origin core@0.0.2
    ```

包之间经 `workspace:~` 互相依赖，打包时写成 `~<依赖包当前版本>`（例如 `~0.0.2`，匹配 `>=0.0.2 <0.1.0`），所以依赖包发布补丁版本时不必重发依赖它的包。依赖方要用到新版本时先发布被依赖的包；有破坏性变更时升 minor 版本。发布前，工作流会在空目录里用 npm 安装打好的 tarball 及其 peer 依赖并导入入口，带 `bin` 的包还会运行一次 `--version`。这一步从 npm 安装 `@jotl/*` 依赖，所以依赖的版本还没发布时，发布会失败。

npm 发布走 Trusted Publishing，仓库里不存 npm token。每个包需要登记一次信任关系，新包要先手动发布一次才能登记。一次性登记全部包：第一个包做 2FA 时勾选「5 分钟内跳过两步验证」，其余包不再确认：

```sh
for f in packages/*/package.json; do
  name=$(node -p "const p=require('./$f'); p.private ? '' : p.name")
  [ -n "$name" ] && npm trust github "$name" --repo HeavenSky/jotl --file npm-release.yml --allow-publish --yes && sleep 2
done
```

插件 workflow 需要 secret `VSCE_PAT`（VS Code Marketplace）与 `OVSX_PAT`（Open VSX），缺哪个就跳过哪个市场。发布到 Open VSX 用钉死版本的 `ovsx`。

## 待解决事项

问题反馈与待办跟踪见 [GitHub Issues](https://github.com/HeavenSky/jotl/issues)。
