import React, { useEffect, useMemo, useState } from 'react'
import DRETrafego from '../components/DRETrafego'
import { supabase } from '../lib/supabase'
import TimeTrafegoIA from '../components/TimeTrafegoIA'

const GRAPH = 'https://graph.facebook.com/v21.0'
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const CONV = 'onsite_conversion.messaging_conversation_started_7d'

const brl = v => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
const num = v => typeof v === 'number' ? v : Number(String(v ?? '').replace(/[R$\s.]/g, '').replace(',', '.')) || 0
const pad = n => String(n).padStart(2, '0')
const sim = v => v === true || /^(sim|true)/i.test(String(v ?? ''))

function tipoCampanha(objective, nome) {
  if (/remarketing/i.test(nome)) return 'Remarketing'
  if (['OUTCOME_SALES', 'OUTCOME_ENGAGEMENT', 'MESSAGES', 'OUTCOME_LEADS'].includes(objective)) return 'WhatsApp'
  if (objective === 'OUTCOME_TRAFFIC') return 'Visita perfil'
  if (['LINK_CLICKS', 'POST_ENGAGEMENT'].includes(objective)) return 'Impulsionado'
  return objective || 'Outro'
}

async function graph(url) {
  const out = []
  let next = url
  while (next) {
    const j = await (await fetch(next)).json()
    if (j.error) throw new Error(j.error.message)
    out.push(...(j.data || []))
    next = j.paging?.next || null
  }
  return out
}

