'use strict';

// The status picker changes one value. The jump menu goes straight to the
// chosen destination or action without an intermediate menu.
const pop=document.getElementById('popup'),jump=document.getElementById('jump');
let jumpOrigin=null;
let menuAnchor=null;
function closeMenu(restore=false){
  pop.hidden=true;
  pop.replaceChildren();
  pop.onkeydown=null;
  menuAnchor?.setAttribute('aria-expanded','false');
  if(restore)menuAnchor?.focus({preventScroll:true});
  menuAnchor=null;
}
function showStatusMenu(anchor,current){
  if(menuAnchor===anchor&&!pop.hidden)return closeMenu(true);
  closeJump();
  closeMenu();
  menuAnchor=anchor;
  anchor.setAttribute('aria-expanded','true');
  pop.innerHTML=`<div class="groupLabel">Project status</div>`+states.map((status,i)=>`
    <button type="button" tabindex="-1" role="menuitemradio" aria-checked="${current===i}">
      ${statusIcon(i)}<span>${status}${status==='Complete'&&current!==i?'<small>Move to Completed projects</small>':''}</span>
      ${current===i?icon('check',16):''}
    </button>`).join('');
  const buttons=$$('button',pop);
  buttons.forEach((b,i)=>b.onclick=()=>{closeMenu();setProjectStatus(states[i])});
  pop.onkeydown=e=>{
    const i=buttons.indexOf(document.activeElement);
    const target={ArrowDown:(i+1)%buttons.length,ArrowUp:(i+buttons.length-1)%buttons.length,
                  Home:0,End:buttons.length-1}[e.key];
    if(target!==undefined){e.preventDefault();buttons[target].focus()}
    else if(e.key==='Tab')closeMenu(true);
  };
  pop.hidden=false;
  positionMenu();
  buttons[Math.max(0,current)].focus({preventScroll:true});
}
function positionMenu(){
  if(!menuAnchor)return;
  const rect=menuAnchor.getBoundingClientRect();
  pop.style.left=Math.max(12,Math.min(innerWidth-pop.offsetWidth-12,rect.left))+'px';
  const top=rect.bottom+6;
  pop.style.top=scrollY+Math.max(8,Math.min(top,innerHeight-pop.offsetHeight-8))+'px';
}
window.addEventListener('resize',positionMenu);
document.addEventListener('pointerdown',e=>{
  if(!pop.contains(e.target)&&!menuAnchor?.contains(e.target))closeMenu();
});
function closeJump(restore=false){
  if(jump.hidden)return;
  jump.hidden=true;
  $$('#launcher,#search').forEach(b=>b.setAttribute('aria-expanded','false'));
  if(restore&&jumpOrigin?.isConnected)jumpOrigin.focus({preventScroll:true});
  jumpOrigin=null;
  jump.replaceChildren();
}
function drawKeys(){
  const keys=[
    ['J','Search or jump'],['Shift H','All projects'],['Shift I','My check-ins'],
    ['N','Use the + button on this page'],['C','Open the full card editor in a project'],
    ['G','Toggle a Golden Ticket'],['P','Pin or unpin the current card'],
    ['D','Finish the current card'],['E','Edit the current card'],
    ['Ctrl / ⌘ Alt 1','Toggle a document heading'],['Ctrl / ⌘ Shift X','Strike through document text'],
    ['Esc','Go back or close the menu'],['Ctrl / ⌘ Enter','Save the current form'],['?','Show keyboard shortcuts']
  ];
  pageForm('Keyboard shortcuts',keys.map(([key,description])=>`<div class="between"><span>${description}</span><kbd>${key}</kbd></div>`).join(''));
}
// Create the searchable text lazily, once per opening. Local search can
// include the open project even when it's been marked complete.
function searchRecords(projects,includeGlobal){
  const records=[];
  function record(group,kind,item,p,run,detail,extra=''){
    const title=item.title||date(item.date,true);
    const day=item.date||item.active;
    const updated=item.modified||Date.parse(day+'T00:00:00')||0;
    const hint=p?.name||pages[4];
    const text=[title,hint,detail,extra].join(' ').toLowerCase();
    records.push({group,kind,title,hint,detail,run,updated,text,item,day});
  }
  function checks(owner){
    for(const entry of owner.checks){
      record('Check-ins','Check-ins',entry,owner,()=>Checkins.open(owner,entry),Checkins.summary(entry));
    }
  }
  const pinned=new Set(db.pins);
  for(const p of projects){
    for(const c of p.cards){
      const extra=['#'+c.id,c.label,c.golden?'golden ticket':'',...c.steps.map(step=>step.text)].join(' ');
      record('Cards',pinned.has(c.id)?'pin':'Board',c,p,()=>viewCard(c,p),laneName(c.lane,p),[extra,c.body].join(' '));
    }
    for(const {item,kind,open} of library(p)){
      record(kind,kind==='Emails'?'mail':'Docs',item,p,open,item.sender||'',item.body);
    }
    for(const clip of p.clips||[]){
      const firstLine=clip.text.split(/\r?\n/)[0];
      record('Clips','clip',{...clip,title:clip.label||firstLine.slice(0,80)},p,()=>Clips.open(clip,p),clip.label?clip.text:'',clip.text);
    }
    checks(p);
  }
  if(includeGlobal)checks(db);
  return records;
}

