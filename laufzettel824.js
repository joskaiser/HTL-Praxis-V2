'use strict';
// Exact A4 template supplied by the teacher. Grid and static labels are original PDF vectors.
const LAUF824={x:82.44,w:26.88,cols:24,y:93.36,h:25.44,rows:9,noteX:[734.97,748.44,762.12],missX:[775.32,789.24,803.40]};
const laufIso824=()=>new Date().toLocaleDateString('sv-SE');
function laufYear824(c){return state.schoolYears.find(y=>y.id===c.yearId)||currentYear()}
function laufSemester824(c,ref){const yr=laufYear824(c),start=yr?.schoolStart||ref.slice(0,4)+'-09-01',base=Number(start.slice(0,4)),second=c.laufzettel824?.semester2Start||(base===2026?'2027-02-22':String(base+1)+'-02-15'),yearEnd=String(base+1)+'-08-31';return {start,second,yearEnd,semester:ref>=second?2:1,year:yr?.label||''}}
function laufPrevDay824(d){const a=new Date(d+'T12:00:00Z');a.setUTCDate(a.getUTCDate()-1);return a.toISOString().slice(0,10)}
function laufName824(s){
 const own=s.laufzettelName824;if(own&&typeof own.last==='string'&&typeof own.first==='string')return own;
 if(s.lastName||s.firstName)return{last:s.lastName||'',first:s.firstName||''};
 const name=String(s.name||'').trim();if(name.includes(',')){const [last,...first]=name.split(',');return{last:last.trim(),first:first.join(',').trim()}}
 const a=name.split(/\s+/);return a.length>1?{last:a.slice(0,-1).join(' '),first:a.at(-1)}:{last:name,first:''};
}
function laufCancel824(c,g,u,students){
 if(u.cancelled===true||u.canceled===true||u.noLesson===true||u.isCancelled===true||u.ausfall===true)return u.cancelReason||u.topic||'Unterrichtsausfall';
 // An existing actual student record, attendance or assessment takes priority over a calendar event.
 if(students.some(s=>{const r=getRecord(s.id,u.id,false);return !!r&&(r.present===true||r.absent||r.arrive||r.leave||r.absenceOverride!==''&&r.absenceOverride!=null||Object.values(r.ratings||{}).some(v=>validRating(v)!==null))}))return '';
 const e=(state.planningEvents7528||[]).find(e=>(!e.yearId||e.yearId===c.yearId)&&e.start<=u.date&&(e.end||e.start)>=u.date&&(e.scope==='school'?!(e.excludeClassIds||[]).includes(c.id)&&!(e.excludeGroupIds||[]).includes(g.id):e.classId===c.id&&(!e.groupId||e.groupId===g.id))&&(/^(Ferien|Wandertag)$/i.test(e.kind||'')||e.cancelLesson===true));
 return e?e.title||e.kind:/^(Wandertag|Unterrichtsausfall|Unterricht entfällt)$/i.test(String(u.topic||'').trim())?u.topic:'';
}
function laufUE824(v){return v===null||v===undefined||v===''?'':Number(v).toLocaleString('de-AT',{maximumFractionDigits:2});}
function laufAbs824(c,u,s,cancel){if(cancel)return {kind:'cancel',hours:null};const r=getRecord(s.id,u.id,false);if(!r)return {kind:'blank',hours:null};const hours=Math.max(0,Number(calcMissedUE(c,r,s.id,u.id))||0);return {kind:r.absent?'absent':hours>0?'partial':'present',hours};}
function laufGrade824(c,g,s,units){const a=assessmentForUnits825(c,s,units);return a.grade.average==null?'':String(a.note);}
function collectLaufzettel824(cid,gid,opts){
 const c=cls(cid),g=c?.groups.find(x=>x.id===gid);if(!g)throw Error('Gruppe nicht gefunden.');
 const students=groupStudents(cid,gid),all=classUnits(cid,gid),period=all.filter(u=>u.date>=opts.start&&u.date<=opts.end);
 const transitions=transitionList(cid,gid).filter(t=>t.start&&t.end&&t.end>=opts.start&&t.end<=opts.end).slice().sort((a,b)=>a.end.localeCompare(b.end));
 const byStudent=s=>laufName824(s),semInfo=laufSemester824(c,opts.end),semStart=opts.semester===2?opts.semester2Start||semInfo.second:semInfo.start,semEnd=opts.semester===2?semInfo.yearEnd:laufPrevDay824(opts.semester2Start||semInfo.second);
 const semesterUnits=all.filter(u=>u.date>=semStart&&u.date<=semEnd&&u.date<=opts.end);
 const makeUnit=u=>{
  const tr=transitionList(cid,gid).find(t=>t.start<=u.date&&t.end>=u.date);const cancel=laufCancel824(c,g,u,students);
  const teacher=u.teacherName||tr?.currentTeacher||g.block?.teacherName||state.settings?.teacherName||'';
  const values=opts.unitValues?.[u.id]||u.laufzettel824||{};
  return {kind:'unit',id:u.id,date:u.date,week:schoolWeek(u.date),teacher,topic:cancel||u.topic||'',cancel:!!cancel,exercise:cancel?'':values.exercise??'',productive:cancel?'':values.productive??'',cells:Object.fromEntries(students.map(s=>[s.id,laufAbs824(c,u,s,cancel)]))};
 };
 const cols=[];
 // Dates are kept chronological. Marker columns are inserted immediately after a saved section.
 for(const u of period)cols.push(makeUnit(u));
 const days=new Set(g.block?.days?.length?g.block.days.map(Number):all.map(u=>new Date(u.date+'T12:00:00Z').getUTCDay()));
 const scheduledDates=new Set(period.map(u=>u.date));
 for(const e of state.planningEvents7528||[]){
  if(!(e.kind==='Wandertag'||e.cancelLesson===true)||!e.start||(e.yearId&&e.yearId!==c.yearId))continue;
  const applies=e.scope==='school'?!(e.excludeClassIds||[]).includes(c.id)&&!(e.excludeGroupIds||[]).includes(g.id):e.classId===c.id&&(!e.groupId||e.groupId===g.id);if(!applies)continue;
  const from=e.start>opts.start?e.start:opts.start,to=(e.end||e.start)<opts.end?(e.end||e.start):opts.end;
  for(let d=new Date(from+'T12:00:00Z');!Number.isNaN(+d)&&d.toISOString().slice(0,10)<=to;d.setUTCDate(d.getUTCDate()+1)){
   const date=d.toISOString().slice(0,10);if(!days.has(d.getUTCDay())||scheduledDates.has(date))continue;scheduledDates.add(date);
   const tr=transitionList(cid,gid).find(t=>t.start<=date&&t.end>=date);
   cols.push({kind:'unit',id:'event:'+e.id+':'+date,date,week:schoolWeek(date),teacher:tr?.currentTeacher||g.block?.teacherName||state.settings?.teacherName||'',topic:e.title||e.kind,cancel:true,exercise:'',productive:'',cells:{}});
  }
 }
 cols.sort((a,b)=>a.date.localeCompare(b.date));
 for(const t of transitions){
  const blockUnits=all.filter(u=>u.date>=t.start&&u.date<=t.end);
  const grades=Object.fromEntries(students.map(s=>[s.id,String((opts.useSavedMA?(t.gradeOverrides825?.[s.id]||t.grades?.[s.id]):'')||laufGrade824(c,g,s,blockUnits))]));
  const marker={kind:'ma',id:t.id,date:t.end,start:t.start,end:t.end,teacher:t.currentTeacher||'',grades};
  let index=cols.findIndex(x=>x.date>t.end);if(index<0)index=cols.length;cols.splice(index,0,marker);
 }
 // Also supply an automatic MA for a range without a recorded transfer, without altering saved grades.
 if(opts.autoMA&&!transitions.some(t=>t.end===opts.end)&&period.length){
  const last=period.at(-1),start=transitions.length?transitions.at(-1).end:opts.start;
  const gradeUnits=period.filter(u=>(transitions.length?u.date>start:u.date>=start));
  if(gradeUnits.length){const grades=Object.fromEntries(students.map(s=>[s.id,laufGrade824(c,g,s,gradeUnits)]));if(Object.values(grades).some(Boolean))cols.push({kind:'ma',date:last.date,start:gradeUnits[0].date,end:last.date,teacher:'',grades})}
 }
 const activeSem=semesterUnits.filter(u=>!laufCancel824(c,g,u,students));
 const totals=Object.fromEntries(students.map(s=>{let known=false,hours=0;for(const u of activeSem){const a=laufAbs824(c,u,s,'');if(a.hours!==null){known=true;hours+=a.hours}}return[s.id,{miss:known?hours:null,grade:opts.semesterGrade?laufGrade824(c,g,s,semesterUnits):''}]}));
 return {classCode:c.code,groupName:g.name,year:semInfo.year,semester:opts.semester,showAbsenceSum:opts.absenceSum826===true,classTeacher:opts.classTeacher||'',classHead:opts.classHead||'',students:students.map(s=>({id:s.id,...(opts.names?.[s.id]||byStudent(s))})),cols,totals,start:opts.start,end:opts.end};
}
// Resolve the text widths and keep the original two-line surname/given name arrangement.
// Unsupported StandardFont text is painted with the browser's Unicode font, not substituted.
async function makeLaufzettel824(modelOrModels){
 const models=Array.isArray(modelOrModels)?modelOrModels:[modelOrModels];if(!models.length)throw Error('Keine Laufzettel ausgewählt.');
 const P=globalThis.PDFLib;if(!P)throw Error('PDF-Modul fehlt. Bitte Anwendung aktualisieren.');
 const source=await P.PDFDocument.load(LAUFZETTEL_TEMPLATE824),doc=await P.PDFDocument.create(),font=await doc.embedFont(P.StandardFonts.Helvetica),bold=await doc.embedFont(P.StandardFonts.HelveticaBold);
 const black=P.rgb(.05,.05,.05),white=P.rgb(1,1,1),hatch=P.rgb(.76,.76,.76),shade=P.rgb(.92,.92,.92);let page,W,H;const delayed=[];
 const raw=s=>String(s??'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim();
 function enc(s,f){try{f.encodeText(s);return true}catch(_){return false}}
 function approx(s){return Array.from(s).map(c=>{if(enc(c,font))return c;const a=c.normalize('NFKD').replace(/\p{M}/gu,'');return a&&enc(a,font)?a:'?'}).join('')}
 function width(s,f,size){if(enc(s,f))return f.widthOfTextAtSize(s,size);if(typeof document!=='undefined'&&typeof document.createElement==='function'){const ctx=document.createElement('canvas').getContext?.('2d');if(ctx){ctx.font=(f===bold?'bold ':'')+size+'px Arial, sans-serif';return ctx.measureText(s).width}}return f.widthOfTextAtSize(approx(s),size)}
 function fit(s,max,size,f){const w=width(s,f,size);return w>max?Math.max(1,size*max/w):size}
 function put(s,x,top,max,size=9,f=font,align='left',vertical=false){s=raw(s);if(!s)return;const sz=fit(s,max,size,f),w=width(s,f,sz),off=align==='right'?max-w:align==='center'?(max-w)/2:0;const px=vertical?x:x+off,py=H-top-(vertical?off:0),pg=page;
  if(enc(s,f)){pg.drawText(s,{x:px,y:py,size:sz,font:f,color:black,rotate:P.degrees(vertical?-90:0)});return;}
  delayed.push(async()=>{if(typeof document==='undefined')throw Error('Unicode-Schrift für '+s+' ist nicht verfügbar.');const cv=document.createElement('canvas');const ctx=cv.getContext('2d'),scale=4;cv.width=Math.max(1,Math.ceil(w*scale+4));cv.height=Math.max(1,Math.ceil(sz*1.35*scale));ctx.font=(f===bold?'bold ':'')+(sz*scale)+'px Arial, sans-serif';ctx.fillStyle='#111';ctx.textBaseline='alphabetic';const base=sz*scale;ctx.fillText(s,0,base);const img=await doc.embedPng(cv.toDataURL('image/png'));const iw=cv.width/scale,ih=cv.height/scale,below=ih-sz;
   pg.drawImage(img,{x:px-(vertical?below:0),y:py-(vertical?0:below),width:iw,height:ih,rotate:P.degrees(vertical?-90:0)});
  });
 }
 function ln(x1,y1,x2,y2,t=.9,color=black){page.drawLine({start:{x:x1,y:H-y1},end:{x:x2,y:H-y2},thickness:t,color})}
 function hatching(x,y,w,h){page.drawRectangle({x,y:H-y-h,width:w,height:h,color:shade});for(let d=-h;d<w;d+=4){const a=Math.max(0,-d),b=Math.min(h,w-d);if(b>a)ln(x+d+a,y+h-a,x+d+b,y+h-b,.35,hatch)}}
 function center(text,x,y,w,h,size=9,f=font){put(text,x,y+h/2+size*.33,w,size,f,'center')}
 function check(x,y){const cx=x+6,cy=y+LAUF824.h/2;ln(cx-3,cy,cx-1,cy+3,1.3);ln(cx-1,cy+3,cx+4,cy-4,1.3)}
 function markGrade(v,x,y){if(!v)return;const cx=x+LAUF824.w/2,cy=y+LAUF824.h/2;page.drawCircle({x:cx,y:H-cy,size:9.1,color:white,borderColor:black,borderWidth:.8});center(v,cx-8,cy-9,16,18,10,bold)}
 function workText(s,x){s=raw(s);if(!s||s.toLowerCase()==='einheit')return;const max=220,size=10.4;const words=s.split(' ');let rows=[''];for(const word of words){let i=rows.length-1,tryLine=rows[i]?rows[i]+' '+word:word;if(width(tryLine,font,size)<=max||!rows[i])rows[i]=tryLine;else rows.push(word)}
  if(rows.length>2){let i=rows.length-1;rows=[rows.slice(0,Math.ceil(rows.length/2)).join(' '),rows.slice(Math.ceil(rows.length/2)).join(' ')];}
  rows.forEach((v,i)=>put(v,x+4.0+i*13.44,356,max,size,font,'left',true));
 }
 for(const model of models){
 const studentChunks=[];for(let i=0;i<Math.max(1,model.students.length);i+=LAUF824.rows)studentChunks.push(model.students.slice(i,i+LAUF824.rows));
 const colChunks=[];for(let i=0;i<Math.max(1,model.cols.length);i+=LAUF824.cols)colChunks.push(model.cols.slice(i,i+LAUF824.cols));
 for(let bi=0;bi<colChunks.length;bi++)for(let si=0;si<studentChunks.length;si++){
  [page]=await doc.copyPages(source,[0]);doc.addPage(page);({width:W,height:H}=page.getSize());
  const columns=colChunks[bi],students=studentChunks[si];
  // Each sheet identifies the parent group and the roster partition without changing the form.
  const sheetLabel=model.subgroupName?'Gruppe: '+model.parentGroupName+'  |  Untergruppe: '+model.subgroupName+(model.partitionName?'  |  Einteilung: '+model.partitionName:''):'Gruppe: '+model.groupName;
  put(sheetLabel,3.36,31,718,10.5,bold);
  // Class and year replace only the values in the original vertical metadata cells.
  put(model.classCode,757.69,404.28,172,10.92,font,'left',true);put(model.year,784.81,416.76,160,10.92,font,'left',true);put(model.semester+'. Semester',771.13,355.08,220,10.92,font,'left',true);
  put(model.classTeacher,744.01,441.48,136,10.92,font,'left',true);put(model.classHead,730.09,441.48,136,10.92,font,'left',true);
  students.forEach((s,i)=>{const y=LAUF824.y+i*LAUF824.h;put(s.last,3.36,y+10.2,76.8,9.96);put(s.first,3.36,y+20.4,76.8,9.96,font,'right');
   const total=model.totals[s.id]||{};if(bi===colChunks.length-1){const ni=LAUF824.noteX[model.semester-1],mi=LAUF824.missX[model.semester-1];if(total.grade)center(total.grade,ni-6,y,12,LAUF824.h,9,bold);if(model.showAbsenceSum&&total.miss!==null&&total.miss!==undefined)center(laufUE824(total.miss),mi-6,y,12,LAUF824.h,8);}
  });
  // A teacher header spans adjacent dates, exactly as the handwritten form.
  for(let i=0;i<columns.length;){const a=columns[i];if(a.kind==='ma'){center('MA',LAUF824.x+i*LAUF824.w+1,40.5,LAUF824.w-2,17,10,bold);if(i>0)ln(LAUF824.x+i*LAUF824.w,41,LAUF824.x+i*LAUF824.w,57.1,1.1);i++;continue}
   let j=i+1;while(j<columns.length&&columns[j].kind==='unit'&&columns[j].teacher===a.teacher)j++;
   if(i>0)ln(LAUF824.x+i*LAUF824.w,41,LAUF824.x+i*LAUF824.w,57.1,1.1);let label=a.teacher||'';if(j-i===1&&label.includes(' '))label=label.trim().split(/\s+/).at(-1);put(label,LAUF824.x+i*LAUF824.w+3,52.44,(j-i)*LAUF824.w-6,10.92,bold);i=j;
  }
  if(columns.length&&columns.length<LAUF824.cols)ln(LAUF824.x+columns.length*LAUF824.w,41,LAUF824.x+columns.length*LAUF824.w,57.1,1.1);
  columns.forEach((col,k)=>{const x=LAUF824.x+k*LAUF824.w;if(col.kind==='ma'){students.forEach((s,i)=>markGrade(col.grades[s.id],x,LAUF824.y+i*LAUF824.h));return;}
   center(String(col.week),x+1,59,LAUF824.w-2,17,9);const a=col.date.split('-');center(Number(a[2])+'.'+Number(a[1])+'.',x+1,76.2,LAUF824.w-2,16.3,9);
   if(col.cancel){for(let i=0;i<LAUF824.rows;i++){const y=LAUF824.y+i*LAUF824.h;hatching(x+1.1,y+1.1,12.0,LAUF824.h-2.2);hatching(x+14.2,y+1.1,11.5,LAUF824.h-2.2);}}
   students.forEach((s,i)=>{const y=LAUF824.y+i*LAUF824.h,a=col.cells[s.id];if(!a||['blank','cancel'].includes(a.kind))return;
    if(a.kind==='absent'){hatching(x+1.1,y+1.1,12,LAUF824.h-2.2);hatching(x+14.2,y+1.1,11.5,LAUF824.h-2.2)}if(a.kind==='present')check(x+13.44,y);else center(laufUE824(a.hours),x+14,y,12,LAUF824.h,8.5,bold);
   });
   if(col.exercise!==''&&col.exercise!==null)center(laufUE824(col.exercise),x+1,323.28,LAUF824.w-2,14.4,9);
   if(col.productive!==''&&col.productive!==null)center(laufUE824(col.productive),x+1,337.92,LAUF824.w-2,14.16,9);
   workText(col.topic,x);
  });
  if(colChunks.length>1||studentChunks.length>1)put('Fortsetzung '+(bi*studentChunks.length+si+1)+' / '+(colChunks.length*studentChunks.length),730,31,80,7.5,font,'right');
 }
 }
 for(const draw of delayed)await draw();
 // Shift the complete finished form (including the original template and Unicode images)
 // by 5 mm. A4 landscape and all original column widths remain unchanged.
 const leftMargin=5*72/25.4;
 for(const sheet of doc.getPages())sheet.translateContent(leftMargin,0);
 const first=models[0];doc.setTitle('Laufzettel – '+first.classCode+' / '+(models.length>1?(first.parentGroupName||first.groupName)+' / Untergruppen':first.groupName));doc.setProducer('HTL Praxis');return doc.save();
}
let laufzettelBusy824=false;
async function exportLaufzettel824(cid,gid,opts){
 if(laufzettelBusy824)return;
 laufzettelBusy824=true;const el=document.getElementById('laufStatus824'),buttons=['laufPrint824','laufZip826'].map(id=>document.getElementById(id)).filter(Boolean);buttons.forEach(b=>b.disabled=true);if(el)el.textContent='Laufzettel wird erstellt …';let win=null;
 if(!opts.zip826)try{win=window.open('','_blank');if(win){win.opener=null;win.document.title='Laufzettel';win.document.body.textContent='Laufzettel wird erstellt …'}}catch(_){win=null}
 try{
  const models=laufModels826(cid,gid,opts),first=models[0],base=m=>pdfSafeName(m.classCode+'_'+m.groupName+'_'+m.year+'_'+m.semester+'_'+m.start+'_'+m.end),batch=pdfSafeName(first.classCode+'_'+(first.parentGroupName||first.groupName)+'_'+(first.partitionName||'Gruppe')+'_Untergruppen_'+first.start+'_'+first.end);
  if(opts.zip826){const files=[];for(let i=0;i<models.length;i++){if(el)el.textContent='Laufzettel '+(i+1)+' / '+models.length+' wird erstellt …';files.push({name:String(i+1).padStart(2,'0')+'_Laufzettel_'+base(models[i])+'.pdf',data:await makeLaufzettel824(models[i])})}downloadReport823(pdfZipArchive(files),'Laufzettel_'+batch+'.zip','application/zip');if(el)el.textContent=files.length+' Laufzettel als einzelne PDFs im ZIP erstellt.';}
  else{const bytes=await makeLaufzettel824(models),name='Laufzettel_'+(models.length>1?batch:base(first))+'.pdf';if(win&&!win.closed){const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));try{win.location.href=url;setTimeout(()=>URL.revokeObjectURL(url),600000)}catch(_){URL.revokeObjectURL(url);downloadReport823(bytes,name,'application/pdf')}}else downloadReport823(bytes,name,'application/pdf');if(el)el.textContent='PDF erstellt – '+models.length+' Laufzettel; im PDF-Programm drucken oder speichern.';}
 }catch(err){console.error(err);try{win?.close()}catch(_){}if(el)el.textContent='PDF-Ausgabe fehlgeschlagen: '+err.message;alert('Laufzettel konnte nicht erstellt werden: '+err.message)}finally{laufzettelBusy824=false;buttons.forEach(b=>b.disabled=false);if(typeof scheduleAutoSync==='function')scheduleAutoSync();}
}
function openGroupLaufzettel824(cid,gid,tid=''){
 const c=cls(cid),g=c?.groups.find(x=>x.id===gid);if(!g)return;const saved=c.laufzettel824||{},units=classUnits(cid,gid),t=transitionList(cid,gid).find(x=>x.id===tid),today=laufIso824(),ref=t?.end||units.filter(u=>u.date<=today).at(-1)?.date||today,sem=laufSemester824(c,ref),students=groupStudents(cid,gid);
 const defaultRange=(n,second=sem.second)=>({start:n===2?second:sem.start,end:[today,n===2?sem.yearEnd:laufPrevDay824(second)].sort()[0]});
 const range=t?{start:t.start,end:t.end}:defaultRange(sem.semester);
 if(range.end<range.start)range.end=range.start;
 const input=(id,label,v,type='text')=>`<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${escapeHtml(v||'')}"></div>`;
 openModal(`<h2>Laufzettel · ${escapeHtml(c.code)} / ${escapeHtml(g.name)}</h2><p>Originalformular A4 quer. Anwesenheit, Fehlstunden, Lehrpersonen, Arbeiten und MA-Noten stammen aus den gespeicherten Einheiten bzw. Gruppenwechseln.</p><div class="form-grid"><div class="field"><label>Semester</label><select id="laufSem824"><option value="1" ${sem.semester===1?'selected':''}>1. Semester</option><option value="2" ${sem.semester===2?'selected':''}>2. Semester</option></select></div>${input('laufSecond824','Beginn 2. Semester (anpassbar)',sem.second,'date')}${input('laufStart824','Zeitraum von',range.start,'date')}${input('laufEnd824','Zeitraum bis',range.end,'date')}${input('laufTeacher824','Klassenlehrer',saved.classTeacher??c.classTeacher??'')}${input('laufHead824','Klassenvorstand',saved.classHead??c.classHead??'')}</div><div class="toolbar"><button type="button" class="btn secondary" id="laufWhole824">Gesamtes Semester (bis heute)</button>${t?'<button type="button" class="btn secondary" id="laufSection824">Nur dieser Abschnitt</button>':''}</div>${subgroupExportMarkup826(g,tid)}<label class="inline-check"><input id="laufMA824" type="checkbox" checked> MA-Vorschlag am Ende des noch nicht abgeschlossenen Abschnitts</label><label class="inline-check"><input id="laufSemGrade824" type="checkbox" ${saved.semesterGrade?'checked':''}> Vorläufige Semesternote auch rechts im Notenfeld eintragen</label><label class="inline-check"><input id="laufMissSum826" type="checkbox" ${saved.absenceSum826===true?'checked':''}> Fehlstunden rechts summieren (Semester bis zum ausgewählten Enddatum)</label><p class="small">MA-Noten und Semesternoten werden mit demselben Notenschlüssel, Gewichtungen und Zusatzpunkten wie die Schülerauswertung neu berechnet. MA = Abschnitt; Semesternote = Semester bis zum gewählten Enddatum. Bei gleicher Einheitenauswahl sind die Noten identisch. Fehlstunden je Tag bleiben immer sichtbar; die Summe rechts wird nur auf Wunsch eingetragen.</p><label class="inline-check"><input id="laufSavedMA825" type="checkbox"> Gespeicherte MA-Noten ausdrücklich verwenden (können vom aktuellen Bewertungsstand abweichen)</label><details class="section-card" open><summary>Notenvorschau</summary><div id="laufGradePreview825"></div></details><details class="section-card"><summary>Übung / Produktiv (EH) – optional</summary><p class="small">Nur bekannte Stunden eintragen, unbekannte bleiben leer. Angaben werden bei den Einheiten gespeichert.</p><div class="table-wrap" id="laufUnits824"></div></details><details class="section-card"><summary>Vor- und Nachnamen prüfen</summary><p class="small">Bei vorhandenen Namen im Format „Nachname Vorname“ wird automatisch getrennt. Korrekturen gelten nur für das Laufzettel-Formular.</p><div class="table-wrap"><table><thead><tr><th>Nachname</th><th>Vorname</th></tr></thead><tbody>${students.map(s=>{const n=laufName824(s);return `<tr data-lauf-person824="${escapeHtml(s.id)}"><td><input aria-label="Nachname" data-lauf-last824 value="${escapeHtml(n.last)}"></td><td><input aria-label="Vorname" data-lauf-first824 value="${escapeHtml(n.first)}"></td></tr>`}).join('')}</tbody></table></div></details><div class="modal-actions"><button class="btn secondary" id="laufBack824">Zurück</button><button class="btn" id="laufPrint824">Laufzettel / PDF erstellen</button><button class="btn secondary" id="laufZip826" hidden>Einzelne PDFs je Untergruppe (ZIP)</button></div><p id="laufStatus824" role="status" aria-live="polite"></p>`);
 const $=id=>document.getElementById(id),draft={};
 function remember(){modal.querySelectorAll('[data-lauf-u824]').forEach(row=>{draft[row.dataset.laufU824]={exercise:row.querySelector('[data-lauf-ex824]').value,productive:row.querySelector('[data-lauf-pr824]').value}})}
 function unitRows(){remember();const start=$('laufStart824').value,end=$('laufEnd824').value;$('laufUnits824').innerHTML='<table><thead><tr><th>Datum / Arbeit</th><th>Übung / EH</th><th>Produktiv / EH</th></tr></thead><tbody>'+units.filter(u=>u.date>=start&&u.date<=end).map(u=>{const v=draft[u.id]||u.laufzettel824||{};return `<tr data-lauf-u824="${escapeHtml(u.id)}"><td>${escapeHtml(fmtDate(u.date))} · ${escapeHtml(u.topic||'')}</td><td><input type="number" min="0" step="any" data-lauf-ex824 value="${escapeHtml(v.exercise??'')}"></td><td><input type="number" min="0" step="any" data-lauf-pr824 value="${escapeHtml(v.productive??'')}"></td></tr>`}).join('')+'</tbody></table>';}
 function partitionSelection(){return {subgroupPlanId:$('laufPlan826')?.value||'',subgroupId:$('laufPart826')?.value||'all'}}
 function updatePartitionOptions(){
  const select=$('laufPart826'),plan=subgroupPlan826(g,$('laufPlan826')?.value||'');if(!select){updatePartitionInfo();return;}
  const rows=plan?subgroupPartitions826(plan,students).filter(x=>x.students.length):[];
  select.innerHTML=plan?'<option value="all">Alle Untergruppen – getrennte Laufzettel</option>'+rows.map(r=>`<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)} (${r.students.length} Schüler)</option>`).join(''):'<option value="all">Ein Laufzettel für die Gesamtgruppe</option>';select.disabled=!plan;
  updatePartitionInfo();
 }
 function updatePartitionInfo(){
  const {subgroupPlanId,subgroupId}=partitionSelection(),plan=subgroupPlan826(g,subgroupPlanId),rows=plan?subgroupPartitions826(plan,students).filter(x=>x.students.length):[];
  const info=$('laufPartInfo826'),zip=$('laufZip826');
  if(info)info.textContent=!plan?students.length+' Schüler auf dem Gesamtgruppen-Laufzettel.':subgroupId==='all'?rows.length+' getrennte Laufzettel · '+students.length+' Schüler'+(rows.some(x=>x.id==='unassigned')?' · Nicht zugeordnete Schüler erhalten ein eigenes Blatt.':'.'):(rows.find(x=>x.id===subgroupId)?.students.length||0)+' Schüler auf diesem Laufzettel.';
  if(zip){zip.hidden=!(plan&&subgroupId==='all'&&rows.length>1);zip.style.display=zip.hidden?'none':''}
 }
 function gradePreview(){
  const start=$('laufStart824').value,end=$('laufEnd824').value;if(!start||!end||start>end){$('laufGradePreview825').textContent='Bitte einen gültigen Zeitraum wählen.';return;}
  const sem=Number($('laufSem824').value),second=$('laufSecond824').value;if(!second)return;
  try{
   const models=laufModels826(cid,gid,{start,end,semester:sem,semester2Start:second,semesterGrade:true,autoMA:$('laufMA824').checked,useSavedMA:$('laufSavedMA825').checked,...partitionSelection()}),E=escapeHtml;
   $('laufGradePreview825').innerHTML=models.map(model=>{const markers=model.cols.filter(x=>x.kind==='ma');return `${model.subgroupName?'<h4>'+E(model.subgroupName)+'</h4>':''}<div class="table-wrap"><table><thead><tr><th>Schüler</th>${markers.map(m=>`<th>MA<br>${E(fmtDate(m.start||m.date))} – ${E(fmtDate(m.end||m.date))}</th>`).join('')}<th>Semester bis ${E(fmtDate(end))}</th><th>Alle Gruppeneinheiten<br>(Schülerauswertung)</th></tr></thead><tbody>${model.students.map(row=>{const s=students.find(s=>s.id===row.id);return `<tr><td>${E(s?.name||row.last+' '+row.first)}</td>${markers.map(m=>`<td>${E(m.grades[row.id]||'–')}</td>`).join('')}<td>${E(model.totals[row.id]?.grade||'–')}</td><td>${E(s?laufGrade824(c,g,s,units)||'–':'–')}</td></tr>`}).join('')}</tbody></table></div>`}).join('');
  }catch(e){$('laufGradePreview825').textContent=e.message}
 }
 if($('laufPlan826')){$('laufPlan826').onchange=()=>{updatePartitionOptions();gradePreview()};$('laufPart826').onchange=()=>{updatePartitionInfo();gradePreview()}}updatePartitionOptions();
 const whole=()=>{const r=defaultRange(Number($('laufSem824').value),$('laufSecond824').value||sem.second);$('laufStart824').value=r.start;$('laufEnd824').value=r.end<r.start?r.start:r.end;unitRows();gradePreview()};
 $('laufWhole824').onclick=whole;$('laufSem824').onchange=whole;if(t)$('laufSection824').onclick=()=>{$('laufStart824').value=t.start;$('laufEnd824').value=t.end;$('laufSem824').value=String(sem.semester);unitRows();gradePreview()};
 $('laufStart824').onchange=$('laufEnd824').onchange=()=>{unitRows();gradePreview()};for(const id of ['laufSecond824','laufMA824','laufSavedMA825'])$(id).onchange=gradePreview;unitRows();gradePreview();
 $('laufBack824').onclick=()=>{closeModal();if(tid)groupTransitionDialog(cid,gid,tid)};
 function runLaufExport826(zip826=false){
  if(laufzettelBusy824)return;remember();const start=$('laufStart824').value,end=$('laufEnd824').value,second=$('laufSecond824').value,semester=Number($('laufSem824').value);
  if(!start||!end||start>end||!second||second<=sem.start||second>sem.yearEnd)return alert('Bitte gültigen Zeitraum und Semesterbeginn eingeben.');
  const lower=semester===2?second:sem.start,upper=semester===2?sem.yearEnd:laufPrevDay824(second);if(start<lower||end>upper)return alert('Der Zeitraum muss vollständig im ausgewählten Semester liegen. Bitte Semester oder Zeitraum anpassen.');
  if(Object.values(draft).some(v=>Object.values(v).some(x=>x!==''&&(!Number.isFinite(Number(x))||Number(x)<0))))return alert('Übungs- und Produktivstunden müssen null oder positiv sein.');
  const names={};modal.querySelectorAll('[data-lauf-person824]').forEach(row=>{names[row.dataset.laufPerson824]={last:row.querySelector('[data-lauf-last824]').value.trim(),first:row.querySelector('[data-lauf-first824]').value.trim()}});
  const settings={...saved,classTeacher:$('laufTeacher824').value.trim(),classHead:$('laufHead824').value.trim(),semester2Start:second,semesterGrade:$('laufSemGrade824').checked,absenceSum826:$('laufMissSum826').checked};
  let changed=JSON.stringify(c.laufzettel824||{})!==JSON.stringify(settings);c.laufzettel824=settings;
  for(const s of students){const n=names[s.id];if(n&&JSON.stringify(n)!==JSON.stringify(laufName824(s))){s.laufzettelName824=n;changed=true}}
  for(const u of units){if(!draft[u.id])continue;const d=draft[u.id],old=u.laufzettel824||{};if((d.exercise??'')!==String(old.exercise??'')||(d.productive??'')!==String(old.productive??'')){u.laufzettel824=d;changed=true}}
  if(changed)saveState();
  return exportLaufzettel824(cid,gid,{...settings,start,end,semester,autoMA:$('laufMA824').checked,useSavedMA:$('laufSavedMA825').checked,names,unitValues:draft,...partitionSelection(),zip826});
 }
 $('laufPrint824').onclick=()=>runLaufExport826(false);$('laufZip826').onclick=()=>runLaufExport826(true);
}
