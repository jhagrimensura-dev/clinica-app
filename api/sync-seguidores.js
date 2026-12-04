import { createClient } from '@supabase/supabase-js'

const GRAPH = 'https://graph.facebook.com/v21.0'

async function graph(path, token) {
  const r = await fetch(`${GRAPH}${path}${path.includes('?') ? '&' : '?'}access_token=${token}`)
  const j = await r.json()
  if (j.error) throw new Error(j.error.message)
  return j
}

async function salvarConfig(supabase, clinicaId, chave, patch) {
  const { data: atual } = await supabase.from('configuracoes').select('*').eq('chave', chave).maybeSingle()
  const valor = { ...(atual?.valor || {}), ...patch }
  if (atual) {
    const { error } = await supabase.from('configuracoes').update({ valor }).eq('chave', chave)
    if (error) throw new Error(error.message)
    return
  }
  let { error } = await supabase.from('configuracoes').insert({ chave, valor, clinica_id: clinicaId })
  if (error && /clinica_id/.test(error.message)) ({ error } = await supabase.from('configuracoes').insert({ chave, valor }))
  if (error) throw new Error(error.message)
}

export default async function handler(req, res) {
  const authHeader = req.headers['authorization']
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret && authHeader && authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const supabase = createClient(
    process.env.SUPABASE_URL || 'https://cojduxlqjwskfqqfximo.supabase.co',
    process.env.SUPABASE_SERVICE_KEY
  )

  let clinicaId = process.env.CLINICA_ID
  if (!clinicaId) {
    const { data } = await supabase.from('clinica_master').select('admin_id').limit(1).maybeSingle()
    clinicaId = data?.admin_id
  }

  const { data: cfgRow } = await supabase.from('configuracoes').select('valor').eq('chave', 'instagram_graph_config').maybeSingle()
  const { userId, token } = cfgRow?.valor || {}
  if (!userId || !token) return res.status(400).json({ error: 'Instagram não configurado' })

  const agoraBR = new Date(Date.now() - 3 * 3600 * 1000)
  const ano = agoraBR.getUTCFullYear()
  const mes = agoraBR.getUTCMonth()
  const meses = [[ano, mes]]
  if (agoraBR.getUTCDate() === 1) meses.push(mes === 0 ? [ano - 1, 11] : [ano, mes - 1])

  try {
    const perfil = await graph(`/${userId}?fields=followers_count`, token)
    const hoje = agoraBR.toISOString().slice(0, 10)
    await salvarConfig(supabase, clinicaId, 'instagram_seguidores_diario', { [hoje]: perfil.followers_count })

    const resultado = []
    for (const [a, m] of meses) {
      const since = Math.floor(Date.UTC(a, m, 1, 3) / 1000)
      const until = Math.min(Math.floor(Date.now() / 1000), Math.floor(Date.UTC(a, m + 1, 1, 3) / 1000))
      const ins = await graph(`/${userId}/insights?metric=follower_count&period=day&since=${since}&until=${until}`, token)
      const novos = (ins.data?.[0]?.values || []).reduce((s, v) => s + (typeof v.value === 'number' ? v.value : 0), 0)
      const patch = { novos_seguidores: novos, seguidores_atualizado_em: new Date().toISOString() }
      if (a === ano && m === mes) patch.total_seguidores = perfil.followers_count
      await salvarConfig(supabase, clinicaId, `instagram_organico_${a}_${m}`, patch)
      resultado.push({ mes: `${m + 1}/${a}`, novos_seguidores: novos })
    }
    return res.status(200).json({ ok: true, total: perfil.followers_count, resultado })
  } catch (e) {
    return res.status(502).json({ error: e.message })
  }
}
