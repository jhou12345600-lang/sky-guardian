// 蒼穹守望：台灣空軍 — 遊戲資料
export const MAP_SCALE = 1 / 3;          // 水平地圖比例（台灣縮為 1/3，飛行速度維持真實）
export const LON0 = 120.95, LAT0 = 23.7;
export function ll2xz(lon, lat) {
  return { x: (lon - LON0) * 111320 * Math.cos(LAT0 * Math.PI / 180) * MAP_SCALE, z: -(lat - LAT0) * 110574 * MAP_SCALE };
}

export const JETS = {
  f16: {
    id: 'f16', cat: 'fighter', name: 'F-16V 戰隼', short: 'F-16V', tag: '多用途戰機・均衡型',
    desc: '第四聯隊與第五聯隊的主力機種。線傳飛控反應靈敏、滾轉快速，推力與操控最均衡，適合各類任務，新手與老手都好上手。',
    serial: '6672', home: 'chiayi',
    stats: { 速度: 86, 機動: 92, 爬升: 90, 航程: 82 },
    fm: { thrustMil: 7.6, thrustAB: 12.8, vmax: 590, stall: 62, maxG: 9, roll: 4.2, pitch: 0.62, yaw: 0.35, fuel: 1500, burnMil: 1.0, burnAB: 4.2, altPerf: 0.85, missiles: 6 },
    eye: [0, 1.05, -3.55]
  },
  m2000: {
    id: 'm2000', cat: 'fighter', name: '幻象 2000-5', short: '幻象 2000-5', tag: '高空攔截・三角翼',
    desc: '駐防新竹第二聯隊。無尾三角翼帶來獨特手感：高空性能出色、極速最高，但大角度轉彎時能量流失較快，需要精準管理速度。',
    serial: '2041', home: 'hsinchu',
    stats: { 速度: 95, 機動: 80, 爬升: 94, 航程: 78 },
    fm: { thrustMil: 7.0, thrustAB: 12.4, vmax: 640, stall: 58, maxG: 9, roll: 3.8, pitch: 0.58, yaw: 0.3, fuel: 1400, burnMil: 1.05, burnAB: 4.4, altPerf: 1.0, deltaBleed: 1.6, missiles: 4 },
    eye: [0, 1.0, -3.0]
  },
  idf: {
    id: 'idf', cat: 'fighter', name: 'IDF 經國號', short: 'F-CK-1 經國號', tag: '國造戰機・雙發動機',
    desc: '台灣自行研發的雙發動機戰機，駐防清泉崗第三聯隊與台南第一聯隊。低空操控穩定、起降性能好，駕駛艙與外型獨樹一格。',
    serial: '1427', home: 'cck',
    stats: { 速度: 82, 機動: 88, 爬升: 84, 航程: 74 },
    fm: { thrustMil: 7.2, thrustAB: 11.6, vmax: 560, stall: 60, maxG: 8.5, roll: 4.0, pitch: 0.6, yaw: 0.38, fuel: 1300, burnMil: 1.0, burnAB: 4.0, altPerf: 0.8, missiles: 4 },
    eye: [0, 1.0, -3.3]
  },
  f16b70: {
    id: 'f16b70', cat: 'fighter', name: 'F-16 Block 70 新式戰隼', short: 'F-16 Block 70', tag: '新造多用途戰機・最新型',
    desc: '2026 年 10 月起陸續交機的新造 F-16 Block 70，編入志航基地第七聯隊。推力與航程比升級版 F-16V 更好，滾轉反應一樣靈敏，是目前空軍最新的戰機。',
    serial: '6727', home: 'chihhang',
    stats: { 速度: 88, 機動: 93, 爬升: 92, 航程: 90 },
    fm: { thrustMil: 7.9, thrustAB: 13.2, vmax: 600, stall: 63, maxG: 9, roll: 4.3, pitch: 0.63, yaw: 0.35, fuel: 1750, burnMil: 1.0, burnAB: 4.2, altPerf: 0.88, missiles: 6 },
    eye: [0, 1.05, -3.55]
  },
  f5: {
    id: 'f5', cat: 'fighter', name: 'F-5E 虎二式', short: 'F-5E 虎二式', tag: '輕型戰鬥機・經典退役機種',
    desc: '曾經長年守護台灣天空的經典輕型戰鬥機，2024 年自第七聯隊除役。遊戲中以紀念機開放駕駛：機身小巧、低空靈活，但推力與航程較弱，只掛 2 枚飛彈。',
    serial: '5235', home: 'chihhang',
    stats: { 速度: 70, 機動: 84, 爬升: 72, 航程: 62 },
    fm: { thrustMil: 6.2, thrustAB: 9.6, vmax: 480, stall: 66, maxG: 7.3, roll: 4.4, pitch: 0.58, yaw: 0.4, fuel: 1050, burnMil: 1.0, burnAB: 3.8, altPerf: 0.7, missiles: 2 },
    eye: [0, 1.0, -3.4]
  },
  t5: {
    id: 't5', cat: 'trainer', name: 'T-5 勇鷹 高級教練機', short: 'T-5 勇鷹', tag: '國造高級教練機・可掛訓練武裝',
    desc: '國造新一代高級噴射教練機，雙發動機、前後座艙視野極佳，失速速度低、起降穩定，最適合飛行學員熟悉噴射機。可掛 2 枚訓練用飛彈參與演習。',
    serial: '1906', home: 'tainan',
    stats: { 速度: 72, 機動: 82, 爬升: 74, 航程: 70 },
    fm: { thrustMil: 6.3, thrustAB: 9.2, vmax: 470, stall: 54, maxG: 7.3, roll: 3.9, pitch: 0.6, yaw: 0.38, fuel: 1150, burnMil: 0.9, burnAB: 3.6, altPerf: 0.7, missiles: 2 },
    eye: [0, 1.05, -2.9]
  },
  // ---- 直升機 ----
  ah64: { id: 'ah64', cat: 'heli', name: 'AH-64E 阿帕契 攻擊直升機', short: 'AH-64E 阿帕契', tag: '攻擊直升機・陸軍航特部',
    desc: '陸軍最強的攻擊直升機，桅頂長弓雷達與機鼻 30 公厘鏈砲，短翼可掛刺針空對空飛彈。速度快、火力強，適合攔截無人機與敵方直升機。',
    serial: '801', home: 'hsinchu', stats: { 速度: 82, 機動: 84, 爬升: 86, 航程: 70 },
    fm: { heli: true, vmax: 82, climb: 12, accel: 5, turn: .52, fuel: 1500, burnMil: .62, ceil: 6400, maxG: 3.5, stall: 0, missiles: 4, gun: true }, eye: [0, .8, -3.3] },
  ah1w: { id: 'ah1w', cat: 'heli', name: 'AH-1W 超級眼鏡蛇', short: 'AH-1W 超級眼鏡蛇', tag: '攻擊直升機・陸軍航特部',
    desc: '機身窄長的縱列座艙攻擊直升機，雙葉旋翼、機鼻 20 公厘機砲，可掛響尾蛇空對空飛彈。轉向靈活，是陸軍數量最多的攻擊直升機。',
    serial: '531', home: 'cck', stats: { 速度: 78, 機動: 88, 爬升: 80, 航程: 66 },
    fm: { heli: true, vmax: 78, climb: 11, accel: 5, turn: .58, fuel: 1400, burnMil: .6, ceil: 6000, maxG: 3.5, stall: 0, missiles: 4, gun: true }, eye: [0, .8, -2.7] },
  oh58: { id: 'oh58', cat: 'heli', name: 'OH-58D 戰士 偵搜直升機', short: 'OH-58D 戰士', tag: '偵搜直升機・桅頂瞄準器',
    desc: '輕型武裝偵搜直升機，旋翼上方的球形瞄準器能遠距搜索目標。體積小、低空隱密，可掛刺針飛彈與機槍莢艙，最適合偵照與搜索任務。',
    serial: '612', home: 'cck', stats: { 速度: 66, 機動: 86, 爬升: 74, 航程: 64 },
    fm: { heli: true, vmax: 66, climb: 9.5, accel: 4.6, turn: .62, fuel: 1300, burnMil: .5, ceil: 5800, maxG: 3, stall: 0, missiles: 2, gun: true }, eye: [.45, .8, -3.0] },
  uh60: { id: 'uh60', cat: 'heli', name: 'UH-60M 黑鷹 通用直升機', short: 'UH-60M 黑鷹', tag: '通用直升機・搜救與運輸',
    desc: '陸軍、空軍救護隊與空勤單位共同使用的主力通用直升機，可執行搜救吊掛、山區後送與人員運輸。艙門機槍可自衛。',
    serial: '901', home: 'hsinchu', stats: { 速度: 82, 機動: 76, 爬升: 80, 航程: 78 },
    fm: { heli: true, vmax: 82, climb: 10.5, accel: 4.6, turn: .5, fuel: 1700, burnMil: .7, ceil: 5800, maxG: 3, stall: 0, missiles: 0, gun: true }, eye: [.45, .85, -5.7] },
  ch47: { id: 'ch47', cat: 'heli', name: 'CH-47SD 契努克 重型運輸直升機', short: 'CH-47SD 契努克', tag: '重型運輸直升機・縱列雙旋翼',
    desc: '前後兩組旋翼的重型運輸直升機，速度快、載重大，負責物資空運、救災與山區後送。艙門機槍可自衛，轉向較慢。',
    serial: '7301', home: 'cck', stats: { 速度: 84, 機動: 60, 爬升: 76, 航程: 84 },
    fm: { heli: true, vmax: 85, climb: 9, accel: 3.8, turn: .4, fuel: 2000, burnMil: .85, ceil: 5600, maxG: 2.5, stall: 0, missiles: 0, gun: true }, eye: [.45, .95, -6.3] },
  th67: { id: 'th67', cat: 'heli', name: 'TH-67A 教練直升機', short: 'TH-67A', tag: '初級教練直升機・飛行學員',
    desc: '陸軍航空訓練用的輕型直升機，操作溫和、反應穩定，是每位直升機飛行員的第一架座機。無武裝，遇到不明目標只能伴飛監控回報。',
    serial: '165', home: 'tainan', stats: { 速度: 60, 機動: 78, 爬升: 64, 航程: 60 },
    fm: { heli: true, vmax: 60, climb: 7.5, accel: 4.2, turn: .55, fuel: 1100, burnMil: .4, ceil: 5000, maxG: 2.5, stall: 0, missiles: 0, gun: false }, eye: [.45, .8, -2.8] },
  s70c: { id: 's70c', cat: 'heli', name: 'S-70C(M) 海鷹 反潛直升機', short: 'S-70C 海鷹', tag: '海軍反潛直升機・海上搜救',
    desc: '海軍艦載反潛直升機，機腹搜索雷達擅長海面搜索，常執行海上搜救吊掛與海域巡邏。艙門機槍可自衛。',
    serial: '702', home: 'hualien', stats: { 速度: 80, 機動: 74, 爬升: 78, 航程: 80 },
    fm: { heli: true, vmax: 80, climb: 10, accel: 4.5, turn: .5, fuel: 1700, burnMil: .7, ceil: 5600, maxG: 3, stall: 0, missiles: 0, gun: true }, eye: [.45, .85, -5.7] },
  md500: { id: 'md500', cat: 'heli', name: 'MD-500 反潛直升機', short: 'MD-500', tag: '海軍輕型直升機・蛋形機身',
    desc: '圓滾滾蛋形機身的輕型直升機，五葉旋翼、小巧靈活，適合近岸巡邏與海面識別。無武裝。',
    serial: '501', home: 'tainan', stats: { 速度: 70, 機動: 90, 爬升: 76, 航程: 58 },
    fm: { heli: true, vmax: 70, climb: 9.5, accel: 5, turn: .66, fuel: 1000, burnMil: .42, ceil: 5200, maxG: 3, stall: 0, missiles: 0, gun: false }, eye: [.45, .8, -1.8] },
  ec225: { id: 'ec225', cat: 'heli', name: 'EC-225 超級美洲豹', short: 'EC-225', tag: '中型直升機・救護與運輸',
    desc: '大型雙發動機運輸直升機，五葉旋翼、航程長、座艙寬敞，負責搜救、後送與人員運輸。無武裝。',
    serial: '2501', home: 'songshan', stats: { 速度: 84, 機動: 70, 爬升: 76, 航程: 88 },
    fm: { heli: true, vmax: 84, climb: 9.5, accel: 4.4, turn: .46, fuel: 1900, burnMil: .75, ceil: 5600, maxG: 2.5, stall: 0, missiles: 0, gun: false }, eye: [.45, .85, -6.3] },
};
export const CATS = { fighter: '戰鬥機', trainer: '教練機', heli: '直升機' };
export const isHeli = id => JETS[id] && JETS[id].cat === 'heli';
export const armed = id => !!JETS[id] && ((JETS[id].fm.missiles || 0) > 0 || JETS[id].fm.gun !== false);

