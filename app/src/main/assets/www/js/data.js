'use strict';
/* Shpongleland – spilldata: ferdigheter, gjenstander, oppskrifter, vesener og personer.
   Uoffisielt fanprosjekt inspirert av Shpongle. All grafikk, lyd og tekst er laget for dette spillet. */

const TICK_MS = 600;
const MAX_LVL = 99;
const XP_TABLE = [0, 0];
for (let l = 2; l <= MAX_LVL + 1; l++) XP_TABLE[l] = Math.floor(60 * (Math.pow(1.09, l - 1) - 1) / 0.09);
function lvlForXp(xp) { let l = 1; while (l < MAX_LVL && xp >= XP_TABLE[l + 1]) l++; return l; }

const SKILLS = [
  { id: 'attack', name: 'Angrep', icon: 'sword', c: '#e0574a' },
  { id: 'strength', name: 'Styrke', icon: 'fist', c: '#4fbf73' },
  { id: 'defence', name: 'Forsvar', icon: 'shieldS', c: '#4a8fe0' },
  { id: 'hitpoints', name: 'Helse', icon: 'heart', c: '#ff4d6d' },
  { id: 'prayer', name: 'Bevissthet', icon: 'eye', c: '#c77dff' },
  { id: 'woodcutting', name: 'Vedhogst', icon: 'axeS', c: '#c98a4a' },
  { id: 'firemaking', name: 'Bålbrenning', icon: 'flame', c: '#ff8c3a' },
  { id: 'fishing', name: 'Fiske', icon: 'fishS', c: '#2ec4d6' },
  { id: 'cooking', name: 'Matlaging', icon: 'pot', c: '#e86ad0' },
  { id: 'mining', name: 'Gruvedrift', icon: 'pickS', c: '#9aa3ad' },
  { id: 'smithing', name: 'Smiing', icon: 'anvil', c: '#c3cbd3' },
];
const SKILL = {};
SKILLS.forEach(s => (SKILL[s.id] = s));

/* ---------- Gjenstander ---------- */
const ITEMS = {};
function defItem(id, name, o) { return (ITEMS[id] = Object.assign({ id, name, value: 1, stack: false, ex: '' }, o)); }

defItem('mynter', 'Mynter', { stack: true, value: 1, icon: { k: 'coins' }, ex: 'Mynter med en spiral preget på hver side.' });

defItem('ved', 'Spiralved', { value: 4, icon: { k: 'log', c: '#8a4f7a', c2: '#ffcf8a' }, ex: 'Årringene snurrer i en evig spiral.' });
defItem('eik', 'Fraktalved', { value: 12, icon: { k: 'log', c: '#2f6f7a', c2: '#a8f0d8' }, ex: 'Jo nærmere du ser, jo mer ser du.' });
defItem('selje', 'Fløyteved', { value: 25, icon: { k: 'log', c: '#7d8a2e', c2: '#f4f0a0' }, ex: 'Den plystrer lavt når vinden blåser gjennom.' });
defItem('barlind', 'Evighetsved', { value: 90, icon: { k: 'log', c: '#30245e', c2: '#d9a8ff' }, ex: 'Ingenting varer, men ingenting går tapt.' });
defItem('floytefrukt', 'Fløytefrukt', { value: 30, heal: 6, levitate: 1, icon: { k: 'fruit' }, ex: 'En frukt formet som en liten fløyte. Den nynner.' });

defItem('kobbermalm', 'Kobbermalm', { value: 5, icon: { k: 'ore', c: '#ff8a3d' }, ex: 'Molekylene her sjonglerer kobber.' });
defItem('tinnmalm', 'Tinnmalm', { value: 5, icon: { k: 'ore', c: '#e6ecf5' }, ex: 'Stein med tinn i.' });
defItem('jernmalm', 'Jernmalm', { value: 18, icon: { k: 'ore', c: '#c0503a' }, ex: 'Rustrød jernmalm.' });
defItem('kull', 'Kull', { value: 28, icon: { k: 'ore', c: '#1d1f24' }, ex: 'Svart kull som brenner varmt.' });
defItem('gullmalm', 'Gullmalm', { value: 50, icon: { k: 'ore', c: '#ffd23f' }, ex: 'Det glitrer i alle regnbuens farger!' });

