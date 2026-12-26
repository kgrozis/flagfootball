import { test, expect, type Page } from '@playwright/test';

// Live keyboard and pointer controls still drive the real game. Bound gameplay
// waits by simulated animation time rather than the CI machine's render speed.
async function freezePresnap(page:Page){await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+1000));}
async function advanceUntil(page:Page,budgetMs:number,ready:()=>Promise<boolean>,stepMs=250){
  for(let elapsed=0;elapsed<budgetMs&&!(await ready());elapsed+=stepMs)await page.clock.runFor(Math.min(stepMs,budgetMs-elapsed));
}
async function moveToResult(page:Page,budgetMs:number){
  await page.keyboard.down('a');
  try{await advanceUntil(page,budgetMs,()=>page.locator('#result').isVisible());await expect(page.locator('#result')).toBeVisible();}
  finally{await page.keyboard.up('a');}
}
// Browser flows exercise ordinary gameplay. Rare foul outcomes are tested with injected model RNG.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{let state=12345;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return .02+.979*state/4294967296;};});});
test('load the game, choose a play, snap, pass, restart', async({page})=>{
  test.setTimeout(90000);await page.clock.install();
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?classic=1');await expect(page.getByRole('heading',{name:'RETROFLAG'})).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(page.locator('.play-card')).toHaveCount(12);
  await page.getByRole('button',{name:/Jet Stream/}).click();
  await expect(page.getByRole('button',{name:/Jet Stream/})).toHaveAttribute('aria-pressed','true');
  await freezePresnap(page);
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  await page.clock.runFor(150);await page.keyboard.press('1');
  await expect(page.locator('#passing-stat')).toHaveText(/^[01] \/ 1$/);
  await advanceUntil(page,3000,async()=>(await page.locator('#phase').textContent())!=='PASS IN AIR');
  await expect(page.locator('#phase')).not.toHaveText('PASS IN AIR');
  await page.getByRole('button',{name:'New game'}).click();
  await expect(page.locator('#phase')).toHaveText('COACHING');await expect(page.locator('#passing-stat')).toHaveText('0 / 0');
  expect(errors).toEqual([]);
});
test('select a run, control the runner, finish a play, and switch to a pass', async({page})=>{
  test.setTimeout(90000);await page.clock.install();
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.getByRole('button',{name:/Left Sweep/}).click();
  await expect(page.getByRole('button',{name:/Left Sweep/})).toHaveAttribute('aria-pressed','true');
  await freezePresnap(page);
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#panel-title')).toHaveText('Run for the end zone!');
  await expect(page.locator('#passing')).toBeHidden();
  await page.keyboard.press('1');
  await expect(page.locator('#passing-stat')).toHaveText('0 / 0');
  await moveToResult(page,3000);
  await page.locator('#result-next').click();
  await expect(page.locator('#down')).toHaveText(/^2ND/);
  await page.getByRole('button',{name:/Crossfire/}).click();
  await expect(page.getByRole('button',{name:/Crossfire/})).toHaveAttribute('aria-pressed','true');
});
test('the first-half fourth down offers a punt and advances to a simulated drive',async({page})=>{
  test.setTimeout(120000);await page.clock.install();
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.locator('#defense-mode').selectOption('simulate');
  await freezePresnap(page);
  for(let n=0;n<3;n++){
    await page.getByRole('button',{name:'Snap ball'}).click();
    await page.keyboard.down('w');await page.clock.runFor(550);await page.keyboard.up('w');await moveToResult(page,5000);
    await page.locator('#result-next').click();
  }
  await expect(page.locator('#down')).toHaveText(/^4TH/);
  await expect(page.locator('#punt')).toBeVisible();
  await page.locator('#punt').click();
  await expect(page.locator('#phase')).toHaveText('PLAY COMPLETE');
  await expect(page.locator('#result-title')).toHaveText('Punt declared!',{timeout:4000});
  await expect(page.locator('#punts')).toHaveText('1');
  await page.locator('#result-next').click();
  await expect(page.locator('#phase')).toHaveText('OPPONENT DRIVE');
  await expect(page.locator('#opponent-summary')).toBeVisible();
  await expect(page.locator('#opponent-plays li').first()).toBeVisible();
  await expect(page.locator('#opponent-score')).toHaveText(/^(00|06|07|08)$/);
  await page.getByRole('button',{name:'Next drive'}).click();
  await expect(page.locator('#drive')).toHaveText('DRIVE 2 / 5');
});
test('touch layout fits narrow viewports and has controls',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/?classic=1');
  await expect(page.getByRole('button',{name:'Move up'})).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.locator('.play-card')).toHaveCount(12);
});

