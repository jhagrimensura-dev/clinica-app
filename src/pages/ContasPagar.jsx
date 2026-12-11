import { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

const TIPOS = { fixo: 'Custo Fixo', variavel: 'Custo Variável', investimento: 'Investimento', outros: 'Outros' }
const FORMAS = ['Transferência', 'Dinheiro', 'Cartão de Débito', 'Boleto', 'Cartão de Crédito', 'Cheque', 'Pix']
const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
const SEMANA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']

const fmt = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const br = d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : ''
const hojeISO = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)
const novoId = () => `cp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
const ultimoDia = (a, m) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate()
const somaMeses = (iso, n) => {
  const [a, m, d] = iso.split('-').map(Number)
  const t = new Date(Date.UTC(a, m - 1 + n, 1))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, ultimoDia(t.getUTCFullYear(), t.getUTCMonth()))).padStart(2, '0')}`
}
const inicioMes = () => hojeISO().slice(0, 8) + '01'
const fimMes = () => { const h = hojeISO(); return `${h.slice(0, 8)}${ultimoDia(+h.slice(0, 4), +h.slice(5, 7) - 1)}` }

const status = c => c.pago ? 'realizado' : c.vencimento < hojeISO() ? 'atrasado' : 'apagar'
const STATUS = {
  realizado: { label: 'REALIZADO', cls: 'text-green-600', icon: '✓' },
  apagar: { label: 'A PAGAR', cls: 'text-amber-600', icon: '◷' },
  atrasado: { label: 'ATRASADO', cls: 'text-red-600', icon: '!' },
}

function projetar(recorrentes, ligadas, de, ate) {
  const ultimo = {}
  ligadas.forEach(l => { const m = l.vencimento?.slice(0, 7); if (m && (!ultimo[l.recorrente_id] || m > ultimo[l.recorrente_id])) ultimo[l.recorrente_id] = m })
  const usados = new Set(ligadas.map(l => `${l.recorrente_id}|${l.vencimento?.slice(0, 7)}`))
  const out = []
  recorrentes.filter(r => r.ativo).forEach(r => {
    const aposUltimo = ultimo[r.id] ? somaMeses(ultimo[r.id] + '-01', 1).slice(0, 7) : ''
    let mes = aposUltimo > r.inicio.slice(0, 7) ? aposUltimo : r.inicio.slice(0, 7)
    if (mes < de.slice(0, 7)) mes = de.slice(0, 7)
    while (mes <= ate.slice(0, 7)) {
      const [a, m] = mes.split('-').map(Number)
      const venc = `${mes}-${String(Math.min(r.dia, ultimoDia(a, m - 1))).padStart(2, '0')}`
      if (venc >= de && venc <= ate && (!r.fim || venc <= r.fim) && !usados.has(`${r.id}|${mes}`)) {
        out.push({ id: `proj_${r.id}_${mes}`, projecao: true, recorrente_id: r.id, nome: r.nome, valor: r.valor, categoria: r.categoria, tipo: r.tipo, vencimento: venc, pago: false, forma_pagamento: r.forma_pagamento, conta: r.conta, fornecedor: r.fornecedor })
      }
      mes = somaMeses(mes + '-01', 1).slice(0, 7)
    }
  })
  return out
}

function Campo({ label, children, className = '' }) {
  return <label className={`block ${className}`}><span className="block text-xs text-gray-500 mb-1">{label}</span>{children}</label>
}
const inp = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand-400'

