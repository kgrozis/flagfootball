import {test,expect} from '@playwright/test';
test('timeout coach, phrase, effect and audio settings',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.getByRole('button',{name:'Call timeout'}).click();
  await expect(page.getByRole('dialog',{name:"Coach's huddle"})).toBeVisible();
  await expect(page.locator('#coach-phrases button')).toHaveCount(3);
  await expect(page.locator('#timeout-count')).toHaveText('1 timeout remaining');
  await page.locator('#coach-phrases button').first().click();
  await expect(page.locator('#coach-outcome')).toContainText(/3 plays/);
  await page.getByRole('button',{name:'Back to the field'}).click();
  await expect(page.locator('#timeout-effect')).toContainText('3 plays');
  await page.locator('#music-toggle').click();await expect(page.locator('#music-toggle')).toHaveAttribute('aria-pressed','false');
  await page.locator('#sound-toggle').click();await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-pressed','false');
  await page.reload();await expect(page.locator('#music-toggle')).toHaveAttribute('aria-pressed','false');
  expect(errors).toEqual([]);
});
test('two browsers share a private room, game roles and timeout',async({browser,page})=>{
  const guest=await browser.newPage();const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));guest.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto('/');await page.getByRole('button',{name:'Online play'}).click();
    await page.getByRole('button',{name:'Create room'}).click();
    await expect(page.locator('#online-invite')).toHaveValue(/room=[A-F0-9]{8}/);
    const url=await page.locator('#online-invite').inputValue();await guest.goto(url);
    await guest.getByRole('button',{name:'Join room'}).click();
    await expect(page.locator('#online-match-status')).toContainText('OFFENSE');
    await expect(guest.locator('#online-match-status')).toContainText('DEFENSE');
    await guest.getByRole('button',{name:'Call timeout'}).click();
    await expect(page.locator('#coach-prompt')).toContainText('is choosing');
    await guest.locator('#coach-phrases button').nth(1).click();
    await expect(guest.locator('#timeout-effect')).toContainText('3 plays');
    await expect(page.locator('#timeout-overlay')).toBeHidden();
    await page.getByRole('button',{name:'Snap ball'}).click();
    await expect(page.locator('#phase')).toHaveText(/BALL LIVE|PLAY COMPLETE/);
    await expect(guest.locator('#phase')).toHaveText(/BALL LIVE|PLAY COMPLETE/);
    await expect(page.locator('#score')).toHaveText(await guest.locator('#score').innerText());
    await guest.close();
    await expect(page.locator('#online-status')).toContainText('disconnected');
    expect(errors).toEqual([]);
  }finally{if(!guest.isClosed())await guest.close();}
});

test('expanded league, timed game and 15-round draft appear in the browser',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#drive')).toHaveText('Q1 · 3:00');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#team-select option')).toHaveCount(40);
  await expect(page.locator('#difficulty-select option')).toHaveCount(6);
  await page.getByRole('button',{name:'Start season'}).click();
  await expect(page.locator('#standings-body tr')).toHaveCount(40);
  await expect(page.locator('#season-schedule .schedule-row')).toHaveCount(21);
  await expect(page.locator('#season-schedule .bye-week')).toHaveCount(1);
  await expect(page.locator('#season-schedule .rivalry-game')).toHaveCount(4);
  await expect(page.locator('#coach-staff')).toContainText('HC');
  await page.getByRole('button',{name:'Optional preseason draft'}).click();
  await expect(page.locator('#draft-title')).toContainText('Round 1 / 15');
  await expect(page.locator('#draft-detail')).toContainText('600');
  expect(errors).toEqual([]);
});
