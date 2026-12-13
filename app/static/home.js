'use strict';

const Home=(()=>{
  const ordered=()=>db.projects.toSorted((a,b)=>Number(!!b.starred)-Number(!!a.starred));
  const starLabel=p=>(p.starred?'Unstar ':'Star ')+p.name;
  function greeting(){
    const hour=new Date().getHours();
    return 'Good '+(hour<12?'morning':hour<18?'afternoon':'evening');
  }
  // Each silhouette should also be recognizable without the color.
  const landscapes={
    'On track':`
      <circle cx="53" cy="27" r="11.5" opacity=".62"/>
      <path class="skyLines" d="M53 6v5m-15 1 4 4m-10 11h5m31-15-4 4m10 11h-5m-2 14-3-3m-26 4 4-4"/>
      <path class="skyLines" d="M94 30q4-1 7 3 2-5 7-5m5-9q3 0 5 2 2-3 5-3"/>
      <path opacity=".13" d="M0 50Q17 41 45 47T105 46Q141 33 175 51T246 58V78H0Z"/>
      <path opacity=".21" d="M0 62C32 65 47 41 83 44S136 72 202 63L246 61V78H0Z"/>
      <path opacity=".23" d="M0 47C36 44 58 76 101 67S149 47 197 61L246 78H0Z"/>
      <path class="hatching" d="M12 56q16 0 32 8m-23-3q9 1 14 4M88 53l1-3m2 3 2-2m24 13q13-7 26-7"/>`,
    'At risk':`
      <path opacity=".34" d="M32 29q3-9 12-9C51 3 73 5 77 17q14-4 21 9Z"/>
      <path opacity=".20" d="M60 26q7-15 19-9 9-14 21-4 8-1 12 7l15 3Z"/>
      <path class="skyLines" d="m6 38 42-3m6 0 29-2m8 0 18-2c20-2 12 13 6 8M23 47l60-5c20-2 14 14 6 9m-48 2 18-1"/>
      <path opacity=".14" d="M0 62C24 53 40 56 65 61S113 60 146 48Q190 35 246 60V78H0Z"/>
      <path opacity=".24" d="M0 69Q27 70 70 59T135 63Q180 80 246 52V78H0Z"/>
      <path opacity=".25" d="M0 53C45 56 68 87 129 69S201 63 246 68V78H0Z"/>
      <path class="hatching" d="M7 59l7 1m-12 2q20 1 32 7m38-6 10-2m45-1 26-9"/>`,
    'Off track':`
      <path opacity=".19" d="M40 31q2-9 16-10 10-19 25-7 9-1 13 8 13-1 17 10Z"/>
      <path opacity=".38" d="M12 31q2-10 14-10 4-16 20-12 10 2 12 12 15-2 19 11Z"/>
      <path opacity=".94" d="M55 23 40 45l12-2-7 17 23-25-13 2 10-14Z"/>
      <path class="skyLines" d="M24 37l-6 8m18-9-3 4m45-3-5 7m20-5-8 11m19-13-3 4m13 4-4 5"/>
      <path opacity=".16" d="M0 59 16 53 24 56 50 68 77 51 86 55 95 51 117 62 148 45 169 56 182 54 246 71V78H0Z"/>
      <path opacity=".18" d="M0 61 24 47 40 56 56 65 82 59 99 64 122 70 152 57 178 59 246 71V78H0Z"/>
      <path opacity=".26" d="M0 57 24 62 31 66 44 68 58 72 78 67 104 56 123 61 141 69 168 67 210 57 246 71V78H0Z"/>
      <path class="hatching" d="M5 63l12 3 7 4m69-4 11-5 6 2m-5 1-3 2"/>`,
    'On hold':`
      <path opacity=".72" d="M58 11a13.6 13.6 0 1 0 14 19 14 14 0 0 1-14-19Z"/>
      <path class="skyLines" d="M28 32h5m-2.5-2.5v5M86 17h6m-3-3v6m17 12h3m-1.5-1.5v3M20 17h.1m55 23h.1"/>
      <path opacity=".13" d="M0 41Q17 37 35 46T71 51Q94 41 116 47T155 48Q194 36 246 53V60H0Z"/>
      <path opacity=".26" d="M0 44Q24 47 43 56L73 60H0ZM74 60Q110 47 150 54T246 49V60Z"/>
      <path opacity=".46" d="M7 50l6-18 6 18ZM19 52l4-13 4 13ZM118 55l4-12 4 12Z"/>
      <path opacity=".10" d="M0 60H246V78H0Z"/>
      <path class="hatching" d="M0 60h188M7 65h24m-9 5h14m14-7h17m-23 4h27m-21 4h10m28-5h18m12 6h32m-32-7h10"/>`,
    'Complete':`
      <path opacity=".16" d="M0 64 26 42 39 51 44 50 55 57 107 37 115 39 137 55 156 49 192 62 246 59V78H0Z"/>
      <path opacity=".26" d="M0 78 27 59 48 44 68 27 82 38 91 47 97 48 128 63 161 71 246 78Z"/>
      <path opacity=".19" d="M68 28 82 38 91 47 97 48 128 63 161 71 130 78 89 78 82 58 71 52 74 45 65 37Z"/>
      <path opacity=".22" d="M0 54Q19 50 58 71Q97 54 132 58T204 66L246 78H0Z"/>
      <path class="snow" d="M47 45 68 27 82 38 90 46 74 39 69 43 62 38Z"/>
      <path class="skyLines" d="M68 28V8M32 20v8m-4-4h8m66-4v5m-2.5-2.5h5m-56-9v3m-1.5-1.5h3"/>
      <path opacity=".90" d="M68 8q6-3 12 0t10 0l-4 5 4 5q-5 2-11-1t-11 0Z"/>
      <path class="hatching" d="M46 45l22-18 14 11 8 8M8 59q14 1 26 9m15-14 8-7m-2 7 4-3m56 13 15-1"/>`
  };
  function tile(p){
    const open=p.cards.filter(isOpen).length,done=p.cards.filter(c=>c.lane===DONE).length;
    const docs=library(p).length;
    const status=states.includes(p.status)?p.status:'';
    return `<article class="projectTile" data-project="${esc(p.id)}"${status?` data-status="${esc(status)}"`:''}>
      <button class="projectLink" ${status?`aria-description="${esc(status)}" data-hint="${esc(status)}"`:''}>
        <strong>${esc(p.name)}</strong>
        ${p.description?`<span class="description">${esc(p.description)}</span>`:''}
        <span class="projectLandscape" aria-hidden="true">
          ${status?`<svg viewBox="0 0 246 78" preserveAspectRatio="xMinYMax meet">${landscapes[status]}</svg>`:''}
        </span>
      </button>
      <button class="star" type="button" aria-label="${esc(starLabel(p))}" data-hint="${p.starred?'Unstar':'Star'} project" aria-pressed="${!!p.starred}">${icon('star',23)}</button>
      <div class="projectLinks">
        <button class="tileBoard" data-hint="Board · ${open} open, ${done} done" aria-label="${esc(p.name)} board, ${open} open, ${done} done">${toolIcon(0,17)}${open||''}</button>
        <button class="tileDocs" data-hint="Docs &amp; files" aria-label="${esc(p.name)} docs and files, ${docs}">${toolIcon(3,17)}${docs||''}</button>
      </div>
    </article>`;
  }
  function drawGrid(){
    const items=ordered();
    $('.projects').innerHTML=items.map(tile).join('');
    $$('.projectTile').forEach((el,i)=>{
      const p=items[i];
      $('.projectLink',el).onclick=()=>go(1,p);
      $('.tileBoard',el).onclick=()=>go(0,p);
      $('.tileDocs',el).onclick=()=>go(3,p);
      $('.star',el).onclick=async()=>{
        if(!await commit(()=>p.starred=!p.starred,{keepBindings:true}))return;
        drawGrid();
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
    for(const p of db.projects){
      for(const c of p.cards){
        if(c.automatic&&c.lane===NOT_NOW)continue;
        const done=c.lane===DONE;
        add(c,done?'check':'Board',done?'Completed':'Updated',c.title,p.name,()=>viewCard(c,p),c.completed||c.archived||c.active);
      }
      for(const {item,kind,open} of library(p)){
        const email=kind==='Emails';
        add(item,email?'mail':'Docs',email?'Imported':kind==='Files'?'Uploaded':'Edited',item.title,p.name,open);
      }
      if(p.history.length)add(p.history[0],'Hill chart','Updated','Hill chart',p.name,()=>openView('history',null,{},p));
      if(p.created)add({modified:p.created},'projects','Created',p.name,'',()=>go(1,p));
    }
    for(const owner of [db,...db.projects]){
      for(const c of owner.checks)add(c,'Check-ins','Answered',c.title||'Check-in',owner.name||'Global',()=>Checkins.open(owner,c));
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
  function render(el){
    const rows=upcoming(),events=activity();
    el.innerHTML=`
      <section class="welcome" aria-label="Workspace">
        <h2 id="greeting">${greeting()}</h2>
        <time>${new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</time>
        <div class="homeActions">
          <button id="newproject" data-key="N" aria-label="New project">${icon('plus',21)}<span>New project</span></button>
          <button id="day" aria-label="My day">${icon('date',19)}<span>My day</span></button>
          <button id="global" aria-label="Global check-ins">${icon('Check-ins',20)}<span>Global check-ins</span></button>
        </div>
        ${control('keys','Keyboard shortcuts','keyboard','icon','?')}
      </section>
      <section class="projectArea" aria-label="Projects">
        <div class="homeHead">
          <h1>All projects</h1>
          ${control('expandGrid','Expand projects','expand','icon')}
        </div>
        <div class="projects"></div>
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
    for(const button of $$('.homeActions button'))button.dataset.hint=button.getAttribute('aria-label');
    $('#newproject').onclick=()=>projectForm(true);
    $('#day').onclick=()=>go(5);
    $('#global').onclick=()=>go(4);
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
  return {render,ordered,refreshClock,snapshot,restore};
})();
