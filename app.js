'use strict';

const APP_VERSION='8.0.29';
const DATA_SCHEMA_VERSION=4;
const DB_NAME='htl-praxis-db';
const DB_STORE='app';
const STORAGE_KEY='htl-praxis-state-v2';
const OLD_STORAGE_KEY='htl-praxis-state-v1';
const RUBRICS=['Eigen','Lehrer','Arbeitsbericht','Unterlagen','Allgemein','Sonstiges'];
const DEFAULT_SCHOOL_START='2026-09-14';
const SCHEDULES={
  BT12:{label:'Bautechnik 1. und 2. Jahrgang',blocks:[['07:50','09:30'],['09:40','12:10'],['12:40','14:20']]},
  BT3:{label:'Bautechnik 3. Jahrgang',blocks:[['07:50','09:30'],['09:40','12:10'],['12:40','14:20'],['14:30','17:00']]},
  BFS1:{label:'Baufachschule 1. Jahrgang',blocks:[['07:50','09:30'],['09:40','12:10'],['12:40','15:10']]},
  BFS23:{label:'Baufachschule 2. und 3. Jahrgang',blocks:[['07:50','09:30'],['09:40','12:10'],['12:40','14:15'],['14:25','16:10']]}
};

const initialBTD={
  'Gruppe 1':[],
  'Gruppe 2':[],
  'Gruppe 3':[]
};
const initialBFS={
  'Gruppe 1':[],
  'Gruppe 2':[],
  'Gruppe 3':[],
  'Gruppe 4':[],
  'Gruppe 5':[],
  'Gruppe 6':[]
};
const btdUnits=[['2026-09-29','Anreißen / Schnittübungen'],['2026-10-06','Schnittübung + gerades Eckblatt'],['2026-10-13','Gerades Eckblatt - Vertiefung'],['2026-10-20','Überblattung / Kreuzblatt'],['2026-11-03','Verzapfung - Anriss'],['2026-11-10','Verzapfung - Ausführung'],['2026-11-17','Holzverlängerung'],['2026-11-24','Verkämmung'],['2026-12-01','Versatz - Grundlagen'],['2026-12-15','Versatz - Ausführung'],['2026-12-22','Aufriss / Winkel'],['2027-01-12','Aufriss / rechter Winkel'],['2027-01-19','Holzkunde / Holzarten'],['2027-01-26','Arbeiten des Holzes'],['2027-02-02','Schnittholz / Dachformen'],['2027-02-09','Dachkonstruktion / Halbjahresabschluss']];
const bfsUnits=[['2026-10-01','Einheit'],['2026-10-08','Einheit'],['2026-10-15','Einheit'],['2026-10-22','Einheit'],['2026-11-05','Einheit'],['2026-11-12','Einheit'],['2026-11-19','Einheit'],['2026-11-26','Einheit'],['2026-12-03','Einheit'],['2026-12-10','Einheit'],['2026-12-17','Einheit'],['2027-01-07','Einheit'],['2027-01-14','Einheit'],['2027-01-21','Einheit'],['2027-01-28','Einheit'],['2027-02-04','Einheit'],['2027-02-11','Einheit']];

