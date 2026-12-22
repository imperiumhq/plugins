# Server plugins

A plugin can ship a `server` module next to its client code. It runs on the panel host in its own Bun process and gives you HTTP routes, a private database schema, a key-value store, scheduled jobs, panel events, settings with secrets, permission-checked panel calls and outbound HTTP.

Everything here needs the matching permission in your manifest. If a permission is missing, the panel ignores that part of your plugin (and logs a warning) or refuses the call.

## A complete example

`imperium.json`:

```json
{
  "id": "acme.player-notes",
  "name": "Player notes",
  "version": "1.0.0",
  "kind": "plugin",
  "engine": ">=0.5.0-beta.2",
  "permissions": ["servers.read", "console.write", "storage", "routes", "jobs", "events", "network"],
  "network": ["hooks.example.net"],
  "server": "server.js",
  "settings": [
    { "key": "greeting", "type": "text", "label": "Greeting", "default": "Welcome back" },
    { "key": "webhook", "type": "secret", "label": "Webhook URL" }
  ]
}
```

`src/server.ts`:

```ts
import { definePlugin } from '@imperiumpanel/sdk/server'

export default definePlugin({
  migrations: [
    'create table notes (id serial primary key, server text not null, player text not null, body text not null, author text not null, at timestamptz not null default now())',
    'create index on notes (server, player)',
  ],

  routes(r) {
    r.get('/notes', async (c) => {
      const rows = await c.db.query('select id, player, body, author, at from notes where server = $1 order by at desc limit 100', [c.query('server')])
      return c.json(rows)
    })

    r.post('/notes', async (c) => {
      const body = await c.req.json<{ server: string; player: string; text: string }>()
      if (!body.text?.trim()) return c.json({ error: { code: 'invalid', message: 'Write something first.' } }, 422)
      await c.panel.servers.get(body.server)
      await c.db.query('insert into notes (server, player, body, author) values ($1, $2, $3, $4)', [body.server, body.player, body.text.trim(), c.user!.username])
      return c.json({ ok: true }, 201)
    })

    r.post('/greet/:player', async (c) => {
      const greeting = await c.settings.get<string>('greeting')
      await c.panel.console.send(c.query('server')!, `say ${greeting}, ${c.param('player')}`)
      return c.json({ ok: true })
    })
  },

  jobs: [
    {
      id: 'cleanup',
      every: '1d',
      run: async (ctx) => {
        await ctx.db.query("delete from notes where at < now() - interval '180 days'")
        ctx.log.info('old notes removed')
      },
    },
  ],

  events: {
    'server.started': async (e, ctx) => {
      const webhook = await ctx.settings.get<string>('webhook')
      if (!webhook) return
      await ctx.fetch(webhook, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: `${e.name} is starting` }),
      })
    },
  },
})
```

Build it into one file, then pack it:

```sh
bun build src/server.ts --outfile server.js --target bun --format esm
imperium-plugin pack .
```

The server module must be a single ES module with everything bundled in. There is no `node_modules` next to it at runtime.

## definePlugin

```ts
definePlugin({
  routes?: (r) => void,
  migrations?: string[],
  jobs?: { id: string; every: string; run: (ctx) => unknown }[],
  events?: { [event: string]: (payload, ctx) => unknown },
  schedule?: (run, ctx) => unknown,
  players?: { list, actions?, action? },
  start?: (ctx) => unknown,
})
```

`definePlugin` only returns what you give it, with types. Export it as the module's default export.

`start` runs once each time the process starts, after your migrations. It runs without a signed-in user, like a job.

## The context

Route handlers get `c`, jobs, events and `start` get `ctx`. Both have:

| Field | What it is |
|---|---|
| `plugin` | `{ id, version }` |
| `user` | `{ id, username, admin }` for routes, `null` for jobs, events and `start` |
| `db` | Your own database schema (`storage`) |
| `kv` | Your own key-value store (`storage`) |
| `settings` | Your settings, secrets included |
| `server` | Per-server settings, store and game, see below |
| `schedules` | Per-server schedules your plugin keeps (`jobs`), see below |
| `panel` | Permission-checked panel calls |
| `fetch` | Outbound HTTP through the panel (`network`) |
| `log` | `debug`, `info`, `warn`, `error` |

## Routes

