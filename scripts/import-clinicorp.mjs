// Uso: node scripts/import-clinicorp.mjs <arquivo.json> [--apply]
// Sem --apply só mostra o que faria.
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
const upsert = (table, rows, onConflict = 'id') => rows.length && api(`${table}?on_conflict=${onConflict}`, {
  method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows),
})

const STATUS_AGEND = {
  5634279634108416: '1-Confirmado', 4687605893955584: '2-Em espera', 5572188097216512: '3-Em atendimento',
  6119708514844672: '5-Atrasado', 6300881436278784: '6-Ligar', 5566573769654272: '7-Pendente produtos',
  5391293335732224: '8-Faltou',
}
const FORMAS = {
  4572298906959872: 'Transferência', 5369968716546048: 'Pix', 5637564006400000: 'Dinheiro',
  5659027300155392: 'Cartão de Débito', 5660689184063488: 'Boleto', 5685122447704064: 'Cartão de Crédito',
  5694126511095808: 'Cheque', 6141790238146560: 'Financiamento', 6393620754071553: 'Crédito do Paciente',
}

const data = JSON.parse(fs.readFileSync(file, 'utf8'))
const lookups = data.lookups || {}
Object.assign(STATUS_AGEND, lookups.statusAgend || {})
Object.assign(FORMAS, lookups.formas || {})
const pacientesIn = Array.isArray(data) ? data : data.pacientes

// statusId que não está no mapa: o único faltante na lista do Clinicorp é "4-Atendido"
const statusAgend = (a) => {
  if (a.deleted) return 'Excluído'
  if (a.canceled) return 'Desmarcado'
  if (a.statusId == null) return ''
  return STATUS_AGEND[a.statusId] || '4-Atendido'
}

const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const tel8 = s => (s || '').replace(/\D/g, '').slice(-8)
const sexo = s => s === 'F' ? 'Feminino' : s === 'M' ? 'Masculino' : ''
const civil = { MARRIED: 'Casado(a)', SINGLE: 'Solteiro(a)', DIVORCED: 'Divorciado(a)', WIDOWED: 'Viúvo(a)' }

const existentes = await api(`pacientes?select=id,nome,whatsapp,clinicorp_id&clinica_id=eq.${CLINICA_ID}&limit=5000`)
  .catch(async e => {
    if (!String(e).includes('clinicorp_id')) throw e
    console.error('⚠ Coluna clinicorp_id não existe ainda — rode supabase/migracao_clinicorp.sql primeiro')
    return api(`pacientes?select=id,nome,whatsapp&clinica_id=eq.${CLINICA_ID}&limit=5000`)
  })

