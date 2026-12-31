const board = document.querySelector("main");
const input = document.querySelector("input");
const removeButton = document.querySelector("#remove");
const pause = document.querySelector("#pause");
let selected, timer, layer = 0;

function notify(message) {
  const notice = document.querySelector("#notice");
  notice.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => notice.textContent = "", 4000);
}

function select(item) {
  selected = item;
  removeButton.hidden = !item;
  document.querySelector("#hint").hidden = !!item;
  if (item) item.style.zIndex = ++layer;
}

function discard(item) {
  if (selected === item) select(null);
  const media = item.firstElementChild;
  if (media.src) URL.revokeObjectURL(media.src);
  if (media instanceof HTMLVideoElement) media.pause();
  item.remove();
}

removeButton.onclick = () => discard(selected);
board.onpointerdown = e => { if (e.target === board) select(null); };

function motion(paused) {
  board.classList.toggle("paused", paused);
  pause.textContent = paused ? "Resume motion" : "Pause motion";
}
motion(matchMedia("(prefers-reduced-motion: reduce)").matches);
pause.onclick = () => motion(!board.classList.contains("paused"));

function place(media, name, x, y) {
  const item = document.createElement("figure");
  item.tabIndex = 0;
  item.setAttribute("aria-label", name + ". Arrow keys to move, Delete to remove.");
  item.style.setProperty("--delay", -Math.random()*6 + "s");
  item.append(media);
  board.append(item);
  const clamp = n => Math.min(1, Math.max(0, n));
  function move(dx = 0, dy = 0) {
    const w = Math.max(1, board.clientWidth - item.offsetWidth - 32);
    const h = Math.max(1, board.clientHeight - item.offsetHeight - 32);
    x = clamp(x + dx/w);
    y = clamp(y + dy/h);
    item.style.left = 16 + x*w + "px";
    item.style.top = 16 + y*h + "px";
  }
  move();
  item.move = move;
  item.onfocus = () => select(item);
  let drag;
  item.onpointerdown = e => {
    if (drag || e.button !== 0) return;
    item.focus({preventScroll:true});
    if (selected !== item) select(item);
    item.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, distance:0};
  };
  item.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.distance += Math.hypot(dx, dy);
    move(dx, dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  function toggleVideo() {
    if (!(media instanceof HTMLVideoElement)) return;
    if (media.paused) media.play().catch(() => notify("Cannot play this video."));
    else media.pause();
  }
  item.onpointerup = e => {
    if (drag?.id === e.pointerId && drag.distance < 5) toggleVideo();
  };
  item.onlostpointercapture = e => { if (drag?.id === e.pointerId) drag = null; };
  item.onkeydown = e => {
    const step = {ArrowLeft:[-10,0], ArrowRight:[10,0], ArrowUp:[0,-10], ArrowDown:[0,10]}[e.key];
    if (step) move(...step);
    else if (e.key === "Delete" || e.key === "Backspace") discard(item);
    else if (e.key === " " || e.key === "Enter") toggleVideo();
    else return;
    e.preventDefault();
  };
}
new ResizeObserver(() => board.querySelectorAll("figure").forEach(item => item.move())).observe(board);

