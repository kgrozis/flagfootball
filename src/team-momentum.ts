/** The stadium home club (not necessarily the user) gets the crowd advantage. */
export class CrowdMomentum {
  value=40;
  powered=0;
  record(delta:number){
    if(this.powered>0){
      this.powered--;if(this.powered===0)this.value=35;
      else this.value=Math.max(0,Math.min(100,this.value+delta));
      return;
    }
    this.value=Math.max(0,Math.min(100,this.value+delta));
    if(this.value===100)this.powered=3;
  }
}
