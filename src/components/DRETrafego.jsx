import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const GRAPH = 'https://graph.facebook.com/v21.0'
const pad = n => String(n).padStart(2, '0')
const num = v => typeof v === 'number' ? v : Number(String(v ?? '').replace(/[R$\s.]/g, '').replace(',', '.')) || 0
const sim = v => v === true || /^(sim|true)/i.test(String(v ?? ''))
const brl = v => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const pct = (a, b) => a != null && b ? `${(a / b * 100).toFixed(2)}%` : '—'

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

function Linha({ label, children, info }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-gray-100">
      <div>
        <p className="text-sm text-gray-700">{label}</p>
        {info && <p className="text-[11px] text-gray-400">{info}</p>}
      </div>
      {children}
    </div>
  )
}

function Pilula({ valor, bom }) {
  const cor = bom === null ? 'bg-gray-100 text-gray-600' : bom ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-600 border-red-200'
  return <span className={`text-sm font-semibold px-2.5 py-0.5 rounded-lg border ${cor}`}>{valor}</span>
}

function CampoNumero({ valor, auto, onSalvar }) {
  const [txt, setTxt] = useState('')
  useEffect(() => { setTxt(valor ?? '') }, [valor])
  return (
    <div className="text-right">
      <input
        value={txt}
        onChange={e => setTxt(e.target.value.replace(/\D/g, ''))}
        onBlur={() => onSalvar(txt === '' ? null : Number(txt))}
        placeholder={auto != null ? String(auto) : '—'}
        className="w-28 text-right text-base font-semibold border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:border-gray-500"
      />
      <p className="text-[11px] text-gray-400 mt-0.5">{valor != null ? 'manual' : auto != null ? 'automático' : 'sem dado'}</p>
    </div>
  )
}