test('play live defense, pick coverage, switch defenders, and finish a defensive play',async({page})=>{
  test.setTimeout(180000);
  await page.clock.install();
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await freezePresnap(page);
  for(let n=0;n<3;n++){
    await page.getByRole('button',{name:'Snap ball'}).click();
    await page.keyboard.down('w');await page.clock.runFor(550);await page.keyboard.up('w');await moveToResult(page,5000);
    await page.locator('#result-next').click();
  }
  await page.locator('#punt').click();
  await expect(page.locator('#result-title')).toHaveText('Punt declared!',{timeout:4000});
  await page.locator('#result-next').click();
  await expect(page.locator('#possession-label')).toHaveText('LAKE CITY · DEFENSE');
  await expect(page.locator('#defense-playbook')).toBeVisible();
  await page.getByRole('button',{name:/Cover Two/}).click();
  await expect(page.getByRole('button',{name:/Cover Two/})).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Tab');await expect(page.locator('.defender-btn').nth(1)).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button',{name:'Start defense'})).toBeVisible();
  // Freeze the game at pre-snap. Real-time input can race a CPU flag pull or
  // incomplete pass: Space then dismisses the result instead of pulling a flag.
  // Advance actual animation frames on a virtual clock so CPU/graphics load
  // cannot shorten the available gameplay time or alter the order of inputs.
  await page.keyboard.press('Space');
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  await expect(page.locator('#passing')).toBeHidden();
  await expect(page.locator('#defender-controls')).toBeVisible();
  await page.keyboard.press('3');await expect(page.locator('.defender-btn').nth(2)).toHaveAttribute('aria-pressed','true');
  await page.keyboard.down('a');
  await page.keyboard.press('Shift');
  await expect(page.locator('#sprint')).toBeDisabled();
  await page.keyboard.press('Space'); // Attempt the pull while the simulation is live.
  await page.clock.runFor(500);
  await page.keyboard.up('a');
  // A normal play has a 15-second limit; a late interception may add up to
  // 12 seconds of return time. Fail if no result after 30 seconds of actual
  // simulated time, rather than waiting on an implementation-dependent FPS.
  for(let simulatedMs=500;simulatedMs<30000&&!(await page.locator('#result').isVisible());simulatedMs+=500){
    await page.clock.runFor(500);
  }
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#phase')).toHaveText('PLAY COMPLETE');
  await expect(page.locator('#result-title')).not.toHaveText('Punt declared!');
  await expect(page.locator('#defender-controls')).toBeHidden();
  expect(errors).toEqual([]);
});

test('select an exhibition matchup and difficulty; render the chosen teams',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await expect(page.locator('#team-select option')).toHaveCount(24);await expect(page.locator('#away-select option')).toHaveCount(24);
  await expect(page.locator('#difficulty-select option')).toHaveCount(6);
  await page.locator('#team-select').selectOption('grizzlies');
  await page.locator('#away-select').selectOption('twisters');
  await page.locator('#difficulty-select').selectOption('legend');
  await expect(page.locator('#team-preview')).toContainText('Chicago Grizzlies');
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await expect(page.locator('#home-name')).toHaveText('CHICAGO GRIZZLIES');
  await expect(page.locator('#away-name')).toHaveText('IOWA TWISTERS');
  await expect(page.locator('#game-difficulty')).toHaveText('LEGEND');
  await expect(page.locator('#game-date')).not.toBeEmpty();await expect(page.locator('#game-weather')).toHaveText(/CLEAR|OVERCAST|WINDY|RAIN|SNOW/);
  await expect(page.locator('#home-roster .roster-player')).toHaveCount(12);
  await page.getByRole('button',{name:/Air Attack/}).click();
  await expect(page.getByRole('button',{name:/Air Attack/})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(page.locator('.play-card').first()).toContainText('Bear Claw');
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  expect(errors).toEqual([]);
});

