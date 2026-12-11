import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

const TZ = 'America/Sao_Paulo'
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const n = v => (v || 0).toLocaleString('pt-BR')

function partesBR(iso) {
  const d = new Date(iso)
  const hora = parseInt(new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', hour12: false }).format(d), 10) % 24
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(d))
  const label = d.toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  return { hora, dia, label }
}

function mediaPor(stories, chave) {
  const g = {}
  stories.forEach(s => {
    const k = s[chave]
    if (k < 0) return
    g[k] = g[k] || { soma: 0, qtd: 0 }
    g[k].soma += s.views || 0
    g[k].qtd++
  })
  return Object.entries(g).map(([k, v]) => ({ k: Number(k), media: v.soma / v.qtd, qtd: v.qtd }))
}

function Barras({ titulo, itens, label }) {
  const max = Math.max(1, ...itens.map(i => i.media))
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4">
      <p className="text-xs font-semibold text-gray-500 mb-3">{titulo}</p>
      {itens.length === 0 ? <p className="text-xs text-gray-400">Sem dados</p> : (
        <div className="space-y-1.5">
          {itens.map(i => (
            <div key={i.k} className="flex items-center gap-2 text-xs">
              <span className="w-12 text-gray-500 shrink-0">{label(i.k)}</span>
              <div className="flex-1 bg-gray-100 rounded-full h-3 overflow-hidden">
                <div className="h-3 rounded-full" style={{ width: `${(i.media / max) * 100}%`, background: 'linear-gradient(90deg, #ee2a7b, #6228d7)' }} />
              </div>
              <span className="w-20 text-right text-gray-700 shrink-0">{n(Math.round(i.media))} <span className="text-gray-400">({i.qtd})</span></span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const ORDENS = { data: 'Data', reach: 'Alcance', replies: 'Respostas' }

function Galeria({ stories: todos, urls }) {
  const [ordem, setOrdem] = useState('data')
  const [aberto, setAberto] = useState(null)
  const stories = todos.filter(s => urls[s.imagem_path])
  const semImagem = todos.length - stories.length
  if (!stories.length) return null

  const diaDe = s => new Date(s.publicado_em).toLocaleDateString('pt-BR', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit' })
  const pontos = s => (s.replies || 0) + (s.shares || 0) + (s.profile_visits || 0) + (s.follows || 0)
  const porDia = todos.reduce((g, s) => ((g[diaDe(s)] = g[diaDe(s)] || []).push(s), g), {})
  const destaques = new Set()
  Object.values(porDia).forEach(lista => {
    const media = lista.reduce((a, s) => a + pontos(s), 0) / lista.length
    lista.forEach(s => { if (pontos(s) >= 2 && pontos(s) >= media * 2) destaques.add(s.id) })
  })

  const grupos = ordem === 'data'
    ? Object.entries(stories.reduce((g, s) => ((g[diaDe(s)] = g[diaDe(s)] || []).push(s), g), {}))
    : [[`Ordenado por ${ORDENS[ordem].toLowerCase()}`, [...stories].sort((a, b) => (b[ordem] || 0) - (a[ordem] || 0))]]

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4 mb-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <p className="text-xs font-semibold text-gray-500">Galeria de stories</p>
          <p className="text-[10px] text-gray-400"><span className="inline-block w-2 h-2 rounded-full ring-2 ring-green-500 mr-1 align-middle" />destaque do dia: respostas + compartilhamentos + visitas + seguidores pelo menos 2x a média do dia</p>
          {semImagem > 0 && <p className="text-[10px] text-gray-400">{semImagem} stories sem imagem salva (antes de 04/12) aparecem só na tabela abaixo</p>}
        </div>
        <div className="flex gap-1">
          {Object.entries(ORDENS).map(([k, l]) => (
            <button key={k} onClick={() => setOrdem(k)} className={`px-2.5 py-1 rounded-lg text-xs font-medium ${ordem === k ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>{l}</button>
          ))}
        </div>
      </div>
      <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
        {grupos.map(([titulo, lista]) => (
          <div key={titulo}>
            <p className="text-xs text-gray-400 mb-2 capitalize">{titulo} · {lista.length}</p>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2 p-1">
              {lista.map(s => {
                const img = urls[s.imagem_path]
                return (
                  <button key={s.id} onClick={() => setAberto(s)} className="text-left group">
                    <div className={`relative aspect-[9/16] rounded-lg overflow-hidden bg-gray-100 ${destaques.has(s.id) ? 'ring-[3px] ring-green-500 ring-offset-2' : ''}`} title={destaques.has(s.id) ? 'Destaque do dia' : undefined}>
                      {img ? <img src={img} alt="" loading="lazy" className="w-full h-full object-cover group-hover:opacity-90" /> : <div className="w-full h-full flex items-center justify-center text-[10px] text-gray-400 text-center px-1">sem imagem</div>}
                      {s.media_type === 'VIDEO' && <span className="absolute top-1 right-1 bg-black/60 text-white text-[10px] rounded px-1">▶</span>}
                    </div>
                    <p className="text-[10px] text-gray-500 mt-1 leading-tight">{s.label.slice(-5)} · {n(s.reach)} alc.</p>
                    <p className="text-[10px] text-gray-400 leading-tight">{n(s.replies)} resp. · {n(s.profile_visits)} visitas</p>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {aberto && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3" onClick={() => setAberto(null)}>
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-auto flex flex-col sm:flex-row" onClick={e => e.stopPropagation()}>
            <div className="sm:w-1/2 bg-black flex items-center justify-center">
              {urls[aberto.video_path]
                ? <video src={urls[aberto.video_path]} poster={urls[aberto.imagem_path]} controls autoPlay playsInline className="max-h-[80vh] w-full object-contain" />
                : urls[aberto.imagem_path]
                  ? <img src={urls[aberto.imagem_path]} alt="" className="max-h-[80vh] w-full object-contain" />
                  : <p className="text-xs text-gray-400 p-10">Imagem não salva</p>}
            </div>
            <div className="sm:w-1/2 p-4 text-sm">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <p className="font-bold text-gray-800">{aberto.label}</p>
                  <p className="text-xs text-gray-400">{aberto.media_type === 'VIDEO' ? 'Vídeo' : 'Foto'}</p>
                </div>
                <button onClick={() => setAberto(null)} className="text-gray-400 hover:text-gray-700 text-lg leading-none">×</button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[['Visualizações', 'views'], ['Alcance', 'reach'], ['Respostas', 'replies'], ['Compartilhamentos', 'shares'], ['Visitas ao perfil', 'profile_visits'], ['Seguidores', 'follows'], ['Avançou', 'tap_forward'], ['Voltou', 'tap_back'], ['Saiu', 'tap_exit']].map(([l, k]) => (
                  <div key={k} className="bg-gray-50 rounded-lg p-2"><p className="text-gray-500">{l}</p><p className="font-semibold text-gray-800">{n(aberto[k])}</p></div>
                ))}
              </div>
              {aberto.legenda && <p className="text-xs text-gray-600 mt-3 whitespace-pre-line">{aberto.legenda}</p>}
              {aberto.permalink && <a href={aberto.permalink} target="_blank" rel="noreferrer" className="inline-block mt-3 text-xs text-pink-600 underline">Abrir no Instagram</a>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function StoriesInstagram({ mes, ano }) {
  const [stories, setStories] = useState([])
  const [semTabela, setSemTabela] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [sincronizando, setSincronizando] = useState(false)
  const [msg, setMsg] = useState('')
  const [urls, setUrls] = useState({})

  const carregar = useCallback(async () => {
    setCarregando(true)
    const ini = new Date(Date.UTC(ano, mes, 1, 3)).toISOString()
    const fim = new Date(Date.UTC(ano, mes + 1, 1, 3)).toISOString()
    const { data, error } = await supabase.from('instagram_stories').select('*').gte('publicado_em', ini).lt('publicado_em', fim).order('publicado_em', { ascending: false })
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message)) setSemTabela(true)
      setStories([])
    } else {
      setSemTabela(false)
      setStories((data || []).map(s => ({ ...s, ...partesBR(s.publicado_em) })))
      const paths = (data || []).flatMap(s => [s.imagem_path, s.video_path]).filter(Boolean)
      if (paths.length) {
        const { data: assinadas } = await supabase.storage.from('stories').createSignedUrls(paths, 6 * 3600)
        setUrls(Object.fromEntries((assinadas || []).filter(a => a.signedUrl).map(a => [a.path, a.signedUrl])))
      } else setUrls({})
    }
    setCarregando(false)
  }, [mes, ano])

  useEffect(() => { carregar() }, [carregar])

  const sincronizar = async () => {
    setSincronizando(true); setMsg('')
    try {
      const r = await fetch('/api/instagram-sync?tipo=stories')
      const j = await r.json()
      setMsg(r.ok ? `${j.stories} stories no ar atualizados` : `Erro: ${j.error}`)
      await carregar()
    } catch (e) { setMsg(`Erro: ${e.message}`) }
    setSincronizando(false)
  }

  const total = stories.reduce((a, s) => a + (s.views || 0), 0)
  const media = stories.length ? total / stories.length : 0
  const pico = stories.reduce((m, s) => (!m || (s.views || 0) > (m.views || 0) ? s : m), null)
  const porHora = mediaPor(stories, 'hora').sort((a, b) => a.k - b.k)
  const porDia = mediaPor(stories, 'dia').sort((a, b) => a.k - b.k)
  const confiaveis = arr => (arr.some(i => i.qtd >= 3) ? arr.filter(i => i.qtd >= 3) : arr)
  const melhorHora = [...confiaveis(porHora)].sort((a, b) => b.media - a.media)[0]
  const melhorDia = [...confiaveis(porDia)].sort((a, b) => b.media - a.media)[0]

  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-base font-bold text-gray-800">Stories</h2>
          <p className="text-xs text-gray-400">Salvos automaticamente a cada 1h enquanto estão no ar (a API só libera dados nas 24h do story)</p>
        </div>
        <div className="flex items-center gap-2">
          {msg && <span className="text-xs text-gray-500">{msg}</span>}
          <button onClick={sincronizar} disabled={sincronizando || semTabela} className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white disabled:opacity-50" style={{ background: 'linear-gradient(135deg, #ee2a7b, #6228d7)' }}>
            {sincronizando ? 'Sincronizando…' : 'Sincronizar stories'}
          </button>
        </div>
      </div>

      {semTabela ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-800">
          A tabela <code>instagram_stories</code> ainda não existe. Rode o arquivo <code>supabase/instagram_stories.sql</code> no SQL Editor do Supabase.
        </div>
      ) : carregando ? (
        <div className="bg-white rounded-2xl h-20 border border-gray-100 animate-pulse" />
      ) : stories.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-6 text-center text-xs text-gray-400">Nenhum story salvo neste mês.</div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
            <div className="bg-white rounded-2xl border border-gray-100 p-4"><p className="text-xs text-gray-500">Stories</p><p className="text-xl font-bold text-gray-800">{stories.length}</p><p className="text-xs text-gray-400">{n(total)} visualizações</p></div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4"><p className="text-xs text-gray-500">Média por story</p><p className="text-xl font-bold text-gray-800">{n(Math.round(media))}</p></div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4"><p className="text-xs text-gray-500">Pico</p><p className="text-xl font-bold text-gray-800">{n(pico?.views)}</p><p className="text-xs text-gray-400">{pico?.label}</p></div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4"><p className="text-xs text-gray-500">Melhor horário / dia</p><p className="text-xl font-bold text-gray-800">{melhorHora ? `${melhorHora.k}h` : '—'} · {melhorDia ? DIAS[melhorDia.k] : '—'}</p><p className="text-xs text-gray-400">maior média (mín. 3 stories)</p></div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            <Barras titulo="Média de visualizações por horário de postagem (qtd)" itens={porHora} label={k => `${k}h`} />
            <Barras titulo="Média de visualizações por dia da semana (qtd)" itens={porDia} label={k => DIAS[k]} />
          </div>

          <Galeria stories={stories} urls={urls} />

          <div className="bg-white rounded-2xl border border-gray-100 overflow-auto max-h-[480px]">
            <table className="w-full text-xs min-w-[720px]">
              <thead className="bg-gray-50 text-gray-500 sticky top-0 z-10">
                <tr>
                  <th className="text-left p-2">Story</th>
                  <th className="text-right p-2">Visualizações</th>
                  <th className="text-right p-2">Alcance</th>
                  <th className="text-right p-2">Respostas</th>
                  <th className="text-right p-2">Compart.</th>
                  <th className="text-right p-2">Visitas perfil</th>
                  <th className="text-right p-2">Seguidores</th>
                  <th className="text-right p-2">Avançou</th>
                  <th className="text-right p-2">Saiu</th>
                </tr>
              </thead>
              <tbody>
                {stories.map(s => (
                  <tr key={s.id} className={`border-t border-gray-100 ${s.id === pico?.id ? 'bg-pink-50' : ''}`}>
                    <td className="p-2">
                      <a href={s.permalink} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:underline">
                        {urls[s.imagem_path] || s.thumbnail_url ? <img src={urls[s.imagem_path] || s.thumbnail_url} alt="" className="w-8 h-12 object-cover rounded" onError={e => { e.currentTarget.style.display = 'none' }} /> : <div className="w-8 h-12 rounded bg-gray-100" />}
                        <span className="text-gray-700">{s.label}<span className="text-gray-400"> · {s.media_type === 'VIDEO' ? 'vídeo' : 'foto'}</span></span>
                      </a>
                    </td>
                    <td className="p-2 text-right font-semibold text-gray-800">{n(s.views)}</td>
                    <td className="p-2 text-right">{n(s.reach)}</td>
                    <td className="p-2 text-right">{n(s.replies)}</td>
                    <td className="p-2 text-right">{n(s.shares)}</td>
                    <td className="p-2 text-right">{n(s.profile_visits)}</td>
                    <td className="p-2 text-right">{n(s.follows)}</td>
                    <td className="p-2 text-right">{n(s.tap_forward)}</td>
                    <td className="p-2 text-right">{n(s.tap_exit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
