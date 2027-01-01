import { useEffect, useState } from 'react';
import { getFallbackProductImage, resolveProductImage } from './productImage.js';

const MAX_PROCESS_DIM = 1280;
const cutoutCache = new Map();

/**
 * Returns true only for URLs that could be white-background packshots from external APIs
 * or user uploads. Existing Rosée editorial photos under /src/assets/images/ are
 * deliberately excluded so they are never modified.
 */
export function isCutoutCandidateUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/images/')) return false;
  if (trimmed.startsWith('/assets/')) return false;
  return (
    trimmed.startsWith('/api/image-proxy') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  );
}

/** Reconnaît les pixels transparents ou presque blancs typiques d'un fond de packshot. */
function isNearWhiteBackground(r, g, b, a) {
  if (a < 24) return true;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Pure white & very light neutral studio backdrops without chewing light cream/silver caps
  if (lum >= 236 && chroma <= 26) return true;
  if (lum >= 220 && chroma <= 16) return true;
  if (lum >= 206 && chroma <= 10) return true;
  return false;
}

/** Compare un pixel au fond échantillonné tout en excluant les couleurs trop saturées du produit. */
function isAdaptiveBgPixel(r, g, b, a, refR, refG, refB, hasRef) {
  if (isNearWhiteBackground(r, g, b, a)) return true;
  if (!hasRef) return false;
  const dr = r - refR;
  const dg = g - refG;
  const db = b - refB;
  const distSq = dr * dr + dg * dg + db * db;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Matches soft light-gray studio gradients (#E2E2E2..#F8F8F8) without touching colorful packaging
  return distSq <= 484 && lum >= 198 && chroma <= 20;
}

/** Repère les pixels pâles du contour qui nécessitent un adoucissement après détourage. */
function isSoftEdgeCandidate(r, g, b, a) {
  if (a < 24) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum >= 196 && chroma <= 30;
}

/**
 * Applies a gentle 3x3 unsharp clarity pass solely to small API packshots (<= 520px)
 * so text and contours stay crisp inside larger editorial cards without halos or artifacts.
 */
function applySubtleSharpen(ctx, w, h, amount = 0.32) {
  if (w < 8 || h < 8) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      const a = src[idx + 3];
      if (a < 200) continue; // never sharpen semi-transparent anti-aliased edges

      const up = ((y - 1) * w + x) * 4;
      const dn = ((y + 1) * w + x) * 4;
      const lt = (y * w + (x - 1)) * 4;
      const rt = (y * w + (x + 1)) * 4;

      // Only sharpen interior pixels surrounded by opaque neighbors to prevent border ringing
      if (src[up + 3] < 200 || src[dn + 3] < 200 || src[lt + 3] < 200 || src[rt + 3] < 200) {
        continue;
      }

      for (let c = 0; c < 3; c++) {
        const avg = (src[up + c] + src[dn + c] + src[lt + c] + src[rt + c]) * 0.25;
        const val = src[idx + c] + (src[idx + c] - avg) * amount;
        out[idx + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
      }
    }
  }

  imgData.data.set(out);
  ctx.putImageData(imgData, 0, 0);
}

function loadCorsImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

/**
 * Détoure un packshot clair en ne supprimant que le fond clair connecté aux bords.
 * Le flood-fill évite d'effacer les zones blanches fermées à l'intérieur du produit.
 */