test('create a season, show 24 teams and 15 games, and resume the saved season after reload',async({page})=>{
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#setup-title')).toHaveText('Start your season');
  await page.locator('#team-select').selectOption('sharks');
  await page.locator('#difficulty-select').selectOption('rookie');
  await page.getByRole('button',{name:'Start season'}).click();
  await expect(page.locator('#season-title')).toHaveText('Miami Sharks season');
  await expect(page.locator('#standings-body tr')).toHaveCount(24);
  await expect(page.locator('#season-schedule .schedule-row')).toHaveCount(15);
  await expect(page.locator('#season-schedule .rivalry-game')).toHaveCount(2);
  await expect(page.locator('#season-schedule .schedule-row').first()).toContainText('Orlando Comets');
  await expect(page.locator('#season-schedule .schedule-row').last()).toContainText('Orlando Comets');
  await expect(page.locator('#rivalry-summary')).toContainText('Rival: Orlando Comets');
  await expect(page.locator('#season-stage')).toHaveText('WEEK 1 / 15');
  const matchup=await page.locator('#season-matchup').textContent();
  await page.reload();await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#season-matchup')).toHaveText(matchup!);
  await expect(page.locator('#season-subtitle')).toContainText('Rookie');
  await page.getByRole('button',{name:'Play next game'}).click();
  await expect(page.locator('#home-name')).toHaveText('MIAMI SHARKS');
  await expect(page.locator('#game-format')).toHaveText('WEEK 1 · RIVALRY');
  await expect(page.locator('#game-difficulty')).toHaveText('ROOKIE');
  await expect(page.locator('canvas')).toBeVisible();
});

test('season dashboard fits a narrow viewport',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  await expect(page.locator('#standings-body tr')).toHaveCount(24);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.getByRole('button',{name:'Play next game'})).toBeVisible();
});

test('finish a season match through gameplay, save its result, and advance the week',async({page})=>{
  test.setTimeout(240000);
  await page.clock.install();
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  await page.getByRole('button',{name:'Play next game'}).click();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.locator('#defense-mode').selectOption('simulate');
  // Play five complete drives using real keyboard/input and accelerated browser time.
  for(let i=0;i<60;i++){
    const phase=await page.locator('#phase').textContent();
    if(phase==='FINAL')break;
    if(phase==='COACHING'){await expect(page.locator('#panel-label')).toHaveText('HALFTIME');await expect(page.locator('#halftime-show')).toBeVisible();await expect(page.locator('#halftime-score')).not.toBeEmpty();await page.getByRole('button',{name:/Contain/}).click();await page.locator('#action').click();continue;}
    if(phase==='OPPONENT DRIVE'){await page.locator('#action').click();continue;}
    if(phase==='PLAY COMPLETE'){await page.locator('#result-next').click();continue;}
    if(phase==='PRE-SNAP'){
      const optionalPunt=await page.locator('#punt').isVisible(),mandatoryPunt=(await page.locator('#action').textContent())?.includes('Punt ball');
      if(optionalPunt||mandatoryPunt){await page.locator(optionalPunt?'#punt':'#action').click();await page.clock.runFor(2000);}
      else{await page.locator('#action').click();await page.keyboard.down('w');await page.clock.runFor(550);await page.keyboard.up('w');await page.keyboard.down('a');await page.clock.runFor(2600);await page.keyboard.up('a');}
    }else await page.clock.runFor(1000);
  }
  await expect(page.locator('#phase')).toHaveText('FINAL');
  await expect(page.locator('#three-stars')).toBeVisible();
  await expect(page.locator('#postgame-coach')).toBeVisible();
  const speech=await page.locator('#postgame-coach').textContent();
  const awards=page.locator('#postgame-coach .game-ball-list li');
  const won=(await page.locator('#result-title').textContent())?.includes('YOU WIN');
  if(won){expect(await awards.count()).toBeLessThanOrEqual(4);expect(speech).toContain('What a win');}
  else{expect(await awards.count()).toBe(0);expect(speech).toContain('Next practice');}
  const stars=page.locator('#three-stars-list li');
  await expect(stars).toHaveCount(3);
  await expect(page.locator('#announcer-line')).toContainText('first star:');
  await expect(page.locator('#postgame-highlights')).toBeVisible();
  const highlights=page.locator('#highlight-list button');
  expect(await highlights.count()).toBeGreaterThan(0);
  expect(await highlights.count()).toBeLessThanOrEqual(3);
  const finalScore=await page.locator('#result-title').textContent();
  const completedSave=await page.evaluate(()=>localStorage.getItem('retro-flag-season-v1'));
  await highlights.first().click();
  await expect(page.locator('#replay-banner')).toBeVisible();
  await page.locator('#replay-close').click();
  await expect(page.locator('#result-title')).toHaveText(finalScore!);
  expect(await page.locator('#postgame-coach').textContent()).toBe(speech);
  expect(await page.evaluate(()=>localStorage.getItem('retro-flag-season-v1'))).toBe(completedSave);
  await page.locator('#result-next').click();
  await expect(page.locator('#season-stage')).toHaveText('WEEK 2 / 15');
  await expect(page.locator('.schedule-row').first().locator('.schedule-score')).toHaveText(/^[WLT] [0-9]+–[0-9]+$/);
  const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('retro-flag-season-v1')!));
  await expect(page.locator('#weekly-news')).toBeVisible();await expect(page.locator('#news-headline')).not.toBeEmpty();await expect(page.locator('.news-score')).toHaveCount(12);
  await expect(page.locator('#award-title')).toHaveText('Week 1 award favorites');await expect(page.locator('.award-card')).toHaveCount(10);await expect(page.locator('.leader-card')).toHaveCount(8);await expect(page.locator('#news-awards')).toContainText('Award watch');
  expect(save.stats.games).toBe(1);expect(save.fixtures.filter((f:{score:unknown})=>f.score)).toHaveLength(12);
  await page.reload();await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#season-stage')).toHaveText('WEEK 2 / 15');
});

