import { SCHEMA_LIMITS } from '../types/inventory';

export async function compressImageFileToDataUrl(
  file: File,
  maxBytes: number = SCHEMA_LIMITS.PHOTO_DATA_URL_MAX
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no compatible.'));
      img.onload = () => {
        const maxDim = 720;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxBytes && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > maxBytes) {
          reject(new Error('La imagen sigue siendo muy pesada después de comprimirla.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function readAttachmentToDataUrl(
  file: File,
  maxBytes = SCHEMA_LIMITS.DOC_FILE_DATA_URL_MAX
): Promise<{ dataUrl: string; fileName: string }> {
  if (file.type.startsWith('image/')) {
    const dataUrl = await compressImageFileToDataUrl(file, maxBytes);
    return { dataUrl, fileName: file.name.slice(0, SCHEMA_LIMITS.DOC_FILE_NAME_MAX) };
  }

  return new Promise((resolve, reject) => {
    if (file.size > 140 * 1024) {
      reject(
        new Error(
          'El documento supera 140 KB. Sube una fotografía o un PDF liviano (<= 140 KB).'
        )
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => {
      const dataUrl = String(reader.result);
      if (dataUrl.length > maxBytes) {
        reject(new Error('El archivo codificado excede el límite permitido.'));
        return;
      }
      resolve({ dataUrl, fileName: file.name.slice(0, SCHEMA_LIMITS.DOC_FILE_NAME_MAX) });
    };
    reader.readAsDataURL(file);
  });
}
