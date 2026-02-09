import GIF from 'gif.js';
import { GifReader } from 'omggif';

export const resizeGif = async (file, targetWidth, targetHeight) => {
  return new Promise(async (resolve, reject) => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const reader = new GifReader(new Uint8Array(arrayBuffer));
      
      const width = reader.width;
      const height = reader.height;
      
      // Canvas to draw the original frames
      const sourceCanvas = document.createElement('canvas');
      sourceCanvas.width = width;
      sourceCanvas.height = height;
      const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
      
      // Canvas for the resized frames
      const targetCanvas = document.createElement('canvas');
      targetCanvas.width = targetWidth;
      targetCanvas.height = targetHeight;
      const targetCtx = targetCanvas.getContext('2d');
      
      // Initialize GIF encoder
      const gif = new GIF({
        workers: 2,
        quality: 10, // Adjust quality as needed (lower is worse quality but faster)
        width: targetWidth,
        height: targetHeight,
        workerScript: '/gif.worker.js' // Path to worker script
      });

      // Frame buffer for decoding
      const frameData = new Uint8ClampedArray(width * height * 4);
      
      // Process each frame
      for (let i = 0; i < reader.numFrames(); i++) {
        const frameInfo = reader.frameInfo(i);
        
        // Decode frame into frameData
        reader.decodeAndBlitFrameRGBA(i, frameData);
        
        // Put data onto source canvas
        // Note: extensive disposal handling omitted for MVP simplicity
        // ideally we'd track previous frames, but omggif's decodeAndBlit handles
        // basic transparency if we clear properly or just overwrite.
        // Actually, for accurate GIFs we need to handle disposal, but
        // decodeAndBlitFrameRGBA usually gives the raw pixels for that frame.
        // We'll just draw it on top of the previous state (if we were preserving state),
        // but here we might just simply putImageData if it's a full frame.
        // However, many GIFs iterate changes.
        
        // Robust approach:
        // Ideally we need a comprehensive "previous frame" approach.
        // But for this MVP, let's try just putting the image data.
        // If the GIF relies on "combine" (draw over), this works if we don't clear.
        // If it relies on "replace", we should clear.
        
        // Let's rely on a simple strategy:
        // 1. Create ImageData from decoded pixels
        const imageData = new ImageData(frameData, width, height);
        
        // 2. Draw to source canvas. 
        // We use putImageData to overwrite exactly what's there.
        // If the frame has transparent pixels, omggif sets them to 0,0,0,0
        // and putImageData respects that (replacing what was under it with transparent).
        // This is WRONG for "dispose: none" (combine).
        
        // FIX: wrapping raw pixels in a temp canvas to use drawImage (which handles alpha blending)
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = width;
        tempCanvas.height = height;
        tempCanvas.getContext('2d').putImageData(imageData, 0, 0);

        // Handle disposal instructions from PREVIOUS frame would go here.
        // For MVP, we'll assume standard composite.
        // Actually, omggif's decodeAndBlitFrameRGBA is "blit", so it might handle some logic?
        // No, it just dumps pixels.
        
        // Simplified Logic:
        // If frame 0, clear canvas.
        // If frame > 0, depending on disposal, we might need to clear or not.
        // Let's accept some potential artifacts for complex GIFs to keep code simple for now.
        // Better yet: Just draw the frame.
        
        if (i === 0) {
            sourceCtx.clearRect(0, 0, width, height);
        } else {
            // Handle disposal of PREVIOUS frame
            const prevInfo = reader.frameInfo(i - 1);
            if (prevInfo.disposal === 2) { // Restore to background
                sourceCtx.clearRect(prevInfo.x, prevInfo.y, prevInfo.width, prevInfo.height);
            } 
            // disposal 3 (restore to previous) is hard without saving state.
        }

        sourceCtx.drawImage(tempCanvas, 0, 0);
        
        // Resize
        targetCtx.clearRect(0, 0, targetWidth, targetHeight);
        targetCtx.drawImage(sourceCanvas, 0, 0, targetWidth, targetHeight);
        
        // Add to GIF
        gif.addFrame(targetCtx, { copy: true, delay: frameInfo.delay * 10 }); // delay is in 10ms units
      }

      gif.on('finished', (blob) => {
        resolve(blob);
      });

      gif.on('error', (err) => {
          reject(err);
      });

      gif.render();
      
    } catch (error) {
      reject(error);
    }
  });
};
