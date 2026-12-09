export const vehicles = [
  { id: 'jeep', name: 'Trail Jeep', number: '01', price: 0, description: 'Đa dụng, dễ kiểm soát. Điểm khởi đầu cho mọi bản độ.', spec: 'ĐA DỤNG', speed: 60, grip: 60, stability: 75 },
  { id: 'buggy', name: 'Dune Buggy', number: '02', price: 2500, description: 'Khung nhẹ, tăng tốc nhanh. Chuyên gia vượt cồn cát.', spec: 'NHẸ · LINH HOẠT', speed: 79, grip: 62, stability: 52 },
  { id: 'truck', name: 'Mountain Truck', number: '03', price: 5000, description: 'Lực kéo lớn, bánh cao. Leo dốc bằng sức mạnh.', spec: 'SỨC KÉO LỚN', speed: 52, grip: 80, stability: 78 },
  { id: 'rally', name: 'Rally RS', number: '04', price: 6500, description: 'Trọng tâm thấp, giữ đà tốt. Ôm sát đường đua.', spec: 'ĐUA RALLY', speed: 91, grip: 76, stability: 86 },
  { id: 'monster', name: 'Monster V8', number: '05', price: 9000, description: 'Bánh khổng lồ, gầm cực cao. Nghiền qua địa hình.', spec: 'BÁNH KHỔNG LỒ', speed: 59, grip: 93, stability: 58 },
  { id: 'crawler', name: 'Rock Crawler', number: '06', price: 8000, description: 'Hành trình phuộc dài, số ngắn. Bò qua vách đá.', spec: 'CHUYÊN LEO ĐÁ', speed: 37, grip: 98, stability: 89 },
  { id: 'rover', name: 'Lunar Rover', number: '07', price: 11000, description: 'Khung rộng, điều khiển trên không tốt. Chạm tới Mặt trăng.', spec: 'THÁM HIỂM KHÔNG GIAN', speed: 63, grip: 73, stability: 92 },
  { id: 'hotrod', name: 'Hot Rod 32', number: '08', price: 12500, description: 'Động cơ lộ thiên, tốc độ bùng nổ. Dành cho tay lái cứng.', spec: 'TỐC ĐỘ · MẠO HIỂM', speed: 100, grip: 50, stability: 61 },
];

export const maps = [
  { id: 'meadow', name: 'Đồi gãy', number: '01', difficulty: 'DỐC LIÊN HOÀN', description: 'Dốc gãy, nhịp nhảy ngắn. Chân ga cần tiết chế.', detail: 'Những triền dốc nối tiếp và các điểm bật nhảy ngay từ đầu. Giữ xe cân bằng trước khi tiếp đất.' },
  { id: 'desert', name: 'Cồn cát', number: '02', difficulty: 'DỐC CAO · CÁT LÚN', description: 'Giữ đà vượt cồn. Lốp cát sẽ giúp bám đường.', detail: 'Cồn cát cao, lòng chảo sâu và những con dốc dài. Lắp lốp Paddle để tăng lực kéo trên cát.' },
  { id: 'moon', name: 'Mặt trăng', number: '03', difficulty: 'TRỌNG LỰC THẤP', description: 'Bay dài, hố sâu. Đừng giữ ga khi đã rời đất.', detail: 'Các miệng hố liên tiếp và trọng lực thấp. Phanh để hạ đầu xe, nhả ga để tránh lật ngửa.' },
  { id: 'alpine', name: 'Đèo băng', number: '04', difficulty: 'BĂNG TRƠN · ĐÈO DỐC', description: 'Đường đèo khúc khuỷu. Ưu tiên lốp đinh và số ngắn.', detail: 'Những ngọn đèo cao và mặt đường băng trơn. Lốp Studded giúp xe giữ được độ bám.' },
  { id: 'volcano', name: 'Núi lửa', number: '05', difficulty: 'ĐỊA HÌNH KHẮC NGHIỆT', description: 'Đá sắc, sống núi gắt. Thử thách bản độ của bạn.', detail: 'Địa hình nham thạch gồ ghề với dốc nhọn và các nhịp tiếp đất khó. Phuộc hành trình dài là lợi thế.' },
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
];

