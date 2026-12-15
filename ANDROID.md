# Đóng gói Hill Rush thành APK

Game sử dụng cùng mã nguồn web cho bản trình duyệt và Android. Ứng dụng chạy bằng WebView, khóa ngang hai chiều và lưu tiến trình trên máy. Chơi một mình vẫn hoạt động ngoại tuyến. Quyền `INTERNET` cho phép xác nhận mã quà tặng khi cấu hình máy chủ HTTPS.

## Chuẩn bị

- JDK 17, Android SDK 35 và Android SDK Build Tools tương ứng.
- Gradle 8.9 (Android Gradle Plugin 8.7.3). Có thể mở thư mục `android` trong Android Studio và cấu hình Gradle 8.9 đã cài.
- Máy cần mạng trong lần đồng bộ đầu tiên để Gradle tải Android Gradle Plugin và AndroidX WebKit. Sau đó game trong APK hoạt động offline.

Không có SDK/JDK/Gradle trên máy hiện tại nên bản cập nhật này cung cấp dự án Android và tài nguyên đóng gói, chưa có APK đã biên dịch hoặc kiểm thử trên thiết bị Android thật.

## Tạo bộ tài nguyên Android

Từ thư mục gốc dự án:

```sh
npm run build:android
```

Lệnh tạo `dist/` và sao chép các file game được cho phép vào `android/app/src/main/assets/public/`. Không đưa ảnh chụp kiểm thử hay mã máy chủ vào ứng dụng. Chạy lại lệnh sau mỗi lần sửa game.

Để bật **Nhập mã** trong APK, đặt `GIFT_SERVER_URL` trước khi đóng gói. Thay địa chỉ minh họa bằng địa chỉ gốc của máy chủ đang chạy `server.cjs`. Trong PowerShell, chạy hai lệnh sau.

```powershell
$env:GIFT_SERVER_URL = 'https://ten-game.onrender.com'
npm.cmd run build:android
```

Tạo mã trên [trang quản trị](https://hoangvu2k7.github.io/admingame1/) dùng máy chủ `https://game1-sc1g.onrender.com`. APK chỉ cần địa chỉ máy chủ. Giữ mật khẩu quản trị và thông tin cơ sở dữ liệu trên máy chủ. Nếu bỏ trống địa chỉ, tính năng nhận mã trong APK sẽ báo chưa kết nối.

## Biên dịch APK để cài thử

Đặt `ANDROID_HOME` trỏ đến SDK, hoặc tạo `android/local.properties` với `sdk.dir` phù hợp. Sau đó:

```sh
gradle -p android assembleDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

Để cài qua cáp USB khi đã bật USB debugging:

```sh
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

APK debug dùng cho cài thử. Bản phát hành cần ký bằng khóa riêng của chủ ứng dụng qua Android Studio (Build → Generate Signed Bundle / APK). Giữ nguyên applicationId `com.hillrush.game` và khóa ký để các lần cập nhật bảo toàn dữ liệu đã lưu.

## PWA

Trên một tên miền HTTPS, game có manifest ngang và bộ nhớ cache offline. Service worker tự đăng ký khi phát hành qua HTTPS, bỏ qua localhost và bản Android để việc phát triển không bị mã cũ trong cache. Khi có bản cập nhật, đóng các cửa sổ game rồi mở lại để dùng trọn phiên bản mới.
