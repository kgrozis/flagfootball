/** Original hand-authored 16-bit-style sprite cells. Each cell is a chunky, flat color. */
const torso=[
  '.....OOOOO.....',
  '....OHHHHHO....',
  '....OHLLLLHO...',
  '....OSLLLLO....',
  '.....OSLOO.....',
  '....OOOOOOO....',
  '...OJJTTTJJO...',
  '..OJJJCCCJJJO..',
  '.OSOJCCCCCOOSO.',
  '.OSOCCCCCCOOSO.',
  '..SOCCCCDDOSO..',
  '...OCCCCDDO....',
  '..FFOJJJOOFF...',
  '..FOQQPPPQOFO..',
  '..FOQQPPQQOFO..',
  '...OQQPPQQO....',
] as const;
const standing=[
 '....OQO.OQO....',
 '....OSO.OSO....',
 '....OSO.OSO....',
 '...OWWO.OWWO...',
 '...OOOO.OOOO...',
];
const strideA=[
 '...OQO..OQO....',
 '..OSO...OSO....',
 '..OSO....OSO...',
 '.OWWO....OWWO..',
 '.OOOO....OOOO..',
];
const strideB=[
 '....OQO.OQO....',
 '....OSO..OSO...',
 '....OSO...OSO..',
 '...OWWO...OWWO.',
 '...OOOO...OOOO.',
];
export type SpriteCell='O'|'H'|'L'|'S'|'J'|'T'|'C'|'D'|'F'|'Q'|'P'|'W'|'.';
export function athleteSprite(running:boolean,frame:number):readonly string[]{
  return [...torso,...(!running||frame%4===0||frame%4===2?standing:frame%4===1?strideA:strideB)];
}
/** Tiny original three-by-five numerals for jerseys and painted yard markers. */
export const DIGITS:Record<string,readonly string[]>={
 '0':['111','101','101','101','111'],
 '1':['010','110','010','010','111'],
 '2':['111','001','111','100','111'],
 '3':['111','001','111','001','111'],
 '4':['101','101','111','001','001'],
 '5':['111','100','111','001','111'],
 '6':['111','100','111','101','111'],
 '7':['111','001','010','010','010'],
 '8':['111','101','111','101','111'],
 '9':['111','101','111','001','111'],
};
export function digitPixels(n:string):{x:number;y:number}[]{
 const points:{x:number;y:number}[]=[];
 for(let i=0;i<n.length;i++)for(const [y,row] of (DIGITS[n[i]!]??[]).entries())for(let x=0;x<row.length;x++)if(row[x]==='1')points.push({x:i*4+x,y});
 return points;
}
