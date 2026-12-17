'use strict';
// Shared image/file intake. Clipboard contents are only read during an explicit upload action.
function imageIntake7528(options){
 const opts=options||{};
 if(document.querySelector('[data-image-intake]'))return;
 const overlay=document.createElement('div');overlay.setAttribute('data-image-intake','1');
 overlay.className='image-intake820';
 overlay.innerHTML='<section role="dialog" aria-modal="true" aria-label="Bild oder Datei einfügen" class="image-intake-card820"><h2>Foto / Skizze einfügen</h2><p>Screenshot kopieren und hier <b>Strg + V</b> drücken oder eine Datei auswählen. Bilder können auch hierher gezogen werden.</p><div data-drop style="border:2px dashed #888;border-radius:10px;padding:20px;text-align:center;margin:12px 0">Bild aus Zwischenablage oder Datei hier ablegen</div><p data-status aria-live="polite"></p><div class="image-intake-actions820"><button type="button" data-camera class="btn secondary">📷 Foto aufnehmen</button><button type="button" data-select class="btn">Datei auswählen</button><button type="button" data-cancel class="btn secondary">Abbrechen</button></div><input type="file" data-file data-no-auto-camera="1" hidden></section>';
 const input=overlay.querySelector('[data-file]'),drop=overlay.querySelector('[data-drop]'),status=overlay.querySelector('[data-status]');
 input.accept=opts.accept||(opts.pdf?'image/*,.pdf,application/pdf':'image/*');
 let busy=false;
 function close(){document.removeEventListener('paste',paste,true);document.removeEventListener('keydown',key,true);overlay.remove();if(typeof scheduleAutoSync==='function')scheduleAutoSync()}
 async function receive(file){if(!file||busy)return;const isImage=/^image\//.test(file.type),isPdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name||'');if(!isImage&&!(opts.pdf&&isPdf)){status.textContent='Bitte ein Bild'+(opts.pdf?' oder PDF':'')+' verwenden.';return}busy=true;status.textContent='Datei wird verarbeitet ...';try{await opts.onFile(file);close()}catch(e){status.textContent='Fehler: '+(e?.message||e);busy=false}}
 function paste(e){if(!overlay.isConnected)return;const items=Array.from(e.clipboardData?.items||[]);const images=items.filter(i=>i.kind==='file'&&(/^image\//.test(i.type)||(opts.pdf&&i.type==='application/pdf')));if(!images.length)return;e.preventDefault();e.stopPropagation();const item=images[0],file=item.getAsFile();if(file)receive(new File([file],`Zwischenablage_${Date.now()}.${file.type==='application/pdf'?'pdf':'png'}`,{type:file.type||'image/png'}));if(images.length>1)status.textContent='Die erste Datei wird eingefuegt. Weitere Dateien bitte einzeln einfügen.'}
 function key(e){if(e.key==='Escape'){e.preventDefault();close()}}
 overlay.querySelector('[data-cancel]').onclick=close;
 overlay.querySelector('[data-select]').onclick=()=>input.click();
 const camera=document.createElement('input');camera.type='file';camera.accept='image/*';camera.setAttribute('capture','environment');camera.setAttribute('data-camera-proxy','1');camera.hidden=true;overlay.querySelector('section').appendChild(camera);
 overlay.querySelector('[data-camera]').onclick=()=>camera.click();camera.onchange=()=>{if(camera.files?.[0])receive(camera.files[0]);camera.value=''};
 input.onchange=()=>{if(input.files?.[0])receive(input.files[0])};
 overlay.addEventListener('dragover',e=>{e.preventDefault();drop.style.borderColor='#1684d8'});
 overlay.addEventListener('dragleave',()=>{drop.style.borderColor='#888'});
 overlay.addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer?.files?.[0])receive(e.dataTransfer.files[0])});
 document.addEventListener('paste',paste,true);document.addEventListener('keydown',key,true);
 document.body.append(overlay);
}
