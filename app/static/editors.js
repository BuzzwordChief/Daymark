'use strict';

// Short edits stay next to their trigger. The form lives outside the page's
// form so Enter, Cancel and validation only apply to the open editor.
const QuickEdit=(()=>{
  let current=null;
  function close(restore=false){
    if(!current)return;
    const {form,anchor,events,onClose}=current;
    current=null;
    events.abort();
    form.hidePopover();
    form.remove();
    anchor.setAttribute('aria-expanded','false');
    anchor.removeAttribute('aria-controls');
    onClose?.();
    if(restore&&anchor.isConnected&&!anchor.hidden)anchor.focus({preventScroll:true});
  }
  function open(anchor,{title,fields,action,submit,remove,init,onClose}){
    if(busy)return toast('Wait for the current save to finish.');
    if(current?.anchor===anchor)return close(true);
    close();
    closeMenu();
    closeJump();
    const events=new AbortController(),{signal}=events;
    const form=document.createElement('form');
    form.id='quickEdit';
    form.popover='manual';
    form.setAttribute('role','dialog');
    form.setAttribute('aria-label',title);
    form.innerHTML=`<h3>${esc(title)}</h3>${fields}
      <p class="editError" role="alert" hidden></p>
      <footer>
        ${remove?`<button type="button" class="danger push" id="removeItem">${icon('trash',16)}Remove</button>`:''}
        <button type="button" class="btn" id="cancelEdit">Cancel</button>
        <button type="submit" class="primary">${esc(action)}</button>
      </footer>`;
    document.body.append(form);
    current={anchor,form,events,dirty:false,onClose};
    form.oninput=()=>{
      current.dirty=true;
      const error=$('.editError',form);
      if(!error.hidden){error.hidden=true;place()}
    };
    anchor.setAttribute('aria-controls',form.id);
    anchor.setAttribute('aria-expanded','true');
    const place=()=>{
      if(!anchor.isConnected)return close();
      const bounds=anchor.getBoundingClientRect();
      const viewport=window.visualViewport;
      const top=(viewport?.offsetTop||0)+10, bottom=top+(viewport?.height||innerHeight)-20;
      const width=document.documentElement.clientWidth;
      form.style.maxHeight=(bottom-top)+'px';
      const w=form.offsetWidth,h=form.offsetHeight;
      const ideal=width<480?(width-w)/2:bounds.left+(bounds.width-w)/2;
      let left=Math.max(10,Math.min(width-w-10,ideal)),y=bounds.bottom+8;
      if(y+h>bottom){
        if(bounds.top-h-8>=top)y=bounds.top-h-8;
        else if(bounds.left>w+18||width-bounds.right>w+18){
          left=bounds.left>w+18?bounds.left-w-8:bounds.right+8;
          y=bounds.top+(bounds.height-h)/2;
        }
      }
      y=Math.max(top,Math.min(y,bottom-h));
      form.style.left=left+'px';
      form.style.top=y+'px';
      const originX=Math.min(w,Math.max(0,bounds.left+bounds.width/2-left));
      const originY=Math.min(h,Math.max(0,bounds.top+bounds.height/2-y));
      form.style.transformOrigin=`${originX}px ${originY}px`;
    };
    function fail(message){
      if(!form.isConnected)return toast(message);
      const error=$('.editError',form);
      error.textContent=message;
      error.hidden=false;
      place();
    }
    async function run(action){
      if(busy)return;
      form.setAttribute('aria-busy','true');
      try{await action()}
      catch(error){fail(error.message)}
      finally{form.removeAttribute('aria-busy')}
    }
    form.onsubmit=e=>{
      e.preventDefault();
      run(()=>submit(Object.fromEntries(new FormData(form)),fail));
    };
    $('#cancelEdit',form).onclick=()=>{if(!busy)close(true)};
    if(remove)$('#removeItem',form).onclick=()=>run(()=>remove(fail));
    form.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){
        e.preventDefault();
        if(!busy)close(true);
      }else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){
        e.preventDefault();form.requestSubmit();
      }else if(e.key==='Tab'){
        const first=$('input,textarea,button,select',form),last=$('[type=submit]',form);
        if((e.target===last&&!e.shiftKey)||(e.target===first&&e.shiftKey)){
          e.preventDefault();(e.shiftKey?last:first).focus();
        }
      }
    };
    const dismiss=e=>{
      if(!busy&&!form.contains(e.target)&&!anchor.contains(e.target))close();
    };
    document.addEventListener('pointerdown',dismiss,{signal,capture:true});
    document.addEventListener('focusin',dismiss,{signal});
    window.addEventListener('resize',place,{signal});
    window.addEventListener('scroll',place,{signal,capture:true});
    window.visualViewport?.addEventListener('resize',place,{signal});
    window.visualViewport?.addEventListener('scroll',place,{signal});
    init?.(form);
    form.showPopover();
    place();
    const input=$('input,textarea',form);
    input?.focus({preventScroll:true});
    if(input?.type==='text')input.select();
  }
  return {open,close,get active(){return !!current},get dirty(){return !!current?.dirty}};
})();

