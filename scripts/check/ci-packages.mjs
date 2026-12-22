// 按提交差异或手动指定的目录选择工作区项目.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function plan({ target, files = [] }) {
	const paths = new Set();
	for (const file of files) {
		if (/(^|\/)docs?\/|\.(md|mdx|rst)$|\/(MIT-)?LICENSE(\.txt)?$/.test(file)) continue;
		paths.add(file.split("/").slice(0, 2).join("/"));
	}
	const all = target === "all" || paths.has("packages/_shared");
	const projects = ["packages", "apps"].flatMap(root =>
		readdirSync(root).flatMap(name => {
			const dir = root + "/" + name;
			if (name.startsWith("_") || !existsSync(dir + "/package.json")) return [];
			if (!/^[\w.-]+$/.test(name)) throw Error("无效的工作区目录名");
			return all || target === name || paths.has(dir) ? [dir] : [];
		})
	);
	if (target && !projects.length) throw Error("未找到目标项目, 请填写目录名或 all");
	return projects;
}

function changedFiles() {
	const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
	const pr = event.pull_request;
	const emptyTree = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
	const range = pr
		? [pr.base.sha + "..." + pr.head.sha]
		: [/^0+$/.test(event.before) ? emptyTree : event.before, event.after];
	return execFileSync("git", ["diff", "--name-only", "-z", "--no-renames", ...range, "--"], {
		encoding: "utf8",
		timeout: 30000,
		maxBuffer: 16 * 1024 * 1024,
	}).split("\0");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const options =
		process.env.GITHUB_EVENT_NAME === "workflow_dispatch"
			? { target: process.env.TARGET?.trim() || "all" }
			: { files: changedFiles() };
	console.log(`projects=${JSON.stringify(plan(options))}`);
}
