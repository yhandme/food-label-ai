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
 * 第一版有个硬伤：fetch 里用了 cache:'no-cache'，iOS Safari 与部分
 * 安卓内核（含微信 XWeb）在 SW 内对 Request.cache 支持有 bug 会直接
 * 抛错，第一次访问缓存为空时 respondWith(undefined)，请求死在 SW 里，
 * 引擎加载永远停住。现在的原则：缓存环节任何异常都直接透传网络。
 *
 * 微信内置浏览器（XWeb）对 SW 的支持不完整，且演示时二维码多半在
 * 微信里扫开，UA 带 MicroMessenger 时一律不拦截，行为等同没装 SW。
 *
 * 升级引擎或 wasm 时改 VER（换缓存命名空间），旧缓存自动清掉；
 * js/css 改动不用动这里，带上新的 ?v= 参数或靠后台更新即可。
 * ============================================================ */
const VER = 'sw-20261203a';
const BIG_FILE = /\.(onnx|wasm|mjs)$/i;
const IN_WECHAT = /MicroMessenger/i.test(navigator.userAgent);

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VER)
      .then((c) => c.addAll(['./', './index.html']))
      .catch(() => {})            // 预缓存失败不阻塞安装，运行时兜底会透传
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VER).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .catch(() => {})
  );
});

// 缓存失败只影响速度，不影响可用性：网络兜底
const passthrough = (req) => () => fetch(req);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (IN_WECHAT) return;          // 微信内置浏览器不接管，一切照常走网络

  const url = new URL(req.url);
  // 字体等跨源资源不拦，照常走网络
  if (url.origin !== location.origin) return;

  // 页面导航：网络优先，保证更新能被看到；断网回缓存
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VER)
            .then((c) => c.put('./index.html', copy))
            .catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || fetch(req)))
        .catch(passthrough(req))
    );
    return;
  }

  // 模型大文件：缓存优先，命中后一个网络请求都不发
  if (BIG_FILE.test(url.pathname)) {
    e.respondWith(
      caches.match(req)
        .then((hit) => {
          if (hit) return hit;
          return fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VER).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          });
        })
        .catch(passthrough(req))
    );
    return;
  }

  // 其余同源资源：先回缓存（秒开），后台拉最新版本备用。
  // 这里不用 cache:'no-cache'（SW 内的兼容雷区），HTTP 缓存自带的
  // 10 分钟有效期足够，改代码时 bump ?v= 参数换新 URL
  e.respondWith(
    caches.match(req)
      .then((hit) => {
        fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VER).then((c) => c.put(req, copy)).catch(() => {});
            }
          })
          .catch(() => {});     // 后台更新失败不影响本次响应
        return hit || fetch(req);
      })
      .catch(passthrough(req))
  );
});
