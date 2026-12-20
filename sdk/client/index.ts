import { installTrustedUi } from '../ui/index'
import { sandbox, type Boot } from './sandbox'
import type { Imperium, TrustedBoot } from './types'

type Host = { __imperiumTrusted?: { boot: TrustedBoot; loading: string | null }; __imp?: Boot }

function detached(): Imperium {
  const fail = () => {
    throw new Error('This code runs inside the Imperium panel. Install the plugin to try it.')
  }
  return new Proxy({} as Imperium, { get: (_, k) => (k === 'then' ? undefined : new Proxy(fail, { get: () => fail })) })
}

function resolve(): Imperium {
  const g = globalThis as unknown as Host
  const host = g.__imperiumTrusted
  if (host?.loading) {
    const api = host.boot(host.loading)
    if (api) {
      if (typeof document !== 'undefined') installTrustedUi(document)
      return api
    }
  }
  if (g.__imp && typeof window !== 'undefined' && window.parent !== window) return sandbox(g.__imp)
  return detached()
}

export const imperium: Imperium = resolve()
export default imperium

export * from './types'
export * from './protocol'
export { CallError } from './sandbox'
