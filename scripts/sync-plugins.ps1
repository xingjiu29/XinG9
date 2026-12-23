# 本地 Windows PowerShell 手动同步脚本（无需安装 Node.js）
# 用法：在项目根目录右键 PowerShell 执行 .\scripts\sync-plugins.ps1

$ErrorActionPreference = "Stop"
$owner = "xingjiu29"
$tgChannel = "XinG9102"
$telegram = "https://t.me/$tgChannel"
$headers = @{ "User-Agent" = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" }

Write-Host "正在抓取 Telegram 频道 @$tgChannel 的发布日期..."
$tgPosts = @()
$tgUrl = "https://t.me/s/$tgChannel"
$seenBefore = @{}
for ($page = 0; $page -lt 15; $page++) {
  try {
    $html = (Invoke-WebRequest -Uri $tgUrl -Headers $headers -UseBasicParsing).Content
  } catch { break }

  $msgMatches = [regex]::Matches($html, "data-post=`"$tgChannel/(\d+)`"[\s\S]*?(?=data-post=`"$tgChannel/|\z)")
  foreach ($m in $msgMatches) {
    $id = [int]$m.Groups[1].Value
    $block = $m.Value
    $dtMatch = [regex]::Match($block, 'datetime="([^"]+)"')
    $txtMatch = [regex]::Match($block, 'class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)</div>')
    if (-not ($dtMatch.Success -and $txtMatch.Success)) { continue }
    $cleanTxt = ($txtMatch.Groups[1].Value -replace '<br\s*/?>', "`n" -replace '<[^>]+>', '' -replace '&nbsp;', ' ' -replace '&amp;', '&').Trim()
    $decoded = [System.Uri]::UnescapeDataString($block)
    $repoHits = @([regex]::Matches($decoded, "$owner/([A-Za-z0-9_.-]+)") | ForEach-Object { $_.Groups[1].Value.ToLower() } | Select-Object -Unique)
    $isDylib = ($decoded -match '\.dylib') -and -not ($decoded -match '\.plugin')
    $verMatch = [regex]::Match($cleanTxt, '(?:版本\s*)?[Vv]\s*(\d+(?:\.\d+)+)')
    $appVer = if ($verMatch.Success) { "V" + $verMatch.Groups[1].Value } else { "" }
    $tgPosts += [PSCustomObject]@{
      id         = $id
      datetime   = $dtMatch.Groups[1].Value
      firstLine  = ($cleanTxt -split "`n")[0].Trim().ToLower()
      repos      = $repoHits
      appVersion = $appVer
      isDylib    = $isDylib
    }
  }

  $beforeMatch = [regex]::Match($html, "href=`"/s/$tgChannel\?before=(\d+)`"")
  if ($beforeMatch.Success -and -not $seenBefore.ContainsKey($beforeMatch.Groups[1].Value)) {
    $beforeId = $beforeMatch.Groups[1].Value
    $seenBefore[$beforeId] = $true
    $tgUrl = "https://t.me/s/$tgChannel?before=$beforeId"
  } else { break }
}
$tgPosts = $tgPosts | Sort-Object id -Unique | Sort-Object id -Descending

$tgAliases = @{
  "3hk" = @("my3", "3hk")
  "samsclub" = @("山姆")
  "fliggy" = @("飞猪")
  "luckincoffee" = @("瑞幸")
  "starbucks" = @("星巴克")
  "hilton" = @("希尔顿")
  "h-would-group" = @("华住会")
  "jin-jiang-hotels" = @("锦江荟")
}

Write-Host "正在扫描 github.com/$owner 的所有仓库..."
$repos = Invoke-RestMethod -Uri "https://api.github.com/users/$owner/repos?per_page=100&type=owner&sort=updated" -Headers $headers
$plugins = @()

foreach ($r in $repos) {
  if ($r.archived -or $r.disabled) { continue }
  $repoName = $r.name
  $branch = if ($r.default_branch) { $r.default_branch } else { "main" }

  try {
    $tree = Invoke-RestMethod -Uri "https://api.github.com/repos/$owner/$repoName/git/trees/${branch}?recursive=1" -Headers $headers
  } catch {
    continue
  }

  $files = @($tree.tree | Where-Object { $_.type -eq 'blob' } | ForEach-Object { $_.path })
  $pluginFile = $files | Where-Object { $_ -like "*.plugin" } | Select-Object -First 1
  if (-not $pluginFile) { continue }

  $sgmoduleFile = $files | Where-Object { $_ -like "*.sgmodule" } | Select-Object -First 1
  $snippetFile  = $files | Where-Object { $_ -like "*.snippet" } | Select-Object -First 1
  $listFile     = $files | Where-Object { $_ -like "*.list" } | Select-Object -First 1

  $rawBase = "https://raw.githubusercontent.com/$owner/$repoName/$branch"
  $pluginUrl = "$rawBase/" + [System.Uri]::EscapeUriString($pluginFile)
  $sgUrl     = if ($sgmoduleFile) { "$rawBase/" + [System.Uri]::EscapeUriString($sgmoduleFile) } else { $null }
  $qxUrl     = if ($snippetFile)  { "$rawBase/" + [System.Uri]::EscapeUriString($snippetFile) } else { $null }
  $listUrl   = if ($listFile)     { "$rawBase/" + [System.Uri]::EscapeUriString($listFile) } else { $null }

  $content = Invoke-RestMethod -Uri $pluginUrl -Headers $headers
  $meta = @{}
  $argsList = @()
  $mitmHosts = @()
  $section = ""

  foreach ($rawLine in ($content -split "`r?`n")) {
    $line = $rawLine.Trim()
    if (-not $line) { continue }
    if ($line -match '^#!([a-zA-Z0-9_-]+)\s*=\s*(.*)$') {
      $meta[$matches[1].ToLower()] = $matches[2].Trim()
      continue
    }
    if ($line -match '^\[([^\]]+)\]$') {
      $section = $matches[1].Trim().ToLower()
      continue
    }
    if ($line.StartsWith("#") -or $line.StartsWith(";")) { continue }

    if ($section -eq "argument") {
      if ($line -match '^([^=\s]+)\s*=\s*(.+)$') {
        $rest = $matches[2].Trim()
        $argType = ($rest -split ',')[0].Trim()
        $defaultVal = if ($rest -match '^\s*[^,]+,\s*([^,]+)') { $matches[1].Trim() } else { "" }
        $tagVal = if ($rest -match 'tag\s*=\s*([^,]+)') { $matches[1].Trim() } else { "" }
        $descVal = if ($rest -match 'desc\s*=\s*(.+)$') { $matches[1].Trim() } else { "" }
        $argsList += [PSCustomObject]@{
          key     = $matches[1].Trim()
          type    = $argType
          default = $defaultVal
          tag     = $tagVal
          desc    = $descVal
        }
      }
    } elseif ($section -eq "mitm") {
      if ($line -match '^hostname\s*=\s*(.+)$') {
        $hosts = $matches[1] -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -ne '%APPEND%' }
        $mitmHosts += $hosts
      }
    }
  }

  $clients = @("loon")
  if ($sgUrl) { $clients += "surge" }
  if ($qxUrl) { $clients += "qx" }

  $pluginName = if ($meta['name']) { $meta['name'] } else { $repoName }
  $repoLower = $repoName.ToLower()
  $coreName = ($pluginName -replace '去广告$', '').Trim().ToLower()
  $aliases = @($coreName, $repoLower)
  if ($tgAliases.ContainsKey($repoLower)) { $aliases += $tgAliases[$repoLower] }

  $pluginPosts = $tgPosts | Where-Object { -not $_.isDylib }
  $repoMatches = @($pluginPosts | Where-Object { $_.repos -contains $repoLower })
  $tgMatch = $repoMatches | Where-Object { $_.appVersion } | Select-Object -First 1
  if (-not $tgMatch) { $tgMatch = $repoMatches | Select-Object -First 1 }
  if (-not $tgMatch -or -not $tgMatch.appVersion) {
    $titleMatches = @($pluginPosts | Where-Object {
      $fl = $_.firstLine
      $hit = $false
      foreach ($a in $aliases) { if ($a -and $fl.Contains($a)) { $hit = $true; break } }
      $hit
    })
    $titleWithVer = $titleMatches | Where-Object { $_.appVersion } | Select-Object -First 1
    if ($titleWithVer) { $tgMatch = $titleWithVer }
    elseif (-not $tgMatch) { $tgMatch = $titleMatches | Select-Object -First 1 }
  }

  $plugins += [PSCustomObject]@{
    id          = $repoName
    repo        = $repoName
    repoUrl     = $r.html_url
    branch      = $branch
    name        = $pluginName
    desc        = if ($meta['desc']) { $meta['desc'] } else { "" }
    author      = if ($meta['author']) { $meta['author'] } else { "杏九" }
    icon        = if ($meta['icon']) { $meta['icon'] } else { "" }
    tag         = if ($meta['tag']) { $meta['tag'] } else { "去广告" }
    homepage    = if ($meta['homepage']) { $meta['homepage'] } else { $telegram }
    loonVersion = if ($meta['loon_version']) { $meta['loon_version'] } else { "" }
    appVersion  = if ($tgMatch -and $tgMatch.appVersion) { $tgMatch.appVersion } else { "" }
    original    = if ($meta['original']) { $meta['original'] } else { "" }
    updatedAt   = if ($tgMatch) { $tgMatch.datetime } else { $r.pushed_at }
    tgPostUrl   = if ($tgMatch) { "https://t.me/$tgChannel/$($tgMatch.id)" } else { "" }
    clients     = $clients
    urls        = [PSCustomObject]@{
      loon  = $pluginUrl
      surge = $sgUrl
      qx    = $qxUrl
      list  = $listUrl
    }
    files       = $files
    arguments   = $argsList
    mitm        = @($mitmHosts | Select-Object -Unique)
  }
}

$outFile = Join-Path $PSScriptRoot "..\data\plugins.json"
$payload = [PSCustomObject]@{
  generatedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  owner       = $owner
  telegram    = $telegram
  count       = $plugins.Count
  plugins     = $plugins
}

[System.IO.File]::WriteAllText($outFile, ($payload | ConvertTo-Json -Depth 8), [System.Text.UTF8Encoding]::new($false))
Write-Host "同步完成！共写入 $($plugins.Count) 个插件到 data/plugins.json"
