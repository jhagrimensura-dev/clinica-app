import { createClient } from '@supabase/supabase-js'
import nodemailer from 'nodemailer'

const DESTINO = process.env.RELATORIO_EMAIL
const GRAPH = 'https://graph.facebook.com/v21.0'
const pad = n => String(n).padStart(2, '0')
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const br = s => s.split('-').reverse().slice(0, 2).join('/')
const brl = v => `R$ ${Math.round(v || 0).toLocaleString('pt-BR')}`
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0)

function agoraBRT() {
  const d = new Date(Date.now() - 3 * 3600 * 1000)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

function periodos() {
  const hoje = agoraBRT()
  const seg = new Date(hoje)
  seg.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7))
  const amanha = new Date(hoje); amanha.setDate(hoje.getDate() + 1)
  const segAnt = new Date(seg); segAnt.setDate(seg.getDate() - 7)
  const amanhaAnt = new Date(amanha); amanhaAnt.setDate(amanha.getDate() - 7)
  return {
    ini: iso(seg), fim: iso(amanha), fimLabel: iso(hoje),
    iniAnt: iso(segAnt), fimAnt: iso(amanhaAnt),
    mesIni: iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1)),
    ano: hoje.getFullYear(), mes: hoje.getMonth(),
  }
}

function faturamento(lanc) {
  const cons = lanc.filter(l => l.tipo === 'consulta')
  const proc = lanc.filter(l => l.tipo !== 'consulta')
  const totProc = proc.reduce((a, l) => a + (l.valor_tratamento || 0), 0)
  const totCons = cons.reduce((a, l) => a + (l.valor_taxa || 0), 0)
  return { total: totProc + totCons, totProc, totCons, vendas: proc.length, consultas: cons.length, ticket: proc.length ? totProc / proc.length : 0 }
}

function funil(rows) {
  const novos = rows.filter(r => r.origem !== 'Indicação')
  const f = arr => ({ total: arr.length, agendou: arr.filter(r => r.agendou).length, compareceu: arr.filter(r => r.compareceu).length, vendeu: arr.filter(r => r.vendeu).length })
  return { todos: f(rows), novos: f(novos), indicacao: f(rows.filter(r => r.origem === 'Indicação')), trafego: f(rows.filter(r => r.origem === 'Tráfego')) }
}

async function gastoMeta(config, ini, fimLabel) {
  if (!config?.token) return { gasto: null, erro: 'sem token' }
  let gasto = 0
  const erros = []
  for (const a of config.accounts || []) {
    const url = `${GRAPH}/act_${a.id}/insights?fields=spend&time_range=${encodeURIComponent(JSON.stringify({ since: ini, until: fimLabel }))}&access_token=${config.token}`
    try {
      const j = await (await fetch(url)).json()
      if (j.error) erros.push(`${a.label}: ${j.error.message}`)
      else gasto += Number(j.data?.[0]?.spend || 0)
    } catch (e) { erros.push(`${a.label}: ${e.message}`) }
  }
  return { gasto, erro: erros.join('; ') }
}

function variacao(atual, ant) {
  if (!ant) return ''
  const v = Math.round(((atual - ant) / ant) * 100)
  const cor = v >= 0 ? '#16a34a' : '#dc2626'
  return ` <span style="color:${cor};font-size:12px">(${v >= 0 ? '+' : ''}${v}% vs mesmo período sem. anterior)</span>`
}

const linha = (k, v) => `<tr><td style="padding:6px 0;color:#6b7280">${k}</td><td style="padding:6px 0;text-align:right;font-weight:600">${v}</td></tr>`
const bloco = (titulo, linhas) => `<h3 style="margin:24px 0 8px;color:#9a3412;font-size:16px">${titulo}</h3><table style="width:100%;border-collapse:collapse;font-size:14px">${linhas.join('')}</table>`

