import fs from 'fs'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]))
const sb = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_KEY)

const [arquivo, ...flags] = process.argv.slice(2)
const aplicar = flags.includes('--apply')
const { contas, recorrentes = [], formas = {} } = JSON.parse(fs.readFileSync(arquivo, 'utf8'))

const { data: cm } = await sb.from('clinica_master').select('admin_id').limit(1).single()
const clinicaId = cm.admin_id

const TIPO = { fixedCost: 'fixo', variableCost: 'variavel', investment: 'investimento' }
const dia = a => a ? `${String(a).slice(0, 4)}-${String(a).slice(4, 6)}-${String(a).slice(6, 8)}` : null
const forma = id => formas[id] || null

const vistos = new Set()
const rows = []
for (const c of contas) {
  if (c.Future || !c.id || vistos.has(c.id)) continue
  vistos.add(c.id)
  const pago = c.EntryType === 'ACCOUNTS_PAYMENT'
  if (!pago && c.EntryType !== 'ACCOUNT_TO_PAY') continue
  rows.push({
    id: `cc_${c.id}`,
    clinica_id: clinicaId,
    nome: (c.PaidBookEntryDescription || c.Description || '').replace(/^Pagamento de Conta:\s*/, ''),
    valor: c.Amount || 0,
    vencimento: pago ? dia(c.PaidBookEntryAtomicDate || c.AtomicDate) : dia(c.AtomicDate),
    pago,
    pago_em: pago ? dia(c.AtomicDate) : null,
    categoria: c.Category || '',
    tipo: TIPO[c.AP_Classification] || 'outros',
    competencia: c.AP_CompetenceMonth && c.AP_CompetenceMonth !== '-' ? c.AP_CompetenceMonth : null,
    forma_pagamento: forma(c.PaymentFormId || c.AP_PaymentForm),
    conta: c.AccountDescription || null,
    observacoes: c.Notes || null,
    origem: 'clinicorp',
    clinicorp_id: String(c.id),
  })
}

const recs = recorrentes.map(r => ({
  id: `cc_${r.id}`,
  clinica_id: clinicaId,
  nome: r.nome,
  valor: r.valor || 0,
  categoria: r.categoria || '',
  tipo: TIPO[r.classificacao] || 'outros',
  dia: r.dia,
  inicio: r.inicio,
  fim: r.fim || null,
  forma_pagamento: forma(r.formaId),
  conta: r.conta || null,
  ativo: r.ativo !== false,
  clinicorp_id: String(r.id),
}))

const porAno = rows.reduce((m, r) => ((m[r.vencimento?.slice(0, 4)] = (m[r.vencimento?.slice(0, 4)] || 0) + 1), m), {})
console.log('contas:', rows.length, 'pagas:', rows.filter(r => r.pago).length, 'em aberto:', rows.filter(r => !r.pago).length)
console.log('por ano:', porAno)
console.log('recorrentes:', recs.length)
console.log('sem forma de pagamento:', rows.filter(r => !r.forma_pagamento).length)

if (!aplicar) { console.log('\n(simulação — use --apply para gravar)'); process.exit(0) }

for (let i = 0; i < rows.length; i += 500) {
  const { error } = await sb.from('contas_pagar').upsert(rows.slice(i, i + 500), { onConflict: 'id' })
  if (error) throw error
}
if (recs.length) {
  const { error } = await sb.from('contas_recorrentes').upsert(recs, { onConflict: 'id' })
  if (error) throw error
}
console.log('gravado.')
