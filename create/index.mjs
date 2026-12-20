#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { plugin, theme } from './templates.mjs'

const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)+$/

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(name)
  if (i === -1) return undefined
  const v = args[i + 1]
  args.splice(i, 2)
  return v
}

if (args.includes('-h') || args.includes('--help')) {
  console.log(`create-imperium-plugin [folder] [--theme] [--id you.name] [--name "Name"] [--author "You"]

Makes a folder with a working plugin (or theme) you can build, pack and install.`)
  process.exit(0)
}

const isTheme = args.includes('--theme') ? (args.splice(args.indexOf('--theme'), 1), true) : false
let id = flag('--id')
let name = flag('--name')
let author = flag('--author')
let folder = args.find((a) => !a.startsWith('-'))

const rl = process.stdin.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : null
const ask = async (q, fallback) => {
  if (!rl) return fallback
  const a = (await rl.question(`${q} (${fallback}) `)).trim()
  return a || fallback
}

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'my-plugin'

folder ??= await ask('Folder', isTheme ? 'my-theme' : 'my-plugin')
const slug = slugify(folder.split(/[\\/]/).pop())
name ??= await ask('Name', slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()))
author ??= await ask('Author', 'You')
id ??= await ask('Id, like yourname.plugin-name', `${slugify(author)}.${slug}`)
rl?.close()

if (!ID_RE.test(id) || id.length > 48) {
  console.error(`"${id}" is not a valid id. Use lowercase words with a dot, like acme.player-notes.`)
  process.exit(1)
}

const root = resolve(folder)
if (existsSync(root) && readdirSync(root).length) {
  console.error(`${root} already has files in it. Pick an empty folder.`)
  process.exit(1)
}

const files = (isTheme ? theme : plugin)({ id, name, slug, author })
for (const [path, body] of Object.entries(files)) {
  const full = join(root, path)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, body)
}

console.log(`
Made ${isTheme ? 'a theme' : 'a plugin'} in ${root}

  cd ${folder}
  bun install${isTheme ? '' : '\n  bun run build'}
  bun run pack

Then install the .imp file in Admin, ${isTheme ? 'Themes' : 'Plugins'}.
`)
