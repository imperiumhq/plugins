const json = (v) => `${JSON.stringify(v, null, 2)}\n`

const icon = (color) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${color}"/><path d="M11 10h10M11 16h10M11 22h6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>\n`

export function plugin({ id, name, slug, author }) {
  return {
    'imperium.json': json({
      id,
      name,
      version: '0.1.0',
      kind: 'plugin',
      engine: '>=0.5.0-beta.2',
      author: { name: author },
      description: `${name} for Imperium.`,
      icon: 'icon.svg',
      permissions: ['ui.server', 'servers.read', 'storage', 'routes'],
      network: [],
      client: 'dist/client.js',
      server: 'dist/server.js',
      settings: [{ key: 'greeting', type: 'text', label: 'Greeting', description: 'Shown at the top of the page.', default: 'Hello from your plugin' }],
    }),
    'package.json': json({
      name: slug,
      private: true,
      type: 'module',
      scripts: {
        build: 'bun build src/client.ts --target browser --format esm --minify --outfile dist/client.js && bun build src/server.ts --target bun --format esm --outfile dist/server.js',
        check: 'tsc --noEmit',
        validate: 'imperium-plugin validate .',
        pack: 'bun run build && imperium-plugin pack .',
      },
      devDependencies: { '@imperiumpanel/sdk': '^0.4.0', '@imperiumpanel/plugin-cli': '^0.1.0', typescript: '^5.6.0' },
    }),
    'tsconfig.json': json({
      compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', strict: true, lib: ['ES2023', 'DOM', 'DOM.Iterable'], types: [], skipLibCheck: true, noEmit: true },
      include: ['src'],
    }),
    '.gitignore': 'node_modules\ndist\n*.imp\n*.imp.sig\n*.pem\n',
    'icon.svg': icon('#2563ff'),
    'src/client.ts': `import { imperium } from '@imperiumpanel/sdk'
import { h } from '@imperiumpanel/sdk/ui'

type Visit = { at: string; by: string }

imperium.sidebar.add({ id: 'home', label: '${name}', icon: 'plugins', area: 'server', page: 'home' })

imperium.pages.add({
  id: 'home',
  area: 'server',
  title: '${name}',
  render: async (root, ctx) => {
    const settings = await imperium.settings.values()
    const server = ctx.server?.id ?? ''
    const list = h('div', { class: 'imp-list' })
    const draw = (visits: Visit[]) =>
      list.replaceChildren(
        ...(visits.length
          ? visits.map((v) => h('div', { class: 'imp-row' }, h('div', { class: 'imp-grow' }, h('div', { class: 'imp-row-title' }, v.by), h('div', { class: 'imp-row-sub' }, new Date(v.at).toLocaleString()))))
          : [h('imp-empty', { heading: 'Nobody yet', body: 'Press the button to say hello.' })]),
      )
    const hello = h(
      'button',
      {
        class: 'imp-btn imp-btn-primary',
        onclick: async () => {
          draw(await imperium.fetch<Visit[]>('/visits', { method: 'POST', body: { server } }))
          imperium.toast({ text: 'Said hello', tone: 'good' })
        },
      },
      'Say hello',
    )
    root.append(
      h(
        'div',
        { class: 'imp-stack' },
        h('h1', {}, String(settings.greeting ?? '${name}')),
        h('p', { class: 'imp-muted' }, \`You are on \${ctx.server?.name ?? 'no server'}.\`),
        h('div', { class: 'imp-sheet' }, h('div', { class: 'imp-sheet-head' }, h('h2', {}, 'Recent visits'), hello), list),
      ),
    )
    draw(await imperium.fetch<Visit[]>('/visits', { query: { server } }))
  },
})
`,
    'src/server.ts': `import { definePlugin } from '@imperiumpanel/sdk/server'

type Visit = { at: string; by: string }

export default definePlugin({
  routes(r) {
    r.get('/visits', async (c) => {
      const server = c.query('server') ?? ''
      return c.json((await c.kv.get<Visit[]>(\`visits:\${server}\`)) ?? [])
    })
    r.post('/visits', async (c) => {
      const { server } = await c.req.json<{ server?: string }>()
      if (!server) return c.json({ error: { code: 'invalid', message: 'Open a server first.' } }, 400)
      await c.panel.servers.get(server)
      const key = \`visits:\${server}\`
      const visits = [{ at: new Date().toISOString(), by: c.user?.username ?? 'someone' }, ...((await c.kv.get<Visit[]>(key)) ?? [])].slice(0, 20)
      await c.kv.set(key, visits)
      return c.json(visits)
    })
  },
})
`,
    'README.md': `# ${name}

An Imperium plugin.

\`\`\`sh
bun install
bun run build
bun run validate
bun run pack
\`\`\`

Then open your panel, go to Admin, Plugins, Install plugin, and pick \`${id}-0.1.0.imp\`.
`,
  }
}

export function theme({ id, name, slug, author }) {
  return {
    'imperium.json': json({
      id,
      name,
      version: '0.1.0',
      kind: 'theme',
      engine: '>=0.5.0-beta.2',
      author: { name: author },
      description: `${name} for Imperium.`,
      icon: 'logo.svg',
      tweaks: { radius: 'round' },
      tokens: {
        light: { accent: '#0f9d76', 'accent-deep': '#0b7a5c', 'accent-tint': '#e3f6ef' },
        dark: { accent: '#34d3a0', 'accent-deep': '#7fe8c5', 'accent-tint': '#0f2b22' },
      },
      fonts: [],
      css: 'theme.css',
      logo: 'logo.svg',
    }),
    'package.json': json({
      name: slug,
      private: true,
      type: 'module',
      scripts: { validate: 'imperium-plugin validate .', pack: 'imperium-plugin pack .' },
      devDependencies: { '@imperiumpanel/plugin-cli': '^0.1.0' },
    }),
    '.gitignore': 'node_modules\n*.imp\n*.imp.sig\n*.pem\n',
    'logo.svg': icon('#0f9d76'),
    'theme.css': `.sheet {\n  box-shadow: 0 0 0 1px var(--color-line);\n}\n`,
    'README.md': `# ${name}

An Imperium theme.

\`\`\`sh
bun install
bun run validate
bun run pack
\`\`\`

Then open your panel, go to Admin, Themes, Install theme, and pick \`${id}-0.1.0.imp\`.
`,
  }
}
