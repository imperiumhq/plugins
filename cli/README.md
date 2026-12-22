# @imperiumpanel/plugin-cli

Validate, pack, sign and verify plugins and themes for [Imperium](https://imperiumpanel.com), the free, open-source game server panel. Needs [Bun](https://bun.sh) 1.1 or newer.

```sh
bun add -d @imperiumpanel/plugin-cli
bunx imperium-plugin validate .
bunx imperium-plugin pack .
```

`pack` makes one `.imp` file. Install it in the panel under Admin, Plugins.

Guide: [packaging](https://github.com/imperiumhq/plugins/blob/main/docs/packaging.md) and [signing](https://github.com/imperiumhq/plugins/blob/main/docs/signing.md).
