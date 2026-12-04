import { useState, useRef, useEffect } from 'react'
import { supabase } from '../lib/supabase'

const CHAVE = 'assistente_ia_conversa'
const SUGESTOES = [
  'Quais foram os 5 stories com mais visualizações em novembro e o que eles têm em comum?',
  'Qual o melhor horário para postar stories?',
  'Quantos seguidores novos entraram em novembro?',
  'Como foram os leads e vendas de novembro?',
]

function inline(txt) {
  return txt.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p))
}

function Texto({ texto }) {
  return (
    <div className="space-y-1">
      {texto.split('\n').map((l, i) => {
        if (/^#{1,4}\s/.test(l)) return <p key={i} className="font-bold text-gray-800 mt-2">{inline(l.replace(/^#+\s/, ''))}</p>
        if (/^\s*[-*]\s/.test(l)) return <p key={i} className="pl-4 -indent-3">• {inline(l.replace(/^\s*[-*]\s/, ''))}</p>
        if (!l.trim()) return <div key={i} className="h-1" />
        return <p key={i}>{inline(l)}</p>
      })}
    </div>
  )
}

export default function AssistenteIA() {
  const [msgs, setMsgs] = useState(() => { try { return JSON.parse(localStorage.getItem(CHAVE)) || [] } catch { return [] } })
  const [entrada, setEntrada] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const fimRef = useRef(null)

  useEffect(() => { localStorage.setItem(CHAVE, JSON.stringify(msgs.slice(-40))) }, [msgs])
  useEffect(() => { fimRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, carregando])

  const enviar = async (texto) => {
    const t = (texto ?? entrada).trim()
    if (!t || carregando) return
    const novas = [...msgs, { role: 'user', content: t }]
    setMsgs(novas); setEntrada(''); setErro(''); setCarregando(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const r = await fetch('/api/assistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
        body: JSON.stringify({ messages: novas.map(({ role, content }) => ({ role, content })) }),
      })
      const j = await r.json().catch(() => ({ error: `Erro ${r.status}` }))
      if (!r.ok) throw new Error(j.error || `Erro ${r.status}`)
      setMsgs([...novas, { role: 'assistant', content: j.texto, ferramentas: j.ferramentas }])
    } catch (e) {
      setErro(e.message)
    }
    setCarregando(false)
  }

  return (
    <div className="p-3 sm:p-6 h-full flex flex-col max-w-4xl mx-auto w-full" style={{ minHeight: 'calc(100vh - 2rem)' }}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-gray-800">Assistente IA</h1>
          <p className="text-xs text-gray-400">Pergunte sobre stories, seguidores, leads, vendas e anúncios. Só lê os dados, não altera nada.</p>
        </div>
        {msgs.length > 0 && (
          <button onClick={() => { setMsgs([]); setErro('') }} className="text-xs text-gray-500 hover:text-gray-800 border border-gray-200 rounded-lg px-3 py-1.5 shrink-0">Nova conversa</button>
        )}
      </div>

      <div className="flex-1 bg-white rounded-2xl border border-gray-100 p-3 sm:p-4 overflow-y-auto space-y-3" style={{ maxHeight: 'calc(100vh - 14rem)' }}>
        {msgs.length === 0 && (
          <div className="py-6">
            <p className="text-sm text-gray-500 mb-3">Sugestões:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SUGESTOES.map(s => (
                <button key={s} onClick={() => enviar(s)} className="text-left text-sm text-gray-700 bg-gray-50 hover:bg-brand-50 border border-gray-100 rounded-xl p-3">{s}</button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[90%] sm:max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${m.role === 'user' ? 'bg-brand-600 text-white whitespace-pre-wrap' : 'bg-gray-50 text-gray-700 border border-gray-100'}`}>
              {m.role === 'user' ? m.content : <Texto texto={m.content} />}
              {m.ferramentas?.length > 0 && <p className="text-[10px] text-gray-400 mt-2">consultou: {[...new Set(m.ferramentas)].join(', ')}</p>}
            </div>
          </div>
        ))}
        {carregando && (
          <div className="flex justify-start">
            <div className="bg-gray-50 border border-gray-100 rounded-2xl px-4 py-2.5 text-sm text-gray-400 animate-pulse">Analisando os dados…</div>
          </div>
        )}
        {erro && <p className="text-xs text-red-500">Erro: {erro}</p>}
        <div ref={fimRef} />
      </div>

      <form onSubmit={e => { e.preventDefault(); enviar() }} className="mt-3 flex gap-2">
        <textarea
          value={entrada}
          onChange={e => setEntrada(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }}
          rows={2}
          placeholder="Ex.: Qual story deu mais visualização essa semana e por quê?"
          className="flex-1 resize-none border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-brand-400"
        />
        <button type="submit" disabled={carregando || !entrada.trim()} className="px-4 rounded-xl text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50">Enviar</button>
      </form>
    </div>
  )
}
