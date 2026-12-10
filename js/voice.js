/* ============================================================
   语音引擎（Voice.js）
   ------------------------------------------------------------
   · 彻底去掉所有 Microsoft 音源（Edge 在线神经音色 / Windows SAPI 均排除）
   · 只挑选 5 个适合小朋友的、可爱的童声或温柔女声（谷歌/苹果/三星等）
   · 中英双语独立选声，任意浏览器（安卓平板 Chrome、iPad/iPhone Safari 等）
   ============================================================ */

/* ---------- Microsoft 音源黑名单 ---------- */
var MS_PATTERNS = [
  'microsoft', 'windows', 'desktop', 'sapi', 'onecore', 'edge',
  'zira', 'huihui', 'yaoyao', 'kangkang', 'hanhan',
  /* Edge 神经网络中文音色 */
  'xiaoxiao', 'xiaoyi', 'xiaobei', 'xiaochen', 'xiaohan', 'xiaomo',
  'xiaorui', 'xiaoshuang', 'xiaoxuan', 'xiaoyou', 'xiaoqiu', 'xiaoni',
  'xiaoxin', 'xiaoyan', 'xiaoyun', 'xiaomei', 'xiaoxiao', 'xiaoyi',
  'yunxi', 'yunyang', 'yunjian', 'yunjing', 'yunjia', 'yunxia',
  'yunfeng', 'yunhao', 'yunze', 'yunmu',
  /* Edge 神经网络英文音色 */
  'aria', 'jenny', 'guy', 'ana', 'ava', 'emma', 'andrew', 'brian',
  'christopher', 'eric', 'michelle', 'roger', 'steffan', 'sonia',
  'libby', 'ryan', 'olivia', 'davis', 'jane', 'jason', 'nancy', 'tony',
  /* 在线自然标识 */
  'natural', 'online', 'neural', 'premium'
];

function isMicrosoftVoice(v){
  if(!v) return false;
  var text = ((v.name || '') + ' ' + (v.voiceURI || '')).toLowerCase();
  for(var i = 0; i < MS_PATTERNS.length; i++){
    if(text.indexOf(MS_PATTERNS[i]) >= 0) return true;
  }
  /* 常见 Windows SAPI 男声女声兜底排除 */
  if(/david|mark|hazel/i.test(text) && /sapi|windows|desktop/i.test(text)) return true;
  return false;
}

/* ---------- 儿童友好音色精选库（按优先级排列） ---------- */
/* match: [名称关键词...]；langPrefix: 语言前缀；label: 展示名 */
var CURATED_ZH = [
  { key: 'google-zh',   match: ['google', 'google 普通话'],        langPrefix: 'zh', label: '谷歌普通话姐姐（温柔自然）', emoji: '🍃' },
  { key: 'apple-ting',  match: ['ting-ting', 'ting ting'],         langPrefix: 'zh', label: '苹果婷婷姐姐（温柔女声）',   emoji: '🍎' },
  { key: 'apple-meijia',match: ['mei-jia', 'mei jia'],             langPrefix: 'zh', label: '苹果美佳姐姐（可爱女声）',   emoji: '🍑' },
  { key: 'apple-sinji', match: ['sin-ji', 'sin ji'],               langPrefix: 'zh', label: '苹果心怡姐姐（甜美女声）',   emoji: '🍭' },
  { key: 'samsung-zh',  match: ['samsung', 'sample'],              langPrefix: 'zh', label: '三星中文姐姐（自然女声）',   emoji: '🌿' }
];

var CURATED_EN = [
  { key: 'google-en-us', match: ['google us english', 'google 英文（美国）'], langPrefix: 'en', label: '谷歌美国小精灵（女声）', emoji: '🍃' },
  { key: 'apple-samantha', match: ['samantha'],                    langPrefix: 'en', label: '苹果萨曼莎（温柔女声）',     emoji: '🍎' },
  { key: 'google-en-uk', match: ['google uk english female', 'google 英文（英国）'], langPrefix: 'en', label: '谷歌英音姐姐（女声）', emoji: '🇬🇧' },
  { key: 'apple-karen', match: ['karen'],                          langPrefix: 'en', label: '苹果凯伦姐姐（女声）',       emoji: '🍑' },
  { key: 'apple-moira', match: ['moira'],                           langPrefix: 'en', label: '苹果莫伊拉姐姐（女声）',     emoji: '🍭' }
];

