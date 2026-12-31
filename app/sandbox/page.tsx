import { readdirSync } from "node:fs";
import path from "node:path";
import ContentLayout from "@/components/content-layout";
import Board from "./board";

export default function Sandbox() {
  const files = readdirSync(path.join(process.cwd(), "public/sandbox"))
    .filter(name => /\.(svg|jpe?g|png|mp4|obj)$/i.test(name))
    .sort();

  return (
    <ContentLayout title="Sandbox" date="lifetime" description="Long story short, I like to play. Your turn." backHref="/">
      <Board files={files} />
    </ContentLayout>
  );
}
