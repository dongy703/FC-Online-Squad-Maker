'use strict';

// Draw an independent team sheet. All paths, lettering and shirt numbers
// are local, so a cross-origin portrait can never taint the export canvas.
const SquadImage=(()=>{
  const width=1200,top=245,depth=1040;
  const ink='#0a1729',mint='#56f6b4',white='#f5fbff',soft='#b5cbdb';
  const colors={fw:'#ff998e',mf:'#59f6b2',df:'#86c9ff',gk:'#ffe183',sub:soft};
  function positions(slots) {
    const points=slots.map(s=>({
      x:60+10.8*s.x,y:top+depth*(s.id==='GK' && !s.moved?90:s.y)/100
    }));
    let scale=1;
    for (const [i,p] of points.entries()) for (const q of points.slice(0,i)) {
      scale=Math.min(scale,Math.max(Math.abs(p.x-q.x)/164,Math.abs(p.y-q.y)/146));
    }
    return {points,scale};
  }
  function draw({slots,subs,team,shape,average,salary,value,source}) {
    const canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=subs.length?1590:1380;
    const ctx=canvas.getContext('2d');
    const rect=(x,y,w,h,r,fill,border)=>{
      ctx.beginPath();
      ctx.roundRect(x,y,w,h,r);
      if (fill) {ctx.fillStyle=fill;ctx.fill();}
      if (border) {ctx.strokeStyle=border;ctx.stroke();}
    };
    function text(s,x,y,size,color,weight=600,align='center',max=width) {
      ctx.font=weight+' '+size+'px Arial, "Malgun Gothic", sans-serif';
      ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=color;
      ctx.fillText(s,x,y,max);
    }
    const bg=ctx.createLinearGradient(0,0,width,canvas.height);
    bg.addColorStop(0,'#0b1d34');bg.addColorStop(1,'#07111f');
    ctx.fillStyle=bg;ctx.fillRect(0,0,width,canvas.height);
    // Header
    ctx.save();
    ctx.translate(54,38);ctx.transform(1,0,-.32,1,0,0);
    for (let i=0;i<3;i++) rect(i*16,0,11,29-i*3,1,i===2?mint:white);
    ctx.restore();
    text('SQUAD',110,53,29,white,900,'left');
    text('LAB',230,53,29,mint,900,'left');
    text('선발 '+slots.filter(s=>s.name).length+' / 11',1148,53,23,soft,600,'right');
    text(team||'나의 스쿼드',48,136,51,white,800,'left',515);
    rect(49,182,152,40,9,mint);
    text(shape,125,203,24,ink,800);
    const metric=(x,label,val,w)=>{
      text(label,x,113,19,soft,500,'left');
      text(val,x,162,35,white,800,'left',w);
    };
    metric(615,'평균 OVR',average,110);
    metric(756,'급여',salary,138);
    metric(925,'스쿼드 가치',value,224);
    // Pitch
    ctx.save();
    const turf=ctx.createLinearGradient(0,top,0,top+depth);
    turf.addColorStop(0,'#0c4541');turf.addColorStop(1,'#0b2436');
    rect(38,top,1124,depth,30,turf,'#46837a');
    ctx.clip();
    for(let n=0;n<10;n+=2) rect(38,top+n*104,1124,104,0,'#ffffff06');
    const line='#d7ffef42',mid=top+depth/2;
    ctx.lineWidth=2;
    rect(65,top+30,1070,depth-60,6,null,line);
    rect(65,mid,1070,2,0,line);
    ctx.beginPath();ctx.arc(600,mid,139,0,2*Math.PI);ctx.stroke();
    ctx.beginPath();ctx.arc(600,mid,6,0,2*Math.PI);ctx.fillStyle=line;ctx.fill();
    for (const y of [top+30,top+depth-30]) {
      const dir=y<mid?1:-1;
      rect(313,y,574,dir*154,1,null,line);
      rect(465,y,270,dir*62,1,null,line);
      ctx.save();ctx.translate(600,y);ctx.scale(1,dir);
      ctx.beginPath();ctx.arc(0,104,82,.66,Math.PI-.66);ctx.stroke();ctx.restore();
    }
    ctx.restore();
    // Team markers
    const {points,scale}=positions(slots);
    slots.forEach((s,i)=>{
      const color=colors[s.line]||soft;
      ctx.save();ctx.translate(points[i].x,points[i].y);ctx.scale(scale,scale);
      if (s.name) {
        ctx.save();ctx.translate(0,-27);
        ctx.fillStyle=color;ctx.shadowColor='#0007';ctx.shadowBlur=16;ctx.shadowOffsetY=7;
        const shirt=new Path2D('M-16 -40 Q0 -20 16 -40 L38 -32 L57 -8 L39 5 L32 -4 L33 41 L-33 41 L-32 -4 L-39 5 L-57 -8 L-38 -32Z');
        ctx.fill(shirt);ctx.shadowColor='transparent';ctx.clip(shirt);
        ctx.fillStyle='#0a17292a';
        for (let k=-100;k<90;k+=27) {
          ctx.beginPath();ctx.moveTo(k,-45);ctx.lineTo(k+14,-45);
          ctx.lineTo(k-46,45);ctx.lineTo(k-60,45);ctx.fill();
        }
        ctx.lineWidth=5;ctx.strokeStyle=ink;
        ctx.beginPath();ctx.arc(0,-49,21,0,Math.PI);ctx.stroke();
        text(s.ovr,0,7,31,ink,900);ctx.restore();
        rect(19,-10,42,28,6,ink,color);
        text('+'+s.grade,40,5,17,color,800);
        rect(-79,21,158,51,10,'#06111ef2');
        text(s.name,0,37,21,white,700,'center',146);
        text(s.id,-70,59,15,color,800,'left');
        text(s.season,3,59,14,soft,700,'center',62);
        text(s.salary,69,59,15,soft,600,'right');
      } else {
        ctx.lineWidth=2;ctx.setLineDash([5,6]);
        rect(-42,-28,84,56,15,'#0a172940','#bbf8ea77');
        text(s.id,0,1,22,soft,700);
      }
      ctx.restore();
    });
    if (subs.length) {
      text('교체 선수',52,top+depth+46,23,white,700,'left');
      text(subs.length+' / 7',1148,top+depth+46,21,soft,600,'right');
      subs.forEach((s,i)=>{
        const x=48+i*159,y=top+depth+79;
        rect(x,y,149,106,12,'#203249');
        text(s.pos,x+13,y+24,17,colors[s.line],700,'left');
        text(s.ovr,x+136,y+24,23,white,800,'right');
        text(s.name,x+74,y+56,20,white,700,'center',134);
        text(s.season+'   +'+s.grade,x+74,y+84,16,soft,600,'center',134);
      });
    }
    text(source,48,canvas.height-42,18,soft,500,'left',830);
    text('SQUAD LAB',1152,canvas.height-42,19,mint,800,'right');
    return canvas;
  }
  return {positions,draw};
})();
if (typeof module!=='undefined') module.exports=SquadImage;
