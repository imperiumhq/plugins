import {
  PROTOCOL,
  limits,
  readHostMessage,
  type ActionContext,
  type FrameMessage,
  type Init,
  type Kind,
  type Method,
  type Params,
  type RenderContext,
  type Result,
  type Tokens,
} from './protocol'
import { applyTokens, installUi } from '../ui/index'
import { build } from './api'
import type { Imperium, Off, Render } from './types'

export type Boot = { nonce: string; origin: string }

type Waiter = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }

export class CallError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

export function sandbox(boot: Boot): Imperium {
  let port: MessagePort | null = null
  let init: Init | null = null
  let tokens: Tokens | null = null
  let seq = 0
  let fnSeq = 0
  let rendered = false
  const queue: FrameMessage[] = []
  const pending = new Map<string, Waiter>()
  const fns = new Map<string, (arg: unknown) => unknown>()
  const renders = new Map<string, Render>()
  const listeners = new Map<string, Set<(data: unknown) => void>>()
  const tokenFns = new Set<(t: Tokens) => void>()
  const subscribed = new Set<string>()
  const early: [Method, Record<string, unknown>][] = []

  const post = (m: FrameMessage) => (port ? port.postMessage(m) : queue.push(m))
  let finished = false
  const finish = (ok: true | string) => {
    if (finished) return
    finished = true
    post(ok === true ? { imp: PROTOCOL, t: 'ready' } : { imp: PROTOCOL, t: 'fail', message: ok })
  }
  window.addEventListener('error', (e) => finish(String(e.message || 'The plugin code threw an error.')))

  function call<M extends Method>(method: M, params: Params<M>, timeout: number = limits.callTimeout): Promise<Result<M>> {
    if (pending.size >= limits.pending) return Promise.reject(new CallError('busy', 'Too many calls are waiting on the panel.'))
    const id = `c${++seq}`
    return new Promise<Result<M>>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new CallError('timeout', `${method} took too long.`))
      }, timeout)
      pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer })
      post({ imp: PROTOCOL, t: 'call', id, method, params })
    })
  }

  function fn(f: (arg: never) => unknown) {
    const id = `f${++fnSeq}`
    fns.set(id, f as (arg: unknown) => unknown)
    return { $fn: id }
  }

  const background = () => init?.mode === 'background'

  function register(kind: Kind, method: Method, def: Record<string, unknown>, render?: Render): Off {
    const id = String(def.id ?? '')
    if (render) renders.set(`${kind}:${id}`, render)
    if (!init) early.push([method, def])
    else if (background()) void call(method, def as never).catch(report)
    else void paint()
    return () => {
      renders.delete(`${kind}:${id}`)
      if (init && background()) void call('ui.remove', { kind, id }).catch(() => {})
    }
  }

  function report(e: unknown) {
    console.error('[imperium]', e)
  }

  async function paint() {
    if (!init || rendered || init.mode === 'background' || !init.target) return
    const kind = init.mode === 'page' ? 'page' : init.mode === 'widget' ? 'widget' : 'settings'
    const r = renders.get(`${kind}:${init.target}`)
    if (!r) return
    rendered = true
    const root = document.getElementById('root') ?? document.body
    try {
      await r(root, init.context as RenderContext)
      finish(true)
    } catch (e) {
      finish(e instanceof Error ? e.message : String(e))
    }
  }

  function emit(name: string, data: unknown) {
    listeners.get(name)?.forEach((f) => {
      try {
        f(data)
      } catch (e) {
        report(e)
      }
    })
  }

  function on(name: string, f: (data: unknown) => void, subscribe: () => Promise<unknown>): Off {
    let set = listeners.get(name)
    if (!set) listeners.set(name, (set = new Set()))
    set.add(f)
    if (!subscribed.has(name)) {
      subscribed.add(name)
      subscribe().catch((e) => {
        subscribed.delete(name)
        report(e)
      })
    }
    return () => set!.delete(f)
  }

  async function invoke(id: string, name: string, arg: unknown) {
    const f = fns.get(name)
    try {
      if (!f) throw new Error('That handler is gone.')
      await f(arg)
      post({ imp: PROTOCOL, t: 'done', id, ok: true })
    } catch (e) {
      post({ imp: PROTOCOL, t: 'done', id, ok: false, error: { code: 'handler', message: e instanceof Error ? e.message : String(e) } })
    }
  }

  function onPort(e: MessageEvent) {
    const m = readHostMessage(e.data)
    if (!m) return
    if (m.t === 'result') {
      const w = pending.get(m.id)
      if (!w) return
      pending.delete(m.id)
      clearTimeout(w.timer)
      if (m.ok) w.resolve(m.value)
      else w.reject(new CallError(m.error.code, m.error.message))
    } else if (m.t === 'event') emit(m.name, m.data)
    else if (m.t === 'invoke') void invoke(m.id, m.fn, m.arg)
    else if (m.t === 'tokens') {
      tokens = m.tokens
      applyTokens(document, m.tokens)
      tokenFns.forEach((f) => f(m.tokens))
    }
  }

  window.addEventListener('message', (e) => {
    if (port || e.source !== window.parent || e.origin !== boot.origin) return
    const m = readHostMessage(e.data)
    if (!m || m.t !== 'init' || !e.ports[0]) return
    port = e.ports[0]
    port.onmessage = onPort
    init = m
    tokens = m.tokens
    applyTokens(document, m.tokens)
    queue.splice(0).forEach((q) => port!.postMessage(q))
    const held = early.splice(0)
    if (init.mode === 'background') {
      held.forEach(([method, def]) => void call(method, def as never).catch(report))
      queueMicrotask(() => finish(true))
    } else void paint()
  })

  installUi(document)
  const measure = sizeWatch((height) => post({ imp: PROTOCOL, t: 'size', height }))
  window.parent.postMessage({ imp: PROTOCOL, t: 'hello', nonce: boot.nonce }, boot.origin)

  return build({
    plugin: () => ({ id: init?.plugin.id ?? '', name: init?.plugin.name ?? '', version: init?.plugin.version ?? '', trusted: false }),
    call,
    register: (kind, method, def, render) => register(kind, method, def, render),
    fn: (f) => fn(f as (arg: never) => unknown),
    on,
    tokens: () => tokens,
    onTokens: (f) => {
      tokenFns.add(f)
      return () => tokenFns.delete(f)
    },
    server: () => init?.context?.server?.id ?? null,
    visible: (visible) => {
      post({ imp: PROTOCOL, t: 'visible', visible })
      if (visible) measure()
    },
  })
}

function sizeWatch(send: (h: number) => void) {
  let last = -1
  let frame = 0
  const measure = () => {
    frame = 0
    const root = document.getElementById('root') ?? document.body
    const h = Math.ceil(root.getBoundingClientRect().height)
    if (h !== last) send((last = h))
  }
  const schedule = () => frame || (frame = requestAnimationFrame(measure))
  const start = () => {
    const root = document.getElementById('root') ?? document.body
    new ResizeObserver(schedule).observe(root)
    schedule()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true })
  else start()
  return () => [50, 300].forEach((ms) => setTimeout(measure, ms))
}

export type { ActionContext }
