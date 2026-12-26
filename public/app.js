/* ============================================================
   树洞 V3.0 前端逻辑
   - 留言列表渲染（DOM 构建，天然防 XSS）
   - 发布留言：前端校验 + fetch 提交
   - 点赞：fetch POST，页面不刷新，只改对应的数字
   ============================================================ */

// 首页地址形如 /249210220/ ，去掉末尾斜杠得到接口前缀，部署到别处也不用改代码
const BASE = location.pathname.replace(/\/+$/, '');

// 直接双击 index.html 打开（file://）时取不到接口数据，给出明确提示，避免一片空白
if (location.protocol === 'file:') {
  document.body.innerHTML =
    '<div style="max-width:520px;margin:80px auto;padding:28px;border:1px solid #e8e3d8;' +
    'border-radius:14px;background:#fff;font-family:system-ui,\'PingFang SC\',\'Microsoft YaHei\';' +
    'line-height:1.9;color:#22221f">' +
    '<h2 style="margin:0 0 12px;font-size:19px">先启动服务再访问</h2>' +
    '<p style="margin:0 0 10px;color:#55534c">你现在是直接打开本地 HTML 文件，这种方式没有后端，留言和点赞都用不了。</p>' +
    '<p style="margin:0 0 10px;color:#55534c">请回到项目文件夹，双击 <b>启动.bat</b>，然后访问：</p>' +
    '<p style="margin:0;padding:10px 14px;background:#edf3ef;border-radius:8px;color:#2f6b4f">' +
    'http://localhost:3000/249210220/</p></div>';
  throw new Error('file protocol not supported');
}

const $list = document.getElementById('list');
const $empty = document.getElementById('empty');
const $nickname = document.getElementById('nickname');
const $content = document.getElementById('content');
const $submit = document.getElementById('submit');
const $hint = document.getElementById('hint');
const $count = document.getElementById('count');
const $counter = document.querySelector('.counter');
const $toast = document.getElementById('toast');
const $statTotal = document.getElementById('statTotal');
const $statProvince = document.getElementById('statProvince');

const DEFAULT_HINT = $hint.textContent;

/* ---------------- 工具函数 ---------------- */

function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => $toast.classList.remove('show'), 1800);
}

function showError(msg, target) {
  $hint.textContent = msg;
  $hint.classList.add('error');
  if (target) {
    target.classList.remove('shake');
    void target.offsetWidth; // 重置动画
    target.classList.add('shake');
    target.focus();
  }
}

function clearError() {
  $hint.textContent = DEFAULT_HINT;
  $hint.classList.remove('error');
}

