import { test, expect } from '@playwright/test';
test.beforeEach(async({page})=>{await page.addInitScript(()=>{let seed=12345;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return .02+.979*seed/4294967296;};});});

test('pregame coach names current opponents and players, adapts to strategy, and exits without extra clicks',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?classic=1');
  const panel=page.locator('#pregame-coach');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.coach-opening')).toContainText('Lake City');
  await expect(panel).toContainText('Red Hawks');
  await expect(panel).toContainText('Watch ');
  await expect(panel).toContainText('Look for matchups against');
  await expect(panel).toContainText('line of scrimmage');
  await page.getByRole('button',{name:/Ground Control/}).click();
  await expect(panel).toContainText('Ground Control');
  await expect(panel).toContainText('pass-only zones');
  await page.getByRole('button',{name:/Contain/}).click();
  await expect(panel).toContainText('keep the ball carrier in front');
  await page.locator('.match-roster summary').click();
  await expect(page.locator('#home-roster')).toContainText('Archetype');
  await expect(page.locator('#game')).toHaveAttribute('data-athlete-source','96');
  await expect(page.locator('#game')).toHaveAttribute('data-stadium-cache',/^\d+x\d+$/);
  const cache= (await page.locator('#game').getAttribute('data-stadium-cache'))!.split('x').map(Number);
  expect(Math.max(...cache)).toBeLessThanOrEqual(4096);
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(panel).toBeHidden();
  await expect(page.locator('#phase')).toHaveText('PRE-SNAP');
  await expect(page.locator('#score')).toHaveText('00');
  expect(errors).toEqual([]);
});

test('entrance is skippable, does not restart, and does not block a mobile snap',async({page})=>{
  await page.setViewportSize({width:844,height:390});
  await page.clock.install();
  await page.goto('/?classic=1');
  const skip=page.getByRole('button',{name:'Skip team entrance'});
  await expect(skip).toBeVisible();
  await skip.click();
  await expect(skip).toBeHidden();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(skip).toBeHidden();
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(844);
});
