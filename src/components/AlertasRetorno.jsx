import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { usePacientes } from '../context/PacientesContext'

export const RETORNAR_EM = [
  ['1M', 'Um mês', 1], ['2M', 'Dois meses', 2], ['3M', 'Três meses', 3],
  ['6M', 'Seis meses', 6], ['1Y', 'Um ano', 12], ['SPECIFIC', 'Data Específica', 0],
]
const PROFISSIONAL_PADRAO = 'Amanda Lima Silva'
const pad = n => String(n).padStart(2, '0')
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fmt = k => k ? k.split('-').reverse().join('/') : ''
const rotulo = a => a.retornar_em && a.retornar_em !== 'SPECIFIC'
  ? RETORNAR_EM.find(r => r[0] === a.retornar_em)?.[1] || fmt(a.data)
  : fmt(a.data).slice(0, 5)
const somaMeses = n => { const d = new Date(); d.setMonth(d.getMonth() + n); return dateKey(d) }
const waLink = tel => { const t = (tel || '').replace(/\D/g, ''); return t ? `https://wa.me/${t.length <= 11 ? '55' + t : t}` : null }

function WhatsIcon({ ativo }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill={ativo ? '#25D366' : '#d1d5db'}>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2z" />
    </svg>
  )
}

function PopoverAlerta({ a, pos, onClose, onEditar, onExcluir, onAgendar }) {
  const ref = useRef(null)
  const [confirmar, setConfirmar] = useState(false)
  useEffect(() => {
    const fora = e => { if (ref.current && !ref.current.contains(e.target)) onClose() }
    const esc = e => { if (e.key === 'Escape') onClose() }
    setTimeout(() => document.addEventListener('mousedown', fora), 0)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc) }
  }, [onClose])
  const W = 280
  const top = Math.min(Math.max(8, pos.y - 20), window.innerHeight - 300)
  const wa = waLink(a.telefone)
  return createPortal(
    <div ref={ref} className="fixed z-[60] bg-white rounded-lg shadow-2xl border border-gray-200 text-sm p-4 space-y-2" style={{ left: pos.x, top, width: W }}>
      <button onClick={onClose} className="absolute top-2 right-3 text-gray-400 hover:text-gray-600 text-lg leading-none">×</button>
      <p><span className="font-semibold">Paciente:</span> <span className="text-blue-600">{a.paciente}</span></p>
      <p><span className="font-semibold">Data:</span> {fmt(a.data)}</p>
      <p className="flex items-center gap-2"><span className="font-semibold">Telefone:</span> {a.telefone || '—'}
        {wa && <a href={wa} target="_blank" rel="noreferrer" title="WhatsApp"><WhatsIcon ativo /></a>}</p>
      <p><span className="font-semibold">Profissional:</span> {a.profissional || PROFISSIONAL_PADRAO}</p>
      <p><span className="font-semibold">Motivo:</span> {a.motivo || '—'}</p>
      <p><span className="font-semibold">Obs:</span> {a.obs || ''}</p>
      <div className="flex justify-center items-center gap-3 pt-1">
        {confirmar
          ? <span className="flex items-center gap-1 text-xs"><span className="text-red-500">Excluir alerta?</span>
              <button onClick={onExcluir} className="px-2 py-1 rounded text-red-600 font-semibold hover:bg-red-50">Sim</button>
              <button onClick={() => setConfirmar(false)} className="px-2 py-1 rounded text-gray-500 hover:bg-gray-50">Não</button></span>
          : <>
              <button onClick={() => setConfirmar(true)} title="Excluir" className="w-8 h-8 rounded-full hover:bg-gray-100">🗑️</button>
              <button onClick={onEditar} title="Editar" className="w-8 h-8 rounded-full hover:bg-gray-100">✏️</button>
              <button onClick={onAgendar} title="Agendar" className="w-8 h-8 rounded-full hover:bg-gray-100">📅</button>
            </>}
      </div>
    </div>,
    document.body
  )
}

