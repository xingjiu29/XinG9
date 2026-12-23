# 杏九 · 插件仓库网站

挂靠在 GitHub Pages 下的纯静态插件索引站，收录 [xingjiu29](https://github.com/xingjiu29) 名下全部 Loon / Surge / Quantumult X 去广告插件。

## 特性

- **零构建纯静态**：直接上传到 GitHub 仓库开启 Pages 即可访问，不依赖任何前端打包工具。
- **真实液态玻璃搜索栏**：基于动态生成的凸透镜法线位移贴图 + SVG `feDisplacementMap` 光学色散折射 + 光标随动镜面高光实现，页面滚动时卡片内容会在玻璃边缘产生真实折射。
- **清爽不臃肿的导入交互**：仅适配 Loon 的插件显示单个「导入」按钮（`loon://import?plugin=...` 一键跳转）；同时适配 Surge / QX 的插件自动收起为「导入 | ▾」下拉菜单，点击卡片进入详情页后可查看全部客户端的一键导入与复制链接。
- **0–9 / A–Z 拼音首字母排序**：数字优先，中文按拼音首字母与英文混排，并提供首字母快速索引。
- **自动同步插件**：内置 GitHub Actions 定时任务，每 6 小时自动扫描 `xingjiu29` 下的所有仓库并更新 `data/plugins.json`，也支持在网页端一键手动触发。

## 部署到 GitHub Pages

1. 在 GitHub 新建一个公开仓库，推荐命名为 **`xingjiu29.github.io`**（这样网址就是简洁的 `https://xingjiu29.github.io/`；如果命名为 `Plugins`，网址则是 `https://xingjiu29.github.io/Plugins/`）。
2. 将本文件夹内的所有文件上传到该仓库的 `main` 分支根目录（包括隐藏文件夹 `.github/workflows/sync-plugins.yml` 和 `.nojekyll`）。
3. 进入仓库 **Settings → Pages**：
   - **Source** 选择 `Deploy from a branch`
   - **Branch** 选择 `main`，目录选择 `/ (root)`，点击 **Save**。
4. 进入仓库 **Settings → Actions → General → Workflow permissions**，勾选 **Read and write permissions** 并保存（用于让自动同步脚本把最新的 `data/plugins.json` 提交回仓库）。

## 以后如何更新网站插件

### 方式一：全自动同步（最省心，推荐）

当你新建了一个插件仓库，或者修改了已有插件的 `#!desc` / `#!icon` / 新增了 `.sgmodule` 或 `.snippet` 文件后：

- **不用改网站代码**：GitHub Actions 每 6 小时会自动扫描你名下所有公开仓库并自动更新网站。
- **想立刻生效**：打开网站仓库 → 顶部 **Actions** → 左侧点 **Sync Plugins from GitHub** → 点右上角 **Run workflow**，大约 20 秒后网站就更新完毕。

### 方式二：新增其他作者的 GitHub 主页映射

如果某个插件的 `#!author` 不是 `杏九`（例如协作作者），编辑 `data/authors.json`，在 `authors` 里添加一行映射即可，网站会自动显示对应头像并跳转至对方 GitHub 主页：

```json
"作者名": {
  "github": "对方的GitHub用户名",
  "avatar": "https://github.com/对方的GitHub用户名.png",
  "url": "https://github.com/对方的GitHub用户名"
}
```

### 方式三：本地手动同步

在 Windows 上也可直接运行 `.\scripts\sync-plugins.ps1` 重新生成 `data/plugins.json` 后提交。