/* ---------- 微软音色兜底优先级（仅当设备上没有任何非微软音色时才启用） ---------- */
var MS_FALLBACK_ZH = ['xiaoxiao','晓晓','xiaoyi','晓伊','yunxi','云希','xiaobei','晓北','xiaohan','晓涵','xiaomo','晓墨','huihui','yaoyao','kangkang','hanhan'];
var MS_FALLBACK_EN = ['aria','jenny','ana','sonia','libby','ryan','emma','ava','guy','david','zira','mark','hazel'];

/* ---------- 获取所有音色（兼容异步加载） ---------- */
var _voicesCache = [];
function VoiceAll(){
  if('speechSynthesis' in window){
    var vs = window.speechSynthesis.getVoices();
    if(vs && vs.length) _voicesCache = vs;
  }
  return _voicesCache.slice();
}
function refreshVoices(){ VoiceAll(); }
if('speechSynthesis' in window){
  window.speechSynthesis.onvoiceschanged = function(){
    refreshVoices();
    if(window.App && App.onVoicesChanged) App.onVoicesChanged();
  };
}

/* ---------- 精选：每种语言最多 5 个儿童友好音色 ---------- */
/* lang: 'zh' | 'en'  返回 [{ uri, label, emoji, voice, isCurated, key }] */
/* 统一语言前缀：'zh-CN'/'zh-TW' 等一律归为 'zh' */
function baseLang(lang){
  var l = String(lang || '').toLowerCase();
  return l.indexOf('zh') === 0 ? 'zh' : 'en';
}
function KidVoices(lang){
  lang = baseLang(lang);
  var curated = lang === 'zh' ? CURATED_ZH : CURATED_EN;
  var voices = VoiceAll().filter(function(v){ return !isMicrosoftVoice(v); });
  var chosen = [], seen = {};

  function take(v, label, emoji, key, isCurated){
    var uri = v.voiceURI || v.name;
    if(seen[uri]) return;
    seen[uri] = true;
    chosen.push({ uri: uri, label: label, emoji: emoji || '🔊', voice: v, isCurated: isCurated, key: key });
  }

  /* 第一轮：优先匹配精选库，保持库内优先级顺序 */
  for(var c = 0; c < curated.length && chosen.length < 5; c++){
    var item = curated[c];
    for(var i = 0; i < voices.length; i++){
      var v = voices[i];
      var langOk = v.lang && v.lang.toLowerCase().indexOf(item.langPrefix) === 0;
      if(!langOk) continue;
      var text = ((v.name || '') + ' ' + (v.voiceURI || '')).toLowerCase();
      var hit = false;
      for(var m = 0; m < item.match.length; m++){
        if(text.indexOf(item.match[m].toLowerCase()) >= 0){ hit = true; break; }
      }
      if(hit){ take(v, item.label, item.emoji, item.key, true); }
    }
  }

  /* 第二轮：不足 5 个时，用同语言的非微软音色补足（保底不空） */
  if(chosen.length < 5){
    for(var j = 0; j < voices.length && chosen.length < 5; j++){
      var vv = voices[j];
      var lk = vv.lang && vv.lang.toLowerCase().indexOf((lang === 'zh' ? 'zh' : 'en')) === 0;
      if(!lk) continue;
      var isZh = lang === 'zh';
      var fallbackLabel = isZh ? '系统中文音色（备选）' : '系统英文音色（备选）';
      take(vv, fallbackLabel, '🎈', null, false);
    }
  }
  return chosen.slice(0, 5);
}

