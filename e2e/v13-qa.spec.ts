import { test, expect, type Page } from '@playwright/test';

// Deterministic football outcomes, real UI and engine. The synthetic gamepad
// tests standard browser input plumbing, not physical controller hardware.
test.beforeEach(async ({page})=>{await page.addInitScript(()=>{let seed=12345;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return .02+.979*seed/4294967296;};});});
const miniBall=(page:Page)=>page.locator('#mini-field').evaluate(el=>parseFloat((el as HTMLElement).style.getPropertyValue('--ball')));

test('gamepad held snap cannot become a throw and disconnect releases movement',async({page})=>{
  test.setTimeout(60000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();
  await page.addInitScript(()=>{
    const pad={id:'QA standard controller',index:0,mapping:'standard',connected:true,timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};
    const monitor={polls:0};
    Object.assign(window,{__rfQAPad:pad,__rfQAPadMonitor:monitor});
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{monitor.polls++;return [pad.connected?pad:null];}});
  });
  await page.goto('/');await page.locator('#training-nav').click();await page.locator('#practice-start').click();
  await expect(page.locator('#phase')).toHaveText('PRE-SNAP');
  // The controller intentionally rearms only after a focused, unblocked
  // neutral poll. Wait for actual polls rather than assuming 100ms includes
  // initialization and dialog focus restoration on every CI runner.
  await page.bringToFront();
  await expect.poll(()=>page.evaluate(()=>document.hasFocus()&&!document.hidden&&!document.querySelector('dialog[open]'))).toBe(true);
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+500));
  const polls=()=>page.evaluate(()=>(window as unknown as {__rfQAPadMonitor:{polls:number}}).__rfQAPadMonitor.polls);
  const initialPolls=await polls();
  for(let elapsed=0;elapsed<1000&&(await polls())<initialPolls+2;elapsed+=50)await page.clock.runFor(50);
  expect(await polls()).toBeGreaterThanOrEqual(initialPolls+2);
  async function pad(button:boolean,axis=0,connected=true){
    await page.evaluate(({button,axis,connected})=>{
      const p=(window as unknown as {__rfQAPad:{connected:boolean;axes:number[];buttons:{pressed:boolean;touched:boolean;value:number}[]}}).__rfQAPad;
      p.connected=connected;p.axes[1]=axis;p.buttons[0]={pressed:button,touched:button,value:Number(button)};
    },{button,axis,connected});
  }
  await pad(true);await page.clock.runFor(380);
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  await expect(page.locator('#passing-stat')).toHaveText('0 / 0');
  // Move the QB back behind the line, then disconnect mid-stick.
  const before=await miniBall(page);await pad(false,1);await page.clock.runFor(160);
  const moved=await miniBall(page);expect(moved).toBeLessThan(before-.02);
  await pad(false,1,false);await page.clock.runFor(130);
  expect(await miniBall(page)).toBeCloseTo(moved,2);
  // Reconnecting with a button already held must not accidentally throw.
  await pad(true,0,true);await page.clock.runFor(80);
  await expect(page.locator('#passing-stat')).toHaveText('0 / 0');
  await pad(false);await page.clock.runFor(50);await pad(true);await page.clock.runFor(60);
  await expect(page.locator('#passing-stat')).toHaveText(/^[01] \/ 1$/);
  expect(errors).toEqual([]);
});

test('higher backing resolution and camera mode persist and projected receivers remain clickable',async({page})=>{
  test.setTimeout(60000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:844,height:390});await page.clock.install();await page.goto('/?classic=1');
  // High changes the backing resolution, not football geometry. Fixed then
  // dynamic also exercises switching the camera without restarting a season.
  const graphics=page.locator('#graphics-quality'),camera=page.locator('#camera-mode');
  await graphics.selectOption('high');await camera.selectOption('fixed');
  await expect(page.locator('canvas')).toHaveAttribute('width','2200');
  await expect(page.locator('canvas')).toHaveAttribute('height','1140');
  await page.reload();await expect(graphics).toHaveValue('high');await expect(camera).toHaveValue('fixed');
  await camera.selectOption('dynamic');
  await page.getByRole('button',{name:'Start game',exact:true}).click();
  await page.getByRole('button',{name:/Jet Stream/}).click();
  const canvas=page.locator('canvas');await canvas.scrollIntoViewIfNeeded();
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+500));
  await page.getByRole('button',{name:'Snap ball'}).click();await page.clock.runFor(220);
  await expect(page.locator('#phase')).toHaveText('BALL LIVE');
  await canvas.scrollIntoViewIfNeeded();
  const target=await page.locator('#game').evaluate(node=>{
    const d=(node as HTMLElement).dataset,c=node.querySelector('canvas')!,box=c.getBoundingClientRect();
    const receiver=JSON.parse(d.receivers!)[0] as {x:number;y:number};
    return {x:box.x+(.5+(receiver.x-Number(d.cameraX))*Number(d.cameraZoom)/c.width)*box.width,
      y:box.y+(.5+(receiver.y-23-Number(d.cameraY))*Number(d.cameraZoom)/c.height)*box.height};
  });
  expect(Number.isFinite(target.x)&&Number.isFinite(target.y)).toBe(true);
  await page.mouse.click(target.x,target.y);
  await expect(page.locator('#passing-stat')).toHaveText(/^[01] \/ 1$/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(844);
  expect(errors).toEqual([]);
});

