# HILL RUSH — Garage Edition

Game đua xe địa hình 2D dành cho màn hình ngang, với gara độ xe riêng.

Trong gara, chọn Tự do, Nước rút 500 m hoặc Biểu diễn. Vuốt hoặc chạm nút mũi tên để xem xe và địa hình. Thanh bên dưới có các mục chọn xe, phụ tùng và nâng cấp. Cửa hàng có 28 xe, 11 nhân vật, 12 hạng nâng cấp và 8 nhóm phụ tùng. Mỗi xe lưu bản độ riêng.

## Chạy game

Cần Node.js 22 trở lên. Chạy `npm ci` để cài thư viện WebSocket, sau đó `npm start`, mở http://localhost:3000. Trên điện thoại, xoay ngang; chế độ dọc hiện hướng dẫn. Khi chơi một mình, xoay dọc sẽ tạm dừng cuộc đua.

## Chạy thử trên đường nhựa

Chọn **Địa hình → Đường thẳng** để chạy trên mặt đường phẳng suốt chặng ở cả hai mức khó. Biển bên đường đánh dấu mỗi 100 m. Trong **Đấu trường**, bản đồ này gợi ý cự ly **1.000 m**. Bạn có thể đổi cự ly từ 50 đến 10.000 m. Khi chơi một mình, chọn **Tự do** để thử tốc độ tối đa hoặc **Nước rút** để tính thành tích 500 m.

Chọn **Địa hình → Đường phố** và **Tự do**. Đoạn đường nhựa đầu tiên dài 500 m, bằng phẳng ở cả hai mức khó, có biển báo mỗi 100 m. Đồng hồ bắt đầu khi bạn nhấn ga lần đầu. Khi xe qua mốc 500 m, bảng thử xe giữ lại thời gian và tốc độ tại mốc để bạn so sánh các bản độ. Bạn có thể tiếp tục chạy qua các cầu vượt hoặc bấm **R** để thử lại.

Chọn **Nước rút** để kết thúc lượt đua ngay tại vạch đích 500 m. Nếu đua cùng bạn bè, chọn **Đường phố** khi tạo phòng để game gợi ý cự ly 500 m. Bạn vẫn có thể nhập cự ly khác.

## Sáu mẫu Lamborghini trong gara

Vào **Chọn xe → Tất cả xe → trang 6–7** để mua xe bằng xu. Sau khi mua, bạn có thể chạy một mình hoặc chọn xe đã sở hữu trong phòng **Xe gara**. Sáu mẫu này chỉ mở khóa trong gara. Danh sách **Xe MAX** giữ nguyên bốn xe miễn phí.

Các số liệu dưới đây áp dụng cho xe nguyên bản trên **Đường thẳng**, giữ ga từ lúc đứng yên và không dùng Nitro.

| Mẫu xe | Công suất (HP) | 0–100 km/h | Tốc độ tối đa | Giá (xu) |
| --- | ---: | ---: | ---: | ---: |
| Huracán Tecnica | 640 | 3,2 giây | 325 km/h | 18.000 |
| Huracán STO | 640 | 3,0 giây | 310 km/h | 19.500 |
| Revuelto | 1.015 | 2,5 giây | 350 km/h | 26.000 |
| Urus SE | 800 | 3,4 giây | 312 km/h | 17.500 |
| Aventador Ultimae | 780 | 2,8 giây | 355 km/h | 23.000 |
| Countach LPI 800-4 | 814 | 2,8 giây | 355 km/h | 24.500 |

## Đấu trường với bạn bè

Mở **ĐẤU TRƯỜNG**, nhập tên và tạo phòng hoặc nhập mã phòng của bạn bè. Một phòng có 2–4 người; chủ phòng chọn địa hình, độ khó và cự ly vạch đích từ 50 đến 10.000 mét khi tạo. Trong phòng chờ trước mỗi trận, chủ phòng có thể đổi cự ly rồi áp dụng; các tay đua khác cần bấm **SẴN SÀNG** lại khi cự ly thay đổi. Chủ phòng bấm bắt đầu để cùng xuất phát sau đếm ngược **5 giây**. Có thể sao chép mã phòng để gửi cho bạn bè; không cần tài khoản.