function processImageCutout(src) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve({ src, isCutout: false, width: 1, height: 1, aspect: 1 });
  }

  return loadCorsImage(src)
    .then((img) => {
      const natW = img.naturalWidth || 0;
      const natH = img.naturalHeight || 0;
      if (!natW || !natH) {
        return { src, isCutout: false, width: 1, height: 1, aspect: 1 };
      }

      const scale = Math.min(1, MAX_PROCESS_DIM / Math.max(natW, natH));
      const w = Math.max(1, Math.round(natW * scale));
      const h = Math.max(1, Math.round(natH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        return { src, isCutout: false, width: natW, height: natH, aspect: natW / natH };
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);

      let imageData;
      try {
        imageData = ctx.getImageData(0, 0, w, h);
      } catch {
        // Cross-origin image tainted canvas — leave untouched safely
        return { src, isCutout: false, width: natW, height: natH, aspect: natW / natH };
      }

      const data = imageData.data;
      const total = w * h;

      // 1. Sample border pixels to distinguish transparent RGBA cutouts vs light studio packshots vs photos
      let borderTotal = 0;
      let borderBg = 0;
      let borderTransparent = 0;
      let borderWhiteOpaque = 0;
      let bgR = 0;
      let bgG = 0;
      let bgB = 0;
      let bgSamples = 0;

      const checkBorder = (x, y) => {
        const i = (y * w + x) * 4;
        const a = data[i + 3];
        borderTotal += 1;
        if (a < 24) {
          borderTransparent += 1;
          borderBg += 1;
        } else if (isNearWhiteBackground(data[i], data[i + 1], data[i + 2], a)) {
          borderBg += 1;
          borderWhiteOpaque += 1;
          bgR += data[i];
          bgG += data[i + 1];
          bgB += data[i + 2];
          bgSamples += 1;
        }
      };

      for (let x = 0; x < w; x += 2) {
        checkBorder(x, 0);
        checkBorder(x, h - 1);
      }
      for (let y = 0; y < h; y += 2) {
        checkBorder(0, y);
        checkBorder(w - 1, y);
      }

      const bgRatio = borderTotal > 0 ? borderBg / borderTotal : 0;
      const transparentRatio = borderTotal > 0 ? borderTransparent / borderTotal : 0;
      const opaqueWhiteRatio = borderTotal > 0 ? borderWhiteOpaque / borderTotal : 0;

      // Not a white/transparent studio background — leave the photo untouched and expose real dimensions
      if (bgRatio < 0.45) {
        return { src, isCutout: false, width: natW, height: natH, aspect: natW / natH };
      }

      const alreadyCleanAlpha = transparentRatio >= 0.45 && opaqueWhiteRatio < 0.14;

      if (!alreadyCleanAlpha) {
        const hasRef = bgSamples >= 8;
        const estR = hasRef ? bgR / bgSamples : 250;
        const estG = hasRef ? bgG / bgSamples : 250;
        const estB = hasRef ? bgB / bgSamples : 250;

        // 2. Flood-fill from all border background pixels (preserves white labels INSIDE the bottle!)
        const visited = new Uint8Array(total);
        const removed = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;

        const enqueueIfBg = (x, y) => {
          if (x < 0 || x >= w || y < 0 || y >= h) return;
          const p = y * w + x;
          if (visited[p]) return;
          visited[p] = 1;
          const i = p * 4;
          if (isAdaptiveBgPixel(data[i], data[i + 1], data[i + 2], data[i + 3], estR, estG, estB, hasRef)) {
            removed[p] = 1;
            queue[tail++] = p;
          }
        };

        for (let x = 0; x < w; x++) {
          enqueueIfBg(x, 0);
          enqueueIfBg(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueueIfBg(0, y);
          enqueueIfBg(w - 1, y);
        }

        while (head < tail) {
          const p = queue[head++];
          const x = p % w;
          const y = (p - x) / w;
          if (x > 0) enqueueIfBg(x - 1, y);
          if (x < w - 1) enqueueIfBg(x + 1, y);
          if (y > 0) enqueueIfBg(x, y - 1);
          if (y < h - 1) enqueueIfBg(x, y + 1);
        }

        // Safety guard: never return an empty image if flood-fill ate nearly everything
        const removedCount = tail;
        if (removedCount >= total * 0.96 || (removedCount < total * 0.04 && transparentRatio < 0.3)) {
          return { src, isCutout: false, width: natW, height: natH, aspect: natW / natH };
        }

        // 3. Apply transparency + smooth anti-aliased edge feathering & background color decontamination
        for (let p = 0; p < total; p++) {
          const i = p * 4;
          if (removed[p]) {
            data[i + 3] = 0;
            continue;
          }
          const x = p % w;
          const y = (p - x) / w;
          const touchesBg =
            (x > 0 && removed[p - 1]) ||
            (x < w - 1 && removed[p + 1]) ||
            (y > 0 && removed[p - w]) ||
            (y < h - 1 && removed[p + w]);

          if (touchesBg && isSoftEdgeCandidate(data[i], data[i + 1], data[i + 2], data[i + 3])) {
            const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
            const estLum = 0.2126 * estR + 0.7152 * estG + 0.0722 * estB;
            const alphaFactor = Math.max(0.12, Math.min(1, (estLum - lum) / Math.max(24, estLum - 186)));
            // Un-premultiply white halo gently without crushing bright skincare caps to dark gray
            const invA = 1 / Math.max(0.28, alphaFactor);
            const rClean = Math.max(0, Math.min(255, Math.round((data[i] - estR * (1 - alphaFactor)) * invA)));
            const gClean = Math.max(0, Math.min(255, Math.round((data[i + 1] - estG * (1 - alphaFactor)) * invA)));
            const bClean = Math.max(0, Math.min(255, Math.round((data[i + 2] - estB * (1 - alphaFactor)) * invA)));
            data[i] = rClean;
            data[i + 1] = gClean;
            data[i + 2] = bClean;
            data[i + 3] = Math.round(data[i + 3] * alphaFactor);
          }
        }

        ctx.putImageData(imageData, 0, 0);
      }

      // 4. Trim empty transparent margins so the isolated product scales crisply inside cards
      let minX = w;
      let minY = h;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const alpha = data[(y * w + x) * 4 + 3];
          if (alpha > 18) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX <= minX || maxY <= minY) {
        return { src, isCutout: false, width: natW, height: natH, aspect: natW / natH };
      }

      const cropW = maxX - minX + 1;
      const cropH = maxY - minY + 1;
      const pad = Math.round(Math.max(cropW, cropH) * 0.05);
      const outW = cropW + pad * 2;
      const outH = cropH + pad * 2;

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
      if (!outCtx) {
        return { src, isCutout: false, width: natW, height: natH, aspect: natW / natH };
      }
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = 'high';
      outCtx.drawImage(canvas, minX, minY, cropW, cropH, pad, pad, cropW, cropH);

      // Gentle clarity boost on small (< 520px) API packshots only
      if (Math.max(outW, outH) <= 520) {
        applySubtleSharpen(outCtx, outW, outH, 0.34);
      }

      const cutoutUrl = outCanvas.toDataURL('image/png');
      return {
        src: cutoutUrl,
        isCutout: true,
        width: outW,
        height: outH,
        aspect: outW / outH,
        canvas: outCanvas,
      };
    })
    .catch(() => {
      return { src, isCutout: false, width: 1, height: 1, aspect: 1 };
    });
}

