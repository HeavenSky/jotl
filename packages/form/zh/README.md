# @jotl/form

[English](../README.md) · **简体中文**

包页与市场页只显示英文版。

直接按 JSON Schema 渲染带校验的 React 表单，用哪个 widget、怎么排版都写在 schema 里。

`@jotl/form` 提供一个组件 `JotlForm`，把 JSON Schema 2020-12 文档变成能用的表单：输入框、必填标记、默认值、校验提示和提交一应俱全。它面向已经用 JSON Schema（或用 [Jotl](../../core/zh/README.md) 编写）描述数据的 React 开发者，省去手写表单再与 schema 保持同步的工作。widget 选择、排版、显示条件和标签写在 schema 的 `x-ui` 关键字里，不需要另一份 UI 配置文件；嵌套数据每层一页，层级很深的配置对象也能顺手编辑。

## 看看渲染结果

这个表单会显示预填了 `Ada` 的必填文本字段 `Name`，以及提交和重置按钮。

```tsx
import { JotlForm } from "@jotl/form";
import "@jotl/form/style.css";

export default function App() {
	return (
		<JotlForm
			schema={{
				type: "object",
				properties: { name: { type: "string", title: "Name", default: "Ada" } },
				required: ["name"],
			}}
		/>
	);
}
```

## 把表单跑起来

在已有的 React 应用中安装渲染器。

```sh
pnpm add @jotl/form
```

将示例保存为 `src/App.tsx`，在应用中打开表单。支持的 React 版本见[兼容性说明](docs/react-compat.md)。要生成共享 schema 并用于编辑与只读展示，见[应用接入指南](../../../zh/docs/integration.md#生成并共享-schema)。

## 能得到什么

上传字段与其他控件一样，通过同一份表单状态提供字段值。

- **一份 schema 驱动整个表单。** widget 名、分组、`tabs` 或 `grid` 布局、`visibleIf` 条件和入口摘要都写在 `x-ui` 里，紧挨着它描述的数据；默认值与校验经 `@jotl/data` 取自同一份 schema。见[控制表单数据与校验](docs/form-state.md)。
- **深层数据也能找得到。** 对象、数组和字典各自打开为一页，带面包屑和逐层错误数；也可以改成单页展开加折叠面板。见[浏览嵌套数据](docs/nested.md)。
- **只换一个 widget，其余照旧。** 把自己的组件登记到 `switch` 这类内置名下，用 [`@jotl/antd`](../../antd/zh/README.md) 换成 Ant Design，或加载 schema 声明的模块 widget。见[替换与登记 widget](docs/custom-widgets.md)。
- **不会白屏。** 渲染报错的 widget 依次换成下一个候选，最后落到 JSON 编辑框，每次降级都经 `onDegrade` 上报。见[排查 widget 降级](docs/fallbacks.md)。
- **容易接入现有应用。** 样式可选，并放在 cascade layer 中，宿主 CSS 可直接覆盖；Tailwind v4 宿主可以用自己的主题编译；不依赖 UI 框架的规划器 `@jotl/form/core` 可用来为其他框架写渲染器。见[表单样式](docs/styling.md)和[用 `@jotl/form/core` 实现渲染器](docs/core.md)。

## 不适合的场景

widget 是 React DOM 组件：在 Vue、Svelte 或 React Native 中只能用 `@jotl/form/core` 的规划器，widget 要自己写。输入必须是 JSON Schema 2020-12；旧版 draft 与 OpenAPI schema 先用 [`@jotl/convert`](../../convert/zh/README.md) 转换。已知限制与绕过办法见[已知限制](docs/known-limitations.md)。

## 延伸阅读

- [guide 索引](docs/README.md)：本包全部任务页。
- [`x-ui` 规范](../../../zh/docs/spec/x-ui.md)：字段、合并顺序、内置 widget 名与各层 props。
- [原生 HTML 默认 widget 规范](../../../zh/docs/spec/html-widgets.md)：默认 widget 表与行为约定。
- [`@jotl/core`](../../core/zh/README.md) 介绍如何用 Jotl 编写 schema，[`@jotl/data`](../../data/zh/README.md) 负责默认值、校验与 Mock 数据。

## 许可证

[MIT](../../../LICENSE)
