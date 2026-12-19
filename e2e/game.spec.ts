import { test, expect } from '@playwright/test';
test('load the game, choose a play, snap, pass, restart', async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await expect(page.getByRole('heading',{name:'RETROFLAG'})).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button',{name:'Jet Stream'}).click();
  await expect(page.getByRole('button',{name:'Jet Stream'})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  await page.keyboard.press('1');
  await expect(page.locator('#passing-stat')).toHaveText('1 / 1',{timeout:3000});
  await page.getByRole('button',{name:'New game'}).click();
  await expect(page.locator('#phase')).toHaveText('PRE-SNAP');await expect(page.locator('#passing-stat')).toHaveText('0 / 0');
  expect(errors).toEqual([]);
});
test('touch layout fits narrow viewports and has controls',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  await expect(page.getByRole('button',{name:'Move up'})).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
