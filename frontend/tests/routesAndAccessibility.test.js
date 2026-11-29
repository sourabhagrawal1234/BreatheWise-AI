import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const frontendRoot = path.resolve(import.meta.dirname, '..');
const srcRoot = path.join(frontendRoot, 'src');

function walkSrc(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkSrc(full));
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('Frontend Routing, Lazy Splitting & Accessibility Invariants', () => {
  it('verifies every lazyNamed route target export exists with zero cross-page imports', () => {
    const routesSrc = fs.readFileSync(path.join(srcRoot, 'routes/AppRoutes.jsx'), 'utf8');

    const loaderMap = new Map();
    for (const m of routesSrc.matchAll(
      /const\s+(load[A-Za-z0-9_]+)\s*=\s*\(\)\s*=>\s*import\(['"]([^'"]+)['"]\);/g
    )) {
      loaderMap.set(m[1], m[2]);
    }
    assert.ok(loaderMap.size >= 14, 'Expected all page modules to use dynamic loaders');

    for (const m of routesSrc.matchAll(
      /lazyNamed\(\s*(load[A-Za-z0-9_]+)\s*,\s*['"]([A-Za-z0-9_]+)['"]\s*\)/g
    )) {
      const targetRel = loaderMap.get(m[1]);
      assert.ok(targetRel, `Unknown dynamic loader ${m[1]}`);
      const targetFile = path.resolve(srcRoot, 'routes', targetRel);
      const targetSrc = fs.readFileSync(targetFile, 'utf8');
      const exportPattern = new RegExp(`export\\s+(?:function|const)\\s+${m[2]}\\b`);
      assert.match(targetSrc, exportPattern, `Missing export ${m[2]} in ${targetRel}`);
    }

    const importRe = /import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
    for (const file of walkSrc(srcRoot)) {
      const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
      if (rel === 'routes/AppRoutes.jsx') continue;
      const content = fs.readFileSync(file, 'utf8');
      for (const m of content.matchAll(importRe)) {
        assert.equal(
          /(^|\/)pages\//.test(m[1]),
          false,
          `Unexpected static page import "${m[1]}" inside ${rel}`
        );
      }
    }
  });

  it('keeps Leaflet and Recharts isolated outside core entry layouts and routes', () => {
    const entryFiles = [
      'main.jsx',
      'App.jsx',
      'layouts/Layouts.jsx',
      'routes/AppRoutes.jsx',
      'components/common/UI.jsx',
    ];
    for (const rel of entryFiles) {
      const txt = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      assert.equal(
        /from\s+['"](leaflet|react-leaflet|recharts)['"]/.test(txt),
        false,
        `Heavy vendor package must not be statically imported in ${rel}`
      );
    }
  });

  it('ensures every standalone <label> has htmlFor and layouts expose skip links & #main-content', () => {
    const missingFor = [];
    const swallowed = [];

    for (const file of walkSrc(srcRoot)) {
      const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
      const txt = fs.readFileSync(file, 'utf8');
      for (const m of txt.matchAll(/<label\b([\s\S]*?)>([\s\S]*?)<\/label>/g)) {
        if (!/\bhtmlFor\b/.test(m[1]) && !/<(input|select|textarea)\b/.test(m[2])) {
          missingFor.push(`${rel}: ${m[2].replace(/\s+/g, ' ').trim()}`);
        }
      }
      if (/\.catch\(\s*\(\s*\)\s*=>\s*\{\s*\}\s*\)/.test(txt)) {
        swallowed.push(rel);
      }
    }

    assert.deepEqual(missingFor, [], `Labels missing htmlFor: ${missingFor.join(', ')}`);
    assert.deepEqual(swallowed, [], `Swallowed empty catches in: ${swallowed.join(', ')}`);

    const layoutsTxt = fs.readFileSync(path.join(srcRoot, 'layouts/Layouts.jsx'), 'utf8');
    const mainMatches = layoutsTxt.match(/<main\b[^>]*id="main-content"/g) || [];
    assert.equal(mainMatches.length, 4, 'All 4 layout shells must expose <main id="main-content">');
    assert.match(layoutsTxt, /Skip to main content/);
  });
});
