// 验证 Jotl 的工作区路径和手动范围.
import assert from "node:assert/strict";
import { test } from "node:test";
import { plan } from "./ci-packages.mjs";

test("混合提交只选改动项目, 不把文档、共享说明和根配置算成源码", () => {
	const files = [
		"packages/core/src/index.ts",
		"packages/core/package.json",
		"apps/playground/src/app.tsx",
		"packages/form/zh/docs/demo.ts",
		"packages/vscode/README.md",
		"packages/_shared/fixtures/README.md",
		"pnpm-lock.yaml",
	];
	assert.deepEqual(plan({ files }), ["packages/core", "apps/playground"]);
	assert.deepEqual(plan({ files: files.slice(3) }), []);
});

test("共享源码覆盖所有使用者, 手动可选单包、应用或全仓", () => {
	const all = plan({ target: "all" });
	assert.deepEqual(plan({ files: ["packages/_shared/test/fixtures.ts"] }), all);
	assert.ok(all.includes("packages/vscode") && all.includes("apps/playground"));
	assert.deepEqual(plan({ target: "form" }), ["packages/form"]);
	assert.deepEqual(plan({ target: "playground" }), ["apps/playground"]);
	assert.throws(() => plan({ target: "missing" }), /未找到目标项目/);
});