function uid(prefix='id'){return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`}
function fmtDate(iso){if(!iso)return'';const [y,m,d]=iso.split('-');return `${d}.${m}.${y}`}
function escapeHtml(s=''){return String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]))}
function average(vals){const a=vals.filter(v=>Number.isFinite(v));return a.length?a.reduce((x,y)=>x+y,0)/a.length:null}
function initials(name){return name.split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase()}
function mins(t){if(!t)return null;const [h,m]=t.split(':').map(Number);return h*60+m}
function scheduleMinutes(key){return (SCHEDULES[key]?.blocks||[]).reduce((a,[s,e])=>a+mins(e)-mins(s),0)}
function scheduleUE(key){return scheduleMinutes(key)/50}
function currentYear(){return state.schoolYears.find(y=>y.id===state.activeYear)||state.schoolYears[0]}
function schoolWeek(iso){const d=new Date(iso+'T12:00:00Z');const s=new Date((currentYear()?.schoolStart||DEFAULT_SCHOOL_START)+'T12:00:00Z');return Math.floor((d-s)/(7*864e5))+1}
function classSchedule(c,u=null,g=null){
 const base=SCHEDULES[c?.scheduleKey]||SCHEDULES.BT12;
 const override=u?.scheduleBlocks || g?.scheduleBlocks || c?.scheduleBlocks;
 return override?.length?{label:base.label+' (angepasst)',blocks:override}:base;
}
function classScheduleMinutes(c,u=null,g=null){return classSchedule(c,u,g).blocks.reduce((a,[start,end])=>a+mins(end)-mins(start),0)}
function validBlocks(blocks){return Array.isArray(blocks)&&blocks.length>0&&blocks.every(([a,b],i)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(a)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(b)&&mins(a)<mins(b)&&(!i||mins(a)>=mins(blocks[i-1][1])))}
function pauseLabel(a,b){const n=mins(b)-mins(a);return n>0?`<div class="schedule-pause" role="note">Pause: ${a}–${b} (${n} Minuten)</div>`:''}
function refreshBlockPauses(id){const rows=[...document.querySelectorAll('#'+id+' .schedule-block')];rows.forEach((row,i)=>{row.nextElementSibling?.classList.contains('schedule-pause')&&row.nextElementSibling.remove();if(i===rows.length-1)return;const end=row.querySelectorAll('input')[1]?.value,start=rows[i+1].querySelector('input')?.value;if(end&&start&&mins(start)>mins(end))row.insertAdjacentHTML('afterend',pauseLabel(end,start))})}
function timeBlockEditor(blocks,id){return `<div id="${id}">${blocks.map(([a,b],i)=>`${i?pauseLabel(blocks[i-1][1],a):''}<div class="schedule-block"><input type="time" value="${a}" aria-label="Beginn"> – <input type="time" value="${b}" aria-label="Ende"><button type="button" class="btn secondary" data-del-block>Entfernen</button></div>`).join('')}</div><button type="button" class="btn secondary" id="${id}Add">+ Zeitblock</button>`}
function bindBlockEditor(id){const el=document.getElementById(id);el.onclick=e=>{if(e.target.matches('[data-del-block]')){e.target.closest('.schedule-block').remove();refreshBlockPauses(id)}};el.addEventListener('input',()=>refreshBlockPauses(id));document.getElementById(id+'Add').onclick=()=>{const row=document.createElement('div');row.className='schedule-block';row.innerHTML='<input type="time" value="08:00" aria-label="Beginn"> – <input type="time" value="09:00" aria-label="Ende"><button type="button" class="btn secondary" data-del-block>Entfernen</button>';el.append(row);refreshBlockPauses(id)}}
function readBlockEditor(id){return [...document.querySelectorAll('#'+id+' .schedule-block')].map(row=>[...row.querySelectorAll('input')].map(x=>x.value))}


function makeInitialState(){
 const cfg=window.HTL_CONFIG||{};const st={version:DATA_SCHEMA_VERSION,ratingScale10Migrated:true,schoolYears:[{id:'2026-27',label:'2026/27',schoolStart:DEFAULT_SCHOOL_START}],activeYear:'2026-27',classes:[],students:[],units:[],records:{},curriculum:{},sync:{lastSyncedAt:'',remoteETag:'',remoteModifiedAt:'',lastError:'',dirtySince:''},settings:{clientId:cfg.clientId||'',tenantId:cfg.tenantId||'common',autoSync:true,oneDriveFolder:'HTL-Praxis',rubrics:RUBRICS}};
 const addClass=(code,groups,units,scheduleKey)=>{const cid='seed_class_'+code;const c={id:cid,yearId:'2026-27',code,label:code,scheduleKey,groups:Object.keys(groups).map(n=>({id:cid+'_'+n.replace(/ /g,'_'),name:n}))};st.classes.push(c);Object.entries(groups).forEach(([g,names])=>{const gid=c.groups.find(x=>x.name===g).id;names.forEach(name=>st.students.push({id:uid('stu'),classId:cid,groupId:gid,name,photo:'',notes:'',strengths:'',supportNeed:'',supportGoal:''}))});c.groups.forEach(g=>units.forEach(([date,topic])=>st.units.push({id:uid('unit'),classId:cid,groupId:g.id,date,topic,notes:'',teacherArrive:'',teacherLeave:''})));st.curriculum[cid]=[]};
 addClass('1.BTD',initialBTD,btdUnits,'BT12'); addClass('1.BFS',initialBFS,bfsUnits,'BFS1'); return st;
}
function migrate(old){
 if(!old||!old.version)return makeInitialState();
 old.curriculum=old.curriculum||{};old.settings=old.settings||{};old.settings.rubrics=old.settings.rubrics||RUBRICS;old.settings.tenantId=old.settings.tenantId||'common';old.settings.autoSync=!!old.settings.autoSync;old.sync=old.sync||{lastSyncedAt:'',remoteETag:'',remoteModifiedAt:'',lastError:'',dirtySince:''};old.sync.dirtySince=old.sync.dirtySince||(!old.sync.lastSyncedAt?new Date().toISOString():'');
 old.classes.forEach(c=>{if(!c.scheduleKey)c.scheduleKey=c.code.includes('BFS')?'BFS1':'BT12';old.curriculum[c.id]=old.curriculum[c.id]||[]});old.units.forEach(u=>{u.teacherArrive=u.teacherArrive||'';u.teacherLeave=u.teacherLeave||''});Object.values(old.records||{}).forEach(r=>{r.absent=!!r.absent;r.present=(typeof r.present==='boolean'?r.present:(!r.absent&&!r.arrive&&!r.leave&&!(r.absenceOverride!==''&&r.absenceOverride!=null&&Number(r.absenceOverride)>0)));r.absenceOverride=r.absenceOverride??'';if(!Array.isArray(r.workPhotos))r.workPhotos=[];r.ratingNotes=r.ratingNotes||{}});
 // Bestehende Klasseneinheiten je Gruppe getrennt übernehmen, ohne Bewertungen zu verlieren.
 if(old.version<4){
  old.classes.forEach(c=>{const groups=c.groups||[];if(!groups.length)return;
   old.units.filter(u=>u.classId===c.id&&!u.groupId).forEach(u=>{
    u.groupId=groups[0].id;
    groups.slice(1).forEach(g=>{const copy={...u,id:uid('unit'),groupId:g.id};old.units.push(copy);
     (old.students||[]).filter(st=>st.classId===c.id&&st.groupId===g.id).forEach(st=>{
      const from=`${st.id}::${u.id}`,to=`${st.id}::${copy.id}`;
      if(old.records?.[from]){old.records[to]={...old.records[from],_unitId:copy.id};delete old.records[from]}
     });
    });
   });
  });
 }
 // Einmalige, markierte Umstellung: alte Bewertungen bleiben proportional erhalten.
 if(!old.ratingScale10Migrated){
  Object.values(old.records||{}).forEach(r=>{Object.keys(r.ratings||{}).forEach(k=>{const v=Number(r.ratings[k]);if(Number.isFinite(v)&&v>=1&&v<=10)r.ratings[k]=Math.round(v*2.5*10)/10})});
  if(old.gradeThresholds)Object.keys(old.gradeThresholds).forEach(k=>{old.gradeThresholds[k]=old.gradeThresholds[k].map(v=>Math.round(Number(v)*2.5*100)/100)});
  old.ratingScale10Migrated=true;
 }
 old.version=DATA_SCHEMA_VERSION;return old;
}
function openDb(){return new Promise((resolve,reject)=>{let finished=false;const r=indexedDB.open(DB_NAME,1);const fail=e=>{if(finished)return;finished=true;clearTimeout(timer);reject(e||Error('Lokaler Speicher nicht verfügbar'))};const timer=setTimeout(()=>fail(Error('Zeitlimit beim Öffnen des lokalen Speichers')),30000);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains(DB_STORE))db.createObjectStore(DB_STORE)};r.onsuccess=()=>{const db=r.result;if(finished){db.close();return}finished=true;clearTimeout(timer);db.onversionchange=()=>db.close();resolve(db)};r.onerror=()=>fail(r.error);r.onblocked=()=>fail(Error('Lokaler Speicher blockiert'))})}
async function idbTransaction818(mode,work){const db=await openDb();return new Promise((resolve,reject)=>{let tx,result,timer,finished=false;const finish=(error)=>{if(finished)return;finished=true;clearTimeout(timer);db.close();if(error)reject(error);else resolve(result)};try{tx=db.transaction(DB_STORE,mode);tx.oncomplete=()=>finish();tx.onabort=()=>finish(tx.error||Error('Lokale Transaktion abgebrochen'));tx.onerror=()=>{ /* default IndexedDB error handling aborts the transaction */ };timer=setTimeout(()=>{if(finished)return;try{tx.abort()}catch(_){}finish(Error('Zeitlimit beim Zugriff auf den Gerätespeicher'))},60000);work(tx.objectStore(DB_STORE),v=>{result=v})}catch(e){try{tx?.abort()}catch(_){}finish(e)}})}
async function idbGet(key){return idbTransaction818('readonly',(store,done)=>{const r=store.get(key);r.onsuccess=()=>done(r.result)})}
async function idbWrite818(entries,remove=[]){return idbTransaction818('readwrite',store=>{for(const key of remove)store.delete(key);for(const [key,val] of entries)store.put(val,key)})}
async function idbSet(key,val){return idbWrite818([[key,val]])}
async function loadState(){try{const idb=await idbGet('state');if(idb)return migrate(idb);const raw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem(OLD_STORAGE_KEY);if(raw){const st=migrate(JSON.parse(raw));await idbSet('state',st);return st}return makeInitialState()}catch(e){console.warn('State load failed',e);throw Error('Lokaler Datenbestand kann nicht gelesen werden: '+e.message)}}
let state=null,route={type:'dashboard'},activePhotoTarget=null,activeCurriculumClassId=null,saveTimer=null,autoSyncTimer=null;
function editingInProgress(){const el=document.activeElement;return !!(el&&el.matches('input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]')&& (view.contains(el)||modal.contains(el)));}
function renderAfterSync(){if(editingInProgress()){document.activeElement.addEventListener('blur',()=>{if(!modal.open)render()},{once:true});return;}render();}
function saveState(){if(!state)return;state.sync=state.sync||{};state.sync.dirtySince=state.sync.dirtySince||new Date().toISOString();clearTimeout(saveTimer);saveTimer=setTimeout(()=>idbSet('state',state).catch(e=>console.warn('IndexedDB save failed',e)),50);renderNav();scheduleAutoSync()}
function cls(id){return state.classes.find(x=>x.id===id)}
function student(id){return state.students.find(x=>x.id===id)}
function classStudents(cid){return state.students.filter(s=>s.classId===cid)}
function groupStudents(cid,gid){return state.students.filter(s=>s.classId===cid&&s.groupId===gid)}
function classUnits(cid,gid=null){return state.units.filter(u=>u.classId===cid&&!u.archived&&(!gid||u.groupId===gid)).sort((a,b)=>a.date.localeCompare(b.date))}
function recKey(sid,uid){return `${sid}::${uid}`}
function getRecord(sid,uid,create=true){const k=recKey(sid,uid);if(!state.records[k]&&create)state.records[k]={ratings:{},absent:false,present:true,absenceOverride:'',arrive:'',leave:'',arriveReason:'',leaveReason:'',topicOverride:'',comment:'',ratingNotes:{},ratingPhotos:{},ratingDocuments:{},workPhotos:[],workDocuments:[]};const r=state.records[k]||null;if(r){r._unitId=uid;r._studentId=sid;if(!r.ratings||typeof r.ratings!=='object')r.ratings={}}if(r&&!Array.isArray(r.workPhotos))r.workPhotos=[];if(r&&!r.ratingNotes)r.ratingNotes={};if(r&&!r.ratingDocuments)r.ratingDocuments={};if(r&&!Array.isArray(r.workDocuments))r.workDocuments=[];return r}
function currentUnit(cid,gid=null){const us=classUnits(cid,gid),today=new Date().toISOString().slice(0,10);return [...us].reverse().find(u=>u.date<=today)||us[0]}
function studentAvg(sid){const vals=Object.entries(state.records).filter(([k])=>k.startsWith(sid+'::')).map(([,r])=>r.absent?null:r.ratings?.Lehrer).filter(v=>Number.isFinite(v)&&v>=1&&v<=10);return average(vals)}

function calcMissedUE(c,r,sid=null,unitId=null){if(!c||!r)return 0;if(r.present===true&&!r.absent)return 0;if(r.absenceOverride!==''&&r.absenceOverride!=null&&!Number.isNaN(Number(r.absenceOverride)))return Number(r.absenceOverride);const unit=state.units.find(u=>u.id===(unitId||r._unitId)),group=unit?.groupId??state.students.find(s=>s.id===(sid||r._studentId))?.groupId;const g=c.groups?.find(x=>x.id===group);const sch=classSchedule(c,unit,g),total=classScheduleMinutes(c,unit,g);if(r.absent)return total/50;const first=mins(sch.blocks[0][0]),last=mins(sch.blocks.at(-1)[1]);const a=r.arrive?mins(r.arrive):first,l=r.leave?mins(r.leave):last;let present=0;sch.blocks.forEach(([s,e])=>{const bs=mins(s),be=mins(e);present+=Math.max(0,Math.min(l,be)-Math.max(a,bs))});return Math.max(0,total-present)/50}
function totalAbsence(sid){const s=student(sid),c=cls(s?.classId);return Object.entries(state.records).filter(([k])=>k.startsWith(sid+'::')).reduce((a,[k,r])=>a+calcMissedUE(c,r,sid,k.split('::')[1]),0)}
function teacherPresence(c,u){const sch=classSchedule(c,u),total=classScheduleMinutes(c,u);if(!u)return{present:0,total,ue:0,totalUE:total/50};const first=mins(sch.blocks[0][0]),last=mins(sch.blocks.at(-1)[1]);const a=u.teacherArrive?mins(u.teacherArrive):first,l=u.teacherLeave?mins(u.teacherLeave):last;let p=0;sch.blocks.forEach(([s,e])=>{p+=Math.max(0,Math.min(l,mins(e))-Math.max(a,mins(s)))});return{present:p,total,ue:p/50,totalUE:total/50}}

const view=document.getElementById('view'),modal=document.getElementById('modal');
function openModal(html){if(modal.open)modal.close();modal.innerHTML=`<div class="modal-body"><button type="button" class="modal-close" aria-label="Fenster schließen" title="Schließen">×</button>${html}<div class="modal-footer-close"><button type="button" class="btn secondary" data-close-modal>Schließen</button></div></div>`;modal.querySelector(".modal-close").onclick=closeModal;modal.querySelector("[data-close-modal]").onclick=closeModal;modal.showModal()}
function closeModal(){if(modal.open)modal.close();scheduleAutoSync()}
modal.addEventListener("click",e=>{if(e.target===modal && !modal.classList.contains("general-movable-dialog"))closeModal()});
// Checklist windows close only through their explicit close control.
modal.addEventListener("cancel",e=>{if(modal.classList.contains("general-movable-dialog"))e.preventDefault()});
function renderNav(){const ys=document.getElementById('yearSelect');ys.innerHTML=state.schoolYears.map(y=>`<option value="${y.id}" ${y.id===state.activeYear?'selected':''}>${escapeHtml(y.label)}</option>`).join('');const nav=document.getElementById('classNav');nav.innerHTML=state.classes.filter(c=>c.yearId===state.activeYear&&visibleClass805(c)).map(c=>`<button class="nav-button ${route.classId===c.id?'active':''}" data-class="${c.id}">${escapeHtml(c.code)}</button>`).join('');nav.querySelectorAll('[data-class]').forEach(b=>b.onclick=()=>{route={type:'class',classId:b.dataset.class};render()})}
function render(){renderNav();if(route.type==='dashboard')renderDashboard();else if(route.type==='class')renderClass(route.classId,route.unitId);else if(route.type==='group')renderGroup(route.classId,route.groupId,route.unitId);else if(route.type==='student')renderStudent(route.studentId,route.unitId);else if(route.type==='curriculum')renderCurriculum(route.classId);else if(route.type==='unitOverview')renderUnitOverview(route.classId,route.groupId);else if(route.type==='planning7528')renderPlanning7528()}

function renderDashboard(){const classes=state.classes.filter(c=>c.yearId===state.activeYear&&visibleClass805(c)),all=classes.flatMap(c=>classStudents(c.id));let teacherUE=0,teacherTotal=0;classes.forEach(c=>classUnits(c.id).forEach(u=>{if(u.teacherArrive||u.teacherLeave){const p=teacherPresence(c,u);teacherUE+=p.ue;teacherTotal+=p.totalUE}}));view.innerHTML=`<div class="view-header"><div><h2>Übersicht</h2><div class="sub">${escapeHtml(currentYear()?.label||'')}</div></div></div><div class="stat-cards"><div class="stat-card"><div class="big">${classes.length}</div><div class="label">Klassen</div></div><div class="stat-card"><div class="big">${all.length}</div><div class="label">Schüler:innen</div></div><div class="stat-card"><div class="big">${all.reduce((a,s)=>a+totalAbsence(s.id),0).toFixed(1)}</div><div class="label">Fehlstunden (UE)</div></div><div class="stat-card"><div class="big">${teacherTotal?teacherUE.toFixed(1):'–'}</div><div class="label">Meine Anwesenheit (UE)</div></div></div>${transitionDashboardNotice()}<h3>Klassen</h3><div class="grid">${classes.map(c=>{const cur=state.curriculum[c.id]||[],assigned=cur.filter(i=>i.unitId).length;return `<div class="card clickable" data-c="${c.id}"><b>${escapeHtml(c.code)}</b><div class="sub">${classStudents(c.id).length} Schüler · ${c.groups.length} Gruppen</div><div class="mini-stats"><span class="pill">${classUnits(c.id).length} Einheiten</span><span class="pill">Stoff ${assigned}/${cur.length}</span><span class="pill">${escapeHtml(SCHEDULES[c.scheduleKey]?.label||'')}</span></div></div>`}).join('')}</div>`;view.querySelectorAll('[data-c]').forEach(x=>x.onclick=()=>{route={type:'class',classId:x.dataset.c};render()})}

function renderClass(cid){const c=cls(cid);if(!c)return;
 view.innerHTML=`<div class="view-header"><div><h2>${escapeHtml(c.code)}</h2><div class="sub">${classStudents(cid).length} Schüler · ${c.groups.length} Gruppen</div></div><div class="toolbar"><button class="btn" id="addGroup">+ Gruppe</button><button class="btn" id="addStudent">+ Schüler</button><button class="btn secondary" id="batchPhotos">Schülerfotos importieren</button><button class="btn" id="curriculumBtn">Gesamtstoff</button><button class="btn secondary" id="scheduleBtn">Unterrichtszeiten</button></div></div><h3>Gruppen und Unterrichtseinheiten</h3><div class="grid">${c.groups.map(g=>`<div class="card clickable" data-g="${g.id}"><b>${escapeHtml(g.name)}</b><div class="sub">${groupStudents(cid,g.id).length} Schüler · ${classUnits(cid,g.id).length} Einheiten</div></div>`).join('')}</div><h3>Klassenliste</h3>${studentTable(cid,null,null)}`;
 document.getElementById('addGroup').onclick=()=>addGroupDialog(cid);document.getElementById('addStudent').onclick=()=>addStudentDialog(cid);document.getElementById('batchPhotos').onclick=()=>batchPhotoDialog(cid);document.getElementById('curriculumBtn').onclick=()=>{route={type:'curriculum',classId:cid};render()};document.getElementById('scheduleBtn').onclick=()=>scheduleDialog(cid);
 view.querySelectorAll('[data-g]').forEach(x=>x.onclick=()=>{route={type:'group',classId:cid,groupId:x.dataset.g};render()});bindStudentLinks();bindRatings();
}
// V8.0.28: chronological navigation within the active teaching group.
function unitNeighbours827(cid,gid,unitId){
 const units=classUnits(cid,gid),i=units.findIndex(u=>u.id===unitId);
 return {previous:i>0?units[i-1]:null,next:i>=0&&i<units.length-1?units[i+1]:null,index:i+1,total:units.length};
}
function unitNavigation827(cid,gid,u){
 if(!u)return '';
 const n=unitNeighbours827(cid,gid,u.id),label=x=>x?fmtDate(x.date)+' · '+(x.topic||'Einheit'):'';
 return `<div class="student-navigation-spacer821"><nav class="student-navigation821 unit-navigation827" aria-label="Unterrichtseinheit der Gruppe wechseln"><button class="btn secondary" type="button" id="previousUnit827" ${n.previous?'':'disabled'} title="${escapeHtml(label(n.previous)||'Erste Einheit')}">← Vorherige Einheit</button><div class="student-navigation-name821"><b>SW ${schoolWeek(u.date)} · ${fmtDate(u.date)}</b><small>Einheit ${n.index} / ${n.total}</small></div><button class="btn" type="button" id="nextUnit827" ${n.next?'':'disabled'} title="${escapeHtml(label(n.next)||'Letzte Einheit')}">Nächste Einheit →</button></nav></div>`;
}
function unitRoute827(cid,gid,unitId,direction){
 const n=unitNeighbours827(cid,gid,unitId),target=direction<0?n.previous:n.next;
 return target?{type:'group',classId:cid,groupId:gid,unitId:target.id}:null;
}
function bindUnitNavigation827(cid,gid,unitId){
 const go=direction=>{
  const next=unitRoute827(cid,gid,unitId,direction);if(!next)return;
  // Commit pending attendance input before switching to another unit.
  document.activeElement?.blur?.();route=next;render();
 };
 for(const [id,direction] of [['previousUnit827',-1],['nextUnit827',1]]){
  const button=document.getElementById(id);if(!button)continue;
  button.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault()};
  button.onclick=()=>go(direction);
 }
}
function renderGroup(cid,gid,unitId){const c=cls(cid),g=c?.groups.find(x=>x.id===gid);if(!c||!g)return;
 const units=classUnits(cid,gid),u=units.find(x=>x.id===unitId)||currentUnit(cid,gid);
 if(route.type==='group'&&route.classId===cid&&route.groupId===gid)route.unitId=u?.id;
 view.innerHTML=`<div class="view-header group-view-header"><div class="group-heading"><div class="group-title-row"><h2>${escapeHtml(c.code)} · ${escapeHtml(g.name)}</h2><button type="button" class="btn secondary" id="groupBlock">Blockeinstellungen</button></div><div class="sub">${groupStudents(cid,gid).length} Schüler · ${units.length} Einheiten</div>${subgroupOverview826(g,groupStudents(cid,gid))}</div><div class="toolbar"><button class="btn secondary" id="backClass">Klasse</button><button class="btn secondary" id="unitOverview">Einheitenübersicht</button><button class="btn" id="groupTransitions">Gruppenwechsel</button><button class="btn secondary" id="groupLaufzettel824">Laufzettel / PDF</button><button class="btn" id="addUnit">+ Einheit</button><button class="btn secondary" id="copyUnit">Einheit aus Gruppe kopieren</button></div></div><div class="section-card"><div class="unit-bar"><b>Einheit:</b><select id="unitSelect">${units.map(x=>`<option value="${x.id}" ${u&&x.id===u.id?'selected':''}>SW ${schoolWeek(x.date)} · ${fmtDate(x.date)} · ${escapeHtml(x.topic)}</option>`).join('')}</select><button class="btn secondary" id="editUnit" ${u?'':'disabled'}>Einheit bearbeiten</button><button class="btn secondary" id="deleteUnit" ${u?'':'disabled'}>Einheit löschen</button><button class="btn secondary" id="archivedUnits">Archiv (${state.units.filter(x=>x.groupId===gid&&x.archived).length})</button></div>${u?.showNotesInOverview&&u.notes?`<div class="notice" style="margin-top:12px;white-space:pre-wrap">${escapeHtml(u.notes)}</div>`:''}</div>${u?`<div class="section-card"><b>Unterrichtsstoff:</b> ${escapeHtml(u.topic||'Kein Stoff eingetragen')} <span class="pill" style="margin-left:8px">${unitAttendanceCount(cid,gid,u.id)}</span>${u.isSubstitution?'<span class="pill warn" style="margin-left:8px">Suppliereinheit</span>':''} <span class="small">· Lehrperson: ${escapeHtml(unitTeacherLabel(u))}</span>${(state.curriculum?.[cid]||[]).filter(i=>i.unitId===u.id).length?`<div class="small">Zugeordnete Stoffpunkte: ${(state.curriculum[cid]||[]).filter(i=>i.unitId===u.id).map(i=>escapeHtml(i.title)).join(' · ')}</div>`:''}</div>`:''}${transitionGroupNotice(cid,gid)}${studentTable(cid,gid,u?.id)}${unitNavigation827(cid,gid,u)}`;
 document.getElementById('backClass').onclick=()=>{route={type:'class',classId:cid};render()};document.getElementById('unitOverview').onclick=()=>{route={type:'unitOverview',classId:cid,groupId:gid};render()};document.getElementById('groupTransitions').onclick=()=>groupTransitionDialog(cid,gid);document.getElementById('groupLaufzettel824').onclick=()=>openGroupLaufzettel824(cid,gid);document.getElementById('groupBlock').onclick=()=>groupBlockDialog(cid,gid);document.getElementById('addUnit').onclick=()=>unitDialog(cid,null,gid);document.getElementById('copyUnit').onclick=()=>copyUnitDialog(cid,gid);document.getElementById('editUnit').onclick=()=>u&&unitDialog(cid,u.id,gid);document.getElementById('deleteUnit').onclick=()=>u&&deleteUnitDialog(cid,gid,u.id);document.getElementById('archivedUnits').onclick=()=>archivedUnitsDialog(cid,gid);
 document.getElementById('unitSelect').onchange=e=>{route.unitId=e.target.value;renderGroup(cid,gid,e.target.value)};bindUnitNavigation827(cid,gid,u?.id);bindStudentLinks();bindRatings();bindQuickAttendance(c,u);
}
function unitHasData(u){
 const records=Object.entries(state.records||{}).filter(([k,r])=>k.endsWith('::'+u.id)&&r&&(
  Object.values(r.ratings||{}).some(v=>Number(v)>0)||bonusEntries819(r).some(b=>bonusSign819(b))||r.absent||r.arrive||r.leave||r.comment||r.topicOverride||r.absenceOverride!==''&&r.absenceOverride!=null||Object.values(r.ratingNotes||{}).some(Boolean)||(r.workPhotos||[]).length));
 const assignments=Object.values(state.curriculum||{}).some(items=>Array.isArray(items)&&items.some(i=>i.unitId===u.id));
 return records.length>0||assignments||!!(state.unitLinks?.[u.id]?.length||u.materials?.length||u.media?.length||u.pages?.length||u.scriptPages?.length||Object.keys(state.lessonPageNotes757||{}).some(k=>k.startsWith(u.id+'::')));
}
function permanentlyDeleteUnit(cid,gid,u){
 state.units=state.units.filter(x=>x.id!==u.id);
 if(state.unitLinks)delete state.unitLinks[u.id];
 if(state.lessonPageNotes757)Object.keys(state.lessonPageNotes757).filter(k=>k.startsWith(u.id+'::')).forEach(k=>delete state.lessonPageNotes757[k]);
 Object.keys(state.records||{}).forEach(k=>{if(k.endsWith('::'+u.id))delete state.records[k]});
 Object.values(state.curriculum||{}).forEach(items=>{if(Array.isArray(items))items.forEach(i=>{if(i.unitId===u.id)i.unitId=''})});
 saveState();closeModal();route={type:'group',classId:cid,groupId:gid};render();
}
function deleteUnitDialog(cid,gid,id){const u=state.units.find(x=>x.id===id);if(!u)return;
 const hasData=unitHasData(u),title=`${fmtDate(u.date)} – ${u.topic}`;
 if(!hasData){if(confirm(`Einheit ${title} wirklich löschen?\nDie Einheit wird aus dieser Gruppe entfernt.`))permanentlyDeleteUnit(cid,gid,u);return}
 openModal(`<h2>Einheit mit Daten entfernen</h2><p><b>${escapeHtml(title)}</b></p><div class="notice">Zu dieser Einheit sind Schülerdaten, Bewertungen, Anwesenheiten, Materialien oder Stoffzuordnungen vorhanden. Archivieren bewahrt diese Daten. Endgültiges Löschen entfernt auch alle zugehörigen Einträge.</div><div class="modal-actions"><button class="btn secondary" id="cancelUnitDelete">Abbrechen</button><button class="btn" id="archiveUnit">Archivieren (empfohlen)</button><button class="btn secondary" id="reallyDeleteUnit">Endgültig löschen …</button></div>`);
 document.getElementById('cancelUnitDelete').onclick=closeModal;
 document.getElementById('archiveUnit').onclick=()=>{u.archived=true;saveState();closeModal();route={type:'group',classId:cid,groupId:gid};render()};
 document.getElementById('reallyDeleteUnit').onclick=()=>{const answer=prompt(`WARNUNG: Alle Daten dieser Einheit werden dauerhaft gelöscht.\nZur Bestätigung LÖSCHEN eingeben:`);if(answer==='LÖSCHEN')permanentlyDeleteUnit(cid,gid,u)};
}
function archivedUnitsDialog(cid,gid){const units=state.units.filter(u=>u.classId===cid&&u.groupId===gid&&u.archived).sort((a,b)=>a.date.localeCompare(b.date));
 openModal(`<h2>Archivierte Einheiten</h2>${units.length?units.map(u=>`<div class="section-card"><b>${fmtDate(u.date)} · ${escapeHtml(u.topic)}</b><div class="modal-actions"><button class="btn secondary" data-restore-unit="${u.id}">Wiederherstellen</button><button class="btn secondary" data-delete-archived="${u.id}">Löschen …</button></div></div>`).join(''):'<p>Keine archivierten Einheiten.</p>'}<div class="modal-actions"><button class="btn secondary" id="closeArchive">Schließen</button></div>`);
 document.getElementById('closeArchive').onclick=closeModal;
 document.querySelectorAll('[data-restore-unit]').forEach(b=>b.onclick=()=>{const u=state.units.find(x=>x.id===b.dataset.restoreUnit);if(!u)return;if(u.mergedInto)return alert('Diese Einheit wurde bereits zusammengeführt.');u.archived=false;saveState();closeModal();route={type:'group',classId:cid,groupId:gid,unitId:u.id};render()});
 document.querySelectorAll('[data-delete-archived]').forEach(b=>b.onclick=()=>{const u=state.units.find(x=>x.id===b.dataset.deleteArchived);closeModal();if(u)deleteUnitDialog(cid,gid,u.id)});
}
function copyUnitDialog(cid,gid){const options=state.units.filter(u=>!u.archived&&u.groupId&&u.groupId!==gid&&cls(u.classId)?.yearId===cls(cid)?.yearId);
 if(!options.length){alert('Keine Einheiten anderer Gruppen vorhanden.');return}
 openModal(`<h2>Einheit aus anderer Gruppe kopieren</h2><p>Übernommen werden Stoff, Zeiten, Notizen und Materialreferenzen. Bewertungen, Anwesenheiten und Schülerdaten werden nicht kopiert.</p><div class="field"><label>Quelle</label><select id="copySource">${options.map(u=>{const c=cls(u.classId),g=c?.groups.find(g=>g.id===u.groupId);return `<option value="${u.id}">${escapeHtml(c?.code||'')} · ${escapeHtml(g?.name||'')} · ${fmtDate(u.date)} · ${escapeHtml(u.topic)}</option>`}).join('')}</select></div><div class="field"><label>Datum der neuen Einheit</label><input type="date" id="copyDate" value="${new Date().toISOString().slice(0,10)}"></div><div class="modal-actions"><button class="btn secondary" onclick="document.getElementById('modal').close()">Abbrechen</button><button class="btn" id="confirmCopy">Kopieren</button></div>`);
 document.getElementById('copySource').onchange=()=>{const u=state.units.find(x=>x.id===document.getElementById('copySource').value);if(u)document.getElementById('copyDate').value=u.date};document.getElementById('copySource').dispatchEvent(new Event('change'));
 document.getElementById('confirmCopy').onclick=()=>{const source=state.units.find(u=>u.id===document.getElementById('copySource').value);if(!source)return;const date=document.getElementById('copyDate').value;if(!date)return alert('Datum auswählen.');const id=uid('unit');const copy=JSON.parse(JSON.stringify(source));Object.assign(copy,{id,classId:cid,groupId:gid,date});state.units.push(copy);saveState();closeModal();route={type:'group',classId:cid,groupId:gid,unitId:id};render()};
}
function ratingWeightLabel(cid, rubric){const w=typeof classWeights==='function'?classWeights(cid):null;const n=Number(w?.[rubric]??0);return `<span class="rating-weight">${Number.isFinite(n)?n.toLocaleString('de-AT'):0} %</span>`}
function unitAttendanceCount(cid,gid,unitId){const students=groupStudents(cid,gid);const present=students.filter(st=>{const r=state.records[recKey(st.id,unitId)];return !r||(!r.absent&&(r.present!==false||calcMissedUE(cls(cid),r,st.id,unitId)<classScheduleMinutes(cls(cid),state.units.find(u=>u.id===unitId),cls(cid)?.groups?.find(g=>g.id===gid))/50))}).length;return `${present} von ${students.length} Schülern anwesend`;}
function studentTable(cid,gid,unitId){const ss=gid?groupStudents(cid,gid):classStudents(cid),u=state.units.find(x=>x.id===unitId),c=cls(cid);return `<div class="table-wrap assessment-scroll"><table><thead><tr><th>Schüler</th><th>Fehlstd.</th><th>Anwesend</th><th>Ganztags abwesend</th><th>kommt / Grund</th><th>geht / Grund</th><th>Bewertungen / Tags</th><th>Individueller Stoff</th></tr></thead><tbody>${ss.map(s=>{const r=u?getRecord(s.id,u.id):null,miss=r?calcMissedUE(c,r,s.id,u?.id):0;return `<tr><td><div class="name-cell" data-student="${s.id}" data-unit="${u?.id||''}">${s.photo?`<img class="thumb" src="${s.photo}">`:`<span class="thumb avatar placeholder">${initials(s.name)}</span>`}<span class="subgroup826-student-name">${escapeHtml(s.name)}${gid&&typeof subgroupStudentLabel826==='function'&&subgroupStudentLabel826(c.groups.find(x=>x.id===gid),s.id)?'<small class="subgroup826-person-label">'+escapeHtml(subgroupStudentLabel826(c.groups.find(x=>x.id===gid),s.id))+'</small>':''}</span></div></td><td>${totalAbsence(s.id).toFixed(1)}${r&&miss?` <span class="pill warn">+${miss.toFixed(1)}</span>`:''}</td><td>${u?`<input type="checkbox" aria-label="Anwesend" data-present="${s.id}" ${r?.present!==false&&!r?.absent?'checked':''}>`:''}</td><td>${u?`<input type="checkbox" aria-label="Ganztags abwesend" data-absent="${s.id}" ${r?.absent?'checked':''}>`:''}</td><td>${u?`<div class="attendance-time"><input class="quick-time" type="time" step="300" aria-label="Kommt um" data-arrive="${s.id}" ${r?.present!==false||r?.absent?'disabled':''} value="${r?.arrive||''}"><input class="attendance-reason" type="text" aria-label="Grund für spätes Kommen" data-arrive-reason="${s.id}" ${r?.present!==false||r?.absent?'disabled':''} value="${escapeHtml(r?.arriveReason||'')}" placeholder="Grund (optional)"></div>`:''}</td><td>${u?`<div class="attendance-time"><input class="quick-time" type="time" step="300" aria-label="Geht um" data-leave="${s.id}" ${r?.present!==false||r?.absent?'disabled':''} value="${r?.leave||''}"><input class="attendance-reason" type="text" aria-label="Grund für früheres Gehen" data-leave-reason="${s.id}" ${r?.present!==false||r?.absent?'disabled':''} value="${escapeHtml(r?.leaveReason||'')}" placeholder="Grund (optional)"></div>`:''}</td><td>${u?`<button class="btn secondary" data-student="${s.id}" data-unit="${u.id}">Bewerten · ${tagNames(r).filter(k=>tagHasData(r,k)).length} Themen</button><button class="tag-table-marks tag-table-open" data-student="${s.id}" data-unit="${u.id}" title="Bewertungen und Bemerkungen öffnen">${tagMarks(r)||'<span class="small">Noch keine +/−</span>'}${tagTotals(r,u.id)}</button>`:'–'}</td><td class="wide-note">${escapeHtml(r?.topicOverride||'')}${!r?.topicOverride?'<span class="small">–</span>':''}</td></tr>`}).join('')}</tbody></table></div>`}
function ratingHtml(val,sid,uid,rubric,absent=false){return `<div class="rating ${absent?'rating-absent':''}" data-sid="${sid}" data-uid="${uid}" data-rubric="${rubric}"><select class="rating-select" data-score ${absent?'disabled':''} aria-label="${escapeHtml(rubric)} bewerten"><option value="" ${val==null||val===''?'selected':''}>–</option>${Array.from({length:19},(_,i)=>(i+2)/2).map(n=>`<option value="${n}" ${val!=null&&val!==''&&Number(val)===n?'selected':''}>${n.toLocaleString('de-AT')}</option>`).join('')}</select></div>`}
function bindRatings(){view.querySelectorAll('.rating [data-score]').forEach(el=>el.onchange=()=>{const parent=el.closest('.rating'),r=getRecord(parent.dataset.sid,parent.dataset.uid);if(r.absent)return;const key=parent.dataset.rubric;if(el.value==='')delete r.ratings[key];else r.ratings[key]=Number(el.value);saveState();const label=el.closest('.metric-row')?.querySelector('.score');if(label)label.textContent=(el.value||'–')+'/10';const summary=el.closest('.tag-card')?.querySelector('summary');if(summary)summary.textContent=tagLabel(key)+(el.value?' · '+el.value+'/10':'');refreshStudentGrade821(parent.dataset.sid);if(typeof markContext819==='function'){const root=markContext819(parent.dataset.sid,parent.dataset.uid),summary=root?.querySelector('#tagAlready819');if(summary){summary.innerHTML=tagSummary819(r,parent.dataset.uid);bindMarkActions819(root,parent.dataset.sid,parent.dataset.uid)}}})}
function bonusFactor(unitId){const unit=state.units?.find(u=>u.id===unitId);const v=Number(unit?.bonusFactor??state.settings?.bonusFactor??1);return Number.isFinite(v)&&v>=0?v:1}
function bonusEntries819(r){const value=r?.bonusPoints;return Array.isArray(value)?value.filter(b=>b&&typeof b==='object'):value&&typeof value==='object'?Object.values(value).filter(b=>b&&typeof b==='object'):[]}
function bonusSign819(b){const value=b?.points??b?.sign;const n=typeof value==='string'?Number(value.trim().replace(',','.').replace('−','-')):Number(value);return Number.isFinite(n)&&n!==0?Math.sign(n):value==='+'?1:value==='-'||value==='−'?-1:0}
function bonusTag819(b){return String(b?.tag||b?.reason||'Zusatzpunkte')}
function bonusTotal(r){return r&&!r.absent?bonusEntries819(r).reduce((n,b)=>n+bonusSign819(b)*0.5,0):0}
function bonusEditor(sid,uid,r){const items=r.bonusPoints||[];return `<div class="section-card"><h3>Zusatzpunkte</h3><p class="small">Zusatzpunkte je Unterrichtseinheit, maximal 10 Gesamtpunkte.</p><div class="bonus-items">${items.map((b,i)=>`<div class="bonus-item"><span>${escapeHtml(b.reason||'Zusatzpunkte')}: +${Number(b.points).toLocaleString('de-AT')}</span><button class="btn secondary" type="button" data-bonus-remove="${i}">Entfernen</button></div>`).join('')}</div><div class="form-grid"><div class="field"><label>Grund</label><select id="bonusReason"><option>Hilfsbereitschaft</option><option>Selbstständiges Arbeiten</option><option>Besonderer Einsatz</option><option>Besondere Problemlösung</option><option value="">Eigener Grund</option></select><input id="bonusCustom" placeholder="Eigener Grund (optional)"></div><div class="field"><label>Zusatzpunkte</label><input id="bonusAmount" type="number" min="0.5" max="10" step="0.5" value="0.5"></div></div><button class="btn secondary" type="button" id="bonusAdd" ${r.absent?'disabled':''}>+ Zusatzpunkte vergeben</button><div class="small">Summe: +${bonusTotal(r).toLocaleString('de-AT')} · Faktor ${bonusFactor(uid).toLocaleString('de-AT')} = +${(bonusTotal(r)*bonusFactor(uid)).toLocaleString('de-AT')}</div></div>`}
function bindBonus(sid,uid){const add=document.getElementById('bonusAdd');if(!add)return;add.onclick=()=>{const r=getRecord(sid,uid),reason=document.getElementById('bonusCustom').value.trim()||document.getElementById('bonusReason').value,points=Number(document.getElementById('bonusAmount').value);if(!reason||!Number.isFinite(points)||points<=0||points>10)return alert('Grund und gültige Punkte eingeben.');r.bonusPoints=r.bonusPoints||[];r.bonusPoints.push({reason,points});saveState();renderStudent(sid,uid)};view.querySelectorAll('[data-bonus-remove]').forEach(b=>b.onclick=()=>{const r=getRecord(sid,uid);r.bonusPoints.splice(Number(b.dataset.bonusRemove),1);saveState();renderStudent(sid,uid)})}
function bindQuickAttendance(c,u){if(!u)return;
 view.querySelectorAll('[data-present]').forEach(el=>el.onchange=()=>{const r=getRecord(el.dataset.present,u.id);r.present=el.checked;if(r.present){r.absent=false;r.absenceOverride='';r.arrive='';r.leave='';r.arriveReason='';r.leaveReason=''}saveState();render()});
 view.querySelectorAll('[data-absent]').forEach(el=>el.onchange=()=>{const r=getRecord(el.dataset.absent,u.id);r.absent=el.checked;if(r.absent){r.present=false;r.absenceOverride='';r.arrive='';r.leave='';r.arriveReason='';r.leaveReason=''}saveState();render()});
 view.querySelectorAll('[data-arrive]').forEach(i=>i.onchange=()=>{const r=getRecord(i.dataset.arrive,u.id);r.arrive=i.value;r.absent=false;r.present=false;saveState();render()});view.querySelectorAll('[data-leave]').forEach(i=>i.onchange=()=>{const r=getRecord(i.dataset.leave,u.id);r.leave=i.value;r.absent=false;r.present=false;saveState();render()});for(const [attr,key] of [['data-arrive-reason','arriveReason'],['data-leave-reason','leaveReason']])view.querySelectorAll('['+attr+']').forEach(i=>i.oninput=()=>{const r=getRecord(i.getAttribute(attr),u.id);r[key]=i.value;saveState()})}
function bindStudentLinks(){view.querySelectorAll('[data-student]').forEach(x=>x.onclick=()=>{route={type:'student',studentId:x.dataset.student,unitId:x.dataset.unit||undefined};render()})}

// V8.0.21: group-local navigation in the order of the group overview.
function studentNeighbours821(s){const list=groupStudents(s.classId,s.groupId),i=list.findIndex(x=>x.id===s.id);return {previous:i>0?list[i-1]:null,next:i>=0&&i<list.length-1?list[i+1]:null,index:i+1,total:list.length}}
function studentNavigation821(s){const n=studentNeighbours821(s);return `<div class="student-navigation-spacer821"><nav class="student-navigation821" aria-label="Schüler der Gruppe wechseln"><button class="btn secondary" type="button" id="previousStudent821" ${n.previous?'':'disabled'} title="${escapeHtml(n.previous?.name||'Erster Schüler')}">← Vorheriger</button><div class="student-navigation-name821"><b>${escapeHtml(s.name)}</b><small>${n.index} / ${n.total}</small></div><button class="btn" type="button" id="nextStudent821" ${n.next?'':'disabled'} title="${escapeHtml(n.next?.name||'Letzter Schüler')}">Nächster →</button></nav></div>`}
function studentRoute821(s,unitId,direction){const n=studentNeighbours821(s),target=direction<0?n.previous:n.next;if(!target)return null;return {type:'student',studentId:target.id,classId:target.classId,groupId:target.groupId,unitId:unitId||undefined}}
function bindStudentNavigation821(s,unitId){const go=direction=>{const next=studentRoute821(s,unitId,direction);if(!next)return;document.activeElement?.blur?.();route=next;render()};for(const [id,direction] of [['previousStudent821',-1],['nextStudent821',1]]){const button=document.getElementById(id);button.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault()};button.onclick=()=>go(direction)}}
function studentGrade821(s){return assessmentForUnits825(cls(s.classId),s,classUnits(s.classId,s.groupId)).grade}
function studentGradeHtml821(s){const d=studentGrade821(s),fmt=v=>v==null?'–':v.toLocaleString('de-AT',{maximumFractionDigits:2});return `<div class="big">${gradeFor(s.classId,d.average)}</div><div class="label">Note · inkl. Zusatzpunkte</div><div class="small">${fmt(d.average)} / 10 Punkte</div>`}
function refreshStudentGrade821(sid){const el=document.getElementById('studentGrade821'),s=student(sid);if(el&&s&&route.type==='student'&&route.studentId===sid)el.innerHTML=studentGradeHtml821(s)}
function renderStudent(sid,unitId){const s=student(sid),c=cls(s?.classId);if(!s||!c)return;const u=classUnits(c.id,s.groupId).find(x=>x.id===unitId)||currentUnit(c.id,s.groupId),r=u?getRecord(s.id,u.id):null,miss=r?calcMissedUE(c,r,s.id,u?.id):0;if(route.type==='student'&&route.studentId===sid){route.classId=c.id;route.groupId=s.groupId;route.unitId=u?.id}view.innerHTML=`<div class="view-header"><div><h2>${escapeHtml(s.name)}</h2><div class="sub">${escapeHtml(c.code)} · ${escapeHtml(c.groups.find(g=>g.id===s.groupId)?.name||'')}</div></div><div class="toolbar"><button class="btn secondary" id="backBtn">Zurück</button><button class="btn danger" id="delStudent">Schüler löschen</button></div></div><div class="detail-head"><div class="profile-photo-box">${s.photo?`<img class="detail-avatar" id="profilePhoto" src="${s.photo}">`:`<div class="detail-avatar avatar placeholder" id="profilePhoto">${initials(s.name)}</div>`}<div class="photo-actions"><button class="btn secondary" id="setProfilePhoto">${s.photo?'Foto ersetzen':'Foto zuweisen'}</button>${s.photo?'<button class="btn danger" id="removeProfilePhoto">Foto löschen</button>':''}</div></div><div><div class="stat-cards"><div class="stat-card" id="studentGrade821">${studentGradeHtml821(s)}</div><div class="stat-card"><div class="big">${totalAbsence(s.id).toFixed(1)}</div><div class="label">Fehlstunden (UE)</div></div></div></div></div><div class="section-card"><div class="unit-bar"><b>Einheit:</b><select id="studentUnit">${classUnits(c.id,s.groupId).map(x=>`<option value="${x.id}" ${u&&x.id===u.id?'selected':''}>SW ${schoolWeek(x.date)} · ${fmtDate(x.date)} · ${escapeHtml(x.topic)}</option>`).join('')}</select></div></div>${u?`<div class="section-card"><h3>SW ${schoolWeek(u.date)} · ${fmtDate(u.date)}</h3><div class="form-grid"><div class="field"><label>Globaler Stoff</label><input value="${escapeHtml(u.topic)}" disabled></div><div class="field"><label>Individueller Stoff / Abweichung</label><input id="topicOverride" value="${escapeHtml(r.topicOverride||'')}" placeholder="leer = globaler Stoff"></div><div class="field"><label>kommt (Uhrzeit)</label><input ${r.present!==false?'disabled':''} id="arrive" type="time" step="300" value="${r.arrive||''}"><input id="arriveReason" ${r.present!==false?'disabled':''} type="text" value="${escapeHtml(r.arriveReason||'')}" placeholder="Begründung (optional)"></div><div class="field"><label>geht (Uhrzeit)</label><input ${r.present!==false?'disabled':''} id="leave" type="time" step="300" value="${r.leave||''}"><input id="leaveReason" ${r.present!==false?'disabled':''} type="text" value="${escapeHtml(r.leaveReason||'')}" placeholder="Begründung (optional)"></div><div class="field"><label>Fehlstunden automatisch</label><input value="${miss.toFixed(1)} UE" disabled></div><div class="field"><label>Manuelle Fehlstunden (optional)</label><input id="absenceOverride" ${r.present!==false?'disabled':''} type="number" step="0.1" min="0" value="${r.absenceOverride??''}" placeholder="leer = automatisch"></div></div><label class="inline-check"><input id="present" type="checkbox" ${r.present!==false&&!r.absent?'checked':''}> Anwesend (Fehlstunden deaktiviert)</label><label class="inline-check"><input id="absent" type="checkbox" ${r.absent?'checked':''}> ganzer Tag abwesend</label>${tagEditor(s.id,u.id,r,c.id)}</div>`:''}<div class="section-card"><h3>Förderung / Entwicklung</h3><div class="form-grid"><div class="field"><label>Stärken</label><textarea id="strengths">${escapeHtml(s.strengths||'')}</textarea></div><div class="field"><label>Förderbedarf</label><textarea id="supportNeed">${escapeHtml(s.supportNeed||'')}</textarea></div><div class="field"><label>Förderziel</label><textarea id="supportGoal">${escapeHtml(s.supportGoal||'')}</textarea></div><div class="field"><label>Allgemeine Notizen</label><textarea id="studentNotes">${escapeHtml(s.notes||'')}</textarea></div></div></div>${studentNavigation821(s)}`;
 bindStudentNavigation821(s,u?.id);
 document.getElementById('backBtn').onclick=()=>{route={type:'group',classId:c.id,groupId:s.groupId,unitId:u?.id};render()};document.getElementById('delStudent').onclick=()=>confirmDeleteStudent(s.id);document.getElementById('profilePhoto').onclick=()=>pickPhoto({studentId:s.id});document.getElementById('setProfilePhoto').onclick=()=>pickPhoto({studentId:s.id});const rp=document.getElementById('removeProfilePhoto');if(rp)rp.onclick=()=>{if(confirm('Profilfoto dieses Schülers löschen?')){s.photo='';saveState();renderStudent(s.id,u?.id)}};document.getElementById('studentUnit').onchange=e=>{route.unitId=e.target.value;renderStudent(s.id,e.target.value)};bindRatings();if(u){bindTagEditor(s.id,u.id); view.querySelectorAll('[data-rating-note]').forEach(el=>{el.oninput=()=>{const rr=getRecord(s.id,u.id);rr.ratingNotes=rr.ratingNotes||{};rr.ratingNotes[el.dataset.ratingNote]=el.value;saveState()}});['topicOverride','arrive','leave','absenceOverride'].forEach(id=>{document.getElementById(id).onchange=()=>{const rr=getRecord(s.id,u.id);rr[id]=document.getElementById(id).value;saveState();renderStudent(s.id,u.id)}});['arriveReason','leaveReason'].forEach(id=>{document.getElementById(id).oninput=e=>{const rr=getRecord(s.id,u.id);rr[id]=e.target.value;saveState()}});document.getElementById('present').onchange=e=>{r.present=e.target.checked;if(r.present){r.absent=false;r.absenceOverride='';r.arrive='';r.leave='';r.arriveReason='';r.leaveReason=''}saveState();renderStudent(s.id,u.id)};document.getElementById('absent').onchange=e=>{r.absent=e.target.checked;if(r.absent)r.present=false;if(r.absent){r.absenceOverride='';r.arrive='';r.leave=''}saveState();renderStudent(s.id,u.id)};view.querySelectorAll('[data-add-rating-photo]').forEach(b=>b.onclick=()=>pickPhoto({studentId:s.id,unitId:u.id,type:'rating',rubric:b.dataset.addRatingPhoto}));view.querySelectorAll('[data-open-rating-photo]').forEach(img=>img.onclick=()=>openImageModal(img.src));view.querySelectorAll('[data-remove-rating-photo]').forEach(b=>b.onclick=()=>{const rr=getRecord(s.id,u.id),arr=rr.ratingPhotos?.[b.dataset.removeRatingPhoto]||[];if(confirm('Bewertungsfoto entfernen?')){arr.splice(Number(b.dataset.photoIndex),1);saveState();renderStudent(s.id,u.id)}});view.querySelectorAll('[data-remove-rating-pdf]').forEach(b=>b.onclick=()=>{const rr=getRecord(s.id,u.id),arr=rr.ratingDocuments?.[b.dataset.removeRatingPdf]||[];if(confirm('PDF entfernen?')){arr.splice(Number(b.dataset.pdfIndex),1);saveState();renderStudent(s.id,u.id)}});view.querySelectorAll('[data-remove-work-pdf]').forEach(b=>b.onclick=()=>{const rr=getRecord(s.id,u.id);if(confirm('PDF entfernen?')){rr.workDocuments.splice(Number(b.dataset.removeWorkPdf),1);saveState();renderStudent(s.id,u.id)}});const awp=document.getElementById('addWorkPhoto');if(awp)awp.onclick=()=>pickPhoto({studentId:s.id,unitId:u.id,type:'work'});document.querySelectorAll('[data-work-photo]').forEach(img=>img.onclick=()=>openImageModal(img.src));document.querySelectorAll('[data-remove-work-photo]').forEach(btn=>btn.onclick=()=>removeWorkPhoto(s.id,u.id,Number(btn.dataset.removeWorkPhoto)));}['strengths','supportNeed','supportGoal','studentNotes'].forEach(id=>document.getElementById(id).oninput=()=>{if(id==='studentNotes')s.notes=document.getElementById(id).value;else s[id]=document.getElementById(id).value;saveState()})}

function renderCurriculum(cid){const c=cls(cid),items=state.curriculum[cid]||[],units=classUnits(cid),assigned=items.filter(x=>x.unitId).length;state.curriculum[cid]=items;view.innerHTML=`<div class="view-header"><div><h2>Gesamtstoff · ${escapeHtml(c.code)}</h2><div class="sub">Stoff laden, automatisch auf Ausbildungsblöcke verteilen oder manuell zuordnen</div></div><div class="toolbar"><button class="btn secondary" id="backClass">Klasse</button><button class="btn" id="importCurr">Datei laden</button><button class="btn" id="pasteCurr">Text einfügen</button><button class="btn" id="addCurr">+ Stoffpunkt</button><button class="btn" id="autoCurr">Automatisch verteilen</button><button class="btn secondary" id="clearCurr">Zuordnung leeren</button></div></div><div class="section-card"><div class="kpi-line"><span class="pill">${items.length} Stoffpunkte</span><span class="pill">${assigned} zugeordnet</span><span class="pill">${units.length} Ausbildungsblöcke</span><span class="pill">${scheduleUE(c.scheduleKey).toFixed(0)} UE je Block</span></div><div class="progress" style="margin-top:10px"><span style="width:${items.length?assigned/items.length*100:0}%"></span></div></div><div class="section-card"><div class="curriculum-row"><b>Stoffpunkt</b><b>UE</b><b>Ausbildungsblock</b><b></b></div>${items.length?items.map(i=>`<div class="curriculum-row" data-ci="${i.id}"><input data-title="${i.id}" value="${escapeHtml(i.title)}"><input data-ue="${i.id}" type="number" min="0.5" step="0.5" value="${i.ue||1}"><select data-unit="${i.id}"><option value="">nicht zugeordnet</option>${units.map(u=>`<option value="${u.id}" ${i.unitId===u.id?'selected':''}>SW ${schoolWeek(u.date)} · ${fmtDate(u.date)}</option>`).join('')}</select><button class="btn danger" data-del="${i.id}">Löschen</button></div>`).join(''):'<p class="muted">Noch kein Gesamtstoff vorhanden.</p>'}</div><div class="section-card"><h3>Ausbildungsblöcke</h3>${units.map(u=>{const its=items.filter(i=>i.unitId===u.id);return `<div class="schedule-block"><div><b>SW ${schoolWeek(u.date)} · ${fmtDate(u.date)}</b><div class="small">${escapeHtml(u.topic||'')}</div></div><div>${its.reduce((a,i)=>a+Number(i.ue||1),0).toFixed(1)} / ${scheduleUE(c.scheduleKey).toFixed(1)} UE</div></div>`}).join('')}</div>`;
 document.getElementById('backClass').onclick=()=>{route={type:'class',classId:cid};render()};document.getElementById('importCurr').onclick=()=>{activeCurriculumClassId=cid;document.getElementById('curriculumImport').click()};document.getElementById('pasteCurr').onclick=()=>pasteCurriculumDialog(cid);document.getElementById('addCurr').onclick=()=>{items.push({id:uid('cur'),title:'Neuer Stoffpunkt',ue:1,notes:'',unitId:''});saveState();renderCurriculum(cid)};document.getElementById('autoCurr').onclick=()=>autoDistributeCurriculum(cid);document.getElementById('clearCurr').onclick=()=>{items.forEach(i=>i.unitId='');rebuildUnitTopics(cid);saveState();renderCurriculum(cid)};view.querySelectorAll('[data-title]').forEach(x=>x.onchange=()=>{items.find(i=>i.id===x.dataset.title).title=x.value;rebuildUnitTopics(cid);saveState()});view.querySelectorAll('[data-ue]').forEach(x=>x.onchange=()=>{items.find(i=>i.id===x.dataset.ue).ue=Number(x.value)||1;saveState();renderCurriculum(cid)});view.querySelectorAll('[data-unit]').forEach(x=>x.onchange=()=>{items.find(i=>i.id===x.dataset.unit).unitId=x.value;rebuildUnitTopics(cid);saveState();renderCurriculum(cid)});view.querySelectorAll('[data-del]').forEach(x=>x.onclick=()=>{state.curriculum[cid]=items.filter(i=>i.id!==x.dataset.del);rebuildUnitTopics(cid);saveState();renderCurriculum(cid)})}
function rebuildUnitTopics(cid){const items=state.curriculum[cid]||[];classUnits(cid).forEach(u=>{const titles=items.filter(i=>i.unitId===u.id).map(i=>i.title.trim()).filter(Boolean);if(titles.length)u.topic=titles.join(' · ')})}
function autoDistributeCurriculum(cid){const c=cls(cid),items=state.curriculum[cid]||[],units=classUnits(cid);if(!units.length){alert('Bitte zuerst Unterrichtseinheiten anlegen.');return}const cap=scheduleUE(c.scheduleKey);let ix=0,used=0;items.forEach(i=>{let need=Math.max(.5,Number(i.ue)||1);if(ix>=units.length){i.unitId='';return}if(used>0&&used+need>cap){ix++;used=0}if(ix>=units.length){i.unitId='';return}i.unitId=units[ix].id;used+=need;if(used>=cap){ix++;used=0}});rebuildUnitTopics(cid);saveState();renderCurriculum(cid)}
function pasteCurriculumDialog(cid){openModal(`<h2>Gesamtstoff einfügen</h2><p>Eine Zeile = ein Stoffpunkt. Optional kann am Zeilenende <b>; UE</b> angegeben werden, z. B. <code>Gerades Eckblatt; 3</code>.</p><div class="field"><label>Stoff</label><textarea id="currText" style="min-height:280px"></textarea></div><div class="modal-actions"><button class="btn secondary" onclick="document.getElementById('modal').close()">Abbrechen</button><button class="btn" id="currSave">Übernehmen</button></div>`);document.getElementById('currSave').onclick=()=>{const arr=document.getElementById('currText').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);state.curriculum[cid]=(state.curriculum[cid]||[]).concat(arr.map(line=>{const p=line.split(';');return{id:uid('cur'),title:p[0].trim(),ue:Number((p[1]||'1').replace(',','.'))||1,notes:'',unitId:''}}));saveState();closeModal();renderCurriculum(cid)}}
async function importCurriculumFile(file){const cid=activeCurriculumClassId;if(!cid)return;const text=await file.text();let items=[];if(file.name.toLowerCase().endsWith('.json')){const data=JSON.parse(text);items=(Array.isArray(data)?data:data.items||[]).map(x=>({id:uid('cur'),title:x.title||x.thema||x.stoff||'',ue:Number(x.ue||x.stunden||1)||1,notes:x.notes||x.notiz||'',unitId:''})).filter(x=>x.title)}else if(file.name.toLowerCase().endsWith('.csv')){const lines=text.split(/\r?\n/).filter(Boolean),delim=lines[0].includes(';')?';':',';const head=lines.shift().split(delim).map(x=>x.trim().toLowerCase());items=lines.map(line=>{const p=line.split(delim).map(x=>x.trim().replace(/^"|"$/g,'')),o={};head.forEach((h,i)=>o[h]=p[i]||'');return{id:uid('cur'),title:o.thema||o.stoff||o.topic||o.titel||p[0],ue:Number((o.ue||o.stunden||o.hours||'1').replace(',','.'))||1,notes:o.notiz||o.notes||'',unitId:''}}).filter(x=>x.title)}else{items=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(x=>({id:uid('cur'),title:x,ue:1,notes:'',unitId:''}))}state.curriculum[cid]=(state.curriculum[cid]||[]).concat(items);saveState();renderCurriculum(cid);alert(`${items.length} Stoffpunkte geladen.`)}

function unitTeacherNames(){
 const settings=state.settings||{};
 const names=[settings.teacherName||'Josef Kaiser',...(settings.teacherRoster||[])];
 return [...new Set(names.map(x=>String(x||'').trim()).filter(Boolean))];
}
function unitTeacherLabel(u){return (u?.teacherName||state.settings?.teacherName||'Josef Kaiser').trim()||'Josef Kaiser'}
function unitDialog(cid,unitId,gid){
 const u=state.units.find(x=>x.id===unitId);if(u&&u.groupId!==gid)return alert('Diese Einheit gehört zu einer anderen Gruppe.');
 const returningOverview=route.type==='unitOverview';
 const teacherOptions=unitTeacherNames();
 const chosenTeacher=u?unitTeacherLabel(u):(cls(cid)?.groups.find(g=>g.id===gid)?.block?.teacherName||unitTeacherLabel(u));
 if(!teacherOptions.includes(chosenTeacher))teacherOptions.push(chosenTeacher);
 const teacherMarkup=`<div class="field"><label for="mUnitTeacher">Lehrperson (hauptverantwortlich)</label><select id="mUnitTeacher">${teacherOptions.map(n=>`<option value="${escapeHtml(n)}" ${n===chosenTeacher?'selected':''}>${escapeHtml(n)}</option>`).join('')}</select><button type="button" class="btn secondary" id="mAddUnitTeacher" style="margin-top:6px">+ Lehrperson hinzufügen</button></div>`;

 // Existing links are keyed by the stable unit ID. Never recreate them when editing.
 const existingLinks=u?(state.unitLinks?.[u.id]||[]):[];
 const assignedMarkup=u?`<div class="section-card" id="mExistingMaterials"><b>Bereits zugewiesene Unterlagen (${existingLinks.length})</b>${existingLinks.length?existingLinks.map((link,i)=>{const doc=(state.library||[]).find(d=>d.id===link.docId);return `<div class="schedule-block"><div><b>${escapeHtml(doc?.name||'Datei nicht im Verzeichnis gefunden')}</b><div class="small">${escapeHtml(link.pages?'Seiten: '+link.pages:'Gesamtes Dokument')}${link.notes?' · '+escapeHtml(link.notes):''}</div></div><button type="button" class="btn secondary" data-existing-material="${i}" ${doc?'':'disabled'}>Öffnen</button></div>`}).join(''):'<div class="small">Noch keine Unterlagen zugewiesen.</div>'}</div>`:'';
 openModal(`<h2>${u?'Einheit bearbeiten':'Einheit anlegen'}</h2><div class="field"><label>Von anderer Einheit kopieren</label><select id="mCopyExisting"><option value="">Quelle auswählen</option>${state.units.filter(x=>!x.archived&&x.id!==unitId&&cls(x.classId)?.yearId===cls(cid)?.yearId).map(x=>`<option value="${escapeHtml(x.id)}">${escapeHtml(cls(x.classId)?.code||'')} · ${fmtDate(x.date)} · ${escapeHtml(x.topic||'')}</option>`).join('')}</select><button class="btn secondary" id="mCopyApply">Inhalte übernehmen</button></div><div class="form-grid"><div class="field"><label>Datum</label><input id="mDate" type="date" value="${u?.date||new Date().toISOString().slice(0,10)}"></div><div class="field"><label>Globaler Stoff</label><input id="mTopic" value="${escapeHtml(u?.topic||'')}"></div>${teacherMarkup}<div class="field"><label class="inline-check"><input type="checkbox" id="mSubstitution" ${u?.isSubstitution?'checked':''}> Suppliereinheit</label></div><div class="field"><label>Faktor Zusatzpunkte (Bewertung dieser Einheit)</label><input id="mUnitBonusFactor" type="number" min="0" step="0.1" value="${escapeHtml(String(u?.bonusFactor??state.settings?.bonusFactor??1))}"></div><div class="field"><label>Meine Ankunft</label><input id="mTeacherArrive" type="time" value="${u?.teacherArrive||''}"></div><div class="field"><label>Mein Ende</label><input id="mTeacherLeave" type="time" value="${u?.teacherLeave||''}"></div></div><div class="field"><label for="mNotes">Notiz</label><div class="toolbar" style="margin:5px 0"><button type="button" class="btn secondary" id="mNotesBullet" title="Aufzählungszeichen einfügen">• Aufzählung</button><span class="small" id="mNotesSaveStatus" aria-live="polite">${u?'Änderungen werden automatisch gespeichert':'Neue Einheit mit Speichern anlegen'}</span></div><textarea id="mNotes" rows="5" style="white-space:pre-wrap">${escapeHtml(u?.notes||'')}</textarea></div><div class="field"><label><input type="checkbox" id="mShowNotes" ${u?.showNotesInOverview?'checked':''}> Notiz in der Gruppenübersicht anzeigen</label></div><div class="field"><label>Abweichende Unterrichtszeiten nur für diese Einheit (optional)</label><label><input type="checkbox" id="mUnitCustomTime" ${u?.scheduleBlocks?'checked':''}> Individuelle Zeitblöcke</label><div id="unitTimeEditor" style="display:${u?.scheduleBlocks?'block':'none'}">${timeBlockEditor(u?.scheduleBlocks||classSchedule(cls(cid)).blocks,'unitTimeBlocks')}</div></div>${assignedMarkup}${u?`<div class="modal-actions"><button class="btn secondary" id="mUnitMaterials">Speichern und Skriptseiten / Fotos / Skizzen öffnen</button><button class="btn" id="mBbptImport829">Speichern und PAULIX importieren</button></div>`:''}<div class="modal-actions"><button class="btn secondary" onclick="document.getElementById('modal').close()">Abbrechen</button><button class="btn" id="mSave">Speichern</button></div>`);
 document.getElementById('mAddUnitTeacher').onclick=()=>{
  const name=prompt('Name der weiteren Lehrperson:');
  if(name===null)return;
  const trimmed=name.trim();
  if(!trimmed)return;
  if(trimmed.length>120)return alert('Name zu lang (maximal 120 Zeichen).');
  state.settings=state.settings||{};
  const roster=unitTeacherNames();
  if(!roster.includes(trimmed))state.settings.teacherRoster=[...(state.settings.teacherRoster||[]),trimmed];
  const select=document.getElementById('mUnitTeacher');
  if(![...select.options].some(o=>o.value===trimmed))select.add(new Option(trimmed,trimmed));
  select.value=trimmed;
  saveState();
 };
 // Existing unit notes are updated immediately in memory and saved on every edit,
 // even when the modal is closed using X, Escape, or the footer button.
 let copiedSource=null;
 document.getElementById('mCopyApply').onclick=()=>{const source=state.units.find(x=>x.id===document.getElementById('mCopyExisting').value);if(!source)return alert('Quelle auswählen.');if(!confirm('Stoff, Notiz, Zeitblöcke und Unterlagen übernehmen? Schülerdaten bleiben unverändert.'))return;copiedSource=source;document.getElementById('mTopic').value=source.topic||'';document.getElementById('mNotes').value=source.notes||'';document.getElementById('mShowNotes').checked=!!source.showNotesInOverview;document.getElementById('mUnitCustomTime').checked=!!source.scheduleBlocks;document.getElementById('unitTimeEditor').innerHTML=timeBlockEditor(source.scheduleBlocks||classSchedule(cls(cid)).blocks,'unitTimeBlocks');document.getElementById('unitTimeEditor').style.display=source.scheduleBlocks?'block':'none';bindBlockEditor('unitTimeBlocks');};
 const noteField=document.getElementById('mNotes');
 const noteStatus=document.getElementById('mNotesSaveStatus');
 let noteSaveDelay;
 function persistUnitNote(){
  if(!u)return;
  clearTimeout(noteSaveDelay);
  if(u.notes!==noteField.value){u.notes=noteField.value;saveState()}
  noteStatus.textContent='Notiz gespeichert (lokal; OneDrive-Abgleich ausstehend)';
 }
 if(u){
  noteField.addEventListener('input',()=>{
   u.notes=noteField.value;saveState();
   noteStatus.textContent='Notiz wird gespeichert …';
   clearTimeout(noteSaveDelay);
   noteSaveDelay=setTimeout(()=>{saveState();noteStatus.textContent='Notiz gespeichert (lokal; OneDrive-Abgleich ausstehend)'},350);
  });
  noteField.addEventListener('blur',persistUnitNote);
  modal.addEventListener('close',()=>{clearTimeout(noteSaveDelay);if(u.notes!==noteField.value){u.notes=noteField.value;saveState()}},{once:true});
 }
 document.getElementById('mNotesBullet').onclick=()=>{
  const start=noteField.selectionStart,end=noteField.selectionEnd,value=noteField.value;
  const lineStart=value.lastIndexOf('\n',Math.max(0,start-1))+1;
  const prefix=value.slice(lineStart,start);
  const bullet=/^\s*[•-]\s/.test(prefix)?'':'• ';
  noteField.setRangeText(bullet,start,end,'end');
  noteField.focus();noteField.dispatchEvent(new Event('input',{bubbles:true}));
 };
 noteField.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.shiftKey)return;
  const value=noteField.value,pos=noteField.selectionStart;
  const line=value.slice(value.lastIndexOf('\n',Math.max(0,pos-1))+1,pos);
  if(!/^\s*•\s/.test(line))return;
  e.preventDefault();
  const insert=line.trim()==='•'?'\n':'\n• ';
  noteField.setRangeText(insert,noteField.selectionStart,noteField.selectionEnd,'end');
  noteField.dispatchEvent(new Event('input',{bubbles:true}));
 });
 bindBlockEditor('unitTimeBlocks');document.getElementById('mUnitCustomTime').onchange=e=>document.getElementById('unitTimeEditor').style.display=e.target.checked?'block':'none';
 function commit(openMaterials=false){
  const date=document.getElementById('mDate').value;
  if(!date)return alert('Bitte ein gültiges Datum auswählen.');
  const unitFactor=Number(document.getElementById('mUnitBonusFactor').value);if(!Number.isFinite(unitFactor)||unitFactor<0)return alert('Bitte einen gültigen Zusatzpunkte-Faktor eingeben.');
  const data={bonusFactor:unitFactor,date,topic:document.getElementById('mTopic').value.trim()||'Einheit',notes:document.getElementById('mNotes').value,dashboardPin808:!!document.getElementById('dashboardPin808')?.checked,showNotesInOverview:document.getElementById('mShowNotes').checked,isSubstitution:document.getElementById('mSubstitution').checked,substitutionFor:document.getElementById('subFor807')?.value||'',teacherName:document.getElementById('mUnitTeacher').value,teacherArrive:document.getElementById('mTeacherArrive').value,teacherLeave:document.getElementById('mTeacherLeave').value};
  if(document.getElementById('mUnitCustomTime').checked){const b=readBlockEditor('unitTimeBlocks');if(!validBlocks(b))return alert('Ungültige Unterrichtszeiten');data.scheduleBlocks=b}else data.scheduleBlocks=null;
  let target=u;if(target)Object.assign(target,data);else{target={id:uid('unit'),classId:cid,groupId:gid,...data};state.units.push(target)}
  if(copiedSource){state.unitLinks||={};state.unitLinks[target.id]=JSON.parse(JSON.stringify(state.unitLinks[copiedSource.id]||[]));}
  // Keep unit ID stable: state.unitLinks and PDF page annotations are keyed by this ID.
  saveState();closeModal();
  if(openMaterials){route={type:'group',classId:cid,groupId:gid,unitId:target.id};render();if(openMaterials==='bbpt')bbptImport829(cid,target.id);else mediaUnitDialog(cid,target.id);return}
  route=returningOverview?{type:'unitOverview',classId:cid,groupId:gid}:{type:'group',classId:cid,groupId:gid,unitId:target.id};render();
 }
 document.getElementById('mSave').onclick=()=>commit(false);
 if(u){document.getElementById('mUnitMaterials').onclick=()=>commit(true);document.getElementById('mBbptImport829').onclick=()=>commit('bbpt');}
 if(u)document.querySelectorAll('[data-existing-material]').forEach(button=>button.onclick=()=>{
  // Save edits before opening a file, so neither changes nor page assignments are lost.
  const link=existingLinks[Number(button.dataset.existingMaterial)];
  const doc=(state.library||[]).find(d=>d.id===link?.docId);
  if(!doc)return alert('Die Datei ist derzeit nicht im Verzeichnis verfügbar. Bitte OneDrive-Dateien einlesen.');
  const date=document.getElementById('mDate').value;
  if(!date)return alert('Bitte ein gültiges Datum auswählen.');
  const unitFactor=Number(document.getElementById('mUnitBonusFactor').value);if(!Number.isFinite(unitFactor)||unitFactor<0)return alert('Bitte einen gültigen Zusatzpunkte-Faktor eingeben.');
  const changes={bonusFactor:unitFactor,date,topic:document.getElementById('mTopic').value.trim()||'Einheit',notes:document.getElementById('mNotes').value,dashboardPin808:!!document.getElementById('dashboardPin808')?.checked,showNotesInOverview:document.getElementById('mShowNotes').checked,isSubstitution:document.getElementById('mSubstitution').checked,substitutionFor:document.getElementById('subFor807')?.value||'',teacherName:document.getElementById('mUnitTeacher').value,teacherArrive:document.getElementById('mTeacherArrive').value,teacherLeave:document.getElementById('mTeacherLeave').value};
  if(document.getElementById('mUnitCustomTime').checked){const blocks=readBlockEditor('unitTimeBlocks');if(!validBlocks(blocks))return alert('Ungültige Unterrichtszeiten');changes.scheduleBlocks=blocks}else changes.scheduleBlocks=null;
  Object.assign(u,changes);saveState();
  openLibraryFile(doc);
 });
}
function renderUnitOverview(cid,gid){
 const c=cls(cid),g=c?.groups.find(x=>x.id===gid);if(!c||!g)return;
 const units=classUnits(cid,gid);
 view.innerHTML=`<div class="view-header"><div><h2>Einheitenübersicht · ${escapeHtml(c.code)} / ${escapeHtml(g.name)}</h2><div class="sub">${units.length} aktive Einheiten · Mehrfachauswahl für gemeinsame Änderungen</div></div><div class="toolbar"><button class="btn secondary" id="uoBack">Zur Gruppe</button><button class="btn" id="uoAdd">+ Einheit</button><button class="btn secondary" id="uoCopy">Aus Gruppe kopieren</button></div></div><div class="section-card"><div class="toolbar" style="flex-wrap:wrap"><label><input type="checkbox" id="uoAll"> Alle auswählen</label><button class="btn secondary" id="uoBatch" disabled>Ausgewählte bearbeiten</button><button class="btn danger" id="uoDelete" disabled>Ausgewählte löschen</button><button class="btn secondary" id="uoArchive">Archiv</button></div><div class="table-wrap"><table><thead><tr><th>Auswahl</th><th>Datum</th><th>Stoff</th><th>Lehrperson</th><th>Notiz</th><th>PDF-Seiten / Dateien</th><th>Aktion</th></tr></thead><tbody>${units.map(u=>`<tr><td><input type="checkbox" data-uo-select="${u.id}" aria-label="Einheit auswählen"></td><td>${fmtDate(u.date)}</td><td>${escapeHtml(u.topic||'')}</td><td>${escapeHtml(unitTeacherLabel(u))}</td><td>${escapeHtml(u.notes||'').slice(0,100)}</td><td>${(state.unitLinks?.[u.id]||[]).length} Zuordnung(en)</td><td><button class="btn secondary" data-uo-edit="${u.id}">Bearbeiten</button> <button class="btn secondary" data-uo-open="${u.id}">Öffnen</button></td></tr>`).join('')}</tbody></table></div></div>`;
 const selected=()=>[...view.querySelectorAll('[data-uo-select]:checked')].map(x=>x.dataset.uoSelect);
 const refresh=()=>{const n=selected().length;view.querySelector('#uoBatch').disabled=!n;view.querySelector('#uoDelete').disabled=!n};
 view.querySelector('#uoBack').onclick=()=>{route={type:'group',classId:cid,groupId:gid};render()};
 view.querySelector('#uoAdd').onclick=()=>unitDialog(cid,null,gid);
 view.querySelector('#uoCopy').onclick=()=>copyUnitDialog(cid,gid);
 view.querySelector('#uoArchive').onclick=()=>archivedUnitsDialog(cid,gid);
 view.querySelector('#uoAll').onchange=e=>{view.querySelectorAll('[data-uo-select]').forEach(x=>x.checked=e.target.checked);refresh()};
 view.querySelectorAll('[data-uo-select]').forEach(x=>x.onchange=refresh);
 view.querySelectorAll('[data-uo-edit]').forEach(x=>x.onclick=()=>unitDialog(cid,x.dataset.uoEdit,gid));
 view.querySelectorAll('[data-uo-open]').forEach(x=>x.onclick=()=>{route={type:'group',classId:cid,groupId:gid,unitId:x.dataset.uoOpen};render()});
 view.querySelector('#uoBatch').onclick=()=>batchUnitDialog(cid,gid,selected());
 view.querySelector('#uoDelete').onclick=()=>batchDeleteUnits(cid,gid,selected());
}
function batchUnitDialog(cid,gid,ids){
 if(!ids.length)return;
 openModal(`<h2>${ids.length} Einheiten gemeinsam bearbeiten</h2><p>Nur aktivierte Felder werden geändert. PDF-Seitenzuweisungen, Bewertungen und Anwesenheiten bleiben unverändert.</p><div class="field"><label><input type="checkbox" id="buTopicOn"> Stoff ändern</label><input id="buTopic" placeholder="Neuer Stoff"></div><div class="field"><label><input type="checkbox" id="buNotesOn"> Notiz ändern</label><textarea id="buNotes"></textarea></div><div class="field"><label><input type="checkbox" id="buVisibleOn"> Anzeige der Notizen ändern</label><label><input type="checkbox" id="buVisible"> Notiz in Übersicht anzeigen</label></div><div class="modal-actions"><button class="btn secondary" onclick="closeModal()">Abbrechen</button><button class="btn" id="buSave">Änderungen speichern</button></div>`);
 document.getElementById('buSave').onclick=()=>{
  const changeTopic=document.getElementById('buTopicOn').checked,changeNotes=document.getElementById('buNotesOn').checked,changeVisible=document.getElementById('buVisibleOn').checked;
  if(!changeTopic&&!changeNotes&&!changeVisible)return alert('Bitte mindestens ein Feld zur Änderung auswählen.');
  const topic=document.getElementById('buTopic').value.trim(),notes=document.getElementById('buNotes').value,visible=document.getElementById('buVisible').checked;
  if(changeTopic&&!topic)return alert('Bitte einen Stoff eingeben.');
  ids.forEach(id=>{const u=state.units.find(x=>x.id===id&&x.classId===cid&&x.groupId===gid&&!x.archived);if(!u)return;if(changeTopic)u.topic=topic;if(changeNotes)u.notes=notes;if(changeVisible)u.showNotesInOverview=visible});
  saveState();closeModal();renderUnitOverview(cid,gid);
 };
}
function batchDeleteUnits(cid,gid,ids){
 const units=ids.map(id=>state.units.find(x=>x.id===id&&x.classId===cid&&x.groupId===gid&&!x.archived)).filter(Boolean);if(!units.length)return;
 const protectedUnits=units.filter(unitHasData),plain=units.filter(u=>!unitHasData(u));
 if(protectedUnits.length){
  openModal(`<h2>${units.length} Einheiten entfernen</h2><div class="notice">${protectedUnits.length} Einheiten enthalten Schülerdaten, PDF-Seitenzuweisungen oder andere Einträge. Archivieren wird empfohlen.</div><div class="modal-actions"><button class="btn secondary" onclick="closeModal()">Abbrechen</button><button class="btn" id="bdArchive">Alle archivieren</button><button class="btn danger" id="bdDelete">Endgültig löschen …</button></div>`);
  document.getElementById('bdArchive').onclick=()=>{units.forEach(u=>u.archived=true);saveState();closeModal();renderUnitOverview(cid,gid)};
  document.getElementById('bdDelete').onclick=()=>{const answer=prompt(`WARNUNG: ${units.length} Einheiten inklusive zugehöriger Daten endgültig löschen. Zur Bestätigung LÖSCHEN eingeben:`);if(answer!=='LÖSCHEN')return;units.forEach(u=>permanentlyDeleteUnit(cid,gid,u));closeModal();route={type:'unitOverview',classId:cid,groupId:gid};render()};
 }else if(confirm(`${plain.length} ausgewählte Einheiten ohne erfasste Daten löschen?`)){plain.forEach(u=>permanentlyDeleteUnit(cid,gid,u));route={type:'unitOverview',classId:cid,groupId:gid};render()}
}

function scheduleDialog(cid){
 const c=cls(cid),blocks=(c.scheduleBlocks||classSchedule(c).blocks).map(b=>[...b]);
 openModal(`<h2>Unterrichtszeiten · ${escapeHtml(c.code)}</h2><div class="field"><label>Zeitmodell</label><select id="mSchedule">${Object.entries(SCHEDULES).map(([k,v])=>`<option value="${k}" ${c.scheduleKey===k?'selected':''}>${escapeHtml(v.label)}</option>`).join('')}</select></div><p><b>Unterrichtsblöcke individuell bearbeiten</b></p>${timeBlockEditor(blocks,'classTimeBlocks')}<p id="timeTotal"></p><div class="notice">Pausen werden nicht gezählt. 1 UE = 50 Minuten. Änderungen an Unterrichtszeiten können Fehlstunden rückwirkend verändern. Vor dem Speichern wird eine Bestätigung verlangt.</div><div class="modal-actions"><button class="btn secondary" id="resetTimeModel">Zeitmodell übernehmen</button><button class="btn" id="mSave">Speichern</button></div>`);
 bindBlockEditor('classTimeBlocks');
 const show=()=>{const b=readBlockEditor('classTimeBlocks');document.getElementById('timeTotal').textContent=validBlocks(b)?`Unterricht: ${(b.reduce((a,[x,y])=>a+mins(y)-mins(x),0)/50).toFixed(2)} UE`:'Bitte gültige, nicht überlappende Zeitblöcke eingeben.'};
 document.getElementById('classTimeBlocks').addEventListener('input',show);show();
 document.getElementById('resetTimeModel').onclick=()=>{const b=SCHEDULES[document.getElementById('mSchedule').value].blocks;document.getElementById('classTimeBlocks').innerHTML=b.map(([a,z])=>`<div class="schedule-block"><input type="time" value="${a}"> – <input type="time" value="${z}"><button type="button" class="btn secondary" data-del-block>Entfernen</button></div>`).join('');refreshBlockPauses('classTimeBlocks');show()};
 document.getElementById('mSave').onclick=()=>{const b=readBlockEditor('classTimeBlocks');if(!validBlocks(b))return alert('Ungültige oder überlappende Zeitblöcke.');if(!confirm('Unterrichtszeiten speichern? Vorhandene Fehlstunden können neu berechnet werden.'))return;c.scheduleKey=document.getElementById('mSchedule').value;c.scheduleBlocks=b;saveState();closeModal();render()};
}

function addClassDialog(){openModal(`<h2>Klasse hinzufügen</h2><div class="form-grid"><div class="field"><label>Klassenbezeichnung</label><input id="mCode" placeholder="2.BTD"></div><div class="field"><label>Unterrichtszeiten</label><select id="mSchedule">${Object.entries(SCHEDULES).map(([k,v])=>`<option value="${k}">${escapeHtml(v.label)}</option>`).join('')}</select></div></div><div class="modal-actions"><button class="btn secondary" onclick="document.getElementById('modal').close()">Abbrechen</button><button class="btn" id="mSave">Anlegen</button></div>`);document.getElementById('mSave').onclick=()=>{const code=document.getElementById('mCode').value.trim();if(code){const id=uid('class');state.classes.push({id,yearId:state.activeYear,code,label:code,scheduleKey:document.getElementById('mSchedule').value,groups:[{id:uid('grp'),name:'Gruppe 1'}]});state.curriculum[id]=[];saveState();closeModal();route={type:'class',classId:id};render()}}}
function addGroupDialog(cid){openModal(`<h2>Gruppe hinzufügen</h2><div class="field"><label>Name</label><input id="mGroup" value="Gruppe ${cls(cid).groups.length+1}"></div><div class="modal-actions"><button class="btn secondary" onclick="document.getElementById('modal').close()">Abbrechen</button><button class="btn" id="mSave">Anlegen</button></div>`);document.getElementById('mSave').onclick=()=>{const n=document.getElementById('mGroup').value.trim();if(n)cls(cid).groups.push({id:uid('grp'),name:n});saveState();closeModal();render()}}
function addStudentDialog(cid){const c=cls(cid);openModal(`<h2>Schüler hinzufügen</h2><div class="form-grid"><div class="field"><label>Name</label><input id="mName"></div><div class="field"><label>Gruppe</label><select id="mGroup">${c.groups.map(g=>`<option value="${g.id}">${escapeHtml(g.name)}</option>`).join('')}</select></div></div><div class="modal-actions"><button class="btn secondary" onclick="document.getElementById('modal').close()">Abbrechen</button><button class="btn" id="mSave">Anlegen</button></div>`);document.getElementById('mSave').onclick=()=>{const name=document.getElementById('mName').value.trim();if(name){state.students.push({id:uid('stu'),classId:cid,groupId:document.getElementById('mGroup').value,name,photo:'',notes:'',strengths:'',supportNeed:'',supportGoal:''});saveState();closeModal();render()}}}
function confirmDeleteStudent(id){if(confirm('Schüler wirklich löschen? Bewertungen und Profilfoto werden ebenfalls entfernt.')){state.students=state.students.filter(s=>s.id!==id);Object.keys(state.records).filter(k=>k.startsWith(id+'::')).forEach(k=>delete state.records[k]);saveState();route={type:'dashboard'};render()}}

function pickPhoto(target){activePhotoTarget=target;imageIntake7528({pdf:!!target.unitId,onFile:processPhoto})}
async function processPhoto(file){if(!activePhotoTarget?.studentId)return;
 if(file.type==='application/pdf'||/\.pdf$/i.test(file.name||'')){
  if(!activePhotoTarget.unitId)throw new Error('Profilbilder müssen Bilddateien sein.');
  if(file.size>6*1024*1024)throw new Error('PDF zu groß (maximal 6 MB). Bitte Datei verkleinern.');
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('PDF konnte nicht gelesen werden.'));reader.readAsDataURL(file)});
  const rr=getRecord(activePhotoTarget.studentId,activePhotoTarget.unitId),doc={name:file.name||'Dokument.pdf',data};
  if(activePhotoTarget.type==='rating'&&activePhotoTarget.rubric){rr.ratingDocuments=rr.ratingDocuments||{};(rr.ratingDocuments[activePhotoTarget.rubric]??=[]).push(doc)}
  else if(activePhotoTarget.type==='work'){(rr.workDocuments??=[]).push(doc)}
  else throw new Error('Für dieses Feld sind nur Bilder möglich.');
  saveState();renderStudent(activePhotoTarget.studentId,activePhotoTarget.unitId);return;
 }
 const data=await resizeImage(file,1000,.72);if(activePhotoTarget.type==='rating'&&activePhotoTarget.unitId&&activePhotoTarget.rubric){const rr=getRecord(activePhotoTarget.studentId,activePhotoTarget.unitId);rr.ratingPhotos=rr.ratingPhotos||{};rr.ratingPhotos[activePhotoTarget.rubric]=rr.ratingPhotos[activePhotoTarget.rubric]||[];rr.ratingPhotos[activePhotoTarget.rubric].push(data);saveState();renderStudent(activePhotoTarget.studentId,activePhotoTarget.unitId);return;}if(activePhotoTarget.type==='work'&&activePhotoTarget.unitId){const r=getRecord(activePhotoTarget.studentId,activePhotoTarget.unitId);r.workPhotos=r.workPhotos||[];r.workPhotos.push(data);saveState();renderStudent(activePhotoTarget.studentId,activePhotoTarget.unitId);return;}student(activePhotoTarget.studentId).photo=data;saveState();render()}
function removeWorkPhoto(sid,unitId,index){const r=getRecord(sid,unitId);if(!r?.workPhotos?.[index])return;if(confirm('Werkstückfoto löschen?')){r.workPhotos.splice(index,1);saveState();renderStudent(sid,unitId)}}
function openImageModal(src){openModal(`<div class="image-preview"><img src="${src}" alt="Werkstückfoto"></div><div class="modal-actions"><button class="btn" onclick="document.getElementById('modal').close()">Schließen</button></div>`)}
function resizeImage(file,max,q){return new Promise((res,rej)=>{const rd=new FileReader();rd.onload=()=>{const im=new Image();im.onload=()=>{let w=im.width,h=im.height;if(Math.max(w,h)>max){const sc=max/Math.max(w,h);w=Math.round(w*sc);h=Math.round(h*sc)}const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);res(c.toDataURL('image/jpeg',q))};im.onerror=rej;im.src=rd.result};rd.onerror=rej;rd.readAsDataURL(file)})}

function normalizeStudentName(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[^a-zA-Z0-9]/g,'').toLowerCase()}
function batchPhotoDialog(cid){
 const c=cls(cid);
 openModal(`<h2>Schülerfotos importieren · ${escapeHtml(c.code)}</h2><p>Mehrere JPG/PNG/WebP auswählen. Dateinamen müssen Schülernamen enthalten, z. B. <b>Nachname Vorname.jpg</b> oder <b>Vorname Nachname.jpg</b>.</p><input id="batchPhotoFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple><div id="batchPhotoMatches" class="section-card">Noch keine Fotos ausgewählt.</div><div class="notice">Nur eindeutige Treffer werden zugeordnet. Unklare Fotos bleiben unverändert. Die Fotos werden in den geschützten App-Datenbestand aufgenommen und bei der nächsten OneDrive-Synchronisierung übertragen. Kein Upload nach GitHub.</div><div class="modal-actions"><button class="btn" id="batchPhotoSave" disabled>Fotos zuordnen</button></div>`);
 let matches=[];const input=document.getElementById('batchPhotoFiles'),result=document.getElementById('batchPhotoMatches'),save=document.getElementById('batchPhotoSave');
 input.onchange=()=>{const students=classStudents(cid);matches=[...input.files].map(file=>{const name=normalizeStudentName(file.name.replace(/\.[^.]+$/,''));const found=students.filter(s=>{const parts=s.name.trim().split(/\s+/);return name===normalizeStudentName(s.name)||name===normalizeStudentName([...parts].reverse().join(' '))});return{file,student:found.length===1?found[0]:null}});result.innerHTML=matches.map(m=>`<div class="schedule-block"><span>${escapeHtml(m.file.name)}</span><span>${m.student?'✓ '+escapeHtml(m.student.name):'Keine eindeutige Zuordnung'}</span></div>`).join('');save.disabled=!matches.some(m=>m.student)};
 save.onclick=async()=>{save.disabled=true;let done=0;try{for(const m of matches){if(!m.student)continue;m.student.photo=await resizeImage(m.file,700,.75);done++}saveState();closeModal();render();alert(`${done} Schülerfotos zugeordnet. ${matches.length-done} nicht zugeordnet.`)}catch(e){alert('Fotoimport abgebrochen: '+e.message);save.disabled=false}};
}

