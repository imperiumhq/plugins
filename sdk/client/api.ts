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
    },
    console: {
      onLine: (f) => t.on('console.line', f as (d: unknown) => void, async () => t.call('console.subscribe', { server: await at() })),
      send: async (command, server) => void (await t.call('console.send', { server: await at(server), command })),
      logs: async (lines, server) => (await t.call('console.logs', { server: await at(server), lines })).lines,
    },
    files: {
      list: async (path, server) => (await t.call('files.list', { server: await at(server), path })).items,
      read: async (path, server) => (await t.call('files.read', { server: await at(server), path })).content,
      write: async (path, content, server) => void (await t.call('files.write', { server: await at(server), path, content })),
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
    dialog: {
      confirm: (o) => t.call('dialog.confirm', o, limits.dialogTimeout),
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
