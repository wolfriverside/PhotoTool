<script setup>
import { ref, onMounted, watch, onUnmounted, computed } from 'vue';
import { resizeGif } from '../utils/gifHandler';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';

// Configure pdfjs worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url
).toString();

const props = defineProps({
  imageSrc: {
    type: [String, Object], 
    required: false,
    default: null
  },
  originalMimeType: {
    type: String,
    default: null
  }
});

const emit = defineEmits(['reset', 'open-uploader']);

const imageElement = ref(null);
const internalImageSrc = ref(null);
const outputWidth = ref(0);
const outputHeight = ref(0);
const maintainAspectRatio = ref(true);
let isInternalUpdate = false;
const isProcessing = ref(false);
const targetSizeLimit = ref(0);

const naturalWidth = ref(0);
const naturalHeight = ref(0);
const outputQuality = ref(0.95);
const estimatedOutputSize = ref(0);
const isEstimatingSize = ref(false);
let estimateTimeout = null;

const formattedEstimatedSize = computed(() => {
    if (estimatedOutputSize.value === 0) return '尚未計算 (Uncalculated)';
    const bytes = estimatedOutputSize.value;
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    if (bytes < k) return bytes + ' Bytes';
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
});

// For PDF preview edge cases
const pdfDocument = ref(null);
const isPdf = computed(() => props.originalMimeType === 'application/pdf');

onMounted(async () => {
    if (!props.imageSrc) return;
    if (isPdf.value && typeof props.imageSrc === 'object') {
        isProcessing.value = true;
        try {
            const arrayBuffer = await props.imageSrc.arrayBuffer();
            pdfDocument.value = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            const page = await pdfDocument.value.getPage(1);
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvasContext: ctx, viewport }).promise;
            internalImageSrc.value = canvas.toDataURL('image/png');
        } catch (e) {
            console.error(e);
        } finally {
            isProcessing.value = false;
        }
    } else {
        internalImageSrc.value = typeof props.imageSrc === 'object' ? URL.createObjectURL(props.imageSrc) : props.imageSrc;
    }
});

watch(() => props.imageSrc, async (newVal) => {
    if (!newVal) {
        if (typeof internalImageSrc.value === 'string' && internalImageSrc.value.startsWith('blob:')) {
            URL.revokeObjectURL(internalImageSrc.value);
        }
        internalImageSrc.value = null;
        outputWidth.value = 0;
        outputHeight.value = 0;
        naturalWidth.value = 0;
        naturalHeight.value = 0;
        estimatedOutputSize.value = 0;
        return;
    }
    if (isPdf.value && typeof newVal === 'object') {
        // Handled in App.vue mount
    } else {
        if (typeof internalImageSrc.value === 'string' && internalImageSrc.value.startsWith('blob:')) {
            URL.revokeObjectURL(internalImageSrc.value);
        }
        internalImageSrc.value = typeof newVal === 'object' ? URL.createObjectURL(newVal) : newVal;
    }
});

onUnmounted(() => {
    if (pdfDocument.value) {
        pdfDocument.value.destroy();
    }
});

const onImageLoad = (e) => {
  naturalWidth.value = e.target.naturalWidth;
  naturalHeight.value = e.target.naturalHeight;
  
  if (outputWidth.value === 0 && outputHeight.value === 0) {
      outputWidth.value = naturalWidth.value;
      outputHeight.value = naturalHeight.value;
      
      if (targetSizeLimit.value > 0) {
          setTimeout(autoFitToSize, 50);
      } else {
          updateEstimatedSize();
      }
  } else {
      updateEstimatedSize();
  }
};

const toggleAspectRatio = () => {
  maintainAspectRatio.value = !maintainAspectRatio.value;
};

const triggerEstimate = () => {
    clearTimeout(estimateTimeout);
    estimateTimeout = setTimeout(updateEstimatedSize, 300);
};

watch(outputWidth, (newW) => {
  if (isInternalUpdate || !maintainAspectRatio.value || naturalWidth.value === 0) {
      if (!isInternalUpdate) triggerEstimate();
      return;
  }
  isInternalUpdate = true;
  const ratio = naturalWidth.value / naturalHeight.value;
  outputHeight.value = Math.max(1, Math.round(newW / ratio));
  setTimeout(() => { isInternalUpdate = false; triggerEstimate(); }, 0);
});

watch(outputHeight, (newH) => {
  if (isInternalUpdate || !maintainAspectRatio.value || naturalHeight.value === 0) {
      if (!isInternalUpdate) triggerEstimate();
      return;
  }
  isInternalUpdate = true;
  const ratio = naturalWidth.value / naturalHeight.value;
  outputWidth.value = Math.max(1, Math.round(newH * ratio));
  setTimeout(() => { isInternalUpdate = false; triggerEstimate(); }, 0);
});

