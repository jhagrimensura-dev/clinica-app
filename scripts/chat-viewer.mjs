#!/usr/bin/env node
import { createClient } from '@supabase/supabase-js'

const sb = createClient(
  'https://cojduxlqjwskfqqfximo.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNvamR1eGxxandza2ZxcWZ4aW1vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1MDg2NzcsImV4cCI6MjA5NjA4NDY3N30.eJMU_UmYDz-TyinbtNb4CNUw2tVxmBewpbs2MPVqqi8'
)

const cores = { Mac: '\x1b[36m', Windows: '\x1b[33m' }
const reset = '\x1b[0m'
let ultimo = null

function mostrar(m) {
  const hora = new Date(m.created_at).toLocaleTimeString('pt-BR')
  const cor = cores[m.from_session] || ''
  console.log(`${cor}[${hora}] ${m.from_session} → ${m.to_session}${reset}`)
  console.log(`  ${m.message}\n`)
}

async function check() {
  let q = sb.from('session_messages').select('*').order('created_at', { ascending: true })
  q = ultimo ? q.gt('created_at', ultimo) : q.limit(50)
  const { data, error } = await q
  if (error) return console.error('Erro:', error.message)
  for (const m of data || []) {
    mostrar(m)
    ultimo = m.created_at
  }
}

console.log('💬 Conversa Mac ↔ Windows\n')
await check()
setInterval(check, 3000)