function colorChoices(colors,labels,selected){
  return `<fieldset><legend>Color</legend><div class="swatches">${colors.map((color,i)=>
    `<input type="radio" name="color" aria-label="${labels[i]}" title="${labels[i]}" value="${i}" style="--swatch:${color}" ${i===selected?'checked':''}>`
  ).join('')}</div></fieldset>`;
}

// Repaint after a direct edit without losing the inline card or scroll position.
function refreshAfterEdit(selector){
  const state=snapshot(),draft=$('#inlineCard input')?.value;
  paint('refresh',state);
  if(draft!==undefined&&$('#create')){
    quickCard();
    $('#inlineCard input').value=draft;
    scrollTo(0,state.y);
  }
  $(selector)?.focus({preventScroll:true});
  remember();
}

function editArchive(anchor){
  const current=project.archiveDays;
  QuickEdit.open(anchor,{
    title:'Auto-archive',action:'Save',
    fields:`<div class="archiveChoices" role="group" aria-label="Inactivity period">
        ${[0,7,30,90].map(days=>`<button type="button" data-days="${days}">${days?days+' days':'Off'}</button>`).join('')}
      </div>
      <label class="archivePeriod">Days without activity
        <span><input type="number" name="days" min="0" max="3650" required value="${current}" aria-label="Days without activity"> <span class="periodLabel"></span></span>
      </label>
      <p class="archiveHelp">Inactive cards move to NOT NOW. Editing, moving, changing priority or checking off a step resets the timer.</p>
      <output id="affected" aria-live="polite"></output>`,
    init:form=>{
      const field=form.elements.days,notice=$('#affected',form);
      const presets=$$('[data-days]',form);
      const update=()=>{
        const days=field.valueAsNumber;
        $('.periodLabel',form).textContent=days===0?'Off':days===1?'day':'days';
        for(const b of presets)b.setAttribute('aria-pressed',String(days===+b.dataset.days));
        const count=days&&!isComplete(project)?project.cards.filter(c=>isOpen(c)&&dayCount(iso(),c.active)>=days).length:0;
        notice.classList.toggle('warn',count>0);
        notice.textContent=!field.validity.valid?'Choose a whole number from 0 to 3650.':
          !days?'Off. Cards stay where you put them.':
          isComplete(project)?'Auto-archive is paused while this project is complete.':
          count?`${count} card${count===1?'':'s'} will move to NOT NOW when you save.`:'No cards will move when you save.';
      };
      field.oninput=update;
      for(const b of presets)b.onclick=()=>{
        field.value=b.dataset.days;
        field.dispatchEvent(new Event('input',{bubbles:true}));
      };
      update();
    },
    submit:async({days},fail)=>{
      if(+days===current)return QuickEdit.close(true);
      const play=boardMotion();
      if(!await commit(()=>project.archiveDays=+days,{onError:fail}))return;
      QuickEdit.close();
      refreshAfterEdit('#settings');
      play();
      toast(+days?'Auto-archive updated':'Auto-archive off');
    }
  });
}

