'use strict';
const directory=data.filters || {};
const leagues=directory.leagues || [];
const nations=directory.nations || [];
const clubs=directory.clubs || [];
const continents=new Map(nations.map(([id,,region])=>[id,region]));
const leagueByName=new Map(clubs.map(([,name,id])=>[PlayerFilter.normalize(name),id]));
PlayerFilter.ranges.price[2]=PlayerFilter.priceLimit(cards);
const colorsForSearch=Object.values(definitions).filter(d=>d.category!=='enhance' && d.id<90000000)
  .sort((a,b)=>a.name.localeCompare(b.name,'ko'));
const colorTypes={club:'클럽 팀컬러',nation:'국가 팀컬러',relation:'관계 팀컬러',special:'스페셜 팀컬러'};
const subscriptions=new Map(read('bookmarks',[]));
const collator=new Intl.Collator('ko');
const toPair=x=>[x,x];
const ownedTraits=[...data.gold,...ordinaryTraits].map(toPair);
let filters, source, order, rankingPosition, searched;
const rowGrades=new Map();
const foldedOpen=new Set();
const clubOptions=new Map();
let searchPool;

$('search').onclose=()=>{
  if ($('search').open) return;
  // "More" and folded season buttons close over the full sorted pool.
  $('results').replaceChildren();
  searchPool=null;
  rowGrades.clear();
  foldedOpen.clear();
  picker='';
  sidePanel();
};

function customPool(id,includeAssigned=false) {
  // The regular results and name suggestions share the same eligible cards
  // until the slot, role or team conditions change.
  const reuse=$('search').open && id===picker && !includeAssigned;
  if (reuse && searchPool) return searchPool;
  const taken=new Set(allIds().filter(s=>s!==id && player(s)).map(s=>player(s).pid));
  let eligible;
  if (isSub(id)) {
    eligible=cards.filter(c=>(includeAssigned || !taken.has(c.pid)) && (!state.team || c.teams.includes(state.team)));
  } else {
    const squad=squadState();
    eligible=Squad.candidates(squad,id);
    if (includeAssigned) {
      const role=activeRole(id);
      const rule=activeRules[role];
      const need=rule.min>slots.filter(s=>s.role===role && s.id!==id && (!player(s.id) || player(s.id).weak===5)).length;
      eligible.push(...cards.filter(c=>taken.has(c.pid) && Squad.matches(c,state.team,rule) && (!need || c.weak===5)));
    }
  }
  if ($('search').open && onlyFeature && state.feature)
    eligible=eligible.filter(c=>c.colorIds.includes(state.feature));
  if (reuse) searchPool=eligible;
  return eligible;
}

