import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const fmt = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtData = d => {
  if (!d) return '—'
  const s = String(d)
  const dt = s.length === 10 ? new Date(s + 'T12:00') : new Date(s)
  return isNaN(dt) ? '—' : dt.toLocaleDateString('pt-BR')
}

const corStatus = s => {
  if (!s) return 'bg-gray-100 text-gray-500'
  if (/Aprovado|Recebido|Atendido|Confirmado/.test(s)) return 'bg-green-100 text-green-700'
  if (/Cancelado|Desmarcado|Excluído|Faltou/.test(s)) return 'bg-red-100 text-red-500'
  return 'bg-amber-100 text-amber-700'
}

function useTabela(tabela, pacienteId, ordem) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let ativo = true
    supabase.from(tabela).select('*').eq('paciente_id', pacienteId).order(ordem, { ascending: false })
      .then(({ data, error }) => { if (ativo) setRows(error ? [] : data || []) })
    return () => { ativo = false }
  }, [tabela, pacienteId, ordem])
  return rows
}

function Vazio({ texto }) {
  return <p className="text-sm text-gray-400 text-center py-10">{texto}</p>
}

function Carregando() {
  return <p className="text-sm text-gray-400 text-center py-10">Carregando…</p>
}

export function CadastroClinicorp({ pacienteId }) {
  const [p, setP] = useState(null)
  useEffect(() => {
    supabase.from('pacientes').select('prontuario,cpf,rg,email,estado_civil,profissao,como_conheceu,cep,endereco,bairro,cidade,estado')
      .eq('id', pacienteId).maybeSingle().then(({ data }) => setP(data || null))
  }, [pacienteId])
  if (!p) return null
  const campos = [
    ['Prontuário', p.prontuario], ['CPF', p.cpf], ['RG', p.rg], ['E-mail', p.email],
    ['Estado civil', p.estado_civil], ['Profissão', p.profissao], ['Como conheceu', p.como_conheceu],
    ['Endereço', [p.endereco, p.bairro].filter(Boolean).join(' — ')],
    ['Cidade', [p.cidade, p.estado].filter(Boolean).join('/')], ['CEP', p.cep],
  ].filter(([, v]) => v)
  if (!campos.length) return null
  return (
    <div className="border border-gray-100 rounded-xl p-4">
      <p className="text-xs font-semibold text-gray-500 mb-2">Dados importados do Clinicorp</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
        {campos.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 text-sm border-b border-gray-50 py-1">
            <span className="text-gray-400">{k}</span>
            <span className="text-gray-700 text-right break-all">{v}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function OrcamentosPaciente({ pacienteId }) {
  const rows = useTabela('paciente_orcamentos', pacienteId, 'data')
  if (!rows) return <Carregando />
  if (!rows.length) return <Vazio texto="Nenhum orçamento" />
  return (
    <div className="space-y-3">
      {rows.map(o => (
        <div key={o.id} className="border border-gray-100 rounded-xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${corStatus(o.status)}`}>{o.status}</span>
                <span className="text-xs text-gray-400">{fmtData(o.data)}{o.responsavel ? ` · ${o.responsavel}` : ''}</span>
              </div>
              <ul className="mt-2 space-y-0.5">
                {(o.procedimentos || []).map((pr, i) => (
                  <li key={i} className="text-sm text-gray-700 flex justify-between gap-3">
                    <span>{pr.descricao}{pr.executado ? ' ✓' : ''}</span>
                    <span className="text-gray-400 text-xs whitespace-nowrap">{fmt(pr.valor)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="text-sm font-bold text-green-700 whitespace-nowrap">{fmt(o.valor)}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

export function FinanceiroPaciente({ pacienteId }) {
  const rows = useTabela('paciente_financeiro', pacienteId, 'data')
  const [aberto, setAberto] = useState(null)
  if (!rows) return <Carregando />
  if (!rows.length) return <Vazio texto="Nenhum pagamento" />
  const total = rows.filter(f => f.status !== 'Cancelado').reduce((s, f) => s + Number(f.valor || 0), 0)
  return (
    <div className="space-y-3">
      <div className="flex justify-between text-sm bg-gray-50 rounded-xl px-4 py-2.5">
        <span className="text-gray-500">Total pago</span>
        <span className="font-bold text-gray-800">{fmt(total)}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[480px]">
          <thead>
            <tr className="text-xs text-gray-400 border-b border-gray-100">
              <th className="text-left py-2 font-semibold">Data</th>
              <th className="text-left py-2 font-semibold">Descrição</th>
              <th className="text-left py-2 font-semibold">Forma</th>
              <th className="text-center py-2 font-semibold">Parc.</th>
              <th className="text-right py-2 font-semibold">Valor</th>
              <th className="text-right py-2 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(f => (
              <Fragment key={f.id}>
                <tr onClick={() => setAberto(aberto === f.id ? null : f.id)} className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer">
                  <td className="py-2 text-gray-600 whitespace-nowrap">{fmtData(f.data)}</td>
                  <td className="py-2 text-gray-700">{f.descricao || '—'}</td>
                  <td className="py-2 text-gray-500">{f.forma_pagamento || '—'}</td>
                  <td className="py-2 text-center text-gray-500">{f.parcelas || 1}</td>
                  <td className="py-2 text-right font-semibold text-gray-800 whitespace-nowrap">{fmt(f.valor)}</td>
                  <td className="py-2 text-right"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${corStatus(f.status)}`}>{f.status}</span></td>
                </tr>
                {aberto === f.id && (f.itens || []).length > 1 && (
                  <tr>
                    <td colSpan={6} className="bg-gray-50 px-3 py-2">
                      {f.itens.map((i, k) => (
                        <div key={k} className="flex justify-between text-xs text-gray-500 py-0.5">
                          <span>Parcela {i.parcela} · venc. {fmtData(i.vencimento)}{i.bandeira ? ` · ${i.bandeira}` : ''}</span>
                          <span>{fmt(i.valor)} {i.cancelado ? '(cancelada)' : i.recebido ? '✓' : ''}</span>
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function AgendamentosPaciente({ pacienteId }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let ativo = true
    Promise.all([
      supabase.from('agendamentos').select('id,clinicorp_id,date,time,hora_fim,status,profissional,procedimento,categoria,categoria_cor')
        .eq('paciente_id', pacienteId).neq('tipo', 'bloqueio'),
      supabase.from('paciente_agendamentos').select('id,data,hora_inicio,hora_fim,status,profissional,procedimentos,categoria,categoria_cor,cancelado')
        .eq('paciente_id', pacienteId),
    ]).then(([ag, hist]) => {
      if (!ativo) return
      const agenda = (ag.data || []).map(a => ({
        id: a.id, data: a.date, hora_inicio: a.time, hora_fim: a.hora_fim, status: a.status, profissional: a.profissional,
        procedimentos: a.procedimento, categoria: a.categoria, categoria_cor: a.categoria_cor, cancelado: false,
      }))
      const naAgenda = new Set((ag.data || []).map(a => a.clinicorp_id).filter(Boolean))
      const antigos = (hist.data || []).filter(h => !naAgenda.has(h.id))
      setRows([...agenda, ...antigos].sort((x, y) => `${y.data} ${y.hora_inicio}`.localeCompare(`${x.data} ${x.hora_inicio}`)))
    })
    return () => { ativo = false }
  }, [pacienteId])
  if (!rows) return <Carregando />
  if (!rows.length) return <Vazio texto="Nenhum agendamento" />
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[520px]">
        <thead>
          <tr className="text-xs text-gray-400 border-b border-gray-100">
            <th className="text-left py-2 font-semibold">Data</th>
            <th className="text-left py-2 font-semibold">Horário</th>
            <th className="text-left py-2 font-semibold">Status</th>
            <th className="text-left py-2 font-semibold">Profissional</th>
            <th className="text-left py-2 font-semibold">Procedimentos</th>
            <th className="text-left py-2 font-semibold">Categoria</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(a => (
            <tr key={a.id} className={`border-b border-gray-50 ${a.cancelado ? 'opacity-50' : ''}`}>
              <td className="py-2 text-gray-600 whitespace-nowrap">{fmtData(a.data)}</td>
              <td className="py-2 text-gray-500 whitespace-nowrap">{a.hora_inicio}{a.hora_fim ? ` – ${a.hora_fim}` : ''}</td>
              <td className="py-2"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${corStatus(a.status)}`}>{a.status || '—'}</span></td>
              <td className="py-2 text-gray-600">{a.profissional || '—'}</td>
              <td className="py-2 text-gray-700">{a.procedimentos || '—'}</td>
              <td className="py-2">
                {a.categoria && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: (a.categoria_cor || '#e5e7eb') + '55' }}>{a.categoria}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
