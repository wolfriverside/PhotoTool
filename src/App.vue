<script setup>
import { ref } from 'vue'
import ImageUploader from './components/ImageUploader.vue'
import ImageEditor from './components/ImageEditor.vue'

const currentImage = ref(null)
const isEditing = ref(false)
const originalMimeType = ref(null)

const handleImageSelected = (payload) => {
  const file = payload.blob || payload // fallback if just file
  const mime = payload.originalMimeType || file.type
  
  if (file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      currentImage.value = e.target.result;
      originalMimeType.value = mime;
      isEditing.value = true;
    };
    reader.readAsDataURL(file);
  }
}

const handleReset = () => {
  currentImage.value = null;
  originalMimeType.value = null;
  isEditing.value = false;
}
</script>

<template>
  <div class="app-container">
    <header class="fade-in">
      <h1>PhotoTool</h1>
      <p>Premium Image Cropping & Resizing</p>
    </header>

    <main>
      <transition name="fade" mode="out-in">
        <ImageUploader 
          v-if="!isEditing" 
          @image-selected="handleImageSelected" 
        />
        <ImageEditor 
          v-else 
          :image-src="currentImage" 
          :original-mime-type="originalMimeType"
          @reset="handleReset"
        />
      </transition>
    </main>
  </div>
</template>

<style scoped>
.app-container {
  max-width: 1200px;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2rem;
}

header {
  text-align: center;
  margin-top: 2rem;
}

h1 {
  font-size: 3rem;
  background: linear-gradient(135deg, var(--accent-primary), var(--accent-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  margin-bottom: 0.5rem;
}

p {
  color: var(--text-secondary);
  font-size: 1.1rem;
}

main {
  width: 100%;
  display: flex;
  justify-content: center;
}

/* Vue Transitions */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
