<script setup>
import { ref } from 'vue'
import ImageUploader from './components/ImageUploader.vue'
import ImageEditor from './components/ImageEditor.vue'
import UnifiedTool from './components/UnifiedTool.vue'

const currentMode = ref('convert') // default to 'convert'
const currentImage = ref(null)
const originalMimeType = ref(null)
const originalFileName = ref('')
const isSidebarOpen = ref(true)
const globalUploader = ref(null)

const setMode = (mode) => {
  if (currentMode.value !== mode) {
      currentMode.value = mode;
  }
}

const toggleSidebar = () => {
    isSidebarOpen.value = !isSidebarOpen.value;
}

const openUploader = () => {
    if (globalUploader.value) {
        globalUploader.value.triggerFileInput();
    }
}

const handleImageSelected = (payload) => {
  const file = payload.blob || payload;
  const mime = payload.originalMimeType || file.type;
  const name = payload.fileName || file.name || 'Unknown';
  
  if (file) {
      currentImage.value = file; 
      originalMimeType.value = mime;
      originalFileName.value = name;
  }
}

const handleReset = () => {
  currentImage.value = null;
  originalMimeType.value = null;
  originalFileName.value = '';
}
</script>

<template>
  <div class="layout-container">
    <!-- Sidebar -->
    <aside :class="['sidebar', { 'collapsed': !isSidebarOpen }]" class="glass">
        <div class="sidebar-header">
            <h1 v-if="isSidebarOpen">PhotoTool</h1>
            <div class="hamburger" @click="toggleSidebar">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
            </div>
        </div>

        <nav class="sidebar-nav" v-show="isSidebarOpen">
            <div 
                class="nav-item" 
                :class="{ active: currentMode === 'convert' }"
                @click="setMode('convert')"
            >
                <span class="icon">🗂️</span>
                <div class="nav-text">
                    <strong>實用</strong>
                    <span>各式檔案轉換</span>
                </div>
            </div>

            <div 
                class="nav-item" 
                :class="{ active: currentMode === 'resize' }"
                @click="setMode('resize')"
            >
                <span class="icon">✨</span>
                <div class="nav-text">
                    <strong>私設</strong>
                    <span>聊天軟體圖樣增縮</span>
                </div>
            </div>
        </nav>
    </aside>

    <!-- Main Content -->
    <main class="main-content">
      <div class="integrated-layout">
        <template v-if="currentMode === 'convert'">
            <UnifiedTool 
                :file-blob="currentImage"
                :original-mime-type="originalMimeType"
                :original-file-name="originalFileName"
                @open-uploader="openUploader"
            />
        </template>
        <template v-else-if="currentMode === 'resize'">
            <div class="tool-content" style="flex-direction: column; gap: 1rem; align-items: center;">
                <ImageUploader 
                    @image-selected="handleImageSelected" 
                    class="mini-mode"
                />
                <ImageEditor 
                    :image-src="currentImage" 
                    :original-mime-type="originalMimeType"
                    @reset="handleReset"
                    @open-uploader="openUploader"
                />
            </div>
        </template>
      </div>
      <ImageUploader 
          ref="globalUploader"
          @image-selected="handleImageSelected"
          style="position: absolute; width: 0; height: 0; overflow: hidden; opacity: 0;"
      />
    </main>
  </div>
</template>

<style scoped>
.layout-container {
    display: flex;
    height: 100vh;
    width: 100vw;
    overflow: hidden;
    background: var(--bg-primary);
}

.sidebar {
    width: 280px;
    height: 100%;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--border-color);
    transition: width 0.3s ease;
    flex-shrink: 0;
    z-index: 100;
}

.sidebar.collapsed {
    width: 70px;
}

.sidebar-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 1.5rem 1rem;
    height: 80px;
}

.sidebar-header h1 {
    font-size: 1.5rem;
    margin: 0;
    background: linear-gradient(135deg, var(--accent-primary), var(--accent-secondary));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    white-space: nowrap;
}

.hamburger {
    cursor: pointer;
    color: var(--text-secondary);
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 0.5rem;
    transition: background 0.2s;
}

.hamburger:hover {
    background: var(--bg-tertiary);
    color: var(--text-primary);
}

.sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0 1rem;
}

.nav-item {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem;
    border-radius: 0.5rem;
    cursor: pointer;
    transition: all 0.2s;
    border: 1px solid transparent;
}

.nav-item:hover {
    background: var(--bg-secondary);
    border-color: var(--border-color);
}

.nav-item.active {
    background: rgba(59, 130, 246, 0.1);
    border-color: var(--accent-primary);
}

.nav-item .icon {
    font-size: 1.5rem;
}

.nav-text {
    display: flex;
    flex-direction: column;
}

.nav-text strong {
    color: var(--text-primary);
    font-size: 1rem;
}

.nav-text span {
    color: var(--text-secondary);
    font-size: 0.8rem;
}

.main-content {
    flex-grow: 1;
    overflow-y: auto;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 3rem 2rem;
}

.tool-content {
    width: 100%;
    display: flex;
    justify-content: center;
}

.integrated-layout {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2rem;
    width: 100%;
}

/* Modal Styles */
.modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(4px);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
}

.modal-content {
    position: relative;
    background: var(--bg-primary);
    padding: 2rem;
    border-radius: 1rem;
    border: 1px solid var(--border-color);
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
    width: 100%;
    max-width: 600px;
    animation: slideUp 0.3s ease-out forwards;
}

.close-btn {
    position: absolute;
    top: 1rem;
    right: 1rem;
    background: transparent;
    border: none;
    color: var(--text-secondary);
    font-size: 1.5rem;
    cursor: pointer;
    transition: color 0.2s;
}

.close-btn:hover {
    color: var(--text-primary);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@keyframes slideUp {
    from { transform: translateY(20px); opacity: 0; }
    to { transform: translateY(0); opacity: 1; }
}
</style>
