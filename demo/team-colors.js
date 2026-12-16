'use strict';
const TeamColors = (() => {
  const labels = {
    sprintspeed:'속력', acceleration:'가속력', finishing:'골 결정력', shotpower:'슛 파워',
    longshots:'중거리 슛', positioning:'위치 선정', volleys:'발리슛', penalties:'페널티 킥',
    shortpassing:'짧은 패스', vision:'시야', crossing:'크로스', longpassing:'긴 패스',
    freekickaccuracy:'프리킥', curve:'커브', dribbling:'드리블', ballcontrol:'볼 컨트롤',
    agility:'민첩성', balance:'밸런스', reactions:'반응 속도', marking:'대인 수비',
    standingtackle:'태클', interceptions:'가로채기', headingaccuracy:'헤더', slidingtackle:'슬라이딩 태클',
    strength:'몸싸움', stamina:'스태미너', aggression:'적극성', jumping:'점프', composure:'침착성',
    gkdiving:'GK 다이빙', gkhandling:'GK 핸들링', gkkicking:'GK 킥',
    gkreflexes:'GK 반응속도', gkpositioning:'GK 위치 선정'
  };

  // Percentage weights inferred from 2,179 pairs of base stats and positional OVR.
  // Preserve the fractional part until all individual stat bonuses have been applied.
  const weights = {
    ST: {sprintspeed:5, acceleration:4, finishing:18, shotpower:10, longshots:3, positioning:13, volleys:2, shortpassing:5, dribbling:7, ballcontrol:10, reactions:8, headingaccuracy:10, strength:5},
    LW: {sprintspeed:6, acceleration:7, finishing:10, longshots:4, positioning:9, shortpassing:9, vision:6, crossing:9, dribbling:16, ballcontrol:14, agility:3, reactions:7},
    CF: {sprintspeed:5, acceleration:5, finishing:11, shotpower:5, longshots:4, positioning:13, shortpassing:9, vision:8, dribbling:14, ballcontrol:15, reactions:9, headingaccuracy:2},
    CAM: {sprintspeed:3, acceleration:4, finishing:7, longshots:5, positioning:9, shortpassing:16, vision:14, longpassing:4, dribbling:13, ballcontrol:15, agility:3, reactions:7},
    LM: {sprintspeed:6, acceleration:7, finishing:6, positioning:8, shortpassing:11, vision:7, crossing:10, longpassing:5, dribbling:15, ballcontrol:13, reactions:7, stamina:5},
    CM: {finishing:2, longshots:4, positioning:6, shortpassing:17, vision:13, longpassing:13, dribbling:7, ballcontrol:14, reactions:8, standingtackle:5, interceptions:5, stamina:6},
    CDM: {shortpassing:14, vision:4, longpassing:10, ballcontrol:10, reactions:7, marking:9, standingtackle:12, interceptions:14, slidingtackle:5, strength:4, stamina:6, aggression:5},
    LWB: {sprintspeed:6, acceleration:4, shortpassing:10, crossing:12, dribbling:4, ballcontrol:8, reactions:8, marking:7, standingtackle:8, interceptions:12, slidingtackle:11, stamina:10},
    CB: {sprintspeed:2, shortpassing:5, ballcontrol:4, reactions:5, marking:14, standingtackle:17, interceptions:13, headingaccuracy:10, slidingtackle:10, strength:10, aggression:7, jumping:3},
    LB: {sprintspeed:7, acceleration:5, shortpassing:7, crossing:9, ballcontrol:7, reactions:8, marking:8, standingtackle:11, interceptions:12, headingaccuracy:4, slidingtackle:14, stamina:8},
    SW: {shortpassing:5, ballcontrol:5, reactions:5, marking:15, standingtackle:15, interceptions:8, headingaccuracy:10, slidingtackle:15, strength:10, aggression:8, jumping:4},
    GK: {reactions:11, gkdiving:21, gkhandling:21, gkkicking:5, gkreflexes:21, gkpositioning:21}
  };
  const aliases = {LS:'ST', RS:'ST', LF:'CF', RF:'CF', RW:'LW', RM:'LM', RAM:'CAM', LAM:'CAM',
    LCM:'CM', RCM:'CM', RDM:'CDM', LDM:'CDM', RCB:'CB', LCB:'CB', RB:'LB', RWB:'LWB'};
  const gradeBonus = [-3,0,1,2,4,6,8,11,15,17,19,21,24,27];
  const thresholds = [[10003,3],[10002,5],[10001,8],[10004,11]];

  function weighted(stats,position) {
    const factors = weights[aliases[position] || position];
    let total = 0;
    for (const key in factors) total += stats[labels[key]]*factors[key];
    return total;
  }

  function overall(stats,position) {
    return Math.floor(weighted(stats,position)/100);
  }

  function registeredOvr(card) {
    return card.ovr[card.pos] ?? card.ovr[aliases[card.pos]];
  }

  function effectScore(effects,factors) {
    return effects.reduce((v,b)=>v+b.value*(b.type==='ovr'?100:(factors[b.type]||0)),0);
  }

  function groups(card,grade) {
    const ids = [...card.colorIds];
    for (const [id,min] of thresholds) if (grade>=min) ids.push(id);
    return ids;
  }

  // A single-team or single-nation color requires the same underlying club or nation.
  function key(id,card) {
    if (id===90000000) return card.club && card.league!==2028 ? 'club:'+card.club : null;
    if (id===91000000) return card.nation ? 'nation:'+card.nation : null;
    return id;
  }

  function count(entries) {
    const counts = new Map();
    const firstSeen=new Map();
    counts.set('firstSeen',firstSeen);
    for (const [index,{card,grade}] of entries.entries()) {
      for (const id of groups(card,grade)) {
        const k=key(id,card);
        if (k===null) continue;
        if (!counts.has(k)) firstSeen.set(k,index);
        counts.set(k,(counts.get(k)||0)+1);
      }
      // Equal +4 gold/platinum effects can carry different display names.
      if (grade>=8 && !counts.has('firstGold')) counts.set('firstGold',grade);
    }
    return counts;
  }

  // Inferred from guest lineups with equal positional contributions.
  // A tie can change the secondary stats even when the OVR stays the same.
  function winsTie(def,prev,effects,factors,counts) {
    if (def.category==='feature') {
      const sum=items=>items.reduce((n,b)=>n+b.value,0);
      const total=sum(effects)-sum(prev.effects);
      if (total) return total>0;
      const peak=items=>Math.max(...items.map(b=>b.value*(factors[b.type]||0)));
      const strongest=peak(effects)-peak(prev.effects);
      if (strongest) return strongest>0;
      const first=counts.get('firstSeen');
      const order=first?.get(def.id)-first?.get(prev.id);
      if (order) return order>0;
      return def.name>prev.name;
    }
    if (def.id===10004 && prev.id===10001) return counts.get('firstGold')<11;
    return def.id<prev.id;
  }

  function level(def,n) {
    let lv=0;
    for (const [stage,min] of Object.entries(def.minimums)) {
      if (n>=min) lv=Math.max(lv,Number(stage));
    }
    return lv;
  }

  function relatedFeatures(main,features,sharedPlayers) {
    if (main.kind==='club') return features.filter(f=>f.icon==='l'+main.team);
    if (main.kind==='nation') {
      // Year-specific badges can differ. A nationality embedded in a club
      // nickname must not turn that club's crest into a national badge.
      const name=' '+main.name+' ';
      const badges=new Set(features.filter(f=>f.icon && (' '+f.name+' ').includes(name)).map(f=>f.icon));
      return features.filter(f=>badges.has(f.icon));
    }
    return features.filter(f=>sharedPlayers.get(f.id)?.size>=f.minimums[1]);
  }

  // A requested feature constrains recruitment only. Each position gets
  // the strongest active effect in each category, even in a preview.
  function chooseColors(defs,counts,entry) {
    const {card,grade,position} = entry;
    const factors=weights[aliases[position] || position];
    const chosen={};
    if (counts) {
      for (const id of groups(card,grade)) {
        const def=defs[id], k=key(id,card);
        if (!def || k===null) continue;
        const n=counts.get(k)||0;
        const lv=level(def,n);
        if (!lv) continue;
        const effects=def.boosts[lv];
        const score=effectScore(effects,factors);
        const prev=chosen[def.category];
        if (!prev || score>prev.score || (score===prev.score && winsTie(def,prev,effects,factors,counts))) {
          chosen[def.category]={id,name:def.name,lv,n,score,effects};
        }
      }
    }
    return chosen;
  }

  function evaluate(defs,counts,entry,adapt) {
    const {card,grade,position}=entry;
    const chosen=chooseColors(defs,counts,entry);
    const delta={};
    let uniform=gradeBonus[grade]+adapt-1;
    for (const color of Object.values(chosen)) {
      for (const effect of color.effects) {
        if (effect.type==='ovr') uniform+=effect.value;
        else delta[effect.type]=(delta[effect.type]||0)+effect.value;
      }
    }
    const stats={};
    for (const stat in labels) {
      const name=labels[stat];
      stats[name]=card.stats[name]+uniform+(delta[stat]||0);
    }
    return {stats,chosen,ovr:overall(stats,position)};
  }

  function squad(defs,entries,adapt) {
    const counts=count(entries);
    const ratings={};
    let total=0,players=0;
    for (const entry of entries) {
      const value=evaluate(defs,counts,entry,adapt);
      ratings[entry.position]=value;
      if (entry.position!=='GK') {total+=value.ovr;players++;}
    }
    return {counts,ratings,average:players?Math.floor(total/players):0};
  }

  // Project guaranteed colors during search. Recompute all three color groups
  // for each finalist, including changes to players already on the pitch.
  function scoring(defs,slots,grade,adapt,affiliation,feature) {
    const field=slots.filter(s=>s.id!=='GK').length;
    // One point of displayed average outweighs the entire XI's tie-break sum.
    const rank=(sum,gk)=>(field?Math.floor((sum-gk)/field):0)*10000+sum;
    const effects=affiliation?.boosts[level(affiliation,slots.length)] || [];
    const points=new Map(slots.map(({id})=>{
      const factors=weights[aliases[id] || id];
      return [id,[effectScore(effects,factors),effectScore(feature?.boosts[1] || [],factors)]];
    }));
    function rating(card,id) {
      const [main,extra]=points.get(id);
      const bonus=main+(extra && card.colorIds.includes(feature.id)?extra:0);
      const base=bonus?Math.floor((weighted(card.stats,id)+bonus)/100):(card.ovr?.[aliases[id] || id] ?? card.fit[id]);
      return base+gradeBonus[grade(card)]+adapt-1;
    }
    function bonusFor(entry,counts) {
      const chosen=chooseColors(defs,counts,entry);
      return Object.values(chosen).reduce((n,color)=>n+color.score,0);
    }
    function scoreFor(entry,bonus) {
      const points=weighted(entry.card.stats,entry.position)+bonus;
      return Math.floor(points/100)+gradeBonus[entry.grade]+adapt-1;
    }
    function totals(entries,counts) {
      let sum=0,gk=0;
      for (const entry of entries) {
        const ovr=scoreFor(entry,bonusFor(entry,counts));
        sum+=ovr;
        if (entry.position==='GK') gk=ovr;
      }
      return {sum,gk};
    }
    const at=(picks,id)=>({position:id,card:picks[id],grade:grade(picks[id])});
    function evaluate(picks) {
      const entries=slots.map(({id})=>at(picks,id));
      const {sum,gk}=totals(entries,count(entries));
      return rank(sum,gk);
    }
    // Only colors reaching a threshold can affect an otherwise fixed XI.
    // Cards with the same active memberships share the other players' totals
    // and the weighted color contribution, even when their base stats differ.
    function replacements(picks,position) {
      const others=slots.filter(s=>s.id!==position).map(({id})=>at(picks,id));
      const existing=count(others),active=new Map(),cache=new Map();
      return card=>{
        const entry={card,grade:grade(card),position};
        let signature='';
        for (const id of groups(card,entry.grade)) {
          const k=key(id,card);
          if (k===null || !defs[id]) continue;
          if (!active.has(k)) active.set(k,level(defs[id],(existing.get(k)||0)+1));
          if (active.get(k)) signature+=k+',';
        }
        let context=cache.get(signature);
        if (!context) {
          const counts=count([...others,entry]);
          context={...totals(others,counts),bonus:bonusFor(entry,counts)};
          cache.set(signature,context);
        }
        const ovr=scoreFor(entry,context.bonus);
        return rank(context.sum+ovr,position==='GK'?ovr:context.gk);
      };
    }
    return {rating,rank,evaluate,replacements};
  }

  function summary(stats,keeper) {
    // Apply integer percentages before truncating once. Floating-point
    // coefficients can turn an exact 110 into 109.99999999999999.
    const mix = (...parts)=>Math.trunc(parts.reduce((sum,[key,w])=>sum+stats[labels[key]]*w,0)/100);
    if (keeper) return {
      다이빙:stats['GK 다이빙'], 핸들링:stats['GK 핸들링'], 킥:stats['GK 킥'],
      반응속도:stats['GK 반응속도'], 스피드:mix(['sprintspeed',60],['acceleration',40]),
      위치선정:stats['GK 위치 선정']
    };
    return {
      스피드:mix(['sprintspeed',55],['acceleration',45]),
      슛:mix(['finishing',45],['shotpower',20],['longshots',20],['positioning',5],['volleys',5],['penalties',5]),
      패스:mix(['shortpassing',35],['vision',20],['crossing',20],['longpassing',15],['freekickaccuracy',5],['curve',5]),
      드리블:mix(['dribbling',50],['ballcontrol',30],['agility',10],['balance',5],['reactions',5]),
      수비:mix(['marking',30],['standingtackle',30],['interceptions',20],['headingaccuracy',10],['slidingtackle',10]),
      피지컬:mix(['strength',50],['stamina',25],['aggression',20],['jumping',5])
    };
  }

  function lineOf(position) {
    const base=aliases[position] || position;
    if (base==='GK') return 'gk';
    if (['ST','CF','LW'].includes(base)) return 'fw';
    if (['CAM','LM','CM','CDM'].includes(base)) return 'mf';
    return 'df';
  }

  function lineAverages(entries,ratings) {
    return ['fw','mf','df','gk'].map(line=>{
      const group=entries.filter(e=>lineOf(e.position)===line);
      const mean=values=>values.length?Math.floor(values.reduce((a,b)=>a+b,0)/values.length):0;
      const physical=key=>mean(group.map(e=>e.card.profile?.[key]).filter(Number.isFinite));
      const values=group.map(e=>ratings[e.position]);
      const summaries=values.map(v=>summary(v.stats,line==='gk'));
      const stats={};
      for (const key of Object.keys(summaries[0] || summary({},line==='gk'))) {
        stats[key]=mean(summaries.map(s=>s[key]));
      }
      return {line,positions:group.map(e=>e.position),height:physical('height'),weight:physical('weight'),
        ovr:mean(values.map(v=>v.ovr)),stats};
    });
  }

  return {labels,aliases,gradeBonus,overall,registeredOvr,level,relatedFeatures,count,evaluate,squad,scoring,summary,lineOf,lineAverages};
})();
if (typeof module!=='undefined') module.exports=TeamColors;
