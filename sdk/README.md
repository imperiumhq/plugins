# @imperiumpanel/sdk

Build plugins and themes for [Imperium](https://imperiumpanel.com), the free, open-source game server panel.

Start a new plugin with everything set up:

```sh
bun create imperium-plugin my-plugin
```

Or add the SDK to a project you already have:

```sh
bun add -d @imperiumpanel/sdk @imperiumpanel/plugin-cli
```

```ts
import { imperium } from '@imperiumpanel/sdk'

imperium.sidebar.add({ id: 'notes', label: 'Notes', icon: 'note', area: 'server', page: 'notes' })
```

| Import | What it is |
|---|---|
| `@imperiumpanel/sdk` | The browser API: pages, sidebar items, cards, actions and settings |
| `@imperiumpanel/sdk/ui` | Small interface helpers that match the panel |
| `@imperiumpanel/sdk/server` | The server API: routes, jobs, storage and access to servers |
| `@imperiumpanel/sdk/manifest` | Types and checks for `imperium.json` |
| `@imperiumpanel/sdk/signature` | Signing and checking packages |

The package ships TypeScript source, so build your plugin with a bundler that reads TypeScript, like Bun or esbuild. The starter does this for you.

Guides: [github.com/imperiumhq/plugins](https://github.com/imperiumhq/plugins/tree/main/docs). Questions: [Discord](https://discord.gg/gamepanel).