// 台灣空軍基地（遊戲內位置依真實經緯度換算；跑道方位取約略值）
export const BASES = {
  cck: { id: 'cck', name: '清泉崗基地', wing: '第三聯隊', lon: 120.62, lat: 24.26, hdg: 0, elev: 60 },
  hsinchu: { id: 'hsinchu', name: '新竹基地', wing: '第二聯隊', lon: 120.94, lat: 24.82, hdg: 50, elev: 20 },
  chiayi: { id: 'chiayi', name: '嘉義基地', wing: '第四聯隊', lon: 120.39, lat: 23.46, hdg: 0, elev: 25 },
  hualien: { id: 'hualien', name: '花蓮基地', wing: '第五聯隊', lon: 121.62, lat: 24.03, hdg: 30, elev: 15 },
  tainan: { id: 'tainan', name: '台南基地', wing: '第一聯隊', lon: 120.21, lat: 22.95, hdg: 0, elev: 15 },
  songshan: { id: 'songshan', name: '台北松山基地', wing: '松山指揮部', lon: 121.55, lat: 25.07, hdg: 100, elev: 10 },
  chihhang: { id: 'chihhang', name: '台東志航基地', wing: '第七聯隊', lon: 121.18, lat: 22.79, hdg: 40, elev: 40 },
};

