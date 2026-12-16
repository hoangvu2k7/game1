// Stock reference values on dry asphalt, shared by the garage and simulation.
export const trackCars = Object.freeze({
  tecnica: { name: 'Huracán Tecnica', number: '23', price: 18000, paint: '#ffcf19', paintName: 'Vàng nắng',
    motor: 'V10 5,2 L', hp: 640, drive: 'RWD', gears: 7, zeroTo100: 3.2, topKmh: 325,
    description: 'Cầu sau, thân xe nhẹ. Tốc độ cuối cao hơn bản STO.' },
  sto: { name: 'Huracán STO', number: '24', price: 19500, paint: '#f51c32', paintName: 'Đỏ lửa',
    motor: 'V10 5,2 L', hp: 640, drive: 'RWD', gears: 7, zeroTo100: 3, topKmh: 310,
    description: 'Cánh gió lớn, bám đường tốt. Bứt lên ngay từ vạch xuất phát.' },
  revuelto: { name: 'Revuelto', number: '25', price: 26000, paint: '#9145dc', paintName: 'Tím điện',
    motor: 'V12 6,5 L hybrid', hp: 1015, drive: 'AWD', gears: 8, zeroTo100: 2.5, topKmh: 350,
    description: 'Ba mô-tơ điện hỗ trợ động cơ V12. Đề-pa nhanh nhất trong nhóm Lamborghini.' },
  urus: { name: 'Urus SE', number: '26', price: 17500, paint: '#8adb32', paintName: 'Xanh chanh',
    motor: 'V8 4,0 L hybrid', hp: 800, drive: 'AWD', gears: 8, zeroTo100: 3.4, topKmh: 312,
    description: 'SUV hai cầu, gầm cao và trục dài. Vững vàng khi qua cầu vượt.' },
  aventador: { name: 'Aventador Ultimae', number: '27', price: 23000, paint: '#1486ee', paintName: 'Xanh tốc độ',
    motor: 'V12 6,5 L', hp: 780, drive: 'AWD', gears: 7, zeroTo100: 2.8, topKmh: 355,
    description: 'Động cơ V12 hút khí tự nhiên, giữ tốc độ cao trên đường dài.' },
  countach: { name: 'Countach LPI 800-4', number: '28', price: 24500, paint: '#f6f8ff', paintName: 'Trắng ngọc trai',
    motor: 'V12 6,5 L hybrid', hp: 814, drive: 'AWD', gears: 7, zeroTo100: 2.8, topKmh: 355,
    description: 'Thân xe hình nêm, trọng tâm thấp. Mô-tơ điện hỗ trợ tăng tốc.' },
  scuderia: { name: 'Formula Rossa', number: '29', price: 10000000, gemPrice: 20000, paint: '#ed302b', paintName: 'Đỏ Rossa',
    spec: 'ĐUA CÔNG THỨC · V6 HYBRID · RWD', motor: 'V6 hybrid', drive: 'RWD', gears: 8, zeroTo100: 2.2, topKmh: 400,
    description: 'Xe đua một chỗ nhanh nhất nhóm xe đường nhựa. Đạt 400 km/h trên đường thẳng ngay khi chưa nâng cấp.' },
});

export function stockPerformance(car) {
  const standing500m = Number.isFinite(car.standing500m);
  const sprint = standing500m ? '0–500 m' : '0–100 km/h';
  const seconds = standing500m ? car.standing500m : car.zeroTo100;
  return `${sprint} · ${seconds.toFixed(1).replace('.', ',')} s  /  ${car.topKmh} km/h`;
}
