import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import vue from '@vitejs/plugin-vue';
import path from 'node:path';

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/js/app.js'],
            refresh: true,
        }),
        vue({
            template: {
                transformAssetUrls: false,
            },
        }),
    ],
    resolve: {
        alias: {
            vue: 'vue/dist/vue.esm-bundler.js',
            '@': path.resolve(__dirname, 'resources/js'),
        },
    },
    build: {
        // The default 500 kB cannot be met without a new dependency or a
        // hand-kept Vuetify component list: vuetify.js registers every Vuetify
        // component (about 467 kB minified, about 616 kB with its core), and
        // the root template needs the Vue runtime compiler. The entry chunk
        // measures about 925 kB minified, so 950 warns after roughly 25 kB of
        // growth. Feature code belongs in lazy route chunks, not in the entry.
        // Do not raise this limit to silence a warning.
        chunkSizeWarningLimit: 950,
    },
});