function resultDetail(result,terms,local){
  const {item,group,hint,detail}=result;
  if(!item)return '';
  const matches=text=>text&&terms.length&&terms.some(term=>text.toLowerCase().includes(term));
  const parts=[];
  if(group==='Cards'){
    const step=terms.length&&item.steps.find(s=>terms.every(t=>s.text.toLowerCase().includes(t)))||
      item.steps.find(s=>matches(s.text));
    parts.push('#'+item.id);
    if(step)parts.push('Step “'+snippet(step.text,terms)+'”');
    else if(matches(item.label))parts.push(item.label);
    else if(matches(item.body))parts.push(snippet(item.body,terms));
    else if(local||matches(detail))parts.push(detail);
  }else if(group==='Emails'){
    if(detail)parts.push(detail.replace(/\s*<[^>]+>$/, '')||detail);
    if(matches(item.body))parts.push(snippet(item.body,terms));
  }else if(group==='Clips'){
    if(detail)parts.push(matches(detail)?snippet(detail,terms):detail.replace(/\s+/g,' ').slice(0,80));
    else if(matches(item.text))parts.push(snippet(item.text,terms));
  }else if(matches(item.body||detail))parts.push(snippet(item.body||detail,terms));
  if(!local)parts.push(hint);
  return parts.join(' · ');
}

function snippet(text,terms){
  const lower=text.toLowerCase();
  const match=terms.find(t=>lower.includes(t));
  const start=Math.max(0,lower.indexOf(match)-20);
  return (start?'…':'')+text.slice(start,start+100).trim();
}

