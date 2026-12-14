'use strict';

const Home=(()=>{
  const ordered=(completed=false)=>db.projects.filter(p=>isComplete(p)===completed)
    .sort((a,b)=>Number(!!b.starred)-Number(!!a.starred));
  const starLabel=p=>(p.starred?'Unstar ':'Star ')+p.name;
  // The picker is inside the project. Give feedback once, on the next visit home.
  const changedStatuses=new Set();
  function statusChanged(id){changedStatuses.add(id)}
  function greeting(){
    const hour=new Date().getHours();
    return 'Good '+(hour<12?'morning':hour<18?'afternoon':'evening');
  }
  function tile(p){
    const open=p.cards.filter(isOpen).length,done=p.cards.filter(c=>c.lane===DONE).length;
    const docs=library(p).length;
    const status=states.includes(p.status)?p.status:'';
    return `<article class="projectTile" data-project="${esc(p.id)}"${status?` data-status="${esc(status)}"`:''}>
      <button class="projectLink" ${status?`aria-description="${esc(status)}" data-hint="${esc(status)}"`:''}>
        <strong>${esc(p.name)}</strong>
        ${p.description?`<span class="description">${esc(p.description)}</span>`:''}
      </button>
      <button class="star" type="button" aria-label="${esc(starLabel(p))}" data-hint="${p.starred?'Unstar':'Star'} project" aria-pressed="${!!p.starred}">${icon('star',23)}</button>
      <div class="projectLinks">
        <button class="tileBoard" data-hint="Board · ${open} open, ${done} done" aria-label="${esc(p.name)} board, ${open} open, ${done} done">${toolIcon(0,17)}${open||''}</button>
        <button class="tileDocs" data-hint="Docs &amp; files" aria-label="${esc(p.name)} docs and files, ${docs}">${toolIcon(3,17)}${docs||''}</button>
      </div>
    </article>`;
  }
  function drawGrid(completed=false){
    const items=ordered(completed);
    $('.projects').innerHTML=items.map(tile).join('')||
      `<p class="empty">${completed?'No completed projects.':db.projects.length?'No active projects.':'Create a project to get started.'}</p>`;
    $$('.projectTile').forEach((el,i)=>{
      const p=items[i];
      if(changedStatuses.delete(p.id)&&!reduced())el.classList.add('statusChanged');
      $('.projectLink',el).onclick=()=>go(1,p);
      $('.tileBoard',el).onclick=()=>go(0,p);
      $('.tileDocs',el).onclick=()=>go(3,p);
      $('.star',el).onclick=async()=>{
        if(!await commit(()=>p.starred=!p.starred,{keepBindings:true}))return;
        drawGrid(completed);
        const button=$('[data-project="'+p.id+'"] .star');
        button.focus({preventScroll:true});
        if(p.starred)button.scrollIntoView({block:'nearest'});
        motion($('svg',button),[{scale:.55,rotate:'-24deg'},{scale:1.28,rotate:'9deg',offset:.65},{scale:1,rotate:'0deg'}],290);
      };
    });
  }

  // Show the latest change per item. Derive links from live records, so
  // renames, moves and removals never leave stale copies of private work.
  function activity(){
    const events=[];
    function add(item,kind,action,title,owner,open,day=item.date){
      const at=item.modified||Date.parse(day+'T00:00:00');
      if(Number.isFinite(at))events.push({at,day:item.modified?null:day,kind,action,title,owner,open});
    }
    const active=activeProjects();
    for(const p of active){
      for(const c of p.cards){
        if(c.automatic&&c.lane===NOT_NOW)continue;
        const done=c.lane===DONE;
        add(c,done?'check':'Board',done?'Completed':'Updated',c.title,p.name,()=>viewCard(c,p),c.completed||c.archived||c.active);
      }
      for(const {item,kind,open} of library(p)){
        const email=kind==='Emails';
        add(item,email?'mail':'Docs',email?'Imported':kind==='Files'?'Uploaded':'Edited',item.title,p.name,open);
      }
      for(const clip of p.clips||[]){
        add(clip,'clip','Clipped',clip.label||clip.text.split(/\r?\n/)[0].slice(0,60),p.name,()=>Clips.open(clip,p));
      }
      if(p.history.length)add(p.history[0],'Hill chart','Updated','Hill chart',p.name,()=>openView('history',null,{},p));
      if(p.created)add({modified:p.created},'projects','Created',p.name,'',()=>go(1,p));
    }
    for(const owner of [db,...active]){
      for(const c of owner.checks)add(c,'Check-ins','Answered',c.title||'Check-in',owner.name||pages[4],()=>Checkins.open(owner,c));
    }
    return events.sort((a,b)=>b.at-a.at);
  }
  function ago(at){
    const minutes=Math.floor((Date.now()-at)/60000);
    if(minutes<1)return 'Just now';
    if(minutes<60)return minutes+'m ago';
    if(minutes<1440)return Math.floor(minutes/60)+'h ago';
    return new Date(at).toLocaleDateString('en-US',{month:'short',day:'numeric'});
  }
  function refreshClock(){
    const title=$('#greeting');
    if(title)title.textContent=greeting();
    for(const el of $$('time[data-at]'))el.textContent=ago(+el.dataset.at);
  }
  function timeline(events,offset=0){
    return events.map(({at,day,kind,action,title,owner},i)=>`
      <button class="event" data-index="${i+offset}" data-kind="${kind}">
        <span class="dot">${icon(kind,14)}</span>
        <span>${day?`<time>${when(day)}</time>`:`<time data-at="${at}" title="${esc(new Date(at).toLocaleString())}">${ago(at)}</time>`}
          ${action} <b>${esc(title)}</b>${owner?' · '+esc(owner):''}</span>
      </button>`).join('');
  }
  function setGrid(expanded){
    const button=$('#expandGrid');
    main.classList.toggle('expanded',expanded);
    button.dataset.hint=expanded?'Show sidebars':'Expand projects';
    button.setAttribute('aria-label',button.dataset.hint);
    button.setAttribute('aria-pressed',String(expanded));
    button.innerHTML=icon(expanded?'shrink':'expand',20);
  }
  function snapshot(){
    if(!$('.projectArea'))return;
    return {expanded:main.classList.contains('expanded'),
      agenda:!!$('.agendaList.showAll'),activity:!!$('.timeline.showAll')};
  }
  function restore(state){
    if(!state||!$('.projectArea'))return;
    if(state.expanded)setGrid(true);
    if(state.agenda)$('#expandAgenda')?.click();
    if(state.activity)$('#expandActivity')?.click();
  }
  function expandList(button,list){
    const expanded=list.classList.toggle('showAll');
    button.setAttribute('aria-expanded',String(expanded));
    button.textContent=expanded?'Show less':'View all';
  }
  function renderCompleted(el){
    el.innerHTML=`<section class="completedProjects">
      ${db.projects.some(isComplete)?'<p>To reopen a project, choose a different status in its header.</p>':''}
      <div class="projects"></div>
    </section>`;
    drawGrid(true);
  }
  function render(el){
    const rows=upcoming(),events=activity();
    const count=db.projects.filter(isComplete).length;
    el.innerHTML=`
      <section class="welcome" aria-label="Workspace">
        <h2 id="greeting">${greeting()}</h2>
        <time>${new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</time>
        <div class="homeActions">
          <button id="newproject" data-key="N" aria-label="New project">${icon('plus',21)}<span>New project</span></button>
          <button id="day" aria-label="My day">${icon('date',20)}<span>My day</span></button>
          ${Checkins.shortcut(true)}
        </div>
        ${control('keys','Keyboard shortcuts','keyboard','icon','?')}
      </section>
      <section class="projectArea" aria-label="Projects">
        <div class="homeHead">
          <h1>All projects</h1>
          ${control('expandGrid','Expand projects','expand','icon')}
        </div>
        <div class="projects"></div>
        ${count?`<button class="link" id="completedProjects">Completed projects (${count}) ${icon('lean',15)}</button>`:''}
      </section>
      <aside class="week">
        <div class="sectionLabel"><h2>Coming up</h2>
          ${rows.length>2?'<button id="expandAgenda" aria-expanded="false">View all</button>':''}
        </div>
        <div class="agendaList">${agendaHTML(rows,true)||'<p class="empty">Nothing due in the next seven days.</p>'}</div>
      </aside>
      <aside class="activity">
        <div class="sectionLabel"><h2>Recent activity</h2>${events.length>4?'<button id="expandActivity" aria-expanded="false">View all</button>':''}</div>
        <div class="timeline">${timeline(events.slice(0,4))||'<p class="empty">Your latest changes will appear here.</p>'}</div>
      </aside>`;
    for(const button of $$('.homeActions button'))button.dataset.hint??=button.getAttribute('aria-label');
    $('#newproject').onclick=()=>projectForm(true);
    if(count)$('#completedProjects').onclick=()=>go(7);
    $('#day').onclick=()=>go(5);
    $('#keys').onclick=showKeys;
    $('#expandGrid').onclick=()=>{
      setGrid(!main.classList.contains('expanded'));
      animateList($('.projects'));
    };
    if($('#expandAgenda'))$('#expandAgenda').onclick=e=>expandList(e.currentTarget,$('.agendaList'));
    const log=$('.timeline');
    log.onclick=e=>{
      const event=e.target.closest('.event');
      if(event)events[event.dataset.index].open();
    };
    if($('#expandActivity'))$('#expandActivity').onclick=e=>{
      if(log.childElementCount===4)log.insertAdjacentHTML('beforeend',timeline(events.slice(4),4));
      expandList(e.currentTarget,log);
    };
    drawGrid();
    bindAgenda(el,rows);
  }
  return {render,renderCompleted,ordered,statusChanged,refreshClock,snapshot,restore};
})();
