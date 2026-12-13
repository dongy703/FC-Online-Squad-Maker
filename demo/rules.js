// Manual search uses the tactical role. Only automatic GK assignment checks position.
const Squad = (() => {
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

  // Fallback for tight budgets. For feasibility, field slots of a role are
  // interchangeable so reserve its first slots for two-footed players.
  function cheapest(tasks,need,budget) {
    const players=new Map();
    for (const [i,t] of tasks.entries()) {
      const seen=[new Set(),new Set()];
      for (const option of t.pool.slice().sort((a,b)=>a.cost-b.cost)) {
        const {card,dual,bonus}=option;
        if (t.reserve && !dual) continue;
        const ids=seen[bonus];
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
    dp[0]={cost:0};
    for (const choices of players.values()) {
      // Descending masks prevent using two seasons of the same player.
      for (let k=end-1;k>=0;k--) {
        const prev=dp[k];
        if (!prev) continue;
        const mask=Math.floor(k/width);
        for (const {i,option} of choices) {
          if (mask & (1<<i)) continue;
          const cost=prev.cost+option.cost;
          const next=(mask | (1<<i))*width+Math.min(need,k%width+option.bonus);
          if (cost<=budget && (!dp[next] || cost<dp[next].cost))
            dp[next]={prev,cost,i,option};
        }
      }
    }
    if (!dp[end]) return null;
    const solution=[];
    for (let p=dp[end];p.prev;p=p.prev) solution[p.i]=p.option;
    return solution;
  }

  function complete(state) {
    const {slots,picks,cards,team,rules,feature}=state;
    const cap=state.salaryCap ?? salaryCap;
    const rating=state.rating || ((c,id)=>c.fit?.[id] ?? c.ovr?.[id] ?? 0);
    const hasFeature=c=>Number(!!feature && c.colorIds.includes(feature.id));
    const fixed=new Set();
    let budget=cap, need=feature?.minimums[1] ?? 0;
    for (const {id,role} of slots) {
      const c=picks[id];
      if (!c) continue;
      if (!matches(c,team,rules[role]) || fixed.has(c.pid) || (id==='GK' && c.pos!=='GK')) return null;
      fixed.add(c.pid);
      budget-=wage(c);
      need=Math.max(0,need-hasFeature(c));
    }
    const n=slots.length-fixed.size;
    if (budget<0 || need>n) return null;
    const available=cards.filter(c=>!fixed.has(c.pid) && wage(c)<=budget && (!team || c.teams.includes(team))
      && (need<n || hasFeature(c)));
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
        for (const card of pool) {
          if (id==='GK' && card.pos!=='GK') continue;
          const cost=wage(card), dual=Number(min>0 && card.weak===5), bonus=need?hasFeature(card):0;
          const key=cost*4+dual*2+bonus;
          if (!bins.has(key)) bins.set(key,[]);
          bins.get(key).push({card,cost,dual,bonus,score:rating(card,id)});
        }
        const options=[], best=[];
        for (const bin of bins.values()) {
          bin.sort((a,b)=>b.score-a.score);
          best.push(bin[0]);
          // With a few gaps left, keep alternate seasons too. They may
          // activate a color for players already in the squad.
          if (exhaustive || (state.evaluate && n<=3 && bin.length<=32)) {
            options.push(...bin);
            continue;
          }
          if (state.evaluate && n===1) {
            options.push(...bin.slice(0,beamWidth));
            continue;
          }
          const seen=new Set();
          for (const option of bin) {
            if (seen.has(option.card.pid)) continue;
            options.push(option);
            seen.add(option.card.pid);
            if (seen.size===n) break;
          }
        }
        tasks.push({id,role,pool:options,best,min,reserve:index<min,left:free.length-index-1,memo:new Map()});
      });
    }
    if (tasks.length!==n) return null;

    let best=null, bestValue=-Infinity, bestSalary=Infinity;
    function consider(selected,cost) {
      if (cost>cap) return;
      const value=state.evaluate?state.evaluate(selected):
        slots.reduce((sum,{id})=>sum+rating(selected[id],id),0);
      if (value>bestValue || (value===bestValue && cost<bestSalary)) {
        best={...selected};bestValue=value;bestSalary=cost;
      }
    }
    // Small searches (often the last few slots) can include every season
    // and every team-color interaction without pruning.
    if (exhaustive) {
      const selected={...picks};
      function visit(i,money,features,dual) {
        if (features>n-i) return;
        if (i===n) return consider(selected,cap-money);
        const task=tasks[i];
        for (const o of task.pool) {
          if (o.cost>money || dual-o.dual>task.left || fixed.has(o.card.pid)) continue;
          fixed.add(o.card.pid);
          selected[task.id]=o.card;
          visit(i+1,money-o.cost,Math.max(0,features-o.bonus),
            task.left?Math.max(0,dual-o.dual):tasks[i+1]?.min);
          fixed.delete(o.card.pid);
        }
      }
      visit(0,budget,need,tasks[0].min);
      return best;
    }
    // Multiple-choice knapsack ignoring duplicate identities gives an optimistic
    // bound for each remaining salary and both quotas. Enforce identities below.
    function bound(i,money,featureLeft,dualLeft) {
      if (money<0 || featureLeft>n-i) return -Infinity;
      if (i===n) return 0;
      const t=tasks[i];
      const key=(money*(n+1)+featureLeft)*(n+1)+dualLeft;
      if (t.memo.has(key)) return t.memo.get(key);
      let best=-Infinity;
      for (const o of t.best) {
        if (dualLeft-o.dual>t.left || o.cost>money) continue;
        const rest=bound(i+1,money-o.cost,Math.max(0,featureLeft-o.bonus),
          t.left?Math.max(0,dualLeft-o.dual):tasks[i+1]?.min);
        best=Math.max(best,o.score+rest);
      }
      t.memo.set(key,best);
      return best;
    }
    if (bound(0,budget,need,tasks[0].min)===-Infinity) return null;

    // Rank partial lineups by their optimistic finish. Keep alternatives for
    // competing player IDs, then re-score finalists with actual team bonuses.
    const manual=slots.reduce((sum,{id})=>sum+(picks[id]?rating(picks[id],id):0),0);
    const keeper=picks.GK?rating(picks.GK,'GK'):0;
    let beam=[{lineup:[],money:budget,features:need,dual:tasks[0].min,total:manual,keeper}];
    for (const [i,t] of tasks.entries()) {
      const next=[];
      for (const partial of beam) {
        const {money,features,dual,total,lineup}=partial;
        for (const o of t.pool) {
          if (o.cost>money || dual-o.dual>t.left) continue;
          const f=Math.max(0,features-o.bonus);
          const d=t.left?Math.max(0,dual-o.dual):tasks[i+1]?.min;
          const rest=bound(i+1,money-o.cost,f,d);
          if (rest===-Infinity || lineup.some(c=>c.pid===o.card.pid)) continue;
          const gk=t.id==='GK'?o.score:partial.keeper;
          const upper=total+o.score+rest;
          const rank=state.rank?state.rank(upper,gk):upper;
          next.push({partial,o,features:f,dual:d,keeper:gk,rank,money:money-o.cost});
        }
      }
      next.sort((a,b)=>b.rank-a.rank || b.money-a.money);
      beam=[];
      const seen=new Set();
      for (const option of next) {
        const {partial,o,money,features,dual,keeper}=option;
        const lineup=partial.lineup.concat(o.card);
        const total=partial.total+o.score;
        // Symmetric positions can generate identical permutations.
        const key=lineup.map(c=>c.spid??c.pid).sort().join(',')+'|'+total+'|'+dual+'|'+keeper;
        if (seen.has(key)) continue;
        seen.add(key);
        beam.push({lineup,money,features,dual,total,keeper});
        if (beam.length===beamWidth) break;
      }
      if (!beam.length) break;
    }

    if (!beam.length) {
      let fallback=cheapest(tasks,need,budget);
      // A custom role can include both GK and field positions. Also try
      // meeting its entire weak-foot quota with the field positions.
      const first=tasks[0];
      if (!fallback && first.id==='GK' && first.reserve && first.min<=first.left) {
        first.reserve=false;
        tasks[first.min].reserve=true;
        fallback=cheapest(tasks,need,budget);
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
      const missing=feature?feature.minimums[1]-other.filter(s=>hasFeature(best[s.id])).length:0;
      const dualNeed=role=>rules[role].min-other.filter(s=>s.role===role && best[s.id].weak===5).length;
      const left=dualNeed(a.role),right=dualNeed(b.role);
      const pool=t=>t.pool.filter(o=>o.cost<=cap-paid && !used.has(o.card.pid));
      const second=pool(b);
      const pairs=[];
      const splits=new Map();
      for (const x of pool(a)) for (const y of second) {
        if (x.card.pid===y.card.pid || paid+x.cost+y.cost>cap) continue;
        if (x.bonus+y.bonus<missing) continue;
        if (a.role===b.role?x.dual+y.dual<left:x.dual<left || y.dual<right) continue;
        const score=x.score+y.score;
        // Retain alternate salary splits even when the first few pairs
        // all have identical wages and would crowd them out.
        const key=x.cost*(cap+1)+y.cost;
        if (!splits.has(key) || splits.get(key).score<score) splits.set(key,{x,y,score});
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
    return best;
  }

  return {salaryCap, forFormation, matches, candidates, complete};
})();
if (typeof module !== 'undefined') module.exports = Squad;