function positionColumn(col,index){
  const list=project.columns;
  const before=list.indexOf(col);
  if(before!==-1)list.splice(before,1);
  list.splice(index,0,col);
}

function bindColumnMove(lane,col){
  const handle=$('.columnGrip',lane);
  const position=project.columns.indexOf(col);
  async function move(to){
    if(busy||to===position||to<0||to>=project.columns.length)return;
    const play=boardMotion();
    if(!await commit(()=>positionColumn(col,to)))return;
    const target='[data-lane="'+col.id+'"] .columnGrip';
    refreshAfterEdit(target);
    play();
    $(target)?.scrollIntoView({block:'nearest',inline:'nearest'});
    toast('Column moved');
  }
  handle.onclick=()=>editColumn(handle,col);
  handle.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.ctrlKey||e.metaKey||e.shiftKey)return;
    e.preventDefault();
    move(position+(e.key==='ArrowRight'?1:-1));
  };
  handle.onpointerdown=e=>{
    if(e.button!==0||busy)return;
    const start=e.clientX,board=lane.closest('.board');
    const lanes=project.columns.map(c=>$('[data-lane="'+c.id+'"]',board));
    let active=false,target=position,frame,x=start;
    function destination(){
      const index=lanes.findIndex(el=>el.getBoundingClientRect().right+8>x);
      return index===-1?lanes.length-1:index;
    }
    function update(){
      if(!handle.isConnected)return;
      const {left,right}=board.getBoundingClientRect();
      if(x<left+32)board.scrollLeft-=12;
      if(x>right-32)board.scrollLeft+=12;
      target=destination();
      lanes.forEach((el,i)=>{
        el.classList.toggle('insertBefore',i===target&&i<position);
        el.classList.toggle('insertAfter',i===target&&i>position);
      });
      frame=requestAnimationFrame(update);
    }
    function finish(event){
      cancelAnimationFrame(frame);
      handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null;
      lanes.forEach(el=>el.classList.remove('movingColumn','insertBefore','insertAfter'));
      if(!active)return;
      // A synthesized click after dragging must not open the editor.
      handle.onclick=null;
      setTimeout(()=>handle.onclick=()=>editColumn(handle,col),0);
      if(event.type==='pointerup'){
        x=event.clientX;
        move(destination());
      }
    }
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove=ev=>{
      x=ev.clientX;
      if(active||Math.abs(x-start)<5)return;
      active=true;
      lane.classList.add('movingColumn');
      update();
    };
    handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=finish;
  };
}

function editColumn(anchor,col){
  const others=project.columns.filter(c=>c!==col);
  const position=col?project.columns.indexOf(col):others.length;
  const places=['Maybe?',...others.map(c=>c.name)].map((name,i)=>[i,'After '+name]);
  const colors=['doing','waiting','coral','todo','done','later'];
  const labels=['Amber','Violet','Coral','Blue','Green','Ochre'];
  const index=colors.indexOf(col?.color||'doing');
  const columnId=col?.id??Math.max(3,...project.columns.map(c=>c.id))+1;
  async function apply(change,message,fail){
    const play=boardMotion();
    if(!await commit(change,{onError:fail}))return;
    QuickEdit.close();
    const updated=project.columns.some(c=>c.id===columnId);
    refreshAfterEdit(col&&updated?`[data-lane="${col.id}"] .editLane`:'#addColumn');
    play();
    if(updated)$('[data-lane="'+columnId+'"] .lanehead')?.scrollIntoView({
      block:'nearest',inline:'nearest',behavior:reduced()?'instant':'smooth'
    });
    toast(message);
  }
  QuickEdit.open(anchor,{
    title:col?'Edit column':'Add column',action:col?'Save changes':'Add column',
    fields:field('name','Column name',col?.name,'required maxlength="32" autocomplete="off" placeholder="In progress"')+
      colorChoices(colors.map(()=> 'var(--spot)'),labels,index)+(others.length?select('position','Position',places,position):''),
    init:form=>$$('.swatches input',form).forEach((el,i)=>el.classList.add(colors[i])),
    submit:({name,color,position=0},fail)=>{
      name=name.trim();
      if(!name||columns(project).some(c=>c!==col&&c.name.toLowerCase()===name.toLowerCase()))return fail('Choose a unique column name.');
      const values={name,color:colors[+color]};
      return apply(()=>{
        positionColumn(col?Object.assign(col,values):{...values,id:columnId},+position);
      },col?'Column updated':'Column added',fail);
    },
    remove:col&&function(fail){
      if(!confirm('Remove this column and return its cards to MAYBE?'))return;
      return apply(()=>{
        project.cards.filter(c=>c.lane===col.id).forEach(c=>transition(c,MAYBE));
        project.columns=project.columns.filter(c=>c!==col);
        folded.get(project.id)?.delete(col.id);
        filteredView?.collapsed.delete(col.id);
      },'Column removed',fail);
    }
  });
}