defItem('bronsebarre', 'Bronsebarre', { value: 14, icon: { k: 'bar', c: '#d48a3f' }, ex: 'En barre av bronse.' });
defItem('jernbarre', 'Jernbarre', { value: 45, icon: { k: 'bar', c: '#8d949c' }, ex: 'En barre av jern.' });
defItem('stalbarre', 'Stålbarre', { value: 110, icon: { k: 'bar', c: '#c9d4de' }, ex: 'En barre av herdet stål.' });
defItem('gullbarre', 'Gullbarre', { value: 180, icon: { k: 'bar', c: '#ffd23f' }, ex: 'Tung, gul og verdifull.' });

defItem('raa_reke', 'Rå kosmoreker', { value: 3, icon: { k: 'shrimp', c: '#e0a6c8' }, ex: 'Små reker som blinker som stjerner.' });
defItem('reke', 'Kosmoreker', { value: 6, heal: 3, icon: { k: 'shrimp', c: '#ff6a3d' }, ex: 'Nystekte og glitrende.' });
defItem('raa_sild', 'Rå regnbuesild', { value: 6, icon: { k: 'fish', c: '#9fd0e8', rainbow: 1 }, ex: 'Skjellene skifter farge.' });
defItem('sild', 'Regnbuesild', { value: 10, heal: 5, icon: { k: 'fish', c: '#d99550' }, ex: 'Lukter av salig bevissthet.' });
defItem('raa_orret', 'Rå stjerneørret', { value: 16, icon: { k: 'fish', c: '#8fbf9e', spots: 1 }, ex: 'Prikkene ligner stjernebilder.' });
defItem('orret', 'Stjerneørret', { value: 24, heal: 7, icon: { k: 'fish', c: '#c27a3e', spots: 1 }, ex: 'Sprø skinn, myk stjernesmak.' });
defItem('raa_laks', 'Rå drømmelaks', { value: 28, icon: { k: 'fish', c: '#e0b0d8', big: 1 }, ex: 'Den svømmer selv i drømmene dine.' });
defItem('laks', 'Drømmelaks', { value: 40, heal: 9, icon: { k: 'fish', c: '#ff7a5c', big: 1 }, ex: 'Rosa, stekt og ubeskrivelig god.' });
defItem('brent_fisk', 'Brent fisk', { value: 1, icon: { k: 'fish', c: '#2b2522' }, ex: 'Den er svidd til kull.' });

defItem('raa_kylling', 'Rå kosmokylling', { value: 2, icon: { k: 'leg', c: '#f2b8d8' }, ex: 'Den lyser svakt. Stek den først.' });
defItem('kylling', 'Kosmokylling', { value: 6, heal: 3, icon: { k: 'leg', c: '#d0803a' }, ex: 'Gyllen og sprø.' });
defItem('raatt_kjott', 'Rått fraktalkjøtt', { value: 3, icon: { k: 'steak', c: '#d9476a' }, ex: 'Mønsteret gjentar seg i det uendelige.' });
defItem('stekt_kjott', 'Fraktalstek', { value: 8, heal: 4, icon: { k: 'steak', c: '#8a4a24' }, ex: 'Godt stekt fraktalgris.' });
defItem('brent_kjott', 'Brent kjøtt', { value: 1, icon: { k: 'steak', c: '#2b2522' }, ex: 'Svart og trist.' });
defItem('te', 'Kopp te', { value: 12, heal: 4, icon: { k: 'tea' }, ex: 'Varm te. Perfekt for en liten tedøs.' });

defItem('bein', 'Bein', { value: 2, bury: 5, icon: { k: 'bone' }, ex: 'Bein. Begrav dem for å utvide bevisstheten.' });
defItem('store_bein', 'Store bein', { value: 12, bury: 15, icon: { k: 'bone', big: 1 }, ex: 'Store, tunge knokler.' });
defItem('krystall', 'Bevissthetskrystall', { value: 150, bury: 80, buryVerb: 'Mediter', icon: { k: 'crystal' }, ex: 'Den pulserer i takt med tankene dine.' });

