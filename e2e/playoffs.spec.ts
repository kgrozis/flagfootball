import { test,expect } from '@playwright/test';
import { createSeason,currentFixture,recordGame } from '../src/season';

test('render twelve-team playoffs, show the first-round bye, and advance to quarterfinal',async({page})=>{
  // A deterministic completed regular season is a saved-game fixture, not a production test hook.
  let season=createSeason('lake','pro',()=>.95);
  for(let i=0;i<10;i++)season=recordGame(season,currentFixture(season)!.id,35,0,{touchdowns:5,completions:10,attempts:12,rushingYards:45,flags:10,interceptions:1,conversions:5},()=>.95);
  await page.addInitScript(s=>localStorage.setItem('retro-flag-season-v1',JSON.stringify(s)),season);
  await page.goto('/');await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#season-stage')).toHaveText('WILD CARD');
  await expect(page.locator('#season-matchup')).toHaveText('First-round bye secured!');
  await expect(page.locator('.bracket-round').first().locator('.bracket-game')).toHaveCount(4);
  await expect(page.locator('.bowl-title')).toHaveCount(11);
  await expect(page.locator('.bowl-title').first()).toHaveText('Pixel Kickoff Bowl');
  await expect(page.locator('.bowl-title').last()).toHaveText('Retro Flag Championship');
  await page.getByRole('button',{name:'Simulate Wild Card'}).click();
  await expect(page.locator('#season-stage')).toHaveText('QUARTERFINAL');
  await expect(page.locator('.bracket-round').nth(1).locator('.bracket-game')).toHaveCount(4);
  await expect(page.locator('#season-next-detail')).toContainText('Neon Skyline Bowl');
  await page.getByRole('button',{name:'Play next game'}).click();
  await expect(page.locator('#game-format')).toHaveText('Quarterfinal · Neon Skyline Bowl');
});
