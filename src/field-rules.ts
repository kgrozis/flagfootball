/** The next first down is 20 yards from the start of a series, or the goal line. */
export const FIRST_DOWN_YARDS=20;
export function lineToGain(spot:number,length:number){return Math.min(length,Math.round(spot)+FIRST_DOWN_YARDS);}