const tot = { novos: 0, vinculados: 0, orc: 0, fin: 0, ag: 0 }
for (const p of pacientesIn) {
  const g = p.get || p.search || {}
  if (!g.id) { console.log("⚠ sem id:", p.nome); continue }
  const cid = String(g.id)
  const livre = e => !e.clinicorp_id || e.clinicorp_id === cid
  let alvo = existentes.find(e => e.clinicorp_id === cid)
    || existentes.find(e => livre(e) && norm(e.nome) === norm(g.Name))
    || existentes.find(e => livre(e) && tel8(e.whatsapp) && tel8(e.whatsapp) === tel8(g.MobilePhone) && norm(e.nome).split(' ')[0] === norm(g.Name).split(' ')[0])
  const pacId = alvo?.id || `pac_cc_${cid}`
  if (alvo) alvo.clinicorp_id = cid
  else existentes.push({ id: pacId, nome: g.Name, whatsapp: g.MobilePhone, clinicorp_id: cid })

  const cad = {
    id: pacId, clinica_id: CLINICA_ID, clinicorp_id: cid,
    prontuario: g.ClinicalRecordNumber ?? null,
    cpf: g.OtherDocumentId || null, rg: g.DocumentId || null,
    email: g.Email || g.LastValidEmail || null,
    estado_civil: civil[g.CivilStatus] || g.CivilStatus || null,
    profissao: g.Profession?.trim() || null,
    como_conheceu: [g.HowDidMeet, g.OthersSource].filter(Boolean).join(' — ').trim() || null,
    cep: g.CEP || g.Zip || null,
    endereco: [g.Address, g.AddressNumber].filter(Boolean).join(', ') || null,
    bairro: g.Neighborhood || null, cidade: g.City || null, estado: g.state || null,
  }
  Object.assign(cad, {
    nome: g.Name?.trim() || p.nome, whatsapp: g.MobilePhone || alvo?.whatsapp || '',
    status: g.Active === 'X' ? 'Ativo' : 'Inativo',
  })
  if (g.BirthDate || !alvo) cad.nascimento = g.BirthDate ? g.BirthDate.slice(0, 10) : ''
  if (g.Sex || !alvo) cad.sexo = sexo(g.Sex)
  if (!alvo) cad.anotacoes = ''

  const orcs = (p.list_estimates?.list || []).map(e => ({
    id: String(e.id), clinica_id: CLINICA_ID, paciente_id: pacId,
    data: (e.Approved === 'X' && e.ApprovedDate) || e.CreateDate || e.Date || null,
    status: e.Approved === 'X' ? 'Aprovado' : 'Em aberto',
    valor: e.Amount != null ? Math.round((e.Amount - (e.DiscountAmount || 0)) * 100) / 100 : null,
    procedimentos: (e.ProcedureList || []).map(x => ({ descricao: x.OperationDescription, valor: x.FinalAmount ?? x.Amount, sessao: x.Session, executado: x.Executed === 'X' })),
    responsavel: e.Treatment?.ApprovedByUserName?.trim() || null,
    raw: e,
  }))

  const fins = (p.list_payments?.list || []).map(f => {
    const itens = (f.Items || []).map(i => ({
      parcela: i.InstallmentNumber, valor: i.Amount, vencimento: i.DueDate, recebido_em: i.ReceivedDate,
      recebido: i.PaymentReceived === 'X', cancelado: i.Canceled === 'X', bandeira: i.CreditDebitCardFlag || null,
    }))
    return {
      id: String(f.id), clinica_id: CLINICA_ID, paciente_id: pacId,
      data: f.PaymentDate || f.PostDate || null,
      descricao: f.Description || null,
      valor: itens.filter(i => !i.cancelado).reduce((s, i) => s + (i.valor || 0), 0),
      forma_pagamento: FORMAS[f.PaymentForm_CharacteristicId] || null,
      parcelas: f.InstallmentsCount ?? itens.length,
      status: f.Canceled === 'X' ? 'Cancelado' : f.PaymentReceived === 'X' ? 'Recebido' : f.PaymentConfirmed === 'X' ? 'Confirmado' : 'Pendente',
      itens, raw: f,
    }
  })

  const ags = (p.appointments?.list || []).map(a => ({
    id: String(a.id), clinica_id: CLINICA_ID, paciente_id: pacId,
    data: a.atomicDate ? `${String(a.atomicDate).slice(0, 4)}-${String(a.atomicDate).slice(4, 6)}-${String(a.atomicDate).slice(6, 8)}` : null,
    hora_inicio: a.fromTime || null, hora_fim: a.toTime || null,
    status: statusAgend(a),
    profissional: a.professionalName?.trim() || null,
    procedimentos: (typeof a.procedures === 'string' ? a.procedures.trim() : '')
      || (a.selectedProcedures || []).map(x => x.description?.trim()).filter(Boolean).join(', ') || null,
    categoria: a.categoryDescription || null, categoria_cor: a.categoryColor || null,
    cancelado: !!(a.canceled || a.deleted), raw: a,
  }))

  console.log(`${alvo ? '↔ vincula' : '+ novo   '} ${g.Name} → ${pacId} | orç ${orcs.length} | fin ${fins.length} | agend ${ags.length}`)
  alvo ? tot.vinculados++ : tot.novos++
  tot.orc += orcs.length; tot.fin += fins.length; tot.ag += ags.length

  if (APPLY) {
    if (alvo) await api(`pacientes?id=eq.${encodeURIComponent(pacId)}`, { method: 'PATCH', body: JSON.stringify(cad) })
    else await upsert('pacientes', [cad])
    await upsert('paciente_orcamentos', orcs)
    await upsert('paciente_financeiro', fins)
    await upsert('paciente_agendamentos', ags)
  }
}
console.log('\nTotal:', tot, APPLY ? '(gravado)' : '(simulação — use --apply)')