/**
 * Cached async helper returning `{ src, isCutout, width, height, aspect, canvas? }`.
 */
export function getProductCutout(rawUrl, universe = 'skincare') {
  const resolved = resolveProductImage(rawUrl, universe);
  if (!isCutoutCandidateUrl(resolved)) {
    return Promise.resolve({ src: resolved, isCutout: false, width: 1, height: 1, aspect: 1 });
  }
  if (!cutoutCache.has(resolved)) {
    cutoutCache.set(resolved, processImageCutout(resolved));
  }
  return cutoutCache.get(resolved);
}

/**
 * React hook returning the cutout state for a product image.
 * Immediately returns `isCutout: false, isExternal: false, ready: true` for existing Rosée editorial assets.
 */
export function useProductCutout(rawUrl, universe = 'skincare') {
  const resolved = resolveProductImage(rawUrl, universe);
  const candidate = isCutoutCandidateUrl(resolved);

  const [state, setState] = useState(() => ({
    src: resolved,
    isCutout: false,
    isExternal: candidate,
    ready: !candidate,
    width: 0,
    height: 0,
    aspect: 1,
    canvas: null,
  }));

  useEffect(() => {
    const nextResolved = resolveProductImage(rawUrl, universe);
    const fallback = getFallbackProductImage(universe);
    const isExt = isCutoutCandidateUrl(nextResolved);

    if (!isExt) {
      setState({
        src: nextResolved || fallback,
        isCutout: false,
        isExternal: false,
        ready: true,
        width: 0,
        height: 0,
        aspect: 1,
        canvas: null,
      });
      return undefined;
    }

    let active = true;
    setState((prev) =>
      prev.src === nextResolved && prev.ready
        ? prev
        : {
            src: nextResolved,
            isCutout: false,
            isExternal: true,
            ready: false,
            width: 0,
            height: 0,
            aspect: 1,
            canvas: null,
          }
    );

    getProductCutout(rawUrl, universe).then((res) => {
      if (!active) return;
      setState({
        src: res.src || nextResolved || fallback,
        isCutout: Boolean(res.isCutout),
        isExternal: true,
        ready: true,
        width: res.width || 0,
        height: res.height || 0,
        aspect: res.aspect || 1,
        canvas: res.canvas || null,
      });
    });

    return () => {
      active = false;
    };
  }, [rawUrl, universe]);

  return state;
}

