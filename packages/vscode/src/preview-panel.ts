// 预览面板(E6): 命令 `jotl.showPreview` 在编辑器旁打开 webview, 展示当前 Jotl 文档的 JSON Schema, TS 与表单预览, 随编辑与切换编辑器更新;
// 设置 `jotl.preview.loadWidgetModules` 开启时把扩展组件模块的来源放进 CSP 与 localResourceRoots;
// 再开启 `jotl.preview.allowModuleStyles` 时 CSP 另放行模块自带的样式.
import { dirname } from "node:path";
import { loadSchemaUrl } from "@jotl/convert/schema-url";
import type { PreviewContent, PreviewParams } from "@jotl/language-server";
import {
	commands,
	type Disposable,
	env,
	l10n,
	ProgressLocation,
	type TextDocument,
	Uri,
	ViewColumn,
	type WebviewPanel,
	window,
	workspace,
} from "vscode";
import { localModulePath, schemaModuleImports } from "./preview-config.js";
import { createNonce, renderPreviewHtml } from "./preview-html.js";
import {
	LOAD_WIDGET_MODULES_SETTING,
	type PreviewModules,
	SHARED_MODULE_SHIMS,
	schemaModuleRefs,
	type WidgetModuleRef,
} from "./preview-modules.js";
import { isFromWebview, type ToWebview } from "./preview-protocol.js";
import { createPreviewText, formatText, type PreviewText } from "./preview-text.js";

/** 必须等于 package.json 中 `contributes.commands` 声明的命令名. */
export const SHOW_PREVIEW_COMMAND = "jotl.showPreview";
export const IMPORT_SCHEMA_URL_COMMAND = "jotl.importSchemaUrl";
export const PREVIEW_VIEW_TYPE = "jotl.preview";
/** 必须等于打包脚本中预览脚本与表单样式的输出目录与文件名. */
const SCRIPT_DIR = "dist";
const SCRIPT_FILE = "preview.js";
const FORM_STYLE_FILE = "preview-form.css";
const LANGUAGE_ID = "jotl";
const SCHEMA_LANGUAGE_ID = "json";
const UPDATE_DELAY_MS = 200;
const CONFIGURATION_SECTION = "jotl";
/** 必须等于 package.json 中 `contributes.configuration` 声明的设置名(去掉 `jotl.` 前缀). */
const ALLOW_MODULE_STYLES_SETTING = "preview.allowModuleStyles";

export type RequestPreview = (params: PreviewParams) => Promise<PreviewContent | null>;
export type Log = (message: string) => void;
/** 订阅语言服务处理完 jotl.config.json 变更后的通知. */
export type OnConfigChanged = (listener: () => void) => Disposable;

class PreviewController implements Disposable {
	private panel: WebviewPanel | undefined;
	private document: TextDocument | undefined;
	private timer: ReturnType<typeof setTimeout> | undefined;
	/** 只投递最后一次请求的结果, 防止慢响应覆盖新内容. */
	private sequence = 0;
	/** 当前 HTML 外壳对应的模块与模块样式开关, 本地资源目录; 变化时重建外壳. */
	private shellKey = "";
	private readonly subscriptions: Disposable[];

	constructor(
		private readonly extensionUri: Uri,
		private readonly request: RequestPreview,
		private readonly log: Log,
		private readonly text: PreviewText,
		onConfigChanged: OnConfigChanged
	) {
		this.subscriptions = [
			workspace.onDidChangeTextDocument(({ document }) => {
				if (document === this.document) this.schedule();
			}),
			window.onDidChangeActiveTextEditor(editor => {
				const document = editor?.document;
				if (
					this.panel !== undefined &&
					document !== undefined &&
					(document.languageId === LANGUAGE_ID ||
						(document.languageId === SCHEMA_LANGUAGE_ID &&
							document.fileName.endsWith(".schema.json"))) &&
					document !== this.document
				)
					this.show(document, false);
			}),
			workspace.onDidCloseTextDocument(document => {
				if (document !== this.document) return;
				this.cancel();
				this.post({
					type: "unavailable",
					fileName: fileName(document),
					reason: this.text.documentClosed,
				});
			}),
			workspace.onDidChangeConfiguration(event => {
				if (
					[LOAD_WIDGET_MODULES_SETTING, ALLOW_MODULE_STYLES_SETTING].some(setting =>
						event.affectsConfiguration(`${CONFIGURATION_SECTION}.${setting}`)
					)
				)
					this.schedule();
			}),
			onConfigChanged(() => this.schedule()),
		];
	}

	show(document: TextDocument, reveal = true): void {
		this.document = document;
		const title = formatText(this.text.panelTitle, fileName(document));
		if (this.panel === undefined) {
			this.panel = this.createPanel(title);
			// 新面板等 webview 发来 ready 后再投递, 脚本加载前投递的消息会丢失.
			return;
		}
		this.panel.title = title;
		if (reveal) this.panel.reveal(ViewColumn.Beside, true);
		void this.update();
	}

