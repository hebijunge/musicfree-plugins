# MusicFree（Music Free）插件订阅站 · 洛雪 LX 音源 · 澜音 Ceru · Baka V2

面向 **MusicFree（Music Free）插件订阅、洛雪 LX 音源、澜音 CeruMusic 插件与 Baka V2 Provider** 的一站式分发站。下文先介绍各生态的宿主（播放器），再给出对应订阅与插件入口。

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

## 生态与宿主（播放器）

本仓库只分发插件与音源脚本，不包含播放器；请先安装对应宿主，再用下文对应章节的订阅或插件地址。

| 生态 | 宿主（播放器） | 平台 | 获取 |
| --- | --- | --- | --- |
| MusicFree | **MusicFree**：插件化、定制化、无广告的免费音乐播放器 | Android / HarmonyOS（手机、平板、折叠屏、车机） | [官网下载](https://musicfree.catcat.work) · [GitHub Releases](https://github.com/maotoumao/MusicFree/releases) |
| MusicFree | **MusicFreeDesktop**：桌面版，插件协议与手机版兼容 | Windows / macOS / Linux | [GitHub Releases](https://github.com/maotoumao/MusicFreeDesktop/releases) |
| MusicFree | **PrismAura 极光音乐**：为 Android TV 打造的开源音乐播放器，兼容 MusicFree 插件生态，支持扫码登录、私人 FM 等 | Android 6.0+（电视、平板、车机、手机） | [官网](https://tv-music.240524.xyz/) · [下载 APK](https://github.com/shellvon/prismaura-tv/releases/latest/download/PrismAura.apk) |
| 澜音 CeruMusic | **澜音 CeruMusic**：面向个人音乐库的开源桌面播放器（本地 / NAS 音乐 + 插件）；桌面 2.5.0+ 支持 v3 插件 | Windows / macOS / Linux | [下载](https://github.com/timeshiftsauce/CeruMusic/releases/latest) · [使用文档](https://ceru.docs.shiqianjiang.cn/guide/) |
| 澜音 CeruMusic | **澜音手机版 CeruMusic-Mobile**：基于澜音移植的 Android 移动端，支持澜音插件、洛雪 LX 与 MusicFree 音源 | Android | [GitHub Releases](https://github.com/baipiao5555/CeruMusic-Mobile/releases) |
| Baka V2 | **BakaMusic**：Electron 跨平台桌面音乐播放器，无广告、不内置在线音源，靠插件扩展 | Windows / macOS / Linux | [GitHub Releases](https://github.com/Zencok/BakaMusic/releases) |
| 洛雪 LX | **洛雪音乐助手（LX Music）**：桌面版与移动版 | Windows / macOS / Linux；Android 5+ | [桌面版](https://github.com/lyswhut/lx-music-desktop/releases) · [移动版](https://github.com/lyswhut/lx-music-mobile/releases) |
| MyGo Music | **MyGo Music**：Go 原生桌面音乐播放器（无 WebView），本地播放开箱即用，其余能力来自插件 | Windows / macOS / Linux | [GitHub](https://github.com/egoist/mygo-music) · [Releases](https://github.com/egoist/mygo-music/releases) |
| 洛雪 LX | **薄荷音乐/MintMusic**：UI 与交互参考 CeruMusic 的设计理念，自带部分音源 ，支持导入洛雪（LX Music插件|  Android | [GitHub Releases](https://github.com/kingmuchen/Mint-Music/releases) |
| CeruMusic | **Mio-Music/薄荷音乐**：复刻CeruMusic，支持Dlna，支持 澜音和洛雪插件 | Windows / macOS / Android / Linux   | [GitHub Releases](https://github.com/Mio888888/Mio-Music/releases) |
| MusicFree/洛雪 | **CTZZG/MusicFree**：和原版不能共存，支持原版音源和洛雪音源 |   Android   | [GitHub Releases](https://github.com/CTZZG/MusicFree/releases)·[PC版](https://github.com/CTZZG/MusicFreeDesktop-1) |
| MusicFree/Baka | **Toskysun/MusicFree**：TSS版，支持Baka music音源 |  Android / iOS  | [GitHub Releases](https://github.com/Toskysun/MusicFree/releases) |
| MusicFree | **MusicWEP**：musicfree的windows重写版本，比原版减少了50%内存占用 |  Android / windows  | [GitHub Releases](https://github.com/WEP-56/MusicWEP/releases) |
| 洛雪 LX | **AnhePlayer**：导入洛雪歌单、支持Subsonic兼容音乐服务器或在线电台发现音乐。 |  Android / windows  | [GitHub Releases](https://github.com/raclen/OuterTune/releases)·[PC版](https://github.com/raclen/AnhePlayer-Desktop)|
| 洛雪 LX | **UniBeatMusic**：类似洛雪音乐并支持其插件 |  Android  | [GitHub Releases](https://github.com/ccccshark/UniBeatMusic/releases) |

兼容提示：澜音手机版与 BakaMusic 也能导入洛雪 LX 脚本；各生态插件格式互不通用，请按宿主选择对应入口。

## 搜索入口

在 GitHub 搜索 `MusicFree 插件`、`Music Free 插件`、`Music Free plugins`、`MusicFree 音源`、`洛雪 音源`、`澜音 插件`、`Baka 插件`、`音源 插件` 或 `插件订阅`，都能找到本仓库。

## MusicFree（Music Free）插件订阅

在「插件设置 → 订阅」填入地址，一键安装或更新：

```text
https://ghproxy.mirror.skybyte.me/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/sub/padao/main.json
```

- 常用平台：`main.json`
- DJ / 电音：`dj.json`
- 听书 / 电台：`radio.json`
- 其它音乐：`music.json`
- 全部插件：`all.json`
- 备用线路与离线包：见[订阅站首页](https://hebijunge.github.io/musicfree-plugins/)

### 兼容宿主：PrismAura 极光音乐

[PrismAura](https://github.com/shellvon/prismaura-tv)（极光音乐）是面向 Android TV 的开源音乐播放器，同一 APK 也适配平板、车机与安卓手机；兼容 MusicFree 插件生态，可直接导入本仓库的 `.js` 插件与 `.json` 订阅清单。下载：[PrismAura.apk](https://github.com/shellvon/prismaura-tv/releases/latest/download/PrismAura.apk) · [官网](https://tv-music.240524.xyz/)（Android 6.0+，需 Android System WebView）。

- **扫码登录**：设置 → 云端账号选择音源，插件支持时直接扫码授权（QQ 音乐、网易云音乐、酷狗音乐、B 站、汽水音乐、蜻蜓 FM、番茄畅听等），不用手动粘贴 Cookie。
- **私人 FM / 私人雷达**：登录后在「我的 → 云端」查看账号歌单、每日推荐与私人 FM / 私人雷达；「极光电台」会在收藏、最近播放与已启用音源的每日推荐、私人雷达或推荐榜单之间去重混播并自动续曲。
- **逐字歌词**：原生解析增强 LRC / YRC / QRC / TTML，逐字高亮，原文、翻译与注音同步滚动，对唱分列两侧。
- **大屏 MV**：支持 MV 的曲目一键观看，清晰度切换、进度同频、独立响度平衡。
- **手机扫码遥控**：同一 Wi-Fi 下手机扫码即控，可点歌、调队列、扫码粘贴音源订阅、调整音源优先级、管理插件配置并导入 MusicFree 备份。
- **客厅场景**：电视遥控器焦点操作、聚会点歌、氛围画框 / OLED 护屏。
- 社区 Flutter 版：[HimiHL/prismaura-flutter](https://github.com/HimiHL/prismaura-flutter)（Android / iOS / Windows / macOS，独立维护，兼容 MusicFree 1.0 与 Prism v1 插件协议）。

## 澜音 CeruMusic 插件

原生 `.ceru.js` 插件，按宿主版本选择：

- **v2**：`ceru-plugins/*.ceru.js`，清单 `ceru-list.json`
- **v3**：`ceru-plugins/v3/*.ceru.js`，清单 `ceru-list-v3.json`

导入：插件管理 → 添加插件 → 粘贴在线链接或选择本地 `.ceru.js`；首次启用授予网络权限。

示例：`https://ghproxy.mirror.skybyte.me/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/ceru-plugins/qq.ceru.js`

## Baka V2 Provider

- 批量导入清单：`baka-list.json`
- 单文件示例：`https://ghproxy.mirror.skybyte.me/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/baka-plugins/qq.js`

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

**MusicFree 有哪些宿主（播放器）？** 手机 / 平板 / 车机用 MusicFree（Android / HarmonyOS），桌面用 MusicFreeDesktop（Windows / macOS / Linux），电视端可用兼容 MusicFree 插件生态的 PrismAura 极光音乐；本仓库订阅在三者通用。

**PrismAura 极光音乐有什么特点？** 兼容 MusicFree 插件与订阅，支持扫码登录、私人 FM / 私人雷达、每日推荐、逐字歌词、大屏 MV、手机扫码遥控与聚会点歌；扫码登录、私人 FM 等能力由本仓库等插件提供。

## Music Free plugins

A subscription hub for **Music Free plugin** subscriptions (MusicFree), **LX Music sources**, **CeruMusic plugins**, and **Baka V2 providers**. Pick your client, copy a subscription URL, and import it in the plugin settings.

---

站点分类定义：[categories.json](categories.json)（目录筛选与分类卡片自动读取）；接入说明见站点「接入说明」页签。

五种生态格式互不通用，请按客户端选择对应入口；宿主（播放器）介绍与下载见上文「生态与宿主（播放器）」。