function importDialog(){openModal(`<h2>Klassen-/Gruppenliste importieren</h2><p>CSV mit <b>Klasse;Gruppe;Name</b> oder <b>Nachname;Vorname;Klasse;Gruppe</b>.</p><div class="notice">Neue Klassen und Gruppen werden automatisch angelegt. Bestehende Schüler mit identischem Namen in derselben Klasse werden nicht doppelt importiert.</div><div class="modal-actions"><button class="btn secondary" onclick="document.getElementById('modal').close()">Abbrechen</button><button class="btn" id="chooseCsv">CSV auswählen</button></div>`);document.getElementById('chooseCsv').onclick=()=>document.getElementById('fileImport').click()}
async function importCsv(file){const text=await file.text(),lines=text.split(/\r?\n/).filter(Boolean);if(!lines.length)return;const delim=lines[0].includes(';')?';':',',head=lines.shift().split(delim).map(x=>x.trim().toLowerCase());let count=0;for(const line of lines){const p=line.split(delim).map(x=>x.trim().replace(/^"|"$/g,'')),o={};head.forEach((h,i)=>o[h]=p[i]||'');const classCode=o.klasse||o.class||'',groupName=o.gruppe||o.group||'Gruppe 1',name=o.name||[o.nachname,o.vorname].filter(Boolean).join(' ');if(!classCode||!name)continue;let c=state.classes.find(x=>x.yearId===state.activeYear&&x.code===classCode);if(!c){c={id:uid('class'),yearId:state.activeYear,code:classCode,label:classCode,scheduleKey:classCode.includes('BFS')?'BFS1':'BT12',groups:[]};state.classes.push(c);state.curriculum[c.id]=[]}let g=c.groups.find(x=>x.name===groupName);if(!g){g={id:uid('grp'),name:groupName};c.groups.push(g)}if(!state.students.some(s=>s.classId===c.id&&s.name.toLowerCase()===name.toLowerCase())){state.students.push({id:uid('stu'),classId:c.id,groupId:g.id,name,...(o.nachname||o.vorname?{laufzettelName824:{last:o.nachname||'',first:o.vorname||''}}:{}),photo:'',notes:'',strengths:'',supportNeed:'',supportGoal:''});count++}}saveState();closeModal();alert(`${count} Schüler importiert.`);render()}

