import { test,expect } from '@playwright/test';
import { createSeason,currentFixture,recordGame } from '../src/season';

test('render 24-team playoffs, show the first-round bye, and advance to Round of 16',async({page})=>{
  // A deterministic completed regular season is a saved-game fixture, not a production test hook.
  let season=createSeason('lake','pro',()=>.95,24);
  for(let i=0;i<15;i++)season=recordGame(season,currentFixture(season)!.id,35,0,{touchdowns:5,completions:10,attempts:12,rushingYards:45,flags:10,interceptions:1,conversions:5},()=>.95);
  await page.addInitScript(s=>localStorage.setItem('retro-flag-season-v1',JSON.stringify(s)),season);
  await page.goto('/?classic=1');await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#season-stage')).toHaveText('WILD CARD');
  await expect(page.locator('#season-matchup')).toHaveText('First-round bye secured!');
  await expect(page.locator('.bracket-round').first().locator('.bracket-game')).toHaveCount(8);
  await expect(page.locator('.bowl-title')).toHaveCount(23);
  await expect(page.locator('.bowl-title').first()).toHaveText('Pixel Kickoff Bowl');
  await expect(page.locator('.bowl-title').last()).toHaveText('Retro Flag Championship');
  await page.getByRole('button',{name:'Simulate Wild Card'}).click();
  await expect(page.locator('#season-stage')).toHaveText('ROUND OF 16');
  await expect(page.locator('.bracket-round').nth(1).locator('.bracket-game')).toHaveCount(8);
  await expect(page.locator('#season-next-detail')).toContainText('Harbor Classic Bowl');
  await page.getByRole('button',{name:'Play next game'}).click();
  await expect(page.locator('#game-format')).toHaveText('Round of 16 · Harbor Classic Bowl');
});

test('All-Star Game uses selected conference rosters and saves an independent result',async({page})=>{
  let season=createSeason('lake','pro',()=>.95,24);
  for(let i=0;i<15;i++)season=recordGame(season,currentFixture(season)!.id,35,0,{touchdowns:5,completions:10,attempts:12,rushingYards:45,flags:10,interceptions:1,conversions:5},()=>.95);
  await page.addInitScript(s=>localStorage.setItem('retro-flag-season-v1',JSON.stringify(s)),season);
  await page.goto('/?classic=1');await page.getByRole('button',{name:'Season',exact:true}).click();
  await expect(page.locator('#all-star-rosters .conference-card')).toHaveCount(2);
  await expect(page.locator('#all-star-rosters .power-row')).toHaveCount(24);
  await page.getByRole('button',{name:'Play All-Star Game'}).click();
  await expect(page.locator('#game-format')).toHaveText('ALL-STAR GAME');
  await expect(page.locator('#home-name')).toContainText('ALL-STARS');
  await expect(page.locator('#away-name')).toContainText('ALL-STARS');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Simulate All-Star Game'}).click();
  await expect(page.locator('#all-star-result')).toContainText('Final');
  await expect(page.locator('#season-stage')).toHaveText('WILD CARD');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('retro-flag-season-v1')!));
  expect(saved.allStar).toBeDefined();
  expect(saved.fixtures).toEqual(season.fixtures);
});