	private createPanel(title: string): WebviewPanel {
		const panel = window.createWebviewPanel(
			PREVIEW_VIEW_TYPE,
			title,
			{ viewColumn: ViewColumn.Beside, preserveFocus: true },
			{ enableScripts: true }
		);
		this.renderShell(panel, false, false, [], {});
		const { webview } = panel;
		webview.onDidReceiveMessage((message: unknown) => {
			if (isFromWebview(message)) void this.update();
		});
		panel.onDidDispose(() => {
			if (this.panel !== panel) return;
			this.cancel();
			this.panel = undefined;
			this.document = undefined;
		});
		return panel;
	}

	/** 设置 localResourceRoots 并写入 HTML 外壳(imports 是 schema 中本地模块地址的 import map 项); 重写外壳会重新加载 webview, 加载后它再发 ready. */
	private renderShell(
		panel: WebviewPanel,
		load: boolean,
		styles: boolean,
		moduleRoots: readonly Uri[],
		imports: Readonly<Record<string, string>>
	): void {
		const scriptRoot = Uri.joinPath(this.extensionUri, SCRIPT_DIR);
		const { webview } = panel;
		webview.options = { enableScripts: true, localResourceRoots: [scriptRoot, ...moduleRoots] };
		const asUri = (file: string) =>
			webview.asWebviewUri(Uri.joinPath(scriptRoot, file)).toString();
		webview.html = renderPreviewHtml({
			cspSource: webview.cspSource,
			nonce: createNonce(),
			scriptUri: asUri(SCRIPT_FILE),
			formStyleUri: asUri(FORM_STYLE_FILE),
			title: panel.title,
			text: this.text,
			lang: env.language,
			...(load
				? {
						allowModuleStyles: styles,
						sharedModules: {
							...imports,
							...Object.fromEntries(
								Object.entries(SHARED_MODULE_SHIMS).map(([specifier, file]) => [
									specifier,
									asUri(file),
								])
							),
						},
					}
				: {}),
		});
		this.shellKey = shellKey(load, styles, moduleRoots, imports);
	}

	/**
	 * 把语言服务给出的配置模块中的本地模块换成 webview 地址; 开启时收集需要放行的本地目录,
	 * 并把 schema 中 file: 与盘符地址映射到 webview 地址(webview 原样 import() 这些地址, 由 import map 改写).
	 */
	private resolveModules(
		panel: WebviewPanel,
		document: TextDocument,
		content: PreviewContent
	): { modules: PreviewModules; styles: boolean; roots: Uri[]; imports: Record<string, string> } {
		const configuration = workspace.getConfiguration(CONFIGURATION_SECTION, document.uri);
		const load =
			document.languageId === LANGUAGE_ID &&
			configuration.get<boolean>(LOAD_WIDGET_MODULES_SETTING, false) === true;
		const { webview } = panel;
		const isFile = document.uri.scheme === "file";
		const documentDir = isFile ? dirname(document.uri.fsPath) : undefined;
		const configDir =
			content.configFile === undefined ? undefined : dirname(content.configFile);
		const dirs = new Set<string>();
		const config: Record<string, WidgetModuleRef> = {};
		for (const [name, ref] of Object.entries(content.modules)) {
			const path =
				configDir === undefined ? undefined : localModulePath(ref.module, configDir);
			if (path === undefined) {
				config[name] = ref;
				continue;
			}
			config[name] = { ...ref, module: webview.asWebviewUri(Uri.file(path)).toString() };
			dirs.add(dirname(path));
		}
		if (!load)
			return {
				modules: { load, config, baseUrl: undefined },
				styles: false,
				roots: [],
				imports: {},
			};
		const schema: unknown =
			content.schema === undefined ? undefined : JSON.parse(content.schema);
		// 只在确有模块要加载时放宽样式; 没有模块时 CSP 与关闭该设置时相同.
		const styles =
			configuration.get<boolean>(ALLOW_MODULE_STYLES_SETTING, false) === true &&
			(Object.keys(config).length > 0 || Object.keys(schemaModuleRefs(schema)).length > 0);
		let imports: Record<string, string> = {};
		if (documentDir !== undefined) {
			const found = schemaModuleImports(schema, documentDir, file =>
				webview.asWebviewUri(Uri.file(file)).toString()
			);
			imports = found.imports;
			for (const dir of found.dirs) dirs.add(dir);
		}
		const folder = workspace.getWorkspaceFolder(document.uri);
		const roots = [
			...(folder === undefined ? [] : [folder.uri]),
			...[...dirs].sort().map(dir => Uri.file(dir)),
		];
		const baseUrl =
			documentDir === undefined
				? undefined
				: `${webview.asWebviewUri(Uri.file(documentDir)).toString().replace(/\/$/, "")}/`;
		return { modules: { load, config, baseUrl }, styles, roots, imports };
	}

