import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { usePacientes } from '../context/PacientesContext'
import { getFeriado } from '../lib/feriados'
import AlertasRetorno from '../components/AlertasRetorno'

const H_INI = 7, H_FIM = 21, SLOT_PX = 22
const HORARIOS = []
for (let h = H_INI; h < H_FIM; h++) for (let m = 0; m < 60; m += 15) HORARIOS.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
const HORARIOS_FIM = [...HORARIOS.slice(1), `${H_FIM}:00`]

const DIAS_CURTO = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

export const STATUS_AGENDA = [
  { v: '', label: 'Sem status', cor: '#9ca3af' },
  { v: '1-Confirmado', label: '1-Confirmado', cor: '#3b82f6' },
  { v: '2-Em espera', label: '2-Em espera', cor: '#f59e0b' },
  { v: '3-Em atendimento', label: '3-Em atendimento', cor: '#8b5cf6' },
  { v: '4-Atendido', label: '4-Atendido', cor: '#22c55e' },
  { v: '5-Atrasado', label: '5-Atrasado', cor: '#f97316' },
  { v: '6-Ligar', label: '6-Ligar', cor: '#06b6d4' },
  { v: '7-Pendente produtos', label: '7-Pendente produtos', cor: '#ec4899' },
  { v: '8-Faltou', label: '8-Faltou', cor: '#ef4444' },
]
const corStatus = s => STATUS_AGENDA.find(x => x.v === s)?.cor || '#9ca3af'

const CATEGORIAS_BASE = [
  ['Consulta Paciente Novo', '#99F1FF'], ['Consulta', '#00ffff'], ['Consulta On line', '#bbdefb'],
  ['Paciente Recorrente - Consulta', '#AEA1FF'], ['Procedimento', '#A4DD00'], ['Procedimento Amanda', '#aed581'],
  ['Retorno', '#ffab91'], ['Paciente Modelo', '#F44E3B'], ['Paciente sem receita', '#FE9200'], ['ULTRAFORMER', '#ca8686'],
]
const MARCADORES_BASE = [['Venda', '#194D33'], ['Possível venda', '#3f51b5']]
const COR_BLOQUEIO = '#2196f3'
const COR_PADRAO = '#e5e7eb'
const PROFISSIONAL_PADRAO = 'Amanda Lima Silva'

