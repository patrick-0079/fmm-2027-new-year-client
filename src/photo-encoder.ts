import PhotoWorker from './photo-worker.ts?worker&inline'

// Both paths take the snapshot during the rendered frame, before WebGL
// clears its drawing buffer. Only one shot can be in progress at a time.
export function capturePNG(canvas: HTMLCanvasElement, mobile: boolean) {
  return new Promise<Blob>((resolve, reject) => {
    let worker: Worker | undefined
    let finished = false
    const timer = window.setTimeout(fail, 8000)
    function finish(blob: Blob | null) {
      if (finished) return
      finished = true
      window.clearTimeout(timer)
      worker?.terminate()
      if (blob?.size && blob.type === 'image/png') resolve(blob)
      else reject(Error('照片编码失败'))
    }
    function fail() {
      finish(null)
    }
    if (
      mobile &&
      typeof createImageBitmap === 'function' &&
      typeof OffscreenCanvas !== 'undefined' &&
      typeof OffscreenCanvas.prototype.convertToBlob === 'function'
    ) {
      try {
        const encoder = (worker = new PhotoWorker())
        encoder.onmessage = ({ data }) => finish(data)
        encoder.onerror = encoder.onmessageerror = fail
        createImageBitmap(canvas)
          .then((frame) => {
            if (finished) return frame.close()
            try {
              encoder.postMessage(frame, [frame])
            } catch {
              frame.close()
              fail()
            }
          })
          .catch(fail)
        return
      } catch {
        // Older WebViews may expose OffscreenCanvas but disallow workers.
        worker?.terminate()
      }
    }
    try {
      canvas.toBlob(finish, 'image/png')
    } catch {
      fail()
    }
  })
}
