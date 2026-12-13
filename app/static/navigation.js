'use strict';
// Each history entry describes one screen. Store IDs and layout here, never
// closures, message bodies, editor HTML or file bytes. Re-read records on Back.
// Preserve page numbers in existing browser histories.
const slugs={0:'board',1:'overview',2:'check-ins',3:'docs',4:'global-check-ins',5:'my-day',6:'projects',7:'completed-projects'};
const pages={0:'Board',1:'Overview',2:'Check-ins',3:'Docs',4:'My check-ins',5:'My day',6:'All projects',7:'Completed projects'};
let afterReturn='',view=null, docsTab='All', entryNumber=0, restoring=false;
const tabNames=['All','Documents','Emails','Files'];
const popupRoutes=new Set(['settings','column','new-column','edit-scope','new-scope']);
const defaultPage={
  card:0,'edit-card':0,'new-card':0,settings:0,column:0,'new-column':0,
  history:1,scope:1,'chart-update':1,'new-scope':1,'edit-scope':1,rename:1,
  'global-check-in':4,'global-answer':4,'global-schedule':4,'global-new-schedule':4,
  'check-in':2,answer:2,schedule:2,'new-schedule':2,document:3,'edit-document':3,'new-document':3,email:3,file:3,
  'new-project':6,shortcuts:6
};
const fixedLabels={
  'edit-card':'Edit card','new-card':'New card',
  'chart-update':'Hill update',history:'History',scope:'Scope',column:'Edit column',
  'check-in':'Check-in','edit-document':'Edit document','new-document':'New document',
  'new-project':'New project',shortcuts:'Keyboard shortcuts'
};
function screenTitle(){
  if(!view)return pages[page];
  if(view.kind==='card')return 'Card #'+view.id;
  return fixedLabels[view.kind]||$('.formTitle',sheet)?.textContent||pages[page];
}
function route(){
  const prefix=page<4?encodeURIComponent(project.id)+'/':'';
  if(!view)return '#'+prefix+slugs[page]+(page===3&&docsTab!=='All'?'/'+docsTab.toLowerCase():'');
  const id=view.id==null?'':'/'+encodeURIComponent(view.id);
  return '#'+prefix+view.kind+id;
}
function snapshot(){
  return {daymark:true,version:2,entryNumber,page,project:project?.id,filter,query,scopeFilter,
    view,docsTab,home:page===6?Home.snapshot():undefined,y:scrollY,x:$('.board')?.scrollLeft||0,
    journal:(page===2||page===4)&&!view?{filter:$('#journalFilter')?.value,done:$('.todayDone')?.open}:undefined,
    day:page===5&&!view?{filter:$('.dayHeader input')?.value,done:$('.dayDone')?.open}:undefined,
    lanes:project&&folded.has(project.id)?[...folded.get(project.id)]:null};
}
function remember(){
  history.replaceState(snapshot(),'',route());
}
function canLeave(nextKind){
  if(busy){toast('Wait for this change to finish saving.');return false}
  const leavingChart=editHills&&nextKind!=='chart-update';
  const inline=$('#inlineCard input')?.value?.trim();
  if((sheet.dirty||inline||leavingChart&&chartChanged())&&!confirm('Discard your unsaved changes?'))return false;
  if(leavingChart)editHills=null;
  return true;
}
function chartChanged(){
  const live=$('#editarea trix-editor');
  const note=live?.editor?.getDocument().toString()??live?.textContent;
  return JSON.stringify(project.hills)!==JSON.stringify(editHills)||!!note?.trim();
}
function changePage(index,p,scope=''){
  project=p;page=index;docsTab='All';view=null;filter=query='';scopeFilter=scope;
}
function paint(direction='next',state={}){
  closeSheet();closeJump();
  if(direction!=='refresh')$('#toast').hidden=true;
  render(state.day,state.journal);
  if(view&&!drawView()){
    // An edit and its reader may both refer to a deleted item. Walk only
    // through Daymark entries, stopping at the first surviving caller.
    if(entryNumber>0){
      history.back();
      return false;
    }
    view=null;
    render();
    remember();
    toast('This item is no longer available.');
  }
  if(page===6)Home.restore(state.home);
  const boardEl=$('.board');
  if(boardEl)boardEl.scrollLeft=state.x||0;
  scrollTo(0,state.y||0);
  animateScreen(direction);
  return true;
}
function visit(index,p,next,scope=''){
  if(DocumentBar.needsSave()){
    const origin=entryNumber;
    DocumentBar.flush().then(ok=>{
      if(ok&&origin===entryNumber)visit(index,p,next,scope);
    });
    return false;
  }
  if(!canLeave(next?.kind))return false;
  const from=next?.extra?.fromReader?'document':screenTitle();
  remember();
  const old=route();
  if(!next||page!==index||project?.id!==p?.id)changePage(index,p,scope);
  view=next?{...next,from}:null;
  if(route()!==old){
    entryNumber++;
    history.pushState(snapshot(),'',route());
  }
  if(!paint())return false;
  remember();
  return true;
}
function go(index,p=project,scope=''){
  visit(index,p,null,scope);
}
function selectDocsTab(tab){
  if(tab===docsTab)return;
  remember();
  docsTab=tab;
  entryNumber++;
  history.pushState(snapshot(),'',route());
  docs($('.content'));
  animateList($('.documents'));
}
function openView(kind,id=null,extra={},p=project){
  const sameProject=page<4&&p.id===project.id;
  // Editors started via the jump menu belong to their own project tool.
  // The navigation entry still leads Back to the exact originating screen.
  const contextual=kind==='shortcuts'||(sameProject&&!['settings','new-project','new-document','new-card','new-schedule','check-in','answer'].includes(kind));
  const base=kind.startsWith('global-')?4:contextual?page:defaultPage[kind];
  return visit(base,p,{kind,id,extra});
}
function back(){
  if(!view)return;
  if(DocumentBar.needsSave()){
    DocumentBar.flush().then(ok=>{if(ok)back()});
    return;
  }
  if(!busy)history.back();
}
function parseRoute(){
  let tokens;
  try{tokens=location.hash.slice(1).split('/').map(decodeURIComponent)}
  catch{return null}
  const p=db.projects.find(p=>p.id===tokens[0]);
  if(p)tokens.shift();
  const [kind,id]=tokens;
  if(Object.hasOwn(defaultPage,kind)&&(p||defaultPage[kind]>=4)){
    return {p:p||db.projects[0],index:defaultPage[kind],next:{kind,id:id??null,extra:{}}};
  }
  const index=Number(Object.keys(slugs).find(key=>slugs[key]===kind));
  if(!Number.isInteger(index)||index<4&&!p)return null;
  return {p:p||db.projects[0],index,next:null,tab:index===3?tabNames.find(t=>t.toLowerCase()===id):null};
}
function loadRoute(direction='next'){
  const dest=parseRoute()||{p:db.projects[0],index:6,next:null};
  const state=history.state?.version===2&&Object.hasOwn(slugs,history.state.page)?history.state:null;
  if(state){
    entryNumber=state.entryNumber;
    project=db.projects.find(p=>p.id===state.project);
    // A previous history entry can belong to a deleted project. Never
    // replay its board or edit form against a different project.
    if(!project&&state.page<4){
      changePage(6,db.projects[0]);
      paint(direction);
      remember();
      return true;
    }
    project??=dest.p;
    page=state.page;
    docsTab=state.docsTab||'All';
    filter=state.filter||'';query=state.query||'';
    scopeFilter=state.scopeFilter&&project?.hills.some(h=>h.id===state.scopeFilter)?state.scopeFilter:'';
    if(state.lanes&&project&&project.id===state.project)folded.set(project.id,new Set(state.lanes));
    // Retired screens in a restored tab belong to the underlying board or home.
    view=state.view&&Object.hasOwn(defaultPage,state.view.kind)?state.view:null;
  }else{
    // A bookmarked detail always has a parent in this tab, including on file://.
    changePage(dest.index,dest.p);
    docsTab=dest.tab||'All';
    remember();
    if(dest.next){
      view={...dest.next,from:screenTitle()};
      if(!['settings','column','new-column'].includes(view.kind)){
        entryNumber++;
        history.pushState(snapshot(),'',route());
      }
    }
  }
  // Old bookmarks can still open the editor on its parent screen.
  const legacy=popupRoutes.has(view?.kind)?view:null;
  if(legacy){
    page=defaultPage[legacy.kind];
    view=page===1?{kind:'chart-update',from:pages[page]}:null;
  }
  if(!paint(direction,state||{}))return false;
  remember();
  if(legacy?.kind==='new-scope')$('#addScope').click();
  if(legacy?.kind==='edit-scope'){
    const index=editHills.findIndex(h=>String(h.id)===String(legacy.id));
    $('.scopeEditor [data-index="'+index+'"]')?.click();
  }
  if(legacy?.kind==='settings')$('#settings')?.click();
  if(legacy?.kind==='new-column')$('#addColumn')?.click();
  if(legacy?.kind==='column'){
    const col=project.columns.find(c=>String(c.id)===String(legacy.id));
    if(col)editColumn($('.lane[data-lane="'+col.id+'"] .editLane')||$('#addColumn'),col);
  }
  return true;
}
history.scrollRestoration='manual';
window.addEventListener('popstate',async()=>{
  if(!db)return;
  if(restoring){restoring=false;return}
  const target=history.state;
  const delta=entryNumber-(target?.entryNumber??0);
  const saved=!DocumentBar.needsSave()||await DocumentBar.flush();
  if(!saved||!canLeave(target?.view?.kind)){
    if(delta&&target?.version===2){restoring=true;history.go(delta)}
    else history.pushState(snapshot(),'',route());
    return;
  }
  if(!loadRoute(delta>0?'back':'next'))return;
  if(afterReturn){toast(afterReturn);afterReturn=''}
});