function toggleJump(event){
  QuickEdit.close();
  const trigger=event?.currentTarget||$('#launcher');
  if(!jump.hidden){
    if(trigger.getAttribute('aria-expanded')==='true')return closeJump(true);
    jumpOrigin=trigger;
    $(trigger.id==='search'?'#here':'#everywhere',jump).click();
    return;
  }
  if(editHills)return toast('Save or cancel your hill update first.');
  closeMenu();
  jumpOrigin=event?.currentTarget||(document.activeElement===document.body?$('#launcher'):document.activeElement);
  jump.hidden=false;
  let local=trigger.id==='search';
  jump.innerHTML=`<div class="jumpSearch">${icon('search',21)}
    <input role="combobox" aria-expanded="true" aria-autocomplete="list" autocomplete="off" aria-label="Find a project, card or action" placeholder="Search or jump to…" aria-controls="choices">
    <button id="escape" aria-label="Close quick menu"><kbd>Esc</kbd></button></div>
    ${page<4?`<div class="searchScope" role="group" aria-label="Search scope" hidden>
      <button id="everywhere">Everywhere</button>
      <button id="here">${icon('projects',15)}<span>${esc(project.name)}</span></button>
    </div>`:''}
    <div id="choices" role="listbox" aria-label="Destinations and actions"></div>
    <div class="jumpHint">
      ${page!==6?`<button id="jumpNew">${icon('plus',17)}New project</button>`:''}
      <button id="jumpKeys">${icon('keyboard',18)}<span>Shortcuts</span></button>
    </div>`;
  const input=$('.jumpSearch input');
  const list=$('#choices');
  const updateScroll=()=>list.classList.toggle('hasMore',list.scrollTop+list.clientHeight<list.scrollHeight-2);
  list.onscroll=updateScroll;
  let results=[],selected=0,localRecords,globalRecords;
  function setScope(here){
    local=here;
    paint();
    input.focus({preventScroll:true});
  }
  if(page<4){
    $('#here').onclick=()=>setScope(true);
    $('#everywhere').onclick=()=>setScope(false);
  }
  function paint(){
    const items=[];
    const q=input.value.trim().toLowerCase();
    $('#launcher').setAttribute('aria-expanded',String(!local));
    $('#search')?.setAttribute('aria-expanded',String(local));
    if(page<4){
      $('.searchScope',jump).hidden=!local&&!q;
      $('#here').setAttribute('aria-pressed',String(local));
      $('#everywhere').setAttribute('aria-pressed',String(!local));
      input.placeholder=local?'Search this project…':'Search or jump to…';
    }
    const add=(group,title,kind,run,hint='',extra='')=>{
      if(!local)items.push({group,title,kind,run,hint,text:[title,hint,extra].join(' ').toLowerCase()});
    };
    if(page<4&&!local){
      add('Quick actions','New card','plus',()=>cardForm(),'C','add card');
      add('Quick actions','New document','Docs',()=>docForm(),'','write document');
      add('Quick actions','Add clip','clip',()=>{
        if((page===1&&!view)||visit(1,project,null))$('#addClip')?.click();
      },'','new clip snippet');
      add('Quick actions','Add scope','Hill chart',()=>{
        if((page===1&&!view)||visit(1,project,null))$('#addScope')?.click();
      },'','new scope');
      const check=Checkins.projectAction();
      add('Quick actions',check.title,'Check-ins',check.run,check.hint);
    }
    const projects=local?[project]:Home.ordered(page===7);
    for(const p of projects){
      if(!q&&page<4&&p===project)continue;
      add('Projects',p.name,p.starred?'star':'projects',()=>go(1,p),p.status||'',p.description||'');
    }
    if(q)add('Workspace','All projects','home',()=>go(6),'Shift H');
    if(page!==5)add('Workspace','My day','sun',()=>go(5));
    if(page!==4||view)add('Workspace',pages[4],'journal',()=>go(4),'Shift I','global personal check-ins');
    if(page!==7&&db.projects.some(isComplete))add('Workspace','Completed projects','done',()=>go(7));
    if(q){
      add('Actions','New project','plus',()=>projectForm(true));
      if(page<4){
        add('Actions','Edit project','pencil',()=>projectForm(false),project.name);
        add('Actions','Auto-archive','archive',()=>boardAction('#settings'),project.name,'board settings inactivity');
        add('Actions','Add column','columnPlus',()=>boardAction('#addColumn'),project.name,'new column');
      }
      add('Actions','Keyboard shortcuts','help',showKeys,'?');
    }
    if(!q&&pins.classList.contains('shut')){
      for(const {p,c} of visiblePins())add('Pinned',c.title,'pin',()=>viewCard(c,p),p.name);
    }
    if(local)localRecords??=searchRecords([project],false);
    else if(q)globalRecords??=searchRecords(projects,true);
    const terms=q?q.split(/\s+/):[];
    function rank(item){
      const title=item.title.toLowerCase();
      if(item.group==='Cards'&&q==='#'+item.item.id)return -1;
      if(title===q)return 0;
      if(title.startsWith(q))return 1;
      if(title.includes(q))return 2;
      if(terms.every(word=>title.includes(word)))return 3;
      return 4;
    }
    const candidates=local?localRecords:q?items.concat(globalRecords):items;
    results=candidates.filter(v=>terms.every(word=>v.text.includes(word)));
    if(q){
      results.sort((a,b)=>rank(a)-rank(b)||(b.updated||0)-(a.updated||0));
      const groups=new Map();
      for(const result of results.slice(0,60)){
        if(!groups.has(result.group))groups.set(result.group,[]);
        groups.get(result.group).push(result);
      }
      results=[...groups.values()].flat();
    }else if(local){
      results.sort((a,b)=>b.updated-a.updated);
      results=results.slice(0,10);
    }
    selected=0;
    $('.jumpHint',jump).hidden=!!q||local;
    let html='';
    for(const [i,v] of results.entries()){
      if(!i||((q||!local)&&results[i-1].group!==v.group)){
        const label=local&&!q?'Recently updated':!q&&v.group==='Quick actions'?'In '+project.name:
          !q&&page<4&&v.group==='Projects'?'Switch project':v.group;
        html+=`<div class="groupLabel" role="presentation">${esc(label)}</div>`;
      }
      const detail=resultDetail(v,terms,local);
      const hint=v.item?(v.day?when(v.day):''):
        v.group==='Projects'&&states.includes(v.hint)?compactStatus(v.hint):
        ['C','Shift H','Shift I','?'].includes(v.hint)?`<kbd>${v.hint}</kbd>`:esc(v.hint);
      html+=`<button role="option" tabindex="-1" class="${v.kind==='star'?'favorite':''}" aria-selected="${i===selected}" id="choice${i}">
        ${v.kind==='journal'?Checkins.notebook(19):icon(v.kind)}<span class="resultText">${esc(v.title)}${detail?`<span class="resultDetail">${esc(detail)}</span>`:''}</span>
        ${hint?`<small>${hint}</small>`:''}</button>`;
    }
    const empty=local&&!q?'No recent items in this project.':'No matches found.';
    list.innerHTML=html||'<p class="empty">'+empty+'</p>';
    $$('#choices button').forEach((b,i)=>{
      b.onclick=()=>choose(i);
      b.onpointermove=e=>{if(e.pointerType==='mouse')highlight(i,false)};
      b.onmousedown=e=>e.preventDefault();
    });
    if(results.length)input.setAttribute('aria-activedescendant','choice'+selected);
    else input.removeAttribute('aria-activedescendant');
    list.scrollTop=0;
    updateScroll();
  }
  function highlight(i,scroll=true){
    if(i===selected)return;
    $('#choice'+selected).setAttribute('aria-selected','false');
    selected=i;
    const button=$('#choice'+selected);
    button.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',button.id);
    if(scroll)button.scrollIntoView({block:'nearest'});
  }
  function choose(i){
    const value=results[i];
    if(!value)return;
    closeJump();
    value.run();
  }
  input.oninput=paint;
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Enter'){e.preventDefault();choose(selected);return}
    if(['ArrowDown','ArrowUp'].includes(e.key)&&results.length){
      e.preventDefault();
      highlight((selected+(e.key==='ArrowDown'?1:-1)+results.length)%results.length);
    }
  };
  $('#escape').onclick=()=>closeJump(true);
  for(const [id,run] of [['jumpNew',()=>projectForm(true)],['jumpKeys',showKeys]]){
    const button=$('#'+id,jump);
    if(button)button.onclick=()=>{closeJump();run()};
  }
  paint();
  input.focus({preventScroll:true});
}
document.addEventListener('pointerdown',e=>{
  if(!jump.hidden&&!jump.contains(e.target)&&!e.target.closest('#launcher,#search'))closeJump();
});
document.addEventListener('focusin',e=>{
  if(!jump.hidden&&!jump.contains(e.target)&&!e.target.closest('#launcher,#search'))closeJump();
});