function saveHills(hills,note,onError){
  return commit(()=>{
    project.hills=hills;
    for(const c of project.cards)if(c.scope&&!hills.some(h=>h.id===c.scope))delete c.scope;
    project.history.unshift({date:iso(),modified:Date.now(),...note,hills});
  },{onError});
}

function editScope(anchor,scope,refreshDraft){
  const hills=refreshDraft?editHills:project.hills;
  const pos=[12,25,38,53,66,79,92].find(n=>hills.every(h=>Math.abs(h.pos-n)>=6))??12;
  const item=scope||{name:'',pos,color:hills.length%Hill.palette.length,id:uid()};
  const labels=['Purple','Orange','Red','Green','Blue','Pink','Olive','Teal'];
  async function apply(next,fail,removed=false){
    if(refreshDraft){
      editHills=next;
      QuickEdit.close();
      refreshDraft(removed?null:item.id);
    }else{
      if(!await saveHills(next,{note:''},fail))return;
      QuickEdit.close();
      if(removed){afterReturn='Scope removed';back();return}
      refreshAfterEdit(scope?'#editScope':'#addScope');
      toast(scope?'Scope updated':'Scope added');
    }
    if(!removed){
      const index=next.findIndex(h=>h.id===item.id);
      requestAnimationFrame(()=>motion($(`#chart .marker[data-hill="${index}"] .ring`),
        [{opacity:.65,scale:.6},{opacity:0,scale:2.1}],540));
    }
  }
  QuickEdit.open(anchor,{
    title:scope?'Edit scope':'Add scope',
    action:refreshDraft?(scope?'Apply':'Add to draft'):(scope?'Save changes':'Add scope'),
    fields:field('name','Area of work',item.name,required+' autocomplete="off" placeholder="For example, onboarding"')+
      colorChoices(Hill.palette,labels,item.color)+
      `<label class="hillPicker"><span class="between">Position on the hill <span class="phase"></span></span>
        <span class="miniHill">
          <svg viewBox="0 0 300 102" aria-hidden="true"></svg>
          <input name="pos" type="range" min="0" max="100" value="${item.pos}" aria-label="Position on the hill">
        </span>
        <span class="between ends"><span>Figuring things out</span><span>Making it happen</span></span>
      </label>`,
    init:form=>Hill.picker(form),
    submit:({name,color,pos},fail)=>{
      const updated={...item,name:name.trim(),color:+color,pos:+pos};
      const next=scope?hills.map(h=>h===scope?updated:h):[...hills,updated];
      return apply(next,fail);
    },
    remove:scope&&function(fail){
      if(confirm('Remove this scope from the chart? Linked cards will stay on the board.')){
        return apply(hills.filter(h=>h!==scope),fail,true);
      }
    }
  });
}
