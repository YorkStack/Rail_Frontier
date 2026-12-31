import {translateSource} from '../i18n/index.js';
import {visibleConnectionLabels,type LabelBox} from './rail-connections.js';
import { setAttribute, setText, setHtml } from '../i18n/dom.js';
import {RouteDraftHistory,emptyRouteDraft,type RouteDraft,type PlanningDraft} from '../rail/planning-draft.js';
import type {CubicCurve} from '../domain/model.js';
import type { Vec3 } from '../domain/model.js';
import { horizontalDistance, simplifyWishPath } from '../rail/wish-path.js';

export type {RouteDraft} from '../rail/planning-draft.js';
export interface RouteConnection {point: Vec3;label: string;station?:boolean;}
interface Adapter {
  canvas: HTMLCanvasElement;overlay: HTMLElement;enabled: () => boolean;
  pick: (x: number, y: number) => Vec3 | null;surface: (x: number, z: number) => number;project: (p: Vec3) => {x: number;y: number;visible: boolean;front?: boolean;};
  /** Moves the camera so that these places are in view. */
  reveal?: (points: Vec3[]) => void;
  /** Places the player should know about while planning, such as towns still without a station. A click runs `act`. */
  places?: () => {point: Vec3;label: string;act: () => void;}[];
  ports: () => RouteConnection[];proposal: () => {points: Vec3[];kind: string;}[];pan: (active: boolean) => void;lock: (value: boolean) => void;
  connectionName: (point: Vec3) => string;
  /** A place on an open line near `point` where a branch may start or end, or why not. Null away from track. */
  lineSnap?: (point: Vec3, from: Vec3 | null) => {point: Vec3;ok: boolean;message: string;} | null;changed: (draft: RouteDraft, busy: boolean) => void;notice: (message: string) => void;
}
/** One gesture owner: clicking and drawing extend the same sketch, without camera movement. */
export class RoutePlannerController {
  private readonly history = new RouteDraftHistory();
  get draft(){return this.history.current;}
  set draft(value:RouteDraft){this.history.current=value;}
  private gesture: {id: number;before: RouteDraft;index: number | null;lastX: number;lastY: number;} | null = null;
  private frame = 0;private space = false;private pendingBusy=false;
  private keyboardGesture:{before:RouteDraft;index:number;keys:Set<string>}|null=null;
  private cursor: {x: number;y: number;point: Vec3 | null;port: RouteConnection | null;segment: number | null;line: {point: Vec3;ok: boolean;message: string;} | null;} | null = null;
  constructor(private readonly a: Adapter) {
    window.addEventListener('pointerdown', this.down, true);window.addEventListener('pointermove', this.move, true);window.addEventListener('pointerup', this.up, true);window.addEventListener('pointercancel', this.cancelEvent, true);window.addEventListener('blur', this.blur);window.addEventListener('keydown', this.key, true);window.addEventListener('keyup', this.keyUp, true);window.addEventListener('focusout',this.focusOut,true);
    a.canvas.addEventListener('click', this.click, true);a.canvas.addEventListener('wheel', this.wheel, { capture: true, passive: false });this.frame = requestAnimationFrame(this.paint);
  }
  get canUndo() {return this.history.past.length > 0;}get canRedo() {return this.history.future.length > 0;}get busy() {return this.gesture !== null||this.keyboardGesture!==null;}
  private emit(busy = false) {this.pendingBusy=false;this.a.changed(structuredClone(this.draft), busy);}
  private save(before:RouteDraft) {
    if(JSON.stringify(before.points)!==JSON.stringify(this.draft.points)||before.complete!==this.draft.complete)this.draft.design=null;
    this.history.record(before);
  }
  snapshot():PlanningDraft|null {const saved=this.history.snapshot();const before=this.gesture?.before??this.keyboardGesture?.before;if(saved&&before)saved.current=structuredClone(before);return saved;}
  restore(saved:PlanningDraft|null) {this.cancel();this.history.restore(saved);this.cursor=null;}
  chooseDesign(curves:CubicCurve[]|null,record=true) {const before=structuredClone(this.draft);this.draft.design=structuredClone(curves);if(record)this.history.record(before);}
  setStandard(trackClassId:string) {this.cancel();const before=structuredClone(this.draft);this.draft.trackClassId=trackClassId;this.draft.design=null;this.history.record(before);this.emit();}
  clear() {this.cancel();const before=structuredClone(this.draft);this.draft={...emptyRouteDraft(),trackClassId:before.trackClassId};this.history.record(before);this.emit();}
  reset() {this.cancel();this.history.restore(null);this.cursor=null;}
  undo() {if(this.keyboardGesture){this.cancel();return;}this.cancel();if(this.history.undo())this.emit();}
  redo() {this.cancel();if(this.history.redo())this.emit();}
  private editableMidpoint() {if (this.draft.complete && this.draft.points.length === 2) {const [a, b] = this.draft.points as [Vec3, Vec3],x = (a.x + b.x) / 2,z = (a.z + b.z) / 2;this.draft.points.splice(1, 0, { x, z, y: this.a.surface(x, z) });}}
  connect(point: Vec3) {if (this.draft.complete) return;const before = structuredClone(this.draft);if (!this.draft.points.length) this.draft.points.push({ ...point });else if (horizontalDistance(point, this.draft.points[0]!) > 10) {this.draft.points.push({ ...point });this.draft.complete = true;} else return;this.editableMidpoint();this.save(before);this.emit();}
  /** Replaces the draft with a finished sketch from one rail end to another, as one undo step. */
  sketch(points:readonly Vec3[]) {if(points.length<2||points.length>64||horizontalDistance(points[0]!,points.at(-1)!)<=10)return;this.cancel();const before=structuredClone(this.draft);this.draft.points=points.map(point=>({...point}));this.draft.complete=true;this.editableMidpoint();this.save(before);this.emit();}
  focusPoint(index:number) {
    this.a.overlay.querySelector<HTMLButtonElement>(`[data-route-handle="${index}"]`)?.focus({preventScroll:true});
  }
  private snap(x: number, y: number): RouteConnection | null {
    let best: RouteConnection | null = null,distance = 42;
    for (const port of this.a.ports()) {const screen = this.a.project(port.point),d = Math.hypot(screen.x - x, screen.y - y);if (screen.visible && d < distance) {best = port;distance = d;}}
    return best;
  }
  /** Screen-space tolerance keeps grabbing the line equally easy at every zoom level. */
  private segmentAt(x: number, y: number): number | null {
    let best: number | null = null,distance = 12;
    const screens = this.draft.points.map((p) => this.a.project(p));
    for (let i = 1; i < screens.length; i++) {
      const a = screens[i - 1]!,b = screens[i]!;if (!a.visible || !b.visible) continue;
      const dx = b.x - a.x,dy = b.y - a.y,t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
      if (d < distance) {best = i;distance = d;}
    }return best;
  }
  private onMap(target: EventTarget | null) {return target instanceof Element && (target === this.a.canvas || Boolean(target.closest('[data-route-handle], [data-route-port]')));}
  private portTarget(e: PointerEvent): RouteConnection | null {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-route-port]') : null;
    return target ? this.a.ports()[Number(target.dataset.routePort)] ?? null : this.snap(e.clientX, e.clientY);
  }
  /** Open line under the pointer; not the line the sketch has just left. */
  private lineAt(point: Vec3 | null) {
    if (!point || this.draft.complete || !this.a.lineSnap) return null;
    const line = this.a.lineSnap(point, this.draft.points.at(-1) ?? null);
    return line && this.draft.points.length && horizontalDistance(line.point, this.draft.points[0]!) < 120 ? null : line;
  }
  private stop(e: Event) {e.preventDefault();e.stopImmediatePropagation();}
  private down = (e: PointerEvent) => {
    if (!this.a.enabled() || e.button !== 0) return;
    const away = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-route-away]') : null;
    if (away) {const port = this.a.ports()[Number(away.dataset.routeAway)];this.stop(e);if (port) this.a.reveal?.([...this.draft.points.slice(0, 1), ...this.draft.points.slice(-1), port.point]);return;}
    const place = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-route-place]') : null;
    if (place) {this.stop(e);this.a.places?.()[Number(place.dataset.routePlace)]?.act();return;}
    if (!this.onMap(e.target)) return;
    if (e.altKey || this.space) {this.a.pan(this.space);return;}
    this.stop(e);if(this.keyboardGesture)this.finishKeyboard();if (this.gesture) {this.cancel();return;}
    const target = e.target as Element,handle = target.closest<HTMLElement>('[data-route-handle]')?.dataset.routeHandle;
    const point = this.a.pick(e.clientX, e.clientY),before = structuredClone(this.draft);let port = this.portTarget(e);
    if (!port && handle === undefined) {const line = this.lineAt(point);if (line?.ok) port = { point: line.point, label: 'Branch on the line' };else if (line && !this.draft.points.length) {this.a.notice(line.message);return;}}
    // The unfinished tip remains a drawing affordance. Interior handles reshape the sketch.
    let index = handle === undefined ? null : Number(handle);
    if (!this.draft.complete && index === this.draft.points.length - 1) index = null;
    if (this.draft.complete && index === null) {
      const segment = this.segmentAt(e.clientX, e.clientY);if (segment === null || !point) return;
      if (this.draft.points.length >= 64) {this.a.notice('Remove a point first (Delete).');return;}
      this.draft.points.splice(segment, 0, point);index = segment;
    } else if (index === null) {
      if (!this.draft.points.length) {
        if (!port) {this.a.notice('Choose a station marked “Start here”.');return;}
        this.draft.points.push({ ...port.point });
      } else if (port) {this.connect(port.point);return;} else
      if (point && horizontalDistance(point, this.draft.points.at(-1)!) > 3) this.draft.points.push(point);else
      if (!point) return;
    }
    this.a.lock(true);this.gesture = { id: e.pointerId, before, index, lastX: e.clientX, lastY: e.clientY };
    this.a.canvas.setPointerCapture(e.pointerId);this.emit(true);
  };
  private move = (e: PointerEvent) => {
    let picked:Vec3|null|undefined;
    if (this.a.enabled() && this.onMap(e.target) && !e.altKey && !this.space && (e.buttons === 0 || e.buttons === 1)) {
      const port = this.portTarget(e);picked = this.a.pick(e.clientX, e.clientY);
      this.cursor = { x: e.clientX, y: e.clientY, point: picked, port, segment: this.draft.complete ? this.segmentAt(e.clientX, e.clientY) : null, line: port ? null : this.lineAt(picked) };
    } else this.cursor = null;
    const g = this.gesture;if (!g || e.pointerId !== g.id) return;this.stop(e);
    if (Math.hypot(e.clientX - g.lastX, e.clientY - g.lastY) < 4) return;
    const p = picked===undefined?this.a.pick(e.clientX,e.clientY):picked;if (!p) {this.cancel();this.a.notice('Stroke cancelled: outside the terrain.');return;}
    g.lastX = e.clientX;g.lastY = e.clientY;
    if (g.index !== null) this.draft.points[g.index] = p;else
    if (horizontalDistance(p, this.draft.points.at(-1)!) > 3) {
      if(this.draft.points.length>=2048){this.cancel();this.a.notice('Too many bends. Draw a simpler route.');return;}
      this.draft.points.push(p);
    }
    // Keep all accepted stroke samples; only coalesce the adapter/DOM work.
    this.pendingBusy=true;
  };
  private up = (e: PointerEvent) => {const g = this.gesture;if (!g || e.pointerId !== g.id) return;this.stop(e);let port = this.snap(e.clientX, e.clientY);
    if (!port && g.index === null && this.draft.points.length > 1) {const line = this.lineAt(this.a.pick(e.clientX, e.clientY));if (line?.ok) port = { point: line.point, label: 'Branch on the line' };}
    if (g.index === null && port && horizontalDistance(port.point, this.draft.points[0]!) > 10) {if (this.draft.points.length > 1 && horizontalDistance(this.draft.points.at(-1)!, port.point) < 35) this.draft.points.pop();this.draft.points.push({ ...port.point });this.draft.complete = true;}
    if (g.index === null) this.draft.points = simplifyWishPath(this.draft.points, 8);this.editableMidpoint();
    if (this.draft.points.length > 64) {this.draft = g.before;this.a.notice('Too many bends. Draw a simpler route.');} else this.save(g.before);
    this.release();this.emit();
  };
  private release() {if (this.gesture && this.a.canvas.hasPointerCapture(this.gesture.id)) this.a.canvas.releasePointerCapture(this.gesture.id);this.gesture = null;this.pendingBusy=false;this.a.lock(false);}
  cancel() {const before=this.gesture?.before??this.keyboardGesture?.before;if(!before)return;this.draft=before;this.keyboardGesture=null;this.release();this.emit();}
  private finishKeyboard() {const edit=this.keyboardGesture;if(!edit)return;this.keyboardGesture=null;this.save(edit.before);this.emit();}
  private focusOut=(event:FocusEvent)=>{if(!this.keyboardGesture)return;const target=event.target instanceof Element?event.target.closest('[data-route-handle]'):null;if(!target)return;if(event.relatedTarget)this.finishKeyboard();else this.cancel();};
  private cancelEvent = () => this.cancel();private blur = () => {this.space = false;this.cursor = null;this.a.pan(false);this.cancel();};
  private click = (e: MouseEvent) => {if (this.a.enabled()) this.stop(e);};
  private wheel = (e: WheelEvent) => {this.cursor = null;if (this.gesture) this.stop(e);};
  private key = (e: KeyboardEvent) => {if (!this.a.enabled() || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === 'Space' && e.target === this.a.canvas) {this.space = true;this.stop(e);return;}
    if (e.code === 'Escape' && this.busy) {this.stop(e);this.cancel();return;}
    if (e.code === 'Escape' && this.draft.points.length && !this.draft.complete) {this.stop(e);this.clear();return;}
    if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') {this.stop(e);e.shiftKey ? this.redo() : this.undo();return;}
    const target = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-route-handle]') : null;if (!target) return;const index = Number(target.dataset.routeHandle),point = this.draft.points[index];if (!point) return;
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) {
      this.stop(e);if(this.gesture)return;
      if(this.keyboardGesture&&this.keyboardGesture.index!==index)this.finishKeyboard();
      if(!this.keyboardGesture)this.keyboardGesture={before:structuredClone(this.draft),index,keys:new Set()};
      this.keyboardGesture.keys.add(e.code);
      const step=e.shiftKey?25:5;point.x+=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0;point.z+=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0;point.y=this.a.surface(point.x,point.z);
      this.emit(true);return;
    }
    if(e.key==='Delete'||e.key==='Backspace') {
      this.stop(e);if(this.gesture)return;this.finishKeyboard();const before=structuredClone(this.draft);this.draft.points.splice(index,1);this.save(before);this.emit();
    }
  };
  private keyUp = (e: KeyboardEvent) => {
    if(e.code==='Space'){this.space=false;this.a.pan(false);}
    if(this.keyboardGesture?.keys.delete(e.code)&&!this.keyboardGesture.keys.size)this.finishKeyboard();
  };

  private paint = () => {
    if(this.pendingBusy&&this.gesture)this.emit(true);
    const root = this.a.overlay;root.hidden = !this.a.enabled();
    if (!root.hidden) {
      const screens = this.draft.points.map((p) => this.a.project(p));let svg = root.querySelector<SVGSVGElement>('svg');
      if (!svg) {setHtml(root, '<svg aria-hidden="true"><path /><g class="route-proposal"></g><g class="route-cursor"><path /></g></svg><div class="route-grips"></div><div class="route-connections"></div><div class="route-away"></div><div class="route-places"></div><div class="route-start-badge"></div><div class="route-end-badge"></div><div class="route-line-snap" hidden></div><div class="route-cursor-hint"></div>');svg = root.querySelector('svg')!;}
      const pathData = (ps: typeof screens) => ps.map((p, i) => `${i && (ps[i - 1]!.front ?? ps[i - 1]!.visible) && (p.front ?? p.visible) ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
      svg.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`);svg.querySelector('path')!.setAttribute('d', pathData(screens));
      const proposal = svg.querySelector('.route-proposal')!,lines = this.a.proposal();while (proposal.children.length > lines.length) proposal.lastElementChild!.remove();while (proposal.children.length < lines.length) proposal.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));[...proposal.children].forEach((path, i) => {const line = lines[i]!;path.setAttribute('d', pathData(line.points.map((p) => this.a.project(p))));path.setAttribute('class', line.kind);});
      const ports = this.a.ports(),connections = root.querySelector<HTMLElement>('.route-connections')!;
      while (connections.children.length > ports.length) connections.lastElementChild!.remove();
      while (connections.children.length < ports.length) {const button = document.createElement('button');button.type = 'button';button.className = 'route-port';setHtml(button, '<span></span>');connections.append(button);}
      const labelBoxes:LabelBox[]=[],labelButtons:HTMLButtonElement[]=[];
      [...connections.children].forEach((node, i) => {const button = node as HTMLButtonElement,port = ports[i]!,screen = this.a.project(port.point),label = `${this.draft.points.length ? 'Finish here' : 'Start here'} · ${translateSource(port.label)}`;
        button.dataset.routePort = String(i);setAttribute(button, 'aria-label', label);setText(button.querySelector('span')!, label);button.hidden = !screen.visible || this.draft.complete;button.classList.toggle('snap-ready', Boolean(this.cursor?.port && horizontalDistance(this.cursor.port.point, port.point) < 1));button.style.transform = `translate(${screen.x - 22}px,${screen.y - 22}px)`;button.onclick = (e) => {if (e.detail === 0) this.connect(port.point);};
        if(!button.hidden){const span=button.querySelector('span')!,width=span.offsetWidth,height=span.offsetHeight,left=Math.max(8,Math.min(screen.x+15,innerWidth-width-8)),top=Math.max(8,Math.min(screen.y-22,innerHeight-height-8));span.style.left=`${left-screen.x+22}px`;span.style.top=`${top-screen.y+22}px`;labelButtons.push(button);labelBoxes.push({x:left,y:top,width,height,priority:button===document.activeElement?3:button.classList.contains('snap-ready')?2:port.station?1:0});}
      });
      // A station outside the window gets a chip at the window edge that points to it; a click brings it into view.
      const awayRoot = root.querySelector<HTMLElement>('.route-away')!,panel = document.querySelector<HTMLElement>('#planner'),panelLeft = panel && !panel.hidden && panel.offsetWidth ? panel.getBoundingClientRect().left : innerWidth;
      const box = { left: 24, top: 84, right: Math.max(320, Math.min(innerWidth, panelLeft) - 24), bottom: innerHeight - 200 },cx = (box.left + box.right) / 2,cy = (box.top + box.bottom) / 2;
      const away = this.draft.complete ? [] : ports.map((port, i) => ({ port, i, screen: this.a.project(port.point) })).filter((item) => item.port.station && (!item.screen.visible || item.screen.x < box.left || item.screen.x > box.right || item.screen.y < box.top - 30 || item.screen.y > box.bottom));
      while (awayRoot.children.length > away.length) awayRoot.lastElementChild!.remove();
      while (awayRoot.children.length < away.length) {const button = document.createElement('button');button.type = 'button';button.className = 'route-away-chip';setHtml(button, '<i aria-hidden="true">➜</i><span></span>');awayRoot.append(button);}
      const chips: {left: number;top: number;width: number;}[] = [];
      [...awayRoot.children].forEach((node, n) => {const button = node as HTMLButtonElement,{ port, i, screen } = away[n]!,behind = screen.front === false;
        let dx = (screen.x - cx) * (behind ? -1 : 1),dy = (screen.y - cy) * (behind ? -1 : 1);if (behind || !Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 1) {dx = Number.isFinite(dx) && dx ? dx : 0;dy = behind ? Math.abs(dy) + innerHeight : dy || 1;}
        const scale = Math.min((dx > 0 ? box.right - cx : cx - box.left) / Math.max(1e-6, Math.abs(dx)), (dy > 0 ? box.bottom - cy : cy - box.top) / Math.max(1e-6, Math.abs(dy))),x = cx + dx * scale,y = cy + dy * scale;
        const label = `${this.draft.points.length ? 'Finish here' : 'Start here'} · ${translateSource(port.label)}`;button.dataset.routeAway = String(i);setAttribute(button, 'aria-label', label);setText(button.querySelector('span')!, label);
        button.querySelector<HTMLElement>('i')!.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;const width = button.offsetWidth,height = button.offsetHeight;
        const left = Math.max(box.left, Math.min(x - width / 2, box.right - width));let top = Math.max(box.top, Math.min(y - height / 2, box.bottom - height));
        // Chips that point the same way are stacked instead of covering each other.
        const down = top < cy ? 1 : -1;for (let tries = 0; tries < chips.length + 1; tries++) {const hit = chips.find((c) => left < c.left + c.width && c.left < left + width && top < c.top + height + 6 && c.top < top + height + 6);if (!hit) break;top = hit.top + down * (height + 6);}chips.push({ left, top, width });
        button.style.transform = `translate(${left}px,${top}px)`;
        button.onclick = (e) => {if (e.detail === 0) this.a.reveal?.([...this.draft.points.slice(0, 1), ...this.draft.points.slice(-1), port.point]);};});
      // Towns without a station: a sign at the town, or at the window edge with an arrow when it is out of view.
      const placeRoot = root.querySelector<HTMLElement>('.route-places')!,places = this.a.places?.() ?? [];
      while (placeRoot.children.length > places.length) placeRoot.lastElementChild!.remove();
      while (placeRoot.children.length < places.length) {const button = document.createElement('button');button.type = 'button';button.className = 'route-place';setHtml(button, '<i aria-hidden="true">➜</i><span></span>');placeRoot.append(button);}
      [...placeRoot.children].forEach((node, n) => {const button = node as HTMLButtonElement,item = places[n]!,screen = this.a.project(item.point),inView = screen.visible && screen.x >= box.left && screen.x <= box.right && screen.y >= box.top && screen.y <= box.bottom;
        button.dataset.routePlace = String(n);setAttribute(button, 'aria-label', item.label);setText(button.querySelector('span')!, item.label);button.classList.toggle('in-view', inView);button.onclick = (e) => {if (e.detail === 0) item.act();};
        const width = button.offsetWidth,height = button.offsetHeight,arrow = button.querySelector<HTMLElement>('i')!;let left: number,top: number;
        if (inView) {left = screen.x - width / 2;top = screen.y - height - 14;arrow.style.transform = 'rotate(90deg)';}
        else {const behind = screen.front === false;let dx = (screen.x - cx) * (behind ? -1 : 1),dy = (screen.y - cy) * (behind ? -1 : 1);if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 1) {dx = 0;dy = 1;}
          const scale = Math.min((dx > 0 ? box.right - cx : cx - box.left) / Math.max(1e-6, Math.abs(dx)), (dy > 0 ? box.bottom - cy : cy - box.top) / Math.max(1e-6, Math.abs(dy)));left = cx + dx * scale - width / 2;top = cy + dy * scale - height / 2;arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;}
        left = Math.max(box.left, Math.min(left, box.right - width));top = Math.max(box.top, Math.min(top, box.bottom - height));
        // A sign for a place out of view stays on the edge it points across: signs that meet there line up along the edge, never into the picture.
        const onRow = !inView && (top <= box.top + 1 || top >= box.bottom - height - 1),overlaps = (c: {left: number;top: number;width: number;}) => left < c.left + c.width + 8 && c.left < left + width + 8 && top < c.top + height + 6 && c.top < top + height + 6;
        for (let tries = 0; tries < chips.length + 1; tries++) {const hit = chips.find(overlaps);if (!hit) break;
          if (onRow) {const right = hit.left + hit.width + 8;left = right + width <= box.right ? right : Math.max(box.left, hit.left - width - 8);}
          else top = hit.top + (top < cy ? 1 : -1) * (height + 6);}
        chips.push({ left, top, width });button.classList.toggle('at-edge', !inView);
        button.style.transform = `translate(${left}px,${top}px)`;});
      const visibleLabels=visibleConnectionLabels(labelBoxes);labelButtons.forEach((button,index)=>button.classList.toggle('label-collapsed',!visibleLabels.has(index)));
      const grips = root.querySelector<HTMLElement>('.route-grips')!,count = Math.max(0, screens.length - 1 - (this.draft.complete ? 1 : 0));while (grips.children.length > count) grips.lastElementChild!.remove();while (grips.children.length < count) {const button = document.createElement('button');button.type = 'button';button.className = 'route-handle';grips.append(button);}
      [...grips.children].forEach((el, i) => {const button = el as HTMLButtonElement,p = screens[i + 1]!;button.dataset.routeHandle = String(i + 1);setAttribute(button, 'aria-label', `Route point ${i + 1}, drag or use arrow keys`);button.hidden = !p.visible;button.style.transform = `translate(${p.x - 22}px,${p.y - 22}px)`;});
      const start = root.querySelector<HTMLElement>('.route-start-badge')!;start.hidden = !screens[0]?.visible;setText(start, screens[0] ? `${'Start'} · ${translateSource(this.a.connectionName(this.draft.points[0]!))}` : '');if (screens[0]) start.style.transform = `translate(${screens[0].x}px,${screens[0].y}px)`;
      const end = root.querySelector<HTMLElement>('.route-end-badge')!,last = screens.at(-1);end.hidden = !this.draft.complete || !last?.visible;if (last && this.draft.complete) {setText(end, `${'To'} · ${translateSource(this.a.connectionName(this.draft.points.at(-1)!))}`);end.style.transform = `translate(${last.x}px,${last.y}px)`;}
      const c = this.cursor,tip = screens.at(-1),ghost = svg.querySelector('.route-cursor path')!,hint = root.querySelector<HTMLElement>('.route-cursor-hint')!;
      ghost.setAttribute('d', c?.point && tip?.visible && !this.draft.complete && !this.gesture ? pathData([tip, this.a.project(c.port?.point ?? (c.line?.ok ? c.line.point : c.point))]) : '');
      const lineMark = root.querySelector<HTMLElement>('.route-line-snap')!,line = c?.line && !this.gesture?.index ? c.line : null,lineScreen = line ? this.a.project(line.point) : null;
      lineMark.hidden = !lineScreen?.visible;lineMark.classList.toggle('invalid', Boolean(line && !line.ok));if (lineScreen) lineMark.style.transform = `translate(${lineScreen.x}px,${lineScreen.y}px) rotate(45deg)`;
      const text = line ? line.message : c?.port && !this.draft.complete ? this.draft.points.length ? 'Release or click to connect' : 'Click or start drawing' : c?.segment !== null && this.draft.complete ? 'Drag here to reshape' : this.draft.points.length && !this.draft.complete ? 'Click or drag to continue' : '';
      hint.hidden = !c || !text || Boolean(this.gesture?.index !== null && this.gesture);setText(hint, text);
      if (c) hint.style.transform = `translate(${Math.min(c.x + 18, innerWidth - 290)}px,${Math.min(c.y + 26, innerHeight - 55)}px)`;
      this.a.canvas.style.cursor = this.gesture ? 'grabbing' : this.draft.complete ? c?.segment !== null && c ? 'grab' : 'default' : 'crosshair';
    } else {this.a.canvas.style.cursor = '';this.cursor = null;}
    this.frame = requestAnimationFrame(this.paint);
  };
  dispose() {this.keyboardGesture=null;this.release();cancelAnimationFrame(this.frame);window.removeEventListener('pointerdown', this.down, true);window.removeEventListener('pointermove', this.move, true);window.removeEventListener('pointerup', this.up, true);window.removeEventListener('pointercancel', this.cancelEvent, true);window.removeEventListener('blur', this.blur);window.removeEventListener('keydown', this.key, true);window.removeEventListener('keyup', this.keyUp, true);window.removeEventListener('focusout',this.focusOut,true);this.a.canvas.removeEventListener('click', this.click, true);this.a.canvas.removeEventListener('wheel', this.wheel, true);this.a.overlay.replaceChildren();this.a.canvas.style.cursor = '';}
}
