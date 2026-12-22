import { PERMISSIONS, type Author, type Manifest, type PluginPermission, type SettingDef, type SettingType } from '../manifest'

export type Permission = PluginPermission
export const permissions: readonly Permission[] = PERMISSIONS
export type { Author, SettingType }
export type SettingField = SettingDef

export const PROTOCOL = 1 as const

export type Area = 'server' | 'admin' | 'account'
export const areas: readonly Area[] = ['server', 'admin', 'account']

export type WidgetSlot = 'server.overview' | 'server.header' | 'server.console.side' | 'admin.overview' | 'account.settings'
export type ActionSlot = 'player.menu'
export type Slot = WidgetSlot | ActionSlot
export const widgetSlots: readonly WidgetSlot[] = ['server.overview', 'server.header', 'server.console.side', 'admin.overview', 'account.settings']
export const actionSlots: readonly ActionSlot[] = ['player.menu']

export const areaPermission: Record<Area, Permission> = { server: 'ui.server', admin: 'ui.admin', account: 'ui.account' }
export const slotArea: Record<Slot, Area> = {
  'server.overview': 'server',
  'server.header': 'server',
  'server.console.side': 'server',
  'player.menu': 'server',
  'admin.overview': 'admin',
  'account.settings': 'account',
}

export type ThemeMode = 'light' | 'dark'
export type ThemeToken =
  | 'accent'
  | 'accent-deep'
  | 'accent-tint'
  | 'bg'
  | 'surface'
  | 'inset'
  | 'well'
  | 'line'
  | 'edge'
  | 'ink'
  | 'ink-2'
  | 'ink-3'
  | 'good'
  | 'warn'
  | 'bad'
export const themeTokens: readonly ThemeToken[] = ['accent', 'accent-deep', 'accent-tint', 'bg', 'surface', 'inset', 'well', 'line', 'edge', 'ink', 'ink-2', 'ink-3', 'good', 'warn', 'bad']
export type TokenSet = Partial<Record<ThemeToken, string>>

export type Tokens = {
  mode: ThemeMode
  colors: Record<ThemeToken, string>
  radius: { control: number; card: number; inner: number; small: number }
  font: { sans: string; mono: string }
}

export type Asset = { url: string; integrity: string }

export type Signature = 'verified' | 'unverified' | 'invalid'
export type Verification = {
  status: Signature
  label: 'Verified by Imperium' | 'Unverified, not reviewed by Imperium' | 'Signature invalid'
  keyId: string | null
  signer: string | null
  signedAt: string | null
  verifiedAt: string | null
  revoked: string | null
}

type Common = {
  id: string
  name: string
  version: string
  description: string
  author: Author | null
  icon: Asset | null
  signature: Signature
  verification: Verification
}

export type PluginInfo = Common & {
  kind: 'plugin'
  trusted: boolean
  permissions: Permission[]
  client: Asset | null
  settings: Record<string, unknown>
  hosts?: string[]
  games: string[] | null
  match: Record<string, string> | null
}

export type ServerPlugins = { server: string; game: string; plugins: string[] }

export type ThemeFont = Asset & { family: string; weight: string | null; style: 'normal' | 'italic' | null }

export type ThemeInfo = Common & {
  kind: 'theme'
  defaultTheme: boolean
  theme: {
    tweaks: Record<string, string>
    tokens: { light?: Record<string, string>; dark?: Record<string, string> }
    css: Asset | null
    logo: Asset | null
    fonts: ThemeFont[]
  }
}

export type Runtime = { state: 'running' | 'starting' | 'restarting' | 'stopping' | 'stopped' | 'crashed' | (string & {}); isolation: string | null; logs: string[] }

export type AdminExtra = {
  manifest: Manifest
  enabled: boolean
  trusted: boolean
  requested: Permission[]
  permissions: Permission[]
  network: string[]
  images: string[]
  extraHosts?: { key: string; host: string; for: string[] }[]
  settingsSchema: SettingField[]
  settings: Record<string, unknown>
  packageHash: string
  signedBy: string | null
  disabledReason: string | null
  installedAt: string
  updatedAt: string
  enabledAt: string | null
  runtime: Runtime
}

export type Item = PluginInfo | ThemeInfo
export type AdminItem = (PluginInfo & AdminExtra) | (ThemeInfo & AdminExtra)

