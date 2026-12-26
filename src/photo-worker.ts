// Encode away from the animation loop. On busy mobile renderers a main-thread
// canvas can wait many seconds for an idle slice before it starts encoding.
self.onmessage = async ({ data: frame }: MessageEvent<ImageBitmap>) => {
  try {
    const canvas = new OffscreenCanvas(frame.width, frame.height)
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw Error('无法读取照片')
    ctx.drawImage(frame, 0, 0)
    self.postMessage(await canvas.convertToBlob({ type: 'image/png' }))
  } catch {
    self.postMessage(null)
  } finally {
    frame.close()
  }
}
