'use strict';

const DocumentBar=(()=>{
  function modeSwitch(editing){
    return `<button type="button" id="editDoc" role="switch" aria-label="Edit document" aria-checked="${editing}"
      data-hint="${editing?'Read document':'Edit document'}">${icon('eye',18)}${icon('pencil',17)}</button>`;
  }
  function bar(){
    return `<div class="docDock" role="group" aria-label="Document tools">
      <trix-toolbar id="docTools" aria-label="Text formatting"></trix-toolbar>
      <div class="docSteps">
        <button type="button" id="undoDoc" aria-label="Undo" data-hint="Undo">${icon('undo',18)}</button>
        <button type="button" id="redoDoc" aria-label="Redo" data-hint="Redo">${icon('undo',18)}</button>
      </div>
    </div>`;
  }
  // Only metadata about the timeline lives on the client. A document's
  // historical text and image references live in the same DB as the edit.
  let session=null;
  function localStep(undo){
    const native=session.editor?.editor;
    return (sheet.dirty||!(undo?session.undo:session.redo))&&
      (undo?native?.canUndo():native?.canRedo());
  }
  function refreshHistory(){
    if(!session)return;
    const {id}=session;
    const [,,undo,redo]=docVersions.find(([p,d])=>p===project.id&&d===String(id))||[];
    session.undo=undo;
    session.redo=redo;
    const back=$('#undoDoc'),forward=$('#redoDoc');
    back.disabled=!(undo||localStep(true)||sheet.dirty&&session.saved);
    forward.disabled=!(localStep(false)||redo&&!sheet.dirty);
  }
  async function step(direction){
    if(!session)return;
    const {id,editor}=session;
    const undo=direction==='undo';
    if(localStep(undo)){
      editor.focus({preventScroll:true});
      editor.editor[direction]();
      refreshHistory();
      return;
    }
    const control=$(undo?'#undoDoc':'#redoDoc');
    if(control.disabled)return;
    const origin=session;
    if(needsSave()&&!await flush())return;
    if(origin!==session||control.disabled||busy||sheet.dirty)return;
    const state=snapshot();
    sheet.inert=true;
    const ok=await commit(()=>{},{path:'/history/'+project.id+'/'+id+'/'+direction,body:'{}'});
    sheet.inert=false;
    if(!ok)return;
    paint('refresh',state);
    $(undo?'#redoDoc':'#undoDoc')?.focus({preventScroll:true});
    toast(undo?'Edit undone':'Edit restored');
  }
  function mount(id,editor){
    session={id,editor};
    $('#undoDoc').onclick=()=>step('undo');
    $('#redoDoc').onclick=()=>step('redo');
    refreshHistory();
    sheet.addEventListener('close',()=>{
      clearTimeout(session.timer);
      session=null;
    },{once:true});
  }
  function reader(doc){
    $('.trail',sheet).insertAdjacentHTML('beforeend',modeSwitch(false));
    $('#editDoc').onclick=()=>{
      const y=scrollY;
      if(openView('edit-document',doc.id,{fromReader:true}))scrollTo(0,y);
    };
  }
  document.addEventListener('keydown',e=>{
    if(!session?.editor||e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey)||!jump.hidden)return;
    const key=e.key.toLowerCase();
    if(key!=='z'&&key!=='y')return;
    if(e.target.closest('trix-toolbar,textarea')||e.target.matches('input')&&sheet.dirty)return;
    const undo=key==='z'&&!e.shiftKey;
    // Use the same undo path as the buttons for local edits and saved versions.
    e.preventDefault();
    e.stopPropagation();
    if(!e.repeat)step(undo?'undo':'redo');
  },true);
  function tools(){
    // Keep every Trix formatting command in its native group. Only the
    // history group is replaced, since our arrows also cover saved versions.
    const toolbar=$('#docTools');
    const strip=$('.trix-button-row',toolbar);
    $('.trix-button-group--history-tools',strip).remove();
    $('.trix-button-group-spacer',strip).remove();
    strip.classList.add('docFormats');
    const button=name=>$('[data-trix-attribute="'+name+'"],[data-trix-action="'+name+'"]',strip);
    const list=document.createElement('span');
    list.className='trix-button-group docLists';
    const blocks=$('.trix-button-group--block-tools',strip);
    blocks.after(list);
    for(const key of ['bullet','number','decreaseNestingLevel','increaseNestingLevel'])list.append(button(key));
    const labels={heading1:'Heading',attachFiles:'Insert image',number:'Numbered list',bullet:'Bulleted list',
      decreaseNestingLevel:'Decrease indent',increaseNestingLevel:'Increase indent'};
    for(const control of $$('.trix-button--icon',strip)){
      const key=control.dataset.trixAttribute||control.dataset.trixAction;
      const label=labels[key]||control.title;
      control.dataset.hint=label;
      control.setAttribute('aria-label',label);
      control.removeAttribute('title');
      control.tabIndex=0;
      if(key==='attachFiles')control.innerHTML=icon('image',18);
      if(key==='heading1')control.innerHTML=icon('heading1',20);
    }
    toolbar.editorElement.addEventListener('keydown',e=>{
      if(!(e.ctrlKey||e.metaKey)||e.isComposing||e.repeat)return;
      const format=e.altKey&&!e.shiftKey&&e.code==='Digit1'?'heading1':
        !e.altKey&&e.shiftKey&&e.code==='KeyX'?'strike':null;
      if(!format)return;
      e.preventDefault();
      const control=button(format);
      if(!control.disabled)control.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}));
    },true);
    toolbar.addEventListener('keydown',e=>{
      if(!['Enter',' '].includes(e.key)||!e.target.matches('.trix-button--icon'))return;
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}));
    });
  }
  function status(label,error=false){
    const output=$('#docStatus');
    output.textContent=label;
    output.parentElement.classList.toggle('failed',error);
    $('#retryDoc').hidden=$('#discardDoc').hidden=!error;
    if(error)output.scrollIntoView({block:'nearest'});
  }
  function changed(){
    const s=session;
    if(!s?.editor)return;
    s.change++;
    s.since??=Date.now();
    clearTimeout(s.timer);
    status('Saving…');
    // Save after a short pause, and periodically during continuous typing.
    s.timer=setTimeout(flush,Math.min(800,Math.max(0,5000-(Date.now()-s.since))));
    queueMicrotask(refreshHistory);
  }
  function read(s){
    const fields=Writing.read(sheet);
    const title=s.title.value.trim();
    if(!title&&!fields.body&&!fields.images.length&&!s.saved)return null;
    return {id:s.id,title:title||'Untitled document',...fields};
  }
  async function write(s){
    while(session===s&&sheet.dirty){
      clearTimeout(s.timer);
      if(busy||s.composing){
        await new Promise(resolve=>setTimeout(resolve,60));
        continue;
      }
      const value=read(s);
      const change=s.change,markup=value?.rich.body;
      const signature=JSON.stringify(value);
      if(value&&signature!==s.signature){
        const next={...value,date:iso(),modified:Date.now()};
        const files=Writing.uploads(next.images,s.saved?.images);
        const json=JSON.stringify(next);
        if(files)files.set('document',new Blob([json],{type:'application/json'}));
        let error;
        const ok=await commit(()=>{},{
          path:'/document/'+project.id+'/'+s.id,body:files||json,keepBindings:true,
          onError:message=>{error=message}
        });
        if(!ok)throw Error(error);
        const index=project.docs.findIndex(d=>d.id===s.id);
        if(index!==-1)project.docs.splice(index,1);
        project.docs.unshift(next);
        s.saved=next;
        s.signature=signature;
        s.editor.initialMarkup=markup;
        $('#deleteDoc').hidden=false;
        if(view.kind==='new-document'){
          view={...view,kind:'edit-document',id:s.id};
          // The browser may already have moved to another entry on Back.
          if(history.state?.entryNumber===entryNumber)remember();
        }
      }
      if(change===s.change){
        s.since=null;
        sheet.dirty=false;
        status(s.saved?'Saved':'');
      }
      refreshHistory();
    }
    return session===s;
  }
  function flush(){
    const s=session;
    if(!s?.editor)return Promise.resolve(true);
    if(!s.saving){
      s.saving=write(s).catch(error=>{
        clearTimeout(s.timer);
        if(s===session)status('Not saved. '+error.message,true);
        return false;
      }).finally(()=>{s.saving=null});
    }
    return s.saving;
  }
  function needsSave(){
    return !!(session?.editor&&(session.saving||sheet.dirty));
  }
  function showReader(s){
    if(!s.saved||view.extra?.fromReader){back();return}
    view={...view,kind:'document',id:s.id};
    remember();
    paint('refresh',snapshot());
  }
  async function finish(){
    const s=session;
    if(!s?.editor||s.leaving)return;
    s.leaving=true;
    if(await flush()&&s===session)showReader(s);
    s.leaving=false;
  }
  function bind(doc){
    const editor=$('trix-editor',sheet),title=$('input[name=title]',sheet);
    if(!doc)view.extra.documentId??=uid();
    mount(doc?.id??view.extra.documentId,editor);
    const s=session;
    s.title=title;
    s.change=0;
    s.saved=doc;
    sheet.editable=true;
    editor.addEventListener('trix-initialize',()=>{
      tools();
      if(!sheet.dirty)s.signature=JSON.stringify(read(s));
      refreshHistory();
    },{once:true});
    editor.addEventListener('trix-change',()=>queueMicrotask(refreshHistory));
    editor.addEventListener('compositionstart',()=>s.composing=true);
    editor.addEventListener('compositionend',()=>s.composing=false);
    // Trix measures the caption on input, but wrapping also changes when
    // the editor is resized or a phone rotates.
    const reflow=new ResizeObserver(()=>{
      const clone=$('textarea.trix-autoresize-clone',editor);
      if(clone)clone.previousElementSibling.style.height=clone.scrollHeight+'px';
    });
    reflow.observe(editor);
    sheet.addEventListener('close',()=>reflow.disconnect(),{once:true});
    $('.trail',sheet).insertAdjacentHTML('beforeend',modeSwitch(true));
    $('#editDoc').onclick=finish;
    $('#retryDoc').onclick=flush;
    $('#discardDoc').onclick=()=>{
      if(s.saving||!confirm('Discard unsaved changes and return to the last saved version?'))return;
      clearTimeout(s.timer);
      sheet.dirty=false;
      showReader(s);
    };
    $('form',sheet).onsubmit=e=>{e.preventDefault();finish()};
    $('#delete',sheet).onclick=async()=>{
      if(!confirm('Permanently delete this document and its edit history?'))return;
      if(s.saving)await s.saving;
      if(session!==s||busy)return;
      clearTimeout(s.timer);
      sheet.inert=true;
      const ok=await commit(()=>{
        project.docs=project.docs.filter(d=>d.id!==s.id);
        for(const c of project.cards)if(c.doc===s.id)c.doc='';
      });
      sheet.inert=false;
      if(!ok){if(sheet.dirty)changed();return}
      sheet.dirty=false;
      afterReturn='Document deleted';
      back();
    };
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&needsSave())flush();
  });
  return {bar,reader,bind,changed,needsSave,flush,finish};
})();