/**
 * Shared Rosée studio backdrop style specifically elevated for API-imported packshots:
 * - Skincare light: warm travertine/alabaster stone with soft sage & blush ambient light
 * - Skincare dark: espresso-travertine studio with muted sage/champagne rim lighting
 * - Make-up: deep velvet plum obsidian with champagne rim glow and crimson/shade depth
 */
export function getThemedBackdropStyle(universe = 'skincare', shadeHex = null, darkMode = false) {
  const isMakeup = universe === 'makeup';
  const accent =
    typeof shadeHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(shadeHex)
      ? shadeHex
      : isMakeup
        ? '#D9B68C'
        : '#A9BCA8';

  if (isMakeup) {
    return {
      backgroundColor: '#190C12',
      backgroundImage: [
        `radial-gradient(ellipse 72% 58% at 22% 14%, rgba(217, 182, 140, 0.24) 0%, rgba(217, 182, 140, 0) 64%)`,
        `radial-gradient(circle at 52% 48%, ${accent}52 0%, rgba(88, 28, 48, 0.42) 40%, rgba(28, 12, 19, 0) 72%)`,
        `radial-gradient(ellipse 85% 45% at 50% 96%, rgba(179, 18, 63, 0.24) 0%, rgba(18, 8, 12, 0) 70%)`,
        `linear-gradient(158deg, #3A1B27 0%, #241118 48%, #13080D 100%)`,
      ].join(', '),
    };
  }

  if (darkMode) {
    return {
      backgroundColor: '#211B18',
      backgroundImage: [
        `radial-gradient(ellipse 74% 58% at 20% 14%, rgba(246, 235, 224, 0.16) 0%, rgba(246, 235, 224, 0) 62%)`,
        `radial-gradient(circle at 76% 42%, ${accent}3A 0%, rgba(169, 188, 168, 0) 60%)`,
        `radial-gradient(ellipse 80% 42% at 26% 90%, rgba(232, 196, 192, 0.16) 0%, rgba(232, 196, 192, 0) 66%)`,
        `linear-gradient(158deg, #3A312C 0%, #26201D 52%, #181412 100%)`,
      ].join(', '),
    };
  }

  return {
    backgroundColor: '#E8DDD2',
    backgroundImage: [
      `radial-gradient(ellipse 72% 56% at 18% 12%, rgba(255, 251, 246, 0.72) 0%, rgba(255, 251, 246, 0) 62%)`,
      `radial-gradient(circle at 80% 38%, ${accent}52 0%, rgba(169, 188, 168, 0) 58%)`,
      `radial-gradient(ellipse 86% 48% at 24% 92%, rgba(232, 196, 192, 0.46) 0%, rgba(232, 196, 192, 0) 68%)`,
      `linear-gradient(158deg, #F3EBE2 0%, #E6DACD 48%, #D7C7B8 100%)`,
    ].join(', '),
  };
}