/* ---------- 微软音色兜底（最多 5 个，按自然度优先级排列） ---------- */
/* 只在 KidVoices 为空时使用；安卓/苹果设备不会走到这里 */
function MSFallback(lang){
  lang = baseLang(lang);
  var order = lang === 'zh' ? MS_FALLBACK_ZH : MS_FALLBACK_EN;
  var voices = VoiceAll().filter(function(v){ return isMicrosoftVoice(v); });
  var chosen = [], seen = {};

  function take(v, isPri){
    var uri = v.voiceURI || v.name;
    if(seen[uri]) return;
    seen[uri] = true;
    var nm = ((v.name || '') + ' ' + (v.voiceURI || '')).toLowerCase();
    var label;
    if(isPri){
      label = /xiaoxiao|晓晓|aria|jenny/.test(nm)
        ? (lang === 'zh' ? '晓晓姐姐（自然女声·兜底）' : 'Aria 姐姐（自然女声·兜底）')
        : '本机自然音色（兜底）';
    } else {
      label = lang === 'zh' ? '系统中文音色（微软·兜底）' : '系统英文音色（微软·兜底）';
    }
    chosen.push({ uri: uri, label: label, emoji: '💻', voice: v, isCurated: false, key: null });
  }

  /* 第一轮：按自然度优先级匹配 */
  for(var o = 0; o < order.length && chosen.length < 5; o++){
    for(var i = 0; i < voices.length; i++){
      var v = voices[i];
      var langOk = v.lang && v.lang.toLowerCase().indexOf((lang === 'zh' ? 'zh' : 'en')) === 0;
      if(!langOk) continue;
      var text = ((v.name || '') + ' ' + (v.voiceURI || '')).toLowerCase();
      if(text.indexOf(order[o].toLowerCase()) >= 0){ take(v, o < 4); }
    }
  }
  /* 第二轮：其余同语言微软音色补齐 */
  if(chosen.length < 5){
    for(var j = 0; j < voices.length && chosen.length < 5; j++){
      var vv = voices[j];
      var lk = vv.lang && vv.lang.toLowerCase().indexOf((lang === 'zh' ? 'zh' : 'en')) === 0;
      if(lk) take(vv, false);
    }
  }
  return chosen.slice(0, 5);
}

/* ---------- 自动选择当前音色（优先用户已选，否则自动挑第一个精选音色） ---------- */
function resolveVoice(lang){
  lang = baseLang(lang);
  var list = KidVoices(lang);
  var useMS = !list.length;
  if(useMS) list = MSFallback(lang);
  if(!list.length) return null;
  var saved = lang === 'zh' ? (window.store ? store.settings.zhVoice : '') : (window.store ? store.settings.enVoice : '');
  if(saved){
    for(var i = 0; i < list.length; i++){
      if(list[i].uri === saved) return list[i];
    }
    /* 存的是别的设备上的音色（例如从电脑导入的备份）→ 这台机器没有，换成这台能用的并写回，
       否则每次朗读都拿一个不存在的音色去播，表现就是"完全没声音" */
    var pick0 = null;
    for(var k = 0; k < list.length; k++){ if(list[k].isCurated){ pick0 = list[k]; break; } }
    if(!pick0) pick0 = list[0];
    if(pick0 && window.store && store.settings){
      try{
        if(lang === 'zh') store.settings.zhVoice = pick0.uri; else store.settings.enVoice = pick0.uri;
        if(typeof saveStore === 'function') saveStore();
      }catch(e){}
    }
    return pick0;
  }
  /* 自动：优先精选音色 */
  for(var j = 0; j < list.length; j++){
    if(list[j].isCurated) return list[j];
  }
  return list[0];
}

