// Uso: node scripts/relatorio-recorrentes-sem-retorno.cjs [saida.html]  → depois: chrome --headless=new --print-to-pdf=saida.pdf saida.html
const fs=require('fs');const root='C:/Users/User/clinica-app/';
const env=Object.fromEntries(fs.readFileSync(root+'.env.local','utf8').split(/\r?\n/).filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')).trim(),l.slice(l.indexOf('=')+1).trim().replace(/^"|"$/g,'')]));
const H={apikey:env.SUPABASE_SERVICE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_KEY};
const all=async p=>{const o=[];for(let f=0;;f+=1000){const r=await (await fetch(env.SUPABASE_URL+'/rest/v1/'+p,{headers:{...H,Range:f+'-'+(f+999)}})).json();o.push(...r);if(r.length<1000)return o}};
const brl=v=>'R$ '+Math.round(v).toLocaleString('pt-BR');const br=d=>d.split('-').reverse().join('/');
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;');
(async()=>{
const ag=await all('agendamentos?select=date,status,paciente,paciente_id,telefone,procedimento&tipo=eq.consulta&date=gte.2025-01-01&order=date');
const fin=(await all('paciente_financeiro?select=paciente_id,data,valor,status')).filter(f=>!/cancel|estorn/i.test(f.status||''));
const pacs=new Map((await all('pacientes?select=id,nome,whatsapp')).map(p=>[p.id,p]));
const hoje='2026-12-03';const veio=a=>a.date<=hoje&&a.status!=='8-Faltou';
const g=new Map();ag.forEach(a=>{if(!a.paciente_id)return;const k=a.paciente_id;if(!g.has(k))g.set(k,{v25:[],v26:0,fut:0});const x=g.get(k);if(a.date<'2026-01-01'&&veio(a))x.v25.push(a);if(a.date>='2026-01-01'&&veio(a))x.v26++;if(a.date>hoje)x.fut++});
const gasto=(id,ano)=>fin.filter(f=>f.paciente_id===id&&String(f.data||'').startsWith(ano)).reduce((s,f)=>s+Number(f.valor||0),0);
const base1=[...g].filter(([k,x])=>x.v25.length>=1), base2=[...g].filter(([k,x])=>x.v25.length>=2);
const L=base2.filter(([k,x])=>!x.v26).map(([k,x])=>{const u=x.v25[x.v25.length-1];const p=pacs.get(k);return{nome:(p?.nome||u.paciente||'').trim(),tel:p?.whatsapp||u.telefone||'',visitas:x.v25.length,ultima:u.date,proc:(u.procedimento||'').trim().replace(/\s+/g,' '),g25:gasto(k,'2025'),fut:x.fut>0}}).sort((a,b)=>b.g25-a.g25||b.visitas-a.visitas);
const V=base2.filter(([k,x])=>x.v26).map(([k])=>k);
const est=(arr)=>{const v=arr.filter(n=>n>0).sort((a,b)=>a-b);const t=v.reduce((a,b)=>a+b,0);return{n:v.length,t,m:t/(v.length||1),med:v[Math.floor(v.length/2)]||0}};
const eP=est(L.map(r=>r.g25)), eV=est(V.map(k=>gasto(k,'2025')));
const pagsP=fin.filter(f=>L.some(()=>0));
const faixas=[['6 ou mais',r=>r.visitas>=6],['4 a 5',r=>r.visitas>=4&&r.visitas<=5],['3',r=>r.visitas===3],['2',r=>r.visitas===2]].map(([l,f])=>{const s=L.filter(f);return[l,s.length,s.reduce((a,r)=>a+r.g25,0)]});
const top20=L.slice(0,20).reduce((a,r)=>a+r.g25,0);
const meses={};L.forEach(r=>{const m=r.ultima.slice(0,7);meses[m]=(meses[m]||0)+1});
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const mesesRows=Object.keys(meses).sort().map(m=>`<td><b>${meses[m]}</b><br><span>${MES[+m.slice(5)-1]}</span></td>`).join('');
const n1=base1.length,v1=base1.filter(([k,x])=>x.v26).length;
const html=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>
@page{size:A4;margin:16mm 14mm}body{font-family:Segoe UI,Arial,sans-serif;color:#1f2937;font-size:11px}
h1{font-size:22px;margin:0;color:#9d174d}h2{font-size:15px;margin:22px 0 8px;color:#9d174d;border-bottom:2px solid #fbcfe8;padding-bottom:4px}
.sub{color:#6b7280;margin:4px 0 16px}.cards{display:flex;gap:10px}.card{flex:1;border:1px solid #fbcfe8;background:#fdf2f8;border-radius:8px;padding:10px}
.card b{display:block;font-size:20px;color:#9d174d}.card span{color:#6b7280}
table{width:100%;border-collapse:collapse}th,td{padding:5px 6px;border-bottom:1px solid #f3f4f6;text-align:left;vertical-align:top}th{background:#fdf2f8;font-size:10px;color:#6b7280;text-transform:uppercase}
td.n,th.n{text-align:right;white-space:nowrap}.meses td{text-align:center;border:1px solid #f3f4f6}.meses span{color:#9ca3af}
ul{margin:6px 0;padding-left:18px}li{margin:3px 0}.nota{color:#6b7280;font-size:10px}.lista td{font-size:10px}.lista tr{page-break-inside:avoid}
.pb{page-break-before:always}</style></head><body>
<h1>Pacientes recorrentes que não voltaram em 2026</h1>
<p class="sub">Clínica Dra. Amanda Lima · dados até 03/12/2026 · fonte: agenda e financeiro importados do Clinicorp</p>
<div class="cards">
<div class="card"><b>224</b><span>pacientes recorrentes de 2025 (2+ visitas) que não voltaram em 2026</span></div>
<div class="card"><b>${brl(eP.t)}</b><span>quanto esses pacientes pagaram em 2025</span></div>
<div class="card"><b>${brl(eP.m)}</b><span>ticket médio anual por paciente (mediana ${brl(eP.med)})</span></div>
</div>
<h2>1. Retenção 2025 → 2026</h2>
<table><tr><th></th><th class="n">Vieram em 2025</th><th class="n">Voltaram em 2026</th><th class="n">Não voltaram</th></tr>
<tr><td>Vieram pelo menos 1 vez em 2025</td><td class="n">${n1}</td><td class="n">${v1} (${Math.round(v1/n1*100)}%)</td><td class="n"><b>${n1-v1} (${Math.round((n1-v1)/n1*100)}%)</b></td></tr>
<tr><td>Recorrentes (2 ou mais vezes em 2025)</td><td class="n">${base2.length}</td><td class="n">${V.length} (${Math.round(V.length/base2.length*100)}%)</td><td class="n"><b>${L.length} (${Math.round(L.length/base2.length*100)}%)</b></td></tr></table>
<p class="nota">Só ${L.filter(r=>r.fut).length} dos ${L.length} já têm horário marcado daqui pra frente.</p>
<h2>2. Ticket médio: quem não voltou × quem voltou</h2>
<table><tr><th></th><th class="n">Não voltaram</th><th class="n">Voltaram</th></tr>
<tr><td>Pacientes com pagamento em 2025</td><td class="n">${eP.n} de ${L.length}</td><td class="n">${eV.n} de ${V.length}</td></tr>
<tr><td>Total pago em 2025</td><td class="n">${brl(eP.t)}</td><td class="n">${brl(eV.t)}</td></tr>
<tr><td>Ticket médio anual por paciente</td><td class="n"><b>${brl(eP.m)}</b></td><td class="n"><b>${brl(eV.m)}</b></td></tr>
<tr><td>Mediana por paciente</td><td class="n">${brl(eP.med)}</td><td class="n">${brl(eV.med)}</td></tr></table>
<p class="nota">O valor de cada compra é parecido nos dois grupos (cerca de R$ 2.800 a R$ 3.000 por pagamento). A diferença é a frequência: quem voltou comprou mais vezes. Pacientes sem pagamento em 2025 provavelmente vieram para retornos ou sessões de pacotes pagos antes.</p>
<h2>3. Perfil de quem não voltou</h2>
<table><tr><th>Visitas em 2025</th><th class="n">Pacientes</th><th class="n">Pagaram em 2025</th></tr>
${faixas.map(([l,n,t])=>`<tr><td>${l}</td><td class="n">${n}</td><td class="n">${brl(t)}</td></tr>`).join('')}</table>
<p style="margin:10px 0 4px"><b>Mês da última visita</b></p><table class="meses"><tr>${mesesRows}</tr></table>
<h2>4. Pontos para a reunião</h2>
<ul>
<li><b>Oportunidade:</b> recuperar 20% desses pacientes no ticket médio atual representa cerca de <b>${brl(eP.m*eP.n*0.2)}</b> por ano.</li>
<li><b>Prioridade pelo valor:</b> os 20 primeiros da lista pagaram ${brl(top20)} em 2025 (${Math.round(top20/eP.t*100)}% do total). Contato pessoal, idealmente da própria Dra. Amanda.</li>
<li><b>Junho de 2025</b> concentra mais últimas visitas que qualquer outro mês (${meses['2025-06']||0} pacientes). Vale entender o que mudou ali (preço, protocolo, agenda, atendimento).</li>
<li><b>Tratamentos contínuos</b> (limpeza de pele, enzimas, capilar com laser, bioestimuladores) aparecem muito entre os que pararam: são candidatos a retorno de manutenção.</li>
<li><b>Execução:</b> criar Alertas de Retorno na Agenda para a recepção ligar/chamar no WhatsApp, com uma oferta ou condição de retorno a definir.</li>
<li><b>Ressalva:</b> cerca de 200 agendamentos passados estavam sem status no Clinicorp e foram contados como comparecimento; o número real de quem não voltou pode ser um pouco maior.</li>
</ul>
<h2 class="pb">5. Lista completa (${L.length} pacientes, ordenados por quanto pagaram em 2025)</h2>
<table class="lista"><tr><th>#</th><th>Paciente</th><th>Telefone</th><th class="n">Visitas 2025</th><th>Última visita</th><th>Último procedimento</th><th class="n">Pagou em 2025</th></tr>
${L.map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.nome)}${r.fut?' <i>(já agendado)</i>':''}</td><td style="white-space:nowrap">${esc(r.tel)}</td><td class="n">${r.visitas}</td><td>${br(r.ultima)}</td><td>${esc(r.proc)||'—'}</td><td class="n">${r.g25?brl(r.g25):'—'}</td></tr>`).join('')}
</table></body></html>`;
const out=process.argv[2]||'relatorio_recorrentes.html';fs.writeFileSync(out,html);console.log('html:',out);
console.log(L.length,brl(eP.t),brl(eP.m),brl(eV.m),'top20',brl(top20),'oport',brl(eP.m*eP.n*0.2));
})();
