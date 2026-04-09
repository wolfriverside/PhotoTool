<template>
  <div class="preview-box instagram">
    <div class="dm-group">
      <div class="avatar"></div>
      <div class="dm-bubble">
        <slot></slot>
      </div>
    </div>
  </div>
</template>

<style scoped>
.preview-box {
  width: 100%;
  max-width: 500px;
  background: #36393f;
  border-radius: 0.5rem;
  padding: 1rem;
  margin-top: 1rem;
}

.preview-box.instagram {
  background: #000;
  border: 1px solid #333;
}

.dm-group {
  display: flex;
  gap: 1rem;
  align-items: flex-end;
}

.avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--bg-tertiary);
}

.dm-bubble {
  background: #262626;
  border-radius: 1rem;
  padding: 0.5rem;
  position: relative;
}
</style>
