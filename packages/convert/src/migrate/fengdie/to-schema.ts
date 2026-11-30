// fengdie JSON schema → JSON Schema 2020-12(映射见 docs/fengdie-migration.md 与方案 20261012_232718); 没有对应写法的信息写入 `x-fengdie` 并报警告.
import {
	type Diagnostic,
	type DiagnosticLocation,
	JSON_SCHEMA_DIALECT,
	type JsonSchema,
	type JsonSchemaObject,
	type Result,
	type XUiGroup,
	appendPointer,
	l10n,
} from "@jotl/core";
import { isTypeName } from "@jotl/core";
import { type IfPathType, parseIfExpression, withNodeBase } from "./if-expression.js";
import { metaReason, type MigrateDiagnosticCode, migrateDiagnostic } from "./diagnostics.js";
import type { FengdieJsonOrigins } from "./fengdie-json.js";
import {
	FENGDIE_JSON_CUSTOM_META_RE,
	fengdieJsonGroupTitle,
	FENGDIE_JSON_TYPES,
	type FengdieJsonEnumItem,
	type FengdieJson,
	type FengdieJsonMetaValue,
	type FengdieJsonNode,
	fengdieJsonMetaKeys,
} from "./fengdie-json-types.js";

const ROOT_TYPE_NAME = "Root";

/** 凤蝶编辑器单选枚举用单选按钮组的选项数上限, 超过时用下拉. */
const FENGDIE_RADIO_MAX = 5;

/** 必须与 `@jotl/core` 编译对应内置组件的结果一致, 否则迁移结果与再次编译的结果不相等. */
const LEAF_SCHEMAS: Readonly<Record<string, JsonSchemaObject>> = {
	string: { type: "string" },
	text: { type: "string", "x-ui": { widget: "textarea" } },
	richtext: { type: "string", contentMediaType: "text/html" },
	url: { type: "string", format: "uri" },
	image: { type: "string", format: "uri", "x-ui": { widget: "image" } },
	color: { type: "string", format: "color" },
	file: { type: "string", format: "uri", "x-ui": { widget: "file" } },
	number: { type: "number" },
	boolean: { type: "boolean" },
	// 凤蝶编辑器是日期时间选择器, 数据是毫秒时间戳: `datetime[value_format: 'x']`.
	date: {
		type: "integer",
		minimum: -Number.MAX_SAFE_INTEGER,
		maximum: Number.MAX_SAFE_INTEGER,
		"x-valueFormat": "x",
		"x-ui": { widget: "datetime" },
	},
	// 组件实例 id.
	component: { type: "string" },
};

const STR: JsonSchemaObject = { type: "string" };
const NUM: JsonSchemaObject = { type: "number" };

/** 按凤蝶编辑器 mock 数据(`build/mock`)的形态生成的对象; 不封闭, 旧数据可带更多字段. */
const FIXED_SHAPES: Readonly<Record<string, Record<string, JsonSchemaObject>>> = {
	box: { left: NUM, top: NUM, width: NUM, height: NUM },
	resource: { bizId: STR, data: {} },
	plugin: { id: STR, pluginId: STR, originId: STR, data: {} },
	animation: { type: STR, src: STR, width: NUM, height: NUM, downgradeUrl: STR, size: STR },
	video: {
		assetId: STR,
		assetUrl: STR,
		format: STR,
		type: STR,
		assetType: STR,
		materialSource: STR,
		fileSize: NUM,
		size: STR,
		url: STR,
		downgradeUrl: STR,
	},
};

/** 原类型名需要记入 `x-fengdie.type` 的类型(转换后从形态上认不出来). */
const TRACED_TYPES: ReadonlySet<string> = new Set([
	"component",
	"box",
	"resource",
	"plugin",
	"animation",
	"video",
	"action",
	"openaction",
	"module",
	"modulearray",
	"spm",
]);

/** x-fengdie 中结构信息占用的键; 同名元数据改记为 `meta` + 首字母大写. */
const RESERVED_TRACE_KEYS: ReadonlySet<string> = new Set([
	"type",
	"lottery",
	"public",
	"regExpFlags",
]);

const STRING_LEAVES: ReadonlySet<string> = new Set([
	"string",
	"text",
	"richtext",
	"url",
	"image",
	"color",
	"file",
	"component",
]);

const IMAGE_PROPS: ReadonlySet<string> = new Set([
	"width",
	"height",
	"maxWidth",
	"maxHeight",
	"aspectRatio",
	"maxSize",
	"setDefaultColorTo",
]);

const NAMESPACE_RE = /^[a-zA-Z_]\w*\.\w+(\[(?:array|object)\])?$/i;

type Kind =
	| { kind: "leaf"; type: string }
	| { kind: "enum" }
	| { kind: "scalarArray"; element: "string" | "number" }
	| { kind: "object" }
	| { kind: "array" }
	| { kind: "fixed"; type: string };

/** 按 fengdieJson 类型名分类; 未知类型返回 undefined. */
function classify(type: string): Kind | undefined {
	const t = type.toLowerCase();
	if (Object.hasOwn(LEAF_SCHEMAS, t)) return { kind: "leaf", type: t };
	if (t === "enum") return { kind: "enum" };
	if (t === "arraystring") return { kind: "scalarArray", element: "string" };
	if (t === "arraynumber") return { kind: "scalarArray", element: "number" };
	if (t === "object" || t === "action" || t === "openaction" || t === "module" || t === "spm")
		return { kind: "object" };
	if (t === "array" || t === "modulearray") return { kind: "array" };
	if (Object.hasOwn(FIXED_SHAPES, t)) return { kind: "fixed", type: t };
	const ns = NAMESPACE_RE.exec(type);
	if (ns !== null)
		return ns[1]?.toLowerCase() === "[array]" ? { kind: "array" } : { kind: "object" };
	return undefined;
}

