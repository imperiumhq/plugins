import type {
  ActionContext,
  ActionSlot,
  ArchiveFormat,
  Backup,
  Area,
  ConfirmInput,
  PromptInput,
  ConsoleLine,
  FetchInit,
  FetchResult,
  FileEntry,
  GameQuery,
  ClientCapabilities,
  FileStat,
  PanelEvent,
  PlayerAction,
  PlayerInfo,
  QueryProtocol,
  RconResult,
  RenderContext,
  RpcMethod,
  RpcMethods,
  ServerInfo,
  ServerDatabase,
  StartupImages,
  StartupInfo,
  ToastInput,
  Tokens,
  Variable,
  VariableValues,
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
  capabilities(): Promise<ClientCapabilities>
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
    scope(id?: string): Promise<{ server: string; game: string; inScope: boolean }>
    startup(id?: string): Promise<StartupInfo>
    variables: { get(id?: string): Promise<Variable[]>; set(values: VariableValues, id?: string): Promise<Variable[]> }
    images(id?: string): Promise<StartupImages>
    setImage(image: string, id?: string): Promise<{ image: string; label: string | null }>
    setSoftware(installed: { software: string; version: string }, id?: string): Promise<{ software: string; version: string }>
    backups: {
      create(opts?: { name?: string; ignored?: string[]; locked?: boolean }, id?: string): Promise<Backup>
      list(id?: string): Promise<Backup[]>
      get(backup: string, id?: string): Promise<Backup>
      wait(backup: string, timeoutMs?: number, id?: string): Promise<{ backup: Backup; finished: boolean }>
    }
    databases(id?: string): Promise<ServerDatabase[]>
    reinstall(id?: string): Promise<void>
    settings: { get(id?: string): Promise<Record<string, string | number | boolean | null>>; set(values: Record<string, unknown>, id?: string): Promise<Record<string, string | number | boolean | null>> }
  }
  game: {
    query(opts?: { protocol?: QueryProtocol; port?: number }, server?: string): Promise<GameQuery>
    rcon(command: string, server?: string): Promise<RconResult>
  }
  console: {
    onLine(fn: (line: ConsoleLine) => void): Off
    send(command: string, server?: string): Promise<void>
    logs(lines?: number, server?: string): Promise<string[]>
  }
  files: {
    list(path?: string, server?: string): Promise<FileEntry[]>
    read(path: string, server?: string): Promise<string>
    readBytes(path: string, opts?: { offset?: number; length?: number }, server?: string): Promise<{ data: Uint8Array; offset: number; length: number; size: number; end: boolean }>
    write(path: string, content: string, server?: string): Promise<void>
    writeBytes(path: string, data: Uint8Array | string, server?: string): Promise<void>
    stat(path: string, server?: string): Promise<FileStat | null>
    search(query: string, opts?: { dir?: string; content?: boolean; limit?: number }, server?: string): Promise<unknown[]>
    mkdir(path: string, server?: string): Promise<void>
    rename(from: string, to: string, server?: string): Promise<void>
    copy(path: string, server?: string): Promise<string | null>
    delete(paths: string | string[], opts?: { trash?: boolean }, server?: string): Promise<void>
    compress(paths: string | string[], opts?: { dir?: string; format?: ArchiveFormat; name?: string }, server?: string): Promise<string | null>
    decompress(path: string, opts?: { dir?: string }, server?: string): Promise<number | null>
    pull(opts: { url: string; dir?: string; name?: string; sha256?: string; sha512?: string }, server?: string): Promise<{ path: string | null; bytes: number | null; verified: boolean; url: string; redirects: number }>
  }
  players: {
    list(server?: string): Promise<PlayerInfo[]>
    get(player: string, server?: string): Promise<PlayerInfo>
    action(player: string, action: PlayerAction, opts?: { reason?: string; text?: string; duration?: number; target?: string | { x: number; y?: number; z: number }; inputs?: Record<string, unknown> }, server?: string): Promise<void>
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
  images: { url(src: string): Promise<string>; urls(list: string[]): Promise<(string | null)[]> }
  fetch<T = unknown>(path: string, init?: FetchInit): Promise<T>
  request(path: string, init?: FetchInit): Promise<FetchResult>
  toast(t: ToastInput | string): void
  openLink(url: string): Promise<boolean>
  dialog: { confirm(o: ConfirmInput): Promise<boolean>; prompt(o: PromptInput): Promise<string | null> }
  frame: { hide(): void; show(): void }
  theme: { tokens(): Tokens; onChange(fn: (t: Tokens) => void): Off }
  rpc<M extends RpcMethod>(method: M, params: RpcMethods[M]['params']): Promise<RpcMethods[M]['result']>
  vue?: VueBridge
}

export type TrustedBoot = (id: string) => Imperium | null