export type Policy = {
  verifiedOnly: boolean
  forced: boolean
  revocations: { enabled: boolean; url: string | null; issuedAt: string | null; checkedAt: string | null; entries: number; error: string | null }
}

export type PluginsResponse = { items: (Item | AdminItem)[]; theme: ThemeInfo | null; policy?: Policy }

export type InstallResult = {
  plugin: AdminItem
  update: boolean
  addedPermissions: Permission[]
  review: { permissions: Permission[]; network: string[]; images: string[]; signature: Signature; unverified: boolean; verification: Verification }
}

export type InstallUrl = { url: string; signature?: string } | { registry: string; version: string }
export type PolicyBody = { verifiedOnly: boolean }
export type PolicyResult = { verifiedOnly: boolean; forced: boolean; turnedOff: string[] }
export type EnableBody = { permissions?: Permission[] }
export type SettingsBody = { settings: Record<string, unknown> }
export type TrustBody = { trusted: boolean }
export type DefaultBody = { default: boolean }

export const isAdminItem = (x: Item | AdminItem): x is AdminItem => 'enabled' in x && 'runtime' in x

export const routes = {
  list: '/api/plugins',
  install: '/api/admin/plugins',
  policy: '/api/admin/plugins/policy',
  revocationsCheck: '/api/admin/plugins/revocations/check',
  enable: (id: string) => `/api/admin/plugins/${encodeURIComponent(id)}/enable`,
  disable: (id: string) => `/api/admin/plugins/${encodeURIComponent(id)}/disable`,
  trust: (id: string) => `/api/admin/plugins/${encodeURIComponent(id)}/trust`,
  settings: (id: string) => `/api/admin/plugins/${encodeURIComponent(id)}/settings`,
  default: (id: string) => `/api/admin/plugins/${encodeURIComponent(id)}/default`,
  remove: (id: string) => `/api/admin/plugins/${encodeURIComponent(id)}`,
  asset: (id: string, path: string) => `/api/plugins/${encodeURIComponent(id)}/asset/${path.split('/').map(encodeURIComponent).join('/')}`,
  image: (id: string) => `/api/plugins/${encodeURIComponent(id)}/img`,
  rpc: (id: string) => `/api/plugins/${encodeURIComponent(id)}/rpc`,
  route: (id: string, path: string) => `/api/plugins/${encodeURIComponent(id)}/${path.replace(/^\/+/, '')}`,
  serverPlugins: (server: string) => `/api/servers/${encodeURIComponent(server)}/plugins`,
} as const

export type ServerRef = { id: string; name: string; game: string }
export type PlayerRef = { name: string; id: string | null; online: boolean }

export type RenderContext = { plugin: string; area: Area; server: ServerRef | null; target: string; params: Record<string, string> }
export type ActionContext = { plugin: string; server: ServerRef | null; player: PlayerRef | null }

export type Fn = { $fn: string }
export const isFn = (v: unknown): v is Fn => !!v && typeof v === 'object' && typeof (v as Fn).$fn === 'string' && Object.keys(v as object).length === 1

export type SidebarDef = { id: string; label: string; icon?: string; area: Area; group?: string; before?: string; after?: string; page?: string; href?: string }
export type PageDef = { id: string; area: Area; title: string; icon?: string }
export type WidgetDef = { id: string; slot: WidgetSlot; title?: string; size?: 'full' | 'half'; before?: string; after?: string }
export type ActionDef = { id: string; where: ActionSlot; label: string; icon?: string; danger?: boolean; before?: string; after?: string; run: Fn }
export type PaletteDef = { id: string; label: string; hint?: string; icon?: string; run: Fn }
export type SettingsDef = { id: string; area: Area; title: string; icon?: string; before?: string; after?: string }

export type Kind = 'sidebar' | 'page' | 'widget' | 'action' | 'palette' | 'settings'

