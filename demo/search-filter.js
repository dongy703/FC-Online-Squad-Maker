'use strict';
const PlayerFilter = (() => {
  const {registeredOvr}=typeof module!=='undefined'?require('./team-colors'):TeamColors;
  const {price}=typeof module!=='undefined'?require('./market'):Market;
  const normalize = value => String(value ?? '').toLowerCase().replace(/[\s.·-]/g,'');
  function matchesName(card,term) {
    const name=card.searchName ?? normalize(card.name),season=card.searchSeason ?? normalize(card.season);
    return (name+season).includes(term) || (season+name).includes(term);
  }
  function priceLimit(cards) {
    let max=ranges.price[2];
    // The filter is in thousands of BP. Round up to the next 100 billion.
    for (const c of cards) {
      for (let g=1;g<=13;g++) {
        const bp=c.prices[g];
        if (+bp>max*1000) max=Math.ceil(+bp/100_000_000_000)*100_000_000;
      }
    }
    return max;
  }
  const groups = {FW:['ST','CF','LW','RW'], MF:['CM','CAM','CDM','LM','RM'],
    DF:['CB','RB','LB','RWB','LWB'], GK:['GK']};
  const ranges = {
    ovr:['OVR',0,200], salary:['급여',4,99], price:['선수가치',0,999900000,'단위:천'],
    height:['키',140,250,'cm'], weight:['몸무게',40,200,'kg'], birth:['출생년도',1900,2010], score:['평점',0,10]
  };
  function defaults() {
    const limits=Object.fromEntries(Object.entries(ranges).map(([k,[,lo,hi]])=>[k,[lo,hi]]));
    return {limits,history:true,league:0,club:'',year:0,continent:'',nation:0,category:'',color:0,
      foot:0,weak:0,seasons:new Set(),positions:new Set(),body:0,special:false,rep:0,stars:0,
      abilities:Array.from({length:3},()=>({name:'',min:40})),traits:['','','']};
  }
  function matchesClub(c,f,leagueByName) {
    if (!f.club && !f.league) return true;
    const same=(name,league)=>f.club ? normalize(name)===normalize(f.club) : f.league===league;
    if (!f.history) return same(c.profile?.clubteam_kor,c.league);
    const history=c.profile?.history || [];
    if (!f.year && same(c.profile?.clubteam_kor,c.league)) return true;
    return history.some(([start,end,name])=>same(name,leagueByName.get(normalize(name))) &&
      (!f.year || (+start<=f.year && (!end || +end>=f.year))));
  }
  function within(f,key,value) {
    const [lo,hi]=f.limits[key];
    if (lo===ranges[key][1] && hi===ranges[key][2]) return true;
    if (value==null || !Number.isFinite(value)) return false;
    return value>=lo && value<=hi;
  }
  function withinPrice(card,grade,[lo,hi]) {
    const open=hi===ranges.price[2];
    if (lo===0 && open) return true;
    const bp=price(card,grade);
    return bp!=null && bp>=BigInt(lo)*1000n && (open || bp<=BigInt(hi)*1000n);
  }
  const skill=(p,g)=>Math.min(6,(p?.skillmoves??0)+1+Number(g>=5)+Number(g>=8)+Number(g>=13));
  function hasFilters(f) {
    return Boolean(f.league || f.club || f.continent || f.nation || f.color || f.foot || f.weak ||
      f.body || f.special || f.rep || f.stars || f.seasons.size || f.positions.size ||
      f.traits.some(Boolean) || f.abilities.some(a=>a.name) ||
      Object.entries(f.limits).some(([key,[lo,hi]])=>lo!==ranges[key][1] || hi!==ranges[key][2]));
  }
  function matches(c,f,env) {
    const p=c.profile;
    if (env.term && !matchesName(c,env.term)) return false;
    if (f.seasons.size && !f.seasons.has(c.season)) return false;
    if (f.color && !c.colorIds.includes(f.color)) return false;
    if (f.foot && c.foot!==f.foot || f.weak && c.weak!==f.weak) return false;
    if (f.continent && env.continents.get(+c.nation)!==f.continent || f.nation && +c.nation!==f.nation) return false;
    if (f.positions.size && ![c.pos,env.positions[p?.preferredposition2],env.positions[p?.preferredposition3]].some(pos=>f.positions.has(pos))) return false;
    if (f.body && p?.n4BodyType!==f.body || f.special && !p?.n1BodyOnly) return false;
    if (f.rep && p?.internationalrep!==f.rep || f.stars && skill(p,env.grade)!==f.stars) return false;
    if (f.traits.some(Boolean) && !f.traits.some(name=>(c.traits || c.gold).includes(name))) return false;
    if (!within(f,'salary',c.salary) || !withinPrice(c,env.grade,f.limits.price) ||
        !within(f,'height',p?.height) || !within(f,'weight',p?.weight) ||
        !within(f,'birth',Number(p?.birthdate?.slice(0,4))) || !within(f,'score',env.scores[c.spid])) return false;
    if (!matchesClub(c,f,env.leagueByName)) return false;
    if (!within(f,'ovr',registeredOvr(c)+env.bonus)) return false;
    return f.abilities.every(a=>!a.name || c.stats[a.name]+env.bonus>=a.min);
  }
  function groupCards(cards,fold) {
    const rows=[], seen=new Map();
    for (const card of cards) {
      let row=seen.get(card.pid);
      if (!row || !fold) {
        row=[];
        seen.set(card.pid,row);
        rows.push(row);
      }
      row.push(card);
    }
    return rows;
  }
  function sortCards(cards,gradeOf,bonuses,order,limit=Infinity) {
    // Compute grade and exact price once per result instead of per comparison.
    const byPrice=(a,b)=>a.price===b.price?0:(a.price>b.price?-1:1);
    const compare=order==='expensive'?(a,b)=>byPrice(a,b) || b.ovr-a.ovr:
      (a,b)=>b.ovr-a.ovr || byPrice(a,b);
    const rows=[];
    for (const card of cards) {
      const grade=gradeOf(card);
      const ovr=registeredOvr(card)+bonuses[grade];
      const last=rows.length===limit?rows[limit-1]:null;
      if (last && order!=='expensive' && ovr<last.ovr) continue;
      const row={card,ovr,price:price(card,grade) ?? -1n};
      if (!last) {
        rows.push(row);
        if (rows.length===limit) rows.sort(compare);
      } else if (compare(row,last)<0) {
        // Insert after existing ties to preserve the full sort's stable order.
        let i=limit-1;
        while (i>0 && compare(row,rows[i-1])<0) {
          rows[i]=rows[i-1];
          i--;
        }
        rows[i]=row;
      }
    }
    if (rows.length<limit) rows.sort(compare);
    return rows.map(row=>row.card);
  }
  return {normalize,matchesName,priceLimit,groups,ranges,defaults,matches,hasFilters,skill,groupCards,sortCards};
})();
if (typeof module!=='undefined') module.exports=PlayerFilter;
