import { readdirSync } from "node:fs";
import path from "node:path";
import FloatingImages from "./floating-images";

export default function IconsAssets() {
  const folder = "/assets/projects/icons";
  const images = readdirSync(path.join(process.cwd(), "public", folder))
    .filter((file) => /\.(png|jpe?g|webp|avif|gif|svg)$/i.test(file))
    .sort()
    .map((file) => ({
      src: `${folder}/${encodeURIComponent(file)}`,
      name: path.parse(file).name.replace(/[-_]/g, " "),
    }));

  return <FloatingImages images={images} />;
}
