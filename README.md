# Jotl

**English** · [简体中文](./zh/README.md)

Write one data contract for JSON validation, TypeScript types, and form rendering. Jotl gives teams that maintain API schemas and configuration forms a compact source file in place of hand-editing nested JSON and keeping separate form definitions in sync.

## Compile your first schema

With Node.js 22 or later and pnpm, compile a one-field Jotl schema to a TypeScript declaration.

```sh
printf '%s\n' 'Profile: { name: string }' | pnpm dlx @jotl/cli compile - --to ts
```

The output includes this interface.

```ts
export interface Profile {
	name: string;
}
```

## Use one data contract across your app

- Share the generated JSON Schema 2020-12 between your form and backend validator.
- Use the same schema for React editing and read-only detail views.
- Bring an existing JSON Schema into the app and add UI hints where you need them.

Follow the [application integration guide](docs/integration.md) for the full example from schema generation to rendering and validation.

- [Documentation index](docs/README.md)
- [Changelog](CHANGELOG.md)
- [MIT license](LICENSE)
