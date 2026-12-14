import { normalizeEvents } from './events.js';

export const vehicles = [
  { id: 'jeep', name: 'Trail Jeep', number: '01', price: 0, description: 'Đa dụng, dễ kiểm soát. Điểm khởi đầu cho mọi bản độ.', spec: 'ĐA DỤNG', speed: 60, grip: 60, stability: 75 },
  { id: 'buggy', name: 'Dune Buggy', number: '02', price: 2500, description: 'Khung nhẹ, tăng tốc nhanh. Chuyên gia vượt cồn cát.', spec: 'NHẸ · LINH HOẠT', speed: 79, grip: 62, stability: 52 },
  { id: 'truck', name: 'Mountain Truck', number: '03', price: 5000, description: 'Lực kéo lớn, bánh cao. Leo dốc bằng sức mạnh.', spec: 'SỨC KÉO LỚN', speed: 52, grip: 80, stability: 78 },
  { id: 'rally', name: 'Rally RS', number: '04', price: 6500, description: 'Trọng tâm thấp, giữ đà tốt. Ôm sát đường đua.', spec: 'ĐUA RALLY', speed: 91, grip: 76, stability: 86 },
  { id: 'monster', name: 'Monster V8', number: '05', price: 9000, description: 'Bánh khổng lồ, gầm cực cao. Nghiền qua địa hình.', spec: 'BÁNH KHỔNG LỒ', speed: 59, grip: 93, stability: 58 },
  { id: 'crawler', name: 'Rock Crawler', number: '06', price: 8000, description: 'Hành trình phuộc dài, số ngắn. Bò qua vách đá.', spec: 'CHUYÊN LEO ĐÁ', speed: 37, grip: 98, stability: 89 },
  { id: 'rover', name: 'Lunar Rover', number: '07', price: 11000, description: 'Khung rộng, điều khiển trên không tốt. Chạm tới Mặt trăng.', spec: 'THÁM HIỂM KHÔNG GIAN', speed: 63, grip: 73, stability: 92 },
  { id: 'hotrod', name: 'Hot Rod 32', number: '08', price: 12500, description: 'Động cơ lộ thiên, tốc độ bùng nổ. Dành cho tay lái cứng.', spec: 'TỐC ĐỘ · MẠO HIỂM', speed: 100, grip: 50, stability: 61 },
  { id: 'atv', name: 'ATV Wildcat', number: '09', price: 1800, description: 'Xe bốn bánh nhỏ gọn, nhẹ và xoay trở linh hoạt trên không.', spec: 'NHỎ GỌN · NHÀO LỘN', speed: 66, grip: 68, stability: 47 },
  { id: 'pickup', name: 'Baja Pickup', number: '10', price: 7200, description: 'Bán tải đường trường với phuộc dài và sức kéo bền bỉ.', spec: 'BÁN TẢI · ĐƯỜNG DÀI', speed: 76, grip: 82, stability: 84 },
  { id: 'supercar', name: 'Neon GT', number: '11', price: 15500, description: 'Siêu xe gầm thấp, bứt tốc trên đường ven biển. Cẩn thận dốc đá!', spec: 'SIÊU XE · GẦM THẤP', speed: 100, grip: 66, stability: 90 },
  { id: 'safari', name: 'Safari Expedition', number: '12', price: 9800, description: 'Xe thám hiểm mui cao, bám đường tốt và khung dài vững chãi.', spec: 'THÁM HIỂM · VỮNG CHẮC', speed: 56, grip: 91, stability: 94 },
];

export const arenaVehicles = Object.freeze(vehicles.filter(vehicle => ['jeep', 'buggy', 'rally', 'hotrod'].includes(vehicle.id)));
export const MAX_UPGRADE_LEVEL = 8;

