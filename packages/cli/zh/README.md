# @jotl/cli

[English](../README.md) · **简体中文**

包页与市场页只显示英文版。

在终端或 CI 里把 Jotl 编译成 JSON Schema 与 TypeScript，校验 JSON 数据，迁移旧版 schema。

`jotl` 是 [Jotl](../../../zh/README.md) 的命令行工具；Jotl 是一门编译到 JSON Schema 2020-12 的简洁语言。它面向在仓库里维护表单或配置 schema、需要在脚本中构建、检查和校验它们的团队。不必再把 schema 生成器、TS 生成器和校验器串起来：一个工具同时读 Jotl、JSON Schema 与 TS 声明，每个问题都报成 `文件:行:列`，并以 `0`、`1`、`2` 退出，CI 可以直接据此判断。

## 看一次失败的校验

通过标准输入校验[个人资料示例](../../../zh/docs/integration.md#生成并共享-schema)中的 JSON 记录时，空的 `name` 会产生以下诊断。示例使用英语输出。

```text
-#/name JOTL4004 error: Name length should be at least 1
  -:1:2 location in the data file
-: failed
```

## 运行 CLI

用 Node.js 22 或更高版本及 pnpm，从标准输入编译一个布尔类型的 schema。

```sh
printf '%s\n' 'Flag: boolean' | pnpm dlx @jotl/cli compile -
```

输出中的 `Flag` 带有 `"type": "boolean"`。要在项目中安装 CLI 并生成文件，见[应用接入指南](../../../zh/docs/integration.md#生成并共享-schema)。要通过脚本校验记录，见[在 CI 中检查数据](../../../zh/docs/integration.md#在-ci-中检查数据)。

## 能做什么

- **Jotl、JSON Schema 2020-12 与 TS 声明之间任意互转。** `compile` 与 `convert` 输出到 stdout 或 `--out`；`--typia-tags` 让 TS 输出带 typia 类型标签。
- 在 CI 里拦下坏数据和坏 schema：`validate` 把每个错误定位到数据文件里，`check` 只报告 schema 的问题、不输出结果，`defaults` 打印 schema 隐含的默认数据。
- 把旧 schema 升上来：`migrate-schema` 把 draft-04 至 2019-09、OpenAPI 3.0 / 3.1 与 Swagger 2.0 的 Schema Object 升级到 2020-12，并把 fengdie DSL schema 转成 Jotl。
- 输出便于脚本解析：一条诊断一行，退出码固定，`-` 从 stdin 读入，用 `--lang` 或 `JOTL_LANG` 选择中文或英文输出。
- 用上项目自己的组件：编译 Jotl 的命令会读取最近的 `jotl.config.json`，与编辑器读的是同一个文件。

## 适用边界

替换源文件前，请同时检查迁移诊断和生成的 Schema。

`jotl` 只读 Jotl、JSON Schema 与 TS 文件，只校验 JSON 数据。要在编辑时实时检查和预览 Jotl，用 [VS Code 插件](../../vscode/zh/README.md)，或把[语言服务](../../language-server/zh/README.md)接进你的编辑器；要在应用内校验数据，直接调用 [`@jotl/data`](../../data/zh/README.md)，不要另起命令行进程。

## 进一步阅读

- [使用指南](docs/README.md)：全部命令与选项、`jotl.config.json`、输出格式、退出码，以及在代码中调用 `run`
- [Jotl 语法规范](../../../zh/docs/spec/jotl.md)
- `jotl --help` 与 `jotl <command> --help` 离线给出同样的参考

## 许可证

[MIT](../../../LICENSE)
