// A slot has a tactical role. A card's printed position never excludes it.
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
    const dual = new Set(pool.filter(c => c.weak === 5).map(c => c.pid));
    const needed = rule.min - others.filter(s => picks[s.id]?.weak === 5).length;
    const vacant = others.filter(s => !picks[s.id]).length;
    // Another class of this same person cannot fill the second wing.
    return pool.filter(c => needed - Number(c.weak === 5) <=
      Math.min(vacant, dual.size - Number(dual.has(c.pid))));
  }

  function complete(state) {
    const {slots, picks, cards, team, rules, salaryCap, feature} = state;
    const fixed = new Set();
    const tasks = [];
    for (const [role, rule] of Object.entries(rules)) {
      const group = slots.filter(s => s.role === role);
      if (!group.length) continue;
      let need = rule.min;
      for (const {id} of group) {
        const c = picks[id];
        if (!c) continue;
        if (!matches(c, team, rule) || fixed.has(c.pid)) return null;
        fixed.add(c.pid);
        if (c.weak === 5) need--;
      }
      const free = group.filter(s => !picks[s.id]);
      if (need > free.length) return null;
      // Slots within a role have the same eligibility. Reserve the minimum
      // number for dual-footed cards before matching distinct players.
      free.forEach(({id}, i) => {
        const pool = cards.filter(c => matches(c, team, rule) && (i >= need || c.weak === 5));
        pool.sort((a,b) => b.fit[id] - a.fit[id]);
        tasks.push({id, pool});
      });
    }

    if (!feature) return assign(state,tasks,fixed);
    const needed=feature.minimums[1]-Object.values(picks).filter(c=>c.colorIds.includes(feature.id)).length;
    if (needed<=0) return assign(state,tasks,fixed);
    // Reserve exactly the missing number of eligible slots, not all eleven.
    // Every subset is considered because some slots also require a five-star weak foot.
    const eligible=tasks.map(t=>t.pool.filter(c=>c.colorIds.includes(feature.id) && !fixed.has(c.pid)));
    if (new Set(eligible.flat().map(c=>c.pid)).size<needed) return null;
    let best=null, bestOver=Infinity, bestFit=-Infinity;
    const selected=tasks.slice();
    function reserve(index,remaining) {
      if (remaining===0) {
        const next=assign(state,selected.slice(),fixed);
        if (!next) return;
        const over=Math.max(0,Object.values(next).reduce((n,c)=>n+c.salary,0)-(salaryCap??Infinity));
        const fit=tasks.reduce((n,t)=>n+next[t.id].fit[t.id],0);
        if (over<bestOver || (over===bestOver && fit>bestFit)) {
          best=next; bestOver=over; bestFit=fit;
        }
        return;
      }
      for (let i=index;i<=tasks.length-remaining;i++) {
        if (!eligible[i].length) continue;
        selected[i]={id:tasks[i].id,pool:eligible[i]};
        reserve(i+1,remaining-1);
        selected[i]=tasks[i];
      }
    }
    reserve(0,needed);
    return best;
  }

  function assign(state,tasks,fixed) {
    const owner = new Map();
    const result = {...state.picks};
    function place(task, seen) {
      for (const c of task.pool) {
        if (fixed.has(c.pid) || seen.has(c.pid)) continue;
        seen.add(c.pid);
        const prev = owner.get(c.pid);
        if (!prev || place(prev, seen)) {
          owner.set(c.pid, task);
          result[task.id] = c;
          return true;
        }
      }
      return false;
    }
    tasks.sort((a,b) => a.pool.length - b.pool.length);
    if (!tasks.every(t => place(t, new Set()))) return null;
    if (state.salaryCap != null) reduceSalary(state, result, tasks);
    return result;
  }

  // Keep manual picks. Prefer the smallest loss of OVR per point of useful savings.
  // This is a local trade-off, not an exhaustive optimization.
  function reduceSalary(state, result, tasks) {
    let excess = Object.values(result).reduce((s,c) => s+c.salary,0) - state.salaryCap;
    const taken = new Set(Object.values(result).map(c=>c.pid));
    while (excess > 0) {
      let best;
      for (const {id,pool} of tasks) {
        const old = result[id];
        // These pools already enforce the role, foot and reserved feature slots.
        for (const card of pool) {
          if (card.pid!==old.pid && taken.has(card.pid)) continue;
          const saved = old.salary-card.salary;
          if (saved <= 0) continue;
          const loss = old.fit[id]-card.fit[id];
          const score = loss / Math.min(excess,saved);
          if (!best || score < best.score || (score===best.score && loss<best.loss)) {
            best = {id,card,saved,score,loss};
          }
        }
      }
      if (!best) return;
      taken.delete(result[best.id].pid);
      taken.add(best.card.pid);
      result[best.id] = best.card;
      excess -= best.saved;
    }
  }

  return {forFormation, matches, candidates, complete};
})();
if (typeof module !== 'undefined') module.exports = Squad;
