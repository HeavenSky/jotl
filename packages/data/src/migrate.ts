// 用新 schema 修正旧数据: 删除已移除的字段, 转换类型, 修正不在可选值中的值, 补上带默认值的新字段.
import {
	DEFAULT_DEFAULTS_OPTIONS,
	appendPointer,
	fail,
	hasErrors,
	ok,
	type JsonPointer,
	type JsonSchema,
	type JsonSchemaObject,
	type JsonSchemaType,
	type Result,
} from "@jotl/core";
import {
	createProduceContext,
	expandNodes,
	matchBranch,
	produce,
	requiredKeys,
	seesFalseSchema,
	unionBranches,
	zeroValue,
	type ProduceContext,
} from "./defaults.js";
import { cloneJson, isPlainObject, jsonEqual, jsonType, setOwn } from "./json-value.js";
import { dataDiagnostic, withLocale, type LocaleOptions } from "./diagnostics.js";
import {
	acceptsType,
	allowedValues,
	combineSchemas,
	hasOwn,
	itemSchemas,
	propertySchemas,
	schemaTypes,
} from "./schema-resolver.js";

type Migrated = { keep: true; value: unknown } | { keep: false };

interface MigrateContext extends ProduceContext {
	changed: JsonPointer[];
}

export function migrate(
	schema: JsonSchema,
	data: unknown,
	opts?: LocaleOptions
): Result<{ data: unknown; changed: JsonPointer[] }> {
	return withLocale(opts?.locale, () => migrateIn(schema, data));
}

function migrateIn(
	schema: JsonSchema,
	data: unknown
): Result<{ data: unknown; changed: JsonPointer[] }> {
	const ctx: MigrateContext = {
		...createProduceContext(schema, { ...DEFAULT_DEFAULTS_OPTIONS }),
		changed: [],
	};
	if (data === undefined) {
		const produced = produce(ctx, schema, false, true);
		if (produced.has) ctx.changed.push("");
		return ok(
			{ data: produced.has ? produced.value : undefined, changed: ctx.changed },
			ctx.diagnostics
		);
	}
	const migrated = migrateValue(ctx, schema, cloneJson(data), "", true);
	if (hasErrors(ctx.diagnostics)) return fail(ctx.diagnostics);
	return ok(
		{ data: migrated.keep ? migrated.value : undefined, changed: ctx.changed },
		ctx.diagnostics
	);
}

/** required 为 false 时, 无法保留的值被删除而不是替换为零值. */
function migrateValue(
	ctx: MigrateContext,
	schema: JsonSchema | undefined,
	value: unknown,
	pointer: JsonPointer,
	required: boolean,
	/** 联合节点选中分支后沿用的父级约束(公共字段, 类型等), 已剥掉组合关键字. */
	parents?: readonly JsonSchemaObject[]
): Migrated {
	// false schema(含经 $ref 或 allOf 引入的)不可满足, 值不能保留.
	if (seesFalseSchema(ctx, schema)) return replace(ctx, [], pointer, required);
	const expanded = expandNodes(ctx, schema);
	const nodes =
		parents === undefined || parents.length === 0
			? expanded
			: [...parents, ...expanded.filter(node => !parents.includes(node))];
	if (nodes.length === 0) return { keep: true, value };

	const allowed = allowedValues(nodes);
	if (allowed !== undefined) {
		return allowed.some(v => jsonEqual(v, value))
			? { keep: true, value }
			: replace(ctx, nodes, pointer, required);
	}

	const branches = unionBranches(nodes);
	if (branches !== undefined) {
		const next = parentConstraints(nodes, parents);
		const matched = matchBranch(ctx, nodes, value);
		if (matched !== undefined)
			return migrateValue(ctx, matched, value, pointer, required, next);
		for (const branch of branches) {
			if (seesFalseSchema(ctx, branch)) continue;
			const converted = convert(value, schemaTypes(expandNodes(ctx, branch)));
			if (converted.keep) {
				ctx.changed.push(pointer);
				return migrateValue(ctx, branch, converted.value, pointer, required, next);
			}
		}
		return replace(ctx, nodes, pointer, required);
	}

	const types = schemaTypes(nodes);
	let current = value;
	if (!acceptsType(types, current)) {
		const converted = convert(current, types);
		if (!converted.keep) return replace(ctx, nodes, pointer, required);
		ctx.changed.push(pointer);
		current = converted.value;
	}
	if (isPlainObject(current)) migrateObject(ctx, nodes, current, pointer);
	else if (Array.isArray(current)) current = migrateArray(ctx, nodes, current, pointer);
	return { keep: true, value: current };
}

