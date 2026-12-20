import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
test('commissioners, expanded playbook, first down marker, audible and club customization',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.getByText('Flag League commissioners: Ryne and Kevin',{exact:true})).toBeVisible();
 await expect(page.locator('#home-star')).toContainText('★');await page.getByRole('button',{name:'Start game',exact:true}).click();
 await expect(page.locator('#down')).toHaveText('1ST & 20');await expect(page.locator('.play-card')).toHaveCount(12);
 await page.keyboard.press('q');await expect(page.locator('#audible-banner')).toContainText('QB AUDIBLE');await expect(page.locator('.play-card').nth(1)).toHaveAttribute('aria-pressed','true');
 await page.locator('#customize-nav').click();await page.locator('#custom-team').selectOption('lake');await page.locator('#custom-name').fill('Ryne Rockets');await page.locator('#custom-abbr').fill('RYNE');await page.locator('#custom-stadium').fill('Kevin Field');await page.locator('#custom-primary').fill('#4567bb');await page.locator('#custom-save').click();await expect(page.locator('#custom-status')).toContainText('saved');
 const downloadPromise=page.waitForEvent('download');await page.locator('#save-export').click();const download=await downloadPromise;const json=JSON.parse(await readFile((await download.path())!,'utf8'));expect(json.designs.lake.name).toBe('Ryne Rockets');
 await page.locator('#custom-reset').click();page.once('dialog',d=>d.accept());await page.locator('#save-import').setInputFiles({name:'retro-flag-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(json))});
 await expect(page.locator('#customize-dialog')).toBeHidden();await page.getByRole('button',{name:'Exhibition',exact:true}).click();await page.locator('#team-select').selectOption('lake');await page.locator('#quarter-minutes').selectOption('1');await page.getByRole('button',{name:'Start exhibition'}).click();
 await expect(page.locator('#game-venue')).toContainText('Kevin Field');await expect(page.locator('#drive')).toHaveText('Q1 · 1:00');expect(errors).toEqual([]);
});
