'use strict';

function control(id,label,glyph,variant='round',key=''){
  const popup=['addScope','addColumn','addClip','filter','search'].includes(id);
  return `<button type="button" class="${variant}" id="${id}" aria-label="${esc(label)}" data-hint="${esc(label)}"${popup?' aria-haspopup="dialog" aria-expanded="false"':''}${key?` data-key="${key}"`:''}>${icon(glyph,glyph==='plus'?23:20)}</button>`;
}

// One label for mouse and keyboard, outside scroll containers and clipping cards.
(()=>{
  const tip=document.getElementById('tip');
  let timer,anchor;
  function hide(){
    clearTimeout(timer);
    anchor=null;
    tip.hidden=true;
  }
  function show(button,delay){
    if(!button||button===anchor||button.disabled||button.getAttribute('aria-expanded')==='true')return;
    hide();
    anchor=button;
    timer=setTimeout(()=>{
      if(!button.isConnected||!button.getClientRects().length)return hide();
      tip.textContent=button.dataset.hint;
      if(button.dataset.key){
        const key=document.createElement('kbd');
        key.textContent=button.dataset.key;
        tip.append(key);
      }
      tip.hidden=false;
      const r=button.getBoundingClientRect();
      const left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,r.left+(r.width-tip.offsetWidth)/2));
      const above=r.top-tip.offsetHeight-7;
      tip.style.left=left+'px';
      tip.style.top=(above>6?above:r.bottom+7)+'px';
    },delay);
  }
  function hover(e){
    if(e.pointerType==='mouse')show(e.target.closest('[data-hint]'),480);
  }
  document.addEventListener('pointerover',hover);
  document.addEventListener('pointermove',hover);
  document.addEventListener('pointerout',e=>{
    if(anchor&&!anchor.contains(e.relatedTarget))hide();
  });
  document.addEventListener('focusin',e=>show(e.target.closest('[data-hint]:focus-visible'),150));
  document.addEventListener('focusout',hide);
  document.addEventListener('keydown',hide,true);
  document.addEventListener('pointerdown',hide,true);
  document.addEventListener('scroll',hide,true);
  window.addEventListener('resize',hide);
  window.addEventListener('blur',hide);
})();

// Let people discover shortcuts in context without adding permanent labels.
(()=>{
  let timer;
  function clear(){
    clearTimeout(timer);
    document.body.classList.remove('showKeys');
  }
  document.addEventListener('keydown',e=>{
    if(e.key!=='Shift')return clear();
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable]'))return;
    timer=setTimeout(()=>document.body.classList.add('showKeys'),380);
  });
  document.addEventListener('keyup',e=>{if(e.key==='Shift')clear()});
  document.addEventListener('pointerdown',clear);
  window.addEventListener('blur',clear);
})();
