// Manual search uses the tactical role. Only automatic GK assignment checks position.
const Squad = (() => {
  const {aliases}=typeof module!=='undefined'?require('./team-colors'):TeamColors;
  const roles = ['톱','윙','볼란치','공미','풀백','센터백','골키퍼'];
  const formations = {
    '4-2-3-1':'ST / LM CAM RM / LDM RDM / LB LCB RCB RB',
    '4-4-2':'LS RS / LM LCM RCM RM / LB LCB RCB RB',
    '4-2-2-2':'LS RS / LAM RAM / LDM RDM / LB LCB RCB RB',
    '4-2-1-3':'LW ST RW / CAM / LDM RDM / LB LCB RCB RB',
    '4-3-3':'LW ST RW / LCM CM RCM / LB LCB RCB RB',
    '4-1-2-3':'LW ST RW / LCM RCM / CDM / LB LCB RCB RB',
    '4-1-2-1-2':'LS RS / CAM / LM CDM RM / LB LCB RCB RB',
    '4-1-4-1':'ST / LM LCM RCM RM / CDM / LB LCB RCB RB',
    '4-2-4':'LW LS RS RW / LDM RDM / LB LCB RCB RB',
    '3-4-3':'LW ST RW / LM LCM RCM RM / LCB CB RCB',
    '3-5-2':'LS RS / LM CAM RM / LDM RDM / LCB CB RCB',
    '5-3-2':'LS RS / LCM CM RCM / LWB LCB CB RCB RWB',
    '5-2-3':'LW ST RW / LDM RDM / LWB LCB CB RCB RWB'
  };
  const bench = Array.from({length:7},(_,i)=>'SUB'+(i+1));

  function roleOf(id) {
    if (['LM','RM','LW','RW','LAM','RAM'].includes(id)) return '윙';
    const base = aliases[id] || id;
    if (base==='ST' || base==='CF') return '톱';
    if (base==='CM' || base==='CDM') return '볼란치';
    if (base==='CAM') return '공미';
    if (base==='CB') return '센터백';
    return base==='GK'?'골키퍼':'풀백';
  }
  function lineup(shape) {
    const lines = formations[shape].split(' / ');
    const slots = [];
    lines.forEach((line,index)=>{
      const row = line.split(' ');
      const n = row.length;
      const spread = n===2 ? (index===0 ? 32 : row[0]==='LAM' ? 66 : 37) : [60,63,70,77][index];
      row.forEach((id,i)=>{
        let x = n===1?50:50+(i/(n-1)-0.5)*spread;
        let y = (lines.length===3?[11.5,40,64.5]:[11.5,35.5,51.5,75.5])[index];
        if (n===4 && index>0) x=[10,34,66,90][i];
        if (n>=3 && (i===0 || i===n-1)) {
          if (index===0) y+=2;
          else if (lines.length===3) y-=index===1?2:1.5;
          else y-=index===2?8.5:8;
        }
        if (shape==='4-1-2-3' && index===1) y=38;
        if (shape==='4-1-2-1-2' && id==='CDM') y=59.5;
        if (shape==='3-5-2' && roleOf(id)==='윙') x=i===0?17:83;
        if (shape==='3-5-2' && id==='CB') y=64.5;
        if (n===2 && roleOf(id)==='윙') y=27.5;
        if (id==='LB' || id==='RB') x=id==='LB'?12.5:87.5;
        if (shape==='4-2-3-1' && roleOf(id)==='윙') x=id==='LM'?21:79;
        if (shape==='4-4-2') {
          // The forward and midfield lines narrow towards the far end of the pitch.
          x=[[38.5,60.7],[20.3,37.6,62.2,80.4],[13.3,36.3,63.8,86.8]][index][i];
          y=[[11.8,11.8],[32,36.4,36.4,32.5],[61,62.6,62.6,61]][index][i];
        }
        slots.push({id,x,y,role:roleOf(id)});
      });
    });
    return [...slots,{id:'GK',role:'골키퍼',x:50,y:shape==='4-4-2'?78:shape.startsWith('4-')?84:88.5}];
  }
  const defaultRules = () => Object.fromEntries(roles.map(r=>[r,{min:0,traits:[]}]));

  function forFormation(rules,slots) {
    return Object.fromEntries(Object.entries(rules).map(([role,rule])=>{
      const count=slots.filter(s=>s.role===role).length;
      return [role,{...rule,min:Math.min(rule.min,count)}];
    }));
  }

  function matches(card, team, rule) {
    return (!team || card.teams.includes(team)) &&
      (!rule.traits.length || rule.traits.some(t => card.gold.includes(t)));
  }

  function candidates({slots, picks, cards, team, rules}, target) {
    const role = slots.find(s => s.id === target).role;
    const rule = rules[role];
    const others = slots.filter(s => s.role === role && s.id !== target);
    const taken = new Set(Object.entries(picks).filter(([id]) => id !== target)
      .map(([, c]) => c.pid));
    const pool = cards.filter(c => !taken.has(c.pid) && matches(c, team, rule));
    const needed = rule.min - others.filter(s => picks[s.id]?.weak === 5).length;
    if (needed<=0) return pool;
    const dual = new Set(pool.filter(c => c.weak === 5).map(c => c.pid));
    const vacant = others.filter(s => !picks[s.id]).length;
    // Another class of this same person cannot fill the second wing.
    return pool.filter(c => needed - Number(c.weak === 5) <=
      Math.min(vacant, dual.size - Number(dual.has(c.pid))));
  }

  // The cap is shared by the roster, the progress bar and automatic selection.
  const salaryCap=315;
  const beamWidth=256;
  const exhaustiveLimit=2048;
  const pairWidth=8;
  const wage=c=>c.salary ?? 0;

  // At a fixed salary and identical quotas at most n-1 better players
  // can be occupied elsewhere. Keep n distinct identities in stable order.
  function keepBest(bin,card,cost,dual,bonus,score,n) {
    if (bin.length===n && score<=bin[n-1].score) return;
    const same=bin.findIndex(o=>o.card.pid===card.pid);
    if (same>=0) {
      if (bin[same].score>=score) return;
      bin.splice(same,1);
    }
    let i=bin.length;
    while (i>0 && bin[i-1].score<score) i--;
    bin.splice(i,0,{card,cost,dual,bonus,score});
    if (bin.length>n) bin.pop();
  }

  // From a price-sorted bin keep inexpensive alternatives, including a
  // lower-rated season when its BP cost makes the difference.
  function addPriced(bin,o,n) {
    const {cheap,leaders}=bin;
    if (cheap.length<n && !cheap.some(x=>x.card.pid===o.card.pid)) cheap.push(o);
    if (!leaders.length || o.score>leaders.at(-1).score) {
      if (leaders.at(-1)?.bp===o.bp) leaders.pop();
      leaders.push(o);
    }
  }

  const comparePartial=(a,b)=>b.rank-a.rank || b.money-a.money || (a.bp===b.bp?0:a.bp>b.bp?-1:1);
  function trimBeam(options) {
    options.sort(comparePartial);
    const seen=new Set();
    let kept=0;
    for (const option of options) {
      if (!option.lineup) {
        const {partial,o,dual,keeper}=option;
        const lineup=partial.lineup.concat(o.card);
        const total=partial.total+o.score;
        // Symmetric positions can generate identical permutations.
        const key=lineup.map(c=>c.spid??c.pid).sort().join(',')+'|'+total+'|'+dual+'|'+keeper;
        Object.assign(option,{lineup,total,key});
      }
      if (seen.has(option.key)) continue;
      seen.add(option.key);
      options[kept++]=option;
      if (kept===beamWidth) break;
    }
    options.length=kept;
    return kept===beamWidth?options.at(-1):null;
  }

  // Fallback for tight budgets. For feasibility, field slots of a role are
  // interchangeable so reserve its first slots for two-footed players.
  function cheapest(tasks,need,budget,bpCap) {
    const players=new Map();
    for (const [i,t] of tasks.entries()) {
      const seen=new Map();
      const sorted=t.pool.slice().sort((a,b)=>a.cost-b.cost || (a.bp===b.bp?0:a.bp<b.bp?-1:1));
      for (const option of sorted) {
        const {card,dual,bonus}=option;
        if (t.reserve && !dual) continue;
        const k=bpCap==null?bonus:option.cost*2+bonus;
        if (!seen.has(k)) seen.set(k,new Set());
        const ids=seen.get(k);
        // At most n-1 cheaper players can be occupied by other slots.
        if (ids.size===tasks.length || ids.has(card.pid)) continue;
        ids.add(card.pid);
        if (!players.has(card.pid)) players.set(card.pid,[]);
        players.get(card.pid).push({i,option});
      }
    }
    const width=need+1;
    const end=(1<<tasks.length)*width-1;
    const dp=Array(end+1);
    dp[0]=[{cost:0,bp:0n}];
    for (const choices of players.values()) {
      // Descending masks prevent using two seasons of the same player.
      for (let k=end-1;k>=0;k--) {
        if (!dp[k]) continue;
        const mask=Math.floor(k/width);
        for (const {i,option} of choices) {
          if (mask & (1<<i)) continue;
          const next=(mask | (1<<i))*width+Math.min(need,k%width+option.bonus);
          for (const prev of dp[k]) {
            const cost=prev.cost+option.cost,bp=prev.bp+option.bp;
            if (cost>budget || (bpCap!=null && bp>bpCap)) continue;
            // A lower salary can require more BP. Retain both ways to
            // complete the same subset until one is cheaper on both axes.
            const frontier=dp[next] || [];
            if (frontier.some(p=>p.cost<=cost && p.bp<=bp)) continue;
            const entry={prev,cost,bp,i,option};
            dp[next]=frontier.filter(p=>p.cost<cost || p.bp<bp);
            dp[next].push(entry);
            if (next===end) {
              const solution=[];
              for (let p=entry;p.prev;p=p.prev) solution[p.i]=p.option;
              return solution;
            }
          }
        }
      }
    }
    return null;
  }

  function complete(state) {
    const {slots,picks,cards,team,rules,feature}=state;
    const cap=state.salaryCap ?? salaryCap;
    const {bpCap,benchBP=0n}=state;
    const limited=bpCap!=null;
    if (limited && (benchBP==null || benchBP>bpCap)) return null;
    let remaining=limited?bpCap-benchBP:null;
    const prices=new Map();
    const price=c=>limited?prices.get(c):0n;
    const rating=state.rating || ((c,id)=>c.fit?.[id] ?? c.ovr?.[id] ?? 0);
    const hasFeature=c=>Number(!!feature && c.colorIds.includes(feature.id));
    const fixed=new Set();
    let budget=cap, need=feature?.minimums[1] ?? 0;
    for (const {id,role} of slots) {
      const c=picks[id];
      if (!c) continue;
      if (!matches(c,team,rules[role]) || fixed.has(c.pid) || (id==='GK' && c.pos!=='GK')) return null;
      fixed.add(c.pid);
      if (limited) {
        const bp=state.price(c);
        if (bp==null || bp>remaining) return null;
        prices.set(c,bp);
        remaining-=bp;
      }
      budget-=wage(c);
      need=Math.max(0,need-hasFeature(c));
    }
    const n=slots.length-fixed.size;
    if (budget<0 || need>n) return null;
    const available=cards.filter(c=>{
      if (fixed.has(c.pid) || wage(c)>budget || (team && !c.teams.includes(team)) || (need===n && !hasFeature(c))) return false;
      if (!limited) return true;
      const bp=state.price(c);
      if (bp==null || bp>remaining) return false;
      prices.set(c,bp);
      return true;
    });
    if (limited) available.sort((a,b)=>price(a)===price(b)?0:price(a)<price(b)?-1:1);
    const groups=[];
    for (const [role,rule] of Object.entries(rules)) {
      const group=slots.filter(s=>s.role===role);
      if (!group.length) continue;
      const free=group.filter(s=>!picks[s.id]);
      const min=Math.max(0,rule.min-group.filter(s=>picks[s.id]?.weak===5).length);
      if (min>free.length) return null;
      if (!free.length) continue;
      const pool=available.filter(c=>matches(c,null,rule) && (min<free.length || c.weak===5));
      if (pool.length<free.length) return null;
      groups.push({free,min,pool});
    }
    if (!n) return {...picks};
    if (n===1) {
      const group=groups[0];
      if (!group) return null;
      const id=group.free[0].id;
      const score=state.replacements?.(picks,id) || (c=>state.evaluate?
        state.evaluate({...picks,[id]:c}):rating(c,id));
      let best=null,value=-Infinity;
      for (const card of group.pool) {
        if (id==='GK' && card.pos!=='GK') continue;
        const candidate=score(card);
        if (!best || candidate>value || (candidate===value && wage(card)<wage(best))) {
          best=card;
          value=candidate;
        }
      }
      return best?{...picks,[id]:best}:null;
    }
    // Keep roles contiguous so only one role's remaining weak-foot quota
    // is needed in the salary table at any given step.
    const keeperFirst=g=>Number(g.free.some(s=>s.id==='GK'));
    groups.sort((a,b)=>keeperFirst(b)-keeperFirst(a) || a.pool.length-b.pool.length);
    const tasks=[];
    const exhaustive=groups.reduce((size,g)=>size*g.pool.length**g.free.length,1)<=exhaustiveLimit;
    for (const {free,min,pool} of groups) {
      free.sort((a,b)=>Number(b.id==='GK')-Number(a.id==='GK'));
      free.forEach(({id,role},index)=>{
        const bins=new Map();
        const trim=!exhaustive && pool.length>3000;
        for (const card of pool) {
          if (id==='GK' && card.pos!=='GK') continue;
          const cost=wage(card), dual=Number(min>0 && card.weak===5), bonus=need?hasFeature(card):0;
          const key=cost*4+dual*2+bonus;
          if (!bins.has(key)) bins.set(key,{top:[],cheap:[],leaders:[]});
          const bin=bins.get(key),score=rating(card,id);
          if (trim) keepBest(bin.top,card,cost,dual,bonus,score,n);
          else bin.top.push({card,cost,dual,bonus,score});
          if (limited && !exhaustive && (bin.cheap.length<n || score>bin.leaders.at(-1).score))
            addPriced(bin,{card,cost,dual,bonus,score,bp:price(card)},n);
        }
        const options=[], best=[];
        for (const {top:bin,cheap,leaders} of bins.values()) {
          if (!trim) bin.sort((a,b)=>b.score-a.score);
          bin[0].minBP=cheap[0]?.bp ?? 0n;
          best.push(bin[0]);
          // With a few gaps left, keep alternate seasons too. They may
          // activate a color for players already in the squad.
          if (exhaustive || (!trim && state.evaluate && n<=3 && bin.length<=32)) {
            options.push(...bin);
            continue;
          }
          const seen=new Set(),taken=limited?new Set():null;
          for (const option of bin) {
            if (seen.has(option.card.pid)) continue;
            options.push(option);
            taken?.add(option.card);
            seen.add(option.card.pid);
            if (seen.size===n) break;
          }
          if (limited) {
            for (const option of [...cheap,...leaders]) {
              if (!taken.has(option.card)) options.push(option);
              taken.add(option.card);
            }
          }
        }
        for (const o of options) o.bp=price(o.card);
        tasks.push({id,role,pool:options,alternates:trim?options.map(o=>o.card):pool,
          best,min,reserve:index<min,left:free.length-index-1,memo:new Map()});
      });
    }
    if (tasks.length!==n) return null;

    let best=null, bestValue=-Infinity, bestSalary=Infinity, bestBP;
    function consider(selected,cost) {
      if (cost>cap) return;
      const bp=limited?slots.reduce((sum,{id})=>sum+price(selected[id]),benchBP):0n;
      if (limited && bp>bpCap) return;
      const value=state.evaluate?state.evaluate(selected):
        slots.reduce((sum,{id})=>sum+rating(selected[id],id),0);
      if (value>bestValue || (value===bestValue && (cost<bestSalary || (cost===bestSalary && bp<bestBP)))) {
        best={...selected};bestValue=value;bestSalary=cost;bestBP=bp;
      }
    }
    // Small searches (often the last few slots) can include every season
    // and every team-color interaction without pruning.
    if (exhaustive) {
      const selected={...picks};
      function visit(i,money,features,dual,bp) {
        if (features>n-i) return;
        if (i===n) return consider(selected,cap-money);
        const task=tasks[i];
        for (const o of task.pool) {
          if (o.cost>money || (limited && o.bp>bp) || dual-o.dual>task.left || fixed.has(o.card.pid)) continue;
          fixed.add(o.card.pid);
          selected[task.id]=o.card;
          visit(i+1,money-o.cost,Math.max(0,features-o.bonus),
            task.left?Math.max(0,dual-o.dual):tasks[i+1]?.min,limited?bp-o.bp:null);
          fixed.delete(o.card.pid);
        }
      }
      visit(0,budget,need,tasks[0].min,remaining);
      return best;
    }
    // Multiple-choice knapsack ignoring duplicate identities gives an optimistic
    // bound for each remaining salary and both quotas. Enforce identities below.
    const done={score:0,bp:0n};
    function bound(i,money,featureLeft,dualLeft) {
      if (money<0 || featureLeft>n-i) return null;
      if (i===n) return done;
      const t=tasks[i];
      const key=(money*(n+1)+featureLeft)*(n+1)+dualLeft;
      if (t.memo.has(key)) return t.memo.get(key);
      let score=-Infinity,bp=null;
      for (const o of t.best) {
        if (dualLeft-o.dual>t.left || o.cost>money) continue;
        const rest=bound(i+1,money-o.cost,Math.max(0,featureLeft-o.bonus),
          t.left?Math.max(0,dualLeft-o.dual):tasks[i+1]?.min);
        if (!rest) continue;
        score=Math.max(score,o.score+rest.score);
        const price=o.minBP+rest.bp;
        if (bp==null || price<bp) bp=price;
      }
      const best=bp==null?null:{score,bp};
      t.memo.set(key,best);
      return best;
    }
    const start=bound(0,budget,need,tasks[0].min);
    if (!start || (limited && start.bp>remaining)) return null;

    // Rank partial lineups by their optimistic finish. Keep alternatives for
    // competing player IDs, then re-score finalists with actual team bonuses.
    const manual=slots.reduce((sum,{id})=>sum+(picks[id]?rating(picks[id],id):0),0);
    const keeper=picks.GK?rating(picks.GK,'GK'):0;
    let beam=[{lineup:[],money:budget,bp:remaining,features:need,dual:tasks[0].min,total:manual,keeper}];
    for (const [i,t] of tasks.entries()) {
      const next=[];
      let cutoff=null;
      for (const partial of beam) {
        const {money,bp,features,dual,total,lineup}=partial;
        for (const o of t.pool) {
          if (o.cost>money || (limited && o.bp>bp) || dual-o.dual>t.left) continue;
          const f=Math.max(0,features-o.bonus);
          const d=t.left?Math.max(0,dual-o.dual):tasks[i+1]?.min;
          const rest=bound(i+1,money-o.cost,f,d);
          if (!rest || (limited && rest.bp+o.bp>bp) || lineup.some(c=>c.pid===o.card.pid)) continue;
          const gk=t.id==='GK'?o.score:partial.keeper;
          const upper=total+o.score+rest.score;
          const rank=state.rank?state.rank(upper,gk):upper;
          if (cutoff && rank<cutoff.rank) continue;
          const option={partial,o,features:f,dual:d,keeper:gk,rank,money:money-o.cost,bp:limited?bp-o.bp:null};
          if (cutoff && comparePartial(option,cutoff)>=0) continue;
          next.push(option);
          if (next.length>=beamWidth*8) cutoff=trimBeam(next);
        }
      }
      trimBeam(next);
      beam=next.map(({lineup,money,bp,features,dual,total,keeper})=>({lineup,money,bp,features,dual,total,keeper}));
      if (!beam.length) break;
    }

    if (!beam.length) {
      let fallback=cheapest(tasks,need,budget,remaining);
      // A custom role can include both GK and field positions. Also try
      // meeting its entire weak-foot quota with the field positions.
      const first=tasks[0];
      if (!fallback && first.id==='GK' && first.reserve && first.min<=first.left) {
        first.reserve=false;
        tasks[first.min].reserve=true;
        fallback=cheapest(tasks,need,budget,remaining);
      }
      if (!fallback) return null;
      beam=[{lineup:fallback.map(o=>o.card)}];
    }
    for (const {lineup} of beam) {
      const selected={...picks};
      let cost=cap-budget;
      for (const [i,c] of lineup.entries()) {
        selected[tasks[i].id]=c;
        cost+=wage(c);
      }
      consider(selected,cost);
    }

    // Rebalance salary between two automatic slots at a time. Retain the
    // other nine selections and compare full, bonus-adjusted lineups.
    for (let i=0;i<n-1;i++) for (let j=i+1;j<n;j++) {
      const a=tasks[i], b=tasks[j];
      const other=slots.filter(s=>s.id!==a.id && s.id!==b.id);
      const used=new Set(other.map(s=>best[s.id].pid));
      const paid=bestSalary-wage(best[a.id])-wage(best[b.id]);
      const spare=limited?bpCap-bestBP+price(best[a.id])+price(best[b.id]):null;
      const missing=feature?feature.minimums[1]-other.filter(s=>hasFeature(best[s.id])).length:0;
      const dualNeed=role=>rules[role].min-other.filter(s=>s.role===role && best[s.id].weak===5).length;
      const left=dualNeed(a.role),right=dualNeed(b.role);
      const pool=t=>t.pool.filter(o=>o.cost<=cap-paid && (!limited || o.bp<=spare) && !used.has(o.card.pid));
      const second=pool(b).sort((p,q)=>q.score-p.score);
      const pairs=[];
      const splits=new Map();
      let floor=-Infinity;
      for (const x of pool(a)) for (const y of second) {
        const score=x.score+y.score;
        if (score<floor) break;
        if (x.card.pid===y.card.pid || paid+x.cost+y.cost>cap || (limited && x.bp+y.bp>spare)) continue;
        if (x.bonus+y.bonus<missing) continue;
        if (a.role===b.role?x.dual+y.dual<left:x.dual<left || y.dual<right) continue;
        // Retain alternate salary splits even when the first few pairs
        // all have identical wages and would crowd them out.
        const key=x.cost*(cap+1)+y.cost;
        if (!splits.has(key) || splits.get(key).score<score) {
          splits.set(key,{x,y,score});
          // At most pairWidth distinct splits can be consumed by the first
          // shortlist. A lower score cannot displace any of the next ones.
          if (splits.size>=pairWidth*4) {
            const top=[...splits].sort((a,b)=>b[1].score-a[1].score).slice(0,pairWidth*2);
            floor=top.at(-1)[1].score;
            splits.clear();
            for (const [k,pair] of top) splits.set(k,pair);
          }
        }
        if (pairs.length===pairWidth && score<=pairs.at(-1).score) continue;
        pairs.push({x,y,score});
        pairs.sort((p,q)=>q.score-p.score);
        if (pairs.length>pairWidth) pairs.pop();
      }
      const tried=new Set(pairs.map(({x,y})=>x.cost*(cap+1)+y.cost));
      const alternatives=[...splits].filter(([k])=>!tried.has(k)).map(([,pair])=>pair);
      pairs.push(...alternatives.sort((a,b)=>b.score-a.score).slice(0,pairWidth));
      for (const {x,y} of pairs) {
        consider({...best,[a.id]:x.card,[b.id]:y.card},paid+x.cost+y.cost);
      }
    }
    // Revisit near ties (including other seasons) with actual bonuses.
    // Keep the original best unless full lineup evaluation confirms a gain.
    if (state.replacements) for (const {id,role,alternates} of tasks) {
      const others=slots.filter(s=>s.id!==id);
      const used=new Set(others.map(s=>best[s.id].pid));
      const paid=bestSalary-wage(best[id]);
      const spare=limited?bpCap-bestBP+price(best[id]):null;
      const needDual=others.filter(s=>s.role===role && best[s.id].weak===5).length<rules[role].min;
      const needFeature=feature && others.filter(s=>hasFeature(best[s.id])).length<feature.minimums[1];
      const score=state.replacements(best,id);
      let winner=best[id],value=bestValue;
      for (const card of alternates) {
        if (paid+wage(card)>cap || (limited && price(card)>spare) || used.has(card.pid) || (id==='GK' && card.pos!=='GK') ||
            (needDual && card.weak!==5) || (needFeature && !hasFeature(card))) continue;
        const actual=score(card);
        if (actual>value || (actual===value && wage(card)<wage(winner))) {
          winner=card;value=actual;
        }
      }
      if (winner!==best[id]) consider({...best,[id]:winner},paid+wage(winner));
    }
    return best;
  }

  return {roles,formations,bench,lineup,defaultRules,salaryCap,forFormation,matches,candidates,complete};
})();
if (typeof module !== 'undefined') module.exports = Squad;
