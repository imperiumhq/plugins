# Imperium plugins

The SDK, command line tool, starter and examples for building plugins and themes for [Imperium](https://imperiumpanel.com), the open-source game server panel.

```ts
import { imperium } from '@imperiumpanel/sdk'

imperium.sidebar.add({ id: 'notes', label: 'Notes', icon: 'note', area: 'server', after: 'Players', page: 'notes' })
```

Plugins add pages, sidebar items, overview cards, player actions, palette commands, settings and their own backend. Themes change colors, fonts, the logo and Customize defaults without running any code. Both ship as one `.imp` file that an admin installs from the panel. Plugins run sandboxed by default and only get the permissions an admin approves.

## In this repo

| Folder | What it is |
|---|---|
| [sdk](sdk) | `@imperiumpanel/sdk`: the browser API, the UI kit, the server API, the manifest types and signatures |
| [cli](cli) | `imperium-plugin`: validate, pack, sign and verify packages |
| [create](create) | A starter that scaffolds a new plugin or theme |
| [examples](examples) | Player notes (a plugin with a backend) and Midnight (a theme) |
| [docs](docs) | The guides, starting at [docs/README.md](docs/README.md) |

## Verified plugins

Plugins reviewed by the Imperium maintainers are signed and listed in [imperiumhq/registry](https://github.com/imperiumhq/registry). Panels show them as "Verified by Imperium". See [docs/signing.md](docs/signing.md).

## Community

Imperium is in public beta. Questions and ideas are welcome on [Discord](https://discord.gg/gamepanel).

The SDK and tools are MIT licensed so you can use them in any plugin, open or closed. The panel itself is AGPL-3.0.