Needs `routes`. Your routes live under `/api/plugins/<id>/`. A route registered as `/notes` answers at `/api/plugins/acme.player-notes/notes`.

```ts
routes(r) {
  r.get('/items/:item', (c) => c.json({ item: c.param('item'), page: c.query('page') }))
  r.post('/items', async (c) => c.json(await c.req.json(), 201))
  r.put('/items/:item', (c) => c.text('saved'))
  r.patch('/items/:item', (c) => c.body(null, 204))
  r.delete('/items/:item', (c) => c.json({ ok: true }))
  r.all('/files/*', (c) => c.json({ path: c.param('*') }))
}
```

On `c`:

| | |
|---|---|
| `c.req.method`, `c.req.path`, `c.req.url`, `c.req.headers` | The request |
| `c.req.header(name)` | One header, name in any case |
| `c.req.json()`, `c.req.text()`, `c.req.bytes()` | The body |
| `c.param(name)`, `c.query(name)` | Path and query values. `c.req.param` and `c.req.query` are the same |
| `c.json(value, status?, headers?)` | A JSON response |
| `c.text(value, status?, headers?)` | A plain text response |
| `c.body(value, status?, headers?)` | Any body, or `null` |

Handlers can also return any `Response`.

Rules the panel applies:

- Only signed-in users reach your routes. `c.user` is always set.
- Requests carry `accept`, `accept-language`, `content-type`, `user-agent`, `if-none-match`, `if-modified-since` and your own `x-` headers. Cookies and `authorization` never reach you.
- Request bodies are limited to 1 MB and you have 30 seconds to answer. Keep replies that your client code reads through `imperium.fetch` under 1 MB: bigger ones are refused in the browser with `too_big`.
- `set-cookie` and CORS headers from your response are dropped. Every response gets `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; sandbox` and `X-Content-Type-Options: nosniff`, so HTML you return can never run script on the panel's origin. Return JSON and render it in your client code.
- Each user can make 1200 requests a minute to each plugin.

## Database and migrations

Needs `storage`. Your plugin gets a Postgres schema called `plugin_<id>` (dots become `_`, hyphens become `__`, so `acme.player-notes` is `plugin_acme_player__notes`) and its own database role that can only use that schema. Unqualified table names land in your schema.

`migrations` is a list of SQL strings. Each one runs once, in order, inside a transaction, the first time the plugin starts with it. Add new steps to the end of the list. Never change or remove a step that has shipped: it already ran on someone's panel and will not run again.

```ts
const rows = await ctx.db.query<{ id: number; body: string }>('select id, body from notes where player = $1', [player])
```

Always pass values as `$1`, `$2` parameters. Limits: 100 KB of SQL, 1000 parameters and 10,000 rows per query, and 10 seconds per statement.

Your role cannot read panel tables, other plugins' schemas, or create anything outside your schema. When the plugin is uninstalled, the schema and the role are dropped.

## Key-value store

Needs `storage`. For small values when a table is too much.

```ts
await ctx.kv.set('last-run', { at: Date.now(), count: 3 })
const last = await ctx.kv.get<{ at: number; count: number }>('last-run')
const all = await ctx.kv.list('last-')
await ctx.kv.delete('last-run')
```

`get` returns `null` for a missing key. `list(prefix)` returns up to 1000 `{ key, value }` in key order. Keys are 1 to 200 characters, values any JSON under 64 KB, up to 10,000 keys.

The server store is shared by the whole plugin. The client SDK's `imperium.storage` is a separate store, one per user.

## Per-server data

`ctx.server` holds data that belongs to one server. Every call takes the server's short id and fails with `plugin_scope` if the server is outside your `games` and `match`.

```ts
const game = await ctx.server.game('rust0001')
const all = await ctx.server.settings.all('rust0001')
const key = await ctx.server.settings.get<string>('rust0001', 'licenseKey')
await ctx.server.kv.set('rust0001', 'last-wipe', { at: Date.now() })
const last = await ctx.server.kv.get('rust0001', 'last-wipe')
const keys = await ctx.server.kv.list('rust0001', 'wipe-')
await ctx.server.kv.delete('rust0001', 'last-wipe')
```

`game` needs `servers.read` and returns `{ server, game, inScope }`. `settings` reads settings with `scope: "server"`, secrets in clear text. `kv` needs `storage`: up to 1000 keys per server, values under 64 KB. Deleting a server deletes its data.

