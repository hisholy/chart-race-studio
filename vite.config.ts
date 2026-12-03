import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import pkg from './package.json';

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local')
  ) {
    return true;
  }
  if (/^127\./.test(lower) || /^10\./.test(lower) || /^192\.168\./.test(lower)) {
    return true;
  }
  if (/^169\.254\./.test(lower)) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(lower);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

/**
 * 開発サーバー限定の画像プロキシ（ビルド出力には影響しない）
 * CORSヘッダを返さない外部画像URLを Canvas 録画でクリーンに扱えるようにする
 */
function devImageProxyPlugin(): Plugin {
  return {
    name: 'dev-image-proxy',
    configureServer(server) {
      server.middlewares.use('/__image_proxy', (req, res) => {
        const rawReq = req as unknown as { url?: string };
        const rawRes = res as unknown as {
          statusCode: number;
          setHeader: (name: string, value: string) => void;
          end: (chunk?: unknown) => void;
        };

        void (async () => {
          try {
            const reqUrl = new URL(rawReq.url || '', 'http://localhost');
            const targetRaw = reqUrl.searchParams.get('url');
            if (!targetRaw) {
              rawRes.statusCode = 400;
              rawRes.end('Missing url parameter');
              return;
            }

            const targetUrl = new URL(targetRaw);
            if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
              rawRes.statusCode = 400;
              rawRes.end('Invalid protocol');
              return;
            }

            if (isBlockedHostname(targetUrl.hostname)) {
              rawRes.statusCode = 403;
              rawRes.end('Forbidden host');
              return;
            }

            const upstream = await fetch(targetUrl.toString(), {
              redirect: 'follow',
              headers: {
                Accept: 'image/*,*/*;q=0.8',
                'User-Agent': 'Mozilla/5.0 ChartRaceStudio/1.0',
              },
            });

            if (!upstream.ok) {
              rawRes.statusCode = upstream.status;
              rawRes.end(`Upstream error: ${upstream.status}`);
              return;
            }

            const contentType = upstream.headers.get('content-type') || '';
            if (!contentType.toLowerCase().startsWith('image/')) {
              rawRes.statusCode = 415;
              rawRes.end('Target is not an image');
              return;
            }

            const bytes = new Uint8Array(await upstream.arrayBuffer());
            rawRes.statusCode = 200;
            rawRes.setHeader('Content-Type', contentType);
            rawRes.setHeader('Access-Control-Allow-Origin', '*');
            rawRes.setHeader('Cache-Control', 'public, max-age=3600');
            rawRes.end(bytes);
          } catch {
            rawRes.statusCode = 502;
            rawRes.end('Proxy fetch failed');
          }
        })();
      });
    },
  };
}

export default defineConfig({
  base: '/chart-race-studio/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react(), tailwindcss(), devImageProxyPlugin()],
});