export const partSlots = [
  { id: 'tires', name: 'Lốp địa hình', icon: 'mountain', description: 'Chọn mặt lốp phù hợp đường đua.', items: [
    { id: 'allterrain', name: 'All Terrain', price: 0, description: 'Cân bằng trên nhiều địa hình.', stats: 'ĐA DỤNG · TRANG BỊ GỐC' },
    { id: 'road', name: 'Street Sport', price: 500, description: 'Cản lăn thấp, thiên về tốc độ.', stats: 'TỐC ĐỘ + · BÁM ĐẤT −' },
    { id: 'mud', name: 'Mud Claw', price: 900, description: 'Gai lớn, tăng độ bám đất và đá.', stats: 'BÁM ĐƯỜNG ++ · TỐC ĐỘ −' },
    { id: 'paddle', name: 'Sand Paddle', price: 1100, description: 'Bới cát để vượt những cồn dốc.', stats: 'CHUYÊN CỒN CÁT' },
    { id: 'studded', name: 'Ice Studded', price: 1300, description: 'Đinh thép để bám đường băng.', stats: 'CHUYÊN ĐÈO BĂNG' },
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
];
export const rims = [
  { id: 'classic', name: 'Classic 5 chấu', price: 0 },
  { id: 'sport', name: 'Sport đa chấu', price: 300 },
  { id: 'beadlock', name: 'Beadlock địa hình', price: 450 },
  { id: 'steel', name: 'Steel hầm hố', price: 250 },
];
export const decals = [
  { id: 'none', name: 'Sơn nguyên bản', price: 0 },
  { id: 'stripes', name: 'Sọc Rally', price: 250 },
  { id: 'flames', name: 'Ngọn lửa', price: 350 },
  { id: 'number', name: 'Số thi đấu 07', price: 200 },
];
export const defaultUpgrades = () => Object.fromEntries(upgrades.map(up => [up.id, 0]));
export const defaultParts = () => Object.fromEntries(partSlots.map(slot => [slot.id, slot.items[0].id]));
export const defaultStyle = vehicle => ({
  paint: ({ buggy: '#e4b33b', truck: '#75a5a0', rally: '#cb4d42', monster: '#9274ad', crawler: '#60856b', rover: '#dfdfcc', hotrod: '#424c50' }[vehicle] || '#ec7249'), rims: 'classic', decal: 'none',
});
export const upgradePrice = (upgrade, level) => Math.round(upgrade.base * (1 + level * 0.75) ** 1.6 / 10) * 10;
export const partKey = (slot, id) => `${slot}:${id}`;
export const bestKey = (map, difficulty = 'hard') => `${map}:${difficulty}`;

/** Preserve version-one progress while validating every equipped and owned item. */
export function normalizeSave(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const save = {
    version: 2, coins: raw.coins === undefined ? 1000 : clamp(Math.floor(Number(raw.coins) || 0), 0, 99999999),
    vehicle: 'jeep', map: maps.some(m => m.id === raw.map) ? raw.map : 'meadow',
    difficulty: raw.difficulty === 'extreme' ? 'extreme' : 'hard',
    unlocked: vehicles.filter(v => v.price === 0 || (Array.isArray(raw.unlocked) && raw.unlocked.includes(v.id))).map(v => v.id),
    upgrades: {}, parts: {}, ownedParts: {}, styles: {}, ownedStyles: {}, bests: {}, sound: raw.sound === true,
    runs: clamp(Math.floor(Number(raw.runs) || 0), 0, 9999999),
  };
  save.vehicle = save.unlocked.includes(raw.vehicle) ? raw.vehicle : 'jeep';
  for (const v of vehicles) {
    save.upgrades[v.id] = defaultUpgrades(); save.parts[v.id] = defaultParts(); save.styles[v.id] = defaultStyle(v.id);
    const owned = new Set(partSlots.flatMap(s => s.items.filter(i => !i.price).map(i => partKey(s.id, i.id))));
    for (const slot of partSlots) {
      for (const item of slot.items) if (Array.isArray(raw.ownedParts?.[v.id]) && raw.ownedParts[v.id].includes(partKey(slot.id, item.id))) owned.add(partKey(slot.id, item.id));
      const equipped = slot.items.find(i => i.id === raw.parts?.[v.id]?.[slot.id]);
      if (equipped && owned.has(partKey(slot.id, equipped.id))) save.parts[v.id][slot.id] = equipped.id;
    }
    save.ownedParts[v.id] = [...owned];
    for (const up of upgrades) save.upgrades[v.id][up.id] = clamp(Math.floor(Number(raw.upgrades?.[v.id]?.[up.id]) || 0), 0, 8);
    const ownedStyle = new Set(['rims:classic', 'decal:none', ...paints.filter(p => !p.price || p.color === save.styles[v.id].paint).map(p => `paint:${p.id}`)]);
    const rawOwnedStyle = Array.isArray(raw.ownedStyles?.[v.id]) ? raw.ownedStyles[v.id] : [];
    for (const [kind, list] of [['paint', paints], ['rims', rims], ['decal', decals]]) {
      for (const item of list) if (rawOwnedStyle.includes(`${kind}:${item.id}`)) ownedStyle.add(`${kind}:${item.id}`);
      const item = list.find(i => kind === 'paint' ? i.color === raw.styles?.[v.id]?.paint : i.id === raw.styles?.[v.id]?.[kind]);
      if (item && ownedStyle.has(`${kind}:${item.id}`)) save.styles[v.id][kind] = kind === 'paint' ? item.color : item.id;
    }
    save.ownedStyles[v.id] = [...ownedStyle];
  }
  for (const map of maps) for (const difficulty of ['hard', 'extreme']) {
    const key = bestKey(map.id, difficulty);
    // The new routes are harder; retain old records separately for the migration notice.
    save.bests[key] = clamp(Math.floor(Number(raw.bests?.[key]) || 0), 0, 9999999);
  }
  save.legacyBests = Object.fromEntries(maps.map(m => [m.id, clamp(Math.floor(Number(raw.legacyBests?.[m.id] ?? raw.bests?.[m.id]) || 0), 0, 9999999)]));
  return save;
}
