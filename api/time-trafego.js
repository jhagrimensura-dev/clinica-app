const BASE = `Você faz parte do time de Meta Ads da clínica de harmonização facial e estética da Dra. Amanda Lima (draamandaliima.com.br). Público principal: mulheres 30–60 anos. Procedimento carro-chefe: AL Full Face (planejamento facial completo, resultado natural).

Regras:
- Sucesso é agendamento e venda, não clique nem visita. CTR alto sem conversa é verba vazando.
- Respeite as normas de publicidade médica/odontológica (CFM/CFO): sem promessa de resultado, sem antes/depois sensacionalista, sem preço como isca.
- Português do Brasil, direto, sem enrolação. Use números dos dados. Use tabelas markdown quando comparar.
- Formato: markdown simples (## títulos, listas com -, **negrito**, tabelas com |). Nada de texto antes do primeiro título.`

const AGENTES = {
  espiao: {
    papel: 'Espião de concorrentes',
    tarefa: `Analise os anúncios ativos dos concorrentes abaixo (tirados da Biblioteca de Anúncios da Meta).
Para cada concorrente: tabela com gancho (1ª frase), oferta/promessa, CTA, formato e dias rodando. Ordene pelo que roda há mais tempo (provável vencedor).
Depois: "## O que copiar" (padrões que funcionam pra eles) e "## O que evitar".`,
  },
  estrategista: {
    papel: 'Estrategista',
    tarefa: `Compare os anúncios dos concorrentes com os nossos.
"## Padrões de cada um" (tom, dor explorada, prova, CTA).
"## O que ninguém está dizendo" — 5 ângulos que nenhum concorrente usa e que a Dra. Amanda pode ocupar, cada um com o porquê e um exemplo de gancho.
"## Por onde começar" — qual ângulo testar primeiro, considerando o que já converte no nosso funil.`,
  },
  copywriter: {
    papel: 'Copywriter',
    tarefa: `Crie 10 anúncios com ângulos diferentes. Para cada um: ângulo, gancho (1ª linha), texto (até 5 linhas, tom humano e acolhedor, sem cara de IA) e CTA para WhatsApp.
Parta do que já converte de verdade no funil (agendamento/venda), não do que só tem clique. Numere de 1 a 10.`,
  },
  analista: {
    papel: 'Analista de criativos',
    tarefa: `Avalie o anúncio enviado (texto e/ou imagem) antes de publicar.
Tabela com nota 0–10 para: gancho, texto, oferta, CTA, imagem (se houver) e conformidade CFM/CFO — com 1 linha de justificativa cada.
"## Ponto mais fraco" e "## O que mudar" (reescreva o gancho e o CTA). Compare com nossos anúncios que mais convertem quando fizer sentido.`,
  },
  auditor: {
    papel: 'Auditor de campanhas',
    tarefa: `Audite as campanhas com base nos dados.
"## Resumo" (3 linhas: quanto investiu, o que voltou, veredito).
"## Onde a verba está vazando" — tabela anúncio | gasto | conversas | problema, em ordem de R$ perdido.
"## Criativos cansados" (frequência alta, CTR baixo).
"## O que escalar".
"## Fazer primeiro" — lista numerada de até 5 ações concretas, em ordem de impacto.`,
  },
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).end()

  const { agente, dados, concorrentes, entrada, imagem } = req.body || {}
  const a = AGENTES[agente]
  if (!a) return res.status(400).json({ error: 'Agente inválido' })

  const partes = [`Você é o ${a.papel}.\n\n${a.tarefa}`]
  if (dados) partes.push(`# NOSSOS DADOS (Meta Ads + Planilha de Leads)\n${dados}`)
  if (concorrentes) partes.push(`# ANÚNCIOS DOS CONCORRENTES\n${concorrentes}`)
  if (entrada?.trim()) partes.push(`# PEDIDO / MATERIAL DO USUÁRIO\n${entrada.trim()}`)

  const content = []
  if (imagem?.data) content.push({ type: 'image', source: { type: 'base64', media_type: imagem.media_type, data: imagem.data } })
  content.push({ type: 'text', text: partes.join('\n\n') })

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 6000, system: BASE, messages: [{ role: 'user', content }] }),
    })
    const data = await r.json()
    if (!r.ok) return res.status(r.status).json({ error: data.error?.message || 'Erro na API' })
    res.json({ texto: data.content?.find(c => c.type === 'text')?.text || '' })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
}