export const maps = [
  { id: 'meadow', name: 'Đồi gãy', number: '01', difficulty: 'DỐC LIÊN HOÀN', description: 'Dốc gãy, nhịp nhảy ngắn. Chân ga cần tiết chế.', detail: 'Những triền dốc nối tiếp và các điểm bật nhảy ngay từ đầu. Giữ xe cân bằng trước khi tiếp đất.' },
  { id: 'desert', name: 'Cồn cát', number: '02', difficulty: 'DỐC CAO · CÁT LÚN', description: 'Giữ đà vượt cồn. Lốp cát sẽ giúp bám đường.', detail: 'Cồn cát cao, lòng chảo sâu và những con dốc dài. Lắp lốp Paddle để tăng lực kéo trên cát.' },
  { id: 'moon', name: 'Mặt trăng', number: '03', difficulty: 'TRỌNG LỰC THẤP', description: 'Bay dài, hố sâu. Đừng giữ ga khi đã rời đất.', detail: 'Các miệng hố liên tiếp và trọng lực thấp. Phanh để hạ đầu xe, nhả ga để tránh lật ngửa.' },
  { id: 'alpine', name: 'Đèo băng', number: '04', difficulty: 'BĂNG TRƠN · ĐÈO DỐC', description: 'Đường đèo khúc khuỷu. Ưu tiên lốp đinh và số ngắn.', detail: 'Những ngọn đèo cao và mặt đường băng trơn. Lốp Studded giúp xe giữ được độ bám.' },
  { id: 'volcano', name: 'Núi lửa', number: '05', difficulty: 'ĐỊA HÌNH KHẮC NGHIỆT', description: 'Đá sắc, sống núi gắt. Thử thách bản độ của bạn.', detail: 'Địa hình nham thạch gồ ghề với dốc nhọn và các nhịp tiếp đất khó. Phuộc hành trình dài là lợi thế.' },
  { id: 'forest', name: 'Rừng sương', number: '06', difficulty: 'ĐẤT ẨM · DỐC NGẮN', description: 'Vượt những đồi đất ẩm giữa rừng thông phủ sương.', detail: 'Đường rừng nhấp nhô, mặt đất ẩm làm giảm độ bám. Lốp Mud Claw giúp vượt dốc ngắn liên tiếp.' },
  { id: 'canyon', name: 'Hẻm núi đỏ', number: '07', difficulty: 'VÁCH ĐÁ · NHẢY XA', description: 'Những triền đá đỏ dài và nhịp nhảy mạnh mẽ.', detail: 'Hẻm núi có dốc dài, lòng chảo sâu và các gờ đá nhỏ. Lốp Rock Grip và phuộc dài giúp giữ xe ổn định.' },
  { id: 'coast', name: 'Bờ biển', number: '08', difficulty: 'ĐƯỜNG THOẢI · GIỮ TỐC', description: 'Chạy theo sóng biển trên những triền đồi thoải.', detail: 'Đường ven biển thoáng với các dốc êm hơn, thích hợp thử xe tốc độ cao. Lốp Street Sport phát huy trên mặt đường khô.' },
];

export const characters = [
  { id: 'rookie', name: 'Tân binh', number: '01', price: 0, description: 'Chiếc mũ cam quen thuộc của mọi hành trình.', color: '#df7050', helmet: '#e9b34e', skin: '#e4ae80', accent: '#f2d99b' },
  { id: 'racer', name: 'Tay đua', number: '02', price: 500, description: 'Áo đua đỏ và mũ trắng cùng tinh thần tốc độ.', color: '#cb4d42', helmet: '#efeee2', skin: '#d79a70', accent: '#f3c547' },
  { id: 'mechanic', name: 'Thợ máy', number: '03', price: 700, description: 'Bộ đồ xanh, kính bảo hộ và tình yêu những bản độ.', color: '#4f83ae', helmet: '#4a6275', skin: '#b97d55', accent: '#f2ae48' },
  { id: 'explorer', name: 'Nhà thám hiểm', number: '04', price: 900, description: 'Trang phục xanh rừng cho những cung đường mới.', color: '#60856b', helmet: '#b9a06e', skin: '#e1ad84', accent: '#edce86' },
  { id: 'astronaut', name: 'Phi hành gia', number: '05', price: 1400, description: 'Bộ đồ trắng và kính xanh sẵn sàng khám phá Mặt trăng.', color: '#d8e4e6', helmet: '#eef3ec', skin: '#a76c4b', accent: '#64cdd6' },
  { id: 'stunt', name: 'Nghệ sĩ mạo hiểm', number: '06', price: 1600, description: 'Tím neon nổi bật trên từng cú bay và lộn vòng.', color: '#9274ad', helmet: '#c167a9', skin: '#dca074', accent: '#8ae3d0' },
];

