# The manifest

Every package has an `imperium.json` at its root. The panel checks it strictly on install, and `imperium-plugin validate` runs the same checks on your machine. Unknown fields are an error, so a typo never gets silently ignored.

## Plugin example

```json
{
  "id": "acme.player-notes",
  "name": "Player notes",
  "version": "1.2.0",
  "kind": "plugin",
  "engine": ">=1.0.0",
  "author": { "name": "Acme", "url": "https://example.net", "email": "dev@example.net" },
  "description": "Staff notes on players.",
  "homepage": "https://example.net/notes",
  "license": "MIT",
  "icon": "icon.svg",
  "permissions": ["servers.read", "players.read", "storage", "routes", "ui.server", "network"],
  "network": ["api.example.net"],
  "client": "client.js",
  "server": "server.js",
  "settings": [
    { "key": "color", "type": "color", "label": "Note colour", "default": "#2563ff" },
    { "key": "webhook", "type": "secret", "label": "Webhook URL" }
  ]
}
```

## Fields for every package

| Field | Required | Rules |
|---|---|---|
| `id` | yes | Reverse-domain, lowercase: letters, digits, dots and hyphens, at least one dot, up to 48 characters, like `acme.player-notes`. Ids starting with `imperium.` are kept for official packages. The id never changes between versions. |
| `name` | yes | Up to 64 characters. |
| `version` | yes | Semver, like `1.2.0` or `2.0.0-beta.1`. |
| `kind` | yes | `plugin` or `theme`. |
| `engine` | yes | A semver range the panel version must match. See below. |
| `author` | no | `{ name, url?, email? }`. `url` must be http or https. |
| `description` | no | Up to 500 characters. |
| `homepage` | no | An http or https address. |
| `license` | no | A short licence name like `MIT`. |
| `icon` | no | Path to an image in the package (`.svg`, `.png`, `.webp`, `.jpg`, `.jpeg`, `.gif`, `.avif`). |

## Plugin fields

| Field | Rules |
|---|---|
| `permissions` | A list of the permissions below, each once. |
| `network` | Domains your server code may call, like `api.example.net` or `*.example.net`. Needs the `network` permission, and `network` needs at least one domain. Up to 32. |
| `client` | Path to your client ES module (`.js` or `.mjs`). |
| `server` | Path to your server ES module (`.js` or `.mjs`). `routes` and `jobs` need one. |
| `settings` | Settings admins can edit. See below. |

## Theme fields

Themes never run code. They may not have `permissions`, `network`, `client`, `server` or `settings`.

```json
{
  "id": "acme.midnight",
  "kind": "theme",
  "name": "Midnight",
  "version": "1.0.0",
  "engine": ">=1.0.0",
  "tweaks": { "sidebar": "floating", "radius": "round", "icons": "phosphor", "timeline": "line" },
  "tokens": {
    "light": { "accent": "#2563ff", "bg": "#fbfbfa", "surface": "#ffffff", "ink": "#111110" },
    "dark": { "accent": "#5b8cff", "bg": "#0f0f0e", "surface": "#161615", "ink": "#ededeb" }
  },
  "fonts": [{ "family": "Acme Sans", "file": "fonts/acme.woff2", "weight": "100 900", "style": "normal" }],
  "css": "theme.css",
  "logo": "logo.svg"
}
```

| Field | Rules |
|---|---|
| `tweaks` | Defaults for Customize options. Each key and value must be one the panel knows (below). |
| `tokens` | `light` and `dark`, each a map of token name to CSS value. Names start with a lowercase letter, then lowercase letters, digits and hyphens, up to 40 characters. Values are plain CSS values like `#2563ff`, `rgb(37 99 255)` or `12px`, up to 200 characters, made only of letters, digits, spaces and `# . , % ( ) + - /`. So no quotes, colons, `@`, `;` or braces, and no `url()`. Up to 100 per mode. |
| `fonts` | Up to 16 `{ family, file, weight?, style? }`. `file` is a `.woff2`, `.woff`, `.ttf` or `.otf` in the package. `weight` is like `400`, `bold` or `100 900`. `style` is `normal` or `italic`. |
| `css` | Path to a `.css` file in the package. See "Theme CSS" below. |
| `logo` | Path to an image in the package. |

Tweak keys and values:

| Key | Values |
|---|---|
| `icons` | lucide, tabler, phosphor, phosphor-duotone, phosphor-fill, solar-linear, solar-duotone, heroicons, iconoir, mingcute, hugeicons, fontawesome, fontawesome-regular, reicon |
| `layout` | side, top |
| `sidebar` | classic, rail, floating, minimal, dual, glass, inset, dark |
| `sideWidth` | narrow, normal, wide |
| `sidePos` | left, right |
| `active` | fill, bar, text, tint, solid |
| `transition` | none, fade, slide, blur, scale |
| `speed` | fast, normal, relaxed |
| `switcher` | glide, slide, instant |
| `density` | compact, cozy, roomy |
| `radius` | sharp, subtle, default, round, soft |
| `border` | hairline, none, strong, dashed |
| `shadow` | flat, soft, lifted |
| `edges` | on, off |
| `glass` | off, frost, clear |
| `background` | plain, dots, grid, mesh, aurora, grain |
| `accent` | blue, cobalt, teal, emerald, orange, rose, graphite |
| `font` | geist, inter, manrope, jakarta, dyslexic |
| `mono` | geist, jetbrains, plex |
| `console` | paper, white, dark, midnight |
| `timeline` | dither, halftone, gradient, line, bars, stepped, heat, scatter |
| `cpu` | matrix, spark, bars, ring, pulse |
| `memory` | ticks, bar, blocks, ring |
| `network` | mirror, lines, area |