export const CITIES = [
  { name: '台北', lon: 121.52, lat: 25.04, r: 5200, n: 2600, tall: 0.18 },
  { name: '新北', lon: 121.46, lat: 25.01, r: 4200, n: 1200, tall: 0.08 },
  { name: '桃園', lon: 121.30, lat: 24.99, r: 3800, n: 900, tall: 0.05 },
  { name: '新竹', lon: 120.97, lat: 24.80, r: 2800, n: 600, tall: 0.06 },
  { name: '台中', lon: 120.68, lat: 24.15, r: 4600, n: 1800, tall: 0.1 },
  { name: '彰化', lon: 120.54, lat: 24.08, r: 2400, n: 400, tall: 0.03 },
  { name: '嘉義', lon: 120.45, lat: 23.48, r: 2200, n: 450, tall: 0.03 },
  { name: '台南', lon: 120.20, lat: 22.99, r: 3600, n: 1100, tall: 0.05 },
  { name: '高雄', lon: 120.30, lat: 22.63, r: 4800, n: 1900, tall: 0.12 },
  { name: '花蓮', lon: 121.60, lat: 23.98, r: 1800, n: 350, tall: 0.03 },
  { name: '台東', lon: 121.14, lat: 22.76, r: 1600, n: 280, tall: 0.02 },
  { name: '宜蘭', lon: 121.75, lat: 24.75, r: 1800, n: 320, tall: 0.02 },
];

