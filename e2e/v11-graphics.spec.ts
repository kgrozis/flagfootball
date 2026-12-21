import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    let state=12345;
    Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return .02+.979*state/4294967296;};
  });
});

async function expectHdGame(page:Page){
  const game=page.locator('#game');
  await expect(game).toHaveAttribute('data-graphics','hd-2d');
  await expect(game).toHaveAttribute('data-athlete-count','10');
  await expect.poll(async()=>Number(await game.getAttribute('data-crowd-count'))).toBeGreaterThan(2000);
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveAttribute('width','1650');
  await expect(page.locator('canvas')).toHaveAttribute('height','855');
}

test('HD-2D graphics render in a night road game and preserve play controls',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await page.locator('#exhibition-location').selectOption('away');
  await page.locator('#exhibition-time').selectOption('night');
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await expect(page.locator('#game-venue')).toHaveText('Red Ridge Stadium');
  await expect(page.locator('#game-kickoff')).toHaveText('NIGHT GAME');
  await expectHdGame(page);
  await expect(page.locator('.hd-scoreboard .hd-network')).toBeVisible();
  const overlay=page.locator('.hd-broadcast-layer');
  await expect(overlay).toHaveAttribute('data-cue','entrance');
  await expect(overlay).toHaveCSS('pointer-events','none');
  await expect(overlay.locator('.hd-broadcast-card')).toHaveCSS('pointer-events','none');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(page.locator('#game')).toHaveAttribute('data-ball-carrier','home:3');
  await page.getByRole('button',{name:/Jet Stream/}).click();
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#game')).toHaveAttribute('data-ball-carrier','home:0');
  await expect(overlay).toBeHidden();
  // Click the actual projected receiver rather than a pass button.
  const game=page.locator('#game'),canvas=page.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const target=await game.evaluate(node=>{
    const d=(node as HTMLElement).dataset, box=node.querySelector('canvas')!.getBoundingClientRect();
    const receiver=JSON.parse(d.receivers!)[0] as {x:number;y:number};
    return {x:box.x+(.5+(receiver.x-Number(d.cameraX))*Number(d.cameraZoom)/1650)*box.width,
      y:box.y+(.5+(receiver.y-23-Number(d.cameraY))*Number(d.cameraZoom)/855)*box.height};
  });
  await page.mouse.click(target.x,target.y);
  await expect(page.locator('#passing-stat')).toHaveText(/^[01] \/ 1$/);
  expect(errors).toEqual([]);
});

test('HD-2D canvas and broadcast overlays preserve mobile layout',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expectHdGame(page);
  await expect(page.locator('.hd-broadcast-layer')).toHaveCSS('pointer-events','none');
  await expect(page.getByRole('button',{name:'Move up'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(page.getByRole('button',{name:'Snap ball'})).toBeVisible();
  await page.getByRole('button',{name:'Snap ball'}).click();
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  expect(errors).toEqual([]);
});