function searchGrade(g) {
  bindGrade($('findGrade'),g,level=>{
    rowGrades.clear();
    searchGrade(level);
    runSearch();
  },'compact');
}
function openSearch(id) {
  picker=id;
  focusRole(id);
  $('search').showModal();
  $('customOptions').open=false;
  $('filters').classList.remove('expanded');
  $('moreFilters').setAttribute('aria-expanded','false');
  resetSearch();
}
function resetSearch() {
  dismissChoices();
  onlyFeature=false;
  filters=PlayerFilter.defaults();
  source=0;order='ovr';rankingPosition='ST';
  rowGrades.clear();foldedOpen.clear();
  $('unique').checked=false;
  $('query').value='';
  $('filters').scrollTop=0;
  searchGrade(state.level);
  basicControls();
  buildSeasons();
  advancedControls();
  const rule=activeRules[activeRole(picker)];
  searched=Boolean(state.team || rule?.min || rule?.traits.length);
  searchOptions();
  $('query').focus({preventScroll:true});
}
function searchOptions() {
  searchPool=null;
  const role=activeRole(picker);
  const rule=activeRules[role];
  const summary=[state.team, state.feature && definitions[state.feature]?.name,
    onlyFeature && state.feature && '대상만',rule?.min && '양발 '+rule.min+'명 이상',rule?.traits.join(' / ')].filter(Boolean);
  const heading=$('customSummary');
  heading.replaceChildren(node('b','',isSub(picker)?'후보':picker+' · '+role),
    node('span','',summary.join(' · ') || '커스텀 조건'));
  heading.title=summary.join(' · ');
  $('moreFilters').replaceChildren(node('span','',heading.firstChild.textContent+
    (summary.length?' · '+heading.title:'')),node('b','','상세 검색 조건'));
  $('searchOptions').replaceChildren(conditions(role,true));
  if (summary.length) searched=true;
  results();
}
function runSearch() {
  searched=true;
  foldedOpen.clear();
  results();
}
function field(label,itemsForField,value,update,disabled=false) {
  const lazy=typeof itemsForField==='function';
  const active=lazy?(value && [value,value]):itemsForField.find(x=>x[0]===value);
  const button=btn(active ? active[1] : label,()=>{},'fieldButton');
  button.setAttribute('aria-label',label);
  button.setAttribute('aria-expanded','false');
  button.disabled=disabled;
  button.title=button.textContent;
  button.onclick=()=>{
    const list=lazy?itemsForField():itemsForField;
    const menu=node('div','searchMenu');
    menu.style.width=Math.max(158,button.offsetWidth)+'px';
    const items=node('div','menuItems');
    function fill(q='') {
      const term=PlayerFilter.normalize(q);
      const filtered=list.filter(([,name])=>PlayerFilter.normalize(name).includes(term));
      items.replaceChildren(...[[typeof value==='number'?0:'','전체'],...filtered].map(([k,title])=>{
        const b=btn(title,()=>{
          dismissChoices();
          update(k);
          runSearch();
        });
        if (label.startsWith('보유 특성') && k) b.prepend(traitImage(k));
        return pressed(b,k===value);
      }));
    }
    if (list.length>25) {
      const input=node('input');
      input.placeholder=label+' 검색';
      input.oninput=()=>fill(input.value);
      input.onkeydown=e=>{
        if (e.key==='Enter' && !e.isComposing) {e.preventDefault();items.children[1]?.click();}
      };
      menu.append(input);
    }
    fill();menu.append(items);
    choices(button,menu,'searchField');
    if (menu.isConnected) menu.querySelector('input')?.focus({preventScroll:true});
  };
  return button;
}
function toggle(label,active,update) {
  const b=pressed(btn(active?'ON':'OFF',()=>{update();runSearch();},'searchToggle'),active);
  b.setAttribute('aria-label',label);
  return b;
}
function typeahead(el,lookup,choose) {
  const list=node('div','suggestions');
  el.autocomplete='off';
  list.hidden=true;
  el.parentElement.append(list);
  let current=-1;
  const hide=()=>{list.hidden=true;current=-1;};
  el.addEventListener('input',()=>{
    hide();
    const term=PlayerFilter.normalize(el.value);
    if (term.length<2) return;
    const matches=lookup(term).slice(0,24);
    if (!matches.length) return;
    list.replaceChildren(...matches.map(([type,name,key])=>{
      const item=btn(name,()=>{hide();choose(key,name);});
      if (type) item.prepend(node('small','',type));
      item.onmousedown=e=>e.preventDefault();
      return item;
    }));
    list.hidden=false;
  });
  el.addEventListener('blur',hide);
  el.addEventListener('keydown',e=>{
    if (list.hidden || e.isComposing) return;
    const options=[...list.children];
    if (e.key==='Escape') {e.preventDefault();hide();}
    else if (e.key==='Enter') {
      if (current>=0) {e.preventDefault();options[current].click();}
      hide();
    } else if (e.key==='ArrowDown' || e.key==='ArrowUp') {
      e.preventDefault();
      current=current<0 && e.key==='ArrowUp'?options.length-1:
        (current+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;
      options.forEach((b,i)=>pressed(b,i===current));
      options[current].scrollIntoView({block:'nearest'});
    }
  });
}
function clubsFor(league,history) {
  const key=league || (history?'past':'current');
  if (clubOptions.has(key)) return clubOptions.get(key);
  const names=new Set(clubs.filter(([,,id])=>!league || id===league).map(([,name])=>name));
  if (!league) {
    for (const {profile} of cards) {
      if (profile?.clubteam_kor?.trim()) names.add(profile.clubteam_kor.trim());
      if (history) for (const [, ,club] of profile?.history || []) if (club?.trim()) names.add(club.trim());
    }
  }
  const items=[...names].sort(collator.compare).map(toPair);
  clubOptions.set(key,items);
  return items;
}
function basicControls() {
  const f=filters;
  const panel=$('basic');
  const left=node('div','clubHistory','클럽 경력');
  left.append(toggle('클럽 경력',f.history,()=>{
    f.history=!f.history; f.year=0;basicControls();
  }));
  const right=node('div','basicFields');
  const direct=node('div','direct');
  const input=node('input');
  input.placeholder='리그 / 팀컬러 직접 입력';
  direct.append(input);
  typeahead(input,term=>[
    ...leagues.map(([id,name])=>['리그',name,id]),
    ...colorsForSearch.map(d=>['팀컬러',d.name,d])
  ].filter(([,name])=>PlayerFilter.normalize(name).includes(term)),key=>{
    if (typeof key==='number') {f.league=key;f.club='';f.year=0;}
    else {f.category=key.kind;f.color=key.id;}
    basicControls();runSearch();
  });
  const choice=(key,label,items,disabled=false)=>field(label,items,f[key],v=>{
    f[key]=v;
    if (key==='league') {f.club='';f.year=0;}
    if (key==='club') f.year=0;
    if (key==='continent') f.nation=0;
    if (key==='category') f.color=0;
    basicControls();
  },disabled);
  const year=new Date().getFullYear();
  right.append(direct,choice('league','리그',leagues),
    choice('club','클럽',()=>clubsFor(f.league,f.history)),
    choice('year','전체',Array.from({length:year-1899},(_,i)=>toPair(year-i)),!f.history || !f.club),
    choice('continent','대륙',[...new Set(continents.values())].filter(Boolean).map(toPair)),
    choice('nation','국적',nations.filter(([,,region])=>!f.continent || region===f.continent)),
    choice('category','특성 팀컬러',Object.entries(colorTypes)),
    choice('color','팀컬러',colorsForSearch.filter(d=>!f.category || d.kind===f.category).map(d=>[d.id,d.name])),
    choice('foot','주발',[[1,'오른발'],[2,'왼발']]),
    choice('weak','약발',[1,2,3,4,5].map(toPair)));
  panel.replaceChildren(left,right);
}
function buildSeasons() {
  const grid=$('seasons');
  const ids=directory.seasons || [...localSeasons.keys()];
  grid.replaceChildren(...ids.map(id=>{
    const season=localSeasons.get(id);
    const title=season || directory.classes?.[id] || String(id);
    const b=btn('',()=>{
      const selected=filters.seasons;
      if (!selected.delete(season)) selected.add(season);
      pressed(b,selected.has(season));runSearch();
    });
    b.title=season?title:title+' · 로컬 데이터 없음';
    b.setAttribute('aria-label',title);
    b.disabled=!season;
    const logo=img(directory.icons?.[id] || media.season(season),'season',title);
    logo.addEventListener('error',()=>b.textContent=title.split(' ')[0]);
    b.append(logo);
    return pressed(b,filters.seasons.has(season));
  }));
  grid.hidden=false;
  $('foldClasses').setAttribute('aria-expanded','true');
  $('foldClasses').textContent='상세 닫기';
}

function rangeControl(key) {
  const [title,min,max,unit]=PlayerFilter.ranges[key];
  const values=filters.limits[key];
  const row=node('div','rangeRow');
  const middle=node('div','rangeTrack');
  const heading=node('b','',title);
  if (unit) heading.append(node('span','','('+unit+')'));
  const positions=node('div','rangeValues');
  const center=node('small');
  const fields=[],handles=[],notes=[];
  function paint() {
    const [lo,hi]=values;
    middle.style.setProperty('--lo',100*(lo-min)/(max-min)+'%');
    middle.style.setProperty('--hi',100*(hi-min)/(max-min)+'%');
    const format=v=>key==='price'?fmt(BigInt(v)*1000n):v.toLocaleString('ko-KR');
    center.textContent=format(Math.round((min+max)/2));
    for (let i=0;i<2;i++) {
      fields[i].value=key==='price'?values[i].toLocaleString('ko-KR'):values[i];
      handles[i].value=values[i];
      notes[i].textContent=key==='price'?'('+format(values[i])+')':'';
    }
    handles[0].style.zIndex=lo===max?'3':'1';
  }
  for (const i of [0,1]) {
    const input=node('input');
    input.type=key==='price'?'text':'number';
    input.inputMode=key==='score'?'decimal':'numeric';
    input.id=(i?'max':'min')+key[0].toUpperCase()+key.slice(1);
    input.setAttribute('aria-label',title+(i?' 최대':' 최소'));
    const handle=node('input');
    handle.type='range';
    handle.setAttribute('aria-label',input.getAttribute('aria-label')+' 슬라이더');
    for (const el of [handle,input]) {el.min=min;el.max=max;el.step=key==='score'?0.1:1;}
    const wrap=node('label');
    const note=node('small');
    wrap.append(input,note);
    notes.push(note);fields.push(input);handles.push(handle);positions.append(handle);
    const update=n=>{
      if (!Number.isFinite(n)) return;
      values[i]=Math.max(i?values[0]:min,Math.min(i?max:values[1],key==='score'?n:Math.round(n)));
    };
    handle.oninput=()=>{update(+handle.value);paint();};
    handle.onchange=runSearch;
    input.onfocus=()=>input.select();
    input.onchange=()=>{
      const raw=input.value.replaceAll(',','').trim();
      update(raw?Number(raw):i?max:min);paint();runSearch();
    };
    if (!i) row.append(wrap,middle);else row.append(wrap);
  }
  middle.append(heading,positions,center);paint();
  return row;
}
function advancedControls() {
  const root=$('advanced'), f=filters;
  root.replaceChildren();
  const section=title=>{
    const el=node('section','filterBlock');
    if (title) el.append(node('h3','',title));
    root.append(el);return el;
  };
  const pos=section('포지션');
  for (const [group,ids] of Object.entries(PlayerFilter.groups)) {
    const row=node('div','posButtons');
    const sets=[[group+' 전체',ids],...(group==='GK'?[]:ids.map(id=>[id,[id]]))];
    const refresh=()=>sets.forEach(([,values],i)=>pressed(row.children[i],values.every(id=>f.positions.has(id))));
    for (const [label,values] of sets) {
      row.append(btn(label,()=>{
        const remove=values.every(id=>f.positions.has(id));
        values.forEach(id=>remove?f.positions.delete(id):f.positions.add(id));
        refresh();runSearch();
      },group.toLowerCase()));
    }
    refresh();pos.append(row);
  }
  section().append(...['ovr','salary','price'].map(rangeControl));
  const abilities=section('세부 능력');
  f.abilities.forEach((ability,i)=>{
    const line=node('div','abilityRow');
    const name='세부 능력'+(i+1);
    const control=node('div','stepper');
    const input=node('input');
    input.type='number';input.min=0;input.max=200;input.value=ability.min;
    input.setAttribute('aria-label',name+' 이상');
    const set=v=>{
      ability.min=Math.min(200,Math.max(0,Math.round(v)));
      input.value=ability.min;
      if (ability.name) runSearch();
    };
    input.onchange=()=>set(Number(input.value));
    const label=node('label');
    label.append(input,node('small','','이상'));
    control.append(btn('−',()=>set(ability.min-1)),label,btn('+',()=>set(ability.min+1)));
    line.append(field(name,Object.values(TeamColors.labels).map(toPair),ability.name,v=>{
      ability.name=v;advancedControls();
    }),control);
    abilities.append(line);
  });
  const physical=section('고유 체형');
  physical.querySelector('h3').append(toggle('고유 체형',f.special,()=>{f.special=!f.special;advancedControls();}));
  const bodyTypes=node('div','bodyTypes');
  ['마름','보통','건장'].forEach((name,i)=>{
    bodyTypes.append(pressed(btn(name,()=>{
      f.body=f.body===i+1?0:i+1;advancedControls();runSearch();
    }),f.body===i+1));
  });
  physical.append(bodyTypes);
  const traits=section('보유 특성');
  traits.querySelector('h3').append(node('small','','OR'));
  f.traits.forEach((trait,i)=>traits.append(field('보유 특성'+(i+1),ownedTraits,trait,v=>{
    f.traits[i]=v;advancedControls();
  })));
  section().append(...['height','weight','birth'].map(rangeControl));
  const reps=section();
  reps.classList.add('abilityRow');
  reps.append(field('명성',['레전더리','월드클래스','탑클래스','유명선수','일반선수'].map((s,i)=>[5-i,s]),
    f.rep,v=>{f.rep=v;advancedControls();}),
    field('개인기',Array.from({length:6},(_,i)=>[6-i,'★'.repeat(6-i)]),f.stars,v=>{f.stars=v;advancedControls();}));
  section().append(rangeControl('score'));
}

function sourceCards(id) {
  const list=customPool(id,source===2 || source===3);
  let subset, listGrades=new Map();
  if (source===1) subset=directory.ranking?.[rankingPosition] || [];
  if (source===2) {
    subset=[...subscriptions.keys()].reverse();listGrades=subscriptions;
  }
  if (source===3) {
    for (const s of [state,...library]) {
      for (const spid of Object.values(s.picks)) if (!listGrades.has(spid)) {
        listGrades.set(spid,s.grades[spid]??s.level);
      }
    }
    subset=[...listGrades.keys()];
  }
  if (!subset) return {list,listGrades};
  const eligible=new Map(list.map(c=>[c.spid,c]));
  return {list:subset.map(spid=>eligible.get(spid)).filter(Boolean),listGrades};
}
function setResultGrade(card,grade) {
  rowGrades.set(card.spid,grade);
  results(true);
}
function results(keepPage=false) {
  if (!$('search').open) return;
  const container=$('results');
  const scroll=keepPage?container.scrollTop:0;
  const limit=keepPage?Math.max(40,container.querySelectorAll('.resultGroup').length):40;
  container.scrollTop=0;container.replaceChildren();
  [...$('sources').children].forEach((b,i)=>pressed(b,i===source));
  [...$('sort').children].forEach(b=>pressed(b,b.dataset.order===order));
  $('rankOptions').hidden=source!==1;
  document.querySelector('#search .sort').hidden=source===1;
  $('findGrade').hidden=source!==0;
  if (source===1) {
    const entries=Object.keys(directory.ranking || {}).filter(x=>x!=='전체').map(toPair);
    const selectRank=field('랭킹 포지션',entries,rankingPosition,v=>rankingPosition=v||'전체');
    if (rankingPosition==='전체') selectRank.textContent='전체';
    $('rankOptions').replaceChildren(selectRank);
  }
  const empty=message=>{
    const el=node('div','emptyResults');
    el.append(node('i','','SL'),node('span','',message));
    container.append(el);
  };
  if (!source && !searched) {empty('선수를 검색해 주세요.');return;}
  const id=picker;
  const {list,listGrades}=sourceCards(id);
  const base=+$('findGrade').value;
  const gradeOf=c=>rowGrades.get(c.spid) ?? listGrades.get(c.spid) ?? (source===1?1:base);
  const env={positions,continents,leagueByName,scores:directory.scores || {},
    term:PlayerFilter.normalize($('query').value)};
  let filtered=list;
  if (!source && PlayerFilter.hasFilters(filters)) {
    filtered=list.filter(c=>{
      env.grade=gradeOf(c);env.bonus=TeamColors.gradeBonus[env.grade];
      return PlayerFilter.matches(c,filters,env);
    });
  } else if (!source && env.term) {
    filtered=list.filter(c=>PlayerFilter.matchesName(c,env.term));
  }
  const folded=source!==1 && $('unique').checked;
  const sort=take=>PlayerFilter.sortCards(filtered,gradeOf,TeamColors.gradeBonus,order,take);
  const deferred=!folded && source!==1 && limit===40 && filtered.length>1000;
  const sorted=source===1?filtered:sort(deferred?limit:Infinity);
  let groups=folded?PlayerFilter.groupCards(sorted,true):sorted;
  const total=folded?groups.length:filtered.length;
  if (!groups.length) {
    if (source===2 && !subscriptions.size) empty('구독한 선수가 없습니다.');
    else if (!list.length && !source) empty('현재 팀컬러와 역할 조건을 만족하는 미배치 선수가 없습니다.');
    else empty('검색된 선수가 없습니다.');
    return;
  }
  const used=new Set(allIds().filter(player).map(slot=>player(slot).pid));
  let shown=0;
  function next(count=40) {
    for (const entry of groups.slice(shown,shown+count)) {
      const group=folded?entry:[entry];
      const block=node('div','resultGroup');
      const first=group[0];
      const children=node('div','otherClasses');
      function unfold() {
        const expand=!foldedOpen.has(first.pid);
        if (expand) foldedOpen.add(first.pid);else foldedOpen.delete(first.pid);
        setExpanded(expand);
      }
      function setExpanded(expand) {
        block.querySelector('.expandPlayer').setAttribute('aria-expanded',String(expand));
        children.hidden=!expand;
        if (expand && !children.children.length) {
          for (const c of group.slice(1)) children.append(row(c));
        }
      }
      function row(c) {
        return resultRow(c,id,gradeOf(c),used.has(c.pid));
      }
      const top=row(first);
      block.append(top);
      if (group.length>1) {
        const more=btn(String(group.length-1),unfold,'expandPlayer');
        more.setAttribute('aria-label',first.name+' 다른 클래스');
        top.querySelector('.rowActions').append(more);
        block.append(children);
        setExpanded(foldedOpen.has(first.pid));
      }
      container.append(block);
    }
    shown+=count;
    if (shown<total) {
      const more=btn('선수 더 보기',()=>{
        if (groups.length<total) groups=sort(Infinity);
        more.remove();next();
      },'secondary');
      container.append(more);
    }
  }
  next(limit);
  container.scrollTop=scroll;
}
function resultRow(c,id,current,used) {
  const row=node('div','result');
  const choose=()=>{if(!used) put(c,current);};
  const add=btn('',choose,'add');
  add.disabled=used;
  add.setAttribute('aria-label',c.season+' '+c.name+' 배치');
  const salary=node('span','salary');
  salary.append(node('span','',c.salary));
  const faceImg=face(c);
  faceImg.loading='lazy';
  const info=node('div','rowInfo');
  const nameLine=node('div','nameLine');
  const pos=node('span',positions.indexOf(c.pos)>19?'fw':positions.indexOf(c.pos)>11?'mf':c.pos==='GK'?'gk':'df',c.pos);
  const ovr=node('span','searchOvr');
  nameLine.append(seasonImg(c.season),node('b','',c.name),pos,ovr,footLabel(c));
  const below=node('div','rowBottom');
  const more=btn('미리보기',()=>details(c,id,current),'more');
  more.setAttribute('aria-label',c.season+' '+c.name+' 미리보기');
  const price=node('span','amount');
  const gradeWrap=node('div','rowGrade');
  const display=preview(c,id,current);
  price.textContent=bpLabel(cost(c,current));
  price.title=bpLabel(cost(c,current),true);
  ovr.textContent=registeredOvr(c)+TeamColors.gradeBonus[current];
  const score=directory.scores?.[c.spid];
  add.title=(used?'배치 중 · ':'')+(isSub(id)?c.pos:id)+' '+display.ovr+' · '+current+'강'+
    (score==null?'':' · 평점 '+score.toFixed(1));
  gradeWrap.append(gradeButton(c.season+' '+c.name+' 강화 등급',current,g=>setResultGrade(c,g)));
  below.append(gradeWrap,more,price);
  info.append(nameLine,below);
  const action=node('div','rowActions');
  const favorite=btn('',()=>{
    if (!subscriptions.delete(c.spid)) subscriptions.set(c.spid,current);
    write('bookmarks',[...subscriptions]);
    pressed(favorite,subscriptions.has(c.spid));
    if (source===2) results();
  },'favorite');
  favorite.setAttribute('aria-label',c.season+' '+c.name+' 구독');
  favorite.title='구독 선수';
  pressed(favorite,subscriptions.has(c.spid));
  const check=btn('✓',choose,'checkPlayer');
  check.title=used?'이미 배치된 선수':'선수 선택';
  check.setAttribute('aria-label',c.season+' '+c.name+' 선택');
  check.disabled=used;
  action.append(favorite,check);
  const badge=node('div','rowTrait');
  if (c.gold[0]) badge.append(goldIcon(c.gold[0]));
  row.append(salary,faceImg,info,badge,action,add);
  row.classList.toggle('assigned',used);
  return row;
}

function quickSearch(id,trigger) {
  const popup=node('form','quickPanel');
  const input=node('input');
  input.placeholder='선수명(2자 이상)';
  input.setAttribute('aria-label','빠른 검색 선수명');
  const submit=node('button','','검색');
  const list=node('div','quickResults');
  popup.append(btn('×',()=>dismissChoices(true),'quickClose'),input,submit,list);
  popup.onsubmit=e=>{
    e.preventDefault();
    const term=PlayerFilter.normalize(input.value);
    list.replaceChildren();
    if (term.length<2) {input.focus();return;}
    const matches=customPool(id).filter(c=>PlayerFilter.matchesName(c,term))
      .sort((a,b)=>registeredOvr(b)-registeredOvr(a));
    function show(offset) {
      for (const c of matches.slice(offset,offset+40)) {
        const button=btn('',()=>{picker=id;focusRole(id);put(c,state.level);picker='';});
        button.append(seasonImg(c.season),node('span','salary',c.salary),
          node('span','',registeredOvr(c)+TeamColors.gradeBonus[state.level]),node('b','',c.name));
        if (c.gold[0]) button.append(goldIcon(c.gold[0]));
        list.append(button);
      }
      if (offset+40<matches.length) {
        const more=btn('선수 더 보기',()=>{more.remove();show(offset+40);});
        list.append(more);
      }
    }
    show(0);
    if (!matches.length) list.append(node('p','muted','검색된 선수가 없습니다.'));
    const rect=popup.getBoundingClientRect();
    if (rect.bottom>innerHeight-6) popup.style.top=Math.max(5,innerHeight-6-rect.height)+'px';
  };
  choices(trigger,popup,'quick');
  if (popup.isConnected) input.focus({preventScroll:true});
}

$('sources').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
  source=i;rowGrades.clear();runSearch();
});
$('sort').querySelectorAll('button').forEach(b=>b.onclick=()=>{
  order=b.dataset.order;runSearch();
});
$('unique').onchange=runSearch;
$('foldClasses').onclick=()=>{
  const el=$('foldClasses');
  const closed=$('seasons').hidden=!$('seasons').hidden;
  el.setAttribute('aria-expanded',String(!closed));
  el.textContent=closed?'상세 보기':'상세 닫기';
};
$('query').oninput=()=>{source=0;runSearch();};
typeahead($('query'),term=>{
  const names=new Set();
  for (const card of customPool(picker)) {
    if (card.searchName.includes(term)) names.add(card.name);
    if (names.size===24) break;
  }
  return [...names].map(n=>['',n,n]);
},name=>{
    $('query').value=name;source=0;runSearch();
  });
$('moreFilters').onclick=()=>{
  const expanded=$('filters').classList.toggle('expanded');
  $('moreFilters').setAttribute('aria-expanded',String(expanded));
};
$('find').onsubmit=e=>{
  e.preventDefault();
  $('query').blur();
  source=0;
  runSearch();
  $('filters').classList.remove('expanded');
  $('moreFilters').setAttribute('aria-expanded','false');
};
$('clearFilters').onclick=resetSearch;
$('filters').onscroll=()=>$('filters').classList.toggle('scrolled',$('filters').scrollTop>0);