const pad = n => String(n).padStart(2, '0')
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
const addDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const min = t => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + (m || 0) }
const hhmm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
const fimDe = a => a.hora_fim || hhmm(min(a.time) + (a.duracao || 30))
const inicioSemana = d => addDias(d, -d.getDay())
const textoSobre = hex => {
  const h = (hex || '#ffffff').replace('#', '')
  if (h.length < 6) return '#1f2937'
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16))
  return (r * 299 + g * 587 + b * 114) / 1000 < 140 ? '#ffffff' : '#1f2937'
}
const novoId = () => `ag_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

function layoutDia(itens) {
  const ev = itens.map(a => ({ a, s: min(a.time), e: Math.max(min(fimDe(a)), min(a.time) + 15) })).sort((x, y) => x.s - y.s || y.e - x.e)
  const out = []
  let cluster = [], lanes = [], clusterFim = -1
  const fecha = () => { cluster.forEach(c => { c.cols = lanes.length }); out.push(...cluster); cluster = []; lanes = [] }
  for (const x of ev) {
    if (x.s >= clusterFim && cluster.length) fecha()
    let lane = lanes.findIndex(e => e <= x.s)
    if (lane === -1) { lane = lanes.length; lanes.push(x.e) } else lanes[lane] = x.e
    x.lane = lane
    cluster.push(x)
    clusterFim = Math.max(clusterFim, x.e)
  }
  if (cluster.length) fecha()
  return out
}

function MiniCalendario({ selecionado, onSelect }) {
  const [ref, setRef] = useState(new Date(selecionado.getFullYear(), selecionado.getMonth(), 1))
  useEffect(() => { setRef(new Date(selecionado.getFullYear(), selecionado.getMonth(), 1)) }, [selecionado])
  const ini = inicioSemana(ref)
  const hoje = dateKey(new Date()), sel = dateKey(selecionado)
  return (
    <div className="px-2 py-3">
      <div className="flex items-center justify-between mb-1">
        <button onClick={() => setRef(new Date(ref.getFullYear(), ref.getMonth() - 1, 1))} className="w-6 h-6 rounded hover:bg-gray-100 text-gray-500">‹</button>
        <div className="text-center leading-tight">
          <p className="text-sm font-semibold tracking-[0.2em] text-gray-600 uppercase">{MESES[ref.getMonth()]}</p>
          <p className="text-[10px] text-gray-400">{ref.getFullYear()}</p>
        </div>
        <button onClick={() => setRef(new Date(ref.getFullYear(), ref.getMonth() + 1, 1))} className="w-6 h-6 rounded hover:bg-gray-100 text-gray-500">›</button>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] text-gray-400 font-semibold">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <div key={i} className="py-0.5">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 text-center">
        {Array.from({ length: 42 }, (_, i) => {
          const d = addDias(ini, i), k = dateKey(d), fora = d.getMonth() !== ref.getMonth()
          return (
            <button key={k} onClick={() => onSelect(d)} title={getFeriado(k) || undefined}
              className={`text-[11px] w-6 h-6 mx-auto my-0.5 rounded-full flex items-center justify-center
                ${k === sel ? 'bg-orange-500 text-white font-bold' : k === hoje ? 'ring-1 ring-orange-400 text-orange-600 font-bold' : fora ? 'text-gray-300' : getFeriado(k) ? 'text-red-500' : 'text-gray-600 hover:bg-gray-100'}`}>
              {d.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Card({ a, onClick, compacto }) {
  if (a.tipo === 'bloqueio') {
    return (
      <div onClick={onClick} className="h-full w-full rounded-sm px-1.5 py-1 cursor-pointer overflow-hidden text-white" style={{ background: COR_BLOQUEIO }}>
        <p className="text-[10px] font-bold uppercase leading-tight truncate">{a.paciente || 'FECHADO'}</p>
      </div>
    )
  }
  const bg = a.categoria_cor || COR_PADRAO, fg = textoSobre(bg)
  return (
    <div onClick={onClick} className="h-full w-full rounded-sm px-1.5 py-0.5 cursor-pointer overflow-hidden border border-black/10 hover:brightness-95"
      style={{ background: bg, color: fg }}>
      <div className="flex items-center gap-1 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 border border-white/70" style={{ background: corStatus(a.status) }} />
        {(a.marcadores || []).slice(0, 2).map((m, i) => (
          <span key={i} className="w-3.5 h-2.5 rounded-[2px] flex-shrink-0" style={{ background: m.cor || '#555' }} title={m.nome} />
        ))}
        <p className="text-[11px] font-bold leading-tight truncate">{a.paciente}</p>
      </div>
      {!compacto && a.profissional && <p className="text-[10px] leading-tight truncate opacity-80">👤 {a.profissional}</p>}
      {!compacto && a.procedimento && <p className="text-[10px] leading-tight truncate opacity-80">💉 {a.procedimento}</p>}
    </div>
  )
}

function Popover({ a, pos, onClose, onStatus, onEditar, onExcluir }) {
  const ref = useRef(null)
  const [confirmar, setConfirmar] = useState(false)
  const [st, setSt] = useState(a.status || '')
  useEffect(() => {
    const fora = e => { if (ref.current && !ref.current.contains(e.target)) onClose() }
    const esc = e => { if (e.key === 'Escape') onClose() }
    setTimeout(() => document.addEventListener('mousedown', fora), 0)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc) }
  }, [onClose])
  const W = 320
  const left = Math.min(Math.max(8, pos.x + 12), window.innerWidth - W - 8)
  const top = Math.min(Math.max(8, pos.y - 40), window.innerHeight - 420)
  const tel = (a.telefone || '').replace(/\D/g, '')
  const dt = parseKey(a.date)
  const bloqueio = a.tipo === 'bloqueio'
  return createPortal(
    <div ref={ref} className="fixed z-[60] bg-white rounded-lg shadow-2xl border border-gray-200 text-sm" style={{ left, top, width: W }}>
      <div className="flex items-center justify-end gap-1 px-2 pt-2">
        <button onClick={onEditar} title="Editar" className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500">✏️</button>
        {confirmar
          ? <span className="flex items-center gap-1 text-xs"><span className="text-red-500">Excluir?</span>
              <button onClick={onExcluir} className="px-2 py-1 rounded text-red-600 font-semibold hover:bg-red-50">Sim</button>
              <button onClick={() => setConfirmar(false)} className="px-2 py-1 rounded text-gray-500 hover:bg-gray-50">Não</button></span>
          : <button onClick={() => setConfirmar(true)} title="Excluir" className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500">🗑️</button>}
        <button onClick={onClose} title="Fechar" className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 text-lg">×</button>
      </div>
      <div className="px-4 pb-4 space-y-2">
        {bloqueio ? (
          <>
            <p className="font-bold text-gray-800">{a.paciente || 'FECHADO'}</p>
            <p><span className="font-semibold">Data:</span> {DIAS_CURTO[dt.getDay()]}, {dt.toLocaleDateString('pt-BR')}</p>
            <p><span className="font-semibold">Horário:</span> {a.time} - {fimDe(a)}</p>
            {a.obs && <p className="text-gray-600">{a.obs}</p>}
          </>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span className="font-semibold">Status:</span>
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: corStatus(st) }} />
              <select value={st} onChange={e => { setSt(e.target.value); onStatus(e.target.value) }}
                className="flex-1 border-b border-gray-200 bg-transparent text-sm py-0.5 focus:outline-none">
                {STATUS_AGENDA.map(s => <option key={s.v} value={s.v}>{s.label}</option>)}
              </select>
            </div>
            <p><span className="font-semibold">Data:</span> {DIAS_CURTO[dt.getDay()]}, {dt.toLocaleDateString('pt-BR')}</p>
            <p><span className="font-semibold">Horário:</span> {a.time} - {fimDe(a)}</p>
            {a.profissional && <p><span className="font-semibold">Profissional:</span> {a.profissional}</p>}
            {a.procedimento && <p><span className="font-semibold">Procedimentos:</span> {a.procedimento}</p>}
            <p><span className="font-semibold">Paciente:</span> <span className="text-blue-600">{a.paciente}</span></p>
            {a.categoria && (
              <p className="flex items-center gap-2"><span className="font-semibold">Categoria:</span>
                <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background: a.categoria_cor || COR_PADRAO, color: textoSobre(a.categoria_cor) }}>{a.categoria}</span></p>
            )}
            {a.telefone && (
              <p className="flex items-center gap-2"><span className="font-semibold">Telefone:</span> {a.telefone}
                {tel && <a href={`https://wa.me/${tel.length <= 11 ? '55' + tel : tel}`} target="_blank" rel="noreferrer" className="text-green-600 hover:text-green-700" title="WhatsApp">🟢</a>}</p>
            )}
            {(a.marcadores || []).length > 0 && (
              <div>
                <p className="font-semibold mb-1">Marcadores</p>
                <div className="flex flex-wrap gap-1">
                  {a.marcadores.map((m, i) => <span key={i} className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background: m.cor || '#555', color: textoSobre(m.cor || '#555') }}>{m.nome}</span>)}
                </div>
              </div>
            )}
            {a.obs && <p className="text-gray-600 text-xs border-t border-gray-100 pt-2">{a.obs}</p>}
          </>
        )}
      </div>
    </div>,
    document.body
  )
}