defItem('fjaer', 'Kosmisk fjær', { stack: true, value: 2, icon: { k: 'feather' }, ex: 'Brukes som agn til fluefiske.' });
defItem('agn', 'Agn', { stack: true, value: 1, icon: { k: 'bait' }, ex: 'Sprellende mark. Fisken elsker det.' });
defItem('linse', 'Periskoplinse', { value: 45, icon: { k: 'lens' }, ex: 'Alt du ser gjennom den, ser tilbake.' });

defItem('fyrstaal', 'Fyrstål', { value: 4, icon: { k: 'tinder' }, ex: 'Til å tenne bål med.' });
defItem('hammer', 'Hammer', { value: 6, icon: { k: 'hammer' }, ex: 'Trengs for å smi på ambolten.' });
defItem('garn', 'Fiskegarn', { value: 8, icon: { k: 'net' }, ex: 'Et lite garn for kosmoreker.' });
defItem('fiskestang', 'Fiskestang', { value: 12, icon: { k: 'rod' }, ex: 'Brukes med agn.' });
defItem('fluestang', 'Fluestang', { value: 30, icon: { k: 'rod', fly: 1 }, ex: 'Brukes med kosmiske fjær i elva.' });

defItem('tresverd', 'Tresverd', { value: 2, icon: { k: 'sword', c: '#c08a58', d: '#6a4a2a' }, equip: { slot: 'weapon', acc: 2, str: 2, req: {} }, ex: 'Et øvingssverd av spiralved.' });
defItem('spiralkappe', 'Spiralkappe', { value: 160, icon: { k: 'cape', c: '#7a3fbf', d: '#ffd23f' }, equip: { slot: 'cape', def: 2, req: {} }, wear: { cape: '#7a3fbf' }, ex: 'En lilla kappe brodert med gylne spiraler.' });
defItem('dampkappe', 'Dampkappe', { value: 900, icon: { k: 'cape', c: '#9fe8ff', d: '#4a5fa0', glow: 1 }, equip: { slot: 'cape', acc: 2, str: 1, def: 7, req: { defence: 20 } }, wear: { cape: '#8fdcf0', capeGlow: 1 }, ex: 'Vevd av damp og gamle rykter. Den blafrer selv når det er vindstille.' });
defItem('tredje_oye', 'Tredje øye-amulett', { value: 1200, icon: { k: 'amulet', c: '#c77dff' }, equip: { slot: 'neck', acc: 8, str: 4, def: 3, req: {} }, wear: { third: 1 }, ex: 'Gjennom den ser du det de andre bare drømmer om.' });
defItem('dampessens', 'Dampessens', { value: 0, icon: { k: 'crystal' }, quest: 1, ex: 'Et rykte som har kondensert til en dråpe. Den hvisker.' });
defItem('frostsverd', 'Molekylsverd', { value: 4000, icon: { k: 'sword', c: '#b8f2ff', d: '#7a3fbf', glow: 1 }, equip: { slot: 'weapon', acc: 34, str: 32, req: { attack: 40 } }, ex: 'Molekylene i bladet sjonglerer seg selv.' });

