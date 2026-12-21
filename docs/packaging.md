# Packaging and signing

A plugin or theme ships as one `.imp` file. The `imperium-plugin` CLI checks it, builds it and signs it.

## The .imp file

An `.imp` is a zip with `imperium.json` at its root and your files next to it:

```
acme.player-notes-1.2.0.imp
  imperium.json
  icon.svg
  client.js
  server.js
```

The panel is strict about what it accepts:

| Limit | Value |
|---|---|
| Package size | 20 MB |
| Files | 1000 |
| One file, unpacked | 16 MB |
| Everything, unpacked | 64 MB |
| Compression | stored or deflate only |

It also refuses packages with paths that leave the package (`..`, absolute paths, `\`, `C:`), symlinks or other special files, encrypted entries, Zip64 or split archives, the same name twice (ignoring case), a file inside another file, files that unpack to a different size than they claim, and files that compress more than 100 to 1 once they are over 1 MB. Nothing is written to disk until the whole package has passed.

## Validate

```sh
imperium-plugin validate .
imperium-plugin validate acme.player-notes-1.2.0.imp
```

Checks `imperium.json` against [the manifest rules](manifest.md), that every path in it exists, and, for an `.imp`, every zip rule above. It prints each problem with the field it belongs to.

```
error: imperium.json has problems:
  permissions.2: files.rw is not a permission. Use one of ui.server, ui.admin, ...
  network: The network permission needs at least one domain in network.
```

## Pack

```sh
imperium-plugin pack .
imperium-plugin pack . -o dist/notes.imp
imperium-plugin pack . --reproducible
```

`pack` validates the folder, then zips it. It refuses symlinks, and entries are always sorted by path. `validate` on a folder looks at the same files `pack` would ship.

### What gets packed

By default `pack` ships what a panel needs and skips the rest:

| Skipped by default | |
|---|---|
| Dotfiles and dot folders | `.git`, `.github`, `.env`, `.vscode` and so on |
| Source and tests | `src/`, `test/`, `tests/`, `__tests__/`, `fixtures/`, `coverage/`, `*.test.*`, `*.spec.*` |
| Tooling | `node_modules/`, `package.json`, lockfiles, `tsconfig*.json`, `*.tsbuildinfo`, `vite.config.*`, `*.map` |
| Keys and packages | `*.pem`, `*.key`, `*.imp`, `*.imp.sig`. These are never packed, whatever `.impignore` says |

Everything else is packed, so built bundles, `imperium.json`, images, fonts, `README.md` and `LICENSE` go in. Files the manifest points at (`client`, `server`, `icon`, `css`, `logo`, `fonts`) are always packed, even inside a skipped folder.

To change this, add a `.impignore` file next to `imperium.json`. One pattern per line, `#` for comments:

```
docs/
**/*.md
!README.md
!src/
```

A pattern without `/` matches a name at any depth, one with `/` is matched from the package root, and a trailing `/` matches only folders. `*` matches within a folder name, `**` across folders. Start a line with `!` to pack something an earlier line or the defaults skip. The last matching line wins.

With `--reproducible`, every entry also gets the same timestamp (1980-01-01) and the same mode (`0644`), so the same source always gives the same bytes and the same SHA-256, on any machine. The registry packs this way, so use it whenever you want your hash to match the one the registry builds. Without it, files keep their real modified time and mode.

Without `-o`, the file is written next to the folder as `<id>-<version>.imp`. It prints the SHA-256 of the package:

```
packed acme.player-notes 1.2.0: 4 files, 18342 bytes, reproducible
file    /home/dev/acme.player-notes-1.2.0.imp
sha256  5f1c0e...
unsigned (panels will show it as unverified)
```

Build your client and server bundles before packing. The CLI zips what is in the folder; it does not compile anything.

## Signatures

A signature is a small JSON file that sits next to the package as `<file>.imp.sig`, never inside it:

```json
{
  "keyId": "imp-2026-1",
  "id": "acme.player-notes",
  "version": "1.2.0",
  "sha256": "5f1c0e...",
  "sig": "base64...",
  "signedAt": "2026-12-20T18:00:00.000Z"
}
```

`sig` is an Ed25519 signature over this UTF-8 text, with `\n` newlines and nothing after the hash:

```
imperium-plugin-v1
acme.player-notes
1.2.0
5f1c0e...
```

Panels only trust the Imperium registry's keys, which are built into the panel. So the only signatures that make a plugin "Verified by Imperium" are the ones the registry makes after review. See [signing.md](signing.md) for how review works.

You can still sign with your own key, for example to check your release pipeline or for a panel fork that pins your key:

```sh
imperium-plugin keygen acme
imperium-plugin sign acme.player-notes-1.2.0.imp --key acme.pem --key-id acme-1
imperium-plugin verify acme.player-notes-1.2.0.imp MCowBQYDK2VwAyEA...
```

`pack . --key acme.pem --key-id acme-1` packs and signs in one step. `sign` and `pack` take `--source https://github.com/owner/repo` to name the source repo in the signature; it becomes part of the signed text as a last line `source <url>`.

### First-party packages

Ids starting with `imperium.` are for official packages. The CLI keeps the panel's rule in one place:

- `validate` and `pack` refuse such an id unless you pass `--first-party`.
- `sign`, and `pack` with a key, refuse it unless `--source` is a repo under `https://github.com/imperiumhq/`.
- `verify` reports a signature on such a package as not valid unless its `source` is under `https://github.com/imperiumhq/`.

Panels apply the same rule on install with the Imperium registry's keys, so a first-party id never installs from a sideloaded or self-signed package. A stock panel shows a package signed with an unknown key as invalid and refuses it, so do not ship your own `.imp.sig` to users. Ship the package alone, or the registry's signature.

## Installing, and the "unverified" note

Admins install from Admin, Plugins, or with the API:

```sh
curl -X POST https://panel.example.net/api/admin/plugins \
  -H "Authorization: Bearer $TOKEN" \
  -F file=@acme.player-notes-1.2.0.imp \
  -F signature=@acme.player-notes-1.2.0.imp.sig

curl -X POST https://panel.example.net/api/admin/plugins \
  -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d '{"url":"https://example.net/acme.player-notes-1.2.0.imp"}'

curl -X POST https://panel.example.net/api/admin/plugins \
  -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d '{"registry":"acme.player-notes","version":"1.2.0"}'
```

Links must be https and on a public address. When you install from a link, the panel also fetches `<link>.sig` and uses it if it is there. `registry` installs fetch the package and its signature from the registry's release together.

What the panel does with the signature:

- **Verified**: the signature checks out against one of the registry keys built into the panel. The admin sees "Verified by Imperium", which key signed it and when.
- **Unverified**: there is no signature. It installs with "Unverified, not reviewed by Imperium", unless the admin turned on "Only allow verified plugins".
- **Invalid**: there is a signature but it does not match this package, this id and version, or a key the panel knows. The package was changed after signing, or signed by someone else. Nothing is installed.

Installing does not turn anything on. The admin reviews the permissions and network domains, then enables the plugin.

## Updates

Install a newer `.imp` with the same `id` and the same or a higher `version`. A lower version is refused, and so is the exact package that is already installed. The panel keeps settings, stored data and approvals.

- If the new version asks for no new permissions, it replaces the old one and keeps running.
- If it asks for new permissions, it is turned off until an admin approves them.
- Installing an older version than the one installed is refused. Uninstall first to go back.
- Installing the exact same package twice is refused.
