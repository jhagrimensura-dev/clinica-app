// Uso: node scripts/import-clinicorp-agenda.mjs <agenda.json> [--apply]
// Reimportável: atualiza os itens do Clinicorp e remove os que sumiram de lá no período capturado.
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

const STATUS = {
  5634279634108416: '1-Confirmado', 4687605893955584: '2-Em espera', 5572188097216512: '3-Em atendimento',
  6119708514844672: '5-Atrasado', 6300881436278784: '6-Ligar', 5566573769654272: '7-Pendente produtos',
  5391293335732224: '8-Faltou',
}
const data = JSON.parse(fs.readFileSync(file, 'utf8'))
Object.assign(STATUS, data.lookups?.statusAgend || {})
const itens = data.itens || data
const status = id => id == null ? '' : (STATUS[id] || '4-Atendido')

const hhmm = t => { if (!t) return null; const [h, m] = String(t).split(':'); return `${h.padStart(2, '0')}:${(m || '00').padStart(2, '0')}` }
const iso = a => { const s = String(a); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` }
const minutos = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m }

const pacs = await getAll(`pacientes?select=id,clinicorp_id,whatsapp&clinica_id=eq.${CLINICA_ID}&clinicorp_id=not.is.null`)
const porCc = new Map(pacs.map(p => [String(p.clinicorp_id), p]))

const rows = []
let semPaciente = 0
for (const a of itens) {
  if (!a?.AtomicDate || a.Deleted === 'X') continue
  const ini = hhmm(a.fromTime), fim = hhmm(a.toTime)
  if (!ini) continue
  const dur = fim ? Math.max(15, minutos(fim) - minutos(ini)) : 30
  const base = {
    id: `cc_${a.id}`, clinica_id: CLINICA_ID, date: iso(a.AtomicDate), time: ini, hora_fim: fim, duracao: dur,
    origem: 'clinicorp', clinicorp_id: String(a.id),
  }
  if (a.Type === 'ASSIGN') {
    rows.push({ ...base, tipo: 'bloqueio', paciente: a.Name || 'FECHADO', procedimento: '', status: '', obs: a.Notes || null,
      profissional: null, categoria: null, categoria_cor: null, paciente_id: null, telefone: '', marcadores: [] })
    continue
  }
  const pac = porCc.get(String(a.Patient_PersonId))
  if (!pac) semPaciente++
  const sub = (a.SubAppointmentsList || [])[0]
  rows.push({
    ...base, tipo: 'consulta',
    paciente: (a.PatientName || '').trim(), paciente_id: pac?.id || null,
    telefone: a.MobilePhone || pac?.whatsapp || '',
    procedimento: (a.Procedures || '').trim(),
    status: status(a.StatusId),
    profissional: sub?.Name?.trim() || null,
    categoria: a.CategoryDescription?.trim() || null, categoria_cor: a.CategoryColor || null,
    obs: a.Notes || null,
    marcadores: (a.tags || []).map(t => ({ nome: (t.Name || '').trim(), cor: t.Color })),
  })
}

const datas = rows.map(r => r.date).sort()
const [ini, fim] = [data.de || datas[0], data.ate || datas[datas.length - 1]]
console.log(`${rows.length} itens (${rows.filter(r => r.tipo === 'bloqueio').length} bloqueios) de ${ini} a ${fim} · sem paciente vinculado: ${semPaciente}`)

const existentes = await getAll(`agendamentos?select=id&clinica_id=eq.${CLINICA_ID}&origem=eq.clinicorp&date=gte.${ini}&date=lte.${fim}`)
const novosIds = new Set(rows.map(r => r.id))
const remover = existentes.map(e => e.id).filter(id => !novosIds.has(id))
console.log(`remover (sumiram do Clinicorp): ${remover.length}`)

if (APPLY) {
  for (let i = 0; i < rows.length; i += 500) {
    await api('agendamentos?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 500)) })
    process.stdout.write(`\r${Math.min(i + 500, rows.length)}/${rows.length}`)
  }
  for (let i = 0; i < remover.length; i += 100) {
    await api(`agendamentos?id=in.(${remover.slice(i, i + 100).map(encodeURIComponent).join(',')})`, { method: 'DELETE' })
  }
  console.log('\ngravado')
} else console.log('(simulação — use --apply)')
