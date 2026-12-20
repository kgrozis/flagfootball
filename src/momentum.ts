import type { Athlete } from './rosters';
import { STAT_KEYS, type BoxScore, type StatValues } from './player-stats';
export class Momentum {
  private streak:Record<string,number>={};
  private durations:Record<string,number>={};
  private previous:BoxScore={};
  activated:string[]=[];
  isHot(id:string|undefined){return !!id&&(this.durations[id]??0)>0;}
  snapshot(){return {...this.durations};}
  restore(durations:Record<string,number>){this.durations={...durations};}
  get hotIds(){return Object.keys(this.durations).filter(id=>this.isHot(id));}
  finishPlay(box:BoxScore){
    this.activated=[];
    for(const id of this.hotIds)this.durations[id]!--;
    for(const p of Object.values(box)){
      const before=this.previous[p.id];const d=Object.fromEntries(STAT_KEYS.map(k=>[k,p[k]-(before?.[k]??0)])) as StatValues;
      const acted=STAT_KEYS.some(k=>d[k]!==0);if(!acted)continue;
      let points=0;
      if(d.completions>0)points+=1;
      if(d.catches>0)points+=2;
      if(d.rushYards>=8)points+=2;
      if(d.flags>0)points+=1;
      if(d.breakups>0)points+=2;
      if(d.picks>0||d.rushTD>0||d.recTD>0)points+=4;
      if(d.passTD>0)points+=2;
      if(!points||d.thrownPicks>0)this.streak[p.id]=0;
      else this.streak[p.id]=(this.streak[p.id]??0)+points;
      if(this.streak[p.id]!>=4&&!this.isHot(p.id)){this.durations[p.id]=3;this.streak[p.id]=0;this.activated.push(p.id);}
    }
    this.previous=JSON.parse(JSON.stringify(box));
  }
  boost(a:Athlete|undefined):Athlete|undefined{
    if(!a||!this.isHot(a.id))return a;
    const b={...a};for(const k of ['speed','passing','rushing','catching','coverage','flags'] as const)b[k]=Math.min(99,b[k]+8);return b;
  }
}
