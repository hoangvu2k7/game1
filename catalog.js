import { normalizeEvents } from './events.js';
import { trackCars } from './track-cars.js';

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
  { id: 'rallyvan', name: 'Coast Kombi', number: '13', price: 3200, description: 'Xe van chở ván lướt sóng. Trục dài giúp xe đầm trên những con dốc thoải.', spec: 'XE VAN · ĐƯỜNG DÀI', speed: 62, grip: 73, stability: 90 },
  { id: 'snowcat', name: 'Frost Plow', number: '14', price: 8600, description: 'Xe ủi tuyết gầm cao, bám chắc khi lên đèo. Chú ý lưỡi ủi khi tiếp đất.', spec: 'ỦI TUYẾT · BÁM ĐƯỜNG', speed: 46, grip: 97, stability: 86 },
  { id: 'tractor', name: 'Farm Titan', number: '15', price: 4600, description: 'Máy kéo bánh lớn. Lực kéo mạnh từ tốc độ thấp giúp vượt dốc đất.', spec: 'MÁY KÉO · LEO DỐC', speed: 36, grip: 95, stability: 75 },
  { id: 'deserttruck', name: 'Dune Hauler', number: '16', price: 13800, description: 'Xe tải đua sa mạc với khung dài, gầm cao và động cơ khỏe để vượt cồn.', spec: 'TẢI ĐUA · VƯỢT CỒN', speed: 81, grip: 87, stability: 93 },
  { id: 'speedster', name: 'Vintage S', number: '17', price: 5800, description: 'Xe mui trần cổ điển với nắp ca-pô dài. Nhẹ và nhanh trên đường khô.', spec: 'MUI TRẦN · CỔ ĐIỂN', speed: 87, grip: 58, stability: 69 },
  { id: 'formula', name: 'Apex Formula', number: '18', price: 16800, description: 'Xe đua một chỗ với hai cánh gió. Tốc độ cuối cực cao nhưng gầm rất thấp.', spec: 'ĐUA CÔNG THỨC', speed: 100, grip: 70, stability: 96 },
  { id: 'dirtbike', name: 'Ridge MX', number: '19', price: 950, description: 'Mô tô địa hình siêu nhẹ. Chạm ga ngắn để chỉnh góc khi nhào lộn.', spec: 'MÔ TÔ · NHÀO LỘN', speed: 74, grip: 67, stability: 40 },
  { id: 'ev', name: 'Pixel EV', number: '20', price: 3900, description: 'Xe điện đô thị thân ngắn, tăng tốc nhanh và linh hoạt trên dốc nhỏ.', spec: 'XE ĐIỆN · TĂNG TỐC', speed: 72, grip: 71, stability: 64 },
  { id: 'amphibian', name: 'Tide Runner', number: '21', price: 10400, description: 'Thân xe dáng thuyền với mũi vát cao, dễ vượt gờ đá và lòng chảo.', spec: 'GẦM CAO · VƯỢT GỜ', speed: 67, grip: 88, stability: 83 },
  { id: 'firetruck', name: 'Rescue 22', number: '22', price: 11800, description: 'Xe cứu hỏa có trục dài và lực kéo lớn. Giữ thăng bằng tốt khi xuống dốc.', spec: 'CỨU HỎA · ĐẦM CHẮC', speed: 54, grip: 89, stability: 98 },
  ...Object.entries(trackCars).map(([id, car]) => ({
    id, name: car.name, number: car.number, price: car.price, gemPrice: car.gemPrice ?? 0, description: car.description,
    spec: car.spec ?? ('LAMBORGHINI · ' + car.motor + ' · ' + car.hp + ' HP · ' + car.drive),
    speed: 100, grip: id === 'scuderia' ? 98 : car.drive === 'AWD' ? 92 : 84, stability: id === 'urus' ? 91 : 98,
    stock: car,
  })),
  { id: 'expedition', name: 'Expedition 1000', number: '30', price: trackCars.scuderia.price, gemPrice: trackCars.scuderia.gemPrice,
    description: 'SUV địa hình AWD, đề-pa 0–500 m trong 3 giây trên đường thẳng, không cần Nitro và không bốc đầu. Tốc độ gốc 1.000 km/h; lắp Nitro để tăng tiếp tới 1.200 km/h.',
    spec: 'ĐỊA HÌNH · AWD · CHỐNG LẬT', speed: 100, grip: 100, stability: 100,
    performance: { standing500m: 3, topKmh: 1000, nitroTopKmh: 1200, gears: 8, motor: 'V8 biturbo địa hình', drive: 'AWD' },
  },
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
  { id: 'street', name: 'Đường phố', number: '09', difficulty: '500 M THẲNG · THỬ XE', description: 'Bứt tốc trên 500 m đường nhựa phẳng, rồi lên cầu vượt.', detail: '500 m đầu bằng phẳng để thử gia tốc và tốc độ xe. Qua mốc 500 m, đường lên xuống theo các cầu vượt. Thử lốp Street Sport trên mặt nhựa khô.' },
  { id: 'straight', name: 'Đường thẳng', number: '10', difficulty: 'ĐƯỜNG NHỰA · PHẲNG 100%', description: 'Giữ hết ga trên đường đua bằng phẳng suốt chặng.', detail: 'Đường nhựa thẳng tắp ở cả hai mức khó, có biển mốc mỗi 100 m. Thử tốc độ tối đa hoặc so tài đường dài cùng bạn bè trong Đấu trường.' },
];

