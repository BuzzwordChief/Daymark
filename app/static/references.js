'use strict';

// Reference URLs contain stable IDs only. The visible title is resolved again
// on read so a renamed document, file, email or card keeps its links.
const References=(()=>{
  const popup=document.getElementById('references');
  let active,choices=[],selected=0;
  function lookup(href){
    if(!href)return;
    const match=/^#([\w-]+)\/(card|document|file|email)\/([^/#?]+)$/.exec(href);
    if(!match)return;
    const [,pid,kind,rawId]=match;
    let id;
    try{id=decodeURIComponent(rawId)}catch{return}
    const p=db?.projects.find(p=>p.id===pid);
    if(!p)return;
    if(kind==='card'){
      if(!/^\d+$/.test(id))return;
      const c=p.cards.find(card=>card.id===Number(id));
      if(c)return {p,c,kind,href,label:'#'+c.id+' '+c.title,open:()=>viewCard(c,p)};
    }else if(kind==='document'){
      const d=p.docs.find(doc=>String(doc.id)===id);
      if(d)return {p,d,kind,href,label:'@'+d.title,open:()=>docForm(d,false,p)};
    }else if(kind==='file'){
      const f=p.files.find(file=>String(file.id)===id);
      if(f)return {p,f,kind,href,label:'@'+f.title,open:()=>filePage(f,p)};
    }else if(kind==='email'){
      const m=db.mail.find(mail=>String(mail.id)===id&&mail.projects?.includes(p.id));
      if(m)return {p,m,kind,href,label:'@'+m.title,open:()=>mailForm(m,p)};
    }
  }
  function close(){
    if(active)active.el.removeAttribute('aria-activedescendant');
    active=null;
    popup.hidden=true;
    popup.replaceChildren();
  }
  function choose(i){
    if(!active||!choices[i])return;
    const {el,start,end}=active, {label,href}=choices[i];
    close();
    el.focus({preventScroll:true});
    const editor=el.editor;
    editor.recordUndoEntry('Insert reference');
    editor.setSelectedRange([start,end]);
    editor.insertString(label);
    const last=editor.getPosition();
    editor.setSelectedRange([start,last]);
    editor.activateAttribute('href',href);
    editor.setSelectedRange([last,last]);
    editor.deactivateAttribute('href');
    editor.insertString(' ');
  }
  function suggest(el){
    if(!el.editor||el!==document.activeElement)return close();
    const [end,right]=el.editor.getSelectedRange();
    if(end!==right)return close();
    const doc=el.editor.getDocument();
    const text=doc.toString().slice(0,end);
    const m=/(?:^|[\s(])([@#])([^\n@#]{0,60})$/.exec(text);
    if(!m||el.editor.attributeIsActive('href'))return close();
    const [_,symbol,raw]=m,term=raw.toLowerCase(),isCard=symbol==='#';
    const start=end-raw.length-1;
    // A completed chip contains its own trigger. Don't re-open the menu
    // just because the caret moved past the link's trailing space.
    if(doc.getCommonAttributesAtRange([start,start+1]).href)return close();
    const list=[];
    const projects=activeProjects();
    if(isCard){
      for(const p of projects){
        for(const c of p.cards){
          const value=c.id+' '+c.title;
          if((value+' '+p.name).toLowerCase().includes(term)){
            list.push({label:'#'+value,title:c.title,href:'#'+p.id+'/card/'+c.id,p,c,glyph:'Board',detail:p.name,updated:c.modified||0});
          }
        }
      }
    }else{
      const seenMail=new Set();
      const ordered=project&&projects.includes(project)?[project,...projects.filter(p=>p!==project)]:projects;
      const stamp=item=>item.modified||(item.date?Date.parse(item.date+'T00:00:00')||0:0);
      const detail=(p,kind)=>page<4&&p===project?kind:p.name;
      for(const p of ordered){
        for(const d of p.docs){
          if((d.title+' '+p.name).toLowerCase().includes(term)){
            list.push({label:'@'+d.title,title:d.title,href:'#'+p.id+'/document/'+encodeURIComponent(d.id),p,glyph:'Docs',detail:detail(p,'Document'),updated:stamp(d)});
          }
        }
        for(const f of p.files){
          if((f.title+' '+p.name).toLowerCase().includes(term)){
            list.push({label:'@'+f.title,title:f.title,href:'#'+p.id+'/file/'+encodeURIComponent(f.id),p,glyph:Writing.isImage(f.title)?'image':'Docs',detail:detail(p,fileKind(f.title)),updated:stamp(f)});
          }
        }
        for(const mail of db.mail){
          if(!mail.projects?.includes(p.id)||seenMail.has(mail.id))continue;
          seenMail.add(mail.id);
          if((mail.title+' '+(mail.sender||'')+' '+p.name).toLowerCase().includes(term)){
            list.push({label:'@'+mail.title,title:mail.title,href:'#'+p.id+'/email/'+encodeURIComponent(mail.id),p,glyph:'mail',detail:detail(p,'Email'),updated:stamp(mail)});
          }
        }
      }
    }
    function rank(item){
      if(String(item.c?.id)===term)return 0;
      const local=page<4&&item.p===project?0:2;
      if(term&&item.title.toLowerCase().startsWith(term))return 1+local;
      return 2+local;
    }
    choices=list.sort((a,b)=>rank(a)-rank(b)||(b.updated||0)-(a.updated||0)).slice(0,8);
    if(!choices.length)return close();
    if(active?.el!==el||active.start!==start||active.end!==end)selected=0;
    active={el,start,end};
    popup.innerHTML=`<div class="groupLabel">${isCard?'Cards':'Docs &amp; files'}</div>`+choices.map((item,i)=>
      `<button type="button" tabindex="-1" role="option" id="ref-${i}" aria-selected="${i===selected}">
        ${icon(item.glyph,16)}<span>${esc(item.label)}</span>${item.detail?`<small>${esc(item.detail)}</small>`:''}</button>`).join('');
    $$('button',popup).forEach((b,i)=>b.onclick=()=>choose(i));
    popup.hidden=false;
    el.setAttribute('aria-activedescendant','ref-'+selected);
    const caret=getSelection()?.rangeCount?getSelection().getRangeAt(0).getBoundingClientRect():null;
    const r=caret?.height?caret:el.getBoundingClientRect();
    const above=r.bottom+popup.offsetHeight+12>innerHeight&&r.top>innerHeight-r.bottom;
    popup.style.left=Math.max(8,Math.min(innerWidth-popup.offsetWidth-8,r.left))+'px';
    popup.style.top=Math.max(8,above?r.top-popup.offsetHeight-6:r.bottom+6)+'px';
  }
  document.addEventListener('keydown',e=>{
    if(!active||e.target!==active.el||e.isComposing)return;
    if(!['Escape','ArrowDown','ArrowUp','Enter','Tab'].includes(e.key))return;
    if(e.ctrlKey||e.metaKey||e.altKey){close();return}
    e.stopPropagation();e.preventDefault();
    if(e.key==='Escape')return close();
    if(e.key==='Enter'||e.key==='Tab'){
      suggest(active.el);
      return choose(selected);
    }
    const buttons=$$('button',popup);
    buttons[selected].setAttribute('aria-selected','false');
    selected=(selected+(e.key==='ArrowUp'?-1:1)+choices.length)%choices.length;
    buttons[selected].setAttribute('aria-selected','true');
    active.el.setAttribute('aria-activedescendant','ref-'+selected);
    buttons[selected].scrollIntoView({block:'nearest'});
  },true);
  popup.onmousedown=e=>e.preventDefault();
  for(const type of ['trix-change','trix-selection-change']){
    document.addEventListener(type,e=>{if(e.target===document.activeElement)suggest(e.target)});
  }
  document.addEventListener('focusout',e=>{if(active?.el===e.target)close()});
  document.addEventListener('pointerdown',e=>{if(!popup.contains(e.target))close()});
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href^="#"]');
    if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey)return;
    e.preventDefault();
    if(a.closest('trix-editor'))return;
    const item=lookup(a.getAttribute('href'));
    if(!item)return toast('This reference is no longer available.');
    item.open();
  });
  window.addEventListener('resize',close);
  window.addEventListener('scroll',close);
  return {lookup,close};
})();