function ModalConta({ inicial, categorias, onSalvar, onFechar }) {
  const [f, setF] = useState(() => ({
    nome: '', valor: '', categoria: '', tipo: 'fixo', vencimento: hojeISO(), competencia: '', forma_pagamento: 'Transferência',
    conta: '', fornecedor: '', observacoes: '', pago: false, pago_em: '', recorrente: false, parcelado: false, parcelas: 2, ...inicial,
  }))
  const [erro, setErro] = useState('')
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const novo = !inicial?.id || inicial?.projecao

  const salvar = () => {
    if (!f.nome.trim()) return setErro('Preencha a descrição')
    if (!(Number(f.valor) > 0)) return setErro('Preencha o valor')
    if (f.pago && !f.pago_em) return setErro('Preencha a data do pagamento')
    onSalvar({ ...f, valor: Number(f.valor) })
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3" onClick={onFechar}>
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-800">{inicial?.id && !inicial?.projecao ? 'Editar Conta a Pagar' : 'Nova Conta a Pagar'}</h2>
          <button onClick={onFechar} className="text-gray-400 hover:text-gray-700 text-xl leading-none">×</button>
        </div>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Campo label="Categoria">
            <input list="cp-categorias" value={f.categoria} onChange={e => set('categoria', e.target.value)} className={inp} />
            <datalist id="cp-categorias">{categorias.map(c => <option key={c} value={c} />)}</datalist>
          </Campo>
          <Campo label="Valor *"><input type="number" step="0.01" min="0" value={f.valor} onChange={e => set('valor', e.target.value)} className={inp + ' text-right'} /></Campo>
          <Campo label="Descrição *" className="sm:col-span-2"><input value={f.nome} onChange={e => set('nome', e.target.value)} className={inp} /></Campo>
          <div className="sm:col-span-2 border border-gray-200 rounded-lg px-3 py-2">
            <span className="text-xs text-gray-500">Tipo</span>
            <div className="flex flex-wrap gap-4 mt-1">
              {Object.entries(TIPOS).map(([k, l]) => (
                <label key={k} className="flex items-center gap-1.5 text-sm text-gray-700"><input type="radio" checked={f.tipo === k} onChange={() => set('tipo', k)} />{l}</label>
              ))}
            </div>
          </div>
          {novo && (
            <div className="sm:col-span-2 flex flex-wrap gap-5">
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={f.recorrente} onChange={e => setF(p => ({ ...p, recorrente: e.target.checked, parcelado: false }))} />Recorrente (todo mês)</label>
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={f.parcelado} onChange={e => setF(p => ({ ...p, parcelado: e.target.checked, recorrente: false }))} />Parcelado</label>
              {f.parcelado && <label className="flex items-center gap-2 text-sm text-gray-700">em <input type="number" min="2" max="120" value={f.parcelas} onChange={e => set('parcelas', e.target.value)} className="w-16 border border-gray-200 rounded px-2 py-1" /> parcelas</label>}
            </div>
          )}
          <Campo label={f.parcelado ? 'Vencimento da 1ª parcela' : 'Data de Vencimento'}><input type="date" value={f.vencimento} onChange={e => set('vencimento', e.target.value)} className={inp} /></Campo>
          <Campo label="Competência (ex: NOV/2026)"><input value={f.competencia || ''} onChange={e => set('competencia', e.target.value.toUpperCase())} className={inp} /></Campo>
          <Campo label="Conta"><input value={f.conta || ''} onChange={e => set('conta', e.target.value)} className={inp} placeholder="Contas Gerais" /></Campo>
          <Campo label="Forma de Pagamento">
            <select value={f.forma_pagamento || ''} onChange={e => set('forma_pagamento', e.target.value)} className={inp}>
              <option value="">—</option>
              {FORMAS.map(x => <option key={x}>{x}</option>)}
            </select>
          </Campo>
          <Campo label="Fornecedor" className="sm:col-span-2"><input value={f.fornecedor || ''} onChange={e => set('fornecedor', e.target.value)} className={inp} /></Campo>
          <Campo label="Observações" className="sm:col-span-2"><textarea rows={2} value={f.observacoes || ''} onChange={e => set('observacoes', e.target.value)} className={inp} /></Campo>
          {!f.recorrente && !f.parcelado && (
            <div className="sm:col-span-2 flex flex-wrap items-center gap-4 bg-gray-50 rounded-lg px-3 py-2">
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={f.pago} onChange={e => setF(p => ({ ...p, pago: e.target.checked, pago_em: e.target.checked ? (p.pago_em || hojeISO()) : '' }))} />Já foi paga</label>
              {f.pago && <label className="flex items-center gap-2 text-sm text-gray-700">em <input type="date" value={f.pago_em || ''} onChange={e => set('pago_em', e.target.value)} className="border border-gray-200 rounded px-2 py-1" /></label>}
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100">
          {erro && <span className="text-xs text-red-600 mr-auto">{erro}</span>}
          <button onClick={onFechar} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancelar</button>
          <button onClick={salvar} className="px-4 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600">Salvar</button>
        </div>
      </div>
    </div>
  )
}

function ModalPagar({ conta, onConfirmar, onFechar }) {
  const [data, setData] = useState(hojeISO())
  const [forma, setForma] = useState(conta.forma_pagamento || 'Transferência')
  const [valor, setValor] = useState(conta.valor)
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3" onClick={onFechar}>
      <div className="bg-white rounded-2xl w-full max-w-sm p-5" onClick={e => e.stopPropagation()}>
        <h2 className="font-semibold text-gray-800 mb-1">Pagar conta</h2>
        <p className="text-xs text-gray-500 mb-4">{conta.nome} · vence {br(conta.vencimento)}</p>
        <div className="space-y-3">
          <Campo label="Data do pagamento"><input type="date" value={data} onChange={e => setData(e.target.value)} className={inp} /></Campo>
          <Campo label="Valor pago"><input type="number" step="0.01" value={valor} onChange={e => setValor(e.target.value)} className={inp + ' text-right'} /></Campo>
          <Campo label="Forma de pagamento">
            <select value={forma} onChange={e => setForma(e.target.value)} className={inp}>{FORMAS.map(x => <option key={x}>{x}</option>)}</select>
          </Campo>
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onFechar} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600">Cancelar</button>
          <button onClick={() => onConfirmar({ pago_em: data, forma_pagamento: forma, valor: Number(valor) })} className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700">Confirmar pagamento</button>
        </div>
      </div>
    </div>
  )
}