const METALS = {
  bronse: { name: 'Bronse', c: '#d48a3f', d: '#7a4a1c', lvl: 1, tier: 1, bar: 'bronsebarre', xp: 12.5, val: 10 },
  jern: { name: 'Jern', c: '#8d949c', d: '#4c5259', lvl: 15, tier: 2, bar: 'jernbarre', xp: 25, val: 34 },
  stal: { name: 'Stål', c: '#c9d4de', d: '#66727e', lvl: 30, tier: 3, bar: 'stalbarre', xp: 37.5, val: 85 },
};
const GEAR = {
  dolk: { n: 'dolk', off: 0, bars: 1, slot: 'weapon', icon: 'dagger', acc: [4, 8, 12], str: [3, 6, 10] },
  oks: { n: 'øks', off: 1, bars: 1, slot: 'weapon', icon: 'axe', acc: [2, 4, 6], str: [3, 5, 8], tool: 'axe' },
  hakke: { n: 'hakke', off: 2, bars: 1, slot: 'weapon', icon: 'pick', acc: [2, 4, 6], str: [3, 5, 8], tool: 'pick' },
  sverd: { n: 'sverd', off: 4, bars: 1, slot: 'weapon', icon: 'sword', acc: [7, 12, 18], str: [6, 11, 16] },
  hjelm: { n: 'hjelm', off: 5, bars: 1, slot: 'head', icon: 'helm', def: [3, 5, 8] },
  skjold: { n: 'skjold', off: 8, bars: 2, slot: 'shield', icon: 'shield', def: [5, 8, 12] },
  brynje: { n: 'brynje', off: 12, bars: 3, slot: 'body', icon: 'body', def: [8, 14, 21] },
};
const SMITH = [];
for (const mk in METALS) {
  const m = METALS[mk], ti = m.tier - 1, reqLvl = [1, 10, 20][ti];
  for (const gk in GEAR) {
    const g = GEAR[gk], id = mk + '_' + gk;
    const eq = { slot: g.slot, acc: g.acc ? g.acc[ti] : 0, str: g.str ? g.str[ti] : 0, def: g.def ? g.def[ti] : 0, req: {} };
    eq.req[g.slot === 'weapon' ? 'attack' : 'defence'] = reqLvl;
    const o = { value: Math.round(m.val * g.bars * (1 + g.off * 0.08)), icon: { k: g.icon, c: m.c, d: m.d }, equip: eq, metal: mk,
      ex: `${g.slot === 'weapon' ? 'Et våpen' : 'Rustning'} av ${m.name.toLowerCase()}.` };
    if (g.tool) { o.tool = { type: g.tool, tier: m.tier, lvl: reqLvl }; o.ex = g.tool === 'axe' ? 'Til å hogge trær med.' : 'Til å hakke malm med.'; }
    defItem(id, m.name + g.n, o);
    SMITH.push({ out: id, metal: mk, bar: m.bar, bars: g.bars, lvl: m.lvl + g.off, xp: m.xp * g.bars });
  }
}

/* ---------- Ressurser og oppskrifter ---------- */
const TREES = {
  tre: { name: 'Spiraltre', lvl: 1, xp: 25, log: 'ved', dep: 0.28, respawn: 14 },
  eik: { name: 'Fraktaltre', lvl: 15, xp: 40, log: 'eik', dep: 1 / 6, respawn: 24 },
  selje: { name: 'Fløytefrukttre', lvl: 30, xp: 70, log: 'selje', dep: 1 / 8, respawn: 34, bonus: 'floytefrukt' },
  barlind: { name: 'Evighetstre', lvl: 50, xp: 150, log: 'barlind', dep: 1 / 10, respawn: 70 },
};
const FIRE = { ved: { lvl: 1, xp: 40 }, eik: { lvl: 15, xp: 60 }, selje: { lvl: 30, xp: 90 }, barlind: { lvl: 50, xp: 200 } };
const ROCKS = {
  kobber: { name: 'Kobberstein', lvl: 1, xp: 18, ore: 'kobbermalm', respawn: 4, c: '#ff8a3d' },
  tinn: { name: 'Tinnstein', lvl: 1, xp: 18, ore: 'tinnmalm', respawn: 4, c: '#e6ecf5' },
  jern: { name: 'Jernstein', lvl: 15, xp: 35, ore: 'jernmalm', respawn: 9, c: '#c0503a' },
  kull: { name: 'Kullstein', lvl: 30, xp: 50, ore: 'kull', respawn: 30, c: '#1d1f24' },
  gull: { name: 'Gullstein', lvl: 40, xp: 65, ore: 'gullmalm', respawn: 60, c: '#ffd23f' },
};
const FISHSPOTS = {
  garn: { verb: 'Kast garn', tool: 'garn', toolName: 'et fiskegarn', catches: [{ fish: 'raa_reke', lvl: 1, xp: 10 }] },
  agn: { verb: 'Agnfiske', tool: 'fiskestang', toolName: 'en fiskestang', bait: 'agn', catches: [{ fish: 'raa_sild', lvl: 5, xp: 20 }] },
  flue: { verb: 'Fluefiske', tool: 'fluestang', toolName: 'en fluestang', bait: 'fjaer', catches: [{ fish: 'raa_laks', lvl: 30, xp: 70 }, { fish: 'raa_orret', lvl: 20, xp: 50 }] },
};
const COOK = {
  raa_reke: { out: 'reke', burnt: 'brent_fisk', lvl: 1, xp: 30 },
  raa_kylling: { out: 'kylling', burnt: 'brent_kjott', lvl: 1, xp: 30 },
  raatt_kjott: { out: 'stekt_kjott', burnt: 'brent_kjott', lvl: 1, xp: 30 },
  raa_sild: { out: 'sild', burnt: 'brent_fisk', lvl: 5, xp: 40 },
  raa_orret: { out: 'orret', burnt: 'brent_fisk', lvl: 15, xp: 70 },
  raa_laks: { out: 'laks', burnt: 'brent_fisk', lvl: 25, xp: 90 },
};
const SMELT = [
  { out: 'bronsebarre', need: [['kobbermalm', 1], ['tinnmalm', 1]], lvl: 1, xp: 6 },
  { out: 'jernbarre', need: [['jernmalm', 1]], lvl: 15, xp: 12.5, chance: 0.8 },
  { out: 'stalbarre', need: [['jernmalm', 1], ['kull', 2]], lvl: 30, xp: 17.5 },
  { out: 'gullbarre', need: [['gullmalm', 1]], lvl: 40, xp: 22.5 },
];

