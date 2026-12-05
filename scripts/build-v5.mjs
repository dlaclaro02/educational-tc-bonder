import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root = new URL('../',import.meta.url);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=path=>readFile(new URL(path,root),'utf8');
const sourceDir='simulator/src/v5/';
const entry=sourceDir+'dashboard.mjs';
const original='baseline/TC_Bonder_3D_Learn_v0_4_7.html';

// Compile the local ES module graph to independent lexical wrappers for file:// and Blob Workers.
async function moduleBundle(start) {
  const ordered=[], seen=new Map();
  async function visit(path) {
    if(seen.has(path))return seen.get(path);
    const prefix='module'+seen.size;seen.set(path,prefix);
    let source=await read(path);
    const imports=[...source.matchAll(/^import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];?\r?$/gm)];
    for(const [line,names,specifier] of imports){
      if(!specifier.startsWith('.'))throw new Error('Expected a local module in '+path);
      const url=new URL(specifier,new URL(path,root));
      const dependency=await visit(url.href.slice(root.href.length));
      source=source.replace(line,'const {'+names.replaceAll(/\s+as\s+/g,':')+'}='+dependency+';');
    }
    if(/^import\s/m.test(source))throw new Error('Unrecognized import in '+path);
    const exported=[];
    source=source.replace(/^export (const|function) (\w+)/gm,(_,type,name)=>{
      exported.push(name);return type+' '+name;
    }).replace(/^export \{([^}]+)\};?$/gm,(_,names)=>{
      exported.push(...names.split(',').map(x=>x.trim()));return '';
    });
    if(/^export\s/m.test(source))throw new Error('Unrecognized export in '+path);
    ordered.push('const '+prefix+'=(()=>{\n'+source+'\nreturn {'+exported.join(',')+'};\n})();');
    return prefix;
  }
  const main=await visit(start);
  return {source:ordered.join('\n')+'\nreturn '+main+';',paths:[...seen.keys()]};
}
export async function buildV5(destination=new URL('../simulator/dist/v5/',import.meta.url), revised=false) {
  const paths={
    hardware:'hardware/wp02/hardware_parameters.json',
    specimen:'models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json',
    controller:'control/wp04/controller_parameters.json'
  };
  if(revised)paths.candidateHardware='validation/wp075/hardware_candidate.json';
  const [baseline,three,license,ui,css,bridge,bundle,manifest]=await Promise.all([
    read(original),read('simulator/assets/three/three.min.js'),read('simulator/assets/three/LICENSE'),read(sourceDir+'dashboard.html'),
    read(sourceDir+'dashboard.css'),read(sourceDir+'learn-bridge.js'),moduleBundle(entry),read('baseline/manifest.json')]);
  const expected=JSON.parse(manifest).items.find(item=>item.tracked_path===original).sha256;
  if(sha(baseline)!==expected||sha(three)!=='ec0a84377f1dce9d55b98f04ac7057376fa5371c33ab1cd907b85ae5f18fab7e')
    throw new Error('Simulator source or Three.js checksum mismatch');
  const config={hashes:{baseline:expected}};
  for(const [key,path] of Object.entries(paths)){
    const bytes=await read(path);config[key]=JSON.parse(bytes);config.hashes[key]=sha(bytes);
  }
  config.hashes.modules=sha((await Promise.all(bundle.paths.map(read))).join('\n'));
  const js='globalThis.TCB5_CONFIG='+JSON.stringify(config).replaceAll('<','\\u003c')+';\nvar TCB5=(()=>{\n'+bundle.source+'\n})();';
  if(/<\/script/i.test(js+three+bridge))throw new Error('Unexpected inline script terminator');
  const boot='window.addEventListener(\'DOMContentLoaded\',loadThree);';
  if(!baseline.includes(boot)||!baseline.includes('<script>'))throw new Error('Baseline adapter insertion points');
  const out=baseline.replace(/<title>[\s\S]*?<\/title>/,'<title>Educational TC Bonder Simulator v5.0</title>')
    .replace('</head>',()=>'<style>\n'+css+'\n</style>\n</head>')
    .replace('<script>',()=>ui+'\n<script>\n'+three+'\n</script>\n<script id="v5-bundle">\n'+js+'\n</script>\n<script>')
    .replace(boot,()=>bridge+"\nwindow.addEventListener('DOMContentLoaded',boot);")
    .replaceAll('4× Demo','40× Demo').replaceAll('4× demo','40× demo')
    .replace('LITERATURE-GROUNDED WORKSTATION · v4.7','VIRTUAL TC BONDER · v5.0')
    .replace('NOT YIELD / PROCESS WINDOW','EDUCATIONAL MODEL · WP02–WP05')
    .replace('const preferLocal=false;','const preferLocal=true;');
  await mkdir(destination,{recursive:true});
  const output=new URL(revised?'TC_Bonder_Simulator_v5_0_Revised.html':'TC_Bonder_Simulator_v5_0.html',destination);
  await Promise.all([writeFile(output,out),writeFile(new URL('THREE-LICENSE.txt',destination),license)]);
  return output;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(fileURLToPath(await buildV5(undefined,process.argv.includes('--revised'))));
