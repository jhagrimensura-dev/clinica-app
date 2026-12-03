// Uso: node scripts/import-clinicorp-alertas.mjs <clinicorp_alertas.json> [--apply]
// Reimportável: atualiza os alertas vindos do Clinicorp e remove os que sumiram de lá.
import fs from 'node:fs'

const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^"|"$/g, '')]))
const URL_ = env.SUPABASE_URL, KEY = env.SUPABASE_SERVICE_KEY
const CLINICA_ID = '0154f340-c20f-402d-9dbf-db1b3099dc7a'
const [file, flag] = process.argv.slice(2)
const APPLY = flag === '--apply'
if (!file) { console.error('informe o arquivo json'); process.exit(1) }

const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }
const api = async (path, opts = {}) => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...opts, headers: { ...H, ...(opts.headers || {}) } })
  const t = await r.text()
  if (!r.ok) throw new Error(`${r.status} ${path}: ${t}`)
  return t ? JSON.parse(t) : null
}
const getAll = async (path) => {
  const out = []
  for (let from = 0; ; from += 1000) {
    const rows = await api(path, { headers: { Range: `${from}-${from + 999}` } })
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}

const iso = a => { const s = String(a); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` }
const itens = JSON.parse(fs.readFileSync(file, 'utf8'))
const pacs = await getAll(`pacientes?select=id,clinicorp_id,whatsapp&clinica_id=eq.${CLINICA_ID}&clinicorp_id=not.is.null`)
const porCc = new Map(pacs.map(p => [String(p.clinicorp_id), p]))

let semPaciente = 0
const rows = itens.filter(a => a.AtomicDate).map(a => {
  const pac = porCc.get(String(a.Patient_PersonId))
  if (!pac) semPaciente++
  return {
    id: `cc_${a.id}`, clinica_id: CLINICA_ID, clinicorp_id: String(a.id), origem: 'clinicorp',
    paciente: (a.PatientName || '').trim(), paciente_id: pac?.id || null,
    telefone: a.Phone || pac?.whatsapp || '',
    profissional: 'Amanda Lima Silva',
    motivo: (a.Reason || '').trim() || null,
    retornar_em: a.ReturnDateDesc || 'SPECIFIC',
    data: iso(a.AtomicDate),
    obs: (a.Notes || '').trim() || null,
    status: 'pendente',
    criado_em: a.Inserted || undefined,
  }
})
console.log(`${rows.length} alertas · sem paciente vinculado: ${semPaciente}`)

const existentes = await getAll(`alertas_retorno?select=id&clinica_id=eq.${CLINICA_ID}&origem=eq.clinicorp&status=eq.pendente`)
const novos = new Set(rows.map(r => r.id))
const remover = existentes.map(e => e.id).filter(id => !novos.has(id))
console.log(`remover (sumiram do Clinicorp): ${remover.length}`)

if (APPLY) {
  await api('alertas_retorno?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) })
  for (let i = 0; i < remover.length; i += 100) {
    await api(`alertas_retorno?id=in.(${remover.slice(i, i + 100).map(encodeURIComponent).join(',')})`, { method: 'DELETE' })
  }
  console.log('gravado')
} else console.log('(simulação — use --apply)')
