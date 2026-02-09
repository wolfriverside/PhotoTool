<script setup>
import { ref, onMounted, watch } from 'vue';
import { resizeGif } from '../utils/gifHandler';

const props = defineProps({
  imageSrc: {
    type: String,
    required: true
  },
  originalMimeType: {
    type: String,
    default: null
  }
});

const emit = defineEmits(['reset']);

const imageElement = ref(null);
const outputWidth = ref(0);
const outputHeight = ref(0);
const maintainAspectRatio = ref(true);
let isInternalUpdate = false;
const previewMode = ref('none');
const isProcessing = ref(false);

const naturalWidth = ref(0);
const naturalHeight = ref(0);

const onImageLoad = (e) => {
  naturalWidth.value = e.target.naturalWidth;
  naturalHeight.value = e.target.naturalHeight;
  
  // Initialize outputs
  outputWidth.value = naturalWidth.value;
  outputHeight.value = naturalHeight.value;
};

const toggleAspectRatio = () => {
  maintainAspectRatio.value = !maintainAspectRatio.value;
};

watch(outputWidth, (newW) => {
  if (isInternalUpdate || !maintainAspectRatio.value || naturalWidth.value === 0) return;
  isInternalUpdate = true;
  const ratio = naturalWidth.value / naturalHeight.value;
  outputHeight.value = Math.round(newW / ratio);
  setTimeout(() => { isInternalUpdate = false; }, 0);
});

watch(outputHeight, (newH) => {
  if (isInternalUpdate || !maintainAspectRatio.value || naturalHeight.value === 0) return;
  isInternalUpdate = true;
  const ratio = naturalWidth.value / naturalHeight.value;
  outputWidth.value = Math.round(newH * ratio);
  setTimeout(() => { isInternalUpdate = false; }, 0);
});

const handleDownload = async () => {
  if (isProcessing.value) return;

  // ANIMATED GIF HANDLING
  if (props.originalMimeType === 'image/gif') {
      try {
          isProcessing.value = true;
          const response = await fetch(props.imageSrc);
          const blob = await response.blob();
          
          const resizedGifBlob = await resizeGif(blob, parseInt(outputWidth.value), parseInt(outputHeight.value));
          
          const url = URL.createObjectURL(resizedGifBlob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'edited-animation.gif'; 
          link.click();
          URL.revokeObjectURL(url);
      } catch (error) {
          console.error("GIF Processing Error:", error);
          alert("Failed to process animated GIF.");
      } finally {
          isProcessing.value = false;
      }
      return;
  }

  // STATIC IMAGE HANDLING
  try {
      const canvas = document.createElement('canvas');
      canvas.width = parseInt(outputWidth.value);
      canvas.height = parseInt(outputHeight.value);
      const ctx = canvas.getContext('2d');
      
      // Use high quality scaling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Draw image to canvas
      // We need to use the actual image element or a new Image object.
      // Since we have imageElement ref which is an <img>, we can use it.
      if (!imageElement.value) throw new Error("Image not loaded");
      
      // We must draw the image stretching to the full canvas size
      ctx.drawImage(imageElement.value, 0, 0, canvas.width, canvas.height);

      let mimeType = props.originalMimeType || 'image/png';
      
      const ext = mimeType.split('/')[1] || 'png';
      const filename = `edited-image.${ext}`;

      canvas.toBlob((blob) => {
        if (!blob) {
            alert("Canvas export failed");
            return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename; 
        link.click();
        URL.revokeObjectURL(url);
      }, mimeType);

  } catch (e) {
      console.error("Resize Error:", e);
      alert("Failed to resize image");
  }
};
</script>

<template>
  <div class="editor-container glass">
    <div class="canvas-wrapper">
      <!-- Main Preview: CSS based resizing -->
      <!-- object-fit: fill ensures it stretches to the aspect-ratio box -->
      <!-- We use a container or directly style the img -->
      <!-- If we simply style the img with aspect-ratio, it will resize itself. -->
      <!-- Max dimensions ensure it fits on screen. -->
      <img 
        ref="imageElement" 
        :src="imageSrc" 
        alt="Image to edit" 
        @load="onImageLoad"
        :style="{
            aspectRatio: `${outputWidth} / ${outputHeight}`,
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'fill'
        }"
      />
      
      <!-- Processing Overlay -->
      <div v-if="isProcessing" class="processing-overlay">
          <div class="spinner"></div>
          <p>Processing...</p>
      </div>
    </div>

    <div class="controls-panel">
      <!-- Resize Output Row -->
      <div class="resize-row">
        <label>
          Width (px):
          <input type="number" v-model.number="outputWidth" min="1" />
        </label>

        <!-- Aspect Ratio Lock Icon -->
        <div 
            class="link-icon" 
            :class="{ 'active': maintainAspectRatio }"
            @click="toggleAspectRatio"
            title="Maintain Aspect Ratio"
        >
          <span v-if="maintainAspectRatio">🔗</span>
          <span v-else class="unlocked">🔓</span>
        </div>

        <label>
          Height (px):
          <input type="number" v-model.number="outputHeight" min="1" />
        </label>
      </div>

      <!-- Actions Row -->
      <div class="actions-row">
        <button class="secondary" @click="$emit('reset')">Cancel</button>
        <button class="primary" @click="handleDownload">Download</button>
      </div>

      <div class="separator" style="width: 100%; height: 1px; margin: 1rem 0;"></div>

      <!-- Social Media Preview Controls -->
      <div class="preview-controls">
        <span style="color: var(--text-secondary); align-self: center;">Preview:</span>
        <button :class="{ active: previewMode === 'none' }" @click="previewMode = 'none'">None</button>
        <button :class="{ active: previewMode === 'discord' }" @click="previewMode = 'discord'">Discord</button>
        <button :class="{ active: previewMode === 'instagram' }" @click="previewMode = 'instagram'">Instagram</button>
      </div>

      <!-- Preview Container -->
      <div v-if="previewMode !== 'none'" class="preview-container fade-in">
        
        <!-- Discord Preview -->
        <div v-if="previewMode === 'discord'" class="preview-box discord">
          <div class="message-group">
            <div class="avatar"></div>
            <div class="message-content">
              <div class="username-row">
                  <span class="username">User</span>
                  <span class="timestamp">Today at 12:00 PM</span>
              </div>
              <div class="image-attachment">
                   <img 
                    :src="imageSrc" 
                    :style="{ 
                      maxWidth: outputWidth + 'px', 
                      aspectRatio: `${outputWidth}/${outputHeight}` 
                    }" 
                    class="preview-image" 
                   />
              </div>
            </div>
          </div>
        </div>

        <!-- Instagram Preview -->
        <div v-if="previewMode === 'instagram'" class="preview-box instagram">
          <div class="dm-group">
              <div class="avatar"></div>
              <div class="dm-bubble">
                   <img 
                    :src="imageSrc" 
                    :style="{ 
                      maxWidth: outputWidth + 'px', 
                      aspectRatio: `${outputWidth}/${outputHeight}` 
                    }" 
                    class="preview-image" 
                   />
              </div>
          </div>
        </div>

      </div>
    </div>
  </div>
