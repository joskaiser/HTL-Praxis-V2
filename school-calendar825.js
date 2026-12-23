'use strict';
// School-year agenda; UTC date arithmetic avoids daylight-saving shifts.
const SC825_TYPES={holiday:'Ferien / schulfrei',school:'Schuljahr / Semester',event:'Schultermine / Prüfungen',transition:'Gruppenwechsel / Blöcke',unit:'Unterricht / Supplierungen',check:'Checklisten / Aufgaben',info:'Informationen / Termine'};
const sc825ISO=t=>new Date(t).toISOString().slice(0,10),sc825Time=d=>Date.parse(d+'T12:00:00Z'),sc825Day=86400000;
function sc825Valid(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(sc825Time(d))&&sc825ISO(sc825Time(d))===d}
function sc825Add(d,n){return sc825ISO(sc825Time(d)+n*sc825Day)}
function sc825KW(date){const d=new Date(sc825Time(date));d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));return Math.ceil(((d-Date.UTC(d.getUTCFullYear(),0,1,12))/sc825Day+1)/7)}
function sc825Bounds(year){const start=sc825Valid(year?.schoolStart)?year.schoolStart:DEFAULT_SCHOOL_START,base=Number(start.slice(0,4)),next=(state.schoolYears||[]).map(y=>y.schoolStart).filter(x=>sc825Valid(x)&&x>start).sort()[0];return {start,end:next&&sc825Time(next)-sc825Time(start)<400*sc825Day?sc825Add(next,-1):base===2026?'2027-09-12':(base+1)+'-08-31'}}
// BMB reference calendar 2026/27 for Upper Austria; local deviations possible.
function sc825Official(year){
 if(!year?.schoolStart?.startsWith('2026-'))return [];
 const holidays=[['2026-10-27','2026-10-31','Herbstferien'],['2026-12-24','2027-01-06','Weihnachtsferien'],['2027-02-15','2027-02-20','Semesterferien'],['2027-03-20','2027-03-29','Osterferien'],['2027-05-15','2027-05-17','Pfingstferien'],['2027-07-10','2027-09-12','Sommerferien']].map(([start,end,title])=>({start,end,title,kind:'Ferien'}));
 const days=[['2026-10-26','Nationalfeiertag'],['2026-11-01','Allerheiligen'],['2026-11-02','Allerseelen'],['2026-12-08','Mariä Empfängnis'],['2026-12-25','Christtag'],['2026-12-26','Stephanitag'],['2027-01-01','Neujahr'],['2027-01-06','Heilige Drei Könige'],['2027-03-29','Ostermontag'],['2027-05-01','Staatsfeiertag'],['2027-05-04','Hl. Florian (OÖ)'],['2027-05-06','Christi Himmelfahrt'],['2027-05-17','Pfingstmontag'],['2027-06-03','Fronleichnam'],['2027-08-15','Mariä Himmelfahrt']];
 return holidays.concat(days.map(([start,title])=>({start,end:start,title,kind:['Allerseelen','Hl. Florian (OÖ)'].includes(title)?'Schulfrei':'Feiertag'})));
}
function sc825Classes(year){return (state.classes||[]).filter(c=>c.yearId===year.id&&!c.archived805&&!c.deleted805&&!c.purged807)}
function sc825Collect(year,filters={}){
 const {start,end}=sc825Bounds(year),allClasses=sc825Classes(year),classes=allClasses.filter(c=>!filters.cid||c.id===filters.cid);
 const selected=(cid,gid)=>classes.some(c=>c.id===cid)&&(!filters.gid||gid===filters.gid||!gid);
 const groupList=classes.flatMap(c=>(c.groups||[]).filter(g=>selected(c.id,g.id)).map(g=>({c,g}))),byDate=new Map(),entries=[];
 const add=(a,b,type,title,detail='',action=null,extra={})=>{
  if(!sc825Valid(a))return;const last=sc825Valid(b)&&b>=a?b:a;if(last<start||a>end)return;
  const entry={start:a,end:last,type,title,detail,action,...extra};entries.push(entry);
  for(let t=sc825Time(a<start?start:a);t<=sc825Time(last>end?end:last);t+=sc825Day){const d=sc825ISO(t);if(!byDate.has(d))byDate.set(d,[]);byDate.get(d).push(entry)}
 };
 const label=(c,g)=>c.code+(g?' · '+g.name:'');
 add(start,start,'school','Schulbeginn');
 if(sc825Official(year).length){add('2027-02-22','2027-02-22','school','Beginn 2. Semester');add('2027-07-09','2027-07-09','school','Letzter regulärer Schultag')}
 const events=(state.planningEvents7528||[]).filter(e=>!e.deletedAt&&(!e.yearId||e.yearId===year.id));
 const matches=e=>e.scope==='school'?(!filters.cid||groupList.some(({c,g})=>!(e.excludeClassIds||[]).includes(c.id)&&!(e.excludeGroupIds||[]).includes(g.id))||(!filters.gid&&!groupList.length&&!e.excludeClassIds?.includes(filters.cid))):selected(e.classId,e.groupId);
 const isHoliday=e=>/ferien|feiertag|schulfrei/i.test(e.kind+' '+e.title);
 for(const e of events.filter(matches)){const c=allClasses.find(c=>c.id===e.classId),g=c?.groups?.find(g=>g.id===e.groupId);add(e.start,e.end,isHoliday(e)?'holiday':'event',e.title||e.kind,(e.scope==='school'?'Schulweit'+((e.excludeClassIds?.length||e.excludeGroupIds?.length)?' · mit Ausnahmen':''):(c?label(c,g):'Klasse'))+(e.time?' · '+e.time:'')+(e.graded?' · bewertbar':''),{kind:'event',id:e.id})}
 for(const e of sc825Official(year)){
  if(events.some(x=>x.scope==='school'&&x.start===e.start&&(x.end||x.start)===e.end&&x.title===e.title&&!(x.excludeClassIds?.length||x.excludeGroupIds?.length)))continue;
  add(e.start,e.end,'holiday',e.title,'OÖ · amtliche Referenz',null,{reference:true});
 }
 for(const {c,g} of groupList){
  const n=label(c,g),b=g.block||{},trs=g.transitions||[];
  if(b.start&&!trs.some(t=>t.start===b.start))add(b.start,b.start,'transition','Blockbeginn',n+(b.teacherName?' · '+b.teacherName:''),{kind:'block',cid:c.id,gid:g.id});
  if(b.end&&!trs.some(t=>t.end===b.end))add(b.end,b.end,'transition','Blockende / Gruppenwechsel',n,{kind:'block',cid:c.id,gid:g.id});
  for(const t of trs){const a={kind:'transition',cid:c.id,gid:g.id,id:t.id};add(t.start,t.start,'transition','Gruppenübernahme',n+(t.previousTeacher?' · von '+t.previousTeacher:'')+(t.currentTeacher?' → '+t.currentTeacher:''),a);add(t.end,t.end,'transition','Gruppenwechsel / Übergabe',n+(t.nextTeacher?' → '+t.nextTeacher:'')+(t.completed?' · abgeschlossen':''),a)}
  for(const raw of state.generalTemplates?.[c.id]||[]){const t=checklist805(raw,g);if(t.disabled)continue;const a={kind:'check',cid:c.id,gid:g.id,id:t.id};add(t.issue,t.issue,'check','Ausgabe: '+t.name,n,a);const dates=new Map();if(t.due)dates.set(t.due,[]);for(const i of t.items||[])if(i.due){if(!dates.has(i.due))dates.set(i.due,[]);dates.get(i.due).push(i.label)}for(const [date,items] of dates)add(date,date,'check','Rückgabe: '+t.name,n+(items.length?' · '+items.join(', '):''),a)}
 }
 for(const u of state.units||[]){if(u.archived||!selected(u.classId,u.groupId))continue;const c=classes.find(c=>c.id===u.classId),g=c?.groups?.find(g=>g.id===u.groupId);if(!c||!g)continue;add(u.date,u.date,'unit',(u.isSubstitution?'Supplieren: ':'')+(u.topic||'Einheit'),label(c,g)+(u.isSubstitution&&u.substitutionFor?' · für '+u.substitutionFor:'')+(u.teacherName?' · '+u.teacherName:''),{kind:'unit',cid:c.id,gid:g.id,id:u.id})}
 for(const x of state.information807||[]){if(x.deletedAt||x.yearId!==year.id)continue;const [cid,gid]=String(x.target||'').split('|');if(cid&&!selected(cid,gid))continue;const c=allClasses.find(c=>c.id===cid),g=c?.groups?.find(g=>g.id===gid),detail=(c?label(c,g):'Allgemein')+(x.done?' · erledigt':'')+(x.priority&&x.priority!=='Normal'?' · '+x.priority:'');add(x.due,x.due,'info',x.title||'Information',detail,{kind:'info',id:x.id});if(x.wake&&x.wake!==x.due)add(x.wake,x.wake,'info','Wiedervorlage: '+(x.title||'Information'),detail,{kind:'info',id:x.id})}
 for(const s of state.students||[]){if(!selected(s.classId,s.groupId))continue;const c=allClasses.find(c=>c.id===s.classId);for(const task of s.individualTasks||[])if(!task.deletedAt&&task.status!=='erledigt')add(task.due,task.due,'check','Aufgabe: '+(task.title||'Aufgabe'),(c?.code||'')+' · '+s.name,{kind:'task',sid:s.id})}
 return {start,end,classes,groupList,byDate,entries};
}
const sc825Prefs={yearId:'',cid:'',gid:'',category:'',onlyEvents:false};
function renderSchoolCalendar825({editEvent,openWeek}){
 const year=currentYear(),p=sc825Prefs,E=escapeHtml,$=id=>document.getElementById(id);
 if(p.yearId!==year.id)Object.assign(p,{yearId:year.id,cid:'',gid:'',category:'',onlyEvents:false});
 const classes=sc825Classes(year);if(p.cid&&!classes.some(c=>c.id===p.cid)){p.cid='';p.gid=''}
 const groups=classes.find(c=>c.id===p.cid)?.groups||[];if(p.gid&&!groups.some(g=>g.id===p.gid))p.gid='';
 const model=sc825Collect(year,p),{start,end}=model,today=new Date().toLocaleDateString('sv-SE'),months=new Map(),actions=[];
 const dayFmt=new Intl.DateTimeFormat('de-AT',{weekday:'short',timeZone:'UTC'}),monthFmt=new Intl.DateTimeFormat('de-AT',{month:'long',year:'numeric',timeZone:'UTC'});
 const types=Object.keys(SC825_TYPES),match=x=>!p.category||x.type===p.category;
 const option=(value,label,current)=>`<option value="${E(value)}" ${value===current?'selected':''}>${E(label)}</option>`;
 for(let t=sc825Time(start);t<=sc825Time(end);t+=sc825Day){
  const date=sc825ISO(t),month=date.slice(0,7);if(!months.has(month))months.set(month,[]);const rows=(model.byDate.get(date)||[]).filter(match).sort((a,b)=>types.indexOf(a.type)-types.indexOf(b.type));
  if(p.onlyEvents&&!rows.length)continue;
  const items=rows.map(x=>{const id=actions.push(x.action)-1,content=`<span class="sc825-event-title">${E(x.title)}</span>${x.detail?`<span class="sc825-event-detail">${E(x.detail)}</span>`:''}`;return x.action?`<button class="sc825-chip sc825-${x.type}" data-sc825-action="${id}">${content}</button>`:`<span class="sc825-chip sc825-${x.type}">${content}</span>`}).join('');
  const weekend=[0,6].includes(new Date(t).getUTCDay()),free=(model.byDate.get(date)||[]).some(x=>x.type==='holiday'),sw=Math.floor((t-sc825Time(start))/(7*sc825Day))+1;
  months.get(month).push(`<div id="sc825-day-${date}" class="sc825-day${weekend?' sc825-weekend':''}${free?' sc825-free':''}${date===today?' sc825-today':''}"><div class="sc825-date"><b>${E(dayFmt.format(new Date(t)))} ${date.slice(8)}.${date.slice(5,7)}.</b>${date===today?'<span class="sc825-now">Heute</span>':''}</div><div class="sc825-weeks"><span>KW <b>${sc825KW(date)}</b></span><span>SW <b>${sw}</b></span></div><div class="sc825-items">${items||'<span class="sc825-empty">–</span>'}</div><button class="sc825-add" data-sc825-date="${date}" title="Termin am ${E(fmtDate(date))} hinzufügen" aria-label="Termin am ${E(fmtDate(date))} hinzufügen">+</button></div>`);
 }
 const monthOptions=[...months.keys()].map(m=>option(m,monthFmt.format(new Date(sc825Time(m+'-01'))),today.startsWith(m)?m:'')).join('');
 const counts=model.entries.filter(match),official=sc825Official(year);
 view.innerHTML=`<div class="view-header"><div><h2>Schulkalender · ${E(year.label)}</h2><div class="sub">${E(fmtDate(start))} – ${E(fmtDate(end))} · alle Kalendertage des Schuljahres</div></div><div class="toolbar"><button class="btn secondary" id="sc825Back">Übersicht</button><button class="btn secondary" id="sc825Week">Wochenplanung</button><button class="btn" id="sc825New">+ Termin</button><button class="btn secondary" id="sc825Print">Drucken / PDF</button></div></div>
 <h2 class="sc825-print-title">Schulkalender · ${E(year.label)} · ${E(fmtDate(start))} – ${E(fmtDate(end))}</h2><section class="section-card sc825-control"><div class="sc825-stats"><div><span>Heute</span><strong>${E(fmtDate(today))}</strong></div><div><span>Kalenderwoche</span><strong>${sc825KW(today)}</strong></div><div><span>Schulwoche</span><strong>${today>=start&&today<=end?schoolWeek(today):'–'}</strong></div><div><span>Einheiten / Termine</span><strong>${counts.filter(x=>x.type==='unit').length} / ${counts.filter(x=>x.type!=='unit').length}</strong></div></div>
 <div class="sc825-filters"><label>Klasse<select id="sc825Class">${option('','Alle Klassen',p.cid)}${classes.map(c=>option(c.id,c.code,p.cid)).join('')}</select></label><label>Gruppe<select id="sc825Group" ${p.cid?'':'disabled'}>${option('','Alle Gruppen',p.gid)}${groups.map(g=>option(g.id,g.name,p.gid)).join('')}</select></label><label>Termintyp<select id="sc825Type">${option('','Alle Termine',p.category)}${types.map(k=>option(k,SC825_TYPES[k],p.category)).join('')}</select></label><label>Zum Monat<select id="sc825Month">${monthOptions}</select></label><label class="inline-check"><input id="sc825Only" type="checkbox" ${p.onlyEvents?'checked':''}> Nur Tage mit Terminen</label><button class="btn secondary" id="sc825Today">Zu heute</button></div>
 <div class="sc825-legend">${types.map(k=>`<span class="sc825-chip sc825-${k}">${E(SC825_TYPES[k])}</span>`).join('')}</div>
 <p class="small">SW = fortlaufende Schulwoche ab Schulbeginn, auch in Ferien. Wochenenden sind grau hinterlegt. Termine lassen sich direkt öffnen.</p>
 ${official.length?`<details class="sc825-sources"><summary>Amtliche Ferien und schulfreie Tage · Oberösterreich 2026/27</summary><p class="small">Referenz nach Bildungsministerium; schulautonome Termine und Abweichungen bitte selbst ergänzen. Referenztage sind zunächst nur sichtbar. Für die Blockgenerierung können sie ausdrücklich als Schultermine übernommen werden. <a href="https://www.bmb.gv.at/Themen/schule/schulpraxis/termine/ferientermine_26_27.html" target="_blank" rel="noopener">Ferienkalender</a> · <a href="https://www.bmb.gv.at/Themen/schule/schulpraxis/termine/feiertage.html" target="_blank" rel="noopener">Schulfreie Tage</a></p><button class="btn secondary" id="sc825Import">Amtliche Termine in den Schulkalender übernehmen</button></details>`:'<p class="small">Für dieses Schuljahr sind keine amtlichen Referenztermine hinterlegt. Die eigenen Ferien und Termine werden angezeigt.</p>'}
 </section><div class="sc825-months">${[...months].map(([m,days])=>`<section class="section-card sc825-month" id="sc825-month-${m}"><h3>${E(monthFmt.format(new Date(sc825Time(m+'-01'))))}</h3>${days.join('')||'<p class="small">Keine passenden Termine.</p>'}</section>`).join('')}</div>`;
 const rerender=()=>renderSchoolCalendar825({editEvent,openWeek});
 $('sc825Back').onclick=()=>{route={type:'dashboard'};render()};
 $('sc825Week').onclick=()=>openWeek(p.cid,today>=start&&today<=end?today:start);
 $('sc825Print').onclick=()=>window.print();
 $('sc825Class').onchange=e=>{p.cid=e.target.value;p.gid='';rerender()};
 $('sc825Group').onchange=e=>{p.gid=e.target.value;rerender()};
 $('sc825Type').onchange=e=>{p.category=e.target.value;rerender()};
 $('sc825Only').onchange=e=>{p.onlyEvents=e.target.checked;rerender()};
 $('sc825New').onclick=()=>editEvent(null,{classId:p.cid,groupId:p.gid,date:today>=start&&today<=end?today:start});
 $('sc825Month').onchange=e=>$('sc825-month-'+e.target.value)?.scrollIntoView({block:'start'});
 $('sc825Today').onclick=()=>{if(today<start||today>end)return alert('Heute liegt außerhalb des ausgewählten Schuljahres.');if(p.onlyEvents){p.onlyEvents=false;rerender()}$('sc825-day-'+today)?.scrollIntoView({block:'center'});$('sc825Month').value=today.slice(0,7)};
 view.querySelectorAll('[data-sc825-date]').forEach(b=>b.onclick=()=>editEvent(null,{classId:p.cid,groupId:p.gid,date:b.dataset.sc825Date}));
 view.querySelectorAll('[data-sc825-action]').forEach(b=>b.onclick=()=>{const a=actions[Number(b.dataset.sc825Action)];if(!a)return;if(a.kind==='event')return editEvent(a.id);if(a.kind==='block')return groupBlockDialog(a.cid,a.gid);if(a.kind==='transition')return groupTransitionDialog(a.cid,a.gid,a.id);if(a.kind==='check')return generalClassMatrix(a.cid,a.id,a.gid);if(a.kind==='info')return window.editCalendarInfo825?.(a.id);if(a.kind==='unit'){route={type:'group',classId:a.cid,groupId:a.gid,unitId:a.id};return render()}if(a.kind==='task'){route={type:'student',studentId:a.sid};render();document.getElementById('individualTasks')?.scrollIntoView({block:'start'})}});
 if($('sc825Import'))$('sc825Import').onclick=()=>{
  const existing=state.planningEvents7528||[];
  const added=official.filter(e=>!existing.some(x=>(!x.yearId||x.yearId===year.id)&&x.scope==='school'&&x.start<=e.start&&(x.end||x.start)>=e.end&&/ferien|feiertag|schulfrei/i.test(x.kind+' '+x.title)&&!(x.excludeClassIds?.length||x.excludeGroupIds?.length)));
  if(!added.length)return alert('Die amtlichen Termine sind bereits durch Schultermine abgedeckt.');
  if(!confirm(added.length+' amtliche Termine als schulweite Ereignisse anlegen? Sie werden künftig bei der Erstellung von Blockeinheiten berücksichtigt. Bestehende Einheiten bleiben unverändert.'))return;
  state.planningEvents7528??=[];for(const e of added)state.planningEvents7528.push({...e,id:uid('event'),yearId:year.id,scope:'school',classId:'',groupId:'',notes:'Amtlicher Referenztermin OÖ 2026/27; schulinterne Abweichungen prüfen.',graded:false,results:{},excludeClassIds:[],excludeGroupIds:[]});
  saveState();rerender();
 };
}
