import {test,expect} from '@playwright/test';

// Use a repeatable game RNG to avoid rare unrelated random injuries/fouls.
// Never replace the engine or inject state: these tests exercise public controls.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{let state=12345;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return .02+.979*state/4294967296;};});});

test('create a play on a narrow screen, save it, and call it after reload',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:390,height:844});await page.goto('/?classic=1');
  await page.locator('#play-editor-nav').click();await expect(page.locator('#play-editor')).toBeVisible();
  await page.locator('#custom-play-name').fill('Ryne Crossing');
  await page.locator('#custom-play-kind').selectOption('pass');
  // Choose another available route preset then apply it to receiver one.
  const preset=page.locator('#custom-route-preset');
  const values=await preset.locator('option').evaluateAll(options=>options.map(o=>(o as HTMLOptionElement).value).filter(Boolean));
  expect(values.length).toBeGreaterThan(1);
  await preset.selectOption(values[1]!);await page.locator('#custom-route-apply').click();
  await page.locator('#custom-play-save').click();
  await expect(page.locator('#custom-play-list')).toContainText('Ryne Crossing');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.reload();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  const play=page.locator('.play-card').filter({hasText:'Ryne Crossing'});
  await expect(play).toBeVisible();await play.click();await expect(play).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.play-card')).toHaveCount(13);
  expect(errors).toEqual([]);
});

test('training modes stay separate from an existing dynasty and offer touch pass controls',async({page})=>{
  test.setTimeout(60000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:390,height:844});await page.clock.install();await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  const before=await page.evaluate(()=>localStorage.getItem('retro-flag-season-v1'));
  expect(before).not.toBeNull();
  await page.locator('#training-nav').click();await expect(page.locator('#training-dialog')).toBeVisible();
  await page.locator('#practice-start').click();
  await expect(page.locator('#game-format')).toContainText(/PRACTICE/i);
  if(await page.locator('#phase').innerText()==='COACHING')await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(page.getByRole('button',{name:'Snap ball'})).toBeVisible();
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+1000));
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  // Tapping the pass selector and pump control works without relying on a keyboard.
  await page.locator('#pass-type').selectOption('lob');
  await expect(page.locator('#pass-type')).toHaveValue('lob');
  await page.clock.runFor(200);
  await expect(page.locator('#pump-fake')).toBeEnabled();
  await page.locator('#pump-fake').click();
  await expect(page.locator('#pump-fake')).toBeDisabled();
  await page.clock.runFor(350);
  await page.locator('.pass-card').first().click();
  await expect(page.locator('#passing-stat')).toHaveText(/^[01] \/ 1$/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // Starting a challenge abandons only the temporary training session.
  await page.locator('#training-nav').click();await page.locator('#two-minute-start').click();
  await expect(page.locator('#game-format')).toContainText(/TWO.MINUTE/i);
  await expect(page.locator('#drive')).toHaveText('Q4 · 2:00');
  const [home,away]=await Promise.all([page.locator('#score').innerText(),page.locator('#opponent-score').innerText()]);
  expect(Number(home)).toBeLessThan(Number(away));
  expect(await page.evaluate(()=>localStorage.getItem('retro-flag-season-v1'))).toBe(before);
  expect(errors).toEqual([]);
});

test('a reloaded guest recovers the same private seat and game state',async({browser,page})=>{
  const guest=await browser.newPage();const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));guest.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto('/');await page.getByRole('button',{name:'Online play'}).click();await page.getByRole('button',{name:'Create room'}).click();
    const invite=page.locator('#online-invite');await expect(invite).toHaveValue(/room=[A-F0-9]{8}/);
    const url=await invite.inputValue();await guest.goto(url);await guest.getByRole('button',{name:'Join room'}).click();
    const hostStatus=page.locator('#online-match-status'),guestStatus=guest.locator('#online-match-status');
    await expect(hostStatus).toContainText('OFFENSE');await expect(guestStatus).toContainText('DEFENSE');
    let room=(await hostStatus.innerText()).match(/[A-F0-9]{8}/)?.[0];expect(room).toBeTruthy();
    await guest.getByRole('button',{name:'Call timeout'}).click();await guest.locator('#coach-phrases button').first().click();
    await expect(guest.locator('#timeout-effect')).toContainText('3 plays');
    const timeout=await guest.locator('#timeout-count').innerText();expect(timeout).toContain('1 timeout');
    const prior=await page.locator('#drive').innerText();
    await guest.reload();
    await expect(guestStatus).toContainText('DEFENSE',{timeout:15000});
    await expect(guestStatus).toContainText(room!);await expect(hostStatus).toContainText(room!);
    await expect(guest.locator('#timeout-count')).toHaveText(timeout);
    await expect(page.locator('#drive')).toHaveText(prior);await expect(guest.locator('#drive')).toHaveText(prior);
    await page.getByRole('button',{name:'Snap ball'}).click();
    await expect(guest.locator('#phase')).toHaveText(/BALL LIVE|PLAY COMPLETE|PASS IN AIR/);
    expect(errors).toEqual([]);
  }finally{await guest.close();}
});

test('halftime is an interactive coaching stop before the next drive',async({page})=>{
  test.setTimeout(90000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Start game',exact:true}).click();await page.locator('#defense-mode').selectOption('simulate');
  for(let n=0;n<30;n++){
    const phase=await page.locator('#phase').innerText();
    if(phase==='COACHING')break;
    if(phase==='PLAY COMPLETE'){await page.locator('#result-next').click();continue;}
    if(phase==='OPPONENT DRIVE'){await page.locator('#action').click();continue;}
    if(phase==='PRE-SNAP'){
      if(await page.locator('#punt').isVisible()){await page.locator('#punt').click();continue;}
      if((await page.locator('#action').innerText()).includes('Punt ball')){await page.locator('#action').click();continue;}
      await page.locator('#action').click();
      await page.keyboard.down('w');await page.clock.runFor(525);await page.keyboard.up('w');
      await page.keyboard.down('a');await page.clock.runFor(2900);await page.keyboard.up('a');
    }else if(phase==='CONVERSION CHOICE')await page.locator('#try-one').click();
    else await page.clock.runFor(2000);
  }
  await expect(page.locator('#phase')).toHaveText('COACHING');await expect(page.locator('#panel-label')).toHaveText('HALFTIME');
  await expect(page.locator('#halftime-show')).toBeVisible();
  const plans=page.locator('#halftime-plans');await expect(plans.locator('button')).toHaveCount(4);
  const defensePlan=plans.getByRole('button',{name:/Challenge the defense/i});await defensePlan.click();
  await expect(defensePlan).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#halftime-effect')).toContainText(/4|four/i);
  await page.locator('#action').click();await expect(page.locator('#halftime-show')).toBeHidden();
  await expect(page.locator('#phase')).toHaveText('PRE-SNAP');
  expect(errors).toEqual([]);
});