## Settings and secrets

Settings are declared in the manifest and edited by admins in the panel.

```ts
const all = await ctx.settings.all()
const webhook = await ctx.settings.get<string>('webhook')
```

Unset settings come back as their `default`, or `null`. Secret settings are sealed in the database with the panel's key. Your server code gets them in clear text through `ctx.settings`. They are never sent to the browser: the client SDK does not get secret keys at all, and the admin screens only see `{ set: true }` or `{ set: false }`.

Settings are read fresh on every call, so a change applies right away without a restart.

## Jobs

Needs `jobs`.

```ts
jobs: [{ id: 'sync', every: '15m', run: async (ctx) => { } }]
```

```ts
jobs: [{ id: 'wipe', cron: '0 18 * * 4', timezone: 'Europe/Berlin', run: async (ctx) => { } }]
```

`id` is lowercase letters, digits, `_` and `-`, up to 40 characters. Give each job either `every` or `cron`, not both. `every` is a number and a unit: `s`, `m`, `h` or `d`, from `1m` to `30d`; the first run is one interval after the plugin first starts. `cron` is the usual 5 parts (minute, hour, day of month, month, day of week) or `@hourly`, `@daily`, `@weekly`, `@monthly` or `@yearly`, and runs in `timezone`, an IANA name, or UTC without one. A plugin with an invalid schedule does not start. The panel checks for due jobs about once a minute, so timing is to the minute. A run may take up to 5 minutes. The last error is kept and shown to admins.

## Schedules

Needs `jobs`. Jobs run on one timetable for the whole plugin. Schedules are per server, made at run time, for things like a weekly wipe an owner picks.

```ts
await c.schedules.set('rust0001', 'wipe', { cron: '0 18 * * 4', timezone: 'Europe/London', permission: 'files.write', payload: { type: 'map' } })
const one = await ctx.schedules.get('rust0001', 'wipe')
const all = await ctx.schedules.list()
await c.schedules.delete('rust0001', 'wipe')
```

```ts
definePlugin({
  schedule: async (run, ctx) => {
    if (run.key === 'wipe') await wipe(ctx, run.server, run.payload)
  },
})
```

- A key is 1 to 40 lowercase letters, digits, `.`, `-` or `_`. Setting a key again changes that schedule.
- `cron` and `timezone` work as they do for jobs.
- A plugin keeps at most 20 schedules on one server, and only on servers in its scope.
- `payload` is any JSON up to 16 KB and comes back in `run.payload`.

`run` is `{ server, key, payload, createdBy, at }`. The handler runs as the plugin, like a job, with up to 5 minutes.

When a person makes a schedule from a route, the panel remembers them. Each time it is due, the panel checks again that this person still has an account, is not suspended, can still reach the server, and still has `permission` there if you gave one. If any of that fails, the run is skipped: `lastStatus` becomes `skipped`, `lastError` says why, and the server's activity log records it. Schedules made in jobs, events or `start` have no person to check. Pass the permission that matches what the schedule does, so a co-owner who loses access cannot keep a wipe running.

`list` and `get` return `{ server, key, cron, timezone, payload, permission, createdBy, enabled, nextRun, lastRun, lastStatus, lastError }`.

## Events

Needs `events`, plus the read permission for that event.

| Event | Also needs | When | Payload |
|---|---|---|---|
| `server.started` | `servers.read` | Someone starts a server from the panel and the node accepts it. A restart sends neither this nor `server.stopped` | `{ server, uuid, name, at }` |
| `server.stopped` | `servers.read` | Someone stops or kills a server from the panel | `{ server, uuid, name, signal, at }` where `signal` is `stop` or `kill` |
| `server.installed` | `servers.read` | The node reports an install or reinstall finished or failed | `{ server, uuid, name, ok, reinstall, error, at }` |
| `server.crashed` | `servers.read` | The node reports a new crash | `{ server, uuid, name, report, file, reason, exitCode, oomKilled, at }` where `report` is the crash report id |
| `backup.finished` | `servers.read` | A node reports a backup finished or failed | `{ server, uuid, name, backup, backupName, ok, bytes, error, at }` |
| `user.created` | `users.read` | A user registers, signs up with Discord, GitHub or Google, or an admin creates one | `{ user, username, at }` |

