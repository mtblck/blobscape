import { pixelSceneBuffers } from '../../splat-engine/pixel/index.ts'
import { cutPiece, type PixelPieceAsk, type PixelPieceDone } from './pixelCut.ts'

// Scene Creator's cutting for the pixel renderer: one piece a job, answered with its number
self.onmessage = (ev: MessageEvent<PixelPieceAsk>) => {
  const { id, job } = ev.data
  const post = (m: PixelPieceDone, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
  try {
    const piece = cutPiece(job)
    post({ id, piece }, pixelSceneBuffers(piece.scene))
  } catch (e) {
    post({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
