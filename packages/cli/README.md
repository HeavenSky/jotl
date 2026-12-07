# @jotl/cli

**English** · [简体中文](./zh/README.md)

Compile Jotl to JSON Schema and TypeScript, validate JSON data, and migrate legacy schemas from the terminal or CI.

`jotl` is the command line for [Jotl](../../README.md), a compact language that compiles to JSON Schema 2020-12. It is for teams that keep form or configuration schemas in a repository and need to build, check and validate them in scripts. Instead of chaining a schema generator, a TS generator and a validator, you run one tool that reads Jotl, JSON Schema and TS declarations, reports every problem as `file:line:column`, and exits with `0`, `1` or `2` so CI can act on it.

## See a failing check

An empty `name` in the [profile example](../../docs/integration.md#build-and-share-the-schema) produces this diagnostic when you pass the JSON record on stdin.

```text
-#/name JOTL4004 error: Name length should be at least 1
  -:1:2 location in the data file
-: failed
```

## Run the CLI

With Node.js 22 or later and pnpm, compile a boolean schema from stdin.

```sh
printf '%s\n' 'Flag: boolean' | pnpm dlx @jotl/cli compile -
```

The output defines `Flag` with `"type": "boolean"`. See the [application integration guide](../../docs/integration.md#build-and-share-the-schema) to install the CLI in your project and generate files, or [Verify data in CI](../../docs/integration.md#verify-data-in-ci) to check records from a script.

## What you get

- **Move between Jotl, JSON Schema 2020-12 and TS declarations in any direction.** `compile` and `convert` write to stdout or `--out`, and `--typia-tags` emits typia type tags in TS output.
- Catch broken data and schemas in CI: `validate` locates each error in the data file, `check` reports schema problems without output, and `defaults` prints the default data a schema implies.
- Bring old schemas forward: `migrate-schema` upgrades draft-04 through 2019-09 schemas and OpenAPI 3.0 / 3.1 and Swagger 2.0 Schema Objects to 2020-12, and turns fengdie DSL schemas into Jotl.
- Parse the output with a script: one diagnostic per line, stable exit codes, `-` reads from stdin, and messages come in English or Chinese via `--lang` or `JOTL_LANG`.
- Use your project's own components: commands that compile Jotl pick up the nearest `jotl.config.json`, the same file the editor reads.

## Know the limits

Review the migration diagnostics and the generated schema together before replacing a source file.

`jotl` reads Jotl, JSON Schema and TS files and validates JSON data only. To edit Jotl with live checks and a preview, use the [VS Code extension](../vscode/README.md) or plug the [language server](../language-server/README.md) into your editor; to validate data inside an application, call [`@jotl/data`](../data/README.md) instead of spawning the command line.

## Read more

- [Guides](docs/README.md): every command and option, `jotl.config.json`, output format, exit codes and calling `run` from code
- [Jotl language specification](../../docs/spec/jotl.md)
- `jotl --help` and `jotl <command> --help` print the same reference offline

## License

[MIT](../../LICENSE)
