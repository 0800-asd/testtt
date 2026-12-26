/* eslint-env node */
import vue from '@vitejs/plugin-vue';
import path from 'path';
import { fileURLToPath } from 'url';
import svgLoader from 'vite-svg-loader';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIXINS = path.resolve(__dirname, 'src/assets/styles/_mixins.scss').replace(/\\/g, '/');

export default defineConfig({
  base: './',
  plugins: [
    vue({
      template: {
        compilerOptions: {
          nodeTransforms: [bem],
        },
      },
    }),
    svgLoader({ svgo: false }),
    sfcAutoName(),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/js/[name]-[hash].js',
        chunkFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames({ name }) {
          let dir = '';
          if (/\.css$/.test(name)) dir = 'css/';
          if (/\.(svg|png|jpg|webp)$/.test(name)) dir = 'img/';
          return `assets/${dir}[name]-[hash][extname]`;
        },
      },
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: (content, filename) => {
          const kebab = kebabanize(filename);
          const str = `
            @import "${MIXINS}";
            $filename: "${kebab}";
          `;
          return str + content;
        },
      },
    },
  },
});

function kebabanize(componentPath) {
  const clean = componentPath.split('?')[0];
  return path.basename(clean, '.vue').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

function bem(node, context) {
  if (!node.props) return;
  const kebab = kebabanize(context.selfName || '');
  node.props.forEach((prop) => {
    if (prop.name === 'class' && prop.value?.content) {
      prop.value.content = prop.value.content.replace(/&/g, kebab);
    }
    if (prop.name === 'bind' && prop.arg?.content === 'class' && prop.exp) {
      if (prop.exp.children) {
        prop.exp.children = prop.exp.children.map((child) => {
          if (typeof child === 'string') {
            child = child.replace(/&([-_])/g, `${kebab}$1`);
          }
          return child;
        });
      }
      if (prop.exp.content) {
        prop.exp.content = prop.exp.content.replace(/&/g, kebab);
      }
    }
  });
}

function sfcAutoName() {
  return {
    name: 'sfc-auto-name',
    enforce: 'pre',
    transform(code, id) {
      if (!/\.vue$/.test(id.split('?')[0])) return;
      const name = path.basename(id.split('?')[0], '.vue');
      return {
        code: code.replace(/(export default \{)/, `$1 name: '${name}',`),
        map: null,
      };
    },
  };
}
