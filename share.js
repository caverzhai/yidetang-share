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
    getJson('/api/version/latest')
      .then(function (data) {
        var url = data && data.version && data.version.apk_url ? data.version.apk_url : ''
        if (!url) return
        apkUrl = /^https?:\/\//i.test(url) ? url : API + url
      })
      .catch(function () {})
  }

  function copyText(text, done) {
    function fallback() {
      var input = document.createElement('textarea')
      input.value = text
      input.setAttribute('readonly', 'readonly')
      input.style.position = 'fixed'
      input.style.left = '-9999px'
      document.body.appendChild(input)
      input.select()
      try {
        document.execCommand('copy')
        done()
      } catch (e) {
        toast('请长按地址栏复制链接')
      }
      document.body.removeChild(input)
    }

    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(fallback)
    } else {
      fallback()
    }
  }

  function openWechatModal() {
    show($('wxModal'))
  }

  function closeWechatModal() {
    hide($('wxModal'))
  }

  function downloadApp() {
    if (isWechat) {
      openWechatModal()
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
    $('copyBtn').addEventListener('click', function () {
      copyText(location.href, function () {
        toast('链接已复制，请粘贴到浏览器打开')
      })
    })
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
