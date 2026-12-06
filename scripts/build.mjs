import {readFile,mkdir,rm,writeFile,copyFile} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
const html=await readFile('worker/client.html','utf8');
const sources=await Promise.all(['worker/game.js','worker/server.js','worker/index.js'].map(p=>readFile(p,'utf8')));
const output='const HTML='+JSON.stringify(html)+';\n'+sources.map(s=>s.replace(/^import .*?;\n/gm,'')).join('\n');
await writeFile('dist/server/index.js',output);await copyFile('.openai/hosting.json','dist/.openai/hosting.json');console.log('Built multiplayer Worker');
