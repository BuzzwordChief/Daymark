'use strict';

// Short edits stay next to their trigger. The form lives outside the page's
// form so Enter, Cancel and validation only apply to the open editor.
const QuickEdit=(()=>{
  let current=null;
  function close(restore=false){
    if(!current)return;
    const {form,anchor,events}=current;
    current=null;
    events.abort();
    form.hidePopover();
    form.remove();
    anchor.setAttribute('aria-expanded','false');
    anchor.removeAttribute('aria-controls');
    if(restore&&anchor.isConnected)anchor.focus({preventScroll:true});
  }
  function open(anchor,{title,fields,action,submit,remove,init}){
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
    current={anchor,form,events,dirty:false};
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
        const first=form.elements.namedItem('name'),last=$('[type=submit]',form);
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
    const input=form.elements.namedItem('name');
    input.focus({preventScroll:true});
    input.select();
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
}

function editColumn(anchor,col,refreshSettings){
  const colors=['doing','waiting','coral','todo','done','later'];
  const labels=['Amber','Violet','Coral','Blue','Green','Ochre'];
  const index=colors.indexOf(col?.color||'doing');
  const columnId=col?.id??Math.max(3,...project.columns.map(c=>c.id))+1;
  async function apply(change,message,fail){
    const play=refreshSettings?null:boardMotion();
    if(!await commit(change,{onError:fail}))return;
    QuickEdit.close();
    if(refreshSettings)refreshSettings();
    else{
      refreshAfterEdit(col&&project.columns.some(c=>c.id===col.id)?`[data-lane="${col.id}"] .editLane`:'#addColumn');
      play();
      if(!col)$('[data-lane="'+columnId+'"] .lanehead')?.scrollIntoView({
        block:'nearest',inline:'nearest',behavior:reduced()?'instant':'smooth'
      });
    }
    toast(message);
  }
  QuickEdit.open(anchor,{
    title:col?'Edit column':'Add column',action:col?'Save changes':'Add column',
    fields:field('name','Column name',col?.name,'required maxlength="32" autocomplete="off" placeholder="In progress"')+
      colorChoices(colors.map(()=> 'var(--spot)'),labels,index),
    init:form=>$$('.swatches input',form).forEach((el,i)=>el.classList.add(colors[i])),
    submit:({name,color},fail)=>{
      name=name.trim();
      if(!name||columns(project).some(c=>c!==col&&c.name.toLowerCase()===name.toLowerCase()))return fail('Choose a unique column name.');
      const values={name,color:colors[+color]};
      return apply(()=>{
        if(col)Object.assign(col,values);
        else project.columns.push({...values,id:columnId});
      },col?'Column updated':'Column added',fail);
    },
    remove:col&&function(fail){
      if(!confirm('Remove this column and return its cards to MAYBE?'))return;
      return apply(()=>{
        project.cards.filter(c=>c.lane===col.id).forEach(c=>transition(c,MAYBE));
        project.columns=project.columns.filter(c=>c!==col);
        folded.delete(project.id);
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
