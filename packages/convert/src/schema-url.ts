// 从用户指定的 HTTP(S) 地址读取单个 JSON Schema 文档。
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 2 * 1024 * 1024;

export type SchemaUrlResult =
	| { text: string }
	| { error: "invalidUrl" | "unavailable" | "timeout" | "tooLarge" | "invalidJson" }
	| { error: "http"; status: number };

export async function loadSchemaUrl(
	address: string,
	signal?: AbortSignal
): Promise<SchemaUrlResult> {
	let url: URL;
	try {
		url = new URL(address.trim());
	} catch {
		return { error: "invalidUrl" };
	}
	if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
		return { error: "invalidUrl" };
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	try {
		const response = await fetch(url, {
			signal: signal === undefined ? timeout : AbortSignal.any([timeout, signal]),
			credentials: "omit",
			referrerPolicy: "no-referrer",
		});
		if (!response.ok) {
			await response.body?.cancel();
			return { error: "http", status: response.status };
		}
		if (response.body === null) return { error: "invalidJson" };
		const reader = response.body.getReader();
		const decoder = new TextDecoder();
		let size = 0;
		let text = "";
		try {
			for (;;) {
				const chunk = await reader.read();
				if (chunk.done) break;
				size += chunk.value.byteLength;
				if (size > MAX_BYTES) {
					await reader.cancel();
					return { error: "tooLarge" };
				}
				text += decoder.decode(chunk.value, { stream: true });
			}
			text += decoder.decode();
		} finally {
			reader.releaseLock();
		}
		let schema: unknown;
		try {
			schema = JSON.parse(text);
		} catch {
			return { error: "invalidJson" };
		}
		if (
			typeof schema !== "boolean" &&
			(typeof schema !== "object" || schema === null || Array.isArray(schema))
		)
			return { error: "invalidJson" };
		return { text };
	} catch {
		return { error: timeout.aborted ? "timeout" : "unavailable" };
	}
}