export type ServerInfo = ServerRef & { software: string; version: string; power: 'running' | 'starting' | 'stopping' | 'offline'; status: string; players: number; slots: number; address: string; node: string }
export type ConsoleLine = { t: number; text: string; level: 'INFO' | 'WARN' | 'ERROR' | 'CMD' }
export type FileEntry = { name: string; path: string; directory: boolean; size: number; modified: string | null; mode: string | null }
export type PlayerInfo = { id: string; gameId: string | null; name: string; online: boolean; ping: number | null } & Record<string, unknown>
export type PlayerAction = 'kick' | 'ban' | 'unban' | 'warn' | 'op' | 'deop' | 'whitelist' | 'unwhitelist' | 'message' | 'teleport' | (string & {})
export type FileStat = FileEntry
export type ClientCapabilities = { protocol: number; permissions: Permission[]; trusted: boolean; games: string[] | null; match: Record<string, string> | null; methods: string[] }
export type ArchiveFormat = 'zip' | 'tar' | 'tar.gz' | 'tar.zst' | 'tar.xz' | 'tar.bz2'
export type Variable = { env: string; name: string; description: string; value: string; default: string; rules: string; required: boolean; editable: boolean; viewable?: boolean }
export type InstallScript = { image: string | null; entrypoint: string | null; script: string | null; readOnly: true }
export type StartupInfo = { startup: string; templateStartup: string; image: string; images: { label: string; image: string }[]; memoryMiB: number; variables: Variable[]; install: InstallScript }
export type QueryProtocol = 'minecraft' | 'bedrock' | 'source' | 'cfx' | 'tcp'
export type GameQuery = { protocol: QueryProtocol; port: number; online: boolean; name?: string | null; map?: string | null; version?: string | null; players?: number | null; max?: number | null; list?: { name: string; id?: string; ping?: number; time?: number }[]; ping?: number } & Record<string, unknown>
export type RconResult = { output: string; truncated: boolean; protocol: 'source' | 'webrcon' | 'telnet' | 'battleye' }
export type VariableValues = Record<string, string | number | boolean | null>
export type FetchInit = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; query?: Record<string, string> }
export type FetchResult = { status: number; ok: boolean; type: string; body: unknown }
export type ToastInput = { text: string; body?: string; tone?: 'good' | 'bad' | 'info' }
export type ConfirmInput = { title: string; body?: string; confirm?: string; danger?: boolean }
export type PromptInput = { title: string; body?: string; label?: string; placeholder?: string; value?: string; confirm?: string; secret?: boolean; required?: boolean; minLength?: number; maxLength?: number; pattern?: string; patternHint?: string; multiline?: boolean }
export type PanelEvent = 'server.started' | 'server.stopped' | 'player.joined' | 'player.left' | 'theme.changed' | 'nav.changed'
export const panelEvents: readonly PanelEvent[] = ['server.started', 'server.stopped', 'player.joined', 'player.left', 'theme.changed', 'nav.changed']

export type Backup = { id: string; name: string; bytes: number | null; ok: boolean | null; locked: boolean; error: string | null; createdAt: string; completedAt: string | null }
export type StartupImages = { image: string; images: { label: string; image: string }[]; listed: boolean }
export type ServerDatabase = { id: string; name: string; username: string; host: string; port: number; password: string | null }
export type FileTask = { id: string; kind: 'pull' | 'compress' | 'decompress'; state: 'running' | 'done' | 'failed'; result: { path?: string | null; bytes?: number | null; verified?: boolean; entries?: number | null } | null; error: string | null }
export type Pending = { $task: { id: string; extra: Record<string, unknown> } }