Chủ phòng chọn một trong hai chế độ xe khi tạo phòng. Người vào bằng mã tự động theo chế độ của phòng.

- **Xe MAX** là chế độ mặc định. Chọn miễn phí Trail Jeep, Dune Buggy, Rally RS hoặc Hot Rod 32. Mỗi xe có đủ 12 hạng nâng cấp ở mức 8/8 và Nitro Kit.
- **Xe gara** cho phép mỗi tay đua chọn xe đã mở khóa trong mục **Xe của tôi**. Mỗi xe dùng cấp nâng, phụ tùng đang lắp, màu sơn, mâm và tem đã lưu của người đó. Chỉ xe lắp Nitro mới dùng được Nitro. Khung chống lật giúp dựng xe một lần mỗi lượt nếu đã lắp.

Ở cả hai chế độ, bạn có thể đổi xe trong phòng chờ. Sau khi đổi, bạn cần bấm **SẴN SÀNG** lại, trừ khi bạn là chủ phòng. Bản độ được chốt khi bắt đầu đếm ngược và giữ nguyên khi kết nối lại hoặc đua lại. Xăng không giới hạn và đường đua không có vật phẩm. Việc chọn xe trong phòng không đổi xe đang dùng ở chế độ chơi một mình.

Gara lưu trong `localStorage` của trình duyệt trên từng thiết bị. Máy chủ kiểm tra mẫu xe, cấp nâng và phụ tùng theo danh mục rồi mô phỏng cuộc đua. Do game không có tài khoản, máy chủ không thể xác minh độc lập lịch sử mua xe và phụ tùng.

**Đấu trường không giới hạn thời gian trên mọi bản đồ.** Tên tay đua hiện trên mỗi xe và các xe có thể chạy xuyên qua nhau. Máy chủ ghi thời gian mỗi người khi xe qua vạch đích kẻ ô. Xe trôi thêm 2 giây sau khi cán đích và ngừng nhận điều khiển ngay. Những người còn lại tiếp tục đua đến khi về đích, dừng đua hoặc rời phòng. Sau khi xe cuối cùng trôi hết đà, bảng kết quả xếp người về đích theo thời gian và những người còn lại theo quãng đường. Chủ phòng có thể bấm **Đua lại**. Đấu trường không cộng xu hoặc ghi kỷ lục chơi một mình.

Bấm **BẢN ĐỒ** trong trận để xem thời gian đã đua, vị trí từng xe và số mét còn lại tới vạch đích. Bấm lại để thu gọn. Đồng hồ dưới màn hình hiển thị tốc độ (km/h), vòng tua máy (RPM) và số đang chạy. Kim bên phải chỉ lượng Nitro nếu xe có lắp, hoặc tốc độ nếu xe không có Nitro.

Khi bạn dừng đua hoặc về đích, camera và đồng hồ tự chuyển sang xe còn thi đấu. Dùng hai nút mũi tên để đổi người xem. Khi xe đó dừng, camera tự tìm người còn lại.

Cần mở game qua cùng địa chỉ máy chủ Node, ví dụ URL Render bên dưới. Phòng được giữ trong bộ nhớ của một máy chủ, không dùng cơ sở dữ liệu. Khi mất mạng ngắn, trình duyệt tự thử nối lại trong thời gian giữ chỗ 15 giây nếu máy chủ vẫn hoạt động; ván đua vẫn tiếp tục. Phòng sẽ mất khi máy chủ khởi động lại hoặc triển khai bản mới.

## Chạy trên Render miễn phí

Repo có sẵn `render.yaml` để tạo một **Web Service** Node trên gói **Free**. Cấu hình này phục vụ cả web và WebSocket qua cùng URL HTTPS, không cần dịch vụ trả phí hay cơ sở dữ liệu. Chưa có thao tác triển khai nào được thực hiện từ mã nguồn này.