function montarHtml(d) {
  const { p, fat, fatAnt, fatMes, fn, fnAnt, meta, ads, rec, recMes, metas } = d
  const alertas = []
  if (ads.gasto > 0 && fn.trafego.vendeu === 0) alertas.push(`Tráfego gastou ${brl(ads.gasto)} na semana e não teve nenhuma venda.`)
  if (fn.novos.total && pct(fn.novos.agendou, fn.novos.total) < 20) alertas.push(`Taxa de agendamento de leads novos baixa: ${pct(fn.novos.agendou, fn.novos.total)}%.`)

  const metaFat = metas?.meta_valor || 0
  const metaRec = metas?.meta_agend_rec || 40
  const cac = fn.novos.vendeu ? ads.gasto / fn.novos.vendeu : null

  return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;background:#f9fafb;padding:16px">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:24px">
<h2 style="margin:0;color:#111827">Relatório semanal — Dra. Amanda Lima</h2>
<p style="margin:4px 0 0;color:#6b7280">${br(p.ini)} a ${br(p.fimLabel)}</p>
${alertas.length ? `<div style="margin-top:16px;background:#fef2f2;border-radius:8px;padding:12px;color:#b91c1c;font-size:14px">${alertas.map(a => `⚠️ ${a}`).join('<br>')}</div>` : ''}
${bloco('💰 Faturamento', [
    linha('Total da semana', brl(fat.total) + variacao(fat.total, fatAnt.total)),
    linha('Procedimentos', `${fat.vendas} vendas · ${brl(fat.totProc)}`),
    linha('Consultas', `${fat.consultas} · ${brl(fat.totCons)}`),
    linha('Ticket médio (sem consultas)', brl(fat.ticket) + variacao(fat.ticket, fatAnt.ticket)),
  ])}
${bloco('🎯 Leads e conversão', [
    linha('Leads novos', `${fn.novos.total}` + variacao(fn.novos.total, fnAnt.novos.total)),
    linha('Indicações', fn.indicacao.total),
    linha('Agendaram', `${fn.todos.agendou} (${pct(fn.todos.agendou, fn.todos.total)}%)`),
    linha('Compareceram', fn.todos.compareceu),
    linha('Fecharam', `${fn.todos.vendeu} (${pct(fn.todos.vendeu, fn.todos.agendou)}% dos agendados)`),
  ])}
${bloco('📣 Tráfego pago (Meta Ads)', [
    linha('Investido', ads.gasto == null ? '—' : brl(ads.gasto)),
    linha('Leads de tráfego', fn.trafego.total),
    linha('Custo por lead', fn.trafego.total && ads.gasto ? brl(ads.gasto / fn.trafego.total) : '—'),
    linha('Vendas de tráfego', fn.trafego.vendeu),
    linha('CAC (só leads novos)', cac ? brl(cac) : '—'),
  ])}
${bloco('🔁 Recorrência', [
    linha('Contatos na semana', rec.length),
    linha('Agendaram', rec.filter(r => r.agendou).length),
    linha('Fecharam', `${rec.filter(r => r.vendeu).length} · ${brl(rec.filter(r => r.vendeu).reduce((a, r) => a + (Number(r.valor) || 0), 0))}`),
    linha('Agendamentos no mês', `${recMes.filter(r => r.agendou).length} / ${metaRec} (${pct(recMes.filter(r => r.agendou).length, metaRec)}%)`),
  ])}
${bloco('🏁 Meta do mês', [
    linha('Faturado no mês', brl(fatMes.total)),
    linha('Meta', metaFat ? `${brl(metaFat)} (${pct(fatMes.total, metaFat)}%)` : 'não definida'),
    linha('Falta', metaFat ? brl(Math.max(0, metaFat - fatMes.total)) : '—'),
  ])}
${ads.erro ? `<p style="margin-top:16px;font-size:12px;color:#9ca3af">Meta Ads — contas não lidas: ${ads.erro.replace(/\(#\d+\)[^;]*/g, 'sem permissão no token')}</p>` : ''}
<p style="margin-top:24px;font-size:12px;color:#9ca3af">Gerado automaticamente · draamandaliima.com.br</p>
</div></body></html>`
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers['authorization'] !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const sb = createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const { data: cm } = await sb.from('clinica_master').select('admin_id').limit(1).maybeSingle()
  const cid = cm?.admin_id
  if (!cid) return res.status(500).json({ error: 'clinica_id não encontrado' })

  const p = periodos()
  const q = (t, cols, ini, fim) => sb.from(t).select(cols).eq('clinica_id', cid).gte('data', ini).lt('data', fim)
  const [l, lAnt, lMes, pl, plAnt, rc, rcMes, cfg, mt] = await Promise.all([
    q('lancamentos', 'tipo,valor_tratamento,valor_taxa', p.ini, p.fim),
    q('lancamentos', 'tipo,valor_tratamento,valor_taxa', p.iniAnt, p.fimAnt),
    q('lancamentos', 'tipo,valor_tratamento,valor_taxa', p.mesIni, p.fim),
    q('planilha_leads', 'origem,agendou,compareceu,vendeu', p.ini, p.fim),
    q('planilha_leads', 'origem,agendou,compareceu,vendeu', p.iniAnt, p.fimAnt),
    q('planilha_recorrentes', 'agendou,vendeu,valor', p.ini, p.fim),
    q('planilha_recorrentes', 'agendou,vendeu,valor', p.mesIni, p.fim),
    sb.from('configuracoes').select('valor').eq('chave', 'instagram_ads_config').maybeSingle(),
    sb.from('clinica_metas').select('meta_valor,meta_agend_rec').eq('clinica_id', cid).eq('ano', p.ano).eq('mes', p.mes).maybeSingle(),
  ])

  const ads = await gastoMeta(cfg.data?.valor, p.ini, p.fimLabel)
  const html = montarHtml({
    p,
    fat: faturamento(l.data || []), fatAnt: faturamento(lAnt.data || []), fatMes: faturamento(lMes.data || []),
    fn: funil(pl.data || []), fnAnt: funil(plAnt.data || []),
    ads, rec: rc.data || [], recMes: rcMes.data || [], metas: mt.data,
  })

  if (req.query?.preview === '1') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.status(200).send(html)
  }

  try {
    const mail = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: DESTINO, pass: process.env.GMAIL_APP_PASSWORD },
    })
    const info = await mail.sendMail({
      from: `Clínica Dra. Amanda <${DESTINO}>`,
      to: DESTINO,
      subject: `Relatório semanal ${br(p.ini)}–${br(p.fimLabel)}`,
      html,
    })
    return res.status(200).json({ ok: true, id: info.messageId, periodo: [p.ini, p.fimLabel] })
  } catch (e) {
    return res.status(500).json({ error: 'Gmail', detalhe: e.message })
  }
}
