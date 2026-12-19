# Jotl Playground

**English** · [简体中文](./zh/README.md)

Write Jotl or import JSON Schema in your browser to see the form and generated code.

Use it to learn Jotl, try out a schema before you commit it, or reproduce a bug with a single source file. Compared with running the CLI and opening each output yourself, every edit is recompiled after you stop typing, errors point to the source line, and the form preview is rendered by `@jotl/form`, so you see the same UI your users will. The Playground is a private workspace app: it is not published to npm, and you run it from this repository.

## See every output of one source

Paste a one-field schema into the editor.

```jotl
Preferences: { enabled(Enabled): boolean[default: true] }
```

JSON Schema shows `"default": true`, TS output declares `enabled: boolean`, and Form preview shows the **Enabled** switch already on.

## Run it locally

After [installing and building the workspace](../../docs/integration.md#try-the-same-flow-in-playground), start the dev server from the repository root.

```sh
pnpm --filter @jotl/playground dev
```

Open the printed address and paste the example to see all three outputs.

## What you can do in it

- **Find mistakes at the exact line.** Errors appear in the diagnostics list and turn the line number red; clicking one selects the offending word. While the source has errors, the output keeps the last successful build and is marked "Stale".
- **Compare all outputs side by side.** The "JSON Schema", "TS output", "Form preview" and "Degrade debug" tabs show the schema, the TS declarations, the rendered form and, for each node, the widget used and any fallback.
- **Try the form the way users will.** Switch the layout between Nest and Flat, fill the form with defaults or Mock data, and watch "Current form data" update live. Image uploads stay in the browser as `blob:` URLs and send no network request.
- **Plug in your own widgets.** Register an ESM React component in the `jotl.config.json` tab, for example `{ "base": "integer", "module": "./widgets/rating.js", "export": "default" }`, then use it in the source as `score: Stars`. Details are in [Load your own widget modules](#load-your-own-widget-modules).
- **Start from working examples.** The example dropdown opens with `v1-showcase` (`src/examples/showcase.jotl`), followed by `widget-module`, `fengdie-demo` and every `packages/_shared/fixtures/*/source.jotl`. Your source is saved in the browser and restored after a reload, and the UI switches between 中文 and English.
- **Paste a fengdie DSL schema directly.** Fengdie editor syntax (`.schema`, and its `toJson` output, fengdie JSON schema, `.json`) is migrated to Jotl before compiling; see [Paste a fengdie DSL schema](#paste-a-fengdie-dsl-schema).

For a regular JSON Schema, paste the document or import it from a URL to preview the form and generate TypeScript and Jotl. See [Preview an existing JSON Schema](../../docs/integration.md#preview-an-existing-json-schema).

## Load your own widget modules

A widget module is an ESM React component that follows the field-level widget contract (`value`, `onChange`, `onBlur`, `props`, ...). You can register one in two places:

- In the `widgets` of the `jotl.config.json` tab on the left. The demo `Stars` (`./widgets/rating.js`) is registered by default.
- In the root entry metadata of the source, for example `Form: [widgets: {Rating: {base: 'integer', module: './widgets/rating.js'}}] {...}` (see the `widget-module` example). The preview then lists the module URLs it will load and run.

Relative URLs resolve against the page directory. The module's `import "react"` and `react/jsx-runtime` resolve, through the page's import map (`index.html`, with shims in `public/shims/`), to the Playground's own React. When a module fails to load, the field shows the error and a Retry button.

## Paste a fengdie DSL schema

You do not have to convert first: paste a fengdie DSL schema (the Fengdie editor syntax, or the JSON its `toJson` produces) into the source editor and the Playground migrates it to Jotl before compiling. The JSON Schema, TS output and form preview are all built from the migrated schema, so the form you see is the one your fengdie DSL schema produces.

- Migration warnings (`JOTL81xx`, for example a duplicate field) are listed with the "Migrate" stage and point at the exact line of the pasted source; click one to reveal it.
- Constructs Fengdie allows but Jotl cannot express are kept in `x-fengdie` and ignored by the form; the type and metadata mapping is documented in [the migration guide](../../packages/convert/docs/fengdie-migration.md).
- Regular Jotl source keeps compiling as before. An input is migrated only when it starts with a Fengdie type keyword (like `Object(标题)`), or is JSON with fengdieJson features; the `fengdie-demo` example shows a working sample.

## Build, preview and test

Run these at the repository root:

```sh
pnpm --filter @jotl/playground run build     # type check + production build, output in apps/playground/dist
pnpm --filter @jotl/playground preview       # preview the production build locally
pnpm --filter @jotl/playground test          # unit tests
```

- The production build uses relative asset paths, so `dist` works when deployed under any sub-path.
- Form styles are wired in the Tailwind-host way: `src/jotl.css` imports `@jotl/form/tailwind.css`, compiled by `@tailwindcss/vite`, which scans each package's `src` instead of using the precompiled `style.css`.
- If the production build fails with `typescript 被打包进了 …` ("typescript was bundled into …"), the TypeScript compiler has ended up in the output; check first whether something imports from `@jotl/convert/from-ts`.
- The dev server does not tree-shake, so its first load fetches the full `typescript` package and is slower than the production build, which does not contain it.
- New samples under `packages/_shared/fixtures/` are bundled at build time; rebuild or restart the dev server to see them in the dropdown.
- The source is stored under the `jotl-playground:source` key in `localStorage`. Clear it and reload to return to `v1-showcase`.

## Where it does not fit

The Playground edits one source file in one browser tab; it does not read your project files, and uploaded images exist only as `blob:` URLs in that tab. To compile files in a project use the [`jotl` CLI](../../packages/cli/README.md), and to edit with diagnostics in your editor use the [VS Code extension](../../packages/vscode/README.md).

## Further reading

- [Manual acceptance](./docs/acceptance.md): what to check in a real browser before a release
- [Jotl language spec](../../docs/spec/jotl.md) and [x-ui spec](../../docs/spec/x-ui.md)
- [Shared fixtures](../../packages/_shared/fixtures/README.md): the samples listed in the example dropdown

## License

[MIT](../../LICENSE)
