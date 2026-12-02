import type { SceneDoc } from '../../splat-engine/sceneDoc.ts'

/** A small scene for the pixel play test page: a round of turf with a pond dug into it and a fire on logs beside it. */
export const PLAY_SCENE: SceneDoc = {
  name: 'Pond and fire',
  loop: 12,
  light: { from: [-0.4, 0.8, 0.45], ambient: 0.5, shadow: 0.7 },
  palette: [
    '#0a0f1e', '#141c36', '#1f2d55', '#2f477d',
    '#10241c', '#1b3a2a', '#2c5a38', '#4a8048', '#79a85a',
    '#2a1c16', '#4a3020', '#6e4a2e', '#9a6d43',
    '#3a3a48', '#5d5c6c', '#8a8898', '#c2c0cc', '#f4f1e4',
    '#d9541e', '#f59a2a', '#ffd166', '#fff3b0',
  ],
  sky: ['#2f477d', '#8fb0d8'],
  look: { dither: 0.5, glow: 1.5 },
  camera: { target: [0, 0.3, 0], distance: 4, azimuth: 20, elevation: 16 },
  parts: [
    {
      shape: {
        kind: 'cut',
        shape: { kind: 'cylinder', at: [0, -0.4, 0], height: 0.4, r: 1.4 },
        hole: { kind: 'ball', at: [-0.35, 0, 0.2], r: [0.6, 0.18, 0.5] },
      },
      paint: { kind: 'faces', top: { kind: 'clumps', size: 0.3, base: '#2c5a38', colors: ['#4a8048', '#1b3a2a'], seed: 3 }, side: '#4a3020' },
    },
    { shape: { kind: 'cone', from: [0.55, 0.03, -0.45], to: [0.85, 0.03, -0.35], r: 0.035 }, paint: '#6e4a2e' },
    { shape: { kind: 'cone', from: [0.6, 0.03, -0.25], to: [0.8, 0.03, -0.55], r: 0.035 }, paint: '#4a3020' },
    { shape: { kind: 'sphere', at: [0.2, 0.05, 0.75], r: 0.12 }, paint: '#5d5c6c' },
  ],
  water: { level: -0.05, from: [-1.0, -0.35], to: [0.3, 0.75], color: '#1f2d55' },
  fires: [{ at: [0.7, 0.04, -0.4], r: 0.1, height: 0.4, lit: 'always' }],
  lights: [{ at: [0.7, 0.3, -0.4], color: '#f59a2a', strength: 3, range: 1.2, lit: 'always', flicker: { by: 0.2, times: 11 }, fire: 0 }],
}
