# HILL RUSH — Garage Edition

Game đua xe địa hình 2D dành cho màn hình ngang, với gara độ xe riêng.

Trong gara, chọn Tự do, Nước rút 500 m hoặc Biểu diễn. Vuốt hoặc chạm nút mũi tên để xem xe và địa hình. Thanh bên dưới có các mục chọn xe, phụ tùng và nâng cấp. Cửa hàng có 30 xe, 11 nhân vật, 12 hạng nâng cấp và 8 nhóm phụ tùng. Mỗi xe lưu bản độ riêng.

## Chạy game

Dùng Node.js 22 từ bản 22.13 hoặc Node.js 24 trở lên để có SQLite tích hợp. Chạy `npm ci` để cài thư viện WebSocket, sau đó `npm start` và mở http://localhost:3000. Trên điện thoại, xoay ngang để chơi. Khi chơi một mình, xoay dọc sẽ tạm dừng cuộc đua.

## Tạo và nhận mã quà tặng

1. Mở [trang quản trị](https://hoangvu2k7.github.io/admingame1/) và đăng nhập bằng mật khẩu `GIFT_ADMIN_PASSWORD` đã đặt trên Render. Đường dẫn `/admin` trên máy chủ game cũng chuyển tới trang này. Nếu tải lại trang, hãy đăng nhập lại.
2. Nhập số **xu vàng**, **ngọc**, **sơn** hoặc mở **Quà sự kiện** để thêm vé và điểm Giáng sinh. Vàng được cộng vào ví xu sẵn có.
3. Chọn xe, nhân vật, thú cưng hoặc đồ cho từng xe. Có thể lọc theo tên và chọn cả nhóm kết quả. Với phụ tùng, nâng cấp, màu sơn, mâm và tem, chọn **Xe áp dụng**. Bấm **Tặng kèm xe** nếu muốn người nhận mở luôn xe đó. Đồ cấp cho xe còn khóa được lưu sẵn. Mức nâng cấp là cấp đích, tối đa 8. Xe có cấp cao hơn giữ nguyên. Quà không đổi xe, nhân vật hay trang bị đang dùng.
4. Kiểm tra **Gói quà**. Đặt **Tổng lượt nhận** từ 1 đến 100.000 và chọn hạn dùng theo giờ trên máy quản trị nếu cần. Mặc định mã có 1 lượt và không hết hạn. Bấm **Tạo mã quà tặng → Sao chép mã**. Gửi cho người chơi mã cùng địa chỉ game sử dụng máy chủ đó. Địa chỉ `localhost` chỉ dùng trên máy đang chạy game.
5. Người chơi mở [gara](https://game1-sc1g.onrender.com/), bấm **Nhập mã** ở góc dưới bên trái, dán mã rồi bấm **Nhận quà**. Có thể bỏ dấu gạch nối hoặc nhập chữ thường. Bấm **Dùng xe này** để chọn ngay xe trong hình hoặc vào **Chọn xe → Tất cả xe** để xem các xe khác. Món đã sở hữu không được đổi ra xu. Vé tặng nằm ngoài giới hạn 5 vé tự hồi và dùng sau vé thường. Điểm Giáng sinh tính theo mùa của game.
6. Vào **Mã đã tạo** để xem lượt nhận, sao chép lại hoặc thu hồi mã. Bấm **Làm mới** để cập nhật. Thu hồi chỉ chặn lượt nhận mới. Nếu kết nối bị ngắt lúc tạo, kiểm tra danh sách này trước khi tạo lại. Nếu kết nối bị ngắt lúc nhận, nhập lại chính mã đó trên trình duyệt cũ để hoàn tất.

**Giới hạn theo hồ sơ.** Game chưa có tài khoản. Lượt nhận được kiểm tra trên máy chủ theo mã và hồ sơ ngẫu nhiên lưu trong trình duyệt. Mỗi hồ sơ nhận mỗi mã một lần. Đổi trình duyệt, địa chỉ game hoặc xóa dữ liệu có thể tạo hồ sơ mới. Tổng lượt vẫn áp dụng trên toàn máy chủ. Nếu tặng riêng, hãy tạo mã 1 lượt cho từng người. Tiến trình và quà đã nhận nằm trong `localStorage` của từng bản game. Không xóa dữ liệu trang khi đang chờ nhận quà.

### Thử trên máy cá nhân

Đặt repo [admingame1](https://github.com/hoangvu2k7/admingame1) cạnh thư mục game. Khởi động lại `npm start` rồi mở [quản trị cục bộ](http://localhost:3000/admin) và [game cục bộ](http://localhost:3000/). Máy chủ đọc giao diện từ `../admingame1/docs` và tạo mật khẩu trong `.gift-data/admin-password.txt` nếu chưa đặt `GIFT_ADMIN_PASSWORD`. Giữ riêng tệp này. Nếu thiếu repo giao diện, liên kết quản trị sẽ mở trang online.

### Lưu mã khi chạy online

- Máy chủ mặc định ghi mã và lịch sử vào `.gift-data/codes.sqlite`. Có thể đặt `GIFT_DATA_DIR` trỏ đến thư mục lưu bền vững. Khi sao lưu tệp SQLite, dừng máy chủ trước. Giữ thư mục này ngoài Git và ngoài gói web.
- Khi chạy với `NODE_ENV=production`, đặt `GIFT_ADMIN_PASSWORD` trên máy chủ. Thiếu biến này thì trang quản trị không cho đăng nhập. Dùng HTTPS khi mở game qua Internet. Phiên quản trị kết thúc sau 4 giờ, khi đăng xuất hoặc khi khởi động lại máy chủ.
- Trên máy chủ dùng đĩa tạm như Render Free, hãy đặt **cả hai** biến `GIFT_TURSO_URL` và `GIFT_TURSO_TOKEN` trước khi phát mã. Dùng địa chỉ cơ sở dữ liệu Turso hỗ trợ HTTP pipeline, cùng token có quyền tạo bảng và đọc ghi. Dịch vụ tự tạo bảng `gift_codes` và `gift_claims`. Khi cấu hình Turso, máy chủ chỉ dùng cơ sở dữ liệu đó. Đổi nơi lưu không tự chuyển mã cũ. Đĩa tạm có thể mất cả mã và lượt nhận khi dịch vụ ngủ, khởi động hoặc triển khai lại.
- Trên Render, API quản trị mặc định cho phép origin `https://hoangvu2k7.github.io`. Đặt `GIFT_ADMIN_ORIGIN` nếu dùng tên miền HTTPS khác, bỏ phần đường dẫn. Máy chủ vẫn yêu cầu đăng nhập. Trang quản trị trên Pages chỉ giữ phiên trong bộ nhớ của tab.
- Bản game chạy trên Node tự dùng API cùng máy chủ. Với bản web tĩnh hoặc Android, đặt `GIFT_SERVER_URL` bằng địa chỉ HTTPS gốc của máy chủ Node trước khi đóng gói. Chỉ địa chỉ này được công khai. Không đưa mật khẩu, token hoặc tệp cơ sở dữ liệu vào bản game.

## Chạy thử trên đường nhựa

Chọn **Địa hình → Đường thẳng** để chạy trên mặt đường phẳng suốt chặng ở cả hai mức khó. Biển bên đường đánh dấu mỗi 100 m. Trong **Đấu trường**, bản đồ này gợi ý cự ly **1.000 m**. Bạn có thể đổi cự ly từ 50 đến 10.000 m. Khi chơi một mình, chọn **Tự do** để thử tốc độ tối đa hoặc **Nước rút** để tính thành tích 500 m.

Chọn **Địa hình → Đường phố** và **Tự do**. Đoạn đường nhựa đầu tiên dài 500 m, bằng phẳng ở cả hai mức khó, có biển báo mỗi 100 m. Đồng hồ bắt đầu khi bạn nhấn ga lần đầu. Khi xe qua mốc 500 m, bảng thử xe giữ lại thời gian và tốc độ tại mốc để bạn so sánh các bản độ. Bạn có thể tiếp tục chạy qua các cầu vượt hoặc bấm **R** để thử lại.

Chọn **Nước rút** để kết thúc lượt đua ngay tại vạch đích 500 m. Nếu đua cùng bạn bè, chọn **Đường phố** khi tạo phòng để game gợi ý cự ly 500 m. Bạn vẫn có thể nhập cự ly khác.

## Expedition 1000

Xe số 30 là SUV địa hình bốn cửa màu xanh ô liu, mâm beadlock, bánh dự phòng, giá nóc chở đồ, đèn LED, ống thở và cản thép. Xe có AWD, phuộc dài và hệ thống tự cân bằng chống lật và bốc đầu khi tăng tốc, hỗ trợ tiếp đất theo dốc. Bản gốc chạy **500 m từ lúc đứng yên trong 3 giây** trên **Đường thẳng** hoặc 500 m đầu **Đường phố**, không cần Nitro; cả hai bánh giữ tiếp xúc với mặt đường trong bài thử tăng tốc. Tốc độ tối đa nguyên bản là **1.000 km/h**.

Khi lắp Nitro, giữ **GA + Nitro** kể cả khi xe đã đạt tốc độ tối đa bình thường để tăng tiếp, tới **1.200 km/h** với xe nguyên bản. Nhả Nitro hoặc dùng hết bình sẽ giảm tốc dần về tốc độ thường. Xe đã mở khóa và bản độ cũ tiếp tục dùng được; tên mới là Expedition 1000.

Vào **Chọn xe → Tất cả xe → trang 8** để mua với giá **10.000.000 xu vàng + 20.000 ngọc**, bằng Formula Rossa. Xe dùng được khi chơi một mình và trong phòng **Xe gara**. Trang quản trị cũng có thể tặng xe bằng mã quà.

## Formula Rossa

Xe số 29 chuyên đua đường nhựa. Bản gốc tăng từ 0 lên 100 km/h trong 2,2 giây và đạt 400 km/h trên **Đường thẳng** khi giữ ga, nhanh nhất nhóm xe đường nhựa. Xe dùng được trong chế độ chơi đơn và phòng **Xe gara**.

Vào **Chọn xe → Tất cả xe → trang 8** để mua với giá **10.000.000 xu vàng và 20.000 ngọc**. Nếu thiếu một trong hai, game giữ nguyên cả hai số dư. Để tặng xe miễn phí, chọn **Tạo mã → Xe → Formula Rossa** trong trang quản trị. Người chơi nhập mã trong gara và chọn **Dùng xe này**.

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

Repo có sẵn `render.yaml` để tạo một **Web Service** Node trên gói **Free**. Dịch vụ này chạy game, đấu trường và API quà tặng. Blueprint tạo biến `GIFT_ADMIN_PASSWORD` cho dịch vụ mới. Với dịch vụ đã có, kiểm tra biến này trong **Environment** trên Render trước khi đăng nhập. Xem mục lưu mã khi chạy online trước khi phát mã.

1. Đẩy mã nguồn và `package-lock.json` lên repo GitHub của bạn.
2. Trong Render, chọn **New → Blueprint**, kết nối repo, chọn nhánh chứa mã và áp dụng `render.yaml`. Kiểm tra dịch vụ sử dụng gói **Free** trước khi tạo.
3. Chờ triển khai xong rồi mở URL `https://<tên-dịch-vụ>.onrender.com`. Gửi cùng URL hoặc liên kết phòng cho bạn bè.

Nếu tạo thủ công bằng **New → Web Service**, chọn Node, gói Free, **Build Command** `npm ci`, **Start Command** `npm start`, **Health Check Path** `/healthz` và biến môi trường `NODE_VERSION=22`. Máy chủ tự đọc `PORT` do Render cấp và lắng nghe trên `0.0.0.0`; không đặt cổng cố định. Chỉ chạy một instance để người chơi cùng thấy các phòng trong bộ nhớ.

Render Free thường ngủ sau khoảng 15 phút không có lưu lượng; lần mở lại có thể mất khoảng một phút hoặc hơn. Hãy chờ game tải xong trước khi tạo phòng. Phòng cũ mất khi dịch vụ ngủ hoặc khởi động lại. Gói miễn phí phù hợp nhóm bạn nhỏ; giới hạn của Render vẫn áp dụng.

## Chơi trên GitHub Pages

Địa chỉ phát hành của repo này: https://hoangvu2k7.github.io/game1/.

Trong **Settings → Pages → Build and deployment → Source**, chọn **GitHub Actions**. Workflow `.github/workflows/deploy-pages.yml` tự kiểm tra JavaScript, chạy kiểm thử, tạo `dist/` và phát hành game sau mỗi lần cập nhật nhánh `main`. Có thể chạy lại từ **Actions → Build and deploy Hill Rush → Run workflow**.

GitHub Pages phục vụ bản web tĩnh ở đường dẫn `/game1/`. Workflow mặc định kết nối với `https://game1-sc1g.onrender.com` để nhận mã. Muốn đổi máy chủ, đặt biến **Settings → Secrets and variables → Actions → Variables → GIFT_SERVER_URL** trong repo, cập nhật URL tương ứng trong repo quản trị rồi chạy lại workflow. Để đấu trường hoạt động, mở bản game trên máy chủ Node.

## Điều khiển

- → / D / W: ga, ngẩng đầu xe khi bay.
- ← / A / S: phanh/lùi, hạ đầu xe khi bay.
- N / Shift trái: giữ cùng ga để dùng nitro sau khi lắp Nitro Kit. Bình tự hồi khi nhả.
- Nút Nitro cảm ứng ở trên nút PHANH bên trái khi xe có lắp Nitro. Nút GA nằm bên phải.
- Space / Esc: tạm dừng hoặc tiếp tục. R: chơi lại. Enter: bắt đầu.
- Cảm ứng hỗ trợ giữ nhiều nút đồng thời. Đồng hồ hiển thị km/h, số mô phỏng và thang tốc độ thích ứng với xe.

## Nội dung

- 30 xe có khung, bánh, lực kéo và tốc độ riêng, gồm Expedition 1000 địa hình, Formula Rossa và sáu mẫu Lamborghini chuyên chạy đường nhựa.
- 10 bản đồ gồm Đồi gãy, Cồn cát, Mặt trăng, Đèo băng, Núi lửa, Rừng sương, Hẻm núi đỏ, Bờ biển, Đường phố và Đường thẳng. Mỗi bản đồ có hai mức Thử thách và Cực hạn.
- Chơi một mình có 3 chế độ. Tự do để chinh phục kỷ lục đường dài. Nước rút yêu cầu cán đích 500 m trong 90 giây. Biểu diễn yêu cầu ghi 500 điểm trong 90 giây từ những cú bay và lần tiếp đất an toàn trên địa hình có dốc.
- 11 nhân vật phong cách khác nhau; 5 nhân vật mới gồm Phi công, Tay trượt tuyết, Thợ mỏ, DJ tai mèo và Bóng đêm. Mở khóa một lần và dùng trên mọi xe. Ngoại hình nhân vật không làm thay đổi chỉ số.
- 12 hạng nâng cấp, mỗi hạng 8 cấp: động cơ, phuộc, bám đường, xăng, truyền động, turbo, phanh, trọng lượng, điều khiển trên không, làm mát Nitro, tầm hút xu và tầm lấy xăng.
- 8 nhóm phụ tùng gồm lốp, phuộc, động cơ, tỷ số truyền, Nitro, bình xăng, tiện ích và khung bảo vệ. Lốp Lunar Mesh và Trail Cross bổ sung lựa chọn cho Mặt trăng, đồi và rừng; Nitro Burst và Nitro Cruise đổi lực đẩy và thời gian dùng; bình dự phòng tự nạp một lần; Nam châm ngọc hút cả ngọc; con quay Gyro tự cân bằng khi đang bay.
- 20 màu sơn, 4 mẫu mâm và 4 mẫu tem hiện trên xe khi chơi. Bản độ lưu riêng theo từng xe.

## Đồ họa và cảm giác lái

- Khi giữ ga, pô backfire chỉ nổ lớn, trầm và phụt lửa lớn lúc lên số hoặc gần hết công suất động cơ. Nhả ga sau khi kéo ga tạo chuỗi nổ vừa theo tốc độ thực của xe: chạy càng nhanh thì nổ càng dồn, chậm dần thì nổ thưa dần; đạp ga lại hoặc gần dừng thì ngắt chuỗi nhả ga. Hiệu ứng bám theo xe đang xem trong đấu trường, không áp dụng cho động cơ điện hoặc xe hết xăng.
- Sơn xe có độ sáng tối, kính phản chiếu, địa hình nhiều chi tiết và ánh sáng có chiều sâu.
- Nhân vật có nét mặt, kính lái, mũ có sọc, áo khoác, găng tay, quần jean và giày. Tay giữ vô lăng, khăn và đầu chuyển động nhẹ khi xe chạy. Thân xe có đường ghép, chốt cửa, gương, nắp xăng, đèn có thấu kính và chi tiết cơ khí riêng cho từng mẫu.
- Bánh xe có gai lốp, chữ hông lốp, phanh đĩa, ốc mâm và bề mặt kim loại. Mẫu lốp/mâm/sơn được dùng chung trong gara và đường đua; bộ ảnh bánh được lưu đệm, chế độ Ưu tiên mượt giảm chi tiết nhỏ.
- Phuộc từng bánh có hành trình riêng, lực nén tăng dần gần hết hành trình và giảm chấn hồi; bánh chịu tải và nhả tải rõ khi lên dốc, bay, tiếp đất.
- Ga nâng đầu, phanh hạ đầu khi bay. Căn xe theo mặt dốc trước khi chạm đất giúp giảm cú giật và giữ đà.
- Camera nhìn trước theo vận tốc, mở góc nhìn khi bay; cú đáp tạo nhịp rung ngắn, bụi/đá vụn, vệt lốp và bóng bám mặt đường. Tôn trọng cài đặt giảm chuyển động của hệ thống.
- Bật âm thanh để nghe tiếng lốp bám đường, gió khi bay và tiếng phuộc/chạm đất thay đổi theo lực va chạm.
- Xe dùng động cơ đốt trong hoặc hybrid phụt lửa kèm tiếng nổ ở pô khi nhả ga sau lúc tăng tốc hoặc giữ ga gần hết tua. Nhả ga ở tua cao có thể nghe hai tiếng liên tiếp. Bấm biểu tượng loa ở gara để bật tiếng. Hiệu ứng không cần Nitro.
- Mép đường vẽ theo pháp tuyến mặt dốc; gai lốp nằm trong vòng va chạm để bánh không trông như xuyên đất. Vật lý giữ bước cố định 240 Hz cho cả thiết bị yếu.
- Tiếng ga được tăng rõ ở dải âm loa điện thoại, tiếng nhặt xu giảm và giới hạn chồng âm. Dùng lại bộ đệm âm thanh; tắt tiếng sẽ ngừng xử lý âm thanh.

## Thiết bị yếu

Trong Cài đặt hoặc màn hình tạm dừng, chọn **Đồ họa → Ưu tiên mượt**. Chế độ này giới hạn vẽ ở 30 FPS, canvas tối đa khoảng 480.000 điểm ảnh, giảm bụi và vệt lốp; mô phỏng va chạm vẫn giữ nguyên. Chế độ Tự động chọn theo phần cứng và tự giảm chi tiết khi máy xử lý chậm. Cân bằng tối đa 30 FPS để chia đều nhịp trên màn hình 60 Hz; Chi tiết cao tối đa 60 FPS. Thân xe và bánh xe được nội suy giữa các bước vật lý để chuyển động đều hơn. Màn hình chính, tạm dừng và gara chỉ đánh thức vòng lặp khi cần vẽ lại; ẩn trang sẽ dừng xử lý hình ảnh và âm thanh, chơi một mình tự tạm dừng.

Dữ liệu bánh xe/tiếp xúc, trạng thái nội suy và âm thanh được tái sử dụng để giảm cấp phát bộ nhớ. Thân Jeep lưu đệm hai lớp theo mật độ điểm ảnh, giữ nhân vật, khăn, phuộc và bánh chuyển động riêng; bộ đệm này giới hạn 8 bộ/6 MiB và được giải phóng khi đổi mức đồ họa. Xe đối thủ ngoài vùng nhìn được bỏ qua khi vẽ. Thanh xăng/Nitro dùng phép biến đổi hình ảnh để giảm tính lại bố cục giao diện. Giới hạn hai canvas chính của chế độ Ưu tiên mượt tương đương khoảng 3,8 MB dữ liệu RGBA, chưa tính bộ đệm thân xe, bánh xe và bộ nhớ trình duyệt/Android. Chưa đo RAM tổng hoặc tốc độ trên điện thoại cấu hình yếu thật.

Đo so sánh cục bộ ngày 10/12/2026 với cùng chuỗi lái Jeep, cùng độ phân giải và 5 lượt đo luân phiên: thời gian vẽ trung vị giảm từ 6,856 xuống 4,846 ms/khung ở Chi tiết cao (~29%), và từ 2,957 xuống 2,791 ms/khung ở Ưu tiên mượt (~6%). Đây là phép đo tải vẽ trên máy thử, không phải mức tăng FPS hay giảm RAM trên mọi thiết bị. Có thể chạy lại bằng `node scripts/benchmark-render.cjs <thư-mục-bản-gốc>`; thư mục bản gốc cần có `renderer.js` và các module đồ họa trước thay đổi. Công cụ chỉ mở máy chủ kiểm tra trên localhost, không được đóng gói vào game.

Bắt đầu với 1.000 xu. Nhặt xu, vượt mốc 100 m, bay xa và lộn vòng để kiếm thêm; nhặt bình xăng đỏ để tiếp đầy. Phụ tùng mua một lần cho từng xe, sau đó đổi lại miễn phí. Thông số gara cập nhật theo cấu hình và địa hình; tốc độ thực còn phụ thuộc lực bám và độ dốc.

Tiến trình cũ tự chuyển: giữ xu, xe, cấp nâng; kỷ lục cũ giữ riêng trong dữ liệu, kỷ lục đường mới tách theo mức khó. Tiến trình lưu bằng localStorage trên thiết bị. Trình duyệt và APK lần đầu có bộ lưu riêng.

## Kiểm tra và đóng gói

- `npm test` kiểm thử vật lý, độ khó, phụ tùng, dữ liệu lưu, mã quà tặng, đóng gói và đấu trường.
- `npm run check`: kiểm tra cú pháp JavaScript.
- `npm run build`: tạo bộ web tĩnh trong dist/.
- `npm run build:android`: tạo bộ web và chép vào tài nguyên Android.

Xem [ANDROID.md](ANDROID.md) để mở dự án Android Studio và xuất APK. Android khóa ngang hai chiều, toàn màn hình và dùng tài nguyên offline. `build:android` cũng chép giao diện đấu trường, nhưng bản APK mặc định chơi một mình bằng tài nguyên nội bộ; để đua online, mở bản web HTTP/HTTPS trên máy chủ Node/Render. Máy hiện chưa có JDK/Android SDK/Gradle nên chưa biên dịch APK hoặc kiểm thử thiết bị Android thật. Web đã được kiểm tra trong trình duyệt.

## Cấu trúc

- main.js: cuộc đua, điều khiển và điều hướng.
- `gifts.js`, `gift-ui.js` và `gifts.css` quản lý danh mục quà, màn hình nhập mã và ghi quà vào gara.
- Giao diện tạo và quản lý mã nằm trong [repo quản trị](https://github.com/hoangvu2k7/admingame1). Đồng bộ danh mục sau khi thay đổi vật phẩm bằng script `scripts/sync-game.mjs` của repo đó.
- `gift-server.mjs` và `gift-store.mjs` kiểm tra quyền quản trị, phát mã và lưu lượt nhận trên máy chủ.
- arena-client.js, arena-ui.js, arena.css: kết nối đấu trường, phòng chờ và bảng xếp hạng.
- server.cjs, arena-server.cjs, render.yaml: máy chủ web, mô phỏng đấu trường qua WebSocket và cấu hình Render Free.
- catalog.js, shop.js: danh mục, dữ liệu lưu và giao dịch.
- `track-cars.js` chứa thông số gốc, giá và màu sơn của Formula Rossa và sáu mẫu Lamborghini.
- physics.js: đường đua, giảm xóc và chuyển động.
- renderer.js, vehicle-art.js: phong cảnh, xe, sơn/mâm/tem.
- app-platform.js, sw.js, manifest.webmanifest: hướng màn hình, PWA, offline.
- android/: ứng dụng Android WebView dùng tài nguyên nội bộ.
- index.html, styles.css, audio.js: giao diện ngang và âm thanh.