// Dispatch every nested screen through the same route, whether it came
// from a tile, a quick-menu result, a keyboard shortcut or a linked item.
function drawView(){
  const {kind,id,extra={}}=view;
  const lookup=items=>items.find(item=>String(item.id)===String(id));
  const existing=(items,draw)=>{
    const item=lookup(items);
    if(!item)return false;
    draw(item);
    return true;
  };
  switch(kind){
    case 'card':return existing(project.cards,drawCard);
    case 'edit-card':return existing(project.cards,card=>drawCardForm(card));
    case 'new-card':drawCardForm(null,db.mail.find(m=>m.id===extra.mail),extra.scope||'');break;
    case 'document':return existing(project.docs,doc=>drawDocument(doc));
    case 'edit-document':return existing(project.docs,doc=>drawDocument(doc,true));
    case 'new-document':{
      // Forward can revisit the original draft entry if Back saved it.
      const saved=project.docs.find(d=>d.id===extra.documentId);
      if(saved)view={...view,kind:'edit-document',id:saved.id};
      drawDocument(saved,true);
      break;
    }
    case 'email':return existing(db.mail.filter(m=>m.projects.includes(project.id)),drawEmail);
    case 'file':return existing(project.files,drawFile);
    case 'global-check-in':case 'global-answer':case 'global-schedule':case 'global-new-schedule':
    case 'check-in':case 'answer':case 'schedule':case 'new-schedule':
      return Checkins.draw(kind,id);
    case 'rename':drawProjectForm(false);break;
    case 'new-project':drawProjectForm(true);break;
    case 'shortcuts':drawKeys();break;
    case 'history':drawChartHistory();break;
    case 'scope':return existing(project.hills,drawScope);
    case 'chart-update':break; // mounted inline by overview()
    default:return false;
  }
  return true;
}
function viewCard(c,p=project){if(c)openView('card',c.id,{},p)}
function cardForm(card,mail,scope=scopeFilter){
  return openView(card?'edit-card':'new-card',card?.id,{scope,mail:mail?.id});
}
function docForm(doc,edit=false,p=project){return openView(doc?edit?'edit-document':'document':'new-document',doc?.id,{},p)}
function filePage(f,p=project){openView('file',f.id,{},p)}
function mailForm(m,p=project){openView('email',m.id,{},p)}
function checkForm(c,p=project){Checkins.open(p,c)}
function projectForm(create){
  openView(create?'new-project':'rename');
}
function boardAction(selector){
  if((page===0&&!view)||visit(0,project,null))$(selector)?.click();
}
function showKeys(){openView('shortcuts')}
function chartHistory(){openView('history')}
function scopeDetails(scope){openView('scope',scope.id)}
