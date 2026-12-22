import { describe, expect, test } from 'bun:test'
import { build, type Transport } from '../client/api'
import { isPending, limits, promptProblem, readFrameMessage, readLink, readPrompt, type PromptInput } from '../client/protocol'
import { rconProfile, validateManifest as check, type PluginManifest } from '../manifest'
import { CHILD_METHODS, PANEL_METHODS } from '../server/protocol'

function transport(seen: unknown[][]): Transport {
  return {
    plugin: () => ({ id: 'acme.notes', name: 'Notes', version: '1.0.0', trusted: false }),
    call: (async (method: string, params: unknown, timeout?: number) => {
      seen.push(['call', method, params, timeout])
      return method === 'dialog.prompt' ? 'typed' : null
    }) as Transport['call'],
    register: () => () => {},
    fn: () => ({ $fn: 'f1' }),
    on: () => () => {},
    tokens: () => null,
    onTokens: () => () => {},
    server: () => 'abcd1234',
    visible: (v) => seen.push(['visible', v]),
  }
}

describe('panel SDK', () => {
  test('frame.hide and frame.show tell the panel, and the panel reads the message', () => {
    const seen: unknown[][] = []
    const api = build(transport(seen))
    api.frame.hide()
    api.frame.show()
    expect(seen).toEqual([
      ['visible', false],
      ['visible', true],
    ])
    expect(readFrameMessage({ imp: 1, t: 'visible', visible: false })).toEqual({ imp: 1, t: 'visible', visible: false })
    expect(readFrameMessage({ imp: 1, t: 'visible', visible: 'no' })).toBeNull()
    expect(readFrameMessage({ imp: 1, t: 'size', height: 0 })).toEqual({ imp: 1, t: 'size', height: 0 })
  })

  test('frame calls do nothing when the host has no frame to hide', () => {
    const t = transport([])
    delete t.visible
    expect(() => build(t).frame.hide()).not.toThrow()
  })

  test('dialog.prompt waits as long as a dialog may stay open', async () => {
    const seen: unknown[][] = []
    expect(await build(transport(seen)).dialog.prompt({ title: 'Rename', secret: true })).toBe('typed')
    expect(seen).toEqual([['call', 'dialog.prompt', { title: 'Rename', secret: true }, limits.dialogTimeout]])
  })
})

describe('prompt checks', () => {
  const ok = (raw: unknown) => {
    const r = readPrompt(raw)
    if (typeof r === 'string') throw new Error(r)
    return r
  }

  test('reads and trims a prompt, and refuses bad input', () => {
    expect(ok({ title: '  Server name ', label: 'Name', value: 'x'.repeat(50), maxLength: 10, secret: true, multiline: true })).toMatchObject({ title: 'Server name', label: 'Name', value: 'x'.repeat(10), maxLength: 10, secret: true, multiline: false })
    expect(ok({ title: 'A' }).maxLength).toBe(limits.prompt)
    expect(readPrompt({})).toBe('title must be text up to 80 characters.')
    expect(readPrompt(null)).toBe('The prompt needs a title.')
    expect(readPrompt({ title: 'A', pattern: '(' })).toBe('pattern is not a valid regular expression.')
    for (const pattern of ['(a+)+', '(a|a)*b', '((a)){2,}', 'a*a*a*b', '(?=a)a', '(a)\\1', '(?:a|b){3}']) expect(readPrompt({ title: 'A', pattern }), pattern).toContain('open-ended repeats')
    for (const pattern of ['[a-z0-9_-]{3,16}', '\\d+\\.\\d+', '(?:yes|no)', '[(a+)+]+', '\\(\\d+\\)', '\\p{L}+']) expect(readPrompt({ title: 'A', pattern }), pattern).toMatchObject({ pattern })
    expect(readPrompt({ title: 'A', pattern: 'a'.repeat(limits.pattern + 1) })).toContain('pattern must be text')
    expect(readPrompt({ title: 'A', maxLength: limits.prompt + 1 })).toContain('maxLength')
    expect(readPrompt({ title: 'A', maxLength: 5, minLength: 6 })).toContain('minLength')
    expect(readPrompt({ title: 'A', minLength: 1.5 })).toContain('minLength')
  })

  test('validates typed values the same way everywhere', () => {
    const o: PromptInput = ok({ title: 'Port', required: true, minLength: 2, maxLength: 5, pattern: '[0-9]+', patternHint: 'Numbers only.' })
    expect(promptProblem(o, '')).toBe('This is required.')
    expect(promptProblem(o, '   ')).toBe('This is required.')
    expect(promptProblem(o, '1')).toBe('Use at least 2 characters.')
    expect(promptProblem(o, '123456')).toBe('Use at most 5 characters.')
    expect(promptProblem(o, '12a')).toBe('Numbers only.')
    expect(promptProblem(o, '2302')).toBeNull()
    expect(promptProblem(o, '2302\n')).toBe('Numbers only.')
    const optional = ok({ title: 'Note', pattern: '[a-z]+' })
    expect(promptProblem(optional, '')).toBeNull()
    expect(promptProblem(optional, 'A')).toBe('This does not look right.')
  })
})

