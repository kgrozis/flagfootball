/** Fictional league dates and simulated weather: no live-weather dependency. */
export type WeatherId='clear'|'cloudy'|'windy'|'rain'|'snow';
export const WEATHER={
  clear:{label:'Clear',speed:1,pass:1,catching:1,wind:0},
  cloudy:{label:'Overcast',speed:1,pass:1,catching:1,wind:0},
  windy:{label:'Windy',speed:1,pass:.96,catching:.90,wind:.8},
  rain:{label:'Rain',speed:.94,pass:.98,catching:.86,wind:.25},
  snow:{label:'Snow',speed:.90,pass:.96,catching:.87,wind:.35},
} as const;
export function leagueDate(week:number,year=2027){const start=new Date(Date.UTC(year,8,1));start.setUTCDate(1+(7-start.getUTCDay())%7);return new Date(start.getTime()+(week-1)*7*86400000).toISOString().slice(0,10);}
export function exhibitionDate(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
export function formatGameDate(date:string){return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));}
export function weatherFromRoll(roll:number,week=1):WeatherId{
  return roll<.48?'clear':roll<.68?'cloudy':roll<.84?'windy':roll<.96||week<10?'rain':'snow';
}
export function fixtureWeather(id:string,week:number,year=2027):WeatherId{
  let hash=2166136261;for(const c of id+'|'+week+'|'+year)hash=Math.imul(hash^c.charCodeAt(0),16777619);
  return weatherFromRoll((hash>>>0)/4294967296,week);
}
/** About one in three scheduled games kicks off after sunset. Stable across reloads. */
export function fixtureNight(id:string,week:number,year=2027):boolean{
  let hash=0;for(const c of id+'|'+week+'|'+year)hash=Math.imul(hash,31)+c.charCodeAt(0)|0;
  return (hash>>>0)%3===0;
}
