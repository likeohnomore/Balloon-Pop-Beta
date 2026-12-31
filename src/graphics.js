// Sample real frame intervals. A single slow frame (for example on resume)
// should not change the art. Recover more slowly than we shed effects.
BalloonPop.Graphics=class {
  constructor(){this.level=0;this.forced=false;this.reset();}
  reset(){
    this.elapsed=this.count=this.late=this.stalls=this.stable=0;
    this.nextPaint=0;
    this.pendingInput=false;
    this.paced=!this.forced&&this.level===2;
  }
  // Sample the browser's unfiltered rAF cadence, never our own capped paints.
  // Physics and input run independently. A new hit can draw on the very next rAF.
  paintDue(now,force=false){
    const urgent=this.pendingInput||force;
    this.pendingInput=false;
    if(!this.paced){this.nextPaint=0;return true;}
    const period=1000/30;
    if(!this.nextPaint||now-this.nextPaint>period)this.nextPaint=now;
    if(now+1<this.nextPaint)return urgent;
    this.nextPaint+=period;
    return true;
  }
  prefer(light){
    this.forced=!!light;
    this.level=this.forced?2:0;
    this.reset();
  }
  observe(ms){
    if(ms<=0)return this.level;
    this.count++;
    this.elapsed+=Math.min(ms,120);
    if(ms>23)this.late++;
    if(ms>=48)this.stalls++;
    if(this.elapsed<1000&&this.stalls<4)return this.level;
    const slow=this.stalls>=4||this.late*4>=this.count;
    if(slow){
      this.level=Math.min(2,this.level+1);
      if(this.level===2)this.paced=true;
      this.stable=0;
    }else if(!this.stalls&&this.late*15<this.count){
      this.stable+=this.elapsed;
      if(this.stable>=10000){
        if(!this.forced)this.level=Math.max(0,this.level-1);
        this.paced=false;
        this.stable=0;
      }
    }else this.stable=0;
    this.elapsed=this.count=this.late=this.stalls=0;
    return this.level;
  }
};
