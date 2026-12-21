#!/usr/bin/env bun
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve, sep } from 'node:path'
import { FIRST_PARTY_SOURCE, firstPartyAllowed, firstPartySource, isReservedId, MANIFEST_FILE, reservedMessage, validateManifest, type Manifest } from '../sdk/manifest'
import { parseSig, signPackage, verifySig, type SigFile } from '../sdk/signature'
import { LIMITS, readZip, writeZip, ZipError, type ZipEntry } from './zip'

export const IGNORE_FILE = '.impignore'

export const DEFAULT_IGNORE = [
  '.*',
  'node_modules/',
  'src/',
  'test/',
  'tests/',
  '__tests__/',
  'fixtures/',
  'coverage/',
  '*.test.*',
  '*.spec.*',
  '*.map',
  '*.imp',
  '*.imp.sig',
  '*.pem',
  '*.key',
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
  'tsconfig*.json',
  '*.tsbuildinfo',
  'vite.config.*',
  'Thumbs.db',
]

const ALWAYS_SKIP = new Set(['.git', 'node_modules'])
const SECRET = /\.(imp|imp\.sig|pem|key)$/

type Rule = { re: RegExp; dir: boolean; negate: boolean }

function globRe(glob: string) {
  let out = ''
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i]!
    if (ch === '*' && glob[i + 1] === '*') {
      out += '.*'
      i++
      if (glob[i + 1] === '/') i++
    } else if (ch === '*') out += '[^/]*'
    else if (ch === '?') out += '[^/]'
    else out += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return out
}

export function ignoreRules(lines: string[]): Rule[] {
  const rules: Rule[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const negate = line.startsWith('!')
    let pat = negate ? line.slice(1) : line
    const dir = pat.endsWith('/')
    if (dir) pat = pat.slice(0, -1)
    const anchored = pat.includes('/')
    if (pat.startsWith('/')) pat = pat.slice(1)
    if (!pat) continue
    rules.push({ re: new RegExp(`^${anchored ? '' : '(?:.*/)?'}${globRe(pat)}$`), dir, negate })
  }
  return rules
}

export function ignored(rules: Rule[], rel: string, isDir: boolean) {
  let out = false
  for (const r of rules) if ((!r.dir || isDir) && r.re.test(rel)) out = !r.negate
  return out
}

function manifestPaths(root: string) {
  const keep = new Set<string>([MANIFEST_FILE])
  let m: Record<string, unknown>
  try {
    m = JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8'))
  } catch {
    return keep
  }
  for (const k of ['icon', 'client', 'server', 'css', 'logo']) if (typeof m[k] === 'string') keep.add(m[k] as string)
  if (Array.isArray(m.fonts)) for (const f of m.fonts) if (f && typeof f.file === 'string') keep.add(f.file)
  return keep
}

function rulesFor(root: string) {
  let extra: string[] = []
  try {
    extra = readFileSync(join(root, IGNORE_FILE), 'utf8').split(/\r?\n/)
  } catch {}
  return ignoreRules([...DEFAULT_IGNORE, ...extra])
}

export class CliError extends Error {}

