'use client';

import { useEffect, useRef } from 'react';
import type { HandSigns } from '@/client/signs/useHandSigns';

/** The joints that bones run between, in MediaPipe's numbering. */
const FINGERS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];

/** The signer's own camera, like a mirror, with the joints that were found drawn on it. */
export function HandPreview({ camera, watch }: Pick<HandSigns, 'camera' | 'watch'>) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = video.current;
    if (!element || !camera) return;
    camera.attach(element);
    return () => {
      camera.detach(element);
    };
  }, [camera]);

  useEffect(() => watch(({ hands }) => {
    const surface = canvas.current;
    const context = surface?.getContext('2d');
    if (!surface || !context || !video.current?.videoHeight) return;
    surface.width = video.current.videoWidth;
    surface.height = video.current.videoHeight;
    const unit = surface.height;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const { points } of hands) {
      // A dark line under a light one is visible on any skin and any background.
      for (const [color, width] of [['#12131f', 0.02], ['#ffd54a', 0.009]] as const) {
        context.strokeStyle = color;
        context.lineWidth = width * unit;
        context.beginPath();
        for (const finger of FINGERS) {
          finger.forEach((joint, index) => {
            const { x, y } = points[joint];
            if (index === 0) context.moveTo(x * unit, y * unit);
            else context.lineTo(x * unit, y * unit);
          });
        }
        context.stroke();
      }
    }
  }), [watch]);

  return (
    <div className="relative -scale-x-100 overflow-hidden rounded-lg bg-night">
      <video ref={video} muted playsInline aria-label="Your camera" className="block w-full" />
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
    </div>
  );
}