export const RANKS = [
  { name: '飛行學員', desc: '學習基本飛行與任務規則', need: 8, hours: 10, rate: 0.6, safety: 60, form: 0 },
  { name: '初級飛行員', desc: '開始執行簡單巡邏', need: 9, hours: 30, rate: 0.65, safety: 65, form: 50 },
  { name: '正式飛行員', desc: '獨立完成一般任務', need: 10, hours: 60, rate: 0.7, safety: 70, form: 55 },
  { name: '中級飛行員', desc: '開始參加編隊任務', need: 10, hours: 100, rate: 0.72, safety: 72, form: 60 },
  { name: '資深飛行員', desc: '累積大量任務經驗', need: 11, hours: 150, rate: 0.75, safety: 75, form: 65 },
  { name: '高級飛行員', desc: '承擔較高難度任務', need: 12, hours: 220, rate: 0.78, safety: 78, form: 70 },
  { name: '編隊副領隊', desc: '協助管理 NPC 隊友', need: 12, hours: 300, rate: 0.8, safety: 80, form: 75 },
  { name: '編隊長', desc: '負責編隊任務', need: 13, hours: 400, rate: 0.82, safety: 82, form: 78 },
  { name: '資深教官', desc: '協助培養新進 NPC', need: 14, hours: 520, rate: 0.84, safety: 84, form: 80 },
  { name: '空軍王牌飛行員', desc: '最高職涯榮譽', need: 15, hours: 0, rate: 0, safety: 0, form: 0 },
];

