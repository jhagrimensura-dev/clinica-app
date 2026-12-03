import { useState, useMemo, useEffect } from 'react'
import { useVendas } from '../context/VendasContext'
import { useLeads } from '../context/LeadsContext'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { calcConversaoComercial } from '../lib/conversaoComercial'

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

const SALARIO_BASE_DEFAULT = 3000

// Bônus semanal — acumulam dentro da mesma semana
const TIERS_SEMANA = [
  { label: 'Aceitável', meta: 45000, bonus: 50 },
  { label: 'Ideal',     meta: 50000, bonus: 100 },
  { label: 'Super Meta',meta: 55000, bonus: 150 },
]

// Bônus mensal — acumulam
const TIERS_MES = [
  { label: 'Aceitável', meta: 180000, bonus: 300 },
  { label: 'Ideal',     meta: 200000, bonus: 500 },
  { label: 'Super Meta',meta: 217800, bonus: 800 },
]


const fmt = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const parseMoney = (s) => parseFloat((s || '0').replace(/\./g, '').replace(',', '.')) || 0

function calcBonusAcum(valor, tiers) {
  const hit = [...tiers].reverse().find(t => valor >= t.meta)
  return hit ? hit.bonus : 0
}

function calcConversao(taxa, valorConsultas) {
  if (taxa < 10)  return 0
  if (taxa < 15)  return valorConsultas * 0.10
  if (taxa <= 20) return valorConsultas * 0.15
  return valorConsultas * 0.20
}

// taxa = agendou/total; feitos = vendeu (procedimento realizado)
function calcBonusRecorrencia(total, agendados, feitos) {
  if (total === 0) return 0
  const taxa = (agendados / total) * 100
  if (taxa > 15) return feitos * 20
  if (taxa > 10) return feitos * 15
  return 0
}

function MoneyInput({ value, onChange, placeholder = 'R$ 0,00' }) {
  const [raw, setRaw] = useState(value ? Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '')

  useEffect(() => {
    // só sincroniza quando o valor externo difere do que está no campo
    if (parseMoney(raw) !== (value || 0)) {
      setRaw(value ? Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '')
    }
  }, [value])

  const handleChange = (e) => {
    const s = e.target.value.replace(/[^\d,]/g, '')
    setRaw(s)
    onChange(parseMoney(s))
  }
  return (
    <input
      value={raw}
      onChange={handleChange}
      placeholder={placeholder}
      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-brand-300 bg-white"
    />
  )
}