function ModalAlerta({ inicial, profissionais, onClose, onSave }) {
  const { pacientes } = usePacientes()
  const [f, setF] = useState(() => ({ paciente: '', paciente_id: null, telefone: '', profissional: PROFISSIONAL_PADRAO, motivo: '', retornar_em: '1M', data: '', obs: '', ...inicial }))
  const [sug, setSug] = useState([])
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const especifica = f.retornar_em === 'SPECIFIC'
  const valido = f.paciente.trim() && (!especifica || f.data)
  const salvar = () => {
    const meses = RETORNAR_EM.find(r => r[0] === f.retornar_em)?.[2] || 0
    const mudouPrazo = !inicial.id || inicial.retornar_em !== f.retornar_em
    const data = especifica ? f.data : (mudouPrazo ? somaMeses(meses) : f.data)
    onSave({ ...f, data })
  }
  const campo = 'w-full border-0 border-b border-gray-300 px-1 py-1.5 text-sm focus:outline-none focus:border-orange-400 bg-transparent'
  return createPortal(
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-3" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <p className="font-semibold text-gray-800">Alerta de Retorno</p>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="relative">
              <label className="text-xs text-gray-500">Paciente</label>
              <input value={f.paciente} autoFocus className={campo}
                onChange={e => { const v = e.target.value; setF(x => ({ ...x, paciente: v, paciente_id: null }))
                  setSug(v.length >= 2 ? pacientes.filter(p => (p.nome || '').toLowerCase().includes(v.toLowerCase())).slice(0, 6) : []) }}
                onBlur={() => setTimeout(() => setSug([]), 150)} />
              {sug.length > 0 && (
                <div className="absolute top-full left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-lg z-10 mt-1 overflow-hidden">
                  {sug.map(p => (
                    <button key={p.id} onMouseDown={() => { setF(x => ({ ...x, paciente: p.nome, paciente_id: p.id, telefone: p.whatsapp || x.telefone })); setSug([]) }}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-orange-50 border-b border-gray-50 last:border-0">
                      <p className="font-semibold text-gray-800">{p.nome}</p>
                      {p.whatsapp && <p className="text-xs text-gray-400">{p.whatsapp}</p>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="text-xs text-gray-500">Profissional</label>
              <select value={f.profissional || ''} onChange={e => set('profissional', e.target.value)} className={campo}>
                {[...new Set([PROFISSIONAL_PADRAO, ...profissionais])].map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500">Motivo</label>
            <input value={f.motivo || ''} onChange={e => set('motivo', e.target.value)} className={campo} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-gray-500">Retornar em</label>
              <select value={f.retornar_em} onChange={e => set('retornar_em', e.target.value)} className={campo}>
                {RETORNAR_EM.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            {especifica && (
              <div>
                <label className="text-xs text-gray-500">Data</label>
                <input type="date" value={f.data || ''} onChange={e => set('data', e.target.value)} className={campo} />
              </div>
            )}
          </div>
          <div>
            <label className="text-xs text-gray-500">Telefone</label>
            <input value={f.telefone || ''} onChange={e => set('telefone', e.target.value)} className={campo} />
          </div>
          <div>
            <label className="text-xs text-gray-500">Observações</label>
            <input value={f.obs || ''} onChange={e => set('obs', e.target.value)} className={campo} />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-gray-100">
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-orange-400 text-sm font-semibold text-orange-500 hover:bg-orange-50">Cancelar</button>
          <button onClick={salvar} disabled={!valido} className="px-6 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-sm font-semibold">Salvar</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default function AlertasRetorno({ profissionais = [], modalNovo, setModalNovo, onAgendar }) {
  const { clinicaId } = useAuth()
  const [lista, setLista] = useState([])
  const [aberto, setAberto] = useState(true)
  const [busca, setBusca] = useState(null)
  const [pop, setPop] = useState(null)
  const [editar, setEditar] = useState(null)

  const carregar = useCallback(async () => {
    if (!clinicaId) return
    const { data, error } = await supabase.from('alertas_retorno').select('*')
      .eq('clinica_id', clinicaId).eq('status', 'pendente').order('data', { ascending: false }).limit(2000)
    if (!error) setLista(data || [])
  }, [clinicaId])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    if (!clinicaId) return
    let t
    const ch = supabase.channel(`alertas-retorno:${clinicaId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alertas_retorno', filter: `clinica_id=eq.${clinicaId}` }, () => { clearTimeout(t); t = setTimeout(carregar, 400) })
      .subscribe()
    return () => { clearTimeout(t); supabase.removeChannel(ch) }
  }, [clinicaId, carregar])

  const salvar = async (dados) => {
    const row = {
      id: dados.id || `al_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, clinica_id: clinicaId,
      paciente: dados.paciente.trim(), paciente_id: dados.paciente_id || null, telefone: dados.telefone || '',
      profissional: dados.profissional || PROFISSIONAL_PADRAO, motivo: dados.motivo || null, retornar_em: dados.retornar_em,
      data: dados.data, obs: dados.obs || null, status: dados.status || 'pendente', origem: dados.origem || 'app', clinicorp_id: dados.clinicorp_id || null,
    }
    setLista(p => [...p.filter(x => x.id !== row.id), ...(row.status === 'pendente' ? [row] : [])].sort((x, y) => y.data.localeCompare(x.data)))
    setEditar(null); setModalNovo?.(false)
    const { error } = await supabase.from('alertas_retorno').upsert(row, { onConflict: 'id' })
    if (error) { alert('Erro ao salvar alerta: ' + error.message); carregar() }
  }
  const excluir = async (a) => {
    setPop(null)
    setLista(p => p.filter(x => x.id !== a.id))
    const { error } = await supabase.from('alertas_retorno').delete().eq('id', a.id)
    if (error) { alert('Erro ao excluir alerta: ' + error.message); carregar() }
  }

  const filtrada = busca ? lista.filter(a => a.paciente.toLowerCase().includes(busca.toLowerCase())) : lista

  return (
    <div className="mx-2 mb-3">
      <div className="flex items-center gap-1 px-1 py-1">
        <p className="flex-1 text-xs font-semibold text-gray-600">Alertas de Retorno <span className="text-gray-400 font-normal">({lista.length})</span></p>
        <button onClick={() => setAberto(v => !v)} className="w-5 h-5 text-gray-500 hover:text-gray-700 text-xs">{aberto ? '▲' : '▼'}</button>
        <button onClick={() => setBusca(b => b === null ? '' : null)} title="Filtrar" className="w-5 h-5 text-gray-500 hover:text-gray-700 text-xs">🔍</button>
      </div>
      {aberto && (
        <>
          {busca !== null && (
            <input autoFocus value={busca} onChange={e => setBusca(e.target.value)} placeholder="Filtrar pelo nome"
              className="w-full border-0 border-b border-gray-200 px-1 py-1 text-xs focus:outline-none focus:border-orange-400 mb-1" />
          )}
          <div className="max-h-[420px] overflow-y-auto">
            {filtrada.map(a => {
              const wa = waLink(a.telefone)
              const vencido = a.data <= dateKey(new Date())
              return (
                <div key={a.id} className="flex items-center gap-1 px-1 py-1.5 border-b border-gray-50 hover:bg-gray-50 cursor-pointer"
                  onClick={e => setPop({ a, pos: { x: e.currentTarget.getBoundingClientRect().right + 4, y: e.clientY } })}>
                  <p className="flex-1 min-w-0 text-xs text-gray-700 truncate" title={a.paciente}>{a.paciente}</p>
                  <span className={`text-[11px] whitespace-nowrap ${vencido ? 'text-gray-600' : 'text-gray-400'}`}>{rotulo(a)}</span>
                  {wa
                    ? <a href={wa} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} title="WhatsApp"><WhatsIcon ativo /></a>
                    : <WhatsIcon />}
                </div>
              )
            })}
            {!filtrada.length && <p className="text-[11px] text-gray-400 px-1 py-2">Nenhum alerta</p>}
          </div>
        </>
      )}
      {pop && (
        <PopoverAlerta a={pop.a} pos={pop.pos} onClose={() => setPop(null)}
          onEditar={() => { setEditar(pop.a); setPop(null) }}
          onExcluir={() => excluir(pop.a)}
          onAgendar={() => { const a = pop.a; setPop(null); onAgendar?.(a, () => salvar({ ...a, status: 'agendado' })) }} />
      )}
      {(editar || modalNovo) && (
        <ModalAlerta inicial={editar || {}} profissionais={profissionais}
          onClose={() => { setEditar(null); setModalNovo?.(false) }} onSave={salvar} />
      )}
    </div>
  )
}