export const characters = [
  { id: 'rookie', name: 'Tân binh', number: '01', price: 0, description: 'Chiếc mũ cam quen thuộc của mọi hành trình.', color: '#df7050', helmet: '#e9b34e', skin: '#e4ae80', accent: '#f2d99b' },
  { id: 'racer', name: 'Tay đua', number: '02', price: 500, description: 'Áo đua đỏ và mũ trắng cùng tinh thần tốc độ.', color: '#cb4d42', helmet: '#efeee2', skin: '#d79a70', accent: '#f3c547' },
  { id: 'mechanic', name: 'Thợ máy', number: '03', price: 700, description: 'Bộ đồ xanh, kính bảo hộ và tình yêu những bản độ.', color: '#4f83ae', helmet: '#4a6275', skin: '#b97d55', accent: '#f2ae48' },
  { id: 'explorer', name: 'Nhà thám hiểm', number: '04', price: 900, description: 'Trang phục xanh rừng cho những cung đường mới.', color: '#60856b', helmet: '#b9a06e', skin: '#e1ad84', accent: '#edce86' },
  { id: 'astronaut', name: 'Phi hành gia', number: '05', price: 1400, description: 'Bộ đồ trắng và kính xanh sẵn sàng khám phá Mặt trăng.', color: '#d8e4e6', helmet: '#eef3ec', skin: '#a76c4b', accent: '#64cdd6' },
  { id: 'stunt', name: 'Nghệ sĩ mạo hiểm', number: '06', price: 1600, description: 'Tím neon nổi bật trên từng cú bay và lộn vòng.', color: '#9274ad', helmet: '#c167a9', skin: '#dca074', accent: '#8ae3d0' },
  { id: 'aviator', name: 'Phi công', number: '07', price: 800, description: 'Mũ da, kính viền đồng và khăn đỏ tung bay trên những cú nhảy xa.', color: '#547875', helmet: '#a66439', skin: '#bb7850', accent: '#ff613f' },
  { id: 'snowboarder', name: 'Tay trượt tuyết', number: '08', price: 1100, description: 'Mũ len vàng và kính tráng gương nổi bật giữa đèo băng.', color: '#188aa6', helmet: '#ffd046', skin: '#885139', accent: '#f25282' },
  { id: 'miner', name: 'Thợ mỏ', number: '09', price: 1250, description: 'Đèn đội đầu trên mũ bảo hộ cam luôn sáng giữa rừng sương.', color: '#465a74', helmet: '#f58926', skin: '#dc9768', accent: '#e6fa83' },
  { id: 'dj', name: 'DJ tai mèo', number: '10', price: 1800, description: 'Tai nghe hình tai mèo và áo tím theo nhịp nhạc trên đường đua.', color: '#7642b8', helmet: '#ef65ac', skin: '#e8b183', accent: '#70f7dc' },
  { id: 'phantom', name: 'Bóng đêm', number: '11', price: 2200, description: 'Tay đua bí ẩn sau lớp kính tím và mũ đen kín mặt.', color: '#39364e', helmet: '#272b40', skin: '#d5a589', accent: '#ba8eff' },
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
  { id: 'pickup', name: 'Tầm hút xu', description: 'Mỗi cấp tăng 20 cm tầm thu xu, cộng dồn với tiện ích.', icon: 'coin', base: 160 },
  { id: 'siphon', name: 'Vòi tiếp xăng', description: 'Mỗi cấp tăng 25 cm tầm lấy bình xăng trên đường.', icon: 'fuel', base: 190 },
];

