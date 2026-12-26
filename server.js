/**
 * 树洞 V3.0 —— 入口文件
 * 启动：node server.js  （或 npm start）
 * 访问：http://localhost:3000/249210220
 *
 * 路由设计：
 *   /249210220          首页
 *   /249210220/api/messages   GET 取列表 / POST 发留言
 *   /249210220/api/like       POST 点赞
 * 全部通过 Express.Router 子路由挂载，方便后面把学号抽成环境变量。
 */
const express = require('express');
const config = require('./src/config');
const createRouter = require('./src/router');
const db = require('./src/db');
const { getClientIp } = require('./src/geo');

const app = express();

// 部署在 ngrok / cloudflared 后面时，需要信任代理才能拿到真实 IP
app.set('trust proxy', true);
app.disable('x-powered-by');

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

// 简单的访问日志：方便在控制台看到“谁从哪里来的”
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ip = getClientIp(req);
    console.log(
      `[${new Date().toLocaleString('zh-CN')}] ${req.method} ${req.originalUrl} ` +
        `${res.statusCode} ${ip} ${Date.now() - start}ms`
    );
  });
  next();
});

const base = '/' + config.STUDENT_ID;

// 少一个斜杠时补上，保证 HTML 里的相对路径（css/js）能正确解析
// 注意：这里要精确比对原始路径，否则 /249210220/ 也会被命中，造成重定向死循环
app.use((req, res, next) => {
  const rawPath = req.originalUrl.split('?')[0];
  if (req.method === 'GET' && rawPath === base) {
    return res.redirect(301, base + '/');
  }
  next();
});

// 把子路由挂到 /学号 下面
app.use(base, createRouter());

// 根路径自动跳到自己的学号页面，方便老师直接访问域名
app.get('/', (req, res) => res.redirect(302, base + '/'));

// 404
app.use((req, res) => {
  res.status(404).type('html').send(
    `<!doctype html><meta charset="utf-8"><title>404</title>
     <body style="font-family:system-ui;padding:60px;text-align:center;color:#444">
       <h2>404 页面不存在</h2>
       <p>这个树洞只开放 <a href="${base}/">${base}/</a> 这一个入口。</p>
     </body>`
  );
});

// 统一错误处理
app.use((err, req, res, next) => {
  // 请求体不是合法 JSON：明确回 400，而不是 500
  if (err.type === 'entity.parse.failed' || err.status === 400) {
    return res.status(400).json({ code: 400, msg: '请求格式不正确' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ code: 413, msg: '内容太长了' });
  }
  console.error('[server]', err);
  res.status(500).json({ code: 500, msg: '服务器开小差了，稍后再试' });
});

app.listen(config.PORT, () => {
  const count = db.prepare('SELECT COUNT(*) AS c FROM messages').get().c;
  console.log('');
  console.log('  🌳  树洞已启动');
  console.log(`  本地访问： http://localhost:${config.PORT}${base}/`);
  console.log(`  数据库：   ${config.DB_PATH}`);
  console.log(`  当前留言： ${count} 条`);
  console.log('');
});