/** 对象与数组的 JS 原型成员名; 指针取值取不到它们. */
const PROTOTYPE_NAMES: ReadonlySet<string> = new Set([
	"length",
	...Object.getOwnPropertyNames(Object.prototype),
	...Object.getOwnPropertyNames(Array.prototype),
]);

/**
 * 凤蝶 `if` 中 `$` 后路径的数据类型; root 为数据根(多类型文档时为 undefined, 一律按未知).
 * 未声明的对象成员按未知继续, 但原型成员名在未知或未声明时拒绝; 经过标量或数组的非下标成员时为 invalid.
 */
function ifPathType(root: FengdieJsonNode | undefined, tokens: readonly string[]): IfPathType {
	type Cursor = { node: FengdieJsonNode; item: boolean } | { scalar: IfPathType } | undefined;
	let cursor: Cursor = root === undefined ? undefined : { node: root, item: false };
	for (const token of tokens) {
		if (cursor === undefined) {
			if (PROTOTYPE_NAMES.has(token)) return "invalid";
			continue;
		}
		if ("scalar" in cursor) {
			if (cursor.scalar !== "unknown") return "invalid";
			cursor = undefined;
			if (PROTOTYPE_NAMES.has(token)) return "invalid";
			continue;
		}
		const kind = classify(cursor.node.type);
		const isIndex = /^(?:0|[1-9]\d*)$/.test(token);
		const multiple = kind?.kind === "enum" && cursor.node.meta?.multiple === true;
		if (!cursor.item && (kind?.kind === "array" || kind?.kind === "scalarArray" || multiple)) {
			if (!isIndex) return "invalid";
			if (kind.kind === "array") cursor = { node: cursor.node, item: true };
			else
				cursor = {
					scalar:
						kind.kind === "scalarArray" && kind.element === "number"
							? "number"
							: "string",
				};
			continue;
		}
		if (kind?.kind === "object" || kind?.kind === "array") {
			const props: unknown = cursor.node.properties;
			const child: unknown =
				isRecord(props) && Object.hasOwn(props, token) ? props[token] : undefined;
			if (isRecord(child) && typeof child.type === "string")
				cursor = { node: child as unknown as FengdieJsonNode, item: false };
			else if (PROTOTYPE_NAMES.has(token)) return "invalid";
			else cursor = undefined;
			continue;
		}
		if (kind?.kind === "fixed") {
			const shape = FIXED_SHAPES[kind.type]!;
			const child = Object.hasOwn(shape, token) ? shape[token]! : undefined;
			if (child !== undefined && (child.type === "string" || child.type === "number"))
				cursor = { scalar: child.type };
			else if (PROTOTYPE_NAMES.has(token)) return "invalid";
			else cursor = undefined;
			continue;
		}
		// 叶子, 单选枚举或未知类型: 再取成员时 JS 读的是原型属性或包装对象.
		return kind === undefined
			? PROTOTYPE_NAMES.has(token)
				? "invalid"
				: "unknown"
			: "invalid";
	}
	if (cursor === undefined) return "unknown";
	if ("scalar" in cursor) return cursor.scalar;
	const kind = classify(cursor.node.type);
	if (kind === undefined) return "unknown";
	if (cursor.item) return "composite";
	switch (kind.kind) {
		case "leaf":
			if (kind.type === "number" || kind.type === "date") return "number";
			if (kind.type === "boolean") return "boolean";
			return STRING_LEAVES.has(kind.type) ? "string" : "unknown";
		case "enum":
			return cursor.node.meta?.multiple === true ? "composite" : "string";
		default:
			return "composite";
	}
}

const NUMERIC_RE = /^-?\d+(?:\.\d+)?$/;

function toNumber(value: FengdieJsonMetaValue): number | undefined {
	if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
	if (typeof value === "string" && NUMERIC_RE.test(value)) return Number(value);
	return undefined;
}

function compilePattern(pattern: string): RegExp | undefined {
	try {
		return new RegExp(pattern, "u");
	} catch {
		return undefined;
	}
}

/**
 * 大小写写法不能全由 `toLowerCase` / `toUpperCase` 推出的字母组(如 `k` `K` 与开尔文 `K`, `σ` `ς` `Σ`).
 * 只作候选, 是否互相匹配由 RegExp 按 `i` / `iu` 判定; 测试里分别穷举两种标志校验.
 * 开尔文, 埃, 欧姆符号与 NFC 等价的字母对写成转义, 免得编辑时被规范化为同一字符; 表按 Node 内置 Unicode 版本生成.
 */
const FOLD_GROUPS =
	"kK\u212a sſS µμΜ åÅ\u212b ǆǄǅ ǉǇǈ ǌǊǋ ǳǱǲ ͅιιΙ βϐΒ εϵΕ θϑΘϴ κϰΚ πϖΠ ρϱΡ ςσΣ φϕΦ ωΩ\u2126 вᲀВ дᲁД оᲂО сᲃС тᲄᲅТ ъᲆЪ ѣᲇѢ ᲈꙋꙊ ṡẛṠ ßẞ ᾀᾈ ᾁᾉ ᾂᾊ ᾃᾋ ᾄᾌ ᾅᾍ ᾆᾎ ᾇᾏ ᾐᾘ ᾑᾙ ᾒᾚ ᾓᾛ ᾔᾜ ᾕᾝ ᾖᾞ ᾗᾟ ᾠᾨ ᾡᾩ ᾢᾪ ᾣᾫ ᾤᾬ ᾥᾭ ᾦᾮ ᾧᾯ ᾳᾼ ῃῌ ῳῼ \u0390\u1fd3 \u03b0\u1fe3 \ufb05\ufb06".split(
		" "
	);

/** `iu` 下 `\w` 额外匹配的字母. */
const UNICODE_WORD_EXTRA = "\u017f\u212a";

