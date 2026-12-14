'use strict';

// Clips keep small, high-frequency project facts (cost centers, IDs, addresses,
// email snippets) right on the project overview with one-click copy and optional
// links back to the email, document, file or card they came from.
const Clips=(()=>{
  const PREVIEW_LIMIT=6;
  const prompt=document.getElementById('clipPrompt');
  const expandedProjects=new Set();
  let pending=null,debounceTimer=null;

  function resolveSource(source,p=project){
    if(!source||!p)return null;
    const id=String(source.id);
    if(source.kind==='email'){
      const m=db.mail.find(item=>String(item.id)===id&&item.projects?.includes(p.id));
      return m&&{title:m.title,glyph:'mail',open:()=>mailForm(m,p)};
    }
    if(source.kind==='document'){
      const d=p.docs.find(item=>String(item.id)===id);
      return d&&{title:d.title,glyph:'Docs',open:()=>docForm(d,false,p)};
    }
    if(source.kind==='file'){
      const f=p.files.find(item=>String(item.id)===id);
      return f&&{title:f.title,glyph:Writing.isImage(f.title)?'image':'Docs',open:()=>filePage(f,p)};
    }
    if(source.kind==='card'){
      const c=p.cards.find(item=>String(item.id)===id);
      return c&&{title:'#'+c.id+' '+c.title,glyph:'Board',open:()=>viewCard(c,p)};
    }
    return null;
  }

  function hidePrompt(){
    clearTimeout(debounceTimer);
    if(QuickEdit.active&&prompt.getAttribute('aria-expanded')==='true')return;
    pending=null;
    prompt.hidden=true;
    prompt.replaceChildren();
  }

  async function copy(clip,button){
    let ok=false;
    try{
      if(navigator.clipboard?.writeText){
        await navigator.clipboard.writeText(clip.text);
        ok=true;
      }
    }catch{}
    if(!ok){
      const helper=document.createElement('textarea');
      helper.value=clip.text;
      helper.setAttribute('readonly','');
      helper.style.cssText='position:fixed;opacity:0;pointer-events:none';
      document.body.append(helper);
      helper.select();
      try{ok=document.execCommand('copy')}catch{}
      helper.remove();
    }
    if(!ok)return toast('Could not copy to clipboard.');
    if(button){
      clearTimeout(button._copyTimer);
      button.classList.add('copied');
      button.innerHTML=icon('check',15);
      button._copyTimer=setTimeout(()=>{
        button.classList.remove('copied');
        if(button.isConnected)button.innerHTML=icon('copy',15);
      },1400);
    }
    toast(clip.label?'Copied '+clip.label:'Copied to clipboard');
  }

  function edit(anchor,clip=null,draft=null){
    const source=clip?.source||draft?.source||null;
    const resolved=resolveSource(source);
    const fromSelection=!!draft?.fromSelection;
    QuickEdit.open(anchor,{
      title:clip?'Edit clip':'Save clip',
      action:clip?'Save changes':'Save clip',
      fields:(resolved?`<div class="clipOrigin">${icon(resolved.glyph,14)}<span>From ${esc(resolved.title)}</span></div>`:'')+
        field('label','Label (optional)',clip?.label??draft?.label??'','maxlength="120" autocomplete="off" placeholder="e.g. Kostenträger, Contract ID"')+
        `<label>Clip<textarea name="text" required maxlength="5000" rows="3" placeholder="Paste or type a number, code, address or snippet…">${esc(clip?.text??draft?.text??'')}</textarea></label>`+
        (fromSelection?'<small class="clipHelp">Press Enter to save right away, or add a label first.</small>':''),
      onClose:()=>{
        if(fromSelection){
          pending=null;
          prompt.hidden=true;
          prompt.replaceChildren();
        }
      },
      submit:async({label='',text=''},fail)=>{
        const cleanLabel=label.trim().slice(0,120);
        const cleanText=text.trim().slice(0,5000);
        if(!cleanText)return fail('Enter text for this clip.');
        const onOverview=page===1&&!view;
        const id=clip?.id||uid();
        const entry={
          id,label:cleanLabel,text:cleanText,
          date:clip?.date||iso(),modified:Date.now(),
          ...(source?{source}:{})
        };
        const ok=await commit(()=>{
          project.clips??=[];
          if(clip)Object.assign(clip,entry);
          else project.clips.unshift(entry);
        },{keepBindings:!onOverview,onError:fail});
        if(!ok)return;
        draft?.clearSelection?.();
        QuickEdit.close();
        if(onOverview){
          refreshAfterEdit(`[data-clip="${id}"] .copyClip`);
          toast(clip?'Clip updated':'Clip saved');
        }else{
          toast('Clip saved to '+project.name+' · Overview');
        }
      },
      remove:clip&&async function(fail){
        if(!confirm('Remove this clip?'))return;
        const ok=await commit(()=>{
          project.clips=project.clips.filter(item=>item!==clip);
        },{onError:fail});
        if(!ok)return;
        QuickEdit.close();
        refreshAfterEdit('#addClip');
        toast('Clip removed');
      }
    });
  }

  function cardHTML(clip){
    const src=resolveSource(clip.source);
    return `<article class="clipCard" data-clip="${esc(clip.id)}">
      <div class="clipHead">
        ${clip.label?`<b class="clipLabel">${esc(clip.label)}</b>`:`<span class="clipBadge" aria-hidden="true">${icon('clip',14)}</span>`}
        <div class="clipActions">
          <button type="button" class="icon copyClip" aria-label="Copy ${esc(clip.label||'clip')}" data-hint="Copy">${icon('copy',15)}</button>
          <button type="button" class="icon editClip" aria-label="Edit ${esc(clip.label||'clip')}" data-hint="Edit clip" aria-haspopup="dialog" aria-expanded="false">${icon('pencil',14)}</button>
        </div>
      </div>
      <p class="clipValue">${esc(clip.text)}</p>
      ${src?`<button type="button" class="clipSource" data-hint="Open source">${icon(src.glyph,13)}<span>${esc(src.title)}</span></button>`:''}
    </article>`;
  }

  function sectionHTML(){
    const clips=project.clips||[];
    if(!clips.length){
      return `<section class="clipsblock emptyClips">
        <div class="between">
          <div class="clipsIntro">${icon('clip',17)}<h2>Clips</h2><span>Save cost centers, IDs, addresses or snippets for quick access.</span></div>
          <button type="button" class="link" id="addClip" aria-haspopup="dialog" aria-expanded="false">${icon('plus',16)}Add clip</button>
        </div>
      </section>`;
    }
    const expanded=expandedProjects.has(project.id);
    const visible=expanded?clips:clips.slice(0,PREVIEW_LIMIT);
    return `<section class="clipsblock">
      <div class="between sectionhead">
        <div class="heading"><h2>Clips</h2><span>${clips.length}</span></div>
        <div class="actions">${control('addClip','Add clip','plus','round')}</div>
      </div>
      <div class="clipsGrid">${visible.map(cardHTML).join('')}</div>
      ${clips.length>PREVIEW_LIMIT?`<button type="button" class="link" id="toggleClips">${expanded?'Show fewer clips':'Show all '+clips.length+' clips'}</button>`:''}
    </section>`;
  }

  function bindOverview(el){
    const add=$('#addClip',el);
    if(add)add.onclick=e=>edit(e.currentTarget);
    const toggle=$('#toggleClips',el);
    if(toggle)toggle.onclick=()=>{
      if(expandedProjects.has(project.id))expandedProjects.delete(project.id);
      else expandedProjects.add(project.id);
      paint('refresh',snapshot());
    };
    const clips=project.clips||[];
    $$('.clipCard',el).forEach(node=>{
      const clip=clips.find(item=>item.id===node.dataset.clip);
      if(!clip)return;
      const copyBtn=$('.copyClip',node);
      copyBtn.onclick=()=>copy(clip,copyBtn);
      $('.editClip',node).onclick=e=>edit(e.currentTarget,clip);
      const val=$('.clipValue',node);
      val.onclick=()=>{
        if(getSelection()?.toString())return;
        if(val.scrollHeight>val.clientHeight+1||val.classList.contains('expanded'))val.classList.toggle('expanded');
      };
      const srcBtn=$('.clipSource',node);
      if(srcBtn){
        const src=resolveSource(clip.source);
        if(src)srcBtn.onclick=src.open;
      }
    });
  }

  function open(clip,p=project){
    const list=p.clips||[];
    if(list.indexOf(clip)>=PREVIEW_LIMIT)expandedProjects.add(p.id);
    if(page!==1||project!==p||view)go(1,p);
    requestAnimationFrame(()=>{
      const node=$(`.clipCard[data-clip="${CSS.escape(clip.id)}"]`);
      if(!node)return;
      node.scrollIntoView({block:'center',behavior:reduced()?'instant':'smooth'});
      motion(node,[{scale:.97,boxShadow:'0 0 0 3px var(--green)'},{scale:1,boxShadow:'0 0 0 0 transparent'}],520);
      $('.copyClip',node)?.focus({preventScroll:true});
    });
  }

  function showPrompt(text,rect,source,clearSelection){
    if(QuickEdit.active||busy||!project||page>=4)return;
    pending={text:text.slice(0,5000),source,fromSelection:true,clearSelection};
    prompt.innerHTML=`${icon('clip',15)}<span>Save clip</span>`;
    prompt.setAttribute('aria-haspopup','dialog');
    prompt.setAttribute('aria-expanded','false');
    prompt.hidden=false;
    const w=prompt.offsetWidth,h=prompt.offsetHeight;
    const left=Math.max(8,Math.min(innerWidth-w-8,rect.left+(rect.width-w)/2));
    const above=rect.top-h-8;
    const top=above>=8?above:Math.min(innerHeight-h-8,rect.bottom+8);
    prompt.style.left=left+'px';
    prompt.style.top=Math.max(8,top)+'px';
  }

  function readParentSelection(){
    if(QuickEdit.active||!sheet.open||!view||page>=4)return hidePrompt();
    const kind=view.kind;
    if(!['email','document','card'].includes(kind))return hidePrompt();
    const sel=document.getSelection();
    if(!sel||sel.isCollapsed||!sel.rangeCount)return hidePrompt();
    const anchorEl=sel.anchorNode?.nodeType===3?sel.anchorNode.parentElement:sel.anchorNode;
    const focusEl=sel.focusNode?.nodeType===3?sel.focusNode.parentElement:sel.focusNode;
    if(!anchorEl||!focusEl)return hidePrompt();
    if(anchorEl.closest('input,textarea,trix-editor,[contenteditable],#quickEdit,#clipPrompt'))return hidePrompt();
    const allowed=kind==='document'?'.readDoc':kind==='card'?'.detail .richText,.detail .subject,.tasklist':'.mailPage .prose';
    if(!anchorEl.closest(allowed)||!focusEl.closest(allowed))return hidePrompt();
    const text=sel.toString().trim();
    if(!text)return hidePrompt();
    const rect=sel.getRangeAt(0).getBoundingClientRect();
    if(!rect.width&&!rect.height)return hidePrompt();
    showPrompt(text,rect,{kind,id:String(view.id)},()=>document.getSelection()?.removeAllRanges());
  }

  function attachFrame(frame,source){
    if(!frame)return;
    let events=null;
    const bind=()=>{
      events?.abort();
      let doc;
      try{doc=frame.contentDocument}catch{return}
      if(!doc)return;
      events=new AbortController();
      const {signal}=events;
      const check=()=>{
        if(QuickEdit.active||!frame.isConnected)return;
        const sel=doc.getSelection();
        if(!sel||sel.isCollapsed||!sel.rangeCount)return hidePrompt();
        const text=sel.toString().trim();
        if(!text)return hidePrompt();
        const r=sel.getRangeAt(0).getBoundingClientRect();
        if(!r.width&&!r.height)return hidePrompt();
        const fr=frame.getBoundingClientRect();
        if(r.bottom<0||r.top>fr.height||r.right<0||r.left>fr.width)return hidePrompt();
        showPrompt(
          text,
          {
            left:fr.left+Math.max(0,r.left),
            top:fr.top+Math.max(0,r.top),
            bottom:fr.top+Math.min(fr.height,r.bottom),
            width:Math.min(r.width,fr.width)
          },
          source,
          ()=>doc.getSelection()?.removeAllRanges()
        );
      };
      doc.addEventListener('mouseup',check,{signal});
      doc.addEventListener('keyup',check,{signal});
      doc.addEventListener('selectionchange',()=>{
        const sel=doc.getSelection();
        if(!sel||sel.isCollapsed)return hidePrompt();
        clearTimeout(debounceTimer);
        debounceTimer=setTimeout(check,140);
      },{signal});
      doc.addEventListener('scroll',hidePrompt,{signal,capture:true});
    };
    frame.addEventListener('load',bind);
    sheet.addEventListener('close',()=>events?.abort(),{once:true});
  }

  prompt.onmousedown=e=>e.preventDefault();
  prompt.onclick=()=>{
    if(!pending)return;
    const draft=pending;
    edit(prompt,null,draft);
  };
  document.addEventListener('mouseup',e=>{
    if(prompt.contains(e.target)||e.target.closest('#quickEdit'))return;
    readParentSelection();
  });
  document.addEventListener('keyup',e=>{
    if(e.target.closest('input,textarea,trix-editor,[contenteditable],#quickEdit'))return;
    readParentSelection();
  });
  document.addEventListener('selectionchange',()=>{
    if(!sheet.open||QuickEdit.active)return;
    const sel=document.getSelection();
    if(!sel||sel.isCollapsed)return hidePrompt();
    clearTimeout(debounceTimer);
    debounceTimer=setTimeout(readParentSelection,140);
  });
  document.addEventListener('pointerdown',e=>{
    if(!prompt.hidden&&!prompt.contains(e.target)&&!e.target.closest('#quickEdit'))hidePrompt();
  });
  window.addEventListener('scroll',hidePrompt,{capture:true});
  window.addEventListener('resize',hidePrompt);

  return {sectionHTML,bindOverview,edit,copy,open,attachFrame,hidePrompt,resolveSource};
})();
