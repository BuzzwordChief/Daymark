'use strict';
// Each history entry describes one screen. Store IDs and layout here, never
// closures, message bodies, editor HTML or file bytes. Re-read records on Back.
const slugs=['board','overview','check-ins','docs','','my-day','projects'];
let afterReturn='',view=null, docsTab='All', entryNumber=0, restoring=false, chartNote=null;
const chartViews=new Set(['chart-update','edit-scope','new-scope']);
const tabNames=['All','Documents','Emails','Files'];
const defaultPage={
  card:0,'edit-card':0,'new-card':0,filter:0,settings:0,column:0,'new-column':0,
  history:1,scope:1,'chart-update':1,'new-scope':1,'edit-scope':1,rename:1,
  'check-in':2,document:3,'edit-document':3,'new-document':3,email:3,file:3,
  'new-project':6,shortcuts:6
};
const fixedLabels={
  'edit-card':'Edit card','new-card':'New card',settings:'Board settings',filter:'Filter',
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
  return {daymark:true,version:2,entryNumber,page,project:project.id,filter,query,scopeFilter,
    view,docsTab,y:scrollY,x:$('.board')?.scrollLeft||0,
    lanes:folded.has(project.id)?[...folded.get(project.id)]:null};
}
function remember(){
  history.replaceState(snapshot(),'',route());
}
function canLeave(nextKind){
  if(busy){toast('Wait for this change to finish saving.');return false}
  const leavingChart=editHills&&!chartViews.has(nextKind);
  const inline=$('#inlineCard input')?.value?.trim();
  if((sheet.dirty||inline||leavingChart&&chartChanged())&&!confirm('Discard your unsaved changes?'))return false;
  if(leavingChart){editHills=null;chartNote=null}
  return true;
}
function chartChanged(){
  return JSON.stringify(project.hills)!==JSON.stringify(editHills)||
    !!(chartNote?.note||$('#editarea trix-editor')?.textContent?.trim());
}
function changePage(index,p,scope=''){
  project=p;page=index;docsTab='All';view=null;filter=query='';scopeFilter=scope;
}
function paint(direction='next',state={}){
  closeSheet();closeJump();
  if(direction!=='refresh')$('#toast').hidden=true;
  render();
  if(view&&!drawView()){
    view=null;
    render();
    remember();
    toast('This item is no longer available.');
  }
  const boardEl=$('.board');
  if(boardEl)boardEl.scrollLeft=state.x||0;
  scrollTo(0,state.y||0);
  animateScreen(direction);
}
function visit(index,p,next,scope=''){
  if(!canLeave(next?.kind))return;
  const from=screenTitle();
  remember();
  const old=route();
  if(!next||page!==index||project.id!==p.id)changePage(index,p,scope);
  view=next?{...next,from}:null;
  if(route()!==old){
    entryNumber++;
    history.pushState(snapshot(),'',route());
  }
  paint();
  remember();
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
  const base=sameProject||kind==='shortcuts'||kind==='new-project'?page:defaultPage[kind];
  visit(base,p,{kind,id,extra});
}
function back(){
  if(!view||busy)return;
  history.back();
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
  const index=slugs.indexOf(kind);
  if(index<0||index===4||index<4&&!p)return null;
  return {p:p||db.projects[0],index,next:null,tab:index===3?tabNames.find(t=>t.toLowerCase()===id):null};
}
function loadRoute(direction='next'){
  const dest=parseRoute()||{p:db.projects[0],index:6,next:null};
  const state=history.state?.version===2?history.state:null;
  if(state){
    entryNumber=state.entryNumber;
    project=db.projects.find(p=>p.id===state.project)||dest.p;
    page=state.page;
    docsTab=state.docsTab||'All';
    filter=state.filter||'';query=state.query||'';scopeFilter=state.scopeFilter||'';
    if(state.lanes)folded.set(project.id,new Set(state.lanes));
    view=state.view;
  }else{
    // A bookmarked detail always has a parent in this tab, including on file://.
    changePage(dest.index,dest.p);
    docsTab=dest.tab||'All';
    remember();
    if(dest.next){
      view={...dest.next,from:pages[page]};
      entryNumber++;
      history.pushState(snapshot(),'',route());
    }
  }
  paint(direction,state||{});
  remember();
}
history.scrollRestoration='manual';
window.addEventListener('popstate',()=>{
  if(!db)return;
  if(restoring){restoring=false;return}
  const target=history.state;
  const delta=entryNumber-(target?.entryNumber??0);
  if(!canLeave(target?.view?.kind)){
    if(delta&&target?.version===2){restoring=true;history.go(delta)}
    else history.pushState(snapshot(),'',route());
    return;
  }
  loadRoute(delta>0?'back':'next');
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
    case 'new-document':drawDocument();break;
    case 'email':return existing(db.mail.filter(m=>m.projects.includes(project.id)),drawEmail);
    case 'file':return existing(project.files,drawFile);
    case 'check-in':
      if(id!=null)return existing(project.checks,drawCheck);
      drawCheck();break;
    case 'rename':drawProjectForm(false);break;
    case 'new-project':drawProjectForm(true);break;
    case 'settings':drawSettings();break;
    case 'column':return existing(project.columns,drawColumn);
    case 'new-column':drawColumn();break;
    case 'filter':drawFilter();break;
    case 'shortcuts':drawKeys();break;
    case 'history':drawChartHistory();break;
    case 'scope':return existing(project.hills,drawScope);
    case 'chart-update':break; // mounted inline by overview()
    case 'edit-scope':
    case 'new-scope':
      editHills??=structuredClone(project.hills);
      if(kind==='edit-scope')return existing(editHills,drawScopeForm);
      drawScopeForm();break;
    default:return false;
  }
  return true;
}
function viewCard(c,p=project){if(c)openView('card',c.id,{},p)}
function cardForm(card,mail,scope=scopeFilter){
  openView(card?'edit-card':'new-card',card?.id,{scope,mail:mail?.id});
}
function docForm(doc,edit=false,p=project){openView(doc?edit?'edit-document':'document':'new-document',doc?.id,{},p)}
function filePage(f,p=project){openView('file',f.id,{},p)}
function mailForm(m,p=project){openView('email',m.id,{},p)}
function checkForm(c=project.checks.find(c=>c.date===iso()),p=project){openView('check-in',c?.id,{},p)}
function projectForm(create){openView(create?'new-project':'rename')}
function boardSettings(){openView('settings')}
function columnForm(col){openView(col?'column':'new-column',col?.id)}
function showKeys(){openView('shortcuts')}
function chartHistory(){openView('history')}
function scopeDetails(scope){openView('scope',scope.id)}
function scopeForm(scope){
  if($('#editarea .writer'))chartNote=Writing.read($('#editarea'));
  openView(scope?'edit-scope':'new-scope',scope?.id);
}
