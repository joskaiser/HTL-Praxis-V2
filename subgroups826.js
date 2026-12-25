'use strict';
// Underlying groupId, student IDs, unit IDs and all records remain unchanged.
// A parent group can retain several named roster partitions for individual training blocks.
function subgroupPlans826(g){return (Array.isArray(g?.subgroupPlans826)?g.subgroupPlans826:[]).filter(p=>p&&p.id&&!p.archived)}
function subgroupPlan826(g,id){const plans=subgroupPlans826(g);if(id!==undefined)return plans.find(p=>p.id===id)||null;return g?.activeSubgroupPlan826!==undefined?plans.find(p=>p.id===g.activeSubgroupPlan826)||null:plans[0]||null;}
function subgroups826(p){return (Array.isArray(p?.groups)?p.groups:[]).filter(g=>g&&g.id&&!g.archived)}
function subgroupPartitions826(p,students){
 if(!p)return [{id:'whole',name:'Gesamtgruppe',students:students.slice()}];
 const rows=subgroups826(p).map(g=>({id:g.id,name:g.name||'Untergruppe',students:[]})),map=new Map(rows.map(r=>[r.id,r]));
 const unassigned={id:'unassigned',name:'Nicht zugeordnet',students:[]};
 for(const s of students){(map.get(p.assignments?.[s.id])||unassigned).students.push(s)}
 if(unassigned.students.length)rows.push(unassigned);
 return rows;
}
function subgroupStudentLabel826(g,sid){
 const p=subgroupPlan826(g);if(!p)return '';
 return subgroups826(p).find(x=>x.id===p.assignments?.[sid])?.name||'Nicht zugeordnet';
}
function subgroupOverview826(g,students){
 const p=subgroupPlan826(g);if(!p)return '';
 return '<div class="subgroup826-overview"><span class="subgroup826-plan">'+escapeHtml(p.name)+':</span>'+subgroupPartitions826(p,students).map(x=>'<span class="subgroup826-badge'+(x.id==='unassigned'?' subgroup826-unassigned':'')+'">'+escapeHtml(x.name)+' · '+x.students.length+'</span>').join('')+'</div>';
}
function newSubgroupPlan826(name='Standard',copy=null){
 const p={id:uid('sgplan'),name,archived:false,groups:[],assignments:{}};
 if(copy){const ids=new Map();p.groups=subgroups826(copy).map(g=>{const id=uid('sg');ids.set(g.id,id);return {id,name:g.name,archived:false}});for(const [sid,gid] of Object.entries(copy.assignments||{}))p.assignments[sid]=ids.get(gid)||''}
 else p.groups=['Untergruppe A','Untergruppe B'].map(name=>({id:uid('sg'),name,archived:false}));
 return p;
}
function archiveSubgroup826(p,id){
 const g=p.groups.find(g=>g.id===id);if(!g)return;
 g.archived=true;for(const sid of Object.keys(p.assignments||{}))if(p.assignments[sid]===id)p.assignments[sid]='';
}
function validateSubgroupPlans826(plans){
 const normalize=s=>String(s||'').trim().toLocaleLowerCase('de-AT');
 const seen=new Set();
 for(const p of plans.filter(p=>!p.archived)){
  if(!normalize(p.name))throw Error('Bitte jede Einteilung benennen.');
  if(seen.has(normalize(p.name)))throw Error('Die Namen der Einteilungen müssen eindeutig sein.');seen.add(normalize(p.name));
  const names=new Set();
  for(const g of subgroups826(p)){
   if(!normalize(g.name))throw Error('Bitte jede Untergruppe benennen.');
   if(names.has(normalize(g.name)))throw Error('Untergruppennamen müssen innerhalb einer Einteilung eindeutig sein.');names.add(normalize(g.name));
  }
  p.name=p.name.trim();for(const g of subgroups826(p))g.name=g.name.trim();
 }
}
// A detached draft prevents changes until Save. Archive flags / explicit empty assignments
// intentionally survive the existing non-destructive OneDrive three-way merge.
function openSubgroups826(cid,gid,back=null){
 const c=cls(cid),g=c?.groups?.find(x=>x.id===gid);if(!g)return;
 const E=escapeHtml,$=id=>document.getElementById(id);
 const students=groupStudents(cid,gid).slice().sort((a,b)=>a.name.localeCompare(b.name,'de'));
 const original=JSON.stringify([g.subgroupPlans826||[],g.activeSubgroupPlan826??null]);
 const plans=JSON.parse(JSON.stringify(g.subgroupPlans826||[]));
 let selected=g.activeSubgroupPlan826===''?'':subgroupPlan826(g)?.id||subgroupPlans826(g)[0]?.id||'';
 if(!plans.some(p=>!p.archived)){const p=newSubgroupPlan826();plans.push(p);selected=p.id}
 const current=()=>plans.find(p=>p.id===selected&&!p.archived);
 const active=()=>plans.filter(p=>!p.archived);
 const option=(value,label,sel)=>`<option value="${E(value)}" ${sel===value?'selected':''}>${E(label)}</option>`;
 function draw(){
  const p=current(),parts=p?subgroupPartitions826(p,students):[],groups=p?subgroups826(p):[];
  openModal(`<h2>Untergruppen · ${E(c.code)} / ${E(g.name)}</h2><p class="small">Alle Schüler bleiben in derselben Unterrichtsgruppe. Einteilungen lassen sich für unterschiedliche Ausbildungsblöcke speichern und beim Laufzettel auswählen.</p>
  <div class="section-card subgroup826-settings"><div class="field"><label for="sg826Plan">Einteilung</label><select id="sg826Plan">${option('','Keine Einteilung aktiv',selected)}${active().map(x=>option(x.id,x.name||'Neue Einteilung',selected)).join('')}</select></div><div class="toolbar"><button class="btn secondary" id="sg826New">+ Einteilung</button><button class="btn secondary" id="sg826Copy" ${p?'':'disabled'}>Einteilung kopieren</button>${p?'<button class="btn danger" id="sg826Archive">Einteilung entfernen</button>':''}</div>
  ${p?`<div class="field"><label for="sg826Name">Name der Einteilung (z. B. Block 1)</label><input id="sg826Name" maxlength="80" value="${E(p.name)}"></div><h3>Untergruppen</h3><div id="sg826Groups">${groups.map((x,i)=>`<div class="subgroup826-edit"><input aria-label="Name Untergruppe ${i+1}" maxlength="80" data-sg826-name="${i}" value="${E(x.name)}"><span class="subgroup826-count" data-sg826-count="${i}">${parts.find(r=>r.id===x.id)?.students.length||0} Schüler</span><button class="btn secondary" data-sg826-remove="${i}" title="Untergruppe entfernen">Entfernen</button></div>`).join('')}</div><button class="btn secondary" id="sg826Add">+ Untergruppe</button>`:'<p>Gesamtgruppe ohne Unterteilung. Gespeicherte Einteilungen bleiben weiterhin auswählbar.</p>'}</div>
  ${p?`<section class="section-card"><div class="view-header"><h3>Schüler zuordnen</h3><span id="sg826Assigned" class="subgroup826-badge"></span></div><div class="subgroup826-roster">${students.map((s,i)=>`<label class="subgroup826-student"><span>${E(s.name)}</span><select data-sg826-student="${i}" aria-label="Untergruppe für ${E(s.name)}">${option('','Nicht zugeordnet',groups.some(x=>x.id===p.assignments?.[s.id])?p.assignments[s.id]:'')}${groups.map(x=>option(x.id,x.name,p.assignments?.[s.id])).join('')}</select></label>`).join('')||'<p class="small">Keine Schüler in dieser Gruppe.</p>'}</div><p class="small">Nicht zugeordnete Schüler werden bei „Alle Untergruppen“ auf einem eigenen Laufzettel ausgegeben.</p></section>`:''}
  <div class="modal-actions"><button class="btn secondary" id="sg826Cancel">Abbrechen</button><button class="btn" id="sg826Save">Einteilung speichern</button></div>`);
  const leave=()=>{closeModal();if(back)back()};
  $('sg826Cancel').onclick=leave;
  $('sg826Plan').onchange=e=>{selected=e.target.value;draw()};
  const newName=()=>{let i=1,n;do{n='Block '+i++}while(active().some(x=>x.name===n));return n};
  $('sg826New').onclick=()=>{const q=newSubgroupPlan826(newName());plans.push(q);selected=q.id;draw()};
  $('sg826Copy').onclick=()=>{if(!p)return;const q=newSubgroupPlan826(newName(),p);plans.push(q);selected=q.id;draw()};
  if(p){
   const counts=()=>{const rows=subgroupPartitions826(p,students);modal.querySelectorAll('[data-sg826-count]').forEach(el=>{el.textContent=(rows.find(r=>r.id===groups[Number(el.dataset.sg826Count)]?.id)?.students.length||0)+' Schüler'});const n=rows.find(r=>r.id==='unassigned')?.students.length||0;$('sg826Assigned').textContent=(students.length-n)+' / '+students.length+' zugeordnet'};
   $('sg826Name').oninput=e=>{p.name=e.target.value;const opt=Array.from($('sg826Plan').options).find(o=>o.value===p.id);if(opt)opt.textContent=p.name||'Neue Einteilung'};
   $('sg826Archive').onclick=()=>{if(!confirm('Diese Einteilung entfernen? Unterrichtsdaten, Bewertungen und die Hauptgruppe bleiben erhalten.'))return;p.archived=true;selected=active()[0]?.id||'';draw()};
   $('sg826Add').onclick=()=>{let i=1,name;do{name='Untergruppe '+i++}while(subgroups826(p).some(x=>x.name===name));p.groups.push({id:uid('sg'),name,archived:false});draw()};
   modal.querySelectorAll('[data-sg826-name]').forEach(el=>el.oninput=()=>{const x=groups[Number(el.dataset.sg826Name)];if(!x)return;x.name=el.value;modal.querySelectorAll('[data-sg826-student]').forEach(select=>{const opt=Array.from(select.options).find(o=>o.value===x.id);if(opt)opt.textContent=x.name||'Untergruppe'})});
   modal.querySelectorAll('[data-sg826-remove]').forEach(b=>b.onclick=()=>{const x=groups[Number(b.dataset.sg826Remove)];if(!x)return;if(!confirm('Untergruppe entfernen? Zugeordnete Schüler werden „Nicht zugeordnet“.'))return;archiveSubgroup826(p,x.id);draw()});
   modal.querySelectorAll('[data-sg826-student]').forEach(el=>el.onchange=()=>{const s=students[Number(el.dataset.sg826Student)];if(s){p.assignments??={};p.assignments[s.id]=el.value;counts()}});
   counts();
  }
  $('sg826Save').onclick=()=>{
   try{validateSubgroupPlans826(plans)}catch(e){return alert(e.message)}
   const live=cls(cid)?.groups?.find(x=>x.id===gid);if(!live||JSON.stringify([live.subgroupPlans826||[],live.activeSubgroupPlan826??null])!==original)return alert('Die Einteilung wurde zwischenzeitlich geändert. Bitte erneut öffnen.');
   live.subgroupPlans826=plans;live.activeSubgroupPlan826=selected;saveState();closeModal();render();if(back)back();
  };
 }
 draw();
}
// Slice a shared Laufzettel model, rather than recalculating grades or cancellation
// per partition: all groups keep the same dates, lesson contents and grade pipeline.
function laufModels826(cid,gid,opts){
 const model=collectLaufzettel824(cid,gid,opts),g=cls(cid)?.groups?.find(x=>x.id===gid);
 if(!opts.subgroupPlanId)return [model];
 const plan=subgroupPlan826(g,opts.subgroupPlanId);if(!plan)throw Error('Die gewählte Einteilung ist nicht mehr verfügbar. Bitte erneut auswählen.');
 const all=subgroupPartitions826(plan,model.students).filter(x=>x.students.length);
 const parts=opts.subgroupId&&opts.subgroupId!=='all'?all.filter(x=>x.id===opts.subgroupId):all;
 if(!parts.length)throw Error('Keine Schüler in der gewählten Untergruppe.');
 return parts.map(part=>{
  const ids=new Set(part.students.map(s=>s.id)),pick=obj=>Object.fromEntries(Object.entries(obj||{}).filter(([id])=>ids.has(id)));
  return {...model,parentGroupName:model.groupName,groupName:model.groupName+' / '+part.name,subgroupName:part.name,partitionName:plan.name,students:part.students,totals:pick(model.totals),cols:model.cols.map(col=>col.kind==='ma'?{...col,grades:pick(col.grades)}:{...col,cells:pick(col.cells)})}
 });
}
function subgroupExportMarkup826(g,tid=''){
 const plans=subgroupPlans826(g),t=tid?g.transitions?.find(t=>t.id===tid):null,preferred=subgroupPlan826(g,t?.subgroupPlan826)||subgroupPlan826(g);
 if(!plans.length)return '<p class="small">Für getrennte Laufzettel können unter Gruppeneinstellungen → Untergruppen Einteilungen angelegt werden.</p>';
 return `<section class="section-card subgroup826-export"><h3>Schüleraufteilung</h3><div class="form-grid"><div class="field"><label for="laufPlan826">Einteilung</label><select id="laufPlan826"><option value="">Gesamtgruppe (ohne Unterteilung)</option>${plans.map(p=>`<option value="${escapeHtml(p.id)}" ${p.id===preferred?.id?'selected':''}>${escapeHtml(p.name)}</option>`).join('')}</select></div><div class="field"><label for="laufPart826">Ausgabe</label><select id="laufPart826"></select></div></div><p id="laufPartInfo826" class="small"></p></section>`;
}
