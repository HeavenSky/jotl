# @jotl/antd

[English](../README.md) · **简体中文**

包页与市场页只显示英文版。

用 Ant Design 组件渲染 Jotl 表单：一个注册表就把 @jotl/form 的原生 widget 换成 antd。

`@jotl/antd` 面向已经基于 Ant Design、并用 [`@jotl/form`](../../form/zh/README.md) 按 JSON Schema 渲染表单的应用。不必逐个字段类型去对应 antd 组件，只要把一个注册表传给 `JotlForm`：标签变成 `Form.Item`，数字用 `InputNumber`，枚举用 `Select` 或 `Radio.Group`，日期用 `DatePicker`。没有 antd 实现的名字保留原生 widget，任何 schema 都能完整渲染，`JotlForm` 的 API 不变。

## 看看有什么不同

给已有的 `JotlForm` 传入注册表后，`Name` 这类普通字符串字段会显示为 antd 的 `Input`，由 `Form.Item` 提供字段布局。

```tsx
import dayjs from "dayjs";
import { createAntdRegistry } from "@jotl/antd";
import { JotlForm } from "@jotl/form";

const registry = createAntdRegistry({ dayjs });

<JotlForm schema={schema} registry={registry} />;
```

## 把现有表单切到 antd

在使用 React 18 或 19、antd 5 或 6 的项目中安装注册表。

```sh
pnpm add @jotl/antd dayjs
```

按上面的示例在模块顶层创建一次注册表，再传给表单。要用共享的个人资料 schema 试用编辑和只读展示，见 [Ant Design 接入步骤](../../../zh/docs/integration.md#使用-ant-design-控件)。

## 能得到什么

Ant Design 控件和表单里的其他控件使用同一套 Schema 字段值。

- **不必逐字段接线就是 antd 外观。** 21 个内置 widget 名（传入 `dayjs` 时 24 个），从 `form`、`field` 到 `select`、`color`，都用 antd 组件渲染；见[哪些 widget 用 antd](docs/coverage.md)。
- **其余部分照常工作。** 没有 antd 版本的名字（`money`、`kv`、`json` 等）经父级注册表取 `@jotl/form` 的原生 widget。
- **日期用你自己的 dayjs。** 传入 antd 所用的 `dayjs`，`date`、`time`、`datetime` 按 schema 的存储格式读写；不传时回落到原生日期控件。
- **可混用，可覆盖。** `antdWidgets()` 与 `registerAntdWidgets()` 把 antd widget 加到任意注册表，各组件也单独导出，可登记到其他名字下。

## 不适合的场景

应用不用 Ant Design，或运行在 React 16、17 上时，用 `@jotl/form` 的默认 widget：本包要求 React 18 或 19、antd 5 或 6。换用其他组件库时，按[替换与登记 widget](../../form/zh/docs/custom-widgets.md)登记自己的 widget。

## 延伸阅读

- [guide 索引](docs/README.md)：覆盖表、语言与样式。
- [`@jotl/form`](../../form/zh/README.md)：表单组件、层级、降级与 widget 契约。

## 许可证

[MIT](../../../LICENSE)
