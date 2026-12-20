// Client-side OCR block grouping & non-text visual object detector so even cached,
// fallback, or low-resolution scans produce clean Heading, Subheadings, Body Content,
// and independently editable Objects in the Image.

export function normalizeBlockText(txt) {
  const t = (txt || "").trim();
  const letters = t.match(/[A-Za-z]/g) || [];
  if (letters.length >= 5 && !/\bvs\b/i.test(t)) {
    const upperCount = letters.filter((c) => c === c.toUpperCase()).length;
    if (upperCount / letters.length >= 0.85) return t.toUpperCase();
  }
  return t;
}

function median(nums, fallback = 16) {
  if (!nums || nums.length === 0) return fallback;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 !== 0 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function consolidateSemanticOcrBlocks(rawRegions, imgW = 1080, imgH = 720) {
  if (!Array.isArray(rawRegions) || rawRegions.length === 0) return [];

  const hasServerSemanticStructure =
    rawRegions.some((r) => r.role && r.roleLabel) &&
    !(rawRegions.length > 9 && rawRegions.every((r) => !Array.isArray(r.lines) || r.lines.length <= 1));

  if (hasServerSemanticStructure) {
    return rawRegions.map((reg, idx) => ({
      ...reg,
      id: `text-region-${Date.now()}-${idx}`,
      text: normalizeBlockText(reg.text),
      isEdited: false,
      replacementTextboxId: null
    }));
  }

  // Step 1: Merge horizontally adjacent words/fragments onto full lines WITHOUT crossing column gutters
  const orderedFrags = [...rawRegions].sort(
    (a, b) => (a.top + a.height * 0.5) - (b.top + b.height * 0.5) || a.left - b.left
  );

  const lines = [];
  for (const frag of orderedFrags) {
    const fCy = frag.top + frag.height * 0.5;
    const fH = Math.max(6, Number(frag.height) || 14);
    let merged = false;

    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      const lCy = line.top + line.height * 0.5;
      const lH = Math.max(6, Number(line.height) || 14);
      const avgH = (fH + lH) * 0.5;

      const vOverlap = Math.max(
        0,
        Math.min(frag.top + frag.height, line.top + line.height) - Math.max(frag.top, line.top)
      );
      if (Math.abs(fCy - lCy) > avgH * 0.50 && vOverlap < Math.min(fH, lH) * 0.45) continue;
      // Keep distinct font tiers (e.g. main Heading vs right card Subheading) apart
      if (Math.min(fH, lH) / maxSafe(fH, lH) < 0.72) continue;

      const lineRight = line.left + line.width;
      const fragRight = frag.left + frag.width;
      const hGap = Math.max(frag.left - lineRight, line.left - fragRight);
      // Only merge words within natural word-space distance (never jump across column gutters)
      if (hGap <= Math.min(avgH * 1.15, imgW * 0.06)) {
        const parts = [...line._fragments, frag].sort((a, b) => a.left - b.left);
        const newLeft = Math.min(...parts.map((p) => p.left));
        const newTop = Math.min(...parts.map((p) => p.top));
        const newRight = Math.max(...parts.map((p) => p.left + p.width));
        const newBottom = Math.max(...parts.map((p) => p.top + p.height));
        line._fragments = parts;
        line.text = parts.map((p) => normalizeBlockText(p.text)).join(" ");
        line.left = newLeft;
        line.top = newTop;
        line.width = newRight - newLeft;
        line.height = newBottom - newTop;
        line.polygon = null;
        merged = true;
        break;
      }
    }

    if (!merged) {
      lines.push({
        text: normalizeBlockText(frag.text),
        confidence: frag.confidence || 90,
        left: frag.left,
        top: frag.top,
        width: frag.width,
        height: frag.height,
        polygon: frag.polygon || null,
        isDarkBg: Boolean(frag.isDarkBg),
        _fragments: [frag]
      });
    }
  }

  for (const l of lines) {
    l._words = (l._fragments || []).flatMap((p) => {
      const toks = (p.text || "").trim().split(/\s+/).filter(Boolean);
      if (toks.length <= 1) {
        return [{
          text: normalizeBlockText(p.text),
          left: p.left,
          top: p.top,
          width: p.width,
          height: p.height
        }];
      }
      const chSum = toks.reduce((s, t) => s + t.length + 0.45, 0);
      let cx = p.left;
      return toks.map((t) => {
        const sw = Math.max(6, Math.round((t.length / Math.max(1, chSum)) * p.width));
        const obj = {
          text: normalizeBlockText(t),
          left: Math.round(cx),
          top: p.top,
          width: sw,
          height: p.height
        };
        cx += ((t.length + 0.45) / Math.max(1, chSum)) * p.width;
        return obj;
      });
    });
    delete l._fragments;
  }

  // Step 2: Merge vertically stacked paragraph lines in the same column into whole Body blocks
  const medLineH = median(lines.map((l) => l.height), 14);
  const sortedLines = [...lines].sort((a, b) => a.top - b.top || a.left - b.left);
  const blocks = [];

  for (const line of sortedLines) {
    const lH = Math.max(6, Number(line.height) || 14);
    const words = line.text.trim().split(/\s+/);
    const isLargeHeading = lH >= Math.max(medLineH * 1.38, imgH * 0.065) && words.length <= 10;

    let bestIdx = -1;
    let bestGap = Infinity;

    if (!isLargeHeading) {
      for (let idx = 0; idx < blocks.length; idx++) {
        const blk = blocks[idx];
        if (blk._isLargeHeading) continue;

        const lastLine = blk.lines[blk.lines.length - 1];
        const prevH = median(blk.lines.map((x) => x.height), lH);
        const avgH = (prevH + lH) * 0.5;

        if (Boolean(line.isDarkBg) !== Boolean(blk.isDarkBg)) continue;
        if (Math.min(prevH, lH) / Math.max(prevH, lH) < 0.65) continue;

        const vGap = line.top - (lastLine.top + lastLine.height);
        if (vGap < -avgH * 0.45 || vGap > avgH * 0.95) continue;

        const blkRight = blk.left + blk.width;
        const lineRight = line.left + line.width;
        const hOverlap = Math.max(0, Math.min(blkRight, lineRight) - Math.max(blk.left, line.left));
        const minW = Math.max(1, Math.min(blk.width, line.width));
        const leftDiff = Math.abs(line.left - blk.left);
        if (hOverlap < minW * 0.25 && leftDiff > avgH * 2.5) continue;
        if (leftDiff > Math.max(blk.width, imgW * 0.28) * 0.72) continue;

        if (vGap < bestGap) {
          bestGap = vGap;
          bestIdx = idx;
        }
      }
    }

    if (bestIdx >= 0) {
      const blk = blocks[bestIdx];
      blk.lines.push(line);
      blk.text = blk.lines.map((x) => x.text).join(" ");
      const nLeft = Math.min(blk.left, line.left);
      const nTop = Math.min(blk.top, line.top);
      const nRight = Math.max(blk.left + blk.width, line.left + line.width);
      const nBottom = Math.max(blk.top + blk.height, line.top + line.height);
      blk.left = nLeft;
      blk.top = nTop;
      blk.width = nRight - nLeft;
      blk.height = nBottom - nTop;
      blk.lineHeightPx = Math.round(median(blk.lines.map((x) => x.height), lH));
      blk.words = blk.lines.flatMap((x) => x._words || []);
    } else {
      blocks.push({
        text: line.text,
        confidence: line.confidence || 90,
        left: line.left,
        top: line.top,
        width: line.width,
        height: line.height,
        lineHeightPx: Math.round(lH),
        polygon: line.polygon || null,
        isDarkBg: Boolean(line.isDarkBg),
        lines: [line],
        words: [...(line._words || [])],
        _isLargeHeading: isLargeHeading
      });
    }
  }

  // Step 3: Classify Headings, Subheadings, and Body Content
  const medBlkH = median(blocks.map((b) => b.lineHeightPx), 14);
  const maxBlkH = Math.max(...blocks.map((b) => b.lineHeightPx), medBlkH);

  for (const blk of blocks) {
    const nLines = blk.lines.length;
    const words = blk.text.trim().split(/\s+/);
    const lh = blk.lineHeightPx;
    const hasBodyBelowSameCol = blocks.some(
      (other) =>
        other !== blk &&
        other.lines.length >= 2 &&
        other.top > blk.top &&
        Math.abs(other.left - blk.left) < Math.max(other.width, blk.width, imgW * 0.25) * 0.55
    );

    const isCalloutStat =
      nLines === 1 &&
      words.length <= 2 &&
      /\d/.test(blk.text) &&
      lh >= medBlkH * 1.12;

    if (nLines <= 2 && lh >= Math.max(maxBlkH * 0.80, medBlkH * 1.40) && words.length <= 10 && !isCalloutStat) {
      blk.role = "heading";
    } else if (
      isCalloutStat ||
      (nLines === 1 &&
      words.length >= 2 &&
      words.length <= 9 &&
      !blk.text.trim().endsWith(".") &&
      (lh >= medBlkH * 1.18 || hasBodyBelowSameCol))
    ) {
      blk.role = "subheading";
    } else {
      blk.role = "body";
    }
    delete blk._isLargeHeading;
  }

  if (!blocks.some((b) => b.role === "heading") && blocks.length > 0) {
    const singleCandidates = blocks.filter((b) => b.lines.length <= 2);
    const topHeading = (singleCandidates.length > 0 ? singleCandidates : blocks).reduce((best, cur) =>
      cur.lineHeightPx > best.lineHeightPx || (cur.lineHeightPx === best.lineHeightPx && cur.top < best.top)
        ? cur
        : best
    );
    topHeading.role = "heading";
  }

  const priority = { heading: 0, subheading: 1, body: 2 };
  const colBucket = (b) => (b.left + b.width * 0.5 < imgW * 0.45 ? 0 : 1);
  blocks.sort(
    (a, b) =>
      (priority[a.role] ?? 3) - (priority[b.role] ?? 3) ||
      colBucket(a) - colBucket(b) ||
      a.top - b.top ||
      a.left - b.left
  );

  let hIdx = 0,
    sIdx = 0,
    bIdx = 0;
  const totalHeadings = blocks.filter((b) => b.role === "heading").length;

  return blocks.map((blk, idx) => {
    let roleLabel = "Body Content";
    if (blk.role === "heading") {
      hIdx += 1;
      roleLabel = totalHeadings === 1 ? "Heading" : `Heading ${hIdx}`;
    } else if (blk.role === "subheading") {
      sIdx += 1;
      roleLabel = `Subheading ${sIdx}`;
    } else {
      bIdx += 1;
      roleLabel = `Body Content ${bIdx}`;
    }
    return {
      ...blk,
      id: `text-region-${Date.now()}-${idx}`,
      roleLabel,
      isEdited: false,
      replacementTextboxId: null
    };
  });
}

