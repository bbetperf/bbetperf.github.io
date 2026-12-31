// Coordinates are fractions of the available travel. Width is a percentage.
const layout = {
  copybuttonpaste: [0.07, 0.02, 37],
  copybuttonpasteframe: [1, 0.56, 46],
  copypaste: [0.96, 0.98, 25],
  copypasteframe: [0, 0.65, 35],
  cursorDefault: [0.52, 0.03, 11],
  cursorElement: [0.91, 0.01, 23],
  cursorpreshortcut: [1, 0.26, 16],
  cursorShortcut: [0.04, 0.98, 21],
  elementInsert: [0, 0.36, 23],
};

// Leave the narrow reading column clear until a piece is moved.
const compact = {
  copybuttonpaste: [0, 0.01],
  cursorDefault: [0.51, 0.01],
  cursorElement: [0.97, 0.01],
  cursorpreshortcut: [0.65, 0.13],
  cursorShortcut: [0.99, 0.15],
  copybuttonpasteframe: [0, 0.89],
  copypasteframe: [1, 0.89],
  copypaste: [0.09, 0.98],
  elementInsert: [0.77, 0.99],
};

export function mount(board, files) {
  const controller = new AbortController();
  const resize = new ResizeObserver(() => positions.forEach(move => move()));
  const positions = [];
  resize.observe(board);
  let layer = 0;

  files.forEach(async (name, i) => {
    const src = "/sandbox/" + encodeURIComponent(name);
    const stem = name.slice(0, name.lastIndexOf("."));
    let media;
    if (/\.obj$/i.test(name)) {
      try {
        const response = await fetch(src, {signal:controller.signal});
        if (!response.ok) throw Error();
        media = model(await response.text());
      } catch {
        if (!controller.signal.aborted) console.warn("Cannot render", name);
        return;
      }
    } else if (/\.mp4$/i.test(name)) {
      media = document.createElement("video");
      media.muted = media.loop = media.playsInline = true;
      media.autoplay = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      media.src = src;
    } else {
      media = new Image();
      media.alt = stem;
      media.src = src;
    }
    if (controller.signal.aborted) return;
    const item = document.createElement("figure");
    const [startX,startY,width] = Object.hasOwn(layout, stem) ? layout[stem] : [(i*.37)%1,(i*.61)%1,28];
    let x = startX, y = startY, moved = false;
    item.style.width = `min(${width}%, ${width * 7}px)`;
    item.style.setProperty("--delay", -i*1.37 + "s");
    item.tabIndex = 0;
    item.setAttribute("aria-label", stem + ". Use arrow keys to move.");
    item.append(media);
    board.append(item);

    function move(dx = 0, dy = 0) {
      if (!moved) {
        const narrow = board.clientWidth < 1024 && Object.hasOwn(compact, stem);
        [x, y] = narrow ? compact[stem] : [startX, startY];
      }
      if (dx || dy) moved = true;
      const w = Math.max(1, board.clientWidth - item.offsetWidth - 12);
      const h = Math.max(1, board.clientHeight - item.offsetHeight - 24);
      x = Math.min(1, Math.max(0, x + dx/w));
      y = Math.min(1, Math.max(0, y + dy/h));
      item.style.left = 6 + x*w + "px";
      item.style.top = 12 + y*h + "px";
    }
    positions.push(move);
    resize.observe(item);
    move();

    function toggle() {
      if (media instanceof HTMLVideoElement) {
        if (media.paused) media.play().catch(() => {});
        else media.pause();
      }
    }
    let drag;
    item.onpointerdown = e => {
      if (drag || e.button !== 0) return;
      item.style.zIndex = ++layer;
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
    item.onpointerup = e => {
      if (drag?.id === e.pointerId && drag.distance < 5) toggle();
    };
    item.onlostpointercapture = e => { if (drag?.id === e.pointerId) drag = null; };
    item.onkeydown = e => {
      const step = {ArrowLeft:[-10,0], ArrowRight:[10,0], ArrowUp:[0,-10], ArrowDown:[0,10]}[e.key];
      if (step) move(...step);
      else if (e.key === " " || e.key === "Enter") toggle();
      else return;
      item.style.zIndex = ++layer;
      e.preventDefault();
    };
  });
  return () => {
    controller.abort();
    resize.disconnect();
    board.replaceChildren();
  };
}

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

