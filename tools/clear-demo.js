/**
 * 清空演示数据（只删 seed-demo.js 插入的那几条示例留言）
 * 运行：npm run clear
 * 真实同学发来的留言不会被删。
 */
const db = require('../src/db');

const DEMO_IPS = [
  '114.114.114.114',
  '223.5.5.5',
  '202.96.128.86',
  '61.139.2.69',
  '202.102.152.3',
  '218.30.19.40',
];

const info = db
  .prepare(`DELETE FROM messages WHERE ip IN (${DEMO_IPS.map(() => '?').join(',')})`)
  .run(...DEMO_IPS);

console.log(`已删除 ${info.changes} 条演示留言。`);
