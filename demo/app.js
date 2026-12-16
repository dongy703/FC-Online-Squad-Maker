'use strict';
const $ = id => document.getElementById(id);
const data = window.squadData || {cards:[],teams:{},gold:[]};
const {cards} = data;
const byId = new Map();
const localSeasons=new Map();
const traits=new Set();
const {registeredOvr}=TeamColors;
const {salaryCap,roles,formations,bench,lineup,defaultRules}=Squad;
const ADAPTATION=5;
const views={normal:'기본',plain:'배경 숨기기',foot:'주발'};
const media=window.squadMedia;
const storagePrefix=data.sample?'squadLab.demo.':'squadLab.';
const definitions=data.colors || {};
const affiliations=Object.values(definitions).filter(d=>d.category==='affiliation' && d.id<90000000);
const teams=affiliations.map(d=>d.name).sort((a,b)=>a.localeCompare(b,'ko'));
const colorName={affiliation:'소속',enhance:'강화',feature:'특성'};
const seasonNames=new Map();
const teamNames=new WeakMap();
for (const c of cards) {
  byId.set(c.spid,c);
  localSeasons.set(Math.floor(c.spid/1000000),c.season);
  for (const name of c.traits || []) traits.add(name);
  c.colorIds = c.teams;
  if (!teamNames.has(c.colorIds)) teamNames.set(c.colorIds,c.colorIds.map(id=>data.teams[id]));
  c.teams = teamNames.get(c.colorIds);
  c.searchName=PlayerFilter.normalize(c.name);
  if (!seasonNames.has(c.season)) seasonNames.set(c.season,PlayerFilter.normalize(c.season));
  c.searchSeason=seasonNames.get(c.season);
}
function initial(example) {
  const rules = defaultRules();
  rules['윙']={min:1,traits:['트릭스터','스피드스터']};
  rules['톱']={min:0,traits:['라인 브레이커']};
  return {shape:'4-2-3-1',team:example?media.example.team:'',feature:0,title:example?media.example.team+' 베스트 XI':'',rules,
    picks:example?{...media.example.picks}:{},
    grades:{},level:1,budget:'',view:'normal',pitchColor:'transparent',goldView:false,photos:{},layout:{},roleMap:{},orders:{},
    tactics:{수비:'밸런스',공격:'밸런스',깊이:5,너비:5}};
}
function read(key,fallback) {
  try {return JSON.parse(localStorage.getItem(storagePrefix+key)) ?? fallback;} catch {return fallback;}
}
function write(key,value) {
  try {localStorage.setItem(storagePrefix+key,JSON.stringify(value));return true;}
  catch {notify('브라우저 저장 공간을 사용할 수 없습니다.');return false;}
}
let state=read('current',initial(true)), library=read('squads',[]);
let slots,selectedRole='윙',tab=0,tactics=false,focus='LM',picker='',undo=[],notice;
let starters, teamResult, activeRules;
const player = id=>byId.get(state.picks[id]);
const grade = c=>state.grades[c.spid] ?? state.level;
const cost = (c,g=grade(c))=>Market.price(c,g);
const bpLabel = (value,exact=false)=>value==null?'시세 없음':(exact?value.toLocaleString('ko-KR'):fmt(value))+' BP';
const isSub = id=>bench.includes(id);
const activeRole = id=>slots.find(s=>s.id===id)?.role;
const onField = ()=>slots.filter(s=>player(s.id));
const lineCost = ()=>onField().reduce((n,s)=>n+player(s.id).salary,0);
const allIds = ()=>slots.map(s=>s.id).concat(bench);
function preview(card,id,g) {
  const entry={card,grade:g,position:isSub(id)?card.pos:id};
  if (isSub(id)) return TeamColors.evaluate(definitions,null,entry,ADAPTATION);
  if (player(id)===card && grade(card)===g) return teamResult.ratings[id];
  const lineup=[];
  for (const {id:position} of slots) {
    const current=player(position);
    if (position===id) lineup.push(entry);
    else if (current && current.pid!==card.pid) lineup.push({position,card:current,grade:grade(current)});
  }
  return TeamColors.evaluate(definitions,TeamColors.count(lineup),entry,ADAPTATION);
}
function changeGrade(c,g) {
  change(c.name+' '+g+'강',()=>state.grades[c.spid]=Number(g));
}
function fmt(amount) {
  const n = BigInt(amount);
  if (!n) return '0';
  const result=[];
  for (const [unit,suffix] of [[10000000000000000n,'경'],[1000000000000n,'조'],[100000000n,'억'],[10000n,'만'],[1n,'']]) {
    const value = (n/unit)%10000n;
    if (value) result.push(value.toLocaleString('ko-KR')+suffix);
    if (result.length===2) break;
  }
  return result.join(' ');
}
function node(tag,cls='',text='') {
  const el=document.createElement(tag);
  if (cls) el.className=cls;
  if (text!=='') el.textContent=text;
  return el;
}
function btn(text,fn,cls='') {
  const el=node('button',cls,text);
  el.type='button';
  el.onclick=fn;
  return el;
}
function pressed(el,on) {
  el.setAttribute('aria-pressed',String(on));
  return el;
}
function options(el,list,value) {
  el.replaceChildren(...list.map(x=>Array.isArray(x)?new Option(x[1],x[0]):new Option(x,x)));
  el.value=value;
  return el;
}
function select(label,list,value,onChange) {
  const el=options(node('select'),list,value);
  el.setAttribute('aria-label',label);
  el.onchange=()=>onChange(el.value);
  return el;
}
function notify(text) {
  clearTimeout(notice);
  $('toast').textContent=text;
  $('toast').classList.add('show');
  notice=setTimeout(()=>$('toast').classList.remove('show'),3100);
}
function setup() {
  // Older squads stored the selectable adaptation and three named pitch colors.
  delete state.adapt;
  state.pitchColor ??= ({turf:'#116048',night:'#142549'})[state.skin] || 'transparent';
  delete state.skin;
  state.view ??= 'normal';
  state.photos ??= {};
  state.goldView ??= false;
  if (state.team && !teams.includes(state.team)) {
    const old=Object.values(definitions).find(d=>d.name===state.team && d.category==='feature');
    state.team=old?affiliations.find(d=>d.team && old.icon==='l'+d.team)?.name || '':'';
    state.feature=state.team?old.id:0;
  }
  if (!state.team || !definitions[state.feature]) state.feature=0;
  if (state.feature && affiliations.some(d=>d.name===state.team && d.kind==='nation') &&
      !relatedFeatures(state.team).some(f=>f.id===state.feature)) state.feature=0;
  slots=lineup(state.shape);
  for (const s of slots) {
    s.role=state.roleMap[s.id] || s.role;
    if (state.layout[s.id]) [s.x,s.y]=state.layout[s.id];
  }
  activeRules=Squad.forFormation(state.rules,slots);
  const ids=allIds();
  for (const id in state.picks) if (!player(id) || !ids.includes(id)) delete state.picks[id];
  // Only placed cards have individual settings. Undo and saved squads keep
  // independent snapshots, including the original settings of removed cards.
  const placed=new Set(Object.values(state.picks));
  for (const settings of [state.grades,state.photos]) {
    for (const spid of Object.keys(settings)) if (!placed.has(+spid)) delete settings[spid];
  }
  if (!activeRole(focus)) focus=slots[0].id;
  if (!slots.some(s=>s.role===selectedRole)) selectedRole=activeRole(focus);
  starters=onField().map(({id})=>({card:player(id),position:id,grade:grade(player(id))}));
  teamResult=TeamColors.squad(definitions,starters,ADAPTATION);
}
function change(label,fn,update=render) {
  const before=JSON.stringify(state);
  fn();
  if (before===JSON.stringify(state)) return;
  undo.unshift({label,before});
  if (undo.length>50) undo.pop();
  update();
}
function rewind(index=0) {
  if (!undo[index]) return;
  state=JSON.parse(undo[index].before);
  undo.splice(0,index+1);
  render();
}
function modal(title,...items) {
  $('popupTitle').textContent=title;
  $('popupBody').replaceChildren(...items);
  $('popup').showModal();
}
function img(url,cls,alt='',fallback=[]) {
  const el=node('img',cls);
  el.alt=alt;
  el.referrerPolicy='no-referrer';
  el.draggable=false;
  el.onerror=()=>{
    if (fallback.length) el.src=fallback.shift();
    else el.hidden=true;
  };
  el.src=url;
  return el;
}
function face(c,high=false) {
  const [first,...fallback]=media.face(c,high);
  return img(first,'portrait',c.name,fallback);
}
const seasonImg = name=>img(media.season(name),'season',name);
function goldIcon(trait) {
  const icon=img(media.trait(trait),'traitIcon');
  icon.title=trait;
  return icon;
}