function maxSafe(a, b) {
  return Math.max(1, a, b);
}

// Fast client-side visual object / icon badge detector when backend returns no objects
// (e.g. locates distinct icons/badges inside filled cards like the circular document icon)
export function detectClientVisualObjects(imgElement, textBlocks = []) {
  try {
    const natW = imgElement?.naturalWidth || imgElement?.width || 0;
    const natH = imgElement?.naturalHeight || imgElement?.height || 0;
    if (natW < 30 || natH < 30) return [];

    const off = document.createElement("canvas");
    off.width = natW;
    off.height = natH;
    const ctx = off.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(imgElement, 0, 0, natW, natH);
    const imgData = ctx.getImageData(0, 0, natW, natH);
    const data = imgData.data;

    // Sample corner backdrop color
    let bgR = 0, bgG = 0, bgB = 0, bgCnt = 0;
    const samplePts = [
      [2, 2], [natW - 3, 2], [2, natH - 3], [natW - 3, natH - 3],
      [Math.floor(natW * 0.5), 2], [2, Math.floor(natH * 0.5)]
    ];
    for (const [sx, sy] of samplePts) {
      const i = (sy * natW + sx) * 4;
      bgR += data[i]; bgG += data[i + 1]; bgB += data[i + 2]; bgCnt++;
    }
    bgR /= bgCnt; bgG /= bgCnt; bgB /= bgCnt;

    // Build text mask to exclude words
    const isText = new Uint8Array(natW * natH);
    for (const tb of textBlocks) {
      const pad = 2;
      const x1 = Math.max(0, Math.floor((tb.left || 0) - pad));
      const y1 = Math.max(0, Math.floor((tb.top || 0) - pad));
      const x2 = Math.min(natW, Math.ceil((tb.left || 0) + (tb.width || 0) + pad));
      const y2 = Math.min(natH, Math.ceil((tb.top || 0) + (tb.height || 0) + pad));
      for (let y = y1; y < y2; y++) {
        for (let x = x1; x < x2; x++) {
          isText[y * natW + x] = 1;
        }
      }
    }

    // Step A: Find foreground containers differing strongly from global background (cards, badges, illustrations)
    const isFg = new Uint8Array(natW * natH);
    for (let y = 0; y < natH; y++) {
      for (let x = 0; x < natW; x++) {
        const idx = y * natW + x;
        const p = idx * 4;
        const d = Math.hypot(data[p] - bgR, data[p + 1] - bgG, data[p + 2] - bgB);
        if (d > 26) isFg[idx] = 1;
      }
    }

    const visited = new Uint8Array(natW * natH);
    const objects = [];
    const stack = new Int32Array(natW * natH);

    const bfsBox = (startIdx, maskArr, pred = null) => {
      let sp = 0;
      stack[sp++] = startIdx;
      visited[startIdx] = 1;
      let minX = natW, minY = natH, maxX = 0, maxY = 0, area = 0, textHit = 0;
      const coords = [];
      while (sp > 0) {
        const cur = stack[--sp];
        const cy = Math.floor(cur / natW);
        const cx = cur - cy * natW;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        area++;
        if (isText[cur]) textHit++;
        coords.push(cur);
        const nbs = [
          cx > 0 ? cur - 1 : -1,
          cx + 1 < natW ? cur + 1 : -1,
          cy > 0 ? cur - natW : -1,
          cy + 1 < natH ? cur + natW : -1
        ];
        for (const nb of nbs) {
          if (nb >= 0 && !visited[nb] && maskArr[nb] && (!pred || pred(nb))) {
            visited[nb] = 1;
            stack[sp++] = nb;
          }
        }
      }
      return { minX, minY, maxX, maxY, width: maxX - minX + 1, height: maxY - minY + 1, area, textHit, coords };
    };

    for (let y = 1; y < natH - 1; y++) {
      for (let x = 1; x < natW - 1; x++) {
        const idx = y * natW + x;
        if (!isFg[idx] || visited[idx]) continue;
        const comp = bfsBox(idx, isFg);
        if (comp.area < 160 || comp.width < 14 || comp.height < 14) continue;
        if (comp.width > natW * 0.9 && comp.height > natH * 0.9) continue;

        // Inside dark/filled card components, look for distinct inner circular/graphic icon badges
        let foundInnerIcon = false;
        if (comp.width > 60 && comp.height > 28) {
          // Median color of outer box component
          const reds = [], greens = [], blues = [];
          const step = Math.max(1, Math.floor(comp.coords.length / 400));
          for (let k = 0; k < comp.coords.length; k += step) {
            const c = comp.coords[k];
            if (isText[c]) continue;
            const p = c * 4;
            reds.push(data[p]); greens.push(data[p+1]); blues.push(data[p+2]);
          }
          if (reds.length) {
            const cardR = median(reds), cardG = median(greens), cardB = median(blues);
            const innerW = comp.width;
            const innerH = comp.height;
            const innerMask = new Uint8Array(innerW * innerH);
            const innerVis = new Uint8Array(innerW * innerH);

            // Skip outer 3px card shadow/border pixels so inner icon never merges with card outline
            for (let iy = 3; iy < innerH - 3; iy++) {
              for (let ix = 3; ix < innerW - 3; ix++) {
                const gx = comp.minX + ix;
                const gy = comp.minY + iy;
                const gIdx = gy * natW + gx;
                if (isText[gIdx]) continue;
                const p = gIdx * 4;
                const cd = Math.hypot(data[p] - cardR, data[p + 1] - cardG, data[p + 2] - cardB);
                if (cd > 48) innerMask[iy * innerW + ix] = 1;
              }
            }

            const iStack = new Int32Array(innerW * innerH);
            for (let iy = 3; iy < innerH - 3; iy++) {
              for (let ix = 3; ix < innerW - 3; ix++) {
                const iIdx = iy * innerW + ix;
                if (!innerMask[iIdx] || innerVis[iIdx]) continue;
                let sp = 0;
                iStack[sp++] = iIdx;
                innerVis[iIdx] = 1;
                let mx1 = innerW, my1 = innerH, mx2 = 0, my2 = 0, iArea = 0;
                while (sp > 0) {
                  const cur = iStack[--sp];
                  const cy = Math.floor(cur / innerW);
                  const cx = cur - cy * innerW;
                  if (cx < mx1) mx1 = cx;
                  if (cx > mx2) mx2 = cx;
                  if (cy < my1) my1 = cy;
                  if (cy > my2) my2 = cy;
                  iArea++;
                  const nbs = [
                    cx > 3 ? cur - 1 : -1,
                    cx + 1 < innerW - 3 ? cur + 1 : -1,
                    cy > 3 ? cur - innerW : -1,
                    cy + 1 < innerH - 3 ? cur + innerW : -1
                  ];
                  for (const nb of nbs) {
                    if (nb >= 0 && !innerVis[nb] && innerMask[nb]) {
                      innerVis[nb] = 1;
                      iStack[sp++] = nb;
                    }
                  }
                }
                const bw = mx2 - mx1 + 1;
                const bh = my2 - my1 + 1;
                if (iArea >= 120 && bw >= 14 && bh >= 14 && bw < innerW * 0.55) {
                  const absX = comp.minX + mx1;
                  const absY = comp.minY + my1;
                  const hitsText = textBlocks.some((tb) => {
                    const ixOverlap = Math.max(0, Math.min(absX + bw, tb.left + tb.width) - Math.max(absX, tb.left));
                    const iyOverlap = Math.max(0, Math.min(absY + bh, tb.top + tb.height) - Math.max(absY, tb.top));
                    return ixOverlap * iyOverlap > bw * bh * 0.45;
                  });
                  if (hitsText) continue;

                  const cropCanvas = document.createElement("canvas");
                  cropCanvas.width = bw;
                  cropCanvas.height = bh;
                  cropCanvas.getContext("2d").drawImage(imgElement, absX, absY, bw, bh, 0, 0, bw, bh);
                  const aspect = bw / Math.max(1, bh);
                  // Keep cohesive square/circular icon badges prioritized
                  if (aspect >= 0.65 && aspect <= 1.55) {
                    const nested = splitBadge(cropCanvas, absX, absY, [cardR,cardG,cardB]);
                    if (nested) {
                      objects.push(...nested);
                      foundInnerIcon = true;
                      continue;
                    }
                    objects.push({
                      id: `obj-${objects.length + 1}`,
                      name: `Icon Badge (${bw}x${bh})`,
                      type: "icon_badge",
                      left: absX,
                      top: absY,
                      width: bw,
                      height: bh,
                      previewSrc: cropCanvas.toDataURL("image/png")
                    });
                    foundInnerIcon = true;
                  }
                }
              }
            }
          }
        }

        // Also capture standalone compact icons/illustrations (avoid wide text cards containing inner icons)
        if (!foundInnerIcon && comp.textHit / Math.max(1, comp.area) < 0.25 && comp.area < natW * natH * 0.25) {
          if (comp.width > comp.height * 4.5 && comp.height < 32) continue;
          // If wide box (> 110px) has high-contrast interior elements (e.g. text lines inside dark card), do not label whole card as graphic
          if (comp.width > 110 && comp.height > 45) continue;
          const cropCanvas = document.createElement("canvas");
          cropCanvas.width = comp.width;
          cropCanvas.height = comp.height;
          cropCanvas.getContext("2d").drawImage(imgElement, comp.minX, comp.minY, comp.width, comp.height, 0, 0, comp.width, comp.height);
          const aspect = comp.width / Math.max(1, comp.height);
          objects.push({
            id: `obj-${objects.length + 1}`,
            name: aspect >= 0.72 && aspect <= 1.38 ? `Icon Badge (${comp.width}x${comp.height})` : `Graphic Element (${comp.width}x${comp.height})`,
            type: aspect >= 0.72 && aspect <= 1.38 ? "icon_badge" : "graphic",
            left: comp.minX,
            top: comp.minY,
            width: comp.width,
            height: comp.height,
            previewSrc: cropCanvas.toDataURL("image/png")
          });
        }
      }
    }

  return objects.slice(0, 12);
  } catch (err) {
    console.warn("detectClientVisualObjects warning:", err);
    return [];
  }
}

