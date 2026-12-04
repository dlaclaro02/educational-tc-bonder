import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const lab='/control/wp04/';
const files = [
  ...['lab.html','lab.css','lab.mjs','machine.mjs','plant.mjs','controllers.mjs','safety.mjs','controller_parameters.json'].map(f=>lab+f),
  '/hardware/wp02/hardware_parameters.json','/hardware/wp02/rom.mjs',
  ...['MATERIAL_AND_MODEL_PARAMETERS.json','specimen.mjs','thermal.mjs','solder.mjs','risk.mjs'].map(f=>'/models/wp03/'+f)
];
const types={html:'text/html',css:'text/css',mjs:'text/javascript',json:'application/json'};
const port=Number(process.argv[2]??8004);
createServer(async(req,res)=>{
  const route=req.url?.split('?')[0];
  if(route==='/'){res.writeHead(302,{Location:lab+'lab.html'}).end();return;}
  if(!files.includes(route)||req.method!=='GET'){res.writeHead(404).end();return;}
  try {
    const raw=await readFile(new URL('..'+route,import.meta.url));
    res.writeHead(200,{'Content-Type':types[route.split('.').at(-1)]+'; charset=utf-8'}).end(raw);
  } catch(error) {console.error(error.message);res.writeHead(500).end();}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
