# @jotl/data

**English** · [简体中文](./zh/README.md)

Generate defaults, validate, migrate and mock data from a JSON Schema 2020-12, with errors that name the field and say what is wrong.

`@jotl/data` is for apps and tools whose forms, configs or payloads are described by JSON Schema: it fills in initial data, checks user input, repairs data saved under an older schema, and produces test data. `@jotl/form` and the `jotl validate` and `jotl defaults` commands use it for the same work.

Compared with calling Ajv directly, each violation becomes one diagnostic with a stable code, a pointer into the data, and a message built from the field's `title`, in English or Chinese. Failed `anyOf` / `oneOf` branches do not flood the output, and `errorMessage` replaces any message you want to word yourself. Defaults, migration and mock data come from the same package, so one dependency covers the whole life of your data.

## Validate your first object

A missing required field produces a diagnostic that identifies the field. With Node.js 22 or later and pnpm, try it with an empty object.

1. Install the validator.

    ```sh
    pnpm add @jotl/data
    ```

2. Validate the empty object against a schema that requires `name`.

    ```sh
    node --input-type=module -e 'import { validate } from "@jotl/data"; const { code, location } = validate({ type: "object", required: ["name"] }, {}).diagnostics[0]; console.log(code, location.pointer)'
    ```

    The output is `JOTL4002 /name`.

To validate API requests with a schema shared with the frontend, see [backend validation](../../docs/integration.md#validate-on-the-backend) in the application integration guide.

## What you get

When a schema uses references, resolve them before relying on defaults or validating migrated data.

- **One readable error per violation.** A type mismatch hides other errors at the same place, a failed union reports one `JOTL4012` with the likely reason, and identical errors are merged.
- Defaults at the level you need: only explicit `default` values, every required field, or every field; `fillDefaults` completes existing data without overwriting anything.
- Safe migration of old data: undeclared fields are removed, mismatched types are converted where possible, and every change is listed as a pointer.
- Reproducible mock data: a seeded generator that respects formats, patterns and recursion limits, and validates its own output.
- Never throws and never mutates input: every function returns `{ value, diagnostics }` from `@jotl/core`, and messages follow the global language or a per-call `locale`.

## When to use something else

`@jotl/data` speaks only the JSON Schema 2020-12 dialect, and a schema with unknown keywords that do not start with `x-` fails with `JOTL4017`. Upgrade older drafts and OpenAPI schemas with [`@jotl/convert`](../convert/README.md) first. If you need Ajv's raw error objects or your own custom keywords, use Ajv directly.

## Further reading

- [Guides](./docs/README.md): call conventions, default data, validation, migration, mock data, diagnostic codes
- [`@jotl/core`](../core/README.md) for `Result`, diagnostics and the data capability interfaces
- [Known limitations](./docs/known-limitations.md): unsupported formats, differences between Ajv and the official test suite, the scope of reference resolution

## License

MIT, see [LICENSE](../../LICENSE).
