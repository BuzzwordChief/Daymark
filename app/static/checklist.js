'use strict';

const Checklist=(()=>{
  function handle(){
    return `<button type="button" class="grip" aria-label="Reorder step" title="Drag or press ↑ and ↓ to reorder">
      <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden="true">
        <path stroke="currentColor" stroke-linecap="round" stroke-width="2.7" d="M5 5h.1M11 5h.1M5 10h.1M11 10h.1M5 15h.1M11 15h.1"/>
      </svg></button>`;
  }
  function row(step={},editing=true){
    const checkbox=`<input type="checkbox" ${editing?'aria-label="Completed"':''} ${step.done?'checked':''}>`;
    return `<div class="step">${handle()}${editing?`
      ${checkbox}<input aria-label="Step" type="text" placeholder="Next step, or paste a list" value="${esc(step.text)}">
      <button type="button" aria-label="Remove step" class="icon removeStep">${icon('x',15)}</button>`:
      `<label>${checkbox}<span>${esc(step.text)}</span></label>`}</div>`;
  }
  function read(container){
    return $$('.step',container).map(el=>({
      text:$('input[type=text]',el).value.trim(),done:$('input[type=checkbox]',el).checked
    })).filter(s=>s.text);
  }
  function bind(container,onMove){
    const rows=()=>$$('.step',container);
    const index=row=>rows().indexOf(row);
    let drag;
    function finish(row,from){
      const to=index(row);
      if(to!==from)onMove(from,to);
    }
    container.onpointerdown=e=>{
      if(!e.target.closest('.grip')||e.button!==0||busy)return;
      const row=e.target.closest('.step');
      e.preventDefault();
      $('.grip',row).focus({preventScroll:true});
      drag={id:e.pointerId,row,from:index(row)};
      container.setPointerCapture(e.pointerId);
      row.classList.add('lifting');
    };
    container.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const before=rows().find(el=>{
        const box=el.getBoundingClientRect();
        return el!==drag.row&&e.clientY<box.top+box.height/2;
      });
      if(drag.row.nextElementSibling!==(before||null))container.insertBefore(drag.row,before||null);
      if(e.clientY<50||e.clientY>innerHeight-50)scrollBy(0,e.clientY<50?-20:20);
    };
    container.onlostpointercapture=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const {row,from}=drag;drag=null;
      row.classList.remove('lifting');
      $('.grip',row).focus({preventScroll:true});
      finish(row,from);
    };
    container.onkeydown=e=>{
      const step=e.target.closest('.step');
      if(!step||e.isComposing)return;
      if(['ArrowUp','ArrowDown'].includes(e.key)&&(e.altKey||e.target.matches('.grip'))){
        e.preventDefault();
        const down=e.key==='ArrowDown',from=index(step),other=rows()[from+(down?1:-1)];
        if(!other||busy)return;
        if(down)other.after(step);else other.before(step);
        e.target.focus();
        finish(step,from);
      }
      if(e.key==='Enter'&&e.target.matches('input')&&!e.ctrlKey&&!e.metaKey){
        e.preventDefault();
        if(e.target.type==='checkbox')e.target.click();
        else if(e.target.value.trim())add(step);
      }
    };
  }
  function add(after){
    const list=$('#steps');
    if(after)after.insertAdjacentHTML('afterend',row());
    else list.insertAdjacentHTML('beforeend',row());
    $('input[type=text]',after?after.nextElementSibling:list.lastElementChild).focus();
  }
  function pasteList(e){
    const input=e.target;
    if(!input.matches('input[type=text]')||!e.clipboardData)return;
    const lines=e.clipboardData.getData('text/plain').split(/\r\n?|\n/).map(s=>s.trim()).filter(Boolean);
    if(lines.length<2)return;
    e.preventDefault();
    const steps=lines.map(line=>{
      const bare=line.replace(/^(?:[-*+•‣–]|\d+[.)])\s+/,'');
      const mark=/^(\[[ xX]\]|☐|☑|✓)\s+/.exec(bare);
      return {text:mark?bare.slice(mark[0].length):bare,done:!!mark&&!['[ ]','☐'].includes(mark[1])};
    });
    const step=input.closest('.step'),check=$('input[type=checkbox]',step);
    const prefix=input.value.slice(0,input.selectionStart),suffix=input.value.slice(input.selectionEnd);
    input.value=prefix+steps[0].text;
    check.checked=check.checked||steps[0].done;
    steps.at(-1).text+=suffix;
    const batch=document.createElement('template');
    batch.innerHTML=steps.slice(1).map(s=>row(s)).join('');
    const last=batch.content.lastElementChild,field=$('input[type=text]',last);
    step.after(batch.content);
    field.focus();
    const end=field.value.length-suffix.length;
    field.setSelectionRange(end,end);
    markDirty();
    motion(last,[{opacity:.35,translate:'0 -5px'},{opacity:1,translate:'0 0'}]);
    toast(steps.length+' checklist steps pasted');
  }
  function edit(){
    const list=$('#steps');
    bind(list,markDirty);
    list.onpaste=pasteList;
    $('#step').onclick=()=>add();
    list.onclick=e=>{
      const button=e.target.closest('.removeStep');
      if(!button)return;
      const item=button.closest('.step'),next=item.nextElementSibling||item.previousElementSibling;
      item.remove();markDirty();
      (next?$('input[type=text]',next):$('#step')).focus();
    };
  }
  return {row,read,edit,bind};
})();