function ModalRecorrentes({ recorrentes, categorias, onSalvar, onDesativar, onFechar }) {
  const [editando, setEditando] = useState(null)
  const [apagar, setApagar] = useState(null)
  const ativas = recorrentes.filter(r => r.ativo).sort((a, b) => a.dia - b.dia)
  const total = ativas.reduce((s, r) => s + Number(r.valor || 0), 0)
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3" onClick={onFechar}>
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h2 className="font-semibold text-gray-800">Contas Recorrentes</h2>
            <p className="text-xs text-gray-400">{ativas.length} ativas · {fmt(total)} por mês</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setEditando({ nome: '', valor: '', categoria: '', tipo: 'fixo', dia: 5, inicio: inicioMes(), forma_pagamento: 'Transferência', ativo: true })} className="px-3 py-1.5 rounded-lg bg-brand-500 text-white text-xs font-semibold">+ Nova recorrente</button>
            <button onClick={onFechar} className="text-gray-400 hover:text-gray-700 text-xl leading-none">×</button>
          </div>
        </div>
        <div className="overflow-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead className="bg-gray-50 text-xs text-gray-500 sticky top-0">
              <tr><th className="p-2 w-20"></th><th className="text-left p-2">Tipo</th><th className="text-left p-2">Dia</th><th className="text-left p-2">Descrição</th><th className="text-left p-2">Categoria</th><th className="text-right p-2">Valor</th></tr>
            </thead>
            <tbody>
              {ativas.map(r => (
                <tr key={r.id} className="border-t border-gray-100">
                  <td className="p-2 whitespace-nowrap">
                    {apagar === r.id
                      ? <span className="text-xs"><button onClick={() => { onDesativar(r); setApagar(null) }} className="text-red-600 font-semibold mr-2">Encerrar</button><button onClick={() => setApagar(null)} className="text-gray-400">não</button></span>
                      : <><button onClick={() => setEditando(r)} title="Editar" className="text-gray-400 hover:text-brand-600 mr-3">✎</button><button onClick={() => setApagar(r.id)} title="Encerrar recorrência" className="text-gray-400 hover:text-red-600">🗑</button></>}
                  </td>
                  <td className="p-2 text-gray-600">{TIPOS[r.tipo] || r.tipo}</td>
                  <td className="p-2 text-gray-600">Dia {r.dia}</td>
                  <td className="p-2 text-gray-800">{r.nome}</td>
                  <td className="p-2 text-gray-500">{r.categoria}</td>
                  <td className="p-2 text-right text-red-600 font-medium">{fmt(r.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {editando && (
          <div className="border-t border-gray-100 p-4 bg-gray-50 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
            <Campo label="Descrição" className="col-span-2"><input value={editando.nome} onChange={e => setEditando(p => ({ ...p, nome: e.target.value }))} className={inp} /></Campo>
            <Campo label="Valor"><input type="number" step="0.01" value={editando.valor} onChange={e => setEditando(p => ({ ...p, valor: e.target.value }))} className={inp} /></Campo>
            <Campo label="Dia"><input type="number" min="1" max="31" value={editando.dia} onChange={e => setEditando(p => ({ ...p, dia: e.target.value }))} className={inp} /></Campo>
            <Campo label="Categoria" className="col-span-2"><input list="cp-categorias-rec" value={editando.categoria || ''} onChange={e => setEditando(p => ({ ...p, categoria: e.target.value }))} className={inp} /><datalist id="cp-categorias-rec">{categorias.map(c => <option key={c} value={c} />)}</datalist></Campo>
            <Campo label="Tipo" className="col-span-2"><select value={editando.tipo} onChange={e => setEditando(p => ({ ...p, tipo: e.target.value }))} className={inp}>{Object.entries(TIPOS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Campo>
            <Campo label="Forma de pagamento" className="col-span-2"><select value={editando.forma_pagamento || ''} onChange={e => setEditando(p => ({ ...p, forma_pagamento: e.target.value }))} className={inp}><option value="">—</option>{FORMAS.map(x => <option key={x}>{x}</option>)}</select></Campo>
            <div className="col-span-2 flex gap-2 justify-end">
              <button onClick={() => setEditando(null)} className="px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 bg-white">Cancelar</button>
              <button onClick={() => { if (editando.nome.trim() && Number(editando.valor) > 0) { onSalvar({ ...editando, valor: Number(editando.valor), dia: Math.min(31, Math.max(1, Number(editando.dia) || 1)) }); setEditando(null) } }} className="px-3 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold">Salvar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function ContasPagar() {
  const { clinicaId } = useAuth()
  const [de, setDe] = useState(inicioMes)
  const [ate, setAte] = useState(fimMes)
  const [mostrarAPagar, setMostrarAPagar] = useState(true)
  const [mostrarPagas, setMostrarPagas] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroCat, setFiltroCat] = useState('')
  const [contas, setContas] = useState([])
  const [recorrentes, setRecorrentes] = useState([])
  const [ligadas, setLigadas] = useState([])
  const [categoriasTodas, setCategoriasTodas] = useState([])
  const [carregando, setCarregando] = useState(false)
  const [modal, setModal] = useState(null)
  const [pagando, setPagando] = useState(null)
  const [verRecorrentes, setVerRecorrentes] = useState(false)
  const [excluindo, setExcluindo] = useState(null)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true); setErro('')
    const [pagas, abertas, rec, lig] = await Promise.all([
      supabase.from('contas_pagar').select('*').eq('pago', true).gte('pago_em', de).lte('pago_em', ate),
      supabase.from('contas_pagar').select('*').eq('pago', false).gte('vencimento', de).lte('vencimento', ate),
      supabase.from('contas_recorrentes').select('*'),
      supabase.from('contas_pagar').select('recorrente_id,vencimento').not('recorrente_id', 'is', null),
    ])
    const e = pagas.error || abertas.error || rec.error || lig.error
    if (e) setErro(e.message)
    setContas([...(pagas.data || []), ...(abertas.data || [])])
    setRecorrentes(rec.data || [])
    setLigadas(lig.data || [])
    setCarregando(false)
  }, [de, ate])

  useEffect(() => { carregar() }, [carregar])

  useEffect(() => {
    supabase.from('contas_pagar').select('categoria').gte('vencimento', somaMeses(hojeISO(), -24)).then(({ data }) => {
      setCategoriasTodas([...new Set((data || []).map(r => r.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')))
    })
  }, [])

  const itens = useMemo(() => {
    const proj = projetar(recorrentes, ligadas, de, ate)
    const q = busca.trim().toLowerCase()
    return [...contas, ...proj].filter(c =>
      (c.pago ? mostrarPagas : mostrarAPagar) &&
      (!filtroCat || c.categoria === filtroCat) &&
      (!q || `${c.nome} ${c.categoria} ${c.fornecedor || ''}`.toLowerCase().includes(q))
    )
  }, [contas, recorrentes, ligadas, de, ate, mostrarPagas, mostrarAPagar, busca, filtroCat])

  const totais = useMemo(() => {
    const t = { fixo: 0, variavel: 0, investimento: 0, outros: 0, total: 0, pago: 0, aberto: 0 }
    itens.forEach(c => { const v = Number(c.valor) || 0; t[TIPOS[c.tipo] ? c.tipo : 'outros'] += v; t.total += v; t[c.pago ? 'pago' : 'aberto'] += v })
    return t
  }, [itens])

  const dias = useMemo(() => {
    const g = {}
    itens.forEach(c => { const d = c.pago ? c.pago_em : c.vencimento; (g[d] = g[d] || []).push(c) })
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b)).map(([d, l]) => [d, l.sort((a, b) => (b.pago - a.pago) || a.nome.localeCompare(b.nome, 'pt-BR'))])
  }, [itens])

  const categorias = useMemo(() => [...new Set([...categoriasTodas, ...contas.map(c => c.categoria).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'pt-BR')), [categoriasTodas, contas])

  const linha = (c, extra = {}) => ({
    clinica_id: clinicaId, nome: c.nome.trim(), valor: c.valor, categoria: c.categoria || '', tipo: c.tipo, vencimento: c.vencimento,
    competencia: c.competencia || null, forma_pagamento: c.forma_pagamento || null, conta: c.conta || null, fornecedor: c.fornecedor || null,
    observacoes: c.observacoes || null, pago: !!c.pago, pago_em: c.pago ? c.pago_em : null, recorrente_id: c.recorrente_id || null, ...extra,
  })

  const gravar = async (op) => { const { error } = await op; if (error) { setErro(error.message); return false } return true }

  const salvarConta = async f => {
    let ok
    if (f.recorrente) {
      const rid = novoId()
      ok = await gravar(supabase.from('contas_recorrentes').insert({ id: rid, clinica_id: clinicaId, nome: f.nome.trim(), valor: f.valor, categoria: f.categoria, tipo: f.tipo, dia: +f.vencimento.slice(8, 10), inicio: f.vencimento, forma_pagamento: f.forma_pagamento || null, conta: f.conta || null, fornecedor: f.fornecedor || null, ativo: true }))
    } else if (f.parcelado) {
      const n = Math.max(2, Math.min(120, Number(f.parcelas) || 2))
      const rows = Array.from({ length: n }, (_, i) => ({ id: novoId() + i, ...linha({ ...f, pago: false, vencimento: somaMeses(f.vencimento, i), nome: `${f.nome.trim()} ${i + 1}/${n}` }), parcela: `${i + 1}/${n}`, valor: Math.round((f.valor / n) * 100) / 100 }))
      ok = await gravar(supabase.from('contas_pagar').insert(rows))
    } else if (f.id && !f.projecao) {
      ok = await gravar(supabase.from('contas_pagar').update(linha(f)).eq('id', f.id))
    } else {
      ok = await gravar(supabase.from('contas_pagar').insert({ id: novoId(), ...linha(f) }))
    }
    if (ok) { setModal(null); carregar() }
  }

  const pagar = async ({ pago_em, forma_pagamento, valor }) => {
    const c = pagando
    const ok = c.projecao
      ? await gravar(supabase.from('contas_pagar').insert({ id: novoId(), ...linha({ ...c, valor, forma_pagamento, pago: true, pago_em }) }))
      : await gravar(supabase.from('contas_pagar').update({ pago: true, pago_em, forma_pagamento, valor }).eq('id', c.id))
    if (ok) { setPagando(null); carregar() }
  }

  const desfazerPagamento = async c => { if (await gravar(supabase.from('contas_pagar').update({ pago: false, pago_em: null }).eq('id', c.id))) carregar() }
  const excluir = async c => { if (await gravar(supabase.from('contas_pagar').delete().eq('id', c.id))) { setExcluindo(null); carregar() } }

  const salvarRecorrente = async r => {
    const row = { clinica_id: clinicaId, nome: r.nome.trim(), valor: r.valor, categoria: r.categoria || '', tipo: r.tipo, dia: r.dia, forma_pagamento: r.forma_pagamento || null, ativo: true }
    const ok = r.id
      ? await gravar(supabase.from('contas_recorrentes').update(row).eq('id', r.id))
      : await gravar(supabase.from('contas_recorrentes').insert({ id: novoId(), inicio: inicioMes(), ...row }))
    if (ok) carregar()
  }
  const desativarRecorrente = async r => { if (await gravar(supabase.from('contas_recorrentes').update({ ativo: false, fim: hojeISO() }).eq('id', r.id))) carregar() }

  const atalhoMes = n => { const base = somaMeses(de.slice(0, 8) + '01', n); setDe(base); setAte(`${base.slice(0, 8)}${ultimoDia(+base.slice(0, 4), +base.slice(5, 7) - 1)}`) }

  return (
    <div className="p-3 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Contas a Pagar</h1>
          <button onClick={() => setVerRecorrentes(true)} className="text-sm text-brand-600 hover:underline mt-1">⟳ Contas Recorrentes</button>
        </div>
        <button onClick={() => setModal({})} className="px-4 py-2 rounded-xl bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600">+ Nova Conta a Pagar</button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4 flex flex-wrap items-end gap-3 sm:gap-5">
        <div>
          <p className="text-xs font-semibold text-gray-600 mb-1">Mostrar contas</p>
          <div className="flex gap-4 text-sm text-gray-700">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={mostrarAPagar} onChange={e => setMostrarAPagar(e.target.checked)} />A pagar</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={mostrarPagas} onChange={e => setMostrarPagas(e.target.checked)} />Pagas</label>
          </div>
        </div>
        <div className="flex items-end gap-2">
          <button onClick={() => atalhoMes(-1)} className="px-2 py-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50" title="Mês anterior">‹</button>
          <Campo label="De"><input type="date" value={de} onChange={e => setDe(e.target.value)} className={inp} /></Campo>
          <Campo label="Até"><input type="date" value={ate} onChange={e => setAte(e.target.value)} className={inp} /></Campo>
          <button onClick={() => atalhoMes(1)} className="px-2 py-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50" title="Próximo mês">›</button>
        </div>
        <Campo label="Categoria">
          <select value={filtroCat} onChange={e => setFiltroCat(e.target.value)} className={inp}>
            <option value="">Todas</option>
            {categorias.map(c => <option key={c}>{c}</option>)}
          </select>
        </Campo>
        <Campo label="Buscar" className="flex-1 min-w-[160px]"><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Descrição, categoria, fornecedor" className={inp} /></Campo>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span className="font-bold text-gray-800">TOTAIS</span>
        <span className="text-gray-500">Custo Fixo <b className="text-gray-800">{fmt(totais.fixo)}</b></span>
        <span className="text-gray-500">Custo Variável <b className="text-gray-800">{fmt(totais.variavel)}</b></span>
        <span className="text-gray-500">Investimento <b className="text-gray-800">{fmt(totais.investimento)}</b></span>
        <span className="text-gray-500">Outros <b className="text-gray-800">{fmt(totais.outros)}</b></span>
        <span className="text-gray-500">Pago <b className="text-green-600">{fmt(totais.pago)}</b></span>
        <span className="text-gray-500">A pagar <b className="text-amber-600">{fmt(totais.aberto)}</b></span>
        <span className="ml-auto text-gray-500">Valor Total <b className="text-red-600 text-base">{fmt(totais.total)}</b></span>
      </div>

      {erro && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-2">{erro}</div>}

      {carregando ? (
        <div className="bg-white rounded-2xl h-40 border border-gray-100 animate-pulse" />
      ) : dias.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-sm text-gray-400">Nenhuma conta neste período.</div>
      ) : (
        <div className="space-y-3">
          {dias.map(([d, lista]) => {
            const dt = new Date(d + 'T12:00:00')
            const totalDia = lista.reduce((s, c) => s + Number(c.valor || 0), 0)
            return (
              <div key={d} className="flex gap-2 sm:gap-3">
                <div className="w-11 sm:w-14 shrink-0 bg-white rounded-xl border border-gray-100 text-center py-2 h-fit">
                  <p className="text-lg sm:text-xl font-bold text-gray-700 leading-none">{dt.getDate()}</p>
                  <p className="text-[10px] sm:text-xs font-semibold text-gray-400 mt-1">{MESES[dt.getMonth()]}</p>
                </div>
                <div className="flex-1 bg-white rounded-xl border border-gray-100 overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm min-w-[820px]">
                    <thead>
                      <tr className="text-gray-500 border-b border-gray-100">
                        <th className="text-left font-medium p-2 w-28">Status</th>
                        <th className="text-left font-semibold p-2 text-gray-700">{SEMANA[dt.getDay()]}</th>
                        <th className="text-left font-medium p-2">Tipo</th>
                        <th className="text-left font-medium p-2">Categoria</th>
                        <th className="text-left font-medium p-2">Vencimento</th>
                        <th className="text-left font-medium p-2">Descrição</th>
                        <th className="text-left font-medium p-2">Forma</th>
                        <th className="text-right font-semibold p-2 text-red-600">{fmt(totalDia)}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lista.map(c => {
                        const s = STATUS[status(c)]
                        return (
                          <tr key={c.id} className="border-t border-gray-50 hover:bg-gray-50">
                            <td className={`p-2 font-semibold text-[11px] whitespace-nowrap ${s.cls}`}>{s.icon} {s.label}</td>
                            <td className="p-2 whitespace-nowrap">
                              {excluindo === c.id ? (
                                <span className="text-xs"><button onClick={() => excluir(c)} className="text-red-600 font-semibold mr-2">Excluir</button><button onClick={() => setExcluindo(null)} className="text-gray-400">não</button></span>
                              ) : (
                                <div className="flex items-center gap-3 text-gray-400">
                                  <button onClick={() => setModal(c)} title={c.projecao ? 'Lançar com outros dados' : 'Editar'} className="hover:text-brand-600">✎</button>
                                  {!c.pago && <button onClick={() => setPagando(c)} title="Pagar" className="hover:text-green-600 font-bold">$</button>}
                                  {c.pago && <button onClick={() => desfazerPagamento(c)} title="Desfazer pagamento" className="hover:text-amber-600">↺</button>}
                                  {!c.projecao && <button onClick={() => setExcluindo(c.id)} title="Excluir" className="hover:text-red-600">✕</button>}
                                  {c.projecao && <span title="Gerada pela conta recorrente" className="text-[10px] text-brand-500">⟳</span>}
                                </div>
                              )}
                            </td>
                            <td className="p-2 text-gray-600 whitespace-nowrap">{TIPOS[c.tipo] || 'Outros'}</td>
                            <td className="p-2 text-gray-600">{c.categoria}</td>
                            <td className="p-2 text-gray-600 whitespace-nowrap">{br(c.vencimento)}</td>
                            <td className="p-2 text-gray-800" title={c.observacoes || ''}>{c.nome}{c.fornecedor ? <span className="text-gray-400"> · {c.fornecedor}</span> : null}</td>
                            <td className="p-2 text-gray-500 whitespace-nowrap">{c.forma_pagamento || '—'}</td>
                            <td className={`p-2 text-right font-semibold whitespace-nowrap ${c.pago ? 'text-green-600' : 'text-red-600'}`}>{fmt(c.valor)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {modal && <ModalConta inicial={modal.id ? modal : undefined} categorias={categorias} onSalvar={salvarConta} onFechar={() => setModal(null)} />}
      {pagando && <ModalPagar conta={pagando} onConfirmar={pagar} onFechar={() => setPagando(null)} />}
      {verRecorrentes && <ModalRecorrentes recorrentes={recorrentes} categorias={categorias} onSalvar={salvarRecorrente} onDesativar={desativarRecorrente} onFechar={() => setVerRecorrentes(false)} />}
    </div>
  )
}
