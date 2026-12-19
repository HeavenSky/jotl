// 按工作区依赖图提醒插件捆绑源码的变化, 同时识别迁移前的标签.
import { execFileSync } from "node:child_process";
import { relative } from "node:path";

const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8", timeout: 30_000 }).trim();

const last = run(
	"git",
	"describe",
	"--tags",
	"--abbrev=0",
	"--always",
	"--match",
	"vscode@*",
	"--match",
	"vscode-v*"
);
if (!last.startsWith("vscode")) process.exit(0);

const packages = JSON.parse(
	run("pnpm", "--filter", "vscode-jotl...", "list", "--depth", "-1", "--json")
);
const sources = packages
	.filter(pkg => !pkg.name.startsWith("_"))
	.map(pkg => relative(process.cwd(), pkg.path) + "/src");
const changed = run(
	"git",
	"--literal-pathspecs",
	"diff",
	"--name-only",
	last,
	"HEAD",
	"--",
	...sources,
	"pnpm-lock.yaml"
);
if (changed) {
	const count = changed.split("\n").length;
	console.log(
		`::warning::${last} 之后插件打包的源码有改动(${count} 个文件), 需要时升级 packages/vscode 版本并推送 vscode@<版本>`
	);
}