// Discord display computation
const discordDisplayBounds = computed(() => {
    const w = outputWidth.value || 0;
    const h = outputHeight.value || 0;
    if (w === 0 || h === 0) return { width: 0, height: 0, originalW: w, originalH: h };
    
    let renderedW = w;
    let renderedH = h;
    
    if (renderedW > 400) {
        renderedW = 400;
        renderedH = renderedW * (h / w);
    }
    
    if (renderedH > 300) {
        renderedH = 300;
        renderedW = renderedH * (w / h);
    }
    
    return { 
        width: Math.round(renderedW), 
        height: Math.round(renderedH),
        originalW: w,
        originalH: h
    };
});

const estimateBlobSize = async (w, h, quality = outputQuality.value) => {
    if (props.originalMimeType === 'image/gif') {
        const fetchBlob = await fetch(props.imageSrc).then(r => r.blob());
        const resized = await resizeGif(fetchBlob, w, h);
        return resized.size;
    } else {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(imageElement.value, 0, 0, w, h);
        let ext = props.originalMimeType ? props.originalMimeType : 'image/png';
        const finalQuality = ext === 'image/jpeg' || ext === 'image/webp' ? quality : undefined;
        return new Promise(resolve => {
            canvas.toBlob(blob => resolve(blob ? blob.size : 0), ext, finalQuality);
        });
    }
};

const updateEstimatedSize = async () => {
    if (!internalImageSrc.value || outputWidth.value <= 0) {
        estimatedOutputSize.value = 0;
        return;
    }
    isEstimatingSize.value = true;
    try {
        let size = await estimateBlobSize(outputWidth.value, outputHeight.value, outputQuality.value);
        estimatedOutputSize.value = size;
    } catch(e) {
        console.error(e);
    } finally {
        isEstimatingSize.value = false;
    }
};

const autoFitToSize = async () => {
    if (!targetSizeLimit.value || targetSizeLimit.value == 0 || !internalImageSrc.value) {
        if (naturalWidth.value > 0) {
            isInternalUpdate = true;
            outputWidth.value = naturalWidth.value;
            outputHeight.value = naturalHeight.value;
            setTimeout(() => { isInternalUpdate = false; triggerEstimate(); }, 0);
        }
        return;
    }
    isProcessing.value = true;
    
    try {
        const limitBytes = targetSizeLimit.value * 1024 * 1024;
        
        if (props.originalMimeType === 'image/gif') {
            let currentSize = await estimateBlobSize(naturalWidth.value, naturalHeight.value, 0.95);
            let scaleFactor = Math.sqrt(limitBytes / currentSize) * 0.95;
            if (scaleFactor > 3) scaleFactor = 3;
            
            let finalW = Math.max(1, Math.floor(naturalWidth.value * scaleFactor));
            let finalH = Math.max(1, Math.floor(naturalHeight.value * scaleFactor));
            
            isInternalUpdate = true;
            outputWidth.value = finalW;
            outputHeight.value = finalH;
            setTimeout(() => { isInternalUpdate = false; updateEstimatedSize(); }, 0);
            
        } else {
            let low = 0.05;
            let high = 8.0;
            let bestScale = 1.0;
            let finalQuality = 0.95;
            
            for (let i = 0; i < 9; i++) {
                let mid = (low + high) / 2;
                let testW = Math.max(1, Math.floor(naturalWidth.value * mid));
                let testH = Math.max(1, Math.floor(naturalHeight.value * mid));
                
                if (testW > 8000 || testH > 8000) {
                    high = mid;
                    continue;
                }
                
                let size = await estimateBlobSize(testW, testH, 0.95);
                if (size <= limitBytes) {
                    bestScale = mid;
                    low = mid;
                } else {
                    high = mid;
                }
            }
            
            isInternalUpdate = true;
            outputWidth.value = Math.max(1, Math.floor(naturalWidth.value * bestScale));
            outputHeight.value = Math.max(1, Math.floor(naturalHeight.value * bestScale));
            outputQuality.value = finalQuality;
            setTimeout(() => { isInternalUpdate = false; updateEstimatedSize(); }, 0);
        }
    } catch (e) {
        console.error("Auto Fit Error:", e);
    } finally {
        isProcessing.value = false;
    }
};