export const NPCS = [
  { id: 'n1', name: '陳志遠', call: '老鷹', role: '經驗豐富、穩定', skill: 0.85, form: 0.8, growth: 0.004, color: '#d9a441',
    lines: { join: '老鷹已就位，穩穩跟著你。', good: '漂亮，按部就班就對了。', warn: '注意高度，別急。', kill: '老鷹，模擬命中一架。' } },
  { id: 'n2', name: '林子翔', call: '小飛', role: '年輕飛行員、正在成長', skill: 0.45, form: 0.5, growth: 0.02, color: '#4fc3f7',
    lines: { join: '小飛報到！我會努力跟上！', good: '哇，學到了！', warn: '呃…我有點跟不上，請放慢一點！', kill: '我…我打中了！模擬命中！' } },
  { id: 'n3', name: '王雅婷', call: '雁行', role: '擅長編隊飛行', skill: 0.7, form: 0.95, growth: 0.008, color: '#9ccc65',
    lines: { join: '雁行就位，間距兩個翼展。', good: '隊形非常漂亮。', warn: '隊形散了，我來補位。', kill: '雁行，命中判定成立。' } },
  { id: 'n4', name: '張國雄', call: '鐵翼', role: '資深飛行員', skill: 0.92, form: 0.85, growth: 0.002, color: '#ef9a9a',
    lines: { join: '鐵翼在你右後方，放心飛。', good: '這趟飛得像個老手。', warn: '小心，別把自己逼進角落。', kill: '鐵翼，一架。' } },
];

export const COMMANDS = ['保持編隊', '跟隨玩家', '協助巡邏', '協助搜索', '返回基地', '緊急支援'];