function settingsDialog(){
 const set=state.settings,cfg=window.HTL_CONFIG||{},redirect=cfg.redirectUri||location.origin+location.pathname;
 openModal(`<h2>Einstellungen</h2>
 <div class="form-grid">
  <div class="field"><label>Schulname</label><input id="mSchoolName" value="${escapeHtml(set.schoolName||'HTL1 Bau und Design')}"></div>
  
  <div class="field"><label>Lehrperson</label><input id="mTeacherName" value="${escapeHtml(set.teacherName||'')}" placeholder="Vorname Nachname"></div>
  <div class="field"><label>Schullogo (PNG, JPG, WEBP)</label><input id="mSchoolLogo" type="file" accept="image/png,image/jpeg,image/webp"><div class="small">Das Logo wird in der App gespeichert und synchronisiert. Für das installierte iPhone-Symbol ist eventuell eine Neuinstallation nötig.</div></div>
  <div class="field"><label>Logovorschau</label><img id="mLogoPreview" src="${escapeHtml(set.schoolLogo||'icon-192.png')}" alt="Logo" style="width:88px;height:88px;object-fit:contain"></div>
  <div class="field"><label>Microsoft App Client-ID</label><input id="mClient" value="${escapeHtml(set.clientId||'')}" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"></div>
  <div class="field"><label>Tenant</label><input id="mTenant" value="${escapeHtml(set.tenantId||'common')}" placeholder="common oder Tenant-ID"></div>
  <div class="field"><label>Schulbeginn</label><input id="mSchoolStart" type="date" value="${currentYear()?.schoolStart||DEFAULT_SCHOOL_START}"></div>
  <div class="field"><label>Automatische OneDrive-Synchronisierung</label><select id="mAutoSync"><option value="0" ${!set.autoSync?'selected':''}>Aus</option><option value="1" ${set.autoSync?'selected':''}>Ein – alle 30 Minuten</option></select></div>
 </div>
 <div class="notice"><b>OneDrive-Speicher:</b> Die App verwendet den geschützten Microsoft-App-Ordner <code>Apps/HTL Praxis</code>. Benötigte delegierte Berechtigungen: <code>User.Read</code> und <code>Files.ReadWrite.AppFolder</code>.<br><br><b>Redirect-URI für die Entra-Appregistrierung:</b><br><code>${escapeHtml(redirect)}</code></div>
 <div class="system-grid">
  <div><b>App-Version</b><br>${APP_VERSION}</div><div><b>Datenversion</b><br>${DATA_SCHEMA_VERSION}</div><div><b>Letzte Synchronisierung</b><br>${escapeHtml(state.sync?.lastSyncedAt?new Date(state.sync.lastSyncedAt).toLocaleString('de-AT'):'noch nie')}</div><div><b>Online</b><br>${navigator.onLine?'ja':'nein'}</div>
 </div>
 <div class="modal-actions"><button class="btn secondary" id="importBackup">Backup importieren</button><button class="btn secondary" id="exportBackup">Backup exportieren</button><button class="btn secondary" id="checkUpdate">Updates prüfen</button><button class="btn" id="mSave">Speichern</button></div>`);
 document.getElementById('mSchoolLogo').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>8*1024*1024)throw Error('Bitte ein Bild unter 8 MB auswählen.');const url=await schoolLogoFromFile(f);set.schoolLogo=url;document.getElementById('mLogoPreview').src=url;saveState();applySchoolBranding()}catch(err){alert(err.message)}};
 document.getElementById('mSave').onclick=()=>{set.schoolName=document.getElementById('mSchoolName').value.trim();set.teacherName=document.getElementById('mTeacherName').value.trim();set.clientId=document.getElementById('mClient').value.trim();set.tenantId=document.getElementById('mTenant').value.trim()||'common';setAutoSync820(document.getElementById('mAutoSync').value==='1');currentYear().schoolStart=document.getElementById('mSchoolStart').value;msalApp=null;msalReadyPromise=null;saveState();applySchoolBranding();closeModal();render()};
 document.getElementById('exportBackup').onclick=exportBackup;document.getElementById('importBackup').onclick=importBackup;document.getElementById('checkUpdate').onclick=()=>checkForUpdates(false);
}
function exportBackup(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`HTL-Praxis_Backup_${new Date().toISOString().replace(/[:.]/g,'-')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function importBackup(){const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{if(!input.files?.[0])return;try{const data=JSON.parse(await input.files[0].text());if(!confirm('Lokalen Datenbestand durch dieses Backup ersetzen?'))return;state=migrate(data);await idbSet('state',state);closeModal();render();alert('Backup wurde geladen.')}catch(e){alert('Backup konnte nicht geladen werden: '+e.message)}};input.click()}

let msalApp=null,syncBusy=false;
// Laufzeitstatus statt widerspruechlicher Meldungen aus mehreren Dialogen.
let syncLive={phase:'idle',message:'',verified:false,startedAt:0};
let syncAttempt=0;
const GRAPH_SCOPES=['User.Read','Files.ReadWrite.AppFolder'];
function msalConfig(){const cfg=window.HTL_CONFIG||{};return{auth:{clientId:state.settings.clientId||cfg.clientId||'',authority:`https://login.microsoftonline.com/${state.settings.tenantId||cfg.tenantId||'common'}`,redirectUri:cfg.redirectUri||location.origin+location.pathname},cache:{cacheLocation:'localStorage'}}}
// iOS home-screen apps cannot reliably open MSAL popups. Use full-page redirect there.
function isStandaloneIOS(){return /iPad|iPhone|iPod/.test(navigator.userAgent)&& (navigator.standalone===true || window.matchMedia('(display-mode: standalone)').matches)}
let msalReadyPromise=null;
async function readyMsal(){if(!msalReadyPromise){msalReadyPromise=(async()=>{const app=new msal.PublicClientApplication(msalConfig());await app.initialize?.();const redirectResult=await app.handleRedirectPromise();if(redirectResult?.account)app.setActiveAccount?.(redirectResult.account);msalApp=app;return app})().catch(e=>{msalReadyPromise=null;throw e})}return msalReadyPromise}
// Prefer the account chosen by the user; never silently switch back to the first cached account.
function selectedMicrosoftAccount(app){
 const active=app.getActiveAccount?.();
 if(active)return active;
 const accounts=app.getAllAccounts();
 if(accounts.length===1){app.setActiveAccount?.(accounts[0]);return accounts[0]}
 return null;
}
async function getGraphToken(interactive=true){
 const clientId=state.settings.clientId||(window.HTL_CONFIG||{}).clientId;
 if(!clientId)throw new Error('Bitte zuerst unter Einstellungen die Microsoft App Client-ID eintragen.');
 if(!window.msal)throw new Error('Microsoft-Anmeldemodul konnte nicht geladen werden.');
 const app=await readyMsal();let acc=selectedMicrosoftAccount(app);
 if(!acc){
  if(!interactive)throw new Error('Microsoft-Anmeldung erforderlich: Bitte das Konto im OneDrive-Fenster auswaehlen.');
  await idbSet('state',state);await app.loginRedirect({scopes:GRAPH_SCOPES,prompt:'select_account'});return null;
 }
 try{
  const result=await app.acquireTokenSilent({account:acc,scopes:GRAPH_SCOPES});
  if(!result?.accessToken)throw new Error('Microsoft hat kein Zugriffstoken geliefert.');
  return result.accessToken;
 }catch(e){
  if(!interactive)throw e;
  await idbSet('state',state);await app.acquireTokenRedirect({scopes:GRAPH_SCOPES,account:acc});return null;
 }
}
// The public GitHub Pages shell is not a security boundary. Keep all application UI
// hidden until Microsoft has issued a valid access token for the configured tenant.
async function requireMicrosoftLogin(){
 const overlay=document.getElementById('authGate');
 const message=document.getElementById('authMessage');
 const login=document.getElementById('authLogin');
 overlay.hidden=false;document.body.classList.add('auth-locked');
 login.disabled=true;
 message.textContent='Microsoft-Anmeldung wird geprüft …';
 try{
  if(!window.msal)throw new Error('Microsoft-Anmeldemodul nicht verfügbar. Bitte Internetverbindung prüfen.');
  const app=await readyMsal();
  const account=selectedMicrosoftAccount(app);
  if(!account)throw new Error('Bitte mit deinem Microsoft-Konto anmelden.');
  const result=await app.acquireTokenSilent({account,scopes:GRAPH_SCOPES});
  if(!result?.accessToken)throw new Error('Kein gültiges Zugriffstoken.');
  const expectedTenant=(window.HTL_CONFIG||{}).tenantId;
  if(expectedTenant && expectedTenant!=='common' && String(account.tenantId||'').toLowerCase()!==String(expectedTenant).toLowerCase())throw new Error('Dieses Microsoft-Konto gehört nicht zum freigegebenen Mandanten.');
  const allowed=(window.HTL_CONFIG||{}).allowedUsernames;
  if(Array.isArray(allowed)&&allowed.length&&!allowed.some(u=>String(u).toLowerCase()===String(account.username||'').toLowerCase()))throw new Error('Dieses Konto ist für i-i_Doku nicht freigegeben.');
  overlay.hidden=true;document.body.classList.remove('auth-locked');
  // Anmeldung ist nicht gleich erfolgreicher Datenabgleich.
  return;
 }catch(e){
  message.textContent=e?.message||String(e);
 }
 // Redirect instead of popup: the callback points to this same page, so a popup
 // would otherwise run the entire app inside the MSAL authentication window.
 login.disabled=false;
 login.onclick=async()=>{
  login.disabled=true;
  message.textContent='Weiterleitung zur Microsoft-Anmeldung …';
  try{
   const app=await readyMsal();
   await app.loginRedirect({scopes:GRAPH_SCOPES,prompt:'select_account'});
  }catch(e){
   message.textContent='Anmeldung konnte nicht gestartet werden: '+(e?.message||String(e));
   login.disabled=false;
  }
 };
 await new Promise(()=>{}); // boot resumes only after successful redirect on page reload
}
function lockApplication(){location.reload()}
// Explicit account reauthentication. Does not clear application or MSAL storage.
async function reauthenticateMicrosoft(useRedirect=false){
 if(!window.msal){alert('Microsoft-Anmeldemodul konnte nicht geladen werden.');return}
 try{
  const app=await readyMsal();
  await idbSet('state',state);await app.loginRedirect({scopes:GRAPH_SCOPES,prompt:'select_account'});
 }catch(e){alert('Microsoft-Anmeldung konnte nicht gestartet werden: '+(e?.message||String(e)))}
}

function isMicrosoftAuthError(message){return /invalid_authentication_token|unauthorized|login_required|interaction_required|consent_required|Microsoft-Anmeldung ist abgelaufen|Microsoft-Anmeldung erforderlich|kein gültiges Zugriffstoken/i.test(String(message||''))}
function syncErrorGerman(error){
 const raw=String(error?.message||error||'Unbekannter Fehler');
 if(/interaction_in_progress/i.test(raw))return 'Microsoft-Anmeldung läuft bereits. Bitte App im normalen Browser öffnen und Anmeldung abschließen. Lokale Daten nicht löschen.';
 const status=Number(error?.status)||0;
 if(status===401||/invalid_authentication_token|unauthorized|login_required|interaction_required|consent_required/i.test(raw))return 'Die Microsoft-Anmeldung ist abgelaufen oder nicht mehr gültig. Bitte erneut anmelden. Lokale Daten bleiben erhalten.';
 if(status===403)return 'OneDrive verweigert den Zugriff (HTTP 403). Bitte Konto und Dateiberechtigungen prüfen. Lokale Daten bleiben erhalten.';
 if(status===404)return 'Die benötigte OneDrive-Datei oder der Ordner wurde nicht gefunden (HTTP 404).';
 if(status===409||status===412)return 'OneDrive wurde zwischenzeitlich von einem anderen Gerät geändert. Der Abgleich wurde zum Schutz der Daten gestoppt. Bitte erneut abgleichen.';
 if(status===429)return 'OneDrive begrenzt derzeit die Anfragen (HTTP 429). Bitte später erneut versuchen.';
 if(status>=500)return 'Microsoft OneDrive ist derzeit nicht verfügbar (HTTP '+status+'). Bitte später erneut versuchen.';
 if(/failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(raw))return 'Netzwerkfehler: Die Verbindung zu Microsoft OneDrive konnte nicht hergestellt oder abgeschlossen werden. Bitte Internetverbindung und Microsoft-Anmeldung prüfen. Es wurde kein erfolgreicher Abgleich bestätigt.';
 if(/timeout|timed out|aborted/i.test(raw))return 'Zeitüberschreitung beim OneDrive-Abgleich. Bitte Verbindung prüfen und später erneut versuchen.';
 if(/^Netzwerkfehler:|^Die Microsoft-Anmeldung|^OneDrive verweigert|^OneDrive wurde|^Microsoft OneDrive ist|^Zeitüberschreitung|^OneDrive-Abgleich fehlgeschlagen:/i.test(raw))return raw;
 return 'OneDrive-Abgleich fehlgeschlagen: '+raw;
}
function deadline818(work,ms,label,onTimeout=()=>{}){let timer;return Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{timer=setTimeout(()=>{onTimeout();reject(Error(label+' – Zeitlimit '+Math.round(ms/1000)+' s'))},ms)})]).finally(()=>clearTimeout(timer))}
async function graphOnce813(token,url,opts={}){
 const method=opts.method||'GET',ctl=new AbortController();
 try{return await deadline818(async()=>{const r=await fetch(url.startsWith('https://graph.microsoft.com/v1.0/')?url:'https://graph.microsoft.com/v1.0'+url,{...opts,cache:'no-store',signal:ctl.signal,headers:{Authorization:`Bearer ${token}`,...(opts.headers||{})}});
 if(!r.ok){let detail='';try{detail=JSON.parse(await r.text())?.error?.code||''}catch(_){}const e=Error(`${method} ${url.split('?')[0]}: HTTP ${r.status} ${detail}`);e.status=r.status;const retry=r.headers.get('Retry-After');e.retryAfter=retry?(Number(retry)||Math.max(0,(Date.parse(retry)-Date.now())/1000)||0):0;throw e}
 if(r.status===204)return null;return (r.headers.get('content-type')||'').includes('json')?await r.json():await r.text();},45000,'Microsoft Graph',()=>ctl.abort());
 }catch(e){if(e.status)throw e;const err=Error(`${method} ${url.split('?')[0]}: ${e.name}: ${e.message}`);err.cause=e;throw err}
}
async function graph(token,url,opts={}){
 const method=opts.method||'GET';const retry=method==='GET'||(method==='PUT'&&opts.headers?.['If-None-Match']==='*');
 for(let attempt=0;;attempt++){try{return await graphOnce813(token,url,opts)}catch(e){if(!retry||attempt>=3||!(e.cause||[408,429,500,502,503,504].includes(e.status)))throw e;await new Promise(r=>setTimeout(r,Math.min(60000,Math.max(e.retryAfter*1000||0,1500*2**attempt))))}}
}
async function appRoot(token){try{return await graph(token,'/me/drive/special/approot')}catch(e){throw new Error('OneDrive-Appordner konnte nicht geöffnet werden: '+syncErrorGerman(e))}}
const SYNC814_FILE='htl-praxis-v814.json';
const SYNC_RUN818='htl-sync-run-v818';
let syncCache818=null,syncWake818=null,syncUpdateWaiting818=false,syncRestoreMode818=false;
function runMarker818(){try{return JSON.parse(localStorage.getItem(SYNC_RUN818)||'null')}catch(_){return null}}
let markerAt818=0;
function writeMarker818(phase,percent,message){if(phase==='running'&&Date.now()-markerAt818<500&&percent>5)return;markerAt818=Date.now();try{localStorage.setItem(SYNC_RUN818,JSON.stringify({phase,percent,at:Date.now(),mode:syncRestoreMode818?'restore':'normal',step:message.slice(0,200)}))}catch(_){}}
function clearMarker818(){try{localStorage.removeItem(SYNC_RUN818)}catch(_){}}
async function wake818(){if(!syncBusy||document.hidden||!navigator.wakeLock?.request||syncWake818)return;try{const lock=await navigator.wakeLock.request('screen');if(!syncBusy||document.hidden){await lock.release();return}syncWake818=lock;lock.addEventListener('release',()=>{if(syncWake818===lock)syncWake818=null})}catch(_){}}
function releaseWake818(){const lock=syncWake818;syncWake818=null;if(lock)lock.release().catch(()=>{})}
// Content-addressed staging: local IndexedDB, account/folder isolation, verified SHA256, bounded size.
// This is not a second active database: no partial result can replace state or the common base.
const CACHE818_LIMIT=128*1024*1024,CACHE818_ENTRIES=2500;
async function cacheScope818(folder){const acc=msalApp&&selectedMicrosoftAccount(msalApp);const prefix='sync-stage818:'+encodeURIComponent(acc?.homeAccountId||acc?.localAccountId||'account')+':'+folder+':';if(syncCache818?.prefix===prefix)return syncCache818;let index={};try{index=await idbGet(prefix+'index')||{}}catch(_){}return syncCache818={prefix,index,warning:false};}
async function cacheRead818(cache,hash){if(!Object.hasOwn(cache.index,hash))return null;try{const text=await idbGet(cache.prefix+hash);if(typeof text==='string'&&await hash814(text)===hash)return text;delete cache.index[hash];await idbWrite818([[cache.prefix+'index',cache.index]],[cache.prefix+hash]);}catch(_){cache.warning=true}return null}
async function cacheWrite818(cache,hash,text){if(cache.warning)return;const size=text.length*2;if(size>CACHE818_LIMIT){cache.warning=true;return}const index={...cache.index,[hash]:{size,at:Date.now()}};const remove=[];let total=Object.values(index).reduce((n,x)=>n+x.size,0),count=Object.keys(index).length;for(const [old,item] of Object.entries(index).sort((a,b)=>a[1].at-b[1].at)){if(total<=CACHE818_LIMIT&&count<=CACHE818_ENTRIES)break;if(old===hash)continue;total-=item.size;count--;delete index[old];remove.push(cache.prefix+old)}try{await idbWrite818([[cache.prefix+hash,text],[cache.prefix+'index',index]],remove);cache.index=index}catch(_){cache.warning=true}}
function cacheHint818(cache){return cache.warning?' · Zwischenspeicher eingeschränkt (Gerätespeicher prüfen)':''}
let sync814Mode='';
async function remoteMeta(token,rootId){try{return await graph(token,`/me/drive/items/${rootId}:/${SYNC814_FILE}`)}catch(e){if(e.status===404)return null;throw e}}
async function ensureChildFolder(token,parentId,name){try{return await graph(token,`/me/drive/items/${parentId}:/${encodeURIComponent(name)}`)}catch(e){if(e.status!==404)throw e;try{return await graph(token,`/me/drive/items/${parentId}/children`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,folder:{},'@microsoft.graph.conflictBehavior':'fail'})})}catch(e){if(e.status!==409)throw e;return graph(token,`/me/drive/items/${parentId}:/${encodeURIComponent(name)}`)}}}
async function hash814(value){const bytes=new TextEncoder().encode(value);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
async function read814(token,parent,name,known,notify=()=>{}){
 let last;for(let i=0;i<3;i++){const ctl=new AbortController();const onStatus=msg=>{if(!ctl.signal.aborted)notify(msg)};try{
  if(!navigator.onLine)throw Error('Keine Internetverbindung');onStatus('Verbindungsaufbau · Versuch '+(i+1)+'/3');
  const meta=i===0&&known?.['@microsoft.graph.downloadUrl']?known:await graph(token,`/me/drive/items/${parent}:/${encodeURIComponent(name)}`);const url=meta['@microsoft.graph.downloadUrl'];if(!url)throw Error('Downloadadresse fehlt');
  const result=await deadline818(async()=>{const r=await deadline818(()=>fetch(url,{cache:'no-store',signal:ctl.signal}),45000,'Download-Verbindung',()=>ctl.abort());if(!r.ok){const e=Error('Download HTTP '+r.status);e.status=r.status;throw e}
   let received=0;const chunks=[];const decoder=new TextDecoder('utf-8',{fatal:true});let lastUpdate=0;
   if(r.body?.getReader){const reader=r.body.getReader();try{while(true){const {done,value}=await deadline818(()=>reader.read(),45000,'Keine Daten empfangen',()=>ctl.abort());if(done)break;received+=value.byteLength;chunks.push(decoder.decode(value,{stream:true}));if(Date.now()-lastUpdate>500){lastUpdate=Date.now();onStatus(Math.round(received/1024)+' / '+(Number.isFinite(meta.size)?Math.round(meta.size/1024):'?')+' KB · Versuch '+(i+1)+'/3')}}chunks.push(decoder.decode())}finally{try{reader.releaseLock()}catch(_){}}}
   else{const bytes=await deadline818(()=>r.arrayBuffer(),45000,'Keine Daten empfangen',()=>ctl.abort());received=bytes.byteLength;chunks.push(decoder.decode(bytes))}
   if(typeof meta.size==='number'&&received!==meta.size)throw Error('Unvollständiger Download: '+received+' / '+meta.size+' Bytes');return chunks.join('');},240000,'Gesamtdauer der Datei',()=>ctl.abort());return result;
 }catch(e){last=e;ctl.abort();if(i<2&&navigator.onLine){notify('Wiederholung '+(i+2)+'/3 nach '+(e.status?'HTTP '+e.status:'Übertragungsfehler'));await new Promise(r=>setTimeout(r,1000*(i+1)))}else break}}
 const e=Error('Download '+name+': '+(last?.message||'Unbekannter Fehler'));e.status=last?.status;throw e;
}
async function list815(token,folder){const out=new Map();let next=`/me/drive/items/${folder}/children?$top=200`;while(next){const page=await graph(token,next);for(const item of page.value||[])out.set(item.name,item);next=page['@odata.nextLink'];if(next&&!next.startsWith('https://graph.microsoft.com/v1.0/'))throw Error('Ungültiger OneDrive-Folgelink')}return out}
async function put814(token,parent,name,text,headers={}){return graph(token,`/me/drive/items/${parent}:/${encodeURIComponent(name)}:/content`,{method:'PUT',headers:{'Content-Type':'application/octet-stream',...headers},body:new TextEncoder().encode(text)})}
async function pack814(token,root,obj){const folder=await ensureChildFolder(token,root,'V814-Objekte'),cache=await cacheScope818(folder.id);const pending=new Map();async function walk(v){if(typeof v==='string'&&(/^data:[^,]+,/i.test(v)||v.length>262144)){const hash=await hash814(v);pending.set(hash,v);return {$htl814:hash}}if(Array.isArray(v)){const a=[];for(const x of v)a.push(await walk(x));return a}if(v&&typeof v==='object'){const o={};for(const k of Object.keys(v))o[k]=await walk(v[k]);return o}return v}const sections={};for(const k of Object.keys(obj)){const text=JSON.stringify(await walk(obj[k]));const hash=await hash814(text);pending.set(hash,text);sections[k]=hash}syncProgress(45,'Vorhandene OneDrive-Objekte erfassen');const existing=await list815(token,folder.id);let n=0;for(const [hash,text] of pending){const name=hash+'.txt';const label=`Datei ${n+1}/${pending.size} sichern`;try{let item=existing.get(name);if(!item){try{item=await put814(token,folder.id,name,text,{'If-None-Match':'*'})}catch(e){if(![409,412].includes(e.status))throw e}const verified=await read814(token,folder.id,name,item,msg=>syncProgress(45+Math.round(43*n/pending.size),label+' · '+msg));if(await hash814(verified)!==hash)throw Error('Prüfsumme falsch');await cacheWrite818(cache,hash,verified)}else if(await cacheRead818(cache,hash)===null){const verified=await read814(token,folder.id,name,item,msg=>syncProgress(45+Math.round(43*n/pending.size),label+' · '+msg));if(await hash814(verified)!==hash)throw Error('Prüfsumme falsch');await cacheWrite818(cache,hash,verified)}}catch(e){throw Error(`Objekt ${n+1}/${pending.size} (${name}): ${e.message}`)}n++;syncProgress(45+Math.round(43*n/pending.size),`Dateien bestätigt: ${n} / ${pending.size}`+cacheHint818(cache));if(n%10===0)await new Promise(r=>setTimeout(r,0))}return {format:814,sections,counts:counts814(obj),createdAt:new Date().toISOString()}}
function counts814(o){return {Klassen:o.classes?.length||0,Schüler:o.students?.length||0,Einheiten:o.units?.length||0,Einträge:Object.keys(o.records||{}).length}}
async function uploadJson(token,parentId,name,obj,extraHeaders={}){const manifest=await pack814(token,parentId,obj);return put814(token,parentId,SYNC814_FILE,JSON.stringify(manifest),extraHeaders)}
async function downloadState(token,rootId,known=null){
 const manifest=JSON.parse(await read814(token,rootId,SYNC814_FILE,known,msg=>syncProgress(25,'OneDrive-Verzeichnis · '+msg)));if(manifest.format!==814||!manifest.sections||typeof manifest.sections!=='object'||!manifest.counts)throw Error('Ungültiges V814-Verzeichnis');
 // Read-only on download: never create a missing source folder on an incomplete sync.
 const folder=await graph(token,`/me/drive/items/${rootId}:/${encodeURIComponent('V814-Objekte')}`),cache=await cacheScope818(folder.id);
 const entries=Object.entries(manifest.sections);let n=0,files=0,reused=0,section='';const total=entries.length;const out={};
 const progress=msg=>syncProgress(25+Math.round(17*n/Math.max(1,total)),`Abschnitt ${Math.min(n+1,total)}/${total} · ${section} | ${files} Dateien geprüft (${reused} aus Zwischenspeicher)${msg?' · '+msg:''}`+cacheHint818(cache));
 async function get(hash){if(typeof hash!=='string'||!(/^[a-f0-9]{64}$/.test(hash)))throw Error('Ungültige Dateireferenz');const cached=await cacheRead818(cache,hash);if(cached!==null){files++;reused++;progress('Datei bereits vorhanden');return cached}progress('Datei '+(files+1)+' · '+hash.slice(0,8));const text=await read814(token,folder.id,hash+'.txt',null,progress);if(await hash814(text)!==hash)throw Error('Prüfsumme falsch: '+hash);await cacheWrite818(cache,hash,text);files++;progress('Datei bestätigt');return text}
 async function walk(v){if(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===1&&v.$htl814)return get(v.$htl814);if(Array.isArray(v)){for(let i=0;i<v.length;i++)v[i]=await walk(v[i]);return v}if(v&&typeof v==='object'){for(const k of Object.keys(v))v[k]=await walk(v[k]);return v}return v}
 for(const [k,h] of entries){section=syncFieldName(k);progress('Abschnitt laden');out[k]=await walk(JSON.parse(await get(h)));n++;await new Promise(r=>setTimeout(r,0))}
 if(!dataEqual(counts814(out),manifest.counts)||!Array.isArray(out.classes)||!Array.isArray(out.students)||!Array.isArray(out.units)||!isPlain(out.records)||!out.version)throw Error('Datenbestandsprüfung fehlgeschlagen – unvollständiger Cloudbestand');return out;
}
async function makeRemoteBackup(token,rootId){const text=await read814(token,rootId,SYNC814_FILE);const folder=await ensureChildFolder(token,rootId,'V814-Sicherungen');await put814(token,folder.id,'Stand-'+Date.now()+'.json',text)}
// Synchronisation v7.5.5: gemeinsamer Basisstand, 3-Wege-Abgleich, bedingtes Schreiben.
// Geraetespezifische Zugangsdaten und Sync-Metadaten werden nie zusammengefuehrt.
const SYNC_BASE_KEY='sync-base-v754';
const SYNC_KEYS=['schoolYears','activeYear','classes','students','units','records','curriculum','roomPlans','roomLayouts','rooms','classRooms','groupRooms','scripts','scriptLibrary','materials','settings'];
const isPlain=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const cloneData=x=>x===undefined?undefined:x===null||typeof x!=='object'?x:Array.isArray(x)?x.map(v=>v===undefined?null:cloneData(v)):Object.fromEntries(Object.entries(x).filter(([,v])=>v!==undefined).map(([k,v])=>[k,cloneData(v)]));
function stripDevicePrefs(settings){if(!settings)return;delete settings.clientId;delete settings.tenantId;delete settings.autoSync;delete settings.classSections807;if(settings.dashboard807){delete settings.dashboard807.collapsed;if(!Object.keys(settings.dashboard807).length)delete settings.dashboard807;}}
function syncData(st){const out={};for(const k of Object.keys(st||{})){if(k==='sync'||k==='version')continue;out[k]=cloneData(st[k])}stripDevicePrefs(out.settings);return out}
function dataEqual(a,b){if(a===b)return true;if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>dataEqual(v,b[i]));const keys=Object.keys(a).filter(k=>a[k]!==undefined),other=Object.keys(b).filter(k=>b[k]!==undefined);return keys.length===other.length&&keys.every(k=>Object.hasOwn(b,k)&&dataEqual(a[k],b[k]))}
function dataFingerprint(st){return syncData(st)}
function dataChanged818(before){return !dataEqual(before,syncData(state))}
function itemArray(a){return Array.isArray(a)&&a.every(x=>isPlain(x)&&typeof x.id==='string')}
function mergeThree(base,local,remote,path,conflicts,resolutions={}){
 // Sicherheit: Fehlende Daten sind KEINE Loeschanweisung.
 if(local===undefined)return cloneData(remote);
 if(remote===undefined)return cloneData(local);
 if(dataEqual(local,remote))return cloneData(local);
 if(dataEqual(local,base))return cloneData(remote);
 if(dataEqual(remote,base))return cloneData(local);
 if(isPlain(local)&&isPlain(remote)&&(isPlain(base)||base===undefined)){
  const result={};const keys=new Set([...Object.keys(base||{}),...Object.keys(local),...Object.keys(remote)]);
  for(const key of keys){const v=mergeThree(base?.[key],local[key],remote[key],path?path+'.'+key:key,conflicts,resolutions);if(v!==undefined)result[key]=v}return result;
 }
 if(itemArray(local)&&itemArray(remote)&&(itemArray(base)||base===undefined)){
  const b=new Map((base||[]).map(x=>[x.id,x]));const l=new Map(local.map(x=>[x.id,x]));const r=new Map(remote.map(x=>[x.id,x]));
  const ids=[...new Set([...local.map(x=>x.id),...remote.map(x=>x.id),...(base||[]).map(x=>x.id)])];
  return ids.map(id=>mergeThree(b.get(id),l.get(id),r.get(id),path+'['+id+']',conflicts,resolutions)).filter(x=>x!==undefined);
 }
 // Eine echte parallele Aenderung am selben Feld wird NICHT automatisch ueberschrieben.
 if(resolutions[path]==='local')return cloneData(local);
 if(resolutions[path]==='remote')return cloneData(remote);
 conflicts.push({path,local:cloneData(local),remote:cloneData(remote)});
 return cloneData(local);
}
function applySyncData(merged){const device={clientId:state.settings?.clientId,tenantId:state.settings?.tenantId,autoSync:state.settings?.autoSync};const collapsed=cloneData(state.settings?.dashboard807?.collapsed||{}),sections=cloneData(state.settings?.classSections807||{});const oldSync=state.sync||{};const next=migrate({...state,...merged,settings:{...(merged.settings||{}),...device},sync:oldSync});(next.settings.dashboard807??={}).collapsed=collapsed;next.settings.classSections807=sections;return next;}
async function getSyncBase(){return await idbGet(SYNC_BASE_KEY)}
// Lokale Sicherheitskopien vor jedem Datenwechsel. Keine Schuelerdaten in localStorage.
async function saveSyncSafetySnapshot(reason){
 const key='sync-safety-'+new Date().toISOString()+'-'+Math.random().toString(36).slice(2,8);
 await idbSet(key,{reason,createdAt:new Date().toISOString(),state:cloneData(state)});
 return key;
}
function syncProgress(percent,message,status='running'){
 const value=status==='success'?100:Math.max(syncLive.phase==='running'?(syncLive.percent||0):0,Math.max(0,Math.min(95,Number(percent)||0)));syncLive={phase:status,message,percent:value,verified:status==='success',startedAt:syncLive.startedAt||Date.now()};if(status==='running')writeMarker818('running',value,message);else if(status==='success')clearMarker818();else if(status==='error')writeMarker818('error',value,'Abgleich fehlgeschlagen');
 updateHeaderStatus();refreshSyncDialogStatus();
 let el=document.getElementById('syncProgress7531');
 if(!el){el=document.createElement('div');el.id='syncProgress7531';el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.style.cssText='position:fixed;bottom:16px;right:16px;z-index:99999;background:#173047;color:white;padding:14px 18px;border-radius:12px;box-shadow:0 4px 22px #0005;width:min(360px,calc(100vw - 32px));max-height:55vh;overflow:auto;overflow-wrap:anywhere;font:14px system-ui';document.body.appendChild(el)}
 const color=(status==='error'||status==='interrupted')?'#e88a8a':status==='success'?'#7bd5ae':'#8dc6ff';
 el.replaceChildren();
 const heading=document.createElement('div');heading.style.marginBottom='8px';heading.textContent=message;el.appendChild(heading);
 const track=document.createElement('div');track.style.cssText='height:10px;background:#ffffff44;border-radius:8px;overflow:hidden';
 const fill=document.createElement('div');fill.style.cssText='height:100%;transition:width .2s;background:'+color+';width:'+value+'%';track.appendChild(fill);el.appendChild(track);
 clearInterval(syncProgress.clock);const footer=document.createElement('div');footer.style.cssText='font-size:12px;margin-top:5px';footer.textContent=value+' % · '+Math.round((Date.now()-syncLive.startedAt)/1000)+' s · '+(status==='success'?'Erfolgreich abgeschlossen':status==='error'?'Fehlgeschlagen':status==='interrupted'?'Unterbrochen':'In Bearbeitung');el.appendChild(footer);if(status==='running')syncProgress.clock=setInterval(()=>{footer.textContent=value+' % · '+Math.round((Date.now()-syncLive.startedAt)/1000)+' s · In Bearbeitung'},1000);
 el.onclick=null;el.style.cursor='default';el.title='';
 if(status==='error'||status==='interrupted'){const retry=document.createElement('button');retry.type='button';retry.textContent='Abgleich öffnen';retry.style.cssText='margin-top:8px;margin-right:8px;padding:4px 9px;cursor:pointer';retry.onclick=syncDialog;el.appendChild(retry)}
 if(status!=='running'){const close=document.createElement('button');close.type='button';close.textContent='Schließen';close.style.cssText='margin-top:8px;padding:4px 9px;cursor:pointer';close.onclick=()=>el.remove();el.appendChild(close)}
}

