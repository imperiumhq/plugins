import type { Tokens } from '../client/protocol'

export const css = `
:root {
  color-scheme: light;
  --imp-shadow-quiet: 0 1px 2px rgb(23 23 23 / .12), 0 0 0 1px rgb(23 23 23 / .08);
  --imp-focus: color-mix(in srgb, var(--imp-accent) 55%, transparent);
  --imp-ease: cubic-bezier(.23, 1, .32, 1);
}
:root[data-mode="dark"] {
  color-scheme: dark;
  --imp-shadow-quiet: 0 0 0 .5px #3d3d38, 0 1px 0 #000;
}
* { box-sizing: border-box; }
html, body { margin: 0; background: transparent; overscroll-behavior: none; }
body {
  font: 400 13.5px/1.5 var(--imp-font);
  color: var(--imp-ink);
  -webkit-font-smoothing: antialiased;
  font-feature-settings: "ss01", "cv11";
}
#root { display: flow-root; }
h1, h2, h3 { margin: 0; font-weight: 600; text-wrap: balance; }
h1, .imp-h1 { font-size: 22px; line-height: 1.15; letter-spacing: -.035em; }
h2, .imp-h2 { font-size: 15px; line-height: 1.3; letter-spacing: -.02em; }
h3, .imp-h3 { font-size: 13.5px; letter-spacing: -.01em; }
p { margin: 0; text-wrap: pretty; }
a { color: var(--imp-accent); text-decoration: none; }
a:hover { color: var(--imp-accent-deep); }
code, .imp-mono { font-family: var(--imp-mono); font-size: 12.5px; }
::selection { background: var(--imp-accent-tint); }
:focus-visible { outline: 2px solid var(--imp-focus); outline-offset: 2px; }
* { scrollbar-color: var(--imp-edge) transparent; scrollbar-width: thin; }

.imp-muted { color: var(--imp-ink-2); }
.imp-small { font-size: 12.5px; }
.imp-stack { display: grid; gap: 12px; }
.imp-inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.imp-grow { flex: 1; min-width: 0; }

.imp-sheet {
  display: flow-root;
  background: var(--imp-surface);
  border-radius: var(--imp-r-card);
  box-shadow: 0 0 0 1px var(--imp-line);
}
.imp-sheet-head { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 16px; border-bottom: 1px solid var(--imp-line); }
.imp-sheet-body { padding: 16px; }
.imp-inset { background: var(--imp-inset); border-radius: var(--imp-r-inner); box-shadow: inset 0 0 0 1px var(--imp-line); }

.imp-list { display: grid; }
.imp-list > * + * { border-top: 1px solid var(--imp-line); }
.imp-row { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 10px 16px; }
.imp-row-title { font-weight: 500; }
.imp-row-sub { font-size: 12.5px; color: var(--imp-ink-2); }

.imp-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  height: 32px; padding: 0 12px; border: 0; border-radius: var(--imp-r-ctl);
  font: 500 13px/1 var(--imp-font); letter-spacing: -.005em; white-space: nowrap;
  color: var(--imp-ink); background: var(--imp-surface); box-shadow: var(--imp-shadow-quiet);
  cursor: pointer;
  transition: background-color .15s, color .15s, box-shadow .15s, transform .15s var(--imp-ease);
}
:root[data-mode="dark"] .imp-btn { background: #232321; }
.imp-btn:hover:not(:disabled) { background: var(--imp-inset); }
:root[data-mode="dark"] .imp-btn:hover:not(:disabled) { background: #2a2a28; }
.imp-btn:active:not(:disabled) { transform: scale(.97); }
.imp-btn:disabled { opacity: .45; cursor: default; }
.imp-btn-primary, :root[data-mode="dark"] .imp-btn-primary { color: #fff; background: var(--imp-accent); box-shadow: 0 0 0 1px var(--imp-surface), 0 1px 0 rgb(0 0 0 / .12); }
.imp-btn-primary:hover:not(:disabled), :root[data-mode="dark"] .imp-btn-primary:hover:not(:disabled) { background: var(--imp-accent-deep); }
.imp-btn-dark, :root[data-mode="dark"] .imp-btn-dark { color: var(--imp-surface); background: var(--imp-ink); box-shadow: 0 0 0 1px var(--imp-surface); }
.imp-btn-dark:hover:not(:disabled), :root[data-mode="dark"] .imp-btn-dark:hover:not(:disabled) { background: color-mix(in srgb, var(--imp-ink) 93%, var(--imp-surface)); }
.imp-btn-danger, :root[data-mode="dark"] .imp-btn-danger { color: #fff; background: var(--imp-bad); box-shadow: 0 0 0 1px var(--imp-surface); }
.imp-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--imp-bad) 88%, #000); }
.imp-btn-ghost, :root[data-mode="dark"] .imp-btn-ghost { background: transparent; box-shadow: none; color: var(--imp-ink-2); }
.imp-btn-ghost:hover:not(:disabled), :root[data-mode="dark"] .imp-btn-ghost:hover:not(:disabled) { color: var(--imp-ink); background: color-mix(in srgb, var(--imp-ink) 5%, transparent); }
.imp-icon-btn { width: 32px; padding: 0; }

.imp-field {
  display: block; width: 100%; height: 36px; padding: 0 11px;
  font: 400 13.5px/1.4 var(--imp-font); color: var(--imp-ink);
  background: var(--imp-inset); border: 0; border-radius: var(--imp-r-ctl);
  box-shadow: inset 0 0 0 1px var(--imp-line);
  transition: box-shadow .15s;
}
textarea.imp-field { height: auto; min-height: 84px; padding: 9px 11px; resize: vertical; }
.imp-field::placeholder { color: var(--imp-ink-3); }
.imp-field:focus { outline: none; box-shadow: inset 0 0 0 1px var(--imp-accent), 0 0 0 3px color-mix(in srgb, var(--imp-accent) 18%, transparent); }
.imp-label { display: grid; gap: 6px; font-size: 12.5px; color: var(--imp-ink-2); }

.imp-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--imp-ink-3); }
.imp-good { color: var(--imp-good); } .imp-warn { color: var(--imp-warn); } .imp-bad { color: var(--imp-bad); }

.imp-empty { display: grid; justify-items: center; gap: 4px; padding: 36px 20px; text-align: center; }
.imp-empty-title { font-weight: 500; }
.imp-empty-body { color: var(--imp-ink-2); font-size: 12.5px; max-width: 360px; }

.imp-spin { width: 15px; height: 15px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--imp-accent) 25%, transparent); border-top-color: var(--imp-accent); animation: imp-spin .7s linear infinite; }
@keyframes imp-spin { to { transform: rotate(360deg); } }

imp-toggle { display: inline-block; line-height: 0; }
imp-toggle button { position: relative; width: 34px; height: 20px; padding: 0; border: 0; border-radius: 999px; background: var(--imp-edge); cursor: pointer; transition: background-color .2s; }
imp-toggle[checked] button { background: var(--imp-accent); }
imp-toggle button::after { content: ""; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgb(0 0 0 / .25); transition: transform .2s var(--imp-ease); }
imp-toggle[checked] button::after { transform: translateX(14px); }

imp-select { position: relative; display: inline-block; min-width: 160px; }
imp-select > button { width: 100%; justify-content: space-between; }
imp-select [role="listbox"] {
  position: absolute; z-index: 10; left: 0; right: 0; top: calc(100% + 6px); margin: 0; padding: 4px; list-style: none;
  background: var(--imp-surface); border-radius: var(--imp-r-inner);
  box-shadow: 0 0 0 1px var(--imp-line), 0 12px 32px -12px rgb(0 0 0 / .25);
}
imp-select [role="option"] { padding: 7px 9px; border-radius: var(--imp-r-sm); cursor: pointer; }
imp-select [role="option"][aria-selected="true"] { color: var(--imp-accent); }
imp-select [role="option"]:hover, imp-select [role="option"].on { background: color-mix(in srgb, var(--imp-ink) 6%, transparent); }

@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation-duration: 0s !important; } }
`

