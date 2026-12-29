// Minimal service worker: only needed so notifications work on mobile browsers.
self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      var open = list.find(function (c) { return c.url.indexOf("/nefes-ve-mola") !== -1; });
      return open ? open.focus() : self.clients.openWindow("/nefes-ve-mola");
    })
  );
});
