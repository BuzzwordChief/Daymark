'use strict';
// Rich fields keep their plain text alongside sanitized formatting, so that
// search, export and automatic previews work without the editor.
const Writing=(()=>{
  let serial=0;
  const tags=new Set('div p br h1 h2 h3 strong b i em u s del strike ol ul li blockquote pre code a'.split(' '));
  const htmlText=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  function link(value){
    try{
      const url=new URL(value);
      return ['https:','http:','mailto:'].includes(url.protocol)?url.href:'';
    }catch{return ''}
  }
  function clean(html){
    if(!html)return '';
    const template=document.createElement('template');
    template.innerHTML=String(html).replaceAll('\uFFFC','');
    function walk(node,depth){
      if(node.nodeType===3)return htmlText(node.nodeValue);
      if(node.nodeType!==1||depth>60)return '';
      let tag=node.localName;
      if(['script','style','iframe','svg','object','template','math','noscript'].includes(tag))return '';
      const inner=Array.from(node.childNodes,n=>walk(n,depth+1)).join('');
      if(!tags.has(tag))return inner;
      if(tag==='a'){
        const href=node.getAttribute('href');
        const ref=References.lookup(href);
        if(ref)return '<a href="'+htmlText(href)+'">'+htmlText(ref.label)+'</a>';
        const url=link(href);
        return url?'<a rel="noopener noreferrer" target="_blank" href="'+htmlText(url)+'">'+inner+'</a>':inner;
      }
      if(tag==='br')return '<br>';
      if(tag==='b')tag='strong';
      if(tag==='i')tag='em';
      // Older Daymark builds stored <s>. Trix imports strikethrough as <del>.
      if(tag==='strike'||tag==='s')tag='del';
      return '<'+tag+'>'+inner+'</'+tag+'>';
    }
    return Array.from(template.content.childNodes,n=>walk(n,0)).join('');
  }
  function html(entry,key='body',legacy=false){
    if(entry?.rich?.[key])return clean(entry.rich[key]);
    const raw=entry?.[key]||'';
    if(legacy&&raw)return markdown(raw);
    return htmlText(raw).replaceAll('\n','<br>');
  }
  function field(key,label,entry,placeholder='',legacy=false){
    const id='writing-'+(++serial);
    const value=html(entry,key,legacy);
    const attrs='aria-description="Type @ for projects or # for cards" aria-label="'+htmlText(label||placeholder)+'" placeholder="'+htmlText(placeholder)+'"';
    const control='<input type="hidden" id="'+id+'" value="'+htmlText(value)+'"><trix-editor class="richText" input="'+id+'" '+attrs+'></trix-editor>';
    return '<div class="writer" data-field="'+key+'">'+(label?'<b>'+htmlText(label)+'</b>':'')+'<div class="paper">'+control+'</div></div>';
  }
  function read(root){
    const values={},rich={};
    for(const box of root.querySelectorAll('.writer')){
      const editor=box.querySelector('.richText'), key=box.dataset.field;
      const hidden=box.querySelector('input[type=hidden]');
      if(!editor.editor)throw Error('Editor is still loading.');
      // A shortcut can submit in the frame before Trix updates its hidden input.
      editor.editorController?.render();
      const text=editor.editor.getDocument().toString();
      values[key]=text.replaceAll('\uFFFC','').trim();
      rich[key]=values[key]?clean(hidden.value):'';
    }
    if(Object.keys(rich).length)values.rich=rich;
    return values;
  }
  // Trix imports HTML images separately from pasted files. Clean the inert
  // fragment before Trix can materialize attachments or request their URLs.
  document.addEventListener('trix-before-paste',({paste})=>{
    if(paste.type==='text/html')paste.html=clean(paste.html);
    if(paste.type==='text/plain')paste.string=paste.string.replaceAll('\uFFFC','');
  });
  document.addEventListener('trix-file-accept',e=>e.preventDefault());
  document.addEventListener('trix-attachment-add',e=>e.attachment.remove());
  return {html,field,read,clean};
})();
