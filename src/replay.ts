/** Read-only last-play recorder. No replay frame can mutate the live simulation. */
export class ReplayBuffer<T> {
  private frames:T[]=[];
  constructor(private readonly limit=400){}
  clear(){this.frames=[];}
  add(frame:T){this.frames.push(frame);if(this.frames.length>this.limit)this.frames.shift();}
  get length(){return this.frames.length;}
  at(index:number){return this.frames[Math.max(0,Math.min(this.frames.length-1,Math.floor(index)))];}
}
