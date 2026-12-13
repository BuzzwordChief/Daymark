'use strict';

// The eye previews a draft without serializing it to SQLite or remounting
// Trix. The checkmark is the only save action in the toolbar.
const DocumentBar=(()=>{
  function bar(editing){
    const eye='<path d="M2 12q4-8 10-8t10 8q-4 8-10 8T2 12Z"/><circle cx="12" cy="12" r="3.6" fill="currentColor" stroke="none"/>';
    const pen='<path d="M19 1.5 22.5 5l-2.6 2.6-3.5-3.5ZM15.4 5.2l3.5 3.5L7 20.5l-5 1.6 1.6-5Z" fill="currentColor" stroke="none"/><path d="m6 11 7-7 2 2"/>';
    const glyph=shape=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
    return `<div class="docDock" role="group" aria-label="Document tools">
      <button type="button" id="editDoc" role="switch" aria-label="Edit document" aria-checked="${editing}"
        data-hint="${editing?'Preview document':'Edit document'}">${glyph(eye)}<span></span>${glyph(pen)}</button>
      ${editing?'<trix-toolbar id="docTools" aria-label="Text formatting"></trix-toolbar>':''}
    </div>`;
  }
  function reader(doc){
    $('.formTitle',sheet).insertAdjacentHTML('beforebegin',bar(false));
    $('#editDoc').onclick=()=>{
      const y=scrollY;
      if(docForm(doc,true))scrollTo(0,y);
    };
  }
  function tools(){
    // Keep Trix's command nodes and its built-in link dialog.
    const toolbar=$('#docTools');
    const strip=$('.trix-button-row',toolbar);
    const group=document.createElement('span');
    group.className='docFormats';
    const button=name=>$('[data-trix-attribute="'+name+'"],[data-trix-action="'+name+'"]',strip);
    const title=(b,name)=>{
      b.dataset.hint=name;
      b.setAttribute('aria-label',name);
      b.removeAttribute('title');
      b.tabIndex=0;
    };
    for(const key of ['bold','italic','quote','code','href','bullet','number','attachFiles']){
      const b=button(key);
      title(b,key==='attachFiles'?'Insert image':b.title);
      if(key==='attachFiles')b.innerHTML=icon('image',18);
      group.append(b);
    }
    const undo=button('undo'),redo=button('redo');
    title(undo,'Undo');
    title(redo,'Redo');
    undo.innerHTML=icon('history',18);
    redo.innerHTML=icon('history',18);
    strip.prepend(group);
    strip.append(undo,redo);
    // Keep the less common formats available without widening the strip.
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
  function bind(){
    const toggle=$('#editDoc'),editor=$('trix-editor',sheet),title=$('input[name=title]',sheet);
    const save=$('footer button[type=submit]',sheet),dock=$('.docDock',sheet);
    save.id='saveDocument';
    save.className='';
    save.setAttribute('aria-label','Save document');
    save.dataset.hint='Save document';
    save.innerHTML=icon('check',20);
    dock.append(save);
    const preview=$('.draftPaper',sheet);
    let selection;
    function switchMode(editing){
      if(!editing){
        References.close();
        selection=editor.editor.getSelectedRange();
        const draft=Writing.read(sheet);
        preview.innerHTML=`<h2 class="draftTitle">${esc(title.value.trim()||'Untitled document')}</h2>
          <small>Draft preview</small><div class="richText readDoc">${Writing.html(draft,'body',true,'preview')}</div>`;
      }else preview.replaceChildren();
      sheet.classList.toggle('previewing',!editing);
      preview.hidden=editing;
      toggle.setAttribute('aria-checked',String(editing));
      toggle.dataset.hint=editing?'Preview document':'Edit document';
      if(editing){
        editor.focus({preventScroll:true});
        editor.editor.setSelectedRange(selection);
      }
      motion(editing?editor:preview,[{opacity:.5,translate:'0 4px'},{opacity:1,translate:'0 0'}],170);
    }
    toggle.onclick=()=>switchMode(!preview.hidden);
    title.oninvalid=()=>{if(!preview.hidden)switchMode(true)};
    editor.addEventListener('trix-initialize',tools,{once:true});
  }
  return {bar,reader,bind};
})();
