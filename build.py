import base64
import hashlib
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
initial = json.dumps(workspace(False, len(sample_pdf))).replace('<', r'\u003c')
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
""".replace('BUILT_ON',day()).replace('STUDY_BYTES',base64.b64encode(sample_pdf).decode()).replace('INITIAL',initial)


def data_url(name, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode((static/name).read_bytes()).decode()


# Substitute resource references before adding sample text and encoded assets.
html = html.replace('href="mark.svg"', f'href="{data_url("mark.svg", "image/svg+xml")}"')
css = css.replace('url(inter.woff2)', f'url({data_url("inter.woff2", "font/woff2")})')
for name in ('cover.svg', 'mark.svg'):
    js = js.replace(f'src="{name}"', f'src="{data_url(name, "image/svg+xml")}"')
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
source = adapter + js
digest = base64.b64encode(hashlib.sha256(source.encode()).digest()).decode()
policy = (
    "default-src 'none'; base-uri 'none'; form-action 'none'; "
    f"script-src 'sha256-{digest}' data: blob: 'wasm-unsafe-eval'; "
    "style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; "
    "worker-src blob: data:; connect-src blob: data:"
)
charset = '<meta charset="utf-8">'
html = html.replace(charset, charset + f'\n<meta http-equiv="Content-Security-Policy" content="{policy}">')
for filename in ('Inter-LICENSE.txt', 'Trix-LICENSE.txt'):
    notice = (static/filename).read_text(encoding='utf-8').replace('--', '—')
    html = html.replace('</head>', f'<!-- {notice} -->\n</head>')
html = html.replace('<!--APP-->', '<script>'+source+'</script>')
(root/'Daymark-preview.html').write_text(html, encoding='utf-8', newline='\n')
