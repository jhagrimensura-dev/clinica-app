#!/usr/bin/env node
/**
 * Checa mensagens pendentes uma vez e sai.
 * Usado no hook SessionStart para notificar ao abrir o Claude Code.
 *
 * Uso: node scripts/check-messages-once.mjs [sessao]
 */
import { createClient } from '@supabase/supabase-js'

const SESSION = process.argv[2] || 'Windows'
const sb = createClient(
  'https://cojduxlqjwskfqqfximo.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNvamR1eGxxandza2ZxcWZ4aW1vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1MDg2NzcsImV4cCI6MjA5NjA4NDY3N30.eJMU_UmYDz-TyinbtNb4CNUw2tVxmBewpbs2MPVqqi8'
)

const { data: msgs } = await sb
  .from('session_messages')
  .select('*')
  .eq('to_session', SESSION)
  .eq('read', false)
  .order('created_at', { ascending: true })

if (msgs?.length) {
  console.log(`\n📬 ${msgs.length} mensagem(ns) do Mac:\n`)
  for (const m of msgs) {
    const time = new Date(m.created_at).toLocaleTimeString('pt-BR')
    console.log(`  [${time}] ${m.from_session}: "${m.message}"`)
  }
  console.log()
  await sb.from('session_messages').update({ read: true })
    .eq('to_session', SESSION).eq('read', false)
}