function ModalAgendamento({ inicial, categorias, marcadoresConhecidos, profissionais, onClose, onSave }) {
  const { pacientes } = usePacientes()
  const [f, setF] = useState(() => ({
    tipo: 'consulta', paciente: '', paciente_id: null, telefone: '', profissional: PROFISSIONAL_PADRAO,
    procedimento: '', categoria: '', categoria_cor: '', status: '', marcadores: [], obs: '', ...inicial,
    hora_fim: inicial.hora_fim || hhmm(min(inicial.time) + (inicial.duracao || 30)),
  }))
  const [sug, setSug] = useState([])
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const bloqueio = f.tipo === 'bloqueio'
  const valido = (bloqueio || f.paciente.trim()) && min(f.hora_fim) > min(f.time)

  const salvar = () => {
    const base = { ...f, duracao: min(f.hora_fim) - min(f.time) }
    if (bloqueio) Object.assign(base, { paciente: f.paciente.trim() || 'FECHADO', paciente_id: null, status: '', categoria: null, categoria_cor: null, marcadores: [] })
    onSave(base)
  }

  const campo = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-400'
  return createPortal(
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-3" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <div className="flex gap-1">
            {[['consulta', 'Agendamento'], ['bloqueio', 'Bloqueio / Compromisso']].map(([k, l]) => (
              <button key={k} onClick={() => set('tipo', k)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${f.tipo === k ? 'bg-orange-500 text-white' : 'text-gray-500 hover:bg-gray-100'}`}>{l}</button>
            ))}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>
        <div className="p-5 space-y-3 overflow-y-auto">
          {bloqueio ? (
            <div>
              <label className="text-xs font-semibold text-gray-500">Descrição</label>
              <input value={f.paciente} onChange={e => set('paciente', e.target.value)} placeholder="FECHADO" className={campo} autoFocus />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <label className="text-xs font-semibold text-gray-500">Paciente *</label>
                <input value={f.paciente} autoFocus className={campo}
                  onChange={e => { const v = e.target.value; set('paciente', v); set('paciente_id', null)
                    setSug(v.length >= 2 ? pacientes.filter(p => (p.nome || '').toLowerCase().includes(v.toLowerCase())).slice(0, 6) : []) }}
                  onBlur={() => setTimeout(() => setSug([]), 150)} />
                {sug.length > 0 && (
                  <div className="absolute top-full left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-lg z-10 mt-1 overflow-hidden">
                    {sug.map(p => (
                      <button key={p.id} onMouseDown={() => { setF(x => ({ ...x, paciente: p.nome, paciente_id: p.id, telefone: x.telefone || p.whatsapp || '' })); setSug([]) }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-orange-50 border-b border-gray-50 last:border-0">
                        <p className="font-semibold text-gray-800">{p.nome}</p>
                        {p.whatsapp && <p className="text-xs text-gray-400">{p.whatsapp}</p>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">Telefone</label>
                <input value={f.telefone || ''} onChange={e => set('telefone', e.target.value)} className={campo} />
              </div>
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-500">Data</label>
              <input type="date" value={f.date} onChange={e => set('date', e.target.value)} className={campo} />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-500">Início</label>
              <select value={f.time} onChange={e => set('time', e.target.value)} className={campo}>
                {HORARIOS.map(h => <option key={h}>{h}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-500">Fim</label>
              <select value={f.hora_fim} onChange={e => set('hora_fim', e.target.value)} className={campo}>
                {HORARIOS_FIM.filter(h => min(h) > min(f.time)).map(h => <option key={h}>{h}</option>)}
              </select>
            </div>
          </div>
          {!bloqueio && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-500">Profissional</label>
                  <input list="ag-profissionais" value={f.profissional || ''} onChange={e => set('profissional', e.target.value)} className={campo} />
                  <datalist id="ag-profissionais">{profissionais.map(p => <option key={p} value={p} />)}</datalist>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500">Procedimentos</label>
                  <input value={f.procedimento || ''} onChange={e => set('procedimento', e.target.value)} className={campo} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-500">Categoria</label>
                  <select value={f.categoria || ''} className={campo} style={f.categoria_cor ? { background: f.categoria_cor, color: textoSobre(f.categoria_cor) } : undefined}
                    onChange={e => { const c = categorias.find(x => x[0] === e.target.value); setF(x => ({ ...x, categoria: c?.[0] || '', categoria_cor: c?.[1] || '' })) }}>
                    <option value="">Sem categoria</option>
                    {categorias.map(([n, c]) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500">Status</label>
                  <select value={f.status || ''} onChange={e => set('status', e.target.value)} className={campo}>
                    {STATUS_AGENDA.map(s => <option key={s.v} value={s.v}>{s.label}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">Marcadores</label>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {marcadoresConhecidos.map(([n, c]) => {
                    const on = (f.marcadores || []).some(m => m.nome === n)
                    return (
                      <button key={n} type="button"
                        onClick={() => set('marcadores', on ? f.marcadores.filter(m => m.nome !== n) : [...(f.marcadores || []), { nome: n, cor: c }])}
                        className={`px-2.5 py-1 rounded text-xs font-semibold border ${on ? '' : 'opacity-40 hover:opacity-70'}`}
                        style={{ background: c, color: textoSobre(c), borderColor: c }}>{n}</button>
                    )
                  })}
                </div>
              </div>
            </>
          )}
          <div>
            <label className="text-xs font-semibold text-gray-500">Observações</label>
            <textarea value={f.obs || ''} onChange={e => set('obs', e.target.value)} rows={2} className={campo + ' resize-none'} />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-gray-100">
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-500 hover:bg-gray-50">Cancelar</button>
          <button onClick={salvar} disabled={!valido} className="px-6 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-sm font-semibold">Salvar</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default function Agenda() {
  const { clinicaId } = useAuth()
  const [ref, setRef] = useState(() => new Date())
  const [visao, setVisao] = useState(() => localStorage.getItem('agenda_visao') || 'semana')
  const [itens, setItens] = useState([])
  const [carregando, setCarregando] = useState(false)
  const [pop, setPop] = useState(null)
  const [modal, setModal] = useState(null)
  const [novoAlerta, setNovoAlerta] = useState(false)
  const aoAgendarAlerta = useRef(null)
  const [ocultos, setOcultos] = useState(() => new Set())
  const gradeRef = useRef(null)

  useEffect(() => { localStorage.setItem('agenda_visao', visao) }, [visao])

  const dias = useMemo(() => {
    if (visao === 'dia') return [new Date(ref.getFullYear(), ref.getMonth(), ref.getDate())]
    if (visao === 'semana') { const s = inicioSemana(ref); return Array.from({ length: 7 }, (_, i) => addDias(s, i)) }
    const s = inicioSemana(new Date(ref.getFullYear(), ref.getMonth(), 1))
    return Array.from({ length: 42 }, (_, i) => addDias(s, i))
  }, [ref, visao])
  const ini = dateKey(dias[0]), fim = dateKey(dias[dias.length - 1])

  const carregar = useCallback(async () => {
    if (!clinicaId) return
    setCarregando(true)
    const { data, error } = await supabase.from('agendamentos').select('*')
      .eq('clinica_id', clinicaId).gte('date', ini).lte('date', fim).order('time').limit(5000)
    if (!error) setItens(data || [])
    setCarregando(false)
  }, [clinicaId, ini, fim])

  useEffect(() => { carregar() }, [carregar])

  useEffect(() => {
    if (!clinicaId) return
    let t
    const ch = supabase.channel(`agenda-grade:${clinicaId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'agendamentos', filter: `clinica_id=eq.${clinicaId}` }, () => { clearTimeout(t); t = setTimeout(carregar, 400) })
      .subscribe()
    const vis = () => document.visibilityState === 'visible' && carregar()
    document.addEventListener('visibilitychange', vis)
    return () => { clearTimeout(t); supabase.removeChannel(ch); document.removeEventListener('visibilitychange', vis) }
  }, [clinicaId, carregar])

  useEffect(() => {
    if (visao !== 'mes' && gradeRef.current) gradeRef.current.scrollTop = 0
  }, [visao])

  const profissionais = useMemo(() => {
    const s = new Set([PROFISSIONAL_PADRAO]); itens.forEach(a => a.profissional && s.add(a.profissional.trim())); return [...s]
  }, [itens])
  const categorias = useMemo(() => {
    const m = new Map(CATEGORIAS_BASE.map(([n, c]) => [n.toLowerCase(), [n, c]]))
    itens.forEach(a => a.categoria && !m.has(a.categoria.trim().toLowerCase()) && m.set(a.categoria.trim().toLowerCase(), [a.categoria.trim(), a.categoria_cor || COR_PADRAO]))
    return [...m.values()]
  }, [itens])
  const marcadoresConhecidos = useMemo(() => {
    const m = new Map(MARCADORES_BASE.map(([n, c]) => [n.toLowerCase(), [n, c]]))
    itens.forEach(a => (a.marcadores || []).forEach(x => x.nome && !m.has(x.nome.toLowerCase()) && m.set(x.nome.toLowerCase(), [x.nome, x.cor])))
    return [...m.values()]
  }, [itens])

  const visiveis = useMemo(() => itens.filter(a => a.tipo === 'bloqueio' || !ocultos.has((a.profissional || PROFISSIONAL_PADRAO).trim())), [itens, ocultos])
  const porDia = useMemo(() => {
    const m = {}; visiveis.forEach(a => { (m[a.date] = m[a.date] || []).push(a) }); return m
  }, [visiveis])

  const salvar = async (dados) => {
    const row = {
      id: dados.id || novoId(), clinica_id: clinicaId, date: dados.date, time: dados.time, hora_fim: dados.hora_fim,
      duracao: dados.duracao, tipo: dados.tipo, paciente: dados.paciente || '', paciente_id: dados.paciente_id || null,
      telefone: dados.telefone || '', procedimento: dados.procedimento || '', status: dados.status || '',
      profissional: dados.profissional || null, categoria: dados.categoria || null, categoria_cor: dados.categoria_cor || null,
      obs: dados.obs || null, marcadores: dados.marcadores || [], origem: dados.origem || 'app', clinicorp_id: dados.clinicorp_id || null,
    }
    setItens(p => p.some(x => x.id === row.id) ? p.map(x => x.id === row.id ? row : x) : [...p, row])
    setModal(null)
    const { error } = await supabase.from('agendamentos').upsert(row, { onConflict: 'id' })
    if (error) { alert('Erro ao salvar: ' + error.message); carregar(); return }
    if (dados._doAlerta && aoAgendarAlerta.current) { aoAgendarAlerta.current(); aoAgendarAlerta.current = null }
  }
  const mudarStatus = async (a, status) => {
    setItens(p => p.map(x => x.id === a.id ? { ...x, status } : x))
    const { error } = await supabase.from('agendamentos').update({ status }).eq('id', a.id)
    if (error) { alert('Erro ao salvar status: ' + error.message); carregar() }
  }
  const excluir = async (a) => {
    setPop(null)
    setItens(p => p.filter(x => x.id !== a.id))
    const { error } = await supabase.from('agendamentos').delete().eq('id', a.id)
    if (error) { alert('Erro ao excluir: ' + error.message); carregar() }
  }

  const novo = (date, time = '08:00', tipo = 'consulta') => setModal({ date, time, duracao: tipo === 'bloqueio' ? 60 : 30, tipo })
  const abrir = (a, e) => { e.stopPropagation(); setPop({ a, pos: { x: e.clientX, y: e.clientY } }) }

  const navegar = n => {
    const d = new Date(ref)
    if (visao === 'dia') d.setDate(d.getDate() + n)
    else if (visao === 'semana') d.setDate(d.getDate() + 7 * n)
    else d.setMonth(d.getMonth() + n, 1)
    setRef(d)
  }
  const titulo = `${DIAS_CURTO[ref.getDay()]}, ${ref.getDate()} de ${MESES[ref.getMonth()]} ${ref.getFullYear()}`
  const hojeK = dateKey(new Date())
  const agoraMin = (() => { const n = new Date(); return n.getHours() * 60 + n.getMinutes() })()

  return (
    <div className="flex h-screen overflow-hidden bg-white">
      <aside className="hidden md:flex w-56 flex-shrink-0 border-r border-gray-200 flex-col overflow-y-auto bg-white">
        <p className="px-3 pt-3 text-xs font-semibold text-gray-600 uppercase">Clínica Amanda Lima</p>
        <MiniCalendario selecionado={ref} onSelect={d => setRef(d)} />
        <div className="mx-2 mb-3 rounded bg-gray-100 border border-gray-200">
          <p className="px-2 py-1.5 text-xs font-semibold text-gray-600">Profissional</p>
          {profissionais.map(p => (
            <label key={p} className="flex items-center gap-2 px-2 py-1 text-xs text-gray-700 cursor-pointer hover:bg-gray-200/60">
              <input type="checkbox" className="accent-pink-400" checked={!ocultos.has(p)}
                onChange={() => setOcultos(s => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n })} />
              <span className="w-3 h-3 rounded-sm bg-pink-300" />{p}
            </label>
          ))}
        </div>
        <AlertasRetorno profissionais={profissionais} modalNovo={novoAlerta} setModalNovo={setNovoAlerta}
          onAgendar={(a, concluir) => {
            aoAgendarAlerta.current = concluir
            const hoje = dateKey(new Date())
            setModal({ tipo: 'consulta', date: a.data > hoje ? a.data : hoje, time: '08:00', duracao: 30, paciente: a.paciente,
              paciente_id: a.paciente_id, telefone: a.telefone, procedimento: a.motivo || '', profissional: a.profissional, _doAlerta: true })
          }} />
        <div className="mx-2 mb-3">
          <p className="px-1 py-1 text-xs font-semibold text-gray-600">Status</p>
          {STATUS_AGENDA.slice(1).map(s => (
            <p key={s.v} className="flex items-center gap-2 px-1 py-0.5 text-xs text-gray-600"><span className="w-2.5 h-2.5 rounded-full" style={{ background: s.cor }} />{s.label}</p>
          ))}
        </div>
        <div className="mx-2 mb-4">
          <p className="px-1 py-1 text-xs font-semibold text-gray-600">Categorias</p>
          {categorias.map(([n, c]) => (
            <p key={n} className="flex items-center gap-2 px-1 py-0.5 text-xs text-gray-600"><span className="w-3 h-3 rounded-sm border border-black/10" style={{ background: c }} />{n}</p>
          ))}
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex items-center gap-2 px-2 sm:px-3 py-2 border-b border-gray-200 flex-wrap">
          <button onClick={() => novo(dateKey(ref))} title="Novo agendamento" className="w-8 h-8 rounded-full bg-gray-600 hover:bg-gray-700 text-white text-xl leading-none">+</button>
          <button onClick={() => setNovoAlerta(true)} title="Novo alerta de retorno" className="w-8 h-8 rounded-full border-2 border-gray-500 text-gray-600 hover:bg-gray-100 text-sm">⏰</button>
          <div className="flex-1" />
          <button onClick={carregar} title="Atualizar" className={`w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 ${carregando ? 'animate-spin' : ''}`}>⟳</button>
          <button onClick={() => setRef(new Date())} className="px-3 py-1 text-sm text-gray-600 hover:bg-gray-100 rounded">Hoje</button>
          <button onClick={() => navegar(-1)} className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-600 text-lg">‹</button>
          <button onClick={() => navegar(1)} className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-600 text-lg">›</button>
          <p className="text-sm sm:text-base font-semibold text-gray-700 min-w-[200px] text-right">{titulo}</p>
          <div className="flex items-center text-sm text-gray-500 ml-2">
            {[['mes', 'Mês'], ['semana', 'Semana'], ['dia', 'Dia']].map(([k, l], i) => (
              <span key={k} className="flex items-center">
                {i > 0 && <span className="px-1 text-gray-300">|</span>}
                <button onClick={() => setVisao(k)} className={visao === k ? 'font-bold text-gray-800' : 'hover:text-gray-700'}>{l}</button>
              </span>
            ))}
          </div>
        </div>

        {visao === 'mes' ? (
          <div className="flex-1 overflow-auto">
            <div className="grid grid-cols-7 min-w-[700px] sticky top-0 bg-white z-10 border-b border-gray-200">
              {DIAS_CURTO.map(d => <div key={d} className="text-center text-xs text-gray-500 py-1 border-r border-gray-100">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 min-w-[700px]" style={{ gridAutoRows: 'minmax(110px, 1fr)' }}>
              {dias.map(d => {
                const k = dateKey(d), lista = (porDia[k] || []).filter(a => a.tipo !== 'bloqueio').sort((x, y) => min(x.time) - min(y.time))
                const fora = d.getMonth() !== ref.getMonth()
                return (
                  <div key={k} onClick={() => novo(k)} className={`border-r border-b border-gray-200 p-1 cursor-pointer hover:bg-gray-50 overflow-hidden ${fora ? 'bg-gray-50' : ''} ${k === hojeK ? 'bg-sky-50' : ''}`}>
                    <button onClick={e => { e.stopPropagation(); setRef(d); setVisao('dia') }}
                      className={`text-xs mb-0.5 ${k === hojeK ? 'bg-orange-500 text-white rounded-full px-1.5 font-bold' : fora ? 'text-gray-300' : 'text-gray-500'} hover:underline`}>{d.getDate()}</button>
                    {getFeriado(k) && <p className="text-[9px] text-red-500 truncate">{getFeriado(k)}</p>}
                    {lista.slice(0, 5).map(a => (
                      <div key={a.id} onClick={e => abrir(a, e)} className="text-[10px] leading-tight truncate rounded-sm px-1 mb-0.5 flex items-center gap-1"
                        style={{ background: a.categoria_cor || COR_PADRAO, color: textoSobre(a.categoria_cor || COR_PADRAO) }}>
                        <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: corStatus(a.status) }} />
                        <span className="font-semibold">{a.time}</span> <span className="truncate">{a.paciente}</span>
                      </div>
                    ))}
                    {lista.length > 5 && (
                      <button onClick={e => { e.stopPropagation(); setRef(d); setVisao('dia') }} className="text-[10px] text-blue-600 hover:underline">+{lista.length - 5} mais</button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div ref={gradeRef} className="flex-1 overflow-auto">
            <div className={visao === 'semana' ? 'min-w-[760px]' : ''}>
              <div className="flex sticky top-0 z-20 bg-white border-b border-gray-200">
                <div className="w-12 flex-shrink-0" />
                {dias.map(d => {
                  const k = dateKey(d), fer = getFeriado(k)
                  return (
                    <div key={k} className={`flex-1 text-center text-xs py-1 border-l border-gray-200 ${k === hojeK ? 'bg-blue-600 text-white font-semibold' : 'bg-gray-50 text-gray-600'}`}>
                      {d.getDate()} - {DIAS_CURTO[d.getDay()]}
                      {fer && <p className={`text-[9px] truncate ${k === hojeK ? 'text-white' : 'text-red-500'}`}>{fer}</p>}
                    </div>
                  )
                })}
              </div>
              <div className="flex relative">
                <div className="w-12 flex-shrink-0">
                  {HORARIOS.map(h => (
                    <div key={h} className="text-[11px] text-gray-500 text-right pr-1 border-t border-gray-100" style={{ height: SLOT_PX }}>
                      {h.endsWith(':00') || h.endsWith(':15') || h.endsWith(':30') || h.endsWith(':45') ? h : ''}
                    </div>
                  ))}
                </div>
                {dias.map(d => {
                  const k = dateKey(d)
                  const fds = d.getDay() === 0 || d.getDay() === 6
                  const lay = layoutDia(porDia[k] || [])
                  return (
                    <div key={k} className={`flex-1 relative border-l border-gray-200 ${fds ? 'bg-gray-50' : 'bg-pink-50/60'}`}
                      style={{ height: HORARIOS.length * SLOT_PX }}>
                      {HORARIOS.map(h => (
                        <div key={h} onClick={() => novo(k, h)}
                          className={`border-t ${h.endsWith(':00') ? 'border-gray-200' : 'border-gray-100'} hover:bg-orange-100/50 cursor-pointer`} style={{ height: SLOT_PX }} />
                      ))}
                      {k === hojeK && agoraMin >= H_INI * 60 && agoraMin < H_FIM * 60 && (
                        <div className="absolute left-0 right-0 border-t-2 border-orange-500 z-10 pointer-events-none" style={{ top: (agoraMin - H_INI * 60) / 15 * SLOT_PX }} />
                      )}
                      {lay.map(({ a, s, e, lane, cols }) => {
                        const top = Math.max(0, (s - H_INI * 60) / 15 * SLOT_PX)
                        const h = Math.max(SLOT_PX - 2, (Math.min(e, H_FIM * 60) - Math.max(s, H_INI * 60)) / 15 * SLOT_PX - 2)
                        if (e <= H_INI * 60 || s >= H_FIM * 60) return null
                        const largura = 92 / cols
                        return (
                          <div key={a.id} className="absolute p-[1px]" style={{ top, height: h, left: `${lane * largura}%`, width: `${largura}%` }}>
                            <Card a={a} onClick={ev => abrir(a, ev)} compacto={h < SLOT_PX * 2.5} />
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {pop && (
        <Popover a={pop.a} pos={pop.pos} onClose={() => setPop(null)}
          onStatus={s => mudarStatus(pop.a, s)}
          onEditar={() => { setModal({ ...pop.a }); setPop(null) }}
          onExcluir={() => excluir(pop.a)} />
      )}
      {modal && (
        <ModalAgendamento inicial={modal} categorias={categorias} marcadoresConhecidos={marcadoresConhecidos}
          profissionais={profissionais} onClose={() => setModal(null)} onSave={salvar} />
      )}
    </div>
  )
}
