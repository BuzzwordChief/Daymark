'use strict';

const Home=(()=>{
  // Starred projects stay within reach on the home screen even inside folders.
  const ordered=()=>db.projects.toSorted((a,b)=>Number(!!b.starred)-Number(!!a.starred));
  const members=id=>db.projects.filter(p=>p.folder===id);
  const starLabel=p=>(p.starred?'Unstar ':'Star ')+p.name;
  function greeting(){
    const hour=new Date().getHours();
    return 'Good '+(hour<12?'morning':hour<18?'afternoon':'evening');
  }
  // A small companion to the full hill chart on a project's overview.
  const scene=`<svg class="scene" viewBox="0 0 202 86" width="184" height="78" fill="none" stroke="#1b342a" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" aria-hidden="true">
    <g class="daySky">
      <g class="daySun">
        <circle cx="125" cy="36" r="22.5" fill="#ffce48"/>
        <path d="M124 6V1m13 8 2-4m9 12 4-4m1 14 6-1m-2 14 4 1M112 9l-2-4m-7 12-4-4m-3 15-6-1"/>
      </g>
      <path d="M41 24q6-1 9 4 0-5 7-7m8 17q4-1 7 3 2-5 7-5m-8-22q5-1 8 3 1-4 5-6" stroke-width="2"/>
      <path class="cloud" fill="#fdfefe" stroke="#628196" stroke-width="1.7" d="M181 44h-42q0-5 7-6 2-13 15-9 4 1 5 6 8-2 10 5 7-1 9 4m-22 4h7m-17 0h3"/>
    </g>
    <g class="nightSky">
      <path d="M123 11a22 22 0 1 0 25 31q-33 2-25-31Z" fill="#ffe998" stroke="#fff4c9"/>
      <path stroke="#ffe998" stroke-width="1.8" d="M66 12v9m-4-4h8m-31 13v5m-2-3h4m104-17v9m-5-5h10m20 13v5m-2-2h4M90 26h.5m69-20h.5M50 10h.5"/>
    </g>
    <path d="M66 74q12 1 30-7c21-7 22-24 47-17 11 3 19 18 42 21l6 1-5 2Z" fill="#9adfb6"/>
    <path d="M16 74c11-3 22 1 41-14C80 41 92 22 119 50q17 19 53 24Z" fill="#5ed693"/>
    <path class="face" d="M81 52v3m14-3v3m-11 5q4 5 9-.5" stroke-width="3"/>
    <path d="M63 63l-2-3m5 3 1-4m47 6 2-3m-6 2-1-3m43 2 2-4m-5 3-1-2" stroke-width="1.7" stroke="#297a4d"/>
    <path d="M7 74h188M52 79h27m8 0h5m29 0h15" stroke="var(--ground,#1b342a)" stroke-width="2"/>
    <g stroke-width="1.8" stroke="#326343">
      <path d="M34 73q0-10-4-15m4 10q5-8 9-5-3 6-9 5M21 71l-4-4m7 4 1-3"/>
      <path d="M28 52q-6-4-6 2-5 4 2 5 2 6 6 1 7 1 5-5 3-6-4-4-1-5-3 1Z" fill="white"/>
      <circle cx="28" cy="55" r="2" fill="#ffbe30" stroke="none"/>
    </g>
  </svg>`;
  function tile(p){
    const open=p.cards.filter(isOpen).length,done=p.cards.filter(c=>c.lane===DONE).length;
    const docs=library(p).length;
    return `<article class="projectTile" data-project="${esc(p.id)}">
      <button class="projectLink">
        <strong>${esc(p.name)}</strong>
        ${p.description?`<span class="description">${esc(p.description)}</span>`:''}
      </button>
      <button class="star" type="button" aria-label="${esc(starLabel(p))}" data-hint="${p.starred?'Unstar':'Star'} project" aria-pressed="${!!p.starred}">${icon('star',23)}</button>
      <div class="projectLinks">
        ${states.includes(p.status)?projectStatus(p):''}
        <button class="tileBoard" data-hint="Board · ${open} open, ${done} done" aria-label="${esc(p.name)} board, ${open} open, ${done} done">${toolIcon(0,17)}${open||''}</button>
        <button class="tileDocs" data-hint="Docs &amp; files" aria-label="${esc(p.name)} docs and files, ${docs}">${toolIcon(3,17)}${docs||''}</button>
      </div>
    </article>`;
  }
  function folderTile(f){
    const n=members(f.id).length;
    return `<button class="folderTile">${icon('projects',27)}<strong>${esc(f.name)}</strong><small>${n} project${n===1?'':'s'}</small></button>`;
  }

  function drawGrid(folder){
    const grid=$('.projects');
    const folders=folder?[]:db.folders;
    const items=ordered().filter(p=>folder?p.folder===folder.id:!p.folder||p.starred);
    grid.innerHTML=folders.map(folderTile).join('')+items.map(tile).join('')+
      (items.length+folders.length<2?`<button class="emptyTile" aria-label="New project"><span>${icon('plus',26)}</span>New project</button>`:'');
    if($('.emptyTile'))$('.emptyTile').onclick=()=>projectForm(true);
    if(folder&&!items.length){
      grid.insertAdjacentHTML('beforeend',`<button class="emptyTile" id="addExisting">${icon('projects',31)}Add existing projects</button>`);
      $('#addExisting').onclick=()=>openView('edit-folder',folder.id);
    }
    $$('.folderTile').forEach((el,i)=>el.onclick=()=>openView('folder',folders[i].id));
    $$('.projectTile').forEach((el,i)=>{
      const p=items[i];
      $('.projectLink',el).onclick=()=>go(1,p);
      $('.tileBoard',el).onclick=()=>go(0,p);
      $('.tileDocs',el).onclick=()=>go(3,p);
      $('.star',el).onclick=async()=>{
        if(!await commit(()=>p.starred=!p.starred,{keepBindings:true}))return;
        drawGrid(folder);
        const button=$('[data-project="'+p.id+'"] .star');
        // Removing a favorite may put the project back inside a folder.
        if(!button){
          $$('.folderTile')[db.folders.findIndex(f=>f.id===p.folder)]?.focus();
          toast('Project is still in '+db.folders.find(f=>f.id===p.folder).name);
          return;
        }
        button.focus({preventScroll:true});
        if(p.starred)button.scrollIntoView({block:'nearest'});
        motion($('svg',button),[{scale:.55,rotate:'-24deg'},{scale:1.28,rotate:'9deg',offset:.65},{scale:1,rotate:'0deg'}],290);
      };
    });
  }

  function folderForm(folder){
    const projects=ordered();
    pageForm(folder?'Edit folder':'New folder',
      field('name','Folder name',folder?.name,required)+
      `<fieldset class="folderChoices"><legend>Projects in this folder</legend>
        ${projects.map((p,i)=>{
          const other=db.folders.find(f=>f.id===p.folder&&f!==folder);
          return `<label><input type="checkbox" value="${i}" ${folder&&p.folder===folder.id?'checked':''}>
            <span>${esc(p.name)}${other?`<small>Move from ${esc(other.name)}</small>`:''}</span></label>`;
        }).join('')}
      </fieldset>`,({name})=>{
        name=name.trim();
        if(db.folders.some(f=>f!==folder&&f.name.toLowerCase()===name.toLowerCase()))return toast('A folder already has that name.');
        save(()=>{
          const f=folder||{id:uid()};
          f.name=name;
          if(!folder)db.folders.push(f);
          $$('.folderChoices input').forEach((el,i)=>{
            const p=projects[i];
            if(el.checked)p.folder=f.id;
            else if(p.folder===f.id)delete p.folder;
          });
        },folder?'Folder saved':'Folder created');
      },folder?'Save changes':'Create folder',folder?removeButton():'');
    if(folder)$('#delete').onclick=()=>{
      if(!confirm('Remove this folder? Its projects will stay in All projects.'))return;
      save(()=>{
        for(const p of members(folder.id))delete p.folder;
        db.folders=db.folders.filter(f=>f!==folder);
      },'Folder removed');
    };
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
  function render(el,folder){
    const rows=upcoming(),events=activity();
    if(folder)document.title=folder.name+' · Daymark';
    el.innerHTML=`
      <section class="welcome" aria-label="Workspace">
        <h2 id="greeting">${greeting()}</h2>
        <time>${new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</time>
        <div class="homeActions">
          <button id="newproject" data-key="N" aria-label="New project">${icon('plus',21)}<span>New project</span></button>
          <button id="newFolder" aria-label="New folder">${icon('folderPlus',20)}<span>New folder</span></button>
          <button id="day" aria-label="My day">${icon('date',19)}<span>My day</span></button>
          <button id="global" aria-label="Global check-ins">${icon('Check-ins',20)}<span>Global check-ins</span></button>
        </div>
        ${control('keys','Keyboard shortcuts','keyboard','icon','?')}
      </section>
      <section class="projectArea" aria-label="Projects">
        <div class="homeHead">
          ${control('expandGrid','Expand projects','expand','icon')}
          ${folder?`<button class="link" id="allProjects">${icon('back',15)}All projects</button>
            <h1>${esc(folder.name)}</h1>${control('editFolder','Edit folder','pencil','round')}`:
          `<h1 class="srOnly">All projects</h1>
          <button id="jumpHint" aria-label="Search or jump">
            ${scene}
            <span class="keyHint">Press <kbd>Shift</kbd> <kbd>J</kbd> to search or jump</span>
            <span class="tapHint">${icon('search',17)}Search or jump…</span>
          </button>`}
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
    $('#newFolder').onclick=()=>openView('new-folder');
    $('#day').onclick=()=>go(5);
    $('#global').onclick=()=>go(4);
    $('#keys').onclick=showKeys;
    if(folder){
      $('#allProjects').onclick=()=>go(6);
      $('#editFolder').onclick=()=>openView('edit-folder',folder.id);
    }else $('#jumpHint').onclick=toggleJump;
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
    drawGrid(folder);
    bindAgenda(el,rows);
  }
  return {render,ordered,folderForm,refreshClock,snapshot,restore};
})();
