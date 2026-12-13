'use strict';
// Use short, interruptible motion. Layout and keyboard focus change immediately.
const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function motion(el,frames,duration=210,delay=0){
  if(!el?.animate||reduced())return;
  return el.animate(frames,{duration,delay,easing:'cubic-bezier(.22,.75,.22,1)',fill:'backwards'});
}
function animateList(root){
  if(!root)return;
  [...root.children].slice(0,10).forEach((el,i)=>motion(el,[
    {opacity:.25,translate:'0 7px'},{opacity:1,translate:'0 0'}
  ],220,i*26));
}
function animateProjectTab(previous){
  if(reduced()||previous==null)return;
  const active=$('.projecthead nav [aria-current]');
  const from=$('.projecthead nav [data-go="'+previous+'"]');
  if(!active||!from||active===from)return;
  // Measure both tabs in the new layout. Board pages can be wider.
  const offset=from.offsetLeft-active.offsetLeft+(from.offsetWidth-active.offsetWidth)/2;
  active.style.setProperty('--tab-start',offset+'px');
  active.style.setProperty('--tab-scale',from.offsetWidth/active.offsetWidth);
  active.classList.add('tabChanged');
  motion($('svg',active),[{scale:.88},{scale:1.16,rotate:'-6deg',offset:.58},{scale:1,rotate:'0deg'}],290);
}
function animateScreen(direction){
  if(direction==='refresh'||reduced())return;
  const target=sheet.open?sheet:$('.content');
  if(!target)return;
  if(sheet.matches('.reader,.documentEditor')){
    motion(target,[{opacity:.55},{opacity:1}],160);
    return;
  }
  const back=direction==='back';
  motion(target,[{opacity:.35,translate:back?'-12px 0':sheet.open?'12px 0':'0 7px'},
    {opacity:1,translate:'0 0'}],235);
  if(!sheet.open){
    animateList($('.projects')||$('.documents')||$('.stack'));
    if(!editHills){
      $$('#chart .marker').forEach((dot,i)=>motion(dot,[
        {opacity:0,translate:'0 -8px'},{opacity:1,translate:'0 1px',offset:.72},{translate:'0 0'}
      ],280,80+30*i));
    }
  }
}
function animatePin(id){
  const button=$('.openPin[data-id="'+id+'"]');
  motion(pins.classList.contains('shut')?pins:button?.parentElement||$('#pinToggle'),[
    {opacity:.5,translate:'0 22px',rotate:'-3deg'},{translate:'0 -3px',rotate:'1deg',offset:.8},{opacity:1,translate:'0 0',rotate:'0deg'}
  ],290);
}
function boardMotion(){
  const nodes=()=>$$('.lane[data-lane],.card[data-id]');
  const key=el=>el.dataset.id?'card-'+el.dataset.id:'lane-'+el.dataset.lane;
  if(reduced())return ()=>{};
  const before=new Map(nodes().map(el=>[key(el),el.getBoundingClientRect()]));
  return ()=>{
    const offsets=new Map();
    for(const el of nodes()){
      const old=before.get(key(el));
      if(!old){
        if(el.dataset.id)motion(el,[{opacity:.15,translate:'0 7px'},{opacity:1,translate:'0 0'}],200,45);
        else motion(el,[{opacity:0,translate:'0 12px'},{opacity:1,translate:'0 0'}],260,50);
        continue;
      }
      const now=el.getBoundingClientRect();
      let x=old.left-now.left,y=old.top-now.top;
      if(el.dataset.id){
        const parent=offsets.get(el.closest('.lane'));
        if(parent){x-=parent.x;y-=parent.y}
      }else offsets.set(el,{x,y});
      if(Math.abs(x)+Math.abs(y)>1)motion(el,[{translate:x+'px '+y+'px'},{translate:'0 0'}],260);
    }
  };
}
