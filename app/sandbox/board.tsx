"use client";

import { useEffect, useRef } from "react";
import { mount } from "./pieces";
import styles from "./board.module.css";

export default function Board({ files }: { files: string[] }) {
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => mount(board.current!, files), [files]);
  return <div ref={board} className={styles.board} role="group" aria-label="Draggable artwork" />;
}