export type RpcMethods = {
  'servers.list': { params: Record<string, never>; result: ServerInfo[] }
  'servers.get': { params: { server: string }; result: ServerInfo }
  'servers.power': { params: { server: string; signal: 'start' | 'stop' | 'restart' | 'kill' }; result: { power: ServerInfo['power'] } }
  'console.logs': { params: { server: string; lines?: number }; result: { lines: string[] } }
  'console.send': { params: { server: string; command: string }; result: { ok: true } }
  'files.list': { params: { server: string; path?: string }; result: { directory: string; items: FileEntry[] } }
  'files.read': { params: { server: string; path: string }; result: { file: string; content: string } }
  'files.readBytes': { params: { server: string; path: string; offset?: number; length?: number }; result: { data: string; offset: number; length: number; size: number; end: boolean } }
  'files.write': { params: { server: string; path: string; content: string }; result: { file: string } }
  'files.writeBytes': { params: { server: string; path: string; data: string }; result: { file: string; bytes: number } }
  'files.stat': { params: { server: string; path: string }; result: FileStat | null }
  'files.search': { params: { server: string; query: string; dir?: string; content?: boolean; limit?: number }; result: unknown[] }
  'files.mkdir': { params: { server: string; path: string }; result: { path: string } }
  'files.rename': { params: { server: string; from: string; to: string }; result: { renamed: number } }
  'files.copy': { params: { server: string; path: string }; result: { path: string | null } }
  'files.delete': { params: { server: string; paths: string[]; trash?: boolean }; result: { ok: true } }
  'files.compress': { params: { server: string; paths: string[]; dir?: string; format?: ArchiveFormat; name?: string }; result: { path: string | null } }
  'files.decompress': { params: { server: string; path: string; dir?: string }; result: { entries: number | null } }
  'files.pull': { params: { server: string; url: string; dir?: string; name?: string; sha256?: string; sha512?: string }; result: { path: string | null; bytes: number | null; verified: boolean; url: string; redirects: number } }
  'files.task.get': { params: { server: string; task: string; wait?: number }; result: FileTask }
  'game.query': { params: { server: string; protocol?: QueryProtocol; port?: number }; result: GameQuery }
  'game.rcon': { params: { server: string; command: string }; result: RconResult }
  'servers.startup.get': { params: { server: string }; result: StartupInfo }
  'servers.variables.get': { params: { server: string }; result: Variable[] }
  'servers.variables.set': { params: { server: string; values: VariableValues }; result: Variable[] }
  'servers.startup.images': { params: { server: string }; result: StartupImages }
  'servers.startup.setImage': { params: { server: string; image: string }; result: { image: string; label: string | null } }
  'servers.setSoftware': { params: { server: string; software: string; version: string }; result: { software: string; version: string } }
  'servers.backups.create': { params: { server: string; name?: string; ignored?: string[]; locked?: boolean }; result: Backup }
  'servers.backups.list': { params: { server: string }; result: Backup[] }
  'servers.backups.get': { params: { server: string; backup: string }; result: Backup }
  'databases.list': { params: { server: string }; result: { items: ServerDatabase[] } }
  'servers.reinstall': { params: { server: string }; result: { status: 'installing' } }
  'server.scope': { params: { server: string }; result: { server: string; game: string; inScope: boolean } }
  'plugin.capabilities': { params: Record<string, never>; result: ClientCapabilities }
  'server.settings.get': { params: { server: string }; result: Record<string, string | number | boolean | null> }
  'server.settings.set': { params: { server: string; values: Record<string, unknown> }; result: Record<string, string | number | boolean | null> }
  'players.list': { params: { server: string }; result: { items: PlayerInfo[]; reachable: boolean } }
  'players.get': { params: { server: string; player: string }; result: PlayerInfo }
  'players.action': { params: { server: string; player: string; action: PlayerAction; reason?: string; text?: string; duration?: number; target?: string | { x: number; y?: number; z: number }; inputs?: Record<string, unknown> }; result: unknown }
  'users.list': { params: { q?: string; limit?: number; cursor?: string }; result: { items: { id: string; username: string; name: string; email: string; admin: boolean }[]; next: string | null } }
  'nodes.list': { params: Record<string, never>; result: { id: string; name: string; status: string }[] }
  'storage.get': { params: { key: string }; result: unknown }
  'storage.set': { params: { key: string; value: unknown }; result: unknown }
  'storage.delete': { params: { key: string }; result: unknown }
  'storage.list': { params: { prefix?: string }; result: { key: string; value: unknown }[] }
  'settings.get': { params: Record<string, never>; result: Record<string, string | number | boolean | null> }
  'images.sign': { params: { urls: string[] }; result: { urls: (string | null)[] } }
}
export type RpcMethod = keyof RpcMethods
export type RpcRequest<M extends RpcMethod = RpcMethod> = { method: M; params: RpcMethods[M]['params'] }
export type RpcResponse<M extends RpcMethod = RpcMethod> = { result: RpcMethods[M]['result'] }

