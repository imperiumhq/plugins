# Example: Player notes

[`examples/player-notes`](../examples/player-notes) is a complete plugin that touches most of the API. Staff write notes about players, and the notes show up where people already look: in the sidebar, on the server overview, in the player menu, in the command palette and in server settings. Its backend keeps the notes in its own table, posts new ones to Discord, and clears old ones every night.

This page walks through it top to bottom. For the themes example, see [themes.md](themes.md#worked-example-midnight).

```
player-notes/
  imperium.json
  icon.svg
  package.json
  tsconfig.json
  src/client.ts
  src/server.ts
```

## The manifest

```json
"permissions": ["servers.read", "players.read", "storage", "routes", "jobs", "network", "ui.server"],
"network": ["discord.com"],
"client": "dist/client.js",
"server": "dist/server.js"
```

Each permission is there for a reason, and the admin sees each one on install:

| Permission | Why |
|---|---|
| `ui.server` | Adds a sidebar item, a page, an overview card, a player action and a settings section inside servers |
| `servers.read` | The backend checks the user can see a server before reading or writing its notes |
| `players.read` | Notes are about players |
| `storage` | Remembers each person's "Ask before deleting" choice, and gives the backend its database schema |
| `routes` | The `/notes` routes the page calls |
| `jobs` | The nightly cleanup |
| `network` | Posting to a Discord webhook. Only `discord.com` is allowed |

Three settings show up in Admin, Plugins, Settings:

```json
"settings": [
  { "key": "color", "type": "color", "label": "Note colour", "description": "The dot next to each note.", "default": "#2563ff" },
  { "key": "keep", "type": "number", "label": "Keep notes for", "description": "Days. Older notes are cleared every night.", "default": 365, "min": 1, "max": 3650 },
  { "key": "webhook", "type": "secret", "label": "Discord webhook", "description": "Optional. New notes are posted to this Discord channel." }
]
```

`webhook` is a secret, so it never reaches the browser. The client reads `color`, the backend reads `keep` and `webhook`.

## Registering everything

The bottom of `src/client.ts` is the whole footprint of the plugin in the panel. It runs the same way every time the file loads, which matters because a sandboxed plugin's file runs once in the background and once in each frame it draws.

```ts
imperium.sidebar.add({ id: 'notes', label: 'Notes', icon: 'note', area: 'server', after: 'Players', page: 'notes' })
imperium.pages.add({ id: 'notes', area: 'server', title: 'Player notes', icon: 'note', render: renderPage })
imperium.widgets.add({ id: 'recent', slot: 'server.overview', title: 'Recent notes', size: 'full', after: 'performance', render: renderWidget })
imperium.actions.add({ id: 'note-player', where: 'player.menu', label: 'Add note', icon: 'note', after: 'uuid', run: (ctx) => imperium.nav.go('notes', ctx.player ? { player: ctx.player.name } : undefined) })
imperium.palette.add({ id: 'open-notes', label: 'Open player notes', icon: 'note', run: () => imperium.nav.go('notes') })
imperium.settings.section({ id: 'notes', area: 'server', title: 'Notes', icon: 'note', before: 'Danger zone', render: renderSettings })
```

- **Sidebar.** "Notes" goes right after the built-in Players item, so it lands in the same group.
- **Page.** The sidebar item's `page: 'notes'` matches the page's `id`.
- **Widget.** A full width "Recent notes" card on the Overview, after the built-in performance card.
- **Action.** "Add note" in each player's menu, after "Copy UUID". It opens the notes page with the player's name filled in.
- **Palette.** Ctrl K, "Open player notes".
- **Settings.** A "Notes" section on the server's Settings page, just above Danger zone.

## Talking to the backend

One helper wraps the route:

```ts
const load = (server: string, player?: string) => imperium.fetch<Note[]>('/notes', { query: player ? { server, player } : { server } })
```

`imperium.fetch('/notes')` becomes a request to `/api/plugins/acme.player-notes/notes` with the user's session. The plugin never sees a token or a cookie.

The admin's colour setting is read once per render, with a safe fallback if it is missing or not a hex color:

```ts
async function colour() {
  const v = (await imperium.settings.values().catch(() => ({}))) as { color?: string }
  return typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : 'var(--imp-accent)'
}
```

## The page

`renderPage` gets the page's root element and the context. Notes belong to a server, so it checks there is one first:

```ts
const server = ctx.server
if (!server) {
  root.append(h('imp-empty', { heading: 'Open a server first', body: 'Notes belong to a server.' }))
  return
}
```

The form uses `ctx.params.player`, which the player menu action passed through `nav.go`:

```ts
const player = h('input', { class: 'imp-field', placeholder: 'Player name', value: ctx.params.player ?? '', maxlength: 64, autocomplete: 'off' })
```

Saving posts to the route, shows a toast, and redraws the list. Errors from the route come back with the message the backend wrote:

```ts
try {
  await imperium.fetch('/notes', { method: 'POST', body: { server: server.id, player: player.value, body: body.value } })
  body.value = ''
  imperium.toast({ text: 'Note saved', tone: 'good' })
  await refresh()
} catch (err) {
  imperium.toast({ text: 'Could not save the note', body: err instanceof Error ? err.message : undefined, tone: 'bad' })
} finally {
  save.disabled = false
}
```

Deleting asks first, unless this person turned that off. The choice lives in `imperium.storage`, which is per user:

```ts
const ask = (await imperium.storage.get<boolean>('confirmDelete')) ?? true
if (ask && !(await imperium.dialog.confirm({ title: `Delete the note on ${n.player}?`, body: 'Nobody can get it back.', confirm: 'Delete', danger: true }))) return
```

Everything on the page is built with `h` and the [UI kit](ui.md) classes (`imp-sheet`, `imp-list`, `imp-row`, `imp-field`, `imp-btn-primary`), so it picks up the panel's look and the admin's theme, in light and dark, without a stylesheet of its own.

## The widget

The overview card shows the three newest notes and a button to the page. If loading fails it shows an empty list rather than an error, because an overview card should never be the loudest thing on the page:

```ts
const notes = await load(ctx.server.id).catch(() => [] as Note[])
```

The panel draws the card and its "Recent notes" title. The widget only draws what goes inside.

## The settings section

A single toggle, saved per user:

```ts
const toggle = h('imp-toggle', { checked: ask, label: 'Ask before deleting a note' })
toggle.addEventListener('change', async () => {
  const on = toggle.checked
  await imperium.storage.set('confirmDelete', on)
  imperium.toast({ text: on ? 'You will be asked first' : 'Notes delete straight away' })
})
```

Its description says "This only changes it for you." because storage is per user. Say so whenever a setting is personal, so nobody thinks they changed it for the team.

## The backend

`src/server.ts` is covered in depth in [server.md](server.md). The short version:

- **`migrations`** create a `notes` table in the plugin's own schema. Nothing else in the database is reachable.
- **`GET /notes`** returns a server's notes, optionally for one player.
- **`POST /notes`** checks the user can see the server with `c.panel.servers.get(server)` before writing, so nobody can add notes to a server they cannot open. It stores the author from `c.user`, and posts to the Discord webhook if one is set. `c.fetch` only reaches `discord.com`, the one domain in `network`.
- **`DELETE /notes/:id`** looks the note up and checks access to its server the same way.
- **The `cleanup` job** runs once a day and deletes notes older than the `keep` setting.

Errors use the `{ "error": { "code", "message" } }` shape, which is what `imperium.fetch` turns into a readable message on the client.

## Build and install it

From the repo root:

```sh
cd examples/player-notes
bun run build
bun ../../cli/imperium-plugin.ts validate .
bun ../../cli/imperium-plugin.ts pack .
```

In your own project, `create-imperium-plugin` installs the CLI for you, so it is just `bun run pack`.

Install `acme.player-notes-1.2.0.imp` in Admin, Plugins and turn it on. Open a server: "Notes" is under Players, "Recent notes" is on the Overview, and each player's menu has "Add note".

## Ideas for changing it

- Add a `server.header` widget that uses `imperium.players.list()` to warn when someone with notes is online.
- Listen for `player.joined` with `imperium.events.on` and toast the newest note about that player.
- Add an `admin` page, with `ui.admin`, that lists notes across every server the admin can see.
