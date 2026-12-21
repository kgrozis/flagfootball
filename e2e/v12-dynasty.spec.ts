import { test,expect } from '@playwright/test';

test('pregame scouting, coach XP purchase and reload',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await page.locator('#away-select').selectOption('outlaws');
  await page.locator('#setup-scouting summary').click();
  await expect(page.locator('#setup-scouting')).toContainText('Texas Outlaws');
  await expect(page.locator('#setup-scouting')).toContainText('Contain');
  await expect(page.locator('#setup-scouting')).toContainText('Weather will be revealed');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  await page.locator('#season-scouting summary').click();
  await expect(page.locator('#season-scouting')).toContainText('Offensive threat');
  await page.locator('#career-section summary').click();
  await expect(page.locator('#coach-skill-tree .coach-xp')).toHaveText('0 XP');
  await expect(page.locator('[data-skill=planner]')).toBeDisabled();
  await page.getByRole('button',{name:'Simulate week'}).click();
  await page.getByRole('button',{name:'Simulate week'}).click();
  await expect(page.locator('[data-skill=planner]')).toBeEnabled();
  await page.locator('[data-skill=planner]').click();
  await expect(page.locator('[data-skill=planner]')).toHaveText('Unlocked: Game Planner');
  await expect(page.locator('[data-skill=leader]')).toBeDisabled();
  await page.reload();
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.locator('#career-section summary').click();
  await expect(page.locator('[data-skill=planner]')).toHaveText('Unlocked: Game Planner');
});

test('draft combine reveals a single prospect and persists the spent interview on reload',async({page})=>{
  await page.goto('/?classic=1');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  await page.getByRole('button',{name:'Optional preseason draft'}).click();
  await page.locator('#draft-position').selectOption('QB');
  const first=page.locator('.combine-prospect').first();
  await expect(first.locator('.prospect-potential')).toHaveText('Potential · Unscouted');
  await expect(first.locator('.combine-metrics')).toContainText('40 yd');
  await expect(page.locator('#combine-status')).toContainText('8 / 8');
  await first.locator('.prospect-scout').click();
  await expect(first.locator('.prospect-potential')).toHaveText(/Potential [0-9]+ \/ 99/);
  await expect(page.locator('#combine-status')).toContainText('7 / 8');
  await expect(page.locator('.combine-prospect').nth(1).locator('.prospect-potential')).toHaveText('Potential · Unscouted');
  await page.reload();await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.locator('#draft-position').selectOption('QB');
  await expect(page.locator('.combine-prospect').first().locator('.prospect-potential')).toHaveText(/Potential [0-9]+ \/ 99/);
  await expect(page.locator('#combine-status')).toContainText('7 / 8');
});
