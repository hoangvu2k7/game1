import { normalizeSave } from './catalog.js';
import { normalizeCode, prepareGift, describeReward, giftResources } from './gifts.js';

const $ = id => document.getElementById(id);
const idKey = 'hillrush-gift-profile';
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const unavailable = 'Bản game này chưa kết nối máy chủ quà tặng. Hãy mở đường dẫn game do quản trị viên gửi.';
const giftHost = () => document.querySelector('meta[name="gift-server"]').content;
const needsServer = () => !giftHost() && (location.protocol === 'file:' || location.hostname.endsWith('.github.io') || window.HillRushAndroid);

// A stale tab must not overwrite a gift that has already landed in another tab.
export function syncGiftSave(save, key) {
  let stored;
  try { stored = JSON.parse(localStorage.getItem(key)); } catch { return false; }
  if (!Array.isArray(stored?.redeemedCodes) || stored.redeemedCodes.length <= save.redeemedCodes.length) return false;
  const latest = normalizeSave(stored);
  if (latest.redeemedCodes.length <= save.redeemedCodes.length) return false;
  Object.assign(save, latest);
  return true;
}

function storedId(key) {
  let value = localStorage.getItem(key);
  if (!value || !/^[a-f0-9]{32}$/.test(value)) {
    value = newId();
    localStorage.setItem(key, value);
  }
  return value;
}

async function receive(save, saveKey, code, signal) {
  if (signal.aborted) return;
  const host = giftHost();
  if (needsServer()) throw new Error(unavailable);
  syncGiftSave(save, saveKey);
  if (save.redeemedCodes.includes(code)) throw new Error('Bạn đã nhận quà từ mã này.');
  const pendingKey = 'hillrush-gift-pending-' + code;
  // Keep the same request until both the server and the local save have it.
  let profile, request;
  try {
    profile = storedId(idKey);
    request = storedId(pendingKey);
  } catch { throw new Error('Hãy bật lưu dữ liệu trên trình duyệt trước khi nhận quà.'); }
  let response, data;
  try {
    response = await fetch(host + '/api/gifts/redeem', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
      body: JSON.stringify({ code, profile, request }), signal,
    });
    if (response.headers.get('content-type')?.includes('application/json')) data = await response.json();
  } catch { throw new Error('Chưa kết nối được máy chủ. Kiểm tra mạng rồi nhập lại mã trên trình duyệt này.'); }
  if (!data) throw new Error(unavailable);
  if (!response.ok) {
    if ([400, 404, 409, 410].includes(response.status)) localStorage.removeItem(pendingKey);
    throw new Error(data.error || 'Chưa thể nhận quà. Hãy thử lại.');
  }
  if (data.code !== code) throw new Error('Phản hồi không khớp với mã quà. Vui lòng thử lại.');
  // Another game window may have spent coins or tuned a car during the request.
  // At the garage all local changes are already saved, so base the new receipt
  // on the most recent persisted inventory, even for the first gift.
  const latest = localStorage.getItem(saveKey);
  const current = latest ? normalizeSave(JSON.parse(latest)) : save;
  const { next, owned } = prepareGift(current, code, data.rewards);
  try { localStorage.setItem(saveKey, JSON.stringify(next)); }
  catch { throw new Error('Không đủ chỗ lưu. Hãy giải phóng dung lượng rồi nhập lại mã trên trình duyệt này.'); }
  Object.assign(save, next);
  localStorage.removeItem(pendingKey);
  return { rewards: data.rewards, owned };
}