`server` is the server's short id, the one used in panel URLs and in panel calls. `at` is an ISO time. Handlers have 30 seconds. Events are delivered once, while your plugin is running, and are not replayed. Server events only reach plugins whose `games` and `match` fit that server.

## Panel calls

Panel calls go through the same routes the panel itself uses, so every normal permission check still applies.

```ts
const servers = await c.panel.servers.list()
const server = await c.panel.servers.get('smp00001')
await c.panel.servers.power('smp00001', 'restart')
await c.panel.console.send('smp00001', 'say hello')
const { lines } = await c.panel.console.logs('smp00001', 50)
const listing = await c.panel.files.list('smp00001', '/plugins')
const file = await c.panel.files.read('smp00001', 'server.properties')
await c.panel.files.write('smp00001', 'motd.txt', 'Hello')
const players = await c.panel.players.list('smp00001')
const player = await c.panel.players.get('smp00001', 'Notch')
await c.panel.players.action('smp00001', 'Notch', { action: 'kick', reason: 'AFK' })
const users = await c.panel.users.list({ q: 'sam', limit: 20 })
const nodes = await c.panel.nodes.list()
const lists = await c.panel.call('players.lists', { server: 'smp00001' })
const status = await c.panel.game.query('rust0001')
const { output } = await c.panel.game.rcon('rust0001', { command: 'status' })
```

| Call | Needs |
|---|---|
| `servers.list`, `servers.get` | `servers.read` |
| `servers.power` | `servers.power` |
| `console.logs`, `console.socket` | `console.read` |
| `console.send` | `console.write` |
| `files.list`, `files.read`, `files.readBytes`, `files.stat`, `files.search` | `files.read` |
| `files.write`, `files.writeBytes`, `files.mkdir`, `files.rename`, `files.copy`, `files.delete`, `files.compress`, `files.decompress`, `files.pull`, `files.task.start`, `files.task.get`, `files.task.wait` | `files.write` |
| `files.pull` | also `network` |
| `servers.startup.get`, `servers.variables.get`, `servers.variables.set`, `servers.startup.images`, `servers.startup.setImage`, `servers.setSoftware` | `servers.startup` |
| `servers.backups.create`, `servers.backups.list`, `servers.backups.get`, `servers.backups.wait` | `servers.backups` |
| `servers.content.export` | `servers.content` |
| `databases.list` | `databases.read`, and `databases.passwords` for passwords |
| `servers.reinstall` | `servers.reinstall` |
| `servers.waitFor` | `servers.read` |
| `players.list`, `players.get`, `players.lists` | `players.read` |
| `players.action` | `players.manage` |
| `users.list` | `users.read` |
| `nodes.list` | `nodes.read` |
| `game.query` | `servers.read` |
| `game.rcon` | `game.rcon` |

### Capabilities

```ts
const caps = await ctx.panel.capabilities()
if (caps.methods.includes('files.pull')) { }
```

`capabilities()` needs no permission and returns `{ protocol, permissions, trusted, games, match, methods, background }`. `methods` lists the panel calls this plugin may make from where it is running: it follows the granted permissions, leaves out `files.pull` without `network`, and leaves out `console.socket` in jobs and events. Check it instead of trying a call and reading the error code.

### Files

```ts
const info = await c.panel.files.stat('rust0001', 'oxide/plugins/Kits.cs')
await c.panel.files.mkdir('rust0001', 'oxide/data')
await c.panel.files.rename('rust0001', 'old.cfg', 'cfg/server.cfg')
await c.panel.files.copy('rust0001', 'cfg/server.cfg')
await c.panel.files.delete('rust0001', ['logs/old.log'])
await c.panel.files.compress('rust0001', ['oxide'], { format: 'tar.gz' })
await c.panel.files.decompress('rust0001', 'oxide/pack.zip')
const hits = await c.panel.files.search('rust0001', 'Kits', { dir: 'oxide' })
await c.panel.files.writeBytes('rust0001', 'maps/custom.map', bytes)
const got = await c.panel.files.pull('rust0001', { url: 'https://umod.org/plugins/Kits.cs', dir: 'oxide/plugins', sha256: '...' })
```

