import base64
import json
from pathlib import Path
import sys
import zipapp

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root/'app'))
from sample import workspace, day
static = root/'app'/'static'
for name in ('trix.js','trix.css','Trix-LICENSE.txt'):
    if not (static/name).is_file():
        raise FileNotFoundError(f'Missing bundled Trix component: {name}')

zipapp.create_archive(root/'app', root/'Daymark.pyz', compressed=True,
                      filter=lambda path: '__pycache__' not in path.parts)

# The review copy runs without a server and uses only fictional data in memory.
html = (static/'index.html').read_text(encoding='utf-8')
css = (static/'style.css').read_text(encoding='utf-8')
scripts = ('writing','hill','motion','pdf-preview','navigation','app')
js = '\n'.join((static/(name+'.js')).read_text(encoding='utf-8') for name in scripts)
sample_pdf = (static/'website-study.pdf').read_bytes()
initial = json.dumps(workspace(False, len(sample_pdf)))
adapter = """
let previewData = INITIAL;
const builtOn = new Date('BUILT_ON'+'T12:00:00Z');
const today = new Date();
function alignDates(obj) {
  for (const [k,v] of Object.entries(obj)) {
    if (v && typeof v === 'object') alignDates(v);
    else if (['date','completed','due','active','archived'].includes(k) && v) {
      const offset = (new Date(v+'T12:00:00Z') - builtOn) / 86400000;
      obj[k] = new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()+offset)).toISOString().slice(0,10);
    }
  }
}
alignDates(previewData);
const localFiles=new Map();
localFiles.set('website-study',URL.createObjectURL(new Blob([Uint8Array.from(atob('STUDY_BYTES'),ch=>ch.charCodeAt(0))],{type:'application/pdf'})));
window.previewURL=id=>localFiles.get(id);
window.previewRequest=async(path,options)=>{
  if(options&&path!=='/state'){
    const [,op,kind,part]=path.split('/');
    const file=options.body, key=uid(), name=file.name;
    const target=previewData.projects.find(p=>p.id===(op==='upload'?kind:part));
    localFiles.set(key,URL.createObjectURL(new Blob([file],{type:'application/octet-stream'})));
    if(op==='upload')target.files.unshift({id:key,title:name,date:iso(),size:file.size});
    else{
      const data={id:key,title:name,sender:'Preview · original message',date:iso(),ext:kind,body:'Open the zipapp to read the full message.'};
      data.projects=[target.id];
      previewData.mail.unshift(data);
    }
  }else if(options){
    previewData=JSON.parse(options.body);
    const keep=new Set([...previewData.mail,...previewData.projects.flatMap(p=>p.files)].map(f=>f.id));
    for(const [id,url] of localFiles)if(!keep.has(id)){URL.revokeObjectURL(url);localFiles.delete(id)}
  }
  return {ok:true,json:async()=>({data:structuredClone(previewData),rev:0})};
};
""".replace('INITIAL',initial).replace('BUILT_ON',day()).replace('STUDY_BYTES',base64.b64encode(sample_pdf).decode())
html = html.replace('<link rel="stylesheet" href="/style.css">','<style>'+css+'</style>')
html = html.replace('<link rel="stylesheet" href="/trix.css">','<style>'+(static/'trix.css').read_text(encoding='utf-8')+'</style>')
html = html.replace('<script defer src="/trix.js"></script>','<script src="data:text/javascript;base64,'+base64.b64encode((static/'trix.js').read_bytes()).decode()+'"></script>')
for script in scripts:
    html = html.replace(f'<script defer src="/{script}.js"></script>', '')
html = html.replace('</body>','<!--APP--></body>')
# Inert data blobs let the file:// edition load the renderer on demand.
for name in ['pdf.mjs','pdf.worker.mjs','pdf-assets.json','PDFjs-LICENSE.txt']:
    raw = (static/name).read_bytes()
    data = raw.decode().replace('</', '<\\/') if name.endswith('.json') else base64.b64encode(raw).decode()
    html = html.replace('<!--APP-->',f'<script type="application/octet-stream" id="embedded-{name}">{data}</script><!--APP-->')
html = html.replace('<!--APP-->', '<script>'+adapter+js+'</script>')
for name in ['inter.woff2','cover.svg','mark.svg']:
    mime = 'font/woff2' if name.endswith('.woff2') else 'image/svg+xml'
    html = html.replace(name, 'data:'+mime+';base64,'+base64.b64encode((static/name).read_bytes()).decode())
html = html.replace('<head>', '<head>\n<!-- '+(static/'Inter-LICENSE.txt').read_text(encoding='utf-8')+' -->')
if (static/'Trix-LICENSE.txt').exists():
    html = html.replace('<head>', '<head>\n<!-- '+(static/'Trix-LICENSE.txt').read_text(encoding='utf-8').replace('--','—')+' -->')
(root/'Daymark-preview.html').write_text(html,encoding='utf-8')
