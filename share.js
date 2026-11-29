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
  var toastTimer = null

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
    setText('guestText', '下载 App 用手机号注册，领 ' + days + ' 天体验会员')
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
      .then(renderShare)
      .catch(function (e) {
        showError(e && e.message ? e.message : '分享已失效')
      })
  }

  function loadVersion() {
    return getJson('/api/version/latest')
      .then(function (data) {
        var url = data && data.version && data.version.apk_url ? data.version.apk_url : ''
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

  function openWechatModal(message) {
    setText('wxModalTitle', '准备下载')
    setText('wxModalText', message || '微信内不能直接下载安装包。')
    show($('wxModal'))
  }

  function closeWechatModal() {
    hide($('wxModal'))
  }

  function copyDownloadLink() {
    var link = apkUrl || location.href
    copyText(link, function () {
      setText('wxModalTitle', '下载链接已复制')
      setText('wxModalText', '请打开手机浏览器，把刚才复制的链接粘贴到地址栏，就能直接下载安装包。')
      setText('copyBtn', '再复制一次')
      toast('下载链接已复制')
    }, function () {
      setText('wxModalTitle', '请复制下载链接')
      setText('wxModalText', '自动复制失败，请点下面的按钮再试一次，然后打开浏览器粘贴下载。')
      setText('copyBtn', '复制下载链接')
    })
  }

  function downloadApp() {
    if (isWechat) {
      openWechatModal('正在复制下载链接...')
      if (apkUrl) {
        copyDownloadLink()
      } else {
        loadVersion().then(copyDownloadLink)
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
    if (isWechat) {
      show($('wechatTip'))
      setText('downloadBtn', '复制下载链接，去浏览器下载')
      setText('downloadBtn2', '复制下载链接（安卓）')
      setText('errorDownload', '复制下载链接，去浏览器下载')
    }
    if (cfg.fullAppUrl) {
      var fullLink = $('fullAppLink')
      if (fullLink) {
        fullLink.href = cfg.fullAppUrl
        show(fullLink)
      }
    }

    $('downloadBtn').addEventListener('click', downloadApp)
    $('downloadBtn2').addEventListener('click', downloadApp)
    $('errorDownload').addEventListener('click', downloadApp)
    $('closeModal').addEventListener('click', closeWechatModal)
    $('copyBtn').addEventListener('click', copyDownloadLink)
    $('wxModal').addEventListener('click', function (e) {
      if (e.target === $('wxModal')) closeWechatModal()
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