export function tokenStyle(t: Tokens) {
  const lines = Object.entries(t.colors).map(([k, v]) => `--imp-${k}:${v}`)
  lines.push(`--imp-r-ctl:${t.radius.control}px`, `--imp-r-card:${t.radius.card}px`, `--imp-r-inner:${t.radius.inner}px`, `--imp-r-sm:${t.radius.small}px`)
  lines.push(`--imp-font:${t.font.sans}`, `--imp-mono:${t.font.mono}`)
  return lines
}

export function applyTokens(doc: Document, t: Tokens) {
  const root = doc.documentElement
  for (const line of tokenStyle(t)) {
    const i = line.indexOf(':')
    root.style.setProperty(line.slice(0, i), line.slice(i + 1))
  }
  root.dataset.mode = t.mode
}

export function scopedCss(scope: string) {
  const frames: string[] = []
  const body = css
    .replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, (m) => (frames.push(m), ''))
    .replace(/:root/g, ':scope')
    .replace(/(^|\n)body \{/g, '$1:scope {')
  return `${frames.join('\n')}\n@scope (${scope}) {\n${body}\n}`
}

export function installTrustedUi(doc: Document) {
  if (!doc.getElementById('imp-ui-kit')) {
    const s = doc.createElement('style')
    s.id = 'imp-ui-kit'
    s.textContent = scopedCss('.imp-kit')
    doc.head.append(s)
  }
  defineElements()
}

export function installUi(doc: Document) {
  if (doc.getElementById('imp-ui')) return
  const s = doc.createElement('style')
  s.id = 'imp-ui'
  s.textContent = css
  doc.head.prepend(s)
  defineElements()
}