function formatTime(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400 && new Date().getDate() === d.getDate())
    return `今天 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return `${d.getMonth() + 1}-${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

/* ---------------- 渲染 ---------------- */

function createCard(item) {
  const card = document.createElement('article');
  card.className = 'card';

  // 头部：头像 + 昵称 + 时间
  const head = document.createElement('div');
  head.className = 'card-head';

  const avatar = document.createElement('span');
  avatar.className = 'avatar';
  avatar.textContent = (item.nickname || '匿')[0];

  const nick = document.createElement('span');
  nick.className = 'nick';
  nick.textContent = item.nickname || '匿名';

  const time = document.createElement('span');
  time.className = 'time';
  time.textContent = formatTime(item.time);

  head.append(avatar, nick, time);

  // 正文
  const body = document.createElement('p');
  body.className = 'card-body';
  body.textContent = item.content;

  // 底部：来源 + 点赞
  const foot = document.createElement('div');
  foot.className = 'card-foot';

  const from = document.createElement('span');
  from.className = 'from';
  const place = document.createElement('b');
  place.textContent = item.province || '未知';
  from.append('来自 ', place);
  // 本机访问时没有可展示的公网 IP，就不显示打码地址
  if (item.ip && item.ip !== '本机') from.append(` · ${item.ip}`);

  const like = document.createElement('button');
  like.className = 'like';
  like.type = 'button';
  like.dataset.id = item.id;

  const emoji = document.createElement('span');
  emoji.className = 'emoji';
  emoji.textContent = '👍';

  const num = document.createElement('span');
  num.className = 'num';
  num.textContent = item.likes;

  like.append(emoji, num);
  like.addEventListener('click', () => likeMessage(item.id, like, num));

  foot.append(from, like);
  card.append(head, body, foot);
  return card;
}

function renderList(items) {
  $list.innerHTML = '';
  items.forEach((item) => $list.appendChild(createCard(item)));
  $empty.hidden = items.length > 0;
}

async function loadMessages() {
  try {
    const res = await fetch(`${BASE}/api/messages`);
    const json = await res.json();
    renderList(json.data || []);
    $statTotal.textContent = json.total || 0;
    $statProvince.textContent = json.provinceCount || 0;
  } catch (err) {
    // 接口取不到时不要留一片空白，直接把原因写在页面上
    $empty.hidden = false;
    $empty.textContent = '留言加载失败了。请确认已经运行 启动.bat，并且访问的是 http://localhost:3000/249210220/';
    toast('加载失败，请刷新页面');
    console.error(err);
  }
}

/* ---------------- 点赞 ---------------- */

async function likeMessage(id, btn, numEl) {
  if (btn.dataset.busy === '1') return; // 防连点
  btn.dataset.busy = '1';

  try {
    const res = await fetch(`${BASE}/api/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    const json = await res.json();
    if (json.code === 0) {
      numEl.textContent = json.likes;
      btn.classList.add('done');
      btn.classList.remove('pop');
      void btn.offsetWidth;
      btn.classList.add('pop');
    } else {
      toast(json.msg || '点赞失败');
    }
  } catch (err) {
    toast('网络异常，点赞没成功');
  } finally {
    setTimeout(() => (btn.dataset.busy = ''), 260);
  }
}

/* ---------------- 发布留言 ---------------- */

async function submitMessage() {
  const nickname = $nickname.value.trim();
  const content = $content.value.trim();

  // 前端校验：空内容 / 空昵称都不发请求
  if (!nickname && !content) {
    showError('昵称和内容都还没写呢', $nickname);
    return;
  }
  if (!nickname) {
    showError('先起一个昵称吧', $nickname);
    return;
  }
  if (!content) {
    showError('留言内容是空的，写点什么呢', $content);
    return;
  }
  if (content.length > 300) {
    showError('留言最多 300 个字', $content);
    return;
  }

  $submit.disabled = true;
  $submit.textContent = '发送中…';

  try {
    const res = await fetch(`${BASE}/api/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname, content }),
    });
    const json = await res.json();

    if (json.code === 0) {
      $content.value = '';
      updateCounter();
      clearError();
      // 新留言插到最前面，不用整页刷新
      const card = createCard(json.data);
      $list.prepend(card);
      $empty.hidden = true;
      $statTotal.textContent = Number($statTotal.textContent) + 1;
      toast(`已投进树洞 · 来自${json.data.province}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      showError(json.msg || '发布失败');
    }
  } catch (err) {
    showError('网络异常，留言没发出去');
  } finally {
    $submit.disabled = false;
    $submit.textContent = '投进树洞';
  }
}

/* ---------------- 字数统计 ---------------- */

function updateCounter() {
  const len = $content.value.length;
  $count.textContent = len;
  $counter.classList.toggle('warn', len > 280);
}

/* ---------------- 事件绑定 ---------------- */

$submit.addEventListener('click', submitMessage);

$content.addEventListener('input', () => {
  updateCounter();
  if ($hint.classList.contains('error')) clearError();
});

$nickname.addEventListener('input', () => {
  if ($hint.classList.contains('error')) clearError();
});

// Ctrl / Cmd + Enter 快捷发送
$content.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submitMessage();
});

loadMessages();