- `list` returns `{ directory, items }` and `stat` returns one entry, both in this shape: `{ name, path, directory, size, modified, mode }`. `modified` is an ISO time or `null`, `mode` is octal text like `644` or `null`.
- `stat` returns `null` for a missing path.
- `delete` moves files to the server's trash unless you pass `{ trash: false }`.
- `delete` works through the paths folder by folder. If a later folder fails, the error is `partly_deleted` and says what was removed and what was not tried.
- `readBytes(server, path, { offset, length })` returns `{ data, offset, length, size, end }` with `data` as a `Uint8Array`, at most 4 MB a read. Read a bigger file in parts until `end` is `true`.
- `writeBytes` takes a `Uint8Array`. One message to the panel is at most 8 MB, which leaves room for about 5.5 MB of data. Use `pull` for more.
- `pull` downloads a file on the node. The URL must be `https` without a user name or password, and its host must be in your manifest's `network` list. The panel checks this before the node sees the URL. Pass `sha256` or `sha512` as hex to have the node check the file. A file that does not match is deleted and the call fails. `verified` is `true` only when a digest was checked.
- `pull` follows up to 5 redirects on the panel first. Every hop must be `https`, public and in your `network` list, with one exception: once `github.com` or `api.github.com` is allowed, their download hosts (`objects.githubusercontent.com`, `release-assets.githubusercontent.com` and `codeload.github.com`) are allowed after them. The node gets the final address and your digest. The result is `{ path, bytes, verified, url, redirects }`, where `url` is the address the node downloaded.

### File tasks

```ts
const t = await c.panel.files.tasks.start('rust0001', { kind: 'pull', url: 'https://cdn.example.net/map.zip', dir: 'maps' })
const now = await c.panel.files.tasks.get('rust0001', t.id)
const end = await c.panel.files.tasks.wait('rust0001', t.id, 240_000)
```

`pull`, `compress` and `decompress` wait for the node for up to an hour. A route has 30 seconds and a job 5 minutes, so for big files start the work as a task, keep its `id`, and ask again from a later request or job. `kind` is `pull`, `compress` or `decompress`, with the same options as the plain call. A task is `{ id, kind, state, result, error }`, and `state` is `running`, `done` or `failed`. Work that is over at once comes back `done` with an empty `id`. The node keeps a finished task for an hour and forgets them all when it restarts. One server can have 8 tasks running.

### Backups

```ts
const b = await c.panel.servers.backups.create('rust0001', { name: 'Before the wipe', ignored: ['logs'] })
const { backup, finished } = await c.panel.servers.backups.wait('rust0001', b.id, 240_000)
const all = await c.panel.servers.backups.list('rust0001')
```

These need `servers.backups` and use the panel's own backups, so they show on the Backups page and count towards the server's limit. `create` answers within a few seconds, often while the backup is still being made. A backup is `{ id, name, bytes, ok, locked, error, createdAt, completedAt }`: `ok` is `null` while it runs, then `true` or `false`. `wait` returns `{ backup, finished }` and waits 10 minutes unless you pass another time, up to an hour. The `backup.finished` event fires too. A full server answers 409. Plugins cannot restore, delete or download backups.

### Startup and reinstall

```ts
const s = await c.panel.servers.startup.get('rust0001')
const vars = await c.panel.servers.variables.get('rust0001')
await c.panel.servers.variables.set('rust0001', { WORLD_SIZE: '4000' })
await c.panel.servers.reinstall('rust0001')
const r = await c.panel.servers.waitFor('rust0001', 'running', 120_000)
```

`startup.get` also returns `install: { image, entrypoint, script, readOnly }`, the template's install script. Plugins can read it but not change it.

`variables.set` can only change variables the owner may edit. Variables that are hidden or locked for owners need `servers.startup.admin` too, and even then only work in jobs, events and `start`, or in a route for an admin. `waitFor` waits for `running`, `offline`, `starting`, `stopping` or `installed`, for up to 5 minutes, and returns `{ state, reached }`. It stops early if an install fails.

### Images and software

```ts
const { image, images, listed } = await c.panel.servers.startup.images('smp00001')
await c.panel.servers.startup.setImage('smp00001', 'Java 21')
await c.panel.servers.setSoftware('smp00001', { software: 'paper', version: '1.21.4' })
```

`images` lists what the server's template offers, for example one image per Java version, and `listed` says whether the current one is on that list. `setImage` takes an image or its label, and the server uses it from its next start. An image outside the list needs `servers.startup.admin`, and an admin when a person is using the plugin.

