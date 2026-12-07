# Jotl

[English](../README.md) · **简体中文**

用同一份数据契约校验 JSON、生成 TypeScript 类型并渲染表单。维护接口 schema 或配置表单时，用简洁的 Jotl 源文件描述字段和约束，省去手写多层 JSON、逐处同步表单定义的工作。

## 编译第一个 schema

用 Node.js 22 或更高版本及 pnpm，把只有一个字段的 Jotl schema 编译成 TypeScript 声明。

```sh
printf '%s\n' 'Profile: { name: string }' | pnpm dlx @jotl/cli compile - --to ts
```

输出中包含这个接口。

```ts
export interface Profile {
	name: string;
}
```

## 在应用中共用数据契约

- 让表单和后端校验共用生成的 JSON Schema 2020-12。
- 用同一份 schema 渲染 React 编辑表单和只读详情。
- 直接接入已有 JSON Schema，按需添加界面提示。

从生成 schema 到渲染与校验的完整示例，见[应用接入指南](docs/integration.md)。

- [文档索引](docs/README.md)
- [更新日志](CHANGELOG.md)
- [MIT 许可证](../LICENSE)
