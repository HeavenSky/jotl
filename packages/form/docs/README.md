# @jotl/form guides

**English** · [简体中文](../zh/docs/README.md)

To install the renderer and run your first form, follow the [application integration guide](../../../docs/integration.md#render-an-edit-form-and-a-detail-view).

| You want to                                                                                                                     | Read                                                     |
| ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Choose controlled or uncontrolled data, set validation timing, call `validate()` or `reset()`                                   | [Control form data and validation](form-state.md)        |
| Show nested objects and arrays one level per page, sync the page with your router, or expand everything with collapsible panels | [Navigate nested data](nested.md)                        |
| Replace a default widget with your own component, or pass upload and rich-text adapters                                         | [Replace and register widgets](custom-widgets.md)        |
| Write a widget component and know which props each level receives                                                               | [Write a widget](widget-contract.md)                     |
| Load widgets from modules declared in the schema                                                                                | [Load widgets declared in the schema](schema-modules.md) |
| Know what each default HTML widget renders and how it behaves                                                                   | [Default HTML widgets](default-widgets.md)               |
| Include the stylesheet, reskin with `--jotl-*` variables, or compile with your Tailwind v4 build                                | [Style the form](styling.md)                             |
| Regenerate `style.css` after changing widget classes and check it in a browser                                                  | [Regenerate and verify style.css](style-maintenance.md)  |
| Show widget text and validation messages in English or Chinese                                                                  | [Set the form language](locale.md)                       |
| Find out why a field did not get the widget you expected                                                                        | [Debug widget fallbacks](fallbacks.md)                   |
| Use the form with React 16.8, 17, 18 or 19                                                                                      | [React version compatibility](react-compat.md)           |
| Check known limitations and their workarounds before you rely on a behavior                                                     | [Known limitations](known-limitations.md)                |
| Build a renderer or widget package for another UI framework, or query widgets from a tool                                       | [Build a renderer with `@jotl/form/core`](core.md)       |