1. Đẩy mã nguồn và `package-lock.json` lên repo GitHub của bạn.
2. Trong Render, chọn **New → Blueprint**, kết nối repo, chọn nhánh chứa mã và áp dụng `render.yaml`. Kiểm tra dịch vụ sử dụng gói **Free** trước khi tạo.
3. Chờ triển khai xong rồi mở URL `https://<tên-dịch-vụ>.onrender.com`. Gửi cùng URL hoặc liên kết phòng cho bạn bè.

Nếu tạo thủ công bằng **New → Web Service**, chọn Node, gói Free, **Build Command** `npm ci`, **Start Command** `npm start`, **Health Check Path** `/healthz` và biến môi trường `NODE_VERSION=22`. Máy chủ tự đọc `PORT` do Render cấp và lắng nghe trên `0.0.0.0`; không đặt cổng cố định. Chỉ chạy một instance để người chơi cùng thấy các phòng trong bộ nhớ.

Render Free thường ngủ sau khoảng 15 phút không có lưu lượng; lần mở lại có thể mất khoảng một phút hoặc hơn. Hãy chờ game tải xong trước khi tạo phòng. Phòng cũ mất khi dịch vụ ngủ hoặc khởi động lại. Gói miễn phí phù hợp nhóm bạn nhỏ; giới hạn của Render vẫn áp dụng.

## Chơi trên GitHub Pages

Địa chỉ phát hành của repo này: https://hoangvu2k7.github.io/game1/.

Trong **Settings → Pages → Build and deployment → Source**, chọn **GitHub Actions**. Workflow `.github/workflows/deploy-pages.yml` tự kiểm tra JavaScript, chạy kiểm thử, tạo `dist/` và phát hành game sau mỗi lần cập nhật nhánh `main`. Có thể chạy lại từ **Actions → Build and deploy Hill Rush → Run workflow**.

GitHub Pages phục vụ bản web tĩnh, không chạy `server.cjs`, nên chỉ chơi một mình. Để đấu trường hoạt động, dùng URL Render thay cho GitHub Pages. Game tĩnh hoạt động ở đường dẫn `/game1/`; xu và tiến trình lưu riêng trên trình duyệt của mỗi người chơi.

## Điều khiển

- → / D / W: ga, ngẩng đầu xe khi bay.
- ← / A / S: phanh/lùi, hạ đầu xe khi bay.
- N / Shift trái: giữ cùng ga để dùng nitro sau khi lắp Nitro Kit. Bình tự hồi khi nhả.
- Nút Nitro cảm ứng ở trên nút PHANH bên trái khi xe có lắp Nitro. Nút GA nằm bên phải.
- Space / Esc: tạm dừng hoặc tiếp tục. R: chơi lại. Enter: bắt đầu.
- Cảm ứng hỗ trợ giữ nhiều nút đồng thời. Đồng hồ hiển thị km/h, số mô phỏng và thang tốc độ thích ứng với xe.

## Nội dung

- 28 xe có khung, bánh, lực kéo và tốc độ riêng, gồm sáu mẫu Lamborghini thiên về tăng tốc và giữ tốc độ cao trên đường nhựa.
- 10 bản đồ gồm Đồi gãy, Cồn cát, Mặt trăng, Đèo băng, Núi lửa, Rừng sương, Hẻm núi đỏ, Bờ biển, Đường phố và Đường thẳng. Mỗi bản đồ có hai mức Thử thách và Cực hạn.
- Chơi một mình có 3 chế độ. Tự do để chinh phục kỷ lục đường dài. Nước rút yêu cầu cán đích 500 m trong 90 giây. Biểu diễn yêu cầu ghi 500 điểm trong 90 giây từ những cú bay và lần tiếp đất an toàn trên địa hình có dốc.
- 11 nhân vật phong cách khác nhau; 5 nhân vật mới gồm Phi công, Tay trượt tuyết, Thợ mỏ, DJ tai mèo và Bóng đêm. Mở khóa một lần và dùng trên mọi xe. Ngoại hình nhân vật không làm thay đổi chỉ số.
- 12 hạng nâng cấp, mỗi hạng 8 cấp: động cơ, phuộc, bám đường, xăng, truyền động, turbo, phanh, trọng lượng, điều khiển trên không, làm mát Nitro, tầm hút xu và tầm lấy xăng.
- 8 nhóm phụ tùng gồm lốp, phuộc, động cơ, tỷ số truyền, Nitro, bình xăng, tiện ích và khung bảo vệ. Lốp Lunar Mesh và Trail Cross bổ sung lựa chọn cho Mặt trăng, đồi và rừng; Nitro Burst và Nitro Cruise đổi lực đẩy và thời gian dùng; bình dự phòng tự nạp một lần; Nam châm ngọc hút cả ngọc; con quay Gyro tự cân bằng khi đang bay.
- 18 màu sơn, 4 mẫu mâm và 4 mẫu tem hiện trên xe khi chơi. Bản độ lưu riêng theo từng xe.

