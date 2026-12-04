// Uso: node scripts/trafego-dados.mjs [AAAA-MM-DD inicio] [AAAA-MM-DD fim]  (padrão: últimos 30 dias)
// Imprime Meta Ads (por anúncio, com texto do criativo) cruzado com a Planilha de Leads.
import { readFileSync } from 'fs'

const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
const U = env.SUPABASE_URL, K = env.SUPABASE_SERVICE_KEY
const sb = async p => (await fetch(`${U}/rest/v1/${p}`, { headers: { apikey: K, Authorization: `Bearer ${K}` } })).json()
const G = 'https://graph.facebook.com/v21.0'
const CONV = 'onsite_conversion.messaging_conversation_started_7d'
const d = x => x.toISOString().slice(0, 10)
const ini = process.argv[2] || d(new Date(Date.now() - 30 * 86400000))
const fim = process.argv[3] || d(new Date())

async function graph(u) { const o = []; let n = u; while (n) { const j = await (await fetch(n)).json(); if (j.error) throw new Error(j.error.message); o.push(...(j.data || [])); n = j.paging?.next } return o }

const cfg = (await sb('configuracoes?chave=eq.instagram_ads_config&select=valor'))[0]?.valor
const tr = encodeURIComponent(JSON.stringify({ since: ini, until: fim }))
console.log(`# Tráfego ${ini} a ${fim}\n`)
let total = 0, conv = 0
for (const a of cfg.accounts || []) {
  try {
    const [rows, ads] = await Promise.all([
      graph(`${G}/act_${a.id}/insights?level=ad&fields=campaign_name,adset_name,ad_name,ad_id,objective,spend,reach,frequency,ctr,cpm,actions&time_range=${tr}&limit=500&access_token=${cfg.token}`),
      graph(`${G}/act_${a.id}/ads?fields=id,effective_status,adset{daily_budget},creative{body,title}&limit=500&access_token=${cfg.token}`),
    ])
    const info = Object.fromEntries(ads.map(x => [x.id, x]))
    console.log(`## Conta ${a.label}`)
    rows.sort((x, y) => y.spend - x.spend).forEach(r => {
      const c = +(r.actions?.find(x => x.action_type === CONV)?.value || 0)
      const i = info[r.ad_id] || {}
      total += +r.spend; conv += c
      console.log(`- ${r.ad_name} [${i.effective_status || '?'}${i.adset?.daily_budget ? ` R$${i.adset.daily_budget / 100}/dia` : ''}] campanha "${r.campaign_name}" (${r.objective}) | gasto R$${(+r.spend).toFixed(0)} | alcance ${r.reach} | freq ${(+r.frequency).toFixed(2)} | CTR ${(+r.ctr).toFixed(2)}% | CPM R$${(+r.cpm).toFixed(1)} | conversas ${c}${c ? ` (R$${(r.spend / c).toFixed(0)}/conv)` : ''}`)
      if (i.creative?.body) console.log(`  texto: ${i.creative.body.replace(/\s+/g, ' ').slice(0, 300)}`)
    })
  } catch (e) { console.log(`## Conta ${a.label}: ERRO ${e.message}`) }
}
console.log(`\nTotal gasto R$${total.toFixed(0)} | conversas ${conv}`)

const pl = await sb(`planilha_leads?data=gte.${ini}&data=lte.${fim}&select=origem,criativo,agendou,compareceu,vendeu,valor_procedimento&limit=3000`)
const num = v => Number(String(v || 0).replace(/[R$\s.]/g, '').replace(',', '.')) || 0
const grupo = (lista, chave) => {
  const g = {}
  lista.forEach(l => { const k = chave(l); const x = (g[k] ||= { leads: 0, agendou: 0, compareceu: 0, vendeu: 0, valor: 0 }); x.leads++; if (l.agendou) x.agendou++; if (l.compareceu) x.compareceu++; if (l.vendeu) { x.vendeu++; x.valor += num(l.valor_procedimento) } })
  return Object.entries(g).sort((a, b) => b[1].leads - a[1].leads)
}
console.log('\n## Funil por origem (planilha)')
grupo(pl, l => (l.origem || '?').trim().toUpperCase()).forEach(([k, v]) => console.log(`- ${k}: ${v.leads} leads, ${v.agendou} agendaram, ${v.compareceu} compareceram, ${v.vendeu} vendas (R$${v.valor})`))
console.log('\n## Funil por criativo — só tráfego')
grupo(pl.filter(l => /tr[aá]fego/i.test(l.origem || '')), l => (l.criativo || '(vazio)').trim().toUpperCase()).forEach(([k, v]) => console.log(`- ${k}: ${v.leads} leads, ${v.agendou} agendaram, ${v.compareceu} compareceram, ${v.vendeu} vendas (R$${v.valor})`))
