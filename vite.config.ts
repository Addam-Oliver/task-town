import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained HTML file: it opens with a double click and can also be hosted.
// Port 3000 matches Supabase's default site address, so email links open the app.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  server: { port: 3000, strictPort: true },
});