	private cancel(): void {
		if (this.timer !== undefined) clearTimeout(this.timer);
		this.timer = undefined;
		this.sequence++;
	}

	private schedule(): void {
		if (this.panel === undefined) return;
		if (this.timer !== undefined) clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			this.timer = undefined;
			void this.update();
		}, UPDATE_DELAY_MS);
	}

	private async update(): Promise<void> {
		const document = this.document;
		if (document === undefined || this.panel === undefined) return;
		if (document.isClosed) {
			this.post({
				type: "unavailable",
				fileName: fileName(document),
				reason: this.text.documentClosed,
			});
			return;
		}
		const sequence = ++this.sequence;
		let message: ToWebview;
		try {
			const content = await this.request({
				textDocument: { uri: document.uri.toString() },
				...(document.languageId === SCHEMA_LANGUAGE_ID
					? { schemaText: document.getText() }
					: {}),
			});
			if (content === null) {
				message = {
					type: "unavailable",
					fileName: fileName(document),
					reason: this.text.notOpened,
				};
			} else {
				const panel = this.panel;
				if (sequence !== this.sequence || document !== this.document || panel === undefined)
					return;
				const { modules, styles, roots, imports } = this.resolveModules(
					panel,
					document,
					content
				);
				if (shellKey(modules.load, styles, roots, imports) !== this.shellKey) {
					this.renderShell(panel, modules.load, styles, roots, imports);
					return;
				}
				message = { type: "update", fileName: fileName(document), content, modules };
			}
		} catch (error) {
			this.log(error instanceof Error ? (error.stack ?? error.message) : String(error));
			message = {
				type: "unavailable",
				fileName: fileName(document),
				reason: this.text.serverUnavailable,
			};
		}
		if (sequence === this.sequence && document === this.document) this.post(message);
	}

	private post(message: ToWebview): void {
		void this.panel?.webview.postMessage(message);
	}

	dispose(): void {
		this.cancel();
		this.panel?.dispose();
		for (const subscription of this.subscriptions) subscription.dispose();
	}
}

function shellKey(
	load: boolean,
	styles: boolean,
	roots: readonly Uri[],
	imports: Readonly<Record<string, string>>
): string {
	return JSON.stringify([
		load,
		styles,
		roots.map(root => root.toString()),
		Object.entries(imports).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
	]);
}

function fileName(document: TextDocument): string {
	return workspace.asRelativePath(document.uri, false);
}

/** 命令参数是编辑器标题栏传入的资源 Uri; 从命令面板执行时取当前编辑器. */
export function registerPreview(
	extensionUri: Uri,
	request: RequestPreview,
	log: Log,
	onConfigChanged: OnConfigChanged
): Disposable[] {
	const text = createPreviewText(l10n);
	const controller = new PreviewController(extensionUri, request, log, text, onConfigChanged);
	let pendingImport: AbortController | undefined;
	const command = commands.registerCommand(SHOW_PREVIEW_COMMAND, async (resource?: unknown) => {
		const document =
			resource instanceof Uri
				? await workspace.openTextDocument(resource)
				: window.activeTextEditor?.document;
		if (document?.languageId !== LANGUAGE_ID && document?.languageId !== SCHEMA_LANGUAGE_ID) {
			void window.showInformationMessage(text.notJotl);
			return;
		}
		pendingImport?.abort();
		controller.show(document);
	});
	const urlCommand = commands.registerCommand(
		IMPORT_SCHEMA_URL_COMMAND,
		async (url?: unknown) => {
			const address =
				typeof url === "string"
					? url
					: await window.showInputBox({ prompt: text.schemaUrlPrompt });
			if (address === undefined) return;
			pendingImport?.abort();
			const attempt = new AbortController();
			pendingImport = attempt;
			try {
				const result = await window.withProgress(
					{
						location: ProgressLocation.Notification,
						title: text.schemaImporting,
						cancellable: true,
					},
					async (_, token) => {
						if (token.isCancellationRequested) attempt.abort();
						const subscription = token.onCancellationRequested(() => attempt.abort());
						try {
							return await loadSchemaUrl(address, attempt.signal);
						} finally {
							subscription.dispose();
						}
					}
				);
				if (attempt.signal.aborted) return;
				if ("error" in result) {
					void window.showErrorMessage(
						result.error === "http"
							? formatText(text.schemaImportErrors.http, result.status)
							: text.schemaImportErrors[result.error]
					);
					return;
				}
				const document = await workspace.openTextDocument({
					language: SCHEMA_LANGUAGE_ID,
					content: result.text,
				});
				if (attempt.signal.aborted) return;
				await window.showTextDocument(document);
				if (!attempt.signal.aborted) controller.show(document);
			} finally {
				if (pendingImport === attempt) pendingImport = undefined;
			}
		}
	);
	return [controller, command, urlCommand, { dispose: () => pendingImport?.abort() }];
}