export const rpcPermission: Record<RpcMethod, Permission | null> = {
  'servers.list': 'servers.read',
  'servers.get': 'servers.read',
  'servers.power': 'servers.power',
  'console.logs': 'console.read',
  'console.send': 'console.write',
  'files.list': 'files.read',
  'files.read': 'files.read',
  'files.readBytes': 'files.read',
  'files.write': 'files.write',
  'files.writeBytes': 'files.write',
  'files.stat': 'files.read',
  'files.search': 'files.read',
  'files.mkdir': 'files.write',
  'files.rename': 'files.write',
  'files.copy': 'files.write',
  'files.delete': 'files.write',
  'files.compress': 'files.write',
  'files.decompress': 'files.write',
  'files.pull': 'files.write',
  'files.task.get': 'files.write',
  'game.query': 'servers.read',
  'game.rcon': 'game.rcon',
  'servers.startup.get': 'servers.startup',
  'servers.variables.get': 'servers.startup',
  'servers.variables.set': 'servers.startup',
  'servers.startup.images': 'servers.startup',
  'servers.startup.setImage': 'servers.startup',
  'servers.setSoftware': 'servers.startup',
  'servers.backups.create': 'servers.backups',
  'servers.backups.list': 'servers.backups',
  'servers.backups.get': 'servers.backups',
  'databases.list': 'databases.read',
  'servers.reinstall': 'servers.reinstall',
  'server.scope': null,
  'plugin.capabilities': null,
  'server.settings.get': null,
  'server.settings.set': null,
  'players.list': 'players.read',
  'players.get': 'players.read',
  'players.action': 'players.manage',
  'users.list': 'users.read',
  'nodes.list': 'nodes.read',
  'storage.get': 'storage',
  'storage.set': 'storage',
  'storage.delete': 'storage',
  'storage.list': 'storage',
  'settings.get': null,
  'images.sign': null,
}
export const rpcMethods = Object.keys(rpcPermission) as RpcMethod[]

export type LocalMethods = {
  'sidebar.add': { params: SidebarDef; result: null }
  'pages.add': { params: PageDef; result: null }
  'widgets.add': { params: WidgetDef; result: null }
  'actions.add': { params: ActionDef; result: null }
  'palette.add': { params: PaletteDef; result: null }
  'settings.section': { params: SettingsDef; result: null }
  'ui.remove': { params: { kind: Kind; id: string }; result: null }
  'nav.go': { params: { page: string; area?: Area; params?: Record<string, string> }; result: null }
  'nav.current': { params: Record<string, never>; result: { area: Area | 'home'; page: string; server: ServerRef | null } }
  'server.current': { params: Record<string, never>; result: ServerInfo | null }
  toast: { params: ToastInput; result: null }
  'dialog.confirm': { params: ConfirmInput; result: boolean }
  'dialog.prompt': { params: PromptInput; result: string | null }
  'link.open': { params: { url: string }; result: { opened: boolean } }
  'theme.tokens': { params: Record<string, never>; result: Tokens }
  fetch: { params: { path: string } & FetchInit; result: FetchResult }
  'console.subscribe': { params: { server: string }; result: null }
  'events.subscribe': { params: { names: PanelEvent[] }; result: null }
}
export type LocalMethod = keyof LocalMethods
export const localMethods: readonly LocalMethod[] = ['sidebar.add', 'pages.add', 'widgets.add', 'actions.add', 'palette.add', 'settings.section', 'ui.remove', 'nav.go', 'nav.current', 'server.current', 'toast', 'dialog.confirm', 'dialog.prompt', 'link.open', 'theme.tokens', 'fetch', 'console.subscribe', 'events.subscribe']

export const localPermission: Partial<Record<LocalMethod, Permission>> = { 'console.subscribe': 'console.read' }
export const eventPermission: Partial<Record<PanelEvent, Permission>> = { 'server.started': 'servers.read', 'server.stopped': 'servers.read', 'player.joined': 'players.read', 'player.left': 'players.read' }

export type Method = RpcMethod | LocalMethod
export type Params<M extends Method> = M extends RpcMethod ? RpcMethods[M]['params'] : M extends LocalMethod ? LocalMethods[M]['params'] : never
export type Result<M extends Method> = M extends RpcMethod ? RpcMethods[M]['result'] : M extends LocalMethod ? LocalMethods[M]['result'] : never

export type FrameMode = 'background' | 'page' | 'widget' | 'settings'

export type WireError = { code: string; message: string }

export type Init = {
  plugin: { id: string; name: string; version: string; permissions: Permission[] }
  mode: FrameMode
  target: string | null
  context: RenderContext | null
  tokens: Tokens
}

export type FrameMessage =
  | { imp: 1; t: 'hello'; nonce: string }
  | { imp: 1; t: 'ready' }
  | { imp: 1; t: 'call'; id: string; method: Method; params: unknown }
  | { imp: 1; t: 'size'; height: number }
  | { imp: 1; t: 'visible'; visible: boolean }
  | { imp: 1; t: 'done'; id: string; ok: boolean; error?: WireError }
  | { imp: 1; t: 'fail'; message: string }

