/** Prints which GPU backend headless Chrome uses for WebGL. Usage: npx tsx tools/perf/gl-info.ts [uncapped] */
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true,args:process.argv[2]?['--disable-gpu-vsync','--disable-frame-rate-limit']:[]}),page=await browser.newPage();
await page.goto('about:blank');
console.log(await page.evaluate(`(()=>{const gl=document.createElement('canvas').getContext('webgl2');const e=gl.getExtension('WEBGL_debug_renderer_info');return {renderer:gl.getParameter(e.UNMASKED_RENDERER_WEBGL),vendor:gl.getParameter(e.UNMASKED_VENDOR_WEBGL),timer:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),samples:gl.getParameter(gl.MAX_SAMPLES)}})()`));
await browser.close();