async function commitSync(remote,meta,next=state){
 const previous=state,previousSync=cloneData(previous.sync||{}),base=syncData(remote);
 const localPrefs={clientId:previous.settings?.clientId,tenantId:previous.settings?.tenantId,autoSync:previous.settings?.autoSync};
 const committed={...next,sync:{...(previous.sync||{}),format814:814,remoteETag:meta?.eTag||'',remoteModifiedAt:meta?.lastModifiedDateTime||'',lastSyncedAt:new Date().toISOString(),lastError:'',dirtySince:dataEqual(syncData(next),base)?'':(previous.sync?.dirtySince||new Date().toISOString()),conflicts:[]},settings:{...next.settings,...localPrefs}};
 const expected=syncData(committed);state=committed;
 try{await idbWrite818([[SYNC_BASE_KEY,base],['state',committed]])}catch(e){if(!dataChanged818(expected))state=previous;else{state.sync={...previousSync,dirtySince:previousSync.dirtySince||new Date().toISOString()}}throw Error('Lokaler Speicher: Datenstand konnte nicht bestätigt werden. '+e.message)}
 updateHeaderStatus();
}
function syncError(e,silent){state.sync=state.sync||{};state.sync.lastError=syncErrorGerman(e)+" | Technisch: "+String(e?.message||e);state.sync.lastFailedAt=new Date().toISOString();idbSet('state',state).catch(console.warn);updateHeaderStatus();refreshSyncDialogStatus();}
async function syncNow({silent=false,downloadOnly=false,resolutions={}}={}){
 if(syncBusy){if(!silent)alert('Ein OneDrive-Abgleich läuft bereits. Bitte dessen Abschluss abwarten.');return false;}
 syncBusy=true;state.sync=state.sync||{};state.sync.lastSyncAttemptAt820=Date.now();syncAttempt++;syncRestoreMode818=sync814Mode==='restore';syncCache818=null;syncLive={phase:'running',message:'Abgleich gestartet',verified:false,startedAt:Date.now(),percent:0};
 try{
  syncProgress(5,'Sicheren Datenabgleich vorbereiten');wake818();
  const before=dataFingerprint(state);
  syncProgress(12,'Microsoft-Anmeldung pruefen');
  clearTimeout(saveTimer);await idbSet('state',state);
  const token=await deadline818(()=>getGraphToken(!silent),90000,'Microsoft-Anmeldung');
  if(!token){throw Error('Microsoft-Anmeldung erforderlich – kein Datenabgleich erfolgt')} // Redirect-Anmeldung laeuft
  syncProgress(25,'OneDrive-Datenstand pruefen');
  const root=await appRoot(token),meta=await remoteMeta(token,root.id);
  let base=state.sync?.format814===814?await getSyncBase():null;if(base)base=syncData(base);
  if(!meta){
   if(sync814Mode!=='publish')throw Error('Neuer Cloud-Datenstand fehlt. Nur am vollständigen Desktop die Funktion V814 erstmalig veröffentlichen verwenden.');
   if(!state.students.length)throw Error('Veröffentlichung ohne Schüler gesperrt.');
   if(downloadOnly){syncProgress(25,'Kein Cloud-Datenstand vorhanden','error');if(!silent)alert('Noch kein Datenbestand in OneDrive.');return false}
   await saveSyncSafetySnapshot('Vor erstem OneDrive-Abgleich');
   const payload=cloneData(state);payload.sync={};stripDevicePrefs(payload.settings);syncProgress(30,'Lokale Daten aufteilen und Prüfsummen berechnen');
   const saved=await uploadJson(token,root.id,'htl-praxis-data.json',payload,{'If-None-Match':'*'});
   if(dataChanged818(before))throw Error('Waehrend des Abgleichs wurden weitere lokale Aenderungen vorgenommen. Bitte erneut synchronisieren.');
   const initialMeta=await remoteMeta(token,root.id);
   const initialData=await downloadState(token,root.id,initialMeta);const initialCheck=await remoteMeta(token,root.id);if(initialCheck?.eTag!==initialMeta?.eTag||dataChanged818(before))throw Error('Datenstand während der Erstprüfung geändert; bitte erneut abgleichen.');
   if(!initialMeta?.eTag||initialMeta.eTag!==saved?.eTag||!dataEqual(syncData(typeof initialData==='string'?JSON.parse(initialData):initialData),syncData(payload)))throw Error('Erster Upload konnte nicht vollständig bestätigt werden.');
   await commitSync(payload,initialMeta);syncProgress(100,'Erster OneDrive-Abgleich überprüft','success');if(!silent){closeModal();alert('Erster OneDrive-Abgleich erfolgreich.')}return true;
  }
  // Auch bei unveraendertem ETag die Cloud-Daten tatsaechlich lesen und vergleichen.
  syncProgress(25,'OneDrive-Daten herunterladen');
  const remoteRaw=base&&meta.eTag&&state.sync?.remoteETag===meta.eTag&&sync814Mode!=='restore' ? {...cloneData(base),version:DATA_SCHEMA_VERSION,sync:{}} : await downloadState(token,root.id,meta);const remote=migrate(remoteRaw);
  if(dataChanged818(before))throw Error('Lokale Daten haben sich waehrend des Downloads geaendert. Bitte erneut synchronisieren.');
  const checkMeta=await remoteMeta(token,root.id);
  if(!checkMeta||checkMeta.eTag!==meta.eTag)throw Error('Der Cloud-Datenstand hat sich während des Lesens geändert. Bitte erneut abgleichen.');
  const local=syncData(state),cloud=syncData(remote);
  if(sync814Mode==='publish')throw Error('V814-Datenstand existiert bereits. Bitte normal abgleichen.');
  if(sync814Mode==='restore'){if(!cloud.students?.length)throw Error('Cloud enthält keine Schüler. Übernahme gesperrt.');await saveSyncSafetySnapshot('Vor ausdrücklicher V814-Übernahme');if(dataChanged818(before))throw Error('Lokale Änderungen während der Sicherung');await commitSync(remote,meta,applySyncData(cloud));renderAfterSync();syncProgress(100,'V814-Daten übernommen','success');return true;}
  if(!base)throw Error('Dieses Gerät wurde noch nicht auf V814 umgestellt. Bitte lokale Sicherung exportieren und V814 übernehmen.');
  if(!base && !state.students.length && !Object.keys(state.records||{}).length && state.classes.every(c=>c.id.startsWith("seed_class_")) && remote.classes.length){await saveSyncSafetySnapshot("Vor Erstübernahme");await commitSync(remote,meta,applySyncData(cloud));renderAfterSync();syncProgress(100,"Cloud-Daten übernommen","success");return true;}
  // Upgrade from older app: unchanged remote ETag is a trustworthy common base.
  if(!base&&state.sync?.remoteETag&&state.sync.remoteETag===meta.eTag)base=cloud;
  let merged;
  if(!base){
   // Ohne gemeinsamen Basisstand niemals einen kompletten Stand uebernehmen.
   // Bei unterschiedlichen Werten manueller Konflikt statt stiller Ueberschreibung.
   const conflicts=[];merged=mergeThree(undefined,local,cloud,'',conflicts,resolutions);
   if(conflicts.length){state.sync.lastError='Erster Abgleich: unterschiedliche Daten ohne gemeinsamen Basisstand. Bitte Konflikte pruefen.';updateHeaderStatus();syncProgress(62,'Datenkonflikt – kein Abgleich durchgeführt','error');if(!silent)showSyncConflicts(conflicts,resolutions);await idbSet('state',state);return false}
  }else{
   const conflicts=[];merged=mergeThree(base,local,cloud,'',conflicts,resolutions);
   if(conflicts.length){
    state.sync.lastError=conflicts.length+' gleichzeitige Aenderung(en) am selben Datenfeld. Kein automatisches Ueberschreiben.';
    state.sync.conflicts=conflicts.map(c=>c.path);
    updateHeaderStatus();syncProgress(62,'Datenkonflikt – kein Abgleich durchgeführt','error');if(!silent)showSyncConflicts(conflicts,resolutions);
    await idbSet('state',state);return false;
   }
  }
  syncProgress(62,'Daten auf Unterschiede pruefen');
  if(downloadOnly&& !dataEqual(local,merged)){
   if(!dataEqual(local,base||cloud)){
    syncProgress(62,'Lokale Änderungen – Übernahme gestoppt','error');if(!silent)alert('Es gibt lokale Aenderungen. Bitte „Jetzt abgleichen“ verwenden, um sie mit der Cloud zusammenzufuehren.');return false;
   }
  }
  if(dataEqual(merged,cloud)){
   if(dataChanged818(before))throw Error('Lokale Daten wurden während des Abgleichs geändert. Bitte erneut synchronisieren.');
   if(!dataEqual(local,merged))await saveSyncSafetySnapshot('Vor Uebernahme aus OneDrive');
   if(dataChanged818(before))throw Error('Lokale Daten wurden während der Sicherung geändert. Bitte erneut synchronisieren.');
   syncProgress(83,'Zusammengefuehrte Daten lokal sichern');
   await commitSync(remote,meta,applySyncData(merged));renderAfterSync();syncProgress(100,'Cloud-Daten erfolgreich geprüft und lokal gesichert','success');if(!silent){closeModal();alert('OneDrive ist aktuell. Aenderungen wurden uebernommen.')}return true;
  }
  // Cloud nur bei unveraendertem ETag ersetzen. Bei parallelem Schreibzugriff wird 412 gemeldet.
  syncProgress(72,'Sicherheitskopien erstellen');
  await saveSyncSafetySnapshot('Vor OneDrive-Upload und Datenzusammenfuehrung');
  await makeRemoteBackup(token,root.id,remoteRaw);
  if(dataChanged818(before))throw Error('Lokale Daten wurden während der Sicherung geändert. Bitte erneut synchronisieren.');
  if(local.students?.length && !merged.students?.length)throw Error('Schutz: Schülerbestand würde leer werden.');
  const payload={...remote,...merged,sync:{}};stripDevicePrefs(payload.settings);
  syncProgress(85,'Daten sicher zu OneDrive uebertragen');
  const saved=await uploadJson(token,root.id,'htl-praxis-data.json',payload,{'If-Match':meta.eTag});
  syncProgress(92,'OneDrive-Upload überprüfen');
  const confirmedMeta=await remoteMeta(token,root.id);
  if(!confirmedMeta||!confirmedMeta.eTag||confirmedMeta.eTag!==saved?.eTag)throw Error('Der Upload wurde nicht eindeutig durch OneDrive bestätigt. Datenstand bitte prüfen; kein erfolgreicher Abgleich markiert.');
  const confirmedRaw=await downloadState(token,root.id,confirmedMeta);const finalMeta=await remoteMeta(token,root.id);if(finalMeta?.eTag!==confirmedMeta.eTag)throw Error('Cloudstand während der Upload-Prüfung geändert; bitte erneut abgleichen.');
  const confirmed=typeof confirmedRaw==='string'?JSON.parse(confirmedRaw):confirmedRaw;
  if(!dataEqual(syncData(confirmed),syncData(payload)))throw Error('Die Datenprüfung nach dem Upload ist fehlgeschlagen. Kein erfolgreicher Abgleich bestätigt.');
  if(dataChanged818(before))throw Error('Lokale Aenderung waehrend des Uploads. Cloud ist gespeichert; bitte erneut abgleichen, um die neue Aenderung zu uebernehmen.');
  await commitSync(payload,saved,applySyncData(merged));renderAfterSync();syncProgress(100,'Daten in OneDrive überprüft – Abgleich erfolgreich','success');if(!silent){closeModal();alert('Aenderungen beider Geraete erfolgreich zusammengefuehrt.')}return true;
 }catch(e){syncError(e,silent);syncProgress(syncLive.percent||0,state.sync.lastError,'error');return false}
 finally{syncBusy=false;sync814Mode='';syncRestoreMode818=false;releaseWake818();refreshSyncDialogStatus();if(syncUpdateWaiting818){showUpdateBanner('');syncUpdateWaiting818=false;}scheduleAutoSync()}

}
// Lesbare Konfliktanzeige; die eigentliche 3-Wege-Merge-Logik bleibt unveraendert.
const SYNC_FIELD_LABELS={
 showNotesInOverview:'Notiz in der Gruppenübersicht anzeigen',notes:'Notizen',topic:'Unterrichtsstoff',date:'Datum',
 teacherName:'Lehrperson',teacherArrive:'Ankunft Lehrperson',teacherLeave:'Ende Lehrperson',
 present:'Anwesenheit', substitute:'Suppliereinheit', absent:'Ganztägig abwesend',arrive:'Kommt (Uhrzeit)',leave:'Geht (Uhrzeit)',
 arriveReason:'Grund für spätes Kommen',leaveReason:'Grund für früheres Gehen',
 absenceOverride:'Manuelle Fehlstunden',topicOverride:'Individueller Unterrichtsstoff',
 comment:'Bemerkung',ratings:'Bewertungen',ratingNotes:'Bewertungsnotizen',ratingPhotos:'Bewertungsfotos',
 workPhotos:'Werkstückfotos',bonus:'Zusatzpunkte',bonusPoints:'Zusatzpunkte',bonusFactor:'Faktor Zusatzpunkte',
 name:'Name',code:'Klassenbezeichnung',groupId:'Gruppe',classId:'Klasse',photo:'Schülerfoto',
 strengths:'Stärken',supportNeed:'Förderbedarf',supportGoal:'Förderziel',
 signature:'Unterschrift',signedAt:'Unterschriftsdatum',signedBy:'Unterschrift von',
 weight:'Gewichtung',points:'Punkte',maxPoints:'Maximalpunkte',checked:'Erledigt',
 settings:'Einstellungen',classes:'Klassen',students:'Schüler',units:'Unterrichtseinheiten',
 records:'Einheitsbewertungen',curriculum:'Lehrplan',materials:'Materialien',scripts:'Skripte',
 generalChecklists:'Allgemeine Checklisten',checklists:'Checklisten',activeYear:'Aktuelles Schuljahr',subgroupPlans826:'Untergruppeneinteilungen',activeSubgroupPlan826:'Aktive Untergruppeneinteilung',assignments:'Schülerzuordnung',subgroupPlan826:'Untergruppeneinteilung für Abschnitt',absenceSum826:'Fehlstundensumme im Laufzettel'
};
function syncFieldName(key){return SYNC_FIELD_LABELS[key]||key.replace(/([a-zäöü])([A-Z])/g,'$1 $2').replace(/_/g,' ')}
function syncConflictDescription(path){
 const parts=String(path).match(/[^.\[\]]+/g)||[];
 const section=parts[0]||'',id=parts[1]||'';
 const unit=section==='units'?state.units?.find(u=>u.id===id):null;
 const pupil=section==='students'?state.students?.find(s=>s.id===id):null;
 const klass=section==='classes'?state.classes?.find(c=>c.id===id):null;
 const groupFor=(cid,gid)=>state.classes?.find(c=>c.id===cid)?.groups?.find(g=>g.id===gid);
 let location=[];
 if(unit){const c=cls(unit.classId),g=groupFor(unit.classId,unit.groupId);location=[c?.code,g?.name,unit.date?fmtDate(unit.date):'',unit.topic].filter(Boolean);}
 else if(pupil){const c=cls(pupil.classId),g=groupFor(pupil.classId,pupil.groupId);location=[c?.code,g?.name,pupil.name].filter(Boolean);}
 else if(klass)location=[klass.code||klass.label].filter(Boolean);
 else if(section==='records'){
  const ids=id.split('::');const st=student(ids[0]),un=state.units?.find(u=>u.id===ids[1]);
  if(st)location=[cls(st.classId)?.code,groupFor(st.classId,st.groupId)?.name,st.name].filter(Boolean);
  if(un)location.push([un.date?fmtDate(un.date):'',un.topic].filter(Boolean).join(' · '));
 }
 if(!location.length)location=[syncFieldName(section)];
 const last=parts.at(-1)||section;
 const field=syncFieldName(last);
 const extra=parts.slice(section==='records'?2:2,-1).filter(x=>x!==last).map(syncFieldName);
 return {location:location.join(' → '),field:extra.length?extra.join(' → ')+' → '+field:field};
}
function syncConflictValue(v,path=""){
 const field=String(path).split(".").pop();
 if(field==="present"&&typeof v==="boolean")return v?"Anwesend":"Nicht als vollständig anwesend markiert";
 if(field==="absent"&&typeof v==="boolean")return v?"Ganztägig abwesend":"Nicht ganztägig abwesend";
 if(v===undefined)return 'Nicht vorhanden / gelöscht';
 if(v===null)return 'Leer (null)';
 if(typeof v==='boolean')return v?'Ja – aktiviert / zutreffend':'Nein – deaktiviert / nicht zutreffend';
 if(typeof v==='string'){
  if(!v)return 'Leer';
  if(/^data:image\//.test(v))return 'Bild / Unterschrift vorhanden (Bilddaten ausgeblendet)';
  return v;
 }
 if(typeof v==='number')return String(v).replace('.',',');
 const value=JSON.stringify(v,(k,x)=>typeof x==='string'&&/^data:/.test(x)?'[Datei/Bild vorhanden]':x,2);
 return value;
}
function showSyncConflicts(conflicts,previous={}){
 const visible=conflicts;
 const rows=visible.map((c,i)=>{
  const d=syncConflictDescription(c.path);
  const context=escapeHtml(d.location+' · '+d.field);
  const option=(kind,num,value)=>`<label class="sync-choice-card" style="display:block;border:2px solid #cbd5e1;border-radius:12px;padding:14px;cursor:pointer;min-width:0;margin:10px 0">
   <div style="display:flex;align-items:center;gap:10px"><input type="radio" name="confChoice${i}" data-resolve="${i}" value="${kind}" ${previous[c.path]===kind?'checked':''} style="width:22px;height:22px;flex-shrink:0"><strong>${kind==='local'?'Lokale Version – dieses Gerät':'Cloudversion – OneDrive'} übernehmen</strong></div>
   <div class="small" style="margin:8px 0 4px">Betroffen: ${context}</div>
   <pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:auto;margin:0;padding:10px;border-radius:8px;background:rgba(125,125,125,.08);font:inherit">${escapeHtml(syncConflictValue(value,c.path))}</pre>${typeof value==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,/.test(value)?`<img src="${escapeHtml(value)}" style="max-width:100%;max-height:240px" alt="Bild dieser Version">`:''}
  </label>`;
  return `<section class="sync-conflict-item" style="border:1px solid #cbd5e1;border-radius:12px;padding:14px;margin:12px 0">
   <div class="small">Unterschied ${i+1} von ${conflicts.length} · ${escapeHtml(d.location)}</div>
   <h3 style="margin:8px 0">${escapeHtml(d.field)}</h3>
   <p class="small">Vergleiche die Inhalte und tippe auf die Version, deren Wert du behalten möchtest.</p>
   ${option('local',1,c.local)}${option('remote',2,c.remote)}
  </section>`;
 }).join('');
 openModal(`<h2>Unterschiedliche Daten gefunden</h2><p>Welche Daten möchtest du übernehmen? Die lokale Version stammt von diesem Gerät, die Cloudversion aus OneDrive. <b>Vergleiche die angezeigten Werte.</b> Erst nach Bestätigung werden Änderungen synchronisiert.</p>${rows}<div class="modal-actions"><button type="button" class="btn secondary" id="confAllLocal">Überall lokal</button><button type="button" class="btn secondary" id="confAllCloud">Überall OneDrive</button></div><div class="modal-actions"><button class="btn secondary" id="confBackup">Backup exportieren</button><button class="btn secondary" id="confClose">Abbrechen</button><button class="btn" id="confResolve" >Ausgewählte Daten übernehmen</button></div>`);
 const updateCards=()=>document.querySelectorAll('.sync-choice-card').forEach(card=>{const selected=!!card.querySelector('input:checked');card.style.borderColor=selected?'#2563eb':'#cbd5e1';card.style.background=selected?'rgba(37,99,235,.09)':'transparent'});
 document.querySelectorAll('input[data-resolve]').forEach(r=>r.addEventListener('change',updateCards));updateCards();
 const chooseAll=kind=>{document.querySelectorAll(`input[data-resolve][value="${kind}"]`).forEach(r=>{r.checked=true});updateCards()};
 document.getElementById('confAllLocal').onclick=()=>chooseAll('local');
 document.getElementById('confAllCloud').onclick=()=>chooseAll('remote');
 document.getElementById('confBackup').onclick=exportBackup;
 document.getElementById('confClose').onclick=closeModal;
 document.getElementById('confResolve').onclick=()=>{
  const choices={...previous};for(let i=0;i<conflicts.length;i++){
   const checked=document.querySelector(`input[data-resolve="${i}"]:checked`);
   if(!checked){alert('Bitte für jeden Unterschied die lokale Version oder Cloudversion auswählen.');return}
   choices[conflicts[i].path]=checked.value;
  }
  closeModal();syncNow({silent:false,resolutions:choices});
 };
}
async function syncPull({silent=false}={}){return syncNow({silent,downloadOnly:true})}
async function syncPush({silent=false}={}){return syncNow({silent})}
// V8.0.20: fixed 30-minute interval from the latest sync attempt/completion.
const AUTO_SYNC_INTERVAL820=30*60*1000,AUTO_SYNC_DEFER820=60*1000;
let autoSyncReady820=false,autoSyncDeferral820=0,autoSyncBootAt820=0;
function initAutoSync820(){
 state.sync=state.sync||{};
 if(!state.sync.autoSync820Initialized){
  // The requested new default is enabled once on each device. Subsequent
  // explicit user preferences are preserved and never copied via OneDrive.
  state.settings.autoSync=true;state.sync.autoSync820Initialized=true;
  const previous=Date.parse(state.sync.lastSyncedAt)||0;
  state.sync.autoSyncEnabledAt820=previous||Date.now();
 }
 autoSyncBootAt820=Date.now();autoSyncReady820=true;
}
function setAutoSync820(enabled){
 if(!state)return;state.sync=state.sync||{};
 if(enabled&&!state.settings.autoSync)state.sync.autoSyncEnabledAt820=Date.now();
 state.sync.autoSync820Initialized=true;state.settings.autoSync=!!enabled;
 autoSyncDeferral820=0;scheduleAutoSync();
}
function autoSyncDue820(){const s=state?.sync||{};const last=Math.max(Number(s.lastSyncAttemptAt820)||0,Number(s.autoSyncEnabledAt820)||0,Date.parse(s.lastSyncedAt)||0,Date.parse(s.lastFailedAt)||0);return (last||autoSyncBootAt820||Date.now())+AUTO_SYNC_INTERVAL820}
function autoSyncBlockReason820(){
 if(!autoSyncReady820||!state?.settings?.autoSync)return 'aus';
 if(!navigator.onLine)return 'wartet auf Internet';
 if(document.hidden)return 'wartet auf Vordergrund';
 const marker=runMarker818();if(marker?.mode==='restore'&&syncLive.phase==='interrupted')return 'manuelle Übernahme erforderlich';
 const error=state.sync?.lastError||'';if(isMicrosoftAuthError(error))return 'Microsoft-Anmeldung erforderlich';
 if(/Daten ohne gemeinsamen Basisstand|gleichzeitige Aenderung|noch nicht auf V814 umgestellt|Neuer Cloud-Datenstand fehlt/i.test(error))return 'manuelle Prüfung erforderlich';
 return '';
}
function autoSyncBlocked(){return !!autoSyncBlockReason820()}
function autoSyncLabel820(){
 const block=autoSyncBlockReason820();if(block)return block;
 if(syncBusy)return 'Abgleich läuft';
 const due=autoSyncDue820();if(due<=Date.now())return 'fällig – startet, sobald die App frei ist';
 return new Date(due).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'});
}
function refreshAutoSyncStatus820(){const el=document.getElementById('autoSyncNext820');if(el)el.textContent=autoSyncLabel820()}
function scheduleAutoSync(){
 clearTimeout(autoSyncTimer);autoSyncTimer=null;refreshAutoSyncStatus820();
 if(autoSyncBlocked()||syncBusy)return;
 // Absolute deadline: edits do not keep pushing the next sync into the future.
 const now=Date.now(),due=Math.max(autoSyncDue820(),autoSyncDeferral820);
 autoSyncTimer=setTimeout(()=>{autoSyncTimer=null;autoSyncNow()},Math.max(0,due-now));
}
async function autoSyncNow(){
 if(autoSyncBlocked()||syncBusy)return false;
 const now=Date.now();
 if(now<autoSyncDue820()){scheduleAutoSync();return false}
 if(modal.open||editingInProgress()||document.querySelector('[data-image-intake]')||(typeof reportExportBusy823!=='undefined'&&reportExportBusy823)||(typeof laufzettelBusy824!=='undefined'&&laufzettelBusy824)){
  autoSyncDeferral820=now+AUTO_SYNC_DEFER820;scheduleAutoSync();return false;
 }
 autoSyncDeferral820=0;
 return syncNow({silent:true});
}
function syncDialog(){const s=state.sync||{};openModal(`<h2>OneDrive Synchronisierung</h2><p><b>Keine automatische Loeschung:</b> Fehlende Cloud- oder Lokaldaten werden beim Abgleich bewahrt. Vor kritischen Datenwechseln wird lokal eine Sicherheitskopie angelegt. Ein altes Backup gezielt wiederherzustellen ist ein gesonderter Vorgang.</p><p>Automatischer 3-Wege-Abgleich: Aenderungen an verschiedenen Schuelern, Einheiten und Feldern werden zusammengefuehrt. Bei gleichzeitiger Bearbeitung desselben Feldes wird sicherheitshalber angehalten.</p><div class="system-grid"><div><b>Letzter Abgleich</b><br>${escapeHtml(s.lastSyncedAt?new Date(s.lastSyncedAt).toLocaleString('de-AT'):'noch nie')}</div><div><b>Lokale Aenderungen</b><br>${s.dirtySince?'ja':'nein'}</div><div><b>Auto-Sync</b><br>${state.settings.autoSync?'ein · 30 Minuten':'aus'}</div><div><b>Nächster automatischer Abgleich</b><br><span id="autoSyncNext820">${escapeHtml(autoSyncLabel820())}</span></div><div><b>Status</b><br><span id="syncDialogStatus7533" role="status" aria-live="polite">${escapeHtml(s.lastError?'Fehler – bitte prüfen':s.lastSyncedAt?'Letzter Abgleich erfolgreich':'Noch kein Abgleich')}</span></div></div><div id="syncDialogProgress818" class="notice" role="status" aria-live="polite" hidden></div><div id="syncDialogError7533" class="notice error-note" ${s.lastError?'':'hidden'}>${escapeHtml(s.lastError||'')}</div><div class="field"><p class="small">Bereits vollständig geprüfte Dateien werden beim nächsten Versuch wiederverwendet. Auf Mobilgeräten die App während der Synchronisierung möglichst im Vordergrund lassen.</p><p><b>Microsoft-Anmeldung</b>: Bei abgelaufener Anmeldung hier erneut anmelden. Die lokalen Daten bleiben erhalten.</p><button type="button" class="btn secondary" id="reauthMicrosoft">Erneut bei Microsoft anmelden</button> <button type="button" class="btn secondary" id="reauthRedirect">Anmeldung über Weiterleitung</button></div><div class="field"><label><input type="checkbox" id="autoSyncToggle" ${state.settings.autoSync?'checked':''}> Automatisch alle 30 Minuten abgleichen</label></div><div class="modal-actions"><button class="btn secondary" id="syncBackup">Backup exportieren</button><button class="btn secondary" id="publish814">V814 erstmalig veröffentlichen (Desktop)</button><button class="btn secondary" id="restore814">V814 übernehmen (weiteres Gerät)</button><button class="btn" id="push">Mit OneDrive abgleichen</button></div>`);
 document.getElementById('publish814').onclick=()=>{if(!syncBusy&&confirm('Nur am vollständigen Desktop nach Backup verwenden. Lokaler Bestand: '+JSON.stringify(counts814(state))+' . Fortfahren?')){sync814Mode='publish';syncNow()}};document.getElementById('restore814').onclick=()=>{if(!syncBusy&&confirm('Lokale Änderungen zuerst exportieren. Cloud ersetzt lokalen Stand; lokale Sicherheitskopie wird angelegt. Fortfahren?')){sync814Mode='restore';syncNow()}};document.getElementById('push').onclick=()=>syncNow({silent:false});document.getElementById('syncBackup').onclick=exportBackup;document.getElementById('reauthMicrosoft').onclick=()=>reauthenticateMicrosoft(false);document.getElementById('reauthRedirect').onclick=()=>{if(confirm('Die App wird zur Microsoft-Anmeldung weitergeleitet. Vorher bitte ein Backup exportieren, falls lokale Aenderungen vorhanden sind. Fortfahren?'))reauthenticateMicrosoft(true)};
 document.getElementById('autoSyncToggle').onchange=e=>{setAutoSync820(e.target.checked);saveState();};refreshSyncDialogStatus();}
function refreshSyncDialogStatus(){
 const el=document.getElementById('syncDialogStatus7533');if(!el||!state)return;
 const s=state.sync||{};
 el.textContent=syncLive.phase==='running'?'Abgleich läuft':syncLive.phase==='interrupted'?'Unterbrochen – erneut abgleichen':syncLive.phase==='error'?'Fehlgeschlagen':syncLive.phase==='success'?'Erfolgreich geprüft':s.lastError?'Fehler – bitte prüfen':s.lastSyncedAt?'Letzter Abgleich erfolgreich':'Noch kein Abgleich';
 const progress=document.getElementById('syncDialogProgress818');if(progress){progress.hidden=syncLive.phase==='idle';progress.textContent=syncLive.phase==='running'?(syncLive.percent||0)+' % · '+syncLive.message:syncLive.phase==='interrupted'?syncLive.message:syncLive.phase==='success'?'100 % · Abgleich erfolgreich geprüft':'';if(!progress.textContent)progress.hidden=true;}
 const error=document.getElementById('syncDialogError7533');if(error){const msg=syncLive.phase==='error'?syncLive.message:syncLive.phase==='running'?'':s.lastError||'';error.textContent=msg;error.hidden=!msg;}
 const btn=document.getElementById('push');if(btn){btn.disabled=syncBusy;btn.textContent=syncLive.phase==='interrupted'||syncLive.phase==='error'?'Abgleich erneut versuchen':'Mit OneDrive abgleichen'}for(const id of ['publish814','restore814','reauthMicrosoft','reauthRedirect']){const b=document.getElementById(id);if(b)b.disabled=syncBusy;}const toggle=document.getElementById('autoSyncToggle');if(toggle)toggle.checked=!!state.settings.autoSync;refreshAutoSyncStatus820();
}
function updateHeaderStatus(){
 const el=document.getElementById('syncStatus');if(!el||!state)return;
 const s=state.sync||{};
 let label,cls='';
 if(syncLive.phase==='running'){label='OneDrive: Abgleich läuft';}
 else if(syncLive.phase==='interrupted'){label='OneDrive: Abgleich unterbrochen';cls='bad';}
 else if(syncLive.phase==='error'){label=isMicrosoftAuthError(syncLive.message)?'OneDrive: Anmeldung erforderlich':'OneDrive: Abgleich fehlgeschlagen';cls='bad';}
 else if(syncLive.phase==='success'){label=s.dirtySince?'OneDrive: lokal geändert':'OneDrive: geprüft';cls=s.dirtySince?'':'good';}
 else if(s.lastError){label=isMicrosoftAuthError(s.lastError)?'OneDrive: Anmeldung erforderlich':'OneDrive: Fehler – prüfen';cls='bad';}
 else if(s.dirtySince){label='OneDrive: lokal geändert';}
 else if(s.lastSyncedAt){label='OneDrive: zuletzt synchronisiert';cls='good';}
 else label='OneDrive: nicht abgeglichen';
 el.textContent=label;el.className='sync-status '+cls;
 el.title=s.lastSyncedAt?'Letzter bestätigter Abgleich: '+new Date(s.lastSyncedAt).toLocaleString('de-AT'):'';
}


// --- PWA Updates ---
let swRegistration=null,deferredInstallPrompt=null,updateRequested818=false;
function showUpdateBanner(version){const b=document.getElementById('updateBanner');if(!b)return;document.getElementById('updateText').textContent=`Neue Version ${version||''} verfügbar`;b.hidden=false}
function hideUpdateBanner(){const b=document.getElementById('updateBanner');if(b)b.hidden=true}
function compareAppVersions(a,b){const parts=v=>String(v||'').split('.').map(x=>parseInt(x,10)||0);const x=parts(a),y=parts(b);for(let i=0;i<Math.max(x.length,y.length);i++){if((x[i]||0)!==(y[i]||0))return (x[i]||0)>(y[i]||0)?1:-1}return 0}
async function checkForUpdates(silent=true){try{const r=await fetch(`./version.json?t=${Date.now()}`,{cache:'no-store'});if(!r.ok)throw new Error('Versionsdatei nicht erreichbar');const v=await r.json();if(v.version&&compareAppVersions(v.version,APP_VERSION)>0){showUpdateBanner(v.version);if(swRegistration)await swRegistration.update();if(!silent)alert(`Neue Version ${v.version} ist verfügbar.`)}else {hideUpdateBanner();if(!silent)alert(`HTL Praxis ist aktuell (Version ${APP_VERSION}).`)}}catch(e){if(!silent)alert('Updateprüfung nicht möglich: '+e.message)}}
async function applyUpdate(){if(syncBusy){alert('Bitte den laufenden OneDrive-Abgleich abschließen lassen.');return}updateRequested818=true;hideUpdateBanner();if(swRegistration){await swRegistration.update();if(swRegistration.waiting){swRegistration.waiting.postMessage({type:'SKIP_WAITING'});return}const installing=swRegistration.installing;if(installing){installing.addEventListener('statechange',()=>{if(installing.state==='installed')installing.postMessage({type:'SKIP_WAITING'})});return}}if(syncBusy){syncUpdateWaiting818=true;showUpdateBanner('');return}location.reload()}
async function initPwa(){if(!('serviceWorker'in navigator)||location.protocol==='file:')return;try{swRegistration=await navigator.serviceWorker.register('./sw.js');navigator.serviceWorker.addEventListener('controllerchange',()=>{if(syncBusy){syncUpdateWaiting818=true;showUpdateBanner('');return}if(updateRequested818)location.reload()});swRegistration.addEventListener('updatefound',()=>{const w=swRegistration.installing;if(!w)return;w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)checkForUpdates(true)})});setTimeout(()=>checkForUpdates(true),2500);setInterval(()=>checkForUpdates(true),30*60*1000)}catch(e){console.warn('Service worker',e)}}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstallPrompt=e;const b=document.getElementById('btnInstall');if(b)b.hidden=false});
window.addEventListener('appinstalled',()=>{deferredInstallPrompt=null;const b=document.getElementById('btnInstall');if(b)b.hidden=true});

