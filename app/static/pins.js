'use strict';

const pins=document.getElementById('pins');
function visiblePins(){
  // Keep the original order in SQLite so reopening restores pins in place.
  const wanted=new Set(db.pins),matches=new Map();
  if(!wanted.size)return [];
  for(const p of activeProjects()){
    for(const c of p.cards)if(wanted.has(c.id))matches.set(c.id,{p,c});
  }
  return db.pins.map(id=>matches.get(id)).filter(Boolean);
}
function pinButton(c){
  const on=db.pins.includes(c.id),label=on?'Unpin card':'Pin to bottom';
  return `<button type="button" class="pinBtn" data-pin="${c.id}" aria-pressed="${on}" aria-label="${label}" data-hint="${label}" data-key="P">${icon('pin',17)}</button>`;
}
async function togglePin(id){
  if(busy||editHills){toast('Finish the current change before changing pins.');return}
  const on=db.pins.includes(id);
  const focus=$$('.unpin',pins).indexOf(document.activeElement);
  const ok=await commit(()=>{db.pins=on?db.pins.filter(n=>n!==id):[id,...db.pins]},{keepBindings:true});
  if(!ok){if(!visiblePins().length)pins.hidden=true;return}
  for(const button of $$('.pinBtn[data-pin="'+id+'"]')){
    const label=on?'Pin to bottom':'Unpin card';
    button.setAttribute('aria-pressed',String(!on));
    button.setAttribute('aria-label',label);
    button.dataset.hint=label;
  }
  drawPins(!pins.hidden&&!pins.classList.contains('shut'),focus);
  animatePin(id);
  toast(on?'Unpinned':isComplete(findCard(id).p)?'Pin saved for when you reopen the project':'Pinned to the bottom');
}

// The toggle stays in place. The cards spread upward so the most recent
// pin is always the closest, even if the rest of the stack needs to scroll.
let pinTimer;
function spreadPins(open){
  clearTimeout(pinTimer);
  if(pins.hidden)return;
  const list=$('.pinTabs',pins);
  if(!list)return;
  pins.classList.toggle('shut',!open);
  if(!open)pins.classList.remove('held');
  $('#pinToggle').setAttribute('aria-expanded',String(open));
  list.inert=!open;
  if(!open)list.scrollTop=0;
}
function drawPins(expanded=false,focus=-1){
  clearTimeout(pinTimer);
  const entries=visiblePins();
  if(!entries.length)expanded=false;
  const scroll=expanded?$('.pinTabs',pins)?.scrollTop:0;
  pins.hidden=!entries.length;
  if(!expanded)pins.className='shut';
  pins.innerHTML=`<button id="pinToggle" aria-controls="pinList" aria-expanded="${expanded}" aria-label="Pinned cards, ${entries.length}">
    ${icon('pin',20)}<span>Pinned</span><b>${entries.length}</b>${icon('down',15)}</button>
    <div id="pinList" class="pinTabs" ${expanded?'':'inert'}>${entries.map(({p,c},i)=>{
      const scope=p.hills.find(h=>h.id===c.scope);
      const color=c.golden?'#edab24':scope?Hill.palette[scope.color]:'var(--spot)';
      const lane=columns(p).find(col=>col.id===c.lane);
      return `<div class="pinTab" style="--i:${i}">
        <div class="pinPaper ${esc(lane?.color)}${c.golden?' goldPin':''}" style="--stripe:${color}">
          <button class="openPin" title="${esc(p.name+' · '+c.title)}" data-id="${c.id}">
            <small>${c.golden?icon('ticket',15):''}<span>${esc(p.name)}</span> #${c.id}</small>
            <b>${esc(c.title)}</b>
          </button>
          <button class="unpin" aria-label="Unpin ${esc(c.title)}" data-hint="Unpin" data-id="${c.id}">${icon('pin',18)}</button>
        </div></div>`;
    }).join('')}</div>`;
  if(scroll)$('.pinTabs',pins).scrollTop=scroll;
  if(expanded&&focus!==-1){
    const buttons=$$('.unpin',pins);
    (buttons[focus]||buttons.at(-1))?.focus({preventScroll:true});
  }
}
pins.onpointerenter=e=>{
  if(e.pointerType!=='mouse'||dragged||pins.hidden)return;
  clearTimeout(pinTimer);
  if(pins.classList.contains('shut'))pinTimer=setTimeout(()=>spreadPins(true),70);
};
pins.onpointerleave=e=>{
  if(e.pointerType!=='mouse')return;
  clearTimeout(pinTimer);
  if(!pins.classList.contains('held')&&!$(':focus-visible',pins))pinTimer=setTimeout(()=>spreadPins(false),175);
};
pins.onfocusin=e=>{
  if(e.target.matches(':focus-visible'))spreadPins(true);
};
pins.onfocusout=e=>{
  if(!pins.contains(e.relatedTarget)&&!pins.matches(':hover'))spreadPins(false);
};
pins.onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  if(button.id==='pinToggle'){
    const hold=pins.classList.toggle('held');
    spreadPins(hold);
    if(hold&&e.detail===0)$('.openPin',pins)?.focus();
    return;
  }
  const id=Number(button.dataset.id);
  if(button.matches('.unpin'))return togglePin(id);
  const pair=findCard(id);
  if(pair)viewCard(pair.c,pair.p);
};
pins.onkeydown=e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  const items=[$('#pinToggle'),...$$('.openPin',pins)];
  const current=items.indexOf(e.target.closest('.pinTab')?.querySelector('.openPin')||e.target);
  const target={ArrowUp:current+1,ArrowDown:current-1,Home:items.length-1,End:0}[e.key];
  if(target===undefined)return;
  e.preventDefault();
  spreadPins(true);
  items[Math.max(0,Math.min(target,items.length-1))].focus();
};
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||pins.hidden||pins.classList.contains('shut'))return;
  e.preventDefault();
  if(pins.contains(document.activeElement))$('#pinToggle').focus({preventScroll:true});
  spreadPins(false);
});
document.addEventListener('pointerdown',e=>{
  if(!pins.contains(e.target))spreadPins(false);
});
pins.ondragover=e=>{if(dragged){e.preventDefault();pins.classList.add('pinTarget')}};
pins.ondragleave=()=>pins.classList.remove('pinTarget');
pins.ondrop=e=>{
  if(!dragged)return;
  e.preventDefault();e.stopPropagation();
  const id=+dragged.dataset.id;
  dragged.classList.remove('dragging');dragged=null;
  $$('.lane.target,.card.insert').forEach(el=>el.classList.remove('target','insert'));
  pins.classList.remove('pinTarget');
  if(!db.pins.includes(id))togglePin(id);else drawPins();
};
