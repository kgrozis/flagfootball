export type StadiumStyle='lakefront'|'brick'|'skyline'|'prairie'|'mountain'|'coastal'|'ranch'|'evergreen'|'space'|'harbor'|'desert'|'marina'|'timber'|'castle'|'music'|'northern';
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
 voyagers:venue('Northern Lights Bowl','northern',0x34425e,0x6e7694,0x44365f,0x9470ce,[0x2b7658,0x368766],0xcac1ef,5,'MIN')
};
export function stadiumFor(id:string):Stadium{return STADIUMS[id]??STADIUMS.lake!;}