export default function DRETrafego({ config, mes, ano }) {
  const [meta, setMeta] = useState({ gasto: 0, gastoVisitas: 0, cliques: 0, erro: null })
  const [leads, setLeads] = useState([])
  const [segAuto, setSegAuto] = useState(null)
  const [manual, setManual] = useState({})
  const chave = `dre_trafego_${ano}_${mes}`

  useEffect(() => {
    const ini = `${ano}-${pad(mes + 1)}-01`
    const proxIni = mes === 11 ? `${ano + 1}-01-01` : `${ano}-${pad(mes + 2)}-01`
    supabase.from('planilha_leads').select('origem,agendou,compareceu,vendeu,consulta,valor_procedimento').gte('data', ini).lt('data', proxIni)
      .then(({ data }) => setLeads(data || []))
    supabase.from('configuracoes').select('chave,valor').in('chave', [chave, `instagram_organico_${ano}_${mes}`])
      .then(({ data }) => {
        const m = Object.fromEntries((data || []).map(r => [r.chave, r.valor]))
        setManual(m[chave] || {})
        const s = m[`instagram_organico_${ano}_${mes}`]?.novos_seguidores
        setSegAuto(s ? Number(s) : null)
      })
  }, [ano, mes, chave])

  useEffect(() => {
    if (!config?.token) return
    let cancel = false
    const fim = `${ano}-${pad(mes + 1)}-${pad(new Date(ano, mes + 1, 0).getDate())}`
    const tr = encodeURIComponent(JSON.stringify({ since: `${ano}-${pad(mes + 1)}-01`, until: fim }))
    ;(async () => {
      let gasto = 0, gastoVisitas = 0, cliques = 0, erro = null
      await Promise.all((config.accounts || []).map(async a => {
        try {
          const rows = await graph(`${GRAPH}/act_${a.id}/insights?level=campaign&fields=objective,spend,clicks&time_range=${tr}&limit=500&access_token=${config.token}`)
          rows.forEach(r => {
            const g = +r.spend || 0
            gasto += g
            if (r.objective !== 'OUTCOME_SALES') gastoVisitas += g
            cliques += +r.clicks || 0
          })
        } catch (e) { erro = e.message }
      }))
      if (!cancel) setMeta({ gasto, gastoVisitas, cliques, erro })
    })()
    return () => { cancel = true }
  }, [config, ano, mes])

  const salvar = async (campo, v) => {
    const novo = { ...manual, [campo]: v }
    if (v == null) delete novo[campo]
    setManual(novo)
    await supabase.from('configuracoes').upsert({ chave, valor: novo }, { onConflict: 'chave' })
  }

  const visitas = manual.visitas ?? (meta.cliques || null)
  const seguidores = manual.seguidores ?? segAuto
  const trafego = leads.filter(l => /tr[aá]fego/i.test(l.origem || ''))
  const impulsionar = leads.filter(l => /instagram (bio|stories)/i.test(l.origem || ''))
  const consultasPagas = leads.filter(l => num(l.consulta) > 0).length
  const realizadas = leads.filter(l => sim(l.compareceu)).length
  const faturado = leads.reduce((s, l) => s + num(l.consulta) + (sim(l.vendeu) ? num(l.valor_procedimento) : 0), 0)
  const conv = arr => arr.length ? arr.filter(l => sim(l.vendeu)).length / arr.length : 0

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <h2 className="font-semibold text-blue-900 px-4 py-3 bg-blue-50/60">Métricas de Eficiência e Conversão</h2>
        {meta.erro && !meta.gasto && <p className="px-4 py-2 text-xs text-red-600">Meta: {meta.erro}</p>}
        <Linha label="Total de Visitas" info="cliques de todas as campanhas">
          <CampoNumero valor={manual.visitas} auto={meta.cliques || null} onSalvar={v => salvar('visitas', v)} />
        </Linha>
        <Linha label="Total de Seguidores" info="novos seguidores do mês">
          <CampoNumero valor={manual.seguidores} auto={segAuto} onSalvar={v => salvar('seguidores', v)} />
        </Linha>
        <Linha label="% Conversão Visitas / Seguidores">
          <Pilula valor={pct(seguidores, visitas)} bom={visitas && seguidores ? seguidores / visitas >= 0.1 : null} />
        </Linha>
        <Linha label="Custo por Visita" info="investido sem campanhas de Vendas">
          <Pilula valor={visitas ? brl(meta.gastoVisitas / visitas) : '—'} bom={visitas ? meta.gastoVisitas / visitas <= 1 : null} />
        </Linha>
        <Linha label="Custo por Seguidor" info="investido sem campanhas de Vendas">
          <Pilula valor={seguidores ? brl(meta.gastoVisitas / seguidores) : '—'} bom={seguidores ? meta.gastoVisitas / seguidores <= 5 : null} />
        </Linha>
        <Linha label="Taxa de Conversão Seguidor x Leads">
          <Pilula valor={pct(leads.length, seguidores)} bom={seguidores ? leads.length / seguidores >= 0.1 : null} />
        </Linha>
        <Linha label="CRM - Conversão Comercial Tráfego" info={`${trafego.filter(l => sim(l.vendeu)).length} vendas / ${trafego.length} leads`}>
          <Pilula valor={trafego.length ? `${(conv(trafego) * 100).toFixed(2)}%` : '—'} bom={trafego.length ? conv(trafego) >= 0.1 : null} />
        </Linha>
        <Linha label="CRM - Conversão Comercial Impulsionar" info={`${impulsionar.filter(l => sim(l.vendeu)).length} vendas / ${impulsionar.length} leads (Bio + Stories)`}>
          <Pilula valor={impulsionar.length ? `${(conv(impulsionar) * 100).toFixed(2)}%` : '—'} bom={impulsionar.length ? conv(impulsionar) >= 0.1 : null} />
        </Linha>
        <Linha label="Total de Seguidores por 1 Consulta" info="seguidores ÷ consultas realizadas">
          <span className="text-base font-bold text-gray-800">{seguidores && realizadas ? Math.round(seguidores / realizadas) : '—'}</span>
        </Linha>
      </div>

      <div className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50/70 to-white p-4 sm:p-5 flex flex-col gap-4">
        <h2 className="text-lg font-bold text-blue-900">Resumo Financeiro</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><p className="text-xs text-blue-700">Total Investido</p><p className="text-2xl font-bold text-blue-900">{brl(meta.gasto)}</p></div>
          <div><p className="text-xs text-blue-700">Total Faturado</p><p className="text-2xl font-bold text-green-700">{brl(faturado)}</p><p className="text-[11px] text-gray-400">consultas + procedimentos da planilha</p></div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><p className="text-xs text-gray-500">Ticket médio</p><p className="text-lg font-bold text-gray-800">{consultasPagas ? brl(faturado / consultasPagas) : '—'}</p><p className="text-[11px] text-gray-400">por consulta paga</p></div>
          <div><p className="text-xs text-gray-500">Ticket médio</p><p className="text-lg font-bold text-gray-800">{realizadas ? brl(faturado / realizadas) : '—'}</p><p className="text-[11px] text-gray-400">por consulta realizada</p></div>
          <div><p className="text-xs text-gray-500">CAC</p><p className="text-lg font-bold text-gray-800">{realizadas ? brl(meta.gasto / realizadas) : '—'}</p><p className="text-[11px] text-gray-400">por consulta realizada</p></div>
        </div>
        <div className="grid grid-cols-3 gap-3 mt-auto pt-3 border-t border-blue-100">
          <div><p className="text-xs text-blue-700">Leads Totais</p><p className="text-2xl font-bold text-blue-900">{leads.length}</p></div>
          <div><p className="text-xs text-blue-700">Consultas Pagas</p><p className="text-2xl font-bold text-blue-900">{consultasPagas}</p></div>
          <div><p className="text-xs text-blue-700">Realizadas</p><p className="text-2xl font-bold text-blue-900">{realizadas}</p></div>
        </div>
      </div>
    </div>
  )
}
