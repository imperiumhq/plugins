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
```

`pack` validates the folder, then zips it. It skips `node_modules`, `.git`, `.DS_Store`, `Thumbs.db`, other `.imp` and `.imp.sig` files and `.pem` keys, and refuses symlinks. Files are sorted and stamped with a fixed date, so packing the same folder twice gives the same bytes and the same hash.

Without `-o`, the file is written next to the folder as `<id>-<version>.imp`. It prints the SHA-256 of the package:

```
packed acme.player-notes 1.2.0: 4 files, 18342 bytes
file    /home/dev/acme.player-notes-1.2.0.imp
sha256  5f1c0e...
unsigned (panels will show it as unverified)
```

Build your client and server bundles before packing. The CLI zips what is in the folder; it does not compile anything.

## Sign

Make a signing key once and keep the `.pem` file private:

```sh
imperium-plugin keygen acme
```

```
private key acme.pem (keep it secret)
public key  MCowBQYDK2VwAyEA...
```

Then sign while packing:

```sh
imperium-plugin pack . --key acme.pem
```

This writes `acme.player-notes-1.2.0.imp.sig` next to the package. The signature is ed25519 over the raw 32-byte SHA-256 of the `.imp`, stored as base64 text.

Check a signature yourself:

```sh
imperium-plugin verify acme.player-notes-1.2.0.imp MCowBQYDK2VwAyEA...
```

## Installing, and the "unverified" note

Admins install from Admin, Plugins, or with the API:

```sh
curl -X POST https://panel.example.net/api/admin/plugins \
  -H "Authorization: Bearer $TOKEN" \
  -F file=@acme.player-notes-1.2.0.imp \
  -F signature="$(cat acme.player-notes-1.2.0.imp.sig)"

curl -X POST https://panel.example.net/api/admin/plugins \
  -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d '{"url":"https://example.net/acme.player-notes-1.2.0.imp","signature":"..."}'
```

Links must be https and on a public address.

What the panel does with the signature:

- **Verified**: the signature matches one of the public keys the panel trusts (`PLUGIN_SIGNING_KEYS`; Mercatus will add its own key for packages it has reviewed). The admin sees who signed it.
- **Unverified**: there is no signature, or the panel has no keys to check it against. It installs, with an "unverified" note so the admin knows nobody vouched for it.
- **Refused**: there is a signature but it does not match the package or any trusted key. The package was changed after signing, or signed by someone else. Nothing is installed.

Installing does not turn anything on. The admin reviews the permissions and network domains, then enables the plugin.

## Updates

Install a newer `.imp` with the same `id` and a higher `version`. The panel keeps settings, stored data and approvals.

- If the new version asks for no new permissions, it replaces the old one and keeps running.
- If it asks for new permissions, it is turned off until an admin approves them.
- Installing an older version than the one installed is refused. Uninstall first to go back.
- Installing the exact same package twice is refused.
