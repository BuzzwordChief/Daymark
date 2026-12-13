'use strict';
// Load the renderer and its fonts only when a PDF is opened. Both distributions
// include the worker and decoder assets, including for disconnected file:// use.
const PDFPreview=(()=>{
  // Share an in-flight load but let the next preview retry after failure.
  function cached(loader){
    let promise;
    return ()=>promise??=loader().catch(error=>{promise=null;throw error});
  }
  const bytes=encoded=>Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
  const embedded=name=>document.getElementById('embedded-'+name);
  function script(name){
    const tag=embedded(name);
    return tag?URL.createObjectURL(new Blob([bytes(tag.textContent)],{type:'text/javascript'})):'/'+name;
  }
  const engine=cached(async()=>{
    const lib=await import(script('pdf.mjs'));
    const worker=embedded('pdf.worker.mjs');
    lib.GlobalWorkerOptions.workerSrc=worker?'data:text/javascript;base64,'+worker.textContent:'/pdf.worker.mjs';
    return lib;
  });
  const resources=cached(async()=>{
    const tag=embedded('pdf-assets.json');
    if(tag)return JSON.parse(tag.textContent);
    const response=await fetch('/pdf-assets.json');
    if(!response.ok)throw Error('Could not load PDF resources');
    return response.json();
  });
  class LocalResources{
    async fetch({filename}){
      const files=await resources();
      if(!Object.hasOwn(files,filename))throw Error('Missing PDF resource');
      return bytes(files[filename]);
    }
  }
  function controls(){
    return `<section class="pdfView" aria-label="PDF preview">
      <div class="pdfTools">
        <div><button type="button" class="icon" data-dir="-1" aria-label="Previous page">${icon('back')}</button>
        <span id="pdfCount" aria-live="polite">Loading…</span>
        <button type="button" class="icon" data-dir="1" aria-label="Next page">${icon('lean')}</button></div>
        <div><button type="button" class="icon" data-zoom="-1" aria-label="Zoom out">−</button>
        <button type="button" id="pdfFit" title="Fit page width">Fit width</button>
        <button type="button" class="icon" data-zoom="1" aria-label="Zoom in">${icon('plus')}</button>
        <button type="button" class="icon" id="pdfExpand" aria-pressed="false" aria-label="Expand preview" title="Expand preview">${icon('expand',17)}</button></div>
      </div>
      <div class="pdfStage" tabindex="0" role="region" aria-label="PDF page">
        <div class="pdfNotice" role="status">Opening PDF…</div>
      </div>
    </section>`;
  }
  async function mount(file){
    const stage=$('.pdfStage'),tools=$('.pdfTools'),count=$('#pdfCount');
    let task,pdf,rendering,resizeTimer,seq=0,stopped=false;
    const controller=new AbortController();
    const settings=view.extra;
    let pageNumber=1,zoom=Math.min(3,Math.max(.5,Number(settings.zoom)||1));
    let paintedWidth=0;
    const observer=new ResizeObserver(()=>{
      clearTimeout(resizeTimer);
      if(pdf&&stage.clientWidth!==paintedWidth)resizeTimer=setTimeout(()=>paint(false),110);
    });
    sheet.addEventListener('close',()=>{
      stopped=true;seq++;
      observer.disconnect();clearTimeout(resizeTimer);
      controller.abort();
      rendering?.cancel();
      task?.destroy().catch(()=>{});
    },{once:true});
    function failed(error){
      if(stopped)return;
      observer.disconnect();clearTimeout(resizeTimer);
      stage.setAttribute('aria-busy','false');
      const note=document.createElement('p');
      note.className='pdfNotice';
      note.textContent=error.name==='PasswordException'?
        'This PDF is password protected. Download it to open it in your PDF reader.':
        'Couldn’t preview this PDF. You can still download the original file.';
      tools.hidden=true;stage.replaceChildren(note);
    }
    function sync(){
      count.textContent=`${pageNumber} / ${pdf.numPages}`;
      $('[data-dir="-1"]').disabled=pageNumber===1;
      $('[data-dir="1"]').disabled=pageNumber===pdf.numPages;
      $('[data-zoom="-1"]').disabled=zoom<=.5;
      $('[data-zoom="1"]').disabled=zoom>=3;
      $('#pdfFit').textContent=zoom===1?'Fit width':Math.round(zoom*100)+'%';
      Object.assign(settings,{pdfPage:pageNumber,zoom});
      remember();
    }
    async function paint(reset=true){
      if(stopped||!pdf)return;
      const request=++seq;
      rendering?.cancel();
      paintedWidth=stage.clientWidth;
      sync();
      stage.setAttribute('aria-busy','true');
      try{
        const page=await pdf.getPage(pageNumber);
        if(request!==seq)return;
        const original=page.getViewport({scale:1});
        const width=Math.max(150,paintedWidth-36)*zoom;
        const viewport=page.getViewport({scale:width/original.width});
        const ratio=Math.min(devicePixelRatio||1,2.5,Math.sqrt(10000000/(width*viewport.height)),8192/width,8192/viewport.height);
        const canvas=document.createElement('canvas');
        canvas.width=Math.ceil(width*ratio);
        canvas.height=Math.ceil(viewport.height*ratio);
        canvas.style.width=width+'px';
        canvas.setAttribute('aria-label',file.title+' · Page '+pageNumber+' of '+pdf.numPages);
        rendering=page.render({canvas,viewport,transform:[ratio,0,0,ratio,0,0]});
        await rendering.promise;
        if(request!==seq)return;
        stage.replaceChildren(canvas);
        if(reset)stage.scrollTo(0,0);
        stage.setAttribute('aria-busy','false');
        page.cleanup();
      }catch(error){
        if(request===seq&&error.name!=='RenderingCancelledException')failed(error);
      }
    }
    tools.inert=true;
    const expand=$('#pdfExpand');
    const toggle=()=>{
      const active=sheet.classList.toggle('expandedPDF');
      expand.setAttribute('aria-pressed',String(active));
      expand.title=active?'Exit expanded preview':'Expand preview';
      expand.setAttribute('aria-label',expand.title);
      stage.focus({preventScroll:true});
    };
    expand.onclick=toggle;
    const exit=e=>{
      if(e.key==='Escape'&&sheet.classList.contains('expandedPDF')){
        e.preventDefault();e.stopPropagation();toggle();
      }
    };
    document.addEventListener('keydown',exit,{capture:true,signal:controller.signal});
    try{
      const [lib,response]=await Promise.all([
        engine(),fetch(entryURL('download',file.id),{signal:controller.signal})
      ]);
      if(!response.ok)throw Error('File unavailable');
      const data=await response.arrayBuffer();
      if(stopped)return;
      task=lib.getDocument({data,BinaryDataFactory:LocalResources,useWorkerFetch:false,
        isEvalSupported:false,enableXfa:false,maxImageSize:32000000});
      pdf=await task.promise;
      if(stopped)return;
      pageNumber=Math.min(pdf.numPages,Math.max(1,Math.trunc(settings.pdfPage)||1));
      tools.inert=false;
      const change=by=>{
        pageNumber=Math.min(pdf.numPages,Math.max(1,pageNumber+by));paint();
      };
      $$('[data-dir]',tools).forEach(b=>b.onclick=()=>change(+b.dataset.dir));
      $$('[data-zoom]',tools).forEach(b=>b.onclick=()=>{
        zoom=Math.min(3,Math.max(.5,zoom+Number(b.dataset.zoom)*.25));paint(false);
      });
      $('#pdfFit').onclick=()=>{zoom=1;paint(false)};
      stage.onkeydown=e=>{
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
          e.preventDefault();change(e.key==='ArrowRight'?1:-1);
        }
      };
      observer.observe(stage);
      await paint();
    }catch(error){failed(error)}
  }
  return {mount,controls};
})();