// UI bindings
function bindUi(){document.getElementById('btnLock').onclick=lockApplication;document.getElementById('btnDashboard').onclick=()=>{route={type:'dashboard'};render()};document.getElementById('btnImport').onclick=importDialog;document.getElementById('btnSettings').onclick=settingsDialog;document.getElementById('btnSync').onclick=syncDialog;document.getElementById('btnAddClass').onclick=addClassDialog;document.getElementById('yearSelect').onchange=e=>{const calendar=route.type==='planning7528';state.activeYear=e.target.value;if(calendar){state.planningView7528??={};state.planningView7528.mode825='year'}saveState();route={type:calendar?'planning7528':'dashboard'};render()};document.getElementById('fileImport').onchange=e=>{if(e.target.files[0])importCsv(e.target.files[0]);e.target.value=''};document.getElementById('curriculumImport').onchange=e=>{if(e.target.files[0])importCurriculumFile(e.target.files[0]);e.target.value=''};document.getElementById('photoPicker').onchange=e=>{if(e.target.files[0])processPhoto(e.target.files[0]);e.target.value=''};document.getElementById('btnInstall').onclick=async()=>{if(deferredInstallPrompt){deferredInstallPrompt.prompt();await deferredInstallPrompt.userChoice;deferredInstallPrompt=null;document.getElementById('btnInstall').hidden=true}else alert('Im Browser-Menü „App installieren“ bzw. am Handy „Zum Startbildschirm hinzufügen“ wählen.')};document.getElementById('applyUpdate').onclick=applyUpdate;document.getElementById('dismissUpdate').onclick=hideUpdateBanner}
async function boot(){state=makeInitialState();await requireMicrosoftLogin();try{state=await loadState()}catch(e){const gate=document.getElementById('authGate'),button=document.getElementById('authLogin');gate.hidden=false;document.body.classList.add('auth-locked');document.getElementById('authTitle').textContent='Lokale Daten nicht verfügbar';document.getElementById('authMessage').textContent=e.message+' – Die App wurde zum Schutz des Datenbestands gestoppt. Bitte neu laden, keine Browserdaten löschen.';button.textContent='Erneut versuchen';button.disabled=false;button.onclick=()=>location.reload();return;}if(/Automatischer Abgleich wurde vorsorglich deaktiviert/.test(state.sync?.lastError||'')){state.sync.lastError=state.sync.lastError.replace(/ Automatischer Abgleich wurde vorsorglich deaktiviert\./,'');state.settings.autoSync=true;await idbSet('state',state);}initAutoSync820();try{await idbSet('state',state)}catch(e){console.warn('Auto-Sync-Einstellung konnte nicht gesichert werden',e)}applySchoolBranding();bindUi();initPlanning7528();render();restoreRun818();updateHeaderStatus();await initPwa();window.addEventListener('online',()=>{updateHeaderStatus();scheduleAutoSync()});window.addEventListener('offline',()=>{updateHeaderStatus();scheduleAutoSync()});window.addEventListener('focus',()=>scheduleAutoSync());scheduleAutoSync()}
document.addEventListener('focusout',()=>scheduleAutoSync());
modal.addEventListener('close',()=>scheduleAutoSync());
function restoreRun818(){const previous=runMarker818();if(!previous||!['running','error','interrupted'].includes(previous.phase))return;syncLive={phase:'interrupted',percent:previous.percent||0,startedAt:Date.now(),message:'',verified:false};const msg=previous.mode==='restore'?'Cloud-Übernahme unterbrochen. Bitte Sicherung prüfen und „V814 übernehmen“ erneut auswählen.':'Letzter OneDrive-Abgleich nicht abgeschlossen. Erneut abgleichen – geprüfte Dateien werden wiederverwendet.';syncProgress(previous.percent||0,msg,'interrupted');}
document.addEventListener('visibilitychange',()=>{if(!state||!autoSyncReady820)return;if(document.hidden){clearTimeout(saveTimer);idbSet('state',state).catch(console.warn)}else {if(syncBusy)wake818();updateHeaderStatus()}scheduleAutoSync()});
window.addEventListener('pageshow',e=>{if(e.persisted&&!syncBusy&&state&&autoSyncReady820){restoreRun818();updateHeaderStatus()}scheduleAutoSync()});
boot();


