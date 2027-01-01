/* NYX Polaroid Lab — progressive enhancement */
(() => {
  'use strict';
  const FILTERS = [
    ['Original','none'],['Noir','grayscale(1) contrast(1.18)'],['Y2K','saturate(1.55) hue-rotate(-8deg) contrast(1.04)'],
    ['Vintage','sepia(.42) contrast(1.08)'],['Soft Glam','brightness(1.08) saturate(.82) contrast(.94)'],
    ['Film Grain','contrast(1.12) saturate(.82)'],['Vogue','grayscale(.72) contrast(1.28) brightness(1.04)'],
    ['Warmfade','sepia(.24) saturate(1.22) brightness(1.04)'],['Dreamy','brightness(1.13) saturate(.86) blur(.25px)'],
    ['Chrome','saturate(.58) contrast(1.3) brightness(1.06)'],['Retro','sepia(.2) saturate(1.35) hue-rotate(-12deg)'],
    ['Flash','brightness(1.22) contrast(1.12) saturate(1.12)']
  ];
  const STORE = 'nyx-polaroid-gallery-v1';
  let activeFilter = FILTERS[0], facing = 'user', timerSeconds = 3, flashOn = true;
  const $ = id => document.getElementById(id);
  const toast = msg => { if (typeof showToast === 'function') showToast(msg, 'success'); };
  const css = document.createElement('style');
  css.textContent = `
    .plab-panel{background:var(--bg-secondary);border:1px solid var(--border);padding:20px;margin-top:14px}
    .plab-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
    .plab-title{font:700 22px 'Bodoni Moda',Georgia,serif;margin:0 0 14px}
    .plab-sub{font-size:11px;letter-spacing:.14em;color:var(--text-muted);text-transform:uppercase}
    .plab-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}
    .plab-btn{border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);padding:9px 12px;font:700 10px 'DM Sans',sans-serif;letter-spacing:.1em;text-transform:uppercase;cursor:pointer}
    .plab-btn.active{background:var(--accent-primary);color:#10100d;border-color:var(--accent-primary)}
    .plab-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
    .plab-filter{padding:9px 5px;font-size:10px}
    .plab-select{background:var(--bg-tertiary);color:var(--text-primary);border:1px solid var(--border);padding:9px}
    .plab-gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-top:12px}
    .plab-shot{position:relative;background:#111;padding:5px;border:1px solid var(--border)}
    .plab-shot img{display:block;width:100%;aspect-ratio:4/5;object-fit:cover}
    .plab-shot-actions{display:flex;gap:4px;margin-top:5px}.plab-shot-actions button{flex:1;padding:6px 3px;font-size:9px}
    .plab-empty{color:var(--text-muted);font-size:12px;padding:14px 0}
    .plab-range{width:100%;accent-color:var(--accent-primary)}
    @media(max-width:520px){.plab-panel{padding:14px}.plab-filters{grid-template-columns:repeat(3,minmax(0,1fr))}.plab-gallery{grid-template-columns:repeat(2,minmax(0,1fr))}}
  `;
  document.head.appendChild(css);
  function readGallery(){try{return JSON.parse(localStorage.getItem(STORE)||'[]')}catch{return []}}
  function writeGallery(items){try{localStorage.setItem(STORE,JSON.stringify(items));return true}catch(e){toast('Gallery storage is full — download your photo instead.');return false}}
  function panel(title,sub,inner){const el=document.createElement('section');el.className='plab-panel';el.innerHTML='<div class="plab-head"><h3 class="plab-title">'+title+'</h3><span class="plab-sub">'+sub+'</span></div>'+inner;return el}
  function init(){
    const controls=document.querySelector('.controls-section'); if(!controls || $('plabEnhancements')) return;
    const lab=panel('Polaroid Lab','MAKE IT YOURS',`
      <div class="plab-row">
        <button class="plab-btn" id="plabFlip" type="button">⇄ Flip camera</button>
        <label class="plab-sub" for="plabTimer">Self timer</label>
        <select class="plab-select" id="plabTimer"><option value="0">Off</option><option value="3" selected>3 sec</option><option value="5">5 sec</option><option value="10">10 sec</option></select>
        <button class="plab-btn active" id="plabFlash" type="button">Flash on</button>
        <button class="plab-btn" id="plabRandom" type="button">✦ Surprise me</button>
      </div>
      <p class="plab-sub">12 editorial looks</p><div class="plab-filters" id="plabFilters"></div>
      <div class="plab-row"><label class="plab-sub" for="plabZoom">Image scale</label><input class="plab-range" id="plabZoom" type="range" min="1" max="1.8" step=".05" value="1"></div>
      <div class="plab-row"><label class="plab-sub" for="plabFormat">Export</label><select class="plab-select" id="plabFormat"><option value="image/png">PNG · best quality</option><option value="image/jpeg">JPG · smaller file</option></select><button class="plab-btn" id="plabSave" type="button">Save to gallery</button></div>
    `);
    lab.id='plabEnhancements';
    const gallery=panel('Your contact sheet','SAVED ON THIS DEVICE',`<div class="plab-row"><button class="plab-btn" id="plabClearGallery" type="button">Clear gallery</button><span class="plab-sub" id="plabCount"></span></div><div class="plab-gallery" id="plabGallery"></div>`);
    const exportPanel=$('downloadBtn')?.closest('.control-panel');
    controls.insertBefore(lab,exportPanel||null); controls.insertBefore(gallery,exportPanel||null);
    const filterGrid=$('plabFilters');
    FILTERS.forEach(([name,filter],i)=>{const b=document.createElement('button');b.className='plab-btn plab-filter'+(!i?' active':'');b.type='button';b.textContent=name;b.addEventListener('click',()=>setFilter(i));filterGrid.appendChild(b)});
    $('plabTimer').addEventListener('change',e=>timerSeconds=Number(e.target.value));
    $('plabFlash').addEventListener('click',()=>{flashOn=!flashOn;$('plabFlash').classList.toggle('active',flashOn);$('plabFlash').textContent=flashOn?'Flash on':'Flash off'});
    $('plabFlip').addEventListener('click',flipCamera);
    $('plabRandom').addEventListener('click',randomLook);
    $('plabZoom').addEventListener('input',e=>{const c=activeCanvas();if(c)c.style.transform='scale('+e.target.value+')'});
    $('plabSave').addEventListener('click',saveShot);
    $('plabClearGallery').addEventListener('click',()=>{if(confirm('Clear every saved NYX photo on this device?')){writeGallery([]);renderGallery()}});
    $('capturePhoto')?.addEventListener('click',e=>{if(timerSeconds>0){e.stopImmediatePropagation();runTimedCapture()}},true);
    $('captureStrip')?.addEventListener('click',()=>{if(flashOn)flash()},true);
    renderGallery();
  }
  function activeCanvas(){return $('stripMode')?.classList.contains('active') ? $('stripCanvas') : $('polaroidCanvas')}
  function setFilter(i){activeFilter=FILTERS[i];document.querySelectorAll('.plab-filter').forEach((b,n)=>b.classList.toggle('active',n===i));const c=activeCanvas();if(c)c.style.filter=activeFilter[1];const s=$('stripCanvas');if(s)s.style.filter=activeFilter[1]}
  function randomLook(){const i=1+Math.floor(Math.random()*(FILTERS.length-1));setFilter(i);const frames=document.querySelectorAll('.frame-option');if(frames.length)frames[Math.floor(Math.random()*frames.length)].click();toast('A new look, just for this frame.')}
  async function flipCamera(){
    if(!navigator.mediaDevices?.getUserMedia){toast('Camera is not supported in this browser.');return}
    const previousFacing=facing;
    const old=typeof stream!=='undefined'?stream:null;
    facing=facing==='user'?'environment':'user';
    try{
      const next=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720},facingMode:{ideal:facing}},audio:false});
      const v=$('videoPreview');
      v.srcObject=next;
      await v.play();
      stream=next;
      if(old)old.getTracks().forEach(t=>t.stop());
      v.classList.add('active');
      $('capturePhoto').disabled=false;
      $('captureStrip').disabled=false;
      toast(facing==='user'?'Front camera ready':'Rear camera ready');
    }catch(e){
      facing=previousFacing;
      toast('Could not switch camera. Your current camera is still available.');
    }
  }
  function flash(){const c=document.querySelector('.canvas-container');if(!c)return;c.classList.remove('plab-flash');void c.offsetWidth;c.classList.add('plab-flash')}
  function runTimedCapture(){
    const button=$('capturePhoto');button.disabled=true;let n=timerSeconds;const overlay=$('countdownTimer');const number=overlay?.querySelector('.countdown-number');
    if(overlay)overlay.classList.add('active');if(number)number.textContent=n;
    const tick=()=>{if(n<=0){if(overlay)overlay.classList.remove('active');if(flashOn)flash();if(typeof capturePhoto==='function')capturePhoto();button.disabled=false;return}if(number)number.textContent=n;n--;setTimeout(tick,1000)};tick();
  }
  function filteredExport(canvas,format){const out=document.createElement('canvas');out.width=canvas.width;out.height=canvas.height;const c=out.getContext('2d');c.filter=activeFilter[1];c.drawImage(canvas,0,0);c.filter='none';return out.toDataURL(format,format==='image/jpeg'?.94:1)}
  function saveShot(){
    const source=activeCanvas();if(!source)return;
    const format=$('plabFormat').value;const data=filteredExport(source,format);const item={id:Date.now(),data,format,created:new Date().toISOString(),favorite:false};
    const items=readGallery();items.unshift(item);if(writeGallery(items.slice(0,30))){renderGallery();toast('Saved to your NYX contact sheet.')}
  }
  function renderGallery(){
    const root=$('plabGallery');if(!root)return;const items=readGallery();$('plabCount').textContent=items.length+' / 30 frames';root.innerHTML='';
    if(!items.length){root.innerHTML='<p class="plab-empty">Your saved frames will appear here. Capture something worth keeping.</p>';return}
    items.forEach(item=>{const card=document.createElement('article');card.className='plab-shot';const img=document.createElement('img');img.src=item.data;img.alt='Saved NYX Polaroid';const actions=document.createElement('div');actions.className='plab-shot-actions';
      const fav=document.createElement('button');fav.className='plab-btn';fav.textContent=item.favorite?'♥':'♡';fav.title='Toggle favourite';fav.onclick=()=>{item.favorite=!item.favorite;writeGallery(items);renderGallery()};
      const dl=document.createElement('button');dl.className='plab-btn';dl.textContent='↓';dl.title='Download';dl.onclick=()=>downloadData(item.data,'nyx-polaroid-'+item.id+(item.format==='image/png'?'.png':'.jpg'));
      const del=document.createElement('button');del.className='plab-btn';del.textContent='×';del.title='Delete';del.onclick=()=>{writeGallery(items.filter(x=>x.id!==item.id));renderGallery()};
      actions.append(fav,dl,del);card.append(img,actions);root.appendChild(card)
    })
  }
  function downloadData(data,name){const a=document.createElement('a');a.href=data;a.download=name;a.click()}
  window.addEventListener('DOMContentLoaded',init);
  function flashCSS(){const s=document.createElement('style');s.textContent='.plab-flash:after{content:"";position:absolute;inset:0;background:#fff;pointer-events:none;animation:plabFlash .32s ease-out forwards}@keyframes plabFlash{0%{opacity:.95}100%{opacity:0}}.canvas-container{position:relative;overflow:hidden}';document.head.appendChild(s)}
  flashCSS();
})();