function migrateObject(
	ctx: MigrateContext,
	nodes: JsonSchemaObject[],
	value: Record<string, unknown>,
	pointer: JsonPointer
): void {
	const required = requiredKeys(nodes);
	const declared = new Set<string>();
	for (const node of nodes)
		for (const key of Object.keys(node.properties ?? {})) declared.add(key);
	const dropUndeclared =
		declared.size > 0 &&
		nodes.every(
			n =>
				(n.additionalProperties === undefined || n.additionalProperties === false) &&
				n.patternProperties === undefined &&
				n.unevaluatedProperties === undefined
		);
	for (const key of Object.keys(value)) {
		const child = combineSchemas(propertySchemas(nodes, key));
		const childPointer = appendPointer(pointer, key);
		if (!declared.has(key) && (dropUndeclared || child === undefined)) {
			if (dropUndeclared) {
				delete value[key];
				ctx.changed.push(childPointer);
			}
			continue;
		}
		const migrated = migrateValue(ctx, child, value[key], childPointer, required.has(key));
		if (migrated.keep) setOwn(value, key, migrated.value);
		else delete value[key];
	}
	for (const key of declared) {
		if (hasOwn(value, key)) continue;
		const produced = produce(ctx, combineSchemas(propertySchemas(nodes, key)), false, false);
		if (produced.has) {
			setOwn(value, key, produced.value);
			ctx.changed.push(appendPointer(pointer, key));
		}
	}
}

function migrateArray(
	ctx: MigrateContext,
	nodes: JsonSchemaObject[],
	value: unknown[],
	pointer: JsonPointer
): unknown[] {
	// uniqueItems: 去掉与前面元素深度相等的元素, 保留第一个; 有 prefixItems 或 contains 时元素位置与个数有意义, 不去重.
	// 去重后低于 minItems 时不补, 交给 validate 报告.
	const unique =
		nodes.some(n => n.uniqueItems === true) &&
		nodes.every(n => n.prefixItems === undefined && n.contains === undefined);
	const out: unknown[] = [];
	const prefixLength = nodes.reduce(
		(length, node) => Math.max(length, node.prefixItems?.length ?? 0),
		0
	);
	let gap: JsonPointer | undefined;
	value.forEach((item, index) => {
		const itemPointer = appendPointer(pointer, index);
		const migrated = migrateValue(
			ctx,
			combineSchemas(itemSchemas(nodes, index)),
			item,
			itemPointer,
			false
		);
		if (!migrated.keep) {
			if (index < prefixLength) gap ??= itemPointer;
			return;
		}
		if (gap !== undefined) {
			const location = { kind: "pointer" as const, pointer: gap };
			ctx.diagnostics.push(dataDiagnostic("JOTL4026", undefined, { location }));
			gap = undefined;
		}
		if (unique && out.some(v => jsonEqual(v, migrated.value))) {
			if (!ctx.changed.includes(itemPointer)) ctx.changed.push(itemPointer);
			return;
		}
		out.push(migrated.value);
	});
	return out;
}

/**
 * 联合节点选定分支后, 联合节点同级的约束(公共字段, 类型等)剥掉组合关键字后并入父级约束,
 * 供分支内的迁移沿用; 不能经合成 schema 或 $ref 回到原联合节点, 否则下一轮展开会再次选中它.
 */
function parentConstraints(
	nodes: readonly JsonSchemaObject[],
	outer: readonly JsonSchemaObject[] | undefined
): JsonSchemaObject[] {
	const out: JsonSchemaObject[] = [];
	const add = (node: JsonSchemaObject): void => {
		if (!out.includes(node)) out.push(node);
	};
	if (outer !== undefined) for (const node of outer) add(node);
	for (const node of nodes) {
		if (node.oneOf === undefined && node.anyOf === undefined) {
			add(node);
			continue;
		}
		const { oneOf: _oneOf, anyOf: _anyOf, ...rest } = node;
		add(rest as JsonSchemaObject);
	}
	return out;
}

/** 无法保留的值: 有默认值时取默认值, 必填时取零值, 否则删除; 都记为改动. */
function replace(
	ctx: MigrateContext,
	nodes: JsonSchemaObject[],
	pointer: JsonPointer,
	required: boolean
): Migrated {
	ctx.changed.push(pointer);
	const withDefault = nodes.find(n => hasOwn(n, "default"));
	if (withDefault) return { keep: true, value: cloneJson(withDefault.default) };
	if (!required) return { keep: false };
	const zero = zeroValue(nodes);
	return zero.has ? { keep: true, value: zero.value } : { keep: false };
}

/** 按 types 的顺序尝试无损或近似无损的类型转换. */
function convert(value: unknown, types: readonly JsonSchemaType[]): Migrated {
	for (const type of types) {
		const converted = convertTo(value, type);
		if (converted.keep) return converted;
	}
	return { keep: false };
}

function convertTo(value: unknown, type: JsonSchemaType): Migrated {
	const from = jsonType(value);
	if (Array.isArray(value) && value.length === 1 && type !== "array")
		return convertTo(value[0], type);
	switch (type) {
		case "string":
			return from === "number" || from === "integer" || from === "boolean"
				? { keep: true, value: String(value) }
				: { keep: false };
		case "number":
		case "integer": {
			const number =
				typeof value === "string" && value.trim() !== ""
					? Number(value)
					: typeof value === "number"
						? value
						: NaN;
			if (!Number.isFinite(number)) return { keep: false };
			return { keep: true, value: type === "integer" ? Math.round(number) : number };
		}
		case "boolean":
			return value === "true" || value === "false"
				? { keep: true, value: value === "true" }
				: { keep: false };
		case "array":
			return from !== "null" ? { keep: true, value: [value] } : { keep: false };
		default:
			return { keep: false };
	}
}
