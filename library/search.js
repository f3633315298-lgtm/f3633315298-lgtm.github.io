const el = id => document.getElementById(id);
const query = el('q'), subject = el('subject'), results = el('results');
const params = new URLSearchParams(location.search);
const size = 24;
const ml = 'AI学习资料/01_机器学习';
const requestedPage = Number(params.get('page'));
let page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
let catalog = [];
query.value = params.get('q') || '';
el('online').checked = params.get('online') === '1';

const parentOf = path => path.split('/').slice(0,-1).join('/');
const nameOf = path => path.split('/').pop();
const localRoute = (key,path) => '#'+key+'='+encodeURIComponent(path);
function navigationFolder(path){
 if(path === ml+'/00_全册讲解与阅读顺序/国内高校配套资料.html') return ml+'/国内高校教材与讲义';
 if(path === ml+'/00_先读整本教材_再按章节补充.html') return ml+'/00_主教材与成册讲义';
 return parentOf(path);
}
function node(tag,label,cls){
 const n=document.createElement(tag); if(label)n.textContent=label; if(cls)n.className=cls; return n;
}
function link(label,url){
 const a=node('a',label); a.href=url; return a;
}
function destination(entry){return [entry[2],entry[4]];}
function row(entry){
 const [path,group]=entry,[url,action]=destination(entry);
 const a=link('',url);a.className='entry entry-link';
 const info=node('div');info.append(node('h2',entry[3]===3?action:nameOf(path)),node('p',entry[3]===3?'关联索引名 · '+nameOf(path):(parentOf(path).split('/').join(' / ')||group),'path'));
 a.append(info,node('span',entry[3]===3?'打开公开资料':action,'entry-action'));return a;
}
function folderRow(path,count){
 const a=link('',localRoute('folder',path));a.className='entry entry-link';
 a.append(node('h2',nameOf(path)),node('span',count+' 项 · 打开目录','entry-action'));return a;
}
function detailHeader(title){
 const bar=node('nav',null,'detail-nav');
 const back=link('返回搜索结果',location.pathname+location.search);
 back.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();location.hash='';}};
 bar.append(back,link('按目录浏览',localRoute('folder','')));
 results.append(bar,node('h2',title,'detail-title'));
}
function drawFolder(folder){
 detailHeader(folder||'全部资料目录');
 const prefix=folder?folder+'/':'', branches=new Map(), files=[];
 for(const entry of catalog){
   if(!entry[0].startsWith(prefix))continue;
   const rel=entry[0].slice(prefix.length), slash=rel.indexOf('/');
   if(slash<0){files.push(entry);continue;}
   const sub=prefix+rel.slice(0,slash);
   branches.set(sub,(branches.get(sub)||0)+1);
 }
 if(folder)results.append(link('上一级目录',localRoute('folder',parentOf(folder))));
 for(const [path,count] of branches)results.append(folderRow(path,count));
 for(const entry of files)results.append(row(entry));
 if(!branches.size&&!files.length)results.append(node('p','此目录暂无可列出的其他条目。'));
}
function drawItem(path){
 const entry=catalog.find(r=>r[0]===path);
 detailHeader(entry?nameOf(path):'条目未找到');
 if(entry)results.append(row(entry));
}
function distinctResults(matches){
  const seen=new Set(), ordered=[];
  for(const entry of [...matches].sort((a,b)=>(a[3]===3)-(b[3]===3))){
    if(seen.has(entry[2]))continue;
    seen.add(entry[2]);ordered.push(entry);
  }
  return ordered;
}
function draw(){
 results.replaceChildren();
 const hash=new URLSearchParams(location.hash.slice(1));
 const detail=hash.has('folder')||hash.has('item');
 for(const n of [document.querySelector('.tools'),el('online-label'),el('status'),el('guide-search'),document.querySelector('.pager')])n.hidden=detail;
 if(hash.has('folder'))return drawFolder(hash.get('folder'));
 if(hash.has('item'))return drawItem(hash.get('item'));
 const term = query.value.trim();
 const guideSearch = el('guide-search');
 guideSearch.hidden = !term;
 if (term) {
   const guideUrl = new URL('/core/sequence/', location.origin);
   guideUrl.searchParams.set('q', term);
   guideSearch.querySelector('a').href = guideUrl.href;
 }
 const words=term.toLowerCase().split(/\s+/).filter(Boolean);
 const matches=catalog.filter(([path,group,url,kind,action,filename=''])=>(!subject.value||group===subject.value)&&(!el('online').checked||kind===1)&&words.every(w=>path.toLowerCase().includes(w)||filename.toLowerCase().includes(w)||(kind===3 && action.toLowerCase().includes(w))||(w==='换元积分' && /substitution/i.test(path) && !/power series/i.test(path))));
 const rows=distinctResults(matches);
 const pages=Math.max(1,Math.ceil(rows.length/size));page=Math.min(page,pages);
 for(const entry of rows.slice((page-1)*size,page*size))results.append(row(entry));
 el('status').textContent=rows.length?'找到 '+rows.length.toLocaleString('zh-CN')+' 个公开入口（匹配 '+matches.length.toLocaleString('zh-CN')+' 个索引名称）':'没有匹配条目。试试缩短关键词或清除筛选。';
 document.querySelector('.pager').hidden=pages<=1;
 el('page').textContent=page+' / '+pages;el('prev').disabled=page===1;el('next').disabled=page===pages;
 const u=new URL(location.href);
 for(const [k,v] of [['page',page>1?String(page):''],['q',query.value.trim()],['subject',subject.value],['online',el('online').checked?'1':'']]){if(v)u.searchParams.set(k,v);else u.searchParams.delete(k);}
 history.replaceState(null,'',u);
}
function reset(){page=1;draw();}
query.addEventListener('input',reset);subject.addEventListener('change',reset);el('online').addEventListener('change',reset);
document.querySelector('form').onsubmit=e=>e.preventDefault();
document.querySelector('form').onreset=()=>{el('online').checked=false;setTimeout(reset,0);};
for(const [id,delta] of [['prev',-1],['next',1]])el(id).onclick=()=>{page+=delta;draw();el('status').scrollIntoView();};
window.addEventListener('hashchange',()=>{draw();window.scrollTo(0,0);});
fetch('/library/catalog.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
 catalog=data.filter(([path])=>!/(?:习题答案|参考解答|配套解答|解答册|试题解析|solutions?\b|__[^/]*sol\.pdf$)/i.test(path.split('/').pop()));
 const route=new URLSearchParams(location.hash.slice(1)).get('open')||params.get('open');
 if(route){
   const target=catalog.find(r=>r[0]===route);
   if(target){location.replace(target[2]);return;}
   history.replaceState(null,'',location.pathname);query.value='';
 }
 for(const cat of new Set(data.map(r=>r[1])))subject.add(new Option(cat,cat));
 subject.value=params.get('subject')||'';draw();
}).catch(()=>el('status').textContent='无法读取目录，请刷新重试。');
