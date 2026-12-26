import { build } from 'vite';
import { readFileSync, readdirSync } from 'node:fs';
export async function buildSites(outDir = 'dist') {
  for (const site of ['store', 'owner']) {
    const root = 'apps/' + site;
    await build({
      root,
      publicDir: false,
      envFile: false,
      envPrefix: 'NO_PUBLIC_ENV_',
      esbuild: { jsx: 'automatic' },
      build: { outDir, sourcemap: false },
    });
    for (const name of readdirSync(root + '/' + outDir, { recursive: true, encoding: 'utf8' })) {
      if (name === 'assets') continue;
      const data = readFileSync(root + '/' + outDir + '/' + name);
      if (
        !/\.(js|css|html|png|woff2|webp)$/.test(name) ||
        data.readUInt16BE() === 0xffd8 ||
        /\.jpe?g|data:image\/jpeg|sourceMappingURL|rzp_(live|test)_|_SECRET|PRIVATE KEY|paypal|stripe|paytm/i.test(
          data.toString()
        ) ||
        Object.entries(process.env).some(
          ([key, value]) =>
            /(_SECRET|_KEY_ID|_API_KEY)$/.test(key) &&
            value &&
            value.length >= 8 &&
            data.includes(value)
        )
      )
        throw Error('Unsafe static output: ' + name);
    }
  }
}
