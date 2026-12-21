import { limits, type Fn, type Kind, type Method, type Params, type Result, type Tokens } from './protocol'
import type { Imperium, Off, Render } from './types'

export type Transport = {
  plugin: () => Imperium['plugin']
  call: <M extends Method>(method: M, params: Params<M>, timeout?: number) => Promise<Result<M>>
  register: (kind: Kind, method: Method, def: Record<string, unknown>, render?: Render) => Off
  fn: (f: (arg: never) => unknown) => Fn
  on: (name: string, f: (data: unknown) => void, subscribe: () => Promise<unknown>) => Off
  tokens: () => Tokens | null
  onTokens: (f: (t: Tokens) => void) => Off
  server: () => string | null
  visible?: (v: boolean) => void
}

const toBase64 = (b: Uint8Array) => {
  let out = ''
  for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(out)
}

const fromBase64 = (s: string) => {
  const raw = atob(s)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

const pick = <T extends object>(o: T, keys: (keyof T)[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) as Partial<T>

export function build(t: Transport): Imperium {
  const at = async (server?: string) => {
    const id = server ?? t.server() ?? (await t.call('server.current', {}))?.id
    if (!id) throw new Error('No server is open.')
    return id
  }

  const request: Imperium['request'] = (path, init = {}) => t.call('fetch', { path, ...init })

  return {
    get plugin() {
      return t.plugin()
    },
    sidebar: {
      add: (i) => t.register('sidebar', 'sidebar.add', pick(i, ['id', 'label', 'icon', 'area', 'group', 'before', 'after', 'page', 'href'])),
    },
    pages: {
      add: (p) => t.register('page', 'pages.add', pick(p, ['id', 'area', 'title', 'icon']), p.render),
    },
    widgets: {
      add: (w) => t.register('widget', 'widgets.add', pick(w, ['id', 'slot', 'title', 'size', 'before', 'after']), w.render),
    },
    actions: {
      add: (a) => t.register('action', 'actions.add', { ...pick(a, ['id', 'where', 'label', 'icon', 'danger', 'before', 'after']), run: t.fn(a.run) }),
    },
    palette: {
      add: (p) => t.register('palette', 'palette.add', { ...pick(p, ['id', 'label', 'hint', 'icon']), run: t.fn(p.run) }),
    },
    capabilities: () => t.call('plugin.capabilities', {}),
    settings: {
      section: (s) => t.register('settings', 'settings.section', pick(s, ['id', 'area', 'title', 'icon', 'before', 'after']), s.render),
      values: () => t.call('settings.get', {}),
    },
    nav: {
      go: async (page, params) => void (await t.call('nav.go', { page, params })),
      current: () => t.call('nav.current', {}),
    },
    server: {
      current: () => t.call('server.current', {}),
      list: () => t.call('servers.list', {}),
      get: (id) => t.call('servers.get', { server: id }),
      power: async (signal, id) => void (await t.call('servers.power', { server: await at(id), signal })),
      scope: async (id) => t.call('server.scope', { server: await at(id) }),
      startup: async (id) => t.call('servers.startup.get', { server: await at(id) }),
      variables: {
        get: async (id) => t.call('servers.variables.get', { server: await at(id) }),
        set: async (values, id) => t.call('servers.variables.set', { server: await at(id), values }),
      },
      images: async (id) => t.call('servers.startup.images', { server: await at(id) }),
      setImage: async (image, id) => t.call('servers.startup.setImage', { server: await at(id), image }),
      setSoftware: async (installed, id) => t.call('servers.setSoftware', { server: await at(id), software: installed.software, version: installed.version }),
      backups: {
        create: async (opts = {}, id) => t.call('servers.backups.create', { server: await at(id), ...opts }),
        list: async (id) => t.call('servers.backups.list', { server: await at(id) }),
        get: async (backup, id) => t.call('servers.backups.get', { server: await at(id), backup }),
        wait: async (backup, timeoutMs = 600_000, id) => {
          const server = await at(id)
          const end = Date.now() + timeoutMs
          for (;;) {
            const b = await t.call('servers.backups.get', { server, backup })
            if (b.completedAt || Date.now() + 3000 > end) return { backup: b, finished: !!b.completedAt }
            await new Promise((r) => setTimeout(r, 3000))
          }
        },
      },
      databases: async (id) => (await t.call('databases.list', { server: await at(id) })).items,
      reinstall: async (id) => void (await t.call('servers.reinstall', { server: await at(id) })),
      settings: {
        get: async (id) => t.call('server.settings.get', { server: await at(id) }),
        set: async (values, id) => t.call('server.settings.set', { server: await at(id), values }),
      },
    },
    game: {
      query: async (opts = {}, server) => t.call('game.query', { server: await at(server), ...opts }),
      rcon: async (command, server) => t.call('game.rcon', { server: await at(server), command }),
    },
    console: {
      onLine: (f) => t.on('console.line', f as (d: unknown) => void, async () => t.call('console.subscribe', { server: await at() })),
      send: async (command, server) => void (await t.call('console.send', { server: await at(server), command })),
      logs: async (lines, server) => (await t.call('console.logs', { server: await at(server), lines })).lines,
    },
    files: {
      list: async (path, server) => (await t.call('files.list', { server: await at(server), path })).items,
      read: async (path, server) => (await t.call('files.read', { server: await at(server), path })).content,
      readBytes: async (path, opts = {}, server) => {
        const r = await t.call('files.readBytes', { server: await at(server), path, ...opts })
        return { ...r, data: fromBase64(r.data) }
      },
      write: async (path, content, server) => void (await t.call('files.write', { server: await at(server), path, content })),
      writeBytes: async (path, data, server) => void (await t.call('files.writeBytes', { server: await at(server), path, data: typeof data === 'string' ? data : toBase64(data) })),
      stat: async (path, server) => t.call('files.stat', { server: await at(server), path }),
      search: async (query, opts = {}, server) => t.call('files.search', { server: await at(server), query, ...opts }),
      mkdir: async (path, server) => void (await t.call('files.mkdir', { server: await at(server), path })),
      rename: async (from, to, server) => void (await t.call('files.rename', { server: await at(server), from, to })),
      copy: async (path, server) => (await t.call('files.copy', { server: await at(server), path })).path,
      delete: async (paths, opts = {}, server) => void (await t.call('files.delete', { server: await at(server), paths: Array.isArray(paths) ? paths : [paths], ...opts })),
      compress: async (paths, opts = {}, server) => (await t.call('files.compress', { server: await at(server), paths: Array.isArray(paths) ? paths : [paths], ...opts }, limits.workTimeout)).path,
      decompress: async (path, opts = {}, server) => (await t.call('files.decompress', { server: await at(server), path, ...opts }, limits.workTimeout)).entries,
      pull: async (opts, server) => t.call('files.pull', { server: await at(server), ...opts }, limits.workTimeout),
    },
    players: {
      list: async (server) => (await t.call('players.list', { server: await at(server) })).items,
      get: async (player, server) => t.call('players.get', { server: await at(server), player }),
      action: async (player, action, opts = {}, server) => void (await t.call('players.action', { server: await at(server), player, action, ...opts })),
      kick: async (player, reason, server) => void (await t.call('players.action', { server: await at(server), player, action: 'kick', reason })),
      ban: async (player, opts = {}, server) => void (await t.call('players.action', { server: await at(server), player, action: 'ban', ...opts })),
    },
    users: { list: (query = {}) => t.call('users.list', query) },
    nodes: { list: () => t.call('nodes.list', {}) },
    events: {
      on: (name, f) => t.on(name, f, () => t.call('events.subscribe', { names: [name] })),
    },
    storage: {
      get: async <T,>(key: string) => ((await t.call('storage.get', { key })) ?? null) as T | null,
      set: async (key, value) => void (await t.call('storage.set', { key, value })),
      delete: async (key) => void (await t.call('storage.delete', { key })),
      list: (prefix) => t.call('storage.list', { prefix }),
    },
    images: {
      url: async (src) => {
        const [u] = (await t.call('images.sign', { urls: [src] })).urls
        if (!u) throw new Error(`${src} is not an https address on this plugin's images list.`)
        return u
      },
      urls: async (list) => (list.length ? (await t.call('images.sign', { urls: list })).urls : []),
    },
    request,
    fetch: async <T,>(path: string, init?: Parameters<Imperium['fetch']>[1]) => {
      const r = await request(path, init)
      if (!r.ok) {
        const msg = (r.body as { error?: { message?: string } } | null)?.error?.message ?? `The plugin route answered with ${r.status}.`
        throw Object.assign(new Error(msg), { status: r.status, body: r.body })
      }
      return r.body as T
    },
    toast: (x) => void t.call('toast', typeof x === 'string' ? { text: x } : x).catch(() => {}),
    openLink: async (url) => (await t.call('link.open', { url }, limits.dialogTimeout)).opened,
    dialog: {
      confirm: (o) => t.call('dialog.confirm', o, limits.dialogTimeout),
      prompt: (o) => t.call('dialog.prompt', o, limits.dialogTimeout),
    },
    frame: {
      hide: () => t.visible?.(false),
      show: () => t.visible?.(true),
    },
    theme: {
      tokens: () => {
        const v = t.tokens()
        if (!v) throw new Error('Theme tokens arrive once the panel has connected.')
        return v
      },
      onChange: (f) => t.onTokens(f),
    },
    rpc: (method, params) => t.call(method, params as never) as never,
  }
}
