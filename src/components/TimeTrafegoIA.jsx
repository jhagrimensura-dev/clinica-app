import React, { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

const GRAPH = 'https://graph.facebook.com/v21.0'
const HIST = 'trafego_ia_historico'

const AGENTES = [
  { id: 'espiao', nome: 'Espião', desc: 'O que os concorrentes estão anunciando', usaConc: true },
  { id: 'estrategista', nome: 'Estrategista', desc: 'O ângulo que ninguém está usando', usaConc: true, usaDados: true },
  { id: 'copywriter', nome: 'Copywriter', desc: '10 anúncios com ângulos diferentes', usaDados: true, campo: 'Procedimento, público ou ideia (opcional)' },
  { id: 'analista', nome: 'Analista', desc: 'Nota no anúncio antes de pagar', usaDados: true, campo: 'Cole o texto do anúncio', imagem: true },
  { id: 'auditor', nome: 'Auditor', desc: 'Onde a verba está vazando', usaDados: true, campo: 'Observação (opcional)' },
]

const inline = s => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => p.startsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p)

function Markdown({ texto }) {
  const linhas = texto.split('\n')
  const out = []
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]
    if (l.trim().startsWith('|')) {
      const rows = []
      while (i < linhas.length && linhas[i].trim().startsWith('|')) { rows.push(linhas[i]); i++ }
      i--
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
      const body = rows.slice(1).filter(r => !/^\|?\s*:?-{2,}/.test(r.trim()))
      out.push(
        <div key={i} className="overflow-x-auto my-2">
          <table className="w-full text-sm">
            <thead><tr>{cells(rows[0]).map((c, j) => <th key={j} className="text-left text-xs text-gray-500 font-semibold pb-1 pr-3 border-b border-gray-200">{inline(c)}</th>)}</tr></thead>
            <tbody>{body.map((r, k) => <tr key={k} className="border-b border-gray-50">{cells(r).map((c, j) => <td key={j} className="py-1.5 pr-3 align-top">{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )
    } else if (/^#{1,3} /.test(l)) out.push(<h3 key={i} className="font-semibold text-gray-800 mt-4 mb-1">{inline(l.replace(/^#+ /, ''))}</h3>)
    else if (/^\s*[-*] /.test(l)) out.push(<p key={i} className="text-sm text-gray-700 pl-4 -indent-3">• {inline(l.replace(/^\s*[-*] /, ''))}</p>)
    else if (l.trim()) out.push(<p key={i} className="text-sm text-gray-700 my-1">{inline(l)}</p>)
  }
  return <div>{out}</div>
}

async function comprimir(file) {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1280 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = img.width * k; c.height = img.height * k
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return { media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1], preview: c.toDataURL('image/jpeg', 0.6) }
}

export default function TimeTrafegoIA({ config, ads, leads, periodo }) {
  const [agente, setAgente] = useState('auditor')
  const [entrada, setEntrada] = useState('')
  const [imagem, setImagem] = useState(null)
  const [espiao, setEspiao] = useState(null)
  const [textos, setTextos] = useState({})
  const [hist, setHist] = useState([])
  const [atual, setAtual] = useState(null)
  const [rodando, setRodando] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    supabase.from('configuracoes').select('chave,valor').in('chave', ['trafego_espiao', HIST]).then(({ data }) => {
      setEspiao(data?.find(d => d.chave === 'trafego_espiao')?.valor || null)
      setHist(data?.find(d => d.chave === HIST)?.valor || [])
    })
  }, [])

  useEffect(() => {
    if (!config?.token) return
    Promise.all((config.accounts || []).map(a =>
      fetch(`${GRAPH}/act_${a.id}/ads?fields=id,effective_status,creative{body}&limit=500&access_token=${config.token}`).then(r => r.json()).then(j => j.data || []).catch(() => [])
    )).then(listas => setTextos(Object.fromEntries(listas.flat().map(x => [x.id, { status: x.effective_status, texto: x.creative?.body || '' }]))))
  }, [config])

  const ag = AGENTES.find(a => a.id === agente)

  const dados = useMemo(() => {
    const linhas = [`Período: ${periodo}`, '', '## Anúncios (Meta)']
    ads.forEach(a => {
      const t = textos[a.id] || {}
      linhas.push(`- ${a.anuncio} [${t.status || '?'}] campanha "${a.campanha}" (${a.tipo}) | gasto R$${a.gasto.toFixed(0)} | freq ${a.frequencia?.toFixed(2) ?? '?'} | CTR ${a.ctr.toFixed(2)}% | conversas ${a.conversas}${a.conversas ? ` (R$${(a.gasto / a.conversas).toFixed(0)}/conv)` : ''}`)
      if (t.texto) linhas.push(`  texto: ${t.texto.replace(/\s+/g, ' ').slice(0, 280)}`)
    })
    const sim = v => v === true || /^(sim|true)/i.test(String(v ?? ''))
    const grupo = (lista, chave) => {
      const g = {}
      lista.forEach(l => { const k = chave(l); const x = (g[k] ||= [0, 0, 0, 0]); x[0]++; if (sim(l.agendou)) x[1]++; if (sim(l.compareceu)) x[2]++; if (sim(l.vendeu)) x[3]++ })
      return Object.entries(g).map(([k, v]) => `- ${k}: ${v[0]} leads, ${v[1]} agendaram, ${v[2]} compareceram, ${v[3]} vendas`)
    }
    linhas.push('', '## Funil por origem (planilha)', ...grupo(leads, l => (l.origem || '?').trim().toUpperCase()))
    linhas.push('', '## Funil por criativo — tráfego (nome do criativo = nome do anúncio no Meta)', ...grupo(leads.filter(l => /tr[aá]fego/i.test(l.origem || '')), l => (l.criativo || '(vazio)').trim().toUpperCase()))
    return linhas.join('\n')
  }, [ads, leads, textos, periodo])

  const concorrentes = useMemo(() => (espiao?.concorrentes || []).map(c =>
    `## ${c.nome}\n` + c.anuncios.map(a => `- [${a.dias ?? '?'} dias rodando | ${a.video ? 'vídeo' : 'imagem'}${a.usos > 1 ? ` | ${a.usos} variações` : ''} | CTA: ${a.cta}] ${a.anunciante}: ${a.texto.replace(/\s+/g, ' ')}`).join('\n')
  ).join('\n\n'), [espiao])

  async function rodar() {
    if (agente === 'analista' && !entrada.trim() && !imagem) return setErro('Cole o texto ou anexe a imagem do anúncio.')
    if (ag.usaConc && !concorrentes && !entrada.trim()) return setErro('Nenhum anúncio de concorrente salvo. Cole aqui os anúncios ou peça ao Claude Code para rodar o Espião.')
    setErro(''); setRodando(true); setAtual(null)
    try {
      const r = await fetch('/api/time-trafego', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agente, dados: ag.usaDados ? dados : null, concorrentes: ag.usaConc ? concorrentes : null, entrada, imagem: imagem && { media_type: imagem.media_type, data: imagem.data } }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Erro')
      const item = { agente, em: new Date().toISOString(), periodo, entrada: entrada.slice(0, 300), texto: j.texto }
      setAtual(item)
      const novo = [item, ...hist].slice(0, 30)
      setHist(novo)
      await supabase.from('configuracoes').upsert({ chave: HIST, valor: novo }, { onConflict: 'chave' })
    } catch (e) { setErro(e.message) }
    setRodando(false)
  }

  const histAg = hist.filter(h => h.agente === agente)
  const fmt = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {AGENTES.map((a, i) => (
          <button key={a.id} onClick={() => { setAgente(a.id); setAtual(null); setErro('') }}
            className={`text-left rounded-xl border p-3 transition ${agente === a.id ? 'border-gray-800 bg-gray-800 text-white' : 'border-gray-100 bg-white hover:border-gray-300'}`}>
            <p className="text-sm font-semibold">{i + 1}. {a.nome}</p>
            <p className={`text-xs ${agente === a.id ? 'text-gray-300' : 'text-gray-400'}`}>{a.desc}</p>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4 space-y-3">
        {ag.usaConc && (
          <p className="text-xs text-gray-500">
            {espiao?.atualizado_em
              ? <>Concorrentes lidos em {fmt(espiao.atualizado_em)}: {(espiao.concorrentes || []).map(c => `${c.nome} (${c.anuncios.length} anúncios)`).join(', ')}. Para atualizar, peça ao Claude Code: <em>"roda o espião"</em>.</>
              : <>Nenhum concorrente lido ainda. Peça ao Claude Code: <em>"roda o espião"</em> — ou cole abaixo os anúncios do concorrente.</>}
          </p>
        )}
        {ag.usaDados && <p className="text-xs text-gray-500">Usa os dados de {periodo}: {ads.length} anúncios do Meta + {leads.length} leads da planilha.</p>}

        <textarea value={entrada} onChange={e => setEntrada(e.target.value)} rows={agente === 'analista' ? 5 : 2}
          placeholder={ag.campo || 'Anúncios de outro concorrente ou observação (opcional)'}
          className="w-full border border-gray-200 rounded-lg p-2 text-sm" />

        {ag.imagem && (
          <div className="flex items-center gap-3">
            <label className="text-sm px-3 py-1.5 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50">
              {imagem ? 'Trocar imagem' : 'Anexar imagem'}
              <input type="file" accept="image/*" className="hidden" onChange={async e => e.target.files[0] && setImagem(await comprimir(e.target.files[0]))} />
            </label>
            {imagem && <><img src={imagem.preview} alt="" className="h-14 rounded" /><button onClick={() => setImagem(null)} className="text-xs text-gray-400 hover:text-red-500">remover</button></>}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button onClick={rodar} disabled={rodando} className="px-4 py-2 rounded-lg bg-gray-800 text-white text-sm font-medium disabled:opacity-50">
            {rodando ? 'Analisando…' : `Rodar ${ag.nome}`}
          </button>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
        </div>
      </div>

      {atual && (
        <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-5">
          <div className="flex justify-between items-center mb-2">
            <p className="text-xs text-gray-400">{ag.nome} · {fmt(atual.em)} · {atual.periodo}</p>
            <button onClick={() => setAtual(null)} className="text-xs text-gray-400 hover:text-gray-700">anteriores</button>
          </div>
          <Markdown texto={atual.texto} />
        </div>
      )}

      {!atual && histAg.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
          <h3 className="font-semibold text-gray-700 mb-2 text-sm">Relatórios anteriores — {ag.nome}</h3>
          <div className="space-y-1">
            {histAg.map((h, i) => (
              <button key={i} onClick={() => setAtual(h)} className="block w-full text-left text-sm px-2 py-1.5 rounded hover:bg-gray-50">
                <span className="text-gray-700">{fmt(h.em)}</span> <span className="text-gray-400">· {h.periodo}{h.entrada ? ` · ${h.entrada.slice(0, 60)}` : ''}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
