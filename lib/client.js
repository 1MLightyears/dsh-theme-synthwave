window.__ModuleLoader__.load({
	id: "@1MLightyears/dsh-theme-synthwave",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		//#region \0dsh-css:/mnt/e/DeepSeek/dsh-theme-synthwave/src/client/OpenConfigCard.module.css.mjs
		const css = ".fRws-W_card{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);border-radius:12px;list-style:none;transition:border-color .16s,background .16s}.fRws-W_card:hover{border-color:var(--dsw-alias-label-dimmed)}.fRws-W_cardOpen{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}.fRws-W_header{appearance:none;width:100%;font:inherit;color:inherit;text-align:left;cursor:pointer;background:0 0;border:0;border-radius:12px;align-items:center;gap:12px;padding:14px 16px;display:flex}.fRws-W_header:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.fRws-W_headText{flex-direction:column;flex:1;gap:4px;min-width:0;display:flex}.fRws-W_name{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.4}.fRws-W_description{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.5}.fRws-W_chevron{color:var(--dsw-alias-label-tertiary);flex:none;transition:transform .16s}.fRws-W_chevronOpen{transform:rotate(180deg)}.fRws-W_body{border-top:1px solid var(--dsw-alias-border-l2);flex-direction:column;gap:10px;margin:0 16px;padding:12px 0;display:flex}.fRws-W_path{color:var(--dsw-alias-label-secondary);word-break:break-all;user-select:text;font-size:12px;line-height:18px}.fRws-W_actions{flex-wrap:wrap;gap:8px;display:flex}.fRws-W_button{appearance:none;border:1px solid var(--dsw-alias-border-l2);font:inherit;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border-radius:8px;padding:5px 14px;font-size:13px;line-height:1.5}.fRws-W_button:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed)}.fRws-W_button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}.fRws-W_hint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}.fRws-W_sectionTitle{color:var(--dsw-alias-label-secondary);margin-top:6px;font-size:13px;font-weight:600}.fRws-W_sourceRow{align-items:center;gap:8px;display:flex}.fRws-W_optionLabel{min-width:4em;color:var(--dsw-alias-label-secondary);flex:none;font-size:13px;line-height:1.5}.fRws-W_select,.fRws-W_input{font:inherit;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:5px 10px;font-size:13px;line-height:1.5}.fRws-W_input{flex:1;min-width:0}.fRws-W_select:focus-visible,.fRws-W_input:focus-visible,.fRws-W_textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}.fRws-W_editorHeader{align-items:center;gap:10px;display:flex}.fRws-W_dirty{color:var(--dsw-alias-state-warn-primary);font-size:12px}.fRws-W_textarea{resize:vertical;box-sizing:border-box;width:100%;min-height:220px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);white-space:pre;border-radius:8px;padding:10px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5}.fRws-W_progressRow{align-items:center;gap:10px;display:flex}.fRws-W_progressBar{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:999px;flex:1;height:8px;overflow:hidden}.fRws-W_progressFill{background:var(--dsw-alias-brand-primary);height:100%;transition:width .15s}.fRws-W_progressText{color:var(--dsw-alias-label-secondary);text-align:right;min-width:3em;font-size:12px}.fRws-W_warning{color:var(--dsw-alias-state-warn-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-state-warn-primary);word-break:break-all;border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.5}.fRws-W_mediaList{flex-direction:column;gap:6px;display:flex}.fRws-W_mediaRow{align-items:center;gap:8px;min-width:0;display:flex}.fRws-W_mediaKind{color:var(--dsw-alias-label-tertiary);flex:none;font-size:12px}.fRws-W_mediaName{min-width:0;color:var(--dsw-alias-label-secondary);word-break:break-all;user-select:text;flex:1;font-size:12px;line-height:1.5}.fRws-W_mediaEmpty{color:var(--dsw-alias-label-tertiary);font-size:12px}.fRws-W_buttonDanger{appearance:none;border:1px solid var(--dsw-alias-state-error-primary);font:inherit;color:var(--dsw-alias-state-error-primary);cursor:pointer;background:0 0;border-radius:8px;flex:none;padding:3px 10px;font-size:12px;line-height:1.5}.fRws-W_buttonDanger:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-state-error-primary)}.fRws-W_buttonDanger:focus-visible{outline:2px solid var(--dsw-alias-state-error-primary);outline-offset:1px}";
		const tagId = "@1MLightyears/dsh-theme-synthwave/OpenConfigCard.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@1MLightyears/dsh-theme-synthwave";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var OpenConfigCard_module_css_default = {
			"actions": "fRws-W_actions",
			"body": "fRws-W_body",
			"button": "fRws-W_button",
			"buttonDanger": "fRws-W_buttonDanger",
			"card": "fRws-W_card",
			"cardOpen": "fRws-W_cardOpen",
			"chevron": "fRws-W_chevron",
			"chevronOpen": "fRws-W_chevronOpen",
			"description": "fRws-W_description",
			"dirty": "fRws-W_dirty",
			"editorHeader": "fRws-W_editorHeader",
			"headText": "fRws-W_headText",
			"header": "fRws-W_header",
			"hint": "fRws-W_hint",
			"input": "fRws-W_input",
			"mediaEmpty": "fRws-W_mediaEmpty",
			"mediaKind": "fRws-W_mediaKind",
			"mediaList": "fRws-W_mediaList",
			"mediaName": "fRws-W_mediaName",
			"mediaRow": "fRws-W_mediaRow",
			"name": "fRws-W_name",
			"optionLabel": "fRws-W_optionLabel",
			"path": "fRws-W_path",
			"progressBar": "fRws-W_progressBar",
			"progressFill": "fRws-W_progressFill",
			"progressRow": "fRws-W_progressRow",
			"progressText": "fRws-W_progressText",
			"sectionTitle": "fRws-W_sectionTitle",
			"select": "fRws-W_select",
			"sourceRow": "fRws-W_sourceRow",
			"textarea": "fRws-W_textarea",
			"warning": "fRws-W_warning"
		};
		//#endregion
		//#region src/client/videoCache.ts
		const META_KEY = "dsh-theme-synthwave:video-meta";
		const CACHE_NAME = "dsh-theme-synthwave-media";
		/** 输出一条浏览器端排错日志。 */
		function log$3(message) {
			console.log("[dsh-theme-synthwave] " + message);
		}
		/** 把字节数格式化为可读文案（“12.3 MB”“862 KB”“未知”）。 */
		function formatBytes(n) {
			if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return "未知";
			if (n < 1024) return Math.round(n) + " B";
			const units = [
				"KB",
				"MB",
				"GB",
				"TB"
			];
			let v = n;
			let i = -1;
			do {
				v /= 1024;
				i++;
			} while (v >= 1024 && i < units.length - 1);
			const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
			return v.toFixed(digits) + " " + units[i];
		}
		/** 当前环境是否支持 Cache Storage（非安全上下文/旧浏览器没有该 API）。typeof 探测本身不会抛错。 */
		function cachesAvailable() {
			return typeof caches !== "undefined" && typeof caches.open === "function";
		}
		/** 读取 localStorage 中的缓存元数据映射。 */
		function readMetaMap() {
			try {
				const s = localStorage.getItem(META_KEY);
				return s ? JSON.parse(s) : {};
			} catch {
				return {};
			}
		}
		/** 写入单条缓存元数据（按 URL 作 key）。 */
		function writeMeta(url, size) {
			try {
				const m = readMetaMap();
				m[url] = {
					url,
					size,
					savedAt: Date.now()
				};
				localStorage.setItem(META_KEY, JSON.stringify(m));
			} catch {}
		}
		/** 判断当前网络是否可视为“WiFi”（非蜂窝、未开启省流）。无法判断时保守返回 false。 */
		function isWifi() {
			const conn = navigator.connection;
			if (!conn) return false;
			if (conn.saveData === true) return false;
			const type = conn.type ?? conn.effectiveType;
			if (typeof type === "string") {
				if (type === "wifi" || type === "ethernet") return true;
				if (type === "cellular" || type === "bluetooth") return false;
				if (/cell|2g|3g|4g|5g|lte|hspa|edge/i.test(type)) return false;
			}
			return false;
		}
		/** 决定是否自动播放：本机已有缓存则总是自动播放（不消耗流量），否则按 autoplay 策略。 */
		function shouldAutoplay(autoplay, cached) {
			if (cached) return true;
			if (autoplay === "always") return true;
			if (autoplay === "wifi-only") return isWifi();
			return false;
		}
		/** 检测 Cache Storage 桶中是否已缓存该 URL 的视频字节。 */
		async function hasCachedVideo(url) {
			if (!cachesAvailable()) return false;
			try {
				return await (await caches.open(CACHE_NAME)).match(url) !== void 0;
			} catch {
				return false;
			}
		}
		/**
		* 判定“本机已有该视频、零流量即可播放”，供自动播放决策使用。三层信号按可信度依次：
		* 1) Cache Storage 命中——自有字节缓存，必定零流量（仅安全上下文可用）；
		* 2) 浏览器 HTTP 缓存探测（fetch only-if-cached，探测本身绝不产生网络请求）——
		*    远程 HTTP 访问（非安全上下文）没有 Cache Storage，而宿主端媒体响应带
		*    Cache-Control: max-age，视频字节实际躺在 HTTP 缓存里，命中即零流量；
		* 3) localStorage 元数据兜底——only-if-cached 不受支持的旧浏览器上，若元数据
		*    记录时间仍落在 cacheDays 窗口内，视作“大概率仍在 HTTP 缓存”。
		* @param cacheDays 宿主端配置的浏览器缓存天数（0=不缓存）；非正数时只信 Cache Storage。
		*/
		async function isVideoCached(url, cacheDays) {
			if (await hasCachedVideo(url)) {
				log$3("缓存判定① Cache Storage 命中（零流量）");
				return true;
			}
			const days = typeof cacheDays === "number" && Number.isFinite(cacheDays) && cacheDays > 0 ? cacheDays : 0;
			if (days <= 0) {
				log$3("缓存判定：cacheDays=" + cacheDays + "，不使用 HTTP 缓存/元数据信号（仅 Cache Storage）");
				return false;
			}
			const probed = await probeHttpCache(url);
			if (probed !== null) {
				log$3("缓存判定② HTTP 缓存探测：" + (probed ? "命中（零流量）" : "确定未命中"));
				return probed;
			}
			const fresh = metaFresh(url, days);
			log$3("缓存判定③ 元数据兜底：" + (fresh ? "命中（" + days + " 天窗口内，大概率仍在 HTTP 缓存）" : "无记录或已过期"));
			return fresh;
		}
		/**
		* 探测浏览器 HTTP 缓存中是否已有该视频：`cache: 'only-if-cached'` 按规范只读缓存、
		* 绝不发起真实网络请求——命中回存储的 200，未命中回 504，因此探测本身零流量。
		* 返回 true=命中、false=确定未命中、null=无法判定（跨源 URL / 浏览器不支持 / 其他异常）。
		*/
		async function probeHttpCache(url) {
			let sameOrigin = false;
			try {
				sameOrigin = new URL(url, location.href).origin === location.origin;
			} catch {
				return null;
			}
			if (!sameOrigin) {
				log$3("缓存判定② HTTP 缓存探测跳过：非同源 URL（" + url + "）");
				return null;
			}
			try {
				return (await fetch(url, {
					cache: "only-if-cached",
					mode: "same-origin"
				})).ok;
			} catch {
				log$3("缓存判定② HTTP 缓存探测不可用（浏览器不支持 only-if-cached？），退回元数据兜底");
				return null;
			}
		}
		/** localStorage 元数据兜底：记录存在且落在 cacheDays 天窗口内 ⇒ 大概率仍在 HTTP 缓存。 */
		function metaFresh(url, days) {
			const m = readMetaMap()[url];
			if (!m || typeof m.savedAt !== "number") return false;
			return Date.now() - m.savedAt < days * 86400 * 1e3;
		}
		/**
		* 取得视频可播放的对象 URL：
		* 优先从 Cache Storage 命中（usedCache=true，不再消耗流量），否则 fetch 下载、
		* 存入 Cache Storage 并写 localStorage 元数据（标注 POINT-1 的元数据来源）。
		* 返回 null 表示获取失败（此时由调用方回退为直接使用原 URL 让浏览器自行加载）。
		*/
		async function obtainVideo(url) {
			if (cachesAvailable()) try {
				const resp = await (await caches.open(CACHE_NAME)).match(url);
				if (resp) {
					const blob = await resp.clone().blob();
					return {
						objectUrl: URL.createObjectURL(blob),
						size: blob.size,
						usedCache: true
					};
				}
			} catch {}
			try {
				const resp = await fetch(url);
				if (!resp.ok) return null;
				if (cachesAvailable()) try {
					await (await caches.open(CACHE_NAME)).put(url, resp.clone());
				} catch {}
				const blob = await resp.clone().blob();
				writeMeta(url, blob.size);
				return {
					objectUrl: URL.createObjectURL(blob),
					size: blob.size,
					usedCache: false
				};
			} catch {
				return null;
			}
		}
		/**
		* 清理所有缓存动态背景：枚举并删除 Cache Storage 桶内的视频字节，
		* 同时清空 localStorage 元数据记录；返回清理的数量与总字节数（用于前端提示）。
		*/
		async function clearCachedVideos() {
			let count = 0;
			let totalBytes = 0;
			if (cachesAvailable()) try {
				const cache = await caches.open(CACHE_NAME);
				const keys = await cache.keys();
				for (const req of keys) try {
					const resp = await cache.match(req);
					if (resp) {
						const blob = await resp.clone().blob();
						totalBytes += blob.size;
					}
					await cache.delete(req);
					count++;
				} catch {}
			} catch {}
			try {
				localStorage.removeItem(META_KEY);
			} catch {}
			return {
				count,
				totalBytes
			};
		}
		//#endregion
		//#region src/client/OpenConfigCard.ts
		/** 输出一条浏览器端排错日志（交互逻辑前调用）。 */
		function log$2(message) {
			console.log("[dsh-theme-synthwave] " + message);
		}
		/** 发送一个 JSON POST 请求并解析 JSON 响应。 */
		function jsonPost(url, body) {
			return fetch(url, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body)
			}).then((res) => res.json());
		}
		/** 设置页配置卡片：挑选/上传背景媒体、移除媒体记录、编辑配置文件、打开当前配置或示例。 */
		function OpenConfigCard() {
			const [expanded, setExpanded] = (0, react.useState)(false);
			const [path, setPath] = (0, react.useState)("");
			const [hint, setHint] = (0, react.useState)("");
			const [raw, setRaw] = (0, react.useState)("");
			const [savedRaw, setSavedRaw] = (0, react.useState)("");
			const [saving, setSaving] = (0, react.useState)(false);
			const [parseError, setParseError] = (0, react.useState)(false);
			const dirty = raw !== savedRaw;
			const [sourceKind, setSourceKind] = (0, react.useState)("video");
			const [sourceValue, setSourceValue] = (0, react.useState)("");
			const [videoPath, setVideoPath] = (0, react.useState)("");
			const [imagePaths, setImagePaths] = (0, react.useState)([]);
			const [removing, setRemoving] = (0, react.useState)(false);
			const [uploading, setUploading] = (0, react.useState)(false);
			const [progress, setProgress] = (0, react.useState)(0);
			const [autoplay, setAutoplay] = (0, react.useState)("never");
			const [cacheDays, setCacheDays] = (0, react.useState)("30");
			const [savingOptions, setSavingOptions] = (0, react.useState)(false);
			const [clearing, setClearing] = (0, react.useState)(false);
			const imageInput = (0, react.useRef)(null);
			const videoInput = (0, react.useRef)(null);
			/** 拉取配置原文（含解析状态）与当前媒体记录，回填到编辑器与媒体列表。 */
			const refresh = () => {
				log$2("刷新配置原文与媒体记录");
				fetch("/synthwave-theme-config/raw").then((res) => {
					if (!res.ok) throw new Error("HTTP " + res.status);
					return res.json();
				}).then((data) => {
					if (data && typeof data.path === "string") setPath(data.path);
					if (data && typeof data.raw === "string") {
						setRaw(data.raw);
						setSavedRaw(data.raw);
					}
					if (data && typeof data.parseError === "boolean") setParseError(data.parseError);
				}).catch(() => setHint("配置原文读取失败（宿主端异常？）"));
				fetch("/synthwave-theme-config").then((res) => {
					if (!res.ok) throw new Error("HTTP " + res.status);
					return res.json();
				}).then((data) => {
					if (data && data.sources) {
						setVideoPath(typeof data.sources.video === "string" ? data.sources.video : "");
						setImagePaths(Array.isArray(data.sources.images) ? data.sources.images.filter((p) => typeof p === "string") : []);
					}
					const v = data && data.background && data.background.video;
					const ap = v && typeof v.autoplay === "string" ? v.autoplay : data && data.background && data.background.videoAutoplay;
					const cd = v && typeof v.cacheDays === "number" ? v.cacheDays : data && data.background && data.background.videoCacheDays;
					if (typeof ap === "string") setAutoplay(ap);
					if (typeof cd === "number") setCacheDays(String(cd));
					if (data && Array.isArray(data.configIssues) && data.configIssues.length > 0) setHint("配置存在无效字段：" + data.configIssues.join("；"));
				}).catch(() => setHint("配置读取失败（宿主端异常？）"));
			};
			(0, react.useEffect)(() => {
				refresh();
			}, []);
			/** 复制配置路径到剪贴板；不可用时退化为直接展示路径。 */
			const copy = () => {
				log$2("复制配置路径");
				const clipboard = navigator.clipboard;
				if (clipboard === void 0) {
					setHint(path);
					return;
				}
				clipboard.writeText(path).then(() => setHint("路径已复制"), () => setHint("复制失败"));
			};
			/** 请求宿主端打开当前 profile 配置文件。 */
			const openConfig = () => {
				log$2("打开配置文件");
				setHint("正在打开…");
				fetch("/synthwave-theme-config/open", { method: "POST" }).then((res) => res.json()).then((result) => setHint(result && result.ok ? "已打开" : String(result && result.error || "打开失败"))).catch(() => setHint("打开失败"));
			};
			/** 请求宿主端打开随包发布的示例配置。 */
			const openExample = () => {
				log$2("打开示例配置");
				setHint("正在打开示例…");
				fetch("/synthwave-theme-config/open-example", { method: "POST" }).then((res) => res.json()).then((result) => setHint(result && result.ok ? "已打开示例配置" : String(result && result.error || "打开失败"))).catch(() => setHint("打开失败"));
			};
			/** 保存编辑器里的配置原文到宿主端。 */
			const save = () => {
				if (saving || !dirty) return;
				log$2("保存配置");
				setSaving(true);
				setHint("正在保存…");
				jsonPost("/synthwave-theme-config/save", { raw }).then((result) => {
					if (result && result.ok) {
						setSavedRaw(raw);
						setHint("已保存，硬刷新页面生效");
						refresh();
					} else setHint("保存失败：" + String(result && result.error || "未知错误"));
				}).catch(() => setHint("保存失败")).finally(() => setSaving(false));
			};
			/** 取消未保存的文本修改：把编辑器还原到上次保存/加载的状态。 */
			const cancel = () => {
				if (!dirty) return;
				log$2("取消未保存的修改");
				setRaw(savedRaw);
				setHint("已取消未保存的修改");
			};
			/** 保存动态背景选项（自动播放策略 / 缓存天数）到宿主端配置。 */
			const saveVideoOptions = () => {
				if (savingOptions) return;
				log$2("保存动态背景选项：autoplay=" + autoplay + ", cacheDays=" + cacheDays);
				setSavingOptions(true);
				setHint("正在保存动态背景选项…");
				const payload = {};
				if (autoplay === "always" || autoplay === "wifi-only" || autoplay === "never") payload.autoplay = autoplay;
				const cd = parseInt(cacheDays, 10);
				if (Number.isFinite(cd) && cd >= 0) payload.cacheDays = cd;
				jsonPost("/synthwave-theme-config/video-options", payload).then((result) => {
					if (result && result.ok) {
						setHint("已保存动态背景选项");
						refresh();
					} else setHint("保存失败：" + String(result && result.error || "未知错误"));
				}).catch(() => setHint("保存失败")).finally(() => setSavingOptions(false));
			};
			/** 清理所有缓存动态背景：枚举并删除 Cache Storage 字节 + 清空 localStorage 元数据。 */
			const clearVideoCache = () => {
				if (clearing) return;
				log$2("清理所有缓存动态背景");
				setClearing(true);
				setHint("正在清理缓存动态背景…");
				clearCachedVideos().then(({ count, totalBytes }) => {
					setHint("已清理 " + count + " 个缓存动态背景，共释放 " + formatBytes(totalBytes));
				}).catch(() => setHint("清理缓存失败")).finally(() => setClearing(false));
			};
			/** 把输入的 URL / 裸文件名应用到对应媒体源（video 或 image）。 */
			const applySource = () => {
				const value = sourceValue.trim();
				if (!value) {
					setHint("请输入 URL 或本地路径");
					return;
				}
				log$2("应用媒体源：" + sourceKind + " -> " + value);
				setHint("正在应用…");
				jsonPost("/synthwave-theme-config/set", {
					kind: sourceKind,
					value
				}).then((result) => {
					if (result && result.ok) {
						setHint("已更新，硬刷新页面生效");
						setSourceValue("");
						refresh();
					} else setHint("应用失败：" + String(result && result.error || "未知错误"));
				}).catch(() => setHint("应用失败"));
			};
			/** 移除动态背景记录（清空 video.path），成功后刷新配置与媒体列表。 */
			const removeVideo = () => {
				if (removing) return;
				log$2("移除动态背景记录");
				setRemoving(true);
				setHint("正在移除动态背景…");
				jsonPost("/synthwave-theme-config/remove", {
					kind: "video",
					value: ""
				}).then((result) => {
					if (result && result.ok) {
						setHint("已移除动态背景，硬刷新页面生效");
						refresh();
					} else setHint("移除失败：" + String(result && result.error || "未知错误"));
				}).catch(() => setHint("移除失败")).finally(() => setRemoving(false));
			};
			/** 移除指定图片记录，成功后刷新配置与媒体列表。 */
			const removeImage = (value) => {
				if (removing) return;
				log$2("移除图片：" + value);
				setRemoving(true);
				setHint("正在移除图片…");
				jsonPost("/synthwave-theme-config/remove", {
					kind: "image",
					value
				}).then((result) => {
					if (result && result.ok) {
						setHint("已移除图片，硬刷新页面生效");
						refresh();
					} else setHint("移除失败：" + String(result && result.error || "未知错误"));
				}).catch(() => setHint("移除失败")).finally(() => setRemoving(false));
			};
			/** 通过 XHR 上传媒体文件（带进度），成功后刷新配置与媒体列表。 */
			const upload = (kind, file) => {
				if (uploading) return;
				log$2("上传媒体：" + kind + " -> " + file.name);
				setUploading(true);
				setProgress(0);
				setHint("");
				const xhr = new XMLHttpRequest();
				xhr.open("POST", "/synthwave-theme-upload?kind=" + kind + "&name=" + encodeURIComponent(file.name));
				xhr.upload.onprogress = (e) => {
					if (e.lengthComputable) setProgress(Math.round(e.loaded / e.total * 100));
				};
				xhr.onload = () => {
					setUploading(false);
					let result = null;
					try {
						result = JSON.parse(xhr.responseText);
					} catch {}
					if (result && result.ok) {
						setHint("已上传：" + (result.path || "") + "，硬刷新页面生效");
						refresh();
					} else setHint("上传失败：" + String(result && result.error || "未知错误"));
				};
				xhr.onerror = () => {
					setUploading(false);
					setHint("上传失败");
				};
				xhr.send(file);
			};
			/** 文件选择框 change 回调：取首个文件并触发上传，随后清空选择以便重复选择同一文件。 */
			const onFileChange = (kind) => (e) => {
				const file = e && e.target && e.target.files && e.target.files[0];
				if (file) upload(kind, file);
				if (e && e.target) e.target.value = "";
			};
			return (0, react.createElement)("li", { className: expanded ? `${OpenConfigCard_module_css_default.card} ${OpenConfigCard_module_css_default.cardOpen}` : OpenConfigCard_module_css_default.card }, (0, react.createElement)("button", {
				type: "button",
				className: OpenConfigCard_module_css_default.header,
				"aria-expanded": expanded,
				onClick: () => {
					setExpanded(!expanded);
				}
			}, (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.headText }, (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.name }, "DeepSeek Harness: 合成波风格主题"), (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.description }, "霓虹、背景媒体与字号缩放配置")), (0, react.createElement)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutline14, { className: expanded ? `${OpenConfigCard_module_css_default.chevron} ${OpenConfigCard_module_css_default.chevronOpen}` : OpenConfigCard_module_css_default.chevron })), expanded ? (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.body }, (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.path }, path || "未找到配置文件"), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.actions }, (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: openConfig
			}, "打开配置文件"), (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: openExample
			}, "打开示例配置"), (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: copy
			}, "复制路径")), parseError ? (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.warning }, "⚠ 配置文件解析失败：当前已临时套用默认配置（未修改原文件）。建议删除该配置文件让插件自动重建默认配置，或参考 config.dsh-theme-synthwave.example.jsonc 修复。") : null, (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.sectionTitle }, "当前背景媒体"), videoPath === "" && imagePaths.length === 0 ? (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.mediaEmpty }, "未设置背景媒体") : (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.mediaList }, videoPath === "" ? null : (0, react.createElement)("div", {
				className: OpenConfigCard_module_css_default.mediaRow,
				key: "video"
			}, (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.mediaKind }, "动态背景"), (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.mediaName }, videoPath), (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.buttonDanger,
				onClick: removeVideo,
				disabled: removing
			}, "移除")), ...imagePaths.map((p, i) => (0, react.createElement)("div", {
				className: OpenConfigCard_module_css_default.mediaRow,
				key: "img-" + i
			}, (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.mediaKind }, "图片"), (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.mediaName }, p), (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.buttonDanger,
				onClick: () => removeImage(p),
				disabled: removing
			}, "移除")))), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.sectionTitle }, "选择背景媒体"), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.actions }, (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: () => imageInput.current && imageInput.current.click(),
				disabled: uploading
			}, "选择图片"), (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: () => videoInput.current && videoInput.current.click(),
				disabled: uploading
			}, "选择动态背景")), (0, react.createElement)("input", {
				ref: imageInput,
				type: "file",
				accept: "image/*",
				style: { display: "none" },
				onChange: onFileChange("image")
			}), (0, react.createElement)("input", {
				ref: videoInput,
				type: "file",
				accept: "video/*",
				style: { display: "none" },
				onChange: onFileChange("video")
			}), uploading ? (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.progressRow }, (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.progressBar }, (0, react.createElement)("div", {
				className: OpenConfigCard_module_css_default.progressFill,
				style: { width: progress + "%" }
			})), (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.progressText }, progress + "%")) : null, (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.sourceRow }, (0, react.createElement)("select", {
				className: OpenConfigCard_module_css_default.select,
				value: sourceKind,
				onChange: (e) => setSourceKind(e.target.value)
			}, (0, react.createElement)("option", { value: "video" }, "动态背景"), (0, react.createElement)("option", { value: "image" }, "图片")), (0, react.createElement)("input", {
				className: OpenConfigCard_module_css_default.input,
				value: sourceValue,
				placeholder: "http(s) URL 或裸文件名",
				onChange: (e) => setSourceValue(e.target.value)
			}), (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: applySource
			}, "应用")), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.sectionTitle }, "动态背景选项"), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.sourceRow }, (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.optionLabel }, "自动播放"), (0, react.createElement)("select", {
				className: OpenConfigCard_module_css_default.select,
				value: autoplay,
				onChange: (e) => setAutoplay(e.target.value)
			}, (0, react.createElement)("option", { value: "never" }, "从不（默认）"), (0, react.createElement)("option", { value: "wifi-only" }, "仅 WiFi"), (0, react.createElement)("option", { value: "always" }, "始终"))), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.sourceRow }, (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.optionLabel }, "缓存时长"), (0, react.createElement)("select", {
				className: OpenConfigCard_module_css_default.select,
				value: cacheDays,
				onChange: (e) => setCacheDays(e.target.value)
			}, (0, react.createElement)("option", { value: "0" }, "不缓存"), (0, react.createElement)("option", { value: "1" }, "1 天"), (0, react.createElement)("option", { value: "3" }, "3 天"), (0, react.createElement)("option", { value: "7" }, "7 天"), (0, react.createElement)("option", { value: "15" }, "15 天"), (0, react.createElement)("option", { value: "30" }, "30 天"))), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.actions }, (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: saveVideoOptions,
				disabled: savingOptions
			}, savingOptions ? "保存中…" : "保存选项"), (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: clearVideoCache,
				disabled: clearing
			}, clearing ? "清理中…" : "清理所有缓存动态背景")), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.editorHeader }, (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.sectionTitle }, "配置文件（JSONC）"), dirty ? (0, react.createElement)("span", { className: OpenConfigCard_module_css_default.dirty }, "● 未保存") : null), (0, react.createElement)("textarea", {
				className: OpenConfigCard_module_css_default.textarea,
				value: raw,
				spellCheck: false,
				onChange: (e) => setRaw(e.target.value)
			}), (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.actions }, (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: save,
				disabled: !dirty || saving
			}, saving ? "保存中…" : "保存"), (0, react.createElement)("button", {
				className: OpenConfigCard_module_css_default.button,
				onClick: cancel,
				disabled: !dirty || saving
			}, "取消")), hint === "" ? null : (0, react.createElement)("div", { className: OpenConfigCard_module_css_default.hint }, hint)) : null);
		}
		//#endregion
		//#region src/client/color.ts
		/** 把 #hex 颜色转为 rgba() 并附加透明度；非 hex 输入原样返回。 */
		function hexRgba(color, alpha) {
			const c = String(color).trim();
			if (c.charAt(0) === "#") {
				let h = c;
				if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
				if (h.length === 7) {
					const r = parseInt(h.slice(1, 3), 16);
					const g = parseInt(h.slice(3, 5), 16);
					const b = parseInt(h.slice(5, 7), 16);
					if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return color;
					return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
				}
			}
			return color;
		}
		/** 对 #hex 颜色做 HSL 色相旋转（deg 度），返回 rgb()；非 hex 输入原样返回。 */
		function hueShift(color, deg) {
			const c = String(color).trim();
			let h = c;
			if (h.charAt(0) === "#") {
				if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
				if (h.length === 7) {
					const r = parseInt(h.slice(1, 3), 16) / 255;
					const g = parseInt(h.slice(3, 5), 16) / 255;
					const b = parseInt(h.slice(5, 7), 16) / 255;
					if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return c;
					const max = Math.max(r, g, b);
					const min = Math.min(r, g, b);
					let hh = 0;
					let s = 0;
					const l = (max + min) / 2;
					if (max !== min) {
						const d = max - min;
						s = l > .5 ? d / (2 - max - min) : d / (max + min);
						if (max === r) hh = (g - b) / d + (g < b ? 6 : 0);
						else if (max === g) hh = (b - r) / d + 2;
						else hh = (r - g) / d + 4;
						hh *= 60;
					}
					hh = (hh + deg + 360) % 360;
					const cc = (1 - Math.abs(2 * l - 1)) * s;
					const xx = cc * (1 - Math.abs(hh / 60 % 2 - 1));
					const m = l - cc / 2;
					let rr = 0;
					let gg = 0;
					let bb = 0;
					if (hh < 60) {
						rr = cc;
						gg = xx;
					} else if (hh < 120) {
						rr = xx;
						gg = cc;
					} else if (hh < 180) {
						gg = cc;
						bb = xx;
					} else if (hh < 240) {
						gg = xx;
						bb = cc;
					} else if (hh < 300) {
						rr = xx;
						bb = cc;
					} else {
						rr = cc;
						bb = xx;
					}
					return "rgb(" + Math.round((rr + m) * 255) + ", " + Math.round((gg + m) * 255) + ", " + Math.round((bb + m) * 255) + ")";
				}
			}
			return c;
		}
		/** 生成霓虹发光色：hex 转 rgba()，其他颜色转 color-mix() 半透明写法。 */
		function glowColor(color, alpha) {
			const c = String(color).trim();
			if (c.charAt(0) === "#") {
				let h = c;
				if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
				if (h.length === 7) {
					const r = parseInt(h.slice(1, 3), 16);
					const g = parseInt(h.slice(3, 5), 16);
					const b = parseInt(h.slice(5, 7), 16);
					if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
				}
			}
			return "color-mix(in srgb, " + c + " " + Math.round(alpha * 100) + "%, transparent)";
		}
		//#endregion
		//#region src/client/css.ts
		/** 需要施加霓虹发光效果的元素选择器（链接/按钮/各类 role 交互元素）。 */
		const GLOW_SELECTORS = [
			"a[href]",
			"button",
			"[role=\"button\"]",
			"[role=\"tab\"]",
			"[role=\"menuitem\"]",
			"[role=\"link\"]"
		];
		/** 生成主题 CSS 变量 token（明暗两套），alpha 控制半透明面板的透明度。 */
		function buildTokens(baseAlpha) {
			const a = typeof baseAlpha === "number" ? Math.max(0, Math.min(1, baseAlpha)) : .5;
			return {
				"--dsw-alias-bg-base": {
					light: hexRgba("#f4f0ff", a),
					dark: hexRgba("#0d0221", a)
				},
				"--dsw-alias-bg-layer-1": {
					light: "#ffffff",
					dark: "#170733"
				},
				"--dsw-alias-bg-layer-2": {
					light: "#f0eaff",
					dark: "#20104a"
				},
				"--dsw-alias-bg-overlay": {
					light: "#f7f3ff",
					dark: "#25114f"
				},
				"--dsw-alias-border-l1": {
					light: "#d8ccf0",
					dark: "#342459"
				},
				"--dsw-alias-border-l2": {
					light: "#8a4bff",
					dark: "#8a4bff"
				},
				"--dsw-alias-brand-primary": {
					light: "#d61f5c",
					dark: "#ff2a6d"
				},
				"--dsw-alias-label-primary": {
					light: "#1a0a33",
					dark: "#f4f0ff"
				},
				"--dsw-alias-label-secondary": {
					light: "#5a4f7a",
					dark: "#a99fd6"
				},
				"--dsw-alias-state-error-primary": {
					light: "#d81b4a",
					dark: "#ff3860"
				},
				"--dsw-alias-state-success-primary": {
					light: "#00a878",
					dark: "#01ffc3"
				},
				"--dsw-alias-state-warn-primary": {
					light: "#c99300",
					dark: "#ffd319"
				},
				"--dsw-specific-sidebar-fill": {
					light: hexRgba("#ece5ff", a),
					dark: hexRgba("#12002e", a)
				}
			};
		}
		/** 生成霓虹 text-shadow 的 CSS 规则；发光关闭时返回空串。 */
		function buildGlowCss(g) {
			if (!g || g.enabled === false) return "";
			const baseColors = Array.isArray(g.colors) ? g.colors : ["#ff2a6d"];
			const hoverColors = Array.isArray(g.hoverColors) ? g.hoverColors : ["#05d9e8"];
			const alpha = typeof g.alpha === "number" ? g.alpha : .6;
			const hoverAlpha = typeof g.hoverAlpha === "number" ? g.hoverAlpha : .85;
			const blurEm = typeof g.blurEm === "number" ? g.blurEm : .3;
			const suppress = g.suppressHoverFill !== false;
			const baseShadow = baseColors.map((c) => "0 0 " + blurEm + "em " + glowColor(c, alpha)).join(", ");
			const hoverShadow = hoverColors.map((c) => "0 0 " + blurEm * 1.5 + "em " + glowColor(c, hoverAlpha)).join(", ");
			const selAll = GLOW_SELECTORS.join(", ");
			const selHover = GLOW_SELECTORS.map((s) => s + ":hover").join(", ");
			const selFocus = GLOW_SELECTORS.map((s) => s + ":focus").join(", ");
			const selHoverFocus = GLOW_SELECTORS.map((s) => s + ":hover, " + s + ":focus").join(", ");
			let chrome = "";
			if (suppress) chrome = "\n" + selHover + " { background-color: transparent !important; }\n" + selFocus + " { outline: none !important; border-color: transparent !important; box-shadow: none !important; }";
			let out = "";
			if (baseColors.length > 0) out += "\n" + selAll + " {\n  transition: text-shadow .15s ease, background-color .15s ease;\n  text-shadow: " + baseShadow + ";\n}\n";
			if (hoverColors.length > 0) out += selHoverFocus + " { text-shadow: " + hoverShadow + "; }\n";
			return out + chrome;
		}
		/** 生成氛围叠加层 CSS：扫描线、暗角、呼吸光晕，以及气泡动画的关键帧。 */
		function buildAmbientCss() {
			return `
.dsh-synthwave-overlay, .dsh-synthwave-overlay * { pointer-events: none !important; }
.dsh-synthwave-overlay { position: fixed; inset: 0; overflow: hidden; }
.dsh-synthwave-scanlines { position: absolute; inset: 0; background: repeating-linear-gradient(to bottom, rgba(255,255,255,0) 0px, rgba(255,255,255,0) 2px, rgba(255,255,255,0.05) 3px, rgba(255,255,255,0) 4px); }
.dsh-synthwave-vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(8,3,26,0.42) 100%); }
.dsh-synthwave-glow { position: absolute; inset: 0; background: radial-gradient(ellipse 70% 55% at 50% 118%, rgba(255,42,109,0.15) 0%, rgba(255,42,109,0) 60%), radial-gradient(ellipse 70% 50% at 50% -12%, rgba(5,217,232,0.10) 0%, rgba(5,217,232,0) 52%); animation: dshSynthwaveBreath 9s ease-in-out infinite; }
@keyframes dshSynthwaveBreath { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
.dsh-synthwave-bubble { position: absolute; border-radius: 50%; }
@keyframes dshBubbleLife { 0% { opacity: 0; transform: translate(0, 0) scale(0.96); } 50% { opacity: 1; transform: translate(var(--dx, 40px), var(--dy, -30px)) scale(1.05); } 100% { opacity: 0; transform: translate(0, 0) scale(0.96); } }
`;
		}
		//#endregion
		//#region src/client/background.ts
		/** 输出一条浏览器端排错日志。 */
		function log$1(message) {
			console.log("[dsh-theme-synthwave] " + message);
		}
		/**
		* 把视频真正播放起来：优先复用本地缓存字节（objectUrl），否则触发网络下载。
		* @param forceMuted 自动播放路径必须静音（浏览器策略）；用户点击路径沿用配置的 muted。
		* 返回一个 Promise，resolve 表示已成功开始播放；reject 表示失败。
		*/
		async function startPlayback(v, url, forceMuted) {
			try {
				const got = await obtainVideo(url);
				if (got && got.objectUrl) {
					log$1("视频获取完成：usedCache=" + got.usedCache + "，size=" + formatBytes(got.size));
					v.src = got.objectUrl;
				} else {
					log$1("视频获取失败：回退 <video> 直连原 URL（" + url + "）");
					v.src = url;
				}
				if (forceMuted) v.muted = true;
				const p = v.play();
				if (p && typeof p.catch === "function") await p;
				return true;
			} catch {
				return false;
			}
		}
		/** 创建一个悬浮的“加载动态背景”按钮（pointer-events:auto，不会被背景层吞掉点击）。 */
		function buildPlayButton(v, video, disposers) {
			const sizeLabel = typeof video.size === "number" && Number.isFinite(video.size) ? formatBytes(video.size) : "大小未知";
			const btn = document.createElement("button");
			btn.type = "button";
			btn.textContent = "加载动态背景（" + sizeLabel + "）";
			btn.setAttribute("data-synthwave-play", "");
			Object.assign(btn.style, {
				position: "fixed",
				right: "16px",
				bottom: "16px",
				zIndex: "2147483000",
				padding: "10px 18px",
				borderRadius: "999px",
				cursor: "pointer",
				border: "1px solid #ff2a6d",
				background: "rgba(20, 5, 40, 0.72)",
				color: "#f4f0ff",
				font: "inherit",
				fontSize: "13px",
				lineHeight: "1.4",
				pointerEvents: "auto",
				backdropFilter: "blur(6px)",
				boxShadow: "0 4px 18px rgba(255, 42, 109, 0.35)"
			});
			btn.addEventListener("click", () => {
				btn.disabled = true;
				btn.textContent = "加载中…";
				startPlayback(v, video.url, false).then((ok) => {
					if (ok) btn.remove();
					else {
						btn.disabled = false;
						btn.textContent = "加载动态背景（" + sizeLabel + "）· 失败，重试";
					}
				});
			});
			document.body.appendChild(btn);
			disposers.push(() => {
				try {
					btn.remove();
				} catch {}
			});
			return btn;
		}
		/** 播放视频背景：按“流量决策”决定是否自动播放，否则显示可点击的加载按钮。 */
		function playVideo(bg, video, blurFilter, disposers) {
			const v = document.createElement("video");
			v.loop = video.loop !== false;
			v.muted = video.muted !== false;
			v.setAttribute("playsinline", "");
			Object.assign(v.style, {
				position: "absolute",
				inset: "0",
				width: "100%",
				height: "100%",
				objectFit: video.objectFit || "cover",
				background: "#000",
				filter: blurFilter,
				pointerEvents: "none"
			});
			bg.appendChild(v);
			const autoplay = typeof video.autoplay === "string" ? video.autoplay : "never";
			const cacheDays = typeof video.cacheDays === "number" && Number.isFinite(video.cacheDays) ? video.cacheDays : 0;
			(async () => {
				const cached = await isVideoCached(video.url, cacheDays);
				const shouldAuto = shouldAutoplay(autoplay, cached);
				log$1("动态背景决策：" + video.url + " → " + (shouldAuto ? "自动播放" : "显示加载按钮") + "（autoplay=" + autoplay + "，cacheDays=" + cacheDays + "，cached=" + cached + "）");
				if (shouldAuto) {
					if (!await startPlayback(v, video.url, true)) {
						log$1("自动播放被浏览器拒绝（低电量模式/播放策略？），回退显示加载按钮");
						buildPlayButton(v, video, disposers);
					}
				} else buildPlayButton(v, video, disposers);
			})();
		}
		/** 轮播图片背景：插入多张 <img> 做淡入淡出切换；多张时启动定时轮播并把清理函数写入 disposers。 */
		function imageMerrygo(bg, cfg, blurFilter, disposers) {
			const imgAlpha = typeof cfg.imagesAlpha === "number" ? cfg.imagesAlpha : .85;
			const imgs = cfg.images.map(function(u) {
				const el = document.createElement("img");
				el.src = u;
				el.alt = "";
				Object.assign(el.style, {
					position: "absolute",
					inset: "0",
					width: "100%",
					height: "100%",
					objectFit: "cover",
					opacity: "0",
					transition: "opacity 1.2s ease",
					filter: blurFilter
				});
				bg.appendChild(el);
				return el;
			});
			let idx = 0;
			function show(i) {
				for (let j = 0; j < imgs.length; j++) imgs[j].style.opacity = j === i ? String(imgAlpha) : "0";
			}
			show(0);
			if (imgs.length > 1) {
				const slideshow = cfg.slideshow || {};
				const order = slideshow.order === "random" ? "random" : "sequential";
				const intervalMs = typeof slideshow.intervalMs === "number" && Number.isFinite(slideshow.intervalMs) ? Math.max(1e3, Math.round(slideshow.intervalMs)) : 8e3;
				const timer = setInterval(function() {
					if (order === "random") {
						let n = idx;
						while (n === idx && imgs.length > 1) n = Math.floor(Math.random() * imgs.length);
						idx = n;
					} else idx = (idx + 1) % imgs.length;
					show(idx);
				}, intervalMs);
				disposers.push(() => clearInterval(timer));
			}
		}
		/** 绘制默认背景：生成若干随机颜色/大小/位置/寿命的漂浮气泡（effect=1 时附加位移动画）。 */
		function defaultBackground(bg, effect, blurFilter) {
			const BASE_COLORS = [
				"#ff8a3d",
				"#8a4bff",
				"#ff2a6d",
				"#ff3860",
				"#2a6dff",
				"#05d9e8"
			];
			const MIN_SIZE = 480;
			const MIN_LIFE = 8e3;
			for (let i = 0; i < 6; i++) {
				const el = document.createElement("div");
				el.className = "dsh-synthwave-bubble";
				const base = BASE_COLORS[i];
				const delta = 7 + Math.random() * 11;
				const size = MIN_SIZE + Math.random() * 240;
				const life = MIN_LIFE + Math.random() * 12e3;
				const x = -20 + Math.random() * 80;
				const y = -20 + Math.random() * 80;
				el.style.width = size.toFixed(0) + "px";
				el.style.height = size.toFixed(0) + "px";
				el.style.left = x.toFixed(1) + "%";
				el.style.top = y.toFixed(1) + "%";
				el.style.background = "linear-gradient(to bottom, " + hueShift(base, -delta) + ", " + hueShift(base, delta) + ")";
				el.style.filter = blurFilter;
				if (effect === 1) {
					el.style.setProperty("--dx", (Math.random() * 160 - 80).toFixed(0) + "px");
					el.style.setProperty("--dy", (Math.random() * 160 - 80).toFixed(0) + "px");
					el.style.animation = "dshBubbleLife " + life.toFixed(0) + "ms ease-in-out infinite";
					el.style.animationDelay = (-Math.random() * life).toFixed(0) + "ms";
				}
				bg.appendChild(el);
			}
		}
		/** 在文档里注入背景层并返回清理函数（卸载时移除 DOM 与定时器）。 */
		function injectBackground(cfg) {
			if (typeof document === "undefined") return () => {};
			const bg = document.createElement("div");
			bg.setAttribute("data-synthwave-bg", "");
			Object.assign(bg.style, {
				position: "fixed",
				inset: "0",
				zIndex: "-1",
				pointerEvents: "none",
				overflow: "hidden",
				background: "radial-gradient(circle at 50% 86%, rgba(255,160,90,0.55) 0%, rgba(255,70,120,0.28) 22%, rgba(255,42,109,0) 55%), linear-gradient(180deg, #0d0221 0%, #150733 40%, #230a45 68%, #3c0f4f 100%)"
			});
			const disposers = [];
			const b = cfg.background || {};
			const blurPx = typeof b.blur === "number" ? Math.max(0, Math.min(40, Math.round(b.blur))) : 2;
			const blurFilter = blurPx > 0 ? "blur(" + blurPx + "px)" : "none";
			if (b.video) playVideo(bg, b.video, blurFilter, disposers);
			else if (b.images && b.images.length) imageMerrygo(bg, b, blurFilter, disposers);
			else defaultBackground(bg, typeof b.defaultEffect === "number" ? b.defaultEffect : 1, blurFilter);
			const root = document.getElementById("root");
			document.body.insertBefore(bg, root || document.body.firstChild);
			return function() {
				for (const d of disposers) try {
					d();
				} catch (e) {}
				try {
					bg.remove();
				} catch (e) {}
			};
		}
		//#endregion
		//#region src/client/index.ts
		/** 输出一条浏览器端排错日志（交互逻辑前调用，方便定位主题加载卡在哪一步）。 */
		function log(message) {
			console.log("[dsh-theme-synthwave] " + message);
		}
		function apply(ctx) {
			const theme = ctx.get("theme");
			const slots = ctx.get("slots");
			if (theme === void 0 || slots === void 0) return;
			log("浏览器端主题插件加载");
			const ambientTag = document.createElement("style");
			ambientTag.dataset.plugin = "@1MLightyears/dsh-theme-synthwave";
			ambientTag.dataset.pluginCss = "ambient";
			ambientTag.textContent = buildAmbientCss();
			document.head.appendChild(ambientTag);
			ctx.effect(() => () => {
				ambientTag.remove();
			});
			/** 背景控制器组件：拉取配置并应用 token、发光、字号与背景，卸载时全部清理。 */
			function BackgroundController() {
				(0, react.useEffect)(() => {
					let disposed = false;
					const disposers = [];
					(async () => {
						let cfg = {
							textGlow: null,
							background: {
								video: null,
								images: [],
								slideshow: {
									intervalMs: 8e3,
									order: "sequential"
								},
								baseAlpha: .5,
								blur: 2,
								defaultEffect: 1,
								imagesAlpha: .85
							},
							fontScale: 1
						};
						try {
							log("拉取主题配置");
							const res = await fetch("/synthwave-theme-config");
							if (!res.ok) throw new Error("HTTP " + res.status);
							cfg = await res.json();
						} catch (e) {
							log("拉取主题配置失败，使用内置默认配置：" + String(e?.message || e));
						}
						if (disposed) return;
						disposers.push(theme.overrideTokens("dsh-theme-synthwave", buildTokens(cfg.background.baseAlpha)));
						const glowTag = document.createElement("style");
						glowTag.dataset.plugin = "@1MLightyears/dsh-theme-synthwave";
						glowTag.dataset.pluginCss = "glow";
						glowTag.textContent = buildGlowCss(cfg.textGlow);
						document.head.appendChild(glowTag);
						disposers.push(() => {
							glowTag.remove();
						});
						const fs2 = typeof cfg.fontScale === "number" && cfg.fontScale > 0 ? cfg.fontScale : 1;
						const fontScaleTag = document.createElement("style");
						fontScaleTag.dataset.plugin = "@1MLightyears/dsh-theme-synthwave";
						fontScaleTag.dataset.pluginCss = "font-scale";
						fontScaleTag.textContent = "html { font-size: " + Math.round(fs2 * 1e4) / 100 + "%; }";
						document.head.appendChild(fontScaleTag);
						disposers.push(() => {
							fontScaleTag.remove();
						});
						disposers.push(injectBackground(cfg));
					})();
					return () => {
						disposed = true;
						for (const d of disposers) try {
							d();
						} catch (e) {}
					};
				}, []);
				return null;
			}
			slots.inject("shell.overlay", () => slots.register({
				name: "shell.overlay",
				id: "dsh-theme-synthwave-hud",
				order: -1e3
			}, () => (0, react.createElement)("div", {
				className: "dsh-synthwave-overlay",
				"aria-hidden": "true"
			}, (0, react.createElement)("div", { className: "dsh-synthwave-scanlines" }), (0, react.createElement)("div", { className: "dsh-synthwave-glow" }), (0, react.createElement)("div", { className: "dsh-synthwave-vignette" }), (0, react.createElement)(BackgroundController))));
			slots.inject("settings.plugin.item", () => slots.register({
				name: "settings.plugin.item",
				id: "dsh-theme-synthwave-config",
				order: 100
			}, () => (0, react.createElement)(OpenConfigCard)));
		}
		//#endregion
		exports.apply = apply;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map