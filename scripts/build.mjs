// Copy only the self-contained sample. Refuse unknown output files instead of publishing them.
import {mkdir,readFile,readdir,writeFile,copyFile,lstat} from 'node:fs/promises';
const source=new URL('../demo/',import.meta.url);
const out=new URL('../dist/',import.meta.url);
const files=['index.html','app.js','style.css','team-colors.js','rules.js','search-filter.js','search.js','search.css',
  'sample.js','market.js','market.css','tools.css','share.js','squad-image.js','compare.js'];
await mkdir(out,{recursive:true});
if ((await lstat(out)).isSymbolicLink()) throw Error('dist must be a local directory');
for (const entry of await readdir(out,{withFileTypes:true})) {
  if (!entry.isFile() || !files.includes(entry.name)) throw Error('Unexpected output entry: '+entry.name);
}
for (const file of files) {
  if (file==='index.html') continue;
  await copyFile(new URL(file,source),new URL(file,out));
}
const template=await readFile(new URL('index.html',source),'utf8');
const html=template.replace(/<footer>[\s\S]*?<\/footer>/,'<footer><b id="source"></b>가상 선수 · 비공식 프로젝트</footer>')
  .replace('<script src="boot.js"></script>',
  ['sample.js','app.js','search.js'].map(file=>'<script src="'+file+'"></script>').join('\n'));
if (!html.includes('src="sample.js"') || /\.local\.|boot\.js/.test(html)) throw Error('Check public entry point');
await writeFile(new URL('index.html',out),html);
console.log('Built dist/ · '+files.length+' public files');