export type HostMessage =
  | ({ imp: 1; t: 'init' } & Init)
  | { imp: 1; t: 'result'; id: string; ok: true; value: unknown }
  | { imp: 1; t: 'result'; id: string; ok: false; error: WireError }
  | { imp: 1; t: 'event'; name: PanelEvent | 'console.line'; data: unknown }
  | { imp: 1; t: 'invoke'; id: string; fn: string; arg: unknown }
  | { imp: 1; t: 'tokens'; tokens: Tokens }

export const limits = {
  id: 64,
  method: 40,
  message: 512,
  payload: 1_000_000,
  height: 20_000,
  callTimeout: 15_000,
  dialogTimeout: 600_000,
  workTimeout: 3_600_000,
  link: 2000,
  invokeTimeout: 10_000,
  readyTimeout: 8_000,
  pending: 256,
  prompt: 2000,
  pattern: 200,
} as const

const allMethods = new Set<string>([...rpcMethods, ...localMethods])
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max
const isEvent = (v: unknown) => typeof v === 'string' && (v === 'console.line' || (panelEvents as readonly string[]).includes(v))

function sized(v: unknown) {
  try {
    return JSON.stringify(v ?? null).length <= limits.payload
  } catch {
    return false
  }
}

export function readFrameMessage(data: unknown): FrameMessage | null {
  if (!obj(data) || data.imp !== PROTOCOL || typeof data.t !== 'string') return null
  switch (data.t) {
    case 'hello':
      return str(data.nonce, limits.id) ? { imp: 1, t: 'hello', nonce: data.nonce as string } : null
    case 'ready':
      return { imp: 1, t: 'ready' }
    case 'call':
      if (!str(data.id, limits.id) || !str(data.method, limits.method) || !allMethods.has(data.method as string) || !sized(data.params)) return null
      return { imp: 1, t: 'call', id: data.id as string, method: data.method as Method, params: data.params ?? {} }
    case 'size':
      return typeof data.height === 'number' && Number.isFinite(data.height) && data.height >= 0 ? { imp: 1, t: 'size', height: Math.min(limits.height, Math.ceil(data.height)) } : null
    case 'visible':
      return typeof data.visible === 'boolean' ? { imp: 1, t: 'visible', visible: data.visible } : null
    case 'done':
      if (!str(data.id, limits.id) || typeof data.ok !== 'boolean') return null
      return { imp: 1, t: 'done', id: data.id as string, ok: data.ok, error: readError(data.error) ?? undefined }
    case 'fail':
      return typeof data.message === 'string' ? { imp: 1, t: 'fail', message: data.message.slice(0, limits.message) } : null
  }
  return null
}

export function readHostMessage(data: unknown): HostMessage | null {
  if (!obj(data) || data.imp !== PROTOCOL || typeof data.t !== 'string') return null
  switch (data.t) {
    case 'init':
      if (!obj(data.plugin) || !str(data.plugin.id, 128) || typeof data.mode !== 'string' || !obj(data.tokens)) return null
      return data as unknown as HostMessage
    case 'result':
      if (!str(data.id, limits.id) || typeof data.ok !== 'boolean') return null
      if (data.ok) return { imp: 1, t: 'result', id: data.id as string, ok: true, value: data.value }
      return { imp: 1, t: 'result', id: data.id as string, ok: false, error: readError(data.error) ?? { code: 'error', message: 'The call failed.' } }
    case 'event':
      return isEvent(data.name) ? { imp: 1, t: 'event', name: data.name as PanelEvent, data: data.data } : null
    case 'invoke':
      return str(data.id, limits.id) && str(data.fn, limits.id) ? { imp: 1, t: 'invoke', id: data.id as string, fn: data.fn as string, arg: data.arg } : null
    case 'tokens':
      return obj(data.tokens) ? { imp: 1, t: 'tokens', tokens: data.tokens as unknown as Tokens } : null
  }
  return null
}

export function readError(v: unknown): WireError | null {
  if (!obj(v)) return null
  return { code: typeof v.code === 'string' ? v.code.slice(0, 64) : 'error', message: typeof v.message === 'string' ? v.message.slice(0, limits.message) : 'The call failed.' }
}

