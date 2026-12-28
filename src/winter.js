BalloonPop.Winter=(()=>{
  'use strict';
  const start=Date.UTC(2026,11,15)/86400000,end=Date.UTC(2027,0,15)/86400000;
  const active=day=>day>=start&&day<end;
  const chapters=[
    {index:0,goal:12,ball:'gold',world:0,key:'effect',id:5},
    {index:1,goal:8,ball:'frozen',world:3,key:'material',id:8},
    {index:2,goal:22,ball:'bolt',world:4},
    {index:3,goal:6,ball:'heart',world:1},
    {index:4,goal:21,ball:'rocket',world:2},
    {index:5,goal:18,ball:'normal',world:0,key:'effect',id:6},
    {index:6,goal:18,ball:'ice',world:3},
    {index:7,goal:12,ball:'neon',world:1},
    {index:8,goal:18,ball:'frozen',world:2,key:'material',id:9},
    {index:9,goal:16,ball:'pulse',world:4},
    {index:10,goal:4200,ball:'gold',world:0},
    {index:11,goal:36,ball:'bolt',world:4}
  ];
  const complete=(records,i)=>records[i]>=chapters[i].goal;
  function level(records){
    const first=chapters.findIndex((_,i)=>!complete(records,i));
    return first===-1?chapters.length:first;
  }
  // Repeatable spawn patterns keep enough targets even on a narrow phone.
  const patterns=[
    'gold normal normal normal','frozen normal normal normal normal',
    'normal normal normal normal normal normal bolt normal normal normal',
    'heart normal normal gold normal normal normal normal normal',
    'normal normal normal normal normal rocket normal',
    'normal normal gold normal normal normal',
    'ice normal normal normal gold normal normal',
    'neon normal normal normal',
    'gold normal frozen normal normal',
    'normal normal normal normal pulse normal',
    'normal gold normal normal rocket normal normal gold',
    'gold normal frozen gold normal frozen bolt normal'
  ].map(p=>p.split(' '));
  class Session extends BalloonPop.Round {
    constructor(sound,chapter){
      super(chapters[chapter].world*5,sound);
      this.winter=chapters[chapter];this.chapter=chapter;this.gathered=0;
      this.finishDelay=this.winter.ball==='bolt'?1.05:.45;
      this.streak=0;
      this.emptyCasts=0;
      this.time=45;
      this._waveConfig={...this.config,city:false,windy:chapter===7,task:'score',duration:this.time};
    }
    get campaign(){return false;}
    get scoreTask(){return this.chapter===10;}
    get actionCount(){return this.chapter===5?this.streak:this.gathered;}
    // Save state only. Rules and translated text always come from this version.
    snapshot(){
      const {winter,...state}=super.snapshot();
      return state;
    }
    static restore(s,tier,sound){
      if(!s||!Number.isInteger(s.chapter)||!chapters[s.chapter]||s.chapter>tier||
         s.wave!==0||s.challenge||s.boost||s.pendingTime||s.pendingHeart||
         !(s.time>0&&s.time<=45)||!s.lives||s.level!==chapters[s.chapter].world*5||
         !Number.isInteger(s.gathered)||s.gathered<0||s.gathered>chapters[s.chapter].goal||
         !Number.isInteger(s.streak)||s.streak<0||s.streak>s.gathered)return null;
      if(!Number.isInteger(s.emptyCasts)||s.emptyCasts<0||!(s.finishDelay>0&&s.finishDelay<=1.05))return null;
      const game=new Session(sound,s.chapter);
      if(Number.isFinite(s.lastPopTime))game.lastPopTime=s.lastPopTime;
      return super.restore(s,()=>true,sound,()=>false,game);
    }
    get earned(){return 0;}
    get value(){return this.gathered;}
    get won(){return this.gathered>=this.winter.goal;}
    get ended(){return this.won?this.finishDelay<=0:super.ended;}
    input(x,y){
      if(this.won)return;
      const faults=this.bombHits+this.emptyHits;
      const before=this.gathered;
      const hit=super.input(x,y);
      if([2,4,9].includes(this.chapter)&&hit?.type===this.winter.ball){
        this.emptyCasts=this.gathered===before?this.emptyCasts+1:0;
      }
      if(this.chapter===5&&faults!==this.bombHits+this.emptyHits)this.streak=0;
    }
    step(dt,animateStrings=true){
      if(!this.won)return super.step(dt,animateStrings);
      // Let the winning bolt reach its last target before the result covers it.
      this.advanceEffects(dt);
      this.finishDelay-=dt;
    }
    spawn(){
      const i=this.spawned++,pattern=patterns[this.chapter];
      let type=pattern[i%pattern.length];
      if(type==='normal'&&i%11===7)type='bomb';
      const goal=type===this.winter.ball;
      const b=this.ball(type,0,0);
      if(type==='heart')b.color='#ef295c';
      else if(BalloonPop.Round.powers[type])b.color=BalloonPop.Round.powers[type];
      const pad=Math.min(this.w*.46,b.r+b.amp);
      const lane=this.chapter===9?1+(Math.floor(i/6)*3%5)+(i%3-1)*.52:(i*3+Math.floor(i/7))%7;
      b.x=b.base=pad+(this.w-2*pad)*(lane+.25+this.random()*.5)/7;
      b.y=i?this.h+b.r:this.h*.74;
      b.vy=(goal?107:131)+this.random()*47;
      this.balls.push(b);
      this.spawnIn=[.54,.54,.39,.51,.43,.48,.46,.48,.44,.36,.38,.36][this.chapter];
    }
    emit(dt){
      this.spawnIn-=dt;
      if(this.spawnIn<=0)this.spawn();
    }
    award(b,delay,single,waiting,direct){
      const slowed=this.slow>0;
      super.award(b,delay,single,waiting,direct);
      if(b.type==='bomb')return;
      const n=this.gathered;
      let hit=b.type===this.winter.ball;
      switch(this.chapter){
        case 2:case 4:case 9:hit=!direct;break;
        case 5:this.gathered=Math.max(n,++this.streak);return;
        case 6:hit=slowed;break;
        case 8:case 11:hit=b.type==='gold'||b.type==='frozen';break;
        case 10:this.gathered=Math.min(this.score,this.winter.goal);return;
      }
      if(hit)this.gathered=Math.min(n+1,this.winter.goal);
    }
  }
  return {active,start,end,chapters,complete,level,Session};
})();