export const gameModes = [
  { id: 'endless', name: 'Tự do', description: 'Đi xa nhất có thể, nhặt xu và khám phá mọi địa hình.', target: 0, timeLimit: 0, reward: 0 },
  { id: 'sprint', name: 'Nước rút 500 m', description: 'Cán đích 500 m trong 90 giây để nhận thêm 600 xu.', target: 500, timeLimit: 90, reward: 600 },
  { id: 'stunt', name: 'Biểu diễn', description: 'Bay xa, lộn vòng và tiếp đất an toàn để ghi 500 điểm trong 90 giây, nhận 500 xu.', target: 500, timeLimit: 90, reward: 500 },
];

export const upgrades = [
  { id: 'engine', name: 'Động cơ', description: 'Tăng lực kéo và sức leo dốc.', icon: 'bolt', base: 250 },
  { id: 'suspension', name: 'Giảm xóc', description: 'Phuộc khỏe, kiểm soát tiếp đất.', icon: 'car', base: 200 },
  { id: 'tires', name: 'Độ bám lốp', description: 'Tăng lực bám trên mọi bề mặt.', icon: 'mountain', base: 200 },
  { id: 'fuel', name: 'Bình xăng', description: 'Đi xa hơn với mỗi lần tiếp xăng.', icon: 'fuel', base: 150 },
  { id: 'gearbox', name: 'Truyền động', description: 'Truyền lực hiệu quả tới bánh xe.', icon: 'car', base: 280 },
  { id: 'turbo', name: 'Turbo', description: 'Thêm sức mạnh khi đạp hết ga.', icon: 'bolt', base: 350 },
  { id: 'brakes', name: 'Hệ thống phanh', description: 'Giảm tốc tốt hơn trước dốc gãy.', icon: 'flag', base: 180 },
  { id: 'lightweight', name: 'Giảm trọng lượng', description: 'Thân xe nhẹ hơn, tăng tốc nhanh.', icon: 'car', base: 300 },
  { id: 'handling', name: 'Cân bằng trên không', description: 'Điều khiển góc xe nhạy hơn khi bay.', icon: 'flag', base: 220 },
  { id: 'cooling', name: 'Làm mát Nitro', description: 'Giảm tiêu hao và hồi bình Nitro nhanh hơn.', icon: 'bolt', base: 260 },
];

