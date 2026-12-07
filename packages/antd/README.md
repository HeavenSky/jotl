# @jotl/antd

**English** · [简体中文](./zh/README.md)

Render Jotl forms with Ant Design components: one registry swaps the native widgets of @jotl/form for antd.

`@jotl/antd` is for apps already built on Ant Design that render forms from JSON Schema with [`@jotl/form`](../form/README.md). Instead of mapping every field type to an antd component yourself, you pass one registry to `JotlForm`: labels become `Form.Item`, numbers `InputNumber`, enums `Select` or `Radio.Group`, dates `DatePicker`. Names without an antd implementation keep the native widget, so every schema still renders completely, and the `JotlForm` API stays the same.

## See the difference

Pass the registry to an existing `JotlForm` to render a plain string field such as `Name` as an antd `Input` inside `Form.Item`.

```tsx
import dayjs from "dayjs";
import { createAntdRegistry } from "@jotl/antd";
import { JotlForm } from "@jotl/form";

const registry = createAntdRegistry({ dayjs });

<JotlForm schema={schema} registry={registry} />;
```

## Switch an existing form to antd

In a React 18 or 19 project with antd 5 or 6, install the registry.

```sh
pnpm add @jotl/antd dayjs
```

Create the registry once at module scope and pass it to your form as shown above. See [Ant Design integration](../../docs/integration.md#use-ant-design-widgets) to try it with the shared profile schema and the read-only view.

## What you get

The Ant Design widgets use the same schema values as the rest of the form.

- **Antd look without per-field wiring.** Twenty-one built-in widget names (twenty-four with `dayjs`), from `form` and `field` to `select` and `color`, render with antd components; see [Which widgets use antd](docs/coverage.md).
- **Nothing breaks for the rest.** Names without an antd version (`money`, `kv`, `json` and others) resolve to the native widgets of `@jotl/form` through the parent registry.
- **Dates in your dayjs.** Pass the `dayjs` antd already uses and `date`, `time` and `datetime` read and write in the schema's storage format; leave it out and they fall back to native date inputs.
- **Mix and override.** `antdWidgets()` and `registerAntdWidgets()` add the antd widgets to any registry, and each component is exported for registration under other names.

## When to use something else

Use the default widgets of `@jotl/form` if your app is not on Ant Design or runs React 16 or 17: this package needs React 18 or 19 and antd 5 or 6. For another component library, register your own widgets as described in [Replace and register widgets](../form/docs/custom-widgets.md).

## Read more

- [Guide index](docs/README.md): coverage table, language and styles.
- [`@jotl/form`](../form/README.md): the form component, nested, fallbacks and the widget contract.

## License

[MIT](../../LICENSE)