export const MISSION_TYPES = {
  pattern: { name: '起降訓練', minRank: 0, icon: '🛫', desc: '起飛、繞場航線，回到基地完成降落。' },
  patrol: { name: '日常巡邏', minRank: 0, icon: '◆', desc: '與 NPC 編隊依航點完成巡邏航線。' },
  uav: { name: '無人機入侵', minRank: 0, icon: '⌖', enemy: true, desc: '不明無人機接近海岸。前往伴飛監控將其驅離；若對方轉為敵對則允許擊落。' },
  sea: { name: '海域巡邏', minRank: 1, icon: '≈', desc: '低空飛越指定海域，識別海面船隻。' },
  weather: { name: '天候訓練', minRank: 1, icon: '☁', desc: '在陰天或暴雨中完成航線並安全返航。' },
  scramble: { name: '緊急升空', minRank: 1, icon: '⚡', enemy: true, jet: true, desc: '雷達發現不明機高速接近，立即起飛攔截，伴飛驅離；對方若轉為敵對則允許開火。' },
  recon: { name: '偵照任務', minRank: 1, icon: '◎', desc: '低空飛越指定目標拍攝偵照，途中可能遭遇不明機。' },
  night: { name: '夜間任務', minRank: 2, icon: '☾', desc: '夜間飛行巡邏與夜間降落挑戰。' },
  rescue: { name: '緊急救援', minRank: 2, icon: '✚', desc: '搜尋失聯飛機的信號煙，盤旋定位協助救援。' },
  sar: { name: '海上吊掛救援', minRank: 0, icon: '⛑', heli: true, desc: '找到海上救生筏，低空懸停在正上方完成吊掛，再把人員送回基地。' },
  medevac: { name: '山區後送', minRank: 1, icon: '✙', heli: true, desc: '飛到臨時降落場降落接運傷患，再起飛送回基地。' },
  dogfight: { name: '空戰遭遇', minRank: 0, icon: '⚔', enemy: true, combat: true, armed: true, desc: '敵機闖入空域並主動攻擊！與隊友迎戰擊落全部敵機，小心後續增援。' },
  defend: { name: '防空攔截', minRank: 0, icon: '⛊', enemy: true, combat: true, armed: true, jet: true, desc: '敵攻擊機低空高速撲向我方目標！必須在它們抵達前全部擊落，時間就是一切。' },
  evade: { name: '緊急脫離', minRank: 0, icon: '⚑', enemy: true, combat: true, heli: true, unarmed: true, desc: '執行任務途中遭敵方武裝直升機追殺！本機無武裝，低空蛇行閃避、放熱焰彈，撐到戰機支援抵達。' },
  formation: { name: '編隊訓練', minRank: 3, icon: '⟁', desc: '跟隨領隊機，保持在僚機位置。' },
  drill: { name: '空戰演習', minRank: 3, icon: '✦', enemy: true, combat: true, desc: '與假想敵進行訓練對抗，用機槍或飛彈（訓練彈）判定擊落。' },
  intercept: { name: '攔截驅離', minRank: 2, icon: '⚠', enemy: true, desc: '不明機接近防空識別區。前往攔截、伴飛監控將其驅離；若對方轉為敵對則允許開火。' },
  hinf: { name: '敵直升機滲透', minRank: 0, icon: '✈', enemy: true, combat: true, heli: true, armed: true, desc: '敵方直升機低空滲透海岸，以機砲或飛彈擊落全部目標。' },
  cap: { name: '空中戰鬥巡邏', minRank: 4, icon: '✈', enemy: true, combat: true, desc: '敵機進入空域，與隊友協同以機槍或飛彈擊落全部敵機。' },
  gauntlet: { name: '空域死守', minRank: 0, icon: '☄', enemy: true, combat: true, armed: true, desc: '一波接一波的敵機從四面八方撲來，互射飛彈與機槍！撐過全部波次，波次之間加油機會補充彈藥燃油，最後一波敵方王牌親自出擊。' },
  ace: { name: '王牌對決', minRank: 0, icon: '☠', enemy: true, combat: true, armed: true, desc: '敵方王牌指名挑戰！他會遠距離正面發射飛彈、放熱焰彈、死咬你的六點鐘。側飛（與飛彈成 90°）或大 G 急轉甩飛彈，把他打下來！' },
  escort: { name: '護航任務', minRank: 4, icon: '⛨', desc: '陪同運輸機飛完全程，保持在 3 公里內。' },
};
export const ENEMY_TYPES = Object.keys(MISSION_TYPES).filter(k => MISSION_TYPES[k].enemy);
export const COMBAT_TYPES = Object.keys(MISSION_TYPES).filter(k => MISSION_TYPES[k].combat);
export const INTL = [
  { name: '沙漠鷹聯合訓練場', region: '北美洲', lon: -112.4, lat: 33.5, open: 6 },
  { name: '阿爾卑斯航空訓練中心', region: '歐洲', lon: 8.5, lat: 46.8, open: 6 },
  { name: '南方群島聯訓基地', region: '亞洲', lon: 139.8, lat: 35.7, open: 5 },
  { name: '南十字星聯合基地', region: '大洋洲', lon: 133.9, lat: -23.7, open: 7 },
  { name: '安地斯高原訓練場', region: '南美洲', lon: -68.1, lat: -16.5, open: 8 },
];

