import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'

export const config = { maxDuration: 300 }

const GRAPH = 'https://graph.facebook.com/v21.0'
const TZ = 'America/Sao_Paulo'
const client = new Anthropic()

const dataBR = iso => new Date(iso).toLocaleString('pt-BR', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const iniBR = d => new Date(`${d}T03:00:00Z`).toISOString()
const proxDia = d => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10) }

const periodo = {
  inicio: { type: 'string', description: 'Data inicial YYYY-MM-DD (inclusive)' },
  fim: { type: 'string', description: 'Data final YYYY-MM-DD (inclusive)' },
}

const TOOLS = [
  {
    name: 'buscar_stories',
    description: 'Lista stories do Instagram da clínica num período, com horário de publicação (Brasília), métricas (views, alcance, respostas, compartilhamentos, follows, visitas ao perfil, avançou, voltou, saiu), legenda/texto quando houver e se a imagem está salva. Use para análises de desempenho de stories.',
    input_schema: {
      type: 'object',
      properties: {
        ...periodo,
        ordenar: { type: 'string', enum: ['data', 'views'], description: 'Ordenação (padrão data)' },
        limite: { type: 'integer', description: 'Máximo de stories (padrão 400)' },
      },
      required: ['inicio', 'fim'],
    },
  },
  {
    name: 'ver_imagens_stories',
    description: 'Mostra as imagens (foto ou capa do vídeo) de até 8 stories pelos ids, para analisar visualmente o conteúdo. Só stories com imagem salva (tem_imagem = true).',
    input_schema: {
      type: 'object',
      properties: { ids: { type: 'array', items: { type: 'string' }, description: 'ids dos stories (máx. 8)' } },
      required: ['ids'],
    },
  },
  {
    name: 'seguidores_instagram',
    description: 'Seguidores do Instagram: total por dia, novos seguidores por dia e dados orgânicos do mês (novos seguidores, total, visitas ao perfil etc.).',
    input_schema: {
      type: 'object',
      properties: { ano: { type: 'integer' }, mes: { type: 'integer', description: '1 a 12' } },
      required: ['ano', 'mes'],
    },
  },
  {
    name: 'leads_planilha',
    description: 'Leads novos da Planilha de Leads no período: data, nome, origem, criativo, agendou, compareceu, vendeu, valor da consulta e do procedimento, observação.',
    input_schema: { type: 'object', properties: periodo, required: ['inicio', 'fim'] },
  },
  {
    name: 'vendas',
    description: 'Lançamentos de faturamento no período: paciente, data, tipo (Novo, Novo Follow, Recorrência, Indicação, Paciente Modelo), responsável, procedimentos, valor da taxa (consulta) e valor do tratamento.',
    input_schema: { type: 'object', properties: periodo, required: ['inicio', 'fim'] },
  },
  {
    name: 'anuncios_meta',
    description: 'Anúncios pagos do Meta Ads no período, por anúncio: campanha, conjunto, anúncio, objetivo, gasto, impressões, cliques, CTR, frequência e ações.',
    input_schema: { type: 'object', properties: periodo, required: ['inicio', 'fim'] },
  },
]

async function lerConfig(supabase, chave) {
  const { data } = await supabase.from('configuracoes').select('valor').eq('chave', chave).maybeSingle()
  return data?.valor ?? null
}

async function executar(supabase, nome, input) {
  if (nome === 'buscar_stories') {
    const { data, error } = await supabase.from('instagram_stories')
      .select('id,publicado_em,media_type,legenda,imagem_path,views,reach,replies,shares,follows,profile_visits,total_interactions,tap_forward,tap_back,tap_exit,swipe_forward')
      .gte('publicado_em', iniBR(input.inicio)).lt('publicado_em', iniBR(proxDia(input.fim)))
      .order(input.ordenar === 'views' ? 'views' : 'publicado_em', { ascending: input.ordenar !== 'views' })
      .limit(Math.min(input.limite || 400, 1000))
    if (error) throw new Error(error.message)
    return JSON.stringify((data || []).map(({ imagem_path, publicado_em, ...s }) => ({ ...s, publicado: dataBR(publicado_em), tem_imagem: !!imagem_path })))
  }

  if (nome === 'ver_imagens_stories') {
    const ids = (input.ids || []).slice(0, 8)
    const { data } = await supabase.from('instagram_stories').select('id,publicado_em,views,legenda,imagem_path').in('id', ids)
    const blocos = []
    for (const s of data || []) {
      if (!s.imagem_path) { blocos.push({ type: 'text', text: `Story ${s.id}: sem imagem salva.` }); continue }
      const { data: blob, error } = await supabase.storage.from('stories').download(s.imagem_path)
      if (error) { blocos.push({ type: 'text', text: `Story ${s.id}: erro ao baixar imagem (${error.message}).` }); continue }
      blocos.push({ type: 'text', text: `Story ${s.id} — ${dataBR(s.publicado_em)} — ${s.views} views${s.legenda ? ` — texto: ${s.legenda}` : ''}` })
      const tipo = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(blob.type) ? blob.type : 'image/jpeg'
      blocos.push({ type: 'image', source: { type: 'base64', media_type: tipo, data: Buffer.from(await blob.arrayBuffer()).toString('base64') } })
    }
    return blocos.length ? blocos : 'Nenhum story encontrado com esses ids.'
  }

  if (nome === 'seguidores_instagram') {
    const prefixo = `${input.ano}-${String(input.mes).padStart(2, '0')}-`
    const filtrar = o => Object.fromEntries(Object.entries(o || {}).filter(([d]) => d.startsWith(prefixo)).sort())
    const [total, novos, organico] = await Promise.all([
      lerConfig(supabase, 'instagram_seguidores_diario'),
      lerConfig(supabase, 'instagram_novos_seguidores_diario'),
      lerConfig(supabase, `instagram_organico_${input.ano}_${input.mes - 1}`),
    ])
    return JSON.stringify({ total_por_dia: filtrar(total), novos_por_dia: filtrar(novos), organico_do_mes: organico })
  }

  if (nome === 'leads_planilha') {
    const { data, error } = await supabase.from('planilha_leads')
      .select('data,nome,origem,criativo,agendou,compareceu,vendeu,consulta,valor_procedimento,observacao')
      .gte('data', input.inicio).lte('data', input.fim).order('data').limit(2000)
    if (error) throw new Error(error.message)
    return JSON.stringify(data || [])
  }

  if (nome === 'vendas') {
    const { data, error } = await supabase.from('lancamentos')
      .select('paciente,data,tipo,responsavel,procedimentos,valor_taxa,valor_tratamento')
      .gte('data', input.inicio).lte('data', input.fim).order('data').limit(2000)
    if (error) throw new Error(error.message)
    return JSON.stringify(data || [])
  }

  if (nome === 'anuncios_meta') {
    const cfg = await lerConfig(supabase, 'instagram_ads_config')
    if (!cfg?.token) return 'Meta Ads não configurado.'
    const tr = encodeURIComponent(JSON.stringify({ since: input.inicio, until: input.fim }))
    const out = []
    for (const a of cfg.accounts || []) {
      const r = await fetch(`${GRAPH}/act_${a.id}/insights?level=ad&fields=campaign_name,adset_name,ad_name,objective,spend,impressions,clicks,ctr,frequency,actions&time_range=${tr}&limit=500&access_token=${cfg.token}`)
      const j = await r.json()
      if (j.error) { out.push({ conta: a.label, erro: j.error.message }); continue }
      out.push({ conta: a.label, anuncios: j.data || [] })
    }
    return JSON.stringify(out)
  }

  throw new Error(`Ferramenta desconhecida: ${nome}`)
}

