<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url
).toString();

const props = defineProps({
  fileBlob: {
    type: [Object, File],
    required: true
  },
  originalMimeType: {
    type: String,
    required: true
  }
});

const emit = defineEmits(['reset']);

const outputFormat = ref('image/png');
const compressTo1MB = ref(false);
const isProcessing = ref(false);
const estimatedSize = ref("...");
const fileInfo = ref({ name: 'Uploaded File', size: '0 MB' });

const isPdf = computed(() => props.originalMimeType === 'application/pdf');

const formatBytes = (bytes, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

const estimateSize = async () => {
    if (compressTo1MB.value && !isPdf.value) {
        estimatedSize.value = "< 1 MB (Auto Compress)";
        return;
    }

    estimatedSize.value = "Estimating...";
    try {
        if (isPdf.value) {
           const arrayBuffer = await props.fileBlob.arrayBuffer();
           const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
           const page = await pdf.getPage(1);
           const viewport = page.getViewport({ scale: 1.5 });
           const canvas = document.createElement('canvas');
           canvas.width = viewport.width;
           canvas.height = viewport.height;
           const ctx = canvas.getContext('2d');
           await page.render({ canvasContext: ctx, viewport }).promise;
           
           canvas.toBlob((blob) => {
               if (blob) {
                   const total = blob.size * pdf.numPages;
                   estimatedSize.value = formatBytes(total);
               } else {
                   estimatedSize.value = "Unknown";
               }
           }, 'image/png');
        } else {
            const image = new Image();
            const url = URL.createObjectURL(props.fileBlob);
            image.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = image.width;
                canvas.height = image.height;
                const ctx = canvas.getContext('2d');
                if (outputFormat.value === 'image/jpeg') {
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                }
                ctx.drawImage(image, 0, 0);
                
                canvas.toBlob((blob) => {
                    if (blob) estimatedSize.value = formatBytes(blob.size);
                    URL.revokeObjectURL(url);
                }, outputFormat.value, 0.9);
            };
            image.src = url;
        }
    } catch (e) {
        console.error("Size estimate error", e);
        estimatedSize.value = "Failed to estimate";
    }
};

onMounted(() => {
    if (props.fileBlob.name) {
        fileInfo.value.name = props.fileBlob.name;
    }
    if (props.fileBlob.size) {
        fileInfo.value.size = formatBytes(props.fileBlob.size);
    }

    if (isPdf.value) {
        outputFormat.value = 'application/zip';
    } else if (props.originalMimeType === 'image/jpeg' || props.originalMimeType === 'image/webp') {
        outputFormat.value = props.originalMimeType;
    } else {
        outputFormat.value = 'image/png';
    }
    
    estimateSize();
});

watch([outputFormat, compressTo1MB], estimateSize);

const handleDownload = (url, filename) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename; 
    link.click();
    URL.revokeObjectURL(url);
};

