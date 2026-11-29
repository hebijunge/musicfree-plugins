# MusicFree 插件订阅站

面向 **MusicFree、澜音 CeruMusic、Baka V2、洛雪 LX Music** 的插件分发站。

| 生态 | 数量 | 说明 |
| --- | ---: | --- |
| MusicFree | 55 | 常用音乐、DJ/电音、听书与电台 |
| 澜音 CeruMusic | 55 × 2 | 原生插件，v2 / v3 双版本 |
| Baka V2 | 55 | 标准 Provider |
| 洛雪 LX Music | 1 | 五源合一自定义源 |

首页：https://hebijunge.github.io/musicfree-plugins/

## MusicFree

在「插件设置 → 订阅」填入地址，一键安装或更新：

```text
https://gh.padao.fun/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/sub/padao/main.json
```

- 常用六平台：`main.json`
- DJ / 电音：`dj.json`
- 听书 / 电台：`radio.json`
- 其它音乐：`music.json`
- 全部插件：`all.json`
- 备用线路与离线包：见[订阅站首页](https://hebijunge.github.io/musicfree-plugins/)和[下载页](https://hebijunge.github.io/musicfree-plugins/download.html)

## 澜音 CeruMusic

原生 `.ceru.js` 插件，按宿主版本选择：

- **v2**：`ceru-plugins/*.ceru.js`，清单 `ceru-list.json`
- **v3**：`ceru-plugins/v3/*.ceru.js`，清单 `ceru-list-v3.json`

导入：插件管理 → 添加插件 → 粘贴在线链接或选择本地 `.ceru.js`；首次启用授予网络权限。

示例：`https://gh.padao.fun/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/ceru-plugins/qq.ceru.js`

## Baka V2

- 批量导入清单：`baka-list.json`
- 单文件示例：`https://gh.padao.fun/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/baka-plugins/qq.js`

导入：Baka 客户端 → 插件管理 → 导入 Provider / 订阅。

## 洛雪 LX Music

五源合一脚本：[plugins/five-source-lx.plugin.v1.6.1.js](plugins/five-source-lx.plugin.v1.6.1.js)

在洛雪或兼容 LX 协议的播放器中，通过「自定义源 / LX 导入」安装。

---

本仓库只分发混淆产物；未混淆源码与审计记录保存在私有仓库。四种生态格式互不通用，请按客户端选择对应入口。
