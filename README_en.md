# dsh-theme-synthwave

> 📖 中文文档：[README.md](./README.md)

A Synthwave theme plugin for the DSH (DeepSeek Harness) Web UI.

One package ships both the host half (config reading, media file serving) and the client half (theme tokens, neon glow, background media, font scaling), ready to use after installation. The background supports local image slideshows or video, semi-transparent panels that let the media show through, plus configurable neon glow, blur, and global font scaling.

> **DSH version compatibility**: v0.3.0 targets **DSH v0.1.6-alpha.2**. All three relevant 0.1.6 changes are handled: (1) the client entry is matched by exact "loader row name == package manifest name" equality, so the patch row name and bundle id are unified to the lowercase package name; (2) plugin configuration moved into the sidebar Plugins management page (the `plugins.bundle.config` keyed slot, attached to this plugin's detail page by package name) instead of the bottom-left settings panel; (3) client plugins must declare their `inject` service dependencies (`['slots', 'theme']`) to avoid a parallel-activation race that would silently skip the theme. For older DSH versions (≤ 0.1.5), use v0.2.1.

![showcase](showcase.png)

## ✨ Features

- **Neon glow on hover/focus**: adds layered `text-shadow` glow to links, buttons, `role="button"` and other clickable controls, switching colors on hover/focus.
- **Semi-transparent panels revealing the background**: adjust the app/sidebar background opacity with `background.baseAlpha` to let the image or video behind show through.
- **Background image slideshow**: cycle multiple images sequentially or randomly, with configurable opacity and interval.
- **Background video**: supports local video files or `http(s)` URLs, with configurable loop, mute, and `object-fit`.
- **Background media / default bubble blur**: `blur` 0–40px, applied only at the render layer without touching the source files.
- **Opening animation "Horizon Glow + Glitch Pulse" (startup loading placeholder)**: the splash is now a three-phase machine — **start phase** (fixed 520ms: dark-out / ignition → a neon horizon sweeps top-to-bottom across the viewport once → impact burst), **emphasis phase** (variable length: the text stays readable, the horizon glows and breathes; the landing ripples/ring play once on entry, then every 0.3–1.0s a text glitch pulse fires (slice displacement + RGB splitting with random amplitude/direction/duration); meanwhile secondary light bars in the bottom 0–30vh band slowly float up/down and fade in/out on a 5–9s CSS loop, independently of the glitch cadence — until the main UI can accept typing), and **end phase** (fixed 500ms: all visible elements fade out together, then cleanup). The total duration therefore floats with startup speed but is **bounded on both ends**: the emphasis phase always plays and lasts at least 780ms, so the minimum total stays the pre-change ~1.8s (520 start + 780 emphasis + 500 end); a slow UI extends it (hard cap ~15.5s). The host **pre-injects** the splash into index.html through DSH's public index-inject interface (no DSH modifications), so the animation starts before the plugin JS bundles are downloaded/executed and doubles as a startup loading placeholder; set `splash.bootInject` to false to opt out and fall back to the old behaviour. The text defaults to `DEEPSEEK HARNESS` and can be changed in the config form (max 32 characters; an empty string shows no text and puts the neon line back in the exact centre). Three settings: `always`, `once` (localStorage, default) and `off`; click/keyboard skip and `prefers-reduced-motion` degradation are supported; mobile and desktop share the same phase machine and decision logic.
- **Light/dark adaptive tokens**: dark mode keeps the synthwave neon look; light mode automatically switches to a light background with dark text to stay readable.
- **Config page shortcut**: in the sidebar Plugins page, click "dsh-theme-synthwave" to open the plugin's detail page, whose configuration block offers "Open config file" and "Copy path" buttons to quickly open or copy the current profile's `config.dsh-theme-synthwave.jsonc`.
- **Removable media**: the config page can remove a configured video, and remove any single image via the remove button in the top-right corner of its thumbnail card; changes are written back to the local config immediately.
- **Thumbnail grid with drag-to-reorder**: images are shown as a grid of 320px thumbnails (highlight border on hover, transparent name overlay on top, remove button in the corner); drag a thumbnail to reorder the slideshow. Upload / delete / reorder are auto-saved with a toast feedback.
- **Thumbnails generated lazily on the host**: `jimp-compact` + `webp-wasm` (pure JS/wasm, no system ffmpeg, no native binaries) generate a ~1–3KB webp into `<profile>/dsh-theme-synthwave/thumbs/` only when a thumbnail is requested but missing; SVG files are passed through as-is, avif and remote URLs fall back to a placeholder — opening the config page loads thumbnails only, never the full-resolution originals. Videos keep the plain text row for now (no thumbnails).
- **Editing safety**: structured settings save automatically on change; the raw config editor sits in a collapsed "Config file (JSONC)" drawer to avoid accidental edits, and still supports "Cancel" to discard unsaved changes; if the config fails to parse, the plugin falls back to defaults (without touching the file) and shows a notice in the UI.

## 🚀 Quick start

1. **Install the plugin**

   ```bash
   # Local directory
   dsh plugin --profile web add link:<repo root>

   # Git repository (after publishing to GitHub)
   dsh plugin --profile web add "git+https://github.com/<your-username>/dsh-theme-synthwave.git"

   # npm (after publishing)
   dsh plugin --profile web add @1mlightyears/dsh-theme-synthwave
   ```

   > **Git install note**: a `git+` install fetches the **source** (not built artifacts); DSH/pnpm runs this package's `prepare` script after install to build `lib/` from `src/`. pnpm ≥10 refuses to run a git dependency's `prepare` until you allow it: the first `add` fails and `dsh` prints the exact package key to copy into that profile's `pnpm-workspace.yaml`, e.g.:
   >
   > ```yaml
   > allowBuilds:
   >   '@1mlightyears/dsh-theme-synthwave': true
   > ```
   >
   > Then re-run `add`. Lock the commit (`git+https://…#<sha>`) so later pushes cannot silently change what runs.
   >

   If your repository is a monorepo and the plugin lives in a subdirectory:

   ```bash
   dsh plugin --profile web add "git+https://github.com/<your-username>/<repo>.git#subdirectory=path/to/dsh-theme-synthwave"
   ```
2. **Create/edit the config**

   On first page load, the plugin automatically generates `config.dsh-theme-synthwave.jsonc` in the current profile directory (using built-in defaults). You can also create it manually by following [`config.dsh-theme-synthwave.example.jsonc`](./config.dsh-theme-synthwave.example.jsonc). The config file lives in the current profile directory, not the session workspace.
3. **Prepare background assets**

   Put images or videos in the same directory as `config.dsh-theme-synthwave.jsonc` (absolute paths and `http(s)` URLs also work).

   > **Current directory**: the base directory that `.` (or any relative path) in `background.video.path` / `background.images.paths` resolves against is the directory containing `config.dsh-theme-synthwave.jsonc` — i.e. the current profile directory (usually `$DSH_HOME/profiles/<profile>/`). It is **not** the session workspace and **not** the plugin package directory.
   >
4. **Restart and refresh**

   Restart DSH after the first install, then hard-refresh the page in the browser to see the effect. Afterwards, changing `config.dsh-theme-synthwave.jsonc` only requires a hard refresh.

## ⚙️ Configuration

You can also open or copy the current profile's config file path from the plugin's detail page: open the sidebar Plugins page and click "dsh-theme-synthwave". (Since DSH 0.1.6, plugin configuration is presented through the `plugins.bundle.config` slot on the Plugins management page's detail page, replacing both the legacy "Plugin configuration" card list and the "Settings → Plugins" tab.)

![settings](settings.png)

> The screenshot shows the legacy "Settings → Plugins" location from v0.2.x; since v0.3.0 the configuration form lives on the plugin's detail page in the sidebar Plugins page (click "dsh-theme-synthwave" to open it).

The plugin looks for `config.dsh-theme-synthwave.jsonc` in the current profile directory (usually `$DSH_HOME/profiles/<profile>/`); if it does not exist, the plugin creates one with built-in defaults. [`config.dsh-theme-synthwave.example.jsonc`](./config.dsh-theme-synthwave.example.jsonc) is a commented reference template you can follow.

In the configuration form on the plugin's detail page you can perform the common operations directly: choose/upload an image or a dynamic background, remove a dynamic background or a single image from the "Current background media" list, apply a media source via URL or bare filename, configure the dynamic background's autoplay policy and cache duration, clear all cached dynamic backgrounds, configure the opening animation (play mode and glitch text, with a "Preview opening" button). These structured settings **auto-save on change** (the browser config record is updated first, then the whole record is serialized to `/save`). The raw config editor lives in a collapsed "Config file (JSONC)" drawer by default; when expanded, "Save" writes it and "Cancel" discards unsaved changes. If the config file fails to parse, the plugin temporarily applies defaults **without modifying the file**, and shows a notice suggesting you delete it (the plugin will recreate a default) or fix it against the example file.

> **Mobile autoplay note**: a dynamic background can be large. To save data, mobile never autoplays by default (`background.video.autoplay` defaults to `never`). Whenever the dynamic background is already cached locally (Cache Storage hit) it will autoplay with no extra data; otherwise the page shows a "Load dynamic background" button (annotated with the file size when known; remote-URL sizes are unknown), which downloads and plays only after a tap.

A minimal example without comments:

```jsonc
{
  "textGlow": {
    "enabled": true,
    "alpha": 0.6,
    "hoverAlpha": 0.85,
    "blurEm": 0.30,
    "colors": ["#ff2a6d"],
    "hoverColors": ["#05d9e8"],
    "suppressHoverFill": true
  },
  "fontScale": 1.15,
  "splash": {
    "mode": "once",
    "text": "DEEPSEEK HARNESS"
  },
  "background": {
    "baseAlpha": 0.5,
    "blur": 2,
    "defaultEffect": 1,
    "video": {
      "path": "background.mp4",
      "loop": true,
      "muted": true,
      "objectFit": "cover",
      "autoplay": "never",
      "cacheDays": 30
    },
    "images": {
      "paths": ["background.jpg"],
      "alpha": 0.85,
      "intervalMs": 60000,
      "order": "sequential"
    }
  }
}
```

Save semantics: the browser keeps a config-record object, created when the plugin loads (saves are locked until then), then hydrated from the `config` field of `GET /synthwave-theme-config`, which unlocks saves. Every config change updates the record first, then the whole record is serialized to `POST /synthwave-theme-config/save`. The editor's "Save" also deserializes its text into the record first and takes the same path. The config file is therefore written as standard JSON (**existing comments are not preserved**); see [`config.dsh-theme-synthwave.example.jsonc`](./config.dsh-theme-synthwave.example.jsonc) for the commented reference. Media upload/remove/reorder still write through host endpoints, after which the browser re-hydrates the record.

	After changing `config.dsh-theme-synthwave.jsonc`, hard-refresh the page to reload the config; only installing/uninstalling the plugin itself requires a DSH restart.

## 🔌 Service endpoints

| Path                                      | Description                                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET /synthwave-theme-config`           | Returns the resolved config: `config` is the full raw-shaped config record (the browser record's data source), plus derived media info and `configIssues`. |
| `GET /synthwave-theme-config/raw`       | Returns the config file path and text (used to populate the config editor). |
| `POST /synthwave-theme-config/save`     | **The single config write entry**: body `{ raw }` where `raw` is the serialized browser config-record object. Writes it and cleans up media files no longer referenced. Every config save (splash, video options, media source, editor) goes through this. |
| `POST /synthwave-theme-config/open`     | Opens the current profile's config file with the OS default handler.                                |
| `POST /synthwave-theme-config/remove`   | Media operation: removes the dynamic background record, or removes a given image from the image list, and writes the config back. |
| `POST /synthwave-theme-config/reorder`  | Media operation: reorders the image slideshow and writes the config back. |
| `GET /synthwave-theme-media/<filename>` | Reads and returns background image/dynamic background bytes (512MB cap, with `Cache-Control` by cache duration). |

## ❓ FAQ

- **Background media doesn't show**: make sure `config.dsh-theme-synthwave.jsonc` is in the current profile directory, the media path resolves, and you have hard-refreshed the page. See [`config.dsh-theme-synthwave.example.jsonc`](./config.dsh-theme-synthwave.example.jsonc) for parameter details.
- **Video has no sound**: background video is muted by default, which is expected under browser autoplay policy; see the `video.muted` comment in `config.dsh-theme-synthwave.example.jsonc`.
- **Dynamic background doesn't autoplay on mobile**: this is intentional to save data (see the "Mobile autoplay note" above). Tap "Load dynamic background" to play it; it will autoplay automatically once cached locally.
- **How to clear cached dynamic backgrounds**: click "Clear all cached dynamic backgrounds" under "Dynamic background options" in the configuration form; it deletes the local browser cache and reports the count and total size released.
- **The opening animation doesn't show**: it is skipped when `splash.mode` is `off`; with `splash.bootInject: false` the host skips pre-injection and the splash can only start after the plugin activates (old behaviour). With `once` (the default) the browser records that it has played, so re-select "Enable once" and save in the configuration form (which clears the local record), or choose "Enable" to play on every load. You can also click "Preview opening" in the configuration form to watch it immediately. Mobile and desktop behave the same.
- **How do I change / disable the opening text?**: edit it under "Opening animation → Text" in the configuration form (auto-saved), or set `splash.text` in the config file (max 32 characters). An empty string shows **no text**, and the neon line returns to the exact centre of the screen (the original horizon-only composition).
- **Why is the glitch rhythm / secondary light bars different on every load?**: intentional — during the emphasis phase a text glitch pulse fires every 0.3–1.0s with random displacement/slices/RGB splitting/duration; the secondary light bars in the bottom 0–30vh band are an independent slow CSS loop (5–9s period, random vertical positions/drift/hues/intensity sampled once when the emphasis phase begins), decoupled from the glitch cadence. The effect only aims to look different every time; no reproducibility switch is provided.
- **Why is the opening animation sometimes long / why isn't the total duration fixed?**: the emphasis phase is the loading-placeholder filler — its length is decided by when the main UI can accept typing, but it has a floor: even a very fast start plays the minimum emphasis, so the **minimum total is the pre-change ~1.8s**; slow starts extend it, and as a safety net the end phase is forced at about 15s after the splash starts. You can always skip by clicking anywhere or pressing `Esc` / `Space` / `Enter` (200ms fast fade).
- **Can the opening animation be skipped?**: yes — click anywhere or press `Esc` / `Space` / `Enter` (200ms fast fade). When the system prefers reduced motion, the fall/burst/glitch displacement is skipped and only a static horizon plus static text are shown; the end phase still waits for the UI to become ready (or for the hard cap).
- **Where did the comments in the config file go after saving?**: saves now serialize the config-record object (standard JSON), so comments are lost on save. Use the example config for the commented reference; a field-merge writer on the host side would be needed to preserve comments.

## 📁 Project structure

```
.
├── src/
│   ├── host/
│   │   ├── index.ts          # host half: config, media/config endpoints, splash index-inject listener
│   │   └── splashBoot.ts     # splash pre-injection: sync config read + global/style/gate/html/boot rows
│   ├── shared/
│   │   ├── splash.ts         # splash text default / max length / normalisation (shared by host & client)
│   │   ├── splashScene.ts    # three-phase constants, scene template, cross-layer protocol keys
│   │   ├── splashCss.ts      # three-phase CSS (start one-shot / emphasis sustained + pulses / end fade)
│   │   ├── splashGate.ts     # always/once/off gating semantics + head gate-script builder
│   │   ├── splashBootScript.ts # body phase-machine script builder (start→emphasis→end, glitch scheduling, ready API)
│   │   ├── glitchPulse.ts    # single glitch-pulse random params + CSS-variable application
│   │   └── accentPlan.ts     # random secondary-bar plan (soft bands / ring wave)
│   └── client/
│       ├── index.ts          # client half: splash-first mounting + tokens / glow / background / font scaling
│       ├── splash.ts         # splash controller: adopt host instance / browser fallback, three-phase machine, skip & reduced motion
│       ├── handshake.ts      # readiness: shell mounted + editable surface + plugin styles applied + cap
│       └── ConfigForm.ts     # config form: open/copy the config file, media management, splash setting, editor
├── lib/                      # build output (do not edit by hand)
│   ├── index.js
│   └── client.js
├── build/                    # vendored DSH client-bundle build preset
├── cordis.patch.yml          # bundle patch
├── tsdown.config.ts          # tsdown build entry
├── config.dsh-theme-synthwave.example.jsonc  # config template
└── package.json
```

## 🛠️ Development

```bash
pnpm install   # also runs `prepare` to build lib/
pnpm build     # tsdown → lib/index.js + lib/client.js
```

Build output goes to `lib/`; do not edit `lib/` by hand before publishing.
Offline demo for the three-phase splash: run `node design/build-splash-demo.mjs` to generate `design/splash-phase-demo.html` and open it in a browser (no install / no DSH restart; `?ready=800` changes the simulated readiness time, `?ready=none` exercises the 8s cap). Note: the host half loads when the DSH process starts, so changing it requires restarting `dsh --profile web`; a browser refresh only reloads the client half.

## 📄 License

[Apache-2.0](./LICENSE)
