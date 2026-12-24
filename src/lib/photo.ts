const LONG_SIDE = 1000

/**
 * Draws the photo onto a small canvas and saves that as a new JPEG. Only pixels survive, so the
 * location and other details a phone hides in a photo are gone before anything is sent.
 */
async function shrink(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const scale = Math.min(1, LONG_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('no canvas')
  // Clear parts of a PNG would turn black in a JPEG.
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('no photo'))), 'image/jpeg', 0.82))
}

export async function shrinkFile(file: File): Promise<Blob> {
  // An <img> turns the photo the right way up in every browser we support.
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return await shrink(img, img.naturalWidth, img.naturalHeight)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const shrinkFrame = (video: HTMLVideoElement) => shrink(video, video.videoWidth, video.videoHeight)
