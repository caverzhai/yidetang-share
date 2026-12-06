(function () {
  'use strict'

  var cfg = Object.assign({
    apiBase: 'https://yidetang.up.railway.app',
    appDownloadUrl: '',
    fullAppUrl: ''
  }, window.YDT_SHARE_CONFIG || {})

  var API = String(cfg.apiBase || '').replace(/\/+$/, '')
  var isWechat = /MicroMessenger/i.test(navigator.userAgent || '')
  var apkUrl = String(cfg.appDownloadUrl || '')
  var loadingEl = document.getElementById('loading')
  var errorEl = document.getElementById('error')
  var contentEl = document.getElementById('content')
  var shareBox = document.getElementById('shareBox')
  var productBox = document.getElementById('productBox')
  var copyTarget = ''
  var toastTimer = null
  var GUEST_KEY = 'yidetang_guest_key'
  var guestToken = ''
  var guestUser = null

  // 海报/链接里带的分享人邀请码：一路带到 App 注册页，注册后自动绑定
  function readInvite() {
    try {
      var q = new URLSearchParams(location.search)
      var v = String(q.get('invite') || q.get('inviteCode') || '').trim()
      return /^[A-Za-z0-9_-]{1,32}$/.test(v) ? v.toUpperCase() : ''
    } catch (e) {
      return ''
    }
  }

  var INVITE = readInvite()

  function withInvite(url) {
    if (!INVITE || !url) return url
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'invite=' + encodeURIComponent(INVITE)
  }

  // 装完 App 再注册的人拿不到链接参数，这里把码显示出来，点一下复制
  function mountInviteTip(anchorId) {
    if (!INVITE) return
    var anchor = $(anchorId)
    if (!anchor || !anchor.parentNode) return
    if ($('inviteTip')) {
      show($('inviteTip'))
      return
    }
    var box = document.createElement('div')
    box.id = 'inviteTip'
    box.className = 'invite-tip'
    box.innerHTML = '注册时填写邀请码 <b>' + INVITE + '</b>（点一下复制）'
    box.onclick = function () {
      var input = document.createElement('textarea')
      input.value = INVITE
      input.style.position = 'fixed'
      input.style.opacity = '0.01'
      document.body.appendChild(input)
      input.select()
      try { document.execCommand('copy') } catch (err) { /* 忽略 */ }
      document.body.removeChild(input)
      box.innerHTML = '邀请码 <b>' + INVITE + '</b> 已复制，注册时粘贴即可'
    }
    anchor.parentNode.insertBefore(box, anchor.nextSibling)
  }

  function $(id) {
    return document.getElementById(id)
  }

  function show(el) {
    if (el) el.classList.remove('hidden')
  }

  function hide(el) {
    if (el) el.classList.add('hidden')
  }

  function setText(id, text) {
    var el = $(id)
    if (el) el.textContent = text == null ? '' : String(text)
  }

  function toast(message) {
    var el = $('toast')
    if (!el) return
    el.textContent = message
    show(el)
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(function () { hide(el) }, 2200)
  }

  function getShareId() {
    var hash = String(location.hash || '')
    var match = hash.match(/#\/s\/([A-Za-z0-9_-]{12,64})/)
    if (match) return match[1]

    var path = String(location.pathname || '')
    match = path.match(/\/s\/([A-Za-z0-9_-]{12,64})/)
    if (match) return match[1]

    try {
      var query = new URLSearchParams(location.search)
      return query.get('shareId') || query.get('id') || ''
    } catch (e) {
      return ''
    }
  }

  function getProductId() {
    var hash = String(location.hash || '')
    var match = hash.match(/#\/p\/(\d+)/)
    if (match) return match[1]

    var path = String(location.pathname || '')
    match = path.match(/\/p\/(\d+)/)
    if (match) return match[1]

    // 优先从完整地址里取，兼容微信跳转时把 ?from=... 拼到 query 前面/后面的情况
    match = String(location.href || '').match(/[?&]productId=(\d+)/)
    if (match) return match[1]

    try {
      var query = new URLSearchParams(location.search)
      var id = query.get('productId') || query.get('p') || ''
      return /^\d+$/.test(id) ? id : ''
    } catch (e) {
      return ''
    }
  }

  // 静态商品页的规范地址：商品 id 放 query，不放 hash，避免微信跳浏览器时被截掉
  function productPageUrl(id) {
    var base = String(location.href || '').split('#')[0].split('?')[0]
    base = base.replace(/index\.html?$/i, '').replace(/\/+$/, '')
    return withInvite(base + '/?productId=' + encodeURIComponent(id) + '&src=poster')
  }

  function getJson(path) {
    if (!API) return Promise.reject(new Error('接口地址未配置'))
    return fetch(API + path, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    }).then(function (res) {
      return res.json().catch(function () { return {} }).then(function (data) {
        if (!res.ok) throw new Error(data.error || '请求失败')
        return data
      })
    })
  }

  function postJson(path, body, token) {
    if (!API) return Promise.reject(new Error('接口地址未配置'))
    var headers = { Accept: 'application/json', 'Content-Type': 'application/json' }
    if (token) headers.Authorization = 'Bearer ' + token
    return fetch(API + path, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body || {}),
      cache: 'no-store'
    }).then(function (res) {
      return res.json().catch(function () { return {} }).then(function (data) {
        if (!res.ok) throw new Error(data.error || '请求失败')
        return data
      })
    })
  }

  function storageGet(key) {
    try { return localStorage.getItem(key) || '' } catch (e) { return '' }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value) } catch (e) {}
  }

  function readCookie(key) {
    var pairs = String(document.cookie || '').split(';')
    for (var i = 0; i < pairs.length; i++) {
      var parts = pairs[i].trim().split('=')
      if (parts[0] === key) return decodeURIComponent(parts.slice(1).join('='))
    }
    return ''
  }

  function writeCookie(key, value) {
    try {
      document.cookie = key + '=' + encodeURIComponent(value) + '; path=/; max-age=' + (30 * 86400) + '; SameSite=Lax'
    } catch (e) {}
  }

  function randomGuestKey() {
    try {
      if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID().replace(/-/g, '')
    } catch (e) {}
    return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12)
  }

  function getGuestKey() {
    var key = storageGet(GUEST_KEY) || readCookie(GUEST_KEY) || ''
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(key)) {
      key = randomGuestKey()
      storageSet(GUEST_KEY, key)
      writeCookie(GUEST_KEY, key)
    }
    return key
  }

  function maskPhone(phone) {
    var s = String(phone || '')
    if (s.length < 7) return s
    return s.slice(0, 3) + '****' + s.slice(-4)
  }

  function isExpiredAt(value) {
    var time = Date.parse(String(value || '').replace(/-/g, '/'))
    return Boolean(time) && time < Date.now()
  }

  function claimGuest(shareId) {
    return postJson('/api/share/claim', {
      shareId: shareId,
      guestKey: getGuestKey()
    }).then(function (data) {
      if (data && data.token) guestToken = data.token
      if (data && data.user) guestUser = data.user
      updateGuestUI(data)
      return data
    })
  }

  function updateGuestUI(claim) {
    if (!claim || !claim.user) return
    var days = Number(claim.guestDays) || 3
    var expiresAt = String(claim.expiresAt || claim.user.memberExpiresAt || '')
    var expired = isExpiredAt(expiresAt)
    var strip = $('guestStrip')
    if (strip) {
      strip.classList.add('locked')
      strip.classList.remove('expired')
    }
    setText('guestBadge', '已锁定')

    if (!claim.user.isGuest) {
      setText('guestText', '手机号 ' + maskPhone(claim.user.phone) + ' 已绑定，游客会员和邀请关系已保留')
      hide($('bindRow'))
      return
    }

    if (expired) {
      if (strip) strip.classList.add('expired')
      setText('guestBadge', '已到期')
      setText('guestText', '上次的游客会员已到期，下载 App 用手机号注册可领 ' + days + ' 天')
      hide($('bindRow'))
      return
    }

    if (claim.isNew) {
      setText('guestText', '已为你锁定 ' + days + ' 天游客会员' + (expiresAt ? '（至 ' + expiresAt + '）' : ''))
    } else {
      setText('guestText', '游客会员已生效' + (expiresAt ? '（至 ' + expiresAt + '）' : ''))
    }
    show($('bindRow'))
  }

  function openBindModal() {
    if (!guestToken) {
      toast('游客身份还没准备好，请刷新后再试')
      return
    }
    if (guestUser && !guestUser.isGuest) {
      toast('手机号已经绑定')
      return
    }
    setText('bindError', '')
    hide($('bindError'))
    show($('bindModal'))
  }

  function closeBindModal() {
    hide($('bindModal'))
  }

  function bindGuest() {
    var phone = String(($('bindPhone') && $('bindPhone').value) || '').trim()
    var password = String(($('bindPassword') && $('bindPassword').value) || '')
    if (!/^\d{6,}$/.test(phone)) {
      setText('bindError', '手机号格式不正确')
      show($('bindError'))
      return
    }
    if (password.length < 6) {
      setText('bindError', '密码至少 6 位')
      show($('bindError'))
      return
    }
    if (!guestToken) {
      setText('bindError', '游客身份还没准备好，请刷新后再试')
      show($('bindError'))
      return
    }

    setText('bindSubmit', '绑定中...')
    $('bindSubmit').disabled = true
    postJson('/api/auth/guest/bind', { phone: phone, password: password }, guestToken)
      .then(function (data) {
        if (data && data.token) guestToken = data.token
        if (data && data.user) guestUser = data.user
        hide($('bindModal'))
        updateGuestUI({
          user: data.user,
          guestDays: 3,
          expiresAt: data.user && data.user.memberExpiresAt
        })
        setText('guestText', '手机号 ' + maskPhone(phone) + ' 已绑定，游客会员和邀请关系已保留')
        toast('绑定成功，下载 App 后用手机号登录')
      })
      .catch(function (e) {
        setText('bindError', e && e.message ? e.message : '绑定失败，请稍后再试')
        show($('bindError'))
      })
      .then(function () {
        setText('bindSubmit', '确认绑定')
        $('bindSubmit').disabled = false
      })
  }

  function renderGua(preview) {
    var row = $('guaRow')
    if (!row) return
    row.textContent = ''
    var list = [
      { key: 'ben', label: '本卦', item: preview && preview.ben },
      { key: 'hu', label: '互卦', item: preview && preview.hu },
      { key: 'bian', label: '变卦', item: preview && preview.bian }
    ]

    list.forEach(function (entry) {
      if (!entry.item || !entry.item.name) return
      var cell = document.createElement('div')
      cell.className = 'gua-cell' + (entry.key === 'bian' ? ' key' : '')

      var symbol = document.createElement('span')
      symbol.className = 'gua-symbol'
      symbol.textContent = entry.item.symbol || ''

      var label = document.createElement('span')
      label.className = 'gua-label'
      label.textContent = entry.label

      var name = document.createElement('span')
      name.className = 'gua-name'
      name.textContent = entry.item.name

      cell.appendChild(symbol)
      cell.appendChild(label)
      cell.appendChild(name)
      row.appendChild(cell)
    })
  }

  function renderShare(data) {
    var preview = data && data.preview ? data.preview : {}
    var days = Number(data && data.guestDays) || 3

    setText('hook', data && data.title ? data.title : '今日一卦')
    setText('fromLine', '来自 ' + ((data && data.inviterName) || '易德天机好友') + ' 的分享')
    setText('guestText', '正在为你锁定 ' + days + ' 天游客会员...')
    renderGua(preview)

    var quote = preview.tiYong && preview.tiYong.text ? preview.tiYong.text : ''
    if (quote) {
      setText('quoteText', quote)
      show($('quoteCard'))
    }

    var summary = preview.hexagram && preview.hexagram.summary ? preview.hexagram.summary : ''
    if (summary) {
      setText('summaryText', summary)
      show($('summaryCard'))
    }

    document.title = (data && data.title ? data.title : '今日一卦') + '｜易德天机'

    hide(loadingEl)
    hide(errorEl)
    show(contentEl)
  }

  function parseProductSpecs(raw) {
    var list = []
    if (Object.prototype.toString.call(raw) === '[object Array]') {
      list = raw
    } else if (typeof raw === 'string' && raw.trim()) {
      try {
        var parsed = JSON.parse(raw)
        if (Object.prototype.toString.call(parsed) === '[object Array]') list = parsed
      } catch (e) {}
    }
    return list.filter(function (item) {
      return item && item.name && Number(item.price) > 0
    })
  }

  function productImage(src) {
    var value = String(src || '').trim()
    if (!value) return API + '/img/logo.png'
    if (/^https?:\/\//i.test(value)) return value
    return API + (value.charAt(0) === '/' ? value : '/' + value)
  }

  function showProductError(message) {
    setText('productErrorText', message || '商品不存在或已下架')
    hide($('productLoading'))
    hide($('productContent'))
    show($('productError'))
  }

  function renderProduct(product) {
    var specs = parseProductSpecs(product && product.specs)
    var minPrice = specs.length
      ? Math.min.apply(null, specs.map(function (s) { return Number(s.price) }))
      : (Number(product && product.price) || 0)
    var priceText = specs.length > 1 ? '¥' + minPrice + ' 起' : '¥' + minPrice

    setText('productKind', product && product.type === 'course' ? '命理课程' : '开运好物')
    setText('productName', product && product.name ? product.name : '易德天机商品')
    setText('productPrice', priceText)
    setText('productDesc', product && product.description ? product.description : '暂无商品说明')

    var stock = Number(product && product.stock) || 0
    setText('productStock', stock > 0 ? '库存 ' + stock + ' 件 · 官方发货' : '暂时缺货，可先进入 App 关注补货')

    var imageEl = $('productImage')
    if (imageEl) {
      imageEl.src = productImage(product && product.image)
      imageEl.alt = product && product.name ? product.name : '商品图片'
    }

    var specsEl = $('productSpecs')
    if (specsEl) {
      specsEl.textContent = ''
      specs.forEach(function (spec) {
        var chip = document.createElement('span')
        chip.className = 'spec-chip'
        chip.appendChild(document.createTextNode(String(spec.name) + ' '))
        var price = document.createElement('b')
        price.textContent = '¥' + Number(spec.price)
        chip.appendChild(price)
        specsEl.appendChild(chip)
      })
    }

    var buyBtn = $('buyBtn')
    if (buyBtn) buyBtn.textContent = isWechat ? '复制购买链接 · 去浏览器下单' : '立即购买 · 进入易德天机'

    document.title = (product && product.name ? product.name : '商品详情') + '｜易德天机'
    hide($('productLoading'))
    hide($('productError'))
    show($('productContent'))
  }

  function productFallbackUrl(id) {
    return withInvite(API + '/go/product/' + encodeURIComponent(id) + '?try=1')
  }

  function buyProduct(id) {
    if (isWechat) {
      showActionModal(
        '微信内请用浏览器打开',
        '微信内不能直接打开 App 下单。请点右上角「···」选择“在浏览器打开”，浏览器会直接显示这个商品页；也可以先复制商品页链接，到浏览器粘贴打开。',
        '复制商品页链接',
        productPageUrl(id)
      )
      return
    }

    var ua = navigator.userAgent || ''
    if (/Android/i.test(ua)) {
      // 国产浏览器 UA 里常带 Chrome 字样，但不一定支持 intent://，这类直接进落地页
      var vendorBrowser = /HuaweiBrowser|MiuiBrowser|VivoBrowser|OppoBrowser|HeyTapBrowser|UCBrowser|Quark|MQQBrowser|QQBrowser/i.test(ua)
      if (!vendorBrowser && /Chrome|Chromium|SamsungBrowser|EdgA/i.test(ua)) {
        // 真 Chrome 系：已安装直接拉起 App；未安装自动回落下载页
        var host = API.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
        location.href = 'intent://' + host + '/go/product/' + encodeURIComponent(id) +
          '#Intent;scheme=https;package=com.yidetang.app;S.browser_fallback_url=' +
          encodeURIComponent(productFallbackUrl(id)) + ';end'
      } else {
        // 其他安卓浏览器不支持 intent://，直接进带“打开/下载”按钮的落地页
        location.href = productFallbackUrl(id)
      }
      return
    }

    // iOS / 桌面端没有安卓 App，直接进网页版商品页
    location.href = withInvite(API + '/#/product/' + encodeURIComponent(id))
  }

  function loadProduct(id) {
    if (!API) {
      showProductError('接口地址未配置，请检查 config.js')
      return
    }
    getJson('/api/shop/products/' + encodeURIComponent(id))
      .then(function (data) {
        var product = data && data.product
        if (!product) throw new Error('商品不存在或已下架')
        renderProduct(product)
      })
      .catch(function (e) {
        showProductError(e && e.message ? e.message : '商品不存在或已下架')
      })
  }

  function initProduct(id) {
    hide(shareBox)
    show(productBox)
    var ua = navigator.userAgent || ''
    var isAndroid = /Android/i.test(ua)
    if (isWechat) {
      setText('productNote', '微信内可查看商品；购买请点右上角「···」选择在浏览器打开')
    } else if (isAndroid) {
      setText('productNote', '已安装会自动打开易德天机；未安装会自动进入下载页')
      show($('apkFallback'))
    } else {
      setText('productNote', '点击购买进入网页版商品详情')
    }

    $('buyBtn').addEventListener('click', function () {
      buyProduct(id)
    })
    $('apkFallbackLink').addEventListener('click', function (e) {
      e.preventDefault()
      location.href = apkUrl || (API + '/download/yidetang.apk')
    })
    $('copyBtn').addEventListener('click', copyDownloadLink)
    $('closeModal').addEventListener('click', closeWechatModal)
    $('wxModal').addEventListener('click', function (e) {
      if (e.target === $('wxModal')) closeWechatModal()
    })
    mountInviteTip('productNote')
    loadProduct(id)
    loadVersion()
  }

  function showError(message) {
    setText('errorText', message || '分享已失效')
    hide(loadingEl)
    hide(contentEl)
    show(errorEl)
  }

  function loadShare() {
    var shareId = getShareId()
    if (!shareId) {
      showError('分享链接不完整，请重新打开')
      return
    }
    if (!API) {
      showError('接口地址未配置，请检查 config.js')
      return
    }

    getJson('/api/share/draw/' + encodeURIComponent(shareId))
      .then(function (data) {
        renderShare(data)
        return claimGuest(shareId).catch(function () {
          var days = Number(data && data.guestDays) || 3
          setText('guestBadge', '新人福利')
          setText('guestText', '下载 App 用手机号注册，领 ' + days + ' 天体验会员')
          hide($('bindRow'))
        })
      })
      .catch(function (e) {
        showError(e && e.message ? e.message : '分享已失效')
      })
  }

  function loadVersion() {
    return getJson('/api/version/latest')
      .then(function (data) {
        var url = data && data.version ? (data.version.download_url || data.version.apk_url || '') : ''
        if (!url) return
        apkUrl = /^https?:\/\//i.test(url) ? url : API + url
      })
      .catch(function () {})
  }

  function copyText(text, done, fail) {
    function fallback() {
      var input = document.createElement('textarea')
      input.value = text
      input.style.position = 'fixed'
      input.style.top = '0'
      input.style.left = '0'
      input.style.width = '1px'
      input.style.height = '1px'
      input.style.opacity = '0.01'
      input.style.zIndex = '9999'
      input.style.fontSize = '16px'
      input.style.border = '0'
      document.body.appendChild(input)
      input.focus()
      input.select()
      try {
        input.setSelectionRange(0, text.length)
      } catch (e) {}
      var ok = false
      try {
        ok = document.execCommand('copy')
      } catch (e) {}
      document.body.removeChild(input)
      if (ok) {
        if (done) done()
      } else if (fail) {
        fail()
      }
    }

    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(fallback)
    } else {
      fallback()
    }
  }

  function showActionModal(title, message, copyLabel, target) {
    copyTarget = target || ''
    setText('wxModalTitle', title || '提示')
    setText('wxModalText', message || '')
    setText('copyBtn', copyLabel || '再复制一次')
    show($('wxModal'))
  }

  function openWechatModal(message) {
    setText('wxModalTitle', '准备下载')
    setText('wxModalText', message || '微信内不能直接下载安装包。')
    show($('wxModal'))
  }

  function closeWechatModal() {
    hide($('wxModal'))
  }

  function copyDownloadLink() {
    var link = copyTarget || apkUrl || location.href
    copyText(link, function () {
      toast(copyTarget ? '商品页链接已复制' : '下载链接已复制')
    }, function () {
      toast('复制失败，请再点一次')
    })
  }

  function downloadApp() {
    copyTarget = ''
    if (isWechat) {
      if (apkUrl) {
        copyDownloadLink()
      } else {
        loadVersion().then(function () {
          if (apkUrl) {
            copyDownloadLink()
          } else {
            toast('安装包准备中，请稍后再试')
          }
        })
      }
      return
    }
    if (!apkUrl) {
      toast('安装包准备中，请稍后再试')
      return
    }
    location.href = apkUrl
  }

  function init() {
    var productId = getProductId()
    if (productId) {
      initProduct(productId)
      return
    }

    if (isWechat) {
      setText('downloadBtn', '复制下载链接，去浏览器下载')
      setText('errorDownload', '复制下载链接，去浏览器下载')
      setText('noteText', '微信内点击会复制下载链接，打开浏览器粘贴下载')
    } else {
      setText('noteText', '安卓安装包约 5.4MB · 免费下载')
    }
    if (cfg.fullAppUrl) {
      var fullLink = $('fullAppLink')
      if (fullLink) {
        fullLink.href = cfg.fullAppUrl
        show(fullLink)
      }
    }

    mountInviteTip('noteText')

    $('downloadBtn').addEventListener('click', downloadApp)
    $('errorDownload').addEventListener('click', downloadApp)
    $('bindBtn').addEventListener('click', openBindModal)
    $('bindSubmit').addEventListener('click', bindGuest)
    $('closeModal').addEventListener('click', closeWechatModal)
    $('copyBtn').addEventListener('click', copyDownloadLink)
    $('wxModal').addEventListener('click', function (e) {
      if (e.target === $('wxModal')) closeWechatModal()
    })
    $('bindClose').addEventListener('click', closeBindModal)
    $('bindModal').addEventListener('click', function (e) {
      if (e.target === $('bindModal')) closeBindModal()
    })

    loadShare()
    loadVersion()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
})()