// Breaks every grouped section/paragraph into individual clickable word boxes for the canvas
export function buildCanvasWordTargets(blocks = []) {
  const targets = [];
  blocks.forEach((blk) => {
    if (!blk || blk.isEdited) return;
    if (Array.isArray(blk.words) && blk.words.length > 0) {
      blk.words.forEach((w, wIdx) => {
        if (!w || !w.text?.trim()) return;
        targets.push({
          id: `${blk.id}-w-${wIdx}`,
          parentBlockId: blk.id,
          role: blk.role,
          roleLabel: blk.roleLabel ? `${blk.roleLabel} word` : "Word",
          text: normalizeBlockText(w.text),
          left: w.left,
          top: w.top,
          width: w.width,
          height: w.height,
          polygon: w.polygon || null,
          lineHeightPx: blk.lineHeightPx || w.height || 12,
          confidence: w.confidence || blk.confidence || 92,
          isEdited: false,
          replacementTextboxId: null
        });
      });
      return;
    }

    const lines =
      Array.isArray(blk.lines) && blk.lines.length > 0
        ? blk.lines
        : [{ text: blk.text, left: blk.left, top: blk.top, width: blk.width, height: blk.height }];

    lines.forEach((ln, lIdx) => {
      const toks = (ln.text || "").trim().split(/\s+/).filter(Boolean);
      if (toks.length === 0) return;
      if (toks.length === 1) {
        targets.push({
          id: `${blk.id}-l-${lIdx}-w-0`,
          parentBlockId: blk.id,
          role: blk.role,
          roleLabel: blk.roleLabel || "Word",
          text: normalizeBlockText(toks[0]),
          left: ln.left,
          top: ln.top,
          width: ln.width,
          height: ln.height,
          lineHeightPx: ln.height || blk.lineHeightPx || 14,
          confidence: blk.confidence || 92,
          isEdited: false,
          replacementTextboxId: null
        });
        return;
      }

      const charSum = toks.reduce((sum, t) => sum + t.length + 0.45, 0);
      let curX = ln.left;
      const lineRightEdge = ln.left + ln.width;
      toks.forEach((tok, wIdx) => {
        const shareW = Math.max(4, Math.round((tok.length / Math.max(1, charSum)) * ln.width));
        const wLeft = Math.max(ln.left, Math.min(lineRightEdge - 4, Math.round(curX)));
        const maxAvailW = Math.max(4, lineRightEdge - wLeft);
        targets.push({
          id: `${blk.id}-l-${lIdx}-w-${wIdx}`,
          parentBlockId: blk.id,
          role: blk.role,
          roleLabel: blk.roleLabel ? `${blk.roleLabel} word` : "Word",
          text: normalizeBlockText(tok),
          left: wLeft,
          top: ln.top,
          width: Math.max(4, Math.min(maxAvailW, shareW)),
          height: ln.height,
          lineHeightPx: ln.height || blk.lineHeightPx || 14,
          confidence: blk.confidence || 92,
          isEdited: false,
          replacementTextboxId: null
        });
        curX += ((tok.length + 0.45) / Math.max(1, charSum)) * ln.width;
      });
    });
  });
  return targets;
}

