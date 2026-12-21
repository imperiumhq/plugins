import { afterAll, describe, expect, test } from 'bun:test'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPrivateKey } from 'node:crypto'
import { firstPartySource } from '../sdk/manifest'
import { parseSig, signPackage, verifySig } from '../sdk/signature'
import { keygen, pack, publicKeyOf, run, signFile, verifyFile } from './imperium-plugin'
import { readZip } from './zip'

const root = mkdtempSync(join(tmpdir(), 'imperium-cli-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

function source(name: string) {
  const dir = join(root, name)
  mkdirSync(join(dir, 'dist'), { recursive: true })
  writeFileSync(join(dir, 'imperium.json'), JSON.stringify({ id: 'acme.notes', name: 'Notes', version: '1.0.0', kind: 'plugin', engine: '>=1.0.0', permissions: ['routes'], server: 'dist/server.js' }))
  writeFileSync(join(dir, 'dist/server.js'), 'export default { routes(r) { r.get("/x", (c) => c.json(1)) } }')
  writeFileSync(join(dir, 'README.md'), 'notes')
  return dir
}

const hashOf = (file: string) => new Bun.CryptoHasher('sha256').update(readFileSync(file)).digest('hex')

describe('pack', () => {
  test('--reproducible gives the same SHA-256 for the same source, whatever the timestamps and modes', async () => {
    const a = source('a')
    const b = source('b')
    utimesSync(join(b, 'README.md'), new Date('2031-05-05T10:00:00Z'), new Date('2031-05-05T10:00:00Z'))
    chmodSync(join(b, 'README.md'), 0o600)
    const ra = await pack(a, { out: join(root, 'a.imp'), reproducible: true })
    const rb = await pack(b, { out: join(root, 'b.imp'), reproducible: true })
    expect(ra.sha256).toBe(rb.sha256)
    expect(hashOf(join(root, 'a.imp'))).toBe(hashOf(join(root, 'b.imp')))
    const again = await pack(a, { out: join(root, 'a2.imp'), reproducible: true })
    expect(again.sha256).toBe(ra.sha256)
    const loose = await pack(b, { out: join(root, 'b-loose.imp') })
    expect(loose.sha256).not.toBe(rb.sha256)
    expect([...readZip(new Uint8Array(readFileSync(join(root, 'a.imp')))).keys()]).toEqual(['README.md', 'dist/server.js', 'imperium.json'])
  })

  test('refuses an invalid manifest', async () => {
    const dir = source('bad')
    writeFileSync(join(dir, 'imperium.json'), JSON.stringify({ id: 'Bad', kind: 'plugin' }))
    const out: string[] = []
    expect(await run(['pack', dir], (s) => out.push(s))).toBe(1)
    expect(out.join('\n')).toContain('id must be reverse-domain')
  })
})

describe('sign and verify', () => {
  const k = keygen(join(root, 'signer'))
  const other = keygen(join(root, 'other'))
  const pem = readFileSync(k.file, 'utf8')

  test('writes the .imp.sig JSON from the design and verifies it', async () => {
    const r = await pack(source('s'), { out: join(root, 's.imp'), reproducible: true })
    const sig = await signFile(join(root, 's.imp'), pem, 'imp-test-1')
    const file = parseSig(readFileSync(join(root, 's.imp.sig'), 'utf8'))
    expect(file).toEqual(sig)
    expect(Object.keys(sig).sort()).toEqual(['id', 'keyId', 'sha256', 'sig', 'signedAt', 'version'])
    expect(sig).toMatchObject({ keyId: 'imp-test-1', id: 'acme.notes', version: '1.0.0', sha256: r.sha256 })
    const msg = new TextEncoder().encode(`imperium-plugin-v1\nacme.notes\n1.0.0\n${r.sha256}`)
    const pub = await crypto.subtle.importKey('spki', Buffer.from(publicKeyOf(pem), 'base64'), { name: 'Ed25519' }, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'Ed25519' }, pub, Buffer.from(sig.sig, 'base64'), msg)).toBe(true)
    expect((await verifyFile(join(root, 's.imp'), { 'imp-test-1': k.publicKey })).ok).toBe(true)
    expect(await run(['verify', join(root, 's.imp'), k.publicKey], () => {})).toBe(0)
  })

  test('a changed byte, a wrong key or an unknown key id fail', async () => {
    await pack(source('t'), { out: join(root, 't.imp'), reproducible: true, key: k.file, keyId: 'imp-test-1' })
    expect((await verifyFile(join(root, 't.imp'), { 'imp-test-1': other.publicKey })).ok).toBe(false)
    const unknown = await verifyFile(join(root, 't.imp'), { 'imp-other': k.publicKey })
    expect(unknown.ok ? '' : unknown.reason).toContain('not one this panel knows')
    const bytes = readFileSync(join(root, 't.imp'))
    bytes[bytes.length - 30] ^= 1
    writeFileSync(join(root, 't.imp'), bytes)
    const tampered = await verifyFile(join(root, 't.imp'), { 'imp-test-1': k.publicKey }).catch((e: Error) => ({ ok: false as const, reason: e.message }))
    expect(tampered.ok).toBe(false)
  })
})

