# Verified plugins

Anyone can make a plugin and anyone can install one. "Verified by Imperium" means one more thing: Imperium maintainers read the source of that exact version, and the registry signed the exact package that came out of that source. This page explains how that works, how to get your plugin verified, and how to check a signature yourself.

## What verified means

When an admin sees **Verified by Imperium** next to a plugin, it means:

- a maintainer read the source at a specific commit, plus the permissions and network domains it asks for
- the registry built that commit itself, with no secrets around, and got a package with a known SHA-256
- the registry signed that hash, and the package the admin installed has that same hash

It does not mean the plugin is bug free, or that Imperium supports it. It means someone outside the author looked at it and the bytes were not swapped afterwards.

**Unverified, not reviewed by Imperium** means there is no registry signature. The plugin may be perfectly fine. Nobody from Imperium has looked at it.

A signature that does not check out is **invalid**, and the panel refuses the package.

## How review works

The registry is the public repo `imperiumhq/registry`. It holds no code and no binaries, only small files that point at your source.

1. You open a pull request that adds `plugins/<id>/<version>.json`.
2. CI checks out your commit in a job with no secrets, runs your build command, and packs the result with `imperium-plugin pack --reproducible`. It validates the manifest, then posts a comment with the permissions, network domains, package hash, and a diff of the source against your last verified version.
3. Maintainers review the source and the permissions.
   - A new plugin, a new permission or a new network domain needs two maintainer approvals.
   - A version that adds nothing new needs one.
4. On merge, a workflow in the protected `signing` environment rebuilds from the same commit, checks the hash matches the one that was reviewed, and signs it. It publishes `<id>-<version>.imp` and `<id>-<version>.imp.sig` as release assets, plus an updated, signed `index.json`.

The signing key only lives as a secret in that environment, and only maintainers can approve a run.

## How to submit

Before you open the pull request:

- Put your source in a public git repo.
- Make your build reproducible: pin your dependencies with a lockfile, and do not write timestamps or random values into the bundle.
- Run the same pack the registry runs, twice, and check you get the same hash both times:

```sh
imperium-plugin pack . --reproducible -o /tmp/a.imp
imperium-plugin pack . --reproducible -o /tmp/b.imp
```

Then add `plugins/acme.player-notes/1.2.0.json` to the registry:

```json
{
  "repo": "https://github.com/acme/player-notes",
  "commit": "3f9c2a1d8e7b6c5a4f3e2d1c0b9a8f7e6d5c4b3a",
  "build": "bun install --frozen-lockfile && bun run build",
  "changelog": "Notes can now be pinned to the top."
}
```

- `commit` must be the full 40-character SHA, not a branch or tag.
- `build` runs from the repo root and must leave the files `imperium.json` points at in place.
- Keep the changelog short. Say plainly if this version asks for a new permission or domain, and why.

Keep the pull request to one plugin version. If review finds a problem, push a fix to your repo and update `commit`.

## What the panel does

The panel has the registry's public keys built in, each under a `keyId` such as `imp-2026-1`. A new key ships in a panel release before it is ever used.

- **On install and on every start**, it checks the package hash against the signature and the built-in keys. On start it also checks every file on disk against the hashes from install. If something does not match, the plugin is turned off and admins get a notice.
- **Once a day**, it fetches the registry's signed `revoked.json`. If a plugin you have installed is on it, the panel turns it off at once and tells every admin why. A revoked version cannot be installed or turned back on. Install a fixed version instead.
- **Only allow verified plugins** is an admin setting, off by default on self-hosted panels. With it on, unverified packages cannot be installed or enabled, and turning it on turns off any unverified plugin that is running. Hosts can force it on with `PLUGINS_VERIFIED_ONLY=1`; Imperium Cloud does.

Panels with no internet access can turn the daily check off with `PLUGIN_REVOCATION_URL=off`. Signatures are still checked, since that needs no network.

## Check a signature by hand

You do not have to trust the panel's word. The `.imp.sig` file next to a package looks like this:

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

With the CLI, pass the registry's public key for that `keyId` (it is listed in the registry's README and in the panel source):

```sh
imperium-plugin verify acme.player-notes-1.2.0.imp MCowBQYDK2VwAyEA...
```

```
signature ok: acme.player-notes 1.2.0, key imp-2026-1, signed 2026-12-20T18:00:00.000Z
```

Without the CLI, check the two things it checks:

1. The SHA-256 of the `.imp` equals `sha256` in the signature file:

```sh
sha256sum acme.player-notes-1.2.0.imp
```

2. `sig` is a valid Ed25519 signature, by the registry key, over this exact UTF-8 text (newlines are `\n`, nothing after the hash):

```
imperium-plugin-v1
acme.player-notes
1.2.0
5f1c0e...
```

For example, with Bun or Node:

```ts
import { createPublicKey, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'

const sig = JSON.parse(readFileSync('acme.player-notes-1.2.0.imp.sig', 'utf8'))
const key = createPublicKey({ key: Buffer.from('MCowBQYDK2VwAyEA...', 'base64'), format: 'der', type: 'spki' })
const message = Buffer.from(`imperium-plugin-v1\n${sig.id}\n${sig.version}\n${sig.sha256}`)
console.log(verify(null, message, key, Buffer.from(sig.sig, 'base64')))
```

You can also rebuild it yourself: check out the commit from the registry file, run the build command, run `imperium-plugin pack --reproducible`, and compare the hash with `sha256` in the signature.

## Revocations

`revoked.json` is signed with the same keys. It looks like this:

```json
{
  "keyId": "imp-2026-1",
  "payload": "{\"issuedAt\":\"2026-12-20T00:00:00.000Z\",\"entries\":[{\"id\":\"acme.player-notes\",\"versions\":\"<1.2.1\",\"reason\":\"Leaked the console to a third party.\"}]}",
  "sig": "base64..."
}
```

`sig` signs the UTF-8 text `imperium-revoked-v1`, a newline, then `payload` exactly as written. Each entry names a package `sha256`, or an `id` with an optional `versions` range, or a retired `keyId`, plus a `reason` that admins see. Panels ignore a list that is not signed by a built-in key, or that is older than the one they already have.

If you find a security problem in a verified plugin, report it privately to the Imperium maintainers rather than in a public issue, so it can be revoked before it is widely known.
