import { LIMITS } from '../types';

export interface CompressedPhoto {
  dataUrl: string;
  width: number;
  height: number;
  byteEstimate: number;
}

/**
 * Comprime la foto capturada o subida en el navegador mediante <canvas>
 * para que la imagen JPEG quepa con margen bajo el límite de 350 KB de Firestore.
 */
export async function compressImageBlob(blob: Blob): Promise<CompressedPhoto> {
  if (blob.type && !blob.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido.');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = objectUrl;
    });

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    let targetW = Math.max(1, Math.round(img.width * scale));
    let targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('La compresión de imagen no está disponible en este navegador.');

    const qualities = [0.76, 0.62, 0.48, 0.36];
    for (let attempt = 0; attempt < 2; attempt++) {
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const q of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        if (dataUrl.length <= LIMITS.PHOTO_DATA_URL_MAX - 10000) {
          return {
            dataUrl,
            width: targetW,
            height: targetH,
            byteEstimate: Math.round((dataUrl.length * 3) / 4),
          };
        }
      }

      targetW = Math.max(320, Math.round(targetW * 0.72));
      targetH = Math.max(320, Math.round(targetH * 0.72));
    }

    throw new Error('La imagen sigue siendo demasiado grande tras comprimirla. Prueba con una foto más sencilla.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressPhotoFile(file: File): Promise<CompressedPhoto> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido.');
  }
  return compressImageBlob(file);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}
