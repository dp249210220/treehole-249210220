/**
 * 业务路由（相当于作业要求里的 Express Router 子路由）
 * 所有接口都会挂载在 /学号 下面，例如 /249210220/api/messages
 */
const express = require('express');
const path = require('path');
const db = require('./db');
const config = require('./config');
const { getClientIp, lookupRegion, maskIp } = require('./geo');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

/** 查询结果做一次行 -> 前端 JSON 的转换 */
function toJson(row) {
  return {
    id: row.id,
    nickname: row.nickname,
    content: row.content,
    province: row.province || '未知',
    city: row.city || '',
    ip: maskIp(row.ip),
    likes: row.likes || 0,
    time: row.time,
  };
}

function createRouter() {
  const router = express.Router();

  // ---------- 1. 首页 ----------
  router.get('/', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  // ---------- 2. 获取全部留言 ----------
  router.get('/api/messages', (req, res) => {
    const rows = db
      .prepare('SELECT * FROM messages ORDER BY time DESC, id DESC')
      .all();
    const provinces = new Set(
      rows.map((r) => r.province).filter((p) => p && p !== '未知' && p !== '本机')
    );
    res.json({
      code: 0,
      total: rows.length,
      provinceCount: provinces.size,
      data: rows.map(toJson),
    });
  });

  // ---------- 3. 发布留言 ----------
  router.post('/api/messages', async (req, res) => {
    const nickname = String(req.body.nickname || '').trim();
    const content = String(req.body.content || '').trim();

    // 后端也做一次校验，防止绕过前端直接请求
    if (!content) return res.status(400).json({ code: 1, msg: '留言内容不能为空' });
    if (!nickname) return res.status(400).json({ code: 1, msg: '请先填写昵称' });
    if (content.length > config.MAX_CONTENT)
      return res.status(400).json({ code: 1, msg: `留言最多 ${config.MAX_CONTENT} 个字` });
    if (nickname.length > config.MAX_NICKNAME)
      return res.status(400).json({ code: 1, msg: `昵称最多 ${config.MAX_NICKNAME} 个字` });

    // 取 IP 并解析归属省份（失败不影响入库）
    const ip = getClientIp(req);
    const region = await lookupRegion(ip);

    const time = new Date().toISOString();
    const info = db
      .prepare(
        'INSERT INTO messages (nickname, content, ip, province, city, likes, time) VALUES (?, ?, ?, ?, ?, 0, ?)'
      )
      .run(nickname, content, ip, region.province, region.city, time);

    const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ code: 0, msg: '发布成功', data: toJson(row) });
  });

  // ---------- 4. 点赞（AJAX 调用，不刷新页面） ----------
  router.post('/api/like', (req, res) => {
    const id = Number(req.body.id);
    if (!Number.isInteger(id) || id <= 0)
      return res.status(400).json({ code: 1, msg: '参数错误：缺少留言 id' });

    const info = db.prepare('UPDATE messages SET likes = likes + 1 WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ code: 1, msg: '留言不存在' });

    const row = db.prepare('SELECT id, likes FROM messages WHERE id = ?').get(id);
    res.json({ code: 0, id: row.id, likes: row.likes });
  });

  // ---------- 5. 静态资源（CSS / JS） ----------
  router.use(
    express.static(PUBLIC_DIR, {
      etag: false,
      maxAge: 0,
      index: false,
    })
  );

  return router;
}

module.exports = createRouter;