`setSoftware` tells the panel what your plugin installed, so the server card and the version show it. It only changes what is shown. It fails with `wrong_game` when the name would make the panel treat the server as another game. All of these need `servers.startup`, and the person needs to be allowed to change startup settings.

### Databases

```ts
const { items } = await c.panel.databases.list('fivem001')
```

`items` holds `{ id, name, username, host, port, password }`. This needs `databases.read`. `password` is `null` unless your plugin also has `databases.passwords` and the person may see database passwords on that server. Never log it or send it to the browser when it is not needed there.

### Taking over the content list

```ts
const { items, closesAt } = await c.panel.servers.content.export('rust0001')
```

The panel keeps a list of the plugins, mods and resources it installed. A plugin that takes this over for its game can read that list once per server, with `servers.content`. The manifest must name the game in `games`; `match` alone is not enough. Items hold `id`, `kind`, `source`, `projectId`, `versionId`, `versionName`, `name`, `path`, `world`, `enabled`, `sort`, `sha512`, `files`, `dependsOn` and `installedAt`. The first read starts one hour in which you can read again, in case your import fails halfway. After that it fails with `already_exported`. The panel's own list is not changed.

### Game query and RCON

```ts
const q = await ctx.panel.game.query('rust0001', { protocol: 'source', port: 28016 })
const r = await ctx.panel.game.rcon('rust0001', { command: 'say Wipe in 10 minutes' })
```

`game.query` asks the node to query the game, as the panel's own status card does. `protocol` is `minecraft`, `bedrock`, `source`, `cfx` or `tcp`, and `port` must be one of the server's own ports.