// Exercise the actual pre-snap controls rather than only the football model.
test('offensive hot routes and play action affect a practice snap; defense can disguise coverage',async({page})=>{
  test.setTimeout(60000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();await page.goto('/?classic=1');
  await page.locator('#training-nav').click();await page.locator('#practice-start').click();
  await expect(page.locator('#offense-tactics')).toBeVisible();
  await page.locator('#hot-route-receiver').selectOption('1');await page.locator('#hot-route').selectOption('sluggo');
  await expect(page.locator('#tactical-detail')).toContainText('Slant-and-go');
  await page.locator('#hot-route-receiver').selectOption('4');await page.locator('#hot-route').selectOption('out-and-up');
  await page.locator('#hot-route-receiver').selectOption('1');await expect(page.locator('#hot-route')).toHaveValue('sluggo');
  await page.locator('#play-action').click();await expect(page.locator('#play-action')).toHaveAttribute('aria-pressed','true');
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+700));
  await page.getByRole('button',{name:'Snap ball'}).click();await expect(page.locator('#offense-tactics')).toBeHidden();
  await page.keyboard.press('1');await expect(page.locator('#passing-stat')).toHaveText('0 / 0');
  // A play-action throw must remain unavailable until the actual fake ends.
  // Wait for pass controls, advancing bounded animation time; a fixed 800ms
  // advance can stop before the fake resolves on a slow renderer.
  for(let elapsed=0;elapsed<2000&&!(await page.locator('#passing').isVisible());elapsed+=50)await page.clock.runFor(50);
  await expect(page.locator('#passing')).toBeVisible();
  await page.keyboard.press('1');await expect(page.locator('#passing-stat')).toHaveText(/^[01] \/ 1$/);
  await page.clock.resume();
  await page.locator('#training-nav').click();await page.locator('#practice-defense-start').click();
  await expect(page.locator('#defense-tactics')).toBeVisible();
  await page.getByRole('button',{name:/Cover Two/}).click();await page.locator('#defense-disguise').selectOption('show-blitz');
  await expect(page.locator('#disguise-detail')).toContainText('Show pressure');
  await page.getByRole('button',{name:'Start defense'}).click();await expect(page.locator('#defense-tactics')).toBeHidden();
  expect(errors).toEqual([]);
});

test('weekly player development is persisted, cannot be awarded twice, and resets after simulation',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await page.getByRole('button',{name:'Season',exact:true}).click();await page.getByRole('button',{name:'Start season'}).click();
  await page.locator('#development-panel summary').click();
  await expect(page.locator('#development-panel')).toContainText('Team chemistry 60%');
  await page.locator('#training-focus').selectOption('bonding');await page.locator('#training-submit').click();
  await expect(page.locator('#training-feedback')).toContainText('Completed: Team chemistry');
  await expect(page.locator('#development-panel')).toContainText('Team chemistry 65%');
  await expect(page.locator('#training-submit')).toBeDisabled();
  await page.reload();await page.getByRole('button',{name:'Season',exact:true}).click();await page.locator('#development-panel summary').click();
  await expect(page.locator('#training-submit')).toBeDisabled();await expect(page.locator('#development-panel')).toContainText('Team chemistry 65%');
  await page.getByRole('button',{name:'Simulate week'}).click();
  await expect(page.locator('#season-stage')).toHaveText('WEEK 2 / 21');await expect(page.locator('#training-submit')).toBeEnabled();
  await expect(page.locator('#development-panel')).toContainText(/Team chemistry 6[67]%/);
  expect(errors).toEqual([]);
});
