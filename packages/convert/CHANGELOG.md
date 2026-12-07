# Changelog

**English** · [简体中文](./zh/CHANGELOG.md)

## [0.0.6] - 2026-12-07

### Added

- Prepare existing JSON Schema documents for previews with `parseSchemaPreview`, or load them over HTTP(S) through `@jotl/convert/schema-url`. [Prepare schema text](docs/upgrade.md#prepare-schema-text-for-a-preview)
- Convert boolean root schemas to TypeScript. `true` maps to `unknown` and `false` to `never`. [Conversion API](docs/ts-conversion.md)

## [0.0.5] - 2026-11-30

### Fixed

- Fengdie and OpenAPI migrations report unsupported constructs more clearly and preserve schema structure where supported.
- TypeScript and JSON Schema conversions produce more consistent value encoding, tags and diagnostics.

## [0.0.4] - 2026-11-06

### Breaking changes

- Fengdie conversion uses `fengdie` names throughout its public API. Replace `fengdieToUmoJson`, `umoJsonToSchema`, `isKnownUmoType` and `umoJsonFeature` with `parseFengdieJson`, `fengdieJsonToSchema`, `isKnownFengdieJsonType` and `fengdieJsonFeature`; read `migrateFengdie(...).fengdieJson` instead of `.umo`. Rename `UmoJson` to `FengdieJson`, `UmoToSchemaOptions` to `FengdieJsonToSchemaOptions`, `FengdieUmoResult` to `FengdieJsonResult`, and the remaining `Umo*` types to `FengdieJson*`; the default source filename is now `default.schema` ([API](docs/fengdie-migration.md)).
- Generated visibility conditions use the new `left` / `op` / `right` and `op` group format. Update hand-written conditions before combining them with converted schemas ([migration](../core/CHANGELOG.md)).

### Changed

- Fengdie `if` expressions that can be represented as `visibleIf` now read paths relative to the object containing the field, matching the editor's evaluation context. Re-run migration to regenerate node-relative conditions ([supported expressions](docs/fengdie-migration.md)).
