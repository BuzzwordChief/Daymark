'use strict';
// Rich fields keep their plain text alongside sanitized formatting, so that
// search, export and automatic previews work without the editor.
const Writing=(()=>{
  let serial=0;
  const tags=new Set('div p br h1 h2 h3 strong b i em u s del strike ol ul li blockquote pre code a'.split(' '));
  const htmlText=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const imageTypes=['.png','.apng','.jpg','.jpeg','.jfif','.gif','.webp','.avif','.bmp'];
  const isImage=name=>imageTypes.some(ext=>name.toLowerCase().endsWith(ext));
  Trix.config.input.pickFiles=insert=>{
    const picker=document.createElement('input');
    picker.type='file';
    picker.multiple=true;
    picker.accept=imageTypes.join(',');
    picker.onchange=()=>insert(picker.files);
    picker.click();
  };
  // Only an open document editor owns draft files. Keeping removed files
  // here until it closes lets Trix undo a removal before the first save.
  const drafts=new Map();
  function clearImages(){
    for(const image of drafts.values())if(image.file)URL.revokeObjectURL(image.url);
    drafts.clear();
  }
  function uploads(images=[],saved=[]){
    let data,bytes=0;
    for(const {id} of images){
      const file=drafts.get(id)?.file;
      if(!file||saved.some(image=>image.id===id))continue;
      bytes+=file.size;
      if(bytes>25*1024*1024)throw Error('Add up to 25 MiB of new images per save.');
      data??=new FormData();
      data.append(id,file,'image');
    }
    return data;
  }
  // Never reuse a pasted image URL, style or Trix payload. Reconstruct the
  // attachment from this document's own IDs and plain text captions.
  function renderImage(node,entry,mode){
    const id=node.dataset.image;
    if(!/^inline-[a-f0-9-]{32,40}$/.test(id))return '';
    const image=entry.images?.find(i=>i.id===id);
    if(!image||!isImage(image.title))return '';
    const url='/preview/'+id,caption=node.textContent,title=image.title;
    if(mode==='edit'){
      drafts.set(id,{title,url});
      const attrs={imageId:id,url,filename:title,contentType:'image',previewable:true};
      const options=htmlText(JSON.stringify({caption}));
      return `<figure data-trix-attachment="${htmlText(JSON.stringify(attrs))}" data-trix-attributes="${options}"></figure>`;
    }
    return `<figure class="docImage"><a href="${url}/${encodeURIComponent(title)}" target="_blank" rel="noopener noreferrer">
      <img src="${url}" alt="${htmlText(caption||title)}"></a>${caption?'<figcaption>'+htmlText(caption)+'</figcaption>':''}</figure>`;
  }
  function saveImage(node,images,editing){
    const {imageId:id}=JSON.parse(node.dataset.trixAttachment||'{}');
    const image=drafts.get(id);
    if(!image)return '';
    const {caption}=JSON.parse(node.dataset.trixAttributes||'{}');
    const text=editing?.id===id?editing.text:caption;
    images.set(id,{id,title:image.title});
    return `<figure data-image="${id}">${htmlText(text)}</figure>`;
  }
  function documentMarkup(editor,images=new Map()){
    // Trix commits the caption on blur. Include the pending text if the
    // autosave timer runs while the user is still in the caption field.
    const field=editor.querySelector('.attachment__caption-editor:not(.trix-autoresize-clone)');
    const editing=field&&{
      id:JSON.parse(field.closest('figure').dataset.trixAttachment).imageId,
      text:field.value.replace(/\s/g,' ').trim()
    };
    const hidden=document.getElementById(editor.getAttribute('input'));
    return clean(hidden.value,node=>saveImage(node,images,editing));
  }
  function link(value){
    try{
      const url=new URL(value);
      return ['https:','http:','mailto:'].includes(url.protocol)?url.href:'';
    }catch{return ''}
  }
  function clean(html,figure){
    if(!html)return '';
    const template=document.createElement('template');
    template.innerHTML=String(html).replaceAll('\uFFFC','');
    function walk(node,depth){
      if(node.nodeType===3)return htmlText(node.nodeValue);
      if(node.nodeType!==1||depth>60)return '';
      let tag=node.localName;
      if(tag==='figure'&&figure)return figure(node);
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
  function html(entry,key='body',legacy=false,mode='read'){
    if(entry?.rich?.[key])return clean(entry.rich[key],legacy?node=>renderImage(node,entry,mode):null);
    const raw=entry?.[key]||'';
    if(legacy&&raw)return markdown(raw);
    return htmlText(raw).replaceAll('\n','<br>');
  }
  function field(key,label,entry,placeholder='',legacy=false){
    const id='writing-'+(++serial);
    const value=html(entry,key,legacy,'edit');
    const attrs=(legacy?'toolbar="docTools" ':'')+'aria-description="Type @ for documents or # for cards" aria-label="'+htmlText(label||placeholder)+'" placeholder="'+htmlText(placeholder)+'"';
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
      if(box.closest('.documentEditor')){
        const images=new Map();
        rich[key]=documentMarkup(editor,images);
        values.images=[...images.values()];
      }else rich[key]=values[key]?clean(hidden.value):'';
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
  document.addEventListener('trix-file-accept',e=>{
    if(!e.target.closest('.documentEditor'))return e.preventDefault();
    if(isImage(e.file.name)&&e.file.size&&e.file.size<=25*1024*1024)return;
    e.preventDefault();
    toast('Use a PNG, JPEG, GIF, WebP, AVIF or BMP image up to 25 MiB.');
  });
  document.addEventListener('trix-attachment-before-toolbar',e=>{
    if(!e.target.closest('.documentEditor'))return;
    const remove=e.toolbar.querySelector('[data-trix-action="remove"]');
    remove.type='button';
    remove.className='imageRemove';
    remove.setAttribute('aria-label','Remove image');
    remove.removeAttribute('title');
    remove.dataset.hint='Remove image';
    remove.innerHTML=icon('trash',17);
    remove.onmousedown=ev=>ev.preventDefault();
    e.toolbar.replaceChildren(remove);
    queueMicrotask(()=>{
      const caption=e.target.querySelector('textarea:not(.trix-autoresize-clone)');
      if(caption)caption.setAttribute('aria-label','Image caption');
    });
  });
  document.addEventListener('trix-attachment-add',e=>{
    const a=e.attachment;
    if(!e.target.closest('.documentEditor'))return a.remove();
    const existing=drafts.get(a.getAttribute('imageId'));
    if(existing&&existing.url===a.getURL())return;
    const file=a.getFile();
    if(!file||!isImage(file.name))return a.remove();
    const id='inline-'+uid(),url=a.getPreviewURL()||URL.createObjectURL(file);
    drafts.set(id,{title:file.name,file,url});
    a.setAttributes({imageId:id,url,previewable:true});
    markDirty();
  });
  return {html,field,read,clean,isImage,uploads,clearImages,documentMarkup};
})();
