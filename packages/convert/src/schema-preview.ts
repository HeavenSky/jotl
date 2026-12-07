// 浏览器和编辑器共用的 JSON Schema 预览输入，保留原文用于定位诊断。
import { fail, locateJsonError, ok, type JsonSchema, type Result } from "@jotl/core";
import { upgradeDiagnostic, upgradeSchema } from "./migrate/upgrade/index.js";

export function parseSchemaPreview(text: string, uri: string): Result<JsonSchema> {
	const jsonText = text.replace(/^\uFEFF/, "");
	let input: unknown;
	try {
		input = JSON.parse(jsonText);
	} catch {
		let offset = text.length - jsonText.length;
		try {
			offset += locateJsonError(jsonText)?.offset ?? 0;
		} catch (error) {
			if (!(error instanceof RangeError)) throw error;
		}
		const before = text.slice(0, offset);
		const line = before.split("\n").length;
		const column = offset - before.lastIndexOf("\n");
		const start = { offset, line, column };
		return fail([
			upgradeDiagnostic(
				"JOTL3010",
				{},
				{ location: { kind: "source", range: { file: uri, start, end: start } } }
			),
		]);
	}
	try {
		const detected = upgradeSchema(input, { uri });
		const result =
			detected.value === undefined && detected.diagnostics.some(d => d.code === "JOTL3001")
				? upgradeSchema(input, { uri, version: "2020-12" })
				: detected;
		return result.value === undefined
			? fail(result.diagnostics)
			: ok(result.value.schema, result.diagnostics);
	} catch (error) {
		if (!(error instanceof RangeError)) throw error;
		return fail([upgradeDiagnostic("JOTL3011")]);
	}
}
