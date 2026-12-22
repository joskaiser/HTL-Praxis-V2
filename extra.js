'use strict';
// Erweiterungen: Skriptothek, Unterrichtszuordnungen, Auswertung, OneDrive-Ordner.
const extraState=()=>{state.library=state.library||[];state.unitLinks=state.unitLinks||{};return state};
const safeFolder=s=>String(s||'Unbenannt').replace(/[\\/:*?"<>|#%]/g,'_').trim().slice(0,95);
const esc=escapeHtml;
const htmlBtn=(label,id)=>`<button class="btn secondary" id="${id}">${label}</button>`;
async function ensurePath(token,parts){let folder=await appRoot(token);for(const p of parts)folder=await ensureChildFolder(token,folder.id,safeFolder(p));return folder}
async function ensureFolderTree(interactive=false){if(!navigator.onLine)return false;const token=await getGraphToken(interactive);const year=currentYear()?.label||'Schuljahr';await ensurePath(token,['Schuljahre',year]);await ensurePath(token,['Skriptothek']);await ensurePath(token,['Auswertungen']);for(const c of state.classes.filter(x=>x.yearId===state.activeYear)){const base=['Schuljahre',year,c.code];await ensurePath(token,[...base,'Skripten']);await ensurePath(token,[...base,'Auswertungen']);await ensurePath(token,[...base,'Unterrichtseinheiten']);for(const u of classUnits(c.id))await ensurePath(token,[...base,'Unterrichtseinheiten',`${u.date}_${u.id.slice(-6)}`]);for(const g of c.groups){await ensurePath(token,[...base,'Gruppen',g.name]);for(const s of groupStudents(c.id,g.id)){const root=[...base,'Gruppen',g.name,`${s.name}_${s.id.slice(-6)}`];await ensurePath(token,root);await ensurePath(token,[...root,'Arbeiten']);await ensurePath(token,[...root,'Auswertungen']);await ensurePath(token,[...root,'Unterlagen'])}}}return true}
let folderTimer=0,folderBusy=false,lastFolderSignature="";
function folderSignature(){return JSON.stringify([state.activeYear,state.classes.map(c=>[c.id,c.code,c.groups.map(g=>[g.id,g.name])]),state.students.map(s=>[s.id,s.name,s.classId,s.groupId]),state.units.map(u=>[u.id,u.date,u.classId])])}
function queueFolderSync(){clearTimeout(folderTimer);folderTimer=setTimeout(async()=>{if(folderBusy||syncBusy||!navigator.onLine)return;const signature=folderSignature();if(signature===lastFolderSignature)return;folderBusy=true;try{await ensureFolderTree(false);lastFolderSignature=signature}catch(e){console.info('OneDrive Ordner später anlegen:',e.message)}finally{folderBusy=false}},3000)}
const baseSave=saveState;saveState=function(){baseSave();queueFolderSync()};
const basePush=syncPush;syncPush=async function(o){const ok=await basePush(o);if(ok)try{await ensureFolderTree(false);lastFolderSignature=folderSignature()}catch(e){alert('Daten gespeichert, aber Ordneranlage noch nicht vollständig: '+e.message)}return ok};
const basePull=syncPull;syncPull=async function(o){const ok=await basePull(o);if(ok)extraState();return ok};
const baseRender=render;render=function(){if(route.type==='report'){if(document.getElementById('reportBody'))return;renderReport(route.classId,route.groupId,route.studentId);return}baseRender();if(route.type==='dashboard'){const head=view.querySelector('.view-header .toolbar')||view.querySelector('.view-header');if(head){const box=document.createElement('div');box.className='toolbar';box.innerHTML=htmlBtn('Skriptothek','extraLibrary')+htmlBtn('Auswertung / PDF','extraReport')+htmlBtn('OneDrive-Ordner anlegen','extraFolders');head.append(box);box.querySelector('#extraLibrary').onclick=renderLibrary;box.querySelector('#extraReport').onclick=()=>renderReport();box.querySelector('#extraFolders').onclick=async()=>{try{await ensureFolderTree(true);alert('Ordnerstruktur in OneDrive erstellt.')}catch(e){alert('Ordneranlage fehlgeschlagen: '+e.message)}}}}if(route.type==='class'){const c=cls(route.classId);const u=state.units.find(x=>x.id===route.unitId)||currentUnit(c.id);const head=view.querySelector('.view-header .toolbar');if(head&&u){const b=document.createElement('button');b.className='btn secondary';b.textContent='Skripten / Seiten';b.onclick=()=>unitScripts(c.id,u.id);head.append(b)}if(head){const b=document.createElement('button');b.className='btn secondary';b.textContent='Auswertung';b.onclick=()=>renderReport(c.id);head.append(b)}}if(route.type==='group'||route.type==='unitOverview'){const head=view.querySelector('.view-header .toolbar');if(head&&!Array.from(head.querySelectorAll('button')).some(x=>/Gruppenauswertung/i.test(x.textContent))){const b=document.createElement('button');b.className='btn secondary';b.textContent='Gruppenauswertung';b.id='groupReportButton';b.onclick=()=>renderReport(route.classId,route.groupId);head.append(b)}}if(route.type==='student'){const head=view.querySelector('.view-header .toolbar');if(head){const b=document.createElement('button');b.className='btn secondary';b.textContent='Schülerbericht / PDF';b.onclick=()=>renderReport(student(route.studentId).classId,student(route.studentId).groupId,route.studentId);head.append(b)}}};
async function uploadFileToLibrary(file){
 if(!file||!(/\.pdf$/i.test(file.name)||/^image\//.test(file.type)))throw new Error('Nur PDF oder Bilder erlaubt');
 const token=await getGraphToken(true),folder=await ensurePath(token,['Skriptothek']);
 const name=`${uid('doc')}_${safeFolder(file.name)}`;
 const meta=await mediaPutDriveFile(token,folder.id,name,file);
 extraState().library.push({id:uid('lib'),name:file.name,driveId:meta.id,mime:file.type||'',size:file.size,notes:'',createdAt:new Date().toISOString(),folderPath:'Skriptothek'});
 saveState();return meta;
}
async function openLibraryFile(item){try{const token=await getGraphToken(true);const r=await graph(token,`/me/drive/items/${item.driveId}`);if(r.webUrl)window.open(r.webUrl,'_blank','noopener');else alert('Kein Link zur Datei verfügbar')}catch(e){alert('Datei öffnen fehlgeschlagen: '+e.message)}}
function renderLibrary(){extraState();view.innerHTML=`<div class="view-header"><div><h2>Skriptothek</h2><div class="sub">Originaldateien einmalig im OneDrive-App-Ordner; Seitenbereiche je Einheit verlinken.</div></div><div class="toolbar">${htmlBtn('Zur Übersicht','libBack')}<button class="btn" id="libUpload">+ PDF / Bild</button></div></div><div class="section-card">${state.library.length?state.library.map(i=>`<div class="schedule-block"><div><b>${esc(i.name)}</b><div class="small">${Math.round(i.size/1024)} KB · ${esc(i.mime)}</div></div><div class="toolbar"><button class="btn secondary" data-open="${i.id}">Öffnen</button><button class="btn secondary" data-note="${i.id}">Notiz</button></div></div>`).join(''):'Noch keine Unterlagen vorhanden.'}</div><input type="file" id="libraryPicker" accept=".pdf,image/*" hidden>`;document.getElementById('libBack').onclick=()=>{route={type:'dashboard'};render()};document.getElementById('libUpload').onclick=()=>document.getElementById('libraryPicker').click();document.getElementById('libraryPicker').onchange=async e=>{try{await uploadFileToLibrary(e.target.files[0]);renderLibrary()}catch(x){alert(x.message)}};view.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openLibraryFile(state.library.find(x=>x.id===b.dataset.open)));view.querySelectorAll('[data-note]').forEach(b=>b.onclick=()=>{const i=state.library.find(x=>x.id===b.dataset.note);const v=prompt('Notiz zum Skript',i.notes||'');if(v!==null){i.notes=v;saveState();renderLibrary()}})}
function unitScripts(cid,unitId){extraState();const u=state.units.find(x=>x.id===unitId),links=state.unitLinks[unitId]||[];openModal(`<h2>Skripten · ${esc(fmtDate(u.date))}</h2><p>${esc(u.topic)}</p><div class="section-card">${links.map((l,n)=>{const d=state.library.find(x=>x.id===l.docId);return `<div class="schedule-block"><div><b>${esc(d?.name||'Datei fehlt')}</b><div>Seiten: ${esc(l.pages||'gesamtes Dokument')}</div><div>${esc(l.notes||'')}</div></div><div class="toolbar"><button class="btn secondary" data-doc="${n}">Öffnen</button><button class="btn danger" data-remove="${n}">Entfernen</button></div></div>`}).join('')||'Noch keine Zuordnung'}</div><div class="field"><label>Skript auswählen</label><select id="scriptDoc">${state.library.map(d=>`<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></div><div class="field"><label>Seiten (z. B. 7 oder 3,7-9,24)</label><input id="scriptPages" placeholder="7-9"></div><div class="field"><label>Notizen zur Seitenzuordnung</label><textarea id="scriptNotes"></textarea></div><div class="modal-actions"><button class="btn secondary" id="scriptLibrary">Skriptothek öffnen</button><button class="btn" id="scriptAdd">Zuordnen</button></div>`);document.getElementById('scriptAdd').onclick=()=>{const docId=document.getElementById('scriptDoc').value,pages=document.getElementById('scriptPages').value.trim(),notes=document.getElementById('scriptNotes').value;if(!docId)return alert('Bitte zuerst ein Skript hochladen.');if(pages&&!/^\d+(\s*(-\s*\d+)?\s*,\s*\d+(\s*-\s*\d+)?)*$/.test(pages))return alert('Seiten als 7 oder 3,7-9,24 eingeben.');state.unitLinks[unitId]=[...links,{docId,pages,notes}];saveState();unitScripts(cid,unitId)};document.getElementById('scriptLibrary').onclick=()=>{closeModal();renderLibrary()};modal.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{links.splice(Number(b.dataset.remove),1);state.unitLinks[unitId]=links;saveState();unitScripts(cid,unitId)});modal.querySelectorAll('[data-doc]').forEach(b=>b.onclick=()=>{const l=links[Number(b.dataset.doc)],d=state.library.find(x=>x.id===l.docId);if(d)openLibraryFile(d)})}
function reportData(cid,gid,sid){const classes=state.classes.filter(c=>c.yearId===state.activeYear&&(!cid||c.id===cid));const students=state.students.filter(s=>classes.some(c=>c.id===s.classId)&&(!gid||s.groupId===gid)&&(!sid||s.id===sid));return{classes,students}}
function classWeights(cid){state.reportWeights ||= {};if(!state.reportWeights[cid])state.reportWeights[cid]=Object.fromEntries(RUBRICS.map((r,i)=>[r,[5,40,25,20,10,0][i]]));const w=state.reportWeights[cid];const vals=RUBRICS.map(k=>Number(w[k])||0);if(vals.every(v=>v<=2)&&vals.reduce((a,b)=>a+b,0)<=RUBRICS.length*2){const total=vals.reduce((a,b)=>a+b,0)||1;RUBRICS.forEach(k=>w[k]=Math.round((Number(w[k])||0)/total*10000)/100)}return w}
function gradeThresholds(cid){state.gradeThresholds ||= {};return state.gradeThresholds[cid] ||= [8.75,7,5,3.75]}
// Keep the existing whole-grade thresholds; subdivide each grade range into thirds.
const INTERMEDIATE_GRADES822=['1','1-','2+','2','2-','3+','3','3-','4+','4','4-','5+','5'];
function gradeFor(cid,avg){
 if(avg==null||!Number.isFinite(avg))return '–';
 const t=gradeThresholds(cid),n=avg>=t[0]?1:avg>=t[1]?2:avg>=t[2]?3:avg>=t[3]?4:5;
 const low=n===5?0:Number(t[n-1]),high=n===1?10:Number(t[n-2]);
 if(!(high>low))return n;
 const position=(avg-low)/(high-low),eps=1e-10;
 if(n>1&&position>=2/3-eps)return String(n)+'+';
 if(n<5&&position<1/3-eps)return String(n)+'-';
 return n;
}
// Valid scores are 1-10. Zero, blank and missing values mean not assessed.
// A category with zero weight does not affect the weighted average.
function validRating(value){
 if(value===null||value===undefined||typeof value==='boolean')return null;
 if(typeof value==='string'&&!value.trim())return null;
 const number=Number(value);
 return Number.isFinite(number)&&number>=1&&number<=10?number:null;
}
// V8.0.21: one common calculation for detail, report, PDF and transfer sheet.
// First calculate the weighted numerical base. All effective +/- entries then
// contribute once; a bonus-only unit does not invent a numeric grade or weight.
function clampAssessment821(value,base){return Math.max(Math.min(1,base),Math.min(10,value))}
function scoreResult821(baseAverage,weightSum,points,bonus,count){
 const assessed=baseAverage!=null&&weightSum>0;
 const average=assessed?clampAssessment821(baseAverage+bonus,baseAverage):null;
 return {points,bonus,baseAverage:assessed?baseAverage:null,baseWeightedPoints:assessed?baseAverage*weightSum:0,weightedPoints:assessed?average*weightSum:0,weightSum:assessed?weightSum:0,average,count};
}
function scoreDetail(r,weights,unitId){
 if(!r||r.absent)return null;
 let sum=0,den=0,raw=0,count=0;
 for(const k of Object.keys(r.ratings||{})){
  const v=validRating(r.ratings?.[k]);if(v===null)continue;
  const w=Math.max(0,Number(weights?.[RUBRICS.includes(k)?k:(r.tagWeights?.[k]||'Lehrer')])||0);
  raw+=v;count++;if(w>0){sum+=v*w;den+=w;}
 }
 const bonus=bonusTotal(r)*bonusFactor(unitId??r._unitId);
 return count||bonusEntries819(r).some(b=>bonusSign819(b))?scoreResult821(den?sum/den:null,den,count?raw:null,bonus,count):null;
}
function gradeAggregate821(details){
 let baseWeightedPoints=0,weightSum=0,bonus=0,points=0,assessed=0;
 for(const d of details){if(!d)continue;points+=d.points||0;bonus+=d.bonus||0;if(d.weightSum>0&&d.baseAverage!=null){baseWeightedPoints+=d.baseWeightedPoints;weightSum+=d.weightSum;assessed++}}
 const baseAverage=weightSum?baseWeightedPoints/weightSum:null;
 return {points,bonus,baseAverage,weightSum,assessed,average:baseAverage==null?null:clampAssessment821(baseAverage+bonus,baseAverage)};
}
// Attendance is based on the selected units. Other groups without a student record
// are not attendance obligations; historical records from another group remain visible.
function reportAttendance822(c,s,u,r){
 if(!r)return {hours:null,full:false};
 return {hours:Math.max(0,Number(calcMissedUE(c,r,s.id,u.id))||0),full:!!r.absent};
}
function reportAttendanceDays822(c,s,rows){
 const days=new Map();
 for(const row of rows){const {u,r}=row;if(!u?.date||(!r&&u.groupId!==s.groupId))continue;
  if(!days.has(u.date))days.set(u.date,[]);days.get(u.date).push(reportAttendance822(c,s,u,r));
 }
 return [...days.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([date,entries])=>{
  const known=entries.filter(a=>a.hours!==null),hours=known.length?known.reduce((n,a)=>n+a.hours,0):null;
  return {date,hours,full:known.length===entries.length&&entries.every(a=>a.full),incomplete:known.length>0&&known.length<entries.length,units:entries.length};
 });
}
function attendanceHours822(n){return n==null?'–':Number(n).toLocaleString('de-AT',{maximumFractionDigits:2});}
function attendanceStatus822(a){return a.full?'Ganztägig abwesend':a.hours==null?'Kein Eintrag':a.incomplete?'Teilweise erfasst':a.hours>0?'Teilweise abwesend':'Keine Fehlstunden';}
function attendanceCell822(a){return `<td${a.full?' class="report-absent822"':''}><span class="report-attendance-hours822">${esc(attendanceHours822(a.hours))}</span>${a.full?'<small>ganztägig</small>':a.incomplete?'<small>teilweise erfasst</small>':''}</td>`;}
function reportDailyAttendance822(items){
 const dates=[...new Set(items.flatMap(x=>x.days.map(d=>d.date)))].sort();if(!dates.length)return '';
 const maps=items.map(x=>new Map(x.days.map(d=>[d.date,d]))),chunks=[];
 for(let i=0;i<dates.length;i+=8){const part=dates.slice(i,i+8);
  chunks.push(`<div class="table-wrap report-attendance-wrap822"><table class="report-table report-attendance822"><thead><tr><th>Schüler</th>${part.map(date=>`<th>${esc(fmtDate(date))}</th>`).join('')}<th>Summe (alle Tage)</th></tr></thead><tbody>${items.map((x,j)=>`<tr><td>${esc(x.s.name)}</td>${part.map(date=>attendanceCell822(maps[j].get(date)||{hours:null,full:false})).join('')}<td><b>${esc(attendanceHours822(x.days.reduce((n,d)=>n+(d.hours||0),0)))}</b></td></tr>`).join('')}</tbody></table></div>`);
 }
 return `<h4>Fehlstunden je Tag (UE)</h4><p class="small report-attendance-legend822"><span class="report-absent822">Ganztägig abwesend</span> · 0 = keine erfassten Fehlstunden · – = kein Eintrag / keine zugehörige Einheit</p>${chunks.join('')}`;
}
function reportAttendancePdfLines822(days){return days.map(a=>({text:fmtDate(a.date)+' | Fehl-UE: '+attendanceHours822(a.hours)+' | '+attendanceStatus822(a),hatched:a.full}));}
// Berichtsfotos bleiben in den bestehenden Datensätzen (kein neues Synchronisationsformat).
function reportPhotoSources(s,rows,includeProfile=true){
 const out=[];const add=(src,label)=>{if(typeof src==='string'&&/^(data:image\/|https?:\/\/|blob:)/i.test(src)&&!out.some(p=>p.src===src))out.push({src,label})};
 if(includeProfile)add(s.photo,'Schülerfoto: '+s.name);
 for(const {u,r} of rows){if(!r)continue;const date=fmtDate(u.date);
  for(const [rubric,photos] of Object.entries(r.ratingPhotos||{}))if(Array.isArray(photos))photos.forEach((src,i)=>add(src,`Bewertung ${rubric} · ${date} · Foto ${i+1}`));
  if(Array.isArray(r.workPhotos))r.workPhotos.forEach((src,i)=>add(src,`Werkstück · ${date} · Foto ${i+1}`));
 }
 return out;
}
function reportPhotoCell(s,rows){const photos=reportPhotoSources(s,rows,false);return photos.length
 ?`<div class="report-photo-strip">${photos.map(p=>`<img class="report-photo-thumb" src="${esc(p.src)}" alt="${esc(p.label)}" title="${esc(p.label)}" tabindex="0" role="button" loading="eager">`).join('')}</div>`
 :'<span class="muted small">–</span>';
}
function reportStudentName(s){return `<div class="report-student-name">${s.photo?`<img class="report-photo-thumb report-profile-thumb" src="${esc(s.photo)}" alt="Schülerfoto: ${esc(s.name)}" title="Schülerfoto: ${esc(s.name)}" tabindex="0" role="button" loading="eager">`:''}<span>${esc(s.name)}</span></div>`;}
function reportBindPhotoClicks(root){root.querySelectorAll('.report-photo-thumb').forEach(img=>{
 const open=()=>openImageModal(img.src);
 img.addEventListener('click',open);
 img.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});
});}
function renderReport(cid='',gid='',sid=''){
 const origin=route.type==='report'?route.origin:{...route};
 route={type:'report',classId:cid,groupId:gid,studentId:sid,origin};
 const classes=state.classes.filter(c=>c.yearId===state.activeYear);
 let excluded=new Set();
 let reportUnitScope="group"; // group selection defaults to its own units
 view.innerHTML=`<div class="view-header"><div><h2>Gesamtauswertung / PDF</h2><div class="sub">Gruppen- und Schülerstatistik · alle ausgewählten Unterrichtseinheiten</div></div><div class="toolbar">${htmlBtn('Zurück','reportBack')}<button class="btn" id="reportPrint">Drucken / PDF</button><button class="btn secondary" id="reportFullPdf">Einzel-PDFs (vollständiger Druck)</button><button class="btn secondary" id="reportPdfArchive">PDF-Ablage (kompakt, ZIP)</button></div></div>
 <div class="section-card report-settings"><div class="form-grid"><div class="field"><label>Klasse</label><select id="reportClass"><option value="">Alle Klassen</option>${classes.map(c=>`<option value="${c.id}" ${c.id===cid?'selected':''}>${esc(c.code)}</option>`).join('')}</select></div><div class="field"><label>Gruppe</label><select id="reportGroup"></select></div><div class="field"><label>Schüler</label><select id="reportStudent"></select></div>
 <div class="field"><label>Papier</label><select id="reportPaper"><option>A4</option><option>A3</option></select></div><div class="field"><label>Ausrichtung</label><select id="reportOrientation"><option value="portrait">Hochformat</option><option value="landscape">Querformat</option></select></div><div class="field"><label>Seitenanpassung</label><select id="reportFit"><option value="width">An Seitenbreite</option><option value="height">An Seitenhöhe</option></select></div></div>
 <label class="inline-check"><input id="reportThumbs" type="checkbox"> Unterrichtsunterlagen als Miniaturansichten anhängen</label> <label class="inline-check"><input id="reportNotes" type="checkbox"> Notizen anzeigen</label> <label class="inline-check"><input id="reportShowWeights" type="checkbox"> Gewichtungen im Bericht anzeigen</label></div>
 <div class="section-card report-settings"><h3>Bewertungsdaten prüfen</h3><p class="small">0 Punkte bedeuten immer „nicht bewertet“ und werden automatisch aus der Berechnung ausgeschlossen.</p><button class="btn secondary" id="reportCleanLegacyZero">Alte 0-Werte prüfen / bereinigen</button></div><div class="section-card report-settings" id="reportWeightPanel"></div>
 <div class="section-card report-settings report-unit-settings"><h3>Unterrichtseinheiten</h3><p class="sub" id="reportUnitHint"></p><label class="inline-check"><input type="checkbox" id="reportOtherUnits"> Weitere Unterrichtseinheiten anzeigen und bei Bedarf hinzufügen</label><div class="report-unit-actions"><button class="btn secondary" id="reportDefaultUnits">Gruppeneinheiten auswählen</button><button class="btn secondary" id="reportAllUnits">Alle sichtbaren auswählen</button><button class="btn secondary" id="reportNoUnits">Auswahl löschen</button></div><div id="reportUnits" class="report-unit-list"></div></div><div id="reportBody"></div>`;
 const sc=document.getElementById('reportClass'),sg=document.getElementById('reportGroup'),ss=document.getElementById('reportStudent'),ul=document.getElementById('reportUnits');
 document.getElementById('reportBack').onclick=()=>{route=origin;render()};
 const allUnits=()=>classes.filter(c=>!sc.value||c.id===sc.value).flatMap(c=>classUnits(c.id).map(u=>({...u,classCode:c.code,groupName:c.groups.find(g=>g.id===u.groupId)?.name||'Ohne Gruppe'}))).sort((a,b)=>a.date.localeCompare(b.date));
 const defaultUnits=()=>allUnits().filter(u=>!sg.value||u.groupId===sg.value);
 const units=()=>allUnits().filter(u=>!sg.value||document.getElementById('reportOtherUnits').checked||u.groupId===sg.value);
 function resetUnitSelection(){excluded=new Set(allUnits().filter(u=>sg.value&&u.groupId!==sg.value).map(u=>u.id));}
 function selectedUnits(student){return classUnits(student.classId).filter(u=>!excluded.has(u.id)&&(!sc.value||u.classId===sc.value))}
 function unitUI(){
  const groupSelected=!!sg.value,other=document.getElementById('reportOtherUnits');
  other.closest('label').hidden=!groupSelected;
  document.getElementById('reportDefaultUnits').hidden=!groupSelected;
  const selected=allUnits().filter(u=>!excluded.has(u.id)).length;
  document.getElementById('reportUnitHint').textContent=groupSelected?'Vorausgewählt sind nur die Einheiten dieser Gruppe. Andere Einheiten können bei Bedarf ergänzt werden. '+selected+' ausgewählt.':selected+' Unterrichtseinheiten ausgewählt.';
  ul.innerHTML=units().map(u=>`<label class="report-unit"><input type="checkbox" data-report-unit="${u.id}" ${excluded.has(u.id)?'':'checked'}><span class="report-unit-text"><strong>${esc(fmtDate(u.date))}</strong><span>${esc(u.topic||'Ohne Thema')}</span><small>${esc(u.classCode)} · ${esc(u.groupName)}${groupSelected&&u.groupId!==sg.value?' · andere Gruppe':''}</small></span></label>`).join('')||'<p class="sub">Keine Unterrichtseinheiten vorhanden.</p>';
  ul.querySelectorAll('[data-report-unit]').forEach(el=>el.onchange=()=>{el.checked?excluded.delete(el.dataset.reportUnit):excluded.add(el.dataset.reportUnit);unitUI();draw()});
 }
 function weightsUI(){const c=cls(sc.value),panel=document.getElementById('reportWeightPanel');if(!c){panel.innerHTML='<h3>Kategoriegewichtung</h3><p>Eine Klasse auswählen, um deren Gewichtungen zu bearbeiten.</p>';return}const weights=classWeights(c.id);panel.innerHTML=`<h3>Gewichtung · ${esc(c.code)}</h3><p id="weightTotal" class="sub"></p><p class="sub">Gewichtung in Prozent. Summe aller Kategorien muss 100 % ergeben. Fehlende Bewertungen zählen nicht als 0 Punkte.</p><div class="report-weight-grid">${RUBRICS.map(k=>`<label>${esc(k)} <input type="number" min="0" max="100" step="1" data-weight="${esc(k)}" value="${Number(weights[k])||0}"> %</label>`).join('')}</div><h3>Notenschlüssel (1–10 Punkte)</h3><p class="sub">Mindestpunkte für Note 1 bis 4; darunter Note 5. Zwischenstufen automatisch: oberes Drittel +, unteres Drittel −. Keine 1+ und keine 5−. Die Ganznotengrenzen bleiben unverändert.</p><div class="report-weight-grid">${gradeThresholds(c.id).map((v,i)=>`<label>Note ${i+1} ab <input type="number" min="0" max="10" step="0.05" data-grade="${i}" value="${v}"></label>`).join('')}</div><p id="gradeError" class="sub"></p>`;panel.querySelectorAll('[data-grade]').forEach(el=>el.onchange=()=>{const old=gradeThresholds(c.id).slice(),i=Number(el.dataset.grade),v=Number(el.value);old[i]=v;if(old.some((x,j)=>!Number.isFinite(x)||x<0||x>10||(j>0&&x>=old[j-1]))){document.getElementById('gradeError').textContent='Ungültige Grenzen: Werte müssen streng absteigend zwischen 0 und 10 liegen.';el.value=gradeThresholds(c.id)[i];return}state.gradeThresholds[c.id]=old;document.getElementById('gradeError').textContent='Gespeichert – Zwischennoten angepasst';saveState();draw()});document.getElementById('weightTotal').textContent='Summe: '+RUBRICS.reduce((a,k)=>a+(Number(weights[k])||0),0).toLocaleString('de-AT')+' %';panel.querySelectorAll('[data-weight]').forEach(el=>el.onchange=()=>{weights[el.dataset.weight]=Math.min(100,Math.max(0,Number(el.value)||0));const total=RUBRICS.reduce((a,k)=>a+(Number(weights[k])||0),0);document.getElementById('weightTotal').textContent='Summe: '+total.toLocaleString('de-AT')+' %'+(Math.abs(total-100)>.01?' – bitte auf 100 % korrigieren':'');saveState();draw()})}
 function fill(){const c=cls(sc.value);sg.innerHTML='<option value="">Alle Gruppen</option>'+(c?.groups||[]).map(g=>`<option value="${g.id}">${esc(g.name)}</option>`).join('');if(gid&&c?.groups.some(g=>g.id===gid)){sg.value=gid;gid=''}weightsUI();fillStudents();resetUnitSelection();unitUI();draw()}
 function fillStudents(){const arr=state.students.filter(s=>(!sc.value||s.classId===sc.value)&&(!sg.value||s.groupId===sg.value));ss.innerHTML='<option value="">Alle Schüler</option>'+arr.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');if(sid&&arr.some(s=>s.id===sid)){ss.value=sid;sid=''}}
 const fmt=n=>n==null||!Number.isFinite(n)?'–':n.toFixed(2).replace('.',',');
 function draw(){Object.assign(route,{classId:sc.value,groupId:sg.value,studentId:ss.value});const {students}=reportData(sc.value,sg.value,ss.value),showWeights=document.getElementById('reportShowWeights').checked,notes=document.getElementById('reportNotes').checked;
 const details=students.map(s=>{const c=cls(s.classId),weights=classWeights(c.id),rows=selectedUnits(s).map(u=>({u,r:getRecord(s.id,u.id,false),d:scoreDetail(getRecord(s.id,u.id,false),weights,u.id)}));const grade=gradeAggregate821(rows.map(x=>x.d)),days=reportAttendanceDays822(c,s,rows),missed=days.reduce((a,x)=>a+(x.hours||0),0);return{s,c,rows,days,sumPoints:grade.points,avg:grade.average,grade,missed,assessed:grade.assessed}});
 const groups=new Map();for(const x of details){const key=x.c.id+'|'+x.s.groupId;if(!groups.has(key))groups.set(key,{c:x.c,g:x.c.groups.find(g=>g.id===x.s.groupId),items:[]});groups.get(key).items.push(x)}
 const groupHTML=[...groups.values()].map(({c,g,items})=>{const w=classWeights(c.id),cats=RUBRICS.map(k=>{const vals=items.flatMap(x=>x.rows.map(z=>z.r?.absent?null:z.r?.ratings?.[k]).map(validRating).filter(v=>v!==null));return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null});const weighted=items.reduce((acc,x)=>{if(x.avg!=null){acc.a+=x.avg*x.grade.weightSum;acc.b+=x.grade.weightSum}return acc},{a:0,b:0});return `<div class="section-card report-page"><h3>Gruppe · ${esc(c.code)} · ${esc(g?.name||'Ohne Gruppe')}</h3><p>${items.length} Schüler · gewichteter Gruppendurchschnitt: <b>${fmt(weighted.b?weighted.a/weighted.b:null)} / 10</b></p><div class="table-wrap"><table class="report-table"><thead><tr><th>Kategorie</th><th>Ø Punkte (1–10)</th>${showWeights?'<th>Gewicht</th>':''}</tr></thead><tbody>${RUBRICS.map((k,i)=>`<tr><td>${esc(k)}</td><td>${fmt(cats[i])}</td>${showWeights?`<td>${fmt(Number(w[k])||0)} %</td>`:''}</tr>`).join('')}</tbody></table></div><div class="table-wrap"><table class="report-table"><thead><tr><th>Schüler</th><th>Fotos</th><th>Gesamtpunkte</th><th>Zusatzpunkte</th><th>Gewichteter Ø</th><th>Note</th><th>Fehl-UE</th></tr></thead><tbody>${items.map(x=>`<tr><td>${reportStudentName(x.s)}</td><td>${reportPhotoCell(x.s,x.rows)}</td><td>${x.sumPoints}</td><td>${fmt(x.grade.bonus)}</td><td>${fmt(x.avg)}</td><td><span class="report-grade-badge">${gradeFor(c.id,x.avg)}</span></td><td>${fmt(x.missed)}</td></tr>`).join('')}</tbody></table></div>${reportDailyAttendance822(items)}</div>`}).join('');
 const studentHTML=details.map(x=>{const w=classWeights(x.c.id);return `<div class="section-card report-page"><h3>Schülerbericht · ${reportStudentName(x.s)}</h3><p>${esc(x.c.code)} · ${esc(x.c.groups.find(g=>g.id===x.s.groupId)?.name||'')} · ${x.rows.length} Einheiten</p><div class="report-grade-feature"><div class="report-grade-caption">Bewertungsnote · gewichteter Durchschnitt</div><div class="report-grade-number">${gradeFor(x.c.id,x.avg)}</div><div class="report-grade-score">${fmt(x.avg)} / 10 Punkte</div><div class="small">Basis: ${fmt(x.grade.baseAverage)} · Zusatzpunkte gesamt: ${x.grade.bonus>0?'+':''}${fmt(x.grade.bonus)}</div></div>${tagReport(x.rows)}<div class="table-wrap"><table class="report-table"><thead><tr><th>SW</th><th>Datum</th><th>Einheit</th><th>Fotos</th>${RUBRICS.map(k=>`<th>${esc(k)}${showWeights?` (${fmt(Number(w[k])||0)} %)`:''}</th>`).join('')}<th>Punkte</th><th>Zusatzpunkte</th><th>Gewichteter Ø</th><th>Note</th><th>Fehl-UE je Einheit</th></tr></thead><tbody>${x.rows.map(({u,r,d})=>`<tr${r?.absent?' class="report-absent822"':''}><td>${schoolWeek(u.date)}</td><td>${esc(fmtDate(u.date))}</td><td>${esc(u.topic||'–')}</td><td>${reportPhotoCell(x.s,[{u,r}])}</td>${RUBRICS.map(k=>`<td>${r?.absent?'–':(validRating(r?.ratings?.[k])??'–')}</td>`).join('')}<td>${d?.points??'–'}</td><td>${fmt(d?.bonus??0)}</td><td>${fmt(d?.average)}</td><td>${gradeFor(x.c.id,d?.average)}</td>${attendanceCell822(reportAttendance822(x.c,x.s,u,r))}</tr>${notes&&(r?.comment||Object.values(r?.ratingNotes||{}).some(Boolean))?`<tr${r?.absent?' class="report-absent822"':''}><td colspan="${RUBRICS.length+9}" class="report-note">${esc(r?.comment||'')} ${Object.entries(r?.ratingNotes||{}).filter(([,v])=>v).map(([k,v])=>`${esc(k)}: ${esc(v)}`).join(' · ')}</td></tr>`:''}`).join('')}</tbody><tfoot><tr><th colspan="${RUBRICS.length+4}">Gesamt / gewichteter Durchschnitt</th><th>${x.sumPoints}</th><th>${fmt(x.grade.bonus)}</th><th>${fmt(x.avg)}</th><th>${gradeFor(x.c.id,x.avg)}</th><th>${fmt(x.missed)}</th></tr></tfoot></table></div>${x.days.some(d=>d.units>1)?reportDailyAttendance822([x]):''}</div>`}).join('');
 const showThumbs=document.getElementById('reportThumbs').checked;
 const materialUnits=allUnits().filter(u=>!excluded.has(u.id));
 const attachments=showThumbs?`<div class="section-card report-page report-attachments"><h3>Unterrichtsunterlagen – ausgewählte Seiten</h3>${materialUnits.map(u=>{const links=(state.unitLinks?.[u.id]||[]).concat((state.unitMaterials?.[u.id]||[]).filter(l=>!(state.unitLinks?.[u.id]||[]).some(x=>x.docId===l.docId)));return links.map(l=>{const doc=(state.library||[]).find(d=>d.id===(l.docId||l.libraryId));if(!doc)return '';return `<div class="report-material"><b>${esc(fmtDate(u.date))} · ${esc(u.topic||'')} – ${esc(doc.name)}</b><div>Seiten: ${esc(l.pages||'alle')}</div><div class="report-mini-grid" data-report-doc="${esc(doc.id)}" data-report-pages="${esc(l.pages||'')}">PDF-Miniaturansichten werden beim Drucken geladen.</div></div>`}).join('')}).join('')||'<p>Keine Unterlagen verknüpft.</p>'}</div>`:'';
 document.getElementById('reportBody').innerHTML=`<div class="report-summary"><div class="report-schoolhead">${state.settings.schoolLogo?`<img class="report-schoollogo" src="${esc(state.settings.schoolLogo)}" alt="Schullogo">`:''}<div><b>${esc(state.settings.schoolName||'Schule nicht angegeben')}</b><div>Lehrperson: ${esc(state.settings.teacherName||'nicht angegeben')}</div></div></div><h3>Statistik · ${esc(currentYear()?.label||'')}</h3><p>${students.length} Schüler · ${allUnits().filter(u=>!excluded.has(u.id)).length} ausgewählte Einheiten · ${new Date().toLocaleDateString('de-AT')}</p><p class="sub">Punkte: Summe der tatsächlich vergebenen Kategoriepunkte (1–10). Zwischennoten werden aus dem bestehenden Notenschlüssel abgeleitet (oberes Drittel +, unteres Drittel −). Gewichteter Ø: gewichteter Grunddurchschnitt einschließlich bewerteter Checklisten, zuzüglich aller Zusatzpunkte der ausgewählten Einheiten (±0,5 je Eintrag × eingestelltem Faktor). Auch Einheiten ohne Zahlenbewertung zählen mit ihren Zusatzpunkten; erst das Endergebnis wird begrenzt. Ohne Zahlenbewertung keine Note.</p></div>${groupHTML}${studentHTML}${attachments}`;reportBindPhotoClicks(document.getElementById('reportBody'));
 }
 sc.onchange=()=>{gid='';sid='';fill()};sg.onchange=()=>{sid='';document.getElementById('reportOtherUnits').checked=false;resetUnitSelection();fillStudents();unitUI();draw()};ss.onchange=draw;document.getElementById('reportNotes').onchange=draw;document.getElementById('reportShowWeights').onchange=draw;document.getElementById('reportThumbs').onchange=draw;
 document.getElementById('reportOtherUnits').onchange=()=>{unitUI();draw()};document.getElementById('reportDefaultUnits').onclick=()=>{resetUnitSelection();unitUI();draw()};document.getElementById('reportAllUnits').onclick=()=>{units().forEach(u=>excluded.delete(u.id));unitUI();draw()};document.getElementById('reportNoUnits').onclick=()=>{allUnits().forEach(u=>excluded.add(u.id));unitUI();draw()};
 document.getElementById('reportCleanLegacyZero').onclick=()=>{const entries=Object.values(state.records||{}).flatMap(r=>Object.entries(r.ratings||{}).filter(([,v])=>v===0).map(([k])=>({r,k})));if(!entries.length)return alert('Keine gespeicherten 0-Werte gefunden.');if(!confirm(`${entries.length} gespeicherte 0-Bewertungen gefunden. 0 bedeutet grundsätzlich nicht bewertet. Gespeicherte Nullwerte jetzt entfernen?`))return;for(const {r,k} of entries)delete r.ratings[k];saveState();draw();alert(`${entries.length} Bewertungen auf „nicht bewertet“ gesetzt.`)};
 document.getElementById('reportPdfArchive').onclick=async()=>{
  const button=document.getElementById('reportPdfArchive');
  const invalid=state.classes.filter(c=>c.yearId===state.activeYear&&(!sc.value||c.id===sc.value)).filter(c=>Math.abs(RUBRICS.reduce((a,k)=>a+(Number(classWeights(c.id)[k])||0),0)-100)>0.01);
  if(invalid.length)return alert('Gewichtung muss je Klasse 100 % ergeben: '+invalid.map(c=>c.code).join(', '));
  const people=reportData(sc.value,sg.value,ss.value).students;
  if(!people.length)return alert('Keine Schüler für die PDF-Ablage ausgewählt.');
  if(!confirm(`${people.length} Schüler-PDF(s) und eine Gesamtübersicht als ZIP-Datei erstellen?`))return;
  button.disabled=true;button.textContent='PDFs werden erstellt ...';
  try{
   const files=[],dailyOverview=[],overall=[['Schüler','Klasse / Gruppe','Punkte','Gew. Durchschnitt','Note','Fehl-UE'].join(' | ')];
   for(const person of people){
    const c=cls(person.classId),g=c.groups.find(x=>x.id===person.groupId),w=classWeights(c.id);
    const rows=selectedUnits(person).map(u=>({u,r:getRecord(person.id,u.id,false),d:scoreDetail(getRecord(person.id,u.id,false),w,u.id)}));
    const grade=gradeAggregate821(rows.map(x=>x.d)),avg=grade.average;
    const days=reportAttendanceDays822(c,person,rows),missing=days.reduce((a,x)=>a+(x.hours||0),0),points=rows.reduce((a,x)=>a+(x.d?.points||0),0),note=gradeFor(c.id,avg);
    const fmtPdf=v=>v==null||!Number.isFinite(v)?'-':v.toFixed(2).replace('.',',');
    overall.push([person.name,c.code+' / '+(g?.name||''),points,fmtPdf(avg),note,fmtPdf(missing)].join(' | '));
    dailyOverview.push('',person.name+' | '+c.code+' / '+(g?.name||''),...reportAttendancePdfLines822(days));
    const lines=['Schülerauswertung - '+person.name,'Klasse: '+c.code+' | Gruppe: '+(g?.name||''),'Schuljahr: '+(currentYear()?.label||''),'Ausgewählte Einheiten: '+rows.length,'','Gesamtpunkte: '+points+' | Gewichteter Durchschnitt inkl. Zusatzpunkte: '+fmtPdf(avg)+' / 10','Basis: '+fmtPdf(grade.baseAverage)+' | Zusatzpunkte gesamt: '+fmtPdf(grade.bonus),'Note: '+note+' | Fehl-UE: '+fmtPdf(missing),'','Fehlstunden je Tag (UE):',...reportAttendancePdfLines822(days),'','Unterrichtseinheiten:'];
    for(const {u,r,d} of rows){const a=reportAttendance822(c,person,u,r),add=text=>lines.push({text,hatched:a.full});
     add('SW '+schoolWeek(u.date)+' | '+fmtDate(u.date)+' | '+(u.topic||'Ohne Thema'));
     add('  Punkte: '+(d?.points??'-')+' | Zusatzpunkte: '+fmtPdf(d?.bonus??0)+' | Ø: '+fmtPdf(d?.average)+' | Note: '+gradeFor(c.id,d?.average)+' | Fehl-UE: '+attendanceHours822(a.hours));
     add('  '+attendanceStatus822(a));
     add('  '+RUBRICS.map(k=>k+': '+(r?.absent?'-':(validRating(r?.ratings?.[k])??'-'))).join(' | '));
     if(document.getElementById('reportNotes').checked&&r?.comment)add('  Notiz: '+r.comment);
    }
    files.push({name:pdfSafeName(c.code+'_'+(g?.name||'Gruppe')+'_'+person.name)+'.pdf',data:pdfTextDocument(lines)});
   }
   const summary=['Gruppenauswertung - Gesamtübersicht','Schuljahr: '+(currentYear()?.label||''),'Erstellt: '+new Date().toLocaleString('de-AT'),'Schüler: '+people.length,'Ausgewählte Unterrichtseinheiten: '+allUnits().filter(u=>!excluded.has(u.id)).length,'',...overall,'','Fehlstunden je Tag (UE):',...dailyOverview];
   files.unshift({name:'00_Gesamtuebersicht.pdf',data:pdfTextDocument(summary)});
   const zip=pdfZipArchive(files),url=URL.createObjectURL(new Blob([zip],{type:'application/zip'})),link=document.createElement('a');
   link.href=url;link.download=pdfSafeName('HTL_Praxis_'+(cls(sc.value)?.code||'Auswertung')+'_'+(sg.selectedOptions[0]?.textContent||'Alle')+'_'+new Date().toISOString().slice(0,10))+'.zip';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(err){console.error(err);alert('PDF-Ablage fehlgeschlagen: '+err.message)}finally{button.disabled=false;button.textContent='PDF-Ablage (kompakt, ZIP)'}
 };
 document.getElementById('reportFullPdf').onclick=async()=>{
  const people=reportData(sc.value,sg.value,ss.value).students;
  if(!people.length)return alert('Keine Schüler ausgewählt.');
  const original=ss.value,oldTitle=document.title,root=document.getElementById('reportBody');
  try{
   for(const person of people){
    if(!confirm('Vollständigen Bericht für '+person.name+' als PDF speichern? Im Druckdialog „Als PDF speichern“ auswählen.'))return;
    ss.value=person.id;draw();document.title=pdfSafeName(person.name);
    await Promise.all([...root.querySelectorAll('img')].map(async img=>{await img.decode();if(!img.naturalWidth)throw Error('Bild fehlt');}));
    await document.getElementById('reportPrint').onclick();
   }
   if(confirm('Gesamtübersicht als PDF speichern?')){
    ss.value=original;draw();document.title='00_Gesamtuebersicht';
    root.querySelectorAll('.report-page').forEach(el=>{if(el.querySelector('.report-grade-feature')||el.classList.contains('report-attachments'))el.remove()});
    await document.getElementById('reportPrint').onclick();
   }
  }catch(e){alert('PDF-Ausgabe unterbrochen: '+e.message)}finally{ss.value=original;document.title=oldTitle;draw()}
 };
 document.getElementById('reportPrint').onclick=async()=>{const invalid=state.classes.filter(c=>c.yearId===state.activeYear&&(!document.getElementById('reportClass').value||c.id===document.getElementById('reportClass').value)).filter(c=>Math.abs(RUBRICS.reduce((a,k)=>a+(Number(classWeights(c.id)[k])||0),0)-100)>0.01);if(invalid.length){alert('Gewichtung muss je Klasse 100 % ergeben: '+invalid.map(c=>c.code).join(', '));return}const paper=document.getElementById('reportPaper').value,orientation=document.getElementById('reportOrientation').value,fit=document.getElementById('reportFit').value;let style=document.getElementById('dynamicReportPrint');if(!style){style=document.createElement('style');style.id='dynamicReportPrint';document.head.append(style)}style.textContent=`@page{size:${paper} ${orientation};margin:9mm}@media print{.report-page{break-inside:avoid-page}.report-table{font-size:${fit==='height'?'8':'9'}pt}.report-page .table-wrap{overflow:visible}.report-page table{width:100%;max-width:100%;table-layout:fixed;overflow-wrap:anywhere}.report-page{max-width:100%;box-sizing:border-box}.report-page .table-wrap{width:100%;max-width:100%}${fit==='height'?'.report-page{font-size:9pt;padding:6px!important}':''}}`;try{await reportLoadMiniatures(document.getElementById('reportBody'))}catch(e){alert('Miniaturansichten konnten nicht vollständig geladen werden: '+e.message+'\nDer Bericht kann trotzdem gedruckt werden.')}window.print()};fill();
}

// Render thumbnails on demand, never embed the original PDF in the synchronized state.
async function reportLoadMiniatures(root){
 const grids=[...root.querySelectorAll('[data-report-doc]')];if(!grids.length)return;
 const cache=new Map();let total=0;
 for(const grid of grids){
  const doc=(state.library||[]).find(x=>x.id===grid.dataset.reportDoc);
  if(!doc||!(/\.pdf$/i.test(doc.name||'')||/pdf/i.test(doc.mime||''))){grid.textContent='Datei: '+(doc?.name||'nicht gefunden');continue}
  try{
   let pdf=cache.get(doc.id);if(!pdf){pdf=await p756GetPdf(doc);cache.set(doc.id,pdf)}
   const specified=grid.dataset.reportPages.trim();const pages=specified?p756Parse(specified):Array.from({length:pdf.numPages},(_,i)=>i+1);
   grid.replaceChildren();
   for(const n of pages.filter(n=>n>=1&&n<=pdf.numPages)){
    if(total++>=80){const note=document.createElement('span');note.textContent='Maximal 80 Seitenminiaturen pro Bericht; weitere Seiten ausgelassen.';grid.append(note);return}
    const tile=document.createElement('figure');tile.className='report-mini';const canvas=document.createElement('canvas');const caption=document.createElement('figcaption');caption.textContent='Seite '+n;tile.append(canvas,caption);grid.append(tile);await p756Paint(pdf,canvas,n,.28);
   }
  }catch(e){grid.textContent='Vorschau nicht verfügbar: '+e.message}
 }
}

// Offline PDF and ZIP writer: no external service, no dependency on a CDN.
function pdfSafeName(value){return String(value||'Datei').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_.-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,105)||'Datei'}
function pdfTextDocument(lines){
 const enc=new TextEncoder(),plain=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[–−—]/g,'-').replace(/Ø/g,'Durchschn.').replace(/[^\x20-\x7e]/g,'?');
 const wrapped=[];for(const line of lines){const hatched=!!line?.hatched;let text=plain(typeof line==='object'&&line!==null?line.text:line);while(text.length>105){let pos=text.lastIndexOf(' ',105);if(pos<35)pos=105;wrapped.push({text:text.slice(0,pos),hatched});text=text.slice(pos).trimStart()}wrapped.push({text,hatched})}
 const pages=[];for(let i=0;i<wrapped.length;i+=57)pages.push(wrapped.slice(i,i+57));if(!pages.length)pages.push([]);
 const objects=[null,null,null,null],pageRefs=[],fontId=3;objects[fontId]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
 function hatch(y){const x=34,w=527,h=12;let path='';for(let i=-h;i<w;i+=7)path+=`${x+i} ${y} m ${x+i+h} ${y+h} l `;return `q 0.94 g ${x} ${y} ${w} ${h} re f ${x} ${y} ${w} ${h} re W n 0.80 G 0.35 w ${path}S Q`;}
 for(const page of pages){const pageId=objects.length,contentId=pageId+1;pageRefs.push(pageId);const marks=page.map((line,i)=>line.hatched?hatch(800-i*12-3):'').filter(Boolean);
  const stream=[...marks,'BT /F1 9 Tf 38 800 Td 12 TL',...page.map((line,i)=>(i?'T* ':'')+'('+line.text.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)')+') Tj'),'ET'].join('\n');
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 '+fontId+' 0 R >> >> /Contents '+contentId+' 0 R >>');objects.push('<< /Length '+enc.encode(stream).length+' >>\nstream\n'+stream+'\nendstream')}
 objects[1]='<< /Type /Catalog /Pages 2 0 R >>';objects[2]='<< /Type /Pages /Kids ['+pageRefs.map(i=>i+' 0 R').join(' ')+'] /Count '+pageRefs.length+' >>';
 let output='%PDF-1.4\n',offsets=[0];for(let i=1;i<objects.length;i++){offsets[i]=enc.encode(output).length;output+=i+' 0 obj\n'+objects[i]+'\nendobj\n'}const xref=enc.encode(output).length;output+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';for(let i=1;i<objects.length;i++)output+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';output+='trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';return enc.encode(output)
}
function pdfZipArchive(files){
 const enc=new TextEncoder(),chunks=[],central=[];let offset=0;const u16=n=>[n&255,(n>>>8)&255],u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
 const crc32=data=>{let c=0xffffffff;for(const b of data){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0};
 const add=bytes=>{const data=Uint8Array.from(bytes);chunks.push(data);offset+=data.length};
 for(const f of files){const name=enc.encode(f.name),data=f.data,crc=crc32(data),start=offset;add([...u32(0x04034b50),...u16(20),...u16(0),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...name]);add(data);central.push([...u32(0x02014b50),...u16(20),...u16(20),...u16(0),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(start),...name])}
 const start=offset;for(const c of central)add(c);const size=offset-start;add([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(size),...u32(start),...u16(0)]);const out=new Uint8Array(offset);let pos=0;for(const c of chunks){out.set(c,pos);pos+=c.length}return out
}
function tagReport(rows){const fmt=n=>n==null||!Number.isFinite(n)?'–':n.toFixed(2).replace('.',',');const tags=new Map();for(const {u,r} of rows){if(!r)continue;for(const k of tagNames(r).filter(k=>tagHasData(r,k))){if(!tags.has(k))tags.set(k,{scores:[],plus:0,minus:0,notes:[],photos:[]});const t=tags.get(k),v=validRating(r.ratings?.[k]);if(v!==null&&!r.absent)t.scores.push(v);for(const b of bonusEntries819(r))if(!r.absent&&bonusTag819(b)===k){if(bonusSign819(b)>0)t.plus+=1;else if(bonusSign819(b)<0)t.minus+=1;}if(r.ratingNotes?.[k])t.notes.push(fmtDate(u.date)+': '+r.ratingNotes[k]);for(const ph of r.ratingPhotos?.[k]||[])t.photos.push({ph,date:fmtDate(u.date)});}}return `<h4>Auswertung nach Tags</h4>${[...tags].map(([k,t])=>`<div class="tag-card"><b>${esc(tagLabel(k))}</b> · ${Array.from({length:t.plus},()=>tagSign({points:.5})).join('')} ${Array.from({length:t.minus},()=>tagSign({points:-.5})).join('')} · Ø ${t.scores.length?fmt(t.scores.reduce((a,b)=>a+b,0)/t.scores.length):'–'}${t.notes.map(n=>`<div>${esc(n)}</div>`).join('')}<div class="report-photo-strip">${t.photos.map(p=>`<img class="report-photo-thumb" src="${esc(p.ph)}" title="${esc(p.date)}" alt="${esc(k)}">`).join('')}</div></div>`).join('')||'<p>Keine Einträge.</p>'}`}
