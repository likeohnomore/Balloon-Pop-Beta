// Tiny illustrated instructions. The demo has its own clock and no game state.
BalloonPop.Briefing=(()=>{
  'use strict';
  const {Art}=BalloonPop;
  const slowTime=(s,copy)=>s>3?copy.decimal(3.5):Math.ceil(s);
  // One goal feeds the map, briefing, guide and pause. Diamonds use their own
  // targets and always require survival, even on a regular score level.
  function campaign(cfg,saved,t){
    const {task,goals,extra}=cfg;
    const diamond=saved===5,[kind,required]=extra;
    const n=diamond?required:goals[4],v=t.number(n);
    let scene=task,key=task==='ice'&&cfg.cold?'cold':task;
    if(diamond){
      if(kind==='clean'){
        scene=task==='gold'?'goldStreak':'chain';
        key=task==='gold'?'starStreak':'clean';
      }else if(kind==='points'){
        scene='score';key='anyScore';
      }else{
        scene='pops';key=task==='gust'?'anyWind':'anyPop';
      }
    }
    const tip=t.tips[key];
    const template=scene==='goldStreak'?t.starStreak:t.missions[scene][1];
    const goal=(diamond?'◆ ':'')+t.plural(template,n,v);
    if(diamond)return {scene,goal,map:goal,how:tip+' '+t.ui.surviveTime,tip,diamond};
    return {scene,goal,map:t.map[task]+' · '+v,how:tip,tip,diamond,goals};
  }
  const winter=['gold','frozen','bolt','heart','rocket','chain','slowPop','blizzard','mosaic','pulse','fair','midnight'];
  const daily=['goldRush','scorePulse','scoreBolt','sizes','score','festival','survive'];
  // Each tap has a time, a balloon index and visible feedback. Indexes repeat
  // on armor so the hand clearly taps the very same balloon a second time.
  const scenes={
    score:['normal bomb normal',[0,'+10'],[2,'+20']],
    pops:['normal bomb normal',[0,'+1'],[2,'+1']],
    gold:['normal gold bomb',[1,'+1']],
    chain:['normal bomb normal',[0,'step1'],[2,'step2']],
    goldStreak:['gold normal gold',[0,'step1'],[2,'step2']],
    survive:['gold bomb normal',[0,'+50'],[2,'+20']],
    gust:['normal gold normal',[0,'+1'],[1,'+1']],
    ice:['gold ice normal',[1,'+1']],
    bonus:['gold normal ice',[0,'+1'],[2,'+1']],
    slowPop:['ice normal gold',[0,'❄'],[1,'+1'],[2,'+1']],
    frozen:['normal frozen gold',[1,'①'],[1,'+1']],
    neon:['normal neon gold',[1,'+1']],
    bolt:['normal bolt normal',[1,'⚡']],
    heart:['normal heart normal',[1,'+1']],
    rocket:['normal rocket normal normal',[1,'✦']],
    fair:['normal rocket normal',[1,'+30']],
    scorePulse:['normal pulse normal',[1,'+30']],
    scoreBolt:['normal bolt normal',[1,'+50']],
    blizzard:['normal neon normal',[1,'+1']],
    mosaic:['gold bomb frozen',[0,'+1'],[2,'①'],[2,'+1']],
    pulse:['normal pulse normal',[1,'✦']],
    midnight:['gold bolt frozen',[1,'⚡']],
    goldRush:['gold bomb gold',[0,'+50'],[2,'+100']],
    sizes:['normal bomb normal',[0,'+10'],[2,'+20']],
    festival:['normal neon gold',[0,'+10'],[1,'+60'],[2,'+150']]
  };
  const clamp=x=>Math.max(0,Math.min(x,1));
  const ease=a=>a*a*(3-2*a);
  function example(canvas,scene,retro,skin,copy,snow=false){
    const c=canvas.getContext('2d'),[row,...steps]=scenes[scene],balls=row.split(' ');
    const areaPoints=['scorePulse','scoreBolt','fair'].includes(scene);
    const cascade=areaPoints||['pulse','bolt','rocket','midnight'].includes(scene);
    const group=['bolt','rocket','pulse','midnight'].includes(scene);
    const gust=scene==='gust',startTap=group?1.92:gust?1.84:.94;
    const taps=steps.map(([index,label],i)=>({index,time:startTap+i*1.04,
      label:label.startsWith('step')?copy.example[0]+' '+label.slice(-1):label}));
    // Animate, draw and count the very same neighbours. The launcher never counts.
    const neighbours=cascade?balls.flatMap((_,index)=>index===1?[]:[index]):[];
    const chain=neighbours.map((index,j)=>({time:startTap+.32+j*.12,index,
      label:areaPoints?(j?'+30':'+20'):'+1'}));
    const hits=taps.concat(chain);
    const period=hits.at(-1).time+1.12;
    const frozen=i=>balls[i]==='frozen'&&!cascade;
    const strikesByBall=balls.map((_,i)=>hits.filter(h=>h.index===i));
    const colors=retro?['#cde8ff','#e1f4ff','#153760']:['#242152','#43316a','#fff6be'];
    const bg=c.createLinearGradient(0,0,0,132);
    bg.addColorStop(0,colors[0]);bg.addColorStop(1,colors[1]);
    c.setTransform(2,0,0,2,0,0);
    c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    function ring(x,y,r,color,w){
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle=color;c.lineWidth=w;c.stroke();
    }
    function hand(x,y,k){
      c.save();c.translate(x,y);c.scale(k,k);c.rotate(-.29);
      c.fillStyle='#fffcf0';c.strokeStyle='#271946';c.lineWidth=2.7;
      c.beginPath();c.moveTo(-4,19);c.lineTo(-4,2);c.bezierCurveTo(-4,-5,4,-5,4,2);
      c.lineTo(4,12);c.quadraticCurveTo(10,9,12,15);c.quadraticCurveTo(18,13,19,19);
      c.quadraticCurveTo(27,18,25,27);c.lineTo(22,39);c.lineTo(3,39);c.lineTo(-13,21);
      c.bezierCurveTo(-17,15,-11,11,-4,19);c.closePath();c.fill();c.stroke();
      c.restore();
    }
    function frame(t){
      const slow=scene==='slowPop'&&t>=.94;
      const calm=gust&&t<.95,windy=gust||scene==='blizzard';
      const drift=gust?-22+44*ease(clamp((t-.95)/2.3)):scene==='blizzard'?26*Math.sin(2*t-2.7):0;
      const gather=group?ease(clamp((t-.18)/1.12)):1;
      // The fourth balloon needs a place inside the 360 px canvas.
      const x=i=>scene==='rocket'?143+(i-1)*(89-15*gather):
        76+104*i+drift+(group?(i-1)*(64-88*gather):0);
      const y=i=>61+(group?6+(i===1?0:105*(1-gather)):0)+5*Math.sin((slow?1.88+(t-.94)*.6:t*2)+i*2);
      c.fillStyle=bg;c.fillRect(0,0,360,132);
      c.fillStyle=colors[2];
      for(let i=0;i<24;i++){
        c.globalAlpha=.16+.18*Math.cos(t*2+i);
        c.fillRect((i*139+18)%360,(i*73+17)%132,i%2+1,i%2+1);
      }
      c.globalAlpha=clamp(Math.min(t,period-t)*6);
      if(windy||scene==='slowPop'){
        c.font='900 17px Arial';c.fillStyle=retro?'#155482':'#97edff';
        const pops=t>=3.02?2:t>=1.98?1:0;
        c.fillText(scene==='slowPop'?(slow?'❄  '+copy.duration(slowTime(3.5-(t-.94),copy))+'    ·    '+copy.example[1]+' '+pops:
          copy.example[2]):
          calm?copy.example[3]:gust||Math.cos(2*t-2.7)>0?'→ → →':'← ← ←',180,16);
      }
      if(group){
        c.font='900 16px Arial';c.fillStyle=retro?'#155482':'#97edff';
        const n=chain.filter(h=>t>=h.time).length;
        c.fillText(t<1.32?copy.example[4]:
          copy.example[5]+' '+n,180,16);
        if(scene==='pulse'&&t>=1.32&&t<startTap)ring(x(1),y(1),99,colors[2]+'80',2);
      }
      if(cascade&&t>=startTap&&t<chain.at(-1).time+.08){
        c.strokeStyle=colors[2];c.lineWidth=3;
        for(const {index:i,time} of chain){
          if(t>time+.08)continue;
          c.beginPath();c.moveTo(x(1),y(1));c.lineTo((x(1)+x(i))/2,45);
          c.lineTo(x(i),y(i));c.stroke();
        }
      }
      balls.forEach((type,i)=>{
        const strikes=strikesByBall[i],last=strikes.at(-1),first=strikes[0];
        if(!last||t<last.time){
          const radius=scene==='sizes'?[19,26,34][i]:scene==='rocket'?23:26;
          Art.exampleBall(c,type,x(i),y(i),radius,frozen(i)?t<first.time:type==='frozen',retro,skin,t,0,snow);
        }
        for(const h of strikes){
          const age=t-h.time;
          if(age<0||age>.76)continue;
          c.save();c.globalAlpha*=clamp((.76-age)*3.5);
          const cx=x(i),cy=y(i),s=clamp(age*3);
          if(s<1){
            c.save();c.globalAlpha*=1-s;ring(cx,cy,9+s*34,colors[2],3);
            for(let a=0;a<Math.PI*2;a+=Math.PI/4){
              c.fillStyle=a<3?'#ffc249':'#91ecff';
              c.fillRect(cx+Math.cos(a)*(22+s*25),cy+Math.sin(a)*(22+s*25),5,5);
            }
            c.restore();
          }
          c.fillStyle=colors[2];c.font='900 22px Arial';
          c.fillText(h.label,cx,cy-age*20-(h===last?0:30),100);
          c.restore();
        }
      });
      const step=taps.findIndex(h=>h.time>t-.15),n=step<0?taps.length-1:step;
      const tap=taps[n],a=tap.time-t,from=taps[n-1]?.index??tap.index;
      const u=ease(clamp(1-(a-.2)/.63));
      const hx=x(from)*(1-u)+x(tap.index)*u;
      const hy=y(from)*(1-u)+y(tap.index)*u+Math.sin(u*Math.PI)*19;
      c.globalAlpha*=clamp((taps.at(-1).time+.48-t)*4);
      if(a>0&&a<(from===tap.index ? .38 : .2))ring(x(tap.index),y(tap.index),32,colors[2],2);
      if(!calm&&(!group||t>1.3)){
        // Cross below the skull with a lifted hand and no touch marker.
        const lift=from!==tap.index?Math.sin(u*Math.PI)*15:0;
        hand(hx,Math.min(98,hy+5+lift+Math.min(14,Math.abs(a)*44)),.84+.16*clamp(Math.abs(a)*5));
      }
      c.globalAlpha=1;
    }
    const start=performance.now();
    let id=0,lastPaint=-Infinity;
    function tick(now){
      if(!document.hidden&&now-lastPaint>=32){
        lastPaint=now;
        frame(((now-start)*.001+.18)%period);
      }
      id=requestAnimationFrame(tick);
    }
    if(Art.reduced)frame(startTap-.13);else tick(start);
    return ()=>cancelAnimationFrame(id);
  }
  return {campaign,winter,daily,example,slowTime};
})();