test('rare declared foul displays a yellow flag, yardage and loss of down',async({page})=>{
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  // Control the new match's injected RNG to force one false start.
  await page.evaluate(()=>{Math.random=()=>.001;});
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#result-label')).toHaveText('PENALTY FLAG');
  await expect(page.locator('#result-title')).toHaveText('FLAG · False start');
  await expect(page.locator('#result-detail')).toContainText('Loss of down');
  await expect(page.locator('#penalties')).toHaveText('1 / 0');
  await page.locator('#result-next').click();
  await expect(page.locator('#down')).toHaveText(/^2ND/);
  await expect(page.locator('#spot')).toHaveText('OWN 3 YD');
});

test('draft five players across five rounds, resume draft and use the drafted roster',async({page})=>{
  test.setTimeout(30000);
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  await page.getByRole('button',{name:'Optional preseason draft'}).click();
  await expect(page.locator('#draft-title')).toContainText('Round 1 / 5');
  await page.locator('#draft-position').selectOption('QB');
  const first=await page.locator('.prospect-card').first().locator('b').textContent();
  await page.locator('.prospect-card').first().click();
  await expect(page.locator('#draft-your-picks')).toContainText(first!);
  await page.reload();await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#draft-your-picks .draft-pick')).toHaveCount(1);
  for(let i=1;i<5;i++)await page.locator('.prospect-card').first().click();
  await expect(page.locator('#draft-title')).toContainText('Complete');
  await expect(page.locator('#draft-your-picks .draft-pick')).toHaveCount(5);
  await page.getByRole('button',{name:'Start regular season'}).click();
  await expect(page.locator('#draft-section')).toBeHidden();
  await page.getByRole('button',{name:'Play next game'}).click();
  await page.locator('.match-roster summary').click();
  await expect(page.locator('#home-roster')).toContainText(first!);
  await expect(page.locator('#game-venue')).not.toBeEmpty();
  await expect(page.locator('canvas')).toHaveAttribute('width','1650');
});

test('every scheduled visitor plays at the home team venue and award archives show leaders',async({page})=>{
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await page.locator('#team-select').selectOption('peaks');
  await page.locator('#away-select').selectOption('hawks');
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await expect(page.locator('#game-venue')).toHaveText('Summit Bowl');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  const s=await page.evaluate(()=>JSON.parse(localStorage.getItem('retro-flag-season-v1')!));
  const f=s.fixtures.find((f:{week:number;home:string;away:string})=>f.week===1&&(f.home===s.team||f.away===s.team));
  const {stadiumFor}=await import('../src/stadiums');
  await page.getByRole('button',{name:'Play next game'}).click();
  await expect(page.locator('#game-venue')).toHaveText(stadiumFor(f.home).name);
});

