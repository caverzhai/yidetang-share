# 易德天机 · 静态分享页

这是一个独立的分享落地页，不依赖主 H5 工程打包。所有分享码共用一个页面：

`https://你的域名/#/s/分享编号`

新分享码只是编号不同，**不需要每次重新部署**。

## 部署到 GitHub Pages

1. 打开 `config.js`，确认 `apiBase` 是后端地址（默认已填线上 Railway，不用改）。
2. 把本目录下的 `index.html`、`share.css`、`share.js`、`config.js`、`.nojekyll` 一起上传到 GitHub 仓库。
3. 仓库 Settings → Pages → Source 选 `Deploy from a branch`，分支选 `main`，目录选 `/ (root)` 或 `/docs`（看你文件放在哪）。
4. 等 Pages 生成后，访问：

`https://你的GitHub用户名.github.io/仓库名/`

分享链接格式：

`https://你的GitHub用户名.github.io/仓库名/#/s/80b59db7f0608fe7`

5. 把生成二维码的域名改成这个 GitHub 地址，新生成的分享码就会指向这里。

## 让新分享码自动指向这个页面

两种方式，选一种即可：

- **后端方式（推荐）**：在 Railway 环境变量里加 `SHARE_BASE_URL=https://你的GitHub用户名.github.io/仓库名`，重启服务。新生成的分享码会自动用这个地址，不用重新打包 App。
- **前端方式**：在 `h5/.env.production` 里填 `VITE_SHARE_BASE=https://你的GitHub用户名.github.io/仓库名`，重新构建 App。适合暂时不改后端的情况。

如果静态页文件名不是 `index.html`，比如 `share.html`，把地址写到文件名即可：

`SHARE_BASE_URL=https://你的用户名.github.io/仓库名/share.html`

## 重要提醒

- GitHub Pages 仍是境外域名，国内访问不稳定，微信也可能继续拦截。这个版本只适合先测试“页面能不能打开、数据能不能加载”，不要直接印到正式海报上。
- 正式入口建议用国内已备案域名 + 腾讯云 COS / 阿里云 OSS / 国内服务器，把本目录上传上去即可，页面代码不用改。
- 旧海报上的二维码仍然是 Railway 地址，微信里打不开；新海报要用新域名重新生成。
- 如果后端换了域名，只改 `config.js` 里的 `apiBase`，不用改页面代码。
- 二维码参数和海报文案在 App 里的 `h5/src/utils/shareDraw.js`，不在这个静态页里。
