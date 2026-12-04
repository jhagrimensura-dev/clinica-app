// Uso: node scripts/espiao-anuncios.mjs                        → busca todos os concorrentes salvos
//      node scripts/espiao-anuncios.mjs "Nome" <page_id>        → adiciona/atualiza concorrente pela página (view_all_page_id da Biblioteca)
//      node scripts/espiao-anuncios.mjs "busca" "regex anunciante" "Nome"  → por palavra-chave (menos preciso)
//      node scripts/espiao-anuncios.mjs --remover "Nome"
import { readFileSync } from 'fs'
import { chromium } from 'playwright'

const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
const U = env.SUPABASE_URL, K = env.SUPABASE_SERVICE_KEY
const H = { apikey: K, Authorization: `Bearer ${K}`, 'Content-Type': 'application/json' }
const CHAVE = 'trafego_espiao'

const atual = (await (await fetch(`${U}/rest/v1/configuracoes?chave=eq.${CHAVE}&select=valor`, { headers: H })).json())[0]?.valor || { concorrentes: [] }
let lista = atual.concorrentes || []

const args = process.argv.slice(2)
if (args[0] === '--remover') lista = lista.filter(x => x.nome !== args[1])
else if (args.length === 2 && /^\d+$/.test(args[1])) lista = [...lista.filter(x => x.nome !== args[0]), { nome: args[0], pageId: args[1] }]
else if (args.length) {
  const [busca, filtro, nome] = args
  const c = { nome: nome || busca, busca, filtro: filtro || busca }
  lista = [...lista.filter(x => x.nome !== c.nome), c]
}
lista = lista.map(({ anuncios, ...c }) => c)
if (!lista.length) { console.log('Nenhum concorrente. Uso: node scripts/espiao-anuncios.mjs "guilherme prado" "prado" "Dr. Guilherme Prado"'); process.exit(0) }

const MESES = { jan: 0, fev: 1, mar: 2, abr: 3, mai: 4, jun: 5, jul: 6, ago: 7, set: 8, out: 9, nov: 10, dez: 11 }
const diasRodando = s => {
  const m = s.match(/(\d{1,2}) de (\w{3})\w* de (\d{4})/)
  if (!m) return null
  return Math.round((Date.now() - new Date(+m[3], MESES[m[2].toLowerCase()], +m[1])) / 86400000)
}

function parse(txt, filtro) {
  const out = []
  const partes = txt.split('Identificação da biblioteca: ').slice(1)
  for (const p of partes) {
    const id = p.match(/^\d+/)?.[0]
    const inicio = p.match(/Veiculação iniciada em ([^\n]+)/)?.[1] || ''
    const usos = p.match(/(\d+) anúncios usam esse criativo/)?.[1]
    const linhas = p.split('\n').map(l => l.trim()).filter(l => l && l !== '​')
    const iPat = linhas.indexOf('Patrocinado')
    if (iPat < 1) continue
    const anunciante = linhas[iPat - 1]
    if (!new RegExp(filtro, 'i').test(anunciante)) continue
    const corpo = []
    for (const l of linhas.slice(iPat + 1)) {
      if (/^\d+:\d+ \/ \d+:\d+$/.test(l) || /^[A-Z0-9.-]+\.(COM|BR|NET)(\/.*)?$/.test(l) || l === 'Ativo' || l.startsWith('Identificação')) break
      corpo.push(l)
    }
    const resto = linhas.slice(iPat + 1 + corpo.length)
    const url = resto.find(l => /^[A-Z0-9.-]+\.(COM|BR|NET)/.test(l)) || ''
    if (resto.includes('Inativo')) continue
    const cta = [...new Set(resto.filter(l => !/^\d+:\d+/.test(l) && l !== url && l !== anunciante && !/^(Ativo|Abrir menu|Ver )/.test(l)).slice(0, 3))].join(' | ')
    out.push({ id, anunciante, inicio, dias: diasRodando(inicio), video: linhas.some(l => /^\d+:\d+ \/ \d+:\d+$/.test(l)), usos: usos ? +usos : 1, destino: url, cta, texto: corpo.join('\n') })
  }
  return out
}

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ locale: 'pt-BR', viewport: { width: 1400, height: 1000 } })
const resultado = []
for (const c of lista) {
  const url = c.pageId
    ? `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&media_type=all&search_type=page&sort_data[direction]=desc&sort_data[mode]=total_impressions&view_all_page_id=${c.pageId}`
    : `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=${encodeURIComponent(c.busca)}&search_type=keyword_unordered&media_type=all`
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(7000)
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 5000); await page.waitForTimeout(1500) }
  const txt = await page.evaluate(() => document.body.innerText)
  const total = txt.match(/~?[\d.]+ resultados?/)?.[0] || ''
  const ads = parse(txt, c.pageId ? '.' : c.filtro)
  const unicos = [...new Map(ads.map(a => [a.id, a])).values()].map((a, i) => ({ ...a, posicao: c.pageId ? i + 1 : null })).slice(0, 40)
  if (!c.pageId) unicos.sort((a, b) => (b.dias || 0) - (a.dias || 0))
  resultado.push({ ...c, total, anuncios: unicos })
  console.log(`\n### ${c.nome} — ${total} (lidos ${unicos.length}${c.pageId ? ', ordem = mais impressões' : ''})`)
  unicos.forEach(a => console.log(`\n[${a.posicao ? `#${a.posicao} | ` : ''}${a.dias ?? '?'} dias | ${a.video ? 'vídeo' : 'imagem'}${a.usos > 1 ? ` | ${a.usos} variações` : ''}${a.cta ? ` | ${a.cta}` : ''}]\n${a.texto}`))
}
await browser.close()

const valor = { atualizado_em: new Date().toISOString(), concorrentes: resultado }
const r = await fetch(`${U}/rest/v1/configuracoes?on_conflict=chave`, { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ chave: CHAVE, valor }) })
console.log(r.ok ? '\nSalvo no Supabase (trafego_espiao).' : `\nErro ao salvar: ${await r.text()}`)