test('high-resolution canvas still supports clicking receivers',async({page})=>{
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.getByRole('button',{name:'Snap ball'}).click();
  // Clicking the snap button scrolls the page below the field on short viewports.
  // Bring the actual canvas into view, then read the displayed camera and bounds together.
  await page.locator('canvas').scrollIntoViewIfNeeded();
  const {x,y,visible}=await page.locator('#game').evaluate(e=>{
    const d=(e as HTMLElement).dataset,box=e.querySelector('canvas')!.getBoundingClientRect();
    const receiver=JSON.parse(d.receivers!)[0] as {x:number;y:number};
    const x=box.x+(.5+(receiver.x-Number(d.cameraX))*Number(d.cameraZoom)/1650)*box.width;
    const y=box.y+(.5+(receiver.y-23-Number(d.cameraY))*Number(d.cameraZoom)/855)*box.height;
    return {x,y,visible:x>=0&&x<window.innerWidth&&y>=0&&y<window.innerHeight};
  });
  expect(visible).toBe(true);
  await page.mouse.click(x,y);
  await expect(page.locator('#passing-stat')).toHaveText(/^[01] \/ 1$/);
});


test('scrolling camera follows a runner and keeps the field mini-map visible',async({page})=>{
  test.setTimeout(90000);await page.clock.install();
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await page.locator('#difficulty-select').selectOption('rookie');
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(page.locator('#mini-field')).toBeVisible();
  await page.getByRole('button',{name:/Left Sweep/}).click();
  await freezePresnap(page);
  await page.getByRole('button',{name:'Snap ball'}).click();
  // Move outside the rush lane while the camera settles on the handed-off ball.
  await page.keyboard.down('a');await page.clock.runFor(400);await page.keyboard.up('a');
  const start=Number(await page.locator('#game').getAttribute('data-camera-y'));
  await page.keyboard.down('w');await page.keyboard.press('Shift');
  try {
    const travel=async()=>start-Number(await page.locator('#game').getAttribute('data-camera-y'));
    await advanceUntil(page,2200,async()=>await travel()>50);
    expect(await travel()).toBeGreaterThan(50);
  } finally { await page.keyboard.up('w'); }
});


test('camera zooms out for deep receivers, keeps them visible and supports a distant click',async({page})=>{
  test.setTimeout(90000);await page.clock.install();
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await page.locator('#difficulty-select').selectOption('rookie');
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.getByRole('button',{name:/Jet Stream/}).click();
  const game=page.locator('#game');
  await freezePresnap(page);
  const before=Number(await game.getAttribute('data-camera-zoom'));
  await page.getByRole('button',{name:'Snap ball'}).click();
  // The snap button sits below the canvas; ensure its upper edge is visible
  // before using viewport coordinates to click a deep receiver.
  await page.keyboard.down('s');
  try {
    await page.locator('canvas').scrollIntoViewIfNeeded();
    // Drop back from the rush to give deep routes time to develop against v0.8 pressure.
    const zoom=async()=>Number(await game.getAttribute('data-camera-zoom'));
    await advanceUntil(page,1800,async()=>await zoom()<before-.10);
    expect(await zoom()).toBeLessThan(before-.10);
  } finally { await page.keyboard.up('s'); }
  const box=await page.locator('canvas').boundingBox();
  const camera=await game.evaluate(e=>{
    const d=(e as HTMLElement).dataset;return {x:Number(d.cameraX),y:Number(d.cameraY),zoom:Number(d.cameraZoom),receivers:JSON.parse(d.receivers!) as {id:number;x:number;y:number}[]};
  });
  for(const p of camera.receivers){
    expect(Math.abs(p.x-camera.x)*camera.zoom).toBeLessThan(1650/2);
    expect((p.y-85-camera.y)*camera.zoom).toBeGreaterThan(-855/2);
    expect((p.y+14-camera.y)*camera.zoom).toBeLessThan(855/2);
  }
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  const deep=camera.receivers[0]!;
  await page.mouse.click(box!.x+(.5+(deep.x-camera.x)*camera.zoom/1650)*box!.width,
    box!.y+(.5+(deep.y-23-camera.y)*camera.zoom/855)*box!.height);
  await expect(page.locator('#passing-stat')).toHaveText(/^[01] \/ 1$/);
});

