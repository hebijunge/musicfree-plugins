# MusicFree（Music Free）插件订阅站 · 洛雪 LX 音源 · 澜音 Ceru · Baka V2

面向 **MusicFree（Music Free）插件订阅、洛雪 LX 音源、澜音 CeruMusic 插件与 Baka V2 Provider** 的一站式分发站。

[![Stars](https://img.shields.io/github/stars/hebijunge/musicfree-plugins?style=flat-square)](https://github.com/hebijunge/musicfree-plugins) [![Last commit](https://img.shields.io/github/last-commit/hebijunge/musicfree-plugins?style=flat-square)](https://github.com/hebijunge/musicfree-plugins/commits/master)

| 生态 | 数量 | 说明 |
| --- | ---: | --- |
| MusicFree | 58 | 常用音乐、DJ/电音、听书与电台 |
| 澜音 CeruMusic | 55 × 2 | 原生插件，v2 / v3 双版本 |
| Baka V2 | 58 | 标准 Provider |
| 洛雪 LX Music | 1 | 六源合一自定义源（含改版汽水源 qs） |

首页：https://hebijunge.github.io/musicfree-plugins/

## 支持范围

- **MusicFree（Music Free）插件订阅**：常用音乐、DJ/电音、听书与电台、其他音乐，58 个插件。
- **洛雪 LX 音源**：六源合一脚本，一个文件接入多个来源（官方五源 + 改版汽水源）。
- **澜音 CeruMusic 插件**：v2 / v3 双版本，55 组原生插件。
- **Baka V2 Provider**：58 个标准 Provider，支持批量订阅。

## 搜索入口

在 GitHub 搜索 `MusicFree 插件`、`Music Free 插件`、`Music Free plugins`、`MusicFree 音源`、`洛雪 音源`、`澜音 插件`、`Baka 插件`、`音源 插件` 或 `插件订阅`，都能找到本仓库。

## MusicFree（Music Free）插件订阅

在「插件设置 → 订阅」填入地址，一键安装或更新：

```text
https://edgeone.gh-proxy.org/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/sub/padao/main.json
```

- 常用平台：`main.json`
- DJ / 电音：`dj.json`
- 听书 / 电台：`radio.json`
- 其它音乐：`music.json`
- 全部插件：`all.json`
- 备用线路与离线包：见[订阅站首页](https://hebijunge.github.io/musicfree-plugins/)

## 澜音 CeruMusic 插件

原生 `.ceru.js` 插件，按宿主版本选择：

- **v2**：`ceru-plugins/*.ceru.js`，清单 `ceru-list.json`
- **v3**：`ceru-plugins/v3/*.ceru.js`，清单 `ceru-list-v3.json`

导入：插件管理 → 添加插件 → 粘贴在线链接或选择本地 `.ceru.js`；首次启用授予网络权限。

示例：`https://edgeone.gh-proxy.org/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/ceru-plugins/qq.ceru.js`

## Baka V2 Provider

- 批量导入清单：`baka-list.json`
- 单文件示例：`https://edgeone.gh-proxy.org/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/baka-plugins/qq.js`

导入：Baka 客户端 → 插件管理 → 导入 Provider / 订阅。

## 洛雪 LX 音源

六源合一脚本：[plugins/lx.plugin.js](plugins/lx.plugin.js) · 订阅清单：[lx-list.json](lx-list.json)

在洛雪或兼容 LX 协议的播放器中，通过「自定义源 / LX 导入」安装。

## MyGo Music 插件

仓库：[hebijunge/mygo-music-plugin](https://github.com/hebijunge/mygo-music-plugin)（「合璧音源」，六平台聚合，免登录可用）。

在 MyGo Music → 插件 → + → 从 GitHub 安装 `hebijunge/mygo-music-plugin`，或打开 `mygo-music://install-plugin?repo=hebijunge/mygo-music-plugin`。

觉得好用欢迎给插件仓库点 star，支持它进入 MyGo 插件市场前列。

## 常见问题

**MusicFree（Music Free）插件订阅怎么导入？** 打开 MusicFree，进入设置 → 插件设置 → 订阅 → +，粘贴上方订阅地址并保存。

**Music Free 和 MusicFree 是同一个吗？** 是，同一个客户端。搜索 `Music Free 插件`、`Music Free plugins` 或 `MusicFree 插件` 都能找到本仓库。

**洛雪 LX 音源怎么导入？** 在洛雪或兼容 LX 协议的播放器中进入「自定义源管理 → 导入 → 在线链接」，粘贴 `plugins/lx.plugin.js` 地址。

**澜音 CeruMusic 插件 v2 和 v3 怎么选？** 手机版用 v2；桌面 2.5.0+ 用 v3，两者 ID 相同，v3 会覆盖升级。

**Baka V2 Provider 怎么导入？** Baka 客户端 → 插件管理 → 导入 Provider，粘贴 `baka-list.json` 或分类清单。

## Music Free plugins

A subscription hub for **Music Free plugin** subscriptions (MusicFree), **LX Music sources**, **CeruMusic plugins**, and **Baka V2 providers**. Pick your client, copy a subscription URL, and import it in the plugin settings.

---

站点分类定义：[categories.json](categories.json)（目录筛选与分类卡片自动读取）；接入说明见站点「接入说明」页签。

五种生态格式互不通用，请按客户端选择对应入口。
