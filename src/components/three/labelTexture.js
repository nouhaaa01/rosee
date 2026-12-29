import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/**
 * Découpe un titre long en 1 ou 2 lignes équilibrées pour un rendu net sur le flacon 3D.
 */
function wrapLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Rosée'];
  const lines = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        current = words.slice(i).join(' ');
        break;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Génère une CanvasTexture ultra-nette (sans flou mipmap) directement intégrée
 * à la surface 3D du produit (marque, nom exact, filet fin et contenance).
 */
export function useProductLabelTexture({
  brand = 'ROSÉE',
  title = 'Sérum Rose de Dadès',
  volume = '30 ml',
  subtitle = '',
  ink = '#1E1416',
  accent = '#9C7540',
  layout = 'bottle', // 'bottle' | 'jar' | 'cap' | 'band' | 'barrel'
  isRtl = false,
}) {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;

    const width = layout === 'band' ? 1536 : layout === 'barrel' ? 384 : 1024;
    const height = layout === 'jar' ? 512 : layout === 'band' ? 384 : layout === 'barrel' ? 1536 : 1024;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if ('direction' in ctx) {
      ctx.direction = isRtl ? 'rtl' : 'ltr';
    }

    const brandText = String(brand || 'ROSÉE').toUpperCase();
    const titleText = String(title || '').trim();
    const volumeText = String(volume || '').trim();
    const subText = String(subtitle || '').trim();

    if (layout === 'band') {
      // Gravure horizontale haute précision (bouchon élixir / couvercle palette)
      ctx.fillStyle = ink;
      ctx.font = '700 96px "Fraunces", Georgia, serif';
      ctx.fillText(brandText, width / 2, subText ? height * 0.42 : height * 0.5, width - 120);

      if (subText) {
        ctx.fillStyle = accent;
        ctx.font = '600 40px "Manrope", sans-serif';
        ctx.fillText(subText, width / 2, height * 0.74, width - 140);
      }
    } else if (layout === 'barrel') {
      // Marquage longitudinal ultra-net pour crayon / pinceau
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = ink;
      ctx.font = '700 64px "Fraunces", "Tajawal", Georgia, serif';
      const line = volumeText ? `${brandText}  ·  ${titleText}  ·  ${volumeText}` : `${brandText}  ·  ${titleText}`;
      ctx.fillText(line, 0, 0, height - 160);
      ctx.restore();
    } else if (layout === 'cap') {
      // Gravure compacte haute netteté (capot rouge à lèvres / tube mascara)
      ctx.fillStyle = ink;
      ctx.font = '700 72px "Fraunces", Georgia, serif';
      ctx.fillText(brandText, width / 2, height * 0.3, width - 120);

      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(width * 0.34, height * 0.42);
      ctx.lineTo(width * 0.66, height * 0.42);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '600 48px "Fraunces", "Tajawal", Georgia, serif';
      const lines = wrapLines(ctx, titleText, width - 140, 2);
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, width / 2, height * (0.54 + idx * 0.11), width - 140);
      });

      if (volumeText) {
        ctx.fillStyle = accent;
        ctx.font = '600 34px "Manrope", sans-serif';
        ctx.fillText(volumeText, width / 2, height * 0.84);
      }
    } else if (layout === 'jar') {
      // Étiquette horizontale nette sur pot de crème
      ctx.fillStyle = ink;
      ctx.font = '700 54px "Manrope", sans-serif';
      ctx.fillText(brandText, width / 2, height * 0.22, width - 140);

      ctx.font = '600 54px "Fraunces", "Tajawal", Georgia, serif';
      const lines = wrapLines(ctx, titleText, width - 160, 2);
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, width / 2, height * (0.48 + idx * 0.16), width - 160);
      });

      ctx.fillStyle = accent;
      ctx.font = '600 32px "Manrope", sans-serif';
      const bottomLine = subText ? `${volumeText} · ${subText}` : volumeText;
      ctx.fillText(bottomLine, width / 2, height * 0.86, width - 140);
    } else {
      // Flacon sérum / nettoyant : typographie haute densité sans flou
      ctx.fillStyle = ink;
      ctx.font = '700 54px "Manrope", sans-serif';
      ctx.fillText(brandText, width / 2, height * 0.2, width - 140);

      ctx.font = '600 64px "Fraunces", "Tajawal", Georgia, serif';
      const lines = wrapLines(ctx, titleText, width - 160, 2);
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, width / 2, height * (0.42 + idx * 0.13), width - 160);
      });

      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(width * 0.35, height * 0.64);
      ctx.lineTo(width * 0.65, height * 0.64);
      ctx.stroke();

      if (subText) {
        ctx.fillStyle = ink;
        ctx.font = '600 32px "Manrope", "Tajawal", sans-serif';
        ctx.fillText(subText.toUpperCase(), width / 2, height * 0.74, width - 150);
      }

      if (volumeText) {
        ctx.fillStyle = ink;
        ctx.font = '600 36px "Manrope", sans-serif';
        ctx.fillText(volumeText, width / 2, height * 0.85, width - 140);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    // Désactive le mipmapping pour supprimer le flou typographique en rotation rapide ou oblique
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 16;
    tex.needsUpdate = true;
    return tex;
  }, [brand, title, volume, subtitle, ink, accent, layout, isRtl]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  return texture;
}
