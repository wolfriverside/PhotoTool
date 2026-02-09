# PhotoTool

PhotoTool is a web-based image resizing and optimization tool built with Vue 3 and Vite. It allows users to upload images (including animated GIFs), resize them with dynamic preview scaling, and download the results.

## Features

- **Dynamic Resizing Preview**: Visual feedback on how the image will look with the new dimensions, including aspect ratio distortion.
- **Animated GIF Support**: Resizes animated GIFs while preserving animation frames and speed.
- **Social Media Previews**: Preview how your image will look in Discord and Instagram contexts.
- **Client-Side Processing**: All processing happens in your browser; no images are uploaded to a server.
- **Format Support**: Supports JPG, PNG, GIF, BMP, WebP, HEIC, and TIFF.

## getting Started

### Prerequisites

- Node.js (v14+ recommended)
- npm or yarn

### Installation

1.  Clone the repository:
    ```bash
    git clone https://github.com/yourusername/phototool.git
    cd phototool
    ```

2.  Install dependencies:
    ```bash
    npm install
    ```

3.  Start the development server:
    ```bash
    npm run dev
    ```

4.  Build for production:
    ```bash
    npm run build
    ```

## Technologies Used

- [Vue 3](https://vuejs.org/)
- [Vite](https://vitejs.dev/)
- [gif.js](https://github.com/jnordberg/gif.js) - For GIF encoding
- [omggif](https://github.com/deanm/omggif) - For GIF decoding
- [heic2any](https://github.com/alexcorvi/heic2any) - For HEIC support
- [UTIF.js](https://github.com/photopea/UTIF.js) - For TIFF support
