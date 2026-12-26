/**
 * 演示数据脚本：插入 6 条来自不同省份的示例留言
 * 用途：本地 / 演示环境下页面一开始就有内容，方便截图和展示 IP 归属省份
 *
 * 运行：npm run seed
 * 清空：npm run clear
 *
 * 说明：这些 IP 是公开的国内地址（电信/腾讯/阿里的公共 DNS 之类），
 * 只用来说明“留言会记录来源省份”，真实留言请让同学打开公网地址后自己发。
 */
const db = require('../src/db');
const { lookupRegion } = require('../src/geo');

const DEMO_IPS = [
  '114.114.114.114',
  '223.5.5.5',
  '202.96.128.86',
  '61.139.2.69',
  '202.102.152.3',
  '218.30.19.40',
];

// 接口不可用时的兜底省份，保证演示数据依然能体现“不同省份”
const FALLBACK = {
  '114.114.114.114': '江苏省',
  '223.5.5.5': '浙江省',
  '202.96.128.86': '广东省',
  '61.139.2.69': '四川省',
  '202.102.152.3': '山东省',
  '218.30.19.40': '北京市',
};

const DEMO_MESSAGES = [
  {
    nickname: '深夜三点',
    content: '期末周真的顶不住，五门课挤在一周考，感觉自己像个没有感情的记忆机器。',
    likes: 12,
    hoursAgo: 1,
  },
  {
    nickname: '一只咸鱼',
    content: '喜欢一个人两个学期了，一直没敢加微信。今天看到 ta 和别人一起吃饭，说不难过是假的。',
    likes: 9,
    hoursAgo: 6,
  },
  {
    nickname: '北门奶茶',
    content: '家里人一直觉得我读电商就是以后开网店，解释了很多次，现在懒得解释了。',
    likes: 7,
    hoursAgo: 26,
  },
  {
    nickname: '不想考试',
    content: '第一次拿到奖学金，想找个人说一下，又怕被说炫耀，只好放在这里。',
    likes: 15,
    hoursAgo: 30,
  },
  {
    nickname: '楼下小猫',
    content: '宿舍楼下的猫今天又来蹭我裤腿了，希望它能一直这么胖下去。',
    likes: 21,
    hoursAgo: 49,
  },
  {
    nickname: '阿呆',
    content: '凌晨三点的宿舍只有键盘声，我是不是把大学生活过成了一场单人游戏。',
    likes: 4,
    hoursAgo: 73,
  },
];

(async () => {
  const exists = db
    .prepare(`SELECT COUNT(*) AS c FROM messages WHERE ip IN (${DEMO_IPS.map(() => '?').join(',')})`)
    .get(...DEMO_IPS).c;

  if (exists > 0) {
    console.log(`演示数据已存在（${exists} 条），跳过。如需重来先运行 npm run clear`);
    return;
  }

  const insert = db.prepare(
    'INSERT INTO messages (nickname, content, ip, province, city, likes, time) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );

  for (let i = 0; i < DEMO_MESSAGES.length; i++) {
    const m = DEMO_MESSAGES[i];
    const ip = DEMO_IPS[i];
    let region = await lookupRegion(ip);
    if (!region.province || region.province === '未知') {
      region = { province: FALLBACK[ip] || '未知', city: '' };
    }
    const time = new Date(Date.now() - m.hoursAgo * 3600 * 1000).toISOString();
    insert.run(m.nickname, m.content, ip, region.province, region.city, m.likes, time);
    console.log(`  + ${region.province.padEnd(4, '　')} ${m.nickname}`);
  }

  console.log('演示数据插入完成。');
})();