describe('first-party ids and server scope', () => {
  const official = (name: string, extra: Record<string, unknown> = {}) => {
    const dir = source(name)
    writeFileSync(join(dir, 'imperium.json'), JSON.stringify({ id: 'imperium.rust', name: 'Rust', version: '1.0.0', kind: 'plugin', engine: '>=1.0.0', permissions: ['routes'], server: 'dist/server.js', ...extra }))
    return dir
  }

  test('imperium. ids need --first-party', async () => {
    const dir = official('rust')
    const out: string[] = []
    expect(await run(['validate', dir], (s) => out.push(s))).toBe(1)
    expect(out.join('\n')).toContain('kept for official packages')
    expect(await run(['validate', '--first-party', dir], () => {})).toBe(0)
    const r = await pack(dir, { out: join(root, 'rust.imp'), reproducible: true, firstParty: true })
    expect(r.manifest.id).toBe('imperium.rust')
  })

  test('games, match and server settings are checked', async () => {
    const ok = official('scoped', { games: ['rust'], match: { egg: '^Rust' }, settings: [{ key: 'wipeDay', type: 'text', label: 'Wipe day', scope: 'server' }] })
    expect(await run(['validate', '--first-party', ok], () => {})).toBe(0)
    for (const bad of [{ games: ['quake'] }, { games: [] }, { match: { egg: '(a+)+$' } }, { match: { name: 'x' } }, { match: { image: '(?=x)' } }, { settings: [{ key: 'x', type: 'text', label: 'X', scope: 'node' }] }]) {
      const out: string[] = []
      expect(await run(['validate', '--first-party', official(`bad-${Math.random().toString(36).slice(2, 8)}`, bad)], (s) => out.push(s))).toBe(1)
    }
  })

  test('a signature can carry its source repo, which is part of the signed message', async () => {
    const key = await crypto.subtle.importKey('pkcs8', new Uint8Array(createPrivateKey(readFileSync(join(root, 'signer.pem'), 'utf8')).export({ type: 'pkcs8', format: 'der' })), { name: 'Ed25519' }, false, ['sign'])
    const pub = { 'imp-test-1': publicKeyOf(readFileSync(join(root, 'signer.pem'), 'utf8')) }
    const hash = 'a'.repeat(64)
    const sig = await signPackage(key, 'imp-test-1', 'imperium.rust', '1.0.0', hash, new Date('2026-12-01T00:00:00Z'), 'https://github.com/imperiumhq/plugin-rust')
    expect(parseSig(JSON.stringify(sig))).toEqual(sig)
    expect((await verifySig(sig, { id: 'imperium.rust', version: '1.0.0', sha256: hash }, pub)).ok).toBe(true)
    expect((await verifySig({ ...sig, source: 'https://github.com/evil/plugin-rust' }, { id: 'imperium.rust', version: '1.0.0', sha256: hash }, pub)).ok).toBe(false)
    const { source: _s, ...bare } = sig
    expect((await verifySig(bare, { id: 'imperium.rust', version: '1.0.0', sha256: hash }, pub)).ok).toBe(false)
    expect(firstPartySource('https://github.com/imperiumhq/plugin-rust')).toBe(true)
    for (const s of ['https://github.com/imperiumhq', 'https://github.com/imperiumhq/a/b', 'http://github.com/imperiumhq/x', 'https://github.com.evil.net/imperiumhq/x', 'https://github.com/imperiumhqx/y', 'https://user@github.com/imperiumhq/x']) expect(firstPartySource(s)).toBe(false)
  })

  test('sign and verify apply the first-party rule', async () => {
    const pem = readFileSync(join(root, 'signer.pem'), 'utf8')
    const pub = { 'imp-test-1': publicKeyOf(pem) }
    const dir = official('signed-rust')
    await pack(dir, { out: join(root, 'signed-rust.imp'), reproducible: true, firstParty: true })
    await expect(signFile(join(root, 'signed-rust.imp'), pem, 'imp-test-1')).rejects.toThrow('imperium. namespace')
    await expect(signFile(join(root, 'signed-rust.imp'), pem, 'imp-test-1', 'https://github.com/evil/x')).rejects.toThrow('--source must be')
    const sig = await signFile(join(root, 'signed-rust.imp'), pem, 'imp-test-1', 'https://github.com/imperiumhq/plugin-rust')
    expect(sig.source).toBe('https://github.com/imperiumhq/plugin-rust')
    expect((await verifyFile(join(root, 'signed-rust.imp'), pub)).ok).toBe(true)
    const r = await pack(dir, { out: join(root, 'signed-rust2.imp'), reproducible: true, firstParty: true, key: join(root, 'signer.pem'), keyId: 'imp-test-1', source: 'https://github.com/imperiumhq/plugin-rust' })
    expect(r.signature?.source).toBe('https://github.com/imperiumhq/plugin-rust')
  })
})

