'use strict';
const $=id=>document.getElementById(id);
const paths={
 plus:'M12 5v14M5 12h14',x:'M6 6l12 12M6 18L18 6',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 box:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
 gear:'M9 5l1-3h4l1 3 2 1 3-.1 2 4-2 2v2l1.5 2-2 3-3-.2-2 1L14 22h-4l-1-3-2-1-3 .2-2-4 2-2v-2L2.5 8l2-3 3 .6zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 calendar:'M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M8 15h2',
 check:'M5 12l5 5L20 6',link:'M9 15l6-6M10 7l3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3',
 image:'M3 4h18v16H3zM4 17l5-6 5 5 3-3 4 4M15 8h1',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 next:'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M9 15h6m-2-2 2 2-2 2'
};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)));
$('create').setAttribute('aria-label','Новая задача');
const periods=['Просрочены','На сегодня','На этой неделе','На следующей неделе','Потом','Архив'];
const colors=['#ff817f','#bde862','#62cefa','#60e1d3'];
const symbols=['clock','sun','calendar','next'];
const blank=['Нет просроченных задач','Сегодня задач нет','Пока нет задач','Пока нет планов'];
const pad=n=>String(n).padStart(2,'0');
const key=d=>String(d.getFullYear()).padStart(4,'0')+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
function shift(n,d=new Date()){
 const a=new Date(d);a.setDate(a.getDate()+n);return key(a);
}
const monday=d=>8-(d.getDay()||7);
function group(t,d=new Date()){
 if(t.finished)return 5;
 if(!t.date)return 4;
 if(t.date<key(d)||t.date===key(d)&&t.time&&t.time<=pad(d.getHours())+':'+pad(d.getMinutes()))return 0;
 if(t.date===key(d))return 1;
 if(t.date<shift(monday(d),d))return 2;
 return t.date<shift(monday(d)+7,d)?3:4;
}
function suggested(i){return i===4?'':shift([-1,0,1,monday(new Date())][i])}
function format(t){
 if(!t.date)return 'Без срока';
 const date=new Date(t.date+'T12:00');
 const label=t.date===shift(0)?'Сегодня':t.date===shift(1)?'Завтра':date.toLocaleDateString('ru',{day:'numeric',month:'short',year:date.getFullYear()===new Date().getFullYear()?undefined:'numeric'});
 return label+(t.time?', '+t.time:'');
}
function element(tag,cls='',text=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;
}
function button(title,action,symbol){
 const b=element('button','',title);b.type='button';b.onclick=action;
 if(symbol)b.insertAdjacentHTML('afterbegin',icon(symbol));return b;
}
let db,state={tasks:[],background:''},active=1,opened=-1,dragId,busy=false,revision=0;
const connection=indexedDB.open('personalPlanner-v1',1);
connection.onupgradeneeded=()=>connection.result.createObjectStore('board');
connection.onerror=()=>alert('Нет доступа к хранилищу браузера. Разрешите хранение данных и перезагрузите страницу.');
connection.onsuccess=()=>{
 db=connection.result;
 const store=db.transaction('board').objectStore('board');
 const req=store.get('data');
 const version=store.get('revision');
 req.onsuccess=()=>{
  state=req.result||state;
  version.onsuccess=()=>{revision=version.result||0;draw();document.body.inert=false};
 };
 req.onerror=()=>alert('Не удалось прочитать данные доски.');
};
document.body.inert=true;
async function save(next){
 if(busy)return false;
 busy=true;
 let conflict=false;
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('board','readwrite');
   tx.oncomplete=resolve;tx.onabort=reject;
   const store=tx.objectStore('board');
   const version=store.get('revision');
   version.onsuccess=()=>{
    if((version.result||0)!==revision){
     conflict=true;
     tx.abort();
     return;
    }
    store.put(next,'data');
    store.put(revision+1,'revision');
   };
  });
  revision++;state=next;draw();return true;
 }catch{
  alert(conflict?'Доска изменилась в другой вкладке. Ваши правки не записаны. Скопируйте их и обновите страницу.':'Не удалось сохранить данные. Проверьте свободное место в браузере.');
  return false;
 }
 finally{busy=false}
}
function put(task){
 return save({...state,tasks:[task,...state.tasks.filter(t=>t.id!==task.id)]});
}
let timer;
function notify(msg){
 $('notice').textContent=msg;$('notice').hidden=false;clearTimeout(timer);
 timer=setTimeout(()=>$('notice').hidden=true,3400);
}
function ask(title,details,yes){
 $('question').textContent=title;$('details').textContent=details;$('yes').textContent=yes;
 return new Promise(resolve=>{
  $('confirm').onclose=()=>resolve($('confirm').returnValue==='yes');
  $('confirm').returnValue='';$('confirm').showModal();$('no').focus();
 });
}
$('no').onclick=()=>$('confirm').close('no');
$('yes').onclick=()=>$('confirm').close('yes');
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function card(t){
 const e=element('article');e.tabIndex=0;
 const title=element('div','taskTitle');
 const tick=button('',ev=>{ev.stopPropagation();toggle(t)},'check');
 tick.className='tick';tick.title=t.finished?'Вернуть из архива':'Завершить задачу';
 if(t.finished)tick.style.cssText='background:#34866e;color:white';
 title.append(tick,element('div','',t.title));e.append(title);
 if(t.images.length){
  const img=element('img','cover');img.src=t.images[0];img.alt='Вложение';img.loading='lazy';e.append(img);
 }
 const tags=element('div','taglist');
 if(t.priority!=='Обычный')tags.append(element('span',t.priority==='Высокий'?'high':'',t.priority));
 for(const tag of t.tags.split(',').map(s=>s.trim()).filter(Boolean))tags.append(element('span','','#'+tag.replace(/^#/,'')));
 const meta=element('div','meta');meta.append(element('span','due',format(t)));
 for(const [name,value] of [['check',t.checks.length&&t.checks.filter(c=>c.done).length+'/'+t.checks.length],['link',t.links.length],['image',t.images.length]]){
  if(value){const badge=element('small');badge.innerHTML=icon(name)+value;meta.append(badge)}
 }
 e.append(tags,meta);
 e.onclick=()=>edit(t);
 e.onkeydown=ev=>{if(ev.target===e&&ev.key==='Enter')edit(t)};
 e.draggable=!t.finished;
 e.ondragstart=ev=>{dragId=t.id;ev.dataTransfer.setData('text/plain',t.id);ev.dataTransfer.effectAllowed='move'};
 e.ondragend=()=>{dragId=null;document.querySelectorAll('.over').forEach(x=>x.classList.remove('over'))};
 return e;
}
function selectTab(i){
 active=i;
 for(const id of ['board','tabs'])Array.from($(id).children).forEach((el,j)=>el.classList.toggle('active',i===j));
}
function empty(i){
 const el=element('div','empty');
 el.innerHTML=`<svg viewBox="0 0 120 96" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <circle cx="60" cy="48" r="42" fill="#ffffff15"/>
 <path d="M12 30h10m-5-5v10M94 15h8m-4-4v8M101 68h10m-5-5v10" stroke="var(--color)" stroke-width="2.4"/>
 <g transform="rotate(${i%2?8:-8} 60 48)"><rect x="34" y="19" width="52" height="59" rx="10" fill="#fff" fill-opacity=".92"/>
 <path d="M45 37h30M45 47h21M45 57h12" stroke="#a1aadd" stroke-width="4"/>
 <rect x="48" y="14" width="24" height="10" rx="4" fill="var(--color)"/></g>
 <circle cx="80" cy="66" r="18" fill="var(--color)" stroke="white" stroke-width="3"/>
 <path d="${paths[i?symbols[i]:'check']}" transform="translate(68 54)" stroke="#29375d" stroke-width="2"/></svg>`;
 el.append(blank[i]);return el;
}
function draw(){
 $('today').innerHTML=icon('calendar')+new Date().toLocaleDateString('ru',{weekday:'short',day:'numeric',month:'long'});
 $('sky').hidden=!!state.background;
 document.body.style.backgroundImage=state.background?'linear-gradient(#191e4c66,#191e4c44),url("'+state.background+'")':'';
 const scroll=[...document.querySelectorAll('.cards')].map(e=>e.scrollTop);
 $('board').replaceChildren();$('tabs').replaceChildren();
 const groups=periods.map(()=>[]);
 for(const t of state.tasks)groups[group(t)].push(t);
 for(const list of groups.slice(0,5))list.sort((a,b)=>(a.date||'z').localeCompare(b.date||'z')||(a.time||'24').localeCompare(b.time||'24'));
 colors.forEach((color,i)=>{
  const col=element('section'),top=element('div','colTitle'),cards=element('div','cards');
  const tab=button(['Просрочены','Сегодня','Неделя','Следующая'][i],()=>selectTab(i));
  for(const node of [tab,col])node.style.setProperty('--color',color);
  $('tabs').append(tab);
  const add=button('',()=>edit(null,i),'plus');add.title='Добавить задачу — '+periods[i];
  top.innerHTML=icon(symbols[i]);top.append(element('h3','',periods[i]),element('span','count',groups[i].length),add);
  if(!groups[i].length)cards.append(empty(i));
  groups[i].forEach(t=>cards.append(card(t)));
  const quick=button('Добавить задачу',add.onclick,'plus');quick.className='quick';cards.append(quick);
  col.append(top,cards);$('board').append(col);cards.scrollTop=scroll[i]||0;
  col.ondragover=ev=>{if(dragId){ev.preventDefault();col.classList.add('over')}};
  col.ondragleave=ev=>{if(!col.contains(ev.relatedTarget))col.classList.remove('over')};
  col.ondrop=ev=>{
   ev.preventDefault();col.classList.remove('over');
   const t=state.tasks.find(t=>t.id===dragId);
   if(t&&group(t)!==i)edit(t,i,true);
  };
 });
 selectTab(active);
 if(opened>=4){
  $('heading').textContent=periods[opened]+' · '+groups[opened].length;
  $('inside').replaceChildren();
  if(opened===4)$('inside').append(button('Добавить задачу без срока',()=>edit(null,4),'plus'));
  groups[opened].forEach(t=>$('inside').append(card(t)));
  if(!groups[opened].length)$('inside').append(element('p','','Здесь пока нет задач.'));
 }
}
for(const [id,i] of [['later',4],['archive',5]]){
 $(id).onclick=()=>{opened=i;draw();$('panel').showModal()};
}
$('panel').onclose=()=>opened=-1;
$('create').onclick=()=>edit(null,1);
let start;
$('board').ontouchstart=e=>start=e.touches[0];
$('board').ontouchend=e=>{
 if(!start)return;
 const dx=start.clientX-e.changedTouches[0].clientX,dy=start.clientY-e.changedTouches[0].clientY;
 if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)selectTab(Math.max(0,Math.min(3,active+Math.sign(dx))));
 start=null;
};
let minute=0;
function refresh(){
 const now=Math.floor(Date.now()/60000);
 if(db&&now!==minute&&!dragId){minute=now;draw();destination()}
}
setInterval(refresh,2000);
document.addEventListener('visibilitychange',refresh);

const fields=$('form').elements;
const field=name=>fields.namedItem(name);
const names=['title','date','time','priority','tags','notes'];
let current, pending=0;
function destination(){
 const t={date:field('date').value,time:field('time').value};
 $('destination').textContent='Срок — '+format(t)+' · '+periods[group(t)];
 field('time').setCustomValidity(!t.date&&t.time?'Для времени укажите дату':'');
}
$('form').oninput=destination;
function removeButton(row){
 const b=button('',()=>row.remove(),'x');b.className='tiny';b.title='Убрать из карточки при сохранении';return b;
}
function addCheck(c={text:'',done:false}){
 const row=element('div','row'),input=element('input'),box=element('input');
 box.type='checkbox';box.checked=c.done;box.title='Выполнено';
 input.value=c.text;input.placeholder='Пункт чек-листа';
 row.append(box,input,removeButton(row));$('checks').append(row);
 if(!c.text)input.focus();
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addCheck()}};
}
$('addCheck').onclick=()=>addCheck();
function isUrl(s){
 try{return /^https?:\/\//i.test(s)&&!!new URL(s).hostname}catch{return false}
}
function addLink(url=''){
 const row=element('div','row'),input=element('input');
 input.type='url';input.placeholder='https://…';input.value=url;
 const open=button('',()=>{if(isUrl(input.value))window.open(input.value,'_blank','noopener,noreferrer');else input.reportValidity()},'link');
 open.className='tiny';open.title='Открыть ссылку';
 input.oninput=()=>input.setCustomValidity(!input.value||isUrl(input.value)?'':'Укажите ссылку с https:// или http://');
 row.append(input,open,removeButton(row));$('links').append(row);
 if(!url)input.focus();
}
$('addLink').onclick=()=>addLink();
function photo(src){
 const row=element('div','row'),img=element('img');
 img.src=src;img.alt='Картинка';
 const open=button('Открыть',()=>{$('viewer').querySelector('img').src=src;$('viewer').showModal()});
 img.onclick=open.onclick;row.append(img,open,removeButton(row));$('photos').append(row);
}
const isImage=s=>typeof s==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,[a-zA-Z0-9+/]+=*$/.test(s);
async function readPhoto(file){
 const url=await new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);
 });
 if(!isImage(url))throw Error();
 const img=new Image();img.src=url;await img.decode();return url;
}
$('addPhoto').onclick=()=>$('upload').click();
$('upload').onchange=async e=>{
 const files=[...e.target.files];e.target.value='';
 const owner=current;pending++;
 try{for(const file of files){const src=await readPhoto(file);if(owner===current)photo(src)}}
 catch{alert('Не удалось открыть картинку. Выберите PNG, JPEG, GIF или WebP.')}
 finally{pending--}
};
function edit(t,i,moving=false){
 current=t?{...t}:{id:crypto.randomUUID(),date:suggested(i),priority:'Обычный',checks:[],links:[],images:[]};
 if(moving)current.date=suggested(i);
 $('editTitle').textContent=moving?'Выберите новый срок':t?'Задача':'Новая задача';
 names.forEach(k=>field(k).value=current[k]||'');
 for(const id of ['checks','links','photos'])$(id).replaceChildren();
 current.checks.forEach(addCheck);current.links.forEach(addLink);current.images.forEach(photo);
 $('done').hidden=!t;$('done').textContent=t?.finished?'Вернуть на доску':'Завершить';
 destination();$('editor').showModal();
 if(moving)field('date').focus();
}
function collect(){
 const task={...current};
 for(const k of names)task[k]=field(k).value.trim();
 task.checks=[...$('checks').children].map(r=>({done:r.children[0].checked,text:r.children[1].value.trim()})).filter(c=>c.text);
 task.links=[...$('links').querySelectorAll('input')].map(e=>e.value.trim()).filter(Boolean);
 task.images=[...$('photos').querySelectorAll('img')].map(e=>e.src);
 return task;
}
async function commit(t){
 if(pending){alert('Дождитесь загрузки картинок.');return}
 if(!t.title){field('title').focus();return}
 if(await put(t)){
  $('editor').close();
  const i=group(t);
  if(i<4)selectTab(i);
  if(opened!==i)$('panel').close();
  notify('Задача сохранена · '+periods[i]);
 }
}
function toggle(t){return commit({...t,finished:!t.finished})}
$('done').onclick=()=>{if($('form').reportValidity())toggle(collect())};
$('form').onsubmit=e=>{e.preventDefault();commit(collect())};
function download(){
 const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,...state})],{type:'application/json'}));
 const a=element('a');a.href=url;a.download='Планировщик-'+shift(0)+'.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function valid(t){
 return t&&typeof t.id==='string'&&t.id&&names.every(k=>typeof t[k]==='string')&&t.title.trim()&&
 (!t.date||/^\d{4}-\d\d-\d\d$/.test(t.date)&&key(new Date(t.date+'T12:00'))===t.date)&&
 (!t.time||t.date&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))&&
 ['Обычный','Высокий','Низкий'].includes(t.priority)&&
 (t.finished===undefined||typeof t.finished==='boolean')&&
 Array.isArray(t.checks)&&t.checks.every(c=>typeof c.text==='string'&&typeof c.done==='boolean')&&
 Array.isArray(t.links)&&t.links.every(s=>typeof s==='string'&&isUrl(s))&&
 Array.isArray(t.images)&&t.images.every(isImage);
}
async function restore(file){
 try{
  const data=JSON.parse(await file.text());
  if(data.version!==1||!Array.isArray(data.tasks)||!data.tasks.every(valid)||!(data.background===''||isImage(data.background)))throw Error();
  const tasks=[...state.tasks];
  const signature=t=>JSON.stringify({...t,id:''});
  const seen=new Set(tasks.map(signature));
  const ids=new Set(tasks.map(t=>t.id));
  for(const t of data.tasks){
   if(ids.has(t.id)){
    if(seen.has(signature(t)))continue;
    t.id=crypto.randomUUID();
   }
   tasks.push(t);ids.add(t.id);seen.add(signature(t));
  }
  if(await ask('Восстановить копию?','Добавится задач — '+(tasks.length-state.tasks.length)+'. Текущие задачи сохранятся. Если версии отличаются, останутся обе. Фон будет взят из копии.','Восстановить')){
   if(await save({tasks,background:data.background})){$('panel').close();notify('Копия восстановлена')}
  }
 }catch{alert('Файл не подходит. Выберите резервную копию планировщика в формате JSON.')}
}
function picker(accept,callback){
 const input=element('input');input.type='file';input.accept=accept;
 input.onchange=()=>{if(input.files[0])callback(input.files[0])};input.click();
}
$('settings').onclick=()=>{
 opened=-1;$('heading').textContent='Настройки';
 $('inside').replaceChildren(element('h3','','Фон доски'),
 button('Выбрать своё фото',()=>picker('image/png,image/jpeg,image/webp,image/gif',async file=>{
  try{const background=await readPhoto(file);if(await save({...state,background}))$('panel').close()}
  catch{alert('Не удалось прочитать фото. Выберите PNG, JPEG, GIF или WebP.')}
 }),'image'),
 button('Вернуть сине-фиолетовый фон',async()=>{if(await save({...state,background:''}))$('panel').close()}),
 element('h3','','Резервная копия'),
 element('p','','Задачи, архив, картинки и фон хранятся только в этом браузере. Перед очисткой данных или сменой браузера сохраните копию.'),
 button('Скачать копию',download,'box'),
 button('Восстановить из файла',()=>picker('.json',restore)));
 $('panel').showModal();
};

