"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";
import styles from "./floating-images.module.css";

type Asset = { src: string; name: string };

export default function FloatingImages({ images }: { images: Asset[] }) {
  const front = useRef(0);
  const layer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = layer.current!;
    const column = root.closest("[data-content-page]")!.firstElementChild!;
    const panels = Array.from(column.querySelectorAll('[data-slot="accordion"], [data-slot="tabs"]'));
    let width = -1;
    let baseline: number[] = [];

    const observer = new ResizeObserver(() => {
      const top = root.getBoundingClientRect().top;
      const rects = panels.map(panel => panel.getBoundingClientRect());
      const bottoms = rects.map(rect => rect.bottom - top);
      // Keep the scatter stable while expanding panels push later content down.
      if (root.clientWidth !== width) {
        width = root.clientWidth;
        baseline = bottoms;
        arrange(root, column, rects);
      }
      bottoms.forEach((bottom, index) => {
        root.style.setProperty(`--shift-${index}`, bottom - baseline[index] + "px");
      });
    });
    panels.forEach(panel => observer.observe(panel));
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={layer} className={styles.layer}>
      {images.map((image, index) => (
        <FloatingImage key={image.src} image={image} index={index}
          raise={(node) => { node.style.zIndex = String(++front.current); }} />
      ))}
    </div>
  );
}

function FloatingImage({ image, index, raise }: {
  image: Asset;
  index: number;
  raise: (node: HTMLElement) => void;
}) {
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  function move(node: HTMLElement, x: number, y: number) {
    node.dataset.moved = "true";
    const percent = (value: number, limit: number) =>
      Math.min(100, Math.max(0, 100 * value / Math.max(1, limit))) + "%";
    node.style.setProperty("--x", percent(x, document.documentElement.clientWidth - node.offsetWidth));
    node.style.setProperty("--y", percent(y, document.documentElement.clientHeight - node.offsetHeight));
  }

  return (
    <div
      role="group"
      aria-label={`Move ${image.name} by dragging or using arrow keys`}
      tabIndex={0}
      className={styles.asset}
      style={{
        animationDelay: `-${index * 2}s`,
      } as React.CSSProperties}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        const node = event.currentTarget;
        const rect = node.getBoundingClientRect();
        drag.current = { id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top };
        node.setPointerCapture(event.pointerId);
        raise(node);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.id === event.pointerId)
          move(event.currentTarget, event.clientX - start.x, event.clientY - start.y);
      }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={(event) => {
        const delta = new Map([
          ["ArrowLeft", [-1, 0]], ["ArrowRight", [1, 0]],
          ["ArrowUp", [0, -1]], ["ArrowDown", [0, 1]],
        ]).get(event.key);
        if (!delta) return;
        event.preventDefault();
        const node = event.currentTarget;
        const rect = node.getBoundingClientRect();
        raise(node);
        move(node, rect.left + delta[0] * 12, rect.top + delta[1] * 12);
      }}
    >
      {/\.svg$/i.test(image.src) ? (
        <span
          className={`${styles.icon} text-primary/10`}
          aria-hidden="true"
          style={{ maskImage: `url("${image.src}")` }}
        />
      ) : (
        <Image src={image.src} alt={image.name} fill draggable={false} className="object-contain" />
      )}
    </div>
  );
}

// Replay the same sequence on every visit and resize.
function arrange(layer: HTMLElement, column: Element, panels: DOMRect[]) {
  let seed = 937;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }

  const width = layer.clientWidth;
  const height = layer.clientHeight;

  const bounds = layer.getBoundingClientRect();
  const textRects = Array.from(column.querySelectorAll("button, a, [role=tablist]"),
    (control) => control.getBoundingClientRect());
  textRects.push(...panels);
  const walker = document.createTreeWalker(column, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const text = walker.currentNode;
    if (!text.textContent?.trim() || layer.contains(text)) continue;
    range.selectNodeContents(text);
    textRects.push(...Array.from(range.getClientRects()));
  }
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const nodes = Array.from(layer.children) as HTMLElement[];
  nodes.sort((a, b) => b.offsetWidth - a.offsetWidth);

  for (const node of nodes) {
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    const drift = width < 640 ? 3 : 10;
    let best = { x: (w - width) / 2 + 5, y: 0, score: -Infinity };
    // Scatter across the page, including whitespace between lines and sections.
    for (let i = 0; i < 180; i++) {
      const x = (random() - 0.5) * (width - w - 10 - 2 * drift);
      const y = (random() - 0.5) * (height - h - 28);
      const cx = bounds.left + width / 2 + x;
      const cy = bounds.top + height / 2 + y;
      if (textRects.some(rect =>
        cx + w / 2 + drift + 6 > rect.left && cx - w / 2 - drift - 6 < rect.right &&
        cy + h / 2 + 14 > rect.top && cy - h / 2 - 14 < rect.bottom
      )) continue;
      let score = Infinity;
      for (const other of placed) {
        score = Math.min(score, Math.max(
          Math.abs(x - other.x) - (w + other.w) / 2 - 2 * drift,
          Math.abs(y - other.y) - (h + other.h) / 2 - 16,
        ));
      }
      if (score > best.score) best = { x, y, score };
    }
    placed.push({ ...best, w, h });
    node.style.setProperty("--drift", (placed.length % 2 ? drift : -drift) + "px");
    node.style.setProperty("--start-x", width / 2 + best.x + "px");
    const startY = height / 2 + best.y;
    const previous = panels.filter(panel => panel.bottom <= bounds.top + startY).length - 1;
    const shift = previous < 0 ? "0px" : `var(--shift-${previous}, 0px)`;
    node.style.setProperty("--start-y", `calc(${startY}px + ${shift})`);
  }
}
