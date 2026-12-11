/* ============================================================
   存储层（store.js）
   · 每日数据（打卡/题目/游戏）跨天自动清零
   · 奖励（小红花/魔法棒/裙子）永久累计
   · 识字进度带间隔复习周期
   ============================================================ */

var STORE_KEY = 'jiner_workbench_v2';

var defaultStore = {
  settings: {
    name: '槿儿',
    muted: false,
    zhVoice: '',        /* 系统音色：用户选择的中文音色 voiceURI */
    enVoice: '',        /* 系统音色：用户选择的英文音色 voiceURI */
    rate: 0.85,
    /* 火山引擎云音色（免费TTS） */
    volcMode: 'system',        /* 'system' 系统音色 | 'volcano' 火山引擎 */
    volcProxy: '',             /* 代理地址，如 http://192.168.1.5:8100 */
    volcZhVoice: 'BV001_streaming',   /* 中文音色ID */
    volcZhCluster: 'volcano_tts',     /* 中文音色集群 */
    volcEnVoice: 'BV001_streaming',   /* 英文音色ID */
    volcEnCluster: 'volcano_tts',     /* 英文音色集群 */
    theme: 'elsa',                    /* 'elsa' 冰雪奇缘（默认，孩子认这个）| 'paper' 暖纸绘本 */
    bgImage: null,                    /* 自定义背景图（dataURL） */
    petImage: null                    /* 桌面宠物图（用户上传，dataURL） */
  },
  rewards: {
    cur:  { f: 0, w: 0, d: 0 },     /* 当前持有 */
    total: { f: 0, w: 0, d: 0 }     /* 累计获得（含已兑换） */
  },
  daily: {
    date: null,
    checks: {},                     /* { taskKey: true } */
    calcProbs: [],                  /* 今日计算题 */
    calcCorrect: [],
    gameTheme: null,                /* 今日游戏主题（固定，避免刷新换题） */
    gameDoneScore: 0
  },
  hanzi: {
    learned: {}                     /* { 字: { box:等级, next:'YYYY-MM-DD' } } */
  },
  poemSeen: {},                     /* { 日期: [当日浏览过的古诗索引] } 用于“换一首” */
  poemPick: { date: '', idx: 0 },   /* 当天当前选中的古诗（点“换一首”会改） */
  wordDay: 0                        /* 今日单词起始游标 */
};

var store;
function loadStore(){
  try{
    var raw = localStorage.getItem(STORE_KEY);
    if(raw){
      store = JSON.parse(raw);
      var def = JSON.parse(JSON.stringify(defaultStore));
      if(!store.settings) store.settings = def.settings;
      if(!store.rewards){ store.rewards = def.rewards; }
      if(!store.rewards.cur) store.rewards.cur = { f:0, w:0, d:0 };
      if(!store.rewards.total) store.rewards.total = { f:0, w:0, d:0 };
      if(!store.daily) store.daily = def.daily;
      if(!store.daily.checks) store.daily.checks = {};
      if(!store.hanzi) store.hanzi = { learned: {} };
      if(!store.hanzi.learned) store.hanzi.learned = {};
      if(!store.poemSeen) store.poemSeen = {};
      if(!store.poemPick) store.poemPick = { date: '', idx: 0 };
      if(typeof store.settings.zhVoice === 'undefined') store.settings.zhVoice = '';
      if(typeof store.settings.enVoice === 'undefined') store.settings.enVoice = '';
      if(typeof store.settings.rate === 'undefined') store.settings.rate = 0.85;
      if(typeof store.settings.volcMode === 'undefined') store.settings.volcMode = 'system';
      if(typeof store.settings.volcProxy === 'undefined') store.settings.volcProxy = '';
      if(typeof store.settings.volcZhVoice === 'undefined') store.settings.volcZhVoice = 'BV001_streaming';
      if(typeof store.settings.volcZhCluster === 'undefined') store.settings.volcZhCluster = 'volcano_tts';
      if(typeof store.settings.volcEnVoice === 'undefined') store.settings.volcEnVoice = 'BV001_streaming';
      if(typeof store.settings.volcEnCluster === 'undefined') store.settings.volcEnCluster = 'volcano_tts';
      if(typeof store.settings.theme === 'undefined') store.settings.theme = 'elsa';
      if(typeof store.settings.bgImage === 'undefined') store.settings.bgImage = null;
      if(typeof store.settings.petImage === 'undefined') store.settings.petImage = null;
      if(typeof store.daily.gameTheme === 'undefined') store.daily.gameTheme = null;
    } else {
      store = JSON.parse(JSON.stringify(defaultStore));
    }
  }catch(e){
    store = JSON.parse(JSON.stringify(defaultStore));
  }
  ensureToday();
  saveStore();
}