const handleDownload = async () => {
    if (isProcessing.value || !internalImageSrc.value) return;

    if (props.originalMimeType === 'image/gif') {
        try {
            isProcessing.value = true;
            const blob = await fetch(props.imageSrc).then(r => r.blob());
            const resizedGifBlob = await resizeGif(blob, parseInt(outputWidth.value), parseInt(outputHeight.value));
            
            const url = URL.createObjectURL(resizedGifBlob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'edited-animation.gif'; 
            link.click();
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error("GIF Error:", error);
            alert("Failed to process animated GIF.");
        } finally {
            isProcessing.value = false;
        }
        return;
    }

    try {
        const canvas = document.createElement('canvas');
        canvas.width = parseInt(outputWidth.value);
        canvas.height = parseInt(outputHeight.value);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(imageElement.value, 0, 0, canvas.width, canvas.height);
        
        let ext = props.originalMimeType ? props.originalMimeType : 'image/png';
        const finalExt = ext.split('/')[1] === 'jpeg' ? 'jpg' : ext.split('/')[1];
        const quality = ext === 'image/jpeg' || ext === 'image/webp' ? outputQuality.value : undefined;
        
        canvas.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `edited-image.${finalExt}`; 
            link.click();
            URL.revokeObjectURL(url);
        }, ext, quality);
    } catch (e) {
        console.error("Resize Error:", e);
    }
};
</script>

<template>
  <div class="editor-container glass">
    <div class="canvas-wrapper" style="display: none;">
      <img 
        v-if="internalImageSrc"
        ref="imageElement" 
        :src="internalImageSrc" 
        @load="onImageLoad"
      />
    </div>

    <!-- Overlay Details -->
    <div v-if="isProcessing || isEstimatingSize" class="processing-overlay">
       <div class="spinner"></div>
       <p>{{ isProcessing ? '精確計算及調整中 / Auto Scaling...' : '估算檔案大小中 / Estimating...' }}</p>
    </div>

    <div class="controls-panel">
      <!-- Dimensions Row -->
      <div class="control-row" v-if="internalImageSrc">
        <div class="input-group">
          <label class="input-hint">強制大小限制:</label>
          <select v-model="targetSizeLimit" @change="autoFitToSize" class="format-select">
            <option :value="0">不限制 (Free)</option>
            <option :value="10">&le; 10 MB</option>
            <option :value="50">&le; 50 MB</option>
            <option :value="500">&le; 500 MB</option>
          </select>
        </div>

        <div class="input-group">
          <label class="input-hint">Width (px)</label>
          <input type="number" v-model.number="outputWidth" min="1" class="number-input" />
        </div>

        <div class="link-icon" :class="{ 'active': maintainAspectRatio }" @click="toggleAspectRatio" title="Maintain Aspect Ratio">
          <span v-if="maintainAspectRatio">🔗</span>
          <span v-else class="unlocked">🔓</span>
        </div>

        <div class="input-group">
          <label class="input-hint">Height (px)</label>
          <input type="number" v-model.number="outputHeight" min="1" class="number-input" />
        </div>
      </div>
      
      <!-- Size Display -->
      <div class="predict-row" v-if="internalImageSrc">
          <div class="size-badge" :class="{'limit-ok': targetSizeLimit > 0 && estimatedOutputSize <= targetSizeLimit * 1024 * 1024}">
             預計轉換後大小: {{ formattedEstimatedSize }}
             <span v-if="targetSizeLimit > 0"> (限制 {{ targetSizeLimit }} MB)</span>
          </div>
      </div>

      <!-- Actions Row -->
      <div class="actions-row">
        <button class="btn btn-secondary" @click="$emit('open-uploader')">重新選取檔案</button>
        <button class="btn btn-secondary" @click="$emit('reset')" v-if="internalImageSrc">還原</button>
        <button class="btn btn-primary" @click="handleDownload" :disabled="!internalImageSrc || isProcessing">
            匯出並下載
        </button>
      </div>

      <template v-if="internalImageSrc">
          <div class="separator"></div>

          <div class="dimension-feedback">
              匯出尺寸: <strong>{{ discordDisplayBounds.originalW }}x{{ discordDisplayBounds.originalH }} px</strong> 
              <span class="arrow">→</span> 
              Discord 預覽顯示: <strong>{{ discordDisplayBounds.width }}x{{ discordDisplayBounds.height }} px</strong>
          </div>

          <div class="preview-container fade-in">
            <div class="preview-box discord">
              <div class="message-group">
                <div class="avatar"></div>
                <div class="message-content">
                  <div class="username-row">
                      <span class="username">User</span>
                      <span class="timestamp">Today at 12:00 PM</span>
                  </div>
                  <div class="image-attachment">
                       <img 
                        :src="internalImageSrc" 
                        :style="{ 
                          width: discordDisplayBounds.width + 'px',
                          height: discordDisplayBounds.height + 'px'
                        }" 
                        class="preview-image" 
                       />
                  </div>
                </div>
              </div>
            </div>
          </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.editor-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 800px;
  position: relative;
  overflow: hidden;
  padding: 2rem;
  gap: 1.5rem;
  border-radius: 1rem;
}

