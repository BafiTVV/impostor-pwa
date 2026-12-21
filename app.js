import { builtInCategories } from './words.js';

const $ = selector => document.querySelector(selector);
const storageKey = 'impostor-pwa-state-v1';
const defaults = { players: 5, impostors: 1, hint: true, duration: 120, selected: Object.keys(builtInCategories), names: [], custom: {}, apiKey: '' };
let settings = loadSettings();
let game = null;
let timerHandle = null;
let remaining = 0;
let paused = false;
let selectedVote = null;
let currentScreen = 'home';

function loadSettings() {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(storageKey) || '{}') }; }
  catch { return { ...defaults }; }
}
function saveSettings() { localStorage.setItem(storageKey, JSON.stringify(settings)); }
function allCategories() { return { ...builtInCategories, ...settings.custom }; }
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[char])); }
function toast(message) { const node = document.createElement('div'); node.className = 'toast'; node.textContent = message; document.body.append(node); setTimeout(() => node.remove(), 2200); }
function buzz(pattern = 40) { if (navigator.vibrate) navigator.vibrate(pattern); }
function shuffle(items) { const copy = [...items]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; }
function render(html) { $('#app').innerHTML = html; }
function playerNames() { return Array.from({ length: settings.players }, (_, i) => (settings.names[i] || `Hráč ${i + 1}`).trim() || `Hráč ${i + 1}`); }
function home() {
  currentScreen = 'home';
  render(`<section class="hero"><div class="eyebrow">Párty hra · pass & play</div><h1>KDO JE<br><span style="color:var(--red)">IMPOSTOR?</span></h1><p>Všichni znají tajné slovo. Tedy skoro všichni. Odhalte zrádce, než vás přelstí.</p><button class="primary" id="startSetup">ZAČÍT HRÁT</button></section><section class="section"><h3>Jak se hraje?</h3><div class="rule">Každý hráč si tajně zobrazí svou roli. Civilisté znají tajné slovo, Impostor se snaží zapadnout. Postupně říkejte jednoslovné nápovědy, diskutujte a hlasujte, kdo je podezřelý.</div></section><section class="section"><div class="category-item"><strong>Vlastní balíčky slov</strong><button class="ghost" id="openPacks">SPRAVOVAT</button></div><div class="category-item"><strong>AI generátor slov</strong><button class="ghost" id="openAi">OTEVŘÍT</button></div></section>`);
  $('#startSetup').onclick = setup;
  $('#openPacks').onclick = packs;
  $('#openAi').onclick = aiScreen;
}
function setup() {
  currentScreen = 'setup';
  const cats = allCategories();
  const nameRows = Array.from({ length: settings.players }, (_, i) => `<div class="player-row"><span class="player-index">${i + 1}</span><input class="player-name" data-player="${i}" maxlength="22" value="${escapeHtml(settings.names[i] || `Hráč ${i + 1}`)}" aria-label="Jméno hráče ${i + 1}"></div>`).join('');
  const categoryChips = Object.keys(cats).map(name => `<button class="chip ${settings.selected.includes(name) ? 'active' : ''}" data-category="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('');
  render(`<div class="eyebrow">01 / Nastavení</div><h1>Vytvořte<br>partu.</h1><section class="section"><div class="field"><label>POČET HRÁČŮ</label><div class="counter"><button id="playersDown">−</button><strong id="playersCount">${settings.players}</strong><button id="playersUp">+</button></div></div><div class="field"><label>JMÉNA HRÁČŮ</label><div class="player-list" id="nameList">${nameRows}</div></div><div class="field"><label>POČET IMPOSTORŮ</label><div class="counter"><button id="impostorsDown">−</button><strong id="impostorsCount">${settings.impostors}</strong><button id="impostorsUp">+</button></div><p class="muted small">Maximálně ${Math.min(3, settings.players - 1)} impostorů.</p></div><label class="toggle"><span><strong>Nápověda pro Impostora</strong><br><span class="muted small">Zobrazí kategorii a související slovo.</span></span><input id="hintToggle" type="checkbox" ${settings.hint ? 'checked' : ''}></label><div class="field"><label>ČAS DISKUZE</label><select id="duration"><option value="0" ${settings.duration===0?'selected':''}>Vypnuto</option><option value="60" ${settings.duration===60?'selected':''}>1 minuta</option><option value="120" ${settings.duration===120?'selected':''}>2 minuty</option><option value="180" ${settings.duration===180?'selected':''}>3 minuty</option><option value="300" ${settings.duration===300?'selected':''}>5 minut</option></select></div><div class="field"><label>KATEGORIE SLOV</label><div class="chips"><button class="chip ${settings.selected.length===Object.keys(cats).length?'active':''}" id="allCategories">Vše</button>${categoryChips}</div><p class="muted small" id="categoryCount"></p></div></section><button class="primary" id="deal">ROZDÁVAT ROLE</button><button class="secondary" id="backHome" style="margin-top:9px">ZPĚT</button>`);
  const updateCount = () => { $('#playersCount').textContent = settings.players; $('#impostorsCount').textContent = settings.impostors; $('#categoryCount').textContent = `${settings.selected.length} vybraných kategorií`; };
  $('#playersDown').onclick = () => changePlayers(-1);
  $('#playersUp').onclick = () => changePlayers(1);
  $('#impostorsDown').onclick = () => { settings.impostors = Math.max(1, settings.impostors - 1); updateCount(); };
  $('#impostorsUp').onclick = () => { settings.impostors = Math.min(3, settings.players - 1, settings.impostors + 1); updateCount(); };
  $('#hintToggle').onchange = e => settings.hint = e.target.checked;
  $('#duration').onchange = e => settings.duration = Number(e.target.value);
  $('#nameList').oninput = e => { const input = e.target.closest('[data-player]'); if (input) settings.names[Number(input.dataset.player)] = input.value; };
  $('#allCategories').onclick = () => { settings.selected = Object.keys(cats); setup(); };
  document.querySelectorAll('[data-category]').forEach(button => button.onclick = () => { const name = button.dataset.category; settings.selected = settings.selected.includes(name) ? settings.selected.filter(x => x !== name) : [...settings.selected, name]; setup(); });
  $('#deal').onclick = startGame;
  $('#backHome').onclick = home;
  updateCount();
}
function changePlayers(delta) { settings.players = Math.max(3, Math.min(12, settings.players + delta)); settings.impostors = Math.min(settings.impostors, 3, settings.players - 1); setup(); }
function startGame() {
  const names = playerNames();
  settings.names = names;
  if (!settings.selected.length) { toast('Vyberte alespoň jednu kategorii.'); return; }
  const pool = settings.selected.flatMap(category => (allCategories()[category] || []).map(item => ({ ...item, category })));
  if (!pool.length) { toast('Vybrané kategorie neobsahují žádná slova.'); return; }
  const secret = pool[Math.floor(Math.random() * pool.length)];
  const impostorIds = shuffle(names.map((_, i) => i)).slice(0, settings.impostors);
  game = { names, secret, impostorIds, current: 0, revealed: false, eliminated: [], startId: Math.floor(Math.random() * names.length), lastVote: null };
  saveSettings();
  dealScreen();
}
function dealScreen() {
  currentScreen = 'deal';
  if (game.current >= game.names.length) { discussion(); return; }
  const name = game.names[game.current];
  render(`<div class="eyebrow">02 / Tajné role · ${game.current + 1} z ${game.names.length}</div><div class="card-stage"><p class="muted">Předat telefon hráči:</p><h1>${escapeHtml(name)}</h1><div class="pass-card" id="revealCard"><div class="lock">🔒</div><h2>PODRŽ PRO<br>ODHALENÍ ROLE</h2><span class="muted small">Ostatní se nedívejte.</span></div><div id="roleArea" class="hidden"></div></div><button class="secondary" id="skipReveal">PŘESKOČIT HRÁČE</button>`);
  const reveal = () => { if (game.revealed) return; game.revealed = true; buzz([35,35,60]); const isImpostor = game.impostorIds.includes(game.current); $('#revealCard').classList.add('hidden'); $('#roleArea').classList.remove('hidden'); $('#roleArea').innerHTML = isImpostor ? `<div class="role-card impostor"><div class="eyebrow">Tvoje tajná role</div><h2>JSI IMPOSTOR</h2>${settings.hint ? `<p class="muted">Kategorie: ${escapeHtml(game.secret.category)}</p><div class="secret-word">${escapeHtml(game.secret.hint || '???')}</div><span class="pill">Nápověda</span>` : '<p class="muted">Zkus splynout s ostatními.</p>'}</div>` : `<div class="role-card"><div class="eyebrow">Tvoje tajná role · CIVILISTA</div><p class="muted">Kategorie: ${escapeHtml(game.secret.category)}</p><div class="secret-word">${escapeHtml(game.secret.word)}</div><span class="pill">Tajné slovo</span></div>`; $('#roleArea').insertAdjacentHTML('beforeend', '<button class="primary" id="hidePass" style="margin-top:14px">SCHOVAT A PŘEDAT DÁL</button>'); $('#hidePass').onclick = nextPlayer; };
  const card = $('#revealCard'); let holdTimer;
  card.addEventListener('pointerdown', () => { holdTimer = setTimeout(reveal, 420); });
  ['pointerup','pointerleave','pointercancel'].forEach(event => card.addEventListener(event, () => clearTimeout(holdTimer)));
  card.addEventListener('click', reveal);
  $('#skipReveal').onclick = nextPlayer;
}
function nextPlayer() { game.current++; game.revealed = false; dealScreen(); }
function discussion() {
  currentScreen = 'discussion';
  remaining = settings.duration;
  paused = false;
  const startName = game.names[game.startId];
  render(`<div class="eyebrow">03 / Diskuze</div><h1>Rozjeďte<br>debatu.</h1><section class="section" style="text-align:center"><span class="pill">Začíná jako první</span><div class="start-player">${escapeHtml(startName)}</div>${settings.duration ? `<div class="timer" id="timer">${formatTime(remaining)}</div><div class="button-row"><button class="secondary" id="pauseTimer">PAUZA</button><button class="primary" id="skipVote">HLASOVAT</button></div>` : `<p class="muted">Časovač je vypnutý.</p><button class="primary" id="skipVote">PŘEJÍT K HLASOVÁNÍ</button>`}</section><section class="section"><h3>Pravidla v kostce</h3><div class="rule">Každý řekne jedno slovo související s tajným slovem, ale nesmí ho přímo prozradit. Impostor nezná tajné slovo a snaží se splynout s ostatními. Diskutujte a najděte podezřelého.</div></section>`);
  $('#skipVote').onclick = stopTimerAndVote;
  if (settings.duration) $('#pauseTimer').onclick = toggleTimer;
  if (settings.duration) startTimer();
}
function formatTime(seconds) { return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }
function startTimer() { clearInterval(timerHandle); timerHandle = setInterval(() => { if (paused || currentScreen !== 'discussion') return; remaining--; const node = $('#timer'); if (node) { node.textContent = formatTime(remaining); node.classList.toggle('warning', remaining <= 10); } if (remaining <= 0) { clearInterval(timerHandle); buzz([100,70,100,70,180]); toast('Čas diskuze vypršel!'); if ($('#pauseTimer')) $('#pauseTimer').textContent = 'HOTOVO'; } }, 1000); }
function toggleTimer() { paused = !paused; $('#pauseTimer').textContent = paused ? 'POKRAČOVAT' : 'PAUZA'; }
function stopTimerAndVote() { clearInterval(timerHandle); voting(); }
function voting() {
  currentScreen = 'voting'; selectedVote = null;
  const available = game.names.map((name, i) => ({ name, i })).filter(player => !game.eliminated.includes(player.i));
  render(`<div class="eyebrow">04 / Hlasování</div><h1>Kdo je<br>podezřelý?</h1><p class="muted">Společně vyberte hráče, kterého chcete odhalit.</p><section class="section"><div class="vote-list">${available.map(player => `<label class="vote-option"><input type="radio" name="vote" value="${player.i}"><strong>${escapeHtml(player.name)}</strong></label>`).join('')}</div></section><button class="primary" id="confirmVote">POTVRDIT HLASOVÁNÍ</button><button class="secondary" id="revealAll" style="margin-top:9px">ODHALIT VŠE / KONEC KOLA</button>`);
  document.querySelectorAll('input[name="vote"]').forEach(input => input.onchange = () => { selectedVote = Number(input.value); document.querySelectorAll('.vote-option').forEach(label => label.classList.toggle('selected', label.querySelector('input').checked)); });
  $('#confirmVote').onclick = () => { if (selectedVote === null) { toast('Nejdřív vyberte hráče.'); return; } revealVote(selectedVote); };
  $('#revealAll').onclick = endRound;
}
function revealVote(id) {
  game.lastVote = id;
  const isImpostor = game.impostorIds.includes(id);
  if (!game.eliminated.includes(id)) game.eliminated.push(id);
  const remainingImpostors = game.impostorIds.filter(index => !game.eliminated.includes(index));
  currentScreen = 'result';
  render(`<div class="eyebrow">05 / Vyhodnocení</div><div class="result ${isImpostor ? 'good' : 'bad'}"><span class="pill">Hráč byl odhalen</span><h2>${escapeHtml(game.names[id])}</h2><h3>${isImpostor ? 'IMPOSTOR ODHALEN!' : 'TOHLE BYL CIVILISTA'}</h3><p class="muted">${isImpostor ? 'Skvělá práce. Jeden z impostorů je ze hry.' : 'Impostor stále uniká. Zkuste to znovu.'}</p></div><section class="section"><p class="muted">Zbývající impostorové: <strong>${remainingImpostors.length}</strong></p><button class="primary" id="continueRound">${remainingImpostors.length ? 'POKRAČOVAT VE HŘE' : 'UKÁZAT VÝSLEDEK KOLA'}</button><button class="secondary" id="endNow" style="margin-top:9px">ODHALIT VŠE / KONEC KOLA</button></section>`);
  $('#continueRound').onclick = () => remainingImpostors.length ? discussion() : endRound();
  $('#endNow').onclick = endRound;
}
function endRound() {
  clearInterval(timerHandle);
  currentScreen = 'end';
  const impostorNames = game.impostorIds.map(id => game.names[id]);
  render(`<div class="eyebrow">Konec kola</div><h1>Velké<br>odhalení.</h1><section class="result"><span class="pill">Tajné slovo bylo</span><div class="secret-word">${escapeHtml(game.secret.word)}</div><p class="muted">Kategorie: ${escapeHtml(game.secret.category)}</p></section><section class="section"><h3>Impostor${impostorNames.length > 1 ? 'ové' : ''}</h3>${impostorNames.map(name => `<div class="category-item"><strong>${escapeHtml(name)}</strong><span class="pill" style="color:#ff8790">IMPOSTOR</span></div>`).join('')}</section><button class="primary" id="samePlayers">NOVÉ KOLO SE STEJNÝMI HRÁČI</button><button class="secondary" id="settingsAgain" style="margin-top:9px">ZPĚT DO NASTAVENÍ</button>`);
  $('#samePlayers').onclick = () => startGame();
  $('#settingsAgain').onclick = setup;
}
function packs() {
  currentScreen = 'packs';
  const entries = Object.entries(settings.custom);
  render(`<div class="eyebrow">Knihovna</div><h1>Vlastní<br>balíčky.</h1><section class="section">${entries.length ? entries.map(([name, words]) => `<div class="category-item"><div><strong>${escapeHtml(name)}</strong><div class="muted small">${words.length} slov</div></div><button class="danger" data-delete-pack="${escapeHtml(name)}">SMAZAT</button></div>`).join('') : '<p class="muted">Zatím nemáte žádné vlastní balíčky. Vytvořte je v AI generátoru nebo importujte JSON.</p>'}</section><button class="primary" id="packAi">VYTVOŘIT BALÍČEK</button><button class="secondary" id="packBack" style="margin-top:9px">ZPĚT</button>`);
  document.querySelectorAll('[data-delete-pack]').forEach(button => button.onclick = () => { const name = button.dataset.deletePack; delete settings.custom[name]; settings.selected = settings.selected.filter(item => item !== name); saveSettings(); packs(); });
  $('#packAi').onclick = aiScreen; $('#packBack').onclick = home;
}
const aiPrompt = topic => `Vytvoř 20 originálních českých slovních hesel pro párty hru Impostor na téma: ${topic}. Vrať pouze validní JSON pole bez markdownu a bez dalšího textu. Každý objekt musí mít přesně klíče word a hint, obě hodnoty jednoslovné nebo krátké české výrazy. Formát: [{"word":"...","hint":"..."}]`;
function aiScreen() {
  currentScreen = 'ai';
  render(`<div class="eyebrow">Tvoje vlastní pravidla</div><h1>AI generátor<br>slov.</h1><section class="section"><div class="field"><label>TÉMA BALÍČKU</label><input id="aiTopic" placeholder="Např. Minecraft, Vánoce, škola..."></div><div class="field"><label>POČET SLOV</label><input id="aiCount" type="number" min="5" max="60" value="20"></div><div class="field"><label>GEMINI API KLÍČ</label><input id="apiKey" type="password" autocomplete="off" placeholder="Vložte svůj API klíč" value="${escapeHtml(settings.apiKey)}"></div><button class="primary" id="generate">VYGENEROVAT BALÍČEK</button><p class="muted small">Klíč se ukládá pouze v tomto prohlížeči. Požadavek odchází přímo na Gemini API.</p></section><section class="section"><h3>Bez API klíče?</h3><p class="muted">Zkopírujte prompt do libovolné AI, zkopírujte její JSON výstup a vložte ho níže.</p><button class="secondary" id="copyPrompt">ZKOPÍROVAT PŘIPRAVENÝ PROMPT</button><div class="field"><label>NÁZEV BALÍČKU</label><input id="importName" placeholder="Název kategorie"></div><div class="field"><label>JSON SLOV</label><textarea id="importJson" placeholder='[{"word":"Kostka","hint":"Hra"}]'></textarea></div><button class="primary" id="importPack">IMPORTOVAT JSON</button></section><button class="secondary" id="aiBack">ZPĚT</button>`);
  $('#apiKey').onchange = e => { settings.apiKey = e.target.value.trim(); saveSettings(); };
  $('#generate').onclick = generatePack;
  $('#copyPrompt').onclick = async () => { const topic = $('#aiTopic').value.trim() || 'zábavná česká témata'; await navigator.clipboard.writeText(aiPrompt(topic)); toast('Prompt zkopírován.'); };
  $('#importPack').onclick = importPack;
  $('#aiBack').onclick = packs;
}
async function generatePack() {
  const topic = $('#aiTopic').value.trim();
  const count = Math.max(5, Math.min(60, Number($('#aiCount').value) || 20));
  const key = $('#apiKey').value.trim();
  if (!topic) { toast('Zadejte téma balíčku.'); return; }
  if (!key) { toast('Nejdřív vložte Gemini API klíč.'); return; }
  settings.apiKey = key; saveSettings();
  const button = $('#generate'); button.disabled = true; button.textContent = 'GENERUJI…';
  try {
    const prompt = `Vytvoř přesně ${count} originálních českých hesel pro párty hru Impostor na téma: ${topic}. Vrať pouze validní JSON pole bez markdownu a dalšího textu. Každý objekt musí mít přesně klíče word a hint. word má být konkrétní heslo, hint krátká související nápověda. Formát: [{"word":"...","hint":"..."}]`;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json',temperature:0.9}}) });
    if (!response.ok) throw new Error(`API odpovědělo chybou ${response.status}. Zkontrolujte klíč a limit.`);
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('') || '';
    const words = parseWords(text);
    if (words.length < 5) throw new Error('AI vrátila příliš málo platných slov.');
    savePack(topic, words); toast(`Balíček „${topic}“ uložen.`); packs();
  } catch (error) { toast(error.message || 'Generování se nepodařilo.'); button.disabled = false; button.textContent = 'VYGENEROVAT BALÍČEK'; }
}
function parseWords(raw) {
  let value = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = value.indexOf('['), end = value.lastIndexOf(']');
  if (start >= 0 && end > start) value = value.slice(start, end + 1);
  const parsed = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error('JSON musí být pole objektů.');
  return parsed.map(item => ({ word:String(item.word || '').trim(), hint:String(item.hint || '').trim() })).filter(item => item.word && item.hint);
}
function savePack(name, words) {
  const cleanName = name.trim().slice(0, 40) || 'Vlastní balíček';
  settings.custom[cleanName] = words; if (!settings.selected.includes(cleanName)) settings.selected.push(cleanName); saveSettings();
}
function importPack() {
  const name = $('#importName').value.trim();
  if (!name) { toast('Zadejte název balíčku.'); return; }
  try { const words = parseWords($('#importJson').value); if (words.length < 5) throw new Error('Balíček musí obsahovat alespoň 5 platných slov.'); savePack(name, words); toast('Balíček úspěšně importován.'); packs(); }
  catch (error) { toast(error.message || 'JSON není platný.'); }
}
$('#settingsShortcut').onclick = () => setup();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
home();
