import type { Athlete, Roster } from './rosters';
export const FATIGUE_WARNING=55;
const attrs=['speed','passing','rushing','catching','coverage','flags'] as const;
export class Fatigue {
  private readonly energy=new Map<string,number>();
  get(id:string|undefined){return id?this.energy.get(id)??100:100;}
  complete(active:readonly string[],roster:readonly string[],seconds:number,carrier?:string,modifiers:Record<string,number>={}){
    const participants=new Set(active);
    for(const id of new Set([...roster,...active])){
      const delta=participants.has(id)?-Math.min(11,2+seconds*.65+(id===carrier?2:0))*Math.max(.65,Math.min(1,modifiers[id]??1)):4;
      this.energy.set(id,Math.max(30,Math.min(100,this.get(id)+delta)));
    }
  }
  needsRest(id:string|undefined){return this.get(id)<FATIGUE_WARNING;}
  snapshot(){return Object.fromEntries(this.energy);}
  restore(entries:Record<string,number>){this.energy.clear();for(const [id,v] of Object.entries(entries))this.energy.set(id,v);}
  halftime(){for(const [id,energy] of this.energy)this.energy.set(id,Math.min(100,energy+22));}
  ratings(a:Athlete):Athlete{
    const loss=Math.floor((100-this.get(a.id))*.18);
    if(!loss)return a;
    const next={...a};for(const k of attrs)next[k]=Math.max(55,a[k]-loss);return next;
  }
}
/** Exchange just one starter and that unit's reserve, keeping player IDs unique. */
export function swapReserve(r:Roster,unit:'offense'|'defense',slot:number,reserveIndex=unit==='offense'?0:1):Roster|null{
  if(!Number.isInteger(slot)||slot<0||slot>=5)return null;
  const reserves=[...(r.reserves??[])],index=reserveIndex;
  const starter=r[unit][slot],reserve=reserves[index];if(!starter||!reserve)return null;
  const side=[...r[unit]];side[slot]=reserve;reserves[index]=starter;
  return {...r,[unit]:side,reserves};
}
