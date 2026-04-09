<script setup>
import { ref } from 'vue'
import heic2any from 'heic2any'
import UTIF from 'utif'

const emit = defineEmits(['image-selected'])
const isDragging = ref(false)
const isProcessing = ref(false)
const fileInput = ref(null)

const handleDragOver = (e) => {
  e.preventDefault()
  isDragging.value = true
}

const handleDragLeave = (e) => {
  e.preventDefault()
  isDragging.value = false
}

const handleDrop = (e) => {
  e.preventDefault()
  isDragging.value = false
  const files = e.dataTransfer.files
  if (files.length > 0) {
    processFile(files[0])
  }
}

const handleFileChange = (e) => {
  const files = e.target.files
  if (files.length > 0) {
    processFile(files[0])
  }
}

const triggerFileInput = () => {
  if (!isProcessing.value) {
    fileInput.value.click()
  }
}

const processFile = async (file) => {
  const fileType = file.type.toLowerCase()
  const fileName = file.name.toLowerCase()
  
  // Supported standard types
  if (fileType.match('image.*') && !fileType.includes('heic') && !fileType.includes('tiff')) {
    emit('image-selected', { blob: file, originalMimeType: fileType, fileName: file.name })
    return
  }

  // Handle PDF
  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    emit('image-selected', { blob: file, originalMimeType: 'application/pdf', fileName: file.name })
    return
  }

  isProcessing.value = true

  try {
    // Handle HEIC
    if (fileName.endsWith('.heic') || fileType.includes('heic')) {
      const convertedBlob = await heic2any({
        blob: file,
        toType: 'image/png', // Convert to PNG for browser compatibility
        quality: 1
      })
      // If result is array, take first (animation frames?)
      const finalBlob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob
      emit('image-selected', { blob: finalBlob, originalMimeType: 'image/heic', fileName: file.name })
    }
    // Handle TIFF
    else if (fileName.endsWith('.tiff') || fileName.endsWith('.tif') || fileType.includes('tiff')) {
      const arrayBuffer = await file.arrayBuffer()
      const ifds = UTIF.decode(arrayBuffer)
      UTIF.decodeImage(arrayBuffer, ifds[0])
      const rgba = UTIF.toRGBA8(ifds[0])
      
      const canvas = document.createElement('canvas')
      canvas.width = ifds[0].width
      canvas.height = ifds[0].height
      const ctx = canvas.getContext('2d')
      const imageData = ctx.createImageData(canvas.width, canvas.height)
      imageData.data.set(rgba)
      ctx.putImageData(imageData, 0, 0)
      
      canvas.toBlob((blob) => {
        emit('image-selected', { blob: blob, originalMimeType: 'image/tiff', fileName: file.name })
      }, 'image/png')
    }
    // Fallback/Error
    else {
      alert('Unsupported file type')
    }
  } catch (error) {
    console.error(error)
    alert('Error processing image')
  } finally {
    isProcessing.value = false
  }
}

defineExpose({ triggerFileInput })
</script>

<template>
  <div 
    class="uploader-container glass"
    :class="{ 'dragging': isDragging, 'processing': isProcessing }"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
    @click="triggerFileInput"
  >
    <div class="content" v-if="!isProcessing">
      <div class="icon-wrapper">
        <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
          <circle cx="8.5" cy="8.5" r="1.5"></circle>
          <polyline points="21 15 16 10 5 21"></polyline>
        </svg>
      </div>
      <h2>Upload Image</h2>
      <p>Drag & drop or click to browse</p>
      <p class="sub-text">JPG, PNG, GIF, WebP, BMP, HEIC, TIFF, PDF</p>
    </div>
    <div class="content" v-else>
       <div class="spinner"></div>
       <p>Processing...</p>
    </div>

    <input 
      type="file" 
      ref="fileInput" 
      accept="image/*,.heic,.tiff,.tif,.pdf" 
      class="hidden-input"
      @click.stop
      @change="(e) => { handleFileChange(e); e.target.value = ''; }"
    />
  </div>
</template>

<style scoped>
.uploader-container {
  width: 100%;
  max-width: 600px;
  height: 400px;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s ease;
  border: 2px dashed var(--border-color);
}

.uploader-container:hover,
.uploader-container.dragging {
  border-color: var(--accent-primary);
  background: rgba(59, 130, 246, 0.1);
  transform: translateY(-2px);
}

.content {
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.uploader-container.compact-mode {
  height: auto;
  min-height: 120px;
  max-width: 800px;
}

.uploader-container.compact-mode .content {
    flex-direction: row;
    gap: 1.5rem;
}

.uploader-container.compact-mode .icon-wrapper {
    margin-bottom: 0;
}

.uploader-container.compact-mode h2 {
    margin-bottom: 0;
    font-size: 1.25rem;
}

.uploader-container.compact-mode p.sub-text {
    display: none;
}

.uploader-container.mini-mode {
    height: 60px;
    min-height: 60px;
    padding: 0 1.5rem;
    max-width: 800px;
    border-radius: 0.5rem;
}

.uploader-container.mini-mode .content {
    flex-direction: row;
    gap: 1rem;
}

.uploader-container.mini-mode .icon-wrapper {
    margin-bottom: 0;
    transform: scale(0.6);
}

.uploader-container.mini-mode h2 {
    margin-bottom: 0;
    font-size: 1.1rem;
}

.uploader-container.mini-mode p {
    font-size: 0.9rem;
    margin: 0;
}

.uploader-container.mini-mode p.sub-text {
    display: none;
}

.icon-wrapper {
  color: var(--accent-primary);
  margin-bottom: 1.5rem;
}

h2 {
  font-size: 1.5rem;
  margin-bottom: 0.5rem;
  color: var(--text-primary);
}

p {
  color: var(--text-secondary);
  font-size: 1rem;
}

.sub-text {
  font-size: 0.875rem;
  margin-top: 0.5rem;
  opacity: 0.7;
}

.hidden-input {
  display: none;
}
.uploader-container.processing {
  cursor: wait;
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
</style>
