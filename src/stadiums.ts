import { TEAMS } from './teams';
export type StadiumStyle='lakefront'|'brick'|'skyline'|'prairie'|'mountain'|'coastal'|'ranch'|'evergreen'|'space'|'harbor'|'desert'|'marina'|'timber'|'castle'|'music'|'northern'|'empire'|'foundry'|'pacific'|'dome'|'ridge'|'longleaf'|'winter'|'lantern';
export interface Stadium {name:string;style:StadiumStyle;ground:number;track:number;wall:number;seats:number;grass:[number,number];roof:number;tiers:number;mark:string}
const venue=(name:string,style:StadiumStyle,ground:number,track:number,wall:number,seats:number,grass:[number,number],roof:number,tiers:number,mark:string):Stadium=>({name,style,ground,track,wall,seats,grass,roof,tiers,mark});
export const STADIUMS:Record<string,Stadium>={
 lake:venue('Lakeview Field','lakefront',0x233f51,0x507f9e,0x253850,0x638fca,[0x31794c,0x3b8b55],0xabc9e7,4,'LKC'),
 hawks:venue('Red Ridge Stadium','brick',0x683b35,0x984e43,0x613029,0xb85f4b,[0x387e4a,0x479653],0xe2b18c,5,'RHK'),
 grizzlies:venue('The Iron Den','skyline',0x313943,0x61554b,0x293b58,0xd87c3c,[0x27774d,0x348957],0xc9bcad,5,'CHI'),
 twisters:venue('Prairie Storm Park','prairie',0x806a42,0xce9d62,0x63344b,0xaf557c,[0x4b8640,0x5b964b],0xf0cc79,3,'IOW'),
 peaks:venue('Summit Bowl','mountain',0x3b505e,0x738c9a,0x55537d,0x9683ca,[0x2d754f,0x39875c],0xd3e9ef,4,'DEN'),
 sharks:venue('Biscayne Reef Field','coastal',0x296d73,0xd6c49b,0x207c83,0x35a7a6,[0x3c8e56,0x4b9d60],0xe4eedb,3,'MIA'),
 outlaws:venue('Lone Star Ranch','ranch',0x79513c,0xb88d5f,0x624a3a,0xb99065,[0x4b8551,0x5b9657],0xe9c48e,3,'TEX'),
 wolves:venue('Emerald Forest Arena','evergreen',0x244c44,0x486457,0x254b39,0x4d9a72,[0x277b4b,0x338955],0xbad8b0,4,'SEA'),
 comets:venue('Orbit Stadium','space',0x292a4f,0x6c5990,0x463c73,0xa75db4,[0x297c5e,0x34936e],0xd7c6ff,5,'ORL'),
 guardians:venue('Harbor Fortress','harbor',0x2b4f66,0x6d7d88,0x253d74,0x619aba,[0x347e52,0x438e5a],0xb7dceb,4,'BOS'),
 bolts:venue('Sunburst Arena','desert',0xa2653b,0xd19a53,0x64416c,0xd8a83e,[0x518b43,0x639b4c],0xffdc92,4,'PHX'),
 tide:venue('Breakwater Park','marina',0x245e77,0x508ca2,0x254f76,0x379bc4,[0x307e58,0x3c9163],0xa7dbe6,3,'BAY'),
 pioneers:venue('Cedar Trail Field','timber',0x4b5940,0x847252,0x4d6340,0x88a85b,[0x377f43,0x488f50],0xcfbe88,3,'POR'),
 knights:venue('Crown Castle Grounds','castle',0x494b59,0x8a7177,0x663b4e,0xa7aab9,[0x347e4e,0x438c54],0xe0dbe5,5,'ATL'),
 foxes:venue('Neon Nashville Field','music',0x554451,0xa47159,0x734c3e,0xd98c5b,[0x30854f,0x42995c],0xffd7a3,4,'NSH'),
 voyagers:venue('Northern Lights Bowl','northern',0x34425e,0x6e7694,0x44365f,0x9470ce,[0x2b7658,0x368766],0xcac1ef,5,'MIN'),
 monarchs:venue('Empire Terrace','empire',0x443851,0x91627c,0x532d54,0xc36491,[0x327d4a,0x49965a],0xf0d9a2,6,'NYM'),
 forge:venue('Foundry Field','foundry',0x383d40,0x847249,0x373738,0xc7a341,[0x397e4d,0x488d51],0xf1d385,5,'PIT'),
 gliders:venue('Pacific Breeze Park','pacific',0x236875,0x93b4b9,0x2f7884,0x60c9d5,[0x438b56,0x59a465],0xffe2a1,4,'SDG'),
 orbiters:venue('Starlight Dome','dome',0x35244c,0x8b629d,0x50356a,0xa45ab8,[0x28735d,0x378970],0xf5e2fe,6,'LVO'),
 captains:venue('Blue Ridge Harbor','ridge',0x283e68,0x688eab,0x304e86,0x4a76c2,[0x31784a,0x418b56],0xffc87c,4,'VAC'),
 stallions:venue('Longleaf Downs','longleaf',0x46654d,0x9eac78,0x466778,0x68afcc,[0x417d41,0x579451],0xe8eee5,3,'CAR'),
 frost:venue('Wintercrest Grounds','winter',0x344c67,0x7dabc2,0x3c5588,0x8cc8d5,[0x33795d,0x468e69],0xe7f7fa,4,'WIF'),
 beacons:venue('Gateway Lantern Field','lantern',0x653d4d,0x9c6f6d,0x76394e,0xe16e82,[0x3c824c,0x4d9b55],0xffd894,5,'STL')
};
// Expansion stadium palettes and architecture are derived from the original fictional clubs.
const styles:StadiumStyle[]=['winter','coastal','castle','foundry','prairie','skyline','brick','winter','harbor','ridge','music','prairie','mountain','mountain','desert','ranch'];
const venueNames=['Snowbelt Arena','Trident Harbor','Blackwing Stadium','Motorworks Field','Gold Rush Grounds','Meteor Landing','Falcon Hill','Cinderworks','Harpoon Point','Railroad Park','Rhythm Bowl','Cyclone Junction','Bighorn Valley','Salt Summit','Desert Dash','Bison Range'];
// The expansion clubs no longer share the same flat background and turf palette.
// Environment-specific stone, track and plant colors are mixed with the club colors.
const blend=(a:number,b:number,k:number)=>[16,8,0].reduce((out,shift)=>out|(Math.round((a>>shift&255)*(1-k)+(b>>shift&255)*k)<<shift),0);
const regionalPalette:Partial<Record<StadiumStyle,[number,number,number,number,number]>>={
  winter:[0x40566c,0x829fb2,0x416078,0x337f58,0x468d68],
  coastal:[0x29707b,0xc8b990,0x25666d,0x3d8658,0x4d9c67],
  castle:[0x4b4b59,0x767986,0x3e455c,0x317b50,0x488e59],
  foundry:[0x3e4045,0x806f5d,0x454649,0x387b4d,0x4b945b],
  prairie:[0x786943,0xb5996b,0x60523e,0x48864b,0x5c9855],
  skyline:[0x333e52,0x647b93,0x3a4a65,0x2c7953,0x398f5e],
  brick:[0x694d43,0x9b7462,0x60443e,0x389059,0x4f9e69],
  harbor:[0x34566d,0x7394aa,0x384e72,0x327c59,0x428f65],
  ridge:[0x44586b,0x839aab,0x4c6480,0x357c4f,0x518f5b],
  music:[0x554751,0x956f66,0x6c4d54,0x367e50,0x489659],
  mountain:[0x455360,0x778c9d,0x56677b,0x2b7954,0x438c60],
  desert:[0x956341,0xc39d68,0x745946,0x518b50,0x659f58],
  ranch:[0x746147,0xb28b59,0x655747,0x438351,0x55955d]
};
TEAMS.slice(24).forEach((t,i)=>{
  const c=parseInt(t.color.slice(1),16),trim=parseInt(t.trim.slice(1),16),style=styles[i]!;
  const [ground,track,wall,g1,g2]=regionalPalette[style]??[0x233b48,0x6b8390,0x314052,0x31774b,0x3d8c57];
  STADIUMS[t.id]=venue(venueNames[i]!,style,blend(ground,c,.12),blend(track,trim,.14),blend(wall,c,.22),blend(wall,c,.7),[g1,g2],trim,3+i%4,t.abbr);
});
STADIUMS['neutral']=venue('Champions Plaza','skyline',0x263440,0x748a98,0x3b4a61,0x566ca2,[0x2d8050,0x3b925e],0xffd77a,6,'RF');
STADIUMS['consolation']=venue('Comet Bowl','dome',0x252f50,0x7167a7,0x353759,0x6860a4,[0x31774b,0x3d8c57],0xf2cb81,5,'CB');
export function stadiumFor(id:string):Stadium{return STADIUMS[id]??STADIUMS.lake!;}