/** `iu` 下的单词字符; 它与补集都在大小写折叠下封闭, `\b` `\B` `\W` 据此改写. */
const UNICODE_WORD = `[\\w${UNICODE_WORD_EXTRA}]`;

/** `iu` 下 `\b` `\B` 的等价写法: 前后两侧恰有一侧是单词字符(`\B` 为两侧同为或同不为). */
const UNICODE_BOUNDARY: Readonly<Record<string, string>> = {
	"\\b": `(?:(?<=${UNICODE_WORD})(?!${UNICODE_WORD})|(?<!${UNICODE_WORD})(?=${UNICODE_WORD}))`,
	"\\B": `(?:(?<=${UNICODE_WORD})(?=${UNICODE_WORD})|(?<!${UNICODE_WORD})(?!${UNICODE_WORD}))`,
};

/** 字符的转义写法; 不带 `u` 时按 UTF-16 码元写 `\uXXXX`. */
function escapeChar(char: string, unicode: boolean): string {
	if (unicode) return `\\u{${char.codePointAt(0)!.toString(16)}}`;
	return [...Array(char.length).keys()]
		.map(k => `\\u${char.charCodeAt(k).toString(16).padStart(4, "0")}`)
		.join("");
}

/** 字母在 `i`(`unicode` 时为 `iu`)标志下匹配到的全部写法(先小写后大写); 只匹配自身时为 undefined. */
function foldVariants(char: string, unicode: boolean): string[] | undefined {
	const lower = char.toLowerCase();
	const upper = char.toUpperCase();
	const candidates = new Set([lower, upper, char, upper.toLowerCase(), lower.toUpperCase()]);
	const group = FOLD_GROUPS.find(g => [...g].some(c => candidates.has(c)));
	for (const c of group ?? "") candidates.add(c);
	const re = new RegExp(`^${escapeChar(char, unicode)}$`, unicode ? "iu" : "i");
	const variants = [...candidates].filter(c => [...c].length === 1 && re.test(c));
	return variants.length > 1 ? variants : undefined;
}

const CODE_ESCAPE = /^(?:x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|u\{[0-9a-fA-F]+\}|c[A-Za-z])/;

const FOLD_GROUP_CHARS: ReadonlySet<string> = new Set(FOLD_GROUPS.join(""));

type FoldTable = readonly (readonly [number, readonly string[]])[];

/** 有大小写变体的码点与其全部写法, 按码点升序; 键为是否带 `u`, 首次改写区间时计算(全 Unicode 约 3000 个). */
const foldTables = new Map<boolean, FoldTable>();

/** 不带 `u` 时只含 BMP: 补充平面字符是两个代理码元, 没有大小写折叠. */
function foldTable(unicode: boolean): FoldTable {
	let table = foldTables.get(unicode);
	if (table === undefined) {
		const entries: [number, string[]][] = [];
		for (let cp = 0; cp <= (unicode ? 0x10ffff : 0xffff); cp++) {
			if (cp >= 0xd800 && cp <= 0xdfff) continue;
			const char = String.fromCodePoint(cp);
			// 大小写映射都不变且不在特殊折叠组里的字符只匹配自身, 免得逐个编译正则.
			if (
				char.toLowerCase() === char &&
				char.toUpperCase() === char &&
				!FOLD_GROUP_CHARS.has(char)
			)
				continue;
			const variants = foldVariants(char, unicode);
			if (variants !== undefined) entries.push([cp, variants]);
		}
		table = entries;
		foldTables.set(unicode, table);
	}
	return table;
}

interface Atom {
	text: string;
	/** 原子代表的单个字符; `\d` `\w` 等字符集转义没有. */
	char?: string;
}

/**
 * 把 `i` 标志改写进 pattern: 字母改为 `[aA]`, 字符类内补上另一种大小写; 按 {@link foldVariants} 补上特殊折叠(`iu` 下 `[kKK]`, `[ςσΣ]`).
 * 区间按 {@link foldTable} 补上区间内字符在区间外的写法(`[à-ç]` → `[à-çÀ-Ç]`).
 * `iu` 下 `\w` 另含 `ſ` 与开尔文 `K`: 字符类外的 `\W` 改为 `[^\wſK]`, `\b` `\B` 改为前后断言, 字符类内的 `\W` 改为与 `[^\wſK]` 的并集.
 * 遇到属性类 `\p{...}`, 反向引用, 内联修饰符, 不带 `u` 时以补充平面字符为端点的区间时返回 undefined.
 */
