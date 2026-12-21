import { ReplayBuffer } from './replay';
import type { ReplayVisualFrame } from './hd-replay';
import type { PlayResult, Player } from './simulation';

/** A small, match-local collection of genuine recorded plays, not a simulated recap. */
export const HIGHLIGHT_CLIP_LIMIT = 3;
export const HIGHLIGHT_FRAME_LIMIT = 200;
export type HighlightContext = {
  quarter: string;
  offense: Player['team'];
  /** Abbreviation of the team on offense when the play began. */
  team: string;
  returnTouchdown?: boolean;
  conversion?: boolean;
};
export type MatchHighlight<F extends ReplayVisualFrame> = {
  readonly id: number;
  readonly title: string;
  readonly detail: string;
  readonly context: Readonly<HighlightContext>;
  readonly frames: ReplayBuffer<F>;
  readonly importance: number;
};

export function highlightImportance(result: PlayResult, context: HighlightContext): number {
  const yards = Math.max(0, Math.min(80, result.yards));
  // The scoreboard and possession changes matter more than ordinary long gains.
  if(context.returnTouchdown) return 130;
  if(context.conversion && result.outcome === 'touchdown') return 43;
  switch(result.outcome) {
    case 'touchdown': return 100 + yards * .2;
    case 'interception': return 90;
    case 'safety': return 85;
    // Punts and administrative penalty calls rarely have meaningful live footage.
    case 'punt': case 'penalty': return 0;
    default:
      if(result.driveEnded) return 58 + Math.min(12, yards * .2);
      if(yards >= 20) return 65 + Math.min(14, (yards - 20) * .3);
      if(result.outcome === 'defended') return 30;
      if(result.outcome === 'incomplete') return 4;
      if(result.yards < 0) return 12 + Math.min(12, -result.yards);
      return 5 + Math.min(19, yards);
  }
}

/** Keep the endpoints and evenly distributed original snapshots, retaining their actual
 * timestamps. Frames are cloned so the current-play buffer can safely clear/reuse them. */
export function archiveReplay<F extends ReplayVisualFrame>(source: ReplayBuffer<F>): ReplayBuffer<F> {
  const archived = new ReplayBuffer<F>(HIGHLIGHT_FRAME_LIMIT);
  const count = Math.min(source.length, HIGHLIGHT_FRAME_LIMIT);
  for(let i=0;i<count;i++){
    const index=count===1?0:Math.round(i*(source.length-1)/(count-1));
    const frame=source.at(index);
    if(frame)archived.add(structuredClone(frame));
  }
  return archived;
}

export class MatchHighlights<F extends ReplayVisualFrame> {
  private entries: MatchHighlight<F>[] = [];
  private sequence=0;
  private seen = new WeakSet<PlayResult>();
  /** The best clips appear in actual game order, rather than sorted by excitement. */
  get clips(): readonly MatchHighlight<F>[] {return [...this.entries].sort((a,b)=>a.id-b.id);}
  clear(){this.entries=[];this.sequence=0;this.seen=new WeakSet();}
  capture(source: ReplayBuffer<F>,result: PlayResult|null,context: HighlightContext): boolean {
    if(!result || this.seen.has(result) || source.length<2) return false;
    const first=source.at(0),last=source.at(source.length-1);
    if(!first || !last || last.time<=first.time)return false;
    this.seen.add(result);
    const id=++this.sequence;
    const importance=highlightImportance(result,context);
    if(!importance)return false;
    const ranked=[...this.entries].sort((a,b)=>a.importance-b.importance||b.id-a.id);
    const weakest=ranked[0];
    // Ties retain the earlier play for stable selection across identical inputs.
    if(this.entries.length>=HIGHLIGHT_CLIP_LIMIT && importance<=weakest!.importance) return false;
    const clip:MatchHighlight<F>={id,title:result.title,detail:result.detail,context:{...context},frames:archiveReplay(source),importance};
    if(this.entries.length>=HIGHLIGHT_CLIP_LIMIT)this.entries=this.entries.filter(entry=>entry.id!==weakest!.id);
    this.entries.push(clip);
    return true;
  }
}
