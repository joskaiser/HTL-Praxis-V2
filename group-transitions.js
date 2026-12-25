// Gruppenwechsel und druckbares Laufblatt, Daten bleiben in classes[].groups[].transitions.
function transitionList(cid,gid){return cls(cid)?.groups?.find(g=>g.id===gid)?.transitions||[]}
function transitionStatus(t){const now=new Date().toLocaleDateString('en-CA');if(t.completed)return 'Abgeschlossen';if(t.end&&now>t.end)return 'Übergabe überfällig';if(t.end&&now>=t.end)return 'Übergabe fällig';if(t.end&&Math.round((new Date(t.end+'T12:00:00')-new Date(now+'T12:00:00'))/86400000)<=7&&now>=t.start)return 'Wechsel in Kürze';if(now<t.start)return 'Geplant';return 'Aktiv'}
function transitionGroupNotice(cid,gid){const list=transitionList(cid,gid).filter(t=>['Wechsel in Kürze','Übergabe fällig','Übergabe überfällig'].includes(transitionStatus(t)));return list.length?`<div class="notice"><b>Gruppenwechsel:</b> ${list.map(t=>`${escapeHtml(transitionStatus(t))} am ${fmtDate(t.end)} · Übergabe an ${escapeHtml(t.nextTeacher||'noch offen')}`).join('; ')} <button class="btn secondary" onclick="groupTransitionDialog('${cid}','${gid}')">Laufblatt / Übergabe</button></div>`:''}
function transitionDashboardNotice(){const entries=[];state.classes.filter(c=>c.yearId===state.activeYear).forEach(c=>(c.groups||[]).forEach(g=>transitionList(c.id,g.id).forEach(t=>{const status=transitionStatus(t);if(['Wechsel in Kürze','Übergabe fällig','Übergabe überfällig'].includes(status))entries.push(`${c.code} / ${g.name}: ${status} (${fmtDate(t.end)}) → ${t.nextTeacher||'Lehrer offen'}`)})));return entries.length?`<div class="notice"><b>Anstehende Gruppenwechsel</b><ul>${entries.map(x=>`<li>${escapeHtml(x)}</li>`).join('')}</ul></div>`:''}
// Only meaningful, saved lesson/student information determines the suggested period.
function transitionUnitHasData(cid,gid,u){
 const students=groupStudents(cid,gid);
 const meaningful=students.some(st=>{
  const r=getRecord(st.id,u.id,false);
  if(!r)return false;
  return !!(r.absent||r.present===false||r.absenceOverride||r.arrive||r.leave||r.arriveReason||r.leaveReason||r.topicOverride||r.comment||
   Object.values(r.ratings||{}).some(v=>typeof validRating==='function'&&validRating(v)!==null)||
   Object.values(r.ratingNotes||{}).some(Boolean)||Object.values(r.ratingPhotos||{}).some(Boolean)||
   bonusEntries819(r).some(b=>bonusSign819(b))||(r.workPhotos||[]).length||(r.workDocuments||[]).length||Object.values(r.ratingDocuments||{}).some(Boolean));
 });
 return meaningful||!!(u.notes&&u.notes.trim())||!!(u.topic&&u.topic.trim()&&!/^einheit$/i.test(u.topic.trim())&&!/^unterricht$/i.test(u.topic.trim()));
}
function transitionSuggestedDates(cid,gid){
 const dates=classUnits(cid,gid).filter(u=>transitionUnitHasData(cid,gid,u)).map(u=>u.date).sort();
 return dates.length?{start:dates[0],end:dates[dates.length-1]}:null;
}
function transitionSuggestedGrade(cid,gid,sid,start,end){
 if(!start||!end)return '';
 const c=cls(cid),s=student(sid);if(!c||!s)return '';
 const result=assessmentForUnits825(c,s,classUnits(cid,gid).filter(u=>u.date>=start&&u.date<=end));
 return result.grade.average==null?'':String(result.note);
}
function groupTransitionDialog(cid,gid,tid=''){
 const c=cls(cid),g=c?.groups.find(x=>x.id===gid);if(!g)return;
 const t=transitionList(cid,gid).find(x=>x.id===tid)||null;
 const today=new Date().toLocaleDateString('en-CA');
 const suggested=transitionSuggestedDates(cid,gid);
 const initialStart=t?.start||suggested?.start||today,initialEnd=t?.end||suggested?.end||today;
 const inp=(id,label,val='',type='text')=>`<div class="field"><label>${label}</label><input id="${id}" type="${type}" value="${escapeHtml(val)}"></div>`;
 openModal(`<h2>Gruppenwechsel – ${escapeHtml(c.code)} / ${escapeHtml(g.name)}</h2><p>Unterrichtsabschnitt und Übergabe an die nächste Lehrperson verwalten.</p><div class="form-grid">${inp('trStart','Unterricht von',initialStart,'date')}${inp('trEnd','Unterricht bis / Übergabe',initialEnd,'date')}${inp('trPrev','Übernommen von (Lehrer)',t?.previousTeacher||'')}${inp('trCurrent','Aktueller Lehrer',t?.currentTeacher||'')}${inp('trNext','Übergabe an (Lehrer)',t?.nextTeacher||'')}</div><div class="field"><label for="trSubgroups826">Untergruppeneinteilung für diesen Abschnitt</label><select id="trSubgroups826"><option value="">Aktive Einteilung beim Export</option>${subgroupPlans826(g).map(p=>`<option value="${escapeHtml(p.id)}" ${p.id===t?.subgroupPlan826?'selected':''}>${escapeHtml(p.name)}</option>`).join('')}</select></div><div class="field"><label>Übergabehinweise</label><textarea id="trNotes" rows="3">${escapeHtml(t?.notes||'')}</textarea></div><label class="inline-check"><input type="checkbox" id="trComplete" ${t?.completed?'checked':''}> Übergabe abgeschlossen</label><h3>Bewertungsnoten je Schüler (optional)</h3><p class="small">Automatik übernimmt die jeweils aktuellen Bewertungen im Zeitraum. Manuelle Noten bleiben separat gespeichert und werden nur auf ausdrücklichen Wunsch im Laufzettel verwendet.</p><div class="form-grid">${groupStudents(cid,gid).map(st=>`<div class="field"><label>${escapeHtml(st.name)}</label><select data-tr-grade="${st.id}"><option value="">Automatik · ${transitionSuggestedGrade(cid,gid,st.id,initialStart,initialEnd)||'–'}</option>${INTERMEDIATE_GRADES822.map(n=>`<option value="${n}" ${String(t?.gradeOverrides825?.[st.id]||'')===String(n)?'selected':''}>Manuell: ${n}</option>`).join('')}</select>${t?.grades?.[st.id]?`<span class="small">Bisher gespeichert: ${escapeHtml(t.grades[st.id])}</span>`:''}</div>`).join('')}</div><div class="modal-actions"><button class="btn" id="trSave">${t?'Änderungen speichern':'Abschnitt anlegen'}</button>${t?'<button class="btn secondary" id="trPrint">Laufzettel / PDF (Abschnitt)</button><button class="btn danger" id="trDelete">Abschnitt löschen</button>':''}<button class="btn secondary" id="trLaufSemester824">Laufzettel / PDF (Semester)</button></div><h3>Gespeicherte Abschnitte</h3><div class="table-wrap"><table><thead><tr><th>Zeitraum</th><th>Lehrerwechsel</th><th>Status</th><th>Aktion</th></tr></thead><tbody>${transitionList(cid,gid).map(x=>`<tr><td>${fmtDate(x.start)} – ${fmtDate(x.end)}</td><td>${escapeHtml(x.previousTeacher||'–')} → ${escapeHtml(x.currentTeacher||'–')} → ${escapeHtml(x.nextTeacher||'–')}</td><td>${escapeHtml(transitionStatus(x))}</td><td><button class="btn secondary" data-tr-edit="${x.id}">Bearbeiten</button> <button class="btn secondary" data-tr-print="${x.id}">Laufblatt</button></td></tr>`).join('')}</tbody></table></div>`);
 const refreshGradeSuggestions=()=>{const start=document.getElementById('trStart').value,end=document.getElementById('trEnd').value;modal.querySelectorAll('[data-tr-grade]').forEach(el=>{el.options[0].textContent='Automatik · '+(transitionSuggestedGrade(cid,gid,el.dataset.trGrade,start,end)||'–')})};
 modal.querySelectorAll('[data-tr-grade]').forEach(el=>el.addEventListener('change',()=>{el.dataset.manualGrade='1'}));
 document.getElementById('trStart').addEventListener('change',refreshGradeSuggestions);
 document.getElementById('trEnd').addEventListener('change',refreshGradeSuggestions);
 document.getElementById('trSave').onclick=()=>{const v=id=>document.getElementById(id).value.trim();const start=v('trStart'),end=v('trEnd');if(!start||!end||start>end)return alert('Bitte gültigen Zeitraum eingeben (Beginn nicht nach Ende).');const other=transitionList(cid,gid).find(x=>x.id!==tid&&start<=x.end&&end>=x.start);if(other)return alert('Dieser Zeitraum überschneidet sich mit einem anderen Unterrichtsabschnitt.');const obj=t||{id:uid('transition')};Object.assign(obj,{start,end,previousTeacher:v('trPrev'),currentTeacher:v('trCurrent'),nextTeacher:v('trNext'),notes:v('trNotes'),subgroupPlan826:v('trSubgroups826'),grades:{...(t?.grades||{}),...Object.fromEntries([...modal.querySelectorAll('[data-tr-grade]')].filter(el=>el.value).map(el=>[el.dataset.trGrade,el.value]))},gradeOverrides825:Object.fromEntries([...modal.querySelectorAll('[data-tr-grade]')].filter(el=>el.value).map(el=>[el.dataset.trGrade,el.value])),completed:document.getElementById('trComplete').checked});if(!t){g.transitions=g.transitions||[];g.transitions.push(obj)}saveState();closeModal();render();groupTransitionDialog(cid,gid,obj.id)};
 document.getElementById('trLaufSemester824').onclick=()=>openGroupLaufzettel824(cid,gid);
 if(t){document.getElementById('trPrint').onclick=()=>printGroupLaufblatt(cid,gid,t.id);document.getElementById('trDelete').onclick=()=>{if(confirm('Nur diesen Gruppenwechsel-Eintrag löschen? Unterrichtsdaten bleiben erhalten.')){g.transitions=g.transitions.filter(x=>x.id!==t.id);saveState();closeModal();render();groupTransitionDialog(cid,gid)}}}
 modal.querySelectorAll('[data-tr-edit]').forEach(b=>b.onclick=()=>groupTransitionDialog(cid,gid,b.dataset.trEdit));modal.querySelectorAll('[data-tr-print]').forEach(b=>b.onclick=()=>printGroupLaufblatt(cid,gid,b.dataset.trPrint));
}
function printGroupLaufblatt(cid,gid,tid){return openGroupLaufzettel824(cid,gid,tid)}