// School logo is kept small so OneDrive state sync stays manageable.
async function schoolLogoFromFile(file){
 const bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,512,512);const factor=Math.min(512/bitmap.width,512/bitmap.height);const w=bitmap.width*factor,h=bitmap.height*factor;ctx.drawImage(bitmap,(512-w)/2,(512-h)/2,w,h);bitmap.close?.();return canvas.toDataURL('image/png');
}
let schoolManifestUrl=null;
function applySchoolBranding(){
 const settings=state?.settings||{};const logo=settings.schoolLogo;const name=settings.schoolName||'HTL1 Bau und Design';
 const eyebrow=document.querySelector('.topbar .eyebrow');if(eyebrow)eyebrow.textContent=name;
 if(!logo)return;
 let favicon=document.querySelector('link[rel=icon]');if(!favicon){favicon=document.createElement('link');favicon.rel='icon';document.head.append(favicon)}favicon.href=logo;
 let touch=document.querySelector('link[rel=apple-touch-icon]');if(!touch){touch=document.createElement('link');touch.rel='apple-touch-icon';document.head.append(touch)}touch.href=logo;
 const manifest=document.querySelector('link[rel=manifest]');if(manifest){
  if(schoolManifestUrl)URL.revokeObjectURL(schoolManifestUrl);
  const data={id:'./',name:'HTL Praxis',short_name:'HTL Praxis',start_url:'./?source=pwa',scope:'./',display:'standalone',theme_color:'#233747',background_color:'#f4f6f7',icons:[{src:logo,sizes:'512x512',type:'image/png',purpose:'any'}]};
  schoolManifestUrl=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/manifest+json'}));manifest.href=schoolManifestUrl;
 }
}

