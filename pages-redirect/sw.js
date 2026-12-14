// GitHub Pages 退役用的 service worker。
// 已裝過 PWA 的人，瀏覽器會在下次開啟時抓到這份新的 sw.js：
// 它清掉這個站自己的快取、讓開著的頁面重新載入，然後註銷自己。
// 重新載入時已經沒有快取和 service worker，拿到的就是網路上的轉址頁，
// 由轉址頁把使用者存的資料一起帶到 Cloudflare 的新網址。
// 沒有 fetch 處理器，所以請求都直接走網路。
var EXTRA_CACHES = ["holiday-public-data"];

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  // 清快取、接管頁面、註銷自己都放在 activate 裡做完。
  // 重新載入頁面不能放在 activate 裡等：重新載入的請求會等 activate 結束，
  // 而 activate 又在等重新載入，兩邊互等，頁面會卡住。
  var cleanup = (async function () {
    var scope = self.registration.scope.toLowerCase();
    try {
      var names = await caches.keys();
      await Promise.all(names.filter(function (n) {
        return n.toLowerCase().indexOf(scope) !== -1 || EXTRA_CACHES.indexOf(n) !== -1;
      }).map(function (n) { return caches.delete(n); }));
    } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
  })();
  event.waitUntil(cleanup);
  // activate 結束後才讓開著的頁面重新載入，這時已經沒有 service worker 和快取，
  // 拿到的就是網路上的轉址頁。
  cleanup.then(function () {
    return new Promise(function (resolve) { setTimeout(resolve, 0); });
  }).then(function () {
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  }).then(function (windows) {
    windows.forEach(function (client) {
      if (client.navigate) client.navigate(client.url).catch(function () {});
    });
  }).catch(function () {});
});
