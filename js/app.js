/* ============================================================
   槿儿幼小衔接工作台 —— 主逻辑
   路由 / 首页 / 健康 / 语文 / 数学 / 英语 / 奖励
   ============================================================ */

/* ---------- 工具 ---------- */
function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function rand(min, max){ return Math.floor(Math.random() * (max - min + 1)) + min; }
function shuffle(arr){
  for(var i = arr.length - 1; i > 0; i--){
    var j = Math.floor(Math.random() * (i + 1));
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
function uniqNums(arr, n, min, max){
  var out = [], pool = {};
  for(var i = 0; i < arr.length; i++){ if(!pool[arr[i]]){ pool[arr[i]] = 1; out.push(arr[i]); } }
  while(out.length < n){
    var v = rand(min, max);
    if(!pool[v]){ pool[v] = 1; out.push(v); }
  }
  return shuffle(out.slice());
}

/* ---------- 音效（WebAudio 合成） ---------- */
var actx = null;
function audio(){
  if(store.settings.muted) return null;
  if(!actx){ try{ actx = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){ return null; } }
  return actx;
}
function tone(freq, dur, when, type){
  var ctx = audio(); if(!ctx) return;
  var o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  var t0 = ctx.currentTime + (when || 0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function sfxDone(){ tone(523,0.14,0); tone(659,0.14,0.13); tone(784,0.22,0.26); }
function sfxRight(){ tone(880,0.12,0); tone(1108,0.18,0.1); }
function sfxWrong(){ tone(200,0.22,0,'sawtooth'); tone(150,0.28,0.18,'sawtooth'); }
function sfxFanfare(){ [523,659,784,1047,1318].forEach(function(f,i){ tone(f,0.2,i*0.12); }); }
function sfxClick(){ tone(660,0.08,0,'triangle'); }

/* ---------- 音频上下文预热 ----------
   首次创建 AudioContext 实测要 400+ ms，如果等到点"打卡"时才创建，
   孩子会看到一个 0.5 秒的卡顿。这里在第一次触摸/按键时提前建好。 */
var _audioWarmed = false;
function warmAudio(){
  if(_audioWarmed) return;
  _audioWarmed = true;
  if(!store || !store.settings || store.settings.muted) return;
  var ctx = audio();
  if(!ctx) return;
  try{
    if(ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function(){});
    /* 播一个听不见的极短音，强制把音频图初始化完 */
    var o = ctx.createOscillator(), g = ctx.createGain();
    g.gain.value = 0.0001;
    o.frequency.value = 440;
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.02);
  }catch(e){}
}
['pointerdown', 'touchstart', 'keydown'].forEach(function(ev){
  window.addEventListener(ev, warmAudio, { once: true, passive: true, capture: true });
});

/* ---------- 撒花 ---------- */
function confetti(n){
  var root = document.getElementById('confetti-root');
  if(!root) return;
  n = n || 70;
  var colors = ['#F58FA8','#F5B83D','#63B76C','#4A90D9','#8E6BCF','#E8644B'];
  for(var i = 0; i < n; i++){
    var el = document.createElement('div');
    el.className = 'confetti';
    el.style.left = (Math.random() * 100) + 'vw';
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    el.style.animationDuration = (2.2 + Math.random() * 1.6) + 's';
    el.style.animationDelay = (Math.random() * 0.5) + 's';
    if(Math.random() > 0.5){ el.style.borderRadius = '50%'; }
    root.appendChild(el);
    (function(e){ setTimeout(function(){ e.remove(); }, 4400); })(el);
  }
}

/* ---------- Toast ---------- */
var toastTimer = null;
function toast(msg){
  var t = document.getElementById('toast');
  if(!t) return;
  t.innerHTML = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.classList.remove('show'); }, 2100);
}

/* ---------- 弹窗 ---------- */
function showModal(html, closeLabel){
  var root = document.getElementById('modal-root');
  if(!root) return;
  root.innerHTML = '<div class="mask"><div class="modal-box">' + html +
    '<br><button class="btn pink m-close" onclick="closeModal()">' + (closeLabel || '太棒啦！') + '</button></div></div>';
}
function closeModal(){
  var root = document.getElementById('modal-root');
  if(root) root.innerHTML = '';
}
document.addEventListener('click', function(e){
  if(e.target && e.target.classList && e.target.classList.contains('mask')) closeModal();
});

/* ---------- 路由与导航 ---------- */
var NAV_GROUPS = [
  { title: '',        items: [ { r:'home',   e:'🏠', t:'首页' } ] },
  { title: '健康',    items: [ { r:'health', e:'💪', t:'健康运动' } ] },
  { title: '语文',    items: [
    { r:'poem',   e:'📜', t:'古诗背诵' },
    { r:'idiom',  e:'🐉', t:'成语故事' },
    { r:'write',  e:'✍️', t:'练字' },
    { r:'pinyin', e:'🔤', t:'拼音' },
    { r:'hanzi',  e:'📖', t:'识字' }
  ]},
  { title: '数学',    items: [ { r:'math', e:'🔢', t:'数学乐园' } ] },
  { title: '英语',    items: [ { r:'english', e:'🆎', t:'英语天地' } ] },
  { title: '奖励',    items: [ { r:'rewards', e:'🏆', t:'奖励城堡' } ] }
];
var SUB_PAGES = { 'poem-all':'poem', 'pinyin-table':'pinyin', 'pinyin-game':'pinyin', 'hanzi-all':'hanzi' };
var pages = {};

function navigate(r){ location.hash = '#/' + r; }
function currentRoute(){
  var h = (location.hash || '').replace(/^#\//, '');
  return h || 'home';
}
function renderNav(){
  var nav = document.getElementById('nav');
  if(!nav) return;
  var html = '';
  for(var g = 0; g < NAV_GROUPS.length; g++){
    if(NAV_GROUPS[g].title){
      html += '<div class="nav-group-title">' + NAV_GROUPS[g].title + '</div>';
    }
    for(var i = 0; i < NAV_GROUPS[g].items.length; i++){
      var it = NAV_GROUPS[g].items[i];
      html += '<div class="nav-item" data-r="' + it.r + '" onclick="navigate(\'' + it.r + '\')">' +
        '<span class="nic">' + it.e + '</span><span>' + it.t + '</span></div>';
    }
  }
  nav.innerHTML = html;
}
function updateNav(route){
  var items = document.querySelectorAll('.nav-item');
  var base = SUB_PAGES[route] || route;
  for(var i = 0; i < items.length; i++){
    items[i].classList.toggle('active', items[i].getAttribute('data-r') === base);
  }
}
function updateTopbar(){
  var tb = document.getElementById('topbar');
  if(!tb) return;
  var name = store.settings.name || '槿儿';
  var c = store.rewards.cur;
  var isElsa = store.settings.theme === 'elsa';
  tb.innerHTML =
    '<div class="tb-name">' + (isElsa ? '❄️' : '🌺') + ' ' + esc(name) + '</div>' +
    '<div class="tb-date">📅 ' + dateCN() + '</div>' +
    '<div class="tb-chips">' +
      '<div class="tb-chip f">🌸 ' + c.f + '</div>' +
      '<div class="tb-chip w">🪄 ' + c.w + '</div>' +
      '<div class="tb-chip d">👗 ' + c.d + '</div>' +
      '<button class="theme-btn" onclick="App.cycleTheme()" title="切换主题">' + (isElsa ? '❄️ 艾莎' : '🌺 绘本') + '</button>' +
      '<button class="gear-btn" onclick="App.openVoice()" title="' + (store.settings.muted ? '现在是静音，点这里开声音' : '声音设置') + '">' + (store.settings.muted ? '🔇' : '🔊') + '</button>' +
    '</div>';
  var sr = document.getElementById('side-rewards');
  if(sr){
    sr.innerHTML = '<span>🌸' + c.f + '</span><span>🪄' + c.w + '</span><span>👗' + c.d + '</span>';
  }
}

function render(){
  ensureToday();
  var route = currentRoute();
  updateNav(route);
  updateTopbar();
  var page = document.getElementById('page');
  var fn = pages[route];
  if(!fn){ fn = pages.home; route = 'home'; }
  page.classList.remove('view');
  void page.offsetWidth;
  page.classList.add('view');
  fn(page);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);

/* ---------- 打卡完成入口（带页面定向刷新） ---------- */
window.App = window.App || {};
App.grant = function(key){
  grant(key);
  var r = currentRoute();
  if(r === 'math'){ App.mathRefresh(); }
  else if(r !== 'pinyin-game'){ render(); }
};

/* ============================================================
   首页
   ============================================================ */
pages.home = function(el){
  var c = store.rewards.cur, t = store.rewards.total;
  var done = doneCount(), total = TOTAL_ITEMS;
  var pct = Math.round(done / total * 100);
  var hour = new Date().getHours();
  var greet = hour < 11 ? '早上好呀' : (hour < 14 ? '中午好呀' : (hour < 18 ? '下午好呀' : '晚上好呀'));
  var nextMsg;
  if(c.f >= 5){ nextMsg = '还差 <b>' + (10 - c.f) + '</b> 朵小红花，就能换 <b>1 根魔法棒</b> 啦！'; }
  else if(c.w > 0 || t.w > 0){ nextMsg = '还差 <b>' + (10 - c.w) + '</b> 根魔法棒，就能换 <b>1 条裙子</b> 啦！'; }
  else { nextMsg = '收集 <b>10</b> 朵小红花，就能换 <b>1 根魔法棒</b> 啦！'; }

  /* 首页形象：优先用家长上传的图，没有就用内置的默认立绘 */
  var heroImg = store.settings.heroImage || (store.settings.theme === 'elsa' ? (window.HERO_IMG_DEFAULT || '') : '');

  var html =
  '<div class="hero' + (heroImg ? ' has-portrait' : '') + '">' +
    (heroImg ? '' : '<div class="hero-mascot">🦄</div>') +
    '<div class="hero-text" style="flex:1;min-width:220px">' +
      '<h1>' + greet + '，' + esc(store.settings.name) + '！</h1>' +
      '<div class="greet">今天也要开开心心学本领哦～</div>' +
      '<div class="progress-wrap">' +
        '<div class="progress-bar"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="progress-text">今日任务：已完成 ' + done + ' / ' + total + ' 项</div>' +
      '</div>' +
    '</div>' +
    (heroImg ? '<div class="hero-portrait"><img src="' + heroImg + '" alt="艾莎公主"></div>' : '') +
  '</div>' +

  '<div class="reward-row">' +
    '<div class="reward-card rc-flower"><div class="rc-emoji">🌸</div><div class="rc-num">' + c.f + '</div><div class="rc-label">小红花</div><div class="rc-total">累计获得 ' + t.f + ' 朵</div></div>' +
    '<div class="reward-card rc-wand"><div class="rc-emoji">🪄</div><div class="rc-num">' + c.w + '</div><div class="rc-label">魔法棒</div><div class="rc-total">累计获得 ' + t.w + ' 根</div></div>' +
    '<div class="reward-card rc-dress"><div class="rc-emoji">👗</div><div class="rc-num">' + c.d + '</div><div class="rc-label">裙子</div><div class="rc-total">累计获得 ' + t.d + ' 条</div></div>' +
  '</div>' +

  '<div class="card c-gold"><h2>🎯 目标进度</h2><div class="sub">' + nextMsg + '</div></div>' +

  '<div class="card c-pink"><h2>🚀 今天去哪儿学？</h2>' +
    '<div class="subject-grid">' +
      '<div class="subject-btn sb-health" onclick="navigate(\'health\')"><span class="sb-emoji">💪</span>健康运动</div>' +
      '<div class="subject-btn sb-zh" onclick="navigate(\'poem\')"><span class="sb-emoji">📚</span>语文乐园</div>' +
      '<div class="subject-btn sb-math" onclick="navigate(\'math\')"><span class="sb-emoji">🔢</span>数学乐园</div>' +
      '<div class="subject-btn sb-en" onclick="navigate(\'english\')"><span class="sb-emoji">🆎</span>英语天地</div>' +
      '<div class="subject-btn sb-reward" onclick="navigate(\'rewards\')"><span class="sb-emoji">🏆</span>我的奖励</div>' +
    '</div>' +
  '</div>';

  var cats = ['健康','语文','数学','英语'];
  var catEmoji = { '健康':'💪','语文':'📚','数学':'🔢','英语':'🆎' };
  for(var i = 0; i < cats.length; i++){
    var list = CHECK_ITEMS.filter(function(x){ return x.cat === cats[i]; });
    var inner = '';
    for(var j = 0; j < list.length; j++){
      var it = list[j], d = isDone(it.key);
      inner += '<div class="task-item ' + (d ? 'done' : '') + '" onclick="navigate(\'' + it.page + '\')">' +
        '<div class="tick">' + (d ? '✓' : '') + '</div><span class="tlabel">' + it.emoji + ' ' + it.label + '</span></div>';
    }
    html += '<div class="task-group-title">' + catEmoji[cats[i]] + ' ' + cats[i] + '（' + list.filter(function(x){return isDone(x.key);}).length + '/' + list.length + '）</div>' +
      '<div class="task-group">' + inner + '</div>';
  }
  el.innerHTML = html;
};

/* ============================================================
   健康运动
   ============================================================ */
pages.health = function(el){
  var items = CHECK_ITEMS.filter(function(x){ return x.cat === '健康'; });
  var html = '<h1 class="page-title">💪 身体健康和补剂</h1>' +
    '<div class="page-sub">每天完成一项，就奖励一朵小红花 🌸</div>';
  for(var i = 0; i < items.length; i++){
    var it = items[i], d = isDone(it.key);
    html += '<div class="check-card c-green' + (d ? ' done-card' : '') + '">' +
      '<div class="check-emoji">' + it.emoji + '</div>' +
      '<div class="check-body">' +
        '<div class="check-title">' + it.label + '</div>' +
        '<div class="check-desc">' + it.desc + '</div>' +
      '</div>' +
      (d
        ? '<button class="check-btn checked" disabled>✅ 已完成</button>'
        : '<button class="check-btn" onclick="App.grant(\'' + it.key + '\')">⭐ 打卡</button>') +
    '</div>';
  }
  el.innerHTML = html;
};

/* ============================================================
   语文 · 古诗
   ============================================================ */
/* ============================================================
   古诗难度分级：孩子从简单的开始
   · 基础规则看正文字数（去掉标点）：≤26 字为一级，≤36 字二级，再多三级
   · 少数字数短但意境抽象的（"独怆然而涕下"）手工降到三级
   · 少数字数多但孩子熟的启蒙名篇（江南、敕勒歌）手工提到一级
   ============================================================ */
var POEM_LEVEL_OVERRIDE = {
  '登幽州台歌': 3,            /* 22 字，但"怆然而涕下"对 6 岁太抽象 */
  '秋夜将晓出篱门迎凉有感': 3,
  '题临安邸': 3,
  '示儿': 3,
  '己亥杂诗': 3,
  '长歌行': 3,                /* "焜黄华叶衰""少壮不努力" */
  '石灰吟': 3,
  '竹石': 3,
  '墨梅': 3,
  '观书有感': 3,
  '夏日绝句': 2,
  '逢雪宿芙蓉山主人': 2,
  '游子吟': 2,
  '江南': 1,
  '古朗月行（节选）': 1,
  '敕勒歌': 1,
  '悯农（其一）': 1,
  '悯农（其二）': 1,
  '赋得古原草送别': 2,       /* 8 句 40 字，教材只学前四句，放进阶 */
  '咏鹅': 1, '春晓': 1, '静夜思': 1, '画': 1, '池上': 1, '小池': 1,
  '所见': 1, '村居': 1, '咏柳': 1, '赠汪伦': 1, '望庐山瀑布': 1,
  '登鹳雀楼': 1, '风': 1, '江雪': 1, '绝句': 1, '晓出净慈寺送林子方': 1
};
function poemCharCount(p){
  return String(p[3]).replace(/[^\u4e00-\u9fa5]/g, '').length;
}
function poemLevel(p){
  var ov = POEM_LEVEL_OVERRIDE[p[0]];
  if(ov) return ov;
  var n = poemCharCount(p);
  return n <= 26 ? 1 : (n <= 36 ? 2 : 3);
}
function poemStars(p){
  var lv = poemLevel(p);
  return lv === 1 ? '⭐ 入门' : (lv === 2 ? '⭐⭐ 进阶' : '⭐⭐⭐ 挑战');
}
/* 按难度重排 POEMS 本身，这样"第几首/共几首"、全部古诗列表都跟着走 */
(function sortPoemsByLevel(){
  if(typeof POEMS === 'undefined' || !POEMS.length) return;
  var copy = POEMS.slice();
  copy.sort(function(a, b){
    var la = poemLevel(a), lb = poemLevel(b);
    if(la !== lb) return la - lb;
    return poemCharCount(a) - poemCharCount(b);   /* 同级内短的在前 */
  });
  POEMS.length = 0;
  Array.prototype.push.apply(POEMS, copy);
})();

/* 当天当前的古诗：默认按天轮换；点过"换一首"后跟随当天的选择 */
/* 当天当前的古诗：默认只在"入门"级里按天轮换，
   孩子先把简单的背熟，点"换一首"也在同级里转，不会突然跳到挑战篇 */
function poemPoolFor(level){
  var pool = [];
  for(var i = 0; i < POEMS.length; i++){
    if(poemLevel(POEMS[i]) === level) pool.push(i);
  }
  return pool;
}
function currentPoemIndex(){
  var t = todayStr();
  var pick = store.poemPick;
  if(pick && pick.date === t && typeof pick.idx === 'number' && pick.idx >= 0){
    return pick.idx % POEMS.length;
  }
  var pool = poemPoolFor(1);
  if(!pool.length) return dayIndex() % POEMS.length;
  return pool[dayIndex() % pool.length];
}
function todayPoem(){ return POEMS[currentPoemIndex()]; }
pages.poem = function(el){
  var p = todayPoem();
  var idx = currentPoemIndex();
  var done = isDone('poem');
  el.innerHTML =
    '<h1 class="page-title">📜 古诗背诵</h1>' +
    '<div class="page-sub">每天一首，日积月累变成小诗仙</div>' +
    '<div class="poem-box">' +
      '<div class="poem-title">《' + esc(p[0]) + '》</div>' +
      '<div class="poem-meta">' + esc(p[1]) + ' · ' + esc(p[2]) + '</div>' +
      '<div class="poem-text">' + esc(p[3]).replace(/[，。？；：、！]/g, function(m){ return m + '<br>'; }) + '</div>' +
      '<div class="poem-lines">第 ' + (idx + 1) + ' 首 / 共 ' + POEMS.length + ' 首 · ' + poemStars(p) + '</div>' +
      '<div style="margin-top:18px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap">' +
        '<button class="btn gold" onclick="App.speakPoem()">🔊 听一听</button>' +
        '<button class="btn gray" onclick="App.nextPoem()">🎲 换一首</button>' +
        (done
          ? '<button class="btn done" disabled>✅ 今天背会啦</button>'
          : '<button class="btn red" onclick="App.grant(\'poem\')">🎉 我会背啦！</button>') +
      '</div>' +
    '</div>' +
    '<div style="text-align:center;margin-top:16px">' +
      '<button class="btn violet" onclick="navigate(\'poem-all\')">📚 查看全部古诗（' + POEMS.length + '首）</button>' +
    '</div>';
};
App.speakPoem = function(){ var p = todayPoem(); Voice.speak(p[0] + '，' + p[1] + '，' + p[2] + '。' + p[3], 'zh-CN'); };
App.nextPoem = function(){
  /* 换下一首：在同一难度里轮换（入门就只在入门里转），跨天自动回到按天轮换 */
  var cur = currentPoemIndex();
  var pool = poemPoolFor(poemLevel(POEMS[cur]));
  if(!pool.length) pool = [cur];
  var pos = pool.indexOf(cur);
  var next = pos < 0 ? pool[0] : pool[(pos + 1) % pool.length];
  store.poemPick = { date: todayStr(), idx: next };
  /* 同时保留浏览记录，老数据不受影响 */
  var today = todayStr();
  var seen = store.poemSeen[today] || [];
  store.poemSeen[today] = seen.concat([next]);
  saveStore();
  sfxClick(); render();
};

pages['poem-all'] = function(el){
  el.innerHTML =
    '<div style="margin-bottom:10px"><button class="btn small gray" onclick="navigate(\'poem\')">← 返回古诗</button></div>' +
    '<h1 class="page-title">📚 小学必背古诗全集</h1>' +
    '<input class="search-box" id="poem-search" placeholder="🔍 搜索古诗名或作者…" oninput="App.filterPoems(this.value)">' +
    '<div id="poem-list">' + poemListHTML('') + '</div>';
};
function poemListHTML(kw){
  kw = (kw || '').trim();
  var html = '', n = 0;
  for(var i = 0; i < POEMS.length; i++){
    var p = POEMS[i];
    if(kw && p[0].indexOf(kw) < 0 && p[1].indexOf(kw) < 0 && p[2].indexOf(kw) < 0) continue;
    html += '<div class="poem-card" onclick="App.showPoem(' + i + ')">' +
      '<div class="pc-title">《' + esc(p[0]) + '》</div><div class="pc-meta">' + esc(p[1]) + ' · ' + esc(p[2]) + ' · ' + poemStars(p) + '</div></div>';
    n++;
  }
  if(!html) return '<div class="empty-tip">没有找到相关的古诗哦～</div>';
  return html;
}
App.filterPoems = function(kw){ document.getElementById('poem-list').innerHTML = poemListHTML(kw); };
App.showPoem = function(i){
  var p = POEMS[i];
  showModal(
    '<div class="m-emoji">📜</div><div class="m-title">《' + esc(p[0]) + '》</div>' +
    '<div class="m-text" style="font-size:18px;line-height:2;font-weight:700">' + esc(p[1]) + ' · ' + esc(p[2]) + '<br>' +
    esc(p[3]).split('。').join('。<br>') + '</div>' +
    '<button class="btn gold" onclick="App.speakPoemAt(' + i + ')">🔊 朗读</button>',
    '知道啦'
  );
};
App.speakPoemAt = function(i){ var p = POEMS[i]; Voice.speak(p[0] + '，' + p[1] + '，' + p[2] + '。' + p[3], 'zh-CN'); };

/* ============================================================
   语文 · 成语故事
   ============================================================ */
function todayIdiom(){ return IDIOMS[dayIndex() % IDIOMS.length]; }
pages.idiom = function(el){
  var it = todayIdiom();
  var done = isDone('idiom');
  var listHtml = '';
  for(var i = 0; i < IDIOMS.length; i++){
    var d = IDIOMS[i];
    listHtml += '<div class="card c-en" style="margin-bottom:12px">' +
      '<div class="idiom-word" style="font-size:26px">' + esc(d[0]) + '</div>' +
      '<div class="idiom-pinyin">' + esc(d[1]) + '</div>' +
      '<div class="idiom-story">' + esc(d[2]) + '</div>' +
      '<div class="idiom-meaning">💡 ' + esc(d[3]) + '</div>' +
      '<div style="margin-top:10px;text-align:center"><button class="btn small violet" onclick="App.speakIdiom(' + i + ')">🔊 听故事</button></div>' +
    '</div>';
  }
  el.innerHTML =
    '<h1 class="page-title">🐉 成语故事</h1>' +
    '<div class="page-sub">每天一个成语，藏着有趣的小故事</div>' +
    '<div class="idiom-box">' +
      '<div class="idiom-word">' + esc(it[0]) + '</div>' +
      '<div class="idiom-pinyin">' + esc(it[1]) + '</div>' +
      '<div class="idiom-story">' + esc(it[2]) + '</div>' +
      '<div class="idiom-meaning">💡 意思：' + esc(it[3]) + '</div>' +
      '<div style="margin-top:16px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap">' +
        '<button class="btn gold" onclick="App.speakIdiomToday()">🔊 听故事</button>' +
        (done
          ? '<button class="btn done" disabled>✅ 听完啦</button>'
          : '<button class="btn violet" onclick="App.grant(\'idiom\')">⭐ 听完啦，打卡！</button>') +
      '</div>' +
    '</div>' +
    '<h2 style="margin:20px 0 10px">📖 更多成语故事</h2>' + listHtml;
};
App.speakIdiomToday = function(){ var it = todayIdiom(); Voice.speak(it[0] + '。' + it[2], 'zh-CN'); };
App.speakIdiom = function(i){ var d = IDIOMS[i]; Voice.speak(d[0] + '。' + d[2], 'zh-CN'); };

/* ============================================================
   语文 · 练字（描红 + 笔顺演示）
   ============================================================ */
var writeChar = '';
pages.write = function(el){
  var chars = todayNewHanzi();
  writeChar = writeChar || (chars.length ? chars[0][0] : HANZI[0][0]);
  var info = hanziInfo(writeChar);
  var done = isDone('write');
  var chipHtml = '';
  for(var i = 0; i < chars.length; i++){
    chipHtml += '<span class="chip' + (chars[i][0] === writeChar ? ' on' : '') + '" onclick="App.pickWriteChar(\'' + chars[i][0] + '\')">' + chars[i][0] + '</span>';
  }
  el.innerHTML =
    '<h1 class="page-title">✍️ 练字打卡（每天10分钟）</h1>' +
    '<div class="page-sub">跟着虚线描一描，一笔一画认真写</div>' +
    '<div class="card c-zh">' +
      '<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap">' +
        '<div class="write-stage" style="flex:1;min-width:240px">' +
          '<div class="hz-big" id="write-char">' + writeChar + '</div>' +
          '<div class="hz-pin" id="write-pin">' + (info ? info.p : '') + '</div>' +
          '<div class="hz-words" id="write-words">组词：' + (info ? info.w : '') + '</div>' +
          '<div style="margin-top:12px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
            '<button class="btn small violet" onclick="App.traceMode()">✍️ 描红练习</button>' +
            '<button class="btn small blue" onclick="App.strokeMode()">📖 看笔顺</button>' +
            '<button class="btn small gray" onclick="App.pickWriteRandom()">🎲 换一个字</button>' +
          '</div>' +
          '<div class="write-canvas-box" id="write-box"></div>' +
          '<div style="margin-top:8px;font-size:13px;color:#8A7168" id="write-tip">用手指或鼠标沿着虚线字描画</div>' +
        '</div>' +
        '<div style="flex:1;min-width:220px">' +
          '<div class="timer-chip">⏱️ 10 分钟计时器：<span id="write-timer">10:00</span></div>' +
          '<div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap">' +
            '<button class="btn small green" onclick="App.startTimer()">▶️ 开始</button>' +
            '<button class="btn small gray" onclick="App.pauseTimer()">⏸️ 暂停</button>' +
            '<button class="btn small gold" onclick="App.resetTimer()">🔄 重置</button>' +
          '</div>' +
          '<div class="sub" style="margin-top:14px">今天的字：</div>' +
          '<div class="chip-row">' + chipHtml + '</div>' +
          '<div style="margin-top:16px">' +
            (done
              ? '<button class="btn done block" disabled>✅ 今日练字已打卡</button>'
              : '<button class="btn red block" onclick="App.grant(\'write\')">⭐ 写完啦，打卡！</button>') +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  initCharPractice('write-box', writeChar);
};
App.pickWriteChar = function(c){ writeChar = c; sfxClick(); render(); };
App.pickWriteRandom = function(){
  writeChar = HANZI[Math.floor(Math.random() * HANZI.length)][0];
  sfxClick(); render();
};

/* ---------- 描红 + 笔顺 ---------- */
var traceModeOn = true;
App.traceMode = function(){ traceModeOn = true; sfxClick(); render(); };
App.strokeMode = function(){ traceModeOn = false; sfxClick(); render(); };

/* 笔顺数据来源：本地内置，按需加载（约 1.2MB，首次用到笔顺时才取）
   1) 单文件版：页面里有 <script type="application/json" id="hanzi-data">
   2) 多文件版：fetch js/vendor/hanzi-data.json
   不加载数据时首屏完全不受影响。 */
var _hanziDataPromise = null;
function ensureHanziData(){
  if(window.HANZI_STROKE_DATA) return Promise.resolve(window.HANZI_STROKE_DATA);
  if(_hanziDataPromise) return _hanziDataPromise;
  var block = document.getElementById('hanzi-data');
  if(block){
    try{ window.HANZI_STROKE_DATA = JSON.parse(block.textContent); }
    catch(e){ window.HANZI_STROKE_DATA = {}; }
    return Promise.resolve(window.HANZI_STROKE_DATA);
  }
  _hanziDataPromise = fetch('js/vendor/hanzi-data.json')
    .then(function(r){ return r.ok ? r.json() : {}; })
    .then(function(db){ window.HANZI_STROKE_DATA = db || {}; return window.HANZI_STROKE_DATA; })
    .catch(function(){ _hanziDataPromise = null; return {}; });
  return _hanziDataPromise;
}
function strokeDataLoader(c){
  return ensureHanziData().then(function(db){ return (db && db[c]) ? db[c] : null; });
}

function initCharPractice(boxId, char){
  var box = document.getElementById(boxId);
  if(!box) return;
  box.innerHTML = '';
  var tip = document.getElementById('write-tip');
  if(!traceModeOn){
    if(window.HanziWriter){
      if(tip) tip.textContent = '跟着动画看笔顺，然后自己描一描';
      try{
        HanziWriter.create(box, char, {
          width: box.offsetWidth || 230, height: box.offsetHeight || 230, padding: 6,
          showOutline: true, showCharacter: false,
          strokeAnimationSpeed: 0.9,
          charDataLoader: strokeDataLoader
        });
        return;
      }catch(e){}
    }
    if(tip) tip.textContent = (location.protocol === 'file:')
      ? '笔顺演示需要用本地服务打开（npm start），现在先描红吧'
      : '⚠️ 笔顺数据没加载成功，先试试描红练习吧';
    traceModeOn = true;
  }
  if(tip) tip.textContent = '用手指或鼠标沿着虚线字描画';
  var bg = document.createElement('div');
  bg.className = 'trace-char';
  bg.textContent = char;
  box.appendChild(bg);
  var canvas = document.createElement('canvas');
  box.appendChild(canvas);
  var ctx = canvas.getContext('2d');
  function size(){
    var r = canvas.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    canvas.width = r.width * dpr; canvas.height = r.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#E8644B';
  }
  size();
  var drawing = false, last = null;
  function pos(e){
    var r = canvas.getBoundingClientRect();
    var p = e.touches && e.touches.length ? e.touches[0] : e;
    return { x: p.clientX - r.left, y: p.clientY - r.top };
  }
  function down(e){ e.preventDefault(); drawing = true; last = pos(e); }
  function move(e){
    if(!drawing) return;
    e.preventDefault();
    var p = pos(e);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last = p;
  }
  function up(){ drawing = false; }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointerleave', up);
}

/* ---------- 10 分钟计时器 ---------- */
var timerId = null, remainSec = 600;
function renderTimer(){
  var el = document.getElementById('write-timer');
  if(el){
    var m = Math.floor(remainSec / 60), s = remainSec % 60;
    el.textContent = pad2(m) + ':' + pad2(s);
  }
}
App.startTimer = function(){
  if(timerId) return;
  if(remainSec <= 0) remainSec = 600;
  sfxClick();
  timerId = setInterval(function(){
    remainSec--;
    renderTimer();
    if(remainSec <= 0){
      clearInterval(timerId); timerId = null;
      sfxFanfare(); confetti(60);
      toast('🎉 10分钟到啦，练字完成！');
    }
  }, 1000);
};
App.pauseTimer = function(){
  if(timerId){ clearInterval(timerId); timerId = null; sfxClick(); }
};
App.resetTimer = function(){
  if(timerId){ clearInterval(timerId); timerId = null; }
  remainSec = 600; renderTimer(); sfxClick();
};

/* ============================================================
   语文 · 拼音
   ============================================================ */
function todaySyllables(){
  var out = [];
  for(var i = 0; i < 5; i++){
    var s = PINYIN_SHENGMU[Math.floor(Math.random() * PINYIN_SHENGMU.length)];
    var y = PINYIN_YUNMU[Math.floor(Math.random() * PINYIN_YUNMU.length)];
    out.push(s + y);
  }
  return out;
}
pages.pinyin = function(el){
  var syls = todaySyllables();
  var done = isDone('pinyin');
  var cardHtml = '';
  for(var i = 0; i < syls.length; i++){
    cardHtml += '<div class="syllable-card" onclick="App.speakText(\'' + syls[i] + '\')">' + syls[i] + '</div>';
  }
  el.innerHTML =
    '<h1 class="page-title">🔤 拼音拼读练习</h1>' +
    '<div class="page-sub">每天一组拼音，点一点听一听，大声读出来</div>' +
    '<div class="card c-zh">' +
      '<h2>🗣️ 大声读一读（点卡片听发音）</h2>' +
      '<div class="syllable-grid">' + cardHtml + '</div>' +
      '<div style="text-align:center;margin-top:8px">' +
        (done
          ? '<button class="btn done" disabled>✅ 今天读好啦</button>'
          : '<button class="btn red" onclick="App.grant(\'pinyin\')">⭐ 我读好啦！</button>') +
      '</div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px">' +
      '<div class="card c-gold" style="text-align:center;margin-bottom:0"><h2>🎮 拼音文字对对碰</h2><div class="sub">把拼音和汉字配成一对</div><button class="btn gold" style="margin-top:12px" onclick="navigate(\'pinyin-game\')">开始闯关</button></div>' +
      '<div class="card c-math" style="text-align:center;margin-bottom:0"><h2>📋 全部拼音表</h2><div class="sub">声母、韵母、整体认读音节</div><button class="btn blue" style="margin-top:12px" onclick="navigate(\'pinyin-table\')">打开拼音表</button></div>' +
    '</div>';
};
App.speakText = function(t){ Voice.speak(t, 'zh-CN'); };

/* 拼音表 */
pages['pinyin-table'] = function(el){
  el.innerHTML =
    '<div style="margin-bottom:10px"><button class="btn small gray" onclick="navigate(\'pinyin\')">← 返回拼音</button></div>' +
    '<h1 class="page-title">📋 全部拼音表</h1>' +
    '<div class="page-sub">点一点听读音</div>' +
    '<div class="card c-zh"><h2>🔠 声母（23个）</h2><div class="pinyin-grid">' + pinyinCells(PINYIN_SHENGMU) + '</div></div>' +
    '<div class="card c-math"><h2>🔡 韵母（24个）</h2><div class="pinyin-grid">' + pinyinCells(PINYIN_YUNMU) + '</div></div>' +
    '<div class="card c-en"><h2>🌟 整体认读音节（16个）</h2><div class="pinyin-grid">' + pinyinCells(PINYIN_ZHENGTI) + '</div></div>';
};
function pinyinCells(arr){
  var html = '';
  for(var i = 0; i < arr.length; i++){
    html += '<div class="pinyin-cell" onclick="App.speakText(\'' + arr[i] + '\')">' + arr[i] + '</div>';
  }
  return html;
}

/* 拼音文字对对碰（记忆配对闯关） */
var matchState = null;
pages['pinyin-game'] = function(el){
  if(!matchState) startMatch();
  el.innerHTML = matchGameHTML();
};
function startMatch(){
  var picked = shuffle(PINYIN_PAIRS.slice()).slice(0, 6);
  var cards = [];
  for(var i = 0; i < picked.length; i++){
    cards.push({ id:'c' + i, type:'char', val: picked[i][0], key: i });
    cards.push({ id:'p' + i, type:'pinyin', val: picked[i][1], key: i });
  }
  cards = shuffle(cards);
  matchState = { pairs: picked, cards: cards, first: null, matched: 0, locked: false };
}
function matchGameHTML(){
  var html =
    '<div style="margin-bottom:10px"><button class="btn small gray" onclick="navigate(\'pinyin\')">← 返回拼音</button></div>' +
    '<h1 class="page-title">🎮 拼音文字对对碰</h1>' +
    '<div class="sub" style="text-align:center;margin:4px 0 16px">点开两张卡片，让 <b>拼音</b> 和 <b>汉字</b> 手拉手！已配对 <b style="color:#E8644B" id="match-count">' + matchState.matched + '</b> / 6</div>' +
    '<div class="match-grid">';
  for(var i = 0; i < matchState.cards.length; i++){
    var c = matchState.cards[i];
    html += '<div class="match-card" id="mc-' + i + '" data-i="' + i + '" onclick="App.matchTap(' + i + ')">' +
      '<div class="m-front">❓</div>' + esc(c.val) + '</div>';
  }
  html += '</div>' +
    '<div style="text-align:center;margin-top:18px">' +
      '<button class="btn small gold" onclick="App.matchRestart()">🔄 再来一局</button>' +
    '</div>';
  return html;
}
App.matchRestart = function(){
  startMatch();
  var page = document.getElementById('page');
  if(page) page.innerHTML = matchGameHTML();
};
App.matchTap = function(i){
  if(matchState.locked) return;
  var el = document.getElementById('mc-' + i);
  if(!el || el.classList.contains('flipped') || el.classList.contains('matched')) return;
  sfxClick();
  el.classList.add('flipped');
  var c = matchState.cards[i];
  if(!matchState.first){ matchState.first = { i: i, c: c }; return; }
  var f = matchState.first;
  matchState.first = null;
  matchState.locked = true;
  var fel = document.getElementById('mc-' + f.i);
  if(f.c.key === c.key){
    setTimeout(function(){
      fel.classList.add('matched'); el.classList.add('matched');
      matchState.matched++;
      var mc = document.getElementById('match-count');
      if(mc) mc.textContent = matchState.matched;
      sfxRight(); confetti(20);
      matchState.locked = false;
      if(matchState.matched >= 6){
        App.grant('match');
        setTimeout(function(){
          showModal('<div class="m-emoji">🏆</div><div class="m-title">闯关成功！</div>' +
            '<div class="m-text">6 对拼音和汉字都配对成功，你太厉害啦！</div>');
        }, 550);
      }
    }, 350);
  } else {
    setTimeout(function(){
      fel.classList.add('wrong'); el.classList.add('wrong');
      sfxWrong();
      setTimeout(function(){
        fel.classList.remove('flipped','wrong'); el.classList.remove('flipped','wrong');
        matchState.locked = false;
      }, 620);
    }, 300);
  }
};

/* ============================================================
   语文 · 识字（每日5新字 + 间隔复习）
   ============================================================ */
pages.hanzi = function(el){
  var due = todayDueHanzi();
  var news = todayNewHanzi();
  var learnedN = learnedCount();
  var done = isDone('hanzi');

  var dueHtml = '';
  if(due.length){
    for(var i = 0; i < due.length; i++) dueHtml += hanziCardHTML(due[i], 'review');
  } else {
    dueHtml = '<div class="empty-tip">🎉 今天没有要复习的字，去认识新朋友吧！</div>';
  }
  var newHtml = '';
  for(var j = 0; j < news.length; j++) newHtml += hanziCardHTML(news[j][0], 'new');
  if(!news.length) newHtml = '<div class="empty-tip">🌟 500 个字全部学完啦！你太棒了！</div>';

  el.innerHTML =
    '<h1 class="page-title">📖 识字认读（每天5个新字）</h1>' +
    '<div class="page-sub">点大字听读音、看笔顺，还可以跟着描红</div>' +
    '<div class="card c-zh"><h2>🔁 先复习（' + due.length + ' 个）</h2><div class="hanzi-grid">' + dueHtml + '</div></div>' +
    '<div class="card c-zh"><h2>✨ 今天的新字（' + news.length + ' 个）</h2><div class="hanzi-grid">' + newHtml + '</div></div>' +
    '<div class="card c-green" style="text-align:center">' +
      '<div style="font-size:18px;font-weight:800">已认识 <span style="color:#43914C">' + learnedN + '</span> / 500 个汉字</div>' +
      '<div class="progress-bar" style="margin-top:10px"><div class="progress-fill" style="width:' + Math.round(learnedN / 500 * 100) + '%"></div></div>' +
      '<div style="margin-top:14px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
        (done
          ? '<button class="btn done" disabled>✅ 今日识字已打卡</button>'
          : '<button class="btn green" onclick="App.checkHanziDone()">⭐ 5个字都学会啦，打卡！</button>') +
        '<button class="btn blue" onclick="navigate(\'hanzi-all\')">📚 查看全部汉字</button>' +
      '</div>' +
    '</div>';
};
function hanziCardHTML(char, kind){
  var info = hanziInfo(char);
  if(!info) return '';
  var learned = !!store.hanzi.learned[char];
  var btn;
  if(kind === 'new'){
    btn = learned
      ? '<button class="btn small done" disabled>✅ 认识啦</button>'
      : '<button class="btn small green" onclick="App.learnNew(\'' + char + '\')">✅ 我认识啦</button>';
  } else {
    if(learned && store.hanzi.learned[char].box >= BOX_GAPS.length - 1){
      btn = '<button class="btn small done" disabled>🎖️ 已精通</button>';
    } else {
      btn = '<button class="btn small green" onclick="App.learnReview(\'' + char + '\',true)">✅ 学会了</button>' +
            '<button class="btn small gold" onclick="App.learnReview(\'' + char + '\',false)">🔁 再练练</button>';
    }
  }
  return '<div class="hanzi-card ' + (learned ? 'learned' : '') + '">' +
    '<div class="hz-char" onclick="App.showHanziModal(\'' + char + '\')">' + char + '</div>' +
    '<div class="hz-pinyin">' + info.p + '</div>' +
    '<div class="hz-words">' + info.w + '</div>' +
    '<div class="hz-meta">👆 点大字：听读音 · 看笔顺 · 描红</div>' +
    '<div class="hz-actions">' + btn + '</div>' +
  '</div>';
}
App.learnNew = function(char){ learnChar(char, true); render(); };
App.learnReview = function(char, mastered){ learnChar(char, mastered); render(); };
App.checkHanziDone = function(){
  var news = todayNewHanzi();
  var all = true;
  for(var i = 0; i < news.length; i++){
    if(!store.hanzi.learned[news[i][0]]){ all = false; break; }
  }
  if(all){ App.grant('hanzi'); toast('🎉 今天的5个新字都认识啦！'); }
  else { toast('还有新字没认识完哦，加油！'); }
};

/* 汉字详情弹窗：读音 + 笔顺 + 描红 */
var modalChar = '';
App.showHanziModal = function(char){
  var info = hanziInfo(char);
  if(!info) return;
  modalChar = char;
  showModal(
    '<div class="m-emoji">✏️</div>' +
    '<div style="font-size:64px;font-weight:900;color:#2F6FB8;line-height:1.2;font-family:\'ZCOOL KuaiLe\',sans-serif">' + char + '</div>' +
    '<div style="font-size:20px;color:#E8644B;font-weight:800;margin-top:2px">' + info.p + '</div>' +
    '<div style="font-size:15px;color:#8A7168;margin:4px 0 8px">组词：' + info.w + '</div>' +
    '<div class="write-canvas-box" id="modal-write" style="width:200px;height:200px"></div>' +
    '<div style="margin-top:10px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
      '<button class="btn gold" onclick="App.speakHanzi(\'' + char + '\')">🔊 读一读</button>' +
      '<button class="btn small gray" onclick="App.modalClear()">🧽 擦掉重写</button>' +
    '</div>',
    '完成'
  );
  traceModeOn = true;
  initCharPractice('modal-write', char);
  /* 联网时自动升级为笔顺动画演示 */
  setTimeout(function(){
    var el = document.getElementById('modal-write');
    if(el && window.HanziWriter && modalChar){
      el.innerHTML = '';
      try{
        HanziWriter.create(el, modalChar, {
          width: 200, height: 200, padding: 6,
          showOutline: true, showCharacter: false, strokeAnimationSpeed: 0.9,
          charDataLoader: strokeDataLoader
        });
      }catch(e){ initCharPractice('modal-write', modalChar); }
    }
  }, 150);
};
App.modalClear = function(){
  var el = document.getElementById('modal-write');
  if(el && modalChar) initCharPractice('modal-write', modalChar);
};
App.speakHanzi = function(char){
  var info = hanziInfo(char);
  Voice.speak((info ? info.w + '。' : '') + char, 'zh-CN');
};

/* 全部汉字 */
pages['hanzi-all'] = function(el){
  el.innerHTML =
    '<div style="margin-bottom:10px"><button class="btn small gray" onclick="navigate(\'hanzi\')">← 返回识字</button></div>' +
    '<h1 class="page-title">📚 全部汉字（500个）</h1>' +
    '<input class="search-box" id="hz-search" placeholder="🔍 搜汉字或拼音，如：猫 / mao" oninput="App.filterHanzi(this.value)">' +
    '<div class="sub" style="margin-bottom:12px">已认识 <b style="color:#43914C">' + learnedCount() + '</b> / 500 · 点击汉字可以听读音、看笔顺</div>' +
    '<div id="hz-grid" class="hanzi-grid">' + hanziGridHTML('') + '</div>';
};
function hanziGridHTML(kw){
  kw = (kw || '').trim().toLowerCase();
  var html = '', n = 0;
  for(var i = 0; i < HANZI.length; i++){
    var e = HANZI[i];
    if(kw && e[0].indexOf(kw) < 0 && e[1].indexOf(kw) < 0) continue;
    var learned = !!store.hanzi.learned[e[0]];
    html += '<div class="hanzi-card ' + (learned ? 'learned' : '') + '" onclick="App.showHanziModal(\'' + e[0] + '\')">' +
      '<div class="hz-char">' + e[0] + '</div>' +
      '<div class="hz-pinyin">' + e[1] + '</div>' +
      '<div class="hz-words">' + e[2] + ' · ' + e[3] + '</div>' +
      '<div class="hz-meta">' + (learned ? '✅ 已认识' : '🔒 待学习') + '</div>' +
    '</div>';
    n++;
  }
  if(!html) return '<div class="empty-tip">没找到这个字哦～</div>';
  return html;
}
App.filterHanzi = function(kw){
  document.getElementById('hz-grid').innerHTML = hanziGridHTML(kw);
};

/* ============================================================
   数学
   ============================================================ */
pages.math = function(el){
  var theme = todayTheme();
  el.innerHTML =
    '<h1 class="page-title">🔢 数学乐园</h1>' +
    '<div class="page-sub">数一数、算一算、玩一玩</div>' +
    '<div class="card c-health"><h2>🎲 数感游戏（30分钟）</h2><div class="sub" style="margin-bottom:12px">在游戏中认识数字、感受数量</div>' +
      '<div id="check-sense">' + checkBtnHTML('sense') + '</div></div>' +
    '<div class="card c-en"><h2>🧠 思维训练（15分钟）</h2><div class="sub" style="margin-bottom:12px">动动小脑筋，解决问题</div>' +
      '<div id="check-think">' + checkBtnHTML('think') + '</div></div>' +
    '<div class="card c-math"><h2>🧮 计算练习（10以内 · 凑十法/破十法）</h2>' +
      '<div class="sub" style="margin-bottom:14px">每天 8 道题，做完全部就能获得小红花 🌸</div>' +
      '<div id="calc-area"></div>' +
    '</div>' +
    '<div class="card c-gold"><h2>🎯 每日小游戏 · <span style="color:#D99A1C">' + theme + '</span></h2>' +
      '<div id="game-area"></div>' +
    '</div>';
  renderCalc();
  renderGame();
};
function checkBtnHTML(key){
  var it = null;
  for(var i = 0; i < CHECK_ITEMS.length; i++){
    if(CHECK_ITEMS[i].key === key){ it = CHECK_ITEMS[i]; break; }
  }
  var done = isDone(key);
  return done
    ? '<button class="btn done" disabled>✅ 今日已完成</button>'
    : '<button class="btn green" onclick="App.grant(\'' + key + '\')">⭐ ' + (it ? it.emoji : '') + ' 打卡完成</button>';
}

/* ---------- 计算练习 ---------- */
function ensureCalc(){
  if(!store.daily.calcProbs || !store.daily.calcProbs.length){
    var probs = genCalcProblems();
    store.daily.calcProbs = probs;
    store.daily.calcCorrect = [];
    for(var i = 0; i < probs.length; i++) store.daily.calcCorrect.push(false);
    saveStore();
  }
}
function genCalcProblems(){
  var out = [];
  for(var i = 0; i < 2; i++){                       /* 10以内加法 */
    var a = rand(2, 7), b = rand(1, 9 - a);
    out.push({ a: a, b: b, op: '+', method: 'basic' });
  }
  for(i = 0; i < 2; i++){                            /* 10以内减法 */
    var m = rand(5, 10), s = rand(1, m - 1);
    out.push({ a: m, b: s, op: '-', method: 'basic' });
  }
  for(i = 0; i < 2; i++){                            /* 凑十法 */
    var x = rand(5, 9), y = rand(2, 9);
    while(x + y < 11 || x + y > 18){ x = rand(5, 9); y = rand(2, 9); }
    out.push({ a: x, b: y, op: '+', method: 'cushi' });
  }
  for(i = 0; i < 2; i++){                            /* 破十法 */
    var mm = rand(11, 17), ss = rand(2, 9);
    while(mm - ss < 1){ mm = rand(11, 17); ss = rand(2, 9); }
    out.push({ a: mm, b: ss, op: '-', method: 'poshi' });
  }
  return out;
}
function calcAnswer(p){ return p.op === '+' ? p.a + p.b : p.a - p.b; }
function calcHint(p){
  var ans = calcAnswer(p);
  if(p.method === 'cushi'){
    var n = 10 - p.a, rest = p.b - n;
    return '🧮 凑十法：<br>把 <b>' + p.b + '</b> 分成 ' + n + ' 和 ' + rest + ' → ' +
      p.a + ' + ' + n + ' = 10 → 10 + ' + rest + ' = <b>' + ans + '</b>';
  }
  if(p.method === 'poshi'){
    var r = p.a - 10, t = 10 - p.b;
    return '🧮 破十法：<br>把 <b>' + p.a + '</b> 分成 10 和 ' + r + ' → ' +
      '10 - ' + p.b + ' = ' + t + ' → ' + t + ' + ' + r + ' = <b>' + ans + '</b>';
  }
  return '🔍 可以先数一数、想一想，再加（减）起来哦！';
}
function renderCalc(){
  ensureCalc();
  var area = document.getElementById('calc-area');
  if(!area) return;
  var probs = store.daily.calcProbs, corr = store.daily.calcCorrect;
  var methodTag = { basic:'✨ 直接算', cushi:'🧮 凑十法', poshi:'💥 破十法' };
  var html = '<div class="calc-list">';
  for(var i = 0; i < probs.length; i++){
    var p = probs[i], done = corr[i];
    html += '<div class="calc-card" id="calc-' + i + '">' +
      '<div class="calc-tag">' + methodTag[p.method] + '</div>' +
      '<div class="calc-expr">' + p.a + ' ' + p.op + ' ' + p.b + ' = <span id="ans-' + i + '">' + (done ? calcAnswer(p) : '?') + '</span></div>' +
      (done
        ? '<div class="calc-feedback ok">✅ 答对啦！</div>'
        : '<div style="text-align:center">' +
            '<input class="calc-input" id="inp-' + i + '" type="number" inputmode="numeric" placeholder="?" onkeydown="if(event.key===\'Enter\')App.checkCalc(' + i + ')">' +
            '<button class="btn small blue" style="display:block;margin:10px auto 0" onclick="App.checkCalc(' + i + ')">检查</button>' +
          '</div>' +
          '<div class="calc-feedback" id="fb-' + i + '"></div>' +
          '<button class="hint-btn btn small gold" onclick="App.toggleHint(' + i + ')">💡 看看方法</button>' +
          '<div class="hint-steps" id="hint-' + i + '" style="display:none">' + calcHint(p) + '</div>') +
    '</div>';
  }
  html += '</div>';
  html += '<div style="text-align:center;margin-top:16px" id="calc-done"></div>';
  area.innerHTML = html;
  if(allCalcCorrect()) calcAllDone();
}
function allCalcCorrect(){
  var corr = store.daily.calcCorrect;
  for(var i = 0; i < corr.length; i++){ if(!corr[i]) return false; }
  return true;
}
function calcAllDone(){
  var el = document.getElementById('calc-done');
  if(el){
    el.innerHTML = isDone('calcMath')
      ? '<button class="btn done" disabled>✅ 今日计算已打卡</button>'
      : '<button class="btn pink" onclick="App.grant(\'calcMath\')">🎉 8题全对！领取小红花！</button>';
  }
}
App.checkCalc = function(i){
  var inp = document.getElementById('inp-' + i);
  if(!inp) return;
  var v = parseInt(inp.value, 10);
  var p = store.daily.calcProbs[i];
  var fb = document.getElementById('fb-' + i);
  if(isNaN(v)){
    if(fb){ fb.textContent = '🤔 填上答案再检查哦'; fb.className = 'calc-feedback no'; }
    return;
  }
  if(v === calcAnswer(p)){
    store.daily.calcCorrect[i] = true;
    saveStore();
    sfxRight(); confetti(12);
    renderCalc();
  } else {
    if(fb){ fb.textContent = '❌ 再想一想～'; fb.className = 'calc-feedback no'; }
    sfxWrong();
    inp.classList.add('wrong');
    var self = inp;
    setTimeout(function(){ self.classList.remove('wrong'); }, 500);
  }
};
App.toggleHint = function(i){
  var h = document.getElementById('hint-' + i);
  if(h) h.style.display = (h.style.display === 'none') ? 'block' : 'none';
};

/* ---------- 每日小游戏（6大主题轮换） ---------- */
var GAME_THEMES = ['数感','排序','平面图形','立体图形','逻辑','钟表钱币'];
function todayTheme(){
  if(store.daily.gameTheme) return store.daily.gameTheme;
  store.daily.gameTheme = GAME_THEMES[dayIndex() % GAME_THEMES.length];
  saveStore();
  return store.daily.gameTheme;
}
var gameCfg = null;
function renderGame(){
  var area = document.getElementById('game-area');
  if(!area) return;
  gameCfg = gameCfgFor(todayTheme());
  runGame(area, gameCfg);
}
function gameCfgFor(theme){
  var map = {
    '数感':      { title:'数感',      emoji:'🍓', rounds:5, gen:genNumberSense },
    '排序':      { title:'排序',      emoji:'📶', rounds:4, gen:genOrder, mode:'order' },
    '平面图形':  { title:'平面图形',  emoji:'🔷', rounds:5, gen:genPlane },
    '立体图形':  { title:'立体图形',  emoji:'🧊', rounds:5, gen:genSolid },
    '逻辑':      { title:'逻辑',      emoji:'🧩', rounds:5, gen:genLogic },
    '钟表钱币':  { title:'钟表钱币',  emoji:'🕐', rounds:5, gen:genClockMoney }
  };
  return map[theme];
}

function runGame(el, cfg){
  var round = 1, total = cfg.rounds, wrong = 0, firstTry = true, stars = 0;
  var orderPicked = [], orderExp = [];
  var q = cfg.gen(round);

  function renderQ(){
    var dots = '';
    for(var i = 1; i <= total; i++){
      dots += '<div class="game-dot ' + (i < round ? 'right' : (i === round ? 'on' : '')) + '"></div>';
    }
    if(cfg.mode === 'order'){
      orderExp = q.exp;
      orderPicked = [];
      var numsHtml = '';
      for(var j = 0; j < q.nums.length; j++){
        numsHtml += '<button class="order-num" data-v="' + q.nums[j] + '">' + q.nums[j] + '</button>';
      }
      el.innerHTML = '<div class="game-shell">' +
        '<h2 style="margin-bottom:4px">' + cfg.emoji + ' ' + cfg.title + '游戏</h2>' +
        '<div class="sub" style="margin-bottom:8px">第 ' + round + ' / ' + total + ' 关</div>' +
        '<div class="game-progress">' + dots + '</div>' +
        '<div class="game-q">' + q.html + '</div>' +
        '<div class="order-area">' + numsHtml + '</div>' +
        '<div class="sub" style="text-align:center" id="order-fb">已点：' + orderPicked.join(' → ') + '</div>' +
      '</div>';
      var btns = el.querySelectorAll('.order-num');
      for(var k = 0; k < btns.length; k++){
        btns[k].onclick = (function(b){ return function(){ orderTap(b); }; })(btns[k]);
      }
    } else {
      var optsHtml = '';
      for(var m = 0; m < q.opts.length; m++){
        var o = q.opts[m];
        optsHtml += '<button class="game-opt" data-ok="' + (o.ok ? '1' : '0') + '">' + o.t + '</button>';
      }
      el.innerHTML = '<div class="game-shell">' +
        '<h2 style="margin-bottom:4px">' + cfg.emoji + ' ' + cfg.title + '游戏</h2>' +
        '<div class="sub" style="margin-bottom:8px">第 ' + round + ' / ' + total + ' 关</div>' +
        '<div class="game-progress">' + dots + '</div>' +
        '<div class="game-q">' + q.html + '</div>' +
        '<div class="game-opts">' + optsHtml + '</div>' +
      '</div>';
      var bs = el.querySelectorAll('.game-opt');
      for(var n = 0; n < bs.length; n++){
        bs[n].onclick = (function(b){ return function(){ optTap(b); }; })(bs[n]);
      }
    }
  }

  function orderTap(btn){
    var v = parseInt(btn.getAttribute('data-v'), 10);
    if(orderPicked.indexOf(v) >= 0) return;
    var expect = orderExp[orderPicked.length];
    if(v === expect){
      sfxClick();
      orderPicked.push(v);
      btn.classList.add('picked');
      var fb = document.getElementById('order-fb');
      if(fb) fb.textContent = '已点：' + orderPicked.join(' → ');
      if(orderPicked.length === q.nums.length){
        if(firstTry) stars++;
        firstTry = true;
        sfxRight(); confetti(14);
        setTimeout(next, 550);
      }
    } else {
      sfxWrong(); wrong++; firstTry = false;
      btn.classList.add('wrong');
      setTimeout(function(){
        btn.classList.remove('wrong');
        orderPicked = [];
        var fb2 = document.getElementById('order-fb');
        if(fb2) fb2.textContent = '哎呀，顺序不对，重新来！';
        var all = el.querySelectorAll('.order-num');
        for(var i = 0; i < all.length; i++) all[i].classList.remove('picked');
      }, 620);
    }
  }

  function optTap(btn){
    if(btn.getAttribute('data-lock')) return;
    if(btn.getAttribute('data-ok') === '1'){
      if(firstTry) stars++;
      firstTry = true;
      sfxRight(); confetti(12);
      btn.classList.add('correct');
      var bs = el.querySelectorAll('.game-opt');
      for(var i = 0; i < bs.length; i++) bs[i].setAttribute('data-lock', '1');
      setTimeout(next, 600);
    } else {
      wrong++; firstTry = false;
      sfxWrong();
      btn.classList.add('wrong');
      setTimeout(function(){ btn.classList.remove('wrong'); }, 450);
    }
  }

  function next(){
    round++;
    if(round > total){ finish(); }
    else { q = cfg.gen(round); orderPicked = []; orderExp = []; renderQ(); }
  }

  function finish(){
    var finalStars = Math.max(1, Math.min(total, stars - Math.floor(wrong / 2)));
    var starHtml = '';
    for(var i = 0; i < finalStars; i++) starHtml += '<span class="star" style="animation-delay:' + (i * 0.15) + 's">⭐</span>';
    var msg = finalStars >= total - 1 ? '太棒了，你是小天才！'
            : finalStars >= Math.ceil(total / 2) ? '很不错，继续加油！'
            : '再玩一次会更棒哦！';
    var doneBtn = isDone('dailyGame')
      ? '<button class="btn done" disabled>✅ 今日游戏已打卡</button>'
      : '<button class="btn pink" onclick="App.finishGame()">⭐ 完成打卡</button>';
    el.innerHTML = '<div class="game-shell game-result">' +
      '<h2>' + cfg.emoji + ' 游戏完成！</h2>' +
      '<div style="font-size:22px;font-weight:800;margin:8px 0">获得 ' + starHtml + '</div>' +
      '<div class="sub" style="margin-bottom:16px">' + msg + '</div>' +
      doneBtn +
      '<button class="btn small gray" style="margin-left:10px" onclick="App.replayGame()">🔄 再玩一次</button>' +
    '</div>';
  }

  renderQ();
}
App.finishGame = function(){
  App.grant('dailyGame');
  toast('🎯 今日小游戏完成！');
  /* 把完成界面切换为已打卡状态 */
  var area = document.getElementById('game-area');
  if(area && gameCfg){
    area.innerHTML = '<div class="game-shell game-result">' +
      '<h2>' + gameCfg.emoji + ' 今日游戏已打卡 ✅</h2>' +
      '<div class="sub" style="margin:8px 0 14px">明天再来挑战新的主题吧！</div>' +
      '<button class="btn small gray" onclick="App.replayGame()">🔄 再玩一次</button>' +
    '</div>';
  }
};
App.replayGame = function(){ renderGame(); };

/* 打卡后定向刷新数学页（不重置进行中的小游戏） */
App.mathRefresh = function(){
  var s = document.getElementById('check-sense');
  if(s) s.innerHTML = checkBtnHTML('sense');
  var th = document.getElementById('check-think');
  if(th) th.innerHTML = checkBtnHTML('think');
  renderCalc();
};

/* ---------- 各主题出题 ---------- */
function genNumberSense(){
  var n = rand(3, 10);
  var dots = '';
  for(var i = 0; i < n; i++) dots += '🍓';
  var optsN = uniqNums([n, n + 1, n - 1], 3, 1, 10);
  var opts = [];
  for(var j = 0; j < optsN.length; j++) opts.push({ t: optsN[j], ok: optsN[j] === n });
  opts = shuffle(opts);
  return { html: '<div class="game-dots">' + dots + '</div><div class="sub">数一数，一共有几个草莓？</div>', opts: opts };
}
function genOrder(){
  var nums = [];
  while(nums.length < 4){
    var v = rand(1, 20);
    if(nums.indexOf(v) < 0) nums.push(v);
  }
  var exp = nums.slice().sort(function(a, b){ return a - b; });
  return { html: '把下面的数字按 <b>从小到大</b> 点一遍！', nums: shuffle(nums.slice()), exp: exp };
}
var PLANE_SHAPES = [
  { name:'圆形',   svg:'<circle cx="50" cy="50" r="42" fill="#F58FA8" stroke="#E06488" stroke-width="4"/>' },
  { name:'正方形', svg:'<rect x="8" y="8" width="84" height="84" rx="6" fill="#63B76C" stroke="#43914C" stroke-width="4"/>' },
  { name:'三角形', svg:'<polygon points="50,6 94,92 6,92" fill="#F5B83D" stroke="#D99A1C" stroke-width="4"/>' },
  { name:'长方形', svg:'<rect x="4" y="22" width="92" height="56" rx="6" fill="#4A90D9" stroke="#2F6FB8" stroke-width="4"/>' },
  { name:'菱形',   svg:'<polygon points="50,6 94,50 50,94 6,50" fill="#8E6BCF" stroke="#6E4BB0" stroke-width="4"/>' },
  { name:'星形',   svg:'<polygon points="50,4 60,36 94,36 66,56 77,88 50,68 23,88 34,56 6,36 40,36" fill="#E8644B" stroke="#C74A33" stroke-width="3"/>' },
  { name:'心形',   svg:'<path d="M50 88 C 20 62 10 40 24 28 C 36 18 46 26 50 34 C 54 26 64 18 76 28 C 90 40 80 62 50 88 Z" fill="#F58FA8" stroke="#E06488" stroke-width="4"/>' },
  { name:'椭圆形', svg:'<ellipse cx="50" cy="50" rx="44" ry="26" fill="#F5B83D" stroke="#D99A1C" stroke-width="4"/>' }
];
function shapeSVG(svg){ return '<svg viewBox="0 0 100 100" width="108" height="108">' + svg + '</svg>'; }
function genPlane(){
  var idx = rand(0, PLANE_SHAPES.length - 1);
  var s = PLANE_SHAPES[idx];
  var names = PLANE_SHAPES.map(function(x){ return x.name; });
  var opts = uniqNums([idx, rand(0, names.length - 1), rand(0, names.length - 1)], 3, 0, names.length - 1).map(function(n){
    return { t: names[n], ok: n === idx };
  });
  return { html: '<div class="game-shape">' + shapeSVG(s.svg) + '</div><div class="sub">这是什么图形？</div>', opts: shuffle(opts) };
}
var SOLID_SHAPES = [
  { name:'正方体', svg:'<g stroke="#2F6FB8" stroke-width="3"><polygon points="20,32 50,20 80,32 80,72 50,84 20,72" fill="#D9EFFF"/><polygon points="20,32 50,20 50,60 20,72" fill="#B6DFFF"/><polygon points="50,20 80,32 80,72 50,60" fill="#63B76C"/></g>' },
  { name:'球体',   svg:'<circle cx="50" cy="50" r="40" fill="#F58FA8" stroke="#E06488" stroke-width="3"/><ellipse cx="38" cy="38" rx="14" ry="9" fill="#FFD0DE" opacity="0.85"/>' },
  { name:'圆柱体', svg:'<ellipse cx="50" cy="28" rx="32" ry="12" fill="#63B76C" stroke="#43914C" stroke-width="3"/><rect x="18" y="28" width="64" height="40" fill="#B6E8C4"/><path d="M18 68 a32 12 0 0 0 64 0" fill="#63B76C" stroke="#43914C" stroke-width="3"/>' },
  { name:'圆锥体', svg:'<polygon points="50,8 84,72 16,72" fill="#F5B83D" stroke="#D99A1C" stroke-width="3"/><path d="M16 72 a34 12 0 0 0 68 0 Z" fill="#F5B83D" stroke="#D99A1C" stroke-width="3"/><ellipse cx="50" cy="72" rx="34" ry="12" fill="none" stroke="#D99A1C" stroke-width="3"/>' },
  { name:'三棱锥', svg:'<polygon points="50,10 88,60 12,60" fill="#8E6BCF" stroke="#6E4BB0" stroke-width="3"/><polygon points="50,10 88,60 50,78" fill="#CBB3F5" stroke="#6E4BB0" stroke-width="3"/><polygon points="50,10 12,60 50,78" fill="#A176E0" stroke="#6E4BB0" stroke-width="3"/>' }
];
function genSolid(){
  var idx = rand(0, SOLID_SHAPES.length - 1);
  var s = SOLID_SHAPES[idx];
  var names = SOLID_SHAPES.map(function(x){ return x.name; });
  var opts = uniqNums([idx, rand(0, names.length - 1), rand(0, names.length - 1)], 3, 0, names.length - 1).map(function(n){
    return { t: names[n], ok: n === idx };
  });
  return { html: '<div class="game-shape">' + shapeSVG(s.svg) + '</div><div class="sub">这是什么立体图形？</div>', opts: shuffle(opts) };
}
var LOGIC_EMOJI = ['🍎','🍌','🍇','🐱','🐶','🐰','🔴','🔵','🟡','⭐','🌙','☀️'];
function genLogic(){
  var kind = rand(0, 2);
  var A = LOGIC_EMOJI[rand(0, LOGIC_EMOJI.length - 1)];
  var B = LOGIC_EMOJI[rand(0, LOGIC_EMOJI.length - 1)];
  var C = LOGIC_EMOJI[rand(0, LOGIC_EMOJI.length - 1)];
  while(B === A) B = LOGIC_EMOJI[rand(0, LOGIC_EMOJI.length - 1)];
  while(C === A || C === B) C = LOGIC_EMOJI[rand(0, LOGIC_EMOJI.length - 1)];
  var seq = [], ans;
  if(kind === 0){ seq = [A,B,A,B]; ans = A; }
  else if(kind === 1){ seq = [A,A,B,B]; ans = A; }
  else { seq = [A,B,C,A,B]; ans = C; }
  seq.push('❓');
  var opts = shuffle([
    { t: A, ok: ans === A },
    { t: B, ok: ans === B },
    { t: C, ok: ans === C }
  ]);
  return { html: '<div class="game-q-inline">' + seq.join('') + '</div><div class="sub">问号处该是哪个图案？</div>', opts: opts };
}
function clockSVG(h, m){
  var hourAng = ((h % 12) * 30 + m * 0.5) * Math.PI / 180;
  var minAng = (m * 6) * Math.PI / 180;
  var hx = 100 + 42 * Math.sin(hourAng), hy = 100 - 42 * Math.cos(hourAng);
  var mx = 100 + 62 * Math.sin(minAng), my = 100 - 62 * Math.cos(minAng);
  return '<svg viewBox="0 0 200 200" width="170" height="170">' +
    '<circle cx="100" cy="100" r="94" fill="#FFF7E0" stroke="#4E342E" stroke-width="6"/>' +
    '<circle cx="100" cy="100" r="4" fill="#4E342E"/>' +
    '<text x="100" y="46" text-anchor="middle" font-size="22" font-weight="bold" fill="#4E342E">12</text>' +
    '<text x="156" y="110" text-anchor="middle" font-size="22" font-weight="bold" fill="#4E342E">3</text>' +
    '<text x="100" y="172" text-anchor="middle" font-size="22" font-weight="bold" fill="#4E342E">6</text>' +
    '<text x="44" y="110" text-anchor="middle" font-size="22" font-weight="bold" fill="#4E342E">9</text>' +
    '<line x1="100" y1="100" x2="' + hx.toFixed(1) + '" y2="' + hy.toFixed(1) + '" stroke="#4E342E" stroke-width="7" stroke-linecap="round"/>' +
    '<line x1="100" y1="100" x2="' + mx.toFixed(1) + '" y2="' + my.toFixed(1) + '" stroke="#E06488" stroke-width="4" stroke-linecap="round"/>' +
  '</svg>';
}
function genClockMoney(){
  /* 钟表与钱币混合出题 */
  if(Math.random() > 0.5){
    var h = rand(1, 12), m = Math.random() > 0.5 ? 0 : 30;
    var label = h + (m ? '点半' : '点');
    var decoys = [];
    while(decoys.length < 2){
      var dh = rand(1, 12), dm = Math.random() > 0.5 ? 0 : 30;
      var dl = dh + (dm ? '点半' : '点');
      if(dl !== label && decoys.indexOf(dl) < 0) decoys.push(dl);
    }
    var opts = shuffle([{ t: label, ok: true }].concat(decoys.map(function(d){ return { t: d, ok: false }; })));
    return { html: '<div class="game-q-inline">' + clockSVG(h, m) + '</div><div class="sub">现在是几点？</div>', opts: opts };
  }
  var n1 = rand(1, 3), n1j = rand(0, 5);
  var coins = '';
  for(var i = 0; i < n1; i++) coins += coinSVG('1元', '#F5B83D');
  for(var j = 0; j < n1j; j++) coins += coinSVG('1角', '#C9B8E8');
  var totalLabel = n1 + '元' + (n1j ? n1j + '角' : '');
  var totalVal = n1 * 10 + n1j;
  var decoys2 = [];
  while(decoys2.length < 2){
    var d1 = rand(1, 3), d1j = rand(0, 5);
    var dv = d1 * 10 + d1j;
    var dl = d1 + '元' + (d1j ? d1j + '角' : '');
    if(dv !== totalVal && decoys2.indexOf(dl) < 0) decoys2.push(dl);
  }
  var opts2 = shuffle([{ t: totalLabel, ok: true }].concat(decoys2.map(function(d){ return { t: d, ok: false }; })));
  return { html: '<div class="game-q-inline" style="font-size:50px">' + coins + '</div><div class="sub">数一数，一共有多少钱？</div>', opts: opts2 };
}
function coinSVG(label, color){
  return '<svg viewBox="0 0 60 60" width="50" height="50">' +
    '<circle cx="30" cy="30" r="26" fill="' + color + '" stroke="#8A5A00" stroke-width="3"/>' +
    '<circle cx="30" cy="30" r="20" fill="none" stroke="#FFF" stroke-width="2" opacity="0.6"/>' +
    '<text x="30" y="38" text-anchor="middle" font-size="17" font-weight="bold" fill="#5B3A00">' + label + '</text>' +
  '</svg>';
}

/* ============================================================
   英语
   ============================================================ */
function flattenWords(){
  var out = [];
  for(var i = 0; i < ENGLISH_WORDS.length; i++){
    for(var j = 0; j < ENGLISH_WORDS[i].items.length; j++){
      out.push(ENGLISH_WORDS[i].items[j]);
    }
  }
  return out;
}
function todayWords(){
  var all = flattenWords();
  var out = [];
  var start = (store.wordDay * 5) % all.length;
  for(var k = 0; k < 5; k++) out.push(all[(start + k) % all.length]);
  return out;
}
pages.english = function(el){
  var readDone = isDone('read'), wordDone = isDone('words');
  var today = todayWords();
  var todayHtml = '';
  for(var i = 0; i < today.length; i++){
    var w = today[i];
    todayHtml += '<div class="word-card" onclick="App.speakEn(\'' + w[0] + '\',\'' + w[1] + '\')">' +
      '<div class="wc-em">' + w[2] + '</div><div class="wc-en">' + w[0] + '</div><div class="wc-cn">' + w[1] + '</div></div>';
  }
  var allHtml = '';
  for(var c = 0; c < ENGLISH_WORDS.length; c++){
    var cat = ENGLISH_WORDS[c];
    allHtml += '<div class="word-cat-title">' + cat.cat + '</div><div class="today-word-grid">';
    for(var j = 0; j < cat.items.length; j++){
      var it = cat.items[j];
      allHtml += '<div class="word-card" onclick="App.speakEn(\'' + it[0] + '\',\'' + it[1] + '\')">' +
        '<div class="wc-em">' + it[2] + '</div><div class="wc-en">' + it[0] + '</div><div class="wc-cn">' + it[1] + '</div></div>';
    }
    allHtml += '</div>';
  }
  el.innerHTML =
    '<h1 class="page-title">🆎 英语天地</h1>' +
    '<div class="page-sub">听一听、读一读，英语真好玩</div>' +
    '<div class="card c-en"><h2>📚 英语阅读</h2>' +
      '<div class="sub" style="margin-bottom:12px">选一本喜欢的英语小书，听一听、读一读</div>' +
      (readDone
        ? '<button class="btn done" disabled>✅ 今日已打卡</button>'
        : '<button class="btn violet" onclick="App.grant(\'read\')">⭐ 阅读打卡</button>') +
    '</div>' +
    '<div class="card c-math"><h2>🔠 今日单词（点击听发音）</h2>' +
      '<div class="today-word-grid">' + todayHtml + '</div>' +
      (wordDone
        ? '<button class="btn done" disabled>✅ 今日单词已打卡</button>'
        : '<button class="btn blue" onclick="App.grant(\'words\')">⭐ 单词都学会啦！</button>') +
    '</div>' +
    '<h2 style="margin:20px 0 4px">📖 单词小银行</h2>' +
    '<div class="sub" style="margin-bottom:8px">点卡片听发音，跟着大声读一读</div>' + allHtml;
};
App.speakEn = function(en, cn){
  Voice.speak(cn + '，' + en + '。', 'en-US');
};

/* ============================================================
   奖励城堡
   ============================================================ */
pages.rewards = function(el){
  var c = store.rewards.cur, t = store.rewards.total;
  var html =
  '<div class="trophy-area">' +
    '<div class="tp-emoji">' + (c.d >= 1 ? '👗' : '🏰') + '</div>' +
    '<div class="tp-title">' + esc(store.settings.name) + ' 的奖励城堡</div>' +
    '<div class="sub" style="margin-top:8px">已拥有：🌸 ' + c.f + ' 朵 · 🪄 ' + c.w + ' 根 · 👗 ' + c.d + ' 条</div>' +
  '</div>' +

  '<div class="card c-gold"><h2>🏆 兑换规则</h2>' +
    '<div class="rule-card"><div class="rc-e">📚</div><div>完成 <b>1</b> 个学习项目</div><div class="rc-arrow">➡️</div><div><span class="rule-num">🌸 +1</span> 小红花</div></div>' +
    '<div class="rule-card"><div class="rc-e">🌸</div><div>收集 <b>10</b> 朵小红花</div><div class="rc-arrow">➡️</div><div><span class="rule-num">🪄 +1</span> 魔法棒</div></div>' +
    '<div class="rule-card"><div class="rc-e">🪄</div><div>收集 <b>10</b> 根魔法棒</div><div class="rc-arrow">➡️</div><div><span class="rule-num">👗 +1</span> 漂亮裙子</div></div>' +
  '</div>' +

  '<div class="card c-pink"><h2>🎁 去兑换</h2>' +
    '<div class="exchange-card">' +
      '<div class="ex-big">🌸 × ' + c.f + ' / 10</div>' +
      '<div class="ex-label">10 朵小红花 = 1 根魔法棒</div>' +
      '<div class="progress-bar" style="margin:8px auto;max-width:260px"><div class="progress-fill" style="width:' + Math.min(100, c.f / 10 * 100) + '%"></div></div>' +
      '<div style="margin-top:12px">' +
        (c.f >= 10
          ? '<button class="btn gold" onclick="App.exchangeFlower()">🌸 兑换 1 根魔法棒！</button>'
          : '<div class="ex-rate">还差 ' + (10 - c.f) + ' 朵小红花</div>') +
      '</div>' +
    '</div>' +
    '<div class="exchange-card">' +
      '<div class="ex-big">🪄 × ' + c.w + ' / 10</div>' +
      '<div class="ex-label">10 根魔法棒 = 1 条漂亮裙子</div>' +
      '<div class="progress-bar" style="margin:8px auto;max-width:260px"><div class="progress-fill" style="width:' + Math.min(100, c.w / 10 * 100) + '%"></div></div>' +
      '<div style="margin-top:12px">' +
        (c.w >= 10
          ? '<button class="btn pink" onclick="App.exchangeWand()">🪄 兑换 1 条裙子！</button>'
          : '<div class="ex-rate">还差 ' + (10 - c.w) + ' 根魔法棒</div>') +
      '</div>' +
    '</div>' +
  '</div>' +

  '<div class="card c-math"><h2>📊 累计成就</h2>' +
    '<div class="reward-row" style="margin-bottom:0">' +
      '<div class="reward-card rc-flower"><div class="rc-emoji">🌸</div><div class="rc-num">' + t.f + '</div><div class="rc-label">累计小红花</div></div>' +
      '<div class="reward-card rc-wand"><div class="rc-emoji">🪄</div><div class="rc-num">' + t.w + '</div><div class="rc-label">累计魔法棒</div></div>' +
      '<div class="reward-card rc-dress"><div class="rc-emoji">👗</div><div class="rc-num">' + t.d + '</div><div class="rc-label">累计裙子</div></div>' +
    '</div>' +
  '</div>' +

  '<div class="parent-zone"><details><summary>🧑‍🤝‍🧑 家长设置区</summary>' +
    '<div class="pz-row">孩子名字：<input type="text" id="pz-name" value="' + esc(store.settings.name) + '" maxlength="8"> <button class="btn small green" onclick="App.saveName()">保存</button></div>' +
    '<div class="pz-row">🎨 主题外观：' +
      '<button class="theme-btn" style="' + (store.settings.theme !== 'elsa' ? 'border-color:var(--gold);background:rgba(245,184,61,.18)' : '') + '" onclick="App.switchTheme(\'paper\')">🌺 暖纸绘本</button>' +
      '<button class="theme-btn" style="' + (store.settings.theme === 'elsa' ? 'border-color:var(--blue);background:rgba(91,200,255,.18)' : '') + '" onclick="App.switchTheme(\'elsa\')">❄️ 冰雪奇缘（艾莎）</button>' +
    '</div>' +
    '<div class="pz-row">🖼️ 自定义背景图：<span class="bg-tip">上传后卡片自动变毛玻璃半透明</span>' +
      '<div class="bg-manage-row">' +
        (store.settings.bgImage
          ? '<img class="bg-preview" src="' + store.settings.bgImage + '" alt="当前背景">' +
            '<button class="btn small gray" onclick="App.clearBg()">恢复默认</button>'
          : '') +
        '<label class="theme-btn" style="cursor:pointer">' +
          (store.settings.bgImage ? '🔄 换一张' : '📤 上传图片') +
          '<input type="file" accept="image/*" style="display:none" onchange="App.uploadBg(this)">' +
        '</label>' +
      '</div>' +
    '</div>' +
    '<div class="pz-row">👸 首页形象图：<span class="bg-tip">换成艾莎立绘，放首页顶部（PNG 透明底最好）</span>' +
      '<div class="bg-manage-row">' +
        (store.settings.heroImage
          ? '<img class="bg-preview" src="' + store.settings.heroImage + '" alt="当前形象">' +
            '<button class="btn small gray" onclick="App.clearHero()">移除</button>'
          : '') +
        '<label class="theme-btn" style="cursor:pointer">' +
          (store.settings.heroImage ? '🔄 换一张' : '📤 上传形象图') +
          '<input type="file" accept="image/*" style="display:none" onchange="App.uploadHero(this)">' +
        '</label>' +
      '</div>' +
    '</div>' +
    '<div class="pz-row">💾 数据备份：<span class="bg-tip">换设备、换浏览器或清缓存前先导出一次</span>' +
      '<div class="bg-manage-row">' +
        '<button class="btn small green" onclick="App.exportData()">📤 导出备份</button>' +
        '<label class="theme-btn" style="cursor:pointer">📥 导入备份' +
          '<input type="file" accept=".json,application/json" style="display:none" onchange="App.importData(this)">' +
        '</label>' +
      '</div>' +
    '</div>' +
    '<div class="pz-row">朗读语速：<input type="range" id="pz-rate" min="0.5" max="1.4" step="0.05" value="' + (store.settings.rate || 0.85) + '" oninput="App.previewRate()" style="width:160px;vertical-align:middle"> <span id="pz-rate-v">' + (store.settings.rate || 0.85).toFixed(2) + '</span></div>' +
    '<div class="pz-row">提示音：<button class="btn small ' + (store.settings.muted ? 'gray' : 'green') + '" onclick="App.toggleMute()">' + (store.settings.muted ? '🔇 已静音' : '🔊 已开启') + '</button>' +
    '<button class="btn small gray" onclick="App.resetAll()">🗑️ 重置全部数据</button></div>' +
    '<div class="pz-row">声音自检：<button class="btn small violet" onclick="App.voiceCheck()">🔍 检查为什么没声音</button></div>' +
    '<div style="margin-top:10px"><button class="btn violet block" onclick="App.openVoice()">🔊 挑选可爱的音色（共5个）</button></div>' +
    '<div class="sub" style="margin-top:8px">重置会清空所有打卡与奖励，请谨慎操作。</div>' +
  '</details></div>';

  el.innerHTML = html;
};
App.exchangeFlower = function(){
  if(store.rewards.cur.f < 10){ toast('小红花还不够哦，加油！'); return; }
  store.rewards.cur.f -= 10; store.rewards.cur.w += 1; store.rewards.total.w += 1;
  saveStore(); sfxFanfare(); confetti(140);
  showModal('<div class="m-emoji">🪄</div><div class="m-title">兑换成功！</div>' +
    '<div class="m-convert">🌸 10 朵小红花 → 🪄 1 根魔法棒</div>' +
    '<div class="m-text">太棒了，魔法棒是你的啦！</div>');
  render();
};
App.exchangeWand = function(){
  if(store.rewards.cur.w < 10){ toast('魔法棒还不够哦，加油！'); return; }
  store.rewards.cur.w -= 10; store.rewards.cur.d += 1; store.rewards.total.d += 1;
  saveStore(); sfxFanfare(); confetti(160);
  showModal('<div class="m-emoji">👗</div><div class="m-title">兑换成功！</div>' +
    '<div class="m-convert">🪄 10 根魔法棒 → 👗 1 条漂亮裙子</div>' +
    '<div class="m-text">穿上漂亮裙子，去做最闪亮的小公主吧！</div>');
  render();
};

/* ============================================================
   音色选择弹窗（精选 5 个儿童友好音色）
   ============================================================ */
function voiceRowHTML(lang){
  var zh = lang === 'zh';
  var curated = Voice.kids(lang);
  var ms = Voice.msFallback(lang);
  var current = zh ? store.settings.zhVoice : store.settings.enVoice;
  var list = curated.length ? curated : ms;
  if(!list.length){
    return '<div class="sub" style="padding:8px">当前浏览器还没有可用的' + (zh ? '中文' : '英文') + '音色。</div>';
  }
  var html = '';
  /* 兜底提示：本机只有微软音色 */
  if(!curated.length){
    html += '<div style="margin:6px 0 10px;padding:9px 11px;background:#FFF6E5;border-radius:12px;font-size:13px;line-height:1.7">' +
      '⚠️ 这台设备只有微软音色，已自动启用<b>兜底音色</b>保证能发声。<br>' +
      '之后用<b>安卓平板 Chrome</b> 或 <b>iPad/iPhone Safari</b> 打开，会自动换成更自然的谷歌/苹果音色。</div>';
  }
  for(var i = 0; i < list.length; i++){
    var item = list[i];
    var on = current === item.uri;
    html += '<div class="voice-row' + (on ? ' on' : '') + '">' +
      '<span style="font-size:20px">' + item.emoji + '</span>' +
      '<span style="flex:1;font-weight:800">' + item.label + '</span>' +
      '<span class="sub" style="font-size:11px">' + (curated.length ? '⭐ 精选' : '💻 兜底') + '</span>' +
      '<button class="btn small gold" onclick="App.previewVoice(\'' + lang + '\',\'' + esc(item.uri) + '\')">试听</button>' +
      '<button class="btn small ' + (on ? 'done' : 'green') + '" onclick="App.chooseVoice(\'' + lang + '\',\'' + esc(item.uri) + '\')">' + (on ? '✓ 使用中' : '选用') + '</button>' +
    '</div>';
  }
  return html;
}
/* 火山引擎音色下拉（含自定义选项） */
function volcSelectHTML(lang, cur){
  var list = Voice.volcVoices(lang);
  var html = '';
  for(var i = 0; i < list.length; i++){
    var v = list[i];
    html += '<option value="' + v.voice + '"' + (cur === v.voice ? ' selected' : '') + '>' + v.emoji + ' ' + v.label + '</option>';
  }
  var isCustom = cur && !list.some(function(x){ return x.voice === cur; });
  html += '<option value="__custom__"' + (isCustom ? ' selected' : '') + '>✏️ 自定义音色ID…</option>';
  return html;
}

App.openVoice = function(){
  Voice.refresh();
  var zhList = Voice.kids('zh');
  var enList = Voice.kids('en');
  var hint = '';
  if(!Voice.supported() && store.settings.volcMode !== 'volcano'){
    hint = '⚠️ 当前浏览器不支持系统语音朗读，建议开启下方「火山引擎云音色」。';
  } else if(!zhList.length && !enList.length){
    hint = '💡 本机只有微软音色，系统音色已兜底可用。想听更可爱的声音，可以开启下方「火山引擎云音色」，或用安卓平板/苹果设备打开。';
  }
  var s = store.settings;
  var volcanoHtml =
    '<div class="voice-group" style="margin-top:16px;padding-top:12px;border-top:2px dashed #E5D8C4">' +
      '<h4>☁️ 火山引擎免费云音色（字节跳动）</h4>' +
      '<div style="display:flex;gap:10px;margin:8px 0">' +
        '<button class="btn small ' + (s.volcMode !== 'volcano' ? 'green' : 'done') + '" onclick="App.volcMode(\'system\')">🎧 系统音色</button>' +
        '<button class="btn small ' + (s.volcMode === 'volcano' ? 'blue' : 'gray') + '" onclick="App.volcMode(\'volcano\')">☁️ 火山引擎</button>' +
      '</div>' +
      '<div class="pz-row">代理地址：<input type="text" id="v-volcProxy" value="' + esc(s.volcProxy) + '" placeholder="http://192.168.1.5:8100" style="flex:1;min-width:180px" onchange="App.volcInput(\'volcProxy\')">' +
        '<button class="btn small gold" onclick="App.volcTest()">🔌 测试</button></div>' +
      '<div class="sub" id="v-volcStatus" style="margin:2px 0 8px;min-height:18px"></div>' +
      '<div class="pz-row">中文音色：<select id="v-sel-zh" style="flex:1;min-width:170px" onchange="App.volcSelect(\'zh\')">' + volcSelectHTML('zh', s.volcZhVoice) + '</select></div>' +
      '<div class="pz-row">音色ID：<input type="text" id="v-volcZhVoice" value="' + esc(s.volcZhVoice) + '" style="flex:1;min-width:150px" onchange="App.volcInput(\'volcZhVoice\')"></div>' +
      '<div class="pz-row">集群：<input type="text" id="v-volcZhCluster" value="' + esc(s.volcZhCluster) + '" placeholder="volcano_tts" style="flex:1;min-width:120px" onchange="App.volcInput(\'volcZhCluster\')"></div>' +
      '<div class="pz-row">英文音色：<select id="v-sel-en" style="flex:1;min-width:170px" onchange="App.volcSelect(\'en\')">' + volcSelectHTML('en', s.volcEnVoice) + '</select></div>' +
      '<div class="pz-row">音色ID：<input type="text" id="v-volcEnVoice" value="' + esc(s.volcEnVoice) + '" style="flex:1;min-width:150px" onchange="App.volcInput(\'volcEnVoice\')"></div>' +
      '<div class="pz-row">集群：<input type="text" id="v-volcEnCluster" value="' + esc(s.volcEnCluster) + '" placeholder="volcano_tts" style="flex:1;min-width:120px" onchange="App.volcInput(\'volcEnCluster\')"></div>' +
      '<div class="sub" style="font-size:12px;line-height:1.8">' +
        '① 在电脑上运行代理：<b>node tts-proxy.js</b>（需先在火山引擎控制台开通「语音合成」试用并填写 AppID/Token）<br>' +
        '② 平板/手机与电脑连同一WiFi，代理地址填电脑的局域网IP（代理启动时会打印）<br>' +
        '③ 点「测试」验证，通了之后朗读会自动走云音色；云音色不可用时自动退回系统音色</div>' +
    '</div>';

  showModal(
    '<div class="m-emoji">🔊</div>' +
    '<div class="m-title">挑选可爱的音色</div>' +
    '<div class="m-text" style="text-align:left">' +
      '<div class="voice-group"><h4>🌸 系统中文音色（最多5个）</h4>' + voiceRowHTML('zh') + '</div>' +
      '<div class="voice-group"><h4>🌍 系统英文音色（最多5个）</h4>' + voiceRowHTML('en') + '</div>' +
      (hint ? '<div style="margin-top:8px;padding:10px;background:#FFF6E5;border-radius:12px;font-size:13px">' + hint + '</div>' : '') +
      volcanoHtml +
      '<div class="pz-row">语速：<input type="range" id="m-rate" min="0.5" max="1.4" step="0.05" value="' + (store.settings.rate || 0.85) + '" oninput="App.mRate()" style="width:140px;vertical-align:middle"> <span id="m-rate-v">' + (store.settings.rate || 0.85).toFixed(2) + '</span></div>' +
    '</div>',
    '完成'
  );
};
App.volcMode = function(mode){
  store.settings.volcMode = mode; saveStore(); sfxClick(); App.openVoice();
};
App.volcInput = function(prop){
  var el = document.getElementById('v-' + prop);
  if(el){ store.settings[prop] = el.value.trim(); saveStore(); }
};
App.volcSelect = function(lang){
  var sel = document.getElementById('v-sel-' + lang);
  if(!sel) return;
  var list = Voice.volcVoices(lang);
  var found = null;
  for(var i = 0; i < list.length; i++){
    if(list[i].voice === sel.value){ found = list[i]; break; }
  }
  if(!found) return;   /* 自定义时只改ID/集群输入框 */
  var pre = lang === 'zh' ? 'volcZh' : 'volcEn';
  store.settings[pre + 'Voice'] = found.voice;
  store.settings[pre + 'Cluster'] = found.cluster;
  saveStore();
  var vi = document.getElementById('v-' + pre + 'Voice');
  var ci = document.getElementById('v-' + pre + 'Cluster');
  if(vi) vi.value = found.voice;
  if(ci) ci.value = found.cluster;
  sfxClick();
};
App.volcTest = function(){
  App.volcInput('volcProxy');
  var st = document.getElementById('v-volcStatus');
  if(st) st.innerHTML = '⏳ 测试中，请稍候…';
  Voice.volcTest().then(function(r){
    if(st) st.innerHTML = r.msg;
    if(r.ok){ sfxRight(); confetti(20); }
  });
};
App.previewVoice = function(lang, uri){
  if(lang === 'zh'){ store.settings.zhVoice = uri; } else { store.settings.enVoice = uri; }
  saveStore();
  Voice.speak(Voice.previewText(lang), lang === 'zh' ? 'zh-CN' : 'en-US');
};
App.chooseVoice = function(lang, uri){
  if(lang === 'zh'){ store.settings.zhVoice = uri; } else { store.settings.enVoice = uri; }
  saveStore();
  sfxClick();
  App.openVoice();
};
App.mRate = function(){
  var r = document.getElementById('m-rate');
  var v = document.getElementById('m-rate-v');
  store.settings.rate = parseFloat(r.value) || 0.85;
  if(v) v.textContent = store.settings.rate.toFixed(2);
  saveStore();
};
App.onVoicesChanged = function(){
  /* 音色异步加载完成：若声音弹窗打开则刷新列表 */
  var root = document.getElementById('modal-root');
  if(root && root.innerHTML && root.innerHTML.indexOf('挑选可爱的音色') >= 0){
    App.openVoice();
  }
};

/* ============================================================
   家长设置 & 杂项
   ============================================================ */
App.saveName = function(){
  var inp = document.getElementById('pz-name');
  if(inp){ store.settings.name = inp.value.trim() || '槿儿'; saveStore(); toast('✅ 名字已保存'); render(); }
};
App.previewRate = function(){
  var r = document.getElementById('pz-rate');
  var rv = document.getElementById('pz-rate-v');
  if(r && rv) rv.textContent = (parseFloat(r.value) || 0.85).toFixed(2);
  store.settings.rate = parseFloat(r.value) || 0.85;
  saveStore();
};
App.toggleMute = function(){
  store.settings.muted = !store.settings.muted;
  saveStore(); render();
  toast(store.settings.muted ? '🔇 声音全关（朗读和音效都没了）' : '🔊 声音已开启');
};

/* 声音自检：把"为什么没声音"一次性说清楚，家长照着改就行 */
App.voiceCheck = function(){
  if(typeof Voice === 'undefined' || !Voice.diag){ toast('语音模块没加载'); return; }
  Voice.refresh();
  var d = Voice.diag();
  var lines = [];
  lines.push('浏览器支持朗读：' + (d.supported ? '✅ 支持' : '❌ 不支持（换个浏览器，比如 Chrome）'));
  lines.push('静音开关：' + (d.muted ? '🔇 开着（这一项就会导致完全没声音）' : '🔊 正常'));
  lines.push('音色来源：' + (d.mode === 'volcano'
    ? '火山云音色' + (d.volcUsable ? '（代理地址可连）' : '（代理在这台设备上连不通，已自动改用系统音色）')
    : '系统自带音色'));
  lines.push('系统音色：共 ' + d.total + ' 个，其中中文 ' + d.zhTotal + ' 个');
  lines.push('当前选用：' + d.picked);
  lines.push('语速：' + d.rate);
  if(d.voices.length) lines.push('中文音色：' + d.voices.join('；'));
  lines.push('设备标识：' + d.ua);

  showModal(
    '<div class="m-emoji">🔍</div>' +
    '<div class="m-title">声音自检</div>' +
    '<div class="m-text" style="text-align:left">' +
      '<div id="diag-result" style="margin:6px 0 10px;font-weight:800">⏳ 正在试播一句…</div>' +
      '<div style="font-size:13px;line-height:1.9;white-space:pre-wrap;word-break:break-all;user-select:text;background:#F7FBFF;border:1px solid #DDEBF7;border-radius:12px;padding:10px">' + esc(lines.join('\n')) + '</div>' +
      '<div class="sub" style="margin-top:10px">如果这里显示"没有发声"，按提示去系统设置装一个中文语音引擎（小米：设置 → 更多设置 → 无障碍 → 文字转语音）。</div>' +
    '</div>',
    '知道了'
  );

  Voice.speak('声音测试，一二三四五。', 'zh-CN');
  setTimeout(function(){
    var box = document.getElementById('diag-result');
    if(!box) return;
    var speaking = false;
    try{ speaking = !!(window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)); }catch(e){}
    box.textContent = speaking
      ? '✅ 正在发声，朗读链路是通的'
      : (d.muted ? '🔇 没发声，原因就是「静音」开着' : '❌ 没有发声，看下面哪一项不对');
  }, 1300);
};
App.resetAll = function(){
  if(confirm('确定要清空所有打卡记录和奖励吗？此操作不可恢复！')){
    localStorage.removeItem(STORE_KEY);
    location.reload();
  }
};
App.toggleSide = function(){
  document.body.classList.toggle('side-open');
};
/* 点击主区域自动收起侧边栏（窄屏） */
document.addEventListener('click', function(e){
  if(window.innerWidth <= 760 && document.body.classList.contains('side-open')){
    if(e.target && e.target.closest && !e.target.closest('#sidebar') && !e.target.closest('.burger')){
      document.body.classList.remove('side-open');
    }
  }
});

/* ---------- 启动 ---------- */
/* 注意：定时器句柄必须在启动调用 applyTheme() 之前完成初始化。
   否则 startSnow() 拿到的 id 会被下面的赋值覆盖成 null，
   stopSnow() 就永远清不掉，每切换一次主题就多一个永久定时器。 */
var snowTimer = null;

loadStore();
applyTheme(store.settings.theme || 'paper');
renderNav();
render();

/* ============================================================
   主题切换（暖纸绘本 / 冰雪奇缘）
   ============================================================ */
var THEMES = [
  { id: 'paper', label: '暖纸绘本', icon: '🌺', desc: '奶油纸底 · 糖果贴纸' },
  { id: 'elsa',  label: '冰雪奇缘', icon: '❄️', desc: '艾莎公主 · 冰晶玻璃' }
];
function applyTheme(id){
  if(id === 'elsa'){
    document.body.classList.add('theme-elsa');
    startSnow();
  } else {
    document.body.classList.remove('theme-elsa');
    stopSnow();
  }
  /* 状态栏配色跟着主题走（iPad 加到主屏幕后看得到） */
  var tc = document.getElementById('theme-color');
  if(tc) tc.setAttribute('content', id === 'elsa' ? '#BFE3FF' : '#FAF3E6');
}
App.switchTheme = function(id){
  store.settings.theme = (id === 'elsa') ? 'elsa' : 'paper';
  saveStore();
  applyTheme(store.settings.theme);
  sfxClick();
  toast(store.settings.theme === 'elsa' ? '❄️ 艾莎公主的冰雪宫殿来啦！' : '🌺 回到暖纸绘本世界啦！');
  render();
};
App.cycleTheme = function(){
  var cur = store.settings.theme === 'elsa' ? 'elsa' : 'paper';
  App.switchTheme(cur === 'elsa' ? 'paper' : 'elsa');
};

/* ---------- 飘雪动画（艾莎主题专属） ---------- */
/* snowTimer 已在文件顶部（启动之前）声明，此处不能再赋 null */
function startSnow(){
  if(snowTimer) return;
  /* 系统里开了"减少动态效果"就不飘雪，尊重设置 */
  try{
    if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  }catch(e){}
  var symbols = ['❄', '❅', '❆', '✦', '•'];
  function spawn(){
    if(!(store.settings.theme === 'elsa')) return;
    if(document.hidden) return;                  /* 切到后台不生成，省电 */
    var root = document.getElementById('confetti-root');
    if(!root) return;
    /* 同屏最多 12 片：原来每秒 1.4 片、每片飘 9~19 秒，
       稳态二十来个带动画的浮层，平板上会一直重绘、发热掉帧 */
    if(root.querySelectorAll('.snowflake-float').length >= 12) return;
    var f = document.createElement('span');
    f.className = 'snowflake-float';
    f.textContent = symbols[Math.floor(Math.random() * symbols.length)];
    var size = 8 + Math.random() * 16;
    f.style.left = (Math.random() * 100) + 'vw';
    f.style.fontSize = size + 'px';
    f.style.setProperty('--sway', (Math.random() * 120 - 60) + 'px');
    var dur = 9 + Math.random() * 10;
    f.style.animationDuration = dur + 's';
    root.appendChild(f);
    setTimeout(function(){ if(f.parentNode) f.parentNode.removeChild(f); }, dur * 1000 + 500);
  }
  for(var i = 0; i < 5; i++) setTimeout(spawn, i * 600);
  snowTimer = setInterval(spawn, 2600);
}
function stopSnow(){
  if(snowTimer){ clearInterval(snowTimer); snowTimer = null; }
  var root = document.getElementById('confetti-root');
  if(root){
    var flakes = root.querySelectorAll('.snowflake-float');
    for(var i = 0; i < flakes.length; i++) flakes[i].remove();
  }
}

/* ============================================================
   自定义背景图（上传 → 压缩 → 存储 → 毛玻璃呈现）
   ============================================================ */
function ensureBgLayer(){
  var layer = document.getElementById('bg-layer');
  if(!layer){
    layer = document.createElement('div');
    layer.id = 'bg-layer';
    layer.innerHTML = '<img alt="">';
    document.body.insertBefore(layer, document.body.firstChild);
  }
  return layer;
}
function applyBgImage(dataUrl){
  if(dataUrl){
    ensureBgLayer().querySelector('img').src = dataUrl;
    document.body.classList.add('custom-bg');
  } else {
    document.body.classList.remove('custom-bg');
    var l = document.getElementById('bg-layer');
    if(l) l.querySelector('img').src = '';
  }
}
/* 自动去除白底/浅色背景：将接近白色的像素变为透明，边缘柔和过渡 */
function removeWhiteBg(img){
  var canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  var ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  var data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  var d = data.data;
  var w = canvas.width, h = canvas.height;
  
  // 采样判断是否需要去背景（四角+边缘中间点）
  var samplePoints = [];
  var edgeStep = Math.max(1, Math.floor(Math.min(w, h) / 20));
  // 四角
  samplePoints.push([0,0],[w-1,0],[0,h-1],[w-1,h-1]);
  // 四边中间
  for(var e = edgeStep; e < w; e += edgeStep){
    samplePoints.push([e, 0], [e, h-1], [0, e], [w-1, e]);
  }
  
  var brightCount = 0;
  var totalSampled = samplePoints.length;
  for(var s = 0; s < samplePoints.length; s++){
    var sx = Math.min(w-1, Math.max(0, samplePoints[s][0]));
    var sy = Math.min(h-1, Math.max(0, samplePoints[s][1]));
    var idx = (sy * w + sx) * 4;
    var br = d[idx], bg = d[idx+1], bb = d[idx+2];
    // 更宽泛的浅色检测：亮度 > 220 且饱和度低
    var maxC = Math.max(br, bg, bb), minC = Math.min(br, bg, bb);
    var brightness = (br + bg + bb) / 3;
    var saturation = maxC - minC;
    if(brightness > 220 && saturation < 50) brightCount++;
  }
  
  // 如果超过 40% 的采样点是浅色，执行去背景
  if(brightCount / totalSampled < 0.4) return canvas;
  
  // 执行强力去白底：分两级处理
  var hardThreshold = 235;   // 绝对白色：直接变透明
  var softThreshold = 215;   // 近白色：渐变透明
  var saturationLimit = 55;  // 饱和度限制（越低越像背景）
  
  for(var i = 0; i < d.length; i += 4){
    var r = d[i], g = d[i+1], b = d[i+2], a = d[i+3];
    if(a === 0) continue;
    
    var brightness = (r + g + b) / 3;
    var maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    var saturation = maxC - minC;
    
    // 完全白色/极浅灰 → 全透明
    if(brightness > hardThreshold && saturation < saturationLimit){
      d[i+3] = 0;
    }
    // 近白/浅色 → 渐变透明（保留部分边缘细节）
    else if(brightness > softThreshold && saturation < 65){
      var ratio = (brightness - softThreshold) / (hardThreshold - softThreshold);
      ratio = Math.min(1, Math.max(0, ratio));
      d[i+3] = Math.round(a * (1 - ratio));
    }
  }
  
  ctx.putImageData(data, 0, 0);
  return canvas;
}

/* 压缩图片：最长边自适应，PNG 保留透明通道，其他转 JPEG；宠物图自动去白底 */
function compressImage(file, maxSide, quality, removeBg){
  return new Promise(function(resolve, reject){
    if(!/^image\//.test(file.type)) return reject(new Error('请选择图片文件'));
    var reader = new FileReader();
    reader.onload = function(){
      var img = new Image();
      img.onload = function(){
        var w = img.naturalWidth, h = img.naturalHeight;
        var scale = Math.min(1, maxSide / Math.max(w, h));
        var cv = document.createElement('canvas');
        cv.width = Math.round(w * scale);
        cv.height = Math.round(h * scale);
        var ctx = cv.getContext('2d');
        
        // 需要去白底的话先处理原图
        if(removeBg){
          var processed = removeWhiteBg(img);
          // 如果原图被缩放了，需要重新绘制
          if(scale < 1){
            var tmp = document.createElement('canvas');
            tmp.width = cv.width; tmp.height = cv.height;
            tmp.getContext('2d').drawImage(processed, 0, 0, cv.width, cv.height);
            resolve(tmp.toDataURL('image/png'));
          } else {
            resolve(processed.toDataURL('image/png'));
          }
          return;
        }
        
        // 标准流程
        if(/png$/i.test(file.type) || /webp$/i.test(file.type)){
          ctx.clearRect(0, 0, cv.width, cv.height);
        } else {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, cv.width, cv.height);
        }
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        var outType = /png$/i.test(file.type) ? 'image/png' : 'image/jpeg';
        resolve(cv.toDataURL(outType, quality));
      };
      img.onerror = function(){ reject(new Error('图片读取失败')); };
      img.src = reader.result;
    };
    reader.onerror = function(){ reject(new Error('文件读取失败')); };
    reader.readAsDataURL(file);
  });
}
App.uploadBg = function(fileInput){
  var file = fileInput && fileInput.files && fileInput.files[0];
  if(!file) return;
  compressImage(file, 1600, 0.82).then(function(dataUrl){
    store.settings.bgImage = dataUrl;
    saveStore();
    applyBgImage(dataUrl);
    sfxClick();
    toast('🖼️ 背景换好啦，卡片变成毛玻璃！');
    render();
  }).catch(function(e){
    toast('❌ ' + e.message);
  });
};
App.clearBg = function(){
  store.settings.bgImage = null;
  saveStore();
  applyBgImage(null);
  sfxClick();
  toast('已恢复默认背景');
  render();
};
/* ---------- 首页形象图（艾莎立绘） ---------- */
App.uploadHero = function(fileInput){
  var file = fileInput && fileInput.files && fileInput.files[0];
  if(!file) return;
  /* 立绘图不去白底：PNG 透明通道直接保留，最长边 900 足够 2x 屏 */
  compressImage(file, 900, 0.9).then(function(dataUrl){
    store.settings.heroImage = dataUrl;
    saveStore();
    sfxClick();
    toast('👸 首页形象换好啦！');
    render();
  }).catch(function(e){
    toast('❌ ' + e.message);
  });
};
App.clearHero = function(){
  store.settings.heroImage = null;
  saveStore();
  sfxClick();
  toast('已换回独角兽');
  render();
};

/* ---------- 数据备份：导出 / 导入（换设备的第一需求） ---------- */
App.exportData = function(){
  try{
    var raw = localStorage.getItem(STORE_KEY);
    if(!raw){ toast('还没有记录可以备份哦'); return; }
    var d = new Date();
    var pad = function(n){ return (n < 10 ? '0' : '') + n; };
    var stamp = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    var name = '槿儿工作台备份-' + stamp + '.json';
    var blob = new Blob([raw], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 1500);
    toast('📤 已导出：' + name);
  }catch(e){
    toast('导出失败：' + e.message);
  }
};
App.importData = function(fileInput){
  var file = fileInput && fileInput.files && fileInput.files[0];
  if(!file) return;
  var reader = new FileReader();
  reader.onload = function(){
    var data = null;
    try{ data = JSON.parse(reader.result); }catch(e){}
    fileInput.value = '';
    if(!data || !data.settings || !data.rewards){
      toast('这个文件不是备份文件哦');
      return;
    }
    var when = (data.settings && data.settings.name) || '这份备份';
    if(!window.confirm('导入会用「' + when + '」这份备份覆盖这台设备上的记录（打卡、小红花、识字进度都会变）。\n\n确定吗？')) return;
    try{
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      toast('✅ 导入成功，正在刷新…');
      setTimeout(function(){ location.reload(); }, 700);
    }catch(e){
      toast('导入失败：' + e.message);
    }
  };
  reader.onerror = function(){ toast('读取文件失败'); fileInput.value = ''; };
  reader.readAsText(file);
};
/* 启动时应用已保存的背景 */
applyBgImage(store.settings.bgImage || null);

/* ============================================================
   右下角 · 桌面宠物（用户上传图片）
   用户上传宠物图片 → 显示在右下角，点击可互动
   互动：说话 / 跳一跳 / 挥挥手 / 雪花粒子 / 语音
   ============================================================ */
var PET_SAYINGS = [
  '嗨，我是你的小宠物～嗨！',
  '今天也要开开心心哦！💙',
  '槿儿，加油，你最棒啦！',
  '来和我一起学新本领吧！',
  '❄️ 魔法降临，快去学习啦～',
  '坐累了吧？起来动一动！',
  '记住妈妈的话，早点睡觉哦～',
  '你笑一笑，全世界都亮啦！✨'
];

/* 桌面宠物本体 */
function renderPet(){
  var pet = document.getElementById('elsa-pet');
  if(!pet){
    pet = document.createElement('div');
    pet.id = 'elsa-pet';
    pet.className = 'elsa-pet';
    document.body.appendChild(pet);
  }
  var src = store.settings.petImage;
  var bubble = '<div class="ep-bubble" id="pet-bubble"></div>';
  // 工具栏：换图 / 删除（未上传时只有「上传」）
  var tools =
    '<div class="pet-tools">' +
      (src ? '<button class="pet-tool" data-t="change" title="换宠物">📷</button>' +
             '<button class="pet-tool t2" data-t="remove" title="删除宠物">🗑</button>'
           : '<button class="pet-tool tt-hint" data-t="change" title="上传宠物">📷</button>') +
    '</div>';
  var body = src
    ? '<img class="pet-img" id="pet-img" src="' + src + '" alt="我的宠物">'
    : '<div class="pet-hint" id="pet-hint" title="上传桌面宠物"><span class="ph-ico">📷</span></div>';
  pet.innerHTML = bubble + tools + body;
}

/* 上传宠物图片 */
App.uploadPet = function(fileInput){
  var file = fileInput && fileInput.files && fileInput.files[0];
  if(!file) return;
  // 宠物图自动去白底，最长边 600px，保留 PNG 透明
  compressImage(file, 600, 0.85, true).then(function(dataUrl){
    store.settings.petImage = dataUrl;
    saveStore();
    renderPet();
    sfxClick();
    toast('🎀 宠物上传成功，背景已自动去除！');
    render();
  }).catch(function(e){
    toast('❌ ' + e.message);
  });
};
App.removePet = function(){
  store.settings.petImage = null;
  saveStore();
  renderPet();
  sfxClick();
  toast('宠物已删除，可以重新上传哦');
  render();
};

/* 触发「换宠物」文件选择 */
function petChooseImage(){
  var input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.style.display = 'none';
  input.addEventListener('change', function(){
    App.uploadPet(this);
    if(this.parentNode) this.parentNode.removeChild(this);
  });
  document.body.appendChild(input);
  input.click();
}

function initPet(){
  renderPet();
  var pet = document.getElementById('elsa-pet');
  if(!pet) return;
  /* 工具栏点击 */
  pet.addEventListener('click', function(e){
    var t = e.target;
    var action = t && t.getAttribute && t.getAttribute('data-t');
    if(action === 'change'){ e.stopPropagation(); petChooseImage(); return; }
    if(action === 'remove'){ e.stopPropagation(); App.removePet(); return; }
    /* 无图片时点击=上传 */
    if(!store.settings.petImage && !closestTool(e.target)){
      petInteract();  /* 占位状态下仍可给提示 */
      petChooseImage();
      return;
    }
    petInteract();
  });
  /* 自动打招呼（每 22~36 秒提醒一次） */
  var t = setInterval(function(){
    if(!document.getElementById('elsa-pet')){ clearInterval(t); return; }
    if(store.settings.petImage) petShowSay();
  }, 28000);
  /* 开机 2 秒后迎接一下 */
  setTimeout(function(){ if(store.settings.petImage) petShowSay(); }, 2000);
}
function closestTool(node){
  while(node && node !== document){
    if(node.className && String(node.className).indexOf('pet-tool') >= 0) return node;
    node = node.parentNode;
  }
  return null;
}
function petSay(msg){
  var b = document.getElementById('pet-bubble');
  if(!b) return;
  b.textContent = msg;
  var pet = document.getElementById('elsa-pet');
  if(pet) pet.classList.add('pp-talk');
  clearTimeout(petSay._t);
  petSay._t = setTimeout(function(){ if(pet) pet.classList.remove('pp-talk'); }, 3000);
}
function petSparkle(){
  var pet = document.getElementById('elsa-pet');
  if(!pet) return;
  var icons = ['❄','✨','💠','❄','💙'];
  for(var i = 0; i < 8; i++){
    var s = document.createElement('span');
    s.className = 'ep-spark';
    s.textContent = icons[Math.floor(Math.random() * icons.length)];
    var ang = Math.random() * Math.PI * 2;
    var dist = 30 + Math.random() * 55;
    s.style.left = '50%';
    s.style.top = '30%';
    s.style.setProperty('--dx', (Math.cos(ang) * dist) + 'px');
    s.style.setProperty('--dy', (-Math.sin(ang) * dist - 20) + 'px');
    pet.appendChild(s);
    setTimeout(function(node){ if(node && node.parentNode) node.parentNode.removeChild(node); }.bind(null, s), 820);
  }
}
function petInteract(){
  var pet = document.getElementById('elsa-pet');
  if(!pet) return;
  if(typeof Voice !== 'undefined' && Voice.speak) Voice.speak('嗨，我是你的小宠物', 'zh-CN');
  /* 随机动作：说话 / 挥手 / 跳跃 轮流 */
  var r = Math.floor(Math.random() * 4);
  if(r === 0){
    pet.classList.remove('pp-talk','pp-wave','pp-jump');
    petSay(PET_SAYINGS[Math.floor(Math.random() * PET_SAYINGS.length)]);
  } else if(r === 1){
    pet.classList.remove('pp-talk','pp-jump'); void pet.offsetWidth;
    pet.classList.add('pp-wave');
    setTimeout(function(){ pet.classList.remove('pp-wave'); }, 1500);
    petSay('喂喂，我在这里哦～✋');
  } else if(r === 2){
    pet.classList.remove('pp-talk','pp-wave'); void pet.offsetWidth;
    pet.classList.add('pp-jump');
    setTimeout(function(){ pet.classList.remove('pp-jump'); }, 600);
    petSay('跳一跳，真开心！🎉');
  } else {
    petSay('❄️ 魔法雪花飞起来啦！');
  }
  petSparkle();
}
function petShowSay(){
  var pet = document.getElementById('elsa-pet');
  if(!pet) return;
  petSay(PET_SAYINGS[Math.floor(Math.random() * PET_SAYINGS.length)]);
  petSparkle();
}

/* 奖励回调：获得小红花/魔法棒/裙子时宠物庆祝 */
window.onGrantReward = function(type, count){
  var pet = document.getElementById('elsa-pet');
  if(!pet || !store.settings.petImage) return;
  
  var msgs = {
    flower: [
      '真棒，送你一朵小红花！🌸',
      '哇！又得一朵小红花～',
      '你太厉害啦，小红花送给你！',
      '继续努力，小红花越积越多啦！'
    ],
    wand: [
      '哇！你换到魔法棒啦！🪄✨',
      '太厉害了！10朵花换魔法棒！',
      '魔法棒到手，变变变！'
    ],
    dress: [
      '天呐！你换到漂亮裙子啦！👗',
      '太棒了！裙子属于你啦！',
      '恭喜你集齐10根魔法棒！'
    ]
  };
  var arr = msgs[type] || msgs.flower;
  var msg = arr[Math.floor(Math.random() * arr.length)];
  
  // 触发跳跃庆祝
  pet.classList.remove('pp-talk','pp-wave');
  void pet.offsetWidth;
  pet.classList.add('pp-jump');
  setTimeout(function(){ pet.classList.remove('pp-jump'); }, 600);
  
  // 延迟一点让跳跃先播放，再说话
  setTimeout(function(){
    petSay(msg);
    petSparkle();
    if(typeof Voice !== 'undefined' && Voice.speak) Voice.speak(msg, 'zh-CN');
  }, 250);
};

/* 页面加载完成后启动宠物 */
initPet();
