# Đóng gói Hill Rush thành APK

Game sử dụng cùng mã nguồn web cho bản trình duyệt và Android. Ứng dụng Android chạy offline bằng WebView, khóa màn hình ngang hai chiều, ẩn thanh hệ thống và lưu tiến trình trên máy. Không yêu cầu tài khoản hoặc quyền mạng.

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
