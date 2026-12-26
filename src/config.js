/**
 * 全局配置
 * 学号、姓名、端口、数据库路径集中在这里管理
 */
const path = require('path');

module.exports = {
  // ====== 只需要改这里，就能把网站挂到别的学号路径下 ======
  STUDENT_ID: '249210220',
  OWNER_NAME: '董鹏',

  PORT: Number(process.env.PORT) || 3000,

  // 数据库文件放在 data/ 目录，便于打包提交
  DB_PATH: path.join(__dirname, '..', 'data', 'treehole.db'),

  // 单条留言 / 昵称长度限制
  MAX_CONTENT: 300,
  MAX_NICKNAME: 16,
};
