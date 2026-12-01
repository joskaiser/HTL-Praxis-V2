'use strict';
// Shared image/file intake. Clipboard contents are only read during an explicit upload action.
function imageIntake7528(options){
 const opts=options||{};
 const overlay=document.createElement('div');
 overlay.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.58);display:flex;align-items:center;justify-content:center;padding:16px';
 overlay.innerHTML='<section role="dialog" aria-modal="true" aria-label="Bild oder Datei einfuegen" style="background:var(--card,#fff);color:var(--text,#222);padding:22px;border-radius:12px;max-width:480px;width:100%;box-shadow:0 12px 35px #0005"><h2>Foto / Skizze einfuegen</h2><p>Screenshot kopieren und hier <b>Strg + V</b> druecken oder eine Datei auswaehlen. Bilder koennen auch hierher gezogen werden.</p><div data-drop style="border:2px dashed #888;border-radius:10px;padding:20px;text-align:center;margin:12px 0">Bild aus Zwischenablage oder Datei hier ablegen</div><p data-status aria-live="polite"></p><div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button type="button" data-cancel class="btn secondary">Abbrechen</button><button type="button" data-camera class="btn secondary">📷 Foto aufnehmen</button><button type="button" data-select class="btn">Datei auswählen</button></div><input type="file" data-file hidden></section>';
 const input=overlay.querySelector('[data-file]'),drop=overlay.querySelector('[data-drop]'),status=overlay.querySelector('[data-status]');
 input.accept=opts.accept||'image/*,.pdf';
 let busy=false;
 function close(){document.removeEventListener('paste',paste,true);document.removeEventListener('keydown',key,true);overlay.remove()}
 async function receive(file){if(!file||busy)return;const isImage=/^image\//.test(file.type),isPdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name||'');if(!isImage&&!(opts.pdf&&isPdf)){status.textContent='Bitte ein Bild'+(opts.pdf?' oder PDF':'')+' verwenden.';return}busy=true;status.textContent='Datei wird verarbeitet ...';try{await opts.onFile(file);close()}catch(e){status.textContent='Fehler: '+(e?.message||e);busy=false}}
 function paste(e){if(!overlay.isConnected)return;const items=Array.from(e.clipboardData?.items||[]);const images=items.filter(i=>i.kind==='file'&&(/^image\//.test(i.type)||(opts.pdf&&i.type==='application/pdf')));if(!images.length)return;e.preventDefault();e.stopPropagation();const item=images[0],file=item.getAsFile();if(file)receive(new File([file],`Zwischenablage_${Date.now()}.${file.type==='application/pdf'?'pdf':'png'}`,{type:file.type||'image/png'}));if(images.length>1)status.textContent='Die erste Datei wird eingefuegt. Weitere Dateien bitte einzeln einfuegen.'}
 function key(e){if(e.key==='Escape'){e.preventDefault();close()}}
 overlay.querySelector('[data-cancel]').onclick=close;
 overlay.querySelector('[data-select]').onclick=()=>input.click();
 const camera=document.createElement('input');camera.type='file';camera.accept='image/*';camera.setAttribute('capture','environment');camera.hidden=true;overlay.appendChild(camera);
 const scan=document.createElement('button');scan.className='btn secondary';scan.textContent='Dokument scannen';overlay.querySelector('[data-camera]').after(scan);
 const scanInput=document.createElement('input');scanInput.type='file';scanInput.accept='image/*';scanInput.setAttribute('capture','environment');scanInput.hidden=true;overlay.append(scanInput);scan.onclick=()=>scanInput.click();scanInput.onchange=async()=>{const f=scanInput.files?.[0];if(!f)return;try{const result=await scanPreview813(f);if(result)await receive(result)}catch(e){status.textContent='Scan: '+e.message}scanInput.value=''};
 overlay.querySelector('[data-camera]').onclick=()=>camera.click();camera.onchange=()=>{if(camera.files?.[0])receive(camera.files[0]);camera.value=''};
 input.onchange=()=>{if(input.files?.[0])receive(input.files[0])};
 overlay.addEventListener('dragover',e=>{e.preventDefault();drop.style.borderColor='#1684d8'});
 overlay.addEventListener('dragleave',()=>{drop.style.borderColor='#888'});
 overlay.addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer?.files?.[0])receive(e.dataTransfer.files[0])});
 document.addEventListener('paste',paste,true);document.addEventListener('keydown',key,true);
 document.body.append(overlay);
}

function scanPreview813(file){return new Promise((resolve,reject)=>{
 const im=new Image(),url=URL.createObjectURL(file);im.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Bild nicht lesbar'))};im.onload=()=>{URL.revokeObjectURL(url);const panel=document.createElement('div');panel.style.cssText='position:fixed;inset:0;z-index:2147483640;background:white;color:#222;padding:16px;overflow:auto';panel.innerHTML='<h2>Dokument scannen</h2><canvas style="max-width:100%;max-height:65vh;display:block;margin:auto"></canvas><label>Darstellung <select><option value="none">Farbe</option><option value="grayscale(1)">Graustufen</option><option value="grayscale(1) contrast(2)">Kontrast</option></select></label> <button class="btn secondary" data-rotate>Drehen</button> <button class="btn secondary" data-cancel>Abbrechen</button> <button class="btn" data-save>Scan übernehmen</button>';document.body.append(panel);const c=panel.querySelector('canvas'),ctx=c.getContext('2d'),sel=panel.querySelector('select');let angle=0;function draw(){const scale=Math.min(1,1800/Math.max(im.width,im.height)),w=Math.round(im.width*scale),h=Math.round(im.height*scale);c.width=angle%180?h:w;c.height=angle%180?w:h;ctx.translate(c.width/2,c.height/2);ctx.rotate(angle*Math.PI/180);ctx.filter=sel.value;ctx.drawImage(im,-w/2,-h/2,w,h)}draw();sel.onchange=draw;panel.querySelector('[data-rotate]').onclick=()=>{angle=(angle+90)%360;draw()};panel.querySelector('[data-cancel]').onclick=()=>{panel.remove();resolve(null)};panel.querySelector('[data-save]').onclick=()=>c.toBlob(b=>{if(!b)return reject(Error('Scan konnte nicht gespeichert werden'));panel.remove();resolve(new File([b],'Scan_'+Date.now()+'.jpg',{type:'image/jpeg'}))},'image/jpeg',.82)};im.src=url;
})}
