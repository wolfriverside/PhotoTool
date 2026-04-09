<script setup>
import { ref, watch, onMounted, computed } from 'vue';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import { resizeGif } from '../utils/gifHandler';

// pdfjsLib config
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url
).toString();

const props = defineProps({
  fileBlob: { type: [Object, File, String], default: null },
  originalMimeType: { type: String, default: null },
  originalFileName: { type: String, default: '' }
});

const emit = defineEmits(['open-uploader']);

const targetFormat = ref('image/png');
const isPdf = computed(() => props.originalMimeType === 'application/pdf');

// Dimensions
const baseWidth = ref(0);
const baseHeight = ref(0);
const outputWidth = ref(0);
const outputHeight = ref(0);
const step = ref(1);
const fileSizeBytes = ref(0);

const formattedFileSize = computed(() => {
    if (!fileSizeBytes.value) return '';
    const bytes = fileSizeBytes.value;
    const k = 1024;
    if (bytes < k) return bytes + ' Bytes';
    const sizes = ['KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i - 1];
});

const isProcessing = ref(false);
const readyBlob = ref(null);
const readyUrl = ref(null);
const readyExtension = ref('');

// Load Image to get dimensions
const loadImageInfo = async () => {
    if (!props.fileBlob || isPdf.value) return;
    
    // reset
    readyBlob.value = null;
    if (readyUrl.value) { URL.revokeObjectURL(readyUrl.value); readyUrl.value = null; }

    fileSizeBytes.value = props.fileBlob.size || 0;

    const url = typeof props.fileBlob === 'string' ? props.fileBlob : URL.createObjectURL(props.fileBlob);
    const img = new Image();
    img.onload = () => {
        baseWidth.value = img.naturalWidth;
        baseHeight.value = img.naturalHeight;
        outputWidth.value = img.naturalWidth;
        outputHeight.value = img.naturalHeight;
        if (typeof props.fileBlob !== 'string') URL.revokeObjectURL(url);
    };
    img.src = url;
};

onMounted(() => {
    loadImageInfo();
    if (isPdf.value) {
        targetFormat.value = 'application/zip';
    } else if (props.originalMimeType === 'image/jpeg' || props.originalMimeType === 'image/webp') {
       targetFormat.value = props.originalMimeType;
    } else if (props.originalMimeType === 'image/gif') {
       targetFormat.value = 'image/gif';
    }
});

watch(() => props.fileBlob, () => {
    loadImageInfo();
    if (isPdf.value) targetFormat.value = 'application/zip';
    else if (props.originalMimeType === 'image/gif') targetFormat.value = 'image/gif';
});

const changeSize = (direction) => {
    if (baseWidth.value === 0) return;
    const s = parseInt(step.value) || 1;
    const delta = direction > 0 ? s : -s;
    
    let newWidth = outputWidth.value + delta;
    if (newWidth < 1) newWidth = 1;
    
    // Calculate new height to maintain aspect ratio perfectly
    const newHeight = Math.round(newWidth * (baseHeight.value / baseWidth.value));
    
    outputWidth.value = newWidth;
    outputHeight.value = newHeight;
};

const handleExport = async () => {
    if (!props.fileBlob) {
        alert('請先選取檔案 (Please select a file first)');
        return;
    }

    isProcessing.value = true;
    readyBlob.value = null;
    if (readyUrl.value) { URL.revokeObjectURL(readyUrl.value); readyUrl.value = null; }

    try {
        if (isPdf.value && targetFormat.value === 'application/zip') {
             const arrayBuffer = await props.fileBlob.arrayBuffer();
             const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
             const zip = new JSZip();
             for (let i = 1; i <= pdf.numPages; i++) {
                 const page = await pdf.getPage(i);
                 const viewport = page.getViewport({ scale: 2.0 }); 
                 const canvas = document.createElement('canvas');
                 canvas.width = viewport.width;
                 canvas.height = viewport.height;
                 await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
                 const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
                 if (blob) {
                     zip.file(`page_${i}.png`, blob);
                 }
             }
             readyBlob.value = await zip.generateAsync({ type: 'blob' });
             readyExtension.value = 'zip';

        } else if (targetFormat.value === 'image/gif' && props.originalMimeType === 'image/gif') {
            // Wait for fetch if it's a string, otherwise directly use blob
            let blob = props.fileBlob;
            if (typeof blob === 'string') {
                blob = await fetch(blob).then(r => r.blob());
            }
            if (outputWidth.value !== baseWidth.value || outputHeight.value !== baseHeight.value) {
                readyBlob.value = await resizeGif(blob, parseInt(outputWidth.value), parseInt(outputHeight.value));
            } else {
                readyBlob.value = blob; // NO resize requested
            }
            readyExtension.value = 'gif';

        } else {
             // Image processing (Canvas)
             const image = new Image();
             const sourceUrl = typeof props.fileBlob === 'string' ? props.fileBlob : URL.createObjectURL(props.fileBlob);
             
             await new Promise((resolve, reject) => { 
                image.onload = resolve; 
                image.onerror = reject;
                image.src = sourceUrl; 
             });

             const canvas = document.createElement('canvas');
             canvas.width = parseInt(outputWidth.value) || image.width;
             canvas.height = parseInt(outputHeight.value) || image.height;
             const ctx = canvas.getContext('2d');
             
             if (targetFormat.value === 'image/jpeg') {
                 ctx.fillStyle = '#FFFFFF';
                 ctx.fillRect(0, 0, canvas.width, canvas.height);
             }
             
             ctx.imageSmoothingEnabled = true;
             ctx.imageSmoothingQuality = 'high';
             ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
             
             readyBlob.value = await new Promise(resolve => canvas.toBlob(resolve, targetFormat.value, 0.9));
             
             let ext = targetFormat.value.split('/')[1] || 'png';
             if (ext === 'jpeg') ext = 'jpg';
             readyExtension.value = ext;

             if (typeof props.fileBlob !== 'string') URL.revokeObjectURL(sourceUrl);
        }
        
        if (readyBlob.value) {
            readyUrl.value = URL.createObjectURL(readyBlob.value);
            fileSizeBytes.value = readyBlob.value.size;
        }
    } catch (e) {
        console.error("Export Error: ", e);
        alert('輸出失敗 (Export Failed)');
    } finally {
        isProcessing.value = false;
    }
};

const handleDownload = () => {
    if (!readyUrl.value) {
        alert('請先輸出檔案 (Please export the file first)');
        return;
    }
    const link = document.createElement('a');
    link.href = readyUrl.value;
    link.download = `output.${readyExtension.value}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};
</script>

<template>
  <div class="unified-tool-container glass">
     <!-- Overlay for processing -->
     <div v-if="isProcessing" class="processing-overlay">
        <div class="spinner"></div>
        <p>處理中 / Processing...</p>
     </div>

     <!-- Row 1: Actions -->
     <div class="control-row row-actions">
         <div class="upload-group">
             <button class="btn btn-secondary" @click="emit('open-uploader')">選取檔案</button>
             <div class="current-file-name" v-if="originalFileName" title="原始檔案">
                 <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle; margin-right:4px;"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>
                 {{ originalFileName }}
             </div>
         </div>
         
         <div class="format-wrapper">
             <span class="input-hint">選擇轉換格式:</span>
             <select v-model="targetFormat" class="format-select">
                 <option value="image/png" v-if="!isPdf">PNG</option>
                 <option value="image/jpeg" v-if="!isPdf">JPEG</option>
                 <option value="image/webp" v-if="!isPdf">WEBP</option>
                 <option v-if="originalMimeType === 'image/gif'" value="image/gif">GIF</option>
                 <option v-if="isPdf" value="application/zip">ZIP (PDF to PNGs)</option>
             </select>
         </div>

         <button class="btn btn-primary" @click="handleExport">輸出檔案</button>
         <button class="btn btn-success" @click="handleDownload" :disabled="!readyUrl">下載</button>
     </div>

     <!-- Row 2: Zoom / Dimensions -->
     <div class="control-row row-resize" v-if="!isPdf && outputWidth > 0">
         <span class="label">
             預設檔案大小: {{ outputWidth }}x{{ outputHeight }} 
             <span v-if="formattedFileSize" class="size-hint">({{ formattedFileSize }})</span>
         </span>
         
         <div class="zoom-controls">
             <button class="zoom-btn" @click="changeSize(-1)">-</button>
             <input type="number" v-model.number="step" min="1" class="step-input" title="增減像素量" />
             <button class="zoom-btn" @click="changeSize(1)">+</button>
         </div>
     </div>
  </div>
</template>

<style scoped>
.unified-tool-container {
    position: relative;
    padding: 1.5rem 2rem;
    border-radius: 1rem;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    max-width: 800px;
    width: 100%;
    margin: 0 auto;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
}

.processing-overlay {
  position: absolute;
  top: 0; left: 0; right: 0; bottom: 0;
  background: rgba(15, 23, 42, 0.8);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: white;
  z-index: 10;
  border-radius: 1rem;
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

.control-row {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
    justify-content: center;
}

.btn {
    padding: 0.6rem 1.2rem;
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
    background: var(--bg-secondary);
    color: var(--text-primary);
    border: 1px solid var(--border-color);
}
.btn-secondary:hover { background: var(--border-color); }

.btn-primary {
    background: var(--accent-primary);
    color: white;
}
.btn-primary:hover { background: #2563eb; }

.btn-success {
    background: #10b981; /* green */
    color: white;
}
.btn-success:hover:not(:disabled) { background: #059669; }

.upload-group {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.4rem;
}

.current-file-name {
    font-size: 0.8rem;
    color: var(--text-secondary);
    max-width: 150px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    background: rgba(255,255,255,0.05);
    padding: 0.2rem 0.5rem;
    border-radius: 0.25rem;
    display: flex;
    align-items: center;
}

.format-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.2rem;
}

.input-hint {
    font-size: 0.75rem;
    color: var(--text-secondary);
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

.row-resize {
    justify-content: center;
    background: var(--bg-secondary);
    padding: 0.75rem 1.5rem;
    border-radius: 0.5rem;
    border: 1px dashed var(--border-color);
}

.label {
    color: var(--text-primary);
    font-weight: 500;
    margin-right: 1rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.size-hint {
    color: var(--text-secondary);
    font-size: 0.85rem;
    font-weight: normal;
}

.zoom-controls {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.zoom-btn {
    width: 32px;
    height: 32px;
    border-radius: 0.5rem;
    border: 1px solid var(--border-color);
    background: var(--bg-primary);
    color: var(--text-primary);
    font-weight: bold;
    cursor: pointer;
    font-size: 1.2rem;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
}
.zoom-btn:hover {
    background: var(--accent-primary);
    color: white;
    border-color: var(--accent-primary);
}

.step-input {
    width: 60px;
    text-align: center;
    padding: 0.4rem;
    border-radius: 0.25rem;
    border: 1px solid var(--border-color);
    background: var(--bg-primary);
    color: var(--text-primary);
    font-weight: 600;
}
</style>
