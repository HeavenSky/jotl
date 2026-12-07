# Jotl 文档

[English](../../docs/README.md) · **简体中文**

从[项目介绍与接入指南](integration.md)了解 Jotl，编译 schema、渲染 React 表单和只读详情，并在后端校验数据。

| 要做的事                                                                      | 阅读                                          |
| ----------------------------------------------------------------------------- | --------------------------------------------- |
| 编写、解析或生成 Jotl 源码：条目、内置组件、枚举、union、元数据键、条件、诊断 | [Jotl 语法规范](spec/jotl.md)                 |
| 读写 schema 中的 `x-ui`，控制布局与显示条件，或实现 widget                    | [`x-ui` 规范](spec/x-ui.md)                   |
| 实现或替换 `@jotl/form` 的原生 HTML 默认 widget                               | [原生 HTML 默认 widget](spec/html-widgets.md) |
| 对照同一字段在 Jotl、JSON Schema 与 TS 声明中的写法                           | [关键字对照](spec/keyword-mapping.md)         |
| 在本仓库构建、测试，或了解仓库结构                                            | [开发指南](development.md)                    |
