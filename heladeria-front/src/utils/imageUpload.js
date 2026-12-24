const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const fileToResizedDataUrl = (file, maxDimension = 512) => new Promise((resolve, reject) => {
  if (!file) {
    reject(new Error('Selecciona una imagen.'));
    return;
  }
  if (!String(file.type || '').startsWith('image/')) {
    reject(new Error('El archivo debe ser una imagen PNG, JPG, WEBP o GIF.'));
    return;
  }
  if (file.size > MAX_FILE_BYTES) {
    reject(new Error('La imagen supera el tamaño máximo permitido (5 MB).'));
    return;
  }

  const reader = new FileReader();
  reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
  reader.onload = () => {
    const image = new Image();
    image.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
    image.onload = () => {
      try {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        if (!width || !height) {
          reject(new Error('La imagen no tiene dimensiones válidas.'));
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        const targetWidth = Math.max(1, Math.round(width * scale));
        const targetHeight = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('No se pudo procesar la imagen en este navegador.'));
          return;
        }
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, targetWidth, targetHeight);
        resolve(canvas.toDataURL('image/png'));
      } catch (error) {
        reject(new Error('No se pudo procesar la imagen seleccionada.'));
      }
    };
    image.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
});