function sistema() {
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: TZ, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
  return `Você é o assistente de dados da clínica de estética Dra. Amanda Lima (harmonização facial). Fala com o dono do sistema, em português do Brasil, direto e sem enrolação.
Hoje é ${hoje}. Fuso: horário de Brasília.

Use as ferramentas para buscar os dados reais antes de responder; não invente números. Você só lê dados, não altera nada.
Regras do negócio:
- Consultas (procedimentos = "Consulta") entram no valor do faturamento (valor_taxa), mas não contam como venda nem no ticket médio. Paciente Modelo também não conta como venda.
- CAC só considera leads do tipo Novo (não indicações).
- Stories: a API do Instagram só libera métricas enquanto o story está no ar; o histórico salvo começa em 04/11/2026. Imagens só existem para stories salvos a partir de 04/12/2026 (os antigos têm só números e, às vezes, o texto).
- Ao comparar horários ou dias, ignore faixas com menos de 3 stories ou deixe isso claro.

Responda com conclusões práticas (o que fazer), números arredondados e listas curtas. Use markdown simples.`
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' })

  const supabase = createClient(process.env.SUPABASE_URL || 'https://cojduxlqjwskfqqfximo.supabase.co', process.env.SUPABASE_SERVICE_KEY)

  const jwt = (req.headers.authorization || '').replace(/^Bearer /, '')
  const { data: auth } = jwt ? await supabase.auth.getUser(jwt) : { data: null }
  const user = auth?.user
  if (!user) return res.status(401).json({ error: 'Não autenticado' })
  if (user.user_metadata?.funcao === 'Funcionário') return res.status(403).json({ error: 'Só o administrador pode usar o assistente' })

  const historico = (req.body?.messages || [])
    .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-20)
  if (!historico.length || historico[historico.length - 1].role !== 'user') return res.status(400).json({ error: 'Mensagem vazia' })
  while (historico[0]?.role !== 'user') historico.shift()

  const messages = historico.map(m => ({ role: m.role, content: m.content }))
  const usadas = []

  try {
    for (let volta = 0; volta < 12; volta++) {
      const resp = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        system: sistema(),
        tools: TOOLS,
        messages,
      })

      if (resp.stop_reason === 'refusal') return res.status(200).json({ texto: 'Não consegui responder essa pergunta.', ferramentas: usadas })

      messages.push({ role: 'assistant', content: resp.content })

      if (resp.stop_reason !== 'tool_use') {
        const texto = resp.content.filter(b => b.type === 'text').map(b => b.text).join('\n\n')
        return res.status(200).json({ texto: texto || '(sem resposta)', ferramentas: usadas })
      }

      const resultados = await Promise.all(resp.content.filter(b => b.type === 'tool_use').map(async b => {
        usadas.push(b.name)
        try {
          return { type: 'tool_result', tool_use_id: b.id, content: await executar(supabase, b.name, b.input || {}) }
        } catch (e) {
          return { type: 'tool_result', tool_use_id: b.id, content: `Erro: ${e.message}`, is_error: true }
        }
      }))
      messages.push({ role: 'user', content: resultados })
    }
    return res.status(200).json({ texto: 'A análise ficou longa demais. Tente uma pergunta mais específica.', ferramentas: usadas })
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'Muitas perguntas seguidas, tente de novo em instantes.' })
    if (e instanceof Anthropic.APIError) return res.status(e.status || 502).json({ error: e.message })
    return res.status(500).json({ error: e.message })
  }
}
