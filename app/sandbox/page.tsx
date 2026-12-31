import { readdirSync } from "node:fs";
import path from "node:path";
import ContentLayout from "@/components/content-layout";
import Board from "./board";

export default function Sandbox() {
  const files = readdirSync(path.join(process.cwd(), "public/sandbox"))
    .filter(name => /\.(svg|jpe?g|png|mp4|obj)$/i.test(name))
    .sort();

  return (
    <div className="relative">
      <ContentLayout
        title="Sandbox"
        date="Period 20XX"
        description="Long story short, I wanted to put a button between Copy and Paste."
        backHref="/"
      >
        <div className="flex flex-col gap-6 pb-24">
          <p>There was just enough room for a blinking cursor. I kept staring at that little gap, wondering what would happen if I could pick up a button and drop it there, the way I’d slip a word into a sentence.</p>
          <p>So I drew a cursor carrying a button. Then I gave it a keyboard shortcut, ⌘ B. That’s usually where a designer runs into trouble. What happens when you want to make something bold?</p>
          <p>I’ll leave that one for later. For now, the pieces are scattered around this page. See if you can get the button back between Copy and Paste.</p>
        </div>
        <Board files={files} />
      </ContentLayout>
    </div>
  );
}
