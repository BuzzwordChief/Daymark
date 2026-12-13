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
  function renderPage(el){
    const owner=ownerOfPage(), global=owner===db;
    const completed=(global?allCards(activeProjects()).map(({c})=>c):owner.cards).filter(c=>c.completed===iso());
    const schedules=owner.schedules;
    const count=pending(owner).length;
    el.innerHTML=`<div class="reading routines">
      <div class="between sectionhead">
        <h2>${global?'Your schedule':'Project check-ins'}</h2>
        <div class="actions">
          ${!global?`<button class="link" id="workspaceChecks">${pages[4]} ${icon('arrow',15)}</button>`:''}
          ${control('newSchedule','New check-in','plus','round primary','N')}
        </div>
      </div>
      <p class="hintline">${global?'A personal journal for your work across projects.':esc(project.name)+' ·'} ${count} due · ${completed.length} card${completed.length===1?'':'s'} completed today</p>
      <div class="routineList">${schedules.map((s,i)=>{
        const {due,entry,next}=state(owner,s);
        const info=s.cadence==='paused'?'':due?'Due '+(due===iso()?'today':date(due)):next?'Next '+date(next):'';
        return `<section class="routine panel">
          <div class="routineInfo"><h3>${esc(s.title)}</h3>
            <small>${esc(cadence(s))}${info?' · <span class="'+(due?'dueText':'')+'">'+esc(info)+'</span>':''}</small>
          </div>
          <div class="row"><button class="icon configure" aria-label="Configure ${esc(s.title)}" data-hint="Configure check-in">${icon('settings',20)}</button>
          ${s.cadence==='paused'?'':`<button class="answer ${due||!entry?'primary':'btn'}" data-n="${i}" ${i===0?'id="create"':''}>${entry?'Edit response':'Check in'}</button>`}</div>
        </section>`;
      }).join('')||'<p class="empty">Create a check-in to choose the questions and how often to answer them.</p>'}</div>
      ${completed.length?`<details class="todayDone"><summary>Completed today</summary>${completed.map(c=>`<button class="single finishedCard">${icon('done',16)}${esc(c.title)}</button>`).join('')}</details>`:''}
      <h2 class="sub">Check-in journal</h2>${owner.checks.map(c=>`<article class="panel sheet entry">
        <div class="between"><div><h3>${esc(c.title||(global?'Personal check-in':'Project check-in'))}</h3><small>${date(c.date,true)}</small></div>
        <button class="icon editCheck" aria-label="Edit check-in" data-hint="Edit check-in">${icon('pencil')}</button></div>
        ${fields(c).filter(([k])=>c[k]).map(([k,q])=>`<h4>${esc(q)}</h4><div class="richText">${Writing.html(c,k)}</div>`).join('')}
        </article>`).join('')||'<p class="empty">Your responses will appear here.</p>'}
      </div>`;
    if(!global)$('#workspaceChecks').onclick=()=>go(4);
    $('#newSchedule').onclick=()=>openSchedule();
    $$('.configure').forEach((b,i)=>b.onclick=()=>openSchedule(schedules[i]));
    $$('.answer').forEach(b=>b.onclick=()=>open(owner,null,schedules[+b.dataset.n]));
    $$('.editCheck').forEach((b,i)=>b.onclick=()=>open(owner,owner.checks[i]));
    $$('.finishedCard').forEach((b,i)=>b.onclick=()=>viewCard(completed[i],findCard(completed[i].id).p));
  }
  function scheduleForm(s){
    const owner=ownerOfPage();
    const draft=s||{title:'',cadence:'weekly',weekday:1,monthDay:1,questions:['']};
    const prompt=q=>`<div class="question row"><input aria-label="Check-in question" maxlength="240" placeholder="What changed this week?" value="${esc(q)}"><button class="icon" type="button" aria-label="Remove question">${icon('x',16)}</button></div>`;
    pageForm(s?'Configure check-in':'New check-in',`
      <small>${owner===db?pages[4]:esc(project.name)}</small>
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
      },'Save schedule',s?removeButton():'');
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
      `<small>${date(item.date,true)} · ${owner===db?pages[4]:esc(project.name)}</small>`+
      prompts.map(([k,q])=>Writing.field(k,q,c,'Write an answer…')).join(''),values=>{
        if(!prompts.some(([k])=>values[k]?.trim()))return toast('Answer at least one question.');
        save(()=>{
          values.modified=Date.now();
          if(c)Object.assign(c,values);
          else owner.checks.unshift({...item,...values,id:uid()});
        },'Check-in saved');
      },'Save check-in',c?removeButton():'');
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
  return {renderPage,pending,state,cadence,open,projectAction,summary,draw};
})();
