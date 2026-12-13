// Optional Node 22+ smoke test. Simulates history and the minimal DOM needed
// by the standalone preview. Browser layout, native drag and Trix need live QA.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(require('node:path').join(__dirname, '../Daymark-preview.html'), 'utf8');
const source = html.split('<script>')[1].split('</script>')[0];

const nodes = new Map(), handlers = {};
function query(sel) {
  if (sel === '#inlineCard') return null;
  if (!nodes.has(sel)) {
    nodes.set(sel, {
      children: [], value: '', dataset: {}, style: {}, innerHTML: '', className: '',
      get parentElement(){return query('main')},
      querySelector:query, querySelectorAll:()=>[],
      append(){}, addEventListener(){}, dispatchEvent(){}, replaceChildren(){},
      classList:{contains(){return false}, add(){}, remove(){}},
      setAttribute(){}, focus(){}, click(){this.onclick()}
    });
  }
  return nodes.get(sel);
}

const location = {hash:''}, states = [];
let index = -1;
const history = {
  get state(){return states[index]?.state},
  replaceState(state,_,hash){
    if (index < 0) index=0;
    states[index]={state,hash};
    location.hash=hash;
  },
  pushState(state,_,hash){
    states.splice(++index);
    this.replaceState(state,_,hash);
  },
  back(){
    assert.ok(index>0, 'Back would leave Daymark');
    location.hash=states[--index].hash;
    handlers.popstate();
  },
  forward(){
    location.hash=states[++index].hash;
    handlers.popstate();
  }
};
const context = {
  document:{body:{append(){}},addEventListener(){},querySelector:query,querySelectorAll:()=>[]},
  history,location,assert,Event,File,URL,Blob,atob,crypto,structuredClone,fetch,console,
  scrollY:0,scrollTo(x,y){context.scrollY=y},
  setImmediate,setTimeout(){},clearTimeout(){},setInterval(){},
  ResizeObserver:class{observe(){} disconnect(){}},
  addEventListener(type,fn){handlers[type]=fn}
};
context.window=context;
vm.runInNewContext(source+`
(async()=>{
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(page,6);
  assert.equal(location.hash,'#projects');
  assert.match($('.content').innerHTML,/Website Redesign/);
  assert.match($('#pins').innerHTML,/Design homepage hero/);
  go(1);
  assert.equal(($('.boardblock').innerHTML.match(/lane [a-z]+ folded/g)||[]).length,2);
  viewCard(project.cards[0]);
  assert.equal(location.hash,'#site/card/20');
  history.back();
  assert.equal(location.hash,'#site/overview');
  history.forward();
  assert.equal(location.hash,'#site/card/20');
  cancelSheet();
  assert.equal(page,1);
  await togglePin(24);
  assert.equal(db.pins[0],24);
  await togglePin(24);
  assert.ok(!db.pins.includes(24));
  toggleJump();
  assert.match($('#choices').innerHTML,/My day/);
  closeJump();
  go(0);
  query='hero';
  scrollTo(0,512);
  viewCard(project.cards[0]);
  history.back();
  assert.equal(location.hash,'#site/board');
  assert.equal(scrollY,512);
  assert.equal(query,'hero');
  history.forward();
  assert.equal(view.id,20);
  history.back();
  go(1);
  $('#editChart').click();
  assert.match($('#editarea').innerHTML,/trix-editor/);
  $('#cancelChart').click();
  cardForm();
  assert.match(sheet.innerHTML,/trix-editor/);
  checkForm();
  assert.equal((sheet.innerHTML.match(/<trix-editor/g)||[]).length,3);
  docForm();
  assert.match(sheet.innerHTML,/trix-editor/);
  closeSheet();
  await ingest([new File(['test bytes'],'Å#1.pdf')],db.projects[1]);
  assert.equal(project.id,'app');
  assert.equal(page,3);
  assert.equal(project.files[0].title,'Å#1.pdf');
  assert.equal(await (await fetch(window.previewURL(project.files[0].id))).text(),'test bytes');
  assert.equal(db.projects[0].files[0].id,'website-study');
  console.log('Navigation, filters, pins, editor mounting markup and preview upload passed');
})()
`,context).catch(e=>{ console.error(e); process.exitCode=1; });