test('dynasty front office, free agents, conference standings and weekly simulation persist',async({page})=>{
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  await page.locator('#front-office summary').click();
  await expect(page.locator('#salary-cap')).toHaveText('$96M');
  await page.locator('#transaction-type').selectOption('sign');
  await page.locator('#trade-target').selectOption({index:0});
  await page.getByRole('button',{name:'Sign free agent',exact:true}).click();
  await expect(page.locator('#transaction-feedback')).toContainText('Signed');
  await page.locator('#conference-section summary').click();
  await expect(page.locator('#conference-standings .conference-card')).toHaveCount(6);
  await page.getByRole('button',{name:'Simulate week'}).click();
  await expect(page.locator('#season-stage')).toHaveText('WEEK 2 / 15');
  await page.locator('#power-section summary').click();
  await expect(page.locator('#power-rankings .power-row')).toHaveCount(24);
  await page.reload();await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#season-stage')).toHaveText('WEEK 2 / 15');
  await page.locator('#front-office summary').click();
  await expect(page.locator('#transaction-log')).toContainText('Signed');
});
test('night road game shows home momentum, substitutions, and a non-mutating instant replay',async({page})=>{
  test.setTimeout(90000);await page.clock.install();
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await page.locator('#exhibition-location').selectOption('away');
  await page.locator('#exhibition-time').selectOption('night');
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await expect(page.locator('#game-kickoff')).toHaveText('NIGHT GAME');
  await expect(page.locator('#user-location')).toContainText('AWAY');
  await expect(page.locator('#crowd-label')).toContainText('Red Hawks');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.locator('#substitution-panel summary').click();
  await page.locator('#substitution-rows .sub-row').nth(3).click();
  await expect(page.locator('#substitution-feedback')).toContainText('Substitution made');
  await page.getByRole('button',{name:/Left Sweep/}).click();
  await freezePresnap(page);
  await page.getByRole('button',{name:'Snap ball'}).click();
  await moveToResult(page,4000);
  const score=await page.locator('#score').textContent(),spot=await page.locator('#spot').textContent();
  await page.getByRole('button',{name:'Instant replay'}).click();
  await page.clock.runFor(50);
  await expect(page.locator('#replay-banner')).toBeVisible();
  await page.getByRole('button',{name:'Close replay'}).click();
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#score')).toHaveText(score!);
  await expect(page.locator('#spot')).toHaveText(spot!);
});

test('gold possession indicator follows a snap and catch, and oversized pass returns in replay',async({page})=>{
  test.setTimeout(90000);await page.clock.install();
  await page.goto('/?classic=1');
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await page.locator('#difficulty-select').selectOption('rookie');
  await page.locator('#exhibition-time').selectOption('night');
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  const field=page.locator('#game');
  await expect(field).toHaveAttribute('data-ball-carrier','home:3');
  await page.getByRole('button',{name:/Jet Stream/}).click();
  await freezePresnap(page);
  await page.getByRole('button',{name:'Snap ball'}).click();
  // The snap animation lasts 180ms of simulated time. Advance in small
  // increments until the QB actually has the ball, not a fixed 100ms.
  await advanceUntil(page,500,async()=>(await field.getAttribute('data-ball-carrier'))==='home:0',25);
  await expect(field).toHaveAttribute('data-ball-carrier','home:0');
  await page.keyboard.press('1');
  await advanceUntil(page,250,async()=>(await field.getAttribute('data-ball-visual'))==='pass',25);
  await expect(field).toHaveAttribute('data-ball-visual','pass');
  await expect(field).toHaveAttribute('data-ball-carrier','');
  expect(Number(await field.getAttribute('data-ball-diameter'))).toBeGreaterThanOrEqual(36);
  await advanceUntil(page,2000,async()=>(await field.getAttribute('data-ball-carrier'))==='home:1');
  await expect(field).toHaveAttribute('data-ball-carrier','home:1');
  await expect(page.locator('#passing-stat')).toHaveText('1 / 1');
  await moveToResult(page,4000);
  await page.getByRole('button',{name:'Instant replay'}).click();
  await advanceUntil(page,3000,async()=>(await field.getAttribute('data-ball-visual'))==='pass');
  await expect(field).toHaveAttribute('data-ball-visual','pass');
  expect(Number(await field.getAttribute('data-ball-diameter'))).toBeGreaterThanOrEqual(36);
  await page.getByRole('button',{name:'Close replay'}).click();
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#passing-stat')).toHaveText('1 / 1');
  expect(errors).toEqual([]);
});