// 每一階的任務組合（每一階都可能遇到敵機；越高階敵情越多）
export const STAGE_POOLS = [
  ['pattern', 'patrol', 'weather', 'uav', 'dogfight', 'defend'],
  ['patrol', 'sea', 'weather', 'pattern', 'uav', 'scramble', 'recon', 'dogfight', 'defend'],
  ['sea', 'night', 'rescue', 'intercept', 'patrol', 'uav', 'recon', 'scramble', 'dogfight', 'defend'],
  ['formation', 'drill', 'intercept', 'rescue', 'night', 'sea', 'recon', 'scramble', 'dogfight', 'defend'],
  ['intercept', 'cap', 'escort', 'drill', 'sea', 'patrol', 'scramble', 'uav', 'dogfight', 'defend'],
  ['cap', 'escort', 'intercept', 'night', 'formation', 'drill', 'recon', 'scramble', 'dogfight', 'defend'],
  ['cap', 'escort', 'intercept', 'drill', 'rescue', 'scramble', 'recon', 'dogfight', 'defend'],
  ['cap', 'intercept', 'escort', 'formation', 'night', 'scramble', 'uav', 'dogfight', 'defend'],
  ['drill', 'cap', 'intercept', 'escort', 'formation', 'scramble', 'recon', 'dogfight', 'defend'],
  ['cap', 'intercept', 'escort', 'drill', 'night', 'scramble', 'uav', 'dogfight', 'defend'],
];
// 直升機的任務組合
export const HELI_POOLS = [
  ['pattern', 'patrol', 'sar', 'uav', 'hinf', 'dogfight', 'evade'],
  ['patrol', 'sea', 'sar', 'medevac', 'uav', 'weather', 'recon', 'hinf', 'dogfight', 'evade'],
  ['sea', 'sar', 'medevac', 'night', 'uav', 'hinf', 'recon', 'dogfight', 'evade'],
  ['sar', 'medevac', 'night', 'uav', 'hinf', 'formation', 'recon', 'sea', 'dogfight', 'evade'],
  ['hinf', 'uav', 'sar', 'medevac', 'night', 'recon', 'patrol', 'dogfight', 'evade'],
  ['hinf', 'uav', 'sar', 'medevac', 'formation', 'night', 'recon', 'dogfight', 'evade'],
  ['hinf', 'uav', 'medevac', 'sar', 'recon', 'weather', 'dogfight', 'evade'],
  ['hinf', 'uav', 'formation', 'sar', 'medevac', 'night', 'dogfight', 'evade'],
  ['hinf', 'uav', 'recon', 'medevac', 'sar', 'formation', 'dogfight', 'evade'],
  ['hinf', 'uav', 'sar', 'medevac', 'night', 'recon', 'dogfight', 'evade'],
];
// 敵機難度隨階級提升：數量、技術、飛彈、增援波數
export const threatLevel = r => ({ n: 1 + (r >= 3 ? 1 : 0) + (r >= 6 ? 1 : 0), waves: r < 1 ? 1 + (Math.random() < .35 ? 1 : 0) : r < 4 ? 2 : 3, skill: .42 + r * .055, msl: r < 1 ? 1 : r < 3 ? 2 : 3 }); // 每個等級的敵機都會帶飛彈
export const hostileChance = r => r < 1 ? .25 : r < 2 ? .3 : r < 3 ? .35 : r < 4 ? .4 : r < 6 ? .45 : .55;