/* ---------- Vesener ---------- */
const MONSTERS = {
  rotte: { name: 'Sporerotte', lvl: 1, hp: 3, att: 1, def: 1, max: 1, speed: 4, respawn: 20, draw: 'rat', ex: 'Lysende sporer drysser fra pelsen.',
    drops: [['bein', 1, 1, 1], ['mynter', 1, 4, 0.5]] },
  hone: { name: 'Kosmisk høne', lvl: 1, hp: 3, att: 1, def: 1, max: 1, speed: 4, respawn: 20, draw: 'hen', ex: 'Fjærene har alle regnbuens farger. Klukk.',
    drops: [['bein', 1, 1, 1], ['raa_kylling', 1, 1, 1], ['fjaer', 4, 12, 1]] },
  villsvin: { name: 'Fraktalgris', lvl: 6, hp: 10, att: 6, def: 5, max: 2, speed: 4, respawn: 30, draw: 'boar', ex: 'Hver bust er en liten kopi av grisen.',
    drops: [['bein', 1, 1, 1], ['raatt_kjott', 1, 1, 1], ['mynter', 2, 15, 0.6]] },
  skogtroll: { name: 'Sporetroll', lvl: 14, hp: 20, att: 12, def: 11, max: 3, speed: 5, respawn: 35, draw: 'troll', ex: 'Det vokser sopp på skuldrene hans.',
    drops: [['store_bein', 1, 1, 1], ['mynter', 8, 45, 0.8], ['jernmalm', 1, 2, 0.15], ['kull', 1, 1, 0.1], ['jern_sverd', 1, 1, 0.04], ['jern_hjelm', 1, 1, 0.05]] },
  varg: { name: 'Periskopvesen', lvl: 24, hp: 30, att: 24, def: 20, max: 5, speed: 4, respawn: 35, draw: 'eye', aggro: true, ex: 'Et øye på stilk som ser rett inn i bevisstheten din.',
    drops: [['bein', 1, 1, 1], ['linse', 1, 1, 0.35], ['mynter', 15, 60, 0.7]] },
  draug: { name: 'Lysdrakt', lvl: 38, hp: 45, att: 36, def: 34, max: 7, speed: 5, respawn: 40, draw: 'suit', aggro: true, ex: 'En usynlig mann i en fluorescerende drakt.',
    drops: [['store_bein', 1, 1, 1], ['mynter', 40, 160, 0.8], ['stalbarre', 1, 1, 0.2], ['gullmalm', 1, 3, 0.2], ['stal_sverd', 1, 1, 0.05], ['stal_hjelm', 1, 1, 0.05]] },
  jotun: { name: 'Hjernen i fisketanken', lvl: 72, hp: 150, att: 65, def: 60, max: 13, speed: 5, respawn: 150, draw: 'brain', aggro: true, size: 1.7,
    ex: 'En enorm hjerne som drømmer hele Shpongleland – og drømmen har blitt et mareritt.',
    drops: [['krystall', 1, 1, 1], ['mynter', 300, 900, 1], ['frostsverd', 1, 1, 0.15], ['stal_brynje', 1, 1, 0.25], ['gullbarre', 2, 5, 0.5]] },
};

