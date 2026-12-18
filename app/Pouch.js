import * as THREE from "three";

// Curved front and back panels meet at a narrow heat-sealed edge.
function panel(back) {
  const g = new THREE.PlaneGeometry(2, 2, 84, 108),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i),
      t = (v + 1) / 2;
    const curve = Math.sqrt(Math.max(0, 1 - u * u));
    const shape =
      THREE.MathUtils.smoothstep(t, 0, 0.07) *
      (1 - THREE.MathUtils.smoothstep(t, 0.83, 0.93));
    const crease =
      0.02 * Math.sin(21 * u + 3 * v) * Math.abs(u) ** 3 +
      0.004 * Math.sin(v * 11 + 4 * u);
    const zipper = 0.019 * Math.exp(-((t - 0.895) ** 2) / 0.00004);
    const depth = curve * (0.014 + zipper + shape * (0.4 - 0.15 * t + crease));
    const x = u * (1 - 0.05 * Math.sin(Math.PI * t) - 0.04 * v ** 12);
    const y =
      v * 1.405 + 0.036 * (1 - u * u) * (1 - t) + 0.035 * u ** 8 * (1 - t) ** 8;
    p.setXYZ(i, back ? -x : x, y, back ? -depth : depth);
  }
  g.computeVertexNormals();
  return g;
}
function art(product, [paper, ink, note], back) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1440;
  const c = canvas.getContext("2d");
  c.fillStyle = paper;
  c.fillRect(0, 0, 1024, 1440);
  c.fillStyle = c.strokeStyle = ink;
  c.textAlign = "center";
  function label(text, font, y) {
    c.font = font;
    c.fillText(text, 512, y, 805);
  }
  c.globalAlpha = 0.16;
  for (let y = 10; y < 92; y += 7) c.fillRect(0, y, 1024, 3);
  for (const y of [100, 110, 155, 164, 1386, 1398]) c.fillRect(0, y, 1024, 4);
  c.globalAlpha = 1;
  if (!back) {
    label("mora", "bold 231px Georgia,serif", 489);
    const name = product.name.toLowerCase();
    label(
      name.charAt(0).toUpperCase() + name.slice(1),
      "italic 142px Georgia,serif",
      733,
    );
    label((product.variantName || note).toUpperCase(), "bold 40px Arial", 836);
  } else {
    label("mora", "bold 136px Georgia,serif", 394);
    label(product.name.toUpperCase(), "bold 56px Arial", 547);
    label(
      [product.category, product.variantName].filter(Boolean).join(" · "),
      "44px Arial",
      632,
    );
    c.lineWidth = 3;
    c.strokeRect(140, 718, 744, 142);
    label("SKU   " + product.sku, "38px monospace", 806);
  }
  c.lineWidth = 5;
  c.beginPath();
  c.arc(632, 1085, 112, 0, Math.PI * 2);
  c.stroke();
  for (let i = 0; i < 20; i++) {
    c.beginPath();
    c.moveTo(0, 970 + i * 27);
    c.bezierCurveTo(486, 974 + i * 18, 550, 1410 + i * 19, 1090, 1075 + i * 23);
    c.moveTo(476, 1116 + i * 21);
    c.quadraticCurveTo(788, 939 + i * 23, 1040, 961 + i * 20);
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export function pouch(product, palette) {
  const group = new THREE.Group();
  for (const back of [false, true]) {
    const material = new THREE.MeshStandardMaterial({
      map: art(product, palette, back),
      roughness: 0.65,
      metalness: 0.025,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(panel(back), material));
  }
  return group;
}
