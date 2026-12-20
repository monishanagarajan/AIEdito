/** Fabric searches back to front. Prefer a line of text over empty box space. */
export function moveTargets(objects, point, toLocal) {
  const boxes = [], lines = [];
  for (const obj of objects) {
    if (!["textbox", "i-text", "text"].includes(obj.type) ||
        !obj.visible || !obj.evented || !obj.selectable || !obj.containsPoint(point)) continue;
    const local = toLocal(obj, point);
    boxes.push(obj);
    if (local && hitsLine(obj, local)) lines.push(obj);
  }
  return lines.length ? lines : boxes;
}

function hitsLine(obj, {x, y}) {
  let top = -obj.height / 2;
  for (let i = 0; i < obj.textLines.length; i++) {
    top += obj.getHeightOfLine(i);
    if (y > top) continue;
    const width = obj.getLineWidth(i);
    const left = obj.textAlign === "center" ? -width / 2 :
      obj.textAlign === "right" ? obj.width / 2 - width : -obj.width / 2;
    return x >= left && x <= left + width;
  }
  return false;
}
