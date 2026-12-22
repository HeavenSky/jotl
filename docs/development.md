# Development guide

**English** · [简体中文](../zh/docs/development.md)

This page gets you from a fresh clone to a passing build and test run, and shows where each part of the repository lives. You need Node 22 or later and the pnpm version pinned in `packageManager` of the root [`package.json`](../package.json). To use Jotl rather than work on it, start with the [README](../README.md).

## Build and test from a fresh clone

Run every command at the repository root.

1. Install dependencies from the lockfile:

    ```sh
    pnpm install --frozen-lockfile
    ```

2. Download the pinned version of the official JSON-Schema-Test-Suite into `vendor/json-schema-test-suite/` (not committed). The tests of `@jotl/convert` and `@jotl/data` read it and fail when it is missing; rerunning the script skips the download when the pinned commit is already present.

    ```sh
    bash scripts/test/fetch-json-schema-test-suite.sh
    ```

3. Check repository conventions and release scripts, then build, type-check, test and run each project's own checks in dependency order:

    ```sh
    pnpm run check:repo
    pnpm run check:packages
    ```

Pushes to main and pull requests run repository checks and test projects with non-documentation changes under `packages/` or `apps/`. Changes to shared code in `packages/_shared` test all projects. For root configuration or lockfile changes, run [CI](../.github/workflows/ci.yml) manually. Set `target` to `all` or a single directory name such as `form` or `playground`.

## Commands

- Build one package and its dependencies with `pnpm --filter '@jotl/core...' run build`, then test it with `pnpm --filter @jotl/core test`.
- Check React compatibility with `pnpm --filter @jotl/form run test:compat`.
- Use `pnpm lint:check` and `pnpm fmt:check` for read-only checks. To apply fixes, run `pnpm lint` then `pnpm fmt`.
- After building, start the [playground](../apps/playground/README.md) with `pnpm --filter @jotl/playground dev`, or [package the extension](../packages/vscode/DEVELOPMENT.md) with `pnpm --filter ./packages/vscode run package`.

## Where things live

Package directories are named after the package without the `@jotl/` prefix.

| Package                                                | Directory                  | Source layout                                                                                                                                                                                                                                                   |
| ------------------------------------------------------ | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@jotl/core`                                           | `packages/core`            | `src/schema/`: schema and `x-ui` types, `Result` and diagnostics, JSON Pointer, data capability interfaces; `src/syntax/`: Jotl parsing, compilation to JSON Schema, printing back to Jotl and formatting                                                       |
| `@jotl/convert`                                        | `packages/convert`         | `src/ts/`: conversion between JSON Schema and TS declarations, TSDoc / ESLint presets; `src/migrate/`: legacy JSON Schema and OpenAPI upgrade, Fengdie migration. `tsToSchema` depends on `typescript` and is exported from the subpath `@jotl/convert/from-ts` |
| `@jotl/data`                                           | `packages/data`            | Default data, validation, migration and Mock                                                                                                                                                                                                                    |
| `@jotl/form`                                           | `packages/form`            | `src/react/`: React renderer; `src/html/`: native HTML widgets and styles; `src/core/`: framework-independent `x-ui` parsing, widget registry and render planning, exported as `@jotl/form/core`                                                                |
| `@jotl/antd`                                           | `packages/antd`            | Ant Design widgets for `@jotl/form`                                                                                                                                                                                                                             |
| `@jotl/language-server`                                | `packages/language-server` | Language server (LSP)                                                                                                                                                                                                                                           |
| `vscode-jotl` (Marketplace ID `heavensky.vscode-jotl`) | `packages/vscode`          | VS Code extension and its preview panel                                                                                                                                                                                                                         |
| `@jotl/cli`                                            | `packages/cli`             | Command line                                                                                                                                                                                                                                                    |
| `@jotl/playground`                                     | `apps/playground`          | Browser playground                                                                                                                                                                                                                                              |

Other directories:

- External contracts: [Jotl syntax](spec/jotl.md), [`x-ui`](spec/x-ui.md), [native HTML widgets](spec/html-widgets.md), [keyword mapping](spec/keyword-mapping.md); Chinese versions in `zh/docs/spec/`
- [Shared samples](../packages/_shared/fixtures/README.md) live in `packages/_shared/fixtures/`; their readers live in `packages/_shared/test/`.
- Each package owns its tests and can extend `packages/_shared/tsconfig.base.json`. Repository scripts are grouped by task in `scripts/`. Downloaded suites go in `vendor/` and stay out of Git.

## Release

**Pushing to main runs checks, not a release.** Update the package version and its CHANGELOG, then push to main. Push one `directory@version` tag on that commit: `core@1.2.3` publishes `@jotl/core`, while `core@1.3.0-beta.1` publishes to next. Use `TARGET=core pnpm run release:dry` locally to verify packing, installation, imports and CLI help.

To have Actions create tags, dispatch [Release](../.github/workflows/npm-release.yml) from main. Set `targets` to one package directory, a list such as `core,convert` or `all` for untagged versions. The default is a dry run. Disable `dry_run` to create missing tags and publish in dependency order. It converts `workspace:~` into version ranges and tests the batch using the new archives together. For a single downstream release, upstream versions must already be on npm.

By default, every package in the release must be covered by successful CI runs on main at the target commit. Run CI manually on that same commit for any missing packages.

Only if you accept the risk of releasing without passing CI, enable `skip_ci` (off by default) in a manual run from main. Set `targets` to one exact version, such as `core@1.2.3`. An existing tag selects its original commit. Otherwise the version must match the package manifest on main. Dry runs and artifact checks are unchanged.

The workflow saves artifacts and version notes in GitHub Release drafts and makes them public after the channels succeed. Retry failed jobs or dispatch from main with one existing full tag. Retries use the tagged commit and reuse saved assets. Do not move tags.

For npm Trusted Publishing, register `HeavenSky/jotl` and `npm-release.yml` for each package and allow direct publishing. Use `vscode@1.2.3` for stable or `vscode@1.2.3-pre` for preview. Keep the manifest version numeric and use each version for only one channel. Keep historical `vscode-v*` tags. Marketplace requires `VSCE_PAT`; configure `OVSX_PAT` to publish to Open VSX as well.

## Open issues

Report bugs and track open work in [GitHub Issues](https://github.com/HeavenSky/jotl/issues).
