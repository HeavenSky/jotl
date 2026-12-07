// URL 导入只读取单份有界的 JSON 文档，下载错误与解析错误分别返回。
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSchemaUrl } from "../src/schema-url.js";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("loadSchemaUrl", () => {
	const address = "https://example.com/schema.json";

	it.each(["file:///etc/schema.json", "https://user:password@example.com/schema.json"])(
		"拒绝不支持的链接 %s，且不发请求",
		async url => {
			const fetch = vi.fn();
			vi.stubGlobal("fetch", fetch);
			expect(await loadSchemaUrl(url)).toEqual({ error: "invalidUrl" });
			expect(fetch).not.toHaveBeenCalled();
		}
	);

	it("保留 HTTP 状态，拒绝可读但不是 schema 的响应", async () => {
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(new Response(null, { status: 404 }))
			.mockResolvedValueOnce(new Response("<html>Not a schema</html>"));
		vi.stubGlobal("fetch", fetch);
		expect(await loadSchemaUrl(address)).toEqual({ error: "http", status: 404 });
		expect(await loadSchemaUrl(address)).toEqual({ error: "invalidJson" });
	});

	it("流式响应超限时取消读取", async () => {
		let cancelled = false;
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new Uint8Array(2 * 1024 * 1024 + 1));
			},
			cancel() {
				cancelled = true;
			},
		});
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body)));
		expect(await loadSchemaUrl(address)).toEqual({ error: "tooLarge" });
		expect(cancelled).toBe(true);
	});

	it("超时请求有明确的错误状态", async () => {
		vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
		vi.stubGlobal(
			"fetch",
			vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError"))
		);
		expect(await loadSchemaUrl(address)).toEqual({ error: "timeout" });
	});
});
