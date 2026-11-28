import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { transform as lightningTransform } from 'lightningcss';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const CHROME_109_TARGET = 109 << 16;

function transformCssForChrome109(css: string, filename: string, minify: boolean): string {
  // Tailwind v4 emits `--tw-gradient-position: to right in oklab;` which Chrome 109 rejects
  // inside linear-gradient(var(--tw-gradient-stops)), breaking all gradients.
  const withoutGradientColorSpace = css.replace(
    /(--tw-gradient-position:\s*[^;{}]*?)\s+in\s+(?:oklab|oklch|lab|lch|srgb(?:-linear)?|hsl|hwb|xyz(?:-d50|-d65)?)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?(?=[;}])/gi,
    '$1'
  );

  const result = lightningTransform({
    filename,
    code: Buffer.from(withoutGradientColorSpace),
    minify,
    targets: { chrome: CHROME_109_TARGET },
  });

  return Buffer.from(result.code).toString('utf8');
}

function chrome109CssCompatPlugin(): Plugin {
  let isBuild = false;

  return {
    name: 'chrome109-css-compat',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    transform(code, id) {
      const cleanId = id.split('?')[0];
      if (!cleanId.endsWith('.css') && !id.includes('lang.css')) {
        return null;
      }
      if (code.includes('__vite__css') || code.trimStart().startsWith('import ')) {
        return null;
      }
      const transformed = transformCssForChrome109(code, cleanId, false);
      return {
        code: transformed,
        map: null,
      };
    },
    generateBundle(_options, bundle) {
      if (!isBuild) return;
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (asset.type === 'asset' && fileName.endsWith('.css') && typeof asset.source === 'string') {
          asset.source = transformCssForChrome109(asset.source, fileName, true);
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), chrome109CssCompatPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    esbuild: {
      target: 'chrome109',
    },
    optimizeDeps: {
      esbuildOptions: {
        target: 'chrome109',
      },
    },
    build: {
      target: 'chrome109',
      cssTarget: 'chrome109',
      cssMinify: 'lightningcss' as const,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
