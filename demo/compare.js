'use strict';

const PlayerComparison=(()=>{
  const TC=typeof module!=='undefined'?require('./team-colors'):TeamColors;
  const {price}=typeof module!=='undefined'?require('./market'):Market;

  function compare(pair,position,adapt) {
    const [a,b]=pair.map(({card,grade})=>{
      const value=TC.evaluate({},null,{card,grade,position},adapt);
      return {...value,price:price(card,grade)};
    });
    const [left,right]=pair.map(p=>p.card);
    const traits=(card,other)=>(card.traits || card.gold).map(name=>({
      name,gold:card.gold.includes(name),unique:!(other.traits || other.gold).includes(name)
    }));
    return {
      ratings:[a.ovr,b.ovr],prices:[a.price,b.price],
      difference:a.price==null || b.price==null?null:b.price-a.price,
      traits:[traits(left,right),traits(right,left)],
      stats:Object.values(TC.labels).map(name=>[name,a.stats[name],b.stats[name]])
    };
  }
  return {compare};
})();
if (typeof module!=='undefined') module.exports=PlayerComparison;

function bindComparison() {
  const dialog=$('comparison'),body=$('compareBody'),selectDialog=$('comparePicker');
  const pair=[null,null];
  const sides=['왼쪽','오른쪽'];
  let position='ST';
  const make=(card,g)=>card?{card,grade:g??grade(card)}:null;

  function choose(i) {
    const form=$('compareFind'),input=$('compareQuery'),list=$('compareList');
    const heading=$('compareFindTitle');
    heading.textContent=sides[i]+' 선수 선택';
    const current=allIds().filter(player).map(player);
    const other=pair[1-i]?.card;
    input.value='';
    function show() {
      list.replaceChildren();
      list.scrollTop=0;
      const term=PlayerFilter.normalize(input.value);
      let found;
      if (term) {
        found=cards.filter(c=>PlayerFilter.matchesName(c,term));
      } else {
        const suggestions=other?versions(other):[];
        found=[...new Set([...current,...suggestions])];
      }
      const all=!found.length && !term;
      const source=all?cards:found;
      const take=n=>PlayerFilter.sortCards(source,grade,TeamColors.gradeBonus,'ovr',n);
      let sorted=term || all?take(40):source;
      list.append(node('p','muted',term?found.length.toLocaleString('ko-KR')+'개 검색 결과':
        all?'전체 선수':other?'내 스쿼드 및 상대 선수의 다른 시즌':'내 스쿼드'));
      function page(offset) {
        if (offset && sorted.length<source.length) sorted=take(Infinity);
        for (const c of sorted.slice(offset,offset+40)) {
          const g=grade(c);
          const item=btn('',()=>{
            pair[i]=make(c,g);
            if (!pair[1-i]) position=c.pos;
            selectDialog.close();
            paint();
          },'compareChoice');
          item.setAttribute('aria-label',c.season+' '+c.name+' 비교 선택');
          item.append(seasonImg(c.season),node('b','',c.name),node('span','',c.pos),
            node('b','',registeredOvr(c)+TeamColors.gradeBonus[g]),rating(g),node('small','',bpLabel(cost(c,g))));
          list.append(item);
        }
        if (source.length>offset+40) {
          const next=btn('선수 더 보기',()=>{next.remove();page(offset+40);},'secondary');
          list.append(next);
        }
      }
      page(0);
    }
    form.onsubmit=e=>{e.preventDefault();input.blur();show();};
    input.oninput=e=>{if (!e.isComposing) show();};
    input.oncompositionend=show;
    show();
    selectDialog.showModal();
  }

  function selection(i) {
    const entry=pair[i];
    const area=node('section','duelPlayer');
    if (!entry) {
      area.append(btn('+ '+sides[i]+' 선수 선택',()=>choose(i),'addRival'));
      return area;
    }
    const {card:c,grade:g}=entry;
    const pick=btn('',()=>choose(i),'duelName');
    pick.setAttribute('aria-label',sides[i]+' 선수 변경 · '+c.season+' '+c.name);
    const label=node('span');
    const season=node('small','',c.season+' · '+c.pos);
    label.append(season,node('b','',c.name));
    pick.append(face(c),label,node('span','duelChange','변경'));
    const toolbar=node('div','duelGrade');
    toolbar.append(footLabel(c),gradeButton(sides[i]+' 비교 강화',g,v=>{entry.grade=v;paint();},'compact'));
    area.append(pick,toolbar);
    return area;
  }

  function paint() {
    dismissChoices();
    const top=node('section','duelTop');
    const controls=node('div','duelControls');
    const positionField=select('비교 기준 포지션',positions,position,v=>{position=v;paint();});
    controls.append(node('label','','기준 포지션'),positionField,
      node('small','','적응도 '+ADAPTATION+' · 팀컬러 제외'));
    top.append(controls,selection(0),selection(1));
    body.replaceChildren(top);
    if (!pair[0] || !pair[1]) {
      body.append(node('p','duelEmpty','선수 두 명을 고르면 같은 포지션에서 비교할 수 있습니다. 같은 선수의 다른 시즌도 선택할 수 있습니다.'));
      return;
    }
    const [a,b]=pair.map(p=>p.card);
    const report=PlayerComparison.compare(pair,position,ADAPTATION);
    function row(label,x,y,mode='') {
      const line=node('div','duelRow '+mode);
      const diff=x==null || y==null?null:y-x;
      const caption=node('span','',label);
      if (diff!=null) caption.append(node('small','',diff>0?'+'+diff:diff<0?'−'+(-diff):'동일'));
      const cell=(v,side)=>{
        const el=node('b',mode && diff && (diff>0)===(side===1)?'higher':'',v??'—');
        if (mode==='attributeBar') el.style.setProperty('--extent',100*v/Math.max(1,x,y)+'%');
        return el;
      };
      line.append(cell(x,0),caption,cell(y,1));
      body.append(line);
    }
    row(position+' OVR',...report.ratings,'duelOvr');
    row('급여',a.salary,b.salary);
    const prices=node('div','duelRow duelPrices');
    const delta=report.difference;
    const caption=node('span','','가치');
    caption.append(node('small','',delta==null?'차이 미확인':delta===0n?'동일':
      (delta>0n?'+':'−')+bpLabel(delta<0n?-delta:delta,true)));
    prices.append(node('b','',bpLabel(report.prices[0],true)),caption,node('b','',bpLabel(report.prices[1],true)));
    body.append(prices,node('p','duelNote','차이 = 오른쪽 − 왼쪽 · 보유 시세 기준'));
    const traits=node('div','duelTraits');
    for (const group of report.traits) {
      const list=node('div');
      if (!group.length) list.append(node('span','muted','특성 없음'));
      for (const t of group) {
        const chip=node('span',t.gold?'goldTrait':'',(t.gold?'★ ':'')+t.name);
        if (t.unique) chip.classList.add('uniqueTrait');
        list.append(chip);
      }
      traits.append(list);
    }
    body.append(sectionTitle('보유 특성','★ 금빛 특성 · 테두리는 단독 보유'),traits);
    body.append(sectionTitle('세부 능력치','같은 포지션 · 강화 반영'));
    for (const stat of report.stats) row(...stat,'attributeBar');
  }

  function open(card,id,g) {
    const same=slots.filter(s=>s.role===(id?activeRole(id):selectedRole) && player(s.id));
    const base=id || same[0]?.id || allIds().find(player);
    const first=card || player(base);
    const second=[player(base),...same.map(s=>player(s.id)),...allIds().map(player)].find(c=>c && c!==first);
    pair[0]=make(first,g);pair[1]=make(second);
    position=base && !isSub(base)?base:first?.pos || 'ST';
    paint();
    dialog.showModal();
    dialog.scrollTop=0;
  }
  $('compare').onclick=()=>open();
  selectDialog.onclose=()=>{
    $('compareList').replaceChildren();
    $('compareQuery').oninput=$('compareQuery').oncompositionend=$('compareFind').onsubmit=null;
  };
  dialog.onclose=()=>{body.replaceChildren();pair.fill(null);};
  return open;
}
