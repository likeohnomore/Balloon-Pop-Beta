// Sample real frame intervals. A single slow frame (for example on resume)
// should not change the art. Recover more slowly than we shed effects.
BalloonPop.Graphics=class {
  constructor(){this.level=0;this.forced=false;this.reset();}
  reset(){this.elapsed=this.count=this.late=this.stalls=this.stable=0;}
  prefer(light){
    this.forced=!!light;
    this.level=this.forced?2:0;
    this.reset();
  }
  observe(ms){
    if(this.forced||ms<=0)return this.level;
    this.count++;
    this.elapsed+=Math.min(ms,120);
    if(ms>23)this.late++;
    if(ms>=48)this.stalls++;
    if(this.elapsed<1000&&this.stalls<4)return this.level;
    const slow=this.stalls>=4||this.late*4>=this.count;
    if(slow){
      this.level=Math.min(2,this.level+1);
      this.stable=0;
    }else if(!this.stalls&&this.late*15<this.count){
      this.stable+=this.elapsed;
      if(this.stable>=10000){
        this.level=Math.max(0,this.level-1);
        this.stable=0;
      }
    }else this.stable=0;
    this.elapsed=this.count=this.late=this.stalls=0;
    return this.level;
  }
};