/* ---------- 火山引擎云音色精选（免费TTS，经本地代理转发） ---------- */
/* cluster 以火山控制台开通的服务为准，设置页可改 */
var VOLC_VOICES = [
  { voice: 'BV001_streaming',       cluster: 'volcano_tts', label: '通用女声（温柔女声·标准）',        emoji: '🌸', lang: 'zh' },
  { voice: 'BV002_streaming',       cluster: 'volcano_tts', label: '通用男声（标准）',                emoji: '🌳', lang: 'zh' },
  { voice: 'BV700_V2_streaming',    cluster: 'volcano_mega', label: '灿灿 2.0（可爱童声·大模型）',     emoji: '🌟', lang: 'zh' },
  { voice: 'BV701_V2_streaming',    cluster: 'volcano_mega', label: '阳光少年（大模型）',             emoji: '☀️', lang: 'zh' },
  { voice: 'BV406_streaming',       cluster: 'volcano_tts', label: '英语女声（标准·英文）',           emoji: '🌍', lang: 'en' },
  { voice: 'zh_female_vv_uranus_bigtts', cluster: 'volcano_mega', label: 'Vivi（活泼女声·大模型）',    emoji: '✨', lang: 'zh' }
];
function volcVoiceInfo(lang){
  return VOLC_VOICES.filter(function(v){ return v.lang === lang; });
}

var volcAudio = null;
var volcDownUntil = 0;
var volcWarned = false;

function volcSpeak(text, lang){
  return new Promise(function(resolve){
    var s = window.store ? store.settings : null;
    if(!s || s.muted || !s.volcProxy) return resolve(false);
    if(Date.now() < volcDownUntil) return resolve(false);      /* 刚失败过，短暂走系统音色 */
    var zh = (lang || 'zh-CN').indexOf('zh') === 0;
    var voice = zh ? (s.volcZhVoice || 'BV001_streaming') : (s.volcEnVoice || 'BV406_streaming');
    var cluster = zh ? (s.volcZhCluster || 'volcano_tts') : (s.volcEnCluster || 'volcano_tts');
    /* 新版火山引擎使用 ratio 系数（0.5~2.0），1.0 为正常语速 */
    var speed_ratio = Math.max(0.5, Math.min(2.0, parseFloat(s.rate) || 0.95));
    var pitch_ratio = 1.05;     /* 略提高，更可爱 */
    var base = String(s.volcProxy).replace(/\/+$/, '');

    var ctrl = new AbortController();
    var timer = setTimeout(function(){ try{ ctrl.abort(); }catch(e){} }, 12000);
    fetch(base + '/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: String(text),
        voice_type: voice,
        cluster: cluster,
        speed_ratio: speed_ratio,
        pitch_ratio: pitch_ratio,
        volume_ratio: 1.0
      }),
      signal: ctrl.signal
    }).then(function(r){
      if(!r.ok){
        return r.json().catch(function(){ return null; }).then(function(j){
          throw new Error((j && j.error) || ('HTTP ' + r.status));
        });
      }
      return r.blob();
    }).then(function(blob){
      clearTimeout(timer);
      var u = URL.createObjectURL(blob);
      if(volcAudio){ try{ volcAudio.pause(); }catch(e){} volcAudio.src = ''; }
      volcAudio = new Audio();
      volcAudio.src = u;
      volcAudio.onended = function(){ URL.revokeObjectURL(u); resolve(true); };
      volcAudio.onerror = function(){ URL.revokeObjectURL(u); resolve(false); };
      volcAudio.play().catch(function(){ resolve(false); });
    }).catch(function(e){
      clearTimeout(timer);
      volcDownUntil = Date.now() + 60000;
      if(!volcWarned){
        volcWarned = true;
        var t = document.getElementById('toast');
        if(t){ toast('☁️ 火山音色暂不可用（' + e.message + '），已改用系统音色'); }
      }
      resolve(false);
    });
  });
}

