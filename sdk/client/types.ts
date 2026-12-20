import type {
  ActionContext,
  ActionSlot,
  Area,
  ConfirmInput,
  ConsoleLine,
  FetchInit,
  FetchResult,
  FileEntry,
  PanelEvent,
  PlayerAction,
  PlayerInfo,
  RenderContext,
  RpcMethod,
  RpcMethods,
  ServerInfo,
  ToastInput,
  Tokens,
  WidgetSlot,
} from './protocol'

export type Off = () => void
export type Render = (el: HTMLElement, ctx: RenderContext) => void | Off | Promise<void | Off>

export type SidebarItem = { id: string; label: string; icon?: string; area: Area; group?: string; before?: string; after?: string; page?: string; href?: string }
export type PageOptions = { id: string; area: Area; title: string; icon?: string; render: Render }
export type WidgetOptions = { id: string; slot: WidgetSlot; title?: string; size?: 'full' | 'half'; before?: string; after?: string; render: Render }
export type ActionOptions = { id: string; where: ActionSlot; label: string; icon?: string; danger?: boolean; before?: string; after?: string; run: (ctx: ActionContext) => void | Promise<void> }
export type PaletteOptions = { id: string; label: string; hint?: string; icon?: string; run: () => void | Promise<void> }
export type SettingsOptions = { id: string; area: Area; title: string; icon?: string; before?: string; after?: string; render?: Render }

export type VueSlotOptions = { id: string; slot: WidgetSlot; title?: string; size?: 'full' | 'half'; before?: string; after?: string; component: unknown }
export type VuePageOptions = { id: string; area: Area; title: string; icon?: string; component: unknown }
export type VueSettingsOptions = { id: string; area: Area; title: string; icon?: string; before?: string; after?: string; component: unknown }

export type VueBridge = {
  lib: unknown
  widget(o: VueSlotOptions): Off
  page(o: VuePageOptions): Off
  settings(o: VueSettingsOptions): Off
}

export type Imperium = {
  readonly plugin: { id: string; name: string; version: string; trusted: boolean }
  sidebar: { add(item: SidebarItem): Off }
  pages: { add(page: PageOptions): Off }
  widgets: { add(widget: WidgetOptions): Off }
  actions: { add(action: ActionOptions): Off }
  palette: { add(entry: PaletteOptions): Off }
  settings: { section(section: SettingsOptions): Off; values(): Promise<RpcMethods['settings.get']['result']> }
  nav: { go(page: string, params?: Record<string, string>): Promise<void>; current(): Promise<{ area: Area | 'home'; page: string; server: ServerInfo | { id: string; name: string; game: string } | null }> }
  server: {
    current(): Promise<ServerInfo | null>
    list(): Promise<ServerInfo[]>
    get(id: string): Promise<ServerInfo>
    power(signal: 'start' | 'stop' | 'restart' | 'kill', id?: string): Promise<void>
  }
  console: {
    onLine(fn: (line: ConsoleLine) => void): Off
    send(command: string, server?: string): Promise<void>
    logs(lines?: number, server?: string): Promise<string[]>
  }
  files: {
    list(path?: string, server?: string): Promise<FileEntry[]>
    read(path: string, server?: string): Promise<string>
    write(path: string, content: string, server?: string): Promise<void>
  }
  players: {
    list(server?: string): Promise<PlayerInfo[]>
    get(player: string, server?: string): Promise<PlayerInfo>
    action(player: string, action: PlayerAction, opts?: { reason?: string; text?: string; duration?: number }, server?: string): Promise<void>
    kick(player: string, reason?: string, server?: string): Promise<void>
    ban(player: string, opts?: { reason?: string; duration?: number }, server?: string): Promise<void>
  }
  users: { list(query?: { q?: string; limit?: number; cursor?: string }): Promise<RpcMethods['users.list']['result']> }
  nodes: { list(): Promise<RpcMethods['nodes.list']['result']> }
  events: { on(name: PanelEvent, fn: (data: unknown) => void): Off }
  storage: {
    get<T = unknown>(key: string): Promise<T | null>
    set(key: string, value: unknown): Promise<void>
    delete(key: string): Promise<void>
    list(prefix?: string): Promise<{ key: string; value: unknown }[]>
  }
  fetch<T = unknown>(path: string, init?: FetchInit): Promise<T>
  request(path: string, init?: FetchInit): Promise<FetchResult>
  toast(t: ToastInput | string): void
  dialog: { confirm(o: ConfirmInput): Promise<boolean> }
  theme: { tokens(): Tokens; onChange(fn: (t: Tokens) => void): Off }
  rpc<M extends RpcMethod>(method: M, params: RpcMethods[M]['params']): Promise<RpcMethods[M]['result']>
  vue?: VueBridge
}

export type TrustedBoot = (id: string) => Imperium | null
