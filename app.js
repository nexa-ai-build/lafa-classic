/* =========================================================
   لافا — Lava AI  |  تطبيق صفحة واحدة، بدون سيرفر
   المحادثة بتروح لموديل gemini-2.5-flash عبر REST مباشرة.
   المفتاح والمحادثات بيتخزنوا على جهاز المستخدم بس.
   ========================================================= */
(function () {
  'use strict';

  var MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
  var _chain429 = null;
  var MODEL = (state && state.settings && state.settings.model && MODELS.indexOf(state.settings.model) >= 0) ? state.settings.model : MODELS[0];
  var API = 'https://generativelanguage.googleapis.com/v1beta/models/';
  var LS = {
    settings: 'lava.settings.v1',
    chats: 'lava.chats.v1',
    favs: 'lava.favs.v1',
    memory: 'lava.memory.v1',
    stats: 'lava.stats.v1'
  };
  var MAX_FILE = 10 * 1024 * 1024; // 10 ميجا

  /* ---------- الأدوات الـ12 ---------- */
  var TOOLS = [
    { id: 'video', icon: '▶', name: 'مشاهدة الفيديو', prompt: 'أنت مساعد متخصص في تحليل الفيديوهات. لو المستخدم باعت لينك يوتيوب أو وصف فيديو، اسأله عن المحتوى اللي يهمه، وحلّل اللي متاح فعلياً. لو مش قادر تشوف الفيديو نفسه قول ده صريح واطلب منه يبعت النص أو الصوت أو لقطات شاشة.' },
    { id: 'image', icon: '◉', name: 'تحليل الصور', prompt: 'أنت مساعد متخصص في التحليل البصري. اوصف الصور بدقة، اقرأ النص اللي فيها، ونبّه على أي تفاصيل مهمة أو غير واضحة. متخمنش حاجة مش ظاهرة في الصورة.' },
    { id: 'write', icon: '✎', name: 'كتابة وإبداع', prompt: 'أنت كاتب عربي محترف. اكتب نصوص واضحة وقوية بلغة طبيعية، واسأل عن الجمهور والهدف لو مش واضحين. بلاش حشو وبلاش مبالغات.' },
    { id: 'chat', icon: '✦', name: 'محادثة ذكية', prompt: 'أنت مساعد شخصي ذكي وودود. رد باختصار ووضوح، واسأل سؤال واحد بس لما تحتاج معلومة ناقصة.' },
    { id: 'pdf', icon: '▣', name: 'ملفات PDF', prompt: 'أنت مساعد متخصص في قراءة المستندات. لما يوصلك ملف، استخرج الحقائق منه واذكر اسم الملف كمرجع. لو المعلومة مش في الملف قول إنها مش موجودة فيه.' },
    { id: 'search', icon: '⌕', name: 'البحث الذكي', prompt: 'أنت باحث دقيق. استخدم البحث في الويب لما السؤال عن حاجة حديثة أو متغيرة، واذكر الروابط اللي اعتمدت عليها. لو مفيش مصدر متاح قول ده صريح.' },
    { id: 'code', icon: '‹›', name: 'البرمجة', prompt: 'أنت مهندس برمجيات عملي. اكتب كود شغال وكامل، واشرح الخطوات باختصار، ونبّه على أي افتراضات. بلاش كود ناقص أو TODO.' },
    { id: 'translate', icon: '⇄', name: 'الترجمة', prompt: 'أنت مترجم محترف. ترجم بأمانة مع الحفاظ على المعنى والنبرة، ووضّح أي مصطلح له أكثر من معنى. لو النص فيه غموض اسأل.' },
    { id: 'web', icon: '◎', name: 'تصفح الإنترنت', prompt: 'أنت مساعد بيبحث في الويب. لما تحتاج معلومة حديثة استخدم البحث، واذكر المصادر بالروابط. متألفش معلومة من عندك.' },
    { id: 'ideas', icon: '✧', name: 'أفكار وإلهام', prompt: 'أنت مساعد أفكار. اقترح أفكار محددة وقابلة للتنفيذ، وبلاش عموميات. اربط كل فكرة بسبب واضح.' },
    { id: 'plan', icon: '☰', name: 'التخطيط والتنظيم', prompt: 'أنت مساعد تخطيط. رتّب المهمة في خطوات مرقّمة بمواعيد واقعية، وحدد اللي محتاج قرار من المستخدم.' },
    { id: 'know', icon: '◈', name: 'المعرفة والبحث', prompt: 'أنت مساعد معرفي. اشرح بوضوح وبمثال واحد مفيد. لو المعلومة مش متأكد منها قول "مش متأكد" واقترح طريقة التحقق.' }
  ];
  function toolById(id) {
    for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].id === id) return TOOLS[i];
    return TOOLS[3];
  }

  /* ---------- التخزين ---------- */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var val = JSON.parse(raw);
      return (val === null || val === undefined) ? fallback : val;
    } catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { toast('مساحة التخزين على الجهاز اتملّت. امسح محادثات قديمة.'); return false; }
  }

  var state = {
    settings: read(LS.settings, { name: '', key: '', search: true }),
    chats: read(LS.chats, []),
    favs: read(LS.favs, []),
    memory: read(LS.memory, []),
    currentChatId: null,
    pendingFiles: [],
    streaming: false,
    controller: null
  };

  if (state.settings.model && MODELS.indexOf(state.settings.model) >= 0) { MODEL = state.settings.model; }

  function saveChats() { write(LS.chats, state.chats.slice(0, 120)); }
  function saveFavs() { write(LS.favs, state.favs.slice(0, 80)); }
  function saveMemory() { write(LS.memory, state.memory.slice(0, 60)); }
  function saveSettings() { write(LS.settings, state.settings); }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------- أدوات واجهة ---------- */
  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function fmtTime(ts) {
    try {
      return new Date(ts).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }
  function fmtDay(ts) {
    try { return new Date(ts).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }); }
    catch (e) { return ''; }
  }
  function greeting() {
    var h = new Date().getHours();
    if (h < 5) return 'سهران؟';
    if (h < 12) return 'صباح الخير';
    if (h < 17) return 'نهارك سعيد';
    if (h < 21) return 'مساء الخير';
    return 'مساء النور';
  }

  /* ---------- التنقل ---------- */
  var currentScreen = 'home';
  function showScreen(name) {
    currentScreen = name;
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('is-active');
    var target = document.getElementById('screen-' + name);
    if (target) target.classList.add('is-active');
    var tabs = document.querySelectorAll('.tab');
    for (var j = 0; j < tabs.length; j++) {
      tabs[j].classList.toggle('is-active', tabs[j].getAttribute('data-screen') === name);
    }
    window.scrollTo(0, 0);
    if (name === 'home') renderHome();
    if (name === 'favs') renderFavs();
    if (name === 'library') renderLibrary();
    if (name === 'stats') renderStats();
    if (name === 'settings') renderSettings();
    if (name === 'kb') renderKb();
    if (name === 'chat') { renderChat(); setTimeout(function () { $('#chatInput').focus(); }, 60); }
  }

  /* ---------- الرئيسية ---------- */
  function renderHome() {
    var name = (state.settings.name || '').trim();
    $('#homeGreeting').textContent = greeting() + (name ? ' يا ' + name : '');

    var grid = $('#toolsGrid');
    grid.innerHTML = '';
    TOOLS.forEach(function (tool) {
      var b = el('button', 'tool');
      b.type = 'button';
      b.setAttribute('data-tool', tool.id);
      b.appendChild(el('span', 'tool-ico', tool.icon));
      b.appendChild(el('span', 'tool-name', tool.name));
      b.addEventListener('click', function () { startChatWithTool(tool.id); });
      grid.appendChild(b);
    });

    var recent = $('#homeRecent');
    recent.innerHTML = '';
    var list = state.chats.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; }).slice(0, 3);
    if (!list.length) {
      recent.appendChild(el('div', 'empty', 'لسه مفيش محادثات. اختار أداة من فوق وابدأ.'));
      return;
    }
    list.forEach(function (chat) {
      recent.appendChild(chatRow(chat));
    });
  }

  function chatRow(chat) {
    var card = el('button', 'card card-btn');
    card.type = 'button';
    card.appendChild(el('p', 'card-title', chat.title || 'محادثة'));
    var meta = toolById(chat.toolId).name + ' · ' + fmtTime(chat.updatedAt) + ' · ' + chat.messages.length + ' رسالة';
    card.appendChild(el('p', 'card-meta', meta));
    var preview = '';
    for (var i = chat.messages.length - 1; i >= 0; i--) {
      if (chat.messages[i].role === 'assistant') { preview = chat.messages[i].text; break; }
    }
    if (preview) card.appendChild(el('p', 'card-body', preview.slice(0, 110) + (preview.length > 110 ? '…' : '')));
    card.addEventListener('click', function () { openChat(chat.id); });
    return card;
  }

  /* ---------- المكتبة ---------- */
  function renderLibrary() {
    var q = ($('#libSearch').value || '').trim().toLowerCase();
    var box = $('#libList');
    box.innerHTML = '';
    var list = state.chats.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; });
    if (q) {
      list = list.filter(function (c) {
        if ((c.title || '').toLowerCase().indexOf(q) >= 0) return true;
        for (var i = 0; i < c.messages.length; i++) {
          if ((c.messages[i].text || '').toLowerCase().indexOf(q) >= 0) return true;
        }
        return false;
      });
    }
    if (!list.length) {
      box.appendChild(el('div', 'empty', q ? 'مفيش نتائج للبحث ده.' : 'المكتبة فاضية. كل محادثة بتتحفظ هنا أوتوماتيك.'));
      return;
    }
    list.forEach(function (chat) {
      var card = el('div', 'card');
      card.appendChild(el('p', 'card-title', chat.title || 'محادثة'));
      card.appendChild(el('p', 'card-meta', toolById(chat.toolId).name + ' · ' + fmtDay(chat.updatedAt) + ' · ' + chat.messages.length + ' رسالة'));
      var actions = el('div', 'row-actions');
      var open = el('button', 'mini-btn', 'فتح');
      open.type = 'button';
      open.addEventListener('click', function () { openChat(chat.id); });
      var del = el('button', 'mini-btn danger', 'حذف');
      del.type = 'button';
      del.addEventListener('click', function () {
        if (!window.confirm('تحذف المحادثة دي نهائياً؟')) return;
        state.chats = state.chats.filter(function (c) { return c.id !== chat.id; });
        if (state.currentChatId === chat.id) state.currentChatId = null;
        saveChats();
        renderLibrary();
        renderHome();
        toast('اتحذفت');
      });
      actions.appendChild(open);
      actions.appendChild(del);
      card.appendChild(actions);
      box.appendChild(card);
    });
  }

  /* ---------- المفضلة ---------- */
  function renderFavs() {
    var box = $('#favList');
    box.innerHTML = '';
    if (!state.favs.length) {
      box.appendChild(el('div', 'empty', 'مفيش ردود محفوظة. من المحادثة دوس «حفظ في المفضلة» على أي رد.'));
      return;
    }
    state.favs.forEach(function (fav) {
      var card = el('div', 'card');
      card.appendChild(el('p', 'card-meta', (fav.tool || 'لافا') + ' · ' + fmtTime(fav.ts)));
      card.appendChild(el('p', 'card-body', fav.text));
      var actions = el('div', 'row-actions');
      var copy = el('button', 'mini-btn', 'نسخ');
      copy.type = 'button';
      copy.addEventListener('click', function () { copyText(fav.text); });
      var del = el('button', 'mini-btn danger', 'حذف');
      del.type = 'button';
      del.addEventListener('click', function () {
        state.favs = state.favs.filter(function (f) { return f.id !== fav.id; });
        saveFavs();
        renderFavs();
        toast('اتحذف من المفضلة');
      });
      actions.appendChild(copy);
      actions.appendChild(del);
      card.appendChild(actions);
      box.appendChild(card);
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('اتنسخ'); }, function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      toast('اتنسخ');
    } catch (e) { toast('مقدرتش أنسخ. حدد النص وانسخه بإيدك.'); }
  }

  /* ---------- الإحصائيات ---------- */
  function renderStats() {
    var chats = state.chats;
    var msgCount = 0;
    var toolCount = {};
    var days = {};
    chats.forEach(function (c) {
      msgCount += c.messages.length;
      toolCount[c.toolId] = (toolCount[c.toolId] || 0) + 1;
      var d = new Date(c.updatedAt).toDateString();
      days[d] = true;
    });
    var dayCount = Object.keys(days).length;

    var grid = $('#statsGrid');
    grid.innerHTML = '';
    [
      { n: chats.length, l: 'محادثة' },
      { n: msgCount, l: 'رسالة' },
      { n: Object.keys(toolCount).length, l: 'أداة مستخدمة' },
      { n: dayCount, l: 'يوم استخدام' }
    ].forEach(function (s) {
      var box = el('div', 'stat');
      box.appendChild(el('div', 'stat-num', String(s.n)));
      box.appendChild(el('div', 'stat-label', s.l));
      grid.appendChild(box);
    });

    var list = $('#statsTools');
    list.innerHTML = '';
    var sorted = Object.keys(toolCount).sort(function (a, b) { return toolCount[b] - toolCount[a]; });
    if (!sorted.length) {
      list.appendChild(el('div', 'empty', 'لسه مفيش استخدام مسجّل.'));
    } else {
      sorted.forEach(function (id) {
        var card = el('div', 'card');
        card.appendChild(el('p', 'card-title', toolById(id).name));
        card.appendChild(el('p', 'card-meta', toolCount[id] + ' محادثة'));
        list.appendChild(card);
      });
    }
    renderMemory();
  }

  function renderMemory() {
    var box = $('#memoryList');
    box.innerHTML = '';
    if (!state.memory.length) {
      box.appendChild(el('div', 'empty', 'الذاكرة فاضية. لافا بيحفظ حقائق عنك من المحادثات الجاية.'));
      return;
    }
    state.memory.forEach(function (m) {
      var card = el('div', 'card');
      card.appendChild(el('p', 'card-body', m.text));
      var actions = el('div', 'row-actions');
      var del = el('button', 'mini-btn danger', 'حذف');
      del.type = 'button';
      del.addEventListener('click', function () {
        state.memory = state.memory.filter(function (x) { return x.id !== m.id; });
        saveMemory();
        renderMemory();
      });
      actions.appendChild(del);
      card.appendChild(actions);
      box.appendChild(card);
    });
  }

  /* ---------- الإعدادات ---------- */
  function renderSettings() {
    $('#setName').value = state.settings.name || '';
    $('#setKey').value = state.settings.key || '';
    $('#setSearch').checked = state.settings.search !== false;
    $('#keyStatus').hidden = true;
  }

  /* ---------- قاعدة المعرفة: IndexedDB ---------- */
  var kbMemoryFallback = [];
  var dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) { resolve(null); return; }
      var req = indexedDB.open('lava-kb', 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
      };
      req.onsuccess = function (e) { resolve(e.target.result); };
      req.onerror = function () { resolve(null); };
    });
    return dbPromise;
  }
  function kbAll() {
    return openDb().then(function (db) {
      if (!db) return kbMemoryFallback.slice();
      return new Promise(function (resolve) {
        var tx = db.transaction('files', 'readonly');
        var rq = tx.objectStore('files').getAll();
        rq.onsuccess = function () { resolve(rq.result || []); };
        rq.onerror = function () { resolve([]); };
      });
    });
  }
  function kbPut(rec) {
    return openDb().then(function (db) {
      if (!db) { kbMemoryFallback.push(rec); return; }
      return new Promise(function (resolve) {
        var tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put(rec);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    });
  }
  function kbDel(id) {
    return openDb().then(function (db) {
      if (!db) { kbMemoryFallback = kbMemoryFallback.filter(function (f) { return f.id !== id; }); return; }
      return new Promise(function (resolve) {
        var tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    });
  }

  /* ---------- استخراج نص DOCX بدون مكتبات ---------- */
  async function inflateRaw(bytes) {
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function extractDocxText(buf) {
    var u8 = new Uint8Array(buf);
    var view = new DataView(buf);
    var eocd = -1;
    for (var i = u8.length - 22; i >= 0 && i > u8.length - 66000; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ملف DOCX مش صالح');
    var count = view.getUint16(eocd + 10, true);
    var p = view.getUint32(eocd + 16, true);
    for (var n = 0; n < count; n++) {
      if (view.getUint32(p, true) !== 0x02014b50) break;
      var nameLen = view.getUint16(p + 28, true);
      var extraLen = view.getUint16(p + 30, true);
      var commentLen = view.getUint16(p + 32, true);
      var localOffset = view.getUint32(p + 42, true);
      var name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
      if (name === 'word/document.xml') {
        var lhName = view.getUint16(localOffset + 26, true);
        var lhExtra = view.getUint16(localOffset + 28, true);
        var dataStart = localOffset + 30 + lhName + lhExtra;
        var compSize = view.getUint32(p + 20, true);
        var xml = new TextDecoder().decode(await inflateRaw(u8.subarray(dataStart, dataStart + compSize)));
        return xml.replace(/<\/w:p>/g, '\n')
          .replace(/<w:tab\/>/g, '\t')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
          .replace(/\n{3,}/g, '\n\n').trim();
      }
      p += 46 + nameLen + extraLen + commentLen;
    }
    throw new Error('مفيش نص في ملف الـ DOCX');
  }

  /* ---------- قراءة الملفات ---------- */
  function readAsBase64(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var s = String(fr.result || '');
        var comma = s.indexOf(',');
        resolve(comma >= 0 ? s.slice(comma + 1) : '');
      };
      fr.onerror = function () { reject(new Error('مقدرتش أقرأ الملف')); };
      fr.readAsDataURL(file);
    });
  }
  function readAsText(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result || '')); };
      fr.onerror = function () { reject(new Error('مقدرتش أقرأ الملف')); };
      fr.readAsText(file, 'utf-8');
    });
  }
  function readAsBuffer(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(new Error('مقدرتش أقرأ الملف')); };
      fr.readAsArrayBuffer(file);
    });
  }
  async function parseFile(file) {
    var name = file.name || 'ملف';
    var mime = file.type || '';
    var lower = name.toLowerCase();
    if (file.size > MAX_FILE) throw new Error('الملف «' + name + '» أكبر من 10 ميجا.');
    if (mime.indexOf('image/') === 0) {
      return { name: name, mime: mime, kind: 'image', b64: await readAsBase64(file), size: file.size };
    }
    if (mime === 'application/pdf' || lower.endsWith('.pdf')) {
      return { name: name, mime: 'application/pdf', kind: 'pdf', b64: await readAsBase64(file), size: file.size };
    }
    if (lower.endsWith('.docx')) {
      var buf = await readAsBuffer(file);
      return { name: name, mime: 'text/plain', kind: 'text', text: await extractDocxText(buf), size: file.size };
    }
    if (mime.indexOf('text/') === 0 || lower.endsWith('.txt') || lower.endsWith('.md')) {
      return { name: name, mime: 'text/plain', kind: 'text', text: await readAsText(file), size: file.size };
    }
    throw new Error('نوع الملف «' + name + '» مش مدعوم. المسموح: صور، PDF، TXT، DOCX.');
  }

  /* ---------- المحادثة ---------- */
  function currentChat() {
    for (var i = 0; i < state.chats.length; i++) if (state.chats[i].id === state.currentChatId) return state.chats[i];
    return null;
  }
  function startChatWithTool(toolId) {
    var tool = toolById(toolId);
    var chat = {
      id: uid(),
      toolId: tool.id,
      title: tool.name,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
    state.chats.unshift(chat);
    state.currentChatId = chat.id;
    state.pendingFiles = [];
    saveChats();
    showScreen('chat');
    renderChat();
  }
  function openChat(id) {
    state.currentChatId = id;
    state.pendingFiles = [];
    showScreen('chat');
    renderChat();
  }

  function renderChat() {
    var chat = currentChat();
    var box = $('#chatMessages');
    box.innerHTML = '';
    hideChatError();
    renderAttachBar();
    if (!chat) {
      $('#chatTitle').textContent = 'محادثة جديدة';
      $('#chatSub').textContent = 'اختار أداة من الرئيسية';
      box.appendChild(el('div', 'empty', 'اختار أداة من الرئيسية عشان تبدأ محادثة.'));
      return;
    }
    var tool = toolById(chat.toolId);
    $('#chatTitle').textContent = tool.name;
    $('#chatSub').textContent = state.streaming ? 'بيكتب…' : (chat.messages.length ? chat.messages.length + ' رسالة' : 'جاهز');

    if (!chat.messages.length) {
      var hint = el('div', 'empty', 'ابدأ من هنا: اكتب سؤالك أو ارفع ملف. ' + tool.name + ' جاهز.');
      box.appendChild(hint);
    }
    chat.messages.forEach(function (m, idx) {
      box.appendChild(messageNode(chat, m, idx));
    });
    scrollChat();
  }

  function messageNode(chat, m, idx) {
    var wrap = document.createDocumentFragment();
    if (m.role === 'user') {
      var node = el('div', 'msg user');
      node.textContent = m.text || '';
      wrap.appendChild(node);
      if (m.files && m.files.length) {
        var note = el('div', 'msg-note', 'مرفق: ' + m.files.map(function (f) { return f.name; }).join(' · '));
        wrap.appendChild(note);
      }
      return wrap;
    }
    var bot = el('div', 'msg bot');
    bot.textContent = m.text || '';
    wrap.appendChild(bot);
    if (m.sources && m.sources.length) wrap.appendChild(sourcesNode(m.sources));
    if (m.text && !m.error) {
      var actions = el('div', 'msg-actions');
      var copy = el('button', 'mini-btn', 'نسخ');
      copy.type = 'button';
      copy.addEventListener('click', function () { copyText(m.text); });
      var fav = el('button', 'mini-btn', 'حفظ في المفضلة');
      fav.type = 'button';
      fav.addEventListener('click', function () {
        state.favs.unshift({ id: uid(), text: m.text, tool: toolById(chat.toolId).name, ts: Date.now() });
        saveFavs();
        toast('اتحفظ في المفضلة');
      });
      actions.appendChild(copy);
      actions.appendChild(fav);
      if (idx === chat.messages.length - 1) {
        var regen = el('button', 'mini-btn', 'إعادة توليد');
        regen.type = 'button';
        regen.addEventListener('click', function () { regenerate(); });
        actions.appendChild(regen);
      }
      wrap.appendChild(actions);
    }
    return wrap;
  }

  function sourcesNode(sources) {
    var box = el('div', 'sources');
    box.appendChild(el('div', '', 'المصادر:'));
    sources.forEach(function (s) {
      var a = document.createElement('a');
      a.href = s.uri;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = '• ' + (s.title || s.uri);
      box.appendChild(a);
    });
    return box;
  }

  function scrollChat() { window.scrollTo(0, document.body.scrollHeight); }
  function showChatError(msg) {
    var box = $('#chatError');
    box.textContent = msg;
    box.hidden = false;
    scrollChat();
  }
  function hideChatError() { $('#chatError').hidden = true; }

  function renderAttachBar() {
    var bar = $('#attachBar');
    bar.innerHTML = '';
    if (!state.pendingFiles.length) { bar.hidden = true; return; }
    bar.hidden = false;
    state.pendingFiles.forEach(function (f, i) {
      var chip = el('div', 'chip');
      chip.appendChild(el('span', '', (f.kind === 'image' ? 'صورة: ' : f.kind === 'pdf' ? 'PDF: ' : 'نص: ') + f.name));
      var x = el('button', '', '✕');
      x.type = 'button';
      x.setAttribute('aria-label', 'شيل ' + f.name);
      x.addEventListener('click', function () {
        state.pendingFiles.splice(i, 1);
        renderAttachBar();
      });
      chip.appendChild(x);
      bar.appendChild(chip);
    });
  }

  /* ---------- أوامر لافا (System) ---------- */
  function systemInstruction(chat, kbNames) {
    var tool = toolById(chat.toolId);
    var parts = [];
    parts.push('أنت «لافا»، مساعد ذكاء اصطناعي عربي شخصي. اردّدت بالعربي الفصيح المبسط، ولو المستخدم كتب بالمصري رد بالمصري.');
    parts.push('أسلوبك: مباشر، ودود، بلا حشو وبلا مبالغات. متكتبش مقدمات طويلة ولا اعتذارات زايدة.');
    parts.push('ممنوع تختلق معلومة أو مصدر أو رقم. لو مش متأكد قول «مش متأكد» واقترح طريقة التحقق.');
    parts.push('لو استخدمت بحث الويب اذكر الروابط اللي اعتمدت عليها في آخر الرد.');
    parts.push('مهمة الأداة الحالية (' + tool.name + '): ' + tool.prompt);
    if (state.memory.length) {
      var facts = state.memory.slice(0, 20).map(function (m) { return '- ' + m.text; }).join('\n');
      parts.push('حقائق معروفة عن المستخدم من محادثات سابقة، استخدمها لو مفيدة:\n' + facts);
    }
    if (kbNames && kbNames.length) {
      parts.push('عندك ملفات في قاعدة معرفة المستخدم: ' + kbNames.join('، ') + '. لو استخدمت محتواها اذكر اسم الملف كمصدر. ولو المعلومة مش موجودة فيها قول إنها مش موجودة.');
    }
    var today = new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    parts.push('تاريخ النهارده: ' + today + '.');
    return parts.join('\n\n');
  }

  function buildContents(chat, extraParts) {
    var msgs = chat.messages.filter(function (m) { return m.text || (m.files && m.files.length); });
    var slice = msgs.slice(-14);
    var contents = [];
    slice.forEach(function (m, i) {
      var parts = [];
      if (m.text) parts.push({ text: m.text });
      var isLastUser = (i === slice.length - 1) && m.role === 'user';
      if (isLastUser && m.files && m.files.length) {
        m.files.forEach(function (f) {
          if (f.b64 && (f.kind === 'image' || f.kind === 'pdf')) {
            parts.push({ inline_data: { mime_type: f.mime, data: f.b64 } });
          } else if (f.text) {
            parts.push({ text: '[محتوى الملف: ' + f.name + ']\n' + f.text.slice(0, 20000) });
          }
        });
      }
      if (isLastUser && extraParts && extraParts.length) {
        extraParts.forEach(function (p) { parts.push(p); });
      }
      if (!parts.length) return;
      contents.push({ role: m.role === 'assistant' ? 'model' : 'user', parts: parts });
    });
    return contents;
  }

  async function kbExtraParts() {
    var items = await kbAll();
    items.sort(function (a, b) { return b.added - a.added; });
    var parts = [];
    var total = 0;
    for (var i = 0; i < items.length && i < 4; i++) {
      var it = items[i];
      if (it.text) {
        parts.push({ text: '[ملف في قاعدة المعرفة: ' + it.name + ']\n' + it.text.slice(0, 14000) });
      } else if (it.b64 && total + it.b64.length < 8000000) {
        parts.push({ inline_data: { mime_type: it.mime, data: it.b64 } });
        total += it.b64.length;
      }
    }
    return parts;
  }
  /* ---------- أخطاء Gemini بالعربي ---------- */
  function apiError(status, detail) {
    var d = String(detail || '');
    if (status === 400 && /API key not valid|API_KEY_INVALID|invalid api key/i.test(d)) return new Error('المفتاح غلط أو مش صالح. افتح الإعدادات وراجع المفتاح.');
    if (status === 400 && /API key/i.test(d)) return new Error('المفتاح فيه مشكلة. افتح الإعدادات وراجع المفتاح.');
    if (status === 400 && /not supported|location/i.test(d)) return new Error('المفتاح مش مسموح باستخدامه من المكان ده (400). جرّب مفتاح من مشروع تاني.');
    if (status === 400) return new Error('Gemini رفض الطلب (400). جرّب تقصّر الرسالة أو تشيل المرفق الكبير.');
    if (status === 401 || status === 403) return new Error('المفتاح مالوش صلاحية على الخدمة (403). اتأكد إن Gemini API مفعّل للمفتاح ده.');
    if (status === 404) return new Error('الموديل المطلوب مش متاح للمفتاح ده (404). جرّب مفتاح من مشروع تاني في Google AI Studio.');
    if (status === 429) return new Error('خلصت الحصة المسموحة للمفتاح ده (429). استنى دقيقة وجرّب تاني، أو استخدم مفتاح تاني.');
    if (status >= 500) return new Error('خدمة Gemini مش مستجيبة دلوقتي (' + status + '). جرّب تاني بعد لحظات.');
    return new Error('Gemini رجّع خطأ ' + status + '. جرّب تاني.');
  }
  function networkError() {
    return new Error('النت مقطوع أو الاتصال بـ Gemini فشل. اتأكد من الإنترنت وجرّب تاني.');
  }
  function noKeyError() {
    return new Error('مفيش مفتاح Gemini. افتح الإعدادات، حط المفتاح، واضغط حفظ وبعدها جرّب تاني.');
  }

  /* ---------- كتابة حرف حرف ---------- */
  function typewriter(node) {
    var queue = '';
    var running = false;
    function tick() {
      if (!queue) { running = false; return; }
      var take = Math.min(queue.length, Math.max(1, Math.ceil(queue.length / 14)));
      node.textContent += queue.slice(0, take);
      queue = queue.slice(take);
      scrollChat();
      window.requestAnimationFrame(tick);
    }
    return {
      push: function (t) { queue += t; if (!running) { running = true; window.requestAnimationFrame(tick); } },
      flush: function () { if (queue) { node.textContent += queue; queue = ''; } }
    };
  }

  /* ---------- طلب Gemini (ستريمنج) ---------- */
  async function callGeminiStream(opts) {
    var key = (state.settings.key || '').trim();
    if (!key) throw noKeyError();
    if (!opts._retry) { MODEL = MODELS[0]; _chain429 = null; }
    var url = API + MODEL + ':streamGenerateContent?alt=sse&key=' + encodeURIComponent(key);
    var body = {
      contents: opts.contents,
      systemInstruction: { parts: [{ text: opts.system }] },
      generationConfig: { temperature: 0.85, topP: 0.95, maxOutputTokens: 3000 }
    };
    if (opts.useSearch) body.tools = [{ google_search: {} }];

    var res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: opts.signal
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      throw networkError();
    }
    if (!res.ok) {
      var detail = '';
      try { detail = await res.text(); } catch (e2) { detail = ''; }
      if (res.status === 429) { _chain429 = detail; }
      if (res.status === 404 || res.status === 429) {
        var mi = MODELS.indexOf(MODEL);
        if (mi >= 0 && mi < MODELS.length - 1) {
          MODEL = MODELS[mi + 1];
          var opts2 = {}; for (var k2 in opts) { opts2[k2] = opts[k2]; }
          opts2._retry = true;
          return callGeminiStream(opts2);
        }
        if (_chain429) { var e429 = apiError(429, _chain429); _chain429 = null; throw e429; }
      }
      var err = apiError(res.status, detail);
      if (res.status === 400 && opts.useSearch && /tool|google_search|function/i.test(detail)) {
        var retryBody = JSON.parse(JSON.stringify(body));
        delete retryBody.tools;
        var res2 = await fetch(url, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(retryBody), signal: opts.signal
        });
        if (res2.ok) return readStream(res2, opts);
        throw err;
      }
      throw err;
    }
    return readStream(res, opts);
  }

  async function readStream(res, opts) {
    var reader = res.body.getReader();
    var dec = new TextDecoder();
    var buf = '';
    var sources = [];
    var sawText = false;
    var blocked = false;
    while (true) {
      var step = await reader.read();
      if (step.done) break;
      buf += dec.decode(step.value, { stream: true });
      var idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        var raw = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        var lines = raw.split('\n');
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i];
          if (line.indexOf('data:') !== 0) continue;
          var payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          var json;
          try { json = JSON.parse(payload); } catch (e) { continue; }
          var cand = json.candidates && json.candidates[0];
          if (!cand) continue;
          if (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT') blocked = true;
          var parts = cand.content && cand.content.parts;
          if (parts) {
            for (var p = 0; p < parts.length; p++) {
              if (parts[p].text) { sawText = true; opts.onDelta(parts[p].text); }
            }
          }
          var gm = cand.groundingMetadata;
          if (gm && gm.groundingChunks) {
            gm.groundingChunks.forEach(function (ch) {
              var web = ch.web;
              if (web && web.uri) {
                var exists = sources.some(function (s) { return s.uri === web.uri; });
                if (!exists) sources.push({ uri: web.uri, title: web.title || web.uri });
              }
            });
          }
        }
      }
    }
    if (blocked && !sawText) throw new Error('الرد اتمنع من فلتر المحتوى في Gemini. جرّب تعيد صياغة السؤال.');
    return { sources: sources };
  }

  /* ---------- إرسال ---------- */
  async function sendMessage() {
    if (state.streaming) return;
    var chat = currentChat();
    if (!chat) {
      startChatWithTool('chat');
      chat = currentChat();
    }
    var input = $('#chatInput');
    var text = (input.value || '').trim();
    if (!text && !state.pendingFiles.length) return;
    if (!(state.settings.key || '').trim()) {
      showChatError(noKeyError().message);
      return;
    }
    hideChatError();
    var files = state.pendingFiles.slice();
    state.pendingFiles = [];
    input.value = '';
    autoGrow();
    renderAttachBar();

    var userMsg = { role: 'user', text: text, ts: Date.now(), files: files };
    chat.messages.push(userMsg);
    if (chat.messages.length === 1 || chat.title === toolById(chat.toolId).name) {
      chat.title = text ? text.slice(0, 48) : (files.length ? 'تحليل ' + files[0].name : toolById(chat.toolId).name);
    }
    chat.updatedAt = Date.now();
    saveChats();
    renderChat();
    await runAssistant(chat);
  }

  async function runAssistant(chat) {
    state.streaming = true;
    setStreamingUi(true);
    var botNode = el('div', 'msg bot streaming');
    $('#chatMessages').appendChild(botNode);
    scrollChat();
    var typer = typewriter(botNode);
    state.controller = new AbortController();
    var replyText = '';
    var sources = [];
    try {
      var kbNames = [];
      var extraParts = [];
      try {
        var kbItems = await kbAll();
        kbNames = kbItems.map(function (f) { return f.name; });
        extraParts = await kbExtraParts();
      } catch (e) { kbNames = []; extraParts = []; }

      var result = await callGeminiStream({
        contents: buildContents(chat, extraParts),
        system: systemInstruction(chat, kbNames),
        useSearch: state.settings.search !== false,
        signal: state.controller.signal,
        onDelta: function (t) { replyText += t; typer.push(t); }
      });
      sources = (result && result.sources) || [];
      typer.flush();
      botNode.classList.remove('streaming');
      if (!replyText.trim()) {
        botNode.textContent = 'مفيش رد رجع من Gemini. جرّب تاني.';
        botNode.classList.add('streaming');
        botNode.classList.remove('streaming');
        chat.messages.push({ role: 'assistant', text: botNode.textContent, ts: Date.now(), error: true });
      } else {
        chat.messages.push({ role: 'assistant', text: replyText, ts: Date.now(), sources: sources });
        if (sources.length) $('#chatMessages').appendChild(sourcesNode(sources));
      }
      chat.updatedAt = Date.now();
      saveChats();
      renderChat();
      extractMemory(chat, replyText);
    } catch (e) {
      botNode.classList.remove('streaming');
      if (e && e.name === 'AbortError') {
        typer.flush();
        if (replyText.trim()) {
          chat.messages.push({ role: 'assistant', text: replyText, ts: Date.now(), sources: sources });
          chat.updatedAt = Date.now();
          saveChats();
          toast('اتوقف الحفظ');
        } else if (botNode.parentNode) {
          botNode.parentNode.removeChild(botNode);
        }
        renderChat();
      } else {
        var msg = (e && e.message) ? e.message : 'حصل خطأ غير متوقع. جرّب تاني.';
        if (botNode.parentNode) botNode.parentNode.removeChild(botNode);
        if (replyText.trim()) {
          chat.messages.push({ role: 'assistant', text: replyText, ts: Date.now(), error: true });
        }
        saveChats();
        renderChat();
        showChatError(msg);
      }
    } finally {
      state.streaming = false;
      state.controller = null;
      setStreamingUi(false);
      var c = currentChat();
      if (c) $('#chatSub').textContent = c.messages.length ? c.messages.length + ' رسالة' : 'جاهز';
    }
  }

  function setStreamingUi(on) {
    $('#btnSend').hidden = on;
    $('#btnStop').hidden = !on;
    $('#chatSub').textContent = on ? 'بيكتب…' : $('#chatSub').textContent;
  }

  function regenerate() {
    if (state.streaming) return;
    var chat = currentChat();
    if (!chat || !chat.messages.length) return;
    var last = chat.messages[chat.messages.length - 1];
    if (last.role === 'assistant') chat.messages.pop();
    saveChats();
    renderChat();
    runAssistant(chat);
  }

  function stopStreaming() {
    if (state.controller) state.controller.abort();
  }

  /* ---------- الذاكرة طويلة المدى ---------- */
  async function extractMemory(chat, replyText) {
    try {
      var key = (state.settings.key || '').trim();
      if (!key) return;
      var lastUser = null;
      for (var i = chat.messages.length - 1; i >= 0; i--) {
        if (chat.messages[i].role === 'user') { lastUser = chat.messages[i].text; break; }
      }
      if (!lastUser || lastUser.length < 12) return;
      var prompt = 'استخرج من المحادثة دي حقائق ثابتة ومفيدة عن المستخدم (اسمه، شغله، مدينته، تفضيلاته، أسلوبه، مشاريعه). '
        + 'ممنوع تخترع حاجة. أرجع مصفوفة JSON من نصوص قصيرة بالعربي بس، ولو مفيش حاجة مفيدة أرجع [].\n\n'
        + 'المستخدم: ' + lastUser.slice(0, 800) + '\nلافا: ' + String(replyText || '').slice(0, 800);
      var res = await fetch(API + MODEL + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 300 }
        })
      });
      if (!res.ok) return;
      var json = await res.json();
      var txt = json && json.candidates && json.candidates[0] && json.candidates[0].content
        && json.candidates[0].content.parts && json.candidates[0].content.parts[0]
        && json.candidates[0].content.parts[0].text;
      if (!txt) return;
      var arr;
      try { arr = JSON.parse(txt); } catch (e) { return; }
      if (!Array.isArray(arr)) return;
      var existing = state.memory.map(function (m) { return m.text; });
      var added = 0;
      arr.forEach(function (item) {
        if (typeof item !== 'string') return;
        var t = item.trim();
        if (!t || t.length > 200) return;
        if (existing.indexOf(t) >= 0) return;
        existing.push(t);
        state.memory.unshift({ id: uid(), text: t, ts: Date.now() });
        added++;
      });
      if (added) saveMemory();
    } catch (e) { /* الذاكرة مساعدة، مش بنوقف المحادثة عشانها */ }
  }

  /* ---------- اختبار المفتاح ---------- */
  async function testKey() {
    var key = ($('#setKey').value || '').trim();
    var out = $('#keyStatus');
    out.hidden = false;
    out.className = 'status-line';
    if (!key) { out.textContent = 'مفيش مفتاح. الصق المفتاح الأول.'; out.classList.add('bad'); return; }
    out.textContent = 'بختبر المفتاح…';
    try {
      var okModel = '';
      var lastDetail = '';
      var lastStatus = 0;
      for (var mi = 0; mi < MODELS.length; mi++) {
        var mr = await fetch(API + MODELS[mi] + ':generateContent?key=' + encodeURIComponent(key), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: 'مرحبا' }] }], generationConfig: { maxOutputTokens: 8 } })
        });
        if (mr.ok) { okModel = MODELS[mi]; break; }
        lastStatus = mr.status;
        try { lastDetail = await mr.text(); } catch (e4) { lastDetail = ''; }
        if (mr.status === 404) continue;
        break;
      }
      if (okModel) {
        MODEL = okModel;
        state.settings.model = MODEL;
        saveSettings();
        out.textContent = 'المفتاح شغال ✅ — ' + MODEL + ' متاح.';
        out.classList.add('ok');
      } else if (lastStatus === 404) {
        out.textContent = 'المفتاح مقبول لكن مفيش موديل مجاني متاح عليه (404). جرّب مفتاح من مشروع تاني في Google AI Studio.';
        out.classList.add('bad');
      } else {
        out.textContent = apiError(lastStatus, lastDetail).message;
        out.classList.add('bad');
      }
    } catch (e) {
      out.textContent = networkError().message;
      out.classList.add('bad');
    }
  }

  /* ---------- قاعدة المعرفة: واجهة ---------- */
  async function renderKb() {
    var box = $('#kbList');
    box.innerHTML = '';
    var items = [];
    try { items = await kbAll(); } catch (e) { items = []; }
    items.sort(function (a, b) { return b.added - a.added; });
    if (!items.length) {
      box.appendChild(el('div', 'empty', 'مفيش ملفات. ارفع PDF أو DOCX أو TXT ولافا هيستخدمه في الردود.'));
      return;
    }
    items.forEach(function (it) {
      var card = el('div', 'card');
      card.appendChild(el('p', 'card-title', it.name));
      card.appendChild(el('p', 'card-meta', (it.kind === 'text' ? 'نص مستخرج' : it.kind === 'pdf' ? 'PDF' : 'صورة') + ' · ' + Math.round(it.size / 1024) + ' كيلوبايت'));
      var actions = el('div', 'row-actions');
      var del = el('button', 'mini-btn danger', 'حذف');
      del.type = 'button';
      del.addEventListener('click', function () {
        kbDel(it.id).then(function () { renderKb(); toast('اتحذف من قاعدة المعرفة'); });
      });
      actions.appendChild(del);
      card.appendChild(actions);
      box.appendChild(card);
    });
  }

  /* ---------- ربط الأحداث ---------- */
  function autoGrow() {
    var ta = $('#chatInput');
    ta.style.height = 'auto';
    ta.style.height = Math.min(120, ta.scrollHeight) + 'px';
  }

  function wire() {
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        var s = this.getAttribute('data-screen');
        if (s === 'chat' && !currentChat()) {
          if (state.chats.length) {
            var newest = state.chats.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; })[0];
            openChat(newest.id);
          } else {
            startChatWithTool('chat');
          }
          return;
        }
        showScreen(s);
      });
    }
    $('#settingsForm').addEventListener('submit', function (e) { e.preventDefault(); });
    $('#btnNewChat').addEventListener('click', function () { startChatWithTool('chat'); });
    $('#btnBackFromChat').addEventListener('click', function () { showScreen('home'); });
    $('#composer').addEventListener('submit', function (e) { e.preventDefault(); sendMessage(); });
    $('#chatInput').addEventListener('input', autoGrow);
    $('#chatInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 480) { e.preventDefault(); sendMessage(); }
    });
    $('#btnStop').addEventListener('click', stopStreaming);

    $('#btnAttach').addEventListener('click', function () { fileTarget = 'chat'; $('#fileInput').click(); });
    $('#btnKbUpload').addEventListener('click', function () { fileTarget = 'kb'; $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', onFilesPicked);

    $('#libSearch').addEventListener('input', renderLibrary);

    $('#btnSaveSettings').addEventListener('click', function () {
      state.settings.name = ($('#setName').value || '').trim();
      state.settings.key = ($('#setKey').value || '').trim();
      state.settings.search = $('#setSearch').checked;
      saveSettings();
      toast('اتحفظ');
      renderHome();
    });
    $('#btnTestKey').addEventListener('click', testKey);
    $('#setSearch').addEventListener('change', function () {
      state.settings.search = this.checked;
      saveSettings();
    });
    $('#btnKbLink').addEventListener('click', function () { showScreen('kb'); });
    $('#btnClearMemory').addEventListener('click', function () {
      if (!window.confirm('تمسح كل الحقائق المحفوظة عنك؟')) return;
      state.memory = [];
      saveMemory();
      renderMemory();
      toast('الذاكرة اتمسحت');
    });
    $('#btnClearData').addEventListener('click', function () {
      if (!window.confirm('هيمسح كل المحادثات والمفضلة والذاكرة ومفتاح Gemini من الجهاز. متأكد؟')) return;
      state.chats = []; state.favs = []; state.memory = []; state.currentChatId = null;
      state.settings = { name: state.settings.name, key: '', search: true };
      saveChats(); saveFavs(); saveMemory(); saveSettings();
      kbAll().then(function (items) {
        return Promise.all(items.map(function (it) { return kbDel(it.id); }));
      }).then(function () { renderSettings(); renderHome(); toast('كل البيانات اتمسحت'); });
    });
  }

  var fileTarget = 'chat';
  async function onFilesPicked(e) {
    var files = Array.prototype.slice.call(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (fileTarget === 'kb') {
      for (var i = 0; i < files.length; i++) {
        try {
          var parsed = await parseFile(files[i]);
          await kbPut({ id: uid(), name: parsed.name, mime: parsed.mime, kind: parsed.kind, b64: parsed.b64, text: parsed.text, size: parsed.size, added: Date.now() });
          toast('اتضاف «' + parsed.name + '» لقاعدة المعرفة');
        } catch (err) {
          toast(err.message || 'مقدرتش أقرأ الملف');
        }
      }
      renderKb();
      return;
    }
    for (var j = 0; j < files.length; j++) {
      if (state.pendingFiles.length >= 3) { toast('أقصى 3 مرفقات في الرسالة'); break; }
      try {
        var f = await parseFile(files[j]);
        state.pendingFiles.push(f);
      } catch (err) {
        toast(err.message || 'مقدرش يقرأ الملف');
      }
    }
    renderAttachBar();
  }

  /* ---------- البداية ---------- */
  function init() {
    wire();
    renderHome();
    renderAttachBar();
    if (!state.settings.name && !state.settings.key) {
      setTimeout(function () { toast('ابدأ من الإعدادات: حط اسمك ومفتاح Gemini'); }, 900);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();