export const partSlots = [
  { id: 'tires', name: 'Lốp địa hình', icon: 'mountain', description: 'Chọn mặt lốp phù hợp đường đua.', items: [
    { id: 'allterrain', name: 'All Terrain', price: 0, description: 'Cân bằng trên nhiều địa hình.', stats: 'ĐA DỤNG · TRANG BỊ GỐC' },
    { id: 'road', name: 'Street Sport', price: 500, description: 'Cản lăn thấp, thiên về tốc độ.', stats: 'TỐC ĐỘ + · BÁM ĐẤT −' },
    { id: 'mud', name: 'Mud Claw', price: 900, description: 'Gai lớn, tăng độ bám đất và đá.', stats: 'BÁM ĐƯỜNG ++ · TỐC ĐỘ −' },
    { id: 'paddle', name: 'Sand Paddle', price: 1100, description: 'Bới cát để vượt những cồn dốc.', stats: 'CHUYÊN CỒN CÁT' },
    { id: 'studded', name: 'Ice Studded', price: 1300, description: 'Đinh thép để bám đường băng.', stats: 'CHUYÊN ĐÈO BĂNG' },
    { id: 'rock', name: 'Rock Grip', price: 1500, description: 'Gai cứng bám các vách đá khô và nham thạch.', stats: 'CHUYÊN HẺM NÚI · NÚI LỬA' },
    { id: 'lunar', name: 'Lunar Mesh', price: 1350, description: 'Lốp lưới rộng tăng lực bám trên bề mặt Mặt trăng.', stats: 'BÁM MẶT TRĂNG +45% · TỐC ĐỘ −5%' },
    { id: 'trail', name: 'Trail Cross', price: 850, description: 'Gai chữ V giữ tốc độ trên đường đồi và đất rừng.', stats: 'CHUYÊN ĐỒI & RỪNG · TỐC ĐỘ +3%' },
  ] },
  { id: 'suspension', name: 'Bộ phuộc', icon: 'car', description: 'Đổi cách thân xe phản ứng khi tiếp đất.', items: [
    { id: 'stock', name: 'Original', price: 0, description: 'Phuộc tiêu chuẩn, cân bằng.', stats: 'CÂN BẰNG · TRANG BỊ GỐC' },
    { id: 'rally', name: 'Rally Pro', price: 800, description: 'Dập dao động tốt khi chạy nhanh.', stats: 'ỔN ĐỊNH + · DẬP CHẤN +' },
    { id: 'longtravel', name: 'Long Travel', price: 1400, description: 'Hành trình dài cho đá và nhảy dốc.', stats: 'GẦM CAO + · ÊM ÁI ++' },
    { id: 'stiff', name: 'Track Coilover', price: 1000, description: 'Phuộc cứng, phản ứng nhanh.', stats: 'PHẢN HỒI ++ · ĐỘ ÊM −' },
    { id: 'acro', name: 'Air Control', price: 1650, description: 'Chỉnh góc xe nhanh khi bay, phuộc dài để đón cú đáp.', stats: 'XOAY TRÊN KHÔNG +25% · HÀNH TRÌNH +15%' },
  ] },
  { id: 'engine', name: 'Khối động cơ', icon: 'bolt', description: 'Sức kéo hay tốc độ? Bạn chọn cá tính bản độ.', items: [
    { id: 'stock', name: 'Stock Motor', price: 0, description: 'Động cơ nguyên bản của xe.', stats: 'CÂN BẰNG · TRANG BỊ GỐC' },
    { id: 'torque', name: 'Torque Diesel', price: 1500, description: 'Mô-men xoắn lớn để leo dốc.', stats: 'LỰC KÉO ++ · TỐC ĐỘ −' },
    { id: 'racing', name: 'Racing V8', price: 2200, description: 'Bứt tốc và tốc độ tối đa cao.', stats: 'CÔNG SUẤT ++ · TỐN XĂNG +' },
    { id: 'electric', name: 'Electric Drive', price: 2600, description: 'Lực kéo tức thì, tiết kiệm năng lượng.', stats: 'TĂNG TỐC + · TIẾT KIỆM +' },
    { id: 'hybrid', name: 'Hybrid Touring', price: 2900, description: 'Động cơ lai cân bằng sức kéo, tốc độ và nhiên liệu.', stats: 'SỨC KÉO + · TIẾT KIỆM +' },
    { id: 'sprint', name: 'Sprint V6', price: 3200, description: 'Bứt tốc mạnh ở các chặng nước rút, tiêu thụ nhiều xăng.', stats: 'LỰC KÉO +32% · TỐN XĂNG +30%' },
  ] },
  { id: 'gearbox', name: 'Tỷ số truyền', icon: 'car', description: 'Lắp số ngắn leo dốc hoặc số dài giữ tốc.', items: [
    { id: 'balanced', name: 'Balanced 5-speed', price: 0, description: 'Truyền động cân bằng.', stats: 'ĐA DỤNG · TRANG BỊ GỐC' },
    { id: 'short', name: 'Rock Ratio', price: 700, description: 'Số ngắn, bánh quay khỏe ở dốc cao.', stats: 'LEO DỐC ++ · TỐC ĐỘ −' },
    { id: 'long', name: 'Highway 6-speed', price: 950, description: 'Số dài cho tốc độ cuối cao.', stats: 'TỐC ĐỘ ++ · LỰC KÉO −' },
    { id: 'close', name: 'Rally 6-speed', price: 1500, description: 'Các số sát nhau giúp tăng tốc ngay sau đỉnh dốc.', stats: 'LỰC KÉO +13% · TỐC ĐỘ +6%' },
  ] },
  { id: 'boost', name: 'Tăng lực', icon: 'bolt', description: 'Bùng nổ đúng lúc để vượt dốc cuối cùng.', items: [
    { id: 'none', name: 'Không tăng lực', price: 0, description: 'Giữ bản độ thuần cơ khí.', stats: 'TRANG BỊ GỐC' },
    { id: 'nitro', name: 'Nitro Kit', price: 1800, description: 'Giữ N hoặc NITRO để tăng lực. Bình tự hồi khi nhả.', stats: 'LỰC KÉO +70% · HAO 26%/GIÂY' },
    { id: 'burst', name: 'Nitro Burst', price: 2500, description: 'Nhấn Nitro cùng ga để vượt dốc ngắn với lực đẩy cực lớn.', stats: 'LỰC KÉO +105% · HAO 40%/GIÂY' },
    { id: 'pulse', name: 'Nitro Cruise', price: 2100, description: 'Tăng lực vừa phải, giữ Nitro lâu hơn cho chặng đường dài.', stats: 'LỰC KÉO +50% · HAO 17%/GIÂY' },
  ] },
  { id: 'tank', name: 'Nhiên liệu', icon: 'fuel', description: 'Chuẩn bị nhiên liệu cho những chuyến đi xa.', items: [
    { id: 'stock', name: 'Bình tiêu chuẩn', price: 0, description: 'Hệ nhiên liệu nguyên bản.', stats: 'TRANG BỊ GỐC' },
    { id: 'endurance', name: 'Endurance Tank', price: 1200, description: 'Bình phụ giúp thời gian sử dụng xăng dài hơn 43%.', stats: 'TIÊU HAO XĂNG −30%' },
    { id: 'economy', name: 'Eco Injection', price: 700, description: 'Phun xăng tiết kiệm cho đường trường.', stats: 'TIÊU HAO XĂNG −18%' },
    { id: 'reserve', name: 'Bình dự phòng', price: 950, description: 'Tự bơm thêm xăng khi cạn bình lần đầu mỗi lượt.', stats: 'TỰ NẠP 35% XĂNG · 1 LẦN/LƯỢT' },
  ] },
  { id: 'utility', name: 'Thu gom', icon: 'coin', description: 'Tăng tầm nhặt xu hoặc ngọc trên đường.', items: [
    { id: 'none', name: 'Không tiện ích', price: 0, description: 'Nhặt xu khi lái xe tới gần.', stats: 'TRANG BỊ GỐC' },
    { id: 'magnet', name: 'Nam châm xu', price: 1000, description: 'Hút xu ở xa hơn mà không cần chạm vào.', stats: 'TẦM NHẶT XU ++' },
    { id: 'collector', name: 'Bộ thu gom', price: 1800, description: 'Mỗi xu nhặt được có giá trị cao hơn 50%.', stats: 'GIÁ TRỊ XU +50%' },
    { id: 'radar', name: 'Nam châm ngọc', price: 2200, description: 'Hút cả ngọc và xu, ưu tiên ngọc ở xa.', stats: 'HÚT NGỌC 5 M · HÚT XU 3 M' },
  ] },
  { id: 'protection', name: 'Bảo vệ', icon: 'car', description: 'Hỗ trợ tiếp đất hoặc cứu xe sau khi lật.', items: [
    { id: 'none', name: 'Khung tiêu chuẩn', price: 0, description: 'Bảo vệ nguyên bản của xe.', stats: 'TRANG BỊ GỐC' },
    { id: 'rollcage', name: 'Khung chống lật', price: 1600, description: 'Tự dựng lại xe một lần khi bị lật, mỗi lượt chơi.', stats: 'CỨU XE 1 LẦN / LƯỢT' },
    { id: 'gyro', name: 'Con quay cân bằng', price: 1950, description: 'Khi bay, nhả cả ga và phanh để xe tự chỉnh góc theo mặt đường bên dưới.', stats: 'NHẢ GA VÀ PHANH KHI BAY ĐỂ TỰ CÂN BẰNG' },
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
  { id: 'olive', name: 'Xanh ô liu', color: '#69705a', price: 200 },
  ...Object.entries(trackCars).map(([id, car]) => ({ id, name: car.paintName, color: car.paint, price: 200 })),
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

/** The original MAX room always uses free cars with fixed equipment. */
export function arenaLoadout(vehicle = 'jeep') {
  return {
    vehicle: arenaVehicles.some(option => option.id === vehicle) ? vehicle : arenaVehicles[0].id,
    upgrades: Object.fromEntries(upgrades.map(upgrade => [upgrade.id, MAX_UPGRADE_LEVEL])),
    parts: { ...defaultParts(), boost: 'nitro' },
  };
}

export const factoryPaint = {
  jeep: '#ec7249', buggy: '#e4b33b', truck: '#75a5a0', rally: '#cb4d42', monster: '#9274ad', crawler: '#60856b',
  rover: '#dfdfcc', hotrod: '#424c50', atv: '#dd7f9d', pickup: '#568faa', supercar: '#cb4d42', safari: '#60856b',
  rallyvan: '#75a5a0', snowcat: '#568faa', tractor: '#60856b', deserttruck: '#e4b33b', speedster: '#cb4d42',
  formula: '#9274ad', dirtbike: '#ec7249', ev: '#dd7f9d', amphibian: '#e4b33b', firetruck: '#cb4d42',
  expedition: '#69705a',
  ...Object.fromEntries(Object.entries(trackCars).map(([id, car]) => [id, car.paint])),
};
export const defaultStyle = vehicle => ({ paint: factoryPaint[vehicle] || factoryPaint.jeep, rims: vehicle === 'expedition' ? 'beadlock' : trackCars[vehicle] ? 'sport' : 'classic', decal: 'none' });

/** Send just the selected car from the normalized local save, never the wallet or inventory. */
export function garageLoadout(save, vehicle = save.vehicle) {
  if (!save.unlocked.includes(vehicle)) return null;
  return {
    vehicle, upgrades: { ...save.upgrades[vehicle] }, parts: { ...save.parts[vehicle] },
    style: { ...save.styles[vehicle], driver: save.character, companion: save.companion },
  };
}

// Ownership lives on the device. The server accepts only catalog values and
// reconstructs every field used by physics or drawing from the submitted car.
export function validateGarageLoadout(build) {
  if (!vehicles.some(item => item.id === build?.vehicle)) return null;
  const result = { vehicle: build.vehicle, upgrades: {}, parts: {} };
  for (const { id } of upgrades) {
    const level = build.upgrades?.[id];
    if (!Number.isInteger(level) || level < 0 || level > MAX_UPGRADE_LEVEL) return null;
    result.upgrades[id] = level;
  }
  for (const slot of partSlots) {
    const value = build.parts?.[slot.id];
    if (!slot.items.some(item => item.id === value)) return null;
    result.parts[slot.id] = value;
  }
  const { paint, rims: rim, decal, driver, companion } = build.style || {};
  if (!paints.some(item => item.color === paint) || !rims.some(item => item.id === rim)
    || !decals.some(item => item.id === decal) || !characters.some(item => item.id === driver)
    || !companions.some(item => item.id === companion)) return null;
  result.style = { paint, rims: rim, decal, driver, companion };
  return result;
}

export function garageAppearance(build) {
  return { ...build.style, driver: characters.find(item => item.id === build.style.driver) };
}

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
    version: 3, coins: raw.coins === undefined ? 1000 : count(raw.coins, 999_999_999_999),
    redeemedCodes: Array.isArray(raw.redeemedCodes) ? [...new Set(raw.redeemedCodes.filter(code =>
      typeof code === 'string' && /^HR(-[A-Z2-9]{4}){3}$/.test(code)))] : [],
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
    const ownedStyle = new Set(['rims:classic', 'rims:' + save.styles[v.id].rims, 'decal:none', ...paints.filter(p => (!p.price && !p.paintCost) || p.color === save.styles[v.id].paint).map(p => `paint:${p.id}`)]);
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
