# Changelog

**English** · [简体中文](./zh/CHANGELOG.md)

## [0.0.7] - 2026-11-30

### Fixed

- Upload fields and React forms keep their values and state consistent as fields are edited or rendered again.

## [0.0.6] - 2026-11-27

- Selects, radio groups and checkbox groups update as the source array changes. Editing a label preserves the selection. Removing a selected value keeps it in the form until the user chooses again, and validation identifies the stale value. [Dynamic enum example](../../docs/spec/jotl.md#enums)

## [0.0.5] - 2026-11-15

### Changed

- Operation buttons in the array, map, tree, tuple and rich-text widgets show compact inline icons instead of text; each button keeps its tooltip and accessible name, and bold and italic keep their letter glyphs.
- Array and tuple item rows are more compact, with icon-sized action buttons.

## [0.0.4] - 2026-11-06

### Breaking changes

- `JotlForm` renames its `drill` prop to `nested`; replace `drill={false}` with `nested={false}` and keep `collapsible` to show panels on one page ([guide](docs/nested.md)).
- Visibility conditions use the new `left` / `op` / `right` and `op` group format. Update hand-written `x-ui.visibleIf` conditions before rendering existing schemas ([migration](../core/CHANGELOG.md)).

### Changed

- Entry rows and collapsible panels use consistent title and summary styles, and dictionary keys provide the labels for simple values.

### Fixed

- Replacing form data clears cached values from the previous record's union branches, while controlled echoes preserve the cache.
