# 树洞 V3.0 · 个性化树洞网站

> Web 开发实践 期末大作业
> 姓名：董鹏　学号：249210220
> 技术栈：Node.js + Express + SQLite（better-sqlite3）+ 原生 JS（Fetch）

---

## 一、功能对照表

| 作业要求 | 完成情况 | 实现位置 |
| --- | --- | --- |
| 留言列表展示 | ✅ | `public/index.html` + `public/app.js` |
| 点赞按钮 + 数字，点击 +1 且不刷新 | ✅ Fetch 异步提交，只改对应数字 | `public/app.js` → `likeMessage()` |
| 空内容 / 空昵称阻止提交并提示 | ✅ 前端红字提示 + 抖动焦点，后端也做二次校验 | `app.js` → `submitMessage()`；`router.js` → `POST /api/messages` |
| 界面美化（不用原始模板样式） | ✅ 重写整套 CSS：米白纸感背景、卡片阴影、响应式布局 | `public/style.css` |
| 后端新增点赞接口 | ✅ `POST /:学号/api/like` | `src/router.js` |
| 数据表新增 likes 字段（默认 0） | ✅ | `src/db.js` |
| 访问路径改为 `/学号` | ✅ 全部通过 Express `Router` 挂载在 `/249210220` | `server.js` + `src/router.js` |
| 本地部署 + 内网穿透公网访问 | ✅ 见第五节 | — |
| 记录留言者 IP 并解析省份 | ✅ 记录 IP、省份、城市，页面显示“来自 江苏省 · 114.114.*.*” | `src/geo.js` |
| 至少 4 条留言展示不同省份 | ✅ 当前 6 条，来自 6 个省份 | `data/treehole.db` |

---

## 二、目录结构

```
treehole-249210220/
├── server.js               # 入口：Express 应用、路由挂载、404/错误处理
├── package.json
├── src/
│   ├── config.js           # 学号、端口、数据库路径、字数限制
│   ├── db.js               # SQLite 建表 / 自动补字段
│   ├── geo.js              # 取真实 IP + 查询归属省份
│   └── router.js           # 子路由：首页 / 留言列表 / 发留言 / 点赞 / 静态资源
├── public/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── favicon.svg
├── data/
│   └── treehole.db         # 数据库文件（含已提交的留言）
├── tools/
│   ├── seed-demo.js        # 插入演示留言（npm run seed）
│   └── clear-demo.js       # 清掉演示留言（npm run clear）
├── 启动.bat                # 双击：启动服务 + 建立公网隧道
└── 停止.bat                # 双击：关闭服务和隧道
```

---

## 三、运行方法

```bash
npm install          # 安装依赖（express、better-sqlite3）
node server.js       # 或 npm start
```

浏览器打开：**http://localhost:3000/249210220/**

首次启动会自动创建 `data/treehole.db` 并建表：

```sql
CREATE TABLE messages (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT    NOT NULL,
  content  TEXT    NOT NULL,
  ip       TEXT    DEFAULT '',
  province TEXT    DEFAULT '',
  city     TEXT    DEFAULT '',
  likes    INTEGER DEFAULT 0,
  time     TEXT
);
```

数据库已随包提交，直接 `node server.js` 就能看到 6 条留言。

---

## 四、接口说明

所有接口都挂在学号下面。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/249210220/` | 首页 |
| GET | `/249210220/api/messages` | 取全部留言，返回 `total`、`provinceCount`、`data` |
| POST | `/249210220/api/messages` | 发布留言，body：`{nickname, content}` |
| POST | `/249210220/api/like` | 点赞，body：`{id}`，返回最新点赞数 |

点赞返回示例：

```json
{ "code": 0, "id": 3, "likes": 8 }
```

访问 `/` 会自动跳到 `/249210220/`，所以老师直接打开域名也能进入。

---

## 五、公网部署（内网穿透）

使用 **ngrok**（注册免费账号后自带一个固定子域名，重启隧道地址也不变）：

```bash
ngrok config add-authtoken <你的 authtoken>
ngrok http 3000 --url=https://hastily-eldest-either.ngrok-free.dev
```

固定公网地址：`https://hastily-eldest-either.ngrok-free.dev/249210220/`

- 一键启动：双击 **`启动.bat`**，脚本会依次起本地服务、起 ngrok 隧道，并把公网地址打印在窗口里。
- 免费版第一次访问会出现一个 ngrok 提示页，点 **Visit Site** 即可进入站点（同一个浏览器只会出现一次）。
- 关闭 `treehole-ngrok` 窗口或断网后公网地址失效，重新双击 `启动.bat` 即可，地址不变。

> 也可以换成任意 SSH 反向隧道（如 serveo），但每次重启地址会变，提交作业时容易失效，所以最终选了 ngrok 的固定域名。

---

## 六、IP 归属地的实现

1. `getClientIp()` 按 `CF-Connecting-IP → X-Forwarded-For → socket 地址` 取真实 IP；
2. `lookupRegion()` 按地址类型分流：IPv4 走太平洋网络公开接口，IPv6 走 ip.zxinc.org（太平洋接口查不了 IPv6，会回退成"调用方自己的 IP"，所以要识别并丢弃这种结果）；
3. 结果在内存里缓存，保存留言时把 IP、省份、城市一起入库；
4. 页面上展示"来自 浙江省 · 2409:8a28:*:*"，完整 IP 打码，只用于作业统计。

> 这里踩过一个真实的坑：ngrok 转发过来的是 **IPv6** 地址（国内宽带和手机流量基本都有 IPv6），
> 早期代码把"含冒号"的地址一律当成内网，结果所有公网留言都显示"来自 本机"。
> 改成只把 `::1`、`fe80`、`fc/fd` 段当内网，并给 IPv6 单独配一个能查 IPv6 的接口后恢复正常。
> 本机直接访问（`::1`）仍显示"来自 本机"，这是正常的。

---

## 七、演示数据说明

`data/treehole.db` 里现有 6 条留言，来自 6 个不同省份，用于演示“IP 归属省份”的效果。
真实收作业时建议：

```bash
npm run clear    # 清掉这 6 条演示留言
npm run seed     # 需要时再插回来
```

清空后让同学从公网地址留言，就是真实的 IP 与省份数据。

---

## 八、常见问题

**双击 index.html 打开是一片空白或提示“先启动服务”**
不要直接打开 HTML 文件。页面需要后端接口，必须先运行 `node server.js`（或双击 `启动.bat`），
然后访问 `http://localhost:3000/249210220/`。直接打开本地文件时浏览器协议是 `file://`，取不到任何数据。

**双击 启动.bat 窗口一闪就没**
通常是 3000 端口被别的程序占用，或依赖没装好。现在的脚本会先检测端口：
已被占用就直接复用、跳过重复启动；服务没起来会把错误窗口留在桌面上并暂停，方便看报错。

**访问 http://localhost:3000 打不开完整页面**
根路径只做跳转，会自动跳到 `/249210220/`。如果跳转后还是空白，按上一条检查服务是否在跑。
地址建议直接写全：`http://localhost:3000/249210220/`。

**公网地址打开是 502**
隧道连上了但本地服务没起来，先确认本地地址能打开，再看 `启动.bat` 窗口是不是还开着。
