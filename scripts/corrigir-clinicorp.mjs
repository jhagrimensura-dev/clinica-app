// Corrige pacientes e orçamentos para ficarem iguais ao Clinicorp, usando os lotes já capturados.
// Uso: node scripts/corrigir-clinicorp.mjs <pasta-dos-lotes> [--apply]
import fs from 'node:fs'
import path from 'node:path'

const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^"|"$/g, '')]))
const URL_ = env.SUPABASE_URL, KEY = env.SUPABASE_SERVICE_KEY
const [dir, flag] = process.argv.slice(2)
const APPLY = flag === '--apply'
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }
const api = async (p, opts = {}) => {
  const r = await fetch(`${URL_}/rest/v1/${p}`, { ...opts, headers: { ...H, ...(opts.headers || {}) } })
  const t = await r.text()
  if (!r.ok) throw new Error(`${r.status} ${p}: ${t}`)
  return t ? JSON.parse(t) : null
}
const all = async (t, sel) => {
  let out = []
  for (let o = 0; ; o += 1000) { const r = await api(`${t}?select=${sel}&order=id&offset=${o}&limit=1000`); out = out.concat(r); if (r.length < 1000) break }
  return out
}
const sexo = s => s === 'F' ? 'Feminino' : s === 'M' ? 'Masculino' : ''

const cc = new Map()
for (const f of fs.readdirSync(dir).filter(f => /^clinicorp_lote_.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
  for (const p of (Array.isArray(d) ? d : d.pacientes)) { const g = p.get || p.search || {}; if (g.id) cc.set(String(g.id), g) }
}

const pacs = await all('pacientes', 'id,nome,whatsapp,nascimento,sexo,status,clinicorp_id')
let nPac = 0
for (const p of pacs) {
  const g = p.clinicorp_id && cc.get(p.clinicorp_id)
  if (!g) continue
  const novo = {
    nome: g.Name?.trim() || p.nome,
    whatsapp: g.MobilePhone || p.whatsapp,
    nascimento: g.BirthDate ? g.BirthDate.slice(0, 10) : p.nascimento,
    sexo: sexo(g.Sex) || p.sexo,
    status: g.Active === 'X' ? 'Ativo' : 'Inativo',
  }
  const mud = Object.fromEntries(Object.entries(novo).filter(([k, v]) => (v ?? '') !== (p[k] ?? '')))
  if (!Object.keys(mud).length) continue
  nPac++
  if (APPLY) await api(`pacientes?id=eq.${encodeURIComponent(p.id)}`, { method: 'PATCH', body: JSON.stringify(mud) })
}
console.log('pacientes corrigidos:', nPac)

const orcs = await all('paciente_orcamentos', 'id,data,valor,raw')
let nOrc = 0
for (const o of orcs) {
  const e = o.raw || {}
  const data = (e.Approved === 'X' && e.ApprovedDate) || e.CreateDate || e.Date || o.data
  const valor = e.Amount != null ? Math.round((e.Amount - (e.DiscountAmount || 0)) * 100) / 100 : o.valor
  const mud = {}
  if (data && new Date(data).getTime() !== new Date(o.data).getTime()) mud.data = data
  if (+valor !== +o.valor) mud.valor = valor
  if (!Object.keys(mud).length) continue
  nOrc++
  if (APPLY) await api(`paciente_orcamentos?id=eq.${o.id}`, { method: 'PATCH', body: JSON.stringify(mud) })
}
console.log('orçamentos corrigidos:', nOrc, APPLY ? '(gravado)' : '(simulação — use --apply)')
