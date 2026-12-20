import { afterAll, describe, expect, test } from 'bun:test'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseSig } from '../sdk/signature'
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
