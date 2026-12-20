#!/usr/bin/env bun
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve, sep } from 'node:path'
import { MANIFEST_FILE, validateManifest, type Manifest } from '../sdk/manifest'
import { LIMITS, readZip, writeZip, ZipError } from './zip'

const SKIP = new Set(['node_modules', '.git', '.DS_Store', 'Thumbs.db'])

export class CliError extends Error {}

export function collect(dir: string): Map<string, Uint8Array> {
  const root = resolve(dir)
  const out = new Map<string, Uint8Array>()
  let total = 0
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      if (SKIP.has(name) || name.endsWith('.imp') || name.endsWith('.imp.sig') || name.endsWith('.pem')) continue
      const full = join(d, name)
      const st = lstatSync(full)
      const rel = relative(root, full).split(sep).join('/')
      if (st.isSymbolicLink()) throw new CliError(`${rel} is a symlink. Copy the real file in instead.`)
      if (st.isDirectory()) walk(full)
      else if (st.isFile()) {
        if (st.size > LIMITS.fileBytes) throw new CliError(`${rel} is over the ${LIMITS.fileBytes / 1024 / 1024} MB file limit.`)
        total += st.size
        if (total > LIMITS.totalBytes) throw new CliError(`The package is over ${LIMITS.totalBytes / 1024 / 1024} MB unpacked.`)
        out.set(rel, new Uint8Array(readFileSync(full)))
        if (out.size > LIMITS.files) throw new CliError(`The package has more than ${LIMITS.files} files.`)
      } else throw new CliError(`${rel} is not a plain file.`)
    }
  }
  walk(root)
  return out
}

export function load(path: string): Map<string, Uint8Array> {
  const st = lstatSync(path)
  if (st.isDirectory()) return collect(path)
  try {
    return readZip(new Uint8Array(readFileSync(path)))
  } catch (e) {
    if (e instanceof ZipError) throw new CliError(e.message)
    throw e
  }
}

export function check(files: Map<string, Uint8Array>): Manifest {
  const raw = files.get(MANIFEST_FILE)
  if (!raw) throw new CliError(`There is no ${MANIFEST_FILE} at the root of the package.`)
  let json: unknown
  try {
    json = JSON.parse(new TextDecoder().decode(raw))
  } catch (e) {
    throw new CliError(`${MANIFEST_FILE} is not valid JSON: ${e instanceof Error ? e.message : e}`)
  }
  const r = validateManifest(json, { files: files.keys() })
  if (!r.ok) throw new CliError(`${MANIFEST_FILE} has problems:\n${r.problems.map((p) => `  ${p.path || '(root)'}: ${p.message}`).join('\n')}`)
  return r.manifest
}

export const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest()

export function signDigest(digest: Uint8Array, pem: string) {
  const key = createPrivateKey(pem)
  if (key.asymmetricKeyType !== 'ed25519') throw new CliError('The signing key must be an ed25519 private key.')
  return sign(null, digest, key)
}

export function publicKeyOf(pem: string) {
  return createPublicKey(createPrivateKey(pem)).export({ type: 'spki', format: 'der' }).toString('base64')
}

export function verifyDigest(digest: Uint8Array, signature: Uint8Array, spkiBase64: string) {
  const key = createPublicKey({ key: Buffer.from(spkiBase64, 'base64'), format: 'der', type: 'spki' })
  return verify(null, digest, key, signature)
}

export function pack(dir: string, opts: { out?: string; key?: string } = {}) {
  const files = collect(dir)
  const manifest = check(files)
  const zip = writeZip([...files].map(([name, data]) => ({ name, data })))
  if (zip.length > LIMITS.packageBytes) throw new CliError(`The package is over the ${LIMITS.packageBytes / 1024 / 1024} MB limit.`)
  const out = opts.out ?? join(resolve(dir), '..', `${manifest.id}-${manifest.version}.imp`)
  writeFileSync(out, zip)
  const digest = sha256(zip)
  let signature: string | null = null
  if (opts.key) {
    const pem = readFileSync(opts.key, 'utf8')
    signature = signDigest(digest, pem).toString('base64')
    writeFileSync(`${out}.sig`, `${signature}\n`)
  }
  return { out, manifest, sha256: digest.toString('hex'), signature, bytes: zip.length, files: files.size }
}

export function keygen(name: string) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  writeFileSync(`${name}.pem`, pem, { mode: 0o600 })
  return { file: `${name}.pem`, publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('base64') }
}

const USAGE = `imperium-plugin <command>

  validate <folder|file.imp>             check the manifest and every file
  pack <folder> [-o out.imp] [--key k]   zip the folder into an .imp, print its SHA-256, sign it with an ed25519 key
  keygen [name]                          make an ed25519 signing key (name.pem) and print its public key
  verify <file.imp> <public key>         check file.imp.sig against a base64 public key`

function flag(args: string[], ...names: string[]) {
  for (const n of names) {
    const i = args.indexOf(n)
    if (i >= 0) {
      const v = args[i + 1]
      if (!v) throw new CliError(`${n} needs a value.`)
      args.splice(i, 2)
      return v
    }
  }
  return undefined
}

export function run(argv: string[], print: (s: string) => void = console.log): number {
  const args = [...argv]
  const cmd = args.shift()
  try {
    if (cmd === 'validate') {
      const target = args[0] ?? '.'
      const m = check(load(target))
      print(`ok ${m.id} ${m.version} (${m.kind})`)
      if (m.kind === 'plugin' && m.permissions.length) print(`permissions: ${m.permissions.join(', ')}`)
      return 0
    }
    if (cmd === 'pack') {
      const out = flag(args, '-o', '--out')
      const key = flag(args, '-k', '--key')
      const r = pack(args[0] ?? '.', { out, key })
      print(`packed ${r.manifest.id} ${r.manifest.version}: ${r.files} files, ${r.bytes} bytes`)
      print(`file    ${r.out}`)
      print(`sha256  ${r.sha256}`)
      print(r.signature ? `signed  ${r.out}.sig` : 'unsigned (panels will show it as unverified)')
      return 0
    }
    if (cmd === 'keygen') {
      const r = keygen(args[0] ?? 'imperium-signing')
      print(`private key ${r.file} (keep it secret)`)
      print(`public key  ${r.publicKey}`)
      return 0
    }
    if (cmd === 'verify') {
      const [file, key] = args
      if (!file || !key) throw new CliError('verify needs the .imp file and a base64 public key.')
      const digest = sha256(new Uint8Array(readFileSync(file)))
      const sig = Buffer.from(readFileSync(`${file}.sig`, 'utf8').trim(), 'base64')
      const ok = verifyDigest(digest, sig, key)
      print(ok ? `signature ok for ${basename(file)}` : `signature does NOT match ${basename(file)}`)
      return ok ? 0 : 1
    }
    print(USAGE)
    return cmd === undefined || cmd === 'help' || cmd === '--help' ? 0 : 1
  } catch (e) {
    if (e instanceof CliError) {
      print(`error: ${e.message}`)
      return 1
    }
    throw e
  }
}

if (import.meta.main) process.exit(run(process.argv.slice(2)))