## Đồ họa và cảm giác lái

- Sơn xe có độ sáng tối, kính phản chiếu, địa hình nhiều chi tiết và ánh sáng có chiều sâu.
- Nhân vật có nét mặt, kính lái, mũ có sọc, áo khoác, găng tay, quần jean và giày. Tay giữ vô lăng, khăn và đầu chuyển động nhẹ khi xe chạy. Thân xe có đường ghép, chốt cửa, gương, nắp xăng, đèn có thấu kính và chi tiết cơ khí riêng cho từng mẫu.
- Bánh xe có gai lốp, chữ hông lốp, phanh đĩa, ốc mâm và bề mặt kim loại. Mẫu lốp/mâm/sơn được dùng chung trong gara và đường đua; bộ ảnh bánh được lưu đệm, chế độ Ưu tiên mượt giảm chi tiết nhỏ.
- Phuộc từng bánh có hành trình riêng, lực nén tăng dần gần hết hành trình và giảm chấn hồi; bánh chịu tải và nhả tải rõ khi lên dốc, bay, tiếp đất.
- Ga nâng đầu, phanh hạ đầu khi bay. Căn xe theo mặt dốc trước khi chạm đất giúp giảm cú giật và giữ đà.
- Camera nhìn trước theo vận tốc, mở góc nhìn khi bay; cú đáp tạo nhịp rung ngắn, bụi/đá vụn, vệt lốp và bóng bám mặt đường. Tôn trọng cài đặt giảm chuyển động của hệ thống.
- Bật âm thanh để nghe tiếng lốp bám đường, gió khi bay và tiếng phuộc/chạm đất thay đổi theo lực va chạm.
- Mép đường vẽ theo pháp tuyến mặt dốc; gai lốp nằm trong vòng va chạm để bánh không trông như xuyên đất. Vật lý giữ bước cố định 240 Hz cho cả thiết bị yếu.
- Tiếng ga được tăng rõ ở dải âm loa điện thoại, tiếng nhặt xu giảm và giới hạn chồng âm. Dùng lại bộ đệm âm thanh; tắt tiếng sẽ ngừng xử lý âm thanh.

## Thiết bị yếu

Trong Cài đặt hoặc màn hình tạm dừng, chọn **Đồ họa → Ưu tiên mượt**. Chế độ này giới hạn vẽ ở 30 FPS, canvas tối đa khoảng 480.000 điểm ảnh, giảm bụi và vệt lốp; mô phỏng va chạm vẫn giữ nguyên. Chế độ Tự động chọn theo phần cứng và tự giảm chi tiết khi máy xử lý chậm. Cân bằng tối đa 30 FPS để chia đều nhịp trên màn hình 60 Hz; Chi tiết cao tối đa 60 FPS. Thân xe và bánh xe được nội suy giữa các bước vật lý để chuyển động đều hơn. Màn hình chính, tạm dừng và gara chỉ đánh thức vòng lặp khi cần vẽ lại; ẩn trang sẽ dừng xử lý hình ảnh và âm thanh, chơi một mình tự tạm dừng.

