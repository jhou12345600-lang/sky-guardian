// 蒼穹守望：台灣空軍 — 遊戲資料
export const MAP_SCALE = 1 / 3;          // 水平地圖比例（台灣縮為 1/3，飛行速度維持真實）
export const LON0 = 120.95, LAT0 = 23.7;
export function ll2xz(lon, lat) {
  return { x: (lon - LON0) * 111320 * Math.cos(LAT0 * Math.PI / 180) * MAP_SCALE, z: -(lat - LAT0) * 110574 * MAP_SCALE };
}

export const JETS = {
  f16: {
    id: 'f16', name: 'F-16V 戰隼', short: 'F-16V', tag: '多用途戰機・均衡型',
    desc: '第四聯隊與第五聯隊的主力機種。線傳飛控反應靈敏、滾轉快速，推力與操控最均衡，適合各類任務，新手與老手都好上手。',
    serial: '6672', home: 'chiayi',
    stats: { 速度: 86, 機動: 92, 爬升: 90, 航程: 82 },
    fm: { thrustMil: 7.6, thrustAB: 12.8, vmax: 590, stall: 62, maxG: 9, roll: 4.2, pitch: 0.62, yaw: 0.35, fuel: 1500, burnMil: 1.0, burnAB: 4.2, altPerf: 0.85, missiles: 6 },
    eye: [0, 1.05, -3.55]
  },
  m2000: {
    id: 'm2000', name: '幻象 2000-5', short: '幻象 2000-5', tag: '高空攔截・三角翼',
    desc: '駐防新竹第二聯隊。無尾三角翼帶來獨特手感：高空性能出色、極速最高，但大角度轉彎時能量流失較快，需要精準管理速度。',
    serial: '2041', home: 'hsinchu',
    stats: { 速度: 95, 機動: 80, 爬升: 94, 航程: 78 },
    fm: { thrustMil: 7.0, thrustAB: 12.4, vmax: 640, stall: 58, maxG: 9, roll: 3.8, pitch: 0.58, yaw: 0.3, fuel: 1400, burnMil: 1.05, burnAB: 4.4, altPerf: 1.0, deltaBleed: 1.6, missiles: 4 },
    eye: [0, 1.0, -3.0]
  },
  idf: {
    id: 'idf', name: 'IDF 經國號', short: 'F-CK-1 經國號', tag: '國造戰機・雙發動機',
    desc: '台灣自行研發的雙發動機戰機，駐防清泉崗第三聯隊與台南第一聯隊。低空操控穩定、起降性能好，駕駛艙與外型獨樹一格。',
    serial: '1427', home: 'cck',
    stats: { 速度: 82, 機動: 88, 爬升: 84, 航程: 74 },
    fm: { thrustMil: 7.2, thrustAB: 11.6, vmax: 560, stall: 60, maxG: 8.5, roll: 4.0, pitch: 0.6, yaw: 0.38, fuel: 1300, burnMil: 1.0, burnAB: 4.0, altPerf: 0.8, missiles: 4 },
    eye: [0, 1.0, -3.3]
  }
};

// 台灣空軍基地（遊戲內位置依真實經緯度換算；跑道方位取約略值）
export const BASES = {
  cck: { id: 'cck', name: '清泉崗基地', wing: '第三聯隊', lon: 120.62, lat: 24.26, hdg: 0, elev: 60 },
  hsinchu: { id: 'hsinchu', name: '新竹基地', wing: '第二聯隊', lon: 120.94, lat: 24.82, hdg: 50, elev: 20 },
  chiayi: { id: 'chiayi', name: '嘉義基地', wing: '第四聯隊', lon: 120.39, lat: 23.46, hdg: 0, elev: 25 },
  hualien: { id: 'hualien', name: '花蓮基地', wing: '第五聯隊', lon: 121.62, lat: 24.03, hdg: 30, elev: 15 },
  tainan: { id: 'tainan', name: '台南基地', wing: '第一聯隊', lon: 120.21, lat: 22.95, hdg: 0, elev: 15 },
  songshan: { id: 'songshan', name: '台北松山基地', wing: '松山指揮部', lon: 121.55, lat: 25.07, hdg: 100, elev: 10 },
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
  pattern: { name: '起降訓練', minRank: 0, icon: '🛫', desc: '起飛、繞場航線，回到跑道完成降落。' },
  patrol: { name: '日常巡邏', minRank: 0, icon: '◆', desc: '與 NPC 編隊依航點完成巡邏航線。' },
  sea: { name: '海域巡邏', minRank: 1, icon: '≈', desc: '低空飛越指定海域，識別海面船隻。' },
  weather: { name: '天候訓練', minRank: 1, icon: '☁', desc: '在陰天或暴雨中完成航線並安全返航。' },
  night: { name: '夜間任務', minRank: 2, icon: '☾', desc: '夜間飛行巡邏與夜間降落挑戰。' },
  rescue: { name: '緊急救援', minRank: 2, icon: '✚', desc: '搜尋失聯飛機的信號煙，盤旋定位協助救援。' },
  formation: { name: '編隊訓練', minRank: 3, icon: '⟁', desc: '跟隨領隊機，保持在僚機位置。' },
  drill: { name: '空戰演習', minRank: 3, icon: '✦', desc: '與假想敵進行訓練對抗，用機槍或飛彈（訓練彈）判定擊落。' },
  intercept: { name: '攔截驅離', minRank: 2, icon: '⚠', desc: '不明機接近防空識別區。前往攔截、伴飛監控將其驅離；若對方轉為敵對則允許開火。' },
  cap: { name: '空中戰鬥巡邏', minRank: 4, icon: '✈', desc: '敵機進入空域，與隊友協同以機槍或飛彈擊落全部敵機。' },
  escort: { name: '護航任務', minRank: 4, icon: '⛨', desc: '陪同運輸機飛完全程，保持在 3 公里內。' },
};

export const INTL = [
  { name: '沙漠鷹聯合訓練場', region: '北美洲', lon: -112.4, lat: 33.5, open: 6 },
  { name: '阿爾卑斯航空訓練中心', region: '歐洲', lon: 8.5, lat: 46.8, open: 6 },
  { name: '南方群島聯訓基地', region: '亞洲', lon: 139.8, lat: 35.7, open: 5 },
  { name: '南十字星聯合基地', region: '大洋洲', lon: 133.9, lat: -23.7, open: 7 },
  { name: '安地斯高原訓練場', region: '南美洲', lon: -68.1, lat: -16.5, open: 8 },
];

// 每一階的任務組合（越高階敵情越多）
export const STAGE_POOLS = [
  ['pattern', 'patrol', 'weather', 'pattern'],
  ['patrol', 'sea', 'weather', 'pattern', 'patrol'],
  ['sea', 'night', 'rescue', 'intercept', 'patrol'],
  ['formation', 'drill', 'intercept', 'rescue', 'night', 'sea'],
  ['intercept', 'cap', 'escort', 'drill', 'sea', 'patrol'],
  ['cap', 'escort', 'intercept', 'night', 'formation', 'drill'],
  ['cap', 'escort', 'intercept', 'drill', 'rescue', 'cap'],
  ['cap', 'intercept', 'escort', 'formation', 'night', 'cap'],
  ['drill', 'cap', 'intercept', 'escort', 'formation', 'cap'],
  ['cap', 'intercept', 'escort', 'drill', 'night', 'cap'],
];
export const hostileChance = r => r < 3 ? 0 : r < 4 ? .2 : r < 6 ? .35 : .5;