export class ImpToggle extends HTMLElement {
  static observedAttributes = ['checked', 'disabled', 'label']
  #btn = document.createElement('button')
  connectedCallback() {
    if (!this.#btn.isConnected) {
      this.#btn.type = 'button'
      this.#btn.setAttribute('role', 'switch')
      this.#btn.addEventListener('click', () => {
        this.checked = !this.checked
        this.dispatchEvent(new Event('change', { bubbles: true }))
      })
      this.append(this.#btn)
    }
    this.sync()
  }
  attributeChangedCallback() {
    this.sync()
  }
  get checked() {
    return this.hasAttribute('checked')
  }
  set checked(v: boolean) {
    this.toggleAttribute('checked', v)
  }
  sync() {
    this.#btn.setAttribute('aria-checked', String(this.checked))
    this.#btn.disabled = this.hasAttribute('disabled')
    const l = this.getAttribute('label')
    if (l) this.#btn.setAttribute('aria-label', l)
  }
}

export type SelectOption = { value: string; label: string }

export class ImpSelect extends HTMLElement {
  static observedAttributes = ['value']
  #btn = document.createElement('button')
  #list = document.createElement('ul')
  #options: SelectOption[] = []
  #value = ''
  #active = 0
  connectedCallback() {
    if (this.#btn.isConnected) return
    this.#btn.type = 'button'
    this.#btn.className = 'imp-btn'
    this.#btn.setAttribute('aria-haspopup', 'listbox')
    this.#list.setAttribute('role', 'listbox')
    this.#list.hidden = true
    this.#btn.addEventListener('click', () => this.toggle())
    this.#btn.addEventListener('keydown', (e) => this.key(e))
    this.#list.addEventListener('click', (e) => {
      const li = (e.target as HTMLElement).closest('[role="option"]') as HTMLElement | null
      if (li) this.pick(li.dataset.value ?? '')
    })
    document.addEventListener('pointerdown', (e) => !this.contains(e.target as Node) && this.close())
    this.append(this.#btn, this.#list)
    if (!this.#options.length) {
      try {
        this.#options = JSON.parse(this.getAttribute('options') ?? '[]') as SelectOption[]
      } catch {
        this.#options = []
      }
      this.#value = this.getAttribute('value') ?? this.#options[0]?.value ?? ''
    }
    this.render()
  }
  attributeChangedCallback(_: string, __: string | null, v: string | null) {
    if (v === null || v === this.#value) return
    this.#value = v
    this.render()
  }
  set options(v: SelectOption[]) {
    this.#options = v
    if (!v.some((o) => o.value === this.#value)) this.#value = v[0]?.value ?? ''
    this.render()
  }
  get options() {
    return this.#options
  }
  get value() {
    return this.#value
  }
  set value(v: string) {
    this.#value = v
    this.render()
  }
  toggle() {
    if (this.#list.hidden) {
      this.#active = Math.max(0, this.#options.findIndex((o) => o.value === this.#value))
      this.#list.hidden = false
      this.render()
    } else this.close()
  }
  close() {
    if (this.#list.hidden) return
    this.#list.hidden = true
    this.render()
  }
  pick(v: string) {
    this.#value = v
    this.close()
    this.render()
    this.dispatchEvent(new Event('change', { bubbles: true }))
    this.#btn.focus()
  }
  key(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (this.#list.hidden) return this.toggle()
      this.#active = (this.#active + (e.key === 'ArrowDown' ? 1 : -1) + this.#options.length) % this.#options.length
      this.render()
    } else if (e.key === 'Enter' && !this.#list.hidden) {
      e.preventDefault()
      const o = this.#options[this.#active]
      if (o) this.pick(o.value)
    } else if (e.key === 'Escape') this.close()
  }
  render() {
    const cur = this.#options.find((o) => o.value === this.#value)
    this.#btn.textContent = cur?.label ?? 'Choose'
    this.#btn.setAttribute('aria-expanded', String(!this.#list.hidden))
    this.#list.replaceChildren(
      ...this.#options.map((o, i) => {
        const li = document.createElement('li')
        li.setAttribute('role', 'option')
        li.dataset.value = o.value
        li.textContent = o.label
        li.setAttribute('aria-selected', String(o.value === this.#value))
        if (i === this.#active) li.classList.add('on')
        return li
      }),
    )
  }
}

export class ImpEmpty extends HTMLElement {
  connectedCallback() {
    this.classList.add('imp-empty')
    if (this.childElementCount) return
    const t = document.createElement('div')
    t.className = 'imp-empty-title'
    t.textContent = this.getAttribute('heading') ?? ''
    const b = document.createElement('div')
    b.className = 'imp-empty-body'
    b.textContent = this.getAttribute('body') ?? ''
    this.append(t, b)
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'imp-toggle': ImpToggle
    'imp-select': ImpSelect
    'imp-empty': ImpEmpty
  }
}

export function defineElements() {
  const reg = (name: string, c: CustomElementConstructor) => customElements.get(name) || customElements.define(name, c)
  reg('imp-toggle', ImpToggle)
  reg('imp-select', ImpSelect)
  reg('imp-empty', ImpEmpty)
}

type Kid = Node | string | null | false | undefined
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener)
    else if (k === 'class') el.className = String(v)
    else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k)
  return el
}