describe('what pack includes', () => {
  test('skips sources, tests and dotfiles by default, keeps manifest files, and reads .impignore', async () => {
    const dir = source('ignore')
    for (const f of ['src/server.ts', 'tests/a.test.ts', 'fixtures/x.json', '.github/workflows/ci.yml', 'dist/server.js.map', 'package.json', 'bun.lock', 'tsconfig.json', 'LICENSE', 'assets/logo.png', 'notes/draft.md', 'docs/guide.md']) {
      mkdirSync(join(dir, f, '..'), { recursive: true })
      writeFileSync(join(dir, f), 'x')
    }
    const names = async (n: string) => [...readZip(new Uint8Array(readFileSync((await pack(dir, { out: join(root, `${n}.imp`), reproducible: true })).out))).keys()]
    expect(await names('ig1')).toEqual(['LICENSE', 'README.md', 'assets/logo.png', 'dist/server.js', 'docs/guide.md', 'imperium.json', 'notes/draft.md'])
    writeFileSync(join(dir, '.impignore'), '# mine\nnotes/\n**/*.md\n!README.md\n!src/\n')
    expect(await names('ig2')).toEqual(['LICENSE', 'README.md', 'assets/logo.png', 'dist/server.js', 'imperium.json', 'src/server.ts'])
    const a = await pack(dir, { out: join(root, 'ig3.imp'), reproducible: true })
    const b = await pack(dir, { out: join(root, 'ig4.imp'), reproducible: true })
    expect(a.sha256).toBe(b.sha256)
  })

  test('files the manifest points at are packed even inside skipped folders', async () => {
    const dir = source('ignore-kept')
    mkdirSync(join(dir, 'src'), { recursive: true })
    writeFileSync(join(dir, 'src/server.js'), 'export default {}')
    writeFileSync(join(dir, 'src/other.ts'), 'x')
    writeFileSync(join(dir, 'imperium.json'), JSON.stringify({ id: 'acme.notes', name: 'Notes', version: '1.0.0', kind: 'plugin', engine: '>=1.0.0', permissions: ['routes'], server: 'src/server.js' }))
    const r = await pack(dir, { out: join(root, 'kept.imp'), reproducible: true })
    expect([...readZip(new Uint8Array(readFileSync(r.out))).keys()]).toEqual(['README.md', 'dist/server.js', 'imperium.json', 'src/server.js'])
  })
})