export function createGiftUI(save, saveKey, { onReceive, carArt, onSelectCar }) {
  const field = $('giftCode'), form = $('redeemForm'), submit = $('claimGiftBtn');
  const status = $('redeemStatus'), contents = $('giftContents');
  let active;
  const message = (text, error = false) => {
    status.textContent = text;
    status.classList.toggle('gift-error', error);
  };
  function busy(value) {
    field.readOnly = value;
    submit.disabled = value;
    submit.textContent = value ? 'Đang nhận…' : 'Nhận quà';
  }
  function open() {
    $('redeemTitle').textContent = 'Mã quà tặng';
    $('giftCar').replaceChildren();
    $('useGiftCar').hidden = true;
    $('useGiftCar').onclick = null;
    $('giftResult').hidden = true;
    form.hidden = false;
    busy(false);
    field.value = '';
    field.disabled = false;
    if (needsServer()) {
      field.disabled = submit.disabled = true;
      message(unavailable, true);
      $('closeRedeemBtn').focus({ preventScroll: true });
      return;
    }
    message('Mỗi mã chỉ nhận một lần trên trình duyệt này.');
    field.focus({ preventScroll: true });
  }
  function showResult({ rewards, owned }) {
    $('redeemTitle').textContent = owned.length === rewards.length ? 'Đã có trong gara' : 'Đã nhận quà!';
    form.hidden = true;
    $('giftResult').hidden = false;
    contents.replaceChildren();
    for (const r of rewards) {
      const item = document.createElement('li');
      const icon = giftResources.find(resource => resource.kind === r.kind)?.icon || 'gift';
      const text = document.createElement('span');
      text.textContent = describeReward(r);
      if (owned.includes(r)) text.append(' (đã có)');
      else if (r.vehicle && !save.unlocked.includes(r.vehicle)) text.append(' (dùng khi mở xe)');
      item.innerHTML = `<svg class="sticker" aria-hidden="true"><use href="./icons/menu.svg#${icon}"/></svg>`;
      item.append(text);
      contents.append(item);
    }
    const car = rewards.find(r => r.kind === 'vehicle' && !owned.includes(r)) || rewards.find(r => r.kind === 'vehicle');
    if (car) {
      $('giftCar').append(carArt(car.id));
      const useCar = $('useGiftCar');
      useCar.hidden = save.vehicle === car.id;
      useCar.setAttribute('aria-label', 'Dùng ' + describeReward(car));
      useCar.onclick = () => onSelectCar(car.id);
    }
    contents.scrollTop = 0;
    const saved = owned.length ? 'Món đã sở hữu được giữ nguyên.' : 'Quà đã được lưu trên thiết bị này.';
    message(contents.scrollHeight > contents.clientHeight ? `Đã lưu ${rewards.length} mục · Cuộn để xem hết quà ↓` : saved);
    $('giftDoneBtn').focus({ preventScroll: true });
  }
  $('anotherCodeBtn').addEventListener('click', open);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (active) return;
    const code = normalizeCode(field.value);
    if (!code) {
      message('Mã cần có dạng HR-XXXX-XXXX-XXXX. Hãy kiểm tra lại.', true);
      field.select();
      return;
    }
    field.value = code;
    const controller = active = new AbortController();
    const timer = setTimeout(() => controller.abort(), 95000);
    const slow = setTimeout(() => {
      if (active === controller) message('Máy chủ đang khởi động. Vui lòng chờ khoảng một phút…');
    }, 5000);
    busy(true);
    message('Đang kiểm tra mã với máy chủ…');
    try {
      const task = () => receive(save, saveKey, code, controller.signal);
      const result = navigator.locks ? await navigator.locks.request('hillrush-gift', { signal: controller.signal }, task) : await task();
      if (result) {
        onReceive();
        if (active === controller) showResult(result);
      } else if (active === controller) message('Máy chủ phản hồi chậm. Vui lòng nhập lại mã.', true);
    } catch (error) {
      if (active === controller) {
        message(controller.signal.aborted ? 'Máy chủ phản hồi chậm. Vui lòng nhập lại mã.' : error.message, true);
        field.select();
      }
    } finally {
      clearTimeout(slow);
      clearTimeout(timer);
      if (active === controller) { active = null; busy(false); }
    }
  });
  return { open, close() { active?.abort(); active = null; } };
}