`game.rcon` needs `game.rcon` and an `rcon` profile in the manifest. The panel reads the port and password from the server's startup variables, signs in, runs one command and returns `{ output, truncated, protocol }`. Your plugin never sees the password. The panel only connects to the server's own ports, and the caller also needs the `console.send` server permission, except inside a [player provider](#player-providers). Supported protocols are `source`, `webrcon` (Rust), `telnet` (7 Days to Die, Unturned) and `battleye` (DayZ, Arma). It allows 5 seconds to connect, 10 in all, 1000 characters per command and 64 KB of output, at most 120 commands a minute per server and 8 at once per plugin. Every command is written to the server's activity log. Games that keep the RCON password in a config file rather than a variable are not supported yet.

### Who the call runs as

- **In a route**, as the signed-in user. A plugin can never do more than that person: a user who cannot see a server gets "not found", a non-admin calling `users.list` gets "forbidden".
- **In jobs, events and `start`**, as the plugin itself. This identity has exactly the plugin's granted permissions and only reaches the servers in its scope. It does not borrow any admin's access, so it keeps working when the admin who turned the plugin on leaves, and it can never do more than its grants. The activity log shows the plugin's id as the actor. A live console connection is only available in routes. Plugins without `jobs` or `events` cannot make calls outside a route at all. `console.send` works here too, with `console.write`, only on servers in scope, and shows up in the activity log as the plugin.

Failed calls throw an error with `code` and `message`, for example `plugin_permission` when your plugin lacks the permission.

## Outbound HTTP

Needs `network`, and every domain you call listed in the manifest's `network`. `*.example.net` covers subdomains of `example.net` but not `example.net` itself.

```ts
const res = await ctx.fetch('https://api.example.net/v1/status', { method: 'GET', headers: { accept: 'application/json' } })
const data = await res.json()
```

`ctx.fetch(url, { method, headers, body })` returns a normal `Response`. The panel makes the request for you:

- Only `http` and `https`, only listed domains, never private or local addresses. A trusted plugin may reach any public domain, but still needs `network`.
- Methods `GET`, `HEAD`, `POST`, `PUT`, `PATCH`, `DELETE`. Body up to 1 MB as a string or `Uint8Array`, response up to 5 MB, 15 seconds.
- `GET` and `HEAD` follow up to 5 redirects. Every hop passes the same checks as the first address, the GitHub download hosts are allowed after an allowed GitHub origin as for `files.pull`, a redirect may not go from `https` to `http`, and an `authorization` header is dropped once the host changes. `res.url` is the final address. Pass `redirect: 'manual'` to get the 3xx response instead. Other methods never follow redirects.
- `cookie` and `host` headers you set are dropped, as is `set-cookie` on the way back.

The global `fetch`, `WebSocket` and Bun's socket APIs are switched off for sandboxed plugins. Use `ctx.fetch`.

## Player providers

Needs `players.read`, and `players.manage` for actions. A plugin can answer the core Players page and the `players.*` calls for servers in its scope, for games the panel cannot query well on its own.

```ts
definePlugin({
  players: {
    list: async (server, ctx) => {
      const { output } = await ctx.panel.game.rcon(server, { command: 'playerlist' })
      return parse(output).map((p) => ({ name: p.name, id: p.steamId, ping: p.ping, identifiers: { steam: p.steamId } }))
    },
    actions: ['kick', 'ban', 'message'],
    action: async (server, input, ctx) => {
      await ctx.panel.game.rcon(server, { command: `kick ${input.player.identifiers.steam} "${input.reason ?? ''}"` })
      return { command: 'kick' }
    },
  },
})
```

- `list` returns up to 1000 players: `{ name, id?, ping?, time?, x?, y?, z?, world?, identifiers? }`. `x` and `z` put them on the live map.
- `action` gets `{ action, player, reason?, text?, duration? }`, where `player` is `{ name, gameId, identifiers }`. Only actions you list in `actions` come to you; the rest use the panel's built-in commands. Return `{ command }` to record what ran.
- An input has `key`, `label`, `type`, and optionally `required`, `placeholder`, `min` and `max` for numbers, and `options` for a select. One action can have 8.
- Types are `text`, `number`, `toggle`, `select`, `player` and `destination`. They arrive in `input.inputs`. A `player` is `{ name, gameId, identifiers }`, and a `destination` is `{ x, y?, z }` or `{ player }`.
- `input.target` holds the destination picked in the panel's own teleport dialog, in the same shape, with or without inputs. `duration` is in minutes.
- Action names must be ones the panel knows, such as `kick`, `ban`, `message`, `teleport`, `freeze` or `revive`.
- The panel still writes the action, ban and warning to its own history, so bans and notes work as usual.
- Calls run as the person using the page, with 10 seconds each. If `list` fails, the panel falls back to its own query.
- Your own `players.*` calls inside the provider skip the provider, so they reach the panel's built-in data.

An action can ask for typed inputs. The panel shows the fields, checks them and hands you clean values:

```ts
actions: ['kick', {
  id: 'teleport',
  inputs: [
    { key: 'to', label: 'Destination', type: 'destination', required: true },
    { key: 'freeze', label: 'Freeze them there', type: 'toggle' },
  ],
}],
```

Inside a provider, `console.send` and `game.rcon` need the player permission that matches what the person is doing, not `console.send`. Reading the list needs `players.read`, a kick needs `players.kick`, a teleport needs `map.teleport`, and so on. This way a moderator without console access can still use the Players page. It holds only for the server the call is about and only until your handler returns, and your plugin still needs `console.write` or `game.rcon`. Everywhere else both keep asking for `console.send`, because there the command could be anything. Build commands from the checked input only, and never pass a person's text on as a command of its own.

For FiveM, send `identifiers.license`. The panel then keys players by their licence instead of their name, so two people with one name stay apart and a new name keeps its history. An older row under the name moves over when a licence, Discord, Steam or Cfx id proves it is the same person, or when the row has no ids at all and no notes, bans or actions. In every other case it stays as it is.

## Logging

```ts
ctx.log.info('synced', { servers: 4 })
ctx.log.warn('rate limited, trying later')
ctx.log.error(err)
```

`console.log` and friends work too and end up in the same place. Admins see the latest lines on the plugin's page. Do not log secrets.

## Limits and crashes

| | |
|---|---|
| Start up | The process has 20 seconds to load your module |
| Route answer | 30 seconds |
| Event handler | 30 seconds |
| Job run | 5 minutes |
| Schedule run | 5 minutes |
| Player provider call | 10 seconds |
| Calls waiting at once | 256 |
| One message to or from the panel | 8 MB |

If the process exits or crashes, the panel restarts it after 1 second, then 2, 4, 8 and so on up to a minute. If it crashes 5 times within 10 minutes, the panel turns the plugin off, notifies every admin, and writes it to the audit log. An admin turns it back on after looking at the logs. Requests that were waiting when the process died get a 503.

A migration that fails turns the plugin off straight away, with the database error as the reason.
