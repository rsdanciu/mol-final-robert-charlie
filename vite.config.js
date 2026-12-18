import { defineConfig } from 'vite';

/**
 * Stale-page guard (prompt 13). GitHub Pages lets browsers keep index.html for
 * up to 10 minutes, while the JSON content is always revalidated. Right after a
 * deploy a visitor could therefore run the PREVIOUS build's code with the NEW
 * content (e.g. a step whose interaction the old code does not have), or an
 * old index.html could point at script files the deploy removed.
 *
 * Every build gets an id. It is written into index.html (inline script) and
 * into dist/version.json. Before the app loads content, the inline script
 * fetches version.json without cache; if the ids differ, the page reloads once
 * with ?v=<new id> (a URL the browser has not cached). sessionStorage prevents
 * reload loops while the CDN catches up. Dev server: not used.
 */
function buildStamp() {
  const id = (process.env.GITHUB_SHA ?? '').slice(0, 12) || `local-${Date.now().toString(36)}`;
  let base = '/';
  const check = () => `(function () {
  var BUILD = ${JSON.stringify(id)};
  var url = new URL(location.href);
  window.__buildCheck = fetch(${JSON.stringify(base)} + 'version.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (v) {
      if (!v || !v.build || v.build === BUILD) {
        if (url.searchParams.has('v')) {
          url.searchParams.delete('v');
          history.replaceState(history.state, '', url.href);
        }
        return true;
      }
      var key = 'mol-final:reloaded-for:' + v.build;
      try {
        if (sessionStorage.getItem(key)) return true;
        sessionStorage.setItem(key, '1');
      } catch (e) {
        return true;
      }
      url.searchParams.set('v', v.build);
      location.replace(url.href);
      return new Promise(function () {});
    })
    .catch(function () { return true; });
})();`;
  return {
    name: 'build-stamp',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml() {
      return [{ tag: 'script', children: check(), injectTo: 'head-prepend' }];
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ build: id })}\n` });
    },
  };
}

// GitHub Pages serves this project from https://<user>.github.io/mol-final-robert-charlie/
// so every URL must be prefixed with this base. In code, never hard-code it —
// use import.meta.env.BASE_URL (see src/core/paths.js).
export default defineConfig({
  base: '/mol-final-robert-charlie/',
  publicDir: 'public',
  plugins: [buildStamp()],
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    // three.js is ~700 kB minified on its own; keep the warning meaningful for app code.
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        // Put three.js in its own long-lived chunk. App-code changes then do not
        // change the three.js file hash, so returning visitors keep it cached.
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
});
