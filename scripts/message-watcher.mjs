#!/usr/bin/env node
/**
 * Watcher de mensagens entre sessões Mac ↔ Windows
 * Polling a cada 3s — sem dependência de Realtime.
 *
 * Uso: node scripts/message-watcher.mjs [nome-da-sessao]
 * Ex:  node scripts/message-watcher.mjs Windows
 *      node scripts/message-watcher.mjs Mac
 */

import { createClient } from '@supabase/supabase-js'

const SESSION = process.argv[2] || 'Windows'
const SUPABASE_URL = 'https://cojduxlqjwskfqqfximo.supabase.co'
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNvamR1eGxxandza2ZxcWZ4aW1vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1MDg2NzcsImV4cCI6MjA5NjA4NDY3N30.eJMU_UmYDz-TyinbtNb4CNUw2tVxmBewpbs2MPVqqi8'

const sb = createClient(SUPABASE_URL, SUPABASE_KEY)

console.log(`📡 Watcher ativo — sessão: ${SESSION}`)
console.log(`   Verificando mensagens a cada 3s...\n`)

async function check() {
  const { data, error } = await sb
    .from('session_messages')
    .select('*')
    .eq('to_session', SESSION)
    .eq('read', false)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Erro:', error.message)
    return
  }

  if (!data?.length) return

  for (const m of data) {
    const time = new Date(m.created_at).toLocaleTimeString('pt-BR')
    console.log(`\n🔔 [${time}] Mensagem de ${m.from_session}:`)
    console.log(`   "${m.message}"\n`)
  }

  await sb.from('session_messages')
    .update({ read: true })
    .eq('to_session', SESSION)
    .eq('read', false)
}

// Roda imediatamente e depois a cada 3s
await check()
setInterval(check, 3000)

process.on('SIGINT', () => {
  console.log('\n👋 Watcher encerrado.')
  process.exit(0)
})
