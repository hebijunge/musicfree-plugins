// 生成按生态与类别打包的 zip，供本地导入使用
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const PLUGIN_DIR = path.join(ROOT, "plugins");
const DL_DIR = path.join(ROOT, "dl");
fs.mkdirSync(DL_DIR, { recursive: true });

function zipPack(name, files) {
  const missing = files.filter((file) => !fs.existsSync(file));
  if (missing.length) throw new Error(`缺文件: ${missing.join(",")}`);
  const out = path.join(DL_DIR, `${name}.zip`);
  if (fs.existsSync(out)) fs.unlinkSync(out);
  const quoted = files.map((file) => `'${file.replace(/'/g, "''")}'`).join(",");
  execFileSync("powershell.exe", [
    "-NoProfile",
    "-Command",
    `Compress-Archive -Path @(${quoted}) -DestinationPath '${out}' -CompressionLevel Optimal -Force`,
  ], { stdio: "pipe" });
  const size = fs.statSync(out).size;
  const raw = files.reduce((total, file) => total + fs.statSync(file).size, 0);
  console.log(`${name}.zip  ${files.length} 个插件  ${(size / 1048576).toFixed(2)} MB（压缩到 ${((size / raw) * 100).toFixed(0)}%）`);
  return out;
}

const MF_CATS = [
  ["main", "mf-common-7"],
  ["djhq", "mf-djhq"],
  ["dj64", "mf-dj64"],
  ["radio", "mf-radio"],
  ["music", "mf-music"],
  ["selfhosted", "mf-selfhosted"],
  ["overseas", "mf-overseas"],
  ["dj", "mf-dj"],
  ["all", "mf-all"],
];
for (const [cat, name] of MF_CATS) {
  const json = JSON.parse(fs.readFileSync(path.join(ROOT, "sub", "githubio", `${cat}.json`), "utf8"));
  zipPack(name, json.plugins.map((item) => path.join(PLUGIN_DIR, item.url.split("/").pop())));
}

const CERU_CATS = ["common", "djhq", "dj64", "radio", "music"];
zipPack("ceru-v2", fs.readdirSync(path.join(ROOT, "ceru-plugins")).filter((file) => file.endsWith(".ceru.js")).map((file) => path.join(ROOT, "ceru-plugins", file)));
zipPack("ceru-v3", fs.readdirSync(path.join(ROOT, "ceru-plugins", "v3")).filter((file) => file.endsWith(".ceru.js")).map((file) => path.join(ROOT, "ceru-plugins", "v3", file)));
zipPack("baka-v2", fs.readdirSync(path.join(ROOT, "baka-plugins")).filter((file) => file.endsWith(".js")).map((file) => path.join(ROOT, "baka-plugins", file)));
for (const version of ["v2", "v3"]) {
  for (const cat of CERU_CATS) {
    const json = JSON.parse(fs.readFileSync(path.join(ROOT, `ceru-sub-${version}-${cat}.json`), "utf8"));
    zipPack(`ceru-${version}-${cat}`, json.plugins.map((item) => path.join(ROOT, "ceru-plugins", item.file)));
  }
}

for (const cat of CERU_CATS) {
  const json = JSON.parse(fs.readFileSync(path.join(ROOT, `baka-list-${cat}.json`), "utf8"));
  zipPack(`baka-v2-${cat}`, json.plugins.map((item) => path.join(ROOT, "baka-plugins", item.url.split("/").pop())));
}

const allJson = JSON.parse(fs.readFileSync(path.join(ROOT, "sub", "githubio", "all.json"), "utf8"));
const sizes = {};
for (const item of allJson.plugins) {
  const file = item.url.split("/").pop();
  sizes[file] = fs.statSync(path.join(PLUGIN_DIR, file)).size;
}
fs.writeFileSync(path.join(DL_DIR, "sizes.json"), JSON.stringify(sizes) + "\n");
console.log(`dl/sizes.json：${Object.keys(sizes).length} 条`);
