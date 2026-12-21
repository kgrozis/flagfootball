import { test,expect } from '@playwright/test';

test('HD replay slows the pass, fits all receivers and preserves the timed-game result',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Same reproducible stream as the existing play/replay smoke tests.
  await page.addInitScript(()=>{let state=12345;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return .02+.979*state/4294967296;};});
  await page.goto('/');
  await page.getByRole('button',{name:'Exhibition',exact:true}).click();
  await page.locator('#difficulty-select').selectOption('rookie');
  await page.locator('#exhibition-format').selectOption('timed');
  await page.locator('#penalty-option').selectOption('no');
  await page.locator('#injury-option').selectOption('no');
  await page.getByRole('button',{name:'Start exhibition'}).click();
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await expect(page.locator('#drive')).toHaveText(/^Q1 · 3:00$/);
  await page.getByRole('button',{name:/Jet Stream/}).click();
  await page.getByRole('button',{name:'Snap ball'}).click();
  const field=page.locator('#game');
  await expect(field).toHaveAttribute('data-ball-carrier','home:0');
  await page.keyboard.press('1');
  await expect(field).toHaveAttribute('data-ball-visual','pass');
  // If the pass succeeds, exit or flag the runner quickly to capture a short play.
  await page.keyboard.down('a');
  try{await expect(page.locator('#result')).toBeVisible({timeout:7000});}
  finally{await page.keyboard.up('a');}
  const resultIds=['score','opponent-score','drive','spot','down','plays','passing-stat','result-title'];
  const readResult=()=>page.evaluate(ids=>ids.map(id=>document.getElementById(id)!.textContent),resultIds);
  const before=await readResult();
  await page.getByRole('button',{name:'Instant replay'}).click();
  const banner=page.locator('#replay-banner');
  await expect(banner).toBeVisible();
  // Sample a whole rendered frame atomically: flight, rate, progress, composition.
  await expect.poll(()=>page.evaluate(()=>{
    const field=document.getElementById('game')!.dataset;
    const banner=document.getElementById('replay-banner')!.dataset;
    return field.ballVisual==='pass'&&banner.speed==='0.48'&&Number(banner.progress)>0;
  }),{timeout:3500,intervals:[50,100]}).toBe(true);
  const camera=await field.evaluate(e=>{
    const d=e.dataset;return {x:Number(d.cameraX),y:Number(d.cameraY),zoom:Number(d.cameraZoom),receivers:JSON.parse(d.receivers!) as {id:number;x:number;y:number}[]};
  });
  expect(camera.receivers).toHaveLength(4);
  for(const p of camera.receivers){
    expect(Math.abs(p.x-camera.x)*camera.zoom).toBeLessThan(1650/2);
    expect((p.y-85-camera.y)*camera.zoom).toBeGreaterThan(-855/2);
    expect((p.y+14-camera.y)*camera.zoom).toBeLessThan(855/2);
  }
  expect(await readResult()).toEqual(before);
  // Let the director reach its final hold and close on its own.
  await expect(banner).toBeHidden({timeout:12000});
  await expect(page.locator('#result')).toBeVisible();
  expect(await readResult()).toEqual(before);
  expect(errors).toEqual([]);
});