export const partSlots = [
  { id: 'tires', name: 'Lốp địa hình', icon: 'mountain', description: 'Chọn mặt lốp phù hợp đường đua.', items: [
    { id: 'allterrain', name: 'All Terrain', price: 0, description: 'Cân bằng trên nhiều địa hình.', stats: 'ĐA DỤNG · TRANG BỊ GỐC' },
    { id: 'road', name: 'Street Sport', price: 500, description: 'Cản lăn thấp, thiên về tốc độ.', stats: 'TỐC ĐỘ + · BÁM ĐẤT −' },
    { id: 'mud', name: 'Mud Claw', price: 900, description: 'Gai lớn, tăng độ bám đất và đá.', stats: 'BÁM ĐƯỜNG ++ · TỐC ĐỘ −' },
    { id: 'paddle', name: 'Sand Paddle', price: 1100, description: 'Bới cát để vượt những cồn dốc.', stats: 'CHUYÊN CỒN CÁT' },
    { id: 'studded', name: 'Ice Studded', price: 1300, description: 'Đinh thép để bám đường băng.', stats: 'CHUYÊN ĐÈO BĂNG' },
    { id: 'rock', name: 'Rock Grip', price: 1500, description: 'Gai cứng bám các vách đá khô và nham thạch.', stats: 'CHUYÊN HẺM NÚI · NÚI LỬA' },
  ] },
  { id: 'suspension', name: 'Bộ phuộc', icon: 'car', description: 'Đổi cách thân xe phản ứng khi tiếp đất.', items: [
    { id: 'stock', name: 'Original', price: 0, description: 'Phuộc tiêu chuẩn, cân bằng.', stats: 'CÂN BẰNG · TRANG BỊ GỐC' },
    { id: 'rally', name: 'Rally Pro', price: 800, description: 'Dập dao động tốt khi chạy nhanh.', stats: 'ỔN ĐỊNH + · DẬP CHẤN +' },
    { id: 'longtravel', name: 'Long Travel', price: 1400, description: 'Hành trình dài cho đá và nhảy dốc.', stats: 'GẦM CAO + · ÊM ÁI ++' },
    { id: 'stiff', name: 'Track Coilover', price: 1000, description: 'Phuộc cứng, phản ứng nhanh.', stats: 'PHẢN HỒI ++ · ĐỘ ÊM −' },
  ] },
  { id: 'engine', name: 'Khối động cơ', icon: 'bolt', description: 'Sức kéo hay tốc độ? Bạn chọn cá tính bản độ.', items: [
    { id: 'stock', name: 'Stock Motor', price: 0, description: 'Động cơ nguyên bản của xe.', stats: 'CÂN BẰNG · TRANG BỊ GỐC' },
    { id: 'torque', name: 'Torque Diesel', price: 1500, description: 'Mô-men xoắn lớn để leo dốc.', stats: 'LỰC KÉO ++ · TỐC ĐỘ −' },
    { id: 'racing', name: 'Racing V8', price: 2200, description: 'Bứt tốc và tốc độ tối đa cao.', stats: 'CÔNG SUẤT ++ · TỐN XĂNG +' },
    { id: 'electric', name: 'Electric Drive', price: 2600, description: 'Lực kéo tức thì, tiết kiệm năng lượng.', stats: 'TĂNG TỐC + · TIẾT KIỆM +' },
    { id: 'hybrid', name: 'Hybrid Touring', price: 2900, description: 'Động cơ lai cân bằng sức kéo, tốc độ và nhiên liệu.', stats: 'SỨC KÉO + · TIẾT KIỆM +' },
  ] },
  { id: 'gearbox', name: 'Tỷ số truyền', icon: 'car', description: 'Lắp số ngắn leo dốc hoặc số dài giữ tốc.', items: [
    { id: 'balanced', name: 'Balanced 5-speed', price: 0, description: 'Truyền động cân bằng.', stats: 'ĐA DỤNG · TRANG BỊ GỐC' },
    { id: 'short', name: 'Rock Ratio', price: 700, description: 'Số ngắn, bánh quay khỏe ở dốc cao.', stats: 'LEO DỐC ++ · TỐC ĐỘ −' },
    { id: 'long', name: 'Highway 6-speed', price: 950, description: 'Số dài cho tốc độ cuối cao.', stats: 'TỐC ĐỘ ++ · LỰC KÉO −' },
  ] },
  { id: 'boost', name: 'Tăng lực', icon: 'bolt', description: 'Bùng nổ đúng lúc để vượt dốc cuối cùng.', items: [
    { id: 'none', name: 'Không tăng lực', price: 0, description: 'Giữ bản độ thuần cơ khí.', stats: 'TRANG BỊ GỐC' },
    { id: 'nitro', name: 'Nitro Kit', price: 1800, description: 'Giữ N hoặc NITRO để tăng lực. Bình tự hồi khi nhả.', stats: 'TĂNG LỰC TẠM THỜI ++' },
  ] },
  { id: 'tank', name: 'Nhiên liệu', icon: 'fuel', description: 'Chuẩn bị nhiên liệu cho những chuyến đi xa.', items: [
    { id: 'stock', name: 'Bình tiêu chuẩn', price: 0, description: 'Hệ nhiên liệu nguyên bản.', stats: 'TRANG BỊ GỐC' },
    { id: 'endurance', name: 'Endurance Tank', price: 1200, description: 'Bình phụ giúp thời gian sử dụng xăng dài hơn 43%.', stats: 'TIÊU HAO XĂNG −30%' },
    { id: 'economy', name: 'Eco Injection', price: 700, description: 'Phun xăng tiết kiệm cho đường trường.', stats: 'TIÊU HAO XĂNG −18%' },
  ] },
  { id: 'utility', name: 'Hỗ trợ nhặt xu', icon: 'coin', description: 'Trang bị tiện ích để thu gom xu trên đường.', items: [
    { id: 'none', name: 'Không tiện ích', price: 0, description: 'Nhặt xu khi lái xe tới gần.', stats: 'TRANG BỊ GỐC' },
    { id: 'magnet', name: 'Nam châm xu', price: 1000, description: 'Hút xu ở xa hơn mà không cần chạm vào.', stats: 'TẦM NHẶT XU ++' },
    { id: 'collector', name: 'Bộ thu gom', price: 1800, description: 'Mỗi xu nhặt được có giá trị cao hơn 50%.', stats: 'GIÁ TRỊ XU +50%' },
  ] },
  { id: 'protection', name: 'Bảo vệ', icon: 'car', description: 'Thêm cơ hội phục hồi khi xe bị lật.', items: [
    { id: 'none', name: 'Khung tiêu chuẩn', price: 0, description: 'Bảo vệ nguyên bản của xe.', stats: 'TRANG BỊ GỐC' },
    { id: 'rollcage', name: 'Khung chống lật', price: 1600, description: 'Tự dựng lại xe một lần khi bị lật, mỗi lượt chơi.', stats: 'CỨU XE 1 LẦN / LƯỢT' },
  ] },
];

