'use strict';

// One dated list across active boards and check-ins. A card belongs to
// exactly one section, even when it also has a custom column or a ticket.
function myDay(el,filterText='',showDone=false){
  const today=iso(),end=iso(6);
  const projects=activeProjects();
  const items=allCards(projects);
  const open=items.filter(({c})=>isOpen(c));
  const done=items.filter(({c})=>c.lane===DONE&&c.completed===today)
    .sort((a,b)=>b.c.modified-a.c.modified);
  const reminders=upcoming().filter(row=>row.check);
  const dated=[...reminders.map((row,index)=>({...row,index})),...open.filter(({c})=>c.due&&c.due<=end)
    .map(pair=>({...pair,day:pair.c.due,gold:pair.c.golden}))];
  const byPriority=(a,b)=>Number(!!b.c.golden)-Number(!!a.c.golden);
  dated.sort((a,b)=>a.day.localeCompare(b.day)||Number(!!b.gold)-Number(!!a.gold));
  const rest=open.filter(({c})=>!c.due||c.due>end).sort(byPriority);
  const sections=[
    ['Overdue',dated.filter(row=>row.day<today)],
    ['Today',dated.filter(row=>row.day===today)],
    ['Coming up',dated.filter(row=>row.day>today)],
    ['In progress',rest.filter(({c})=>c.lane!==MAYBE)],
    ['Maybe?',rest.filter(({c})=>c.lane===MAYBE)]
  ];
  el.innerHTML=`<div class="reading diary">
    <div class="between dayHeader">
      <div class="dayLinks"><time datetime="${today}">${date(today,true)}</time>
        ${Checkins.shortcut()}</div>
      <label>${icon('search',16)}<input type="search" aria-label="Filter My day" placeholder="Filter by task or project" value="${esc(filterText)}" autocomplete="off"></label>
    </div>
    <div class="dayList"></div>
  </div>`;
  $('#global',el).onclick=()=>go(4);
  const input=$('.dayHeader input',el),list=$('.dayList',el);
  function row(item){
    if(item.check){
      return `<button class="dayRow dayCheck" data-check="${item.index}">
        ${item.personal?Checkins.notebook(22):toolIcon(2,22)}<span>${esc(item.title)}<small>${esc(item.subtitle)}</small></span>
        ${dayTime(item.day)}${icon('lean',15)}
      </button>`;
    }
    const {p,c}=item,finished=c.lane===DONE;
    const steps=c.steps.length?`<span class="stepCount">${icon('list',15)}${c.steps.filter(s=>s.done).length}/${c.steps.length}</span>`:'';
    const column=finished||c.lane===MAYBE?'':' · '+esc(laneName(c.lane,p));
    return `<div class="dayRow" data-card="${c.id}">
      ${finished?icon('done',21):`<button class="dayFinish" aria-label="Mark ${esc(c.title)} done" data-hint="Mark done" data-key="D">${icon('check',15)}</button>`}
      <button class="daily" data-n="${c.id}">
        <span class="dayText">${c.golden?icon('ticket',18):''}${esc(c.title)}<small>${esc(p.name)}${column}</small></span>
        ${steps}${finished?'':dayTime(c.due)}
      </button>
    </div>`;
  }
  function dayTime(day){
    if(!day||day===today)return '';
    return `<time class="${day<today?'late':''}" datetime="${day}">${when(day)}</time>`;
  }
  function draw(){
    const terms=input.value.trim().toLowerCase().split(/\s+/);
    const matches=({p,c,title,subtitle})=>{
      const text=(c?[p.name,c.title,c.label,'#'+c.id,laneName(c.lane,p),...c.steps.map(s=>s.text)]:[title,subtitle]).join(' ').toLowerCase();
      return terms.every(t=>text.includes(t));
    };
    const completed=done.filter(matches);
    let html='';
    for(const [name,rows] of sections){
      const visible=rows.filter(matches);
      if(visible.length)html+=`<section class="dayGroup"><h2>${name} <span>${visible.length}</span></h2>${visible.map(row).join('')}</section>`;
      if(name==='Today'&&completed.length)html+=`<details class="dayDone" ${showDone?'open':''}>
        <summary>${icon('done',18)}${completed.length} done today${icon('down',15)}</summary>
        ${completed.map(row).join('')}</details>`;
    }
    list.innerHTML=html||`<p class="empty">${input.value.trim()?'No matching tasks or check-ins.':'Nothing due or open right now.'}</p>`;
    const details=$('.dayDone',list);
    if(details)details.ontoggle=()=>{showDone=details.open};
  }
  input.oninput=draw;
  list.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.matches('.dayCheck'))return reminders[+button.dataset.check].open();
    const id=+button.closest('[data-card]').dataset.card;
    const pair=items.find(({c})=>c.id===id);
    if(button.matches('.dayFinish'))finish(pair.c,button);
    else viewCard(pair.c,pair.p);
  };
  list.onkeydown=e=>{
    if(e.defaultPrevented||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.key.toLowerCase()!=='d')return;
    const button=e.target.closest('[data-card]')?.querySelector('.dayFinish');
    if(button){e.preventDefault();button.click()}
  };
  async function finish(card,button){
    if(busy)return;
    const {id}=card;
    // Undo must also restore the idle clock and the activity timestamp.
    const previous=Object.fromEntries(['lane','completed','archived','automatic','active','modified'].map(k=>[k,card[k]]));
    const buttons=$$('.dayFinish',list),index=buttons.indexOf(button);
    const keyboard=!!button.closest('.dayRow').querySelector(':focus-visible');
    const y=scrollY;
    if(!await commit(()=>transition(card,DONE)))return;
    myDay(el,input.value,showDone);
    scrollTo(0,y);
    const remaining=$$('.dayFinish',el);
    if(keyboard)(remaining[index]||remaining.at(-1)||$('.dayHeader input',el)).focus({preventScroll:true});
    motion($('.dayDone summary svg',el),[{scale:.58},{scale:1.28,offset:.6},{scale:1}],290);
    toast('Card completed',7000,async()=>{
      const pair=findCard(id);
      if(!pair||pair.c.lane!==DONE||busy||!el.isConnected)return;
      const text=$('.dayHeader input',el).value;
      const expanded=$('.dayDone',el)?.open;
      if(!await commit(()=>Object.assign(pair.c,previous)))return;
      myDay(el,text,expanded);
      const restored=$('[data-card="'+id+'"]',el);
      if(keyboard)restored?.querySelector('.dayFinish').focus({preventScroll:true});
      motion(restored,[{opacity:.3,translate:'0 -6px'},{opacity:1,translate:'0 0'}]);
      toast('Card restored');
    });
  }
  draw();
}
