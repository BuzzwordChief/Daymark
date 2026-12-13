'use strict';

// Recurrences use local date strings. UTC arithmetic on those dates avoids
// skipping a question when a daylight saving transition changes day length.
const Checkins=(()=>{
  const legacy={focus:'What’s your focus today?',wins:'What moved forward?',blockers:'Where are you stuck?'};
  const frequencies={manual:'Anytime',daily:'Daily',weekdays:'Weekdays',weekly:'Weekly',monthly:'Monthly',paused:'Paused'};
  const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const dateAt=day=>new Date(day+'T00:00:00Z');
  const toISO=d=>d.toISOString().slice(0,10);
  function offset(day,n){
    const d=dateAt(day);
    d.setUTCDate(d.getUTCDate()+n);
    return toISO(d);
  }
  function matches(s,day){
    const d=dateAt(day),w=d.getUTCDay();
    if(s.start&&day<s.start)return false;
    switch(s.cadence){
      case 'daily':return true;
      case 'weekdays':return w!==0&&w!==6;
      case 'weekly':return w===s.weekday;
      case 'monthly':return d.getUTCDate()===s.monthDay||
        (d.getUTCDate()<s.monthDay&&dateAt(offset(day,1)).getUTCDate()===1);
      default:return false;
    }
  }
  function cadence(s){
    if(s.cadence==='weekly')return 'Every '+days[s.weekday];
    if(s.cadence==='monthly')return 'Monthly · day '+s.monthDay;
    return frequencies[s.cadence];
  }
  function state(owner,s,today=iso()){
    let due=null,next=null;
    if(!['manual','paused'].includes(s.cadence)){
      for(let i=0;i<=31&&!due;i++)if(matches(s,offset(today,-i)))due=offset(today,-i);
      for(let i=1;i<=31&&!next;i++)if(matches(s,offset(today,i)))next=offset(today,i);
    }
    const period=due||today;
    const entry=owner.checks.find(c=>(c.scheduleId||'default')===s.id&&
      ((c.period||c.date)===period||c.date===today));
    return {period,entry,due:entry?null:due,next};
  }
  function pending(owner){
    return owner.schedules.filter(s=>state(owner,s).due);
  }
  function ownerOfPage(){return page===4?db:project}
  function fields(c){
    return c.questions?c.questions.map((q,i)=>['q'+i,q]):Object.entries(legacy);
  }
  function summary(c){
    return fields(c).map(([k])=>c[k]).filter(Boolean).join(' · ');
  }
  function openSchedule(s){
    const prefix=page===4?'global-':'';
    openView(prefix+(s?'schedule':'new-schedule'),s?.id);
  }
  function projectAction(){
    const schedule=pending(project)[0]||project.schedules.find(s=>s.cadence!=='paused');
    if(!schedule)return {title:'New check-in',hint:'Set up a schedule',icon:'plus',run:()=>openSchedule()};
    const entry=state(project,schedule).entry;
    return {title:entry?'Edit check-in':'Check in',hint:schedule.title,icon:entry?'pencil':'plus',
      run:()=>open(project,entry,schedule)};
  }
  function open(owner,entry,schedule){
    const global=owner===db;
    const p=global?project:owner;
    const s=schedule||pending(owner)[0]||owner.schedules.find(s=>s.cadence!=='paused');
    if(!entry&&!s)return go(global?4:2,p);
    const record=entry||state(owner,s).entry;
    const kind=global?'global-check-in':'check-in';
    if(record)return openView(kind,record.id,{},p);
    if(s.id==='default')return openView(kind,null,{},p);
    openView(global?'global-answer':'answer',s.id,{},p);
  }
  // Use the same two marks in navigation, reminders and the writing screen.
  function notebook(size=23){
    return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="#222e34" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" aria-hidden="true">
      <g transform="rotate(-8 16 16)"><rect x="5" y="3" width="22" height="26" rx="3" fill="#82bae9"/>
      <path d="M8 24h19v3q0 2-3 2H8a2.5 2.5 0 1 1 0-5Z" fill="#fffdf3"/>
      <path d="M10 4v19M15 10h8m-8 4h6"/><path d="M20 24h4v7l-2-2-2 2Z" fill="#ffb452" stroke-width="1.45"/></g></svg>`;
  }
  function illustration(personal){
    return `<svg class="journalArt" width="72" height="64" viewBox="0 0 82 72" fill="none" stroke="#243334" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <ellipse cx="40" cy="63" rx="30" ry="3" fill="currentColor" opacity=".14" stroke="none"/>
      ${personal?`<g transform="translate(7 5) rotate(-8 28 29)">
        <path d="M6 4Q6 1 11 1H47Q52 1 52 5V54Q52 58 47 58H11Q6 58 6 53Z" fill="#72b4ef"/>
        <path d="M11 49H52v6q0 3-5 3H11a4.5 4.5 0 0 1 0-9Z" fill="#fffef5"/>
        <path d="M16 2v46M23 15h20M23 21h14"/><path d="M19 54h25" stroke="#c3c0ac" stroke-width="1.4"/>
        <path d="M34 50h7v13l-3.5-3-3.5 3Z" fill="#ff975b" stroke-width="1.7"/></g>
        <g transform="rotate(29 62 32)"><path d="M57 15h10v35l-5 10-5-10Z" fill="#ffd367"/><path d="M57 15v-4q0-5 5-5t5 5v4Z" fill="#ff9875"/>
        <path d="M57 49h10l-5 11Z" fill="#fff9ef"/><path d="M58 20h8M62 56v3"/></g>`:
        `<path d="M26 26q0-7 8-7h34q8 0 8 8v17q0 9-9 9l2 9-15-9H34q-8 0-8-8Z" fill="#ffeac3"/>
        <path d="M8 18q0-8 10-8h32q9 0 9 9v18q0 9-10 9H30L16 57l2-11Q8 46 8 38Z" fill="#ffb754"/>
        <path d="m23 28 7 6 13-13" stroke-width="3.5"/>
        <path d="m62 9 2-6m3 10 7-4M7 8 3 4" stroke="currentColor"/>`}
    </svg>`;
  }
  function shortcut(){
    const n=pending(db).length;
    return `<button id="global" aria-label="My check-ins" data-key="Shift I"
      data-hint="Personal check-ins${n?' · '+n+' due':''}" ${page===4?'aria-current="page"':''}>
      ${notebook()}<span>My check-ins</span>${n?`<b aria-label="${n} due" data-count="${n}"></b>`:''}</button>`;
  }
  function scope(owner){
    return owner===db?`<span class="checkScope personalScope">${notebook(20)}My check-ins</span>`:
      `<span class="checkScope">${toolIcon(2,20)}${esc(owner.name)} · Project check-ins</span>`;
  }
  function renderPage(el,restore={}){
    const owner=ownerOfPage(),personal=owner===db;
    const schedules=owner.schedules;
    const projects=personal?Home.ordered():[];
    const completed=(personal?allCards(activeProjects()).map(({c})=>c):owner.cards).filter(c=>c.completed===iso());
    const rows=schedules.map((s,i)=>({s,i,...state(owner,s)}));
    const rank=row=>row.due?0:row.s.cadence==='paused'?4:row.entry?3:row.next?2:1;
    rows.sort((a,b)=>rank(a)-rank(b)||(a.due||a.next||'').localeCompare(b.due||b.next||''));
    function routine({s,i,due,next,entry}){
      const paused=s.cadence==='paused';
      const status=paused?'':entry?`<span class="answered">${icon('done',15)}Answered ${entry.date===iso()?'today':date(entry.date)}</span>`:
        due?`<span class="${due<iso()?'late':'dueText'}">Due ${due===iso()?'today':date(due)}</span>`:next?'Next '+date(next):'';
      return `<section class="routine${paused?' paused':''}${due?' due':''}">
        <div class="routineTop">
          <h3>${esc(s.title)}</h3>
          <button class="configure" aria-label="Edit schedule for ${esc(s.title)}" data-hint="Edit questions and schedule" data-n="${i}">
            ${icon('date',15)}${esc(cadence(s))}${icon('pencil',14)}</button>
        </div>
        <div class="routineBody">
          <div class="prompts">${s.questions.map(q=>`<p>${esc(q)}</p>`).join('')}</div>
          ${paused?'':`<div class="responseAction">
            ${status?`<small>${status}</small>`:''}
            <button class="answer ${entry?'btn':'primary'}" data-n="${i}" ${rows[0].i===i?'id="create"':''}>${entry?'Edit answer':'Answer'}</button>
          </div>`}
        </div>
      </section>`;
    }
    const names=new Map(schedules.map(s=>[s.id,s.title]));
    for(const c of owner.checks){
      const key=c.scheduleId||'default';
      if(!names.has(key))names.set(key,c.title||'Past check-in');
    }
    const filter=names.size>1&&owner.checks.length?`<select id="journalFilter" aria-label="Filter answers by check-in">
      <option value="">All check-ins</option>${[...names].map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('')}</select>`:'';
    el.innerHTML=`<div class="routines ${personal?'personalJournal':'projectJournal'} ${projects.length?'withProjects':''}">
      <div class="checkFeed">
        <div class="checkHeading">
          ${illustration(personal)}
          <div>${personal?'<h1>My check-ins</h1>':'<h2>Project check-ins</h2>'}
            <p>${personal?'Your personal journal across all projects.':'Questions and answers for '+esc(owner.name)+'.'}</p>
          </div>
          ${control('newSchedule',personal?'New personal check-in':'New project check-in','plus','round primary','N')}
        </div>
        <div class="routineList">${rows.map(routine).join('')||'<p class="empty">Use + to add a question and choose when to answer it.</p>'}</div>
        ${completed.length?`<details class="todayDone"><summary>${icon('done',17)}${completed.length} ${completed.length===1?'card':'cards'} completed today ${icon('down',15)}</summary>
          ${completed.map(c=>`<button class="single finishedCard">${esc(c.title)}${icon('lean',15)}</button>`).join('')}</details>`:''}
        <section class="journal"><div class="between"><h2>Past answers</h2>${filter}</div><div class="entries"></div></section>
      </div>
      ${projects.length?`<aside class="projectJournals">
        <h2>${toolIcon(2,23)}Project check-ins</h2>
        <label class="projectPicker">${toolIcon(2,20)}
          <select aria-label="Open project check-ins"><option value="">Go to project check-ins</option>
            ${projects.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('')}
          </select>
        </label>
        ${projects.map((p,i)=>{
          const n=pending(p).length;
          return `<button data-owner="${i}"><span>${esc(p.name)}</span>${n?`<small>${n} due</small>`:''}${icon('lean',16)}</button>`;
        }).join('')}
      </aside>`:''}
    </div>`;
    const selector=$('#journalFilter',el);
    const entries=$('.entries',el);
    function showAnswers(){
      const id=selector?.value;
      const answers=owner.checks.filter(c=>!id||(c.scheduleId||'default')===id);
      entries.innerHTML=answers.map((c,i)=>`<article class="entry">
        <div class="entryTop"><time datetime="${esc(c.date)}">${date(c.date,true)}</time>
          <button class="icon editCheck" aria-label="Edit answer for ${esc(c.title||date(c.date))}" data-hint="Edit answer" data-index="${i}">${icon('pencil',17)}</button></div>
        <h3>${esc(c.title||(personal?'Personal check-in':'Project check-in'))}</h3>
        ${fields(c).filter(([k])=>c[k]).map(([k,q])=>`<h4>${esc(q)}</h4><div class="richText">${Writing.html(c,k)}</div>`).join('')}
        </article>`).join('')||'<p class="empty">Your answers will appear here.</p>';
      $$('.editCheck',entries).forEach(b=>b.onclick=()=>open(owner,answers[+b.dataset.index]));
    }
    if(selector){
      if(names.has(restore.filter))selector.value=restore.filter;
      selector.onchange=()=>{showAnswers();remember();animateList(entries)};
    }
    showAnswers();
    const done=$('.todayDone',el);
    if(done)done.open=!!restore.done;
    $('#newSchedule').onclick=()=>openSchedule();
    const picker=$('.projectPicker select',el);
    if(picker)picker.onchange=()=>{if(picker.value!=='')go(2,projects[+picker.value])};
    $$('.projectJournals button',el).forEach(b=>b.onclick=()=>go(2,projects[+b.dataset.owner]));
    $$('.configure',el).forEach(b=>b.onclick=()=>openSchedule(schedules[+b.dataset.n]));
    $$('.answer',el).forEach(b=>b.onclick=()=>open(owner,null,schedules[+b.dataset.n]));
    $$('.finishedCard',el).forEach((b,i)=>b.onclick=()=>viewCard(completed[i],findCard(completed[i].id).p));
  }
  function scheduleForm(s){
    const owner=ownerOfPage();
    const draft=s||{title:'',cadence:'weekly',weekday:1,monthDay:1,questions:['']};
    const prompt=q=>`<div class="question row"><input aria-label="Check-in question" maxlength="240" placeholder="What changed this week?" value="${esc(q)}"><button class="icon" type="button" aria-label="Remove question">${icon('x',16)}</button></div>`;
    pageForm(s?'Edit questions and schedule':owner===db?'New personal check-in':'New project check-in',`
      ${scope(owner)}
      ${field('title','Name',draft.title,required+' placeholder="Weekly review"')}
      <div class="fields">
        ${select('cadence','Repeat',Object.entries(frequencies),draft.cadence)}
        ${select('weekday','Day of week',days.map((d,i)=>[i,d]),draft.weekday)}
        ${select('monthDay','Day of month',Array.from({length:31},(_,i)=>[i+1,String(i+1)]),draft.monthDay)}
      </div>
      <small id="frequencyHint"></small>
      <fieldset><legend>Questions</legend><div id="questions">${draft.questions.map(prompt).join('')}</div>
        <button type="button" class="link" id="addQuestion">${icon('plus',16)}Add question</button></fieldset>`,
      values=>{
        const questions=$$('#questions input').map(el=>el.value.trim()).filter(Boolean);
        if(!questions.length)return toast('Add at least one question.');
        const schedule={id:s?.id||uid(),title:values.title.trim(),cadence:values.cadence,
          weekday:+values.weekday,monthDay:+values.monthDay,questions};
        if(owner.schedules.some(other=>other!==s&&other.title.toLowerCase()===schedule.title.toLowerCase()))return toast('Choose another name for this check-in.');
        const changed=!s||s.cadence!==schedule.cadence||
          (schedule.cadence==='weekly'&&s.weekday!==schedule.weekday)||
          (schedule.cadence==='monthly'&&s.monthDay!==schedule.monthDay);
        if(changed)schedule.start=iso();
        save(()=>{
          if(s)Object.assign(s,schedule);
          else owner.schedules.push(schedule);
        },'Check-in configured');
      },'Save schedule',s?removeButton('Delete schedule'):'','checkSettings');
    const repeat=$('[name=cadence]');
    repeat.onchange=()=>{
      $('[name=weekday]').closest('label').hidden=repeat.value!=='weekly';
      $('[name=monthDay]').closest('label').hidden=repeat.value!=='monthly';
      $('#frequencyHint').textContent=({
        paused:'Pausing keeps the journal and stops reminders.',
        manual:'Write whenever you like, once a day. No reminders.',
        monthly:'Shorter months use their last day. Reminders appear in Coming up.'
      })[repeat.value]||'Reminders appear in Coming up. Missed check-ins roll into the next period.';
    };
    repeat.onchange();
    $('#addQuestion').onclick=()=>{
      $('#questions').insertAdjacentHTML('beforeend',prompt(''));
      $('#questions .question:last-child input').focus();
    };
    $('#questions').onkeydown=e=>{
      if(e.key==='Enter'&&e.target.matches('input')&&!e.ctrlKey&&!e.metaKey&&!e.isComposing){
        e.preventDefault();
        if(e.target.value.trim())$('#addQuestion').click();
      }
    };
    $('#questions').onclick=e=>{
      const button=e.target.closest('button');
      if(button){button.parentElement.remove();markDirty()}
    };
    if(s)$('#delete').onclick=()=>{
      if(confirm('Delete this schedule? Your past responses will stay in the journal.'))
        save(()=>owner.schedules=owner.schedules.filter(item=>item!==s),'Schedule removed');
    };
  }
  function responseForm(c,s){
    const owner=ownerOfPage();
    const current=s&&state(owner,s);
    c??=current?.entry;
    if(!c&&(!s||s.cadence==='paused'))return false;
    const item=c||{scheduleId:s.id,period:current.period,title:s.title,questions:[...s.questions],date:iso()};
    const prompts=fields(item);
    pageForm(item.title||(owner===db?'Personal check-in':'Project check-in'),
      `<div class="between answerScope">${scope(owner)}<small>${date(item.date,true)}</small></div>`+
      prompts.map(([k,q])=>Writing.field(k,q,c,'Write an answer…')).join(''),values=>{
        if(!prompts.some(([k])=>values[k]?.trim()))return toast('Answer at least one question.');
        save(()=>{
          values.modified=Date.now();
          if(c)Object.assign(c,values);
          else owner.checks.unshift({...item,...values,id:uid()});
        },'Check-in saved');
      },'Save answer',c?removeButton('Delete answer'):'','checkAnswer');
    // Keep the last toolbar mounted when focus leaves the answer. Otherwise
    // the Save button moves between pointer-down and pointer-up.
    const writers=$$('.writer',sheet);
    for(const writer of writers){
      writer.onfocusin=()=>writers.forEach(el=>el.classList.toggle('writingAnswer',el===writer));
    }
    writers[0]?.classList.add('writingAnswer');
    if(c)$('#delete').onclick=()=>remove('check-in',()=>owner.checks=owner.checks.filter(item=>item!==c));
    return true;
  }
  function draw(kind,id){
    const owner=ownerOfPage();
    const schedule=owner.schedules.find(s=>s.id===(id??'default'));
    if(kind.endsWith('new-schedule')){scheduleForm();return true}
    if(kind.endsWith('schedule')){
      if(!schedule)return false;
      scheduleForm(schedule);return true;
    }
    if(id!==null&&kind.endsWith('check-in')){
      const entry=owner.checks.find(c=>c.id===id);
      return !!entry&&responseForm(entry);
    }
    return responseForm(null,schedule);
  }
  return {renderPage,notebook,shortcut,pending,state,cadence,open,projectAction,summary,draw};
})();