### Theme CSS

The panel cleans your stylesheet on install and serves the cleaned copy, wrapped in `@layer imperium-theme { ... }` so it sits above the base styles. Install fails with a clear message if the stylesheet has:

- `@import`, `@charset`, `@namespace` or `@document`
- a `url()` that is not a relative path to a font or image inside your package (no `https:`, `data:`, `//`, leading `/`, `..` outside the package, `?` or `#`)
- `image-set()`, `image()`, `src()` or `cross-fade()`
- `expression()`, `javascript:`, `-moz-binding` or `behavior:`
- CSS escapes used to hide any of the above, HTML like `</style>`, an unclosed comment, or unbalanced braces or quotes
- more than 512 KB

Paths in `url()` are relative to the stylesheet, so `url(fonts/acme.woff2)` in `theme.css` points at `fonts/acme.woff2`.

## Paths

Every path in the manifest must be a relative path inside the package, with `/` between folders: no leading `/`, no `..`, no `\`, no `:`, at most 16 levels and 255 characters. The file must exist in the package and have the right extension.

## Permissions

Admins see this list on install, and again on any update that adds one. The panel enforces them on every call. Client calls always run as the signed-in user, so a plugin never sees more than the person using it.

| Permission | Allows |
|---|---|
| `ui.server` | Add sidebar items, pages, widgets, actions and settings sections in the server area |
| `ui.admin` | The same in the admin area |
| `ui.account` | The same in the account area |
| `servers.read` | List and read the servers the user can see (`servers.list`, `servers.get`). Needed for server and backup events |
| `servers.power` | Start, stop, restart and kill (`servers.power`), if the user may |
| `console.read` | Read recent console lines (`console.logs`), and on the server side a live console connection (`c.panel.call('console.socket')`, server only) |
| `console.write` | Send console commands (`console.send`) |
| `files.read` | List and read server files (`files.list`, `files.read`) |
| `files.write` | Write server files (`files.write`) |
| `players.read` | Player list and player details (`players.list`, `players.get`), and on the server side ops and whitelist (`c.panel.call('players.lists')`, server only) |
| `players.manage` | Player actions such as message, kick, ban and whitelist (`players.action`) |
| `users.read` | List panel users (`users.list`). Only works for admins. Needed for `user.created` |
| `nodes.read` | List nodes (`nodes.list`). Only works for admins |
| `storage` | Its own key-value store and its own database schema |
| `routes` | Its own HTTP routes under `/api/plugins/<id>/` |
| `jobs` | Scheduled jobs |
| `events` | Panel events: `server.started`, `server.stopped`, `backup.finished`, `user.created` |
| `network` | Outbound HTTP from server code to the domains in `network` |

The panel's own permissions still apply underneath. A plugin with `console.write` used by someone who cannot use that server's console gets refused, exactly like the person would be.

## Settings

Up to 50 settings. Each has a `key` (starts with a lowercase letter, then letters, digits or `_`, up to 40 characters), a `type`, a `label` (up to 64 characters) and an optional `description` (up to 300).

| Type | Extra fields | Value |
|---|---|---|
| `text` | `default` | Text up to 1000 characters |
| `number` | `default`, `min`, `max` | A number between `min` and `max` |
| `toggle` | `default` | `true` or `false` |
| `select` | `options` (1 to 100 `{ value, label }`), `default` | One of the option values |
| `color` | `default` | A colour like `#2563ff` |
| `secret` | none, and no `default` | Text up to 4096 characters, sealed, only readable by server code |

## Engine ranges

`engine` says which panel versions your package works with. It supports the usual npm forms:

| Range | Means |
|---|---|
| `>=1.0.0` | 1.0.0 or newer |
| `^1.2.0` | 1.2.0 up to, not including, 2.0.0 |
| `~1.2.0` or `~1.2` | 1.2.0 up to, not including, 1.3.0 |
| `1.x` or `1` | Any 1.y.z |
| `1.0.0 - 1.4.0` | 1.0.0 to 1.4.0 inclusive |
| `>=1.2.0 <2.0.0` | Both must match |
| `^1.0.0 \|\| ^2.0.0` | Either may match |

For `0.x` versions, `^0.2.0` means 0.2.0 up to, not including, 0.3.0. A panel that does not match refuses the install and says which version it is.
