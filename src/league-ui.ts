import { archetypeFor } from './archetypes';
import './v13-dynasty.css';
import { TRAINING_FOCUS, canTrain, trainWeek, trainingKey, cultureOf, condition, matchCondition, personality, type TrainingFocus } from './development';
import './v12-dynasty.css';
import { COACH_SKILLS, normalizeTraining, unlockCoachSkill, skillBonuses } from './coach-skills';
import { combineReport, normalizedScouting, scoutingBudget } from './draft-combine';
import { scoutingReport, type ScoutingReport } from './scouting';
import { DEFAULT_RULES,parseRules,type LeagueRules,clubDesign,currentDesigns,validateDesigns,parseDesign,saveDesigns,STYLES,FAN_TYPES } from './customization';
import { CONFERENCES, conferencesFor, divisionOf, divisionRivals, rivalryName, powerRankings } from './conferences';
import { SALARY_CAP, capFor, annualSalary, payroll, rosterPlayers, tradePlayer, signFreeAgent, releasePlayer, initialDynasty, contractYears, askingSalary, negotiateContract } from './dynasty';
import { allStarEligible, showcase, simulateAllStar } from './allstar';
import { leagueLegacy } from './legacy';
import { acceptJob,hireCoordinator,coachFor,staffRatings,coachingMarket,recruitCoordinator,opponentStaff } from './career';
import { awardRaces, statLeaders, championshipMVP, teamAwards, weeklyPlayers, seasonBox } from './awards';
import { beginDraft, selectProspect, finishDraft, draftChoices, draftComplete, replacement, draftRounds, scoutProspect } from './draft';
import { overall, athleteRatings, rosterFor } from './rosters';
import { stadiumFor } from './stadiums';
import { WEATHER, fixtureWeather, fixtureNight, leagueDate, formatGameDate } from './match-day';
import { completedWeeks, weeklyIssue } from './news';
import { renderRoster } from './roster-ui';
import { TEAMS, DIFFICULTIES, getTeam, difficultyFor, rivalId, isRivalry, type DifficultyId, type Team } from './teams';
import { seasonWeeks, createSeason, currentFixture, nextOpponent, standings, recordGame, simulateRound, simulateWeek, rosterSchedule, playoffSeed, playerAlive, readSeason, SEASON_KEY, roundsFor, bowlsFor, leagueSize, byeCount, playoffCount, playoffGameName, type Season, type Fixture } from './season';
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
  const head=element('div','team-preview-head');const desc=element('div');desc.append(element('b','',t.name),element('small','',stadiumFor(t.id).name),element('small','',t.style),element('small','rival-team-label','Rivals: '+divisionRivals(t.id).map(id=>getTeam(id).name).join(' / ')));head.append(badge(t),desc);
  const list=element('div','rating-list');
  for(const [k,caption] of [['passing','Passing'],['rushing','Rushing'],['speed','Speed'],['coverage','Coverage'],['flags','Flag pulls']] as const){
    const bar=element('span','rating-track');const fill=element('i');fill.style.width=t.ratings[k]+'%';bar.append(fill);
    const row=element('div','rating-row');row.append(element('span','',caption),bar,element('b','',String(t.ratings[k])));list.append(row);
  }
  const details=element('details','roster-details');details.append(element('summary','','View player roster'));const roster=element('div','roster-grid');renderRoster(roster,t.id);details.append(roster);
  el.replaceChildren(head,list,details);el.style.setProperty('--team',t.color);
}
function makeScoutPanel(id:string){
  const panel=element('details','league-section scout-panel');panel.id=id;
  const summary=element('summary','','Pregame scouting report'),content=element('div','scout-content');panel.append(summary,content);
  return panel;
}
function renderScoutingPanel(id:string,report?:ScoutingReport){
  const panel=byId<HTMLDetailsElement>(id);
  panel.hidden=!report;
  if(!report)return;
  const content=panel.querySelector('.scout-content')!;
  const top=element('div','scout-heading');top.append(element('h3','',report.name),element('p','section-note',report.offenseTendency+' · Recent: '+report.form));
  const threats=element('div','scout-threats');
  for(const p of report.threats){
    const c=element('div','conference-card');c.append(element('h4','',p.unit==='offense'?'Offensive threat':'Defensive threat'),element('b','',p.name),element('p','section-note',p.position+' · '+p.rating+' OVR'));threats.append(c);
  }
  const advice=element('div','scout-advice');
  advice.append(element('p','','In the film room: '+report.defenseWeakness),element('p','','Offense: '+report.offenseAdvice),element('p','','Defense: '+report.defenseAdvice),element('p','section-note',report.weatherNote),element('p','section-note',report.injuryNote));
  content.replaceChildren(top,threats,advice);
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
    for(const t of (new URLSearchParams(location.search).get('classic')==='1'?TEAMS.slice(0,24):TEAMS)){select('team-select').append(new Option(t.name,t.id));select('away-select').append(new Option(t.name,t.id));}
    for(const d of DIFFICULTIES)select('difficulty-select').append(new Option(d.label,d.id));
    byId('exhibition-nav').addEventListener('click',()=>this.openExhibition());
    byId('season-nav').addEventListener('click',()=>this.openSeason());
    byId('setup-cancel').addEventListener('click',()=>this.show(this.previousScreen));
    byId('new-season').addEventListener('click',()=>{if(!this.season||window.confirm('Start over? Your saved season will be replaced when you start the new one.'))this.openSetup('season');});
    byId('setup-start').addEventListener('click',()=>this.startFromSetup());
    byId('simulate-week').addEventListener('click',()=>{if(!this.season)return;this.season=simulateWeek(this.season);this.save();this.renderSeason();});
    for(const t of TEAMS)select('trade-partner').append(new Option(t.name,t.id));
    for(const id of ['trade-own','trade-partner','transaction-type'])select(id).addEventListener('change',()=>this.renderTransactionChoices());
    btn('transaction-submit').addEventListener('click',()=>this.transact());
    select('power-week').addEventListener('change',()=>this.renderPower());
    btn('all-star-sim').addEventListener('click',()=>{if(!this.season)return;this.season=simulateAllStar(this.season);this.save();this.renderSeason();});
    btn('all-star-play').addEventListener('click',()=>this.startAllStar());
    byId('season-advance').addEventListener('click',()=>this.advance());
    select('season-format').addEventListener('change',()=>{this.filterSetupTeams();this.refreshSetup();});
    select('team-select').addEventListener('change',()=>{this.refreshSetup(true);});
    select('away-select').addEventListener('change',()=>this.refreshSetup());
    select('difficulty-select').addEventListener('change',()=>this.refreshSetup());
    select('news-week').addEventListener('change',()=>this.renderNews());
    select('award-week').addEventListener('change',()=>this.renderAwards());
    select('draft-position').addEventListener('change',()=>this.renderDraft());
    byId('draft-start').addEventListener('click',()=>{if(!this.season)return;this.season=beginDraft(this.season);this.save();this.renderSeason();byId('draft-section').scrollIntoView({block:'start'});});
    byId('draft-finish').addEventListener('click',()=>{if(!this.season)return;this.season=finishDraft(this.season);this.activeFixtureId=null;this.activeRound=null;this.recorded=false;this.latestNewsWeek=0;this.latestAwardWeek=0;this.save();this.renderSeason();byId('season-hero').scrollIntoView({block:'start'});});
    byId('custom-rules').before(makeScoutPanel('setup-scouting'));
    byId('season-hero').after(makeScoutPanel('season-scouting'));
    const tree=element('section','coach-tree');tree.id='coach-skill-tree';byId('coach-staff').after(tree);
    const combine=element('div','combine-status');combine.id='combine-status';byId('draft-progress').after(combine);
    const development=element('details','league-section legend-panel');development.id='development-panel';development.append(element('summary','','Player development · chemistry, morale and weekly training'),element('div','legend-content'));byId('season-stats').after(development);
    const contract=element('details','league-section legend-panel');contract.id='contract-panel';contract.append(element('summary','','Contract negotiations'),element('div','legend-content'));byId('front-office').after(contract);
    const rivalry=element('details','league-section legend-panel');rivalry.id='rivalry-trophies';rivalry.append(element('summary','','Rivalry trophies & history'),element('div','legend-content'));byId('season-hero').after(rivalry);
    const carousel=element('section','coach-tree');carousel.id='carousel-panel';byId('coach-staff').after(carousel);
    const agentOffer=element('div','agent-offer');agentOffer.id='free-agent-offer';agentOffer.hidden=true;
    const years=element('select');years.id='fa-years';years.append(...[1,2,3,4].map(y=>new Option(y+' yr',String(y))));years.value='2';
    const annual=element('input');annual.id='fa-salary';annual.type='number';annual.min='1';annual.max='30';annual.step='1';
    const yearLabel=element('label','','Contract term');yearLabel.append(years);const salaryLabel=element('label','','Offer ($M/year)');salaryLabel.append(annual);
    agentOffer.append(yearLabel,salaryLabel,element('small','section-note'));byId('transaction-submit').before(agentOffer);
    for(const id of ['trade-target','fa-years'])byId(id).addEventListener('change',()=>this.refreshFreeAgentOffer());
    this.updateNav();this.setupCreator();
    for(const id of ['playoff-teams','consolation-option','exhibition-format'])select(id).addEventListener('change',()=>this.filterSetupTeams());
  }
  private get rules():LeagueRules{
    return {quarterMinutes:Number(select('quarter-minutes').value) as LeagueRules['quarterMinutes'],playoffTeams:Number(select('playoff-teams').value) as LeagueRules['playoffTeams'],consolation:select('consolation-option').value==='yes',penalties:select('penalty-option').value==='yes',injuries:select('injury-option').value==='yes'};
  }
  private refreshClubOptions(){
    for(const id of ['team-select','away-select','trade-partner','custom-team'])for(const o of Array.from(select(id).options))if(TEAMS.some(t=>t.id===o.value))o.textContent=getTeam(o.value).name;
    if(this.screen==='setup')this.refreshSetup();if(this.screen==='season')this.renderSeason();
  }
  private setupCreator(){
    const dialog=byId<HTMLDialogElement>('customize-dialog'),team=select('custom-team'),input=(id:string)=>byId<HTMLInputElement>(id);
    for(const t of TEAMS)team.append(new Option(t.name,t.id));
    for(const style of STYLES)select('custom-style').append(new Option(style,style));
    for(const fan of FAN_TYPES)select('custom-fans').append(new Option(fan,fan));
    const preview=()=>{byId('custom-preview').style.setProperty('--custom-primary',input('custom-primary').value);byId('custom-preview').style.setProperty('--custom-trim',input('custom-trim').value);label('custom-preview-name',input('custom-name').value);};
    const fill=()=>{const d=clubDesign(team.value);for(const [key,value] of Object.entries({'custom-name':d.name,'custom-abbr':d.abbr,'custom-primary':d.color,'custom-trim':d.trim,'custom-stadium':d.stadium,'custom-style':d.style,'custom-turf':d.turf,'custom-tiers':String(d.tiers),'custom-fans':d.fans,'custom-fan-name':d.fanName}))byId<HTMLInputElement|HTMLSelectElement>(key).value=value;preview();};
    btn('customize-nav').addEventListener('click',()=>{if(this.screen==='game'&&!this.canLeave())return;team.value=this.season?.team??this.exhibition.home;fill();label('custom-status','');dialog.showModal();});
    btn('customize-close').addEventListener('click',()=>dialog.close());team.addEventListener('change',fill);
    for(const id of ['custom-name','custom-primary','custom-trim'])input(id).addEventListener('input',preview);
    btn('custom-save').addEventListener('click',()=>{
      const design=parseDesign({name:input('custom-name').value,abbr:input('custom-abbr').value.toUpperCase(),color:input('custom-primary').value,trim:input('custom-trim').value,stadium:input('custom-stadium').value,style:select('custom-style').value,turf:input('custom-turf').value,tiers:Number(select('custom-tiers').value),fans:select('custom-fans').value,fanName:input('custom-fan-name').value});
      if(!design||!saveDesigns({...currentDesigns(),[team.value]:design})){label('custom-status','Use a unique team name and a unique 2–4 letter/number abbreviation. Check all fields.');return;}
      this.refreshClubOptions();fill();label('custom-status','Club design saved. Play a new match to see your custom uniforms and stadium.');
    });
    btn('custom-reset').addEventListener('click',()=>{const all=currentDesigns();delete all[team.value];if(!saveDesigns(all)){label('custom-status','Reset would conflict with another renamed club. Change that club first.');return;}this.refreshClubOptions();fill();label('custom-status','Original design restored.');});
    btn('save-export').addEventListener('click',()=>{
      const data=JSON.stringify({format:'retro-flag-backup-v1',season:this.season,designs:currentDesigns()},null,2);
      const url=URL.createObjectURL(new Blob([data],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='retro-flag-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);label('custom-status','Backup exported.');
    });
    input('save-import').addEventListener('change',async()=>{
      const file=input('save-import').files?.[0];if(!file)return;
      try{
        if(file.size>15_000_000)throw Error('Backup exceeds 15 MB.');
        const raw=JSON.parse(await file.text()),wrapped=raw?.format==='retro-flag-backup-v1',season=wrapped?raw.season:raw;
        const next=season===null&&wrapped?null:readSeason(JSON.stringify(season)),d=wrapped?validateDesigns(raw.designs):currentDesigns();
        if((season!==null&&!next)||!d||(!wrapped&&!next))throw Error('Invalid or incompatible save.');
        if(!window.confirm('Replace the saved dynasty and club designs with this backup? Export your existing save first if needed.'))return;
        if(!saveDesigns(d))throw Error('Invalid custom designs.');
        this.season=next;this.activeFixtureId=null;this.activeRound=null;this.recorded=false;this.latestNewsWeek=0;this.latestAwardWeek=0;
        if(next)this.save();else localStorage.removeItem(SEASON_KEY);
        this.refreshClubOptions();dialog.close();if(next)this.show('season');else this.openSetup('season',true);
      }catch(e){label('custom-status',e instanceof Error?e.message:'Unable to import backup.');}
      finally{input('save-import').value='';}
    });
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
  openOnlineMatch(settings:MatchSettings){this.activeFixtureId=null;this.activeRound=null;this.recorded=false;this.startMatch(settings);this.show('game');}
  openTraining(settings:MatchSettings):boolean{
    if(this.screen==='game'&&!this.canLeave())return false;
    this.activeFixtureId=null;this.activeRound=null;this.recorded=false;
    this.startMatch(settings);this.show('game');return true;
  }
  openExhibition(){this.openSetup('exhibition');}
  openSeason(){
    if(this.screen==='game'&&!this.canLeave())return;
    if(this.season)this.show('season');else this.openSetup('season',true);
  }
  private filterSetupTeams(){
    const classic=this.setupMode==='season'&&select('season-format').value==='classic';
    for(const o of Array.from(select('team-select').options)){o.disabled=classic&&!TEAMS.slice(0,24).some(t=>t.id===o.value);o.hidden=o.disabled;}
    if(select('team-select').selectedOptions[0]?.disabled)select('team-select').value='lake';
    const isSeason=this.setupMode==='season',playoffs=this.rules.playoffTeams;byId('playoffs-rule').hidden=!isSeason||classic;byId('consolation-rule').hidden=!isSeason||classic;select('quarter-minutes').disabled=classic||(!isSeason&&select('exhibition-format').value==='classic');
    label('format-games',classic?'15':'20');label('format-games-label',classic?'Games':'Games + 1 bye');label('format-playoffs',classic?'24':String(playoffs));label('format-consolation',classic||!this.rules.consolation?'0':'8');label('setup-season-rules',classic?'24 teams · 15 games · all-team playoffs':'40 teams · 20 games · '+playoffs+' championship playoff teams');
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
    byId('exhibition-options').hidden=season;byId('setup-screen').dataset.mode=mode;byId('away-selection').hidden=season;byId('setup-season-rules').hidden=!season;byId('season-format-info').hidden=!season;
    label('setup-start',season?'Start season':'Start exhibition');
    if(new URLSearchParams(location.search).get('classic')==='1'){select('exhibition-format').value='classic';select('season-format').value='classic';}this.filterSetupTeams();
    this.show('setup');this.refreshSetup(true);
  }
  private refreshSetup(updateAway=false){
    const home=select('team-select').value;
    for(const opt of Array.from(select('away-select').options))opt.disabled=opt.value===home;
    if(updateAway&&select('away-select').value===home)select('away-select').value=TEAMS.find(t=>t.id!==home)!.id;
    ratingsCard(getTeam(home),byId('team-preview'));ratingsCard(getTeam(select('away-select').value),byId('away-preview'));
    label('difficulty-description',difficultyFor(select('difficulty-select').value as DifficultyId).description);
    renderScoutingPanel('setup-scouting',this.setupMode==='exhibition'?scoutingReport(home,select('away-select').value):undefined);
  }
  private startFromSetup(){
    const team=select('team-select').value,difficulty=select('difficulty-select').value as DifficultyId;
    if(this.setupMode==='season'){
      this.season=createSeason(team,difficulty,Math.random,select('season-format').value==='classic'?24:40,this.rules);this.latestNewsWeek=0;this.activeFixtureId=null;this.activeRound=null;this.recorded=false;this.save();this.show('season');
    }else{
      this.exhibition={home:team,away:select('away-select').value,difficulty,playoff:false,venue:select('exhibition-location').value==='neutral'?'neutral':select('exhibition-location').value==='away'?select('away-select').value:team,timed:select('exhibition-format').value!=='classic',quarterSeconds:this.rules.quarterMinutes*60,penalties:this.rules.penalties,injuries:this.rules.injuries,night:select('exhibition-time').value==='night'};this.activeFixtureId=null;this.activeRound=null;this.recorded=false;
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
    this.activeFixtureId=match.id;this.activeRound=match.round?(match.round==='Championship'?playoffGameName(match):match.round+' · '+playoffGameName(match)):'WEEK '+match.week+(leagueSize(this.season)===40?rivalryName(match.home,match.away)?' · '+rivalryName(match.home,match.away):'':isRivalry(match.home,match.away)?' · RIVALRY':'');this.recorded=false;
    const settings:MatchSettings={home:this.season.team,away:other(match,this.season.team).id,difficulty:this.season.difficulty,playoff:!!match.round,date:leagueDate(match.week,this.season.year),weather:fixtureWeather(match.id,match.week,this.season.year),venue:leagueSize(this.season)===40&&!!match.round&&match.round!==roundsFor(this.season)[0]?(match.consolation?'consolation':'neutral'):match.home,timed:leagueSize(this.season)===40,quarterSeconds:(this.season.rules?.quarterMinutes??3)*60,penalties:this.season.rules?.penalties??true,crowdSupport:(()=>{const row=standings(this.season!).find(r=>r.team===match.home)!;const n=row.wins+row.losses+row.ties;return n?(row.wins+row.ties*.5)/n:.5;})(),staff:leagueSize(this.season)===40?staffRatings(this.season.career,this.season.team,this.season.year??2027):undefined,cpuStaff:leagueSize(this.season)===40?opponentStaff(this.season,other(match,this.season.team).id):undefined,playerCondition:matchCondition(this.season,[this.season.team,other(match,this.season.team).id]),night:fixtureNight(match.id,match.week,this.season.year),rosters:this.season.rosters,injuries:this.season.rules?.injuries??true,injuryBook:this.season.injuries};
    this.startMatch(settings);this.show('game');
  }
  /** Called once when the live game reaches its final score, before the player can leave. */
  recordIfFinished(sim:Simulation){
    if(!this.season||!this.activeFixtureId||this.recorded||sim.phase!=='finished')return;
    if(this.activeFixtureId==='all-star'){
      const m=showcase(this.season);
      this.season={...this.season,allStar:{atlantic:m.isAtlantic?sim.score:sim.opponentScore,continental:m.isAtlantic?sim.opponentScore:sim.score}};
      this.recorded=true;this.save();return;
    }
    const updated=recordGame(this.season,this.activeFixtureId,sim.score,sim.opponentScore,{
      touchdowns:sim.touchdowns,completions:sim.completions,attempts:sim.attempts,rushingYards:sim.rushingYards,
      flags:sim.defensiveFlags,interceptions:sim.defensivePicks,conversions:sim.conversionsMade
    },Math.random,sim.box,sim.injuryEvents);
    if(updated===this.season)return;
    this.season=updated;this.recorded=true;this.save();
  }
  returnToSeason(){this.show('season');}
  private startAllStar(){
    const s=this.season;if(!s||s.allStar||!allStarEligible(s))return;
    const m=showcase(s);this.activeFixtureId='all-star';this.activeRound='ALL-STAR GAME';this.recorded=false;
    this.startMatch({home:m.isAtlantic?m.home:m.away,away:m.isAtlantic?m.away:m.home,homeLabel:m.labels[m.isAtlantic?0:1],awayLabel:m.labels[m.isAtlantic?1:0],rosters:m.book,difficulty:s.difficulty,playoff:false,venue:leagueSize(s)===40?'neutral':m.home,timed:leagueSize(s)===40,quarterSeconds:(s.rules?.quarterMinutes??3)*60,penalties:s.rules?.penalties??true,injuries:s.rules?.injuries??true,night:true,date:leagueDate(seasonWeeks(s)+1,s.year)});
    this.show('game');
  }
  private renderTransactionChoices(){
    const s=this.season;if(!s)return;
    const mode=select('transaction-type').value,own=rosterPlayers(rosterFor(s.team,s.rosters)).find(p=>p.id===select('trade-own').value);
    const partner=select('trade-partner'),old=partner.value;
    for(const o of Array.from(partner.options))o.disabled=o.value===s.team||!TEAMS.slice(0,leagueSize(s)).some(t=>t.id===o.value);
    if(!old||partner.selectedOptions[0]?.disabled)partner.value=TEAMS.slice(0,leagueSize(s)).find(t=>t.id!==s.team)!.id;
    byId('partner-label').hidden=mode!=='trade';byId('target-label').hidden=mode==='release';
    const candidates=mode==='trade'?rosterPlayers(rosterFor(partner.value,s.rosters)):(s.dynasty??initialDynasty(s.year)).freeAgents;
    const target=select('trade-target'),previous=target.value;
    target.replaceChildren(...candidates.filter(a=>a.position===own?.position).sort((a,b)=>overall(b)-overall(a)).map(a=>new Option(a.name+' · '+overall(a)+' OVR · '+archetypeFor(a).label+' · $'+annualSalary(a)+'M',a.id)));
    if(Array.from(target.options).some(o=>o.value===previous))target.value=previous;
    label('transaction-submit',mode==='trade'?'Propose trade':mode==='sign'?'Sign free agent':'Release player');
    btn('transaction-submit').disabled=!!s.draft||!!s.round&&!s.finished||!own||(mode!=='release'&&!target.value);
    this.refreshFreeAgentOffer();
  }
  private refreshFreeAgentOffer(){
    const s=this.season;if(!s)return;
    const holder=byId('free-agent-offer'),isFree=select('transaction-type').value==='sign',agent=(s.dynasty??initialDynasty(s.year)).freeAgents.find(p=>p.id===select('trade-target').value);
    holder.hidden=!isFree||!agent;if(!agent||!isFree)return;
    const wanted=askingSalary(s,agent,Number(select('fa-years').value),true);
    byId<HTMLInputElement>('fa-salary').value=String(wanted);
    holder.querySelector('small')!.textContent='Agent asks $'+wanted+'M/year for this term. Submit a counteroffer or accept.';
  }
  private transact(){
    const s=this.season;if(!s)return;const mode=select('transaction-type').value,own=select('trade-own').value,target=select('trade-target').value;
    if(mode==='release'&&!window.confirm('Release this player and sign a minimum-salary reserve?'))return;
    const result=mode==='trade'?tradePlayer(s,own,select('trade-partner').value,target):mode==='sign'?signFreeAgent(s,own,target,{years:Number(select('fa-years').value),salary:Number(byId<HTMLInputElement>('fa-salary').value)}):releasePlayer(s,own);
    this.season=result.season;if(result.ok){this.save();this.renderSeason();}label('transaction-feedback',result.message);
  }
  private renderPower(){
    if(!this.season)return;const s=this.season,week=Number(select('power-week').value),before=powerRankings(s,Math.max(0,week-1)),rows=powerRankings(s,week);
    const el=byId('power-rankings');el.replaceChildren();
    for(const r of rows){const delta=(before.find(p=>p.team===r.team)?.rank??r.rank)-r.rank;
      const row=element('div','power-row'+(s.team===r.team?' is-user':''));
      row.append(element('b','',String(r.rank)),badge(getTeam(r.team)),element('span','',getTeam(r.team).name),element('small','',delta>0?'▲ '+delta:delta<0?'▼ '+(-delta):'—'),element('strong','',String(r.rating)));el.append(row);
    }
  }
  private renderDynasty(s:Season){
    const roster=rosterFor(s.team,s.rosters),players=rosterPlayers(roster),current=payroll(roster);
    label('payroll','$'+current+'M');label('cap-space','$'+(capFor(s)-current)+'M');label('salary-cap','$'+capFor(s)+'M');
    const own=select('trade-own'),previous=own.value;
    own.replaceChildren(...players.map(a=>new Option(a.position+' · '+a.name+' · '+overall(a)+' OVR · '+archetypeFor(a).label+' · $'+annualSalary(a)+'M',a.id)));
    if(players.some(a=>a.id===previous))own.value=previous;
    const list=byId('payroll-list');list.replaceChildren(...players.map(a=>element('span','payroll-chip',a.position+' · '+a.name+' · $'+annualSalary(a)+'M · '+contractYears(a)+' yr')));
    const log=byId('transaction-log');log.replaceChildren(...(s.dynasty?.transactions??[]).slice(0,6).map(t=>element('p','section-note',t.year+' W'+t.week+' · '+t.detail)));
    this.renderTransactionChoices();
    const conf=byId('conference-standings'),rows=standings(s);conf.replaceChildren();byId('conference-section').hidden=leagueSize(s)<24;
    for(const c of conferencesFor(leagueSize(s)))for(const d of c.divisions){
      const card=element('div','conference-card');card.append(element('h4','',c.name+' '+d.name));
      for(const r of rows.filter(r=>(d.teams as readonly string[]).includes(r.team))){const line=element('div','power-row'+(r.team===s.team?' is-user':''));line.append(badge(getTeam(r.team)),element('span','',getTeam(r.team).name),element('strong','',r.wins+'–'+r.losses+(r.ties?'–'+r.ties:'')));card.append(line);}
      conf.append(card);
    }
    const weeks=completedWeeks(s);const power=select('power-week'),last=weeks.at(-1)??0,old=power.value;
    power.replaceChildren(new Option('Preseason','0'),...weeks.map(w=>new Option('Week '+w,String(w))));
    power.value=String(last);this.renderPower();
    const eligible=allStarEligible(s);byId('all-star-section').hidden=!eligible;
    if(eligible){const m=showcase(s),el=byId('all-star-rosters');el.replaceChildren();
      for(const [i,r] of [m.rosters.atlantic,m.rosters.continental].entries()){
        const card=element('div','conference-card');card.append(element('h4','',m.labels[i]!));
        for(const a of rosterPlayers(r)){const row=element('div','power-row');row.append(element('strong','',a.position),element('span','',a.name),element('b','',String(overall(a))));card.append(row);}
        el.append(card);
      }
      label('all-star-result',s.allStar?'Final · Atlantic '+s.allStar.atlantic+' – '+s.allStar.continental+' Continental':'Conference stars selected using regular-season performance. Exhibition; does not affect playoff seeding or career stats.');
      btn('all-star-play').hidden=btn('all-star-sim').hidden=!!s.allStar;
    }
  }
  private renderDevelopment(s:Season){
    const content=byId('development-panel').querySelector('.legend-content')!,players=rosterPlayers(rosterFor(s.team,s.rosters)),current=s.development?.lastTraining[s.team];
    const average=(key:'chemistry'|'morale')=>Math.round(players.reduce((sum,a)=>sum+cultureOf(s,s.team,a)[key],0)/Math.max(1,players.length));
    const head=element('div','legend-summary');head.append(element('b','legend-meter','Team chemistry '+average('chemistry')+'%'),element('b','legend-meter','Team morale '+average('morale')+'%'));
    const details=element('p','section-note','Players grow familiar with their club, respond differently to wins and losses, and carry a small rating modifier into games. Traded players must settle into a new team.');
    const focus=element('select');focus.id='training-focus';for(const [id,f] of Object.entries(TRAINING_FOCUS))focus.append(new Option(f.label,id));
    const practice=element('button','primary','Run weekly training');practice.id='training-submit';practice.type='button';practice.disabled=!canTrain(s);
    const training=element('div','legend-form');const trainingLabel=element('label','','Training focus');trainingLabel.append(focus);training.append(trainingLabel,practice);
    const feedback=element('p','section-note',current?.key===trainingKey(s)?'Completed: '+TRAINING_FOCUS[current.focus].label+(current.improved.length?' · +1 development: '+current.improved.join(', '):' · team culture session'):canTrain(s)?'One session per week (including byes), or playoff round. Healthy eligible players can improve by one point up to their potential.':'Training is unavailable during the draft or offseason.');feedback.id='training-feedback';
    practice.addEventListener('click',()=>{if(!this.season)return;this.season=trainWeek(this.season,focus.value as TrainingFocus);this.save();this.renderSeason();});
    const table=element('div','legend-player-table');table.setAttribute('aria-label','Player morale and chemistry');
    for(const a of players){
      const c=cultureOf(s,s.team,a),bonus=Math.round((condition(c)-1)*100),row=element('div','legend-player-row');
      row.append(element('b','',a.position+' · '+a.name),element('span','',personality(a)),element('small','','Chemistry '+c.chemistry+'% · Morale '+c.morale+'%'),element('strong',bonus>=0?'legend-positive':'legend-negative',(bonus>0?'+':'')+bonus+'%'));table.append(row);
    }
    content.replaceChildren(head,details,training,feedback,table);
  }
  private renderContracts(s:Season){
    const content=byId('contract-panel').querySelector('.legend-content')!,players=rosterPlayers(rosterFor(s.team,s.rosters)).sort((a,b)=>contractYears(a)-contractYears(b)||a.name.localeCompare(b.name));
    const own=element('select');own.id='contract-player';own.append(...players.map(a=>new Option(a.name+' · '+a.position+' · '+contractYears(a)+' yr left · $'+annualSalary(a)+'M',a.id)));
    const years=element('select');years.id='contract-years';years.append(...[1,2,3,4].map(n=>new Option(n+' year(s)',String(n))));years.value='4';
    const salary=element('input');salary.id='contract-salary';salary.type='number';salary.min='1';salary.max='30';salary.step='1';
    const msg=element('p','section-note');msg.id='contract-ask';
    const update=()=>{const a=players.find(p=>p.id===own.value)!;if(!a)return;const wanted=askingSalary(s,a,Number(years.value));salary.value=String(wanted);msg.textContent=a.name+' · '+contractYears(a)+' year(s) left · Agent asks $'+wanted+'M/year. Existing contract must improve in duration or pay.';};
    own.addEventListener('change',update);years.addEventListener('change',update);update();
    const submit=element('button','primary','Submit extension offer');submit.id='contract-submit';submit.type='button';submit.disabled=!!s.draft||!!s.round&&!s.finished;
    const labelFor=(caption:string,input:HTMLElement)=>{const c=element('label','',caption);c.append(input);return c;};
    const form=element('div','legend-form');form.append(labelFor('Player',own),labelFor('New term',years),labelFor('Annual salary ($M)',salary),submit);
    const feedback=element('p','section-note');feedback.id='contract-feedback';feedback.setAttribute('role','status');
    submit.addEventListener('click',()=>{if(!this.season)return;const r=negotiateContract(this.season,own.value,{years:Number(years.value),salary:Number(salary.value)});this.season=r.season;if(r.ok){this.save();this.renderSeason();}label('contract-feedback',r.message);});
    const expiring=players.filter(a=>contractYears(a)===1);
    content.replaceChildren(element('p','section-note',expiring.length+' expiring deal(s). Contracts count down at offseason entry. Unsigned players leave for free agency and vacant positions receive minimum-salary reserves.'),form,msg,feedback);
  }
  private renderRivalries(s:Season){
    const content=byId('rivalry-trophies').querySelector('.legend-content')!,games=s.development?.rivalryGames??[],trophies=s.development?.rivalryTrophies??[];
    const recent=[...games].filter(g=>g.team===s.team).sort((a,b)=>b.year-a.year||b.fixture.localeCompare(a.fixture));
    const won=trophies.filter(t=>t.team===s.team&&t.winner===s.team).length;
    content.replaceChildren(element('b','legend-meter',won+' rivalry series trophies'),element('p','section-note','Two regular-season meetings decide each annual series. Wins decide the trophy, followed by total point differential; an exact tie is shared.'));
    for(const t of [...trophies].filter(t=>t.team===s.team).reverse()){
      const result=t.winner===s.team?'Won':t.winner===null?'Shared':'Lost to '+getTeam(t.winner).name;
      content.append(element('div','legend-rivalry-trophy',t.year+' · '+t.name+' vs. '+getTeam(t.rival).name+' · '+result));
    }
    for(const g of recent.slice(0,60))content.append(element('div','legend-rivalry-game',g.year+' · '+getTeam(g.rival).name+' · '+(g.ours>g.theirs?'W':g.ours<g.theirs?'L':'T')+' '+g.ours+'–'+g.theirs));
    if(!recent.length)content.append(element('p','section-note','Play or simulate a rivalry game to start your history.'));
  }
  private renderCarousel(s:Season){
    const panel=byId('carousel-panel'),c=s.career;panel.hidden=!c;if(!c)return;
    panel.replaceChildren(element('h3','','League coaching carousel'),element('p','section-note','Recruit one external coordinator per role each season. Their old club promotes a replacement; both staffs affect future matches.'));
    for(const role of ['OC','DC'] as const){
      const market=coachingMarket(s,role),pick=element('select');pick.id='carousel-'+role.toLowerCase();pick.append(...market.map(m=>new Option(getTeam(m.source).name+' · '+m.coach.name+' · '+m.coach.rating+' OVR · '+m.record,m.source)));
      const submit=element('button','outline','Recruit '+role);submit.id='carousel-recruit-'+role.toLowerCase();submit.type='button';const row=element('div','legend-form'),caption=element('label','',role+' candidate');caption.append(pick);row.append(caption,submit);panel.append(row);
      const note=element('p','section-note');row.after(note);const update=()=>{const m=market.find(x=>x.source===pick.value);if(!m)return;note.textContent=m.style+' · Current '+role+': '+c.staff[role].name+' ('+c.staff[role].rating+' OVR)';submit.disabled=!!s.draft||!!s.round&&!s.finished||c.fired||m.coach.name===c.staff[role].name||!!c.carousel?.moves.some(x=>x.year===(s.year??2027)&&x.role===role&&x.from!==s.team&&x.to===s.team);};
      pick.addEventListener('change',update);update();
      submit.addEventListener('click',()=>{if(!this.season)return;this.season=recruitCoordinator(this.season,role,pick.value);this.save();this.renderSeason();});
    }
    const history=element('div','carousel-moves');for(const move of c.carousel?.moves.slice(0,12)??[])history.append(element('p','section-note',move.year+' W'+move.week+' · '+move.detail));
    panel.append(history);
  }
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
    const races=awardRaces(s,week),final=week===seasonWeeks(s);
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
    const complete=draftComplete(d),round=Math.min(draftRounds(d),Math.floor(d.picks.length/d.order.length)+1);
    label('draft-title',d.year+' Rookie Draft · '+(complete?'Complete':'Round '+round+' / ' +draftRounds(d)));
    label('draft-detail',complete?draftRounds(d)+' new athletes have joined your roster. Review your picks, then continue.':getTeam(s.team).name+' are on the clock · Pick '+(d.picks.length+1)+' of '+d.order.length*draftRounds(d)+' · Select a rookie to replace a veteran at that position.');
    btn('draft-finish').hidden=!complete;label('draft-finish',d.preseason?'Start regular season':'Start '+d.year+' season');
    const progress=byId('draft-progress');progress.replaceChildren(...Array.from({length:draftRounds(d)},(_,i)=>element('span',d.picks.length>=(i+1)*d.order.length?'done':i+1===round?'current':'','Round '+(i+1))));
    const prospects=byId('draft-prospects');prospects.replaceChildren();select('draft-position').disabled=complete;
    const filter=select('draft-position').value,scouted=new Set(normalizedScouting(d)),remaining=scoutingBudget(d)-scouted.size;
    const combine=byId('combine-status');combine.replaceChildren(element('b','','Draft combine · '+remaining+' / '+scoutingBudget(d)+' scouting interviews left'),element('small','','Combine drills are public. Scout a prospect to reveal their long-term development ceiling before drafting.'));
    combine.hidden=complete;
    if(!complete)for(const a of draftChoices(d,s.team).filter(a=>filter==='all'||a.position===filter).slice(0,80)){
      const veteran=replacement(d,s.team,a)!;const card=element('button','prospect-card');card.type='button';
      const report=combineReport(a,scouted.has(a.id)),row=element('div','combine-prospect');
      card.setAttribute('aria-label','Draft '+a.name+' · '+a.position);
      const head=element('div','prospect-head');head.append(element('b','',a.name),element('span','prospect-ovr',String(overall(a))));
      card.append(head,element('span','prospect-position',a.position+' · Rookie '+d.year),element('small','',athleteRatings(a,['QB','WR','RB','FLEX'].includes(a.position))),element('small','prospect-replace','Replaces '+veteran.name+' ('+overall(veteran)+')'));
      const trait=archetypeFor(a),tag=element('small','archetype','Archetype · '+trait.label);tag.title=trait.description;card.append(tag);
      card.append(element('small','combine-metrics','40 yd '+report.forty+' · Shuttle '+report.shuttle+' · '+report.drill),element('span','prospect-potential',report.potential!==undefined?'Potential '+report.potential+' / 99':'Potential · Unscouted'));
      card.addEventListener('click',()=>{if(!this.season)return;this.season=selectProspect(this.season,a.id);select('draft-position').value='all';this.save();this.renderSeason();});
      const scout=element('button','outline prospect-scout',scouted.has(a.id)?'Scouted':'Scout prospect');scout.type='button';scout.disabled=scouted.has(a.id)||remaining<=0;scout.dataset.scoutId=a.id;scout.setAttribute('aria-label',(scouted.has(a.id)?'Scouted ':'Scout ')+a.name);
      scout.addEventListener('click',()=>{if(!this.season)return;const scroll=prospects.scrollTop;this.season=scoutProspect(this.season,a.id);this.save();this.renderDraft();prospects.scrollTop=scroll;});
      row.append(card,scout);prospects.append(row);
    }
    if(!prospects.children.length)prospects.append(element('p','section-note',complete?'Draft complete.':'No available prospects at this position.'));
    const my=byId('draft-your-picks'),latest=byId('draft-latest');my.replaceChildren();latest.replaceChildren();
    const row=(p:typeof d.picks[number])=>{const e=element('div','draft-pick');e.append(element('span','pick-number','R'+p.round+' · #'+p.number),badge(getTeam(p.team)),element('b','',p.athlete.name),element('span','',p.athlete.position+' '+overall(p.athlete)+(p.team===s.team?' · POT '+(p.athlete.potential??'—'):'')));return e;};
    for(const p of d.picks.filter(p=>p.team===s.team))my.append(row(p));
    for(const p of d.picks.slice(-10).reverse())latest.append(row(p));
    if(!my.children.length)my.append(element('p','section-note','Your selections will appear here.'));
  }
  private renderCareer(s:Season){
    const panel=byId('career-section'),c=s.career;panel.hidden=!c;if(!c)return;
    const staff=byId('coach-staff');staff.replaceChildren();
    for(const [role,coach] of Object.entries(c.staff)){
      const card=element('div','conference-card');card.append(element('h4','',role+' · '+coach.name),element('p','section-note',coach.rating+' OVR'));
      if(role!=='HC'&&!s.round&&!s.draft){for(let i=1;i<=3;i++){const candidate=coachFor(s.team,role as 'OC'|'DC',s.year,i),button=element('button','outline',candidate.name+' · '+candidate.rating+' OVR') as HTMLButtonElement;button.type='button';button.disabled=candidate.name===coach.name;button.addEventListener('click',()=>{this.season=hireCoordinator(s,role as 'OC'|'DC',i);this.save();this.renderSeason();});card.append(button);}}
      staff.append(card);
    }
    const tree=byId('coach-skill-tree'),training=normalizeTraining(c.training),bonuses=skillBonuses(c);
    const trainingHead=element('div','coach-tree-head');trainingHead.append(element('h3','','Coaching skill tree'),element('b','coach-xp',training.XP+' XP'),element('p','section-note','Earn 2 XP per completed game (+1 for a win), including simulations. Skills carry between seasons and jobs. Unlocked skills improve live staff ratings and simulated attack/defense.'));
    const skills=element('div','conference-grid');
    for(const branch of ['Leadership','Offense','Defense']){
      const column=element('div','conference-card skill-branch');column.append(element('h4','',branch+' · +'+bonuses[branch==='Leadership'?'hc':branch==='Offense'?'oc':'dc']+' effective rating'));
      for(const skill of COACH_SKILLS.filter(x=>x.branch===branch)){
        const unlocked=training.unlocked.includes(skill.id),prereq='requires' in skill?COACH_SKILLS.find(x=>x.id===skill.requires):undefined;
        const node=element('div','skill-node'+(unlocked?' unlocked':''));
        const purchase=element('button','outline',unlocked?'Unlocked: '+skill.title:'Unlock '+skill.title+' · '+skill.cost+' XP');purchase.type='button';purchase.dataset.skill=skill.id;purchase.disabled=unlocked||training.XP<skill.cost||!!prereq&&!training.unlocked.includes(prereq.id)||c.fired||!!s.draft;
        purchase.addEventListener('click',()=>{if(!this.season)return;this.season=unlockCoachSkill(this.season,skill.id);this.save();this.renderSeason();});
        node.append(element('p','section-note',skill.description+(prereq&&!training.unlocked.includes(prereq.id)?' Requires '+prereq.title+'.':'')),purchase);column.append(node);
      }
      skills.append(column);
    }
    tree.replaceChildren(trainingHead,skills);
    this.renderCarousel(s);
    label('coach-goal','Owner goal: '+c.goal+' wins · Job security '+c.security+'%'+(c.fired?' · FIRED — accept a new offer before drafting':''));
    const offers=byId('coach-offers');offers.replaceChildren();for(const id of c.offers){const b=element('button','outline','Accept '+getTeam(id).name+' job') as HTMLButtonElement;b.addEventListener('click',()=>{if(window.confirm('Accept this job and coach '+getTeam(id).name+' next season?')){this.season=acceptJob(s,id);this.save();this.renderSeason();}});offers.append(b);}
    const trophies=byId('coach-trophies');trophies.replaceChildren();for(const t of c.trophies)trophies.append(element('div','legacy-card','🏆 '+t.year+' · '+getTeam(t.team).name+' · '+t.title));if(!c.trophies.length)trophies.append(element('p','section-note','Win league titles to fill your trophy room.'));
    const reports=byId('injury-report');reports.replaceChildren();const injuries=Object.values(s.injuries??{}).filter(i=>i.team===s.team);
    for(const i of injuries)reports.append(element('p','injury-status',i.name+' · '+i.label+(i.remaining>0&&i.remaining<999?' · '+i.remaining+' games left':'')));if(!injuries.length)reports.append(element('p','section-note','No active injuries.'));
  }
  private renderSeason(){
    if(!this.season){this.openSetup('season',true);return;}
    const s=this.season,team=getTeam(s.team),rows=standings(s),your=rows.find(r=>r.team===s.team)!;
    this.renderDynasty(s);this.renderCareer(s);this.renderDevelopment(s);this.renderContracts(s);this.renderRivalries(s);
    renderRoster(byId('season-roster'),team.id,s.draft?.rosters??s.rosters,seasonBox(s),s.injuries);
    label('playoff-format',leagueSize(s)===40?playoffCount(s)+' qualify · '+(playoffCount(s)/2)+' per conference'+(s.rules?.consolation===false?' · No Comet Cup':' · Bottom 8 enter Comet Cup'):(leagueSize(s)===24?'All 24 qualify':'Top 12 qualify')+' · seeds 1–'+byeCount(s)+' earn byes · Expansion begins next year');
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
    const canDraft=!s.career?.fired&&(s.finished||(s.week===1&&!s.round&&!s.fixtures.some(f=>f.score)&&s.draftedYear!==s.year));
    btn('draft-start').hidden=!canDraft||!!s.draft;
    label('draft-start',s.finished?'Enter '+((s.year??2027)+1)+' offseason draft':'Optional preseason draft');
    label('draft-note',s.draft?'Draft in progress · Your roster changes are saved.':canDraft?(s.finished||leagueSize(s)===40?'15 rounds · 40 teams · 600 total picks':'Five rounds · '+leagueSize(s)+' teams · '+leagueSize(s)*5+' total picks'):'Offseason draft opens after the championship.');
    this.renderDraft();
    const history=byId('history-years');history.replaceChildren();byId('franchise-history').hidden=!(s.history?.length);
    for(const y of [...(s.history??[])].reverse()){const entry=element('div','history-year');entry.append(element('h4','',y.year+' · '+getTeam(y.champion).name+' champions'),element('p','','Your record: '+y.record));for(const a of y.awards)entry.append(element('p','',a.title+': '+a.name+' ('+getTeam(a.team).abbr+')'));history.append(entry);}

    label('season-title',team.name+' season');label('season-subtitle',(s.year??2027)+' · '+(divisionOf(s.team,leagueSize(s))?divisionOf(s.team,leagueSize(s))!.conference+' '+divisionOf(s.team,leagueSize(s))!.division+' · ':'')+difficultyFor(s.difficulty).label+' · '+your.wins+'–'+your.losses+(your.ties?'–'+your.ties:'')+' · Seed '+your.seed);
    const next=currentFixture(s),stage=s.round??'Week '+s.week+' / '+seasonWeeks(s);
    label('season-stage',s.finished?'SEASON COMPLETE':stage.toUpperCase());
    renderScoutingPanel('season-scouting',next&&!s.draft?scoutingReport(s.team,other(next,s.team).id,s.rosters,s.injuries,fixtureWeather(next.id,next.week,s.year),s):undefined);
    btn('season-advance').hidden=s.finished||!!s.draft;btn('simulate-week').hidden=s.finished||!!s.draft||!next;label('simulate-week',s.round?'Simulate round':'Simulate week');
    if(s.finished){const champion=getTeam(s.champion!);label('season-matchup',s.champion===s.team?'You are the Retro Flag champion!':s.consolationChampion===s.team?'You won the Comet Cup!':champion.name+' win the championship');label('season-next-detail','Final regular-season record: '+your.wins+' wins, '+your.losses+' losses, '+your.ties+' ties.');}
    else if(next){
      const opp=getTeam(nextOpponent(s)!);
      label('season-matchup',(next.round?'#'+playoffSeed(s,s.team)+' ':'')+team.name+(next.home===s.team?' vs. ':' at ')+(next.round?'#'+playoffSeed(s,opp.id)+' ':'')+opp.name);
      label('season-next-detail',(next.round?playoffGameName(next)+' · ':leagueSize(s)===40?rivalryName(next.home,next.away)?rivalryName(next.home,next.away)+' · ':'':isRivalry(next.home,next.away)?'Rivalry game · ':'')+formatGameDate(leagueDate(next.week,s.year))+' · '+(next.home===s.team?'HOME':'AWAY')+' · '+stadiumFor(leagueSize(s)===40&&!!next.round&&next.round!==roundsFor(s)[0]?(next.consolation?'consolation':'neutral'):next.home).name+' · '+(fixtureNight(next.id,next.week,s.year)?'Night game':'Day game')+' · '+WEATHER[fixtureWeather(next.id,next.week,s.year)].label+' · '+opp.style+(leagueSize(s)===40?' · 4 × '+(s.rules?.quarterMinutes??3)+'-minute quarters':' · Five drives each')+' · Overtime if tied');
      label('season-advance','Play next game');
    }else{
      const bye=playerAlive(s)&&s.round==='Wild Card'&&playoffSeed(s,s.team)<=byeCount(s);
      label('season-matchup',!s.round?'Bye week':bye?'First-round bye secured!':s.consolationChampion===s.team?'Comet Cup champion!':s.seeds.includes(s.team)||s.consolationSeeds?.includes(s.team)?'Eliminated from the playoffs':'Missed the playoffs');
      label('season-next-detail',!s.round?'Rest week. Simulate the remaining league games.':bye?'Seeds 1–'+byeCount(s)+' advance to the '+(leagueSize(s)===24?'Round of 16':'quarterfinal')+'. Simulate the Wild Card games.':'Simulate the remaining playoff rounds to see who wins.');
      label('season-advance',s.round?'Simulate '+s.round:'Simulate bye week');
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
    const schedule=byId('season-schedule');schedule.replaceChildren();label('schedule-format',leagueSize(s)===40?'20 regular-season games + 1 bye':seasonWeeks(s)+' regular-season games');
    const rival=getTeam(rivalId(s.team)!);
    const isRival=(f:Fixture)=>leagueSize(s)===40?!!rivalryName(f.home,f.away):isRivalry(f.home,f.away);
    const rivalGames=rosterSchedule(s).filter(isRival);
    let rivalWins=0,rivalLosses=0,rivalTies=0;
    for(const f of rivalGames)if(f.score){
      const mine=f.home===s.team?f.score.home:f.score.away,theirs=f.home===s.team?f.score.away:f.score.home;
      if(mine>theirs)rivalWins++;else if(mine<theirs)rivalLosses++;else rivalTies++;
    }
    label('rivalry-summary',(leagueSize(s)===40?'Rivals: '+divisionRivals(s.team).map(id=>getTeam(id).name).join(' / '):'Rival: '+rival.name)+' · '+rivalGames.length+' scheduled · '+rivalWins+'–'+rivalLosses+(rivalTies?'–'+rivalTies:''));
    label('rivalry-legacy',rivalGames.length===(leagueSize(s)===40?4:2)?'':'This saved season retains its original schedule. A new season will use the new conference schedule.');
    byId('rivalry-legacy').hidden=rivalGames.length===(leagueSize(s)===40?4:2);
    for(const f of rosterSchedule(s)){
      const opponent=other(f,s.team),rivalry=isRival(f),row=element('div','schedule-row'+(next?.id===f.id?' current':'')+(rivalry?' rivalry-game':''));
      const name=element('span','schedule-team',opponent.name);name.append(element('small','schedule-date',(f.home===s.team?'HOME · ':'AWAY · ')+formatGameDate(leagueDate(f.week,s.year))));
      if(rivalry)name.append(element('small','rival-tag',leagueSize(s)===40?rivalryName(f.home,f.away)??'RIVALRY':'RIVALRY'));
      row.append(element('span','week-label','W'+f.week),badge(opponent),name);
      const result=element('strong','schedule-score','—');
      if(f.score){const mine=f.home===s.team?f.score.home:f.score.away,theirs=f.home===s.team?f.score.away:f.score.home;result.textContent=(mine>theirs?'W ':mine<theirs?'L ':'T ')+fmt(mine)+'–'+fmt(theirs);result.classList.add(mine>theirs?'win':mine<theirs?'loss':'tie');}
      else if(next?.id===f.id){result.textContent='NEXT';result.classList.add('next');}
      row.append(result);schedule.append(row);
    }
    if(leagueSize(s)===40){
      const bye=Array.from({length:21},(_,i)=>i+1).find(w=>!rosterSchedule(s).some(f=>f.week===w))!;
      const row=element('div','schedule-row bye-week'+(!s.round&&s.week===bye?' current':''));row.append(element('span','week-label','W'+bye),element('span','','—'),element('span','schedule-team','BYE WEEK'),element('strong','schedule-score',s.week>bye?'RESTED':'—'));
      schedule.insertBefore(row,schedule.children[bye-1]??null);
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
        if(round==='Wild Card'&&byeCount(s)>0)panel.append(element('div','bye-note','Byes: '+s.seeds.slice(0,byeCount(s)).map(t=>'#'+playoffSeed(s,t)+' '+getTeam(t).abbr).join(' · ')));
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