// ---------- 勳章與成就（遊戲內虛構獎章）----------
const st = S => S.stats || {};
export const MEDALS = [
  { id: 'first', icon: '🎖', name: '首航章', desc: '完成第一次任務', test: S => S.success >= 1 },
  { id: 'wings', icon: '🪽', name: '飛行胸章', desc: '成功完成 5 次任務', test: S => S.success >= 5 },
  { id: 'kill1', icon: '✪', name: '首次擊落', desc: '擊落第一架敵機', test: S => (S.kills || 0) >= 1 },
  { id: 'ace', icon: '♠', name: '王牌飛行員', desc: '累計擊落 5 架', test: S => (S.kills || 0) >= 5 },
  { id: 'ace2', icon: '♠♠', name: '雙料王牌', desc: '累計擊落 10 架', test: S => (S.kills || 0) >= 10 },
  { id: 'triple', icon: '⚡', name: '一戰三殺', desc: '單一任務擊落 3 架以上', test: S => (st(S).maxKills || 0) >= 3 },
  { id: 'aceSlayer', icon: '☠', name: '王牌殺手', desc: '擊落敵方王牌', test: S => (st(S).aceKills || 0) >= 1 },
  { id: 'gauntlet', icon: '☄', name: '空域死守', desc: '撐過空域死守全部波次', test: S => ((st(S).byType || {}).gauntlet || 0) >= 1 },
  { id: 'dodger', icon: '〰', name: '飛彈剋星', desc: '累計閃避敵方飛彈 10 枚', test: S => (st(S).dodged || 0) >= 10 },
  { id: 'streak4', icon: '🔥', name: '殺戮狂潮', desc: '12 秒內連續擊落 4 架', test: S => (st(S).killStreak || 0) >= 4 },
  { id: 'guard', icon: '⛊', name: '守護天空', desc: '防空攔截成功 3 次', test: S => ((st(S).byType || {}).defend || 0) >= 3 },
  { id: 'safe', icon: '🛡', name: '飛安模範', desc: '連續 20 次安全完成任務', test: S => (st(S).bestStreak || 0) >= 20 },
  { id: 'land', icon: '🎯', name: '精準降落', desc: '完美降落 10 次', test: S => (st(S).perfect || 0) >= 10 },
  { id: 'rescue', icon: '✚', name: '救難英雄', desc: '救援類任務成功 5 次', test: S => (st(S).rescue || 0) >= 5 },
  { id: 'calm', icon: '⚙', name: '臨危不亂', desc: '設備異常時安全返航', test: S => (st(S).emergency || 0) >= 1 },
  { id: 'bro', icon: '🤝', name: '不放棄隊友', desc: '找回失聯的隊友', test: S => (st(S).wingSaved || 0) >= 1 },
  { id: 'ally', icon: '🔥', name: '雪中送炭', desc: '支援友軍並讓 2 名友軍飛行員平安', test: S => (st(S).alliesSaved || 0) >= 2 },
  { id: 'night', icon: '☾', name: '夜鷹', desc: '夜間任務成功 10 次', test: S => (st(S).night || 0) >= 10 },
  { id: 'storm', icon: '⛈', name: '風暴騎士', desc: '雷雨中完成任務 5 次', test: S => (st(S).storm || 0) >= 5 },
  { id: 'h100', icon: '⏱', name: '百小時飛行', desc: '累積飛行 100 小時', test: S => S.hours >= 100 },
  { id: 'h500', icon: '⌛', name: '五百小時飛行', desc: '累積飛行 500 小時', test: S => S.hours >= 500 },
  { id: 'all', icon: '◈', name: '全能飛行員', desc: '完成 12 種不同類型任務', test: S => Object.keys(st(S).byType || {}).length >= 12 },
  { id: 'rotor', icon: '🚁', name: '旋翼之友', desc: '駕駛直升機完成 10 次任務', test: S => (st(S).heli || 0) >= 10 },
  { id: 'fleet', icon: '✈', name: '機隊通', desc: '駕駛 8 種不同機型完成任務', test: S => (st(S).jets || []).length >= 8 },
  { id: 'teach', icon: '📘', name: '資深教官', desc: '中校以上、120 次任務、平均飛安 85 分以上', test: S => S.rank >= 7 && S.missions >= 120 && S.safetySum / Math.max(1, S.missions) >= 85 },
  { id: 'legend', icon: '👑', name: '王牌傳奇', desc: '升上最高階並累計擊落 25 架', test: S => S.rank >= 9 && (S.kills || 0) >= 25 },
];
export const NPC_RANKS = [[0, '少尉'], [10, '中尉'], [25, '上尉'], [50, '少校'], [90, '中校'], [140, '上校']];
export const npcRank = n => NPC_RANKS.filter(r => (n || 0) >= r[0]).pop()[1];