</template>

<style scoped>
.editor-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 1000px;
  overflow: hidden;
  padding: 1.5rem;
  gap: 1.5rem;
}

.canvas-wrapper {
  height: 500px; /* Constrain height */
  background: #000;
  border-radius: 0.5rem;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

/* Ensure image respects the wrapper but allows aspect ratio distortion */
.canvas-wrapper img {
  display: block;
  /* max-width/height handled inline for dynamic aspect ratio */
}

.controls-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.resize-row, .actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  justify-content: center;
}

button {
  background: var(--bg-tertiary);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
  padding: 0.5rem 1rem;
  border-radius: 0.5rem;
  font-weight: 500;
}

button:hover {
  background: var(--bg-secondary);
  border-color: var(--accent-primary);
}

button.primary {
  background: var(--accent-primary);
  border-color: var(--accent-primary);
}

button.primary:hover {
  background: #2563eb; /* Darker blue */
}

button.secondary {
  background: transparent;
  border-color: var(--text-secondary);
}

button.active {
  background: var(--accent-primary);
  border-color: var(--accent-primary);
  color: white;
}

input[type="number"] {
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  color: var(--text-primary);
  padding: 0.5rem;
  border-radius: 0.25rem;
  width: 80px;
}

label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-secondary);
}

.link-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  cursor: pointer;
  border-radius: 0.25rem;
  transition: all 0.2s ease;
  font-size: 1.25rem;
  user-select: none;
}

.link-icon:hover {
  background: var(--bg-tertiary);
}

.link-icon.active {
  color: var(--accent-primary);
  background: rgba(59, 130, 246, 0.1);
}

.unlocked {
  filter: grayscale(1);
  opacity: 0.7;
}

.processing-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: white;
  z-index: 10;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 4px solid rgba(255, 255, 255, 0.1);
  border-left-color: var(--accent-primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin-bottom: 1rem;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* Discord Style Re-affirmation if needed (mostly global but good to be safe) */
.preview-box.discord .image-attachment img {
    /* Ensure preview image also respects aspect ratio */
    object-fit: fill; 
}
</style>
