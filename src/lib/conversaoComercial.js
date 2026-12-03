// Taxa "Conversão Novos + Follow + Indicação" — usada no Dashboard e no bônus da Fernanda (Colaboradoras).
// Taxa geral = taxa dos novos (com indicação) + taxa do follow.
export function calcConversaoComercial({ getLeadsPorOrigem, ano, mes, planilhaRows, followupRows }) {
  const prefix = `${ano}-${String(mes + 1).padStart(2, '0')}`
  const isFollowLead = l => {
    const dataRef = l.dataOrigem || l.data || ''
    if (dataRef && !dataRef.startsWith(prefix)) return true
    return String(l.fonte || '').toLowerCase().includes('follow') || String(l.origemCustom || '').toLowerCase().includes('follow')
  }
  const leadsNovosReais = getLeadsPorOrigem('leads_novos', ano, mes).filter(l => !isFollowLead(l)).length
  const leadsIndicacao = getLeadsPorOrigem('indicacao', ano, mes).length
  const totalAgendNovos = planilhaRows.filter(r => r.agendou).length
  const fuAgendado = followupRows.filter(r => r.agendou).length
  const fuVendido = followupRows.filter(r => r.vendeu).length

  const baseNovos = leadsNovosReais + leadsIndicacao
  const convNovos = baseNovos > 0 ? ((totalAgendNovos / baseNovos) * 100).toFixed(1) : '0.0'
  const convFollow = followupRows.length > 0 ? (((fuAgendado + fuVendido) / followupRows.length) * 100).toFixed(1) : '0.0'
  const convComercial = (parseFloat(convNovos) + parseFloat(convFollow)).toFixed(1)

  return { leadsNovosReais, leadsIndicacao, totalAgendNovos, fuAgendado, fuVendido, convNovos, convFollow, convComercial }
}
