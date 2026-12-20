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
  "engine": ">=1.0.0",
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
import { definePlugin } from '@imperium/sdk/server'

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

`id` is lowercase letters, digits, `_` and `-`, up to 40 characters. `every` is a number and a unit: `s`, `m`, `h` or `d`, from `1m` to `30d`. The first run is one interval after the plugin first starts. The panel checks for due jobs about once a minute, so timing is to the minute. A run may take up to 5 minutes. The last error is kept and shown to admins.

## Events

Needs `events`, plus the read permission for that event.

| Event | Also needs | When | Payload |
|---|---|---|---|
| `server.started` | `servers.read` | Someone starts a server from the panel and the node accepts it. A restart sends neither this nor `server.stopped` | `{ server, uuid, name, at }` |
| `server.stopped` | `servers.read` | Someone stops or kills a server from the panel | `{ server, uuid, name, signal, at }` where `signal` is `stop` or `kill` |
| `backup.finished` | `servers.read` | A node reports a backup finished or failed | `{ server, uuid, name, backup, backupName, ok, bytes, error, at }` |
| `user.created` | `users.read` | A user registers, signs up with Discord, GitHub or Google, or an admin creates one | `{ user, username, at }` |

`server` is the server's short id, the one used in panel URLs and in panel calls. `at` is an ISO time. Handlers have 30 seconds. Events are delivered once, while your plugin is running, and are not replayed.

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
```

| Call | Needs |
|---|---|
| `servers.list`, `servers.get` | `servers.read` |
| `servers.power` | `servers.power` |
| `console.logs`, `console.socket` | `console.read` |
| `console.send` | `console.write` |
| `files.list`, `files.read` | `files.read` |
| `files.write` | `files.write` |
| `players.list`, `players.get`, `players.lists` | `players.read` |
| `players.action` | `players.manage` |
| `users.list` | `users.read` |
| `nodes.list` | `nodes.read` |

Who the call runs as:

- **In a route**, as the signed-in user. A plugin can never do more than that person: a user who cannot see a server gets "not found", a non-admin calling `users.list` gets "forbidden".
- **In jobs, events and `start`**, as the plugin, with only its granted permissions. Technically the call runs with the access of the admin who turned the plugin on. If that admin is removed or loses admin, these calls fail until an admin turns the plugin on again. Plugins without `jobs` or `events` cannot make calls outside a route at all.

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
- Redirects are not followed; you get the 3xx response and can decide.
- `cookie` and `host` headers you set are dropped, as is `set-cookie` on the way back.

The global `fetch`, `WebSocket` and Bun's socket APIs are switched off for sandboxed plugins. Use `ctx.fetch`.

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
| Calls waiting at once | 256 |
| One message to or from the panel | 8 MB |

If the process exits or crashes, the panel restarts it after 1 second, then 2, 4, 8 and so on up to a minute. If it crashes 5 times within 10 minutes, the panel turns the plugin off, notifies every admin, and writes it to the audit log. An admin turns it back on after looking at the logs. Requests that were waiting when the process died get a 503.

A migration that fails turns the plugin off straight away, with the database error as the reason.
