# Client API

Everything a plugin does in the browser goes through one object:

```ts
import { imperium } from '@imperiumpanel/sdk'
```

Your `client` file (the one `imperium.json` points at) runs when the panel loads. It registers things: sidebar items, pages, widgets and so on. The panel shows them where they belong and calls your code back when it needs to draw them.

Every call that touches panel data is checked against the plugin's permissions by the API, and runs as the signed-in user. If a call is not allowed you get a rejected promise, never a quiet empty result.

- [Sandboxed and trusted](#sandboxed-and-trusted)
- [Areas and slots](#areas-and-slots)
- [Placing things next to built-ins](#placing-things-next-to-built-ins)
- [Sidebar](#sidebar)
- [Pages](#pages)
- [Widgets](#widgets)
- [Actions](#actions)
- [Palette](#palette)
- [Settings](#settings)
- [Navigation](#navigation)
- [Servers](#servers)
- [Console](#console)
- [Files](#files)
- [Players](#players)
- [Users and nodes](#users-and-nodes)
- [Events](#events)
- [Storage](#storage)
- [Your own routes](#your-own-routes)
- [Toasts and dialogs](#toasts-and-dialogs)
- [Theme tokens](#theme-tokens)
- [imperium.vue](#imperiumvue)
- [Frame sizing](#frame-sizing)
- [Errors and failure states](#errors-and-failure-states)
- [Limits](#limits)

## Sandboxed and trusted

A plugin runs in one of two ways. The API is the same in both.

**Sandboxed** is the default. Your client file is loaded into hidden frames on an opaque origin, with a strict Content Security Policy:

- one background frame runs your file once, so your `add` calls register things and your `run` handlers have somewhere to live
- every page, widget and settings section you draw gets its own visible frame, which runs your file again and calls only the matching `render`

So your file should register everything at the top level, the same way every time, and keep page state inside `render`. Two frames do not share variables. Use [storage](#storage) or your own routes when they need to agree on something.

Inside the sandbox you cannot reach the network directly, read cookies, touch the panel's page, or see other plugins. `imperium.fetch` is how you talk to your backend. Your bundle must be a single ES module file, because there is nothing to load extra chunks from. `bun build --format esm` without `--splitting` does this.

**Trusted** plugins are loaded into the panel itself as an ES module. An admin has to turn this on per plugin and confirm a warning that says the plugin can do anything they can. A trusted plugin gets the same `imperium` object plus [`imperium.vue`](#imperiumvue), which lets it register real Vue components instead of frames. Permissions still apply to every call that reaches the API.

`imperium.plugin` tells you which you are in:

```ts
if (imperium.plugin.trusted) imperium.toast('Running inside the panel')
```

It also has `id`, `name` and `version`.

## Areas and slots

There are three **areas**. Each needs its permission in the manifest.

| Area | Where it shows | Permission |
|---|---|---|
| `server` | Inside a server: sidebar, pages, server settings | `ui.server` |
| `admin` | Admin: sidebar, pages, Admin, Settings | `ui.admin` |
| `account` | Account: its menu and sections | `ui.account` |

Widgets go into **slots**:

| Slot | Where |
|---|---|
| `server.overview` | The server Overview page, alongside the built-in cards |
| `server.header` | Under the server header, on every server page |
| `server.console.side` | Next to the console |
| `admin.overview` | The Admin overview |
| `account.settings` | Account, under Profile |

Actions go into `player.menu`, the menu on each row of the Players page.

## Placing things next to built-ins

The panel registers its own sidebar items, pages, overview cards, player actions and settings sections through the same registries plugins use. Pass `before` or `after` with the id or label of something that is already there. Matching ignores case.

| Where | Built-in ids |
|---|---|
| Server sidebar | `Overview`, `Console`, `Files`, `Content`, `Players`, `Map`, `Performance`, `Tools`, `Backups`, `Automation`, `Usage`, `Settings`, `Activity` |
| Server sidebar groups | `server`, `manage` |
| Admin sidebar | `nodes`, `locations`, `databases`, `mounts`, `storage`, `servers`, `templates`, `store`, `import`, `users`, `roles`, `settings`, `domains`, `integrations`, `api`, `announcements`, `updates`, `plugins`, `themes`, `audit`, `license` |
| Admin sidebar groups | `overview`, `infra`, `servers`, `people`, `platform` |
| `server.overview` cards | `stats`, `performance`, `activity` |
| `player.menu` | `op`, `whitelist`, `uuid`, `kick`, `ban` |
| Server settings sections | `General`, `Minecraft`, `FiveM`, `Steam`, `Game`, `Startup`, `Network`, `Databases`, `People`, `SFTP`, `GitHub`, `Split`, `Import`, `Danger zone` |
| Account sections | `profile`, `security`, `api`, `ssh`, `connections`, `notifications`, `appearance`, `activity` |

If the anchor is missing (a game that hides that page, say), your item goes at the end. With no `before` or `after`, it goes at the end too. Player actions without either go just before `ban`.

Every `add` returns a function that removes what it added:

```ts
const off = imperium.palette.add({ id: 'hello', label: 'Say hello', run: () => imperium.toast('Hello') })
off()
```

Ids are yours alone. The panel keeps each plugin's ids apart, so `notes` in your plugin never clashes with `notes` in another. Use lowercase letters, numbers and dashes.

## Sidebar

```ts
imperium.sidebar.add({ id: 'notes', label: 'Notes', icon: 'note', area: 'server', after: 'Players', page: 'notes' })
```

| Field | |
|---|---|
| `id` | Your id for the item |
| `label` | Up to 40 characters |
| `icon` | An icon name, see below |
| `area` | `server`, `admin` or `account` |
| `group` | A sidebar group id. Without it the item joins the group of its anchor |
| `before`, `after` | Where to put it |
| `page` | One of your page ids. The item opens that page |
| `href` | An `https://` link to open instead. Use either `page` or `href` |

**Icons** use the panel's icon set, so they follow the icon style the user picked in Customize. Use names like `players`, `console`, `files`, `backups`, `settings`, `activity`, `shield`, `key`, `bell`, `star`, `edit`, `trash`, `network`, `docs`. A few friendly aliases work too: `note`, `notes`, `pencil`, `user`, `person`, `chart`, `gear`, `cog`, `bolt`, `globe`, `book`, `heart`. Anything else shows a plug icon.

## Pages

```ts
imperium.pages.add({
  id: 'notes',
  area: 'server',
  title: 'Player notes',
  icon: 'note',
  render: (root, ctx) => {
    root.append(Object.assign(document.createElement('h1'), { textContent: `Notes for ${ctx.server?.name}` }))
  },
})
```

A page fills the content area. For `server` pages the server header stays on top. `render` gets:

- `root`, an empty element to draw into
- `ctx`, a `RenderContext`

```ts
type RenderContext = {
  plugin: string
  area: 'server' | 'admin' | 'account'
  server: { id: string; name: string; game: string } | null
  target: string
  params: Record<string, string>
}
```

`params` are the ones passed to [`imperium.nav.go`](#navigation). They are kept while the panel is open, not across a full reload, so treat them as a hint and fall back to something sensible.

`render` may be async, and may return a cleanup function. In a sandbox the frame is thrown away when the user leaves, so cleanup matters most for trusted plugins.

`admin` pages show under Admin and need a full admin. `account` pages show as a section in Account once a sidebar item with `area: 'account'` and `page` points at them.

## Widgets

```ts
imperium.widgets.add({
  id: 'recent',
  slot: 'server.overview',
  title: 'Recent notes',
  size: 'full',
  after: 'performance',
  render: async (root, ctx) => {
    root.textContent = `Open on ${ctx.server?.name}`
  },
})
```

| Field | |
|---|---|
| `slot` | One of the [slots](#areas-and-slots) |
| `title` | Shown as the card's heading. Leave it out to draw your own |
| `size` | `full` or `half`. Two half cards sit side by side on wide screens |
| `before`, `after` | Order among the slot's cards |
| `render` | Same as pages |

The panel draws the card around your widget, so do not add your own border or background at the top level.

A widget with nothing to show can hide its card:

```ts
if (!notes.length) imperium.frame.hide()
else imperium.frame.show()
```

A sandboxed widget whose content is 0 pixels tall, or a trusted widget whose root element is, is hidden the same way. The card comes back once it has height again or you call `show()`. `frame.hide()` does nothing in pages and settings, and in trusted code use the 0 height instead.

## Actions

```ts
imperium.actions.add({
  id: 'note-player',
  where: 'player.menu',
  label: 'Add note',
  icon: 'note',
  after: 'uuid',
  run: (ctx) => imperium.nav.go('notes', ctx.player ? { player: ctx.player.name } : undefined),
})
```

`run` gets an `ActionContext`:

```ts
type ActionContext = {
  plugin: string
  server: { id: string; name: string; game: string } | null
  player: { name: string; id: string | null; online: boolean } | null
}
```

Set `danger: true` to show the item in red. In a sandbox `run` has 10 seconds. If it throws, the user sees a toast with your message.

## Palette

```ts
imperium.palette.add({ id: 'open-notes', label: 'Open player notes', hint: 'Notes', icon: 'note', run: () => imperium.nav.go('notes') })
```

Shows in the command palette (Ctrl K or Cmd K) under your plugin's name. Needs at least one `ui.*` permission.

## Settings

Admins set your manifest `settings` in Admin, Plugins. Read the values that are not secret with:

```ts
const values = await imperium.settings.values()
```

Secret settings never reach the browser. Use them from your [backend](server.md).

You can also add a section to a settings page:

```ts
imperium.settings.section({
  id: 'notes',
  area: 'server',
  title: 'Notes',
  icon: 'note',
  before: 'Danger zone',
  render: (root) => {
    root.textContent = 'Your settings here'
  },
})
```

| `area` | Where the section shows |
|---|---|
| `server` | The server's Settings page |
| `admin` | Admin, Settings |
| `account` | Account |

For a choice that belongs to one person, save it with [storage](#storage), which is per user.

## Navigation

```ts
await imperium.nav.go('notes', { player: 'Notch' })
await imperium.nav.go('Console')
const where = await imperium.nav.current()
```

`go` opens one of your own pages by id (in whichever area you registered it), or a built-in server page by name. Anything else rejects with `not_found`.

`current()` returns `{ area, page, server }`, where `area` can also be `home`.

## Capabilities

```ts
const caps = await imperium.capabilities()
if (caps.methods.includes('files.pull')) { }
```

`capabilities()` needs no permission. It returns `{ protocol, permissions, trusted, games, match, methods }`, where `methods` lists every SDK method this plugin's permissions allow. Area permissions still apply to `sidebar.add`, `pages.add` and the other `ui` calls. Check it instead of trying a call and reading the error code.

## Servers

Needs `servers.read`. Power needs `servers.power`.

```ts
const open = await imperium.server.current()
const all = await imperium.server.list()
const one = await imperium.server.get('srv1')
await imperium.server.power('restart')
await imperium.server.power('start', 'srv2')
```

`current()` is `null` outside a server.

```ts
type ServerInfo = {
  id: string
  name: string
  game: string
  software: string
  version: string
  power: 'running' | 'starting' | 'stopping' | 'offline'
  status: string
  players: number
  slots: number
  address: string
  node: string
}
```

`power` is the live state from the node, or `offline` when the node cannot be reached. `players` is always `0` here: call `players.list` for who is online.

Every method that takes a trailing `server` argument uses the open server when you leave it out.

### Scope, startup and per-server settings

```ts
const { game, inScope } = await imperium.server.scope()
const startup = await imperium.server.startup()
const vars = await imperium.server.variables.get()
await imperium.server.variables.set({ WORLD_SIZE: '4000' })
await imperium.server.reinstall()
const mine = await imperium.server.settings.get()
await imperium.server.settings.set({ wipeDay: 'friday' })
```

| Method | Permission |
|---|---|
| `scope(server?)` | none |
| `startup(server?)`, `variables.get(server?)`, `variables.set(values, server?)` | `servers.startup` |
| `images(server?)`, `setImage(image, server?)`, `setSoftware({ software, version }, server?)` | `servers.startup` |
| `backups.create(opts?, server?)`, `backups.list(server?)`, `backups.get(id, server?)`, `backups.wait(id, timeoutMs?, server?)` | `servers.backups` |
| `databases(server?)` | `databases.read`, and `databases.passwords` for passwords |
| `reinstall(server?)` | `servers.reinstall` |
| `settings.get(server?)` | none, the user must be able to see the server |
| `settings.set(values, server?)` | none, the user must own the server or be an admin |

`scope` tells you the server's game and whether your plugin applies to it. Server pages, widgets, sidebar items and actions of a plugin with `games` or `match` are hidden on servers outside its scope, so you rarely need it. `variables.set` only changes variables the user may edit; locked ones are refused even with `servers.startup.admin`. `settings` only covers settings with `scope: "server"`. Secrets come back as `{ set: true }` or `{ set: false }`, and you set one by passing the new text, or `null` to clear it.

```ts
const b = await imperium.server.backups.create({ name: 'Before the wipe' })
const { backup, finished } = await imperium.server.backups.wait(b.id)
const { images, image } = await imperium.server.images()
await imperium.server.setImage('Java 21')
await imperium.server.setSoftware({ software: 'paper', version: '1.21.4' })
const databases = await imperium.server.databases()
```

These work like the backend calls of the same name, see [Backups](./server.md#backups), [Images and software](./server.md#images-and-software) and [Databases](./server.md#databases). The person using the page needs the matching right on the server.

## Console

```ts
const off = imperium.console.onLine((line) => {
  if (line.level === 'ERROR') imperium.toast({ text: 'Something broke', body: line.text, tone: 'bad' })
})
await imperium.console.send('say Restarting in 5 minutes')
const last = await imperium.console.logs(100)
```

| Method | Permission |
|---|---|
| `onLine(fn)` | `console.read` |
| `logs(lines?, server?)` | `console.read` |
| `send(command, server?)` | `console.write` |

`onLine` follows the server that is open. The panel already holds a live connection to it and passes lines on, so your plugin does not open a second one. Lines look like `{ t, text, level }` with `level` one of `INFO`, `WARN`, `ERROR`, `CMD`. To read another server, use `logs`.

## Files

```ts
const entries = await imperium.files.list('plugins')
const text = await imperium.files.read('server.properties')
await imperium.files.write('motd.txt', 'Welcome back')
```

`list` and `read` need `files.read`. `write` needs `files.write`. Entries have `name`, `path`, `directory`, `size`, `modified` and `mode`.

```ts
const info = await imperium.files.stat('oxide/plugins/Kits.cs')
const hits = await imperium.files.search('Kits', { dir: 'oxide' })
await imperium.files.mkdir('oxide/data')
await imperium.files.rename('a.cfg', 'cfg/a.cfg')
const copy = await imperium.files.copy('cfg/a.cfg')
await imperium.files.delete(['logs/old.log'])
const archive = await imperium.files.compress(['oxide'], { format: 'zip' })
await imperium.files.decompress('oxide/pack.zip')
await imperium.files.writeBytes('maps/custom.map', bytes)
const got = await imperium.files.pull({ url: 'https://umod.org/plugins/Kits.cs', dir: 'oxide/plugins', sha256: '...' })
```

`list` returns entries shaped `{ name, path, directory, size, modified, mode }`, with `modified` an ISO time or `null` and `mode` octal text like `644`. `stat` returns one entry in the same shape. `stat` and `search` need `files.read`, the rest `files.write`. `stat` returns `null` for a missing path. `delete` moves files to the trash unless you pass `{ trash: false }`. `writeBytes` takes a `Uint8Array` or base64 text. `pull` also needs `network`: the URL must be `https` and its host must be in your manifest's `network` list. Pass a `sha256` or `sha512` hex digest when you can.

- `readBytes(path, { offset, length })` returns `{ data, offset, length, size, end }` with `data` as a `Uint8Array`. One read is at most 4 MB, so read a bigger file in parts until `end` is `true`. It needs `files.read`, and the person needs to be allowed to open files.
- `pull`, `compress` and `decompress` wait for the node for up to an hour, so large files work.
- A `pull` that does not match its digest fails and the file is deleted. `verified` is `true` only when the node checked a digest.
- One message from the browser is at most 1 MB, so `writeBytes` fits about 700 KB there. Write bigger files from your backend, or use `pull`.

## Players

```ts
const players = await imperium.players.list()
const notch = await imperium.players.get('Notch')
await imperium.players.kick('Notch', 'Back in a minute')
await imperium.players.ban('Griefer', { reason: 'Griefing spawn', duration: 1440 })
await imperium.players.action('Notch', 'message', { text: 'Hi from the panel' })
```

`list` and `get` need `players.read`. `kick`, `ban` and `action` need `players.manage`. `action` takes `kick`, `ban`, `unban`, `warn`, `op`, `deop`, `whitelist`, `unwhitelist`, `message`, `teleport`, or another action the game supports. `duration` is in minutes, up to 525600 (a year). Leave it out for a ban without an end. `target` is where a teleport goes: `'10,64,-20'`, `{ x, y, z }`, `'player:<id>'` or `'place:<id>'`. `inputs` holds the typed inputs a [player provider](./server.md#player-providers) asks for.

## Users and nodes

For admin plugins.

```ts
const page = await imperium.users.list({ q: 'mara', limit: 20 })
const nodes = await imperium.nodes.list()
```

Need `users.read` and `nodes.read`. The user only sees what their own role allows.

## Events

```ts
const off = imperium.events.on('server.started', (data) => {
  imperium.toast('The server is up')
})
```

| Event | When | Permission |
|---|---|---|
| `server.started` | The open server finishes starting | `servers.read` |
| `server.stopped` | The open server stops | `servers.read` |
| `player.joined` | Someone joins the open server | `players.read` |
| `player.left` | Someone leaves the open server | `players.read` |
| `nav.changed` | The user moves to another page | none |
| `theme.changed` | Light or dark mode, or the theme, changes | none |

These are what the browser sees while the panel is open. For anything that must not be missed, like a backup finishing at 3am, handle the event in your [backend](server.md), which hears every event whether anyone is looking or not.

## Storage

Needs `storage`. Each plugin gets its own key value store, and in the browser it is **per user**: one person's values never reach another.

```ts
await imperium.storage.set('confirmDelete', false)
const ask = (await imperium.storage.get<boolean>('confirmDelete')) ?? true
const all = await imperium.storage.list('draft:')
await imperium.storage.delete('confirmDelete')
```

`get` returns `null` for a key that was never set. Values are anything JSON can hold. For data the whole team shares, write a route and keep it in your database.

## Your own routes

Needs `routes`. Your backend's routes live under `/api/plugins/<id>/`. Call them by path:

```ts
const notes = await imperium.fetch<Note[]>('/notes', { query: { server: 'srv1' } })
await imperium.fetch('/notes', { method: 'POST', body: { server: 'srv1', player: 'Notch', body: 'Nice build' } })
await imperium.fetch('/notes/12', { method: 'DELETE' })
```

The panel makes the request for you with the user's session, so your route knows who is asking. `body` is sent as JSON. `method` is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`.

`fetch` throws when the status is not 2xx. The error message is taken from `{ "error": { "message": "..." } }` in the response if you send that shape, and the error has `status` and `body` on it. If you want to handle statuses yourself, use `request`, which never throws on a status:

```ts
const res = await imperium.request('/notes/12')
if (res.status === 404) imperium.toast('That note is gone')
```

`res` is `{ status, ok, type, body }`. JSON responses arrive parsed, text arrives as a string.

Paths cannot leave your plugin's prefix. `..`, full URLs, `rpc` and `asset/` are refused with `bad_path`, and methods other than `GET`, `POST`, `PUT`, `PATCH` and `DELETE` with `bad_method`. A reply over 1 MB is refused with `too_big`.

## Toasts and dialogs

```ts
imperium.toast('Saved')
imperium.toast({ text: 'Could not save', body: 'The server did not answer.', tone: 'bad' })

const sure = await imperium.dialog.confirm({
  title: 'Delete the note on Notch?',
  body: 'Nobody can get it back.',
  confirm: 'Delete',
  danger: true,
})
```

```ts
const name = await imperium.dialog.prompt({
  title: 'Rename the kit',
  label: 'Name',
  value: kit.name,
  required: true,
  maxLength: 32,
  pattern: '[A-Za-z0-9 _-]+',
  patternHint: 'Letters, digits, spaces, _ and -.',
})
if (name !== null) await save(name)
```

`prompt` resolves to the text, or `null` when the user cancels. The panel checks `required`, `minLength`, `maxLength` (up to 2000) and `pattern` (up to 200 characters, matched against the whole value) before the user can confirm, and shows `patternHint` under the field. `secret: true` masks the input, for things like a password or token. `multiline: true` gives a larger box. One dialog per plugin can be open at a time.

`tone` is `good`, `bad` or `info`. Toasts and dialogs are drawn by the panel, so they look native and sit above everything, even from inside a small widget frame. A dialog always names your plugin so the user knows who is asking.

## Links

```ts
button.addEventListener('click', () => imperium.openLink('https://github.com/acme/mod'))
```

`openLink` asks the panel to open an `http` or `https` address in a new tab, because sandboxed frames cannot open tabs themselves. It needs no permission and only works right after a click. An `https` address on a host in your manifest (`network`, `images` or `homepage`) opens at once when the click was inside your frame. For anything else, and for calls from the background such as an action or a palette entry, the panel shows the full address first and the person opens it from there. It resolves to `true` when the link was opened and `false` when the person cancelled. Links outside a click fail with `no_click`.

## Pictures from other sites

```ts
const src = await imperium.images.url('https://avatars.steamstatic.com/abc_full.jpg')
const list = await imperium.images.urls(players.map((p) => p.avatar))
```

Sandboxed frames cannot load pictures from the internet. List the hosts in the manifest's `images` field, then ask for proxied addresses. `urls` takes up to 100 at a time and returns `null` for any it cannot proxy. The addresses work for about an hour.

## Game query and RCON

```ts
const q = await imperium.game.query()
const r = await imperium.game.rcon('status')
```

`query(opts?, server?)` needs `servers.read`; `opts` can name a `protocol` and one of the server's `port`s. `rcon(command, server?)` needs `game.rcon` and an `rcon` profile, and the user needs `console.send` on the server. Both default to the open server. See the server docs for the limits.

## Theme tokens

```ts
const t = imperium.theme.tokens()
const off = imperium.theme.onChange((t) => chart.recolor(t.colors.accent))
```

```ts
type Tokens = {
  mode: 'light' | 'dark'
  colors: Record<'accent' | 'accent-deep' | 'accent-tint' | 'bg' | 'surface' | 'inset' | 'well' | 'line' | 'edge' | 'ink' | 'ink-2' | 'ink-3' | 'good' | 'warn' | 'bad', string>
  radius: { control: number; card: number; inner: number; small: number }
  font: { sans: string; mono: string }
}
```

In a sandbox the same values are on the frame's root as CSS variables, and they update live:

| Variable | |
|---|---|
| `--imp-accent`, `--imp-accent-deep`, `--imp-accent-tint` | Accent |
| `--imp-bg`, `--imp-surface`, `--imp-inset`, `--imp-well` | Backgrounds, from page to deepest well |
| `--imp-line`, `--imp-edge` | Borders |
| `--imp-ink`, `--imp-ink-2`, `--imp-ink-3` | Text, from strongest to faintest |
| `--imp-good`, `--imp-warn`, `--imp-bad` | Status colors |
| `--imp-r-ctl`, `--imp-r-card`, `--imp-r-inner`, `--imp-r-sm` | Radii |
| `--imp-font`, `--imp-mono` | Fonts |

The root also has `data-mode="light"` or `data-mode="dark"`. See [ui.md](ui.md) for ready made styles that use all of these.

## imperium.vue

Only for trusted plugins. In a sandbox `imperium.vue` is `undefined`.

```ts
import { imperium } from '@imperiumpanel/sdk'

const vue = imperium.vue
if (vue) {
  const { defineComponent, h, ref } = vue.lib as typeof import('vue')
  const Counter = defineComponent({
    props: { ctx: Object },
    setup(props) {
      const n = ref(0)
      return () => h('button', { class: 'btn', onClick: () => n.value++ }, `Clicked ${n.value} times`)
    },
  })
  vue.widget({ id: 'counter', slot: 'server.overview', title: 'Counter', size: 'half', component: Counter })
}
```

| Method | Like |
|---|---|
| `vue.widget({ id, slot, title?, size?, before?, after?, component })` | `widgets.add` |
| `vue.page({ id, area, title, icon?, component })` | `pages.add` |
| `vue.settings({ id, area, title, icon?, before?, after?, component })` | `settings.section` |

Your component gets the `RenderContext` as its `ctx` prop. Use `vue.lib`, the panel's own copy of Vue, instead of bundling another one. Two copies of Vue do not share reactivity.

A trusted plugin's module may also export a default function. The panel calls it with the `imperium` object once the module has loaded.

## Frame sizing

In a sandbox the panel watches your frame's content and sets the frame's height to match, up to 20,000 pixels. A widget at 0 pixels hides its card, see Widgets. You do not need to do anything. Keep the top level element in normal flow (not `position: fixed` or `absolute`) so its height can be measured. A widget that was hidden comes back with `imperium.frame.show()`, whatever its height was. A hidden frame is not drawn, so content you add while it is hidden does not bring it back by itself. Width always follows the space the panel gives you, down to 390 pixels on phones.

## Errors and failure states

Calls reject with an error that has a `code` and a plain message. In a sandbox it is a `CallError`. In a trusted plugin it is the panel's own error with the same `code`, so check the code rather than the class:

```ts
import { imperium, type CallError } from '@imperiumpanel/sdk'

try {
  await imperium.console.send('stop')
} catch (e) {
  if ((e as CallError).code === 'permission') imperium.toast('This plugin cannot use the console')
}
```

| Code | Means |
|---|---|
| `permission` | The plugin lacks the permission. The message names it |
| `plugin_permission` | Same, from the API |
| `invalid` | A field is missing or wrong. The message says which |
| `not_found` | The page, server or player does not exist |
| `timeout` | No answer in 15 seconds |
| `no_click` | `openLink` was called without a click |
| `busy` | Too many calls waiting at once, or a dialog from this plugin is already open |
| `rate_limited` | Over 600 API calls a minute for one user |
| `stopped` | The plugin was turned off while the call was waiting |

The panel keeps a plugin's problems inside the plugin:

- If your file throws while loading, or does not finish starting in 8 seconds, the plugin is marked failed. Admins see **Failed** and the reason in Admin, Plugins. Nothing else in the panel changes.
- If a page or widget throws in `render`, that spot shows "*Name* failed to load", your message, and a **Try again** button. Pages show it full width, widgets show a compact line.
- A link to a page of a plugin that is turned off or removed shows "This page is not here" instead of a blank screen.

Messages you throw are shown to users, so write them for people.

## Limits

| | |
|---|---|
| Calls per minute | 600 per user, counting calls that reach the API (toasts and navigation do not count) |
| Calls waiting at once | 256 |
| Size of one message | 1 MB |
| Time for a call | 15 seconds, or an hour for `files.pull`, `files.compress` and `files.decompress` |
| Time for a dialog | 10 minutes |
| Time for an action's `run` | 10 seconds in a sandbox |
| Time to start | 8 seconds |
| Frame height | 20,000 px |
