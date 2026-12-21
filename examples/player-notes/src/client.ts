import { imperium, type RenderContext } from '@imperiumpanel/sdk'
import { h } from '@imperiumpanel/sdk/ui'

type Note = { id: number; server: string; player: string; body: string; author: string; at: string }

const when = (at: string) => {
  const mins = Math.round((Date.now() - new Date(at).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

const load = (server: string, player?: string) => imperium.fetch<Note[]>('/notes', { query: player ? { server, player } : { server } })

async function colour() {
  const v = (await imperium.settings.values().catch(() => ({}))) as { color?: string }
  return typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : 'var(--imp-accent)'
}

function noteRow(n: Note, dot: string, onDelete?: (n: Note) => void) {
  return h(
    'div',
    { class: 'imp-row', style: 'align-items:flex-start' },
    h('span', { class: 'imp-dot', style: `background:${dot};margin-top:7px;flex:none` }),
    h(
      'div',
      { class: 'imp-grow' },
      h('div', { class: 'imp-row-title' }, n.player),
      h('p', { style: 'margin-top:2px;white-space:pre-wrap;overflow-wrap:anywhere' }, n.body),
      h('div', { class: 'imp-row-sub', style: 'margin-top:4px' }, `${n.author} · ${when(n.at)}`),
    ),
    onDelete ? h('button', { class: 'imp-btn imp-btn-ghost', style: 'height:28px;padding:0 9px;font-size:12px', onclick: () => onDelete(n) }, 'Delete') : null,
  )
}

async function renderPage(root: HTMLElement, ctx: RenderContext) {
  const server = ctx.server
  if (!server) {
    root.append(h('imp-empty', { heading: 'Open a server first', body: 'Notes belong to a server.' }))
    return
  }
  const dot = await colour()
  const player = h('input', { class: 'imp-field', placeholder: 'Player name', value: ctx.params.player ?? '', maxlength: 64, autocomplete: 'off' })
  const body = h('textarea', { class: 'imp-field', placeholder: 'What should the team know?', maxlength: 2000 })
  const save = h('button', { class: 'imp-btn imp-btn-primary', type: 'submit' }, 'Save note')
  const list = h('div', { class: 'imp-list' })
  const count = h('span', { class: 'imp-muted imp-small' })

  const draw = (notes: Note[]) => {
    count.textContent = notes.length ? `${notes.length}` : ''
    list.replaceChildren(...(notes.length ? notes.map((n) => noteRow(n, dot, remove)) : [h('imp-empty', { heading: 'No notes yet', body: 'Write the first one above. Everyone with access to this server can read it.' })]))
  }

  const refresh = async () => {
    try {
      draw(await load(server.id))
    } catch (e) {
      list.replaceChildren(h('imp-empty', { heading: 'Could not load notes', body: e instanceof Error ? e.message : 'Try again in a moment.' }))
    }
  }

  async function remove(n: Note) {
    const ask = (await imperium.storage.get<boolean>('confirmDelete')) ?? true
    if (ask && !(await imperium.dialog.confirm({ title: `Delete the note on ${n.player}?`, body: 'Nobody can get it back.', confirm: 'Delete', danger: true }))) return
    await imperium.fetch(`/notes/${n.id}`, { method: 'DELETE' })
    imperium.toast({ text: 'Note deleted' })
    await refresh()
  }

  const form = h(
    'form',
    {
      class: 'imp-sheet',
      onsubmit: async (e: Event) => {
        e.preventDefault()
        if (!player.value.trim() || !body.value.trim()) return imperium.toast({ text: 'Add a player and a note', tone: 'bad' })
        save.disabled = true
        try {
          await imperium.fetch('/notes', { method: 'POST', body: { server: server.id, player: player.value, body: body.value } })
          body.value = ''
          imperium.toast({ text: 'Note saved', tone: 'good' })
          await refresh()
        } catch (err) {
          imperium.toast({ text: 'Could not save the note', body: err instanceof Error ? err.message : undefined, tone: 'bad' })
        } finally {
          save.disabled = false
        }
      },
    },
    h('div', { class: 'imp-sheet-body imp-stack' }, h('label', { class: 'imp-label' }, 'Player', player), h('label', { class: 'imp-label' }, 'Note', body), h('div', { class: 'imp-inline', style: 'justify-content:flex-end' }, save)),
  )

  root.append(
    h(
      'div',
      { class: 'imp-stack', style: 'gap:16px' },
      h('div', {}, h('h1', {}, 'Player notes'), h('p', { class: 'imp-muted', style: 'margin-top:6px' }, `What your team knows about the people who play on ${server.name}.`)),
      form,
      h('div', { class: 'imp-sheet' }, h('div', { class: 'imp-sheet-head' }, h('h2', {}, 'All notes'), count), list),
    ),
  )
  await refresh()
}

async function renderWidget(root: HTMLElement, ctx: RenderContext) {
  if (!ctx.server) return
  const dot = await colour()
  const notes = await load(ctx.server.id).catch(() => [] as Note[])
  const open = h('button', { class: 'imp-btn imp-btn-ghost', style: 'margin:6px 8px 8px', onclick: () => imperium.nav.go('notes') }, notes.length ? 'See all notes' : 'Write a note')
  root.append(
    h(
      'div',
      {},
      notes.length ? h('div', { class: 'imp-list' }, ...notes.slice(0, 3).map((n) => noteRow(n, dot))) : h('p', { class: 'imp-muted', style: 'padding:14px 16px 4px' }, 'No notes on this server yet.'),
      open,
    ),
  )
}

async function renderSettings(root: HTMLElement) {
  const ask = (await imperium.storage.get<boolean>('confirmDelete')) ?? true
  const toggle = h('imp-toggle', { checked: ask, label: 'Ask before deleting a note' })
  toggle.addEventListener('change', async () => {
    const on = toggle.checked
    await imperium.storage.set('confirmDelete', on)
    imperium.toast({ text: on ? 'You will be asked first' : 'Notes delete straight away' })
  })
  root.append(
    h(
      'div',
      { class: 'imp-sheet' },
      h('div', { class: 'imp-row' }, h('div', { class: 'imp-grow' }, h('div', { class: 'imp-row-title' }, 'Ask before deleting a note'), h('div', { class: 'imp-row-sub' }, 'Shows a confirm dialog first. This only changes it for you.')), toggle),
    ),
  )
}

imperium.sidebar.add({ id: 'notes', label: 'Notes', icon: 'note', area: 'server', after: 'Players', page: 'notes' })
imperium.pages.add({ id: 'notes', area: 'server', title: 'Player notes', icon: 'note', render: renderPage })
imperium.widgets.add({ id: 'recent', slot: 'server.overview', title: 'Recent notes', size: 'full', after: 'performance', render: renderWidget })
imperium.actions.add({ id: 'note-player', where: 'player.menu', label: 'Add note', icon: 'note', after: 'uuid', run: (ctx) => imperium.nav.go('notes', ctx.player ? { player: ctx.player.name } : undefined) })
imperium.palette.add({ id: 'open-notes', label: 'Open player notes', icon: 'note', run: () => imperium.nav.go('notes') })
imperium.settings.section({ id: 'notes', area: 'server', title: 'Notes', icon: 'note', before: 'Danger zone', render: renderSettings })