describe('server SDK surface', () => {
  test('game, schedules and providers are wired with the right grants', () => {
    expect(PANEL_METHODS['game.query']).toBe('servers.read')
    expect(PANEL_METHODS['game.rcon']).toBe('game.rcon')
    for (const m of ['schedules.set', 'schedules.get', 'schedules.list', 'schedules.delete']) expect(CHILD_METHODS as readonly string[]).toContain(m)
  })
})

describe('manifest images and rcon', () => {
  const validateManifest = (m: unknown) => {
    const r = check(m)
    if (!r.ok) throw new Error(r.problems.map((p) => `${p.path}: ${p.message}`).join('; '))
    return r.manifest as PluginManifest
  }
  const base = { id: 'acme.notes', name: 'Notes', version: '1.0.0', kind: 'plugin', engine: '>=1.0.0', permissions: ['routes'], server: 'dist/server.js' }

  test('rcon profiles need game.rcon and pick by game', () => {
    const m = validateManifest({ ...base, permissions: ['routes', 'game.rcon'], rcon: [{ protocol: 'webrcon', portVar: ['RCON_PORT'], passwordVar: ['RCON_PASS'], games: ['rust'] }, { protocol: 'source', passwordVar: ['RCON_PASSWORD'] }] })
    expect(rconProfile(m, 'rust')?.protocol).toBe('webrcon')
    expect(rconProfile(m, 'gmod')?.protocol).toBe('source')
    expect(() => validateManifest({ ...base, rcon: { protocol: 'source', passwordVar: ['P'] } })).toThrow()
    expect(() => validateManifest({ ...base, permissions: ['routes', 'game.rcon'] })).toThrow()
    expect(() => validateManifest({ ...base, permissions: ['routes', 'game.rcon'], rcon: { protocol: 'ssh', passwordVar: ['P'] } })).toThrow()
  })

  test('image hosts are domains', () => {
    expect(validateManifest({ ...base, images: ['i.imgur.com', '*.steamstatic.com'] }).images).toEqual(['i.imgur.com', '*.steamstatic.com'])
    expect(() => validateManifest({ ...base, images: ['https://x.com/a.png'] })).toThrow()
    expect(() => validateManifest({ ...base, images: [] })).toThrow()
  })
})

describe('round three', () => {
  test('long file work waits longer than other calls', async () => {
    const seen: unknown[][] = []
    const api = build(transport(seen))
    await api.files.pull({ url: 'https://example.com/a.zip' }).catch(() => {})
    await api.files.list('/').catch(() => {})
    expect(seen[0]).toEqual(['call', 'files.pull', { server: 'abcd1234', url: 'https://example.com/a.zip' }, limits.workTimeout])
    expect(seen[1]![3]).toBeUndefined()
  })

  test('readBytes hands over real bytes', async () => {
    const t = transport([])
    t.call = (async () => ({ data: 'AP8=', offset: 0, length: 2, size: 2, end: true })) as unknown as Transport['call']
    expect((await build(t).files.readBytes('/a.bin')).data).toEqual(new Uint8Array([0, 255]))
  })

  test('links are plain web addresses', () => {
    expect(readLink('https://github.com/acme/x?y=1')?.hostname).toBe('github.com')
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'https://user:pw@example.com', '//example.com', 'https://exa mple.com', `https://example.com/${'a'.repeat(2000)}`, 5, null]) expect(readLink(bad)).toBeNull()
  })

  test('running work is told apart from a result', () => {
    expect(isPending({ $task: { id: 'x', extra: {} } })).toBe(true)
    expect(isPending({ path: '/a' })).toBe(false)
  })

  test('the new methods have permissions that exist', () => {
    for (const m of ['servers.backups.create', 'servers.startup.setImage', 'servers.setSoftware', 'files.readBytes', 'databases.list', 'servers.content.export', 'files.task.start'] as const) expect(Object.hasOwn(PANEL_METHODS, m)).toBe(true)
  })
})
