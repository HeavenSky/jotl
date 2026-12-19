# Jotl 项目介绍与接入

[English](../../docs/integration.md) · **简体中文**

使用 Node.js 22 或更高版本及 pnpm，跟着同一个个人资料示例生成共享 schema，在 React + TypeScript 项目中渲染编辑表单和只读详情，并在 Node.js 后端校验数据。

Jotl 是一门用于编写数据契约的简洁语言，适合描述接口数据、配置和表单。在独立的 `.jotl` 文件里定义字段、约束、默认值和界面提示，编译成 JSON Schema 2020-12 供校验和渲染。项目需要静态类型时，还可以生成 TypeScript 声明。

想先试用 CLI，可以[编译只有一个字段的 schema](../README.md#编译第一个-schema)。

从空目录开始时，可以用 Vite 创建 React + TypeScript 项目。先查看当前 Vite 版本所需的 Node.js 版本。 [Vite 快速开始](https://vite.dev/guide/#scaffolding-your-first-vite-project)

```sh
pnpm create vite my-form --template react-ts
cd my-form
pnpm install
```

## 生成并共享 schema

把 `.jotl` 源码放在仓库里维护，前端和后端共用编译出的 JSON Schema 2020-12。接口传输 JSON 记录，schema 定义记录必须满足的约束，`x-ui` 提供渲染提示。

1. 将下面的内容保存为前端项目根目录下的 `profile.jotl`。

    ```jotl
    Profile: [closed: true] {
      name(Name): string[minLength: 1, maxLength: 20]
      age(Age)?: integer[minimum: 0]
      visibility(Visibility): enum[default: 'private', widget: 'radio']{ private(Private) public(Public) }
    }
    ```

    姓名不能为空，可见范围必填，年龄可选。`closed: true` 会拒绝未声明的字段。表单用单选按钮呈现可见范围，初始数据缺少该字段时填入 `private`。

2. 安装 CLI，把 schema 生成到项目的 `src/` 目录。

    ```sh
    pnpm add -D @jotl/cli
    pnpm exec jotl compile profile.jotl --out src/profile.schema.json
    ```

    需要 TypeScript 声明时，从同一份源文件生成。

    ```sh
    pnpm exec jotl compile profile.jotl --to ts --out src/profile.d.ts
    ```

可以通过 workspace 包共享 `profile.schema.json`，也可以将生成的文件复制到后端构建产物。前后端部署时使用同一版 schema。需要在运行时接收 Jotl 源码时，见[在代码中编译 Jotl](../../packages/core/zh/docs/compile-and-print.md)。源码语法和生成规则见 [Jotl 语法规范](spec/jotl.md)和[关键字对照](spec/keyword-mapping.md)。

## 渲染编辑表单和只读详情

用同一个 `JotlForm` 组件渲染编辑表单和只读详情。开始前先[生成 `src/profile.schema.json`](#生成并共享-schema)。

1. 在 React 应用中安装渲染器。

    ```sh
    pnpm add @jotl/form
    ```

2. 将编辑表单和只读详情保存为 `src/App.tsx`。

3. 将页面样式保存为 `src/profile.css`。屏幕较窄时，两个面板自动排成一列。

    如果是为此示例新建的 Vite 项目，从 `src/main.tsx` 移除对 `./index.css` 的导入，取消模板页面的全局布局。Jotl 通过 `@jotl/form/style.css` 提供控件样式，页面布局由宿主应用负责。Playground 有自己的布局，并使用 Tailwind 编译 Jotl 控件样式。

4. 启动开发服务器。Vite 项目执行以下命令。

    ```sh
    pnpm dev
    ```

    清空姓名并提交，字段下方会出现错误。输入有效姓名后提交，只读详情会更新。详情使用只读控件，并隐藏提交和重置按钮。

`src/App.tsx`

```tsx
import { useState } from "react";
import { JotlForm, type JotlFormProps } from "@jotl/form";
import "@jotl/form/style.css";
import "./profile.css";
import profileSchema from "./profile.schema.json";

const schema = profileSchema as JotlFormProps["schema"];

export default function App() {
	const [profile, setProfile] = useState<unknown>({
		name: "Ada",
		age: 36,
		visibility: "private",
	});

	return (
		<main className="profile-page">
			<h1>Profile</h1>
			<div className="profile-panels">
				<section aria-labelledby="edit-profile">
					<h2 id="edit-profile">Edit profile</h2>
					<JotlForm
						schema={schema}
						nested={false}
						defaultValue={profile}
						onSubmit={setProfile}
					/>
				</section>
				<section aria-labelledby="saved-profile">
					<h2 id="saved-profile">Saved profile</h2>
					<JotlForm schema={schema} nested={false} value={profile} mode="view" />
				</section>
			</div>
		</main>
	);
}
```

类型断言告诉 TypeScript，导入的 JSON 是 CLI 生成的 schema。

`src/profile.css`

```css
.profile-page {
	box-sizing: border-box;
	max-width: 64rem;
	margin: 2rem auto;
	padding-inline: 1rem;
	font-family: system-ui, sans-serif;
	text-align: start;
}

.profile-page h1 {
	margin: 0 0 1.25rem;
}

.profile-panels {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
	gap: 1rem;
	align-items: start;
}

.profile-panels > section {
	min-width: 0;
	padding: 1rem;
	border: 1px solid var(--jotl-border, #d9d9d9);
	border-radius: 0.625rem;
}

.profile-panels h2 {
	margin: 0 0 1rem;
	font-size: 1.125rem;
}
```

接入业务接口时，在挂载表单前加载初始记录，在 `onSubmit` 中把 JSON 数据发给保存接口，再用接口返回的记录更新详情。

父组件需要控制编辑状态时，传入 `value` 和 `onChange`，例如在多条已加载的记录之间切换。新建时省略 `defaultValue`，让表单按 schema 默认值初始化。见[表单数据与校验](../../packages/form/zh/docs/form-state.md)和 [React 兼容性](../../packages/form/zh/docs/react-compat.md)。

设置 `locale="zh-CN"` 可切换控件文案和校验消息。字段标题和选项标签来自 schema。见[表单语言](../../packages/form/zh/docs/locale.md)和[表单样式](../../packages/form/zh/docs/styling.md)。

## 在后端校验数据

接口拿到解析后的请求体后，先校验再保存。开始前先[生成前后端共用的 schema](#生成并共享-schema)。

1. 在 Node.js 后端项目中安装 `@jotl/data`。

    ```sh
    pnpm add @jotl/data
    ```

2. 把生成的 `src/profile.schema.json` 复制到后端项目根目录，文件名为 `profile.schema.json`。

3. 将下面的校验器保存为 `check-profile.mjs`，与 `profile.schema.json` 放在同一个目录。

4. 在后端项目根目录运行下面的验证命令，用同一个校验器测试有效和无效数据。

`check-profile.mjs`

```js
import { validate } from "@jotl/data";
import schema from "./profile.schema.json" with { type: "json" };

export function checkProfile(body) {
	return validate(schema, body, { locale: "en" });
}
```

在后端项目根目录运行验证命令。

```sh
node --input-type=module <<'JS'
import { checkProfile } from "./check-profile.mjs";

console.log(checkProfile({ name: "Ada", age: 36, visibility: "private" }).value?.valid);
const result = checkProfile({ name: "", age: -1, visibility: "private" });
console.log(result.value?.valid);
for (const { code, location } of result.diagnostics) {
	console.log(code, location?.pointer);
}
JS
```

第一条记录输出 `true`。第二条输出 `false`，并报告 `/name` 上的 `JOTL4004` 和 `/age` 上的 `JOTL4003`。

仅在 `result.value?.valid === true` 时保存。数据无效时，接口可以返回客户端错误，并带上诊断中的 `code`、`message` 和 `location.pointer`，方便前端定位字段。

如果 `value` 为 `undefined`，说明校验无法执行，例如 schema 无效，应当按服务端错误处理。接口如果允许缺失字段并负责补齐默认值，需要在校验前显式调用 `fillDefaults`。见[数据校验](../../packages/data/zh/docs/validation.md)、[默认数据](../../packages/data/zh/docs/default-data.md)和[诊断代码](../../packages/data/zh/docs/diagnostic-codes.md)。

其他语言的后端可以用支持 JSON Schema 2020-12 的校验器读取同一份 schema，并按需启用格式校验。schema 用到 `x-decimals` 或 `x-decimalRange` 等 Jotl 扩展规则时，后端需要实现等价校验。显示条件等界面设置写在 `x-ui` 中，条件必填等数据约束写成 JSON Schema 校验规则。见[校验范围](../../packages/data/zh/docs/validation.md#检查范围)和 [`x-ui` 规范](spec/x-ui.md)。

### 在 CI 中检查数据

CLI 可以检查 schema 变更，也能用应用所用的 schema 校验 JSON 样例。先在前端项目根目录用一条有效记录试跑。

```sh
pnpm exec jotl check profile.jotl
printf '%s\n' '{"name":"Ada","age":36,"visibility":"private"}' | pnpm exec jotl validate src/profile.schema.json -
```

在 CI 中，断言有效样例的退出码为 `0`，预期不通过校验的样例退出码为 `1`。见 [CLI 命令](../../packages/cli/zh/docs/commands.md)和 [CLI 脚本与退出码](../../packages/cli/zh/docs/scripting.md)。

## 使用 Ant Design 控件

项目使用 React 18 或 19、antd 5 或 6 时，可以给同一组表单传入 Ant Design 注册表。如果用的是本指南中新建的 Vite 项目，先运行 `pnpm add antd@6`。

```sh
pnpm add @jotl/antd dayjs
```

在 `src/App.tsx` 中加入下面的导入，在组件外创建一次注册表，再给两个 `JotlForm` 都传入 `registry={registry}`。

```tsx
import dayjs from "dayjs";
import { createAntdRegistry } from "@jotl/antd";

const registry = createAntdRegistry({ dayjs });
```

保留表单样式，以覆盖回退到原生控件的字段和层级导航。控件对应关系见[控件覆盖范围](../../packages/antd/zh/docs/coverage.md)，antd 本身的语言和样式设置见[语言与样式](../../packages/antd/zh/docs/language-and-styles.md)。

## 接入已有 schema 或其他前端框架

已有 JSON Schema 2020-12 可以直接交给表单和校验器。要指定控件或布局，再补充 `x-ui`。旧版 JSON Schema 或 OpenAPI Schema Object 需要先升级。见 [schema 升级](../../packages/convert/zh/docs/upgrade.md)和[凤蝶 schema 迁移](../../packages/convert/zh/docs/fengdie-migration.md)。

在 Vue、Svelte 等其他框架中，可以用 `@jotl/form/core` 规划渲染，再用宿主框架实现组件。在 React 中需要自定义控件时，可以注册 widget，或提供文件上传等适配器。见[实现渲染器](../../packages/form/zh/docs/core.md)和[注册控件](../../packages/form/zh/docs/custom-widgets.md)。

### 预览已有 JSON Schema

用已有的 JSON Schema 查看表单、TypeScript 声明和生成的 Jotl 源码。预览可直接打开普通 JSON Schema，并将受支持的旧草案升级到 2020-12。

1. 在 Playground 中，把 JSON 粘贴到源码编辑器，或在 **JSON Schema URL** 中输入 HTTP(S) 地址并点「导入」。跨域导入需要源站通过 CORS 允许浏览器读取。从 HTTPS 页面导入时，也受浏览器的混合内容规则约束。
2. 在 VS Code 中打开 JSON 文件，执行 `Jotl: 打开预览`。使用链接时，执行 `Jotl: 从 URL 预览 JSON Schema`。插件会把下载的内容打开为未保存的 JSON 文档。
3. 切换表单、TS 和 Jotl 页签。需要复用 Jotl 源码时，点击该页签中的「复制」。

链接应直接返回 JSON。两个入口都支持通过 HTTP(S) 导入不超过 2 MiB 的单份文档。表单能解析 `#/$defs/Address` 这类文档内 JSON Pointer 引用。JSON 预览不会执行导入的 schema 声明的控件模块。

## 在 Playground 里试跑

接入应用前，可以先在 Jotl 仓库根目录启动 Playground，验证 schema 的效果。

```sh
pnpm install
pnpm --filter '@jotl/playground^...' run build
pnpm --filter @jotl/playground dev
```

打开终端输出的地址，粘贴 `profile.jotl` 的内容，查看 JSON Schema、TypeScript 和表单预览，观察输入和成功提交时的 JSON 数据。构建步骤会生成 Playground 使用的分包 `dist` 入口，修改分包源码后需要重新构建。更多示例、控件模块和生产构建见 [Playground README](../../apps/playground/zh/README.md)。

希望在编辑项目文件时看到诊断和实时预览，可以使用 [VS Code 插件](../../packages/vscode/zh/README.md)。其他编辑器见 [Jotl 语言服务](../../packages/language-server/zh/README.md)。更多主题见[文档索引](README.md)。