function Card({ label, value, sub, cor = 'text-gray-800' }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`text-lg sm:text-xl font-bold ${cor}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

export default function GestaoTrafego() {
  const hoje = new Date()
  const [mes, setMes] = useState(hoje.getMonth())
  const [ano, setAno] = useState(hoje.getFullYear())
  const [config, setConfig] = useState(null)
  const [contaSel, setContaSel] = useState('todas')
  const [ads, setAds] = useState([])
  const [orcamento, setOrcamento] = useState(0)
  const [erros, setErros] = useState([])
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(false)
  const [aba, setAba] = useState('painel')

  useEffect(() => {
    supabase.from('configuracoes').select('valor').eq('chave', 'instagram_ads_config').maybeSingle()
      .then(({ data }) => setConfig(data?.valor || null))
  }, [])

  const ini = `${ano}-${pad(mes + 1)}-01`
  const fimDate = new Date(ano, mes + 1, 0)
  const fim = `${ano}-${pad(mes + 1)}-${pad(fimDate.getDate())}`
  const proxIni = mes === 11 ? `${ano + 1}-01-01` : `${ano}-${pad(mes + 2)}-01`

  useEffect(() => {
    if (!config?.token) return
    let cancel = false
    ;(async () => {
      setLoading(true)
      const contas = (config.accounts || []).filter(a => contaSel === 'todas' || a.id === contaSel)
      const tr = encodeURIComponent(JSON.stringify({ since: ini, until: fim }))
      const todos = [], errs = []
      let orc = 0
      await Promise.all(contas.map(async a => {
        try {
          const rows = await graph(`${GRAPH}/act_${a.id}/insights?level=ad&fields=campaign_name,adset_name,ad_name,ad_id,objective,spend,impressions,clicks,ctr,frequency,actions&time_range=${tr}&limit=500&access_token=${config.token}`)
          rows.forEach(r => todos.push({
            conta: a.label, campanha: r.campaign_name, anuncio: r.ad_name, id: r.ad_id,
            tipo: tipoCampanha(r.objective, r.campaign_name || ''),
            gasto: +r.spend || 0, ctr: +r.ctr || 0, frequencia: +r.frequency || 0,
            conversas: +(r.actions?.find(x => x.action_type === CONV)?.value || 0),
          }))
          const eff = encodeURIComponent('["ACTIVE"]')
          const [camps, sets] = await Promise.all([
            graph(`${GRAPH}/act_${a.id}/campaigns?fields=daily_budget&effective_status=${eff}&limit=200&access_token=${config.token}`),
            graph(`${GRAPH}/act_${a.id}/adsets?fields=daily_budget&effective_status=${eff}&limit=200&access_token=${config.token}`),
          ])
          orc += [...camps, ...sets].reduce((s, x) => s + (+x.daily_budget || 0) / 100, 0)
        } catch (e) {
          errs.push(`${a.label}: ${/ads_read|ads_management/.test(e.message) ? 'token sem permissão nesta conta' : e.message}`)
        }
      }))
      const { data: pl } = await supabase.from('planilha_leads').select('origem,criativo,agendou,compareceu,vendeu,valor_procedimento').gte('data', ini).lt('data', proxIni)
      if (cancel) return
      setAds(todos.sort((a, b) => b.gasto - a.gasto))
      setOrcamento(orc)
      setErros(errs)
      setLeads(pl || [])
      setLoading(false)
    })()
    return () => { cancel = true }
  }, [config, contaSel, ini, fim, proxIni])

  const r = useMemo(() => {
    const gasto = ads.reduce((s, a) => s + a.gasto, 0)
    const conversas = ads.reduce((s, a) => s + a.conversas, 0)
    const traf = leads.filter(l => /tr[aá]fego/i.test(l.origem || ''))
    const vendas = traf.filter(l => sim(l.vendeu))
    const vendido = vendas.reduce((s, l) => s + num(l.valor_procedimento), 0)

    const porTipo = {}
    ads.forEach(a => {
      const t = (porTipo[a.tipo] ||= { tipo: a.tipo, gasto: 0, conversas: 0 })
      t.gasto += a.gasto; t.conversas += a.conversas
    })

    const porCriativo = {}
    leads.filter(l => (l.criativo || '').trim()).forEach(l => {
      const k = l.criativo.trim().toUpperCase()
      const c = (porCriativo[k] ||= { criativo: k, leads: 0, agendou: 0, vendeu: 0, valor: 0 })
      c.leads++; if (sim(l.agendou)) c.agendou++; if (sim(l.vendeu)) { c.vendeu++; c.valor += num(l.valor_procedimento) }
    })
    Object.values(porCriativo).forEach(c => {
      c.gasto = ads.filter(a => `${a.anuncio} ${a.campanha}`.toUpperCase().includes(c.criativo)).reduce((s, a) => s + a.gasto, 0)
    })

    const queimando = ads.filter(a => a.gasto >= 150 && a.conversas === 0)
    return {
      gasto, conversas, traf, vendas, vendido,
      agendou: traf.filter(l => sim(l.agendou)).length,
      compareceu: traf.filter(l => sim(l.compareceu)).length,
      semCriativo: traf.filter(l => !(l.criativo || '').trim()).length,
      porTipo: Object.values(porTipo).sort((a, b) => b.gasto - a.gasto),
      porCriativo: Object.values(porCriativo).sort((a, b) => b.leads - a.leads),
      queimando, gastoQueimado: queimando.reduce((s, a) => s + a.gasto, 0),
    }
  }, [ads, leads])

  const navMes = d => {
    if (d < 0) { if (mes === 0) { setMes(11); setAno(a => a - 1) } else setMes(m => m - 1) }
    else { if (mes === 11) { setMes(0); setAno(a => a + 1) } else setMes(m => m + 1) }
  }

  if (config === null) return <div className="p-3 sm:p-6 text-sm text-gray-500">Configure o token do Meta Ads em Análises Instagram.</div>

  const custoConv = r.conversas ? r.gasto / r.conversas : 0
  const alertas = []
  if (r.queimando.length) alertas.push(`${r.queimando.length} anúncios gastaram ${brl(r.gastoQueimado)} sem gerar nenhuma conversa.`)
  if (r.conversas > r.traf.length) alertas.push(`O Meta registrou ${r.conversas} conversas, mas só ${r.traf.length} leads de tráfego estão na planilha (${r.conversas - r.traf.length} sem registro).`)
  if (r.semCriativo) alertas.push(`${r.semCriativo} de ${r.traf.length} leads de tráfego estão sem criativo preenchido.`)
  if (r.gasto > 0 && r.vendas.length === 0) alertas.push(`Nenhuma venda de lead de tráfego no mês com ${brl(r.gasto)} investidos.`)
  erros.forEach(e => alertas.push(e))

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Gestão de Tráfego</h1>
          <p className="text-sm text-gray-400">Meta Ads cruzado com a Planilha de Leads</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={contaSel} onChange={e => setContaSel(e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm bg-white">
            <option value="todas">Todas as contas</option>
            {(config.accounts || []).map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
          <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-lg">
            <button onClick={() => navMes(-1)} className="px-2 py-1.5 text-gray-500 hover:text-gray-800">‹</button>
            <span className="text-sm font-medium w-32 text-center">{MESES[mes]} {ano}</span>
            <button onClick={() => navMes(1)} className="px-2 py-1.5 text-gray-500 hover:text-gray-800">›</button>
          </div>
        </div>
      </div>

      <div className="flex gap-1 border-b border-gray-200">
        {[['painel', 'Painel'], ['ia', 'Time de IA']].map(([id, nome]) => (
          <button key={id} onClick={() => setAba(id)} className={`px-4 py-2 text-sm font-medium -mb-px border-b-2 ${aba === id ? 'border-gray-800 text-gray-800' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>{nome}</button>
        ))}
      </div>

      {loading ? <p className="text-sm text-gray-400">Carregando…</p> : aba === 'ia' ? (
        <TimeTrafegoIA config={config} ads={ads} leads={leads} periodo={`${MESES[mes]} ${ano}`} />
      ) : <>
        {alertas.length > 0 && (
          <div className="bg-red-50 border border-red-100 rounded-xl p-3 sm:p-4 space-y-1">
            {alertas.map((a, i) => <p key={i} className="text-sm text-red-700">⚠️ {a}</p>)}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Card label="Investido" value={brl(r.gasto)} sub={orcamento ? `ativo hoje: ${brl(orcamento)}/dia` : null} />
          <Card label="Conversas (Meta)" value={r.conversas} sub={custoConv ? `${brl(custoConv)} por conversa` : null} />
          <Card label="Leads tráfego (planilha)" value={r.traf.length} sub={r.traf.length ? `${brl(r.gasto / r.traf.length)} por lead` : null} />
          <Card label="Agendaram / compareceram" value={`${r.agendou} / ${r.compareceu}`} sub={r.traf.length ? `${Math.round(r.agendou / r.traf.length * 100)}% agendam` : null} />
          <Card label="Vendas" value={r.vendas.length} sub={r.vendas.length ? `CAC ${brl(r.gasto / r.vendas.length)}` : 'CAC —'} cor={r.vendas.length ? 'text-green-600' : 'text-red-600'} />
          <Card label="Vendido / ROAS" value={brl(r.vendido)} sub={r.gasto ? `ROAS ${(r.vendido / r.gasto).toFixed(2)}x` : null} cor={r.vendido >= r.gasto ? 'text-green-600' : 'text-red-600'} />
        </div>

        <DRETrafego config={config} mes={mes} ano={ano} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
            <h2 className="font-semibold text-gray-700 mb-3">Por tipo de campanha</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-gray-400"><th className="pb-2">Tipo</th><th className="pb-2 text-right">Gasto</th><th className="pb-2 text-right">%</th><th className="pb-2 text-right">Conversas</th><th className="pb-2 text-right">R$/conversa</th></tr></thead>
                <tbody>
                  {r.porTipo.map(t => (
                    <tr key={t.tipo} className="border-t border-gray-50">
                      <td className="py-1.5 font-medium">{t.tipo}</td>
                      <td className="py-1.5 text-right">{brl(t.gasto)}</td>
                      <td className="py-1.5 text-right text-gray-400">{r.gasto ? Math.round(t.gasto / r.gasto * 100) : 0}%</td>
                      <td className="py-1.5 text-right">{t.conversas}</td>
                      <td className={`py-1.5 text-right ${!t.conversas || t.gasto / t.conversas > 100 ? 'text-red-600' : 'text-green-600'}`}>{t.conversas ? brl(t.gasto / t.conversas) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
            <h2 className="font-semibold text-gray-700 mb-3">Por criativo (planilha)</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-gray-400"><th className="pb-2">Criativo</th><th className="pb-2 text-right">Gasto</th><th className="pb-2 text-right">Leads</th><th className="pb-2 text-right">Agend.</th><th className="pb-2 text-right">Vendas</th><th className="pb-2 text-right">Vendido</th></tr></thead>
                <tbody>
                  {r.porCriativo.map(c => (
                    <tr key={c.criativo} className="border-t border-gray-50">
                      <td className="py-1.5 font-medium">{c.criativo}</td>
                      <td className="py-1.5 text-right">{c.gasto ? brl(c.gasto) : '—'}</td>
                      <td className="py-1.5 text-right">{c.leads}</td>
                      <td className="py-1.5 text-right">{c.agendou}</td>
                      <td className="py-1.5 text-right">{c.vendeu}</td>
                      <td className={`py-1.5 text-right ${c.valor ? 'text-green-600' : 'text-gray-400'}`}>{c.valor ? brl(c.valor) : '—'}</td>
                    </tr>
                  ))}
                  {!r.porCriativo.length && <tr><td colSpan={6} className="py-3 text-center text-gray-400">Nenhum lead com criativo no mês</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
          <h2 className="font-semibold text-gray-700 mb-3">Anúncios ({ads.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead><tr className="text-left text-xs text-gray-400"><th className="pb-2">Anúncio</th><th className="pb-2">Tipo</th><th className="pb-2 text-right">Gasto</th><th className="pb-2 text-right">Conversas</th><th className="pb-2 text-right">R$/conversa</th><th className="pb-2 text-right">CTR</th></tr></thead>
              <tbody>
                {ads.map(a => {
                  const cpc = a.conversas ? a.gasto / a.conversas : null
                  const ruim = a.gasto >= 150 && !a.conversas
                  return (
                    <tr key={a.id} className={`border-t border-gray-50 ${ruim ? 'bg-red-50' : ''}`}>
                      <td className="py-1.5 pr-3">
                        <p className="font-medium text-gray-700 truncate max-w-[340px]" title={a.anuncio}>{a.anuncio}</p>
                        <p className="text-xs text-gray-400 truncate max-w-[340px]" title={a.campanha}>{a.campanha}</p>
                      </td>
                      <td className="py-1.5 text-gray-500 whitespace-nowrap">{a.tipo}</td>
                      <td className="py-1.5 text-right">{brl(a.gasto)}</td>
                      <td className="py-1.5 text-right">{a.conversas}</td>
                      <td className={`py-1.5 text-right ${cpc === null ? (a.gasto >= 150 ? 'text-red-600' : 'text-gray-400') : cpc > 100 ? 'text-red-600' : 'text-green-600'}`}>{cpc === null ? '—' : brl(cpc)}</td>
                      <td className="py-1.5 text-right text-gray-500">{a.ctr.toFixed(2)}%</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </>}
    </div>
  )
}
