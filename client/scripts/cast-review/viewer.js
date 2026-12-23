import * as THREE from "three";
import { TurnFigure } from "../../src/scenes/turn-figure.ts";
import { LightRig } from "../../src/scenes/light-rig.ts";
import { SPRITES } from "../../src/scenes/sprite-figure.ts";
import { firstBell } from "../../src/scenes/turn-tors.ts";
import { TurnFigure as Previous } from "previous-cast/turn-figure.ts";
import { LightRig as PriorLights } from "previous-cast/light-rig.ts";
import { firstBell as priorBell } from "previous-cast/turn-tors.ts";

const cast = CAST_DATA;
const el = id => document.getElementById(id);
const buttons = [];
const canvas = el("scene");
const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 20);
const direction = new THREE.Vector3(), center = new THREE.Vector3();
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const pressed = (id, value) => el(id).setAttribute("aria-pressed", String(value));
const pairs = new Map();
let renderer, actor, active, size, model = 1, az = 22, pitch = 16, zoom = false;
let walk = false, pose = false, spin = false, drag, frame, last = 0;
const poseName = { demi:"앉기", pomu:"씨앗 숨기기", tors:"종 들기" };
const shadows = document.createElement("canvas");
shadows.width = shadows.height = 128;
const ctx = shadows.getContext("2d"), gradient = ctx.createRadialGradient(64,64,0,64,64,64);
gradient.addColorStop(0,"#130c25aa"); gradient.addColorStop(1,"#130c2500");
ctx.fillStyle = gradient;
ctx.fillRect(0,0,128,128);
const patch = new THREE.Mesh(new THREE.PlaneGeometry(1,1), new THREE.MeshBasicMaterial({
  map:new THREE.CanvasTexture(shadows), transparent:true, depthWrite:false,
}));
patch.rotation.x = -Math.PI / 2;
scene.add(patch);

function choose(next) {
  if (next !== active) { pose = false; walk = false; }
  active = next;
  const {id, name, reference, portrait} = next;
  const key = Object.keys(SPRITES).find(k => SPRITES[k].file === id);
  if (!key || key === "player") throw Error(id);
  if (motion.matches) walk = false;
  if (actor) {
    scene.remove(actor.object);
    // Recreate the bind pose after motion so neither model keeps a random tail or eyelid phase.
    const lastPair = pairs.get(actor.key);
    if (lastPair.walked && !walk) {
      for (const f of lastPair.pair) f.mesh.geometry.dispose();
      for (const bell of lastPair.bells) bell.geometry.dispose();
      pairs.delete(actor.key);
    }
  }
  if (!pairs.has(key)) {
    const pair = [new Previous(key), new TurnFigure(key)];
    const box = new THREE.Box3();
    for (const figure of pair) {
      figure.holdForChoice();
      box.expandByObject(figure.object, true);
    }
    pairs.set(key, { pair, box, bells: id === "tors" ? [priorBell(), firstBell()] : [] });
  }
  const current = pairs.get(key);
  current.walked = walk;
  const {pair, box, bells} = current;
  actor = pair[model];
  scene.add(actor.object);
  box.getCenter(center);
  size = box.getSize(new THREE.Vector3());
  patch.scale.set(size.x * 1.45, size.z * 1.37, 1);
  patch.position.set(center.x, -.001, center.z);
  el("name").textContent = name;
  buttons.forEach((b,i) => b.setAttribute("aria-pressed", String(cast[i] === next)));
  el("label").textContent = name + " · " + (model ? "새 모델" : "수정 전 모델");
  el("story").textContent = reference
    ? "왼쪽은 12월 16일 대화에 쓰인 그림입니다. 오른쪽은 새 모델을 성소의 빛에서 촬영한 초상입니다."
    : "별도 대사가 없는 유랑 정령은 초상 없이 마을에 나타납니다. 옆으로 돌려 등불과 나선 껍질을 확인해 보세요.";
  if (id === "little-a" || id === "little-b") {
    el("story").textContent = "게임에서 둘의 이름표는 모두 ‘작은 정령’입니다. 여기서는 생김새를 따라 씨앗과 물방울로 구분합니다.";
  }
  el("portraits").hidden = !reference;
  el("old").parentElement.hidden = el("face").parentElement.hidden = !reference;
  if (reference) {
    el("old").src = reference;
    el("old").alt = name + " 이전 초상";
    const empty = pose && next.tucked;
    el("face").src = empty || portrait;
    el("face").alt = name + (empty ? " 빈손 초상" : " 새 초상");
    el("face").nextElementSibling.textContent = empty ? "빈손 초상" : "기본 초상";
  }
  el("pose").hidden = !poseName[id];
  el("pose").textContent = poseName[id] ?? "";
  el("walk").hidden = motion.matches;
  el("walk").textContent = id === "wisp" || id === "little-b" ? "떠다니기" : "걷기";
  for (const [i, figure] of pair.entries()) {
    if (id === "demi") figure.setSeat(pose ? 1 : 0);
    if (id === "tors") figure.present(bells[i], pose);
    if (id === "pomu") figure.seedPose = pose ? "hidden" : "rest";
    figure.play(walk ? "walk" : pose && id === "demi" ? "sit" : "idle");
    figure.holdForChoice();
  }
  pressed("walk",walk); pressed("pose",pose);
  pressed("before",!model); pressed("after",!!model);
  draw();
}

