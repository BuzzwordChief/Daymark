'use strict';
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const sheet = $('#pageSheet'), pop = $('#popup'), main = $('main');
const shape = {
  ticket:'<path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v2m0 4v2m0 4v2"/><path d="m9 8 1.1 2.4 2.6.4-1.9 1.8.4 2.5L9 14l-2.2 1.1.4-2.5-1.9-1.8 2.6-.4Z" fill="currentColor" stroke="none"/>',
  moon:'<path d="M20.9 13A9 9 0 0 1 11 3a9 9 0 1 0 9.9 10Z"/>',

  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  Board:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M15 3v18"/>',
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
  more:'<path stroke-width="3.5" d="M5 12h.01M12 12h.01M19 12h.01"/>',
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
  return p.archiveDays&&isOpen(c)?p.archiveDays-dayCount(iso(),c.active):Infinity;
}
function archiveNotice(days,short=false){
  if(days<=0)return 'Due for auto-archive';
  const unit=days===1?'day':'days';
  return short?`Auto-archives in ${days} ${unit}`:`Moves to NOT NOW after ${days} more inactive ${unit}.`;
}
function touch(c){c.active=iso()}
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
  if(!db||busy||!jump.hidden||sheet.open||editHills||dragged||$('#inlineCard'))return;
  if(db.projects.some(p=>p.cards.some(c=>remaining(c,p)<=0)))save(()=>{},'Inactive cards moved to NOT NOW');
}
function goldButton(card){
  const label=card.golden?'Remove Golden Ticket':'Make a Golden Ticket';
  return `<button type="button" class="goldBtn" aria-pressed="${!!card.golden}" aria-label="${label}" title="${label} (G)">${icon('ticket',19)}</button>`;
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
function drawSettings(){
  const days=project.archiveDays;
  pageForm('Board settings',`
    <div class="rule"><h3>Auto-archive</h3>
      <p>Move inactive cards to NOT NOW after this many days. Edits, checklist changes, priority changes and moves restart the clock.</p>
      ${field('days','Days without activity',days,'type="number" min="0" max="3650" required')}
      <p id="affected"></p></div>
    <div class="rule"><h3>Columns</h3>
      ${columns(project).map(c=>`<div class="columnLine ${c.color}"><b>${esc(c.name.toUpperCase())}</b>
        ${c.id>0&&c.id!==DONE?`<button class="link" type="button" data-edit="${c.id}">Edit</button>`:'<small>Default</small>'}</div>`).join('')}
      <button id="newColumn" class="link" type="button">${icon('plus',16)}Add column</button></div>`,
    v=>save(()=>project.archiveDays=+v.days,'Board settings saved'),'Save settings');
  const n=$('[name=days]');
  const warn=()=>{
    const days=n.valueAsNumber, notice=$('#affected');
    if(!n.validity.valid)return notice.textContent='Enter a whole number from 0 to 3650.';
    if(days===0)return notice.textContent='Auto-archive is off.';
    const count=project.cards.filter(c=>isOpen(c)&&dayCount(iso(),c.active)>=days).length;
    notice.textContent=count?`${count} card${count===1?'':'s'} will move to NOT NOW when you save.`:'No cards will move yet. Enter 0 to switch off.';
  };
  n.oninput=warn;warn();
  const open=column=>{
    columnForm(column);
  };
  $('#newColumn').onclick=()=>open();
  $$('[data-edit]').forEach(b=>b.onclick=()=>open(project.columns.find(c=>c.id===+b.dataset.edit)));
}
function drawColumn(col){
  const colors=['doing','waiting','coral','todo','done','later'];
  const names=['Amber','Violet','Coral','Blue','Green','Slate'];
  pageForm(col?'Edit column':'New column',field('name','Column name',col?.name,'required maxlength="32" placeholder="In progress"')+
    `<fieldset><legend>Color</legend><div class="swatches">${colors.map((color,i)=>`<input type="radio" name="color" class="${color}" title="${names[i]}" aria-label="${names[i]}" value="${color}" style="--swatch:var(--spot)" ${(col?.color||'doing')===color?'checked':''}>`).join('')}</div></fieldset>`,
    ({name,color})=>{
      name=name.trim();
      if(!name||columns(project).some(c=>c!==col&&c.name.toLowerCase()===name.toLowerCase()))return toast('Choose a unique column name.');
      save(()=>{
        if(col)Object.assign(col,{name,color});
        else project.columns.push({name,color,id:Math.max(3,...project.columns.map(c=>c.id))+1});
      },col?'Column updated':'Column added');
    },col?'Save changes':'Add column',col?removeButton():'');
  if(col)$('#delete').onclick=()=>{
    if(!confirm('Remove this column and return its cards to MAYBE?'))return;
    save(()=>{
      project.cards.filter(c=>c.lane===col.id).forEach(c=>transition(c,MAYBE));
      project.columns=project.columns.filter(c=>c!==col);
      folded.delete(project.id);
    },'Column removed');
  };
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
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4"/>',
  projects:'<path d="M3 19V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18"/>',
  sun:'<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>',
  history:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v5l3 2"/>',
  expand:'<path d="M14 4h6v6m0-6-7 7M4 14v6h6m-6 0 7-7"/>',
  open:'<path d="M5 19 19 5M6 5h13v13"/>',
  lean:'<path d="m9 6 6 6-6 6"/>',
  back:'<path d="m15 6-6 6 6 6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 10a3 3 0 1 1 5 2q-2 1-2 2m0 3h.01"/>'
});
let db,rev,project,page=6,filter='',query='',scopeFilter='',busy=false,timer;
let chartObserver, editHills=null;
window.addEventListener('beforeunload',event=>{
  if((sheet.open&&sheet.dirty)||editHills||busy||$('#inlineCard input')?.value){event.preventDefault();event.returnValue=true}
});
function toast(message,duration=2600) {
  clearTimeout(timer);
  document.body.append($('#toast'));
  $('#toast').textContent=message;
  $('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,duration);
}
function load(payload) {
  db=payload.data;
  db.pins=(db.pins||[]).filter(id=>db.projects.some(p=>p.cards.some(c=>c.id===id)));
  // Early previews used YY-MM-DD for dates generated by the browser.
  for(const p of db.projects){
    p.columns??=[];p.files??=[];p.archiveDays??=30;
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
async function commit(change,{path='/state',file=null,keepBindings=false,onError=toast}={}) {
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
    const res=await fetch(path,{method:'POST',headers:{'X-Daymark':'local','If-Match':rev},body:file||JSON.stringify(db)});
    if(!res.ok){
      const reason=await res.json().catch(()=>null);
      throw Error(typeof reason==='string'?reason:'Save failed (HTTP '+res.status+'). Try again.');
    }
    const result=await res.json();
    // Pinning leaves the page mounted. Its handlers must retain the same
    // card, document and project objects as the workspace they edit.
    if(keepBindings){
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
async function save(change,message){
  const before=view;
  if(!await commit(change))return false;
  sheet.dirty=false;
  if(before?.kind==='new-project'){
    view=null;closeSheet();remember();paint();
  }else if(before){
    afterReturn=message||'';
    back();
    return true;
  }else{
    render();
  }
  if(message)toast(message);
  return true;
}
function projectStatus(p){
  const n=states.indexOf(p.status);
  return `<span class="status state-${n}"><i></i>${states[n]||'Set status'}</span>`;
}
const checkTitle=()=>project.schedules.some(s=>s.cadence!=='paused')?'Check in':'Check-ins';
function render(){
  closeMenu();
  chartObserver?.disconnect();

  document.title=pages[page]+' · '+(page<4?project.name+' · ':'')+'Daymark';
  $('header').innerHTML=`<div class="topbar">
    <button class="logo" data-go="6" title="All projects"><img src="mark.svg" width="43" alt="">Daymark</button>
    <button id="launcher" aria-expanded="false" aria-controls="jump">${icon('search',19)}<span>Jump to…</span><kbd>J</kbd></button>
    <div class="tools"><button id="theme" class="round" type="button"></button>${page===6?`<button id="newproject" class="primary">${icon('plus',17)}New project</button>`:`<button class="btn" id="home">${icon('projects',18)}All projects</button>`}
    </div></div>`;
  applyTheme();
  $('#theme').onclick=switchTheme;
  $('#launcher').onclick=toggleJump;
  if(page===6)$('#newproject').onclick=()=>projectForm(true);
  else $('#home').onclick=()=>go(6);
  main.className=page===0?'wide':page===6?'index':page>=4?'personal':'';
  main.innerHTML=page<4?`<div class="projecthead">
    <button id="status" title="Project status">${projectStatus(project)}${icon('down',14)}</button>
    <h1>${esc(project.name)}</h1>
    <button id="more" class="round" title="Project options" aria-label="Project options">${icon('more',20)}</button>
    <nav aria-label="Project">${[1,0,2,3].map(i=>`<button data-go="${i}">${toolIcon(i)}${pages[i]}</button>`).join('')}</nav>
  </div><div class="content"></div>`:`${page===6&&!view?'':`<div class="personalhead"><h1>${pages[page]}</h1></div>`}<div class="content"></div>`;
  if(page<4){
    $('#more').onclick=e=>menu(e.currentTarget,[
      ['Board settings',boardSettings,'settings'],
      ['Rename project',()=>projectForm(false),'pencil'],
      ['New project',()=>projectForm(true),'plus'],
      ['All projects',()=>go(6),'projects']]);
    $('#status').onclick=e=>menu(e.currentTarget,states.map((s,i)=>[s,()=>save(()=>project.status=s,'Status updated'),s===project.status?'check':'todo','state-'+i]));
  }
  $$('[data-go]').forEach(b=>{
    if(page===+b.dataset.go)b.setAttribute('aria-current','page');
    b.onclick=()=>go(+b.dataset.go);
  });
  if(!view||view.kind==='chart-update'){
    const screens={0:board,1:overview,2:Checkins.renderPage,3:docs,4:Checkins.renderPage,5:myDay,6:projects};
    screens[page]($('.content'));
  }
  drawPins();
}
const systemDark=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){
  const dark=db.theme==='dark'||(db.theme==='system'&&systemDark.matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  const button=$('#theme');
  if(button){
    button.innerHTML=icon(dark?'sun':'moon',20);
    button.title='Switch to '+(dark?'light':'dark')+' mode';
    button.setAttribute('aria-label',button.title);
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
  const owners=single?[single]:[db,...db.projects];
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
        day,title:s.title,subtitle:p===db?'Global check-in':p.name+' · Check-in',
        check:true,open:()=>due?Checkins.open(p,null,s):go(p===db?4:2,p===db?project:p)
      });
    }
  }
  return rows.sort((a,b)=>a.day.localeCompare(b.day)||Number(!!b.gold)-Number(!!a.gold)||Number(!!b.check)-Number(!!a.check));
}
function agendaHTML(rows){
  return rows.map(({day,title,subtitle,gold,check},i)=>`
    <button class="agendaRow ${gold?'agendaGold':''}" data-row="${i}">
      <span class="agendaDate ${day<=iso()?'now':''}">${day<iso()?'Overdue':when(day)}</span>
      <span class="agendaText"><b>${esc(title)}</b><small>${esc(subtitle)}${day<iso()?' · '+date(day):''}</small></span>
      ${gold?icon('ticket',19):check?toolIcon(2,19):icon('lean',15)}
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
function projects(el){
  const rows=upcoming();
  el.innerHTML=`<section class="projectArea">
    <div class="between homeHead"><h1>All projects</h1>
      <button id="global" class="link">${toolIcon(2,20)}Global check-ins${icon('lean',15)}</button>
    </div>
    <div class="projects">${db.projects.map(p=>{
    const completed=p.cards.filter(c=>c.lane===DONE).length,open=p.cards.filter(isOpen).length, docs=library(p).length;
    return `<article class="projectTile" data-project="${esc(p.id)}">
      <button class="projectLink">
        <span class="between">${projectStatus(p)}${icon('open',16)}</span>
        <strong>${esc(p.name)}</strong>
        <svg viewBox="0 0 360 142" aria-hidden="true">${miniChart(p)}</svg>
      </button>
      <div class="projectLinks"><button class="tileBoard">${toolIcon(0,18)}${open} open · ${completed} done</button>
      <button class="tileDocs">${toolIcon(3,17)}${docs} ${docs===1?'doc':'docs'}</button></div>
    </article>`;
  }).join('')}</div>
  </section>
  <aside class="week">
    <div class="between"><h2>${icon('sun',23)}Coming up</h2><button class="link" id="day">My day ${icon('arrow',17)}</button></div>
    <div class="agendaList">${agendaHTML(rows)||'<p class="empty">No cards or check-ins due this week.</p>'}</div>
    ${rows.length>2?'<button id="expandAgenda" class="link" aria-expanded="false">See all '+rows.length+' items</button>':''}
  </aside>`;
  $('#global').onclick=()=>go(4);
  if($('#expandAgenda'))$('#expandAgenda').onclick=e=>{
    const expanded=$('.agendaList').classList.toggle('showAll');
    e.target.textContent=expanded?'Show less':'See all '+rows.length+' items';
    e.target.setAttribute('aria-expanded',String(expanded));
  };
  $$('.projectTile').forEach((el,i)=>{
    const p=db.projects[i];
    $('.projectLink',el).onclick=()=>go(1,p);
    $('.tileBoard',el).onclick=()=>go(0,p);
    $('.tileDocs',el).onclick=()=>go(3,p);
  });
  bindAgenda(el,rows);
  $('#day').onclick=()=>go(5);
}
function miniChart(p){
  const box=Hill.layout(360,140);
  return Hill.landscape(box,'tile-'+p.id,false,db.projects.indexOf(p)%3)+p.hills.map(h=>`<circle cx="${box.X(h.pos)}" cy="${box.Y(h.pos)}" fill="${Hill.palette[h.color]}" stroke="white" stroke-width="2.5" r="7.5"/>`).join('');
}
function myDay(el){
  const active=db.projects.flatMap(p=>p.cards.map(c=>({p,c}))).filter(({c})=>isOpen(c));
  const due=active.filter(({c})=>c.due&&c.due<=iso()).sort((a,b)=>a.c.due.localeCompare(b.c.due));
  const checkups=upcoming().filter(row=>row.check);
  const later=active.filter(item=>item.c.lane!==MAYBE&&!due.includes(item));
  const waiting=active.filter(item=>item.c.lane===MAYBE&&!due.includes(item));
  const list=(name,items)=>`<h2>${name}</h2>${items.map(({p,c})=>`<button class="daily single" data-n="${c.id}">${icon(laneIcon(c.lane))}<span>${esc(c.title)}<small>${esc(p.name)}</small></span><time>${c.due?when(c.due):''}</time></button>`).join('')||'<p class="empty">Nothing here today.</p>'}`;
  el.innerHTML=`<div class="reading diary"><p>${date(iso(),true)}</p>${checkups.length?'<h2>Check-ins this week</h2>'+agendaHTML(checkups):''}${list('Due today or earlier',due)}${later.length?list('In progress',later):''}${list('Maybe?',waiting)}</div>`;
  bindAgenda(el,checkups);
  $$('.daily').forEach(b=>b.onclick=()=>{
    const {p,c}=active.find(({c})=>c.id===+b.dataset.n);
    viewCard(c,p);
  });
}
let menuAnchor=null;
function closeMenu(restore=false){
  pop.hidden=true;
  menuAnchor?.setAttribute('aria-expanded','false');
  if(restore)menuAnchor?.focus({preventScroll:true});
  menuAnchor=null;
}
function menu(anchor,items){
  if(menuAnchor===anchor&&!pop.hidden)return closeMenu(true);
  closeMenu();
  menuAnchor=anchor;
  anchor.setAttribute('aria-expanded','true');
  pop.innerHTML=items.map(([name,,ico,cls=''])=>`<button class="${cls}">${icon(ico)}${esc(name)}</button>`).join('');
  const buttons=$$('button',pop);
  buttons.forEach((b,i)=>b.onclick=()=>{closeMenu();items[i][1]()});
  pop.onkeydown=e=>{
    const i=buttons.indexOf(document.activeElement);
    const target={ArrowDown:(i+1)%buttons.length,ArrowUp:(i+buttons.length-1)%buttons.length,
                  Home:0,End:buttons.length-1}[e.key];
    if(target!==undefined){e.preventDefault();buttons[target].focus()}
    else if(e.key==='Tab')closeMenu(true);
  };
  pop.hidden=false;
  const rect=anchor.getBoundingClientRect();
  pop.style.left=Math.max(12,Math.min(innerWidth-pop.offsetWidth-12,rect.left))+'px';
  pop.style.top=rect.bottom+scrollY+6+'px';
  buttons[0]?.focus({preventScroll:true});
}
document.addEventListener('pointerdown',e=>{
  if(!pop.contains(e.target)&&!menuAnchor?.contains(e.target))closeMenu();
});
const jump=$('#jump'),pins=$('#pins');
const allCards=()=>db.projects.flatMap(p=>p.cards.map(c=>({p,c})));
const findCard=id=>allCards().find(pair=>pair.c.id===id);
let collapsedPins=false;
function closeJump(){
  jump.hidden=true;
  $('#launcher')?.setAttribute('aria-expanded','false');
}
function drawKeys(){
  const keys=[['J','Jump to a project, card or action'],['Ctrl / ⌘ K','Search Daymark outside an editor'],['C','New card in this project'],['P','Pin or unpin the current card'],['D','Finish the current card'],['E','Edit the current card'],['Esc','Go back or close the menu'],['Ctrl / ⌘ Enter','Save the current form'],['?','Show keyboard shortcuts']];
  pageForm('Keyboard shortcuts',keys.map(([key,description])=>`<div class="between"><span>${description}</span><kbd>${key}</kbd></div>`).join(''));
}
function toggleJump(){
  if(!jump.hidden){closeJump();return}
  if(editHills)return toast('Save or cancel your hill update first.');
  closeMenu();
  jump.hidden=false;
  $('#launcher').setAttribute('aria-expanded','true');
  jump.innerHTML=`<div class="jumpSearch">${icon('search',20)}<input role="combobox" aria-expanded="true" aria-autocomplete="list" autocomplete="off" aria-label="Find a project, card or action" placeholder="Find a project, card, doc or action…" aria-controls="choices"><button id="escape" aria-label="Close quick menu"><kbd>Esc</kbd></button></div>
    <div id="choices" role="listbox"></div><div class="jumpHint"><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>↵</kbd> Open <kbd>J</kbd> Quick menu</div>`;
  const input=$('.jumpSearch input');
  let results=[],selected=0;
  function paint(){
    const items=[];
    const add=(group,title,kind,run,hint='',extra='')=>items.push({group,title,kind,run,hint,extra});
    add('Go to','All projects','projects',()=>go(6),'Home');
    add('Go to','Global check-ins','Check-ins',()=>go(4));
    add('Go to','My day','sun',()=>go(5),'Due & open cards');
    for(const p of db.projects)add('Projects',p.name,'projects',()=>go(1,p),p.status||'Overview');
    if(page<4){
      for(const i of [1,0,2,3])add(project.name,pages[i],i===1?'Hill chart':pages[i],()=>go(i));
      add('Actions','Add a card','plus',()=>cardForm(),project.name);
      add('Actions','Write a document','Docs',()=>docForm(),project.name);
      add('Actions',checkTitle(),'Check-ins',()=>checkForm(),project.name);
      add('Actions','Board settings','settings',boardSettings,project.name);
    }
    add('Actions','New project','plus',()=>projectForm(true));
    add('Actions','Keyboard shortcuts','help',showKeys,'?');
    for(const id of db.pins){
      const pair=findCard(id);
      if(pair)add('Pinned',pair.c.title,'pin',()=>viewCard(pair.c,pair.p),pair.p.name,['#'+id,pair.c.body,pair.c.label,pair.c.golden?'golden ticket':''].join(' '));
    }
    const q=input.value.trim().toLowerCase();
    if(q){
      for(const p of db.projects){
        for(const c of p.cards)if(!db.pins.includes(c.id))add('Cards',c.title,'Board',()=>viewCard(c,p),p.name,[c.body,'#'+c.id,c.label,c.golden?'golden ticket':''].join(' '));
        for(const {item,kind,open} of library(p))add('Docs & files',item.title,kind==='Emails'?'mail':'Docs',()=>open(),p.name,[item.body,item.sender].join(' '));
        for(const c of p.checks)add('Check-ins',c.title||date(c.date,true),'Check-ins',()=>checkForm(c,p),p.name,Checkins.summary(c));
      }
      for(const c of db.checks){
        add('Global check-ins',c.title||date(c.date,true),'Check-ins',()=>Checkins.open(db,c),'Global',Checkins.summary(c));
      }
    }
    const terms=q.split(/\s+/);
    function rank(item){
      const title=item.title.toLowerCase();
      if(title===q)return 0;
      if(title.startsWith(q))return 1;
      if(title.includes(q))return 2;
      if(terms.every(word=>title.includes(word)))return 3;
      return 4;
    }
    results=items.filter(v=>{
      const content=[v.title,v.hint,v.extra].join(' ').toLowerCase();
      return terms.every(word=>content.includes(word));
    });
    if(q){
      results.sort((a,b)=>rank(a)-rank(b));
      const groups=new Map();
      for(const result of results.slice(0,60)){
        if(!groups.has(result.group))groups.set(result.group,[]);
        groups.get(result.group).push(result);
      }
      results=[...groups.values()].flat();
    }else results=results.slice(0,60);
    selected=0;
    $('#choices').innerHTML=results.map((v,i)=>`${i===0||v.group!==results[i-1].group?`<div class="groupLabel">${esc(v.group)}</div>`:''}
      <button role="option" aria-selected="${i===0}" id="choice${i}">${icon(v.kind)}<span>${esc(v.title)}</span><small>${esc(v.hint)}</small></button>`).join('')||'<p class="empty">No matches found.</p>';
    $$('#choices button').forEach((b,i)=>b.onclick=()=>choose(i));
    if(results.length)input.setAttribute('aria-activedescendant','choice0');
    else input.removeAttribute('aria-activedescendant');
    $('#choices').scrollTop=0;
  }
  function choose(i){
    const value=results[i];
    if(!value)return;

    closeJump();
    value.run();
  }
  input.oninput=paint;
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();choose(selected)}
    else if(['ArrowDown','ArrowUp'].includes(e.key)&&results.length){
      e.preventDefault();
      $('#choice'+selected).setAttribute('aria-selected','false');
      selected=(selected+(e.key==='ArrowDown'?1:-1)+results.length)%results.length;
      const button=$('#choice'+selected);
      button.setAttribute('aria-selected','true');
      input.setAttribute('aria-activedescendant',button.id);
      button.scrollIntoView({block:'nearest'});
    }
  };
  $('#escape').onclick=closeJump;
  paint();input.focus();
}
document.addEventListener('pointerdown',e=>{
  if(!jump.hidden&&!jump.contains(e.target)&&!e.target.closest('#launcher'))closeJump();
});
function pinButton(c){
  const on=db.pins.includes(c.id),label=on?'Unpin card':'Pin to bottom';
  return `<button type="button" class="pinBtn" data-pin="${c.id}" aria-pressed="${on}" aria-label="${label}" title="${label} (P)">${icon('pin',17)}</button>`;
}
async function togglePin(id){
  if(busy||editHills){toast('Finish the current change before changing pins.');return}
  const on=db.pins.includes(id);
  const expanded=!pins.hidden&&!pins.classList.contains('shut');
  const ok=await commit(()=>{db.pins=on?db.pins.filter(n=>n!==id):[id,...db.pins]},{keepBindings:true});
  if(!ok){drawPins(expanded);return}
  collapsedPins=false;
  for(const button of $$('.pinBtn[data-pin="'+id+'"]')){
    const label=on?'Pin to bottom':'Unpin card';
    button.setAttribute('aria-pressed',String(!on));
    button.setAttribute('aria-label',label);
    button.title=label+' (P)';
  }
  drawPins(expanded);
  animatePin(id);
  toast(on?'Unpinned':'Pinned to the bottom');
}
function drawPins(expanded=false){
  const entries=db.pins.map(findCard).filter(Boolean);
  const shut=!expanded&&(collapsedPins||!!(sheet.open||view||editHills)||window.matchMedia?.('(max-width: 640px)').matches);
  pins.className=shut?'shut':'';
  pins.innerHTML=`<button id="pinToggle" aria-expanded="${!shut}" title="Show or hide pinned cards">${icon('pin',18)}Pinned <b>${entries.length}</b></button>
    <div class="pinTabs">${entries.map(({p,c})=>`<div class="pinTab">
      <button class="openPin" title="${esc(p.name+' · '+c.title)}" data-id="${c.id}"><small>${esc(p.name)}</small><b>${esc(c.title)}</b></button>
      <button class="unpin" title="Unpin" aria-label="Unpin ${esc(c.title)}" data-id="${c.id}">${icon('x',15)}</button></div>`).join('')}</div>`;
  pins.hidden=!entries.length;
  $('#pinToggle').onclick=()=>{
    const shut=pins.classList.toggle('shut');
    if(!sheet.open&&!editHills)collapsedPins=shut;
    $('#pinToggle').setAttribute('aria-expanded',String(!shut));
    if(!shut)animateList($('.pinTabs'));
  };
  $$('.openPin').forEach(b=>b.onclick=()=>{
    const {c,p}=findCard(+b.dataset.id);viewCard(c,p);
  });
  $$('.unpin').forEach(b=>b.onclick=()=>togglePin(+b.dataset.id));
  pins.ondragover=e=>{if(dragged){e.preventDefault();pins.classList.add('pinTarget')}};
  pins.ondragleave=()=>pins.classList.remove('pinTarget');
  pins.ondrop=e=>{
    if(!dragged)return;
    e.preventDefault();e.stopPropagation();
    const id=+dragged.dataset.id;
    dragged.classList.remove('dragging');dragged=null;
    $$('.lane.target,.card.insert').forEach(el=>el.classList.remove('target','insert'));
    pins.classList.remove('pinTarget');
    if(!db.pins.includes(id))togglePin(id);else drawPins(true);
  };
}
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing)return;
  const key=e.key.toLowerCase(),typing=e.target.closest('input,textarea,select,trix-editor,[contenteditable]');
  if(key==='escape'){
    if(e.target.closest('trix-toolbar'))return;
    if(!jump.hidden){closeJump();$('#launcher').focus();return}
    if(!pop.hidden)return closeMenu(true);
    if(!drop.hidden)return clearDrop();
    const inline=$('#inlineCard');
    if(inline){inline.remove();$('#create')?.focus();return}
    if(sheet.open||view?.kind==='chart-update')cancelSheet();
    return;
  }
  if(!jump.hidden||!pop.hidden)return;
  if((e.metaKey||e.ctrlKey)&&key==='enter'&&!e.altKey){
    if(sheet.open||editHills)e.preventDefault();
    if(e.repeat||busy)return;
    const submit=sheet.editable?$('footer button[type=submit]',sheet):
      view?.kind==='chart-update'?$('#saveChart'):null;
    submit?.click();
    return;
  }
  if(typing||e.altKey||editHills||!db||busy)return;
  if((e.ctrlKey||e.metaKey)&&key==='k'||!e.ctrlKey&&!e.metaKey&&['j','/'].includes(key)){
    e.preventDefault();toggleJump();return;
  }
  if(e.ctrlKey||e.metaKey||e.repeat)return;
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
function markDirty(){if(sheet.editable)sheet.dirty=true}
sheet.oninput=markDirty;
sheet.addEventListener('trix-change',markDirty);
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
  if(writer)writer.insertAdjacentHTML('beforebegin','<div class="refHint">Mention a project with <kbd>@</kbd> or a card with <kbd>#</kbd></div>');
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
  pageForm(create?'New project':'Rename project',field('name','Project name',create?'':project.name,required),({name})=>{
    if(db.projects.some(p=>(create||p!==project)&&p.name.toLowerCase()===name.trim().toLowerCase()))return toast('A project already has that name.');
    save(()=>{
      if(create){
        project={id:uid(),columns:[],archiveDays:30,files:[],cards:[],hills:[],history:[],checks:[],docs:[]};
        db.projects.push(project);
        page=1; filter=query=scopeFilter='';
      }
      project.name=name.trim();
    },create?'Project created':'Project renamed');
  },create?'Create project':'Save');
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
function applyFilters(label,q,scope){
  filter=label;query=q;scopeFilter=scope;
  sheet.dirty=false;view=null;
  remember();paint();
}
function drawFilter(){

      const choices=[...new Set(project.cards.map(c=>c.label).filter(Boolean))];
      pageForm('Filter cards',field('q','Title, description, golden or number',query)+select('label','Label',[['','All labels'],...choices.map(l=>[l,l])],filter)+
          select('scope','Hill chart scope',[['','All scopes'],...project.hills.map(h=>[h.id,h.name])],scopeFilter),v=>{
        applyFilters(v.label,v.q.trim(),v.scope);
      },'Apply filter','<button id="clear" class="push" type="button">Clear filters</button>');
      $('#clear').onclick=()=>applyFilters('','','');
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
  el.innerHTML=`<div class="between sectionhead">
    <div class="heading"><h2>Board</h2><span>${project.cards.filter(isOpen).length} open</span></div>
    <div class="actions">${full?`<button class="link" id="settings">${icon('settings',17)}${project.archiveDays?'Auto-archive · '+project.archiveDays+'d':'Auto-archive off'}</button>
    <button class="btn" id="filter">${icon('filter',17)}Filter</button>
    <button class="btn" id="addColumn">${icon('plus',17)}Column</button>`:`<button id="fullboard" class="link">Open board ${icon('open',16)}</button>`}</div></div>`+
    (active.length?`<button class="clear" id="reset">${visible.length} ${visible.length===1?'card':'cards'} · ${esc(active.join(' · '))} ${icon('x',16)}</button>`:'')+
    `<div class="board ${single?'focused':''}" style="--tracks:${cols.map(c=>closed.has(c.id)?'var(--rail)':'minmax(var(--cardMin),1fr)').join(' ')}">${cols.map(({name,id,color})=>{
      // A stable sort preserves manual ordering within each priority.
      const cards=visible.filter(c=>c.lane===id).sort((a,b)=>Number(!!b.golden)-Number(!!a.golden));
      const near=cards.filter(c=>remaining(c)<=3).length;
      const folded=closed.has(id);
      const head=`${icon(laneIcon(id),18)}<b>${esc(name.toUpperCase())}</b><span>${cards.length}</span>${near?`<i class="bubble" title="${near} nearing auto-archive">${near}</i>`:''}`;
      return `<section class="lane ${color} ${folded?'folded':''}" data-lane="${id}">
        <div class="lanehead">
          <button class="fold" aria-expanded="${!folded}" title="${folded?'Expand':'Collapse'} ${esc(name)}">${head}${icon(folded?'expand':'down',15)}</button>
          ${!folded&&id===MAYBE?`<button id="create" class="add" aria-label="Add a card">${icon('plus',17)}Add a card</button>`:''}
          ${!folded&&id>0&&id!==DONE?`<button class="editLane icon" title="Edit column">${icon('more',18)}</button>`:''}
        </div>
        ${folded?'':`<div class="stack">${(full?cards:cards.slice(0,3)).map(cardHTML).join('')}</div>${!full&&cards.length>3?`<button class="link seeMore">See all ${cards.length} cards ${icon('arrow',15)}</button>`:''}${!cards.length?`<p class="laneHint">${id===MAYBE?'New cards start here.':id===NOT_NOW?'Set cards aside here.':id===DONE?'Drop finished cards here.':'Drag a card here.'}</p>`:''}`}
      </section>`;
    }).join('')}</div>`;
  if(!full)$('#fullboard').onclick=()=>go(0);
  else{
    $('#settings').onclick=boardSettings;
    $('#addColumn').onclick=()=>columnForm();
    $('#filter').onclick=()=>openView('filter');
  }
  if($('#create'))$('#create').onclick=quickCard;
  if($('#reset'))$('#reset').onclick=()=>{filter=query=scopeFilter='';remember();render()};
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
      play();
    };
    if($('.editLane',lane))$('.editLane',lane).onclick=()=>columnForm(project.columns.find(c=>c.id===i));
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
    <footer><button class="btn push" id="editCard" type="button">${icon('pencil',16)}Edit</button>
    ${isOpen(card)?'<button type="button" class="btn" id="park">Not now</button>':''}
    <button class="primary" id="finish" type="button">${card.lane===DONE?'Reopen card':card.lane===NOT_NOW?'Restore to MAYBE?':icon('check',17)+'Mark done'}</button></footer>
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
function removeButton(){
  return `<button type="button" class="danger push" id="delete">${icon('trash',16)}Delete</button>`;
}
function remove(item,change){
  if(confirm('Permanently delete this '+item+'?'))save(change,'Deleted');
}
const scopeKey=(scopes,locked=false)=>scopes.map((h,i)=>`<button type="button" class="scope" data-index="${i}" ${locked?'disabled':''}>
  <span class="key" style="background:${Hill.palette[h.color]}">${i+1}</span>${esc(h.name)}</button>`).join('');
const axis=`<div class="axis"><span>Figuring things out
  <svg width="37" height="19" viewBox="0 0 37 19"><path d="M2 14q19 1 31-11m-10 1 10-1-2 10"/></svg>
  </span><span><svg width="37" height="19" viewBox="0 0 37 19"><path d="M2 3q11 11 31 11m-7-8 7 8-9 3"/></svg>
  Making it happen</span></div>`;
const graphFrame=(id,scopes,locked=false)=>`<div class="graph" data-graph="${id}">
  <svg xmlns="http://www.w3.org/2000/svg" aria-label="Hill chart"></svg>
  </div>${axis}<div class="scopeKey" hidden>${scopeKey(scopes,locked)}</div>`;
function showGraph(el,scopes,locked=false){
  const box=Hill.draw(el,scopes,!locked);
  el.parentElement.querySelector('.scopeKey').hidden=!el.querySelector('text[fill="white"]')&&
    !scopes.some((h,i)=>scopes.slice(0,i).some(other=>Math.abs(box.X(h.pos)-box.X(other.pos))<24));
  return box;
}
function overview(el){
  const scopes=project.hills, last=project.history[0];
  const hasData=!!scopes.length;
  const coming=upcoming(project);
  el.innerHTML=`${agendaPreview(coming)}<div class="hillblock">
      <div class="between sectionhead">
        <div class="heading"><h2>Hill chart</h2>
          ${last?`<span>Updated ${when(last.date).replace(/Today|Yesterday/g,m=>m.toLowerCase())}</span>`:''}</div>
        <div class="actions">
          ${last?`<button class="link" id="history" aria-label="Chart history">${icon('history',17)} History</button>`:''}
          <button class="primary" id="editChart">${hasData?icon('pencil',16)+'Update chart':icon('plus',17)+'Add scope'}</button>
        </div>
      </div>
      <div id="chart">${graphFrame('now',scopes)}</div>
      <div id="editarea" hidden></div>
      ${hasData?'':'<p class="empty invite">Add a scope for each part of the project you want to track.</p>'}
    </div>
    <div class="boardblock"></div>
    <div class="further">
      <section><div class="between"><button class="toChecks">${toolIcon(2,24)}Check-ins</button>
        <button class="link" id="today">${checkTitle()}</button></div>
        ${project.checks.slice(0,3).map(c=>`<button class="recent check"><b>${when(c.date)}</b>
          <span>${esc(Checkins.summary(c))}</span></button>`).join('')||'<p class="empty">Write a check-in to start your project journal.</p>'}</section>
      <section><div class="between"><button class="toDocs">${toolIcon(3,24)}Docs</button>
        <button class="link" id="writeDoc">New document</button></div>
        ${library(project).slice(0,3).map(({item:d})=>`<button class="recent doc"><b>${esc(d.title)}</b>
          <time>${when(d.date)}</time></button>`).join('')||'<p class="empty">Keep briefs and decisions together here.</p>'}</section>
    </div>`;
  bindAgenda(el,coming);
  if(last)$('#history').onclick=chartHistory;
  $('#today').onclick=()=>checkForm();
  $('#writeDoc').onclick=()=>docForm();
  $('.toChecks').onclick=()=>go(2);
  $('.toDocs').onclick=()=>go(3);
  $$('.recent.check').forEach((b,i)=>b.onclick=()=>checkForm(project.checks[i]));
  $$('.recent.doc').forEach((b,i)=>b.onclick=library(project)[i].open);
  board($('.boardblock'));
  const chart=$('#chart .graph');
  let box,drag=null;
  const draw=()=>{box=showGraph(chart,editHills||scopes)};
  chartObserver=new ResizeObserver(draw);
  chartObserver.observe(chart);
  draw();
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
    $('#launcher').disabled=$('#status').disabled=$('#more').disabled=true;
    $('#editarea').hidden=false;
    $('#editarea').innerHTML=`<p>Move the dots to show where things stand. Select a name to edit a scope.</p>
      <div class="scopeEditor"></div>
      ${Writing.field('note','',chartNote,'What changed since the last update?')}
      <div class="row"><button id="saveChart" class="primary">Save update</button><button class="btn" id="cancelChart">Cancel</button></div>`;
    $('#cancelChart').onclick=back;
    $('#saveChart').onclick=async()=>{
      let snapshot;
      try{snapshot={date:iso(),...Writing.read($('#editarea')),hills:editHills}}
      catch(error){toast(error.message);return}
      if(await commit(()=>{
        project.hills=editHills;
        for(const c of project.cards)if(c.scope&&!editHills.some(h=>h.id===c.scope))delete c.scope;
        project.history.unshift(snapshot);
      })){
        editHills=null;chartNote=null;afterReturn='Hill chart updated';back();
      }
    };
    refreshEditor();
  }
  function refreshEditor(){
    $('.scopeEditor').innerHTML=scopeKey(editHills)+'<button id="addScope" class="link">'+icon('plus',16)+'Add scope</button>';
    $$('.scopeEditor button.scope').forEach(b=>b.onclick=()=>scopeForm(editHills[+b.dataset.index]));
    $('#addScope').onclick=()=>scopeForm(null);
    draw();
  }
  if(view?.kind==='chart-update')begin();
  $('#editChart').onclick=()=>{
    begin();
    motion($('#editarea'),[{opacity:0,translate:'0 -6px'},{opacity:1,translate:'0 0'}]);
    if(!hasData)scopeForm(null);
  };
  function openScope(index){
    if(editHills)scopeForm(editHills[index]);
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
      <button class="link" id="editScope" type="button">${icon('pencil',15)}Edit scope</button></div>
    <div>${cards.map(c=>`<button class="single scopedCard" type="button">${icon(laneIcon(c.lane))}<span>${esc(c.title)}</span><time>${esc(laneName(c.lane))}</time></button>`).join('')||'<p class="empty">No cards assigned yet.</p>'}</div>
    <div class="row"><button class="primary" id="newScoped" type="button">${icon('plus',16)}New card</button>
    ${cards.length?'<button class="link" id="scopeBoard" type="button">View on board</button>':''}</div>`);
  $('#editScope').onclick=()=>{openView('chart-update');scopeForm(scope)};
  $('#newScoped').onclick=()=>cardForm(null,null,scope.id);
  if(cards.length)$('#scopeBoard').onclick=()=>go(0,project,scope.id);
  $$('.scopedCard').forEach((b,i)=>b.onclick=()=>viewCard(cards[i]));
}
function drawScopeForm(scope){
  const pos=[12,25,38,53,66,79,92].find(n=>editHills.every(h=>Math.abs(h.pos-n)>=6))??12;
  const item=scope||{name:'',pos,color:editHills.length%Hill.palette.length,id:uid()};
  pageForm(scope?'Edit scope':'New scope',
    field('name','Area of work',item.name,required+' placeholder="For example, onboarding"')+
    `<fieldset><legend>Dot color</legend><div class="swatches">${Hill.palette.map((color,i)=>`<input type="radio" name="color" aria-label="${['Purple','Orange','Red','Green','Blue','Pink','Olive','Teal'][i]}" value="${i}" style="--swatch:${color}" ${item.color===i?'checked':''}>`).join('')}</div></fieldset>`+
    field('pos','Position on the hill',item.pos,'type="range" min="0" max="100"')+
    '<div class="between scale"><span>Figuring things out</span><span>Making it happen</span></div>',
    values=>{
      Object.assign(item,{name:values.name.trim(),color:+values.color,pos:+values.pos});
      if(!scope)editHills.push(item);
      sheet.dirty=false;back();
    },scope?'Apply':'Add to chart',scope?removeButton():'');
  if(scope)$('#delete').onclick=()=>{
    if(confirm('Remove this scope from the chart? Linked cards will stay on the board.')){
      editHills=editHills.filter(h=>h!==scope);sheet.dirty=false;back();
    }
  };
}
function drawChartHistory(){
  pageForm('Hill chart history',project.history.map((v,i)=>`<article class="snapshot"><h3>${date(v.date,true)}</h3>
    ${v.note?`<div class="richText">${Writing.html(v,'note')}</div>`:''}${graphFrame('then'+i,v.hills,true)}</article>`).join(''),null,'','','editor');
  const paint=()=>$$('.snapshot .graph').forEach((el,i)=>showGraph(el,project.history[i].hills,true));
  paint();
  const observer=new ResizeObserver(paint);
  observer.observe(sheet);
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
function docBadge(kind,f){
  if(kind==='Documents')return toolIcon(3,34);
  if(kind==='Emails')return `<svg width="35" height="35" viewBox="0 0 32 32" stroke="#262721" stroke-width="2.1" stroke-linejoin="round"><rect x="2" y="6" width="28" height="21" rx="3" fill="#ffda74"/><path d="M3 8l13 10L29 8" fill="#ffedb9"/></svg>`;
  const pdf=f.title.toLowerCase().endsWith('.pdf');
  return `<svg width="34" height="35" viewBox="0 0 32 32" stroke="#262721" stroke-width="2" stroke-linejoin="round"><path fill="${pdf?'#ff8b76':'#90caff'}" d="M5 2h15l7 7v21H5z"/><path d="M19 2v8h8" fill="#fff"/><text x="16" y="23" text-anchor="middle" stroke="none" fill="#25261f" font-size="8" font-weight="830">${pdf?'PDF':'FILE'}</text></svg>`;
}
function drawFile(f){
  const pdf=/\.pdf$/i.test(f.title);
  pageForm(f.title,`<div class="between fileActions"><div class="row">${docBadge('Files',f)}<small>${bytes(f.size)} · Added ${date(f.date,true)}</small></div>
    <a class="btn" href="${entryURL('download',f.id)}" download="${esc(f.title)}">${icon('download',16)}Download</a></div>
    ${pdf?`<div class="nativeActions"><a class="link" href="${entryURL('preview',f.id)}" target="_blank" rel="noopener">Open in new tab ${icon('open',15)}</a></div>
      <iframe class="nativePDF" title="${esc(f.title)}" src="${entryURL('preview',f.id)}"></iframe>`:''}<footer>${removeButton()}</footer>`,null,'','','filePage'+(pdf?' pdfPage':''));
  $('#delete').onclick=()=>remove('file',()=>project.files=project.files.filter(item=>item!==f));

}
function docs(el){
  const entries=library(project);
  el.innerHTML=`<div class="between sectionhead">
    <h2>Docs &amp; files</h2><div class="actions">
    <button class="btn" id="upload">${icon('upload')}Upload</button>
    <button class="primary" id="create">${icon('plus',17)}New document</button></div>
    </div><div class="libraryNav">${['All','Documents','Emails','Files'].map((tab,i)=>
      `<button data-tab="${tab}" aria-pressed="${docsTab===tab}">${tab}<span>${i?entries.filter(v=>v.kind===tab).length:entries.length}</span></button>`).join('')}</div>
    <div class="documents"></div>
    <button class="docDrop" id="chooseFiles">${icon('upload',21)}Drop files or Outlook messages here · 25 MB per file</button>`;
  function show(tab){
    const visible=entries.filter(v=>tab==='All'||tab===v.kind);
    $('.documents').innerHTML=visible.map(({item:d,kind})=>`<button class="panel doc">
      <span class="between">${docBadge(kind,d)}<small>${kind==='Emails'?'Email':kind==='Files'?(/\.pdf$/i.test(d.title)?'PDF':'File'):'Document'}</small></span>
      <h3>${esc(d.title)}</h3>
      <p>${esc(kind==='Files'?bytes(d.size):kind==='Emails'?d.sender:d.rich?.body?d.body:d.body.replace(/[#*]/g,''))}</p>
      <small>${kind==='Documents'?'Edited':kind==='Files'?'Uploaded':'Imported'} ${when(d.date).replace(/Today|Yesterday/g,m=>m.toLowerCase())}</small>
      </button>`).join('')||'<p class="empty">No '+(tab==='All'?'items':tab.toLowerCase())+' here yet.</p>';
    $$('.documents .doc').forEach((b,i)=>b.onclick=visible[i].open);
  }
  $$('[data-tab]').forEach(b=>b.onclick=()=>{

    selectDocsTab(b.dataset.tab);
  });
  show(docsTab);
  $('#create').onclick=()=>docForm();
  $('#upload').onclick=$('#chooseFiles').onclick=()=>$('#uploads').click();
}
function drawDocument(doc,edit=false){
  const links=doc?project.cards.filter(c=>c.doc===doc.id):[];
  if(doc&&!edit){
    pageForm(doc.title,`<div class="between"><small>Edited ${date(doc.date,true)}</small>
      <button class="btn" type="button" id="editDoc">${icon('pencil',16)}Edit</button></div>
      <div class="richText readDoc">${Writing.html(doc,'body',true)}</div>
      ${links.map(c=>`<button class="single docLink" type="button">${icon('Board')}#${c.id} · ${esc(c.title)}</button>`).join('')}`,
      null,'','','reader');
    $('#editDoc').onclick=()=>docForm(doc,true);
    $$('.docLink').forEach((el,i)=>el.onclick=()=>viewCard(links[i]));
    return;
  }
  pageForm(doc?'Edit document':'New document',field('title','',doc?.title,required+' placeholder="Untitled document" aria-label="Document title"')+
    Writing.field('body','',doc,'Start writing…',true),
    v=>save(()=>{
      if(doc)project.docs=project.docs.filter(d=>d!==doc);
      project.docs.unshift({...v,title:v.title.trim(),id:doc?.id||uid(),date:iso()});
    },'Document saved'),'Save document',doc?removeButton():'','editor');
  if(doc)$('#delete').onclick=()=>remove('document',()=>{
    project.docs=project.docs.filter(d=>d!==doc);
    links.forEach(c=>c.doc='');
  });
}
function mailBody(m){
  return `<p class="prose">${esc(m.body||'No readable text preview. Open the original message to see its contents.')}</p>${m.ext?`<a href="${entryURL('original',m.id)}" download="message.${m.ext}">Download original .${m.ext}</a>`:''}`;
}
function drawEmail(m){
  const linked=project.cards.filter(c=>c.mail===m.id);
  const other=db.projects.filter(p=>!m.projects.includes(p.id));
  pageForm(m.title,`<b>${esc(m.sender)}</b>${mailBody(m)}
    ${linked.map(c=>`<button class="link mailcard" type="button">${icon('Board')}#${c.id} ${esc(c.title)}</button>`).join('')}
    ${other.length?`<details class="properties"><summary>Move email to another project</summary><div class="row filing">${select('destination','',other.map(p=>[p.id,p.name]),other[0].id)}<button type="button" class="btn" id="fileProject">Move</button></div></details>`:''}
    <footer>${removeButton()}<button class="primary" id="convert" type="button">Create card</button></footer>`);
  $('#convert').onclick=()=>cardForm(null,m);
  if(other.length)$('#fileProject').onclick=()=>{
    const dest=other.find(p=>p.id===$('[name=destination]').value);
    if(linked.length&&!confirm('Move this email and unlink it from cards in this project? Their descriptions will remain.'))return;
    save(()=>{
      linked.forEach(c=>delete c.mail);
      m.projects=m.projects.filter(id=>id!==project.id);
      linkMail(m,dest);
    },'Moved to '+dest.name);
  };
  $('#delete').onclick=()=>remove('email from this project',()=>{
    m.projects=m.projects.filter(id=>id!==project.id);
    if(!m.projects.length)db.mail=db.mail.filter(item=>item!==m);
    linked.forEach(c=>delete c.mail);
  });
  $$('.mailcard').forEach((b,i)=>b.onclick=()=>viewCard(linked[i]));
}
async function ingest(files,destination){
  if(!destination)return toast('Drop onto a project or open one first.');
  if(!files.length)return toast('No file received. Save the message in Outlook, then drop the saved .msg file.');
  if(busy||sheet.open||editHills||$('#inlineCard input')?.value)return toast('Finish editing before importing files.');
  let count=0,error='';
  try{
    main.inert=true;
    for(const file of files){
      const ext=/\.(msg|eml)$/i.exec(file.name)?.[1].toLowerCase();
      if(!file.size||file.size>25*1024*1024){
        error='Choose a nonempty file up to 25 MiB.';
        break;
      }
      const path=ext?'/import/'+ext+'/'+destination.id:'/upload/'+destination.id+'/'+encodeURIComponent(file.name);
      if(!await commit(()=>{},{path,file,onError:reason=>{error=reason}}))break;
      count++;
    }
  }finally{main.inert=false}
  if(count)go(3,db.projects.find(p=>p.id===destination.id));
  if(error){
    const summary=count?count+' of '+files.length+' added. ':'';
    toast(summary+'Stopped at '+files[count].name+'. '+error,9000);
  }else if(count)toast(count+(count===1?' item':' items')+' added to '+destination.name);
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
  const ok=destination&&!editHills&&!sheet.open;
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
    if(!busy&&!sheet.open&&!editHills&&!dragged&&!$('#inlineCard')&&lastDay!==iso()){
      lastDay=iso();render();
    }
    expireIdle();
  }
  setInterval(refreshDate,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDate()});
}
start().catch(e=>{main.textContent='Unable to open Daymark. '+e.message});