// Detect a flat circular badge with a contrasting inner symbol even before server OCR returns.
function splitBadge(crop, left, top, backdrop) {
  const {width, height} = crop;
  if (Math.abs(width-height) > Math.max(width,height)*.13) return;
  const ctx = crop.getContext("2d");
  const pixels = ctx.getImageData(0,0,width,height);
  const {data} = pixels;
  const ring = [[],[],[]];
  const radius = (x,y) => Math.hypot((x+.5)*2/width-1,(y+.5)*2/height-1);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const r = radius(x,y);
    if (r>.72 && r<.87) ring.forEach((channel,c)=>channel.push(data[(y*width+x)*4+c]));
  }
  const fill = ring.map(values=>median(values));
  const hex = rgb => "#" + rgb.map(v=>Math.round(v).toString(16).padStart(2,"0")).join("");
  const dist = (i,rgb) => Math.max(...rgb.map((v,c)=>Math.abs(v-data[i+c])));
  let x1=width,y1=height,x2=0,y2=0, count=0, mismatches=0;
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i=(y*width+x)*4, r=radius(x,y);
    if ((r>1.07 && dist(i,backdrop)>40) || (r<.9 && dist(i,backdrop)<25)) mismatches++;
    if (r<.86 && dist(i,fill)>32) {
      count++; x1=Math.min(x1,x); x2=Math.max(x2,x); y1=Math.min(y1,y); y2=Math.max(y2,y);
    } else data[i+3]=0;
  }
  if (mismatches>width*height*.05 || count<10 || count>width*height*.42) return;
  const icon=document.createElement("canvas");
  icon.width=x2-x1+1; icon.height=y2-y1+1;
  icon.getContext("2d").putImageData(pixels,-x1,-y1);
  const id="badge-"+left+"-"+top;
  return [
    {id,name:"Badge",type:"circle",left,top,width,height,fill:hex(fill),backdrop:hex(backdrop)},
    {id:id+"-symbol",name:"Icon",type:"image",left:left+x1,top:top+y1,width:icon.width,height:icon.height,previewSrc:icon.toDataURL()}
  ];
}
