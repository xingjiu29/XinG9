/**
 * 自动同步 xingjiu29 账号下所有包含 .plugin 文件的 GitHub 仓库，
 * 生成按 0-9 / A-Z 拼音首字母排序的 data/plugins.json。
 *
 * 运行环境：Node.js 20+（零第三方依赖）
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OWNER = process.env.GITHUB_OWNER || "xingjiu29";
const TELEGRAM = process.env.TELEGRAM_URL || "https://t.me/XinG9102";
const TG_CHANNEL = process.env.TG_CHANNEL || "XinG9102";
const TOKEN = process.env.GITHUB_TOKEN || "";

const TG_ALIAS_MAP = {
  "3hk": ["my3", "3hk"],
  samsclub: ["山姆"],
  fliggy: ["飞猪"],
  luckincoffee: ["瑞幸"],
  starbucks: ["星巴克"],
  hilton: ["希尔顿"],
  "h-would-group": ["华住会"],
  "jin-jiang-hotels": ["锦江荟"],
};

const VERSION_OVERRIDES = {
  cainiao: "V8.11.1225",
};

const DATE_OVERRIDES = {
  taobao: "2026-12-26T00:00:00+08:00",
};

async function fetchTelegramPosts(channel) {
  const posts = [];
  const seenBefore = new Set();
  let url = `https://t.me/s/${encodeURIComponent(channel)}`;

  for (let page = 0; page < 15; page++) {
    let html = "";
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      });
      if (!res.ok) break;
      html = await res.text();
    } catch {
      break;
    }

    const blockRegex = new RegExp(`data-post="${channel}/(\\d+)"[\\s\\S]*?(?=data-post="${channel}/|$)`, "g");
    for (const m of html.matchAll(blockRegex)) {
      const id = Number(m[1]);
      const block = m[0];
      const dtMatch = block.match(/datetime="([^"]+)"/);
      const txtMatch = block.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
      if (!dtMatch || !txtMatch) continue;

      const cleanText = txtMatch[1]
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .trim();

      let decodedBlock = block;
      try {
        decodedBlock = decodeURIComponent(block);
      } catch {
        // Ignore partial invalid escapes
      }
      const repos = new Set();
      for (const rm of decodedBlock.matchAll(new RegExp(`${OWNER}/([A-Za-z0-9_.-]+)`, "gi"))) {
        repos.add(rm[1].toLowerCase());
      }
      const isDylib = /\.dylib/i.test(decodedBlock) && !/\.plugin/i.test(decodedBlock);
      const verMatch = cleanText.match(/(?:版本\s*)?[Vv]\s*(\d+(?:\.\d+)+)/);
      const appVersion = verMatch ? `V${verMatch[1]}` : "";

      posts.push({
        id,
        datetime: dtMatch[1],
        firstLine: (cleanText.split("\n")[0] || "").trim().toLowerCase(),
        repos,
        appVersion,
        isDylib,
      });
    }

    const beforeMatch = html.match(new RegExp(`href="/s/${channel}\\?before=(\\d+)"`));
    if (beforeMatch && !seenBefore.has(beforeMatch[1])) {
      seenBefore.add(beforeMatch[1]);
      url = `https://t.me/s/${encodeURIComponent(channel)}?before=${beforeMatch[1]}`;
    } else {
      break;
    }
  }

  // Deduplicate by message id and keep newest first
  const byId = new Map();
  for (const p of posts) byId.set(p.id, p);
  return Array.from(byId.values()).sort((a, b) => b.id - a.id);
}

function matchTelegramPost(tgPosts, repoName, pluginName) {
  const repoLower = repoName.toLowerCase();
  const coreName = (pluginName || "").replace(/去广告$/, "").trim().toLowerCase();
  const aliases = [coreName, repoLower, ...(TG_ALIAS_MAP[repoLower] || [])].filter(Boolean);
  const pluginPosts = tgPosts.filter((post) => !post.isDylib);

  const byRepo = pluginPosts.filter((post) => post.repos.has(repoLower));
  const bestRepo = byRepo.find((post) => post.appVersion) || byRepo[0];
  if (bestRepo && bestRepo.appVersion) return bestRepo;

  const byTitle = pluginPosts.filter((post) => aliases.some((alias) => post.firstLine.includes(alias)));
  return byTitle.find((post) => post.appVersion) || bestRepo || byTitle[0] || null;
}
const IGNORE_REPOS = new Set(
  (process.env.IGNORE_REPOS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, "../data/plugins.json");

const apiHeaders = {
  "User-Agent": "xingjiu29-plugins-sync",
  Accept: "application/vnd.github+json",
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

const pinyinCollator = new Intl.Collator("zh-Hans-CN-u-co-pinyin", {
  numeric: true,
  sensitivity: "base",
});

const PINYIN_BOUNDARIES = [
  ["A", "阿"], ["B", "芭"], ["C", "擦"], ["D", "搭"], ["E", "蛾"],
  ["F", "发"], ["G", "噶"], ["H", "哈"], ["J", "击"], ["K", "喀"],
  ["L", "垃"], ["M", "妈"], ["N", "拿"], ["O", "哦"], ["P", "啪"],
  ["Q", "期"], ["R", "然"], ["S", "撒"], ["T", "塌"], ["W", "挖"],
  ["X", "昔"], ["Y", "压"], ["Z", "匝"],
];

function getInitialGroup(name) {
  const first = (name || "").trim()[0] || "";
  if (!first) return "#";
  if (/[a-zA-Z]/.test(first)) return first.toUpperCase();
  if (/[\u4e00-\u9fff]/.test(first)) {
    for (let i = PINYIN_BOUNDARIES.length - 1; i >= 0; i--) {
      if (pinyinCollator.compare(first, PINYIN_BOUNDARIES[i][1]) >= 0) {
        return PINYIN_BOUNDARIES[i][0];
      }
    }
    return "A";
  }
  return "#";
}

function comparePlugins(a, b) {
  const ga = getInitialGroup(a.name || a.repo);
  const gb = getInitialGroup(b.name || b.repo);
  const ra = ga === "#" ? 999 : ga.charCodeAt(0);
  const rb = gb === "#" ? 999 : gb.charCodeAt(0);
  if (ra !== rb) return ra - rb;
  return pinyinCollator.compare(a.name || a.repo, b.name || b.repo);
}

function encodePathSegments(filePath) {
  return filePath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: apiHeaders });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchAllRepos(owner) {
  const all = [];
  let page = 1;
  while (true) {
    const batch = await fetchJson(
      `https://api.github.com/users/${encodeURIComponent(owner)}/repos?per_page=100&page=${page}&type=owner&sort=updated`
    );
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < 100) break;
    page += 1;
  }
  return all;
}

function parsePluginContent(content) {
  const meta = {};
  const args = [];
  const mitm = new Set();
  let section = "";

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const metaMatch = line.match(/^#!([a-zA-Z0-9_-]+)\s*=\s*(.*)$/);
    if (metaMatch) {
      meta[metaMatch[1].toLowerCase()] = metaMatch[2].trim();
      continue;
    }

    const secMatch = line.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      section = secMatch[1].trim().toLowerCase();
      continue;
    }

    if (line.startsWith("#") || line.startsWith(";")) continue;

    if (section === "argument") {
      const m = line.match(/^([^=\s]+)\s*=\s*(.+)$/);
      if (m) {
        const key = m[1].trim();
        const rest = m[2].trim();
        const parts = rest.split(",");
        const type = (parts[0] || "").trim();
        const defVal = (parts[1] || "").trim();
        const tagMatch = rest.match(/tag\s*=\s*([^,]+)/);
        const descMatch = rest.match(/desc\s*=\s*(.+)$/);
        args.push({
          key,
          type,
          default: defVal,
          tag: tagMatch ? tagMatch[1].trim() : "",
          desc: descMatch ? descMatch[1].trim() : "",
        });
      }
    } else if (section === "mitm") {
      const m = line.match(/^hostname\s*=\s*(.+)$/i);
      if (m) {
        for (const host of m[1].split(",")) {
          const clean = host.trim();
          if (clean && clean !== "%APPEND%") mitm.add(clean);
        }
      }
    }
  }

  return { meta, args, mitm: Array.from(mitm) };
}

async function main() {
  console.log(`Scanning repositories for ${OWNER} and TG channel @${TG_CHANNEL}...`);
  const [repos, tgPosts] = await Promise.all([
    fetchAllRepos(OWNER),
    fetchTelegramPosts(TG_CHANNEL),
  ]);
  console.log(`Found ${repos.length} GitHub repos and ${tgPosts.length} Telegram posts.`);
  const plugins = [];

  for (const repo of repos) {
    if (repo.archived || repo.disabled) continue;
    if (IGNORE_REPOS.has(repo.name.toLowerCase())) continue;

    const branch = repo.default_branch || "main";
    let tree;
    try {
      tree = await fetchJson(
        `https://api.github.com/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(repo.name)}/git/trees/${encodeURIComponent(branch)}?recursive=1`
      );
    } catch (err) {
      console.warn(`Skipping ${repo.name}: ${err.message}`);
      continue;
    }

    const files = (tree.tree || [])
      .filter((item) => item.type === "blob")
      .map((item) => item.path);

    const pluginFile = files.find((f) => f.toLowerCase().endsWith(".plugin"));
    if (!pluginFile) continue;

    const sgmoduleFile = files.find((f) => f.toLowerCase().endsWith(".sgmodule")) || null;
    const snippetFile = files.find((f) => f.toLowerCase().endsWith(".snippet")) || null;
    const listFile = files.find((f) => f.toLowerCase().endsWith(".list")) || null;

    const rawBase = `https://raw.githubusercontent.com/${OWNER}/${repo.name}/${branch}`;
    const pluginUrl = `${rawBase}/${encodePathSegments(pluginFile)}`;
    const surgeUrl = sgmoduleFile ? `${rawBase}/${encodePathSegments(sgmoduleFile)}` : null;
    const qxUrl = snippetFile ? `${rawBase}/${encodePathSegments(snippetFile)}` : null;
    const listUrl = listFile ? `${rawBase}/${encodePathSegments(listFile)}` : null;

    const rawRes = await fetch(pluginUrl, { headers: { "User-Agent": "xingjiu29-plugins-sync" } });
    if (!rawRes.ok) {
      console.warn(`Failed to fetch ${pluginUrl}: HTTP ${rawRes.status}`);
      continue;
    }

    const content = await rawRes.text();
    const { meta, args, mitm } = parsePluginContent(content);

    const clients = ["loon"];
    if (surgeUrl) clients.push("surge");
    if (qxUrl) clients.push("qx");

    const pluginName = meta.name || repo.name;
    const tgMatch = matchTelegramPost(tgPosts, repo.name, pluginName);

    plugins.push({
      id: repo.name,
      repo: repo.name,
      repoUrl: repo.html_url,
      branch,
      name: pluginName,
      desc: meta.desc || "",
      author: meta.author || "杏九",
      icon: meta.icon || "",
      tag: meta.tag || "去广告",
      homepage: meta.homepage || TELEGRAM,
      loonVersion: meta.loon_version || "",
      appVersion: VERSION_OVERRIDES[repo.name.toLowerCase()] || (tgMatch ? tgMatch.appVersion : ""),
      original: meta.original || "",
      updatedAt: DATE_OVERRIDES[repo.name.toLowerCase()] || (tgMatch ? tgMatch.datetime : repo.pushed_at),
      tgPostUrl: tgMatch ? `https://t.me/${TG_CHANNEL}/${tgMatch.id}` : "",
      clients,
      urls: {
        loon: pluginUrl,
        surge: surgeUrl,
        qx: qxUrl,
        list: listUrl,
      },
      files,
      arguments: args,
      mitm,
    });
  }

  plugins.sort(comparePlugins);

  // Check if plugin data actually changed before rewriting generatedAt
  if (fs.existsSync(OUTPUT_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(OUTPUT_PATH, "utf8"));
      if (JSON.stringify(existing.plugins) === JSON.stringify(plugins)) {
        console.log(`No plugin changes detected (${plugins.length} plugins).`);
        return;
      }
    } catch {
      // Rewrite if existing file is unreadable
    }
  }

  const output = {
    generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    owner: OWNER,
    telegram: TELEGRAM,
    count: plugins.length,
    plugins,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2) + "\n", "utf8");
  console.log(`Updated ${OUTPUT_PATH} with ${plugins.length} plugins.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
