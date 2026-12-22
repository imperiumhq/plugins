# Security model

Imperium plugins are built so that installing one is a decision an admin can understand: they see what it asks for, and the panel holds it to that. This page explains what a plugin can and cannot do, so you can design around it and so admins can trust you.

## Sandboxed and trusted

Every plugin starts **sandboxed**. An admin can mark one plugin **trusted** after a warning. Themes are never either: they contain no code.

| | Sandboxed (default) | Trusted |
|---|---|---|
| Client code | Runs in a sandboxed iframe on an opaque origin with a strict CSP. Talks to the panel only through `imperium.*` over postMessage. Cannot read cookies, the panel's DOM, or other plugins. | Loads into the panel itself and can register real Vue components in slots. |
| Server code | Own process in an OS sandbox. No network except `ctx.fetch` to the domains in `network`. | Own process in the same sandbox, but with the host's network, so it can make direct connections. `ctx.fetch` still needs the `network` permission and still refuses private addresses, but is not limited to the domains in `network`. |
| Permissions | Enforced on every call | Enforced on every call |

Trust is about how the code runs, not what it may do. A trusted plugin still only gets the permissions the admin approved, and still acts as the signed-in user. It cannot embed other sites either, because the rule for frames counts for the whole panel page.

### What the frame cannot promise

The panel's page only lets its frames show the panel itself and Cloudflare's captcha, so a sandboxed plugin cannot open another site in its frame. A frame that leaves its page loses its connection to the panel. Requests, forms, workers and frames inside the frame are blocked too.

That is a strong fence, not a perfect one. Browsers may look up host names that a page mentions, and not every browser lets a page turn off WebRTC. Code that sets out to do so can get small amounts of data out that way, without the `network` permission. Only give a plugin access to things you would trust its author with, and prefer verified plugins.

## What the server process can and cannot do

Your server module runs in its own Bun process, never inside the panel. On Linux the panel starts it with bubblewrap:

- **Files**: it sees the system's `/usr`, its own package (read-only) and a private, empty `/tmp`. It cannot see the panel's files, its config, `.env` files, other plugins, or user data.
- **Environment**: the environment is cleared. It gets only `IMPERIUM_PLUGIN_ID`, `IMPERIUM_PLUGIN_VERSION`, `IMPERIUM_PLUGIN_TRUSTED` and a few basics (`HOME`, `PATH`, `TMPDIR`, `TZ`, `NODE_ENV`). No database URL, no app key, no mail or API keys.
- **Network**: sandboxed plugins have no network at all. `fetch`, `WebSocket` and Bun's socket APIs are switched off, and the process is in its own network namespace. `ctx.fetch` asks the panel to make the request, and the panel only allows the domains in your manifest and never private or local addresses.
- **Processes**: it runs in its own PID namespace and session and dies with the panel.
- **Talking to the panel**: only over a message channel on stdin and stdout. Every message is checked against the plugin's granted permissions before anything happens.

If bubblewrap is missing, the panel refuses to run sandboxed server code and tells the admin why. Trusted plugins can still run as a plain process. Developers can set `PLUGIN_SANDBOX=off` on their own machine.

## Database isolation

A plugin with `storage` gets:

- A schema `plugin_<id>` that it owns, with dots in the id turned into `_` and hyphens into `__`, so `acme.player-notes` gets `plugin_acme_player__notes`.
- Its own Postgres role: no superuser, no creating roles or databases, no inheriting other roles, no bypassing row security, at most 4 connections, a 10 second statement timeout. Its search path is its own schema.
- A fresh random password each time the plugin starts. The password stays with the panel; the plugin process never sees it. Queries go from your code to the panel, and the panel runs them on a connection logged in as your role.

That role has no rights on the panel's tables or on other plugins' schemas, and cannot create objects anywhere else. Migrations run as the same role, so a migration cannot reach outside the schema either. Uninstalling drops the schema and the role.

## Calls run as the user

Client calls (`imperium.*`) and server calls made while handling a route run as the signed-in user, through the same routes the panel uses. So:

- A plugin with `console.write` cannot send a command to a server the user cannot use.
- A plugin with `users.read` gets "forbidden" when a non-admin is using it.
- API key scopes still apply when the user is signed in with an API key.

Jobs, events and `start` have no user. They run as the plugin, with only its granted permissions, using the access of the admin who turned it on. Only plugins granted `jobs` or `events` can make calls outside a route.

## Background calls

Jobs, events and `start` run as the plugin's own identity, not as the admin who turned it on. That identity holds only the permissions the admin granted and only reaches servers in the plugin's scope. It is checked twice: once by the plugin layer before the call and again by the panel route, which treats it like an API key limited to those permissions. Its actions show in the activity log with the plugin's id as the actor.

## Server scope

A plugin with `games` or `match` only applies to matching servers. The panel enforces this on the server side for panel calls, per-server data and events, not only by hiding UI. A call for a server outside the scope fails with `plugin_scope`.

## Files from the internet

`files.pull` only accepts `https` URLs whose host is in the manifest's `network` list, and the panel checks this and that the host is public before the node gets the URL. The panel follows up to 5 redirects itself and checks every hop the same way, so a listed host cannot bounce the node to a private address. The only hosts allowed without being listed are GitHub's download hosts, and only right after an allowed `github.com` or `api.github.com`. `ctx.fetch` follows redirects under the same rules and drops `authorization` when the host changes. Pass a `sha256` or `sha512` digest for anything you run, so a changed download is refused and deleted by the node. `files.writeBytes` is capped at 16 MB per call.

## Pictures from other sites

