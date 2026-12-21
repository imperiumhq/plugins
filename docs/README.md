# Imperium plugins and themes

Imperium lets you add to the panel without forking it or pasting code into its files. There are two kinds of package:

- **Plugins** add things: sidebar items, pages, cards on the server overview, entries in the player menu, commands in the palette, settings sections, and their own backend with routes, a database schema, scheduled jobs and event handlers.
- **Themes** change how the panel looks: colors for light and dark, Customize defaults, fonts, a logo and a stylesheet. A theme never runs code.

Both ship as a single `.imp` file that an admin installs from Admin, Plugins or Admin, Themes.

```ts
import { imperium } from '@imperiumpanel/sdk'

imperium.sidebar.add({ id: 'notes', label: 'Notes', icon: 'note', area: 'server', after: 'Players', page: 'notes' })
```

## Guides

| Page | What it covers |
|---|---|
| [client.md](client.md) | The `imperium` API in the browser: sidebar, pages, widgets, actions, palette, settings, server, console, players, storage, fetch and more |
| [ui.md](ui.md) | `@imperiumpanel/sdk/ui`, the small kit that makes sandboxed pages look like the panel |
| [themes.md](themes.md) | Every theme field, with the Midnight example |
| [examples.md](examples.md) | A walk through the Player notes example |
| [server.md](server.md) | The backend: routes, database, jobs, events |
| [manifest.md](manifest.md) | Every field in `imperium.json` and every permission |
| [packaging.md](packaging.md) | Validating, packing and signing a `.imp` |
| [signing.md](signing.md) | Verified plugins and how review works |
| [security.md](security.md) | What a plugin can and cannot do |

## Make a plugin in five minutes

You need [Bun](https://bun.sh) 1.1 or newer and a panel where you are an admin.

**1. Scaffold it.**

```sh
bunx create-imperium-plugin hello-panel
```

It asks for a name, an author and an id. The id is yours for good, so use something like `yourname.hello-panel`. Pass `--theme` to make a theme instead.

You get this:

```
hello-panel/
  imperium.json
  icon.svg
  package.json
  tsconfig.json
  src/client.ts
  src/server.ts
  README.md
```

`src/client.ts` adds a sidebar item and a page on every server. `src/server.ts` adds two routes the page calls. `imperium.json` asks for `ui.server`, `servers.read`, `storage` and `routes`, and declares one setting.

**2. Build it.**

```sh
cd hello-panel
bun install
bun run build
bun run validate
```

`validate` checks the manifest and the files it points at, and tells you exactly which field is wrong if something is.

**3. Pack it.**

```sh
bun run pack
```

This builds again and writes `yourname.hello-panel-0.1.0.imp`.

**4. Install it.**

Open your panel, go to **Admin, Plugins** and press **Install plugin**. Pick the `.imp` file. The panel uploads it, then shows you what it asks for:

- whether it is verified by Imperium
- every permission, in plain words
- every outside domain it may contact

New plugins install turned off. Press **Turn on** to approve exactly those permissions.

**5. Use it.**

Open any server. Your item is in the sidebar. Open it, press **Say hello**, and the page calls your route, which stores a visit in the plugin's own key value store.

**6. Change it.**

Edit `src/client.ts`, bump `version` in `imperium.json`, run `bun run pack` again and use **Update** in the plugin's menu. If the new version asks for a new permission, the panel turns the plugin off until an admin approves it again.

## How the install works

1. An admin picks a file, pastes a link, or types a plugin id and version from the Imperium registry.
2. The panel checks the package, its manifest and its signature before anything runs. A package with a broken signature is refused right there.
3. The admin sees the review: verification, permissions and network domains. New plugins are off until someone turns them on.
4. Turning it on grants exactly the permissions in the manifest. The API checks them on every call, not the browser.
5. Every user's browser loads the plugin's client code in a sandbox (or, for a trusted plugin, in the panel itself). Its backend starts in its own Bun process.

## A word on safety

Plugins can be powerful, so Imperium keeps three things true:

- **Plugins run as the person using them.** A plugin never sees more than the signed-in user can, and only what its permissions allow.
- **Sandboxed by default.** A plugin's browser code runs in a locked-down frame. It cannot read cookies, the panel's page, or other plugins. An admin can mark a plugin **trusted** to load it into the panel itself, after a clear warning. Only do that for code you would run on your own machine.
- **Verified plugins.** Next to every plugin the panel shows one of:
  - **Verified by Imperium**, with who signed it and when. Imperium maintainers read the source of that exact version and the registry signed the exact package.
  - **Unverified, not reviewed by Imperium.** Nobody from Imperium has looked at it. It may be fine. Install it only if you trust where it came from.
  - **Signature invalid.** The package changed after it was signed. The panel refuses it.

  If Imperium later finds a problem with a verified version, it goes on a signed revocation list. Panels check that list every day, turn the plugin off and show the reason. Admins can also turn on **Only allow verified plugins** in Admin, Plugins, which turns off any unverified plugin that is running and refuses new ones.

  To get your plugin verified, see [signing.md](signing.md).
