import { readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Publishes the list of levels, so an open page can see that a new one is ready. */
const levelList = (): Plugin => ({
  name: 'level-list',
  generateBundle() {
    const levels = readdirSync('src/levels').flatMap((d) => /^level-(\d+)$/.exec(d)?.[1] ?? []).map(Number);
    this.emitFile({ type: 'asset', fileName: 'levels.json', source: JSON.stringify(levels.sort((a, b) => a - b)) });
  },
});

// The build is one self-contained HTML file: it opens with a double click and can also be hosted.
// Port 3000 matches Supabase's default site address, so email links open the app.
export default defineConfig({
  plugins: [react(), viteSingleFile(), levelList()],
  server: { port: 3000, strictPort: true },
});