Dữ liệu bánh xe/tiếp xúc, trạng thái nội suy và âm thanh được tái sử dụng để giảm cấp phát bộ nhớ. Thân Jeep lưu đệm hai lớp theo mật độ điểm ảnh, giữ nhân vật, khăn, phuộc và bánh chuyển động riêng; bộ đệm này giới hạn 8 bộ/6 MiB và được giải phóng khi đổi mức đồ họa. Xe đối thủ ngoài vùng nhìn được bỏ qua khi vẽ. Thanh xăng/Nitro dùng phép biến đổi hình ảnh để giảm tính lại bố cục giao diện. Giới hạn hai canvas chính của chế độ Ưu tiên mượt tương đương khoảng 3,8 MB dữ liệu RGBA, chưa tính bộ đệm thân xe, bánh xe và bộ nhớ trình duyệt/Android. Chưa đo RAM tổng hoặc tốc độ trên điện thoại cấu hình yếu thật.

Đo so sánh cục bộ ngày 10/12/2026 với cùng chuỗi lái Jeep, cùng độ phân giải và 5 lượt đo luân phiên: thời gian vẽ trung vị giảm từ 6,856 xuống 4,846 ms/khung ở Chi tiết cao (~29%), và từ 2,957 xuống 2,791 ms/khung ở Ưu tiên mượt (~6%). Đây là phép đo tải vẽ trên máy thử, không phải mức tăng FPS hay giảm RAM trên mọi thiết bị. Có thể chạy lại bằng `node scripts/benchmark-render.cjs <thư-mục-bản-gốc>`; thư mục bản gốc cần có `renderer.js` và các module đồ họa trước thay đổi. Công cụ chỉ mở máy chủ kiểm tra trên localhost, không được đóng gói vào game.

Bắt đầu với 1.000 xu. Nhặt xu, vượt mốc 100 m, bay xa và lộn vòng để kiếm thêm; nhặt bình xăng đỏ để tiếp đầy. Phụ tùng mua một lần cho từng xe, sau đó đổi lại miễn phí. Thông số gara cập nhật theo cấu hình và địa hình; tốc độ thực còn phụ thuộc lực bám và độ dốc.

Tiến trình cũ tự chuyển: giữ xu, xe, cấp nâng; kỷ lục cũ giữ riêng trong dữ liệu, kỷ lục đường mới tách theo mức khó. Tiến trình lưu bằng localStorage trên thiết bị. Trình duyệt và APK lần đầu có bộ lưu riêng.

## Kiểm tra và đóng gói

- `npm test`: kiểm thử vật lý, độ khó, phụ tùng, chuyển đổi dữ liệu và giao thức đấu trường.
- `npm run check`: kiểm tra cú pháp JavaScript.
- `npm run build`: tạo bộ web tĩnh trong dist/.
- `npm run build:android`: tạo bộ web và chép vào tài nguyên Android.

Xem [ANDROID.md](ANDROID.md) để mở dự án Android Studio và xuất APK. Android khóa ngang hai chiều, toàn màn hình và dùng tài nguyên offline. `build:android` cũng chép giao diện đấu trường, nhưng bản APK mặc định chơi một mình bằng tài nguyên nội bộ; để đua online, mở bản web HTTP/HTTPS trên máy chủ Node/Render. Máy hiện chưa có JDK/Android SDK/Gradle nên chưa biên dịch APK hoặc kiểm thử thiết bị Android thật. Web đã được kiểm tra trong trình duyệt.

## Cấu trúc

- main.js: cuộc đua, điều khiển và điều hướng.
- arena-client.js, arena-ui.js, arena.css: kết nối đấu trường, phòng chờ và bảng xếp hạng.
- server.cjs, arena-server.cjs, render.yaml: máy chủ web, mô phỏng đấu trường qua WebSocket và cấu hình Render Free.
- catalog.js, shop.js: danh mục, dữ liệu lưu và giao dịch.
- `track-cars.js` chứa thông số gốc, giá và màu sơn của sáu mẫu Lamborghini.
- physics.js: đường đua, giảm xóc và chuyển động.
- renderer.js, vehicle-art.js: phong cảnh, xe, sơn/mâm/tem.
- app-platform.js, sw.js, manifest.webmanifest: hướng màn hình, PWA, offline.
- android/: ứng dụng Android WebView dùng tài nguyên nội bộ.
- index.html, styles.css, audio.js: giao diện ngang và âm thanh.
