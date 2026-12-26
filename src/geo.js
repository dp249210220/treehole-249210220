/**
 * IP 工具：取真实客户端 IP + 解析归属省份
 * ------------------------------------------------------------
 * 公网访问时请求会经过 ngrok 隧道，真实 IP 在 X-Forwarded-For 里，
 * 而且很可能是 IPv6（国内宽带/手机流量基本都有 IPv6），
 * 所以这里按 “CF-Connecting-IP -> X-Forwarded-For 第一个 -> socket 地址” 取 IP，
 * 再按 IPv4 / IPv6 分别用不同接口查归属地。
 */

// 归属地结果缓存，同一 IP 不重复请求（省接口调用次数）
const cache = new Map();

/** 取客户端真实 IP */
function getClientIp(req) {
  const cf = req.headers['cf-connecting-ip'];
  if (cf) return normalize(String(cf).split(',')[0]);

  const xff = req.headers['x-forwarded-for'];
  if (xff) return normalize(String(xff).split(',')[0]);

  return normalize(req.socket.remoteAddress || req.ip || '');
}

/** 去掉 IPv6 映射前缀、中括号、端口、空格 */
function normalize(ip) {
  let s = String(ip || '').trim();
  if (s.startsWith('::ffff:')) s = s.slice(7);
  if (s.startsWith('[')) {
    const i = s.indexOf(']');
    if (i > -1) s = s.slice(1, i);
  }
  // 形如 112.10.23.45:51234 的地址去掉端口
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(s)) s = s.split(':')[0];
  return s;
}

/** 是否 IPv6 地址 */
function isIPv6(ip) {
  return !!ip && ip.includes(':');
}

/** 判断是否内网 / 本机地址（IPv6 只把回环、链路本地、内网段算作内网） */
function isPrivate(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip === '0:0:0:0:0:0:0:1' || ip === '::' || ip === 'localhost') return true;
  if (ip.startsWith('127.')) return true;
  if (ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.')) return true;
  if (ip.startsWith('169.254.')) return true;
  const m = ip.match(/^172\.(\d+)\./);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
  if (isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower.startsWith('fe80') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    return false;
  }
  return false;
}

/** 打码展示：112.10.23.45 -> 112.10.*.*；IPv6 只留前两组 */
function maskIp(ip) {
  if (!ip) return '未知';
  if (isPrivate(ip)) return '本机';
  if (isIPv6(ip)) {
    const seg = ip.split(':').filter(Boolean);
    return `${seg[0] || ''}:${seg[1] || ''}:*:*`;
  }
  const p = ip.split('.');
  if (p.length === 4) return `${p[0]}.${p[1]}.*.*`;
  return ip;
}

/** 省份/城市名补全后缀：浙江 -> 浙江省，北京 -> 北京市 */
const MUNICIPAL = ['北京', '上海', '天津', '重庆'];
const AUTONOMOUS = ['内蒙古', '广西', '西藏', '宁夏', '新疆'];
const SAR = ['香港', '澳门', '台湾'];

function fixProvince(name) {
  const s = String(name || '').trim();
  if (!s) return '';
  if (/省|市|自治区|特别行政区/.test(s)) return s;
  if (MUNICIPAL.includes(s)) return s + '市';
  if (AUTONOMOUS.includes(s)) return s + '自治区';
  if (SAR.includes(s)) return s + '特别行政区';
  return s + '省';
}

function fixCity(name) {
  const s = String(name || '').trim().split(/\s+/)[0];
  if (!s) return '';
  if (/市|州|盟|地区|自治州/.test(s)) return s;
  if (AUTONOMOUS.some((a) => s.startsWith(a))) return s;
  return s + '市';
}

/** 太平洋接口：IPv4 用，返回 GBK JSON */
const PCONLINE = 'https://whois.pconline.com.cn/ipJson.jsp';

async function queryPconline(ip) {
  const url = `${PCONLINE}?ip=${encodeURIComponent(ip)}&json=true`;
  const resp = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://whois.pconline.com.cn/' },
  });
  const buf = Buffer.from(await resp.arrayBuffer());
  const text = decodeGbk(buf);
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const data = JSON.parse(text.slice(start, end + 1));
  // 接口查不到 IPv6 时会回退成“调用方自己的 IP”，这种结果必须丢弃
  if (data.ip && ip && data.ip !== ip) return null;
  if (!data.pro) return null;
  return { province: fixProvince(data.pro), city: data.city || '' };
}

/** ip.zxinc.org：IPv4 / IPv6 都支持，返回中文归属地 */
async function queryZxinc(ip) {
  const resp = await fetch(`https://ip.zxinc.org/api.php?type=json&ip=${encodeURIComponent(ip)}`, {
    signal: AbortSignal.timeout(6000),
  });
  const text = await resp.text();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const data = JSON.parse(text.slice(start, end + 1));
  if (!data || Number(data.code) !== 0 || !data.data) return null;

  // 格式一（IPv6）："中国\t浙江省\t\t杭州市 中国移动\t公众宽带"
  // 格式二（IPv4）："中国–浙江–杭州 移动"
  const raw = String(data.data.country || data.data.location || '');
  const parts = raw
    .split(/[\t\u2013\u2014]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;

  const province = fixProvince(parts[1]);
  const city = parts[2] ? fixCity(parts[2]) : '';
  if (!province) return null;
  return { province, city };
}

/**
 * 查询 IP 归属省份：IPv4 优先太平洋、失败退 zxinc；IPv6 用 zxinc
 * 全部失败返回「未知」，不影响留言入库
 */
async function lookupRegion(ip) {
  if (isPrivate(ip)) return { province: '本机', city: '本地测试' };
  if (cache.has(ip)) return cache.get(ip);

  let result = { province: '未知', city: '' };
  const providers = isIPv6(ip) ? [queryZxinc, queryPconline] : [queryPconline, queryZxinc];

  for (const provider of providers) {
    try {
      const r = await provider(ip);
      if (r && r.province && r.province !== '未知') {
        result = r;
        break;
      }
    } catch (err) {
      console.warn('[geo] 查询失败', ip, err.message);
    }
  }

  cache.set(ip, result);
  return result;
}

/** 太平洋接口返回 GBK 编码，先用 gbk 解，失败再退回 utf-8 */
function decodeGbk(buf) {
  try {
    return new TextDecoder('gbk').decode(buf);
  } catch {
    return buf.toString('utf8');
  }
}

module.exports = { getClientIp, lookupRegion, maskIp, isPrivate, isIPv6 };
