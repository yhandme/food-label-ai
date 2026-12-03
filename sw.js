/* ============================================================
 * Service Worker：让 24 MB 识别引擎在手机上只下载一次
 *
 * 之前引擎文件只靠 HTTP 缓存（GitHub Pages 只给 10 分钟），
 * 手机每次打开都要重新下载 det/rec 模型与 wasm，一分钟就耗在这。
 * 这里用 Cache Storage 做持久层：
 *   - 模型大文件（onnx/wasm/mjs）：缓存优先，命中后不再发一个网络请求
 *   - 页面代码（js/css/dict）：先回缓存秒开，后台静默更新（改动自动生效）
 *   - 页面导航：网络优先，断网时回缓存的 index.html（离线可识别）
 *
 * 升级引擎或 wasm 时改 VER（换缓存命名空间），旧缓存自动清掉；
 * js/css 改动不用动这里，带上新的 ?v= 参数或靠后台更新即可。
 * ============================================================ */
const VER = 'sw-20261203a';
const BIG_FILE = /\.(onnx|wasm|mjs)$/i;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VER)
      .then((c) => c.addAll(['./', './index.html']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VER).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 字体等跨源资源不拦，照常走网络
  if (url.origin !== location.origin) return;

  // 页面导航：网络优先，保证更新能被看到；断网回缓存
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VER).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 模型大文件：缓存优先，命中后一个网络请求都不发
  if (BIG_FILE.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VER).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 其余同源资源：先回缓存（秒开），后台拉最新版本备用
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VER).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