Sandboxed frames can only load pictures through `/api/plugins/<id>/img`. The panel signs each address for an hour, fetches it itself, refuses private addresses, hosts outside the manifest's `images` list and anything that is not a raster image by its first bytes, caps it at 5 MB and sends it with a locked-down content policy. SVG is never proxied because it can carry script.

## RCON

`game.rcon` is shown to admins as risky: RCON is full control of the game. The plugin never receives the password. The panel reads it from the server's variables, only connects to the server's own allocations, checks that the user (or the plugin in the background) has `console.send` on that server (see below for player providers), and writes every command to the activity log. Commands are one line up to 1000 characters, output is capped at 64 KB, and each plugin is limited to 120 commands a minute per server.

## Player providers and schedules

A player provider only answers for servers in its plugin's scope and runs as the person using the page, so it cannot see more than they can. The panel still records actions and bans itself. Inside a provider, console and RCON commands need the player permission for what the person is doing instead of `console.send`, only for that server and only while the call runs. Everywhere else plugins need `console.send`. A schedule made by a person is checked against that person again every time it is due; if they lost access, were suspended or deleted, the run is skipped and logged.

## Hosts an admin adds

A plugin can ask an admin for a host with a `host` setting. Only a full admin can fill it in, the panel shows which host it will allow, and the change is in the audit log. It adds that one host to that one plugin, over `https` on the normal port. The panel checks that the host is public when it is saved and again on every request, and clearing the field takes effect on the next request.

## Links

Frames never get `allow-popups`. `imperium.openLink` asks the panel instead, which only opens `http` and `https` addresses, only after a click, always with `noopener` and `noreferrer`, and shows the full address first unless the host is in the plugin's manifest.

## Backups, images and databases

These calls go through the panel's own routes, so the server's backup limit and the person's rights apply. An image outside the template's list needs `servers.startup.admin` and an admin. Database passwords need their own permission, which admins see as risky, and the person's own right to see them. They are never written to the activity log, the audit log or the panel's own logs.

## Startup variables

`servers.startup` can only change variables the owner could change. Hidden or locked variables need `servers.startup.admin`, which admins see as its own risky permission on install. Variable values are never written to the audit log, only their names. `servers.startup.get` shows the template's install script read-only; plugins cannot change it.

## Routes and assets

- Plugin routes only answer signed-in users. Cookies and `authorization` headers never reach the plugin, and `set-cookie` from the plugin is dropped.
- Every plugin route response is served with `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; sandbox` and `X-Content-Type-Options: nosniff`, so a plugin cannot serve script that runs on the panel's origin.
- Package files are served from `/api/plugins/<id>/asset/...` with a SHA-384 integrity hash, immutable caching on versioned URLs, `nosniff`, and a strict CSP. Only enabled plugins' files are served, except that full admins can also load the files of a plugin that is off (with `no-store`), so they can review it. The server module is never served.

## Secrets

Secret settings are sealed with the panel's key, like the panel's own secrets. Only the plugin's server code can read them, through `ctx.settings`. The browser and the client SDK never see secret settings at all, and the admin screens and the audit log only see whether one is set.

## What admins see

**On install**, before anything runs:

- name, id, version, author, description
- every permission it asks for, and the network domains
- whether it is "Verified by Imperium" (reviewed and signed by the registry) or "Unverified, not reviewed by Imperium", with who signed it and when
- the package's SHA-256

The plugin stays off until an admin turns it on, which grants exactly the permissions shown.

**On update**: if the new version asks for permissions, network hosts or picture hosts the old one did not have, the plugin is turned off and the admin sees them before turning it back on. The same happens when a signed plugin gets an update without a signature or with another signer, and it is then no longer trusted. Updates that add nothing keep running.

**While it runs**: whether it is sandboxed or a plain process, its state, and its latest log lines.

**If it keeps crashing**: after 5 crashes in 10 minutes it is turned off and every admin gets a notification.

**Every time it starts**, the panel checks the files on disk against the hashes from install and checks the signature again. If anything changed, the plugin is turned off and admins are told why.

**If Imperium revokes it**, the panel turns it off within a day and admins get a notice with the reason. See [signing.md](signing.md).

## The audit log

Every admin action is in the audit log with who did it and when: install, update, enable, disable, trust, permission grants, setting changes (secrets shown only as set or not set), default theme changes and uninstall. Refused installs, the "Only allow verified plugins" setting, revocation checks, and automatic shutdowns after crashes, failed integrity checks or revocations are logged too.

## Settings for hosts

These environment variables are read by the API.

| Variable | |
|---|---|
| `PLUGIN_SANDBOX` | `auto` (the default) uses bubblewrap when it works and otherwise only runs trusted plugins' server code. `bwrap` requires bubblewrap for every plugin. `off` runs server code as a plain process, for development only. |
| `PLUGINS_VERIFIED_ONLY` | `1` or `true` forces "Only allow verified plugins" on. Admins cannot turn it off. |
| `PLUGIN_REVOCATION_URL` | Where the signed revocation list is fetched from. Defaults to the Imperium registry. `off` turns the daily check off. |
| `PLUGIN_REGISTRY_URL` | Where registry installs download packages from. Defaults to `https://github.com/imperiumhq/registry/releases/download`. |
| `PLUGIN_RESTART_MS` | First wait before restarting a crashed server process, in milliseconds. Defaults to `1000` and doubles on each crash, up to a minute. |
| `PLUGIN_MAX_CRASHES` | Crashes in 10 minutes before a plugin is turned off. Defaults to `5`. |
| `DATA_DIR` | Where installed packages are kept. Defaults to `data` in the folder the API runs from. |
| `IMPERIUM_VERSION` | The panel version that `engine` ranges are checked against. |

## Reporting a problem

If you find a way around any of this, report it privately. See the [security policy](https://github.com/imperiumhq/.github/blob/main/SECURITY.md).