.processing-overlay {
  position: absolute;
  top: 0; left: 0; right: 0; bottom: 0;
  background: rgba(15, 23, 42, 0.85);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: white;
  z-index: 10;
  border-radius: 1rem;
  font-weight: 500;
}

.spinner {
  width: 40px; height: 40px;
  border: 4px solid rgba(255, 255, 255, 0.1);
  border-left-color: var(--accent-primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin-bottom: 1rem;
}

@keyframes spin { to { transform: rotate(360deg); } }

.controls-panel {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.control-row {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
  align-items: flex-end;
  justify-content: center;
  background: var(--bg-secondary);
  padding: 1.25rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border-color);
}

.input-group {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}

.input-hint {
    font-size: 0.85rem;
    color: var(--text-secondary);
    font-weight: 500;
}

.format-select {
    padding: 0.6rem 1rem;
    border-radius: 0.5rem;
    background: var(--bg-primary);
    color: var(--text-primary);
    border: 1px solid var(--border-color);
    font-size: 0.95rem;
    outline: none;
    cursor: pointer;
}

.number-input {
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  color: var(--text-primary);
  padding: 0.6rem 1rem;
  border-radius: 0.5rem;
  width: 100px;
  font-size: 0.95rem;
}

.predict-row {
    display: flex;
    justify-content: center;
}

.size-badge {
    background: rgba(59, 130, 246, 0.1);
    color: var(--accent-primary);
    border: 1px dashed var(--accent-primary);
    padding: 0.6rem 1.2rem;
    border-radius: 0.5rem;
    font-size: 0.95rem;
    font-weight: 600;
}

.limit-ok {
    background: rgba(16, 185, 129, 0.1);
    color: #10b981;
    border-color: #10b981;
}

.actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  justify-content: center;
}

.btn {
    padding: 0.75rem 1.5rem;
    border-radius: 0.5rem;
    font-weight: 600;
    cursor: pointer;
    border: none;
    transition: all 0.2s;
    font-size: 0.95rem;
}

.btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.btn-secondary {
    background: var(--bg-tertiary);
    color: var(--text-primary);
    border: 1px solid var(--border-color);
}
.btn-secondary:hover { background: var(--border-color); }

.btn-primary {
    background: var(--accent-primary);
    color: white;
}
.btn-primary:hover:not(:disabled) { background: #2563eb; }

.link-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  cursor: pointer;
  border-radius: 0.5rem;
  transition: all 0.2s ease;
  font-size: 1.25rem;
  user-select: none;
  background: var(--bg-tertiary);
  border: 1px solid var(--border-color);
  margin-bottom: 2px;
}

.link-icon.active {
  color: var(--accent-primary);
  background: rgba(59, 130, 246, 0.15);
  border-color: var(--accent-primary);
}

.unlocked {
  filter: grayscale(1);
  opacity: 0.6;
}

.separator {
    width: 100%;
    height: 1px;
    background: var(--border-color);
    margin: 0.5rem 0;
}

.dimension-feedback {
    text-align: center;
    background: rgba(88, 101, 242, 0.1);
    color: var(--text-primary);
    border: 1px solid rgba(88, 101, 242, 0.5);
    padding: 0.75rem;
    border-radius: 0.5rem;
    font-size: 0.9rem;
}

.dimension-feedback strong {
    color: #5865F2;
}

.dimension-feedback .arrow {
    margin: 0 0.5rem;
    color: var(--text-secondary);
}

/* Discord Preview Area */
.preview-container {
    display: flex;
    justify-content: center;
}

.preview-box {
    background: #313338;
    border-radius: 0.5rem;
    padding: 1rem;
    width: 100%;
    max-width: 500px;
}

.message-group {
    display: flex;
    gap: 1rem;
}

.avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: #5865F2;
    flex-shrink: 0;
}

.message-content {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}

.username-row {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
}

.username {
    color: white;
    font-weight: 500;
}

.timestamp {
    color: #949BA4;
    font-size: 0.75rem;
}

.image-attachment {
    margin-top: 0.25rem;
    border-radius: 0.25rem;
    overflow: hidden;
    background: #2B2D31;
}

.preview-image {
    display: block;
    object-fit: cover;
}

.fade-in {
    animation: fadeIn 0.3s ease-in;
}

@keyframes fadeIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
}
</style>