const compressTargetImage = async (image, targetFormat) => {
    let quality = 0.9;
    let scale = 1.0;
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    const tryGenerate = () => new Promise(resolve => {
        canvas.width = Math.max(1, Math.floor(image.width * scale));
        canvas.height = Math.max(1, Math.floor(image.height * scale));
        if (targetFormat === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(resolve, targetFormat, quality);
    });

    let blob = await tryGenerate();
    const TARGET = 1024 * 1024; // 1MB

    while (blob && blob.size > TARGET && (quality > 0.1 || scale > 0.1)) {
        if (targetFormat === 'image/jpeg' || targetFormat === 'image/webp') {
            if (quality > 0.3) {
                quality -= 0.2;
            } else {
                scale *= 0.8;
            }
        } else {
            scale *= 0.8;
        }
        blob = await tryGenerate();
    }
    
    return blob;
};

const handleConvert = async () => {
    isProcessing.value = true;
    try {
        if (isPdf.value && outputFormat.value === 'application/zip') {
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
           const zipBlob = await zip.generateAsync({ type: 'blob' });
           const url = URL.createObjectURL(zipBlob);
           handleDownload(url, 'documents.zip');
        } else if (outputFormat.value === 'image/gif' && props.originalMimeType === 'image/gif') {
            const url = URL.createObjectURL(props.fileBlob);
            handleDownload(url, props.fileBlob.name || 'animation.gif');
        } else {
            const image = new Image();
            const url = URL.createObjectURL(props.fileBlob);
            await new Promise((resolve, reject) => { 
                image.onload = resolve; 
                image.onerror = reject;
                image.src = url; 
            });

            let finalBlob;
            if (compressTo1MB.value && props.fileBlob.size > 1024 * 1024) {
                finalBlob = await compressTargetImage(image, outputFormat.value);
            } else {
                const canvas = document.createElement('canvas');
                canvas.width = image.width;
                canvas.height = image.height;
                const ctx = canvas.getContext('2d');
                if (outputFormat.value === 'image/jpeg') {
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                }
                ctx.drawImage(image, 0, 0);
                finalBlob = await new Promise(resolve => canvas.toBlob(resolve, outputFormat.value, 0.9));
            }
            
            let ext = outputFormat.value.split('/')[1] || 'png';
            if (ext === 'jpeg') ext = 'jpg';
            
            if (finalBlob) {
                const outUrl = URL.createObjectURL(finalBlob);
                let baseName = fileInfo.value.name.split('.')[0] || 'converted';
                if (compressTo1MB.value) baseName += '_compressed';
                handleDownload(outUrl, `${baseName}.${ext}`);
                URL.revokeObjectURL(outUrl);
            }
            URL.revokeObjectURL(url);
        }
    } catch(e) {
        console.error("Format conversion failed", e);
        alert("Error during conversion.");
    } finally {
        isProcessing.value = false;
    }
}
</script>

<template>
  <div class="converter-container glass">
    
    <div v-if="isProcessing" class="processing-overlay">
        <div class="spinner"></div>
        <p>Processing & Converting File...</p>
    </div>

    <div class="file-info-panel">
        <div class="icon-wrap">
            <span v-if="isPdf">📄</span>
            <span v-else>🎑</span>
        </div>
        <div class="meta">
            <div class="filename">{{ fileInfo.name }}</div>
            <div class="filesize">Original: {{ fileInfo.size }}</div>
        </div>
    </div>

    <div class="controls-panel">
      <div class="format-row">
        <label>
          Export Format:
          <select v-model="outputFormat" class="format-select">
            <option value="image/png" v-if="!isPdf">PNG</option>
            <option value="image/jpeg" v-if="!isPdf">JPEG</option>
            <option value="image/webp" v-if="!isPdf">WEBP</option>
            <option value="image/bmp" v-if="!isPdf">BMP</option>
            <option v-if="originalMimeType === 'image/gif'" value="image/gif">GIF</option>
            <option v-if="isPdf" value="application/zip">ZIP (All PDF Pages to PNG)</option>
          </select>
        </label>
      </div>

      <div class="options-row" v-if="!isPdf">
          <label class="checkbox-label">
              <input type="checkbox" v-model="compressTo1MB" />
              <span>壓縮至 1 MB 以下 (透過降畫質/縮尺寸)</span>
          </label>
      </div>

      <div class="predict-row">
          <div class="size-badge">
             Predicted Output: {{ estimatedSize }}
          </div>
      </div>

      <div class="separator"></div>

      <div class="actions-row">
        <button class="primary" @click="handleConvert">Convert & Download</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.converter-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 600px;
  overflow: hidden;
  padding: 2.5rem;
  gap: 2rem;
  position: relative;
  border-radius: 1rem;
}

.file-info-panel {
    display: flex;
    align-items: center;
    gap: 1.5rem;
    padding: 1.5rem;
    background: var(--bg-tertiary);
    border-radius: 0.5rem;
    border: 1px solid var(--border-color);
}

.icon-wrap {
    font-size: 3rem;
}

.meta {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}

.filename {
    font-weight: 600;
    color: var(--text-primary);
    font-size: 1.25rem;
    word-break: break-all;
}

.filesize {
    color: var(--text-secondary);
    font-size: 0.9rem;
}

.controls-panel {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.format-row, .predict-row, .actions-row, .options-row {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  justify-content: center;
}

.checkbox-label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
    font-weight: 500;
    color: var(--text-primary);
}

select.format-select {
    background: var(--bg-primary);
    color: var(--text-primary);
    border: 1px solid var(--border-color);
    padding: 0.75rem 1rem;
    border-radius: 0.5rem;
    outline: none;
    cursor: pointer;
    font-size: 1rem;
    min-width: 200px;
}

label {
  display: flex;
  align-items: center;
  gap: 1rem;
  color: var(--text-secondary);
  font-weight: 500;
}

.size-badge {
    background: rgba(59, 130, 246, 0.1);
    color: var(--accent-primary);
    border: 1px dashed var(--accent-primary);
    padding: 0.5rem 1rem;
    border-radius: 0.5rem;
    font-size: 0.95rem;
    font-weight: 600;
}

.separator {
    width: 100%;
    height: 1px;
    background: var(--border-color);
}

button {
  background: var(--bg-tertiary);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

button:hover {
  background: var(--bg-secondary);
  border-color: var(--accent-primary);
}

button.primary {
  background: var(--accent-primary);
  border-color: var(--accent-primary);
  color: white;
}

button.primary:hover {
  background: #2563eb; 
}

.processing-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(15, 23, 42, 0.9);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: white;
  z-index: 10;
  border-radius: 1rem;
}

.spinner {
  width: 50px;
  height: 50px;
  border: 4px solid rgba(255, 255, 255, 0.1);
  border-left-color: var(--accent-primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin-bottom: 1.5rem;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