export const paints = [
  { id: 'orange', name: 'Cam bụi', color: '#ec7249', price: 0 },
  { id: 'pine', name: 'Xanh rừng', color: '#60856b', price: 120 },
  { id: 'ocean', name: 'Xanh biển', color: '#568faa', price: 120 },
  { id: 'yellow', name: 'Vàng cát', color: '#e4b33b', price: 120 },
  { id: 'red', name: 'Đỏ đua', color: '#cb4d42', price: 180 },
  { id: 'purple', name: 'Tím đêm', color: '#9274ad', price: 180 },
  { id: 'white', name: 'Trắng ngà', color: '#dfdfcc', price: 150 },
  { id: 'black', name: 'Đen nhám', color: '#424c50', price: 200 },
  { id: 'teal', name: 'Xanh ngọc', color: '#75a5a0', price: 120 },
  { id: 'pink', name: 'Hồng neon', color: '#dd7f9d', price: 200 },
  { id: 'ice', name: 'Băng lam', color: '#54cee3', price: 0, paintCost: 30 },
  { id: 'holly', name: 'Đỏ Giáng sinh', color: '#ee2846', price: 0, paintCost: 55 },
];
export const companions = [
  { id: 'none', name: 'Đi một mình', price: 0 },
  { id: 'dog', name: 'Cún Bắp', price: 350 },
  { id: 'cat', name: 'Mèo Mướp', price: 500 },
  { id: 'fox', name: 'Cáo Tuyết', price: 850 },
];
export const rims = [
  { id: 'classic', name: 'Classic 5 chấu', price: 0 },
  { id: 'sport', name: 'Sport đa chấu', price: 300 },
  { id: 'beadlock', name: 'Beadlock địa hình', price: 450 },
  { id: 'steel', name: 'Steel hầm hố', price: 250 },
];
export const RACE_NUMBER = '07';
export const decals = [
  { id: 'none', name: 'Sơn nguyên bản', price: 0 },
  { id: 'stripes', name: 'Sọc Rally', price: 250 },
  { id: 'flames', name: 'Ngọn lửa', price: 350 },
  { id: 'number', name: `Số thi đấu ${RACE_NUMBER}`, price: 200 },
];
export const defaultUpgrades = () => Object.fromEntries(upgrades.map(up => [up.id, 0]));
export const defaultParts = () => Object.fromEntries(partSlots.map(slot => [slot.id, slot.items[0].id]));

/** Arena cars are free to choose and always use the same maximum upgrade levels. */
export function arenaLoadout(vehicle = 'jeep') {
  return {
    vehicle: arenaVehicles.some(option => option.id === vehicle) ? vehicle : arenaVehicles[0].id,
    upgrades: Object.fromEntries(upgrades.map(upgrade => [upgrade.id, MAX_UPGRADE_LEVEL])),
    parts: { ...defaultParts(), boost: 'nitro' },
  };
}

export const defaultStyle = vehicle => ({
  paint: ({ buggy: '#e4b33b', truck: '#75a5a0', rally: '#cb4d42', monster: '#9274ad', crawler: '#60856b', rover: '#dfdfcc', hotrod: '#424c50', atv: '#dd7f9d', pickup: '#568faa', supercar: '#cb4d42', safari: '#60856b' }[vehicle] || '#ec7249'), rims: 'classic', decal: 'none',
});
export const upgradePrice = (upgrade, level) => Math.round(upgrade.base * (1 + level * 0.75) ** 1.6 / 10) * 10;
export const partKey = (slot, id) => `${slot}:${id}`;
export const bestKey = (map, difficulty = 'hard', mode = 'endless') => `${map}:${difficulty}${mode === 'endless' ? '' : `:${mode}`}`;

