/*
 * SacaFilms — Photorealistic 16mm B&W Spinning Desk Globe
 * Modeled after the practical miniature Girl Films spinning globe:
 *  - High-resolution 258-country vintage monochrome classroom globe texture
 *  - True reflection-vector studio softbox + lower bounce-light lacquer reflections
 *  - Authentic 18fps 16mm B&W celluloid look (silver-halide grain, Tri-X curve, gate weave)
 *  - Larger, cleaner, slightly thinner "SACAFILMS" lettering floating off the
 *    tilted sphere on tiny visible radial mounting poles/pins sticking into the globe!
 */

(function () {
  "use strict";

  const canvas = document.getElementById("saca-globe");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const SIZE = 320;
  const HALF = SIZE / 2;
  const R = 116; // Larger sphere radius in 320x320 Retina buffer (leaves generous room for floating letters + poles)

  // Offscreen texture buffer for the real 258-country vintage world globe map
  let MAP_W = 1024;
  let MAP_H = 512;
  let mapPixels = null;

  function buildFallbackTexture() {
    const mc = document.createElement("canvas");
    mc.width = MAP_W;
    mc.height = MAP_H;
    const mctx = mc.getContext("2d");
    mctx.fillStyle = "#e8e7e4";
    mctx.fillRect(0, 0, MAP_W, MAP_H);
    const eqY = MAP_H * 0.5;
    mctx.fillStyle = "rgba(60,60,58,0.55)";
    mctx.fillRect(0, eqY - 1.5, MAP_W, 2);
    mctx.fillStyle = "rgba(255,255,255,0.75)";
    mctx.fillRect(0, eqY + 0.5, MAP_W, 1.5);
    mapPixels = mctx.getImageData(0, 0, MAP_W, MAP_H).data;
  }

  buildFallbackTexture();

  const globeImg = new Image();
  globeImg.onload = function () {
    MAP_W = 1024;
    MAP_H = 512;
    const mc = document.createElement("canvas");
    mc.width = MAP_W;
    mc.height = MAP_H;
    const mctx = mc.getContext("2d");
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = "high";
    mctx.drawImage(globeImg, 0, 0, MAP_W, MAP_H);
    mapPixels = mctx.getImageData(0, 0, MAP_W, MAP_H).data;
  };
  globeImg.src = "assets/globe-texture.png?v=2";

  // High-res cylindrical text strip — ONLY "SACAFILMS", tight together and BIGGER!
  const STRIP_W = 1600;
  const STRIP_H = 200;
  const stripCanvas = document.createElement("canvas");
  stripCanvas.width = STRIP_W;
  stripCanvas.height = STRIP_H;
  const sctx = stripCanvas.getContext("2d");
  let stripPixels = null;
  let poleAnchors = []; // [{u, v}] exact radial mounting pin positions sticking into the globe

  function buildTextStrip() {
    sctx.clearRect(0, 0, STRIP_W, STRIP_H);
    sctx.fillStyle = "#000000";
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";
    // Tightly kerned, BIGGER, clean condensed "SACAFILMS" as one cohesive word!
    sctx.font = '600 172px "Oswald", "Arial Narrow", sans-serif';
    if ("letterSpacing" in sctx) sctx.letterSpacing = "-4px";

    const word = "SACAFILMS";
    sctx.save();
    sctx.scale(0.76, 1.12);
    const midY = (STRIP_H * 0.52) / 1.12;
    const centerX = (STRIP_W * 0.5) / 0.76;
    sctx.fillText(word, centerX, midY);
    const metrics = sctx.measureText(word);
    const wordPixelW = metrics.width * 0.76;
    sctx.restore();

    stripPixels = sctx.getImageData(0, 0, STRIP_W, STRIP_H).data;

    // Place radial mounting pins neatly behind the cohesive word (start, mid-left, center, mid-right, end)
    const halfU = (wordPixelW / STRIP_W) * 0.48;
    const startU = 0.5 - halfU;
    const endU = 0.5 + halfU;
    const pinCount = 7;
    poleAnchors = [];
    for (let i = 0; i < pinCount; i++) {
      const targetU = startU + (endU - startU) * (i / (pinCount - 1));
      const vTargets = i % 2 === 0 ? [0.36, 0.68] : [0.52];
      for (const vt of vTargets) {
        let bestU = targetU;
        let found = false;
        for (let du = 0; du <= 0.02; du += 0.002) {
          for (const sign of [1, -1]) {
            const testU = targetU + du * sign;
            const ix = Math.floor((((testU % 1) + 1) % 1) * STRIP_W) % STRIP_W;
            const iy = Math.floor(vt * STRIP_H);
            if (stripPixels[(iy * STRIP_W + ix) * 4 + 3] > 140) {
              bestU = testU;
              found = true;
              break;
            }
          }
          if (found) break;
        }
        poleAnchors.push({ u: bestU, v: vt });
      }
    }
  }

  buildTextStrip();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(buildTextStrip);
  }

  // Axial tilt matching Girl Films globe (~19 deg counter-clockwise: equator rises left->right)
  const TILT_Z = -19 * (Math.PI / 180);
  const COS_TZ = Math.cos(-TILT_Z);
  const SIN_TZ = Math.sin(-TILT_Z);
  const TILT_X = 11 * (Math.PI / 180);
  const COS_TX = Math.cos(TILT_X);
  const SIN_TX = Math.sin(TILT_X);

  // Studio lights
  const LX = -0.18;
  const LY = -0.36;
  const LZ = 0.915;

  const L2X = 0.14;
  const L2Y = 0.34;
  const L2Z = 0.93;

  let HX = LX;
  let HY = LY;
  let HZ = LZ + 1.0;
  const HLEN = Math.hypot(HX, HY, HZ);
  HX /= HLEN;
  HY /= HLEN;
  HZ /= HLEN;

  // Kodak Tri-X 16mm monochrome tone curve
  const filmLUT = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const s = x * x * (3 - 2 * x);
    const blended = x * 0.42 + s * 0.58;
    filmLUT[i] = Math.max(12, Math.min(252, Math.round(12 + blended * 240)));
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  // Precompute per-pixel sphere geometry + true reflection-vector studio reflections
  const spherePixels = [];
  for (let py = 0; py < SIZE; py++) {
    const ny = (py - HALF) / R;
    for (let px = 0; px < SIZE; px++) {
      const nx = (px - HALF) / R;
      const r2 = nx * nx + ny * ny;
      if (r2 <= 1.0) {
        const idx = (py * SIZE + px) * 4;
        const nz = Math.sqrt(1.0 - r2);

        const x1 = nx * COS_TZ - ny * SIN_TZ;
        const y1 = nx * SIN_TZ + ny * COS_TZ;
        const z1 = nz;

        const gx = x1;
        const gy = y1 * COS_TX - z1 * SIN_TX;
        const gz = y1 * SIN_TX + z1 * COS_TX;

        const lat = Math.asin(Math.max(-1, Math.min(1, -gy)));
        const vNorm = 0.5 - lat / Math.PI;
        const baseLon = Math.atan2(gx, gz);

        const ndotl1 = Math.max(0, nx * LX + ny * LY + nz * LZ);
        const ndotl2 = Math.max(0, nx * L2X + ny * L2Y + nz * L2Z);
        const rim = Math.pow(nz, 0.42);
        const diffuse = (0.24 + 0.64 * ndotl1 + 0.24 * ndotl2) * (0.42 + 0.58 * rim);

        // Reflection vector R = 2(N·V)N - V for realistic studio lacquer reflections
        const rx = 2 * nz * nx;
        const ry = 2 * nz * ny;
        const rz = 2 * nz * nz - 1;

        const sbx = (rx + 0.14) * 1.15 - (ry + 0.48) * 0.28;
        const sby = (rx + 0.14) * 0.28 + (ry + 0.48) * 1.15;
        const sbDist = Math.pow(Math.abs(sbx / 0.26), 3.2) + Math.pow(Math.abs(sby / 0.17), 3.2);
        const softboxCore = rz > 0 ? (1 - smoothstep(0.55, 1.35, sbDist)) : 0;
        const softboxHalo = rz > 0 ? Math.exp(-(sbx * sbx * 3.8 + sby * sby * 5.2)) * 0.36 : 0;

        const bnx = rx - 0.10;
        const bny = ry - 0.44;
        const lowerBounce = rz > 0 ? Math.exp(-(bnx * bnx * 2.2 + bny * bny * 2.6)) * 0.48 : 0;

        const fresnel = Math.pow(1 - nz, 3.2);
        const topSheen = ny < -0.25 ? Math.exp(-Math.pow(ny + 0.72, 2) * 14) * 0.18 : 0;
        const rimGlint = fresnel * (ny < 0 ? 0.18 : 0.08);

        const reflection =
          softboxCore * 138 +
          softboxHalo * 68 +
          lowerBounce * 74 +
          topSheen * 46 +
          rimGlint * 40;

        const edgeAlpha = r2 > 0.972 ? Math.max(0, Math.min(1, (1.0 - r2) / 0.028)) : 1.0;

        spherePixels.push({
          idx,
          px,
          py,
          vNorm,
          baseLon,
          lat,
          diffuse,
          reflection,
          edgeAlpha
        });
      }
    }
  }

  // Band geometry for BIGGER, tightly-kerned floating "SACAFILMS" mounted on radial poles!
  const BAND_LAT_CENTER = 0.14;
  const BAND_LAT_HALF = 0.31;
  const POLE_R_START = R * 0.995;  // Poked directly into the globe surface
  const LETTER_R_IN  = R * 1.078;  // Clean visible air gap on poles without floating too far away
  const LETTER_R_OUT = R * 1.125;  // Crisp cutout letter depth
  const EXTRUDE_LAYERS = 6;

  const imgData = ctx.createImageData(SIZE, SIZE);
  const out = imgData.data;

  const workCanvas = document.createElement("canvas");
  workCanvas.width = SIZE;
  workCanvas.height = SIZE;
  const wctx = workCanvas.getContext("2d");

  let hoverTarget = 1.0;
  let speedFactor = 1.0;
  const brandLink = document.getElementById("brand-link");
  if (brandLink) {
    brandLink.addEventListener("mouseenter", () => { hoverTarget = 1.5; });
    brandLink.addEventListener("mouseleave", () => { hoverTarget = 1.0; });
  }

  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Start angled so "SACAFILMS" and its protruding mounting poles are immediately visible!
  let spinAngle = 2.75;
  let lastNow = performance.now();
  let lastFilmFrame = 0;
  let filmFrameIdx = 0;
  const FILM_FRAME_MS = 1000 / 18;

  function hash2(x, y, seed) {
    let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
    h = ((h ^ (h >>> 13)) * 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function sampleStrip(lonNorm, vNorm) {
    if (!stripPixels) return 0;
    const sx = ((lonNorm % 1) + 1) % 1;
    const ix = Math.floor(sx * STRIP_W) % STRIP_W;
    const iy = Math.max(0, Math.min(STRIP_H - 1, Math.floor(vNorm * STRIP_H)));
    return stripPixels[(iy * STRIP_W + ix) * 4 + 3];
  }

  function sampleMap(uNorm, vNorm) {
    if (!mapPixels) return 225;
    const u = ((uNorm % 1) + 1) % 1;
    const fx = u * (MAP_W - 1);
    const fy = Math.max(0, Math.min(MAP_H - 1.001, vNorm * (MAP_H - 1)));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = (x0 + 1) % MAP_W;
    const y1 = Math.min(MAP_H - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;

    const c00 = mapPixels[(y0 * MAP_W + x0) * 4];
    const c10 = mapPixels[(y0 * MAP_W + x1) * 4];
    const c01 = mapPixels[(y1 * MAP_W + x0) * 4];
    const c11 = mapPixels[(y1 * MAP_W + x1) * 4];

    const top = c00 + (c10 - c00) * tx;
    const bot = c01 + (c11 - c01) * tx;
    return top + (bot - top) * ty;
  }

  function projectLocal(gx, gy, gz) {
    const y1 = gy * COS_TX + gz * SIN_TX;
    const z1 = -gy * SIN_TX + gz * COS_TX;
    const x1 = gx;
    const sx = x1 * COS_TZ + y1 * SIN_TZ;
    const sy = -x1 * SIN_TZ + y1 * COS_TZ;
    return [HALF + sx, HALF + sy, z1];
  }

  // Draw the little physical metal mounting poles/pins sticking radially out of the globe into the letters!
  function drawMountingPoles(angle, pass, grainSeed) {
    if (!poleAnchors.length) return;
    const POLE_STEPS = 16;

    for (let p = 0; p < poleAnchors.length; p++) {
      const anchor = poleAnchors[p];
      const lon = anchor.u * Math.PI * 2 - angle;
      const lat = BAND_LAT_CENTER + (0.5 - anchor.v) * 2 * BAND_LAT_HALF;
      const cosLat = Math.cos(lat);
      const sinLat = Math.sin(lat);
      const sinLon = Math.sin(lon);
      const cosLon = Math.cos(lon);

      const dirX = cosLat * sinLon;
      const dirY = -sinLat;
      const dirZ = cosLat * cosLon;

      for (let s = 0; s <= POLE_STEPS; s++) {
        const t = s / POLE_STEPS;
        const rad = POLE_R_START + t * (LETTER_R_IN + 1.5 - POLE_R_START);
        const [sx, sy, sz] = projectLocal(rad * dirX, rad * dirY, rad * dirZ);

        const dx = sx - HALF;
        const dy = sy - HALF;
        const d2 = dx * dx + dy * dy;

        if (sz < 0 && d2 < R * R * 0.992) continue;
        if (pass === "back" && sz >= 0) continue;
        if (pass === "front" && sz < 0 && d2 < R * R) continue;

        const px = Math.round(sx);
        const py = Math.round(sy);
        if (px < 1 || px >= SIZE - 2 || py < 1 || py >= SIZE - 2) continue;

        // Metallic wire-post shading (dark pin socket near globe, silver-grey metallic glint along post)
        const baseShade = s < 3 ? 28 : Math.round(68 + t * 52);
        const gNoise = (hash2(px, py, grainSeed) - 0.5) * 14;
        const shade = filmLUT[Math.max(0, Math.min(255, Math.round(baseShade + gNoise)))];
        const edgeShade = filmLUT[Math.max(0, Math.min(255, Math.round(baseShade * 0.45)))];

        // Crisp 2px cylindrical pin cross-section (center highlight + dark bottom/side edge)
        const pts = [
          [0, 0, shade],
          [1, 0, shade],
          [0, 1, edgeShade],
          [1, 1, edgeShade]
        ];
        for (const [ox, oy, col] of pts) {
          const pIdx = ((py + oy) * SIZE + (px + ox)) * 4;
          out[pIdx] = col;
          out[pIdx + 1] = col;
          out[pIdx + 2] = Math.max(0, col - 1);
          out[pIdx + 3] = 255;
        }
      }
    }
  }

  // Render the thinner floating "SACAFILMS" letters cleanly separated from the globe surface
  function drawLetterBand(angle, pass, grainSeed) {
    if (!stripPixels) return;

    const LON_STEPS = 320;
    const LAT_STEPS = 36;

    for (let layer = 0; layer < EXTRUDE_LAYERS; layer++) {
      const t = layer / (EXTRUDE_LAYERS - 1);
      const rad = LETTER_R_IN + t * (LETTER_R_OUT - LETTER_R_IN);
      const isFrontFace = layer === EXTRUDE_LAYERS - 1;

      for (let i = 0; i < LON_STEPS; i++) {
        const u = i / LON_STEPS;
        // Skip empty hemisphere where no letters exist (faster!)
        if (u < 0.26 || u > 0.74) continue;

        const lon = u * Math.PI * 2 - angle;
        const cosLon = Math.cos(lon);
        const sinLon = Math.sin(lon);

        const cLat = BAND_LAT_CENTER;
        const gxC = rad * Math.cos(cLat) * sinLon;
        const gyC = -rad * Math.sin(cLat);
        const gzC = rad * Math.cos(cLat) * cosLon;
        const [, , zC] = projectLocal(gxC, gyC, gzC);

        if (pass === "back" && zC >= 2.0) continue;
        if (pass === "front" && zC < -26) continue;

        for (let j = 0; j < LAT_STEPS; j++) {
          const v = j / (LAT_STEPS - 1);
          const alpha = sampleStrip(u, v);
          if (alpha < 105) continue;

          const lat = BAND_LAT_CENTER + (0.5 - v) * 2 * BAND_LAT_HALF;
          const cosLat = Math.cos(lat);
          const sinLat = Math.sin(lat);

          const gx = rad * cosLat * sinLon;
          const gy = -rad * sinLat;
          const gz = rad * cosLat * cosLon;
          const [sx, sy, sz] = projectLocal(gx, gy, gz);

          const dx = sx - HALF;
          const dy = sy - HALF;
          const d2 = dx * dx + dy * dy;
          if (sz < 0 && d2 < R * R * 0.992) continue;
          if (pass === "back" && sz >= 0) continue;
          if (pass === "front" && sz < 0 && d2 < R * R) continue;

          const px = Math.round(sx);
          const py = Math.round(sy);
          if (px < 1 || px >= SIZE - 2 || py < 1 || py >= SIZE - 2) continue;

          const nx = dx / rad;
          const ny = dy / rad;
          const nz = sz / rad;
          const ndotl = Math.max(0, nx * LX + ny * LY + nz * LZ);

          let rawShade;
          if (isFrontFace) {
            const ndoth = Math.max(0, nx * HX + ny * HY + nz * HZ);
            const glint = Math.pow(ndoth, 24) * 64;
            rawShade = 20 + ndotl * 40 + glint;
          } else {
            rawShade = 10 + t * 24 + ndotl * 24;
          }

          const gNoise = (hash2(px >> 1, py >> 1, grainSeed) - 0.5) * 14;
          const shade = filmLUT[Math.max(0, Math.min(255, Math.round(rawShade + gNoise)))];

          // Tight crisp 2x2 splat on inner layers, 1x1-weighted crisp face so thinner strokes stay razor sharp
          const maxOff = isFrontFace ? 1 : 1;
          for (let oy = 0; oy <= maxOff; oy++) {
            for (let ox = 0; ox <= maxOff; ox++) {
              const pIdx = ((py + oy) * SIZE + (px + ox)) * 4;
              out[pIdx] = shade;
              out[pIdx + 1] = shade;
              out[pIdx + 2] = Math.max(0, shade - 2);
              out[pIdx + 3] = Math.max(out[pIdx + 3], Math.min(255, Math.round(alpha * 0.98)));
            }
          }
        }
      }
    }
  }

  function renderFrame(angle, grainSeed) {
    out.fill(0);

    // 1. Back-limb floating letters & radial mounting poles visible past the sphere's edges!
    drawMountingPoles(angle, "back", grainSeed);
    drawLetterBand(angle, "back", grainSeed);

    // 2. Photorealistic glossy B&W 258-country sphere + realistic offset shadow of floating letters
    const inv2Pi = 1 / (Math.PI * 2);
    const flicker = 1.0 + (hash2(7, 13, grainSeed) - 0.5) * 0.045;

    const hasSpeck = (grainSeed % 5) === 0;
    const speckX = hasSpeck ? HALF + Math.round((hash2(3, 9, grainSeed) - 0.5) * R * 1.4) : -999;
    const speckY = hasSpeck ? HALF + Math.round((hash2(11, 5, grainSeed) - 0.5) * R * 1.4) : -999;

    for (let i = 0; i < spherePixels.length; i++) {
      const p = spherePixels[i];
      const u = (p.baseLon + angle) * inv2Pi + 0.5;
      const albedo = sampleMap(u, p.vNorm);

      let lum = (albedo * p.diffuse + p.reflection) * flicker;

      // Cast detached shadow from the floating letters (offset noticeably due to the air gap on poles!)
      const bandV = 0.5 - (p.lat - BAND_LAT_CENTER) / (2 * BAND_LAT_HALF);
      if (bandV >= -0.10 && bandV <= 1.15) {
        const shadowU = (p.baseLon + angle) * inv2Pi;
        const hit1 = sampleStrip(shadowU + 0.016, Math.max(0, Math.min(1, bandV - 0.07)));
        const hit2 = sampleStrip(shadowU + 0.022, Math.max(0, Math.min(1, bandV - 0.095)));
        const shadowMask = Math.max(hit1, hit2 * 0.55);
        if (shadowMask > 70) {
          lum *= 1.0 - (shadowMask / 255) * 0.30;
        }
      }

      // Organic two-scale 16mm silver-halide film grain
      const clump = (hash2(p.px >> 1, p.py >> 1, grainSeed) - 0.5) * 20;
      const fine = (hash2(p.px, p.py, grainSeed + 97) - 0.5) * 11;
      const grainWeight = 1.0 - smoothstep(205, 255, lum) * 0.55;
      lum += (clump + fine) * grainWeight;

      if (hasSpeck && Math.abs(p.px - speckX) <= 1 && Math.abs(p.py - speckY) <= 1) {
        lum = (grainSeed % 2 === 0) ? 245 : 35;
      }

      const curved = filmLUT[Math.max(0, Math.min(255, Math.round(lum)))];
      const rVal = Math.min(255, curved + 1);
      const gVal = curved;
      const bVal = Math.max(0, curved - 2);

      const a = Math.round(p.edgeAlpha * 255);
      if (a >= 250) {
        out[p.idx] = rVal;
        out[p.idx + 1] = gVal;
        out[p.idx + 2] = bVal;
        out[p.idx + 3] = 255;
      } else if (a > 0) {
        const invA = 1 - p.edgeAlpha;
        const prevA = out[p.idx + 3] / 255;
        const outA = p.edgeAlpha + prevA * invA;
        if (outA > 0) {
          out[p.idx] = Math.round((rVal * p.edgeAlpha + out[p.idx] * prevA * invA) / outA);
          out[p.idx + 1] = Math.round((gVal * p.edgeAlpha + out[p.idx + 1] * prevA * invA) / outA);
          out[p.idx + 2] = Math.round((bVal * p.edgeAlpha + out[p.idx + 2] * prevA * invA) / outA);
          out[p.idx + 3] = Math.round(outA * 255);
        }
      }
    }

    // 3. Front-hemisphere radial mounting poles FIRST, then floating "SACAFILMS" letters on top of poles!
    drawMountingPoles(angle, "front", grainSeed);
    drawLetterBand(angle, "front", grainSeed);

    wctx.putImageData(imgData, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    const weaveX = prefersReduced ? 0 : (hash2(19, 23, grainSeed) - 0.5) * 0.75;
    const weaveY = prefersReduced ? 0 : (hash2(29, 31, grainSeed) - 0.5) * 0.75;
    ctx.drawImage(workCanvas, weaveX, weaveY);
  }

  let isGlobeVisible = true;
  if ("IntersectionObserver" in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        isGlobeVisible = entries[0] ? entries[0].isIntersecting : true;
      },
      { threshold: 0.01 }
    );
    obs.observe(canvas);
  }

  function tick(now) {
    if (document.hidden || !isGlobeVisible) {
      lastNow = now;
      lastFilmFrame = now;
      requestAnimationFrame(tick);
      return;
    }

    const dt = Math.min(0.08, (now - lastNow) / 1000);
    lastNow = now;

    speedFactor += (hoverTarget - speedFactor) * Math.min(1, dt * 6);

    if (now - lastFilmFrame >= FILM_FRAME_MS || filmFrameIdx === 0) {
      const stepDt = filmFrameIdx === 0 ? 0 : (now - lastFilmFrame) / 1000;
      lastFilmFrame = now;
      filmFrameIdx++;

      if (!prefersReduced) {
        spinAngle += Math.min(0.12, stepDt) * 0.82 * speedFactor;
      }

      renderFrame(spinAngle, filmFrameIdx);
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