function rating(g) {
  const badge=node('span','rating g'+g,g || '-');
  badge.dataset.grade=g;
  return badge;
}

let floating;

function dismissChoices(restore=false) {
  if (!floating) return;
  const {popup,trigger,wrapper}=floating;
  floating=null;
  popup.remove();
  wrapper?.classList.remove('choosing');
  trigger.setAttribute('aria-expanded','false');
  if (restore && trigger.isConnected) trigger.focus({preventScroll:true});
}
function choices(trigger,popup,style) {
  const closing=floating?.trigger===trigger;
  dismissChoices();
  if (closing) return;
  const wrapper=trigger.closest('.place,.benchPlace');
  floating={popup,trigger,wrapper};
  wrapper?.classList.add('choosing');
  trigger.setAttribute('aria-expanded','true');
  popup.classList.add('choices');
  (trigger.closest('dialog') || document.body).append(popup);
  const r=trigger.getBoundingClientRect();
  const w=wrapper?.getBoundingClientRect();
  let x=w?w.left+(w.width-popup.offsetWidth)/2:r.left;
  if (style==='color') x=r.right-popup.offsetWidth;
  if (style==='metric') {
    const box=trigger.closest('.metric').getBoundingClientRect();
    popup.style.maxWidth=document.documentElement.clientWidth-10+'px';
    x=box.left+(box.width-popup.offsetWidth)/2;
  }
  let y=style==='season'?r.top-popup.offsetHeight-8:w?w.top+57*w.width/130:r.bottom+4;
  if (style==='metric') {
    y=r.bottom+16;
    popup.style.maxHeight=Math.max(220,innerHeight-y-8)+'px';
  }
  const overflow=y+popup.offsetHeight+10-innerHeight;
  if (w && overflow>0 && style!=='season') {
    const before=window.scrollY;
    window.scrollBy(0,Math.min(overflow,Math.max(0,w.top-50)));
    y-=window.scrollY-before;
  }
  if (y+popup.offsetHeight>innerHeight-6 && r.top>popup.offsetHeight+8) y=r.top-popup.offsetHeight-5;
  popup.style.left=Math.max(5,Math.min(x,document.documentElement.clientWidth-popup.offsetWidth-5))+'px';
  popup.style.top=Math.max(5,Math.min(y,innerHeight-popup.offsetHeight-5))+'px';
  floating.anchorTop=trigger.getBoundingClientRect().top;
  if (trigger.matches(':focus-visible')) {
    (popup.querySelector('[aria-pressed=true]') || popup.querySelector('button'))?.focus({preventScroll:true});
  }
}
document.addEventListener('pointerdown',e=>{
  if (floating && !floating.popup.contains(e.target) && !floating.trigger.contains(e.target)) dismissChoices();
},true);
document.addEventListener('keydown',e=>{
  if (!floating) return;
  if (e.key==='Escape') {
    e.preventDefault();e.stopImmediatePropagation();dismissChoices(true);
  } else if (!e.isComposing && !e.target.matches('input,textarea') &&
      !floating.popup.classList.contains('colorPicker') && ['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)) {
    const buttons=[...floating.popup.querySelectorAll('button')];
    if (!buttons.length) return;
    const next=buttons.indexOf(document.activeElement)+(['ArrowUp','ArrowLeft'].includes(e.key)?-1:1);
    buttons[(next+buttons.length)%buttons.length].focus({preventScroll:true});
    e.preventDefault();
  }
},true);
document.addEventListener('scroll',e=>{
  if (!floating || floating.popup.contains(e.target)) return;
  if (Math.abs(floating.trigger.getBoundingClientRect().top-floating.anchorTop)>1) dismissChoices();
},true);
window.addEventListener('resize',()=>dismissChoices());
document.addEventListener('close',()=>dismissChoices(),true);

function pickerList(id,items,choose) {
  const trigger=$(id);
  const menu=node('div','displayOptions');
  menu.style.width=trigger.offsetWidth+'px';
  for (const [key,label] of items) {
    menu.append(pressed(btn(label,()=>{
      dismissChoices();
      if (state[id]!==key) choose(key);
    }),key===state[id]));
  }
  choices(trigger,menu,id);
}



function paintPitch(color) {
  $('pitch').style.setProperty('--tint',color);
}
function fromHex(hex) {
  if (hex==='transparent') return [0,0,1];
  const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
  const max=Math.max(r,g,b), diff=max-Math.min(r,g,b);
  const sector=!diff?0:max===r?(g-b)/diff:max===g?2+(b-r)/diff:4+(r-g)/diff;
  return [(sector*60+360)%360,max?diff/max:0,max];
}
function toHex(h,s,v) {
  return '#'+[5,3,1].map(offset=>{
    const k=(offset+h/60)%6;
    const channel=v*(1-s*Math.max(0,Math.min(1,k,4-k)));
    return Math.round(255*channel).toString(16).padStart(2,'0');
  }).join('');
}
function showPitchColors() {
  const panel=node('div','colorPicker');
  const field=node('div','colorField');
  const hue=node('div','colorHue');
  const label=node('div','colorValue');
  let [h,s,v]=fromHex(state.pitchColor);
  const clamp=n=>Math.max(0,Math.min(1,n));
  function draw(color) {
    field.style.backgroundColor=toHex(h,1,1);
    field.style.setProperty('--x',s*100+'%');
    field.style.setProperty('--y',(1-v)*100+'%');
    field.style.setProperty('--selected',color);
    hue.style.setProperty('--x',h/3.6+'%');
    hue.style.setProperty('--selected',toHex(h,1,1));
    field.setAttribute('aria-valuenow',Math.round(s*100));
    field.setAttribute('aria-valuetext',color);
    hue.setAttribute('aria-valuenow',Math.round(h));
    label.textContent=color;
    paintPitch(color);
  }
  function commit(color) {
    draw(color);
    change('배경 색상 변경',()=>state.pitchColor=color,()=>{
      write('current',state);
      sidePanel();
    });
  }
  function adjust(el,e) {
    const box=el.getBoundingClientRect();
    const x=clamp((e.clientX-box.left)/box.width);
    if (el===hue) h=360*x;
    else {s=x;v=1-clamp((e.clientY-box.top)/box.height);}
    draw(toHex(h,s,v));
  }
  for (const el of [field,hue]) {
    el.tabIndex=0;
    el.setAttribute('role','slider');
    el.setAttribute('aria-label',el===hue?'색조':'채도와 밝기');
    el.setAttribute('aria-valuemax',el===hue?'360':'100');
    el.onpointerdown=e=>{
      if (e.button!==0) return;
      el.setPointerCapture(e.pointerId);
      adjust(el,e);
    };
    el.onpointermove=e=>{if (el.hasPointerCapture(e.pointerId)) adjust(el,e);};
    el.onpointerup=e=>{
      if (!el.hasPointerCapture(e.pointerId)) return;
      adjust(el,e);
      commit(toHex(h,s,v));
    };
    el.onpointercancel=()=>{
      [h,s,v]=fromHex(state.pitchColor);
      draw(state.pitchColor);
    };
    el.onkeydown=e=>{
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const inc=(e.key==='ArrowRight'||e.key==='ArrowUp')?1:-1;
      if (el===hue) h=Math.min(360,Math.max(0,h+inc));
      else if (e.key==='ArrowLeft'||e.key==='ArrowRight') s=clamp(s+inc/100);
      else v=clamp(v+inc/100);
      commit(toHex(h,s,v));
    };
  }
  const reset=btn('↺',()=>{
    [h,s,v]=fromHex('transparent');
    commit('transparent');
  },'restoreColor');
  reset.title='기본 색상 복원';
  reset.setAttribute('aria-label',reset.title);
  panel.append(node('div','colorTitle','배경 색상'),field,hue,label,reset);
  draw(state.pitchColor);
  choices($('skin'),panel,'color');
}

function bindGrade(button,g,onChange,style='compact') {
  button.classList.add('gradeTrigger',style);
  button.setAttribute('aria-expanded','false');
  button.value=g;
  if (style==='bulk') button.textContent=g===''?'강화 개별 적용':'+'+g;
  else button.replaceChildren(rating(g));
  button.onclick=()=>{
    const list=node('div','gradeOptions '+style);
    list.setAttribute('role','group');
    list.setAttribute('aria-label','강화 선택');
    for (let i=0;i<=13;i++) {
      const option=btn('',()=>{
        dismissChoices();
        onChange(i);
      });
      option.dataset.grade=i;
      option.setAttribute('aria-label',i+'강');
      pressed(option,i===g);
      option.append(rating(i));
      list.append(option);
    }
    choices(button,list,style);
  };
  return button;
}
function gradeButton(label,g,onChange,style) {
  const button=btn('');
  button.title=label;
  button.setAttribute('aria-label',label);
  return bindGrade(button,g,onChange,style);
}

function playerCard(c,id,g=grade(c),value=preview(c,id,g),plain=false) {
  const card=node('span','card '+(plain?'plainCard':''));
  const [ink,caption=ink]=media.colors[c.season] || [c.scheme==='light'?'282526':'ffffff'];
  card.style.setProperty('--ink-card','#'+ink);
  card.style.setProperty('--ink-name','#'+caption);
  const frame=img(media.frame(c),'frame');
  frame.addEventListener('error',()=>card.classList.add('noArt'));
  const info=node('span','cardStats');
  info.append(node('b','',value.ovr),node('span','',isSub(id)?c.pos:id),node('small','',c.salary));
  const name=node('span','cardName');
  const length=[...c.name].reduce((n,v)=>n+(/[가-힣]/.test(v)?1:.5),0);
  const label=node('b','',c.name);
  label.style.setProperty('--squeeze',Math.min(1,8.2/length));
  name.append(seasonImg(c.season),label);
  const badges=node('span','badges');
  const mode=c.scheme==='light'?'light':'dark';
  if (c.nation) badges.append(img(media.nation(c),'flag'));
  if (c.league) badges.append(img(media.league(c,mode),'league'));
  if (c.club) badges.append(img(media.club(c,mode),'crest'));
  const photo=byId.get(state.photos[c.spid]);
  const portrait=face(photo?.pid===c.pid?photo:c,true);
  portrait.addEventListener('error',()=>{
    if (portrait.hidden) card.classList.add('noFace');
  });
  if (!plain) card.append(frame);
  card.append(portrait,info,rating(g),name,badges);
  if (plain && state.goldView && c.gold.length) card.append(goldIcon(c.gold[0]));
  return card;
}
function invalidSlots() {
  const bad=new Set();
  for (const {id,role} of slots) {
    const c=player(id);
    if (!c) continue;
    const rule=activeRules[role];
    const possible=slots.filter(s=>s.role===role && (!player(s.id) || player(s.id).weak===5)).length;
    if (!Squad.matches(c,state.team,rule) || (possible<rule.min && c.weak!==5)) bad.add(id);
  }
  return bad;
}

const market=Market.client(media.market,pricesChanged);
const marketRows=()=>allIds().filter(player).map(id=>[player(id).spid,grade(player(id))]);
let marketTimer,marketKey,openQuote;
function quoteFor(rows) {
  if (!rows.length || !rows.some(([,g])=>g)) return {};
  return data.sample?Market.example(rows,byId):market.read(rows);
}
function applyPrices(record) {
  for (const [id,prices] of Object.entries(record.prices || {})) {
    const c=byId.get(+id);
    if (!c || Date.parse(c.summary_at)>record.stamp*1000) continue;
    c.prices=Object.fromEntries(prices.slice(1).map((price,i)=>[i+1,price]));
    c.summary_at=new Date(record.stamp*1000).toISOString();
  }
}
function pricesChanged(rows,record) {
  if (record.prices) applyPrices(record);
  budgetStatus();
  const current=marketRows();
  if (record.prices && Market.key(rows)===Market.key(current) && !record.pending) {
    write('lastQuote',{rows,days:record.days,prices:record.prices,stamp:record.stamp});
  }
  const metric=document.querySelector('.valueMetric');
  if (metric) paintValue(metric,current);
  for (const el of document.querySelectorAll('.slot[data-id]')) {
    const id=el.dataset.id,c=player(id);
    if (c && (isSub(id) || state.view!=='foot')) el.querySelector('.price').textContent=bpLabel(cost(c));
  }
  if (floating?.popup.classList.contains('valuePanel')) {
    const panel=floating.popup;
    const offset=panel.scrollTop;
    paintBreakdown(panel,'price');
    panel.scrollTop=offset;
  }
  if (openQuote?.body.isConnected && $('detail').open) openQuote.paint();
  if (record.prices && $('search').open && !$('detail').open) results(true);
}
function schedulePrices() {
  if (data.sample) return;
  const rows=marketRows(),id=Market.key(rows);
  if (marketKey===id) return;
  marketKey=id;
  clearTimeout(marketTimer);
  if (id) marketTimer=setTimeout(()=>market.load(rows),800);
}
function quoteStatus(rows,record) {
  const box=node('div','quoteStatus');
  if (!rows.some(([,g])=>g)) {
    box.textContent='0강은 시세가 없습니다.';
    return box;
  }
  const time=record.stamp?new Date(record.stamp*1000).toLocaleString('ko-KR',{
    month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Seoul'}):'';
  let status=record.pending || (time?'조회 '+time:'조회 대기');
  if (data.sample) status='가상 데이터';
  else if (record.retryAt>Date.now()) status='조회 제한 · '+new Date(record.retryAt).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'})+' 이후 재시도';
  else if (record.error) status=time?'저장된 시세 · '+time+' · 갱신 실패':'갱신 실패 · '+(media.marketHelp || '잠시 후 다시 시도');
  else if (record.stale) status='저장된 시세 · '+time;
  else if (record.partial) status='일부 기록 없음 · '+time;
  box.append(node('span','',status));
  if (!data.sample) {
    const refresh=btn('시세 갱신',()=>market.load(rows,true),'priceRefresh');
    refresh.disabled=!!record.pending;
    box.append(refresh);
  }
  return box;
}
function paintValue(el,rows) {
  const {known,total,missing}=Market.summarize(rows,byId);
  const starting=Market.summarize(onField().map(s=>[player(s.id).spid,grade(player(s.id))]),byId);
  const record=quoteFor(rows);
  const text=node('em','',missing?'('+missing+'명 제외)':'(선발 '+fmt(starting.known)+')');
  el.querySelector('strong').replaceChildren(node('b','',missing && !known?'—':fmt(known)),text);
  el.querySelector('small').replaceChildren(missing?'시세 누락 · 차액 계산 불가':Market.changes(Market.compare(total,record.days)));
  el.title=missing?'확인된 금액 '+bpLabel(known,true)+' · 시세 없음 '+missing+'명':
    '전체 '+bpLabel(total,true)+' · 선발 '+bpLabel(starting.known,true)+' · 후보 '+bpLabel(total-starting.known,true);
  el.classList.toggle('loading',!!record.pending);
}
function metricBreakdown(trigger,kind) {
  const panel=node('section','metricPanel');
  paintBreakdown(panel,kind);
  choices(trigger,panel,'metric');
  if (panel.isConnected) panel.focus({preventScroll:true});
}
function paintBreakdown(panel,kind) {
  const title={salary:'급여',ovr:'OVR',price:'스쿼드 가치'}[kind];
  panel.setAttribute('aria-label',title+' 상세');
  panel.tabIndex=0;
  const heading=node('h2','',title);
  panel.replaceChildren(heading);
  if (kind==='price') {
    panel.classList.add('valuePanel');
    const rows=marketRows(),record=quoteFor(rows);
    heading.append(node('small','','(최근 7일)'));
    if (rows.length) {
      const {known,total,missing}=Market.summarize(rows,byId);
      if (missing) panel.append(node('p','warning','시세 없는 '+missing+'명 제외 · 확인된 금액 '+bpLabel(known,true)));
      panel.append(Market.chart(Market.compare(total,record.days)),quoteStatus(rows,record));
    }
  }
  if (kind==='ovr') {
    const labels={fw:'Attack',mf:'Midfield',df:'Defense',gk:'Goalkeeper'};
    for (const group of TeamColors.lineAverages(starters,teamResult.ratings)) {
      const head=node('div','lineHead '+group.line);
      head.append(node('b','',labels[group.line]),node('strong','',group.ovr),
        node('span','',group.positions.join(' · ') || '–'),
        node('small','',group.height && group.weight?group.height+'cm / '+group.weight+'kg':'–'));
      const stats=node('div','lineStats');
      for (const [label,n] of Object.entries(group.stats)) {
        const stat=node('span','',label);
        stat.append(node('b','',n));
        stats.append(stat);
      }
      panel.append(head,stats);
    }
  } else {
    const salary=kind==='salary';
    const rows=(salary?onField().map(s=>s.id):allIds().filter(player)).map(id=>{
      const card=player(id);
      return {id,card,amount:salary?card.salary:cost(card)};
    }).sort((a,b)=>Number(a.amount==null)-Number(b.amount==null) || (a.amount===b.amount?0:a.amount>b.amount?-1:1));
    const priced=rows.filter(r=>r.amount!=null && (salary || r.amount>0n));
    const top=rows[0]?.amount;
    const totals=node('div','metricTotals');
    for (const [label,row] of [['최대',priced[0]],['최소',priced.at(-1)]]) {
      const line=node('div');
      line.append(node('b','',label+(salary?' 급여':' 가치')+' 선수'),row?
        '　'+row.id+' '+row.card.name+' ('+fmt(row.amount)+(salary?'':' BP')+')':'　–');
      totals.append(line);
    }
    const list=node('div','metricBars');
    if (!rows.length) list.append(node('p','muted','선수 '+(salary?'급여':'가치')+' 정보가 없습니다.'));
    for (const {id,card,amount} of rows) {
      const row=node('div',isSub(id)?'sub':TeamColors.lineOf(id));
      const bar=node('i');
      bar.style.width=(top?100*Number(amount)/Number(top):0)+'%';
      row.title=card.season+' '+card.name+' · '+(salary?amount:bpLabel(amount,true));
      row.setAttribute('aria-label',id+' '+row.title);
      row.append(node('b','',id),bar,node('span','',salary?fmt(amount):bpLabel(amount)));
      list.append(row);
    }
    panel.append(totals,list);
  }
}
function summary() {
  const starters=onField();
  const wages=lineCost();
  const ratings=starters.filter(s=>s.id!=='GK').map(s=>teamResult.ratings[s.id].ovr);
  const mean=teamResult.average;
  function metric(label,value,note,cls='',kind) {
    const el=node('div','metric '+cls);
    const heading=node('span','',label);
    if (kind) {
      const more=btn('',()=>metricBreakdown(more,kind),'metricMore');
      more.setAttribute('aria-label',label+' 상세');
      more.setAttribute('aria-expanded','false');
      heading.append(more);
    }
    el.append(heading,node('strong','',value),node('small','',note));
    return el;
  }
  const team=metric('팀컬러','','','clubMetric');
  const groups=activeColors();
  for (const [category,title] of Object.entries(colorName)) {
    const value=btn('',()=>showColors(category));
    value.innerHTML='<svg aria-hidden="true"><use href="#i-'+category+'"/></svg>';
    value.append(node('span','',title),node('b','',groups[category].length));
    value.classList.toggle('applied',groups[category].length>0);
    value.setAttribute('aria-label',title+' 팀컬러 '+groups[category].length+'개');
    value.title=groups[category].map(c=>c.name+' '+c.lv+'단계').join(' · ')||'미적용';
    team.querySelector('strong').append(value);
  }
  team.lastChild.textContent=(state.team?state.team+' · ':'')+'선발 '+starters.length+'/11';
  const pay=metric('급여', '',wages>salaryCap?'+ '+(wages-salaryCap)+' 초과':Math.round(wages/salaryCap*100)+'%','payMetric','salary');
  pay.querySelector('strong').append(node('b',wages>salaryCap?'danger':'',wages),'/'+salaryCap);
  const bar=node('progress');
  bar.max=salaryCap;bar.value=wages;pay.lastChild.prepend(bar);
  const average=metric('OVR(평균)',mean,'최고 '+Math.max(0,...ratings)+' ▲　최저 '+(ratings.length?Math.min(...ratings):0)+' ▼','','ovr');
  const value=metric('스쿼드 가치(BP)','','','valueMetric','price');
  paintValue(value,marketRows());
  $('summary').replaceChildren(team,pay,average,value);
}
function switchShape(shape) {
  change('포메이션 '+shape,()=>{
    const next=lineup(shape), used=new Set(), picks={};
    for (const match of [(a,b)=>a.id===b.id,(a,b)=>a.role===b.role,()=>true]) {
      for (const s of next) {
        if (picks[s.id]) continue;
        const original=slots.find(o=>player(o.id) && !used.has(o.id) && match(o,s));
        if (original) { picks[s.id]=state.picks[original.id];used.add(original.id); }
      }
    }
    for (const id of bench) if (player(id)) picks[id]=state.picks[id];
    Object.assign(state,{shape,picks,layout:{},roleMap:{},orders:{}});
  });
}
function swap(from,to) {
  if (from===to) return render();
  change(from+' ↔ '+to,()=>{
    const a=state.picks[from], b=state.picks[to];
    if (a) state.picks[to]=a; else delete state.picks[to];
    if (b) state.picks[from]=b; else delete state.picks[from];
  });
}
function focusRole(id) {
  if (!isSub(id)) { focus=id;selectedRole=activeRole(id); }
}
function editSlot(id) {
  focusRole(id);
  if (tactics && !isSub(id)) return render();
  if (!player(id)) return openSearch(id);
  details(player(id),id,grade(player(id)));
}
function versions(c) {
  return cards.filter(x=>x.pid===c.pid).sort((a,b)=>registeredOvr(b)-registeredOvr(a) || b.spid-a.spid);
}
function optionLogo(name) {
  const logo=seasonImg(name);
  logo.addEventListener('error',()=>logo.replaceWith(node('b','noLogo',name)));
  return logo;
}
function seasonChoices(trigger,id,c) {
  const menu=node('div','seasonOptions');
  const current=preview(c,id,grade(c)).ovr;
  menu.setAttribute('role','group');
  menu.setAttribute('aria-label','시즌 선택');
  for (const next of versions(c)) {
    const g=grade(c);
    const ovr=preview(next,id,g).ovr;
    const delta=ovr-current;
    const diff=(delta>0?'+':'')+delta;
    const item=btn('',()=>{
      dismissChoices();
      if (next===c) return;
      change(c.name+' · '+c.season+' → '+next.season,()=>{
        state.picks[id]=next.spid;
        state.grades[next.spid]=g;
      });
      if ($('detail').open) details(next,id,g);
    },delta>0?'up':'down');
    item.setAttribute('aria-label',next.season+' 시즌');
    item.title=next.season+' · '+ovr+' ('+diff+') · 급여 '+next.salary+' · '+bpLabel(cost(next,g));
    item.dataset.spid=next.spid;
    pressed(item,next===c);
    item.append(optionLogo(next.season),node('span','',diff));
    menu.append(item);
  }
  choices(trigger,menu,'season');
}
function photoChoices(trigger,c,id) {
  const panel=node('div','photoOptions');
  const gallery=node('div','photoGrid');
  const items=versions(c);
  function choose(photo,reset=false) {
    const b=btn('',()=>{
      dismissChoices();
      change(c.name+' 사진 변경',()=>{
        if (reset) delete state.photos[c.spid];
        else state.photos[c.spid]=photo.spid;
      });
      if ($('detail').open) details(c,id,grade(c));
    });
    b.title=reset?'기본 제공 사진':photo.season;
    b.setAttribute('aria-label',b.title);
    b.append(face(photo),seasonImg(photo.season));
    return b;
  }
  const original=node('div','photoGrid');
  original.append(choose(c,true));
  for (const photo of items) gallery.append(choose(photo));
  panel.append(node('b','','선수 사진 변경'),node('div','photoTitle','기본 제공 사진'),original,
    node('div','photoTitle','전체 사진 리스트 (총 '+items.length+'장)'),gallery);
  choices(trigger,panel,'photo');
}
function cardControls(id) {
  const c=player(id);
  const controls=node('div','cardTools');
  const top=node('div','controlGrid');
  function tool(cls,label,handler) {
    const b=btn('',()=>handler(b),cls);
    b.setAttribute('aria-label',c.name+' '+label);
    b.title=label;
    return b;
  }
  function status(trigger,heading,text) {
    const panel=node('div','trainingInfo');
    panel.append(node('b','',heading),node('p','',text));
    choices(trigger,panel,'info');
  }
  const detail=tool('statButton','선수 상세',()=>details(c,id,grade(c)));
  const link=node('a','databaseButton');
  link.setAttribute('aria-label',c.name+' 데이터센터');
  link.title='선수 자세히 보기';
  link.href=playerURL(c,grade(c));
  link.target='_blank';link.rel='noopener';
  const level=gradeButton(c.name+' 강화 등급',grade(c),g=>changeGrade(c,g),'individual');
  const photo=tool('photoButton','선수 사진 변경',b=>photoChoices(b,c,id));
  const coach=tool('coachButton','훈련 코치',b=>status(b,'훈련 코치','선택된 훈련 코치가 없습니다.'));
  const special=tool('specialButton','획득 특성',b=>status(b,'획득 특성','선택된 획득 특성이 없습니다.'));
  const remove=tool('trash','삭제',()=>change(c.name+' 삭제',()=>delete state.picks[id]));
  remove.innerHTML='<svg><use href="#i-trash"/></svg>';
  const season=tool('changeSeason','시즌 변경',b=>seasonChoices(b,id,c));
  season.append(optionLogo(c.season));
  top.append(detail,...(media.playerURL?[link]:[]),level,photo,...(data.sample?[]:[coach,special]));
  controls.append(top,remove,season);
  return controls;
}
function playerURL(c,g) {
  return media.playerURL?.(c,g) || '';
}
function slotButton(id,bad) {
  const c=player(id), sub=isSub(id);
  const el=btn('',()=>editSlot(id),'slot '+(c?'filled':'empty'));
  el.dataset.id=id;
  el.classList.toggle('selected',tactics && id===focus);
  el.classList.toggle('invalid',bad.has(id));
  const position=sub?'SUB':id;
  el.setAttribute('aria-label',id+' '+(c?c.name+' 상세보기':'선수 추가'));
  if (c) {
    el.append(playerCard(c,id,grade(c),preview(c,id,grade(c)),!sub && (state.goldView || state.view==='plain')));
    el.title=c.season+' '+c.name+' · '+grade(c)+'강 · '+(c.gold.join(', ')||'금특 없음');
    if (bad.has(id)) el.title+=' · 역할 조건 불일치';
  } else {
    const empty=node('span','card blank');
    empty.append(node('b','',position),node('span','plus',''));
    el.append(empty);
  }
  const price=node('span','price');
  if (!sub && state.view==='foot') {
    if (c) price.append(footLabel(c));
  } else {
    price.textContent=c?bpLabel(cost(c)):'0 BP';
  }
  el.append(price);
  if (tactics && !sub) el.append(node('span','roleTag',activeRole(id)));
  if (c || tactics) el.onpointerdown=e=>startDrag(e,el);
  return el;
}
function startDrag(e,el) {
  if (e.button!==0 || !e.isPrimary) return;
  const id=el.dataset.id;
  const startX=e.clientX,startY=e.clientY;
  const touch=e.pointerType==='touch';
  let ghost,target,scrollFrame,x,y;
  el.setPointerCapture(e.pointerId);
  function highlight() {
    target?.classList.remove('drop');
    target=document.elementFromPoint(x,y)?.closest('.slot');
    if (target===el) target=null;
    target?.classList.add('drop');
  }
  // A bench slot and its destination may not fit on the phone at once.
  function edgeScroll() {
    scrollFrame=null;
    const step=y<54?-10:y>innerHeight-54?10:0;
    if (!step) return;
    const before=scrollY;
    window.scrollBy(0,step);
    if (scrollY===before) return;
    highlight();
    scrollFrame=requestAnimationFrame(edgeScroll);
  }
  function move(event) {
    if (event.pointerId!==e.pointerId) return;
    x=event.clientX;y=event.clientY;
    if (!ghost && Math.hypot(x-startX,y-startY)<(touch?10:6)) return;
    if (!ghost) {
      dismissChoices();
      document.body.classList.add('repositioning');
      ghost=el.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.style.width=el.offsetWidth+'px';
      ghost.style.fontSize=getComputedStyle(el).fontSize;
      document.body.append(ghost);
      el.classList.add('dragging');
    }
    ghost.style.left=x+'px';ghost.style.top=y+'px';
    highlight();
    if (touch && !scrollFrame) scrollFrame=requestAnimationFrame(edgeScroll);
  }
  function end(event) {
    if (event.pointerId!==e.pointerId) return;
    el.onpointermove=el.onpointerup=el.onpointercancel=el.onlostpointercapture=null;
    cancelAnimationFrame(scrollFrame);
    if (!ghost) return;
    document.body.classList.remove('repositioning');
    ghost.remove();el.classList.remove('dragging');target?.classList.remove('drop');
    el.addEventListener('click',suppress,{capture:true,once:true});
    setTimeout(()=>el.removeEventListener('click',suppress,true),200);
    function suppress(ev) {ev.stopImmediatePropagation();}
    if (event.type!=='pointerup') return;
    if (target) return swap(id,target.dataset.id);
    if (!tactics || isSub(id)) return;
    const box=$('formation').getBoundingClientRect();
    const x=100*(event.clientX-box.left)/box.width,y=100*(event.clientY-box.top)/box.height;
    if (x<0 || y<0 || x>100 || y>100) return;
    const coords=[Math.min(92,Math.max(x,8)), Math.min(88.5,Math.max(y,11.5))];
    const dx=100*el.offsetWidth/box.width,dy=100*el.offsetHeight/box.height;
    if (slots.some(s=>s.id!==id && Math.abs(s.x-coords[0])<dx && Math.abs(s.y-coords[1])<dy))
      return notify('다른 카드와 겹치지 않는 곳에 놓아주세요.');
    change(id+' 위치 조정',()=>state.layout[id]=coords);
  }
  el.onpointermove=move;
  el.onpointerup=el.onpointercancel=end;
  el.onlostpointercapture=end;
}
function placeCard(id,bad) {
  const wrap=node('div',isSub(id)?'benchPlace':'place');
  wrap.append(slotButton(id,bad));
  if (player(id)) wrap.append(cardControls(id));
  else if (!tactics || isSub(id)) {
    const quick=btn('',()=>quickSearch(id,quick),'quick');
    quick.innerHTML='<svg><use href="#i-search"/></svg>';
    quick.title=id+' 빠른 검색';
    quick.setAttribute('aria-label',quick.title);
    wrap.append(quick);
  }
  return wrap;
}
function drawPitch() {
  const bad=invalidSlots();
  $('pitch').classList.toggle('goldView',state.goldView);
  $('pitch').dataset.view=state.view;
  paintPitch(state.pitchColor);
  $('formation').replaceChildren(...slots.map(({id,x,y})=>{
    const wrap=placeCard(id,bad);
    wrap.style.left=x+'%';wrap.style.top=y+'%';
    return wrap;
  }));
  $('bench').replaceChildren(...bench.map(id=>placeCard(id,bad)));
  $('benchCount').textContent=bench.filter(player).length+' / 7';
}
function squadState() {
  const unavailable=new Set(bench.filter(player).map(id=>player(id).pid));
  const picks=Object.fromEntries(onField().map(s=>[s.id,player(s.id)]));
  return {slots,picks,team:state.team,rules:activeRules,
    cards:unavailable.size?cards.filter(c=>!unavailable.has(c.pid)):cards};
}
function budgetStatus() {
  const field=$('budget'),help=$('budgetHelp');
  const text=state.budget ?? '';
  if (field.value!==text) field.value=text;
  $('unlimit').hidden=!text;
  field.removeAttribute('aria-invalid');
  let cap=null,problem='';
  try {cap=Market.parseBudget(text);}
  catch (e) {problem=e.message;field.setAttribute('aria-invalid','true');}
  let note='정수 BP 또는 1조 2500억 형식으로 입력';
  if (cap!=null) {
    const rows=marketRows();
    const {total,missing}=Market.summarize(rows,byId);
    if (missing) problem='시세 없는 선수 '+missing+'명 · 예산 확인 불가';
    else if (total>cap) problem=bpLabel(total-cap,true)+' 초과';
    else note='잔여 '+bpLabel(cap-total,true)+' · 시세 기준';
    if (state.level===0 || rows.some(([,g])=>!g)) note+=' · 0강 제외';
  }
  help.textContent=problem || note;
  help.classList.toggle('over',!!problem);
  $('auto').disabled=!!problem;
  return {cap,problem};
}
$('budget').oninput=()=>{
  state.budget=$('budget').value;
  budgetStatus();
  write('current',state);
};
$('budget').onchange=()=>{
  const {cap}=budgetStatus();
  if (!$('budget').hasAttribute('aria-invalid')) {
    state.budget=cap==null?'':cap.toLocaleString('ko-KR');
    budgetStatus();
    write('current',state);
  }
};
$('unlimit').onclick=()=>{
  state.budget='';
  budgetStatus();
  write('current',state);
  $('budget').focus();
};
function autoFill() {
  const {cap:bpCap,problem}=budgetStatus();
  if (problem) return notify(problem);
  if (lineCost()>salaryCap) return notify('직접 배치한 선수의 급여가 '+salaryCap+'을 초과했습니다.');
  if (player('GK') && player('GK').pos!=='GK') return notify('GK 자리를 비우거나 골키퍼를 배치해 주세요.');
  if (invalidSlots().size) return notify('직접 배치한 선수 중 팀컬러 또는 역할 조건에 맞지 않는 선수가 있습니다.');
  if (onField().length===11) return notify('이미 선발 11명이 배치되어 있습니다.');
  const feature=definitions[state.feature];
  const main=affiliations.find(d=>d.name===state.team);
  const scoring=TeamColors.scoring(definitions,slots,grade,ADAPTATION,main,feature);
  const benchBP=Market.summarize(bench.filter(player).map(id=>[player(id).spid,grade(player(id))]),byId).total;
  const next=Squad.complete({...squadState(),salaryCap,feature,bpCap,benchBP,price:cost,...scoring});
  if (!next) return notify(bpCap!=null?'현재 예산과 급여, 역할 조건을 모두 만족하는 조합을 찾지 못했습니다.':
    '현재 배치와 보유 데이터로 급여 '+salaryCap+' 이내에서 팀컬러와 역할 조건을 모두 충족할 수 없습니다.');
  change('빈자리 자동완성',()=>{
    for (const [id,c] of Object.entries(next)) state.picks[id]=c.spid;
  });
  notify('선발 완성 · 평균 OVR '+teamResult.average+' · 급여 '+lineCost()+'/'+salaryCap);
}

function activeColors() {
  const grouped={affiliation:[],enhance:[],feature:[]};
  for (const [position,entry] of Object.entries(teamResult.ratings)) {
    for (const [category,color] of Object.entries(entry.chosen)) {
      let applied=grouped[category].find(x=>x.id===color.id && x.lv===color.lv);
      if (!applied) {
        applied={...color,players:[]};
        grouped[category].push(applied);
      }
      applied.players.push(player(position).name);
    }
  }
  return grouped;
}
function describeEffects(effects) {
  return effects.map(b=>(b.type==='ovr'?'전체 능력치':TeamColors.labels[b.type])+' +'+b.value).join(' · ');
}
function showColors(category) {
  const group=activeColors()[category];
  const box=node('div','colorSummary');
  if (!group.length) box.append(node('p','muted','적용 중인 팀컬러 없음'));
  for (const color of group) {
    box.append(sectionTitle(color.name,color.lv+'단계 · '+color.players.length+'명'),
      node('p','effect',describeEffects(color.effects)),node('p','muted',color.players.join(', ')));
  }
  modal(colorName[category]+' 팀컬러',box);
}

const featureOptions=new Map();
function relatedFeatures(team) {
  if (featureOptions.has(team)) return featureOptions.get(team);
  const main=affiliations.find(d=>d.name===team);
  if (!main) return [];
  // Club relations share a crest. National competitions also use year-specific badges.
  const matching=new Map();
  for (const c of cards) {
    if (!c.colorIds.includes(main.id)) continue;
    for (const id of c.colorIds) {
      if (definitions[id]?.category!=='feature') continue;
      if (!matching.has(id)) matching.set(id,new Set());
      matching.get(id).add(c.pid);
    }
  }
  const features=Object.values(definitions).filter(d=>d.category==='feature');
  const available=TeamColors.relatedFeatures(main,features,matching)
    .map(f=>({...f,available:matching.get(f.id)?.size || 0})).sort((a,b)=>b.id-a.id);
  featureOptions.set(team,available);
  return available;
}
let onlyFeature=false;
function featureControl(search) {
  const area=node('div','featurePicker');
  const related=relatedFeatures(state.team);
  const opts=related.map(f=>[f.id,f.name+' ('+(teamResult.counts.get(f.id)||0)+'/'+f.minimums[1]+')']);
  const field=select('특성 팀컬러',[[0,'인원 조건 없음'],...opts],state.feature,v=>{
    onlyFeature=false;
    change('특성 팀컬러 · '+(definitions[v]?.name || '인원 조건 없음'),()=>state.feature=+v);
  });
  field.disabled=!opts.length;
  const heading=sectionTitle('특성 팀컬러');
  if (search && state.feature) {
    const label=node('label','','대상만');
    const flag=node('input');
    flag.type='checkbox';flag.checked=onlyFeature;
    flag.onchange=()=>{onlyFeature=flag.checked;searchOptions();};
    label.prepend(flag);heading.append(label);
  }
  area.append(heading,field);
  const chosen=related.find(f=>f.id===state.feature);
  if (chosen) {
    const n=teamResult.counts.get(chosen.id)||0;
    const applied=Object.values(teamResult.ratings).filter(v=>v.chosen.feature?.id===chosen.id).length;
    area.append(node('p',applied?'effect':'muted',describeEffects(chosen.boosts[1])));
    if (n>=chosen.minimums[1] && applied<n) {
      area.append(node('p','muted','대상 '+n+'명 중 '+applied+'명 적용 · 나머지는 다른 특성 적용'));
    }
    if (chosen.available<chosen.minimums[1]) {
      area.append(node('p','warning','보유 데이터 '+chosen.available+'명 / 필요 '+chosen.minimums[1]+'명'));
    }
  }
  return area;
}
function teamControl() {
  const area=node('div','teamControl');
  const trigger=btn(state.team || '전체 소속',()=>{},'teamButton');
  trigger.setAttribute('aria-label','소속 팀컬러 선택');
  const list=node('div','teamList');
  const input=node('input');
  input.placeholder='팀컬러명 검색';
  input.setAttribute('aria-label',input.placeholder);
  const items=node('div','teamItems');
  function showTeams() {
    const term=input.value.trim().toLowerCase().replaceAll(' ','');
    const names=teams.filter(t=>t.replaceAll(' ','').toLowerCase().includes(term));
    items.replaceChildren(...['',...names].map(t=>pressed(btn(t||'전체 소속',()=>{
      list.hidden=true;
      change('소속 · '+(t||'전체'),()=>{
        if (state.team!==t) {state.team=t;state.feature=0;onlyFeature=false;}
      });
    }),state.team===t)));
  }
  input.oninput=showTeams;
  input.onkeydown=e=>{
    if (e.isComposing) return;
    if (e.key==='Enter') {
      e.preventDefault();
      (input.value.trim()?items.children[1]:items.firstChild)?.click();
    }
    if (e.key==='Escape') {e.preventDefault();list.hidden=true;trigger.focus();}
  };
  list.hidden=true;
  trigger.onclick=()=>{
    list.hidden=!list.hidden;
    if (!list.hidden) {showTeams();input.focus();}
  };
  area.onfocusout=e=>{if (!area.contains(e.relatedTarget)) list.hidden=true;};
  list.append(input,items);
  area.append(trigger,list);
  return area;
}
function sectionTitle(title,sub='') {
  const h=node('h3','',title);
  if (sub) h.append(node('small','',sub));
  return h;
}
function conditions(role,search=false) {
  const box=node('div','conditions');
  const line=sectionTitle('소속 팀컬러');
  line.append(btn('조건 초기화',()=>change('조건 초기화',()=>{
    state.team=''; state.feature=0; onlyFeature=false; state.rules=defaultRules();state.budget='';
  }),'link'));
  box.append(line,teamControl());
  if (state.team) box.append(featureControl(search));
  if (!role) return box;
  const group=slots.filter(s=>s.role===role);
  const rule=state.rules[role];
  if (!search) {
    const nav=node('div','roleList');
    for (const r of roles) {
      const present=slots.some(s=>s.role===r);
      const b=pressed(btn(r,()=>{
        selectedRole=r;focus=slots.find(s=>s.role===r).id;
        sidePanel();
      }),r===role);
      b.disabled=!present;
      b.classList.toggle('marked',!!(present && (state.rules[r].min || state.rules[r].traits.length)));
      nav.append(b);
    }
    box.append(sectionTitle('역할별 설정',group.map(s=>s.id).join(' · ')),nav);
  }
  const min=node('div','minimum switch');
  for (let i=0;i<=group.length;i++) {
    const label=!i?'제한 없음':i===group.length?(i===1?'양발 필수':'모두 양발'):'최소 '+i+'명';
    min.append(pressed(btn(label,()=>change(role+' 양발 · '+label,()=>rule.min=i)),i===activeRules[role].min));
  }
  const list=node('div','traitList');
  for (const name of data.gold) {
    const active=rule.traits.includes(name);
    const b=pressed(btn(name,()=>change(role+' · '+name+(active?' 해제':' 추가'),()=>{
      rule.traits=active?rule.traits.filter(x=>x!==name):[...rule.traits,name];
    })),active);
    b.prepend(goldIcon(name));
    list.append(b);
  }
  const count=group.filter(s=>player(s.id)?.weak===5).length;
  const gold=sectionTitle('금빛 특성','OR');
  gold.append(btn('해제',()=>change(role+' 금특 해제',()=>rule.traits=[]),'link'));
  box.append(sectionTitle(role+' 양발 조건','현재 '+count+' / '+group.length+'명'),min,gold,list);
  const bad=[...invalidSlots()];
  if (bad.length) {
    const warning=node('p','warning','조건 불일치 · '+bad.join(', '));
    if (!search) warning.append(btn('해당 자리 비우기',()=>change('조건 불일치 초기화',()=>{
      for (const id of bad) delete state.picks[id];
    }),'link'));
    box.append(warning);
  }
  return box;
}
function saveForm() {
  const box=node('div','saved');
  const title=node('input');
  title.placeholder='스쿼드 제목을 입력해주세요';
  title.value=state.title;
  title.maxLength=30;
  title.setAttribute('aria-label','스쿼드 제목');
  title.oninput=()=>{state.title=title.value;};
  title.onchange=()=>write('current',state);
  title.onkeydown=e=>{
    if (e.key==='Enter' && !e.isComposing) save.click();
  };
  const save=btn('이 이름으로 저장',()=>{
    const name=title.value.trim();
    if (!name) {title.focus();return;}
    const old=library.findIndex(x=>x.title===name);
    if (old>=0 && !confirm('같은 이름의 스쿼드를 덮어쓸까요?')) return;
    const saved=structuredClone({...state,title:name});
    const next=[saved,...library.filter(x=>x.title!==name)];
    if (!write('squads',next)) return;
    library=next;state.title=name;
    render();notify('이 브라우저에 스쿼드를 저장했습니다.');
  },'green');
  box.append(sectionTitle('스쿼드 제목'),title,save,sectionTitle('스쿼드 보관함',library.length+'개'));
  const load=(saved,label)=>{
    change(label+' 불러오기',()=>{state=structuredClone(saved);},()=>{});
    selectedRole='윙';
    showTab(0);
  };
  for (const s of library) {
    const row=node('div','savedRow');
    const open=btn(s.title,()=>load(s,s.title));
    open.append(node('small','',s.shape+' · '+(s.team || '전체 팀컬러')));
    row.append(open,btn('삭제',()=>{
      if (!confirm('저장한 스쿼드 “'+s.title+'”을 삭제할까요?')) return;
      const next=library.filter(x=>x!==s);
      if (write('squads',next)) {library=next;sidePanel();}
    },'link'));
    box.append(row);
  }
  if (!library.length) box.append(node('p','muted','저장한 스쿼드가 없습니다.'));
  box.append(btn(media.example.team+' 예시 불러오기',()=>load(initial(true),'예시'),'secondary'),
    btn('새 스쿼드 만들기',()=>load(initial(false),'빈 스쿼드'),'secondary'));
  return box;
}
const tacticOptions={수비:['밸런스','후퇴','볼 터치 실수 시 압박','공 뺏긴 직후 압박','지속적인 압박'],
  공격:['밸런스','긴 패스','짧은 패스','빠른 빌드업'],너비:[1,2,3,4,5,6,7,8,9,10],깊이:[1,2,3,4,5,6,7,8,9,10]};
function tacticsPanel() {
  const el=node('div','orders');
  el.append(sectionTitle('팀 전술'));
  for (const [key,list] of Object.entries(tacticOptions)) {
    const label=node('label','',key);
    label.append(select(key,list,state.tactics[key],v=>change('팀 전술 · '+key,()=>state.tactics[key]=v)));
    el.append(label);
  }
  el.append(sectionTitle('개인 전술'),select('전술 적용 위치',slots.map(s=>[s.id,s.id+' · '+(player(s.id)?.name || '빈자리')]),focus,id=>{focus=id;render();}));
  const role=node('label','','검색 역할');
  role.append(select('검색 역할',roles,activeRole(focus),v=>change(focus+' 역할 변경',()=>{
    state.roleMap[focus]=v;selectedRole=v;
  })));
  el.append(role);
  for (const key of ['공격 참여도','수비 참여도']) {
    const label=node('label','',key);
    label.append(select(key,[1,2,3],state.orders[focus]?.[key]||2,v=>change(focus+' '+key,()=>{
      state.orders[focus]={...state.orders[focus],[key]:v};
    })));
    el.append(label);
  }
  el.append(btn('위치 초기화',()=>change('위치 초기화',()=>state.layout={}),'secondary'));
  return el;
}
function sidePanel() {
  $('panels').hidden=tactics;
  Array.from($('panels').children).forEach((b,i)=>pressed(b,tab===i));
  if (tactics) $('side').replaceChildren(tacticsPanel());
  else if (tab===0) $('side').replaceChildren(conditions(selectedRole));
  else if (tab===1) $('side').replaceChildren(saveForm());
  else {
    const log=node('div','history');
    log.append(sectionTitle('편집 히스토리',undo.length+' / 50'));
    if (!undo.length) log.append(node('p','muted','아직 편집 기록이 없습니다.'));
    undo.forEach((item,i)=>log.append(btn('#'+(undo.length-i)+'　'+item.label,()=>rewind(i))));
    $('side').replaceChildren(log);
  }
  $('undo').disabled=!undo.length;
}
function put(c,g) {
  if (allIds().some(id=>id!==picker && player(id)?.pid===c.pid)) return;
  const to=picker;
  dismissChoices();
  $('search').close();
  change(to+' · '+c.name+' 배치',()=>{
    state.picks[to]=c.spid;state.grades[c.spid]=g;
  });
}

const ordinaryTraits=[...traits].filter(t=>!data.gold.includes(t));
function traitImage(trait) {
  const icon=data.gold.includes(trait)?goldIcon(trait):
    img(media.trait(trait),'traitIcon');
  icon.title=icon.alt=trait;
  return icon;
}
const positions='GK SW RWB RB RCB CB LCB LB LWB RDM CDM LDM RM RCM CM LCM LM RAM CAM LAM RF CF LF RW RS ST LS LW'.split(' ');
const openComparison=bindComparison();
function statGrid(values,cls) {
  const box=node('div',cls);
  for (const [key,value] of Object.entries(values)) {
    const row=node('div','attribute');
    const band=Math.min(17,Math.floor(value/10));
    row.append(node('span','',key),node('b','stat v'+band,value));
    box.append(row);
  }
  return box;
}
function footLabel(c) {
  const foot=node('span','footLabel');
  const left=node(c.foot===2?'b':'span','','L'+(c.foot===2?5:c.weak));
  const right=node(c.foot===1?'b':'span','','R'+(c.foot===1?5:c.weak));
  foot.append(left,' - ',right);
  return foot;
}
function profile(c,id,g,value) {
  const search=$('search').open;
  const p=c.profile;
  const box=node('div','bio');
  const top=node('div','bioName');
  const link=node('a','external','선수 자세히 보기');
  link.href=playerURL(c,g);
  link.target='_blank';link.rel='noopener';
  const title=node('h2','',c.name);title.id='cardName';
  top.append(seasonImg(c.season),node('span','salary',c.salary),title,...(media.playerURL?[link]:[]));
  const ranks=node('div','bioPositions');
  for (const pos of [c.pos,positions[p?.preferredposition2]]) {
    if (!pos) continue;
    const code=positions.indexOf(pos);
    ranks.append(node('span',code>19?'fw':code>11?'mf':code>0?'df':'gk',pos),
      node('b','',TeamColors.overall(value.stats,pos)));
  }
  const parts=node('div','bioParts');
  if (p) {
    const body=(['','마름','보통','건장'][p.n4BodyType]||'')+(p.n1BodyOnly?'(고유)':'');
    for (const v of [p.birthdate?.replaceAll('-','.'),p.height+'cm',p.weight+'kg',body]) {
      if (v) parts.append(node('span','',v));
    }
    const stars=PlayerFilter.skill(p,g);
    const skill=node('span','stars','★'.repeat(stars));
    skill.append(node('span','','★'.repeat(6-stars)));
    parts.append(skill);
  }
  parts.append(footLabel(c));
  if (p?.internationalrep) parts.append(node('span','',['','일반선수','유명선수','탑클래스','월드클래스','레전더리'][p.internationalrep]));
  const clubs=node('div','bioClubs');
  if (p?.clubteam_kor?.trim()) clubs.append(img(media.club(c),''),p.clubteam_kor);
  if (p?.nationality_kor) clubs.append(img(media.nation(c),''),p.nationality_kor);
  const traits=node('div','bioTraits');
  traits.append(node('span','','특성'));
  for (const trait of c.traits || c.gold) {
    traits.append(traitImage(trait));
  }
  const controls=node('div','bioControls');
  controls.append('강화',gradeButton('강화 등급',g,v=>{
    if (search) setResultGrade(c,v);
    else changeGrade(c,v);
    details(c,id,v);
  }));
  controls.append(btn('비교',()=>openComparison(c,id,g),'compareFromDetail'));
  if (search && !allIds().some(slot=>player(slot)?.pid===c.pid)) {
    controls.append(btn('스쿼드에 추가',()=>{$('detail').close();put(c,g);},'green'));
  } else if (!search) {
    const edits=node('div','touchActions');
    edits.append(btn('시즌',e=>seasonChoices(e.currentTarget,id,c)),
      btn(data.sample?'유니폼':'사진',e=>photoChoices(e.currentTarget,c,id)),
      btn('삭제',()=>{
        $('detail').close();
        change(c.name+' 삭제',()=>delete state.picks[id]);
      }));
    controls.append(edits);
  }
  box.append(top,ranks,parts,clubs,traits,controls);
  return box;
}
function playerTabs(c,value,selected,g) {
  const section=node('section','playerTabs');
  const nav=node('div','tabTitles');
  const body=node('div','tabContents');
  function show(index) {
    openQuote=null;
    body.replaceChildren();
    [...nav.children].forEach((el,i)=>pressed(el,index===i));
    if (index===0) {
      const table=node('table','career');
      const head=table.createTHead().insertRow();
      for (const col of ['연도','클럽','임대 여부']) head.append(node('th','',col));
      const rows=table.createTBody();
      for (const [start,end,club,loan] of c.profile?.history || []) {
        const row=rows.insertRow();
        for (const text of [end?start+' ~ '+end:start,club,+loan?'임대':'-']) row.insertCell().textContent=text;
      }
      body.append(table);
      if (!rows.rows.length) body.append(node('p','muted','클럽 경력 없음'));
    } else if (index===1) {
      for (const [category,label] of Object.entries(colorName)) {
        const color=value.chosen[category];
        body.append(sectionTitle(label+' 팀컬러'),node('b','',color?color.name+' · '+color.lv+'단계':'미적용'));
        if (color) body.append(node('p','effect',describeEffects(color.effects)));
      }
      body.append(sectionTitle('보유 팀컬러'),node('p','muted',c.teams.join(' · ')));
    } else {
      const rows=[[c.spid,g]];
      function paint() {
        const record=quoteFor(rows);
        const info=Market.compare(cost(c,g),record.days);
        const list=node('div','gradeQuotes');
        for (const [level,price] of Object.entries(c.prices)) {
          const row=node('div','quote'+(+level===g?' chosenQuote':''),level+'강');
          row.append(node('b','',price && price!=='0'?BigInt(price).toLocaleString('ko-KR')+' BP':'시세 없음'));
          list.append(row);
        }
        const heading=node('div','quoteHeading',g+'강');
        heading.append(node('b','',g?bpLabel(cost(c,g),true):'시세 제외'));
        body.replaceChildren(heading);
        if (g) body.append(Market.changes(info),Market.chart(info),quoteStatus(rows,record));
        if (!record.stamp && !data.sample) {
          body.append(node('p','muted',new Date(c.summary_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' 조회'));
        }
        body.append(list);
      }
      openQuote={body,paint,rows};
      if (g && !data.sample) market.load(rows);
      paint();
    }
  }
  ['클럽 경력','팀컬러','시세'].forEach((label,i)=>nav.append(btn(label,()=>{
    show(i);
    if (matchMedia('(max-width: 610px)').matches) nav.scrollIntoView({block:'start'});
  })));
  section.append(nav,body);
  show(selected);
  return section;
}
function details(c,id,g) {
  const value=preview(c,id,g);
  const info=node('section','playerInfo');
  const heading=node('div','playerIntro');
  heading.append(playerCard(c,id,g,value),profile(c,id,g,value));
  info.append(heading,statGrid(TeamColors.summary(value.stats,c.pos==='GK'),'highlights'),
    statGrid(value.stats,'statGrid'));
  const current=$('detail').open?[...document.querySelectorAll('.tabTitles button')].findIndex(el=>el.getAttribute('aria-pressed')==='true'):0;
  $('attributes').replaceChildren(info,playerTabs(c,value,Math.max(0,current),g));
  if (!$('detail').open) {
    $('detail').showModal();
    $('detail').scrollTop=0;
  }
}
function render() {
  dismissChoices();
  setup();
  Array.from($('modes').children).forEach((el,i)=>pressed(el,!!i===tactics));
  $('shape').textContent=state.shape;
  const gs=new Set(allIds().filter(player).map(id=>grade(player(id))));
  const bulkGrade=gs.size===1?gs.values().next().value:(!gs.size && state.level!==1?state.level:'');
  bindGrade($('grade'),bulkGrade,g=>{
    change('전체 강화 적용',()=>{state.level=g;state.grades={};});
  },'bulk');
  $('view').textContent=views[state.view];
  pressed($('toggleGold'),state.goldView);
  $('toggleGold').querySelector('span').textContent=state.goldView?'ON':'OFF';
  summary();drawPitch();sidePanel();budgetStatus();
  schedulePrices();
  if ($('search').open) searchOptions();
  if (cards.length) write('current',state);
}
function showTab(i) {
  tab=i;tactics=false;render();
  if (matchMedia('(max-width: 900px)').matches) $('panels').scrollIntoView({block:'start'});
}
$('shape').onclick=()=>pickerList('shape',Object.keys(formations).map(id=>[id,id]),switchShape);
$('view').onclick=()=>pickerList('view',Object.entries(views),v=>change('표시 방식 · '+views[v],()=>state.view=v));
$('skin').onclick=showPitchColors;
$('toggleGold').onclick=()=>change('금특 표시 전환',()=>state.goldView=!state.goldView);
$('auto').onclick=autoFill;
$('undo').onclick=()=>rewind();
$('reset').onclick=()=>change('배치 초기화',()=>{state.picks={};state.grades={};state.layout={};state.photos={};});
$('library').onclick=()=>showTab(1);
$('save').onclick=()=>{showTab(1);$('side').querySelector('input').focus();};
for (const [i,b] of [...$('panels').children].entries()) b.onclick=()=>showTab(i);
for (const [i,b] of [...$('modes').children].entries()) b.onclick=()=>{
  tactics=i===1;render();
};
function theme(dark) {
  document.body.classList.toggle('night',dark);
  $('theme').querySelector('span').textContent=dark?'DARK':'LIGHT';
  pressed($('theme'),dark);
}
theme(read('dark',false));
$('theme').onclick=()=>{
  const dark=!document.body.classList.contains('night');
  theme(dark);write('dark',dark);
};

for (const el of document.querySelectorAll('dialog')) {
  el.querySelector('.close').onclick=()=>el.close();
  el.addEventListener('click',e=>{
    if (e.target===el) {
      const b=el.getBoundingClientRect();
      if (e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) el.close();
    }
  });
}
$('detail').onclose=()=>{
  openQuote=null;
  if ($('search').open) results(true);
};
document.addEventListener('keydown',e=>{
  if (document.querySelector('dialog[open]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key==='z' && !e.target.matches('input')) {e.preventDefault();rewind();}
});
$('source').textContent=(data.sample?'가상 데이터 · ':'로컬 DB ')+cards.length.toLocaleString('ko-KR')+'장';
if (!data.sample) {
  const last=read('lastQuote',null);
  if (last?.rows && last.prices) {
    market.remember(last.rows,last);
    applyPrices(last);
  }
  const checkPrices=()=>{
    if (document.hidden) return;
    market.load(marketRows());
    if ($('detail').open && openQuote) market.load(openQuote.rows);
  };
  setInterval(checkPrices,60000);
  document.addEventListener('visibilitychange',checkPrices);
}
render();
bindSharing();
if (!cards.length) $('side').textContent='선수 데이터가 없습니다.';