/* ---------- Personer ---------- */
const NPCS = {
  eldrid: { name: 'Lumi', role: 'Lingvistisk mystiker', opts: ['Snakk med'], ex: 'Hun snakker flytende shpongolesisk.',
    look: { skin: '#eac7a4', hair: '#f0e6ff', style: 'long', shirt: '#7a3fbf', pants: '#2e1f4a', cape: '#ff6b3d', third: 1 } },
  sigrun: { name: 'Sigrun', role: 'Vokter av Rom 23', opts: ['Bank', 'Snakk med'], reach: 2, ex: 'Hun vet nøyaktig hva som ligger i Rom 23.',
    look: { skin: '#d9a77f', hair: '#3a2418', style: 'bun', shirt: '#1f8a7a', pants: '#2a2a30' } },
  torvald: { name: 'Torvald', role: 'Tekjøpmann', opts: ['Handel', 'Snakk med'], reach: 2, shop: 'handel', ex: 'Han er i en evig, blid tedøs.',
    look: { skin: '#e8b98f', hair: '#c0602a', style: 'short', beard: '#c0602a', shirt: '#e0a030', pants: '#4a3a2a', apron: '#fff0d8' } },
  haldor: { name: 'Haldor', role: 'Molekylsmed', opts: ['Snakk med'], ex: 'Han sjonglerer glødende molekyler med bare hender.',
    look: { skin: '#c98e62', hair: '#1e1a18', style: 'bald', beard: '#2a2420', shirt: '#7a3b6a', pants: '#3a3030', apron: '#5a3a24', goggles: 1 } },
  kari: { name: 'Kari', role: 'Bonde på Dorset-gården', opts: ['Snakk med'], ex: 'Hun ser verden litt annerledes enn de fleste.',
    look: { skin: '#f0caa8', hair: '#ff9a3d', style: 'braid', shirt: '#d13b7a', pants: '#3b4f9a' } },
  ola: { name: 'Ola', role: 'Fisker', opts: ['Snakk med', 'Handel'], reach: 1, shop: 'fiske', ex: 'Lukter av sjø, tjære og salig bevissthet.',
    look: { skin: '#d8a07a', hair: '#9a9a9a', style: 'short', beard: '#b0b0b0', shirt: '#2f7f9f', pants: '#3a3a3a', hat: '#ffd23f' } },
  dagny: { name: 'Dagny', role: 'Gravlundsvokter', opts: ['Snakk med'], ex: 'Hun har voktet gravlunden så lenge at hun selv har begynt å dampe litt.',
    look: { skin: '#e6c2a2', hair: '#b8c8d8', style: 'bun', shirt: '#4a5fa0', pants: '#2a2a3a', cape: '#6a7fc0' } },
  vera: { name: 'Vera', role: 'Kurator i Bevissthetsmuseet', opts: ['Snakk med'], ex: 'Hun katalogiserer ting som bare finnes når ingen ser på dem.',
    look: { skin: '#c68b5e', hair: '#1e1a30', style: 'braid', shirt: '#7a3fbf', pants: '#2e1f4a', goggles: 1 } },
  floyte: { name: 'Fløytemesteren', role: '', opts: ['Snakk med'], ex: 'Tonene fra fløyta hans blir til små fugler.',
    look: { skin: '#d9a07c', hair: '#f4f4f4', style: 'long', beard: '#f4f4f4', shirt: '#ff6b3d', pants: '#5a2a7a', flute: 1 } },
  borger: { name: 'Svevende borger', role: '', opts: ['Snakk med'], float: 1, ex: 'Et stolt medlem av Levitasjonsnasjonen.',
    look: { skin: '#e2b48e', hair: '#5a3a22', style: 'short', shirt: '#3fbf9f', pants: '#3f3a62' } },
  borger2: { name: 'Svevende borger', role: '', opts: ['Snakk med'], float: 1, ex: 'Føttene hennes rører aldri bakken.',
    look: { skin: '#c9946c', hair: '#2a2a2a', style: 'long', shirt: '#bf3f9f', pants: '#2f3340' } },
};

