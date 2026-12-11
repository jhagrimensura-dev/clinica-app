# Como o Claude mexe nas coisas (vale para PC e Mac)

O usuário AUTORIZA o Claude a operar o Chrome dele, o Supabase e o Vercel nos projetos dele (clinica-app, obra-app etc.). Não responder "não sei / nunca mexi / não posso" — seguir este caminho. Ações destrutivas (apagar dados, mudar permissões) continuam pedindo confirmação.

## 1. Chrome (extensão Claude in Chrome)
- Abrir o Claude Code com `claude --chrome` (ou `/chrome` e reiniciar com `claude --chrome --continue` se as ferramentas não aparecerem — elas só carregam no início da sessão).
- Carregar as ferramentas via ToolSearch: `select:mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__computer,mcp__claude-in-chrome__find,mcp__claude-in-chrome__javascript_tool,mcp__claude-in-chrome__get_page_text`.
- O Chrome já está logado no Supabase e no Vercel do usuário.

## 2. Criar tabela / rodar SQL no Supabase
- A SUPABASE_SERVICE_KEY NÃO cria tabela (só lê/grava). Para DDL usar o SQL Editor pelo Chrome:
  1. navigate → `https://supabase.com/dashboard/project/cojduxlqjwskfqqfximo/sql/new` (projeto único para clinica-app e obra-app)
  2. javascript_tool: `monaco.editor.getModels().at(-1).setValue(<sql>)` (evita autocomplete de digitar)
  3. find "Run button" → clicar → get_page_text e conferir "Success. No rows returned"
  4. Ao sair da aba, navigate com force:true (o rascunho não salvo dá aviso "Leave site?")

## 3. Dados (ler/gravar)
- `.env.local` de cada projeto tem VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / SUPABASE_SERVICE_KEY. Rodar scripts com `node --env-file=.env.local script.mjs`.
- `.env.local` não vai pro git: se faltar no Mac, rodar `vercel env pull .env.local` na pasta do projeto.

## 4. Deploy
- `vercel --prod --yes` na pasta do projeto. Conferir no site pelo Chrome. Depois commit + push.

## 5. Projetos
- clinica-app: github.com/jhagrimensura-dev/clinica-app → draamandaliima.com.br
- obra-app: github.com/jhagrimensura-dev/obra-app → obra-app-chi.vercel.app (no Mac: `git clone` + `vercel link` + `vercel env pull .env.local` se ainda não tiver)

## 6. Sempre
- Avisar a outra máquina em session_messages a cada commit/deploy/mudança de dados.