// Render a fixed isometric preview of OBJ geometry without external materials.
function model(source) {
  const vertices = [], faces = [];
  for (const line of source.split(/\r?\n/)) {
    const [type,...fields] = line.split("#")[0].trim().split(/\s+/);
    if (type === "v") {
      const [x,y,z] = fields.map(Number);
      if (![x,y,z].every(Number.isFinite)) throw Error();
      const depth = .6*x + .8*z;
      vertices.push([.8*x-.6*z, -.92*y+.39*depth, .39*y+.92*depth]);
    } else if (type === "f" && fields.length >= 3) {
      faces.push(fields.map(field => {
        const i = Number(field.split("/")[0]);
        return i < 0 ? vertices.length+i : i-1;
      }));
    }
  }
  if (!faces.length) throw Error();
  const bounds = [0,1].map(i => {
    let min = Infinity, max = -Infinity;
    for (const v of vertices) { min = Math.min(min,v[i]); max = Math.max(max,v[i]); }
    return {center:(min+max)/2, size:max-min};
  });
  const scale = 450/Math.max(...bounds.map(b => b.size));
  if (!Number.isFinite(scale)) throw Error();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const polygons = faces.map(face => {
    const points = face.map(i => vertices[i]);
    return {points, depth:points.reduce((s,p) => s+p[2],0)/points.length};
  });
  for (const {points} of polygons.sort((a,b) => a.depth-b.depth)) {
    const [a,b,c] = points;
    const [u,v,w] = b.map((n,i) => n-a[i]);
    const [r,s,t] = c.map((n,i) => n-a[i]);
    const x = v*t-w*s, y = w*r-u*t, z = u*s-v*r;
    const light = Math.abs(-.4*x-.8*y+.44*z)/(Math.hypot(x,y,z)||1);
    ctx.fillStyle = ctx.strokeStyle = 'hsl(230 90% ' + (36+48*light) + '%)';
    ctx.beginPath();
    for (const p of points) ctx.lineTo(256+(p[0]-bounds[0].center)*scale,256+(p[1]-bounds[1].center)*scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  return canvas;
}

async function addFile(file, x, y) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext === "obj") {
    if (file.size > 10_000_000) return notify("Choose an OBJ under 10 MB.");
    try { place(model(await file.text()), file.name, x, y); }
    catch { notify("Cannot read OBJ faces in " + file.name); }
    return;
  }
  if (!["svg","jpg","jpeg","png","mp4"].includes(ext)) return notify("Unsupported file: " + file.name);
  const video = ext === "mp4";
  const media = document.createElement(video ? "video" : "img");
  if (video) {
    media.loop = media.muted = media.playsInline = true;
    media.onloadeddata = () => place(media, file.name, x, y);
  } else {
    media.alt = file.name;
    media.onload = () => place(media, file.name, x, y);
  }
  media.onerror = () => {
    if (media.parentElement) discard(media.parentElement);
    else URL.revokeObjectURL(media.src);
    notify("Cannot display " + file.name);
  };
  media.src = URL.createObjectURL(file);
}

function addFiles(files, x = Math.random(), y = Math.random()) {
  Array.from(files).forEach((file,i) => addFile(file, (x+i*.38)%1, (y+i*.61)%1));
}
document.querySelector("#add").onclick = () => input.click();
input.onchange = () => { addFiles(input.files); input.value = ""; };
window.ondragover = e => { e.preventDefault(); board.classList.add("over"); };
window.ondragleave = e => { if (!e.relatedTarget) board.classList.remove("over"); };
window.ondrop = e => {
  e.preventDefault();
  board.classList.remove("over");
  const rect = board.getBoundingClientRect();
  addFiles(e.dataTransfer.files, e.clientX/rect.width, Math.max(0,Math.min(.999,(e.clientY-rect.top)/rect.height)));
};

// Starter artwork
function icon(name, x, y, shapes) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 160 160");
  svg.innerHTML = shapes;
  place(svg, name, x, y);
}
icon("Sunburst", .12, .09, Array.from({length:14}, (_,i) =>
  '<rect x="72" y="5" width="16" height="80" rx="5" fill="#ff5629" transform="rotate('+i*360/14+' 80 80)"/>'
).join(""));
icon("Orbit", .87, .14, Array.from({length:9}, (_,i) =>
  '<ellipse cx="80" cy="80" rx="74" ry="29" fill="none" stroke="#212120" stroke-width="3" transform="rotate('+i*20+' 80 80)"/>'
).join(""));
icon("Flower", .77, .92, Array.from({length:6}, (_,i) =>
  '<circle cx="80" cy="38" r="31" fill="#ffacd7" transform="rotate('+i*60+' 80 80)"/>'
).join("")+'<circle cx="80" cy="80" r="17" fill="#442219"/>');
place(model(`v 0 1 0
v 1 0 0
v 0 0 1
v -1 0 0
v 0 0 -1
v 0 -1 0
f 1 2 3
f 1 3 4
f 1 4 5
f 1 5 2
f 6 3 2
f 6 4 3
f 6 5 4
f 6 2 5`), "Octahedron", .22, .86);