/** Preserve version-one progress while validating every equipped and owned item. */
export function normalizeSave(raw, now = Date.now()) {
  raw = raw && typeof raw === 'object' ? raw : {};
  // Keep valid progress even if a numeric field in the saved JSON is malformed.
  const count = (value, max = 9999999) => {
    if (typeof value !== 'number' && typeof value !== 'string') return 0;
    return Math.max(0, Math.min(max, Math.floor(Number(value) || 0)));
  };
  const save = {
    version: 3, coins: raw.coins === undefined ? 1000 : count(raw.coins, 99999999),
    events: normalizeEvents(raw.events, now),
    companion: 'none',
    unlockedCompanions: companions.filter(pet => !pet.price || (Array.isArray(raw.unlockedCompanions) && raw.unlockedCompanions.includes(pet.id))).map(pet => pet.id),
    vehicle: 'jeep', map: maps.some(m => m.id === raw.map) ? raw.map : 'meadow',
    character: 'rookie', gameMode: gameModes.some(mode => mode.id === raw.gameMode) ? raw.gameMode : 'endless',
    unlockedCharacters: characters.filter(character => character.price === 0 || (Array.isArray(raw.unlockedCharacters) && raw.unlockedCharacters.includes(character.id))).map(character => character.id),
    difficulty: raw.difficulty === 'extreme' ? 'extreme' : 'hard',
    unlocked: vehicles.filter(v => v.price === 0 || (Array.isArray(raw.unlocked) && raw.unlocked.includes(v.id))).map(v => v.id),
    upgrades: {}, parts: {}, ownedParts: {}, styles: {}, ownedStyles: {}, bests: {}, sound: raw.sound === true,
    runs: count(raw.runs),
  };
  save.vehicle = save.unlocked.includes(raw.vehicle) ? raw.vehicle : 'jeep';
  save.character = save.unlockedCharacters.includes(raw.character) ? raw.character : 'rookie';
  if (save.unlockedCompanions.includes(raw.companion)) save.companion = raw.companion;
  for (const v of vehicles) {
    save.upgrades[v.id] = defaultUpgrades(); save.parts[v.id] = defaultParts(); save.styles[v.id] = defaultStyle(v.id);
    const owned = new Set(partSlots.flatMap(s => s.items.filter(i => !i.price).map(i => partKey(s.id, i.id))));
    for (const slot of partSlots) {
      for (const item of slot.items) if (Array.isArray(raw.ownedParts?.[v.id]) && raw.ownedParts[v.id].includes(partKey(slot.id, item.id))) owned.add(partKey(slot.id, item.id));
      const equipped = slot.items.find(i => i.id === raw.parts?.[v.id]?.[slot.id]);
      if (equipped && owned.has(partKey(slot.id, equipped.id))) save.parts[v.id][slot.id] = equipped.id;
    }
    save.ownedParts[v.id] = [...owned];
    for (const up of upgrades) save.upgrades[v.id][up.id] = count(raw.upgrades?.[v.id]?.[up.id], MAX_UPGRADE_LEVEL);
    const ownedStyle = new Set(['rims:classic', 'decal:none', ...paints.filter(p => (!p.price && !p.paintCost) || p.color === save.styles[v.id].paint).map(p => `paint:${p.id}`)]);
    const rawOwnedStyle = Array.isArray(raw.ownedStyles?.[v.id]) ? raw.ownedStyles[v.id] : [];
    for (const [kind, list] of [['paint', paints], ['rims', rims], ['decal', decals]]) {
      for (const item of list) if (rawOwnedStyle.includes(`${kind}:${item.id}`)) ownedStyle.add(`${kind}:${item.id}`);
      const item = list.find(i => kind === 'paint' ? i.color === raw.styles?.[v.id]?.paint : i.id === raw.styles?.[v.id]?.[kind]);
      if (item && ownedStyle.has(`${kind}:${item.id}`)) save.styles[v.id][kind] = kind === 'paint' ? item.color : item.id;
    }
    save.ownedStyles[v.id] = [...ownedStyle];
  }
  for (const map of maps) for (const difficulty of ['hard', 'extreme']) for (const mode of gameModes) {
    const key = bestKey(map.id, difficulty, mode.id);
    // The new routes are harder; retain old records separately for the migration notice.
    save.bests[key] = count(raw.bests?.[key]);
  }
  save.legacyBests = Object.fromEntries(maps.map(m => [m.id, count(raw.legacyBests?.[m.id] ?? raw.bests?.[m.id])]));
  return save;
}