function TierBadge({ valor, tiers }) {
  const idx = tiers.map(t => valor >= t.meta).lastIndexOf(true)
  if (idx < 0) return null
  const hit = tiers[idx]
  const color = idx === 2 ? 'bg-purple-100 text-purple-700' : idx === 1 ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
  return <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${color}`}>{hit.label}</span>
}

function BonusLine({ label, valor, destaque }) {
  return (
    <div className={`flex justify-between items-center py-2 ${destaque ? 'border-t-2 border-brand-200 mt-1 pt-3' : 'border-t border-gray-100'}`}>
      <span className={`text-sm ${destaque ? 'font-bold text-gray-900' : 'text-gray-600'}`}>{label}</span>
      <span className={`text-sm font-bold ${destaque ? 'text-brand-600 text-lg' : valor > 0 ? 'text-green-600' : 'text-gray-400'}`}>{fmt(valor)}</span>
    </div>
  )
}

const COLABORADORAS = ['Fernanda', 'Adriele']

const STORAGE_KEY = (mes, ano, nome) => `colaboradoras_${nome}_${ano}_${mes}`

function loadData(mes, ano, nome) {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY(mes, ano, nome)) || 'null') } catch { return null }
}
function saveData(mes, ano, nome, data) {
  localStorage.setItem(STORAGE_KEY(mes, ano, nome), JSON.stringify(data))
}

const defaultState = () => ({
  salarioBase: SALARIO_BASE_DEFAULT,
  semanas: [0, 0, 0, 0],
  fatMensal: 0,
  totalLeads: 0,
  leadsConvertidos: 0,
  valorConsultas: 0,
  totalRecorrentes: 0,
  recorrentesAgendados: 0,
  recorrentesFeitos: 0,
  tiers: {
    semana: TIERS_SEMANA.map(t => ({ ...t })),
    mes:    TIERS_MES.map(t => ({ ...t })),
  },
})

// Retorna qual semana do mês (1–4) um dia pertence
function semanaDoMes(dia) {
  if (dia <= 7)  return 0
  if (dia <= 14) return 1
  if (dia <= 21) return 2
  return 3
}

function gerarCalendario(ano, mes) {
  const primeiroDia = new Date(ano, mes, 1).getDay()
  const diasNoMes = new Date(ano, mes + 1, 0).getDate()
  const diasMesAnterior = new Date(ano, mes, 0).getDate()
  const semanas = []
  let semana = []
  for (let i = primeiroDia - 1; i >= 0; i--) semana.push({ dia: diasMesAnterior - i, mes: 'ant' })
  for (let dia = 1; dia <= diasNoMes; dia++) {
    semana.push({ dia })
    if (semana.length === 7) { semanas.push(semana); semana = [] }
  }
  if (semana.length > 0) {
    let prox = 1
    while (semana.length < 7) semana.push({ dia: prox++, mes: 'prox' })
    semanas.push(semana)
  }
  return semanas
}

export default function Colaboradoras() {
  const { lancamentos } = useVendas()
  const { getLeadsPorOrigem } = useLeads()
  const { clinicaId } = useAuth()
  const hoje = new Date()
  const [mes, setMes] = useState(hoje.getMonth())
  const [ano, setAno] = useState(hoje.getFullYear())
  const [planilhaNovosRows, setPlanilhaNovosRows] = useState([])
  const [planilhaFollowRows, setPlanilhaFollowRows] = useState([])
  const [planilhaRecRows, setPlanilhaRecRows] = useState([])
  const [metasMes, setMetasMes] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [activeTab, setActiveTab] = useState(COLABORADORAS[0])

  const [dados, setDados] = useState(() => loadData(hoje.getMonth(), hoje.getFullYear(), COLABORADORAS[0]) || defaultState())

  useEffect(() => {
    if (!clinicaId) return
    const monthStart = `${ano}-${String(mes + 1).padStart(2, '0')}-01`
    const nextMonth = mes === 11 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 2).padStart(2, '0')}-01`
    supabase.from('planilha_leads').select('origem, agendou, vendeu').eq('clinica_id', clinicaId).gte('data', monthStart).lt('data', nextMonth)
      .then(({ data }) => setPlanilhaNovosRows(data || []))
    supabase.from('planilha_followup').select('agendou, vendeu').eq('clinica_id', clinicaId).gte('data_followup', monthStart).lt('data_followup', nextMonth)
      .then(({ data }) => setPlanilhaFollowRows(data || []))
    supabase.from('planilha_recorrentes').select('agendou, vendeu').eq('clinica_id', clinicaId).gte('data', monthStart).lt('data', nextMonth)
      .then(({ data }) => setPlanilhaRecRows(data || []))
    setMetasMes(null)
    supabase.from('clinica_metas').select('meta_valor, super_meta_valor, recorde_valor, dias_selecionados').eq('clinica_id', clinicaId).eq('ano', ano).eq('mes', mes).maybeSingle()
      .then(({ data }) => setMetasMes(data || null))
  }, [clinicaId, mes, ano])

  // Faturamento total do mês (todos os lançamentos, igual ao Dashboard)
  const fatTotalDoMes = useMemo(() => {
    const prefixo = `${ano}-${String(mes + 1).padStart(2, '0')}-`
    return lancamentos
      .filter(l => l.data?.startsWith(prefixo))
      .reduce((acc, l) => acc + (l.valorTratamento || 0) + (l.valorTaxa || 0), 0)
  }, [lancamentos, mes, ano])

  const temDadosConversao = planilhaNovosRows.length + planilhaFollowRows.length > 0
  const conv = calcConversaoComercial({ getLeadsPorOrigem, ano, mes, planilhaRows: planilhaNovosRows, followupRows: planilhaFollowRows })

  // Valor total de consultas do mês (valorTaxa)
  const valorConsultasDoMes = useMemo(() => {
    const prefixo = `${ano}-${String(mes + 1).padStart(2, '0')}-`
    return lancamentos
      .filter(l => l.data?.startsWith(prefixo))
      .reduce((acc, l) => acc + (l.valorTaxa || 0), 0)
  }, [lancamentos, mes, ano])

  // Vendas de pacientes novos agrupadas por semana do mês selecionado (agrupamento fixo)
  const vendasPorSemana = useMemo(() => {
    const totais = [0, 0, 0, 0]
    const prefixo = `${ano}-${String(mes + 1).padStart(2, '0')}-`
    lancamentos
      .filter(l => (l.tipo === 'Novo' || l.tipo === 'Novo Follow') && l.data?.startsWith(prefixo) && !l.tipo?.includes('Modelo'))
      .forEach(l => {
        const dia = parseInt(l.data.slice(8, 10), 10)
        const idx = semanaDoMes(dia)
        totais[idx] += (l.valorTratamento || 0)
      })
    return totais
  }, [lancamentos, mes, ano])

  // Semanas, dias e metas iguais ao "Resultado por Semana" da página Metas (do mês selecionado)
  const semanasMetas = useMemo(() => {
    const diasSel = new Set(metasMes?.dias_selecionados || [])
    if (diasSel.size === 0) return []
    const n = diasSel.size
    const metasMensais = [
      metasMes.meta_valor ?? 200000,
      metasMes.super_meta_valor ?? (metasMes.meta_valor ?? 200000) * 1.1,
      metasMes.recorde_valor ?? 142500,
    ]
    const prefixo = `${ano}-${String(mes + 1).padStart(2, '0')}-`
    const vendasPorDia = {}
    lancamentos
      .filter(l => l.data?.startsWith(prefixo) && l.tipo !== 'Paciente Modelo')
      .forEach(l => {
        const dia = parseInt(l.data.slice(8, 10), 10)
        vendasPorDia[dia] = (vendasPorDia[dia] || 0) + (l.valorTratamento || 0) + (l.valorTaxa || 0)
      })
    const out = []
    gerarCalendario(ano, mes).forEach((semana, si) => {
      const diasDaSemana = semana.map((d, di) => ({ ...d, di })).filter(d => !d.mes)
      const diasTrabalho = diasDaSemana.filter(d => diasSel.has(`${si}-${d.di}`))
      if (diasTrabalho.length === 0) return
      const k = diasTrabalho.length
      out.push({
        minDia: Math.min(...diasTrabalho.map(d => d.dia)),
        maxDia: Math.max(...diasTrabalho.map(d => d.dia)),
        dias: k,
        fat: diasDaSemana.reduce((acc, d) => acc + (vendasPorDia[d.dia] || 0), 0),
        metas: metasMensais.map(m => k * m / n),
      })
    })
    return out
  }, [lancamentos, mes, ano, metasMes])

  const trocarTab = (nome) => {
    setActiveTab(nome)
    setDados(loadData(mes, ano, nome) || defaultState())
    setRefreshKey(k => k + 1)
  }

  const trocarMes = (novoMes, novoAno) => {
    setMes(novoMes); setAno(novoAno)
    setDados(loadData(novoMes, novoAno, activeTab) || defaultState())
  }

  const navMes = (delta) => {
    let nm = mes + delta, na = ano
    if (nm < 0) { nm = 11; na-- } else if (nm > 11) { nm = 0; na++ }
    trocarMes(nm, na)
  }

  const tiersS = (dados.tiers?.semana || TIERS_SEMANA).map((t, j) => j === 2 && t.meta === 54450 ? { ...t, meta: 55000 } : t)
  const tiersMBase = dados.tiers?.mes || TIERS_MES
  const tiersM = metasMes
    ? (() => {
        const metaValor = metasMes.meta_valor ?? 200000
        const superMeta = metasMes.super_meta_valor ?? metaValor * 1.1
        const recordeValor = metasMes.recorde_valor ?? 142500
        return [metaValor, superMeta, recordeValor].map((meta, j) => ({ ...tiersMBase[j], meta }))
      })()
    : tiersMBase

  const update = (patch) => {
    const next = { ...dados, ...patch }
    setDados(next)
    saveData(mes, ano, activeTab, next)
  }

  const setTierMeta = (group, ti, field, val) => {
    const base = dados.tiers || { semana: TIERS_SEMANA.map(t=>({...t})), mes: TIERS_MES.map(t=>({...t})) }
    const updated = base[group].map((t, j) => j === ti ? { ...t, [field]: val } : t)
    update({ tiers: { ...base, [group]: updated } })
  }

  const setSemana = (i, v) => {
    const s = [...dados.semanas]; s[i] = v
    update({ semanas: s })
  }

  // Cálculos
  // Metas da semana = metas do mês (página Metas) ÷ dias de atendimento × dias da semana
  const tiersDaSemana = (i) => semanasMetas[i]
    ? tiersS.map((t, j) => ({ ...t, meta: semanasMetas[i].metas[j] }))
    : tiersS
  const bonusSemanas = dados.semanas.map((v, i) => calcBonusAcum(v, tiersDaSemana(i)))
  const totalBonusSemanas = bonusSemanas.reduce((a, b) => a + b, 0)
  const bonusMensal = calcBonusAcum(dados.fatMensal, tiersM)
  const taxaConversao = dados.taxaConversao != null
    ? dados.taxaConversao
    : dados.totalLeads > 0 ? (dados.leadsConvertidos / dados.totalLeads) * 100 : 0
  const bonusConversao = useMemo(() => calcConversao(taxaConversao, dados.valorConsultas), [taxaConversao, dados.valorConsultas])
  const taxaRecorrencia = (dados.totalRecorrentes || 0) > 0 ? ((dados.recorrentesAgendados || 0) / dados.totalRecorrentes) * 100 : 0
  const bonusRecorrencia = useMemo(() => calcBonusRecorrencia(dados.totalRecorrentes || 0, dados.recorrentesAgendados || 0, dados.recorrentesFeitos || 0), [dados.totalRecorrentes, dados.recorrentesAgendados, dados.recorrentesFeitos])
  const salarioBase = dados.salarioBase ?? SALARIO_BASE_DEFAULT
  const totalFinal = salarioBase + totalBonusSemanas + bonusMensal + bonusConversao + bonusRecorrencia

  return (
    <div className="p-3 sm:p-6 space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">👩‍💼 Colaboradoras</h1>
          <p className="text-sm text-gray-400 mt-1">Cálculo de bonificação mensal</p>
        </div>
        {/* Navegação de mês */}
        <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-4 py-2 shadow-sm">
          <button onClick={() => navMes(-1)} className="w-6 h-6 flex items-center justify-center text-gray-400 hover:text-gray-600 text-lg">‹</button>
          <span className="text-sm font-bold text-gray-700 min-w-[130px] text-center">{MESES[mes]} {ano}</span>
          <button onClick={() => navMes(1)} className="w-6 h-6 flex items-center justify-center text-gray-400 hover:text-gray-600 text-lg">›</button>
        </div>
      </div>

      {/* Tabs de colaboradoras */}
      <div className="flex gap-2">
        {COLABORADORAS.map(nome => (
          <button
            key={nome}
            onClick={() => trocarTab(nome)}
            className={`px-5 py-2 rounded-xl text-sm font-semibold border transition-colors ${
              activeTab === nome
                ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                : 'bg-white text-gray-500 border-gray-200 hover:border-brand-300 hover:text-brand-600'
            }`}
          >
            {nome}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna esquerda: inputs */}
        <div className="lg:col-span-2 space-y-5">

          {/* Semanas — apenas Fernanda */}
          {activeTab !== 'Adriele' && <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-gray-700">Bônus Semanais</h2>
              <button
                onClick={() => {
                  const semanas = semanasMetas.length > 0
                    ? semanasMetas.map(sm => sm.fat)
                    : [...vendasPorSemana]
                  const next = { ...dados, semanas }
                  setDados(next)
                  saveData(mes, ano, activeTab, next)
                  setRefreshKey(k => k + 1)
                }}
                className="flex items-center gap-1.5 text-xs font-semibold text-brand-600 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-3 py-1.5 rounded-xl transition-colors"
              >
                <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 fill-current"><path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd"/></svg>
                Puxar do sistema
              </button>
            </div>
            {semanasMetas.some(sm => sm.fat > 0) && (
              <div className="flex items-center gap-2 bg-green-50 border border-green-100 rounded-xl px-3 py-2 mb-3 text-xs text-green-700">
                <span>✓</span>
                <span>Encontrado <strong>{fmt(semanasMetas.reduce((a, sm) => a + sm.fat, 0))}</strong> em faturamento total em {MESES[mes]} ({semanasMetas.length} semanas, igual à página Metas). Clique em "Puxar do sistema" para preencher.</span>
              </div>
            )}
            <div className="space-y-2">
              {dados.semanas.map((v, i) => {
                const tiers = tiersDaSemana(i)
                const sm = semanasMetas[i]
                const pct = Math.min(100, tiers[2].meta > 0 ? (v / tiers[2].meta) * 100 : 0)
                return (
                  <div key={i} className="rounded-xl border border-gray-100 bg-gray-50/50 px-3 py-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-16 flex-shrink-0">
                        <p className="text-xs font-bold text-gray-600">Semana {i + 1}</p>
                        {sm && <p className="text-[9px] text-gray-400">{String(sm.minDia).padStart(2, '0')}–{String(sm.maxDia).padStart(2, '0')} · {sm.dias}d</p>}
                      </div>
                      <div className="w-36 flex-shrink-0">
                        <MoneyInput key={`s${i}-${refreshKey}`} value={v} onChange={val => setSemana(i, val)} />
                      </div>
                      <div className="flex gap-1 flex-1">
                        {tiers.map(t => {
                          const atingida = v >= t.meta
                          return (
                            <div key={t.label} className={`flex-1 text-center rounded-lg px-1 py-1 border ${atingida ? 'bg-green-50 border-green-200' : 'bg-white border-gray-100'}`}>
                              <p className={`text-[9px] font-semibold leading-tight ${atingida ? 'text-green-600' : 'text-gray-400'}`}>{t.label === 'Super Meta' ? 'Super' : t.label}</p>
                              <p className={`text-[10px] font-bold ${atingida ? 'text-green-700' : 'text-gray-500'}`}>{(t.meta / 1000).toFixed(0)}k</p>
                            </div>
                          )
                        })}
                      </div>
                      <TierBadge valor={v} tiers={tiers} />
                      <span className={`text-sm font-bold w-16 text-right flex-shrink-0 ${bonusSemanas[i] > 0 ? 'text-green-600' : 'text-gray-300'}`}>+{fmt(bonusSemanas[i])}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 pl-[76px]">
                      <div className="flex-1 bg-gray-200 rounded-full h-1">
                        <div className="h-1 rounded-full bg-green-400 transition-all duration-300" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[9px] text-gray-400">{pct.toFixed(0)}%</span>
                    </div>
                  </div>
                )
              })}
            </div>
            {/* Metas editáveis semanais */}
            <div className="mt-4 pt-4 border-t border-gray-100">
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">Bônus por semana</p>
              <p className="text-[10px] text-gray-400 mb-2">Meta da semana = meta do mês (página Metas) ÷ dias de atendimento do mês × dias da semana.</p>
              <div className="grid grid-cols-3 gap-2">
                {tiersS.map((t, ti) => (
                  <div key={t.label} className="bg-gray-50 rounded-xl p-2 space-y-1">
                    <p className="text-[10px] text-gray-400 font-semibold">{t.label} · ritmo {fmt(tiersM[ti]?.meta || 0)}</p>
                    <MoneyInput value={t.bonus} onChange={val => setTierMeta('semana', ti, 'bonus', val)} />
                  </div>
                ))}
              </div>
            </div>
          </div>}

          {/* Meta Mensal */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-gray-700">Bônus Mensal</h2>
              {fatTotalDoMes > 0 && (
                <button onClick={() => update({ fatMensal: fatTotalDoMes })}
                  className="flex items-center gap-1.5 text-xs font-semibold text-brand-600 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-3 py-1.5 rounded-xl transition-colors">
                  <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 fill-current"><path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd"/></svg>
                  Puxar do sistema
                </button>
              )}
            </div>
            {fatTotalDoMes > 0 && (
              <div className="flex items-center gap-2 bg-green-50 border border-green-100 rounded-xl px-3 py-2 mb-3 text-xs text-green-700">
                <span>✓</span>
                <span>Encontrado <strong>{fmt(fatTotalDoMes)}</strong> em faturamento total em {MESES[mes]}.</span>
              </div>
            )}
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <label className="text-xs text-gray-500 mb-1 block">Faturamento total do mês</label>
                <MoneyInput value={dados.fatMensal} onChange={v => update({ fatMensal: v })} />
              </div>
              <div className="text-right flex-shrink-0">
                <TierBadge valor={dados.fatMensal} tiers={tiersM} />
                <p className={`text-lg font-bold mt-1 ${bonusMensal > 0 ? 'text-green-600' : 'text-gray-300'}`}>+{fmt(bonusMensal)}</p>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-gray-100">
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">Bônus por meta mensal</p>
              <p className="text-[10px] text-gray-400 mb-2">{metasMes ? 'As metas vêm da página Metas deste mês.' : 'Este mês ainda não tem metas na página Metas — usando os valores padrão.'}</p>
              <div className="grid grid-cols-3 gap-2">
                {tiersM.map((t, ti) => (
                  <div key={t.label} className="bg-gray-50 rounded-xl p-2 space-y-1">
                    <p className="text-[10px] text-gray-400 font-semibold">{t.label} · {fmt(t.meta)}</p>
                    <MoneyInput value={t.bonus} onChange={val => setTierMeta('mes', ti, 'bonus', val)} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Conversão — apenas Fernanda */}
          {activeTab !== 'Adriele' && <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-sm font-bold text-gray-700">Bônus por Conversão</h2>
              {temDadosConversao && (
                <button onClick={() => {
                    update({ taxaConversao: parseFloat(conv.convComercial), convNovos: parseFloat(conv.convNovos), convFollow: parseFloat(conv.convFollow), valorConsultas: valorConsultasDoMes })
                    setRefreshKey(k => k + 1)
                  }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-brand-600 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-3 py-1.5 rounded-xl transition-colors">
                  <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 fill-current"><path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd"/></svg>
                  Puxar do sistema
                </button>
              )}
            </div>
            {temDadosConversao && (
              <div className="flex items-center gap-2 bg-green-50 border border-green-100 rounded-xl px-3 py-2 mb-3 text-xs text-green-700">
                <span>✓</span>
                <span>Dashboard de {MESES[mes]}: Novos + Indicação <strong>{conv.convNovos}%</strong> + Follow <strong>{conv.convFollow}%</strong> = <strong>{conv.convComercial}%</strong>.</span>
              </div>
            )}
            <p className="text-xs text-gray-400 mb-4">Taxa de conversão do Dashboard (Novos + Follow + Indicação) × valor das consultas</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Conversão Novos + Indicação (%)</label>
                <input type="number" step="0.1" value={dados.convNovos ?? ''} onChange={e => { const v = Number(e.target.value); update({ convNovos: v, taxaConversao: v + (dados.convFollow || 0) }) }}
                  placeholder="0" className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-brand-300" />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Conversão Follow (%)</label>
                <input type="number" step="0.1" value={dados.convFollow ?? ''} onChange={e => { const v = Number(e.target.value); update({ convFollow: v, taxaConversao: (dados.convNovos || 0) + v }) }}
                  placeholder="0" className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-brand-300" />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Valor das consultas</label>
                <MoneyInput key={`vc-${refreshKey}`} value={dados.valorConsultas} onChange={v => update({ valorConsultas: v })} />
                {valorConsultasDoMes > 0 && (
                  <button onClick={() => update({ valorConsultas: valorConsultasDoMes })}
                    className="mt-1 text-[10px] font-semibold text-brand-600 hover:text-brand-700">
                    ✓ Sistema: {fmt(valorConsultasDoMes)} — puxar
                  </button>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600">Taxa de conversão:</span>
                <span className={`text-lg font-bold ${taxaConversao > 20 ? 'text-purple-600' : taxaConversao >= 15 ? 'text-blue-600' : taxaConversao >= 10 ? 'text-green-600' : 'text-gray-400'}`}>
                  {taxaConversao.toFixed(1)}%
                </span>
                {taxaConversao >= 10 && (
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${taxaConversao > 20 ? 'bg-purple-100 text-purple-700' : taxaConversao >= 15 ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>
                    {taxaConversao > 20 ? '20% das consultas' : taxaConversao >= 15 ? '15% das consultas' : '10% das consultas'}
                  </span>
                )}
              </div>
              <span className={`text-lg font-bold ${bonusConversao > 0 ? 'text-green-600' : 'text-gray-300'}`}>+{fmt(bonusConversao)}</span>
            </div>
            {/* Tabela de referência */}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {[
                { range: '0 – 10%', pct: 0, cor: 'text-gray-400' },
                { range: '10 – 15%', pct: 10, cor: 'text-green-600' },
                { range: '15 – 20%', pct: 15, cor: 'text-blue-600' },
                { range: '> 20%', pct: 20, cor: 'text-purple-600' },
              ].map(r => (
                <div key={r.range} className="text-center bg-gray-50 rounded-xl p-2">
                  <p className="text-[10px] text-gray-400 font-semibold">{r.range}</p>
                  <p className={`text-xs font-bold ${r.cor}`}>{r.pct === 0 ? 'Sem bônus' : `${r.pct}% consultas`}</p>
                </div>
              ))}
            </div>
          </div>}

          {/* Recorrência — apenas Adriele */}
          {activeTab !== 'Fernanda' && <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-sm font-bold text-gray-700">Bônus Recorrência</h2>
              {planilhaRecRows.length > 0 && (
                <button onClick={() => {
                    update({
                      totalRecorrentes: planilhaRecRows.length,
                      recorrentesAgendados: planilhaRecRows.filter(r => r.agendou === 'SIM' || r.agendou === 'AGENDOU MESMO MÊS' || r.agendou === 'AGENDOU MÊS ANTERIOR' || r.agendou === 'AGENDOU PRÓXIMO MÊS' || r.agendou === 'AGENDOU MÊS ESPECÍFICO' || r.agendou === true).length,
                      recorrentesFeitos: planilhaRecRows.filter(r => r.vendeu).length,
                    })
                    setRefreshKey(k => k + 1)
                  }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-brand-600 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-3 py-1.5 rounded-xl transition-colors">
                  <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 fill-current"><path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd"/></svg>
                  Puxar do sistema
                </button>
              )}
            </div>
            {planilhaRecRows.length > 0 && (
              <div className="flex items-center gap-2 bg-green-50 border border-green-100 rounded-xl px-3 py-2 mb-3 text-xs text-green-700">
                <span>✓</span>
                <span>Encontrado <strong>{planilhaRecRows.length} recorrentes</strong> em {MESES[mes]} — <strong>{planilhaRecRows.filter(r => r.agendou === 'SIM' || r.agendou === 'AGENDOU MESMO MÊS' || r.agendou === 'AGENDOU MÊS ANTERIOR' || r.agendou === 'AGENDOU PRÓXIMO MÊS' || r.agendou === 'AGENDOU MÊS ESPECÍFICO' || r.agendou === true).length} agendados</strong> (incl. outros meses), <strong>{planilhaRecRows.filter(r => r.vendeu).length} com procedimento feito</strong>.</span>
              </div>
            )}
            <p className="text-xs text-gray-400 mb-4">Taxa de agendamento define o valor; pagamento por procedimento feito</p>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Total recorrentes</label>
                <input type="number" value={dados.totalRecorrentes || ''} onChange={e => update({ totalRecorrentes: Number(e.target.value) })}
                  placeholder="0" className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-brand-300" />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                  Agendados
                  <span className="relative group">
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-100 text-blue-500 text-[10px] font-bold cursor-help leading-none border border-blue-200">?</span>
                    <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-64 bg-gray-800 text-white text-[10px] leading-snug rounded-lg px-3 py-2 opacity-0 group-hover:opacity-100 pointer-events-none z-50 shadow-lg transition-opacity">
                      Inclui agendamentos para <strong>outros meses</strong> (próximo mês e mês específico) além dos deste mês. Assim a taxa reflete todo o trabalho de contato feito, mesmo que o paciente venha em mês futuro. <strong>Procedimentos feitos</strong> conta apenas quem veio de fato.
                    </span>
                  </span>
                </label>
                <input type="number" value={dados.recorrentesAgendados || ''} onChange={e => update({ recorrentesAgendados: Number(e.target.value) })}
                  placeholder="0" className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-brand-300" />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Procedimentos feitos</label>
                <input type="number" value={dados.recorrentesFeitos || ''} onChange={e => update({ recorrentesFeitos: Number(e.target.value) })}
                  placeholder="0" className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-brand-300" />
              </div>
            </div>
            <div className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600">Taxa de agendamento:</span>
                <span className={`text-lg font-bold ${taxaRecorrencia > 15 ? 'text-blue-600' : taxaRecorrencia > 10 ? 'text-green-600' : 'text-gray-400'}`}>
                  {taxaRecorrencia.toFixed(1)}%
                </span>
                {taxaRecorrencia > 10 && (
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${taxaRecorrencia > 15 ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>
                    {taxaRecorrencia > 15 ? 'R$20/procedimento' : 'R$15/procedimento'}
                  </span>
                )}
              </div>
              <span className={`text-lg font-bold ${bonusRecorrencia > 0 ? 'text-green-600' : 'text-gray-300'}`}>+{fmt(bonusRecorrencia)}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { range: '0 – 10%', val: 0, cor: 'text-gray-400' },
                { range: '10 – 15%', val: 15, cor: 'text-green-600' },
                { range: '> 15%', val: 20, cor: 'text-blue-600' },
              ].map(r => (
                <div key={r.range} className="text-center bg-gray-50 rounded-xl p-2">
                  <p className="text-[10px] text-gray-400 font-semibold">{r.range}</p>
                  <p className={`text-xs font-bold ${r.cor}`}>{r.val === 0 ? 'Sem bônus' : `R$${r.val}/procedimento`}</p>
                </div>
              ))}
            </div>
          </div>}
        </div>

        {/* Coluna direita: resumo */}
        <div className="space-y-5">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sticky top-6">
            <h2 className="text-sm font-bold text-gray-700 mb-4">{activeTab} — {MESES[mes]}</h2>

            <div className="flex justify-between items-center py-2 border-t border-gray-100">
              <span className="text-sm text-gray-600">Salário base</span>
              <div className="w-32">
                <MoneyInput value={salarioBase} onChange={v => update({ salarioBase: v })} />
              </div>
            </div>

            {activeTab !== 'Adriele' && <div className="mt-1">
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mt-3 mb-1">Bônus semanais</p>
              {dados.semanas.map((v, i) => (
                <div key={i} className="flex justify-between items-center py-1">
                  <span className="text-xs text-gray-500">Semana {i + 1}</span>
                  <span className={`text-xs font-semibold ${bonusSemanas[i] > 0 ? 'text-green-600' : 'text-gray-300'}`}>+{fmt(bonusSemanas[i])}</span>
                </div>
              ))}
              <div className="flex justify-between items-center py-1 border-t border-dashed border-gray-200 mt-1">
                <span className="text-xs font-bold text-gray-600">Subtotal semanas</span>
                <span className="text-xs font-bold text-green-600">+{fmt(totalBonusSemanas)}</span>
              </div>
            </div>}

            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mt-3 mb-1">Bônus mensais</p>
            <BonusLine label="Meta mensal" valor={bonusMensal} />
            {activeTab !== 'Adriele' && <BonusLine label="Conversão" valor={bonusConversao} />}
            {activeTab !== 'Fernanda' && <BonusLine label="Recorrência" valor={bonusRecorrencia} />}

            <BonusLine label="Total a pagar" valor={totalFinal} destaque />

            {/* Breakdown visual */}
            <div className="mt-4 pt-4 border-t border-gray-100">
              {[
                { label: 'Base', valor: salarioBase, cor: 'bg-gray-300' },
                { label: 'Semanas', valor: totalBonusSemanas, cor: 'bg-blue-400' },
                { label: 'Mensal', valor: bonusMensal, cor: 'bg-purple-400' },
                { label: 'Conversão', valor: bonusConversao, cor: 'bg-amber-400' },
                { label: 'Rec.', valor: bonusRecorrencia, cor: 'bg-green-400' },
              ].filter(item => {
                if (activeTab === 'Adriele' && ['Semanas', 'Conversão'].includes(item.label)) return false
                if (activeTab === 'Fernanda' && item.label === 'Rec.') return false
                return true
              })
              .map(item => (
                <div key={item.label} className="flex items-center gap-2 mb-1.5">
                  <span className="text-[10px] text-gray-400 w-16 flex-shrink-0">{item.label}</span>
                  <div className="flex-1 bg-gray-100 rounded-full h-2">
                    <div className={`h-2 rounded-full ${item.cor}`}
                      style={{ width: `${Math.min(100, totalFinal > 0 ? (item.valor / totalFinal) * 100 : 0)}%` }} />
                  </div>
                  <span className="text-[10px] font-semibold text-gray-600 w-16 text-right">{fmt(item.valor)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