export function collect(dir: string, stats?: Map<string, { mtime: Date; mode: number }>): Map<string, Uint8Array> {
  const root = resolve(dir)
  const out = new Map<string, Uint8Array>()
  const rules = rulesFor(root)
  const keep = manifestPaths(root)
  const kept = (rel: string) => keep.has(rel) || [...keep].some((k) => k.startsWith(`${rel}/`))
  let total = 0
  const walk = (d: string, hidden = false) => {
    for (const name of readdirSync(d).sort()) {
      if (ALWAYS_SKIP.has(name) || SECRET.test(name)) continue
      const full = join(d, name)
      const st = lstatSync(full)
      const rel = relative(root, full).split(sep).join('/')
      const dirLike = st.isDirectory()
      const skip = hidden || ignored(rules, rel, dirLike)
      if (skip && !kept(rel)) continue
      if (st.isSymbolicLink()) throw new CliError(`${rel} is a symlink. Copy the real file in instead.`)
      if (dirLike) walk(full, skip)
      else if (st.isFile()) {
        if (st.size > LIMITS.fileBytes) throw new CliError(`${rel} is over the ${LIMITS.fileBytes / 1024 / 1024} MB file limit.`)
        total += st.size
        if (total > LIMITS.totalBytes) throw new CliError(`The package is over ${LIMITS.totalBytes / 1024 / 1024} MB unpacked.`)
        out.set(rel, new Uint8Array(readFileSync(full)))
        stats?.set(rel, { mtime: st.mtime, mode: st.mode & 0o777 })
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

export function check(files: Map<string, Uint8Array>, opts: { firstParty?: boolean } = {}): Manifest {
  const raw = files.get(MANIFEST_FILE)
  if (!raw) throw new CliError(`There is no ${MANIFEST_FILE} at the root of the package.`)
  let json: unknown
  try {
    json = JSON.parse(new TextDecoder().decode(raw))
  } catch (e) {
    throw new CliError(`${MANIFEST_FILE} is not valid JSON: ${e instanceof Error ? e.message : e}`)
  }
  const r = validateManifest(json, { files: files.keys(), reserved: !!opts.firstParty })
  if (!r.ok) throw new CliError(`${MANIFEST_FILE} has problems:\n${r.problems.map((p) => `  ${p.path || '(root)'}: ${p.message}`).join('\n')}`)
  return r.manifest
}

export const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest()

const pemBody = (pem: string) => createPrivateKey(pem)

export async function privateKeyFrom(pem: string) {
  const key = pemBody(pem)
  if (key.asymmetricKeyType !== 'ed25519') throw new CliError('The signing key must be an ed25519 private key.')
  const der = key.export({ type: 'pkcs8', format: 'der' })
  return crypto.subtle.importKey('pkcs8', new Uint8Array(der), { name: 'Ed25519' }, false, ['sign'])
}

export function publicKeyOf(pem: string) {
  return createPublicKey(createPrivateKey(pem)).export({ type: 'spki', format: 'der' }).toString('base64')
}

export function manifestOf(bytes: Uint8Array, opts: { firstParty?: boolean } = {}) {
  try {
    return check(readZip(bytes), opts)
  } catch (e) {
    if (e instanceof ZipError) throw new CliError(e.message)
    throw e
  }
}

export function firstPartyCheck(id: string, source: string | undefined) {
  if (source !== undefined && !firstPartySource(source) && isReservedId(id)) throw new CliError(`--source must be a repo under ${FIRST_PARTY_SOURCE}.`)
  if (!firstPartyAllowed(id, { verified: true, source })) throw new CliError(`${reservedMessage(id)} Sign it with --source ${FIRST_PARTY_SOURCE}<repo>.`)
}

export async function signFile(file: string, pem: string, keyId: string, source?: string) {
  const bytes = new Uint8Array(readFileSync(file))
  const m = manifestOf(bytes, { firstParty: true })
  firstPartyCheck(m.id, source)
  const sig = await signPackage(await privateKeyFrom(pem), keyId, m.id, m.version, sha256(bytes).toString('hex'), undefined, source)
  writeFileSync(`${file}.sig`, `${JSON.stringify(sig, null, 2)}\n`)
  return sig
}

export async function verifyFile(file: string, keys: Record<string, string>) {
  const bytes = new Uint8Array(readFileSync(file))
  const m = manifestOf(bytes, { firstParty: true })
  let text: string
  try {
    text = readFileSync(`${file}.sig`, 'utf8')
  } catch {
    throw new CliError(`There is no ${basename(file)}.sig next to the package.`)
  }
  const sig = parseSig(text)
  if (!sig) throw new CliError(`${basename(file)}.sig is not an Imperium signature file.`)
  const r = await verifySig(sig, { id: m.id, version: m.version, sha256: sha256(bytes).toString('hex') }, keys)
  if (r.ok && !firstPartyAllowed(m.id, { verified: true, source: sig.source })) return { sig, ok: false as const, reason: reservedMessage(m.id) }
  return { sig, ...r }
}

export async function pack(dir: string, opts: { out?: string; key?: string; keyId?: string; reproducible?: boolean; firstParty?: boolean; source?: string } = {}) {
  const stats = new Map<string, { mtime: Date; mode: number }>()
  const files = collect(dir, stats)
  const manifest = check(files, { firstParty: opts.firstParty })
  const entries: ZipEntry[] = [...files].map(([name, data]) => (opts.reproducible ? { name, data } : { name, data, mtime: stats.get(name)!.mtime, mode: stats.get(name)!.mode }))
  const zip = writeZip(entries)
  if (zip.length > LIMITS.packageBytes) throw new CliError(`The package is over the ${LIMITS.packageBytes / 1024 / 1024} MB limit.`)
  const out = opts.out ?? join(resolve(dir), '..', `${manifest.id}-${manifest.version}.imp`)
  writeFileSync(out, zip)
  const digest = sha256(zip)
  let signature: SigFile | null = null
  if (opts.key) {
    if (!opts.keyId) throw new CliError('Signing needs --key-id, the name of the key, like imp-2026-1.')
    signature = await signFile(out, readFileSync(opts.key, 'utf8'), opts.keyId, opts.source)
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

  validate <folder|file.imp> [--first-party]      check the manifest and every file
  pack <folder> [-o out.imp] [--reproducible]     zip the folder into an .imp and print its SHA-256
       [--first-party]
       [--key key.pem --key-id id]                also sign it
       [--source https://github.com/owner/repo]   name the source repo in the signature
  sign <file.imp> --key key.pem --key-id id       write file.imp.sig
       [--source https://github.com/owner/repo]   name the source repo in the signature
  verify <file.imp> <public key> [--key-id id]    check file.imp.sig against a base64 public key
  keygen [name]                                   make an ed25519 signing key (name.pem) and print its public key

  Packing skips dotfiles, node_modules, src, tests, fixtures, lockfiles, package.json, tsconfig, source maps
  and keys. Files the manifest points at are always packed. Add patterns to a .impignore file, one per line,
  and start a line with ! to pack something the defaults skip.
  --reproducible sorts entries and fixes timestamps and file modes, so the same source always gives the same SHA-256.
  --first-party allows an imperium. id on validate and pack. sign and verify always allow it, but only with a
                --source under https://github.com/imperiumhq/, the same rule panels apply on install.`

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

function toggle(args: string[], name: string) {
  const i = args.indexOf(name)
  if (i < 0) return false
  args.splice(i, 1)
  return true
}

export async function run(argv: string[], print: (s: string) => void = console.log): Promise<number> {
  const args = [...argv]
  const cmd = args.shift()
  try {
    if (cmd === 'validate') {
      const firstParty = toggle(args, '--first-party')
      const target = args[0] ?? '.'
      const m = check(load(target), { firstParty })
      print(`ok ${m.id} ${m.version} (${m.kind})`)
      if (m.kind === 'plugin' && m.permissions.length) print(`permissions: ${m.permissions.join(', ')}`)
      return 0
    }
    if (cmd === 'pack') {
      const out = flag(args, '-o', '--out')
      const key = flag(args, '-k', '--key')
      const keyId = flag(args, '--key-id')
      const reproducible = toggle(args, '--reproducible')
      const firstParty = toggle(args, '--first-party')
      const source = flag(args, '--source')
      const r = await pack(args[0] ?? '.', { out, key, keyId, reproducible, firstParty, source })
      print(`packed ${r.manifest.id} ${r.manifest.version}: ${r.files} files, ${r.bytes} bytes${reproducible ? ', reproducible' : ''}`)
      print(`file    ${r.out}`)
      print(`sha256  ${r.sha256}`)
      print(r.signature ? `signed  ${r.out}.sig (${r.signature.keyId})` : 'unsigned (panels will show it as unverified)')
      return 0
    }
    if (cmd === 'sign') {
      const key = flag(args, '-k', '--key')
      const keyId = flag(args, '--key-id')
      const file = args[0]
      if (!file || !key || !keyId) throw new CliError('sign needs the .imp file, --key and --key-id.')
      const sig = await signFile(file, readFileSync(key, 'utf8'), keyId, flag(args, '--source'))
      print(`signed ${sig.id} ${sig.version} with ${sig.keyId}`)
      print(`sha256  ${sig.sha256}`)
      print(`wrote   ${file}.sig`)
      return 0
    }
    if (cmd === 'verify') {
      const keyId = flag(args, '--key-id')
      const [file, key] = args
      if (!file || !key) throw new CliError('verify needs the .imp file and a base64 public key.')
      const text = (() => {
        try {
          return readFileSync(`${file}.sig`, 'utf8')
        } catch {
          return ''
        }
      })()
      const id = keyId ?? parseSig(text)?.keyId ?? ''
      const r = await verifyFile(file, { [id]: key })
      print(r.ok ? `signature ok: ${r.sig.id} ${r.sig.version}, key ${r.sig.keyId}${r.sig.signedAt ? `, signed ${r.sig.signedAt}` : ''}` : `signature NOT valid for ${basename(file)}: ${r.reason}`)
      return r.ok ? 0 : 1
    }
    if (cmd === 'keygen') {
      const r = keygen(args[0] ?? 'imperium-signing')
      print(`private key ${r.file} (keep it secret)`)
      print(`public key  ${r.publicKey}`)
      return 0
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

if (import.meta.main) process.exit(await run(process.argv.slice(2)))
