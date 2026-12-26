/**
 * 数据库初始化
 * ------------------------------------------------------------
 * 和 V2.0 相比的变化：
 *   1. messages 表新增 likes 字段（INTEGER DEFAULT 0）用于点赞计数
 *   2. 新增 ip / province / city 三个字段，用于记录留言者来源地
 *   3. 新增 nickname 字段（把昵称真正落库，方便展示）
 * 首次运行会自动建表，不需要手动执行 SQL。
 */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('./config');

// 确保 data 目录存在
fs.mkdirSync(path.dirname(config.DB_PATH), { recursive: true });

const db = new Database(config.DB_PATH);

// 单文件模式，方便直接打包提交 treehole.db
db.pragma('journal_mode = DELETE');

const CREATE_SQL = `
CREATE TABLE IF NOT EXISTS messages (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT    NOT NULL,
  content  TEXT    NOT NULL,
  ip       TEXT    DEFAULT '',
  province TEXT    DEFAULT '',
  city     TEXT    DEFAULT '',
  likes    INTEGER DEFAULT 0,
  time     TEXT
);
`;

// 兼容旧数据库：如果表已存在但缺字段，自动补上（幂等）
function ensureColumns() {
  const cols = db.prepare('PRAGMA table_info(messages)').all().map((c) => c.name);
  const wanted = [
    ['nickname', "TEXT DEFAULT ''"],
    ['ip', "TEXT DEFAULT ''"],
    ['province', "TEXT DEFAULT ''"],
    ['city', "TEXT DEFAULT ''"],
    ['likes', 'INTEGER DEFAULT 0'],
    ['time', 'TEXT'],
  ];
  for (const [name, type] of wanted) {
    if (!cols.includes(name)) {
      db.exec(`ALTER TABLE messages ADD COLUMN ${name} ${type}`);
    }
  }
}

db.exec(CREATE_SQL);
ensureColumns();

module.exports = db;
