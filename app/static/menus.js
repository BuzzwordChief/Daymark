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
    ['J','Search or jump'],['Shift H','All projects'],
    ['N','Use the + button on this page'],['C','Open the full card editor in a project'],
    ['G','Toggle a Golden Ticket'],['P','Pin or unpin the current card'],
    ['D','Finish the current card'],['E','Edit the current card'],
    ['Esc','Go back or close the menu'],['Ctrl / ⌘ Enter','Save the current form'],['?','Show keyboard shortcuts']
  ];
  pageForm('Keyboard shortcuts',keys.map(([key,description])=>`<div class="between"><span>${description}</span><kbd>${key}</kbd></div>`).join(''));
}
function toggleJump(event){
  QuickEdit.close();
  if(!jump.hidden){closeJump(true);return}
  if(editHills)return toast('Save or cancel your hill update first.');
  closeMenu();
  jumpOrigin=event?.currentTarget||(document.activeElement===document.body?$('#launcher'):document.activeElement);
  jump.hidden=false;
  $$('#launcher,#search').forEach(b=>b.setAttribute('aria-expanded','true'));
  jump.innerHTML=`<div class="jumpSearch">${icon('search',21)}
    <input role="combobox" aria-expanded="true" aria-autocomplete="list" autocomplete="off" aria-label="Find a project, card or action" placeholder="Search or jump to…" aria-controls="choices">
    <button id="escape" aria-label="Close quick menu"><kbd>Esc</kbd></button></div>
    <div id="choices" role="listbox" aria-label="Destinations and actions"></div>
    <div class="jumpHint">
      ${page<4?`<button id="jumpEdit">${icon('pencil',16)}Edit project</button>
       <button id="jumpSettings">${icon('settings',16)}Board settings</button>`:
       `<button id="jumpNew">${icon('plus',17)}New project</button>`}
      <button id="jumpKeys">${icon('keyboard',18)}<span>Shortcuts</span></button>
    </div>`;
  const input=$('.jumpSearch input');
  const list=$('#choices');
  const updateScroll=()=>list.classList.toggle('hasMore',list.scrollTop+list.clientHeight<list.scrollHeight-2);
  list.onscroll=updateScroll;
  let results=[],selected=0;
  function paint(){
    const items=[];
    const q=input.value.trim().toLowerCase();
    const add=(group,title,kind,run,hint='',extra='',tool=null)=>items.push({group,title,kind,run,hint,extra,tool});
    if(page<4){
      for(const i of [1,0,2,3])add(project.name,pages[i],pages[i],()=>go(i),'',project.name,i);
      add('Quick actions','New card','plus',()=>cardForm(),'C','add card');
      add('Quick actions','New document','Docs',()=>docForm(),'','write document');
      add('Quick actions','Add scope','Hill chart',()=>{
        if((page===1&&!view)||visit(1,project,null))$('#addScope')?.click();
      },'','new scope');
      const check=Checkins.projectAction();
      add('Quick actions',check.title,'Check-ins',check.run,check.hint);
    }
    add('Workspace','All projects','home',()=>go(6),'Shift H');
    add('Workspace','My day','sun',()=>go(5));
    add('Workspace','Global check-ins','Check-ins',()=>go(4));
    if(db.projects.some(isComplete))add('Workspace','Completed projects','done',()=>go(7));
    if(page<4||q)add('Workspace','New project','plus',()=>projectForm(true));
    if(q){
      if(page<4){
        add('Actions','Edit project','pencil',()=>projectForm(false),project.name);
        add('Actions','Board settings','settings',boardSettings,project.name);
      }
      add('Actions','Keyboard shortcuts','help',showKeys,'?');
    }
    const pinned=new Set();
    for(const {p,c} of visiblePins()){
      pinned.add(c.id);
      add('Pinned',c.title,'pin',()=>viewCard(c,p),p.name,['#'+c.id,c.body,c.label,c.golden?'golden ticket':''].join(' '));
    }
    const projects=Home.ordered(page===7);
    for(const p of projects){
      if(!q&&page<4&&p===project)continue;
      add('Projects',p.name,p.starred?'star':'projects',()=>go(1,p),p.status||'',p.description||'');
    }
    if(q){
      for(const p of projects){
        for(const c of p.cards)if(!pinned.has(c.id))add('Cards',c.title,'Board',()=>viewCard(c,p),p.name,[c.body,'#'+c.id,c.label,c.golden?'golden ticket':''].join(' '));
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
    const tools=!q&&page<4;
    selected=tools?Math.max(0,results.findIndex(v=>v.tool===page)):0;
    const option=(v,i)=>{
      const active=v.tool===page&&!view;
      const symbol=v.tool===null?icon(v.kind):toolIcon(v.tool,21);
      const hint=v.group==='Projects'&&states.includes(v.hint)?compactStatus(v.hint):
        ['C','Shift H','?'].includes(v.hint)?`<kbd>${v.hint}</kbd>`:esc(v.hint);
      return `<button role="option" tabindex="-1" class="${v.kind==='star'?'favorite':''}" aria-selected="${i===selected}" id="choice${i}" ${active?'aria-current="page"':''}>
        ${symbol}<span>${esc(v.title)}</span>${hint?`<small>${hint}</small>`:''}</button>`;
    };
    const heading=group=>`<div class="groupLabel" role="presentation">${esc(group)}</div>`;
    let html=tools?heading(project.name)+'<div class="jumpTools" role="presentation">'+results.slice(0,4).map(option).join('')+'</div>':'';
    const start=tools?4:0;
    for(let i=start;i<results.length;i++){
      const v=results[i];
      if(i===start||results[i-1].group!==v.group)html+=heading(v.group);
      html+=option(v,i);
    }
    list.innerHTML=html||'<p class="empty">No matches found.</p>';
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
    const tools=!!$('.jumpTools',jump);
    if(tools&&selected<4&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();
      highlight((selected+(e.key==='ArrowRight'?1:3))%4);
    }
    if(['ArrowDown','ArrowUp'].includes(e.key)&&results.length){
      e.preventDefault();
      let next=(selected+(e.key==='ArrowDown'?1:-1)+results.length)%results.length;
      if(tools&&selected<4)next=e.key==='ArrowDown'?4:results.length-1;
      highlight(next);
    }
  };
  $('#escape').onclick=()=>closeJump(true);
  for(const [id,run] of [['jumpEdit',()=>projectForm(false)],['jumpSettings',boardSettings],
    ['jumpNew',()=>projectForm(true)],['jumpKeys',showKeys]]){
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
