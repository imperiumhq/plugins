import { definePlugin } from '@imperiumpanel/sdk/server'

type Note = { id: number; server: string; player: string; body: string; author: string; at: string }

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export default definePlugin({
  migrations: [
    'create table notes (id serial primary key, server text not null, player text not null, body text not null, author text not null, at timestamptz not null default now())',
    'create index notes_server on notes (server, at desc)',
  ],

  routes(r) {
    r.get('/notes', async (c) => {
      const server = clean(c.query('server'), 64)
      if (!server) return c.json({ error: { code: 'invalid', message: 'Pick a server.' } }, 400)
      const player = clean(c.query('player'), 64)
      const rows = player
        ? await c.db.query<Note>('select * from notes where server = $1 and lower(player) = lower($2) order by at desc limit 200', [server, player])
        : await c.db.query<Note>('select * from notes where server = $1 order by at desc limit 200', [server])
      return c.json(rows)
    })

    r.post('/notes', async (c) => {
      const b = await c.req.json<{ server?: string; player?: string; body?: string }>()
      const server = clean(b.server, 64)
      const player = clean(b.player, 64)
      const body = clean(b.body, 2000)
      if (!server || !player || !body) return c.json({ error: { code: 'invalid', message: 'A note needs a player and some text.' } }, 400)
      await c.panel.servers.get(server)
      const [note] = await c.db.query<Note>('insert into notes (server, player, body, author) values ($1, $2, $3, $4) returning *', [server, player, body, c.user?.username ?? 'someone'])
      const hook = await c.settings.get<string>('webhook')
      if (hook?.startsWith('https://discord.com/api/webhooks/')) c.fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: `${note!.author} on ${player}: ${body}` }) }).catch((e) => c.log.warn('webhook failed', e))
      return c.json(note, 201)
    })

    r.delete('/notes/:id', async (c) => {
      const id = Number(c.param('id'))
      if (!Number.isInteger(id)) return c.json({ error: { code: 'invalid', message: 'Unknown note.' } }, 400)
      const [note] = await c.db.query<Note>('select * from notes where id = $1', [id])
      if (!note) return c.json({ error: { code: 'not_found', message: 'That note is gone.' } }, 404)
      await c.panel.servers.get(note.server)
      await c.db.query('delete from notes where id = $1', [id])
      return c.json({ ok: true })
    })
  },

  jobs: [
    {
      id: 'cleanup',
      every: '1d',
      run: async (ctx) => {
        const days = Number((await ctx.settings.get<number>('keep')) ?? 365)
        await ctx.db.query(`delete from notes where at < now() - ($1 || ' days')::interval`, [String(days)])
      },
    },
  ],
})