// Сумерки в горах. Постоянное зерно сохраняет рисунок при изменении окна.
function landscape(){
 const canvas=$('sky'),c=canvas.getContext('2d');
 const w=canvas.width=innerWidth*1.5,h=canvas.height=innerHeight*1.5;
 let seed=127;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const grad=c.createLinearGradient(0,0,0,h);
 ['#23295d','#474c9a','#7971cf','#ec9cc3','#6755aa','#1c2958'].forEach((s,i)=>grad.addColorStop(i/5,s));
 c.fillStyle=grad;c.fillRect(0,0,w,h);
 const glow=c.createRadialGradient(.65*w,.65*h,0,.65*w,.65*h,.55*h);
 glow.addColorStop(0,'#ffcb9e');glow.addColorStop(1,'#ff93b200');
 c.fillStyle=glow;c.fillRect(0,0,w,h);
 for(let i=0;i<420;i++){
  c.fillStyle='rgba(255,255,255,'+rand()*.65+')';
  c.fillRect(rand()*w,rand()*h*.58,2,2);
 }
 c.fillStyle='#ffefd6';c.beginPath();c.arc(.65*w,.63*h,h*.041,0,Math.PI*2);c.fill();
 function ridge(points,color,trees){
  const step=w/(points.length-1);
  c.fillStyle=color;c.beginPath();c.moveTo(0,h);
  let noise=0;
  for(let x=0;x<w;x+=2){
   const j=Math.floor(x/step);
   noise=noise*.93+rand()-.5;
   const y=h*(points[j]+(points[j+1]-points[j])*(x/step-j))+noise*3+4*Math.sin(x/17);
   c.lineTo(x,y);
   if(trees&&rand()<.22){
    const size=h*trees*(.12+rand()*.88);
    for(let k=1;k<=6;k++){
     c.lineTo(x-size*.03*k,y-size*(1-k/6));
     c.lineTo(x,y-size*(1.28-k/6));
     c.lineTo(x+size*.03*k,y-size*(1-k/6));
    }
    c.lineTo(x,y);
   }
  }
  c.lineTo(w,h);c.fill();
 }
 ridge([.52,.62,.56,.63,.54,.62,.66,.68,.57,.61,.49,.56],'#8973be');
 ridge([.63,.55,.65,.71,.64,.71,.74,.7,.62,.66,.58],'#6257a7');
 ridge([.6,.68,.7,.77,.74,.8,.76,.72,.69,.62],'#444789',.018);
 ridge([.69,.75,.79,.84,.86,.81,.76,.73],'#303772',.045);
 ridge([.77,.84,.87,.94,.89,.86,.83],'#222958',.09);
 ridge([.87,.94,.99,1.04,.98,.92,.89],'#151e49',.15);
}
landscape();
window.addEventListener('resize',landscape);