const SHOPS = {
  handel: { name: 'Tedøs-handelen', keeper: 'Torvald', stock: ['bronse_oks', 'bronse_hakke', 'fyrstaal', 'hammer', 'garn', 'fiskestang', 'fluestang', 'agn', 'fjaer', 'te', 'bronse_sverd', 'bronse_hjelm', 'bronse_skjold', 'spiralkappe'] },
  // Ola betaler bedre for fisk (60 % av verdien i stedet for 40 %)
  fiske: { name: 'Olas fiskebu', keeper: 'Ola', stock: ['garn', 'fiskestang', 'fluestang', 'agn', 'fjaer', 'reke', 'sild'],
    pays: ['raa_reke', 'reke', 'raa_sild', 'sild', 'raa_orret', 'orret', 'raa_laks', 'laks'] },
};

const QUESTS = [
  { id: 'rotter', name: 'Sporeplagen', qp: 1, start: 'Snakk med Kari på Dorset-gården sørvest for Shpongleby.' },
  { id: 'smed', name: 'Molekylsjonglørens lærling', qp: 1, start: 'Snakk med smeden Haldor i Molekylsmia sør for torget.' },
  { id: 'fest', name: 'En ny måte å si hurra på', qp: 1, start: 'Snakk med fiskeren Ola ved brygga i vest.' },
  { id: 'damp', name: 'Damprykter', qp: 1, start: 'Snakk med gravlundsvokteren Dagny ved stien til myra i sørøst.' },
  { id: 'oye', name: 'Det tredje øyet', qp: 1, start: 'Snakk med kuratoren Vera i Bevissthetsmuseet nord for torget.' },
  { id: 'jotun', name: 'Hjernen i fisketanken', qp: 2, start: 'Snakk med Lumi på torget i Shpongleby.' },
];

const START_LOOKS = {
  hair: ['#2b1d14', '#c0602a', '#ffd23f', '#ff6bb5', '#7a3fbf', '#3fd0c0'],
  skin: ['#f3d2b3', '#e2b08a', '#c68b5e', '#9a6440', '#6e4428'],
  shirt: ['#7a3fbf', '#ff6b3d', '#1f8a7a', '#d13b7a', '#3b6fd0', '#ffd23f'],
  pants: ['#2e1f4a', '#4a3a2a', '#1f3f5f', '#3f4a2f', '#5a2a4a'],
  style: ['short', 'long', 'bald', 'braid'],
};

const PLACES = [
  // [x0,y0,x1,y1,name] – first match wins
  [31, 28, 51, 61, 'Shpongleby'],
  [12, 60, 36, 86, 'Dorset-gården'],
  [14, 2, 36, 12, 'Botaniske dimensjoner'],
  [10, 2, 55, 36, 'Sporeskogen'],
  [0, 0, 13, 96, 'Havet av salig bevissthet'],
  [62, 52, 90, 73, 'Molekylgruvene'],
  [94, 2, 110, 14, 'Sannhetens guddommelige topp'],
  [84, 0, 112, 36, 'Stjernefjellet'],
  [90, 74, 108, 90, 'Dampryktenes gravlund'],
  [84, 64, 112, 96, 'Myra bak lukkede øyelokk'],
  [52, 72, 84, 96, 'Shpongle-sjøen'],
  [62, 12, 90, 48, 'Fraktalskogen'],
  [52, 0, 64, 70, 'Fløytefruktelva'],
];
function placeName(x, y) { for (const p of PLACES) if (x >= p[0] && y >= p[1] && x <= p[2] && y <= p[3]) return p[4]; return 'Shpongleland'; }
