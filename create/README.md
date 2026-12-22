# create-imperium-plugin

Start a plugin or theme for [Imperium](https://imperiumpanel.com), the free, open-source game server panel.

```sh
bun create imperium-plugin my-plugin
cd my-plugin
bun install
bun run pack
```

Add `--theme` for a theme. `--id`, `--name` and `--author` skip the questions.

Install the `.imp` file in the panel under Admin, Plugins. Guides: [github.com/imperiumhq/plugins](https://github.com/imperiumhq/plugins/tree/main/docs).