/* 测试代理连通性 + 合成一句 */
function volcTest(){
  var s = window.store ? store.settings : null;
  var base = s && s.volcProxy ? String(s.volcProxy).replace(/\/+$/, '') : '';
  if(!base) return Promise.resolve({ ok:false, msg:'请先填写代理地址' });
  var ctrl = new AbortController();
  var timer = setTimeout(function(){ try{ ctrl.abort(); }catch(e){} }, 8000);
  return fetch(base + '/health', { signal: ctrl.signal })
    .then(function(r){
      clearTimeout(timer);
      if(!r.ok) throw new Error('代理地址无法访问（HTTP ' + r.status + '）');
      return r.json();
    })
    .then(function(h){
      if(!h.configured){
        return { ok:false, msg:'代理已连通，但代理里还没填 AppID/Token，请编辑 tts-proxy.js' };
      }
      /* 再合成一句验证音色是否可用 */
      return volcSpeak(Voice.previewText('zh'), 'zh-CN').then(function(played){
        return { ok: true, msg: played ? '✅ 代理连通，音色正常发声！' : '⚠️ 代理连通，但合成失败（请看弹窗提示或检查音色ID/集群）' };
      });
    })
    .catch(function(e){
      clearTimeout(timer);
      return { ok:false, msg:'❌ ' + e.message };
    });
}

/* ---------- 朗读入口（云音色优先，失败自动降级系统音色） ---------- */
/* 同一类问题只提示一次，避免孩子每点一下弹一次 */
var _warned = {};
function hintToast(msg, key){
  if(key){ if(_warned[key]) return; _warned[key] = 1; }
  try{ if(typeof toast === 'function') toast(msg); }catch(e){}
}

