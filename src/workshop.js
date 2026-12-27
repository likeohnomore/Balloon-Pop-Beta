BalloonPop.Workshop=(()=>{
  'use strict';
  const costs={material:[0,0,3,7,12,18,24,30],effect:[0,0,2,6,10]};
  const feats=[['streak',10],['streak',35],['streak',50],['burst',6],['burst',12],['burst',16],['gold',10],['clean',1],['wave',5],['wave',10],['precise',1],['lightning',20],['streak',100],['wave',20],['all',125]];
  function milestones(p){
    return Array.from({length:30+feats.length},(_,i)=>{
      if(i<25)return {key:'level',now:p.count(i),goal:1};
      if(i<30)return {key:'world',now:p.worldStars(i-25),goal:25};
      const [key,goal]=feats[i-30];
      return {key,goal,now:key==='all'?p.total:p.data.feats[key]};
    });
  }
  function items(p,t){
    const labels={...t.shop,wave:t.wave,all:t.star};
    return milestones(p).map(({key,now,goal},i)=>{
      const hint=key==='level'?labels.clear.replace('{n}',BalloonPop.levels[i].id):
        key==='world'?t.world+' '+(i-24)+' · '+now+'/25 ★':
        key==='precise'||key==='clean'?labels[key]:labels[key]+' · '+now+'/'+goal;
      return {id:i+1,name:labels.names[i],hint,open:now>=goal};
    });
  }
  function count(p){return milestones(p).filter(({now,goal})=>now>=goal).length;}

  function allowed(p,key,id){
    if(Number.isInteger(id)&&id>=costs[key].length&&BalloonPop.Winter){
      const {chapters,level}=BalloonPop.Winter;
      return chapters.slice(0,level(p.data.winter)).some(q=>q.key===key&&q.id===id);
    }
    return Number.isInteger(id)&&id>=0&&id<costs[key].length&&costs[key][id]<=count(p);
  }
  function stage(p,w){
    const max=Math.floor(p.worldStars(w)/5);
    return p.data.views[w]<0?max:Math.min(max,p.data.views[w]);
  }
  return {items,count,costs,allowed,stage};
})();
