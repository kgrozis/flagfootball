import { leagueLegacy } from './legacy';
import { awardRaces, statLeaders, championshipMVP, teamAwards, weeklyPlayers, seasonBox } from './awards';
import { beginDraft, selectProspect, finishDraft, draftChoices, draftComplete, replacement, DRAFT_ROUNDS } from './draft';
import { overall, athleteRatings } from './rosters';
import { stadiumFor } from './stadiums';
import { WEATHER, fixtureWeather, leagueDate, formatGameDate } from './match-day';
import { completedWeeks, weeklyIssue } from './news';
import { renderRoster } from './roster-ui';
import { TEAMS, DIFFICULTIES, getTeam, difficultyFor, rivalId, isRivalry, type DifficultyId, type Team } from './teams';
import { createSeason, currentFixture, nextOpponent, standings, recordGame, simulateRound, rosterSchedule, playoffSeed, playerAlive, readSeason, SEASON_KEY, roundsFor, bowlsFor, leagueSize, byeCount, playoffCount, playoffGameName, type Season, type Fixture } from './season';
import type { MatchSettings, Simulation } from './simulation';

const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const label=(id:string,msg:string)=>{byId(id).textContent=msg;};
const btn=(id:string)=>byId<HTMLButtonElement>(id);
const select=(id:string)=>byId<HTMLSelectElement>(id);
const isUser=(f:Fixture,s:Season)=>f.home===s.team||f.away===s.team;
const other=(f:Fixture,team:string)=>getTeam(f.home===team?f.away:f.home);
const fmt=(score:number)=>String(score).padStart(2,'0');
function element<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text=''):HTMLElementTagNameMap[K]{
  const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;
}
function badge(t:Team){const el=element('span','team-chip',t.abbr);el.style.setProperty('--team',t.color);el.style.setProperty('--trim',t.trim);return el;}
function ratingsCard(t:Team,el:HTMLElement){
  const head=element('div','team-preview-head');const desc=element('div');desc.append(element('b','',t.name),element('small','',stadiumFor(t.id).name),element('small','',t.style),element('small','rival-team-label','Rival: '+getTeam(rivalId(t.id)!).name));head.append(badge(t),desc);
  const list=element('div','rating-list');
  for(const [k,caption] of [['passing','Passing'],['rushing','Rushing'],['speed','Speed'],['coverage','Coverage'],['flags','Flag pulls']] as const){
    const bar=element('span','rating-track');const fill=element('i');fill.style.width=t.ratings[k]+'%';bar.append(fill);
    const row=element('div','rating-row');row.append(element('span','',caption),bar,element('b','',String(t.ratings[k])));list.append(row);
  }
  const details=element('details','roster-details');details.append(element('summary','','View player roster'));const roster=element('div','roster-grid');renderRoster(roster,t.id);details.append(roster);
  el.replaceChildren(head,list,details);el.style.setProperty('--team',t.color);
}
export class LeagueUI {
  screen:'game'|'setup'|'season'='game';
  season:Season|null=null;
  activeFixtureId:string|null=null;
  activeRound:string|null=null;
  private setupMode:'exhibition'|'season'='exhibition';
  private previousScreen:'game'|'season'='game';
  private saveMessage='';
  private recorded=false;
  private latestNewsWeek=0;
  private latestAwardWeek=0;
  private exhibition:MatchSettings={home:'lake',away:'hawks',difficulty:'pro',playoff:false};
  constructor(private readonly startMatch:(settings:MatchSettings)=>void,private readonly canLeave:()=>boolean,private readonly onShowGame:()=>void){
    try{const raw=localStorage.getItem(SEASON_KEY);this.season=readSeason(raw);this.saveMessage=raw&&!this.season?'Saved season could not be loaded. Start a new season.':'Season progress saves automatically in this browser.';}
    catch{this.saveMessage='Browser storage unavailable. Season is not saved after closing the page.';}
    for(const t of TEAMS){select('team-select').append(new Option(t.name,t.id));select('away-select').append(new Option(t.name,t.id));}
    for(const d of DIFFICULTIES)select('difficulty-select').append(new Option(d.label,d.id));
    byId('exhibition-nav').addEventListener('click',()=>this.openExhibition());
    byId('season-nav').addEventListener('click',()=>this.openSeason());
    byId('setup-cancel').addEventListener('click',()=>this.show(this.previousScreen));
    byId('new-season').addEventListener('click',()=>{if(!this.season||window.confirm('Start over? Your saved season will be replaced when you start the new one.'))this.openSetup('season');});
    byId('setup-start').addEventListener('click',()=>this.startFromSetup());
    byId('season-advance').addEventListener('click',()=>this.advance());
    select('team-select').addEventListener('change',()=>{this.refreshSetup(true);});
    select('away-select').addEventListener('change',()=>this.refreshSetup());
    select('difficulty-select').addEventListener('change',()=>this.refreshSetup());
    select('news-week').addEventListener('change',()=>this.renderNews());
    select('award-week').addEventListener('change',()=>this.renderAwards());
    select('draft-position').addEventListener('change',()=>this.renderDraft());
    byId('draft-start').addEventListener('click',()=>{if(!this.season)return;this.season=beginDraft(this.season);this.save();this.renderSeason();byId('draft-section').scrollIntoView({block:'start'});});
    byId('draft-finish').addEventListener('click',()=>{if(!this.season)return;this.season=finishDraft(this.season);this.activeFixtureId=null;this.activeRound=null;this.recorded=false;this.latestNewsWeek=0;this.latestAwardWeek=0;this.save();this.renderSeason();byId('season-hero').scrollIntoView({block:'start'});});
    this.updateNav();
  }
  get halftimeLeague(){
    if(!this.season||!this.seasonMatch)return 'Exhibition matchup · no league scoreboard.';
    const latest=Math.max(0,...this.season.fixtures.filter(f=>f.score).map(f=>f.week));
    if(!latest)return 'Opening week · no completed league games yet.';
    return 'Last completed week '+latest+' · '+this.season.fixtures.filter(f=>f.week===latest&&f.score).slice(0,4).map(f=>getTeam(f.home).abbr+' '+f.score!.home+'–'+f.score!.away+' '+getTeam(f.away).abbr).join('  |  ');
  }
  get inGame(){return this.screen==='game';}
  get seasonMatch(){return this.activeFixtureId!==null;}
  get gameFormat(){return this.seasonMatch?(this.activeRound??'SEASON'):'EXHIBITION';}
  private updateNav(){
    const season=this.screen==='season'||(this.screen==='setup'&&this.setupMode==='season')||(this.inGame&&this.seasonMatch);
    btn('season-nav').setAttribute('aria-pressed',String(season));btn('exhibition-nav').setAttribute('aria-pressed',String(!season));
  }
  private show(screen:'game'|'setup'|'season'){
    this.screen=screen;
    byId('game-screen').hidden=screen!=='game';byId('setup-screen').hidden=screen!=='setup';byId('season-screen').hidden=screen!=='season';
    this.updateNav();
    if(screen==='season')this.renderSeason();
    if(screen==='game'){this.onShowGame();requestAnimationFrame(()=>this.onShowGame());}
  }
  openExhibition(){this.openSetup('exhibition');}
  openSeason(){
    if(this.screen==='game'&&!this.canLeave())return;
    if(this.season)this.show('season');else this.openSetup('season',true);
  }
  private openSetup(mode:'exhibition'|'season',alreadyConfirmed=false){
    if(!alreadyConfirmed&&this.screen==='game'&&!this.canLeave())return;
    this.previousScreen=this.screen==='season'?'season':this.screen==='setup'?this.previousScreen:'game';
    this.setupMode=mode;
    select('team-select').value=mode==='season'?(this.season?.team??this.exhibition.home):this.exhibition.home;
    select('away-select').value=this.exhibition.away;
    select('difficulty-select').value=mode==='season'?(this.season?.difficulty??this.exhibition.difficulty):this.exhibition.difficulty;
    const season=mode==='season';
    label('setup-kicker',season?'SEASON MODE':'EXHIBITION');
    label('setup-title',season?'Start your season':'Choose your matchup');
    label('setup-description',season?'Choose a team and a difficulty for the entire season.':'Pick your team, opponent and difficulty.');
    byId('setup-screen').dataset.mode=mode;byId('away-selection').hidden=season;byId('setup-season-rules').hidden=!season;byId('season-format-info').hidden=!season;
    label('setup-start',season?'Start season':'Start exhibition');
    this.show('setup');this.refreshSetup(true);
  }
  private refreshSetup(updateAway=false){
    const home=select('team-select').value;
    for(const opt of Array.from(select('away-select').options))opt.disabled=opt.value===home;
    if(updateAway&&select('away-select').value===home)select('away-select').value=TEAMS.find(t=>t.id!==home)!.id;
    ratingsCard(getTeam(home),byId('team-preview'));ratingsCard(getTeam(select('away-select').value),byId('away-preview'));
    label('difficulty-description',difficultyFor(select('difficulty-select').value as DifficultyId).description);
  }
  private startFromSetup(){
    const team=select('team-select').value,difficulty=select('difficulty-select').value as DifficultyId;
    if(this.setupMode==='season'){
      this.season=createSeason(team,difficulty);this.latestNewsWeek=0;this.activeFixtureId=null;this.activeRound=null;this.recorded=false;this.save();this.show('season');
    }else{
      this.exhibition={home:team,away:select('away-select').value,difficulty,playoff:false};this.activeFixtureId=null;this.activeRound=null;this.recorded=false;
      this.startMatch(this.exhibition);this.show('game');
    }
  }
  private save(){
    if(!this.season)return;
    try{localStorage.setItem(SEASON_KEY,JSON.stringify(this.season));this.saveMessage='Progress saved in this browser. Unfinished matches restart from the opening snap.';}
    catch{this.saveMessage='Season could not be saved. Keep this page open to preserve progress.';}
  }
  private advance(){
    if(!this.season||this.season.finished||this.season.draft)return;
    const match=currentFixture(this.season);
    if(!match){this.season=simulateRound(this.season);this.save();this.renderSeason();return;}
    this.activeFixtureId=match.id;this.activeRound=match.round?(match.round==='Championship'?playoffGameName(match):match.round+' · '+playoffGameName(match)):'WEEK '+match.week+(isRivalry(match.home,match.away)?' · RIVALRY':'');this.recorded=false;
    const settings:MatchSettings={home:this.season.team,away:other(match,this.season.team).id,difficulty:this.season.difficulty,playoff:!!match.round,date:leagueDate(match.week,this.season.year),weather:fixtureWeather(match.id,match.week,this.season.year),venue:match.home,rosters:this.season.rosters,injuries:true,injuryBook:this.season.injuries};
    this.startMatch(settings);this.show('game');
  }
  /** Called once when the live game reaches its final score, before the player can leave. */
  recordIfFinished(sim:Simulation){
    if(!this.season||!this.activeFixtureId||this.recorded||sim.phase!=='finished')return;
    const updated=recordGame(this.season,this.activeFixtureId,sim.score,sim.opponentScore,{
      touchdowns:sim.touchdowns,completions:sim.completions,attempts:sim.attempts,rushingYards:sim.rushingYards,
      flags:sim.defensiveFlags,interceptions:sim.defensivePicks,conversions:sim.conversionsMade
    },Math.random,sim.box,sim.injuryEvents);
    if(updated===this.season)return;
    this.season=updated;this.recorded=true;this.save();
  }
  returnToSeason(){this.show('season');}
  private renderNews(){
    if(!this.season)return;
    const issue=weeklyIssue(this.season,Number(select('news-week').value));
    byId('weekly-news').hidden=!issue;if(!issue)return;
    label('news-date',formatGameDate(leagueDate(issue.week,this.season.year)));label('news-headline',issue.headline);label('news-lead',issue.lead);label('news-local',issue.local);label('news-league',issue.league);
    const scores=byId('news-scores');scores.replaceChildren();
    for(const f of issue.games){scores.append(element('div','news-score',getTeam(f.home).abbr+' '+f.score!.home+' – '+f.score!.away+' '+getTeam(f.away).abbr));}
    const news=byId('news-awards');news.replaceChildren(element('h3','','Award watch'));
    const races=awardRaces(this.season,issue.week);
    for(const race of races.slice(0,3)){const p=race.candidates[0];if(p)news.append(element('p','',race.title+': '+p.player.name+' ('+getTeam(p.player.team).abbr+') · '+p.score+' rating points'));}
    for(const f of issue.games)for(const injury of f.injuries??[])news.append(element('p','','Injury report: '+injury.name+' ('+getTeam(injury.team).abbr+') · '+injury.label));
    for(const w of weeklyPlayers(this.season,issue.week))if(w.player)news.append(element('p','',w.title+': '+w.player.name+' ('+getTeam(w.player.team).abbr+')'));
    if(!races.some(r=>r.candidates.length))news.append(element('p','','No individual stats available for this issue.'));
  }
  private renderAwards(){
    if(!this.season)return;const s=this.season,week=Number(select('award-week').value);
    const races=awardRaces(s,week),final=week===10;
    label('award-title',final?'Regular-season award winners':'Week '+week+' award favorites');
    const tracked=s.fixtures.filter(f=>f.week<=week&&f.score&&f.box).length,total=s.fixtures.filter(f=>f.week<=week&&f.score).length;
    label('award-note',tracked+' of '+total+' completed games have individual stats. '+(tracked<total?'Earlier v0.5 games have no individual data. ': '')+'Rankings use cumulative regular-season performance.');
    const cards=byId('award-races');cards.replaceChildren();
    for(const race of races){
      const card=element('article','award-card');card.append(element('h4','',race.title));
      if(!race.candidates.length){card.append(element('p','award-empty','No eligible leader yet'));cards.append(card);continue;}
      race.candidates.forEach((r,i)=>{const row=element('div','award-candidate'+(i===0?' favorite':''));
        row.append(element('span','award-rank',i===0?(final?'WINNER':'FAVORITE'):'#'+(i+1)),badge(getTeam(r.player.team)),element('b','',r.player.name),element('strong','',String(r.score)));card.append(row);});
      cards.append(card);
    }
    for(const a of teamAwards(s,week)){const card=element('article','award-card');card.append(element('h4','',a.title));const row=element('div','award-candidate favorite');row.append(element('span','award-rank',final?'WINNER':'FAVORITE'),badge(getTeam(a.team)),element('b','',getTeam(a.team).name),element('small','',a.detail));card.append(row);cards.append(card);}
    const championship=championshipMVP(s.playoffs.find(f=>f.round==='Championship'));
    if(final&&championship){const card=element('article','award-card');card.append(element('h4','','Championship MVP'));const row=element('div','award-candidate favorite');row.append(element('span','award-rank','WINNER'),badge(getTeam(championship.team)),element('b','',championship.name));card.append(row);cards.append(card);}
    const leaders=byId('stat-leaders');leaders.replaceChildren();
    for(const category of statLeaders(s,week)){const card=element('article','leader-card');card.append(element('h4','',category.title));
      for(const [i,l] of category.players.entries()){const row=element('div','leader-row');row.append(element('span','',String(i+1)),badge(getTeam(l.player.team)),element('span','',l.player.name),element('b','',String(l.value)));card.append(row);}
      if(!category.players.length)card.append(element('p','award-empty','No stats yet'));leaders.append(card);}
  }
  private renderDraft(){
    const s=this.season,d=s?.draft;byId('draft-section').hidden=!d;if(!s||!d)return;
    const complete=draftComplete(d),round=Math.min(DRAFT_ROUNDS,Math.floor(d.picks.length/d.order.length)+1);
    label('draft-title',d.year+' Rookie Draft · '+(complete?'Complete':'Round '+round+' / '+DRAFT_ROUNDS));
    label('draft-detail',complete?'Five new athletes have joined your roster. Review your picks, then continue.':getTeam(s.team).name+' are on the clock · Pick '+(d.picks.length+1)+' of '+d.order.length*DRAFT_ROUNDS+' · Select a rookie to replace a veteran at that position.');
    btn('draft-finish').hidden=!complete;label('draft-finish',d.preseason?'Start regular season':'Start '+d.year+' season');
    const progress=byId('draft-progress');progress.replaceChildren(...Array.from({length:5},(_,i)=>element('span',d.picks.length>=(i+1)*d.order.length?'done':i+1===round?'current':'','Round '+(i+1))));
    const prospects=byId('draft-prospects');prospects.replaceChildren();select('draft-position').disabled=complete;
    const filter=select('draft-position').value;
    if(!complete)for(const a of draftChoices(d,s.team).filter(a=>filter==='all'||a.position===filter)){
      const veteran=replacement(d,s.team,a)!;const card=element('button','prospect-card');card.type='button';
      const head=element('div','prospect-head');head.append(element('b','',a.name),element('span','prospect-ovr',String(overall(a))));
      card.append(head,element('span','prospect-position',a.position+' · Rookie '+d.year),element('small','',athleteRatings(a,['QB','WR','RB','FLEX'].includes(a.position))),element('small','prospect-replace','Replaces '+veteran.name+' ('+overall(veteran)+')'));
      card.addEventListener('click',()=>{if(!this.season)return;this.season=selectProspect(this.season,a.id);select('draft-position').value='all';this.save();this.renderSeason();});prospects.append(card);
    }
    if(!prospects.children.length)prospects.append(element('p','section-note',complete?'Draft complete.':'No available prospects at this position.'));
    const my=byId('draft-your-picks'),latest=byId('draft-latest');my.replaceChildren();latest.replaceChildren();
    const row=(p:typeof d.picks[number])=>{const e=element('div','draft-pick');e.append(element('span','pick-number','R'+p.round+' · #'+p.number),badge(getTeam(p.team)),element('b','',p.athlete.name),element('span','',p.athlete.position+' '+overall(p.athlete)));return e;};
    for(const p of d.picks.filter(p=>p.team===s.team))my.append(row(p));
    for(const p of d.picks.slice(-10).reverse())latest.append(row(p));
    if(!my.children.length)my.append(element('p','section-note','Your five selections will appear here.'));
  }
  private renderSeason(){
    if(!this.season){this.openSetup('season',true);return;}
    const s=this.season,team=getTeam(s.team),rows=standings(s),your=rows.find(r=>r.team===s.team)!;
    renderRoster(byId('season-roster'),team.id,s.draft?.rosters??s.rosters,seasonBox(s),s.injuries);
    label('playoff-format',(leagueSize(s)===24?'All 24 qualify':'Top 12 qualify')+' · seeds 1–'+byeCount(s)+' earn byes'+(leagueSize(s)===16?' · Expansion begins next year':''));
    const legacy=s.draft?.legacy??leagueLegacy(s),content=byId('legacy-content');
    content.replaceChildren(element('h3','','Hall of Fame'));
    const hall=legacy.retired.filter(r=>r.hallOfFame);
    if(!hall.length)content.append(element('p','section-note','Eligible retired stars will be inducted after the season. Win awards and build a record-breaking career.'));
    else for(const r of hall)content.append(element('p','history-year',r.name+' · '+getTeam(r.team).name+' · Class of '+r.year+' · '+(legacy.awards[r.id]??0)+' awards'));
    content.append(element('h3','','All-time player records'));
    const records=element('div','legacy-grid');for(const record of legacy.records){const card=element('div','legacy-card');card.append(element('small','',record.title),element('b','',record.value+' · '+record.name),element('small','',getTeam(record.team).name+' · '+record.year));records.append(card);}
    if(!records.children.length)records.append(element('p','section-note','Play games to establish league records.'));content.append(records,element('h3','','Franchise records'));
    const teams=element('div','legacy-grid');for(const [id,r] of Object.entries(legacy.teams).sort((a,b)=>b[1].titles-a[1].titles||b[1].wins-a[1].wins)){const card=element('div','legacy-card');card.append(element('b','',getTeam(id).name),element('small','',r.wins+'–'+r.losses+'–'+r.ties+' · '+r.titles+' titles · Best win streak '+r.bestStreak));teams.append(card);}content.append(teams);
    content.append(element('h3','','Departed players'));if(!legacy.retired.length)content.append(element('p','section-note','No retired or released players yet.'));else for(const r of legacy.retired.slice(-40).reverse())content.append(element('p','section-note',r.name+' · '+getTeam(r.team).abbr+' · Age '+r.age+' · '+r.reason+' ('+r.year+')'));

    const weeks=completedWeeks(s),latest=weeks.at(-1)??0,archive=select('news-week'),old=Number(archive.value);
    archive.replaceChildren(...weeks.map(w=>new Option('Week '+w,String(w))));
    archive.value=String(latest!==this.latestNewsWeek||!weeks.includes(old)?latest:old);
    this.latestNewsWeek=latest;this.renderNews();
    const awardArchive=select('award-week'),previous=Number(awardArchive.value);
    awardArchive.replaceChildren(...weeks.map(w=>new Option('Week '+w,String(w))));
    awardArchive.value=String(latest!==this.latestAwardWeek||!weeks.includes(previous)?latest:previous);this.latestAwardWeek=latest;
    byId('award-section').hidden=!latest;if(latest)this.renderAwards();
    const canDraft=s.finished||(s.week===1&&!s.round&&!s.fixtures.some(f=>f.score)&&s.draftedYear!==s.year);
    btn('draft-start').hidden=!canDraft||!!s.draft;
    label('draft-start',s.finished?'Enter '+((s.year??2027)+1)+' offseason draft':'Optional preseason draft');
    label('draft-note',s.draft?'Draft in progress · Your roster changes are saved.':canDraft?'Five rounds · '+(s.finished?24:leagueSize(s))+' teams · '+(s.finished?24:leagueSize(s))*5+' total picks':'Offseason draft opens after the championship.');
    this.renderDraft();
    const history=byId('history-years');history.replaceChildren();byId('franchise-history').hidden=!(s.history?.length);
    for(const y of [...(s.history??[])].reverse()){const entry=element('div','history-year');entry.append(element('h4','',y.year+' · '+getTeam(y.champion).name+' champions'),element('p','','Your record: '+y.record));for(const a of y.awards)entry.append(element('p','',a.title+': '+a.name+' ('+getTeam(a.team).abbr+')'));history.append(entry);}

    label('season-title',team.name+' season');label('season-subtitle',(s.year??2027)+' · '+difficultyFor(s.difficulty).label+' · '+your.wins+'–'+your.losses+(your.ties?'–'+your.ties:'')+' · Seed '+your.seed);
    const next=currentFixture(s),stage=s.round??'Week '+s.week+' / 10';
    label('season-stage',s.finished?'SEASON COMPLETE':stage.toUpperCase());
    btn('season-advance').hidden=s.finished||!!s.draft;
    if(s.finished){const champion=getTeam(s.champion!);label('season-matchup',s.champion===s.team?'You are the Retro Flag champion!':champion.name+' win the championship');label('season-next-detail','Final regular-season record: '+your.wins+' wins, '+your.losses+' losses, '+your.ties+' ties.');}
    else if(next){
      const opp=getTeam(nextOpponent(s)!);
      label('season-matchup',(next.round?'#'+playoffSeed(s,s.team)+' ':'')+team.name+' vs. '+(next.round?'#'+playoffSeed(s,opp.id)+' ':'')+opp.name);
      label('season-next-detail',(next.round?playoffGameName(next)+' · ':isRivalry(next.home,next.away)?'Rivalry game · ':'')+formatGameDate(leagueDate(next.week,s.year))+' · '+stadiumFor(next.home).name+' · '+WEATHER[fixtureWeather(next.id,next.week,s.year)].label+' · '+opp.style+' · Five drives each · Overtime if tied');
      label('season-advance','Play next game');
    }else{
      const bye=playerAlive(s)&&s.round==='Wild Card'&&playoffSeed(s,s.team)<=byeCount(s);
      label('season-matchup',bye?'First-round bye secured!':s.seeds.includes(s.team)?'Eliminated from the playoffs':'Missed the playoffs');
      label('season-next-detail',bye?'Seeds 1–'+byeCount(s)+' advance to the '+(leagueSize(s)===24?'Round of 16':'quarterfinal')+'. Simulate the Wild Card games.':'Simulate the remaining playoff rounds to see who wins.');
      label('season-advance','Simulate '+s.round);
    }
    const stats=byId('season-stats');stats.replaceChildren();
    for(const [name,value] of [['Games played',s.stats.games],['Touchdowns',s.stats.touchdowns],['Passing',s.stats.completions+' / '+s.stats.attempts],['Rush yards',s.stats.rushingYards],['Flags',s.stats.flags],['Interceptions',s.stats.interceptions],['Conversions',s.stats.conversions]]){
      const cell=element('div','season-stat');cell.append(element('span','',String(name)),element('b','',String(value)));stats.append(cell);
    }
    const body=byId('standings-body');body.replaceChildren();
    for(const r of rows){
      const tr=element('tr',r.team===s.team?'is-user':'');if(r.seed===byeCount(s)||r.seed===playoffCount(s))tr.classList.add('seed-cut');
      const cell=element('td','',String(r.seed));tr.append(cell);const t=element('td','team-cell');t.append(badge(getTeam(r.team)),element('span','full-team-name',getTeam(r.team).name));tr.append(t);
      const diff=r.pf-r.pa;for(const val of [r.wins,r.losses,r.ties,r.pf,r.pa,diff>0?'+'+diff:diff])tr.append(element('td','',String(val)));
      body.append(tr);
    }
    const schedule=byId('season-schedule');schedule.replaceChildren();
    const rival=getTeam(rivalId(s.team)!);
    const rivalGames=rosterSchedule(s).filter(f=>isRivalry(f.home,f.away));
    let rivalWins=0,rivalLosses=0,rivalTies=0;
    for(const f of rivalGames)if(f.score){
      const mine=f.home===s.team?f.score.home:f.score.away,theirs=f.home===s.team?f.score.away:f.score.home;
      if(mine>theirs)rivalWins++;else if(mine<theirs)rivalLosses++;else rivalTies++;
    }
    label('rivalry-summary','Rival: '+rival.name+' · '+rivalGames.length+' scheduled · '+rivalWins+'–'+rivalLosses+(rivalTies?'–'+rivalTies:''));
    label('rivalry-legacy',rivalGames.length===2?'':'This saved season retains its original schedule. Start a new season for two rivalry games.');
    byId('rivalry-legacy').hidden=rivalGames.length===2;
    for(const f of rosterSchedule(s)){
      const opponent=other(f,s.team),rivalry=isRivalry(f.home,f.away),row=element('div','schedule-row'+(next?.id===f.id?' current':'')+(rivalry?' rivalry-game':''));
      const name=element('span','schedule-team',opponent.name);name.append(element('small','schedule-date',formatGameDate(leagueDate(f.week,s.year))));
      if(rivalry)name.append(element('small','rival-tag','RIVALRY'));
      row.append(element('span','week-label','W'+f.week),badge(opponent),name);
      const result=element('strong','schedule-score','—');
      if(f.score){const mine=f.home===s.team?f.score.home:f.score.away,theirs=f.home===s.team?f.score.away:f.score.home;result.textContent=(mine>theirs?'W ':mine<theirs?'L ':'T ')+fmt(mine)+'–'+fmt(theirs);result.classList.add(mine>theirs?'win':mine<theirs?'loss':'tie');}
      else if(next?.id===f.id){result.textContent='NEXT';result.classList.add('next');}
      row.append(result);schedule.append(row);
    }
    const recentWeek=Math.max(0,...s.fixtures.filter(f=>f.score).map(f=>f.week));
    byId('league-scoreboard').hidden=recentWeek===0;
    label('league-results-title','Week '+recentWeek+' results');
    const results=byId('league-results');results.replaceChildren();
    for(const f of s.fixtures.filter(f=>f.week===recentWeek&&f.score)){
      const row=element('div','league-result'+(isUser(f,s)?' is-user':''));
      row.append(badge(getTeam(f.home)),element('b','',fmt(f.score!.home)+'–'+fmt(f.score!.away)),badge(getTeam(f.away)));
      row.title=getTeam(f.home).name+' vs '+getTeam(f.away).name;
      results.append(row);
    }
    byId('playoff-section').hidden=!s.round;
    const bracket=byId('playoff-bracket');bracket.replaceChildren();
    if(s.round){
      for(const round of roundsFor(s)){
        const panel=element('div','bracket-round');panel.append(element('h4','',round));
        if(round==='Wild Card')panel.append(element('div','bye-note','Byes: '+s.seeds.slice(0,byeCount(s)).map(t=>'#'+playoffSeed(s,t)+' '+getTeam(t).abbr).join(' · ')));
        const matches=s.playoffs.filter(f=>f.round===round);
        if(!matches.length)for(const name of bowlsFor(s,round)){
          const pending=element('div','bracket-game pending');
          pending.append(element('div','bowl-title',name),element('div','bowl-pending','Matchup TBD'));
          panel.append(pending);
        }
        for(const f of matches){
          const game=element('div','bracket-game'+(isUser(f,s)?' user-match':''));
          game.append(element('div','bowl-title',playoffGameName(f)??round));
          for(const id of [f.home,f.away]){
            const row=element('div','bracket-team');const val=f.score?(id===f.home?f.score.home:f.score.away):null,otherScore=f.score?(id===f.home?f.score.away:f.score.home):null;
            if(val!==null&&otherScore!==null&&val>otherScore)row.classList.add('winner');
            row.append(element('span','bracket-seed',String(playoffSeed(s,id))),badge(getTeam(id)),element('span','bracket-name',getTeam(id).name),element('b','',val===null?'–':String(val)));game.append(row);
          }
          panel.append(game);
        }
        bracket.append(panel);
      }
    }
    label('save-status',this.saveMessage);
  }
}
