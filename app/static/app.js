'use strict';
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const sheet = $('#pageSheet'), main = $('main');
const shape = {
  ticket:'<path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v2m0 4v2m0 4v2"/><path d="m9 8 1.1 2.4 2.6.4-1.9 1.8.4 2.5L9 14l-2.2 1.1.4-2.5-1.9-1.8 2.6-.4Z" fill="currentColor" stroke="none"/>',
  moon:'<path d="M20.9 13A9 9 0 0 1 11 3a9 9 0 1 0 9.9 10Z"/>',

  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  Board:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M15 3v18"/>',
  grip:'<path d="M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1" stroke-width="3.6"/>',
  archive:'<path d="M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M9 13h6"/><rect x="2" y="4" width="20" height="5" rx="1.5"/>',
  'Hill chart':'<path d="M2 19c4 0 5-14 10-14s6 14 10 14M12 9v1m0 3v1m0 3v2"/>',
  'Check-ins':'<path d="M20 11a8.6 8.6 0 0 1-9 9 10 10 0 0 1-4-.8L3 21l1.2-4.9A9 9 0 1 1 20 11Z"/><path d="m8 11 2.5 2.5L15 9"/>',
  Docs:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 12h8M8 16h6"/>',
  pin:'<path d="M9 3h10v2l-2 2v5l3 3v1H8v-1l3-3V7L9 5ZM14 16v6" transform="rotate(35 12 12)"/>',
  mail:'<rect x="2" y="4.5" width="20" height="15" rx="3"/><path d="m3 6 9 7 9-7"/>',
  search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  x:'<path d="m6 6 12 12M6 18 18 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  filter:'<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  date:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18"/>',
  list:'<path d="m2 6 2 2 4-4M2 16l2 2 4-4M11 7h10m-10 10h10"/>',
  check:'<path d="m5 12 5 5 9-10"/>',
  todo:'<circle cx="12" cy="12" r="9" stroke-dasharray="3 4.07" stroke-width="2.4"/>',
  doing:'<circle cx="12" cy="12" r="9" stroke-width="2.4"/><path d="M12 6a6 6 0 0 1 0 12Z" stroke="none" fill="currentColor"/>',
  waiting:'<circle cx="12" cy="12" r="9" stroke-width="2.4"/><path stroke-width="2.5" d="M9.6 9v6m4.8-6v6"/>',
  done:'<circle cx="12" cy="12" r="10.5" stroke="none" fill="currentColor"/><path stroke="#fff" stroke-width="2.5" d="m7.5 12 3 3 6-6"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  pencil:'<path d="M3 21l5-1L21 7l-4-4L4 16ZM14 6l4 4"/>',
  settings:'<circle cx="12" cy="12" r="3.2"/><path d="M10 2h4l.6 2.7 2 .9 2.4-1.3 2.2 3.5-2 2v4.4l2 2-2.2 3.5-2.4-1.3-2 .9L14 22h-4l-.6-2.7-2-.9L5 19.7l-2.2-3.5 2-2V9.8l-2-2L5 4.3l2.4 1.3 2-.9Z"/>',
  trash:'<path d="M3 6h18M10 10v7m4-7v7M8 6V3h8v3M5 6l1 15h12l1-15"/>'
};
function icon(name, size=18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape[name]}</svg>`;
}
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const uid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const iso = (offset=0) => {
  const d = new Date();
  d.setDate(d.getDate()+offset);
  return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
};
const date = (d, long=false) => new Date(d+'T12:00:00').toLocaleDateString('en-US',
  long ? {weekday:'long',month:'long',day:'numeric',year:'numeric'} : {month:'short',day:'numeric'});
const when = d => d===iso()?'Today':d===iso(1)?'Tomorrow':d===iso(-1)?'Yesterday':date(d);
const NOT_NOW=-1,MAYBE=0,DONE=3;
const isOpen=c=>c.lane!==NOT_NOW&&c.lane!==DONE;
const isComplete=p=>p.status==='Complete';
const activeProjects=()=>db.projects.filter(p=>!isComplete(p));
const columns=p=>[
  {id:NOT_NOW,name:'Not now',color:'later'},
  {id:MAYBE,name:'Maybe?',color:'todo'},
  ...p.columns,
  {id:DONE,name:'Done',color:'done'}
];
const laneOptions=p=>columns(p).map(c=>[c.id,c.name.toUpperCase()]);
const laneName=(id,p=project)=>columns(p).find(c=>c.id===id)?.name||'Maybe?';
const laneClass=id=>columns(project).find(c=>c.id===id)?.color||'todo';
const laneIcon=id=>id===NOT_NOW?'history':id===DONE?'done':id===MAYBE?'todo':'doing';

const folded=new Map();
let filteredView=null;
const dayCount=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
function remaining(c,p=project){
  return !isComplete(p)&&p.archiveDays&&isOpen(c)?p.archiveDays-dayCount(iso(),c.active):Infinity;
}
function archiveNotice(days,short=false){
  if(days<=0)return 'Due for auto-archive';
  const unit=days===1?'day':'days';
  return short?`Auto-archives in ${days} ${unit}`:`Moves to NOT NOW after ${days} more inactive ${unit}.`;
}
function touch(c){c.active=iso();c.modified=Date.now()}
function transition(c,lane,automatic=false){
  c.lane=lane;
  c.completed=lane===DONE?iso():'';
  c.archived=lane===NOT_NOW?iso():'';
  c.automatic=automatic;
  touch(c);
}
function autoArchive(){
  for(const p of db.projects){
    for(const c of p.cards)if(remaining(c,p)<=0)transition(c,NOT_NOW,true);
  }
}
function expireIdle(){
  if(!db||busy||QuickEdit.active||!jump.hidden||$('#filters:popover-open')||sheet.open||editHills||dragged||$('#inlineCard'))return;
  if(db.projects.some(p=>p.cards.some(c=>remaining(c,p)<=0)))save(()=>{},'Inactive cards moved to NOT NOW');
}
function goldButton(card){
  const label=card.golden?'Remove Golden Ticket':'Make a Golden Ticket';
  return `<button type="button" class="goldBtn" aria-pressed="${!!card.golden}" aria-label="${label}" data-hint="${label}" data-key="G">${icon('ticket',19)}</button>`;
}
async function toggleGold(id){
  if(busy||editHills||$('#inlineCard input')?.value)return toast('Finish editing before changing priority.');
  const card=project.cards.find(c=>c.id===id);
  if(!card)return;
  const play=boardMotion();
  const state=snapshot();
  const ok=await commit(()=>{card.golden=!card.golden;touch(card)});
  if(!ok)return;
  paint('refresh',state);
  play();
  const selector=view?'.detail .goldBtn':'.card[data-id="'+id+'"] .goldBtn';
  const btn=$(selector);
  btn?.focus({preventScroll:true});
  if(card.golden)btn?.scrollIntoView({block:'nearest'});
  motion(btn,[{rotate:'-16deg',scale:1.55},{rotate:'7deg',scale:1.08,offset:.7},{rotate:'0deg',scale:1}],330);
  toast(card.golden?'Golden Ticket added':'Golden Ticket removed');
}
const labels = ['Design','Research','Content','Development','Feedback','Planning'];
const states = ['On track','At risk','Off track','On hold','Complete'];
const tools = [
  '<g fill="#85bafa"><rect x="3" y="6" width="12" height="15" rx="2.2" transform="rotate(-9 9 13)"/><rect x="9" y="3" width="12" height="16" rx="2.2" transform="rotate(6 15 11)"/><path d="m12 8 6 .5m-6 3.5 4 .3"/></g>',
  '<circle cx="16" cy="7" r="4.3" fill="#ffcd49"/><path d="M1 18 8 7q.5-.7 1.1 0l4.7 7 3.4-3q.7-.5 1 .2L23 19H2q-1 0-1-1Z" fill="#80d89e"/>',
  '<path d="M4 3.5h15a3 3 0 0 1 3 3v8a3.5 3.5 0 0 1-3.5 3.5H10l-5 3.6V18q-3 0-3-3v-9q0-2 2-2.5Z" fill="#ffb765"/><path d="m8 10.5 2.8 2.5 5.5-5.3"/>',
  '<path d="M5 2h10l5 5v14a1 1 0 0 1-1 1H5q-1 0-1-1V3q0-1 1-1Z" fill="#c6a9f6"/><path d="M14 2v6h6M8 12h8m-8 4h6"/>'
];
const toolIcon=(n,size=21)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#262721" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tools[n]}</svg>`;
Object.assign(shape,{
  star:'<path d="m12 2 3.2 6.4 7.1 1-5.15 5 .99 7L12 18l-6.3 3.4 1.15-7-5.15-5 7.1-1z" fill="currentColor"/>',
  home:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  shrink:'<path d="M21 10h-7V3m0 7 7-7M3 14h7v7m0-7-7 7"/>',
  columnPlus:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18m3-9h6m-3-3v6"/>',
  keyboard:'<rect x="1" y="5" width="22" height="14" rx="3"/><path d="M5 9h.01M8.5 9h.01M12 9h.01M15.5 9h.01M19 9h.01M6.5 12h.01M10 12h.01M13.5 12h.01M17 12h.01M8 15h8"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4"/>',
  projects:'<path d="M3 19V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18"/>',
  sun:'<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>',
  history:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v5l3 2"/>',
  expand:'<path d="M14 4h6v6m0-6-7 7M4 14v6h6m-6 0 7-7"/>',
  open:'<path d="M14 3h7v7m0-7L10 14M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  undo:'<path d="M8 5 3 10l5 5M3 10h11a6 6 0 0 1 6 6v3"/>',
  heading1:'<path d="M4 5v14m10-14v14M4 12h10m3.5 0 3-2v9" stroke-width="2.4"/>',
  notebook:'<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M3 7h4M3 12h4M3 17h4M10 8h6m-6 4h4"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
  lean:'<path d="m9 6 6 6-6 6"/>',
  back:'<path d="m15 6-6 6 6 6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 10a3 3 0 1 1 5 2q-2 1-2 2m0 3h.01"/>',
  clip:'<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
});
let docVersions=[],db,rev,project,page=6,filter='',query='',scopeFilter='',busy=false,timer;
let chartObserver, editHills=null;
window.addEventListener('beforeunload',event=>{
  if((sheet.open&&sheet.dirty)||QuickEdit.dirty||(editHills&&chartChanged())||busy||$('#inlineCard input')?.value){event.preventDefault();event.returnValue=true}
});
function toast(message,duration=2600,undo=null) {
  clearTimeout(timer);
  const notice=$('#toast');
  document.body.append(notice);
  notice.textContent=message;
  if(undo){
    const button=document.createElement('button');
    button.textContent='Undo';
    button.onclick=undo;
    notice.append(button);
  }
  notice.hidden=false;
  timer=setTimeout(()=>{notice.hidden=true;notice.replaceChildren()},duration);
}
function load(payload) {
  docVersions=payload.versions||[];
  db=payload.data;
  db.pins=(db.pins||[]).filter(id=>db.projects.some(p=>p.cards.some(c=>c.id===id)));
  // Early previews used YY-MM-DD for dates generated by the browser.
  for(const p of db.projects){
    p.columns??=[];p.files??=[];p.clips??=[];p.archiveDays??=30;
    for(const c of p.cards){
      c.active??=iso();
      const m=c.mail&&db.mail.find(m=>m.id===c.mail);
      if(m)linkMail(m,p);
    }
    for(const entry of [...p.checks,...p.history,...p.docs,...p.cards]){
      for(const field of ['date','completed']){
        if(/^\d{2}-\d{2}-\d{2}$/.test(entry[field]))entry[field]='20'+entry[field];
      }
    }
  }
  rev=payload.rev;
  project=db.projects.find(p=>p.id===project?.id) || db.projects[0];
}
async function commit(change,{path='/state',body=null,keepBindings=false,onError=toast}={}) {
  if(busy){onError('Still saving the previous change.');return false}
  busy=true;
  const previous=project, previousPage=page;
  const previousUI={filter,query,scopeFilter,folded:structuredClone(folded),filteredView:structuredClone(filteredView)};
  // Retain original object identities on failure. An open editor may retry
  // its save using the same references even after a network interruption.
  const undo=new Map();
  function track(item){
    if(!item||typeof item!=='object'||undo.has(item))return;
    undo.set(item,Array.isArray(item)?item.slice():{...item});
    Object.values(item).forEach(track);
  }
  track(db);
  try {
    change();
    autoArchive();
    if(path==='/state'&&body instanceof FormData)body.set('workspace',new Blob([JSON.stringify(db)],{type:'application/json'}));
    const res=await fetch(path,{method:'POST',headers:{'X-Daymark':'local','If-Match':rev},body:body??JSON.stringify(db)});
    if(!res.ok){
      const reason=await res.json().catch(()=>null);
      throw Error(typeof reason==='string'?reason:'Save failed (HTTP '+res.status+'). Try again.');
    }
    const result=await res.json();
    // In-place updates leave the page mounted. Retain the same
    // card, document and project objects as the workspace they edit.
    if(keepBindings){
      docVersions=result.versions||[];
      db.pins=result.data.pins;
      rev=result.rev;
    }else load(result);
    return true;
  } catch(e) {
    for(const [item,original] of undo){
      if(Array.isArray(item))item.length=0;
      else for(const key of Object.keys(item))if(!Object.hasOwn(original,key))delete item[key];
      Object.assign(item,original);
    }
    page=previousPage;
    project=previous;
    ({filter,query,scopeFilter,filteredView}=previousUI);
    folded.clear();
    previousUI.folded.forEach((value,key)=>folded.set(key,value));
    onError(e.message || 'Unable to save. Check the local server.');
    return false;
  } finally {busy=false;}
}
async function save(change,message,options){
  const before=view;
  if(!await commit(change,options))return false;
  sheet.dirty=false;
  if(before?.kind==='new-project'){
    view=null;closeSheet();remember();paint();
  }else if(before){
    afterReturn=message||'';
    back();
    return true;
  }else{
    if(page===6)paint('refresh',snapshot());
    else render();
  }
  if(message)toast(message);
  return true;
}
// Each status has a distinct silhouette as well as a color.
const statusArt=[
  '<circle cx="12" cy="12" r="10" fill="#58d890"/><path d="m7 12 3.4 3.5L17 8.7" stroke-width="2.5"/>',
  '<path d="M10 3.8q2-3.4 4 0l8 14.1q1.6 3.1-2 3.1H4q-3.6 0-2-3.1Z" fill="#ffcc47"/><path d="M12 9v4.3m0 3.6v.1" stroke-width="2.4"/>',
  '<path d="M8 2h8l6 6v8l-6 6H8l-6-6V8Z" fill="#ff8775"/><path d="m8.6 8.6 6.8 6.8m0-6.8-6.8 6.8" stroke-width="2.5"/>',
  '<rect x="2.5" y="2.5" width="19" height="19" rx="4" fill="#c6b3f8"/><path d="M9 8v8m6-8v8" stroke-width="3"/>',
  '<path d="M4 22V3h17v12H4" fill="#e1f4ff"/><path fill="#285880" stroke="none" d="M5 4h5v5H5zm10 0h5v5h-5zm-5 5h5v5h-5z"/>'
];
function statusIcon(i){
  if(i<0)return icon('todo',22);
  return `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="#1b2b26" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${statusArt[i]}</svg>`;
}
function compactStatus(label){
  const i=states.indexOf(label);
  return `<span class="status" role="img" aria-label="${label}" data-hint="${label}">${statusIcon(i)}</span>`;
}
function drawProjectStatus(){
  const button=$('#status'),i=states.indexOf(project.status);
  button.innerHTML=`<span class="status">${statusIcon(i)}${states[i]||'Set status'}</span>${icon('down',14)}`;
  button.setAttribute('aria-label',i<0?'Set project status':'Project status, '+states[i]);
  button.setAttribute('aria-haspopup','menu');
  button.setAttribute('aria-controls','popup');
  button.setAttribute('aria-expanded','false');
  button.onclick=()=>showStatusMenu(button,i);
  button.onkeydown=e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      showStatusMenu(button,i);
    }
  };
}
async function setProjectStatus(status){
  const p=project;
  if(p.status===status)return $('#status').focus({preventScroll:true});
  const reopening=isComplete(p);
  // Keep the board mounted so changing status preserves a quick-add draft.
  if(!await commit(()=>{
    p.status=status;
    // Time spent out of sight shouldn't immediately move cards to NOT NOW.
    if(reopening)for(const card of p.cards)if(remaining(card,p)<=0)card.active=iso();
  },{keepBindings:true}))return;
  Home.statusChanged(p.id);
  drawProjectStatus();
  drawPins();
  motion($('#status .status svg'),[{scale:.7,rotate:'-16deg'},{scale:1.18,offset:.6},{scale:1,rotate:'0deg'}],300);
  $('#status').focus({preventScroll:true});
  toast(isComplete(p)?'Moved to Completed projects':reopening?'Project reopened':'Status updated');
}
function render(day,journal){
  closeMenu();
  QuickEdit.close();
  chartObserver?.disconnect();
  const previousTab=$('.projecthead nav [aria-current]')?.dataset.go;

  document.title=pages[page]+' · '+(page<4?project.name+' · ':'')+'Daymark';
  const home=page===6&&!view;
  $('header').innerHTML=`<div class="topbar">
    ${home?'':`<button id="home" aria-label="All projects" data-hint="All projects" data-key="Shift H">${icon('home',18)}<span>All projects</span></button>`}
    <button id="launcher" aria-haspopup="dialog" aria-expanded="false" aria-controls="jump" aria-label="Daymark quick menu" data-hint="Search or jump" data-key="J">
      <img src="mark.svg" width="36" alt=""><span>Daymark</span>${icon('down',17)}
    </button>
    <div class="tools">${page<4?control('search','Search this project','search','icon'):''}
    <button id="theme" class="icon" type="button"></button></div></div>`;
  applyTheme();
  $('#theme').onclick=switchTheme;
  $('#launcher').onclick=toggleJump;
  if(!home)$('#home').onclick=()=>go(6);
  if(page<4){
    $('#search').setAttribute('aria-controls','jump');
    $('#search').onclick=toggleJump;
  }
  main.className=page===0?'wide':page===6?'index':page>=4?'personal':'';
  main.innerHTML=page<4?`<div class="projecthead">
    <button id="status"></button>
    <h1><button id="editProject" data-hint="Edit project details" aria-label="Edit project ${esc(project.name)}">${esc(project.name)}</button></h1>
    <nav aria-label="Project">${[1,0,2,3].map(i=>`<button data-go="${i}">${toolIcon(i)}${pages[i]}</button>`).join('')}</nav>
  </div><div class="content"></div>`:`${home||page===4?'':`<div class="personalhead"><h1>${pages[page]}</h1></div>`}<div class="content"></div>`;
  if(page<4){
    $('#editProject').disabled=view?.kind==='rename';
    $('#editProject').onclick=()=>projectForm(false);
    drawProjectStatus();
  }
  const tabs=$$('.projecthead nav button');
  tabs.forEach((b,i)=>{
    if(page===+b.dataset.go)b.setAttribute('aria-current','page');
    b.onclick=e=>{
      if(visit(+b.dataset.go,project,null)&&e.detail===0)
        $('.projecthead nav [aria-current]')?.focus({preventScroll:true});
    };
    b.onkeydown=e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const index={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
      if(index!==undefined){e.preventDefault();tabs[index].focus()}
    };
  });
  animateProjectTab(previousTab);
  if(!view||view.kind==='chart-update'){
    const screens={0:board,1:overview,2:el=>Checkins.renderPage(el,journal),3:docs,4:el=>Checkins.renderPage(el,journal),5:el=>myDay(el,day?.filter,day?.done),6:Home.render,7:Home.renderCompleted};
    screens[page]($('.content'));
  }
  if($('#global'))$('#global').onclick=()=>go(4);
  drawPins();
}
const systemDark=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){
  const dark=db.theme==='dark'||(db.theme==='system'&&systemDark.matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  const button=$('#theme');
  if(button){
    button.innerHTML=icon(dark?'sun':'moon',20);
    button.dataset.hint='Switch to '+(dark?'light':'dark')+' mode';
    button.setAttribute('aria-label',button.dataset.hint);
  }
}
systemDark.addEventListener('change',()=>{if(db)applyTheme()});
async function switchTheme(){
  if(busy)return;
  const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
  const saving=commit(()=>db.theme=theme,{keepBindings:true});
  applyTheme();
  if(!await saving)applyTheme();
}
function upcoming(single){
  const owners=single?[single]:[db,...activeProjects()];
  const rows=[];
  for(const p of owners){
    for(const c of p.cards||[]){
      if(isOpen(c)&&c.due&&c.due<=iso(6))rows.push({
        day:c.due,title:c.title,subtitle:p.name,gold:c.golden,
        open:()=>viewCard(c,p)
      });
    }
    for(const s of p.schedules){
      const {due,next}=Checkins.state(p,s);
      const day=due||next;
      if(day&&day<=iso(6))rows.push({
        day,title:s.title,subtitle:p===db?pages[4]:p.name+' · Check-in',
        check:true,personal:p===db,open:()=>due?Checkins.open(p,null,s):go(p===db?4:2,p===db?project:p)
      });
    }
  }
  return rows.sort((a,b)=>a.day.localeCompare(b.day)||Number(!!b.gold)-Number(!!a.gold)||Number(!!b.check)-Number(!!a.check));
}
function agendaHTML(rows,home=false){
  return rows.map(({day,title,subtitle,gold,check,personal},i)=>`
    <button class="agendaRow ${gold?'agendaGold':''}" data-row="${i}">
      <span class="agendaDate ${day<=iso()?'now':''}">${day<iso()?'Overdue':when(day)}</span>
      <span class="agendaText"><b>${esc(title)}</b><small>${esc(subtitle)}${day<iso()?' · '+date(day):''}</small></span>
      ${gold?icon('ticket',19):personal?Checkins.notebook(20):check?toolIcon(2,19):home?toolIcon(0,19):icon('lean',15)}
    </button>`).join('');
}
function bindAgenda(el,rows){
  $$('.agendaRow',el).forEach(b=>b.onclick=rows[+b.dataset.row].open);
}
function agendaPreview(rows){
  if(!rows.length)return '';
  const row=rows[0];
  return `<details class="nextUp"><summary>${icon('date',17)}<b>Coming up</b>
    <span>${when(row.day)} · ${esc(row.title)}</span>${rows.length>1?`<em>+${rows.length-1}</em>`:''}${icon('down',16)}</summary>
    ${agendaHTML(rows)}</details>`;
}
const allCards=(projects=db.projects)=>projects.flatMap(p=>p.cards.map(c=>({p,c})));
const findCard=id=>allCards().find(pair=>pair.c.id===id);
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||QuickEdit.active)return;
  const key=e.key.toLowerCase(),typing=e.target.closest('input,textarea,select,trix-editor,[contenteditable]');
  if(key==='escape'){
    if(e.target.closest('trix-toolbar')||$('#filters:popover-open'))return;
    if(!jump.hidden)return closeJump(true);
    if(!pop.hidden)return closeMenu(true);
    if(!drop.hidden)return clearDrop();
    if(!$('#clipPrompt').hidden)return Clips.hidePrompt();
    const inline=$('#inlineCard');
    if(inline){inline.remove();$('#create')?.focus();return}
    if(page===6&&main.classList.contains('expanded'))$('#expandGrid').click();
    else if(sheet.open||view?.kind==='chart-update')cancelSheet();
    return;
  }
  if(!jump.hidden||!pop.hidden||$('#filters:popover-open'))return;
  if((e.metaKey||e.ctrlKey)&&key==='enter'&&!e.altKey){
    if(sheet.open||editHills)e.preventDefault();
    if(e.repeat)return;
    if(sheet.matches('.documentEditor'))return DocumentBar.finish();
    if(busy)return;
    const submit=sheet.editable?$('button[type=submit]',sheet):
      view?.kind==='chart-update'?$('#saveChart'):null;
    submit?.click();
    return;
  }
  if(typing||e.altKey||editHills||!db||busy)return;
  if(!e.ctrlKey&&!e.metaKey&&key==='j'){
    e.preventDefault();toggleJump();return;
  }
  if(e.ctrlKey||e.metaKey||e.repeat)return;
  if(key==='i'&&e.shiftKey){e.preventDefault();if(page!==4||view)go(4);return}
  if(key==='h'&&e.shiftKey){e.preventDefault();return go(6)}
  if(key==='n'&&!sheet.open){
    const create=$('#newproject,#newSchedule,#create');
    if(create){e.preventDefault();create.click()}
    else if(page<2){e.preventDefault();cardForm()}
    return;
  }
  if(view?.kind==='card'){
    if(key==='g'){e.preventDefault();toggleGold(Number(view.id))}
    if(key==='p')togglePin(Number(view.id));
    if(key==='d'&&$('#park'))$('#finish').click();
    if(key==='e'){e.preventDefault();$('#editCard').click()}
  }else if(!sheet.open&&page<4&&key==='c'){e.preventDefault();cardForm()}
  else if(!sheet.open&&key==='?'){e.preventDefault();showKeys()}
});
function closeSheet(){
  if(!sheet.open)return;
  References.close();
  Clips.hidePrompt();
  Writing.clearImages();
  sheet.open=false;
  sheet.hidden=true;
  sheet.className='';
  sheet.editable=false;
  sheet.dirty=false;
  sheet.dispatchEvent(new Event('close'));
  sheet.replaceChildren();
  main.classList.remove('has-page');
}
function cancelSheet(){back()}
function markDirty(event){
  if(!sheet.editable||event?.target?.closest('trix-toolbar'))return;
  sheet.dirty=true;
  if(sheet.matches('.documentEditor'))DocumentBar.changed();
}
sheet.oninput=markDirty;
// Trix loading a saved image's pixel dimensions isn't a document edit.
sheet.addEventListener('trix-initialize',({target})=>{
  if(!sheet.matches('.documentEditor'))return;
  target.initialMarkup=Writing.documentMarkup(target);
});
sheet.addEventListener('trix-change',({target})=>{
  if(!sheet.editable)return;
  if(!sheet.dirty&&target.initialMarkup!==undefined&&target.initialMarkup===Writing.documentMarkup(target))return;
  markDirty();
});
function pageForm(title, content, submit, action='Save', extra='', cls='') {
  closeMenu();
  document.title=title+' · '+(page<4?project.name+' · ':'')+'Daymark';
  sheet.open=true;
  if($('#status'))$('#status').disabled=true;
  sheet.hidden=false;
  sheet.className=cls;
  sheet.editable=!!submit;
  sheet.dirty=false;
  main.append(sheet);
  main.classList.add('has-page');
  $('.content').hidden=true;
  sheet.innerHTML=`<form>
    <div class="trail"><button type="button" class="link" id="close">${icon('back',16)}Back to ${esc(view?.from||pages[page])}</button></div>
    <h2 class="formTitle">${esc(title)}</h2>
    ${content}
    ${submit?`<footer>${extra}<button type="submit" class="primary">${action}</button><button class="btn" type="button" id="cancel">Cancel</button></footer>`:''}</form>`;
  const form=$('form',sheet);
  const writer=$('.writer',sheet);
  const writingStart=$('.docDock',form)||writer;
  if(writingStart)writingStart.insertAdjacentHTML('beforebegin','<div class="refHint">Mention a document with <kbd>@</kbd> or a card with <kbd>#</kbd></div>');
  form.onkeydown=e=>{
    if(e.key==='Enter'&&e.target.matches('input[name=title]')&&writer&&!e.ctrlKey&&!e.metaKey&&!e.isComposing){
      e.preventDefault();$('trix-editor',writer).focus();
    }
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(!submit||busy)return;
    const data=new FormData(form);
    data.delete('href');
    try{submit({...Object.fromEntries(data),...Writing.read(form)})}
    catch(error){toast(error.message)}
  };
  $('#close').onclick=cancelSheet;
  if($('#cancel'))$('#cancel').onclick=cancelSheet;
  sheet.setAttribute('aria-label',title);
  scrollTo(0,0);
  const target=cls.includes('detail')?$('#close'):$('input:not([type=hidden],[data-trix-input],[type=button]),trix-editor',sheet)||$('#close');
  target.focus({preventScroll:true});
}
function field(name,title,value='',opts='') {
  return `<label>${title}<input name="${name}" value="${esc(value)}" ${opts}></label>`;
}
function select(name, title, values, active){
  return `<label>${title}<select name="${name}">${values.map(([id,text])=>`<option value="${esc(id)}" ${active===id?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
}
const required='required pattern=".*\\S.*" maxlength="160"';
function drawProjectForm(create) {
  pageForm(create?'New project':'Edit project',
    field('name','Project name',create?'':project.name,required)+
    field('description','Short description',create?'':project.description,'maxlength="140" placeholder="Optional"'),
    ({name,description})=>{
    if(db.projects.some(p=>(create||p!==project)&&p.name.toLowerCase()===name.trim().toLowerCase()))return toast('A project already has that name.');
    save(()=>{
      if(create){
        project={id:uid(),created:Date.now(),columns:[],archiveDays:30,files:[],clips:[],cards:[],hills:[],history:[],checks:[],docs:[]};
        db.projects.push(project);
        page=1; filter=query=scopeFilter='';
      }
      Object.assign(project,{name:name.trim(),description:description.trim()});
    },create?'Project created':'Project updated');
  },create?'Create project':'Save',create?'':removeButton('Delete project'));
  if(!create){
    $('input[name=name]',sheet).select();
    $('#delete').onclick=deleteProject;
  }
}
async function deleteProject(){
  const {id,name}=project;
  if(busy||!confirm(`Permanently delete “${name}”?

This removes its cards, clips, hill charts, check-ins, docs, files and emails. Emails shared with other projects will stay.

This can’t be undone.`))return;
  if(!await commit(()=>{},{path:'/delete-project/'+encodeURIComponent(id),body:JSON.stringify({name})}))return;
  folded.delete(id);
  filteredView=null;
  sheet.dirty=false;
  changePage(6,project);
  paint('back');
  remember();
  toast('Project deleted');
}
function cardHTML(c) {
  const days=remaining(c),done=c.lane===DONE,sender=db.mail.find(m=>m.id===c.mail)?.sender;
  const count=c.steps.filter(t=>t.done).length,total=c.steps.length;
  const scope=project.hills.find(h=>h.id===c.scope);
  const due=c.completed&&done?c.completed:isOpen(c)?c.due:'';
  const dateInfo=due?`<span class="${!done&&due<=iso()?'urgent':''}">${icon(done?'done':'date',15)}${when(due)}</span>`:'';
  return `<article class="card ${c.golden?'golden':''}" draggable="true" data-id="${c.id}" style="--label:${scope?Hill.palette[scope.color]:'var(--spot)'}">
    <div class="cardtop">${goldButton(c)}<span class="ref">#${c.id}</span>
      ${c.label?`<span class="category">${esc(c.label)}</span>`:''}
      ${pinButton(c)}</div>
    <h3><button class="cardOpen">${esc(c.title)}</button></h3>
    ${c.body?`<p>${esc(c.body)}</p>`:''}
    ${total?`<div class="tickline" title="${count} of ${total} steps complete">${icon('list',16)}
      <progress value="${count}" max="${total}"></progress>${count}/${total}</div>`:''}
    ${due||c.doc||sender?`<div class="cardfoot"><div class="meta">${dateInfo}
      ${c.doc?`<span title="Linked document">${icon('Docs',15)}</span>`:''}
      ${sender?`<span title="${esc(sender)}">${icon('mail',15)}${esc(sender.split('<')[0].slice(0,20))}</span>`:''}
    </div></div>`: ''}
    ${days<=3?`<div class="near">${icon('history',14)}${archiveNotice(days,true)}</div>`:''}
  </article>`;
}
let dragged;
// Keep the trigger, input and current selection mounted while results change.
function archiveLabel(){
  const days=project.archiveDays;
  return days?days+(days===1?' day':' days'):'Off';
}
function mountBoard(el,full){
  el.innerHTML=`<div class="between sectionhead">
    <div class="heading"><h2>Board</h2><span>${project.cards.filter(isOpen).length} open</span></div>
    <div class="actions">${full?`
      <button id="settings" aria-haspopup="dialog" aria-expanded="false" aria-label="Auto-archive settings" data-hint="Auto-archive · ${archiveLabel()}">
        ${icon('archive',18)}<span>Auto-archive</span><b>${archiveLabel()}</b>${icon('down',15)}</button>
      ${control('filter','Filter cards','filter')}
      ${control('addColumn','Add column','columnPlus')}`:control('fullboard','Open board','expand')}</div>
    </div><div class="boardResults"></div>`;
  if(!full){
    $('#fullboard').onclick=()=>go(0);
    return;
  }
  $('#settings').onclick=e=>editArchive(e.currentTarget);
  $('#addColumn').onclick=e=>editColumn(e.currentTarget);
  const button=$('#filter');
  const choices=[...new Set(project.cards.map(c=>c.label).filter(Boolean))].sort();
  button.setAttribute('popovertarget','filters');
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls','filters');
  el.insertAdjacentHTML('beforeend',`<form id="filters" popover="auto" role="dialog" aria-label="Filter cards">
    <div class="between"><h3>Filter cards</h3>${control('closeFilters','Close filters','x','icon')}</div>
    <label class="filterSearch">${icon('search',17)}
      <input type="search" name="q" aria-label="Find cards" placeholder="Title, description, # or golden" autocomplete="off" autofocus>
    </label>
    ${choices.length?select('label','Label',[['','All labels'],...choices.map(l=>[l,l])],filter):''}
    ${project.hills.length?select('scope','Hill chart scope',[['','All scopes'],...project.hills.map(h=>[h.id,h.name])],scopeFilter):''}
    <div class="between"><output id="matchCount"></output><button type="button" class="link" id="clear">Clear filters</button></div>
  </form>`);
  const form=$('#filters'),fields=form.elements;
  fields.q.value=query;
  const place=()=>{
    if(!el.isConnected)return;
    const rect=$('.sectionhead',el).getBoundingClientRect();
    form.style.top=scrollY+rect.bottom+8+'px';
    form.style.right=document.documentElement.clientWidth-rect.right+'px';
    if(form.offsetHeight)el.style.setProperty('--filter-height',form.offsetHeight+'px');
  };
  form.onbeforetoggle=e=>{
    if(e.newState!=='open')return;
    if(!canFilter()){e.preventDefault();return}
    place();
    // Autofocus runs once the popover has a height, before the next resize
    // notification. Reserve its space immediately on narrow boards.
    form.addEventListener('focusin',place,{once:true});
  };
  const observer=new ResizeObserver(place);
  form.ontoggle=e=>{
    if(e.newState==='open'){
      observer.observe($('.sectionhead',el));
      observer.observe(form);
    }else observer.disconnect();
    button.setAttribute('aria-expanded',String(e.newState==='open'));
  };
  const dismiss=()=>{
    form.hidePopover();
    button.focus({preventScroll:true});
  };
  $('#closeFilters').onclick=dismiss;
  form.onsubmit=e=>{e.preventDefault();dismiss()};
  form.onkeydown=e=>{
    if(e.key==='Escape'){
      e.preventDefault();
      dismiss();
    }
  };
  function update(){
    query=fields.q.value.trim();
    filter=fields.label?.value||'';
    scopeFilter=fields.scope?.value||'';
    board(el);
    remember();
  }
  form.oninput=update;
  $('#clear').onclick=()=>{
    for(const input of $$('input,select',form))input.value='';
    update();
    if(form.matches(':popover-open'))fields.q.focus();
  };
}
function canFilter(){
  if(!$('#inlineCard input')?.value)return true;
  toast('Finish adding your card before filtering.');
  return false;
}
function board(el) {
  const full=page===0;
  const visible=project.cards.filter(c=>(!scopeFilter||c.scope===scopeFilter)&&(!filter||c.label===filter)&&[c.title,c.body,'#'+c.id,c.golden?'golden ticket':''].join(' ').toLowerCase().includes(query.toLowerCase()));
  const active=[filter,query,project.hills.find(h=>h.id===scopeFilter)?.name].filter(Boolean);
  if(!folded.has(project.id))folded.set(project.id,new Set([NOT_NOW,DONE]));
  let closed=folded.get(project.id);
  const cols=columns(project);
  if(active.length){
    const key=JSON.stringify([project.id,filter,query,scopeFilter]);
    if(filteredView?.key!==key){
      const collapsed=new Set(closed);
      for(const card of visible)collapsed.delete(card.lane);
      filteredView={key,collapsed};
    }
    closed=filteredView.collapsed;
  }else filteredView=null;
  if(cols.every(c=>closed.has(c.id)))closed.delete(MAYBE);
  const single=cols.filter(c=>!closed.has(c.id)).length===1;
  if(!$('.boardResults',el))mountBoard(el,full);
  const count=visible.length+' '+(visible.length===1?'card':'cards');
  const left=$('.board',el)?.scrollLeft||0;
  $('.boardResults',el).innerHTML=
    (active.length?`<button class="clear" id="reset">${count} · ${esc(active.join(' · '))} ${icon('x',16)}</button>`:'')+
    `<div class="board ${single?'focused':''}" style="--tracks:${cols.map(c=>closed.has(c.id)?'var(--rail)':'minmax(var(--cardMin),1fr)').join(' ')}">${cols.map(({name,id,color})=>{
      // A stable sort preserves manual ordering within each priority.
      const cards=visible.filter(c=>c.lane===id).sort((a,b)=>Number(!!b.golden)-Number(!!a.golden));
      const near=cards.filter(c=>remaining(c)<=3).length;
      const folded=closed.has(id);
      const custom=id>0&&id!==DONE,editable=custom&&!folded;
      const title=esc(name.toUpperCase());
      const head=`${editable?'':icon(laneIcon(id),18)+'<b>'+title+'</b>'}<span>${cards.length}</span>${near?`<i class="bubble" title="${near} nearing auto-archive">${near}</i>`:''}`;
      return `<section class="lane ${color} ${folded?'folded':''}" data-lane="${id}">
        <div class="lanehead">
          ${editable?`
            ${project.columns.length>1?`<button class="columnGrip" aria-label="Move ${esc(name)}" data-hint="Drag to move, or use ← and →">${icon('grip',16)}</button>`:''}
            <button class="editLane" aria-label="Edit ${esc(name)} column" data-hint="Edit column" aria-haspopup="dialog">
              ${icon(laneIcon(id),17)}<b>${title}</b>${icon('pencil',14)}
            </button>`:''}
          <button class="fold" aria-label="${folded?'Expand':'Collapse'} ${esc(name)}" aria-expanded="${!folded}" title="${folded?'Expand':'Collapse'} ${esc(name)}">${head}${icon(folded?'expand':'down',15)}</button>
          ${!folded&&id===MAYBE?control('create','Add a card','plus','add','N'):''}
          ${folded&&custom?`<button class="editLane icon" aria-label="Edit ${esc(name)} column" aria-haspopup="dialog" data-hint="Edit column">${icon('pencil',15)}</button>`:''}
        </div>
        ${folded?'':`<div class="stack">${(full?cards:cards.slice(0,3)).map(cardHTML).join('')}</div>${!full&&cards.length>3?`<button class="link seeMore">See all ${cards.length} cards ${icon('arrow',15)}</button>`:''}${!cards.length?`<p class="laneHint">${active.length?'No matches here.':id===MAYBE?'New cards start here.':id===NOT_NOW?'Set cards aside here.':id===DONE?'Drop finished cards here.':'Drag a card here.'}</p>`:''}`}
      </section>`;
    }).join('')}</div>`;
  $('.board',el).scrollLeft=left;
  if(full){
    $('#filter').classList.toggle('filtered',!!active.length);
    $('#matchCount').textContent=visible.length?count:'No matching cards';
    $('#clear').disabled=!active.length;
  }
  if($('#create'))$('#create').onclick=quickCard;
  if($('#reset'))$('#reset').onclick=()=>{
    if(!canFilter())return;
    $('#clear').click();
    $('#filter').focus({preventScroll:true});
  };
  $$('.lane').forEach(lane=>{
    const i=+lane.dataset.lane;
    if($('.seeMore',lane))$('.seeMore',lane).onclick=()=>{folded.get(project.id)?.delete(i);go(0)};
    $('.fold',lane).onclick=()=>{
      if($('#inlineCard input')?.value)return toast('Finish adding your card before folding columns.');
      const play=boardMotion();
      if(closed.has(i))closed.delete(i);
      else if(cols.length-closed.size>1)closed.add(i);
      else closed.clear();
      board(el);
      remember();
      play();
    };
    if($('.editLane',lane)){
      const col=project.columns.find(c=>c.id===i);
      $('.editLane',lane).onclick=e=>editColumn(e.currentTarget,col);
      if($('.columnGrip',lane))bindColumnMove(lane,col);
    }
    lane.ondragover=e=>{
      if(!dragged)return;
      e.preventDefault();e.dataTransfer.dropEffect='move';
      $$('.target').forEach(t=>t.classList.remove('target'));
      lane.classList.add('target');
      $$('.insert').forEach(t=>t.classList.remove('insert'));
      const next=$$('.card',lane).find(c=>{
        if(c===dragged)return false;
        const r=c.getBoundingClientRect();
        return single?e.clientY<r.top||(e.clientY<r.bottom&&e.clientX<r.left+r.width/2):e.clientY<r.top+r.height/2;
      });
      next?.classList.add('insert');
    };
    lane.ondrop=e=>{
      if(!dragged)return;
      e.preventDefault();e.stopPropagation();
      const play=boardMotion();
      const id=+dragged.dataset.id,next=$('.insert',lane)?.dataset.id;
      dragged=null;
      const cards=project.cards;
      const idx=cards.findIndex(c=>c.id===id);
      if(idx<0){board(el);return}
      const reorder=cards[idx].lane===i;
      commit(()=>{
        const [c]=cards.splice(idx,1);
        if(reorder)touch(c);
        else transition(c,i);
        const to=next?cards.findIndex(c=>c.id===+next):-1;
        cards.splice(to>=0?to:closed.has(i)?0:cards.length,0,c);
      }).then(ok=>{
        render();play();
        if(ok)toast(reorder?'Card reordered':'Moved to '+laneName(i).toUpperCase());
      });
    };
  });
  $$('.card',el).forEach(node=>{
    const id=+node.dataset.id;
    node.onclick=e=>{
      if(e.target.closest('.goldBtn'))toggleGold(id);
      else if(e.target.closest('.pinBtn'))togglePin(id);
      else viewCard(project.cards.find(c=>c.id===id));
    };
    node.onkeydown=e=>{
      if(e.defaultPrevented||e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.key.toLowerCase()==='g'){e.preventDefault();toggleGold(id)}
      if(e.key.toLowerCase()==='p'){e.preventDefault();togglePin(id)}
    };
    node.ondragstart=e=>{
      if($('#inlineCard input')?.value){e.preventDefault();return toast('Finish adding your card before moving cards.')}
      pins.hidden=false;dragged=node;e.dataTransfer.setData('text/plain',node.dataset.id);e.dataTransfer.effectAllowed='move';
      setTimeout(()=>node.classList.add('dragging'),0);
    };
    node.ondragend=()=>{if(dragged){dragged=null;board(el);drawPins()}};
  });
}
function quickCard(){
  if($('#inlineCard'))return $('#inlineCard input').focus();
  const stack=$('[data-lane="0"] .stack');
  stack.insertAdjacentHTML('beforebegin',`<form id="inlineCard">
    <input name="quickTitle" ${required} placeholder="What needs doing?" aria-label="Card title" autocomplete="off">
    <div class="row"><button class="primary">Add card</button>
    <button type="button" class="link" id="details">Add details</button>
    <button type="button" aria-label="Cancel" class="icon" id="dismiss">${icon('x')}</button></div></form>`);
  const form=$('#inlineCard'),input=$('input',form);
  motion(form,[{opacity:0,translate:'0 -8px'},{opacity:1,translate:'0 0'}]);
  input.focus();
  $('#dismiss').onclick=()=>form.remove();
  form.onsubmit=e=>{
    e.preventDefault();
    save(()=>{
      const c={id:db.next++,title:input.value.trim(),lane:MAYBE,scope:scopeFilter,label:filter,steps:[],body:'',due:''};
      touch(c);project.cards.unshift(c);query='';
    },'Added to MAYBE?');
  };
  $('#details').onclick=()=>{
    const title=input.value;
    if(busy)return toast('Still saving the previous change.');
    // Temporarily exempt the title being transferred from the discard prompt.
    input.value='';
    if(!cardForm()){input.value=title;return}
    $('[name=title]',sheet).value=title;
    sheet.dirty=!!title;
  };
}
function drawCard(card){
  const doc=project.docs.find(d=>d.id===card.doc);
  const mail=db.mail.find(m=>m.id===card.mail);
  const scope=project.hills.find(h=>h.id===card.scope);
  const total=card.steps.length;
  const count=()=>card.steps.filter(step=>step.done).length;
  const days=remaining(card);
  pageForm('#'+card.id+(card.label?' · '+card.label:''),
    `<div class="between"><h2 class="subject">${esc(card.title)}</h2>${goldButton(card)}</div>
    <div class="facts">${pinButton(card)}
      ${select('where','',laneOptions(project),card.lane)}
      ${card.lane===DONE?'<span>'+icon('check')+'Done'+(card.completed?' · '+date(card.completed):'')+'</span>':
      card.due?`<span class="${card.due<=iso()?'urgent':''}">${icon('date',16)}Due ${when(card.due).replace(/Today|Tomorrow|Yesterday/g,s=>s.toLowerCase())}</span>`:''}
      ${scope?`<button class="link" id="related" type="button"><i style="background:${Hill.palette[scope.color]}"></i>${esc(scope.name)}</button>`:''}
      ${card.golden?'<span class="goldLabel">Golden Ticket</span>':''}
    </div>
    ${card.body?`<div class="richText">${Writing.html(card)}</div>`:''}
    ${total?`<section class="tasklist"><b>Checklist <span id="tally">${count()} / ${total}</span></b>
      <div id="taskRows">${card.steps.map(s=>Checklist.row(s,false)).join('')}</div></section>`:''}
    ${doc||mail?`<section class="sources">
      ${doc?`<button class="sourceLink" type="button" id="openDoc">${toolIcon(3)}<span>${esc(doc.title)}</span>${icon('lean',16)}</button>`:''}
      ${mail?`<button class="sourceLink" type="button" id="openMail">${docBadge('Emails',mail)}<span>Email from ${esc(mail.sender)}</span>${icon('lean',16)}</button>`:''}
    </section>`:''}
    <footer>${control('editCard','Edit card','pencil','round push','E')}
    ${isOpen(card)?'<button type="button" class="btn" id="park">Not now</button>':''}
    <button class="primary" id="finish" type="button" ${isOpen(card)?'data-key="D"':''}>${card.lane===DONE?'Reopen card':card.lane===NOT_NOW?'Restore to MAYBE?':icon('check',17)+'Mark done'}</button></footer>
    ${Number.isFinite(days)?`<div class="between idle"><span>${archiveNotice(days)}</span><button class="link" id="bump" type="button">Keep active</button></div>`:''}`,
    null,'','','detail '+laneClass(card.lane)+(card.golden?' golden':''));
  $('.goldBtn',sheet).onclick=()=>toggleGold(card.id);
  if(doc)$('#openDoc').onclick=()=>docForm(doc);
  if(mail)$('#openMail').onclick=()=>mailForm(mail);
  $('.pinBtn',sheet).onclick=()=>togglePin(card.id);
  document.title=card.title+' · '+project.name+' · Daymark';
  $('#editCard').onclick=()=>cardForm(card);
  const move=lane=>save(()=>transition(card,lane),'Moved to '+laneName(lane).toUpperCase());
  $('#finish').onclick=()=>move(isOpen(card)?DONE:MAYBE);
  if($('#park'))$('#park').onclick=()=>move(NOT_NOW);
  $('[name=where]').setAttribute('aria-label','Move card');
  $('[name=where]').onchange=async e=>{
    const select=e.target;
    if(!await move(+select.value))select.value=String(card.lane);
  };
  if(scope)$('#related').onclick=()=>go(0,project,scope.id);
  async function updateCard(change,step,selector='.tasklist input'){
    const y=scrollY;
    await commit(()=>{change();touch(card)});
    if(!sheet.open)return render();
    paint('refresh',{y});
    if(step!==undefined)$$(selector)[step]?.focus({preventScroll:true});
  }
  if($('#bump'))$('#bump').onclick=()=>updateCard(()=>{});
  $$('.tasklist input').forEach((box,i)=>box.onchange=()=>updateCard(()=>card.steps[i].done=box.checked,i));
  if(total)Checklist.bind($('#taskRows'),(from,to)=>updateCard(()=>{
    const [item]=card.steps.splice(from,1);
    card.steps.splice(to,0,item);
  },to,'#taskRows .grip'));
}
function drawCardForm(card,mail,scope=scopeFilter) {
  const c=card||{title:mail?.title,body:mail?.body,lane:MAYBE,scope,label:filter,steps:[],mail:mail?.id};
  const source=db.mail.find(m=>m.id===c.mail), doc=project.docs.find(d=>d.id===c.doc);
  const links=(source?`<button type="button" class="link" id="source">${icon('mail')}${esc(source.sender)}</button>`:'')+
    (doc?`<button type="button" class="link" id="linked">${icon('Docs')}${esc(doc.title)}</button>`:'');
  const scopeSelect=p=>select('scope','Hill chart scope',[['','None'],...p.hills.map(h=>[h.id,h.name])],c.scope||'');
  const docSelect=p=>select('doc','Linked document',[['','None'],...p.docs.map(d=>[d.id,d.title])],c.doc||'');
  pageForm(card?'Card #'+c.id:'New card',`
    ${field('title','',c.title,required+' placeholder="Give this card a title" aria-label="Card title"')}
    ${links?`<div class="links">${links}</div><div id="preview" class="hint prose" hidden></div>`:''}
    ${Writing.field('body','',c,'Add notes, links or context…')}
    <div class="checklist"><div id="steps">${c.steps.map(s=>Checklist.row(s)).join('')}</div>
    <button type="button" class="link" id="step">${icon('plus',16)}Add a checklist step</button></div>
    <details class="properties" ${card?'open':''}><summary>Due date, label, scope &amp; document</summary>
    <div class="fields">${card?select('lane','Column',laneOptions(project),c.lane):''}
    ${field('due','Due date',c.due,'type="date"')}</div>
    <div class="fields">${field('label','Label',c.label,'list="labels" autocomplete="off" maxlength="32" placeholder="Choose or type"')}
    <datalist id="labels">${[...new Set([...labels,...project.cards.map(c=>c.label)])].filter(Boolean).map(l=>`<option>${esc(l)}</option>`).join('')}</datalist>
    <div id="scopeSelect">${scopeSelect(project)}</div></div>
    <div class="fields"><div id="docSelect">${docSelect(project)}</div></div></details>`,
    values=>{
      const steps=Checklist.read($('#steps'));
      save(()=>{
        // Start fresh on retry. A new draft is outside the undo graph.
        const target=card||{...c,id:db.next++};
        if(scopeFilter!==values.scope)scopeFilter='';
        if(!card)project.cards.unshift(target);
        values.lane=card?+values.lane:MAYBE;
        if(!card){touch(target);folded.get(project.id)?.delete(MAYBE)}
        else if(values.lane!==c.lane)transition(c,values.lane);
        else touch(c);
        Object.assign(target,values,{title:values.title.trim(),steps,label:values.label.trim()});
        if((filter&&c.label!==filter)||query){filter=query=''}
      },card?'Card saved':'Card created');
    },card?'Save changes':'Add to MAYBE?',card?removeButton():'','compose');
  if(card)$('#delete').onclick=()=>remove('card',()=>project.cards=project.cards.filter(item=>item!==card));
  Checklist.edit();
  if(source)$('#source').onclick=()=>expand('email',mailBody(source));
  if(doc)$('#linked').onclick=()=>expand('doc',Writing.html(doc,'body',true));
}
function expand(type,html){
  const el=$('#preview');
  el.hidden=!el.hidden&&el.dataset.type===type;
  el.className='hint '+(type==='doc'?'richText':'prose');
  el.dataset.type=type;
  el.innerHTML=html;
}
function removeButton(label='Delete'){
  return `<button type="button" class="danger push" id="delete">${icon('trash',16)}${esc(label)}</button>`;
}
function remove(item,change){
  if(confirm('Permanently delete this '+item+'?'))save(change,'Deleted');
}
const scopeKey=(scopes,locked=false)=>scopes.map((h,i)=>`<button type="button" class="scope" data-index="${i}" ${locked?'disabled':''}>
  <span class="key" style="background:${Hill.palette[h.color]};color:${Hill.numberInk(h.color)}">${i+1}</span><span>${esc(h.name)}</span></button>`).join('');
const axis=`<div class="axis"><span>Figuring things out
  <svg width="37" height="19" viewBox="0 0 37 19"><path d="M2 14q19 1 31-11m-10 1 10-1-2 10"/></svg>
  </span><span><svg width="37" height="19" viewBox="0 0 37 19"><path d="M2 3q11 11 31 11m-7-8 7 8-9 3"/></svg>
  Making it happen</span></div>`;
const graphFrame=(id,scopes,locked=false)=>`<div class="graph" data-graph="${id}">
  <svg xmlns="http://www.w3.org/2000/svg" aria-label="Hill chart"></svg>
  </div>${axis}<div class="scopeKey" hidden>${scopeKey(scopes,locked)}</div>`;
function showGraph(el,scopes,locked=false){
  const box=Hill.draw(el,scopes,!locked);
  el.parentElement.querySelector('.scopeKey').hidden=!el.querySelector('.pointNumber');
  return box;
}
function overview(el){
  const scopes=project.hills, last=project.history[0];
  const check=Checkins.projectAction();
  const hasData=!!scopes.length;
  const coming=upcoming(project);
  el.innerHTML=`${agendaPreview(coming)}${Clips.sectionHTML()}<div class="hillblock">
      <div class="between sectionhead">
        <div class="heading"><h2>Hill chart</h2>
          ${last?`<span>Updated ${when(last.date).replace(/Today|Yesterday/g,m=>m.toLowerCase())}</span>`:''}</div>
        <div class="actions">
          ${last?control('history','Chart history','history'):''}
          ${hasData?control('editChart','Update chart','pencil'):''}
          ${control('addScope','Add scope','plus','round primary')}
        </div>
      </div>
      <div id="chart">${graphFrame('now',scopes)}</div>
      <div id="editarea" hidden></div>
      ${hasData?'':'<p class="empty invite">Add a scope for each part of the project you want to track.</p>'}
    </div>
    <div class="boardblock"></div>
    <div class="further">
      <section><div class="between"><button class="toChecks">${toolIcon(2,24)}Check-ins</button>
        ${control('today',check.title+' · '+check.hint,check.icon)}</div>
        ${project.checks.slice(0,3).map(c=>`<button class="recent check"><b>${when(c.date)}</b>
          <span>${esc(Checkins.summary(c))}</span></button>`).join('')||'<p class="empty">Write a check-in to start your project journal.</p>'}</section>
      <section><div class="between"><button class="toDocs">${toolIcon(3,24)}Docs</button>
        ${control('writeDoc','New document','plus')}</div>
        ${library(project).slice(0,3).map(({item:d})=>`<button class="recent doc"><b>${esc(d.title)}</b>
          <time>${when(d.date)}</time></button>`).join('')||'<p class="empty">Keep briefs and decisions together here.</p>'}</section>
    </div>`;
  bindAgenda(el,coming);
  Clips.bindOverview(el);
  if(last)$('#history').onclick=chartHistory;
  $('#addScope').onclick=e=>editScope(e.currentTarget);
  $('#today').onclick=check.run;
  $('#writeDoc').onclick=()=>docForm();
  $('.toChecks').onclick=()=>go(2);
  $('.toDocs').onclick=()=>go(3);
  $$('.recent.check').forEach((b,i)=>b.onclick=()=>checkForm(project.checks[i]));
  $$('.recent.doc').forEach((b,i)=>b.onclick=library(project)[i].open);
  board($('.boardblock'));
  const chart=$('#chart .graph');
  let box,drag=null;
  const draw=()=>{box=showGraph(chart,editHills||scopes)};
  chartObserver=new ResizeObserver(()=>{
    // The initial observer delivery shouldn't replace a just-animated dot.
    if(chart.clientWidth!==box.width||chart.clientHeight!==box.height)draw();
  });
  chartObserver.observe(chart);
  draw();
  if(document.fonts.status==='loading')document.fonts.ready.then(()=>{if(chart.isConnected)draw()});
  function begin(){
    if(main.classList.contains('editing'))return;
    if(view?.kind!=='chart-update'){
      remember();
      view={kind:'chart-update',from:pages[page]};
      entryNumber++;
      history.pushState(snapshot(),'',route());
    }
    editHills??=structuredClone(scopes);
    main.classList.add('editing');
    drawPins();
    $('#launcher').disabled=$('#search').disabled=$('#status').disabled=$('#editProject').disabled=true;
    $('.hillblock .actions').innerHTML=`<button class="btn" id="cancelChart">Cancel</button>
      <button id="saveChart" class="primary" data-key="Ctrl / ⌘ Enter">${icon('check',16)}Save update</button>`;
    $('#editarea').hidden=false;
    $('#editarea').innerHTML=`<div class="scopeEditor"></div>
      <p>Drag a dot to move it. Select a scope to edit it.</p>
      ${Writing.field('note','',null,'What changed since the last update?')}`;
    $('#cancelChart').onclick=back;
    $('#saveChart').onclick=async()=>{
      let note;
      try{note=Writing.read($('#editarea'))}
      catch(error){toast(error.message);return}
      if(await saveHills(editHills,note)){
        editHills=null;afterReturn='Hill chart updated';back();
      }
    };
    refreshEditor();
  }
  function refreshEditor(focusId){
    const row=$('.scopeEditor');
    row.innerHTML=scopeKey(editHills)+`<button id="addScope" class="link" aria-haspopup="dialog">${icon('plus',16)}Add scope</button>`;
    for(const button of $$('.scope',row)){
      button.setAttribute('aria-haspopup','dialog');
      button.insertAdjacentHTML('beforeend',icon('pencil',13));
      button.onclick=()=>editScope(button,editHills[+button.dataset.index],refreshEditor);
    }
    $('#addScope').onclick=e=>editScope(e.currentTarget,null,refreshEditor);
    draw();
    if(focusId!==undefined){
      const target=$('[data-index="'+editHills.findIndex(h=>h.id===focusId)+'"]',row)||$('#addScope');
      target.focus({preventScroll:true});
      motion(target,[{scale:.93},{scale:1.04,offset:.6},{scale:1}],220);
    }
  }
  if(view?.kind==='chart-update')begin();
  if($('#editChart'))$('#editChart').onclick=()=>{
    begin();
    motion($('#editarea'),[{opacity:0,translate:'0 -6px'},{opacity:1,translate:'0 0'}]);
  };
  function openScope(index){
    if(editHills)editScope($('.scopeEditor [data-index="'+index+'"]'),editHills[index],refreshEditor);
    else scopeDetails(scopes[index]);
  }
  $$('#chart .scope').forEach((b,i)=>b.onclick=()=>openScope(i));
  function move(i,x){
    begin();
    editHills[i].pos=Math.max(0,Math.min(100,x));
    chart.querySelector('.points').innerHTML=Hill.markers(box,editHills);
  }
  chart.onpointerdown=e=>{
    const dot=e.target.closest('.marker');
    if(!dot||e.button!==0)return;
    e.preventDefault();
    chart.setPointerCapture(e.pointerId);
    const index=+dot.dataset.hill;
    const offset=e.clientX-chart.getBoundingClientRect().left-box.X((editHills||scopes)[index].pos);
    drag={id:e.pointerId,index,x:e.clientX,offset,active:false};
  };
  chart.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(!drag.active&&Math.abs(e.clientX-drag.x)<4)return;
    drag.active=true;
    move(drag.index,box.position(e.clientX-chart.getBoundingClientRect().left-drag.offset));
  };
  chart.onpointerup=e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(!drag.active)openScope(drag.index);
    drag=null;
  };
  chart.onlostpointercapture=()=>drag=null;
  chart.onkeydown=e=>{
    const marker=e.target.closest('.marker');
    if(!marker)return;
    const i=+marker.dataset.hill;
    if(['Enter',' '].includes(e.key)){e.preventDefault();openScope(i)}
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();move(i,(editHills||scopes)[i].pos+(e.key==='ArrowLeft'?-1:1));
      chart.querySelector(`[data-hill="${i}"]`).focus();
    }
  };
}
function drawScope(scope){
  const cards=project.cards.filter(c=>c.scope===scope.id);
  pageForm(scope.name,`
    <div class="between"><b>${scope.pos<50?'Figuring things out':'Making it happen'}</b>
      <button class="link" id="editScope" type="button" aria-haspopup="dialog">${icon('pencil',15)}Edit scope</button></div>
    <div>${cards.map(c=>`<button class="single scopedCard" type="button">${icon(laneIcon(c.lane))}<span>${esc(c.title)}</span><time>${esc(laneName(c.lane))}</time></button>`).join('')||'<p class="empty">No cards assigned yet.</p>'}</div>
    <div class="row">${control('newScoped','Add a card to this scope','plus','round primary')}
    ${cards.length?'<button class="link" id="scopeBoard" type="button">View on board</button>':''}</div>`);
  $('#editScope').onclick=e=>editScope(e.currentTarget,scope);
  $('#newScoped').onclick=()=>cardForm(null,null,scope.id);
  if(cards.length)$('#scopeBoard').onclick=()=>go(0,project,scope.id);
  $$('.scopedCard').forEach((b,i)=>b.onclick=()=>viewCard(cards[i]));
}
function drawChartHistory(){
  pageForm('Hill chart history',project.history.map((v,i)=>`<article class="snapshot"><h3>${date(v.date,true)}</h3>
    ${v.note?`<div class="richText">${Writing.html(v,'note')}</div>`:''}${graphFrame('then'+i,v.hills,true)}</article>`).join(''),null,'','','editor');
  const paint=()=>$$('.snapshot .graph').forEach((el,i)=>showGraph(el,project.history[i].hills,true));
  paint();
  const observer=new ResizeObserver(paint);
  observer.observe(sheet);
  document.fonts.ready.then(()=>{if(view?.kind==='history')paint()});
  sheet.addEventListener('close',()=>observer.disconnect(),{once:true});
}
// Legacy text is converted to the same block structure Trix writes.
function markdown(s){
  const format=line=>esc(line).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');
  const lines=s.split(/\r?\n/),out=[];
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(/^#{1,3} /.test(line)){
      out.push('<h1>'+format(line.replace(/^#+ /,''))+'</h1>');
    }else if(line.startsWith('- ')){
      const list=[];
      while(i<lines.length&&lines[i].startsWith('- '))list.push('<li>'+format(lines[i++].slice(2))+'</li>');
      i--;
      out.push('<ul>'+list.join('')+'</ul>');
    }else if(line)out.push('<div>'+format(line)+'</div>');
    else if(lines[i+1]&&!lines[i+1].startsWith('#'))out.push('<div><br></div>');
  }
  return out.join('');
}
function linkMail(m,p){
  m.projects??=[];
  if(!m.projects.includes(p.id))m.projects.push(p.id);
}
const bytes=n=>n<1024?n+' bytes':n<1048576?Math.ceil(n/1024)+' KB':(n/1048576).toFixed(1)+' MB';
const entryURL=(type,id)=>'/'+type+'/'+id;
function library(p){
  const entries=[
    ...p.docs.map(item=>({item,kind:'Documents',open:()=>docForm(item,false,p)})),
    ...db.mail.filter(m=>m.projects?.includes(p.id)).map(item=>({item,kind:'Emails',open:()=>mailForm(item,p)})),
    ...p.files.map(item=>({item,kind:'Files',open:()=>filePage(item,p)}))
  ];
  return entries.sort((a,b)=>b.item.date.localeCompare(a.item.date));
}
const isPdf=name=>/\.pdf$/i.test(name);
const isOffice=name=>/\.(docx|xlsx)$/i.test(name);
function fileKind(name){
  if(isPdf(name))return 'PDF';
  if(/\.docx?$/i.test(name))return 'Word';
  if(/\.xlsx?$/i.test(name))return 'Excel';
  if(Writing.isImage(name))return 'Image';
  return 'File';
}
function docBadge(kind,f){
  if(kind==='Documents')return toolIcon(3,34);
  if(kind==='Files'&&Writing.isImage(f.title))return icon('image',27);
  if(kind==='Emails')return `<svg width="35" height="35" viewBox="0 0 32 32" stroke="#262721" stroke-width="2.1" stroke-linejoin="round"><rect x="2" y="6" width="28" height="21" rx="3" fill="#ffda74"/><path d="M3 8l13 10L29 8" fill="#ffedb9"/></svg>`;
  const lower=f.title.toLowerCase();
  const [fill,tag,size]=lower.endsWith('.pdf')?['#ff8b76','PDF',8]:
    lower.endsWith('.docx')?['#85bafa','DOCX',7]:
    lower.endsWith('.doc')?['#85bafa','DOC',8]:
    lower.endsWith('.xlsx')?['#80d89e','XLSX',7]:
    lower.endsWith('.xls')?['#80d89e','XLS',8]:['#90caff','FILE',8];
  return `<svg width="34" height="35" viewBox="0 0 32 32" stroke="#262721" stroke-width="2" stroke-linejoin="round"><path fill="${fill}" d="M5 2h15l7 7v21H5z"/><path d="M19 2v8h8" fill="#fff"/><text x="16" y="23" text-anchor="middle" stroke="none" fill="#25261f" font-size="${size}" font-weight="830">${tag}</text></svg>`;
}
function drawFile(f){
  const pdf=isPdf(f.title),office=isOffice(f.title),image=Writing.isImage(f.title);
  const url=entryURL('preview',f.id),original=url+'/'+encodeURIComponent(f.title);
  const sourceMail=f.mail&&db.mail.find(m=>m.id===f.mail&&m.projects?.includes(project.id));
  const preview=pdf?`<iframe class="nativePDF" title="${esc(f.title)}" src="${url}"></iframe>`:
    office?`<iframe class="nativePDF officePreview" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" title="${esc(f.title)}" src="${url}"></iframe>`:
    image?`<div class="imageStage"><img class="nativeImage" src="${url}" alt="${esc(f.title)}"></div>`:'';
  pageForm(f.title,`<div class="between fileActions">
    <div class="row">${docBadge('Files',f)}<small><span class="dimensions"></span>${bytes(f.size)} · Added ${date(f.date,true)}</small></div>
    <div class="actions">
      ${preview?`<a class="round" href="${original}" target="_blank" rel="noopener noreferrer" aria-label="Open in new tab" data-hint="Open in new tab">${icon('open',19)}</a>`:''}
      <a class="round" href="${entryURL('download',f.id)}" download="${esc(f.title)}" aria-label="Download" data-hint="Download">${icon('download',20)}</a>
    </div></div>
    ${preview}
    ${sourceMail?`<section class="sources"><button class="sourceLink" type="button" id="openMail">${docBadge('Emails',sourceMail)}<span>Attached to “${esc(sourceMail.title)}”</span>${icon('lean',16)}</button></section>`:''}
    <footer>${removeButton()}</footer>`,null,'','','filePage'+(preview?' previewPage':''));
  if(sourceMail)$('#openMail').onclick=()=>mailForm(sourceMail);
  if(office)Clips.attachFrame($('.officePreview',sheet),{kind:'file',id:f.id});
  if(image){
    const img=$('.nativeImage',sheet),size=$('.dimensions',sheet),open=$('a[target]',sheet);
    img.onload=()=>{size.textContent=img.naturalWidth+' × '+img.naturalHeight+' · '};
    img.onerror=()=>{
      open.hidden=true;
      img.replaceWith('Unable to preview this image. You can still download the original.');
    };
  }
  $('#delete').onclick=()=>remove('file',()=>project.files=project.files.filter(item=>item!==f));

}
function docs(el){
  const entries=library(project);
  el.innerHTML=`<div class="between sectionhead">
    <h2>Docs &amp; files</h2><div class="actions">
    ${control('upload','Upload files or Outlook messages','upload')}
    ${control('create','New document','plus','round primary','N')}</div>
    </div><div class="libraryNav">${['All','Documents','Emails','Files'].map((tab,i)=>
      `<button data-tab="${tab}" aria-pressed="${docsTab===tab}">${tab}<span>${i?entries.filter(v=>v.kind===tab).length:entries.length}</span></button>`).join('')}</div>
    <div class="documents"></div>
    ${entries.every(e=>e.kind==='Documents')?`<button class="docDrop" id="chooseFiles">${icon('upload',21)}Drop files or Outlook messages here · 25 MB per file</button>`:''}`;
  function show(tab){
    const visible=entries.filter(v=>tab==='All'||tab===v.kind);
    $('.documents').innerHTML=visible.map(({item:d,kind})=>{
      if(kind==='Files'&&Writing.isImage(d.title))return `<button class="panel doc imageTile">
        <span class="imageThumb">${icon('image',28)}<img loading="lazy" decoding="async" src="${entryURL('preview',d.id)}" alt=""></span>
        <h3>${esc(d.title)}</h3><small>${bytes(d.size)} · ${when(d.date)}</small></button>`;
      return `<button class="panel doc">
      <span class="between">${docBadge(kind,d)}<small>${kind==='Emails'?'Email':kind==='Files'?fileKind(d.title):'Document'}</small></span>
      <h3>${esc(d.title)}</h3>
      <p>${esc(kind==='Files'?bytes(d.size):kind==='Emails'?d.sender:d.rich?.body?d.body:d.body.replace(/[#*]/g,''))}</p>
      <small>${kind==='Documents'?'Edited':kind==='Files'?'Uploaded':'Imported'} ${when(d.date).replace(/Today|Yesterday/g,m=>m.toLowerCase())}</small>
      </button>`;
    }).join('')||'<p class="empty">No '+(tab==='All'?'items':tab.toLowerCase())+' here yet.</p>';
    $$('.imageThumb img').forEach(img=>{
      img.onload=()=>img.previousElementSibling.remove();
      img.onerror=()=>img.remove();
    });
    $$('.documents .doc').forEach((b,i)=>b.onclick=visible[i].open);
  }
  $$('[data-tab]').forEach(b=>b.onclick=()=>{

    selectDocsTab(b.dataset.tab);
  });
  show(docsTab);
  $('#create').onclick=()=>docForm();
  $$('#upload,#chooseFiles').forEach(b=>b.onclick=()=>$('#uploads').click());
}
function drawDocument(doc,edit=false){
  const links=doc?project.cards.filter(c=>c.doc===doc.id):[];
  if(doc&&!edit){
    pageForm(doc.title,`<small>Edited ${date(doc.date,true)}</small>
      <div class="richText readDoc">${Writing.html(doc,'body',true)}</div>
      ${links.map(c=>`<button class="single docLink" type="button">${icon('Board')}#${c.id} · ${esc(c.title)}</button>`).join('')}`,
      null,'','','reader');
    DocumentBar.reader(doc);
    $$('.docLink').forEach((el,i)=>el.onclick=()=>viewCard(links[i]));
    return;
  }
  pageForm(doc?'Edit document':'New document',
    field('title','',doc?.title,'maxlength="160" placeholder="Untitled document" aria-label="Document title"')+
    DocumentBar.bar()+Writing.field('body','',doc,'Start writing or drop an image…',true)+
    `<footer id="deleteDoc" ${doc?'':'hidden'}>${removeButton()}</footer>`,
    null,'','','editor documentEditor');
  $('.trail',sheet).insertAdjacentHTML('beforeend',`<div class="docSync">
    <span id="docStatus" role="status"></span>
    <button class="link" type="button" id="retryDoc" hidden>Retry</button>
    <button class="link" type="button" id="discardDoc" hidden>Discard changes</button>
  </div>`);
  DocumentBar.bind(doc);
  const editor=$('trix-editor',sheet);
  // Focus the editor before Trix handles the click. Otherwise focus moving
  // from the title immediately dismisses the attachment controls.
  editor.addEventListener('pointerdown',e=>{
    if(e.target.matches('img')||e.target.closest('figcaption')&&!e.target.matches('textarea'))editor.focus({preventScroll:true});
  });
  editor.addEventListener('dragover',e=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect='copy';
    editor.classList.add('receiving');
  });
  editor.addEventListener('dragleave',e=>{
    if(!editor.contains(e.relatedTarget))editor.classList.remove('receiving');
  });
  editor.addEventListener('drop',e=>{
    editor.classList.remove('receiving');
    // Trix positions the insertion at the drop point. Don't import the
    // same file through the project-wide drop handler as well.
    if(e.dataTransfer.files.length)e.stopPropagation();
  });
}
const hasMailFrame=m=>!!(m.hasHtml||(m.hasHtml===undefined&&m.ext));
function mailBody(m,showDownload=true){
  const body=hasMailFrame(m)
    ?`<iframe class="mailFrame" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" title="${esc(m.title)}" src="${entryURL('mail',m.id)}"></iframe>`
    :`<p class="prose">${esc(m.body||'No readable text preview. Open the original message to see its contents.')}</p>`;
  return body+(showDownload&&m.ext?`<a href="${entryURL('original',m.id)}" download="message.${m.ext}">Download original .${m.ext}</a>`:'');
}
function bindMailFrame(root){
  const frame=$('.mailFrame',root);
  if(!frame)return;
  let observer,lastHeight=0;
  const fit=()=>{
    try{
      const doc=frame.contentDocument;
      if(!doc?.body)return;
      const measured=Math.max(doc.body.offsetHeight,doc.body.scrollHeight);
      const next=Math.min(Math.max(measured+4,140),1600);
      if(Math.abs(next-lastHeight)>2){
        lastHeight=next;
        frame.style.height=next+'px';
      }
    }catch{}
  };
  frame.addEventListener('load',()=>{
    fit();
    observer?.disconnect();
    if(frame.contentDocument?.body){
      observer=new ResizeObserver(fit);
      observer.observe(frame.contentDocument.body);
    }
  });
  sheet.addEventListener('close',()=>observer?.disconnect(),{once:true});
}
function drawEmail(m){
  const linked=project.cards.filter(c=>c.mail===m.id);
  const attachments=project.files.filter(f=>f.mail===m.id);
  const other=activeProjects().filter(p=>!m.projects.includes(p.id));
  pageForm(m.title,`<div class="between mailMeta"><b>${esc(m.sender)}</b>
    ${m.ext?`<a class="link" href="${entryURL('original',m.id)}" download="message.${m.ext}">${icon('download',16)}Download original .${m.ext}</a>`:''}</div>
    ${mailBody(m,false)}
    ${attachments.length?`<section class="mailAttachments"><b>Attachments (${attachments.length})</b>
      ${attachments.map(f=>`<button class="sourceLink mailFile" type="button">${docBadge('Files',f)}<span>${esc(f.title)}<small>${bytes(f.size)} · ${fileKind(f.title)}</small></span>${icon('lean',16)}</button>`).join('')}</section>`:''}
    ${linked.map(c=>`<button class="link mailcard" type="button">${icon('Board')}#${c.id} ${esc(c.title)}</button>`).join('')}
    ${other.length?`<details class="properties"><summary>Move email to another project</summary><div class="row filing">${select('destination','',other.map(p=>[p.id,p.name]),other[0].id)}<button type="button" class="btn" id="fileProject">Move</button></div></details>`:''}
    <footer>${removeButton()}<button class="primary" id="convert" type="button">Create card</button></footer>`,
    null,'','','mailPage');
  bindMailFrame(sheet);
  Clips.attachFrame($('.mailFrame',sheet),{kind:'email',id:m.id});
  $('#convert').onclick=()=>cardForm(null,m);
  if(other.length)$('#fileProject').onclick=()=>{
    const dest=other.find(p=>p.id===$('[name=destination]').value);
    if(linked.length&&!confirm('Move this email and unlink it from cards in this project? Their descriptions will remain.'))return;
    save(()=>{
      linked.forEach(c=>delete c.mail);
      attachments.forEach(f=>delete f.mail);
      m.projects=m.projects.filter(id=>id!==project.id);
      linkMail(m,dest);
    },'Moved to '+dest.name);
  };
  $('#delete').onclick=()=>remove('email from this project',()=>{
    m.projects=m.projects.filter(id=>id!==project.id);
    if(!m.projects.length)db.mail=db.mail.filter(item=>item!==m);
    linked.forEach(c=>delete c.mail);
    attachments.forEach(f=>delete f.mail);
  });
  $$('.mailFile').forEach((b,i)=>b.onclick=()=>filePage(attachments[i]));
  $$('.mailcard').forEach((b,i)=>b.onclick=()=>viewCard(linked[i]));
}
async function ingest(files,destination){
  if(!destination)return toast('Drop onto a project or open one first.');
  if(!files.length)return toast('No file received. Save the message in Outlook, then drop the saved .msg file.');
  if(busy||QuickEdit.active||sheet.open||editHills||$('#inlineCard input')?.value)return toast('Finish editing before importing files.');
  let count=0,attachments=0,error='';
  try{
    main.inert=true;
    for(const file of files){
      const ext=/\.(msg|eml)$/i.exec(file.name)?.[1].toLowerCase();
      if(!file.size||file.size>25*1024*1024){
        error='Choose a nonempty file up to 25 MiB.';
        break;
      }
      const before=ext?db.projects.find(p=>p.id===destination.id)?.files.length||0:0;
      const path=ext?'/import/'+ext+'/'+destination.id:'/upload/'+destination.id+'/'+encodeURIComponent(file.name);
      if(!await commit(()=>{},{path,body:file,onError:reason=>{error=reason}}))break;
      if(ext){
        const after=db.projects.find(p=>p.id===destination.id)?.files.length||0;
        attachments+=Math.max(0,after-before);
      }
      count++;
    }
  }finally{main.inert=false}
  if(count)go(3,db.projects.find(p=>p.id===destination.id));
  if(error){
    const summary=count?count+' of '+files.length+' added. ':'';
    toast(summary+'Stopped at '+files[count].name+'. '+error,9000);
  }else if(count){
    const label=attachments
      ?(count===1?'Email':count+' items')+' and '+attachments+(attachments===1?' attachment':' attachments')
      :count+(count===1?' item':' items');
    toast(label+' added to '+destination.name);
  }
}
$('#uploads').onchange=e=>{ingest([...e.target.files],project);e.target.value=''};
const drop=$('#drop');
function dropProject(e){
  const tile=e.target.closest('[data-project]');
  if(tile)return db.projects.find(p=>p.id===tile.dataset.project);
  return page<4?project:null;
}
function clearDrop(){
  drop.hidden=true;
  $$('.fileTarget').forEach(el=>el.classList.remove('fileTarget'));
}
function externalDrop(e){
  if(dragged||!e.dataTransfer)return false;
  const transfer=e.dataTransfer;
  if(transfer.files.length||transfer.types.includes('Files')||
     Array.from(transfer.items||[]).some(item=>item.kind==='file'))return true;
  // Outlook can expose only a virtual drag, with no Files type. Leave
  // ordinary text drops in editors and inputs to their own handlers.
  return !e.target.closest('input,textarea,[contenteditable],trix-editor')&&!sheet.open;
}
document.ondragover=e=>{
  if(!externalDrop(e))return;
  e.preventDefault();
  const destination=dropProject(e);
  const ok=destination&&!QuickEdit.active&&!editHills&&!sheet.open;
  e.dataTransfer.dropEffect=ok?'copy':'none';
  clearDrop();
  if(!ok)return;
  if(page===6)e.target.closest('.projectTile').classList.add('fileTarget');
  else{
    drop.innerHTML=icon('upload',36)+'Drop into '+esc(destination.name)+' · Docs';
    drop.hidden=false;
  }
};
document.ondragleave=e=>{if(!e.relatedTarget)clearDrop()};
document.ondrop=e=>{
  if(!externalDrop(e))return;
  e.preventDefault();clearDrop();
  if(Array.from(e.dataTransfer.items||[]).some(item=>item.webkitGetAsEntry?.()?.isDirectory)){
    return toast('Folders cannot be imported. Drop individual files instead.');
  }
  ingest([...e.dataTransfer.files],dropProject(e));
};
async function start(){
  const initial=await fetch('/state');
  if(!initial.ok)throw Error('The local workspace could not be loaded.');
  load(await initial.json());
  loadRoute();
  let lastDay=iso();
  function refreshDate(){
    if(page===6)Home.refreshClock();
    if(!busy&&!QuickEdit.active&&!sheet.open&&!editHills&&!dragged&&!$('#inlineCard')&&lastDay!==iso()){
      lastDay=iso();paint('refresh',snapshot());
    }
    expireIdle();
  }
  setInterval(refreshDate,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDate()});
}
start().catch(e=>{main.textContent='Unable to open Daymark. '+e.message});
