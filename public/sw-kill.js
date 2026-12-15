(function () {
  try {
    var params = new URLSearchParams(window.location.search || '')
    if (params.get('sw-reset') !== '1') return

    var cleanup = []
    if ('serviceWorker' in navigator) {
      cleanup.push(
        navigator.serviceWorker.getRegistrations().then(function (regs) {
          return Promise.all(regs.map(function (reg) { return reg.unregister() }))
        })
      )
    }
    if ('caches' in window) {
      cleanup.push(
        caches.keys().then(function (keys) {
          return Promise.all(
            keys
              .filter(function (k) { return k.indexOf('wishradar-') === 0 })
              .map(function (k) { return caches.delete(k) })
          )
        })
      )
    }

    Promise.all(cleanup).finally(function () {
      params.delete('sw-reset')
      var qs = params.toString()
      var cleanUrl = window.location.pathname + (qs ? '?' + qs : '') + (window.location.hash || '')
      window.location.replace(cleanUrl)
    })
  } catch {
    // Ignore errors in kill switch
  }
})()