const idRe = /^[a-z0-9-]{1,48}$/
export const validLocalId = (v: unknown): v is string => typeof v === 'string' && idRe.test(v)
const pluginIdRe = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/
export const validPluginId = (v: unknown): v is string => typeof v === 'string' && v.length <= 128 && pluginIdRe.test(v)

export function clientCapabilities(info: Pick<PluginInfo, 'permissions' | 'trusted' | 'games' | 'match'>): ClientCapabilities {
  const ok = (p: Permission | null | undefined) => !p || info.permissions.includes(p)
  const methods = [...rpcMethods.filter((m) => ok(rpcPermission[m])), ...localMethods.filter((m) => ok(localPermission[m]))]
  return { protocol: PROTOCOL, permissions: [...info.permissions], trusted: info.trusted, games: info.games ?? null, match: info.match ?? null, methods }
}

export const workMethods: readonly Method[] = ['files.pull', 'files.compress', 'files.decompress']

export const isPending = (v: unknown): v is Pending => obj(v) && obj(v.$task) && typeof v.$task.id === 'string'

export function readLink(raw: unknown): URL | null {
  if (typeof raw !== 'string' || !raw || raw.length > limits.link || /[\u0000-\u0020\u007f]/.test(raw)) return null
  try {
    const u = new URL(raw)
    return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname && !u.username && !u.password ? u : null
  } catch {
    return null
  }
}

const promptText = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)

export function steadyPattern(pattern: string): boolean {
  if (/\\[1-9k]|\(\?<?[=!]/.test(pattern)) return false
  const bare = pattern.replace(/\\(?:[pPu]\{[^}]*\}|.)/g, 'x').replace(/\[[^\]]*\]/g, 'x')
  if (/\)(?:[*+]|\{)/.test(bare)) return false
  return (bare.match(/[*+]|\{\d*,\d*\}/g) ?? []).length <= 2
}

export function readPrompt(raw: unknown): PromptInput | string {
  if (!obj(raw)) return 'The prompt needs a title.'
  const d = raw
  const count = (v: unknown, field: string, max: number): number | string | undefined => {
    if (v === undefined || v === null) return undefined
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : `${field} must be a whole number from 0 to ${max}.`
  }
  if (typeof d.title !== 'string' || !d.title.trim() || d.title.length > 80) return 'title must be text up to 80 characters.'
  const maxLength = count(d.maxLength, 'maxLength', limits.prompt) ?? limits.prompt
  if (typeof maxLength === 'string') return maxLength
  const minLength = count(d.minLength, 'minLength', maxLength)
  if (typeof minLength === 'string') return minLength
  let pattern: string | undefined
  if (d.pattern !== undefined && d.pattern !== null) {
    if (typeof d.pattern !== 'string' || !d.pattern || d.pattern.length > limits.pattern) return `pattern must be text up to ${limits.pattern} characters.`
    try {
      new RegExp(`^(?:${d.pattern})$`, 'u')
    } catch {
      return 'pattern is not a valid regular expression.'
    }
    if (!steadyPattern(d.pattern)) return 'pattern can not repeat a group, look around, refer back or have more than two open-ended repeats. Check the answer in your own code instead.'
    pattern = d.pattern
  }
  return {
    title: d.title.trim(),
    body: promptText(d.body, 400),
    label: promptText(d.label, 60),
    placeholder: promptText(d.placeholder, 80),
    value: typeof d.value === 'string' ? d.value.slice(0, maxLength) : undefined,
    confirm: promptText(d.confirm, 24),
    secret: d.secret === true,
    required: d.required === true,
    multiline: d.multiline === true && d.secret !== true,
    minLength,
    maxLength,
    pattern,
    patternHint: promptText(d.patternHint, 120),
  }
}

export function promptProblem(o: PromptInput, v: string): string | null {
  if (o.required && !v.trim()) return 'This is required.'
  if (!v) return null
  if (o.minLength && v.length < o.minLength) return `Use at least ${o.minLength} characters.`
  if (o.maxLength !== undefined && v.length > o.maxLength) return `Use at most ${o.maxLength} characters.`
  if (o.pattern && !new RegExp(`^(?:${o.pattern})$`, 'u').test(v)) return o.patternHint ?? 'This does not look right.'
  return null
}