/* https 页面里配了 http 代理 → 混合内容，浏览器必拦，不用白等 12 秒 */
function volcReachable(){
  var s = window.store ? store.settings : null;
  if(!s || !s.volcProxy) return false;
  if(location.protocol === 'https:' && /^http:\/\//i.test(String(s.volcProxy))) return false;
  return true;
}

function voiceSpeak(text, lang){
  var s = window.store ? store.settings : null;
  if(s && s.muted){
    hintToast('🔇 现在是静音状态（朗读和音效都关了），点右上角的小喇叭就能出声', 'muted');
    return;
  }
  if(s && s.volcMode === 'volcano' && s.volcProxy && volcReachable()){
    volcSpeak(text, lang).then(function(ok){ if(!ok) systemSpeak(text, lang); });
    return;
  }
  systemSpeak(text, lang);
}

/* ---------- 系统音色朗读 ---------- */
var _keepAlive = null;
var _speakSeq = 0;

function systemSpeak(text, lang){
  if(!('speechSynthesis' in window)){
    hintToast('🔈 这个浏览器不支持语音朗读，换 Chrome 打开就能读', 'noapi');
    return;
  }
  if(_keepAlive){ clearInterval(_keepAlive); _keepAlive = null; }

  var seq = ++_speakSeq;
  var picked = resolveVoice(lang || 'zh-CN');
  var zh = (lang || 'zh-CN').indexOf('zh') === 0;
  var started = false;

  function stopKeep(){ if(_keepAlive){ clearInterval(_keepAlive); _keepAlive = null; } }

  function fire(){
    if(seq !== _speakSeq) return;          /* 已经被新的朗读顶掉了 */
    try{
      var u = new SpeechSynthesisUtterance(String(text));
      var rate = window.store && store.settings.rate ? parseFloat(store.settings.rate) : 0.85;
      u.rate = isNaN(rate) ? (zh ? 0.82 : 0.85) : rate;
      u.pitch = zh ? 1.12 : 1.0;           /* 中文略提高音调，更显可爱 */
      if(picked && picked.voice){
        u.voice = picked.voice;
        u.lang = picked.voice.lang || lang;
      } else {
        u.lang = lang || 'zh-CN';
      }
      u.onstart = function(){ started = true; };
      u.onend = stopKeep;
      u.onerror = function(ev){
        stopKeep();
        var code = (ev && ev.error) ? ev.error : 'unknown';
        hintToast('🔈 朗读失败（' + code + '），可能是这台设备没装中文语音引擎，去家长设置点「声音自检」看看', 'err');
      };
      window.speechSynthesis.speak(u);

      /* 长文本约 15 秒后 Chrome 会暂停，用定时器保持播放 */
      if(String(text).length > 60){
        _keepAlive = setInterval(function(){
          try{
            if(window.speechSynthesis.speaking && window.speechSynthesis.paused){
              window.speechSynthesis.resume();
            }
          }catch(e){}
        }, 3500);
      }

      /* 看门狗：1.6 秒还没开口，基本就是哑了，按原因给出能照做的提示 */
      setTimeout(function(){
        if(seq !== _speakSeq) return;
        var on = false;
        try{ on = !!(started || window.speechSynthesis.speaking); }catch(e){}
        if(on) return;
        if(!VoiceAll().length){
          hintToast('🔈 这台设备没有可用的语音引擎：设置 → 更多设置 → 无障碍 → 文字转语音，装一个中文语音再回来', 'noengine');
        } else {
          hintToast('🔈 点了没出声：先看右上角是不是静音，或者换成 Chrome 打开试试', 'silent');
        }
      }, 1600);
    }catch(e){
      hintToast('🔈 朗读没起来：' + (e && e.message ? e.message : e), 'throw');
    }
  }

  /* 没在朗读时立刻 speak —— 保住"用户点击"这个手势，安卓的自动播放策略才不会拦；
     只有在已经朗读中，才先 cancel 再稍等（Chrome 的老毛病） */
  var busy = false;
  try{ busy = !!(window.speechSynthesis.speaking || window.speechSynthesis.pending); }catch(e){}
  if(busy){
    try{ window.speechSynthesis.cancel(); }catch(e){}
    setTimeout(fire, 80);
  } else {
    fire();
  }
}

function voiceStop(){
  _speakSeq++;
  if(_keepAlive){ clearInterval(_keepAlive); _keepAlive = null; }
  try{ window.speechSynthesis.cancel(); }catch(e){}
}

/* 声音自检：一次性把"为什么没声音"说清楚 */
function voiceDiag(){
  var s = window.store ? store.settings : null;
  var all = VoiceAll();
  var zhAll = all.filter(function(v){ return v.lang && v.lang.toLowerCase().indexOf('zh') === 0; });
  var picked = null;
  try{ picked = resolveVoice('zh-CN'); }catch(e){}
  return {
    supported: voiceSupported(),
    muted: !!(s && s.muted),
    mode: (s && s.volcMode === 'volcano' && s.volcProxy) ? 'volcano' : 'system',
    volcProxy: (s && s.volcProxy) || '',
    volcUsable: volcReachable(),
    total: all.length,
    zhTotal: zhAll.length,
    voices: zhAll.slice(0, 8).map(function(v){ return v.name + '（' + v.lang + '）'; }),
    picked: picked ? (picked.label + ' · ' + picked.uri) : '（无可用音色）',
    rate: (s && s.rate) || '0.85',
    ua: navigator.userAgent
  };
}

function voiceSupported(){ return 'speechSynthesis' in window; }

/* 试听文本 */
function voicePreviewText(lang){
  var zh = (lang || 'zh').indexOf('zh') === 0;
  var name = window.store && store.settings.name ? store.settings.name : '槿儿';
  return zh
    ? '你好呀，我是' + name + '。今天也要开开心心学本领哦！'
    : 'Hello! My name is ' + (name === '槿儿' ? 'Jiner' : name) + '. Let us learn and play together!';
}

window.Voice = {
  all: VoiceAll,
  refresh: refreshVoices,
  supported: voiceSupported,
  isMicrosoft: isMicrosoftVoice,
  kids: KidVoices,
  msFallback: MSFallback,
  resolve: resolveVoice,
  speak: voiceSpeak,
  stop: voiceStop,
  previewText: voicePreviewText,
  volcVoices: volcVoiceInfo,
  volcSpeak: volcSpeak,
  volcTest: volcTest,
  diag: voiceDiag
};