function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h || !actor) return;
  const turn = THREE.MathUtils.degToRad(az), tilt = THREE.MathUtils.degToRad(pitch);
  direction.setFromSphericalCoords(6, Math.PI/2 - tilt, turn);
  const aim = center.clone();
  if (zoom && !walk) aim.y += size.y * .12;
  camera.position.copy(aim).add(direction);
  camera.lookAt(aim);
  const span = Math.max(size.y * 1.25, Math.max(size.x, size.z) * 1.30, Math.hypot(size.x, size.z) * h/w * 1.1);
  // In motion keep the stride in frame, even with the portrait zoom engaged.
  const y = span * (!zoom ? .5 : walk ? .46 : .32);
  camera.top = y; camera.bottom = -y;
  camera.right = y * w / h; camera.left = -camera.right;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  pressed("zoom",zoom); pressed("spin",spin);
  if ((spin || walk) && !frame && !document.hidden) frame = requestAnimationFrame(animate);
}

function animate(time) {
  frame = undefined;
  const dt = Math.min(.05, Math.max(0, (time - last)/1000));
  last = time;
  if (spin) az += 24 * dt;
  if (walk) {
    for (const f of pairs.get(actor.key).pair) {
      f.advanceStride(dt * .58);
      f.update(dt);
    }
  }
  draw();
}
function rotate(x, y) {
  spin = false;
  az = x; pitch = THREE.MathUtils.clamp(y, 3, 66);
  draw();
}
function revealSelection() {
  buttons[cast.indexOf(active)]?.scrollIntoView({block:"nearest",inline:"nearest",container:"nearest"});
}
function select() {
  choose(cast.find(c => c.id === location.hash.slice(1)) ?? cast[0]);
  revealSelection();
}
function start() {
  new LightRig(new THREE.Scene()).setMood("sanctum");
  new PriorLights(new THREE.Scene()).setMood("sanctum");
  for (const person of cast) {
    const button = document.createElement("button");
    button.textContent = person.name;
    const icon = document.createElement(person.portrait ? "img" : "i");
    if (person.portrait) { icon.src = person.portrait; icon.alt = ""; }
    else { icon.textContent = "✧"; icon.setAttribute("aria-hidden", "true"); }
    button.prepend(icon);
    button.onclick = () => { location.hash = person.id; };
    document.querySelector("nav").append(button);
    buttons.push(button);
  }
  renderer = new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const resize = () => { renderer.setSize(canvas.clientWidth, canvas.clientHeight, false); draw(); };
  new ResizeObserver(resize).observe(canvas);
  new ResizeObserver(revealSelection).observe(document.querySelector("nav"));
  resize();
  el("before").onclick = () => { model = 0; choose(active); };
  el("after").onclick = () => { model = 1; choose(active); };
  el("portraits").onclick = () => document.querySelector(".references").scrollIntoView({block:"nearest"});
  el("front").onclick = () => { zoom = false; rotate(0,13); };
  el("field").onclick = () => { zoom = false; rotate(45,35); };
  el("zoom").onclick = () => { zoom = !zoom; draw(); };
  el("spin").onclick = () => { spin = !spin; draw(); };
  el("walk").onclick = () => { walk = !walk; pose = false; choose(active); };
  el("pose").onclick = () => { pose = !pose; walk = false; choose(active); };
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    drag = [az, pitch, e.clientX, e.clientY];
    spin = false;
    draw();
  };
  canvas.onlostpointercapture = () => { drag = undefined; };
  canvas.onpointermove = e => {
    if (drag) rotate(drag[0] - .55*(e.clientX-drag[2]), drag[1] + .36*(e.clientY-drag[3]));
  };
  canvas.onkeydown = e => {
    const delta = { ArrowLeft:[-15,0],ArrowRight:[15,0],ArrowUp:[0,6],ArrowDown:[0,-6] }[e.key];
    if (delta) { e.preventDefault(); rotate(az + delta[0], pitch + delta[1]); }
  };
  motion.addEventListener("change", () => { spin = false; choose(active); });
  window.addEventListener("hashchange",select);
  document.addEventListener("visibilitychange",draw);
  select();
}
try { start(); } catch (error) {
  el("notice").hidden = false;
  el("notice").textContent = "모델을 열 수 없습니다. WebGL 2가 켜진 브라우저에서 다시 열어 주세요.";
  throw error;
}
