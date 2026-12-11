import { createClient } from '@supabase/supabase-js'

const GRAPH = 'https://graph.facebook.com/v21.0'

async function graph(path, token) {
  const r = await fetch(`${GRAPH}${path}${path.includes('?') ? '&' : '?'}access_token=${token}`)
  const j = await r.json()
  if (j.error) throw new Error(j.error.message)
  return j
}

function valor(data, nome) {
  const m = (data || []).find(x => x.name === nome)
  if (!m) return 0
  return m.total_value?.value ?? m.values?.[0]?.value ?? 0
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
  if (!clinicaId) return res.status(500).json({ error: 'clinica_id não encontrado' })

  const { data: cfgRow } = await supabase.from('configuracoes').select('valor').eq('chave', 'instagram_graph_config').maybeSingle()
  const { userId, token } = cfgRow?.valor || {}
  if (!userId || !token) return res.status(400).json({ error: 'Instagram não configurado' })

  let stories
  try {
    stories = (await graph(`/${userId}/stories?fields=id,media_type,media_url,thumbnail_url,permalink,timestamp&limit=100`, token)).data || []
  } catch (e) {
    return res.status(502).json({ error: e.message })
  }

  const ids = stories.map(s => s.id)
  const { data: jaTem } = ids.length ? await supabase.from('instagram_stories').select('id').in('id', ids).not('imagem_path', 'is', null) : { data: [] }
  const comImagem = new Set((jaTem || []).map(r => r.id))
  const { data: jaTemVideo } = ids.length ? await supabase.from('instagram_stories').select('id').in('id', ids).not('video_path', 'is', null) : { data: [] }
  const comVideo = new Set((jaTemVideo || []).map(r => r.id))

  const rows = []
  const erros = []
  for (const s of stories) {
    const row = {
      id: s.id,
      clinica_id: clinicaId,
      publicado_em: s.timestamp,
      media_type: s.media_type,
      permalink: s.permalink,
      thumbnail_url: s.thumbnail_url || s.media_url || null,
      atualizado_em: new Date().toISOString(),
    }
    try {
      const ins = await graph(`/${s.id}/insights?metric=views,reach,replies,shares,follows,profile_visits,total_interactions`, token)
      for (const k of ['views', 'reach', 'replies', 'shares', 'follows', 'profile_visits', 'total_interactions']) row[k] = valor(ins.data, k)
    } catch (e) { erros.push(`${s.id}: ${e.message}`); continue }
    for (const k of ['tap_forward', 'tap_back', 'tap_exit', 'swipe_forward']) row[k] = 0
    try {
      const nav = await graph(`/${s.id}/insights?metric=navigation&breakdown=story_navigation_action_type`, token)
      const results = nav.data?.[0]?.total_value?.breakdowns?.[0]?.results || []
      for (const r of results) {
        const k = r.dimension_values?.[0]
        if (['tap_forward', 'tap_back', 'tap_exit', 'swipe_forward'].includes(k)) row[k] = r.value || 0
      }
    } catch (e) { erros.push(`${s.id} navigation: ${e.message}`) }
    if (!comImagem.has(s.id)) {
      const url = s.media_type === 'VIDEO' ? s.thumbnail_url : s.media_url
      if (url) {
        try {
          const img = await fetch(url)
          if (!img.ok) throw new Error(`HTTP ${img.status}`)
          const buf = Buffer.from(await img.arrayBuffer())
          const path = `${s.id}.jpg`
          const { error } = await supabase.storage.from('stories').upload(path, buf, { contentType: img.headers.get('content-type') || 'image/jpeg', upsert: true })
          if (error) throw new Error(error.message)
          row.imagem_path = path
        } catch (e) { erros.push(`${s.id} imagem: ${e.message}`) }
      }
    }
    if (s.media_type === 'VIDEO' && s.media_url && !comVideo.has(s.id)) {
      try {
        const vid = await fetch(s.media_url)
        if (!vid.ok) throw new Error(`HTTP ${vid.status}`)
        const buf = Buffer.from(await vid.arrayBuffer())
        const path = `${s.id}.mp4`
        const { error } = await supabase.storage.from('stories').upload(path, buf, { contentType: 'video/mp4', upsert: true })
        if (error) throw new Error(error.message)
        row.video_path = path
      } catch (e) { erros.push(`${s.id} video: ${e.message}`) }
    }
    rows.push(row)
  }

  if (rows.length) {
    const { error } = await supabase.from('instagram_stories').upsert(rows, { onConflict: 'id', defaultToNull: false })
    if (error) return res.status(500).json({ error: error.message })
  }

  return res.status(200).json({ ok: true, stories: rows.length, erros })
}
