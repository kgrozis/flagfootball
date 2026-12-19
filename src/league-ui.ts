import { WEATHER, fixtureWeather, leagueDate, formatGameDate } from './match-day';
import { completedWeeks, weeklyIssue } from './news';
import { renderRoster } from './roster-ui';
import { TEAMS, DIFFICULTIES, getTeam, difficultyFor, rivalId, isRivalry, type DifficultyId, type Team } from './teams';
import { createSeason, currentFixture, nextOpponent, standings, recordGame, simulateRound, rosterSchedule, playoffSeed, playerAlive, readSeason, SEASON_KEY, ROUND_NAMES, PLAYOFF_GAME_NAMES, playoffGameName, type Season, type Fixture } from './season';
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
  const head=element('div','team-preview-head');const desc=element('div');desc.append(element('b','',t.name),element('small','',t.style),element('small','rival-team-label','Rival: '+getTeam(rivalId(t.id)!).name));head.append(badge(t),desc);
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
    this.updateNav();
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
    if(!this.season||this.season.finished)return;
    const match=currentFixture(this.season);
    if(!match){this.season=simulateRound(this.season);this.save();this.renderSeason();return;}
    this.activeFixtureId=match.id;this.activeRound=match.round?(match.round==='Championship'?playoffGameName(match):match.round+' · '+playoffGameName(match)):'WEEK '+match.week+(isRivalry(match.home,match.away)?' · RIVALRY':'');this.recorded=false;
    const settings:MatchSettings={home:this.season.team,away:other(match,this.season.team).id,difficulty:this.season.difficulty,playoff:!!match.round,date:leagueDate(match.week),weather:fixtureWeather(match.id,match.week)};
    this.startMatch(settings);this.show('game');
  }
  /** Called once when the live game reaches its final score, before the player can leave. */
  recordIfFinished(sim:Simulation){
    if(!this.season||!this.activeFixtureId||this.recorded||sim.phase!=='finished')return;
    const updated=recordGame(this.season,this.activeFixtureId,sim.score,sim.opponentScore,{
      touchdowns:sim.touchdowns,completions:sim.completions,attempts:sim.attempts,rushingYards:sim.rushingYards,
      flags:sim.defensiveFlags,interceptions:sim.defensivePicks,conversions:sim.conversionsMade
    });
    if(updated===this.season)return;
    this.season=updated;this.recorded=true;this.save();
  }
  returnToSeason(){this.show('season');}
  private renderNews(){
    if(!this.season)return;
    const issue=weeklyIssue(this.season,Number(select('news-week').value));
    byId('weekly-news').hidden=!issue;if(!issue)return;
    label('news-date',formatGameDate(leagueDate(issue.week)));label('news-headline',issue.headline);label('news-lead',issue.lead);label('news-local',issue.local);label('news-league',issue.league);
    const scores=byId('news-scores');scores.replaceChildren();
    for(const f of issue.games){scores.append(element('div','news-score',getTeam(f.home).abbr+' '+f.score!.home+' – '+f.score!.away+' '+getTeam(f.away).abbr));}
  }
  private renderSeason(){
    if(!this.season){this.openSetup('season',true);return;}
    const s=this.season,team=getTeam(s.team),rows=standings(s),your=rows.find(r=>r.team===s.team)!;
    renderRoster(byId('season-roster'),team.id);
    const weeks=completedWeeks(s),latest=weeks.at(-1)??0,archive=select('news-week'),old=Number(archive.value);
    archive.replaceChildren(...weeks.map(w=>new Option('Week '+w,String(w))));
    archive.value=String(latest!==this.latestNewsWeek||!weeks.includes(old)?latest:old);
    this.latestNewsWeek=latest;this.renderNews();
    label('season-title',team.name+' season');label('season-subtitle',difficultyFor(s.difficulty).label+' · '+your.wins+'–'+your.losses+(your.ties?'–'+your.ties:'')+' · Seed '+your.seed);
    const next=currentFixture(s),stage=s.round??'Week '+s.week+' / 10';
    label('season-stage',s.finished?'SEASON COMPLETE':stage.toUpperCase());
    btn('season-advance').hidden=s.finished;
    if(s.finished){const champion=getTeam(s.champion!);label('season-matchup',s.champion===s.team?'You are the Retro Flag champion!':champion.name+' win the championship');label('season-next-detail','Final regular-season record: '+your.wins+' wins, '+your.losses+' losses, '+your.ties+' ties.');}
    else if(next){
      const opp=getTeam(nextOpponent(s)!);
      label('season-matchup',(next.round?'#'+playoffSeed(s,s.team)+' ':'')+team.name+' vs. '+(next.round?'#'+playoffSeed(s,opp.id)+' ':'')+opp.name);
      label('season-next-detail',(next.round?playoffGameName(next)+' · ':isRivalry(next.home,next.away)?'Rivalry game · ':'')+formatGameDate(leagueDate(next.week))+' · '+WEATHER[fixtureWeather(next.id,next.week)].label+' · '+opp.style+' · Five drives each'+(next.round?' · Overtime if tied':''));
      label('season-advance','Play next game');
    }else{
      const bye=playerAlive(s)&&s.round==='Wild Card'&&playoffSeed(s,s.team)<=4;
      label('season-matchup',bye?'First-round bye secured!':s.seeds.includes(s.team)?'Eliminated from the playoffs':'Missed the playoffs');
      label('season-next-detail',bye?'Seeds 1–4 advance to the quarterfinal. Simulate the Wild Card games.':'Simulate the remaining playoff rounds to see who wins.');
      label('season-advance','Simulate '+s.round);
    }
    const stats=byId('season-stats');stats.replaceChildren();
    for(const [name,value] of [['Games played',s.stats.games],['Touchdowns',s.stats.touchdowns],['Passing',s.stats.completions+' / '+s.stats.attempts],['Rush yards',s.stats.rushingYards],['Flags',s.stats.flags],['Interceptions',s.stats.interceptions],['Conversions',s.stats.conversions]]){
      const cell=element('div','season-stat');cell.append(element('span','',String(name)),element('b','',String(value)));stats.append(cell);
    }
    const body=byId('standings-body');body.replaceChildren();
    for(const r of rows){
      const tr=element('tr',r.team===s.team?'is-user':'');if(r.seed===4||r.seed===12)tr.classList.add('seed-cut');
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
      const name=element('span','schedule-team',opponent.name);name.append(element('small','schedule-date',formatGameDate(leagueDate(f.week))));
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
      for(const round of ROUND_NAMES){
        const panel=element('div','bracket-round');panel.append(element('h4','',round));
        if(round==='Wild Card')panel.append(element('div','bye-note','Byes: '+s.seeds.slice(0,4).map(t=>'#'+playoffSeed(s,t)+' '+getTeam(t).abbr).join(' · ')));
        const matches=s.playoffs.filter(f=>f.round===round);
        if(!matches.length)for(const name of PLAYOFF_GAME_NAMES[round]){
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