// Tag view uses existing record maps as the canonical data; no destructive migration.
const DEFAULT_TAGS=['Werkstück','Lehrer','Unterlagen','Pünktlichkeit','Verhalten','Mitarbeit','Arbeitssicherheit','Arbeitsbericht','Eigen','Allgemein','Sonstiges'];
function tagNames(r={}){return [...new Set([...DEFAULT_TAGS,...(state.settings?.assessmentTags||[]),...Object.keys(r.ratings||{}),...Object.keys(r.ratingNotes||{}),...Object.keys(r.ratingPhotos||{}),...Object.keys(r.ratingDocuments||{}),...bonusEntries819(r).map(bonusTag819)])].filter(Boolean)}
function tagHasDocumentation821(r,k){return r.ratings?.[k]!=null||!!r.ratingNotes?.[k]||!!r.ratingPhotos?.[k]?.length||!!r.ratingDocuments?.[k]?.length}
function tagHasData(r,k){return tagHasDocumentation821(r,k)||bonusEntries819(r).some(b=>bonusTag819(b)===k&&bonusSign819(b)!==0)}
function tagLabel(k){return k==='Eigen'?'Eigenbewertung':k==='Lehrer'?'Lehrerbewertung':k}
let activeAssessmentTag='Werkstück';
const savingTags819=new Set();
function tagSign(b){const n=bonusSign819(b);return n?`<span class="tag-sign ${n>0?'positive':'negative'}" title="${escapeHtml(b.reason||'')}" aria-label="${n>0?'Plus':'Minus'}">${n>0?'+':'−'}</span>`:''}
function tagMarks(r,only){const groups=new Map();for(const b of bonusEntries819(r)){const k=bonusTag819(b);if(!bonusSign819(b)||(only!==undefined&&k!==only))continue;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(b)}return [...groups].map(([k,marks])=>`<span class="tag-mark-group">${only===undefined?`<strong>${escapeHtml(tagLabel(k))}</strong> `:''}${marks.map(tagSign).join('')}</span>`).join('')}
function tagTotals(r,unitId){const items=bonusEntries819(r),p=items.filter(b=>bonusSign819(b)>0).length,m=items.filter(b=>bonusSign819(b)<0).length,n=bonusTotal(r)*bonusFactor(unitId);return `<span class="tag-totals"><span class="tag-count-positive">${p} × +</span> · <span class="tag-count-negative">${m} × −</span> · Zusatzpunkte: ${n>0?'+':''}${n.toLocaleString('de-AT')}</span>`}
function tagEntries(r){return bonusEntries819(r).map((b,i)=>`<div class="tag-entry">${tagSign(b)} <span><strong>${escapeHtml(tagLabel(bonusTag819(b)))}</strong><small>${escapeHtml(b.reason||'')}</small></span><button type="button" class="btn secondary" data-tag-edit="${i}">Bearbeiten</button><button type="button" class="btn secondary" data-tag-remove="${i}">Entfernen</button></div>`).join('')}
function tagSummary819(r,unitId){const entries=bonusEntries819(r),factor=bonusFactor(unitId),s=student(r._studentId),u=state.units.find(x=>x.id===unitId);const d=s&&u&&typeof scoreDetail==='function'?scoreDetail(r,classWeights(s.classId),unitId):null;const fmt=v=>v==null?'–':v.toLocaleString('de-AT',{maximumFractionDigits:2});return `<strong>Bereits vergebene Zusatzpunkte – aktuelle Einheit</strong>${tagTotals(r,unitId)}${factor!==1?`<span class="small">Faktor ${fmt(factor)}</span>`:''}<div class="tag-entry-list">${entries.length?tagEntries(r):'<span class="small">Noch keine Plus-/Minus-Bewertungen</span>'}</div>${r.absent&&entries.length?'<div class="small">Ganztägig abwesend: Einträge bleiben gespeichert, zählen nicht zur Note.</div>':d?.average!=null?`<div class="small">Einheitsbewertung inkl. Zusatzpunkte: <b>${fmt(d.average)} / 10</b></div>`:entries.length?'<div class="small">Zusatzpunkte zählen zur Gesamtnote, sobald eine gewichtete Zahlenbewertung vorliegt.</div>':''}`}
function markContext819(sid,unitId){const root=view.querySelector('.tag-editor');return root?.dataset.tagStudent===String(sid)&&root?.dataset.tagUnit===String(unitId)?root:null}
function markStatus819(sid,unitId,msg,kind='ok'){const root=markContext819(sid,unitId),el=root?.querySelector('#tagStatus819');if(el){el.textContent=msg;el.dataset.kind=kind}}
function markButtons819(sid,unitId,disable){const root=markContext819(sid,unitId);root?.querySelectorAll('[data-tag-action],[data-tag-edit],[data-tag-remove],#tagNew,#tagSave').forEach(b=>b.disabled=disable)}
function paintMarks819(sid,unitId){const root=markContext819(sid,unitId);if(!root)return;const r=getRecord(sid,unitId);const summary=root.querySelector('#tagAlready819');if(summary)summary.innerHTML=tagSummary819(r,unitId);bindMarkActions819(root,sid,unitId);if(typeof refreshStudentGrade821==='function')refreshStudentGrade821(sid)}
// Mutate the live record only, persist the full active state in IndexedDB and
// leave an explicit confirmation (or error) in the same student's unit.
async function commitTag819(sid,unitId,mutation,message){
 const key=recKey(sid,unitId);if(savingTags819.has(key))return false;
 if(!student(sid)||!state.units.some(u=>u.id===unitId)){markStatus819(sid,unitId,'Schüler oder Einheit nicht mehr vorhanden.','error');return false}
 savingTags819.add(key);markButtons819(sid,unitId,true);
 let changed=false,saveError=null;
 try{
  const r=getRecord(sid,unitId);
  if(mutation(r)===false)return false;
  changed=true;state.sync=state.sync||{};state.sync.dirtySince=state.sync.dirtySince||new Date().toISOString();
  clearTimeout(saveTimer);
  // Immediate symbol display is independent of navigation/renderNav and completion of disk I/O.
  // Refresh uses record data, never the temporary form value.
  try{paintMarks819(sid,unitId);markButtons819(sid,unitId,true);markStatus819(sid,unitId,'Lokal wird gespeichert …','pending')}catch(e){console.error('Tag-Vorschau konnte nicht erneuert werden',e)}
  await idbSet('state',state);
 }catch(e){saveError=e}
 finally{savingTags819.delete(key);markButtons819(sid,unitId,false)}
 if(!changed&&!saveError)return false;
 // Only refresh if the user still views this exact record (never jump back from another student).
 if(markContext819(sid,unitId)){try{renderStudent(sid,unitId)}catch(e){console.error('Tag-Ansicht konnte nicht erneuert werden',e);paintMarks819(sid,unitId)}}
 if(saveError){markStatus819(sid,unitId,'Nicht dauerhaft gespeichert – bitte erneut speichern. '+(saveError.message||saveError),'error');const root=markContext819(sid,unitId);if(root){const btn=document.createElement('button');btn.type='button';btn.className='btn secondary';btn.textContent='Erneut lokal speichern';root.querySelector('#tagStatus819')?.appendChild(btn);btn.onclick=async()=>{btn.disabled=true;try{await idbSet('state',state);markStatus819(sid,unitId,message,'ok');scheduleAutoSync()}catch(e){btn.disabled=false;alert('Lokale Speicherung weiterhin fehlgeschlagen: '+e.message)}}}else alert('Lokale Bewertung konnte nicht gespeichert werden. Bitte vor dem Schließen sichern.');return false}
 markStatus819(sid,unitId,message,'ok');scheduleAutoSync();return true;
}
async function addMark819(sid,unitId,k,sign,reason=''){
 const r=getRecord(sid,unitId);if(r.absent){markStatus819(sid,unitId,'Schüler ist ganztägig abwesend. Bewertung nicht gespeichert.','error');return false}
 if(!k||![1,-1].includes(sign)||['__proto__','constructor','prototype'].includes(k))return false;
 if(savingTags819.has(recKey(sid,unitId)))return false;
 if(bonusEntries819(r).some(b=>bonusTag819(b)===k&&bonusSign819(b)===sign)&&!confirm('Für '+tagLabel(k)+' wurde bereits ein '+(sign>0?'Plus':'Minus')+' vergeben. Erneut vergeben?'))return false;
 return commitTag819(sid,unitId,live=>{if(live.absent)return false;const list=bonusEntries819(live);live.bonusPoints=[...list,{id:uid('mark'),tag:k,reason:String(reason||'').trim(),points:sign*.5}];},(sign>0?'✓ Plus':'✓ Minus')+' für '+tagLabel(k)+' lokal gespeichert.');
}
function bindMarkActions819(root,sid,unitId){
 root.querySelectorAll('[data-tag-edit]').forEach(b=>b.onclick=async e=>{e.preventDefault();const ix=Number(b.dataset.tagEdit),item=bonusEntries819(getRecord(sid,unitId))[ix];if(!item)return;const reason=prompt('Bemerkung bearbeiten',item.reason||'');if(reason===null)return;const sign=prompt('Bewertung: + oder −',bonusSign819(item)>0?'+':'-');if(sign===null)return;if(!['+','-','−'].includes(sign.trim()))return alert('Bitte + oder − eingeben.');await commitTag819(sid,unitId,r=>{const arr=bonusEntries819(r);if(!arr[ix])return false;r.bonusPoints=arr.map((v,i)=>i===ix?{...v,reason,points:sign.trim()==='+'?.5:-.5}:v)},'✓ Bewertung geändert und lokal gespeichert.')});
 root.querySelectorAll('[data-tag-remove]').forEach(b=>b.onclick=async e=>{e.preventDefault();const ix=Number(b.dataset.tagRemove);if(!confirm('Eintrag entfernen?'))return;await commitTag819(sid,unitId,r=>{const arr=bonusEntries819(r);if(!arr[ix])return false;r.bonusPoints=arr.filter((_,i)=>i!==ix)},'✓ Bewertung entfernt und lokal gespeichert.')});
}
function tagEditor(sid,uid,r,cid){return `<section class="tag-editor" data-tag-student="${escapeHtml(sid)}" data-tag-unit="${escapeHtml(uid)}"><h3>Bewertungen & Dokumentation</h3><div class="field tag-primary"><label>AKTIVER TAG – zuerst auswählen</label><select id="tagChoice">${tagNames(r).map(k=>`<option value="${escapeHtml(k)}">${escapeHtml(tagLabel(k))}</option>`).join('')}</select><div class="tag-quick">${tagNames(r).map(k=>`<button type="button" class="btn secondary" data-tag-pick="${escapeHtml(k)}">${escapeHtml(tagLabel(k))}</button>`).join('')}</div><button type="button" class="btn secondary" id="tagNew">+ Neuer Tag</button></div><div class="tag-direct819"><label for="tagReasonQuick">Bemerkung zu + / − (optional)</label><input id="tagReasonQuick" type="text" placeholder="Bemerkung, falls gewünscht" autocomplete="off"><div class="tag-sign-actions819"><button type="button" class="btn" data-tag-action="plus"><span class="tag-action-symbol819">+</span> Positiv</button><button type="button" class="btn secondary" data-tag-action="minus"><span class="tag-action-symbol819">−</span> Negativ</button></div><div class="small">Ein Klick speichert direkt für den aktiven Tag.</div><div id="tagStatus819" class="tag-status819" role="status" aria-live="polite"></div></div><div class="tag-actions"><button type="button" class="btn secondary" data-tag-action="rating">Bewertung</button><button type="button" class="btn secondary" data-tag-action="photo">Foto / PDF</button><button type="button" class="btn secondary" data-tag-action="note">Notiz</button></div><div class="tag-already" id="tagAlready819">${tagSummary819(r,uid)}</div><div id="tagInput"></div><div class="tag-grid">${tagNames(r).filter(k=>k==='Werkstück'||k==='Lehrer'||k==='Arbeitsbericht'||tagHasDocumentation821(r,k)).map(k=>`<details class="tag-card" open><summary>${escapeHtml(tagLabel(k))} ${r.ratings?.[k]!=null?' · '+escapeHtml(String(r.ratings[k]))+'/10':''}</summary>${(k==='Werkstück'||k==='Lehrer'||k==='Arbeitsbericht'||r.ratings?.[k]!=null)?ratingHtml(r.ratings[k],sid,uid,k,!!r.absent):''}${r.ratingNotes?.[k]?`<p>${escapeHtml(r.ratingNotes[k])}</p>`:''}${k==='Arbeitsbericht'?`<button type="button" class="btn secondary" data-report-photo>Foto / PDF hinzufügen</button>${!(r.ratingPhotos?.[k]||[]).length?'<span class="small"> Kein Foto vorhanden</span>':''}`:''}<div class="photo-strip">${(r.ratingPhotos?.[k]||[]).map((ph,i)=>`<span class="work-photo-wrap"><img class="work-photo" src="${ph}" data-open-rating-photo="${escapeHtml(k)}" data-photo-index="${i}"><button type="button" class="work-photo-remove" data-remove-rating-photo="${escapeHtml(k)}" data-photo-index="${i}">×</button></span>`).join('')}</div>${(r.ratingDocuments?.[k]||[]).map((d,i)=>`<div><a href="${d.data}" download="${escapeHtml(d.name)}">${escapeHtml(d.name)}</a><button type="button" class="btn secondary" data-remove-rating-pdf="${escapeHtml(k)}" data-pdf-index="${i}">×</button></div>`).join('')}</details>`).join('')}<details class="tag-card"><summary>Werkstück / bisherige Bemerkung</summary><textarea id="legacyComment">${escapeHtml(r.comment||'')}</textarea><div class="photo-strip">${(r.workPhotos||[]).map((ph,i)=>`<span class="work-photo-wrap"><img class="work-photo" src="${ph}" data-work-photo="${i}"><button type="button" class="work-photo-remove" data-remove-work-photo="${i}">×</button></span>`).join('')}</div>${(r.workDocuments||[]).map((d,i)=>`<div><a href="${d.data}" download="${escapeHtml(d.name)}">${escapeHtml(d.name)}</a><button type="button" class="btn secondary" data-remove-work-pdf="${i}">×</button></div>`).join('')}</details></div></section>`}

function bindTagEditor(sid,unitId){
 const root=markContext819(sid,unitId);if(!root)return;
 const sel=root.querySelector('#tagChoice'),panel=root.querySelector('#tagInput'),reason=root.querySelector('#tagReasonQuick');if(!sel||!panel)return;
 const paint=()=>{activeAssessmentTag=sel.value;panel.innerHTML='';root.querySelectorAll('[data-tag-pick]').forEach(b=>{const on=b.dataset.tagPick===sel.value;b.classList.toggle('tag-selected',on);b.setAttribute('aria-pressed',String(on))})};
 if([...sel.options].some(o=>o.value===activeAssessmentTag))sel.value=activeAssessmentTag;
 sel.onchange=paint;root.querySelectorAll('[data-tag-pick]').forEach(b=>b.onclick=e=>{e.preventDefault();sel.value=b.dataset.tagPick;paint()});paint();
 root.querySelectorAll('[data-report-photo]').forEach(b=>b.onclick=()=>pickPhoto({studentId:sid,unitId,type:'rating',rubric:'Arbeitsbericht'}));
 bindMarkActions819(root,sid,unitId);
 const old=root.querySelector('#legacyComment');if(old)old.onchange=e=>{getRecord(sid,unitId).comment=e.target.value;saveState()};
 root.querySelector('#tagNew').onclick=()=>{const k=prompt('Name des neuen Tags')?.trim();if(!k||['__proto__','constructor','prototype'].includes(k))return;state.settings.assessmentTags=[...new Set([...(state.settings.assessmentTags||[]),k])];activeAssessmentTag=k;saveState();renderStudent(sid,unitId)};
 root.querySelectorAll('[data-tag-action]').forEach(b=>b.onclick=async e=>{
  e.preventDefault();e.stopPropagation();const k=sel.value,kind=b.dataset.tagAction;activeAssessmentTag=k;
  // Direct +/- recording: no dynamically inserted hidden numeric input or second save step.
  if(kind==='plus'||kind==='minus'){panel.innerHTML='';await addMark819(sid,unitId,k,kind==='plus'?1:-1,reason?.value||'');return}
  if(kind==='photo')return pickPhoto({studentId:sid,unitId,type:'rating',rubric:k});
  const r=getRecord(sid,unitId);if(r.absent&&kind!=='note')return alert('Schüler ist abwesend.');
  panel.innerHTML=kind==='rating'?`<label>${escapeHtml(tagLabel(k))} · Punkte (1–10)</label><input id="tagValue" type="number" min="1" max="10" step="0.5" value="${escapeHtml(r.ratings?.[k]??8)}"><label>Gewichtung über bisherige Rubrik</label><select id="tagWeight">${RUBRICS.map(x=>`<option ${x===(r.tagWeights?.[k]||(RUBRICS.includes(k)?k:'Lehrer'))?'selected':''}>${escapeHtml(x)}</option>`).join('')}</select>`:`<textarea id="tagValue" placeholder="Notiz">${escapeHtml(r.ratingNotes?.[k]||'')}</textarea>`;
  panel.insertAdjacentHTML('beforeend','<button type="button" class="btn" id="tagSave">Speichern</button>');
  panel.querySelector('#tagSave').onclick=async ev=>{ev.preventDefault();ev.stopPropagation();const value=panel.querySelector('#tagValue').value,n=Number(value),weight=panel.querySelector('#tagWeight')?.value;if(kind==='rating'&&(!Number.isFinite(n)||n<1||n>10))return alert('Ungültige Punkte');await commitTag819(sid,unitId,live=>{if(kind==='note'){(live.ratingNotes??={})[k]=value}else{if(live.absent)return false;(live.ratings??={})[k]=n;if(!RUBRICS.includes(k))(live.tagWeights??={})[k]=weight}},'✓ '+tagLabel(k)+' lokal gespeichert.')};
 });
}

// Merge only compatible duplicate data; conflicts remain visible for manual review.
function blockMergeValue(a,b,key=''){
 if(a===undefined||a===null||a==='')return structuredClone(b);
 if(b===undefined||b===null||b==='')return structuredClone(a);
 if(JSON.stringify(a)===JSON.stringify(b))return structuredClone(a);
 if(Array.isArray(a)&&Array.isArray(b)){
  if(key==='scheduleBlocks')throw Error(key);
  return [...new Map([...a,...b].map(v=>[JSON.stringify(v),v])).values()];
 }
 if(typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){
  const out=structuredClone(a);for(const k of Object.keys(b))out[k]=blockMergeValue(a[k],b[k],k);return out;
 }
 if(typeof a==='string'&&typeof b==='string'&&['topic','notes','comment','topicOverride','teacherInfo','ratingNotes'].includes(key))return [...new Set([a,b])].join('\n');
 if(key==='topic'&&(a==='Einheit'||b==='Einheit'))return a==='Einheit'?b:a;
 throw Error(key);
}
function blockDuplicatePlan(cid,gid){
 const dates=new Map();for(const u of classUnits(cid,gid)){if(!dates.has(u.date))dates.set(u.date,[]);dates.get(u.date).push(u)}
 return [...dates.values()].filter(a=>a.length>1);
}
function blockMergePair(a,b){
 const omit=u=>Object.fromEntries(Object.entries(u).filter(([k])=>!['id','archived','mergedInto'].includes(k)));
 const merged=blockMergeValue(omit(a),omit(b));const records={},remove=[],maps={};
 for(const [k,r] of Object.entries(state.records||{}))if(k.endsWith('::'+b.id)){
  const target=k.slice(0,-b.id.length)+a.id;records[target]=blockMergeValue(state.records[target],r);remove.push(k);
 }
 for(const name of ['unitLinks','unitMaterials'])if(state[name]?.[b.id]!==undefined)maps[name]=blockMergeValue(state[name][a.id],state[name][b.id]);
 const annotations={};for(const [k,v] of Object.entries(state.lessonPageNotes757||{}))if(k.startsWith(b.id+'::')){const target=a.id+k.slice(b.id.length);annotations[target]=blockMergeValue(state.lessonPageNotes757[target],v)}
 Object.assign(a,merged);Object.assign(state.records,records);for(const k of remove)delete state.records[k];
 for(const [name,v] of Object.entries(maps)){state[name][a.id]=v;delete state[name][b.id]}
 for(const [k,v] of Object.entries(annotations))state.lessonPageNotes757[k]=v;
 for(const k of Object.keys(state.lessonPageNotes757||{}))if(k.startsWith(b.id+'::'))delete state.lessonPageNotes757[k];
 for(const items of Object.values(state.curriculum||{}))if(Array.isArray(items))for(const i of items)if(i.unitId===b.id)i.unitId=a.id;
 b.archived=true;b.mergedInto=a.id;
}
function blockMergeDuplicates(cid,gid){let count=0;const conflicts=[];for(const list of blockDuplicatePlan(cid,gid)){const a=list[0];for(const b of list.slice(1)){try{blockMergePair(a,b);count++}catch(e){conflicts.push(fmtDate(b.date)+' · '+e.message)}}}return {count,conflicts}}
function groupBlockDialog(cid,gid){
 const c=cls(cid),g=c?.groups.find(x=>x.id===gid);if(!g)return;
 const b=g.block||{},today=new Date().toISOString().slice(0,10),days=['So','Mo','Di','Mi','Do','Fr','Sa'];
 openModal(`<h2>Block · ${escapeHtml(g.name)}</h2><div class="form-grid"><div class="field"><label>Beginn</label><input type="date" id="blockStart" value="${b.start||today}"></div><div class="field"><label>Ende</label><input type="date" id="blockEnd" value="${b.end||today}"></div><div class="field"><label>Lehrperson</label><input id="blockTeacher" value="${escapeHtml(b.teacherName||unitTeacherLabel(null))}" list="blockTeachers"><datalist id="blockTeachers">${unitTeacherNames().map(n=>`<option value="${escapeHtml(n)}">`).join('')}</datalist></div><div class="field"><label>Weitere Lehrerinformationen</label><textarea id="blockInfo">${escapeHtml(b.teacherInfo||'')}</textarea></div></div><div class="field"><label>Unterrichtstage</label><div class="toolbar">${[1,2,3,4,5,6,0].map(d=>`<label><input type="checkbox" data-block-day="${d}" ${(b.days||[]).includes(d)?'checked':''}> ${days[d]}</label>`).join('')}</div></div><label><input type="checkbox" id="blockEvents" ${b.skipEvents===false?'':'checked'}> Wandertage, Exkursionen und Schulveranstaltungen auslassen</label><p class="small">Ferien und Feiertage aus dem hinterlegten Schulkalender werden ausgelassen. Bestehende Einheiten werden standardmäßig beibehalten.</p><label><input type="checkbox" id="blockMerge" checked> Duplikate zusammenführen (gleicher Tag)</label><label><input type="checkbox" id="blockReplace"> Andere Einheiten außerhalb der geplanten Termine archivieren</label><div id="blockPreview"></div><div class="modal-actions"><button class="btn secondary" id="blockDuplicates">Nur Duplikate prüfen / zusammenführen</button><button class="btn secondary" id="blockSave">Einstellungen speichern</button><button class="btn" id="blockGenerate">Einheiten anlegen</button></div>`);
 const $=id=>document.getElementById(id);
 function read(){return {start:$('blockStart').value,end:$('blockEnd').value,days:[...modal.querySelectorAll('[data-block-day]:checked')].map(x=>Number(x.dataset.blockDay)),teacherName:$('blockTeacher').value.trim(),teacherInfo:$('blockInfo').value,skipEvents:$('blockEvents').checked}}
 function plan(x){if(!x.start||!x.end||x.end<x.start||!x.days.length||!x.teacherName)return null;const start=new Date(x.start+'T12:00:00Z'),end=new Date(x.end+'T12:00:00Z');if(end-start>370*864e5)return null;const out=[],skipped=[],existing=[];for(let t=+start;t<=+end;t+=864e5){const d=new Date(t),date=d.toISOString().slice(0,10);if(!x.days.includes(d.getUTCDay()))continue;const ev=(state.planningEvents7528||[]).find(e=>(!e.yearId||e.yearId===c.yearId)&&e.start<=date&&(e.end||e.start)>=date&&(e.scope==='school'?!(e.excludeClassIds||[]).includes(cid)&&!(e.excludeGroupIds||[]).includes(gid):e.classId===cid&&(!e.groupId||e.groupId===gid))&&(/ferien|feiertag|schulfrei/i.test(e.kind+' '+e.title)||(x.skipEvents&&['Wandertag','Exkursion','Schulveranstaltung'].includes(e.kind))));if(ev){skipped.push(date+' · '+ev.title);continue}if(state.units.some(u=>u.classId===cid&&u.groupId===gid&&u.date===date)){existing.push(date);continue}out.push(date)}return {out,skipped,existing,archive:classUnits(cid,gid).filter(u=>!existing.includes(u.date)&&!out.includes(u.date)),duplicates:blockDuplicatePlan(cid,gid)}}
 function preview(){const p=plan(read());$('blockPreview').innerHTML=p?`<div class="notice">${p.out.length} neue Einheiten · ${p.existing.length} bereits vorhanden · ${p.skipped.length} ausgelassen · ${p.duplicates.reduce((n,a)=>n+a.length-1,0)} mögliche Duplikate · ${$('blockReplace').checked?p.archive.length:0} zu archivieren</div><details><summary>Termine anzeigen</summary>${p.out.map(d=>escapeHtml(fmtDate(d))).join(' · ')}${p.skipped.map(d=>`<div>${escapeHtml(d)}</div>`).join('')}</details>`:'<p>Zeitraum (max. 370 Tage), Unterrichtstage und Lehrperson angeben.</p>'}
 modal.querySelectorAll('input,textarea').forEach(e=>e.addEventListener('input',preview));preview();
 function save(generate){const x=read(),p=plan(x);if(!p)return alert('Bitte gültige Blockdaten eingeben.');if(generate&&!confirm(`${p.out.length} neue Einheiten anlegen? ${$('blockReplace').checked?p.archive.length:0} andere Einheiten archivieren?`))return;g.block=x;if(generate&&$('blockMerge').checked){const m=blockMergeDuplicates(cid,gid);if(m.conflicts.length)alert('Nicht zusammengeführt (Konflikte):\n'+m.conflicts.join('\n'))}if(generate&&$('blockReplace').checked)for(const u of p.archive)u.archived=true;if(generate)for(const date of p.out)state.units.push({id:uid('unit'),classId:cid,groupId:gid,date,topic:'Einheit',teacherName:x.teacherName,teacherInfo:x.teacherInfo,notes:'',scheduleBlocks:null});saveState();closeModal();render()}
 $('blockDuplicates').onclick=()=>{if(!confirm('Einheiten am gleichen Datum zusammenführen? Bewusst getrennte Einheiten bitte nicht automatisch zusammenführen.'))return;const m=blockMergeDuplicates(cid,gid);saveState();preview();alert(m.count+' zusammengeführt. '+(m.conflicts.length?'Konflikte (unverändert):\n'+m.conflicts.join('\n'):'Keine Konflikte.'))};$('blockSave').onclick=()=>save(false);$('blockGenerate').onclick=()=>save(true);
}