function saveStore(){
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(store)); }catch(e){}
}

/* ---------- 核心：每日清零（保留奖励与识字进度） ---------- */
function todayStr(){
  var d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function ensureToday(){
  var t = todayStr();
  if(store.daily.date !== t){
    store.daily = {
      date: t,
      checks: {},
      calcProbs: [],
      calcCorrect: [],
      gameTheme: null,
      gameDoneScore: 0
    };
    store.wordDay = dayIndex();       /* 每日单词重新轮换 */
    saveStore();
  }
}

/* 本地日期序号：用于按天轮换古诗/成语/游戏主题/新字起点 */
function dayIndex(){
  var d = new Date();
  var t = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.floor(t / 86400000);
}

function pad2(n){ return String(n).padStart(2, '0'); }

var WEEK_CN = ['日','一','二','三','四','五','六'];
function dateCN(){
  var d = new Date();
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 星期' + WEEK_CN[d.getDay()];
}
function addDays(dateStr, n){
  var p = dateStr.split('-');
  var d = new Date(+p[0], +p[1] - 1, +p[2] + n);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

/* ---------- 打卡项目清单（15 项） ---------- */
var CHECK_ITEMS = [
  { key:'calc',     cat:'健康', emoji:'🥛', label:'晚上补钙',          page:'health',  desc:'睡前一杯奶，长高高！' },
  { key:'outdoor',  cat:'健康', emoji:'🌳', label:'户外玩耍1小时',     page:'health',  desc:'阳光下的游戏时间' },
  { key:'sport',    cat:'健康', emoji:'🤸', label:'运动30分钟',        page:'health',  desc:'跑跑跳跳身体棒' },
  { key:'poem',     cat:'语文', emoji:'📜', label:'古诗背诵',          page:'poem',    desc:'今天背会一首古诗' },
  { key:'idiom',    cat:'语文', emoji:'🐉', label:'成语故事',          page:'idiom',   desc:'听一个有趣的故事' },
  { key:'write',    cat:'语文', emoji:'✍️', label:'练字10分钟',        page:'write',   desc:'认真写一笔一画' },
  { key:'pinyin',   cat:'语文', emoji:'🔤', label:'拼音拼读练习',      page:'pinyin',  desc:'大声拼一拼' },
  { key:'match',    cat:'语文', emoji:'🎮', label:'拼音文字对对碰',    page:'pinyin',  desc:'配对闯关小游戏' },
  { key:'hanzi',    cat:'语文', emoji:'📖', label:'识字5个新字',       page:'hanzi',   desc:'认识今天的汉字朋友' },
  { key:'sense',    cat:'数学', emoji:'🎲', label:'数感游戏30分钟',    page:'math',    desc:'和数字做游戏' },
  { key:'think',    cat:'数学', emoji:'🧠', label:'思维训练15分钟',    page:'math',    desc:'动动小脑筋' },
  { key:'calcMath', cat:'数学', emoji:'🧮', label:'计算练习8题',       page:'math',    desc:'做完8道计算题' },
  { key:'dailyGame',cat:'数学', emoji:'🎯', label:'每日小游戏',        page:'math',    desc:'今天玩什么游戏呢' },
  { key:'read',     cat:'英语', emoji:'📚', label:'英语阅读',          page:'english', desc:'听一听、读一读' },
  { key:'words',    cat:'英语', emoji:'🔠', label:'单词学习',          page:'english', desc:'认识今天的单词' }
];
var TOTAL_ITEMS = CHECK_ITEMS.length;

function isDone(key){ return !!store.daily.checks[key]; }
function doneCount(){
  var n = 0;
  for(var i = 0; i < CHECK_ITEMS.length; i++){
    if(store.daily.checks[CHECK_ITEMS[i].key]) n++;
  }
  return n;
}

/* ---------- 奖励体系：1 项目 = 1 小红花；10 花 = 1 魔法棒；10 棒 = 1 裙子 ---------- */
function grant(key){
  if(store.daily.checks[key]) return;
  store.daily.checks[key] = true;
  store.rewards.cur.f += 1;
  store.rewards.total.f += 1;
  saveStore();
  sfxDone();
  confetti(40);
  toast('🌸 获得 1 朵小红花！');
  /* 触发宠物庆祝回调 */
  if(typeof window.onGrantReward === 'function'){
    try{ window.onGrantReward('flower', store.rewards.cur.f); }catch(e){}
  }
  checkConvert();
}

function checkConvert(){
  var msgs = [];
  var cur = store.rewards.cur;
  while(cur.f >= 10){
    cur.f -= 10; cur.w += 1; store.rewards.total.w += 1;
    msgs.push('🌸 10 朵小红花 → 🪄 1 根魔法棒');
    if(typeof window.onGrantReward === 'function'){
      try{ window.onGrantReward('wand', cur.w); }catch(e){}
    }
  }
  while(cur.w >= 10){
    cur.w -= 10; cur.d += 1; store.rewards.total.d += 1;
    msgs.push('🪄 10 根魔法棒 → 👗 1 条漂亮裙子');
    if(typeof window.onGrantReward === 'function'){
      try{ window.onGrantReward('dress', cur.d); }catch(e){}
    }
  }
  if(msgs.length){
    saveStore();
    sfxFanfare();
    confetti(150);
    showModal(
      '<div class="m-emoji">🎉</div>' +
      '<div class="m-title">兑换成功！</div>' +
      '<div class="m-convert">' + msgs.join('<br>') + '</div>' +
      '<div class="m-text">太棒了，继续加油吧！</div>'
    );
  }
}

/* ---------- 识字：间隔复习（第1/3/7/15/30天复习） ---------- */
var BOX_GAPS = [1, 3, 7, 15, 30];

function hanziInfo(c){
  for(var i = 0; i < HANZI.length; i++){
    if(HANZI[i][0] === c){
      return { c: HANZI[i][0], p: HANZI[i][1], w: HANZI[i][2] + ' · ' + HANZI[i][3] };
    }
  }
  return null;
}
function learnedCount(){ return Object.keys(store.hanzi.learned).length; }

/* 今天的新字：以天为基准滑动 5 个，跳过已学过的 */
function todayNewHanzi(){
  var start = (dayIndex() * 5) % HANZI.length;
  var learnedSet = {};
  var keys = Object.keys(store.hanzi.learned);
  for(var i = 0; i < keys.length; i++) learnedSet[keys[i]] = true;
  var arr = [];
  for(var j = 0; j < HANZI.length && arr.length < 5; j++){
    var e = HANZI[(start + j) % HANZI.length];
    if(!learnedSet[e[0]]) arr.push(e);
  }
  return arr;
}
/* 今天到期需要复习的字 */
function todayDueHanzi(){
  var t = todayStr();
  var out = [];
  var keys = Object.keys(store.hanzi.learned);
  for(var i = 0; i < keys.length; i++){
    if(store.hanzi.learned[keys[i]].next <= t) out.push(keys[i]);
  }
  out.sort(function(a, b){
    return (store.hanzi.learned[a].next).localeCompare(store.hanzi.learned[b].next);
  });
  return out.slice(0, 8);
}
/* 学会（升级进入下个复习周期） / 再练练（明天再复习一次） */
function learnChar(char, mastered){
  var s = store.hanzi.learned[char] || { box: -1, next: '' };
  if(mastered){
    var nb = Math.min(s.box + 1, BOX_GAPS.length - 1);
    store.hanzi.learned[char] = { box: nb, next: addDays(todayStr(), BOX_GAPS[nb]) };
  } else {
    store.hanzi.learned[char] = { box: Math.max(s.box, 0), next: addDays(todayStr(), 1) };
  }
  saveStore();
  sfxRight();
  confetti(16);
  toast(mastered ? '✅ 认识「' + char + '」啦！' : '💪 明天再复习「' + char + '」');
}

window.store = store;