function foldCase(source: string, unicode: boolean): string | undefined {
	const chars = [...source];
	let i = 0;
	const readAtom = (): Atom | undefined => {
		const c = chars[i]!;
		if (c !== "\\") {
			i += 1;
			return { text: c, char: c };
		}
		const code = CODE_ESCAPE.exec(chars.slice(i + 1, i + 12).join(""));
		if (code !== null) {
			i += 1 + code[0].length;
			const char = code[0].startsWith("c")
				? String.fromCharCode(code[0].charCodeAt(1) % 32)
				: String.fromCodePoint(parseInt(code[0].slice(1).replace(/[{}]/g, ""), 16));
			// 带 `u` 时 `\uD801\uDC00` 合成一个码点(`\u{D801}` 不合成).
			const low =
				unicode && code[0].length === 5 && /^[\ud800-\udbff]$/.test(char)
					? /^\\u[dD][c-fC-F][0-9a-fA-F]{2}/.exec(chars.slice(i, i + 6).join(""))
					: null;
			if (low !== null) {
				i += 6;
				return {
					text: `\\${code[0]}${low[0]}`,
					char: char + String.fromCharCode(parseInt(low[0].slice(2), 16)),
				};
			}
			return { text: `\\${code[0]}`, char };
		}
		const next = chars[i + 1];
		if (next === undefined || /[pPk1-9]/.test(next)) return undefined;
		i += 2;
		return /[A-Za-z0-9]/.test(next) ? { text: `\\${next}` } : { text: `\\${next}`, char: next };
	};
	const foldAtom = (atom: Atom): string | undefined => {
		if (atom.char === undefined) {
			if (!unicode) return atom.text;
			// `iu` 下 `\w` 另含 `ſ` 与开尔文 `K`, `\W` 相应不含, `\b` `\B` 按同一单词字符集判断.
			if (atom.text === "\\w") return UNICODE_WORD;
			if (atom.text === "\\W") return `[^\\w${UNICODE_WORD_EXTRA}]`;
			return UNICODE_BOUNDARY[atom.text] ?? atom.text;
		}
		const variants = foldVariants(atom.char, unicode);
		if (variants === undefined) return atom.text;
		return atom.text === atom.char
			? `[${variants.join("")}]`
			: `[${atom.text}${variants.filter(v => v !== atom.char).join("")}]`;
	};
	const foldClass = (): string | undefined => {
		i += 1;
		const negated = chars[i] === "^";
		if (negated) i += 1;
		let body = "";
		let extra = "";
		// `iu` 下字符类内的 `\W`: 单词字符集在折叠下封闭, 整个类等于其余成员的折叠与 `[^\wſK]` 的并集.
		let nonWord = false;
		while (i < chars.length && chars[i] !== "]") {
			const start = readAtom();
			if (start === undefined) return undefined;
			if (chars[i] === "-" && chars[i + 1] !== undefined && chars[i + 1] !== "]") {
				i += 1;
				const end = readAtom();
				if (end?.char === undefined || start.char === undefined) return undefined;
				const first = start.char.codePointAt(0)!;
				const last = end.char.codePointAt(0)!;
				// 不带 `u` 时字符类按 UTF-16 码元理解, 补充平面字符拆成两个代理码元, 区间含义不同.
				if (first > last || (!unicode && last > 0xffff)) return undefined;
				body += `${start.text}-${end.text}`;
				// ASCII 字母段整段补上另一种大小写(`[a-z]` → `[a-zA-Z]`), 其余写法逐个补上.
				const covered = new Set<string>();
				for (const [lo, hi] of [
					["a", "z"],
					["A", "Z"],
				] as const) {
					const from = start.char > lo ? start.char : lo;
					const to = end.char < hi ? end.char : hi;
					if (from > to) continue;
					extra += from === to ? swapCase(from) : `${swapCase(from)}-${swapCase(to)}`;
					for (let cp = from.charCodeAt(0); cp <= to.charCodeAt(0); cp++)
						covered.add(swapCase(String.fromCharCode(cp)));
				}
				const outside: number[] = [];
				for (const [cp, variants] of foldTable(unicode)) {
					if (cp < first || cp > last) continue;
					for (const v of variants) {
						const vp = v.codePointAt(0)!;
						if (
							(vp < first || vp > last) &&
							!covered.has(v) &&
							!extra.includes(v) &&
							!outside.includes(vp)
						)
							outside.push(vp);
					}
				}
				// 非 ASCII 区间按码点排序, 连续 3 个以上合成区间(`[а-я]` → `[а-яА-Я...]`); ASCII 区间只有 `K` `ſ`, 保持原顺序.
				if (last > 0x7f) outside.sort((a, b) => a - b);
				for (let k = 0; k < outside.length; k++) {
					let run = k;
					while (outside[run + 1] === outside[run]! + 1) run += 1;
					if (run - k >= 2) {
						extra += `${String.fromCodePoint(outside[k]!)}-${String.fromCodePoint(outside[run]!)}`;
						k = run;
					} else extra += String.fromCodePoint(outside[k]!);
				}
				continue;
			}
			if (unicode && start.text === "\\W") {
				nonWord = true;
				continue;
			}
			body += start.text === "-" ? "\\-" : start.text;
			if (start.char === undefined) {
				// 带 `u` 时字符类内的 `\b` 是退格符, `\B` 不合法(原正则已通不过编译).
				if (unicode && start.text === "\\w") extra += UNICODE_WORD_EXTRA;
				continue;
			}
			const variants = foldVariants(start.char, unicode);
			if (variants !== undefined) extra += variants.filter(v => v !== start.char).join("");
		}
		if (i >= chars.length) return undefined;
		i += 1;
		if (!nonWord) return `[${negated ? "^" : ""}${body}${extra}]`;
		// 其余成员以 `^` 开头时转义, 免得读成取反; 外包一层组, 后接量词时作用于整个类.
		const rest = (body + extra).replace(/^\^/, "\\^");
		if (rest === "") return negated ? UNICODE_WORD : `[^\\w${UNICODE_WORD_EXTRA}]`;
		return negated
			? `(?:(?![${rest}])${UNICODE_WORD})`
			: `(?:[${rest}]|[^\\w${UNICODE_WORD_EXTRA}])`;
	};

	let out = "";
	while (i < chars.length) {
		let piece: string | undefined;
		if (chars[i] === "[") {
			piece = foldClass();
		} else if (chars[i] === "(" && chars[i + 1] === "?") {
			const group = /^\(\?(?:<[A-Za-z_$][\w$]*>|<=|<!|[:=!])/.exec(
				chars.slice(i, i + 64).join("")
			);
			piece = group?.[0];
			if (group !== null) i += [...group[0]].length;
		} else {
			const atom = readAtom();
			piece = atom === undefined ? undefined : foldAtom(atom);
		}
		if (piece === undefined) return undefined;
		out += piece;
	}
	return compilePattern(out) === undefined ? undefined : out;
}

function swapCase(char: string): string {
	return char === char.toLowerCase() ? char.toUpperCase() : char.toLowerCase();
}

/** `"/^https:/gi"` 这种带定界符与标志的 JS 正则字面量拆成源码与标志; 其他写法原样返回. */
function splitRegExp(value: string): { source: string; flags?: string } {
	const m = /^\/(.+)\/([a-z]*)$/s.exec(value);
	if (m === null) return { source: value };
	return m[2] === "" ? { source: m[1]! } : { source: m[1]!, flags: m[2]! };
}

// 改名规则必须与 `@jotl/core` 打印器一致(大驼峰, 去掉非字母数字, 数字开头加 `T`, 重名加序号), 否则打印器会再改一次名, 迁移出的 Jotl 与 schema 不再对应.
function sanitizeTypeName(name: string, used: ReadonlySet<string>): string {
	const parts = name.split(/[^A-Za-z0-9]+/).filter(p => p !== "");
	let base = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join("");
	if (!/^[A-Z]/.test(base)) base = `T${base}`;
	if (!used.has(base)) return base;
	let i = 2;
	while (used.has(`${base}${i}`)) i++;
	return `${base}${i}`;
}

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function json(value: unknown): string {
	return JSON.stringify(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function setUi(node: JsonSchemaObject, key: string, value: unknown): void {
	node["x-ui"] = { ...node["x-ui"], [key]: value };
}

function setUiProp(node: JsonSchemaObject, key: string, value: FengdieJsonMetaValue): void {
	const ui = node["x-ui"] ?? {};
	node["x-ui"] = { ...ui, props: { ...ui.props, [key]: value } };
}

/** 字段转换结果: 父对象据此写 `required` 与分组. */
interface Field {
	schema: JsonSchemaObject;
	required: boolean;
	group?: string;
}

/** 单个节点转换期间的累积状态. */
interface NodeState {
	node: FengdieJsonNode;
	pointer: string;
	schema: JsonSchemaObject;
	trace: Record<string, unknown>;
	required: boolean;
	group?: string;
	firstLevel: boolean;
	defaultKey?: string;
	/** 包含当前字段的对象(凤蝶 `if` 中 `$.` 的求值基准); 根对象时为其自身. */
	parent: FengdieJsonNode | undefined;
}

export interface FengdieJsonToSchemaOptions {
	/** 源码位置表(由 `parseFengdieJson` 给出); 缺省时诊断位置为 fengdie JSON schema 中的指针. */
	origins?: FengdieJsonOrigins;
	/** 指针诊断所属的文档名. */
	file?: string;
}

class Converter {
	readonly diagnostics: Diagnostic[] = [];
	private failed = false;

	constructor(private readonly options: FengdieJsonToSchemaOptions) {}

	document(fengdieJson: unknown): JsonSchemaObject | undefined {
		if (!isRecord(fengdieJson)) return this.invalid("", metaReason("notObject"));
		if (typeof fengdieJson.type === "string") {
			const root = this.root(fengdieJson as unknown as FengdieJsonNode, "");
			if (this.failed) return undefined;
			return {
				$schema: JSON_SCHEMA_DIALECT,
				$ref: `#/$defs/${ROOT_TYPE_NAME}`,
				"x-ui": { version: 1 },
				$defs: { [ROOT_TYPE_NAME]: root },
			};
		}
		const names = Object.keys(fengdieJson);
		const used = new Set(names.filter(isTypeName));
		const defs: [string, JsonSchema][] = [];
		for (const name of names) {
			const pointer = appendPointer("", name);
			const value = fengdieJson[name];
			if (!isRecord(value) || typeof value.type !== "string")
				return this.invalid(pointer, metaReason("noType"));
			let printed = name;
			if (!isTypeName(name)) {
				printed = sanitizeTypeName(name, used);
				used.add(printed);
				this.warn("JOTL8117", { name, newName: printed }, this.locate(value, pointer));
			}
			defs.push([printed, this.root(value as unknown as FengdieJsonNode, pointer)]);
		}
		if (this.failed) return undefined;
		// Jotl 文件总有根, 凤蝶的多个导出并列无主次: 取第一个为根, 其余留作命名类型.
		if (defs.length > 1) {
			const first = names[0]!;
			this.warn(
				"JOTL8121",
				{
					name: defs[0]![0],
					others: defs
						.slice(1)
						.map(([name]) => `\`${name}\``)
						.join(", "),
				},
				this.locate(fengdieJson[first] as object, appendPointer("", first))
			);
		}
		const head: JsonSchemaObject =
			defs.length > 0 ? { $ref: `#/$defs/${defs[0]![0]}`, "x-ui": { version: 1 } } : {};
		return { $schema: JSON_SCHEMA_DIALECT, ...head, $defs: Object.fromEntries(defs) };
	}

	private root(node: FengdieJsonNode, pointer: string): JsonSchemaObject {
		// 根对象自身 if 的 `$.` 从根数据取值, 基准取其自身, 与字段所在对象一致.
		const state = this.state(node, pointer, false, node);
		// 无损保留在 `x-fengdie` 的信息不报警告; 警告只用于真正丢失的信息.
		if (node.lottery === true) state.trace.lottery = true;
		if (node.public === true) state.trace.public = true;
		return this.convert(state, true).schema;
	}

	private state(
		node: FengdieJsonNode,
		pointer: string,
		firstLevel: boolean,
		parent: FengdieJsonNode | undefined
	): NodeState {
		return { node, pointer, schema: {}, trace: {}, required: false, firstLevel, parent };
	}

	/** isRoot 时 node 为根: 其子字段是第一层字段, 可分组. */
	private convert(state: NodeState, isRoot: boolean): Field {
		const { node } = state;
		let kind = classify(node.type);
		if (kind === undefined) {
			this.warn("JOTL8111", { type: node.type }, this.locate(node, state.pointer));
			kind = { kind: "leaf", type: "string" };
		}
		const label = typeof node.description === "string" ? node.description.trim() : "";
		if (label !== "") state.schema.title = label;
		if (TRACED_TYPES.has(node.type.toLowerCase()) || NAMESPACE_RE.test(node.type))
			state.trace.type = node.type;

		switch (kind.kind) {
			case "leaf":
				Object.assign(state.schema, clone(LEAF_SCHEMAS[kind.type]!));
				break;
			case "enum":
				break;
			case "scalarArray":
				Object.assign(state.schema, {
					type: "array",
					items: clone(LEAF_SCHEMAS[kind.element]!),
				});
				break;
			case "object":
				Object.assign(state.schema, this.object(node, state.pointer, isRoot));
				break;
			case "array":
				Object.assign(state.schema, {
					type: "array",
					items: this.object(node, state.pointer, isRoot),
				});
				break;
			case "fixed":
				Object.assign(state.schema, {
					type: "object",
					properties: clone(FIXED_SHAPES[kind.type]!),
				});
				break;
		}
		const enumInfo = kind.kind === "enum" ? this.enumBase(state) : undefined;
		this.applyMeta(state, kind, enumInfo);
		if (enumInfo !== undefined)
			this.enumWidget(state.schema, enumInfo.multiple, enumInfo.count);
		if (Object.keys(state.trace).length > 0) state.schema["x-fengdie"] = state.trace;
		const field: Field = { schema: state.schema, required: state.required };
		if (state.group !== undefined) field.group = state.group;
		return field;
	}

	/** properties → `{type: object, properties, required?, x-ui.groups?}`. */
	private object(node: FengdieJsonNode, pointer: string, isRoot: boolean): JsonSchemaObject {
		const props = node.properties;
		const out: JsonSchemaObject = { type: "object", properties: {} };
		if (props === undefined) {
			delete out.properties;
			return out;
		}
		if (!isRecord(props)) {
			this.invalid(appendPointer(pointer, "properties"), metaReason("notObject"));
			return out;
		}
		const required: string[] = [];
		const groups: XUiGroup[] = [];
		const properties = new Map<string, JsonSchemaObject>();
		for (const [key, child] of Object.entries(props)) {
			const childPointer = appendPointer(appendPointer(pointer, "properties"), key);
			if (!isRecord(child) || typeof child.type !== "string") {
				this.invalid(childPointer, metaReason("noType"));
				continue;
			}
			const field = this.convert(
				this.state(child as unknown as FengdieJsonNode, childPointer, isRoot, node),
				false
			);
			properties.set(key, field.schema);
			if (field.required) required.push(key);
			if (field.group !== undefined) {
				const title = fengdieJsonGroupTitle(field.group);
				const group = groups.find(g => g.title === title);
				if (group === undefined) groups.push({ title, fields: [key] });
				else group.fields.push(key);
			}
		}
		// Jotl 编译空对象体 `{}` 时不写 properties.
		if (properties.size === 0) delete out.properties;
		else out.properties = Object.fromEntries(properties);
		if (required.length > 0) out.required = required;
		// 决策 D2: 第一层 `group` 渲染为根对象的分组.
		if (groups.length > 0) setUi(out, "groups", groups);
		return out;
	}

	private enumBase(state: NodeState): {
		members: { value: string; title?: string }[];
		multiple: boolean;
		count: number;
	} {
		const items = Array.isArray(state.node.items) ? state.node.items : [];
		const members: { value: string; title?: string }[] = [];
		items.forEach((item: FengdieJsonEnumItem, i) => {
			const value = String(item.value);
			if (members.some(m => m.value === value)) {
				this.warn(
					"JOTL8113",
					{ value },
					this.locate(
						item,
						appendPointer(appendPointer(state.pointer, "items"), String(i))
					)
				);
				return;
			}
			const title = typeof item.label === "string" ? item.label.trim() : "";
			members.push(title === "" ? { value } : { value, title });
		});
		const multipleValue = state.node.meta?.multiple;
		const multiple = multipleValue === true;
		let element: JsonSchemaObject;
		if (members.length === 0) {
			this.warn("JOTL8114", {}, this.locate(state.node, state.pointer));
			element = { ...LEAF_SCHEMAS.string };
		} else if (members.some(m => m.title !== undefined)) {
			element = {
				type: "string",
				oneOf: members.map(m =>
					m.title === undefined ? { const: m.value } : { const: m.value, title: m.title }
				),
			};
		} else if (members.length === 1) {
			element = { type: "string", const: members[0]!.value };
		} else {
			element = { type: "string", enum: members.map(m => m.value) };
		}
		Object.assign(
			state.schema,
			multiple ? { type: "array", items: element, uniqueItems: true } : element
		);
		return { members, multiple, count: members.length };
	}

	/** 保持凤蝶的观感: 多选为复选框组, 选项不多的单选为单选按钮组; Jotl 的默认都是下拉. */
	private enumWidget(schema: JsonSchemaObject, multiple: boolean, count: number): void {
		if (multiple && count > 0) setUi(schema, "widget", "checkbox");
		else if (!multiple && count >= 2 && count <= FENGDIE_RADIO_MAX)
			setUi(schema, "widget", "radio");
	}

	private applyMeta(
		state: NodeState,
		kind: Kind,
		enumInfo: { members: { value: string }[]; multiple: boolean } | undefined
	): void {
		const meta = state.node.meta;
		if (meta === undefined) return;
		if (!isRecord(meta)) {
			this.invalid(appendPointer(state.pointer, "meta"), metaReason("notObject"));
			return;
		}
		const allowed = fengdieJsonMetaKeys(state.node.type);
		const schema = state.schema;
		const isArray = schema.type === "array" && kind.kind !== "enum";
		const isString = kind.kind === "leaf" && STRING_LEAVES.has(kind.type);
		let defaultKey: string | undefined;
		for (const [key, value] of Object.entries(meta) as [string, FengdieJsonMetaValue][]) {
			const at = this.locate(state.node, state.pointer, key);
			if (!(allowed?.includes(key) || FENGDIE_JSON_CUSTOM_META_RE.test(key))) {
				if (allowed === undefined)
					this.warn("JOTL8118", { type: state.node.type, key }, at);
				else this.warn("JOTL8105", { key, type: state.node.type }, at);
				continue;
			}
			switch (key) {
				case "description":
					this.applyString(schema, key, value, "description", at);
					continue;
				case "default":
				case "defaultValue":
					if (defaultKey === undefined || key === "default") {
						if (defaultKey !== undefined) this.warn("JOTL8115", {}, at);
						defaultKey = key;
					} else this.warn("JOTL8115", {}, at);
					continue;
				case "required":
					if (typeof value === "boolean") state.required = value;
					else this.invalidMeta(key, metaReason("boolean"), at);
					continue;
				case "if": {
					// 凤蝶编辑器以字段所在对象的数据求值 if(simple-evaluate 的 context), `$.` 与无前缀等价;
					// 对应 visibleIf 叶子的 base: "node", 类型解析也基于该对象的字段.
					const parent = state.parent;
					const condition =
						typeof value === "string"
							? parseIfExpression(value, tokens => ifPathType(parent, tokens))
							: undefined;
					if (condition !== undefined) {
						setUi(schema, "visibleIf", withNodeBase(condition));
						continue;
					}
					break;
				}
				case "group":
					if (state.firstLevel && typeof value === "string" && value !== "") {
						state.group = value;
						continue;
					}
					break;
				case "multiple":
					if (kind.kind === "enum") {
						if (typeof value !== "boolean")
							this.invalidMeta(key, metaReason("boolean"), at);
						continue;
					}
					break;
				case "minLength":
				case "maxLength":
					if (isString || isArray) {
						const keyword = isArray
							? key === "minLength"
								? "minItems"
								: "maxItems"
							: key;
						this.applyLength(schema, key, value, keyword, at);
						continue;
					}
					break;
				case "min":
				case "max":
					if (kind.kind === "leaf" && kind.type === "number") {
						const n = toNumber(value);
						if (n === undefined) this.invalidMeta(key, metaReason("number"), at);
						else schema[key === "min" ? "minimum" : "maximum"] = n;
						continue;
					}
					break;
				case "step":
					if (kind.kind === "leaf" && kind.type === "number") {
						setUiProp(schema, key, value);
						continue;
					}
					break;
				case "regExp":
					if (isString) {
						this.applyPattern(state, value, at);
						continue;
					}
					break;
				case "errorMsg":
					if (isString) {
						this.applyString(schema, key, value, "errorMessage", at);
						continue;
					}
					break;
				case "placeholder":
					if (isString) {
						setUiProp(schema, key, value);
						continue;
					}
					break;
				case "showKey":
					if (isArray) {
						const items = schema.items as JsonSchemaObject;
						if (
							typeof value === "string" &&
							items.properties !== undefined &&
							Object.hasOwn(items.properties, value)
						) {
							setUi(schema, "summary", value);
						} else {
							this.invalidMeta(key, metaReason("notAField"), at);
						}
						continue;
					}
					break;
			}
			if (kind.kind === "leaf" && kind.type === "image" && IMAGE_PROPS.has(key)) {
				setUiProp(schema, key, value);
				continue;
			}
			// 决策 D3: 其余元数据原样进入 `x-fengdie`, 无损保留, 不报警告.
			state.trace[
				RESERVED_TRACE_KEYS.has(key)
					? `meta${key.charAt(0).toUpperCase()}${key.slice(1)}`
					: key
			] = value;
		}
		if (defaultKey !== undefined) {
			const at = this.locate(state.node, state.pointer, defaultKey);
			if (enumInfo !== undefined)
				this.applyEnumDefault(
					schema,
					meta[defaultKey]!,
					enumInfo.members,
					enumInfo.multiple,
					at
				);
			else this.applyDefault(schema, kind, meta[defaultKey]!, at);
		}
	}

	private applyLength(
		schema: JsonSchemaObject,
		key: string,
		value: FengdieJsonMetaValue,
		keyword: "minLength" | "maxLength" | "minItems" | "maxItems",
		at: DiagnosticLocation | undefined
	): void {
		const n = toNumber(value);
		if (n === undefined || !Number.isInteger(n) || n < 0)
			this.invalidMeta(key, metaReason("nonNegativeInteger"), at);
		// 下限 0 等于不限, 与不写等价; 不写出, 迁移出的 Jotl 也不带多余的 `minLength: 0`.
		else if (n === 0 && (keyword === "minLength" || keyword === "minItems"))
			delete schema[keyword];
		else schema[keyword] = n;
	}

	private applyPattern(
		state: NodeState,
		value: FengdieJsonMetaValue,
		at: DiagnosticLocation | undefined
	): void {
		if (typeof value !== "string" || value === "")
			return this.invalidMeta("regExp", metaReason("nonEmptyString"), at);
		const { source, flags } = splitRegExp(value);
		if (compilePattern(source) === undefined)
			return this.invalidMeta("regExp", metaReason("invalidPattern"), at);
		let pattern = source;
		let kept = "";
		for (const flag of flags ?? "") {
			if (flag === "g") continue;
			const folded =
				flag === "i" ? foldCase(source, flags?.includes("u") === true) : undefined;
			if (folded !== undefined) pattern = folded;
			else {
				this.warn(flag === "i" ? "JOTL8119" : "JOTL8120", { flag }, at);
				kept += flag;
			}
		}
		state.schema.pattern = pattern;
		if (kept !== "") state.trace.regExpFlags = kept;
	}

	private applyString(
		schema: JsonSchemaObject,
		key: string,
		value: FengdieJsonMetaValue,
		keyword: "description" | "errorMessage",
		at: DiagnosticLocation | undefined
	): void {
		if (typeof value !== "string" || value.trim() === "")
			this.invalidMeta(key, metaReason("nonEmptyString"), at);
		else schema[keyword] = value;
	}

	private applyDefault(
		schema: JsonSchemaObject,
		kind: Kind,
		value: FengdieJsonMetaValue,
		at: DiagnosticLocation | undefined
	): void {
		const typeName = kind.kind === "leaf" ? kind.type : String(schema.type);
		let converted: unknown;
		if (kind.kind === "leaf" && STRING_LEAVES.has(kind.type)) converted = String(value);
		else if (kind.kind === "leaf" && (kind.type === "number" || kind.type === "date"))
			converted = toNumber(value);
		else if (kind.kind === "leaf" && kind.type === "boolean") {
			converted =
				typeof value === "boolean"
					? value
					: value === "true"
						? true
						: value === "false"
							? false
							: undefined;
		} else if (typeof value === "string") {
			// 对象与数组类的默认值只能写成 JSON 字符串.
			try {
				converted = JSON.parse(value);
			} catch {
				converted = undefined;
			}
		}
		if (converted === undefined || !this.satisfies(schema, converted)) {
			this.warn("JOTL8108", { value: json(value), type: typeName }, at);
			return;
		}
		if (converted !== value)
			this.warn(
				"JOTL8107",
				{ value: json(value), type: typeName, converted: json(converted) },
				at
			);
		schema.default = converted as JsonSchemaObject["default"];
	}

	private applyEnumDefault(
		schema: JsonSchemaObject,
		value: FengdieJsonMetaValue,
		members: readonly { value: string }[],
		multiple: boolean,
		at: DiagnosticLocation | undefined
	): void {
		const typeName = multiple ? "enum[multiple: true]" : "enum";
		const scalar = String(value);
		if (members.length > 0 && !members.some(m => m.value === scalar)) {
			this.warn("JOTL8108", { value: json(value), type: typeName }, at);
			return;
		}
		const converted = multiple ? [scalar] : scalar;
		if (converted !== value)
			this.warn(
				"JOTL8107",
				{ value: json(value), type: typeName, converted: json(converted) },
				at
			);
		schema.default = converted;
	}

	/** 与 Jotl 编译期默认值检查同口径: 字符串长度按码点计. */
	private satisfies(schema: JsonSchemaObject, value: unknown): boolean {
		const type = schema.type;
		if (type === "string" && typeof value !== "string") return false;
		if ((type === "number" || type === "integer") && typeof value !== "number") return false;
		if (type === "integer" && !Number.isInteger(value)) return false;
		if (type === "object" && !isRecord(value)) return false;
		if (type === "array" && !Array.isArray(value)) return false;
		if (typeof value === "string") {
			const length = [...value].length;
			if (schema.minLength !== undefined && length < schema.minLength) return false;
			if (schema.maxLength !== undefined && length > schema.maxLength) return false;
			if (schema.pattern !== undefined && !compilePattern(schema.pattern)!.test(value))
				return false;
		}
		if (typeof value === "number") {
			if (schema.minimum !== undefined && value < schema.minimum) return false;
			if (schema.maximum !== undefined && value > schema.maximum) return false;
		}
		return true;
	}

	private invalidMeta(key: string, reason: string, at: DiagnosticLocation | undefined): void {
		this.warn("JOTL8106", { key, reason }, at);
	}

	private invalid(pointer: string, reason: string): undefined {
		this.failed = true;
		this.diagnostics.push(
			migrateDiagnostic(
				"JOTL8007",
				{ reason: `${pointer === "" ? l10n("根", "root") : pointer}: ${reason}` },
				{ location: this.pointerAt(pointer) }
			)
		);
		return undefined;
	}

	private pointerAt(pointer: string): DiagnosticLocation {
		return this.options.file === undefined
			? { kind: "pointer", pointer }
			: { kind: "pointer", pointer, document: this.options.file };
	}

	/** 有源码位置表时取源码位置, 否则取 fengdie JSON schema 中的指针. */
	private locate(
		node: object,
		pointer: string,
		metaKey?: string
	): DiagnosticLocation | undefined {
		const origins = this.options.origins;
		if (origins !== undefined) {
			const origin = origins.get(node);
			if (origin === undefined) return undefined;
			const range =
				metaKey === undefined ? origin.range : (origin.meta?.get(metaKey) ?? origin.range);
			return { kind: "source", range };
		}
		return this.pointerAt(
			metaKey === undefined ? pointer : appendPointer(appendPointer(pointer, "meta"), metaKey)
		);
	}

	private warn(
		code: MigrateDiagnosticCode,
		params: Record<string, string>,
		location: DiagnosticLocation | undefined
	): void {
		this.diagnostics.push(
			migrateDiagnostic(code, params, location === undefined ? {} : { location })
		);
	}
}

/** 把 fengdie JSON schema 转为 JSON Schema 2020-12 文档; 关键字尚未按规范化顺序排列. 结构不合法(JOTL8007)时 value 为 undefined. */
export function fengdieJsonToSchema(
	fengdieJson: FengdieJson | unknown,
	options: FengdieJsonToSchemaOptions = {}
): Result<JsonSchemaObject> {
	const converter = new Converter(options);
	const schema = converter.document(fengdieJson);
	return { value: schema, diagnostics: converter.diagnostics };
}

/** fengdieJson 类型名是否被识别(含 `命名空间.组件` 写法); 供输入类型判定使用. */
export function isKnownFengdieJsonType(type: string): boolean {
	return classify(type) !== undefined || FENGDIE_JSON_TYPES.has(type.toLowerCase());
}
