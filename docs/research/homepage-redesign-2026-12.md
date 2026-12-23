# Nghiên cứu: hướng thiết kế lại trang chủ (2026-12-23)

Phạm vi: trang chủ `frontend/src/app/[locale]/page.tsx` (thế giới "Sơn mài", xem `DESIGN.md` và
`.impeccable/surfaces/frontend-src-app-locale-page-tsx.md`). Mục tiêu: trang chủ đẹp, dễ dùng, và từ nay **dùng dữ
liệu thật** vừa nạp vào DB: 29 địa danh có mô tả và 132 ảnh, 50 nơi lưu trú, 65 quán có 207 ảnh menu, 8 vùng của
Quảng Trị cũ.

## 1. Tóm tắt

- Trang hiện tại mạnh ở cảm xúc: màn mở đầu, bình phong các vùng, chương lịch sử. Nhưng nó **chưa dùng dữ liệu thật**:
  không hiện địa danh, nơi lưu trú hay menu. Phần "Con người" chỉ dùng 4 quán, phần lớn là quán demo.
- Các trang du lịch quốc gia (vietnam.travel, Banff, Lithuania) đều có 4 thứ ta còn thiếu:
  - ô tìm theo vùng / thời gian / sở thích ngay dưới hero;
  - lịch trình mẫu có ghi thời lượng ("2 ngày 1 đêm");
  - nơi lưu trú chia theo loại;
  - khối "trước khi đi" (đi lại, thời tiết, lưu ý).
- Mobile: vietnam.travel dùng thanh tab dưới cùng (Trang chủ, Khám phá, Lập lịch, Đã lưu, Hồ sơ) và một nút trợ lý nổi.
  Hợp với người dùng Việt chủ yếu dùng điện thoại.
- **Khuyến nghị:** giữ khung "Sơn mài", đưa dữ liệu thật vào từng chương (hướng A). Sau đó xây trục **lịch trình mẫu**
  (hướng C) khi có model Itinerary (spec 004).
- Cần quyết sớm: có ẩn 3 vùng Quảng Bình (Phong Nha, Đồng Hới, Vũng Chùa) khỏi trang chủ không. Hiện các vùng này
  vẫn hiện, và có thể được chọn làm ảnh bìa trong ngày, dù chưa có dữ liệu thật nào.

## 2. Đánh giá trang hiện tại

**Mạnh**
- Màn đầu có cá tính (cửa sơn mài, chữ "Quảng Trị" lớn) và có hành động thật (ô tìm quán, link 8 vùng).
- Bình phong ngang trên desktop, khung tài liệu sticky ở chương lịch sử, bản đồ có lọc chủ đề.
- Hiệu năng ổn: Lighthouse mobile khoảng 85; LCP đo trong Chrome thật (CPU chậm 4 lần, 4G chậm) khoảng 0,8s.

**Yếu**
- **Dữ liệu:**
  - Bình phong chỉ ghi "N quán ăn", không cho biết vùng có địa danh nào.
  - Chưa có chỗ nào hiện nơi lưu trú.
  - Ảnh menu thật chưa xuất hiện trên trang chủ.
- **Ảnh:**
  - Ảnh bìa vùng là ảnh Wikimedia tạm, chưa chỉnh màu cho hợp nền sơn mài. Ảnh Mỹ Thủy chỉ 720px.
  - Dữ liệu của bạn có ảnh tốt hơn cho từng địa danh, ví dụ 10 ảnh Cầu Hiền Lương.
- **Lối đi lập kế hoạch:**
  - "Lập lịch trình" hiện chỉ lập được tour ăn uống từ quán đã có giá.
  - Các vùng chỉ có dữ liệu thật (Lao Bảo, Hải Lăng…) hiện chưa lập được lịch trình, vì quán chưa có giá.
- **Mobile:** không có thanh điều hướng dưới cùng; mục lục chương nằm trong menu.
- **Hiệu ứng:** mọi ảnh dùng cùng một kiểu "lau" từ dưới lên. Bề mặt sơn mài mới chỉ là màu phẳng.

## 3. Bài học từ các trang đã xem (2026-12-23)

| Trang | Điều đáng học | Không hợp với mình |
| --- | --- | --- |
| vietnam.travel | Ô tìm 3 trường (vùng, tháng, sở thích) ngay dưới hero; bản đồ vùng tương tác + thẻ vùng có ảnh lớn và 4 ảnh nhỏ; lịch trình mẫu theo tab có thời lượng; khối "Travel Essentials" (visa, đi lại, thời tiết); thanh tab mobile có "Đã lưu" và "Lập lịch"; nút trợ lý nổi | Quá dày đặc, nhiều carousel, banner quảng cáo, popup đăng ký |
| banfflakelouise.com | Khối đầu là "Get Inspired": lọc theo sở thích và thẻ lịch trình có số ngày và số trải nghiệm; "Know before you go" (điều kiện, webcam); lưu trú chia theo loại (khách sạn, cabin, B&B); ảnh cắt riêng cho mobile và desktop | Không có bản đồ; nặng về khuyến mãi theo mùa |
| lithuania.travel | Khẩu hiệu có cảm xúc + một nút; "một đất nước, năm vùng" (rất giống bình phong của mình); dải ảnh toàn khung có ghi nguồn; bảng cài đặt trợ năng (cỡ chữ) | Không có lưu trú, ẩm thực, bản đồ, lịch trình |
| Awwwards, mục Travel | Các trang đạt giải gần đây (Travel Next Level, Lithuania Travel, Banff…) đều đi theo hướng ảnh lớn + kể chuyện; Cook Islands có tour 360° | Danh sách chỉ có tên, mình chưa mở từng trang nên chưa rút được chi tiết |

Không truy cập được: newzealand.com (trả 403) và dulich.quangtri.gov.vn (lỗi chứng chỉ). Hai trang này chưa được
đánh giá.

## 4. Các hướng thiết kế lại

### A. "Sơn mài" có dữ liệu thật (nâng cấp trang hiện tại)
- **Ý tưởng:** giữ màn đầu và nhịp các chương, thay nội dung minh hoạ bằng dữ liệu từ DB.
- **Thay đổi chính:**
  - **Màn đầu:** ô tìm mở rộng thành 2 nút chọn "Đi đâu" (vùng) và "Muốn gì" (Lịch sử, Biển, Thiên nhiên, Ẩm thực,
    Nghỉ đêm). Kết quả mở trang khám phá đã lọc sẵn.
  - **Bình phong:** mỗi tấm thêm "3 địa danh tiêu biểu" (ảnh nhỏ, lấy từ `GET /api/places?area=`) và
    "N nơi lưu trú · N quán".
  - **Chương Ký ức:** dùng ảnh thật của Hiền Lương, Vịnh Mốc, Thành cổ trong dữ liệu của bạn. Ảnh Vịnh Mốc hiện mượn
    ảnh bờ biển, sẽ thay bằng ảnh thật.
  - **Chương Con người:** dùng ảnh menu thật làm dải ảnh cuộn ngang, kiểu "đặc sản qua thực đơn"; mỗi ảnh link tới quán.
  - **Chương mới "Ở đâu":** lưu trú chia theo loại (khách sạn, homestay, nhà nghỉ, resort), mỗi loại vài cơ sở tiêu
    biểu theo vùng.
  - **Khối "Trước khi đi":** đường tới (đã có), mùa đẹp, lưu ý khi viếng nghĩa trang, số điện thoại du lịch tỉnh.
  - **Mobile:** thanh tab dưới cùng (Trang chủ, Khám phá, Bản đồ, Đã lưu, Lịch trình).
- **Hiệu ứng:** mỗi chương một kiểu hiện ảnh riêng (mài, mở cánh, lật trang). Thêm vân sơn mài nhẹ bằng ảnh nền nén.
- **Công sức:** khoảng 4–6 ngày.
- **Rủi ro:** trang dài thêm, cần giữ LCP.

### B. Bản đồ là trang chủ
- **Ý tưởng:** toàn màn hình là bản đồ Quảng Trị cũ, với 3 lớp: địa danh, lưu trú, ăn uống. Bấm điểm nào thì mở
  panel biên tập (ảnh, mô tả, quán và chỗ ở gần đó).
- **Phần kể chuyện:** chuyển sang trang riêng `/cau-chuyen`.
- **Hợp với:** người đã quyết định đi và đang tìm chỗ.
- **Rủi ro:** mất ấn tượng điện ảnh; Leaflet nặng trên mobile (phải tải lười); không có toạ độ thì không hiện được
  (hiện còn 7 địa danh và cơ sở thiếu toạ độ).
- **Công sức:** khoảng 5–7 ngày.

### C. Lịch trình mẫu là trục chính
- **Ý tưởng:** trang chủ dẫn bằng 4 hành trình có thời lượng, mỗi hành trình là một chương:
  - "1 ngày Thành cổ – La Vang"
  - "2 ngày vùng giới tuyến" (Hiền Lương, Vịnh Mốc, Cửa Tùng, Cồn Cỏ)
  - "2 ngày đường 9 – Khe Sanh – Lao Bảo"
  - "1 ngày biển Cửa Việt – Trung Giang"
- **Mỗi ngày** gồm: địa danh, quán ăn, chỗ ngủ, đều lấy từ dữ liệu thật, kèm nút "Lưu lịch trình này".
- **Rủi ro:** cần model Itinerary của spec 004 (hiện chỉ có tour ăn uống); cần biên tập nội dung từng hành trình.
- **Công sức:** khoảng 6–8 ngày, sau khi có 004.
- **Liên quan chatbot:** chatbot RAG (`specs/007-ai-trip-assistant/rag-plan.md`) có thể sinh bản nháp cho các hành
  trình này.

## 5. Khuyến nghị và lộ trình

**Chọn A ngay, chuẩn bị C.**

1. **Làm được ngay (1–2 ngày):**
   - Chọn ảnh tốt nhất trong dữ liệu của bạn cho các vùng mới (Lao Bảo, Hải Lăng, Mỹ Thủy) và chương Ký ức.
   - Thêm "địa danh tiêu biểu" vào từng tấm bình phong: API `GET /api/places` đã có; cần thêm vào `GET /api/home` để
     giữ một lần gọi.
   - Thêm khối "Ở đâu" theo loại lưu trú.
   - Thanh tab dưới cùng trên mobile.
2. **Ngắn hạn (3–4 ngày):**
   - Trang chi tiết địa danh `/dia-danh/[slug]` và trang nơi lưu trú `/luu-tru/[slug]`. Đây là đích bấm của trang chủ;
     chatbot cũng cần chúng làm link nguồn.
   - Dải ảnh menu ở chương Con người.
   - Mỗi chương một kiểu hiện ảnh.
3. **Trung hạn:**
   - Hướng C khi có spec 004.
   - Chatbot (spec 007) gắn vào nút trợ lý nổi.

**Đo lường:** Lighthouse mobile (trung vị 5 lần, giữ ≥ 85, accessibility 100), LCP đo trong Chrome thật ≤ 1,5s, tỉ lệ
bấm từ trang chủ vào địa danh / quán / lưu trú, số lịch trình được tạo hoặc lưu mỗi tuần.

## 6. Câu hỏi cho chủ dự án

1. Ẩn 3 vùng Quảng Bình (Phong Nha, Đồng Hới, Vũng Chùa) khỏi trang chủ cho tới khi có dữ liệu thật?
2. Ẩn dữ liệu demo (quán, đánh giá, tour giả) khi đã có dữ liệu thật?
   - Cái được: chỉ còn dữ liệu thật.
   - Cái mất: bộ lập tour sẽ không chạy cho tới khi quán thật có giá.
3. Ưu tiên lấy giá và giờ mở cửa cho quán thật, để lập lịch trình được với dữ liệu thật?
4. Chọn hướng A (khuyến nghị), B hay C? Có muốn mình làm trước các mục "làm được ngay" không?
5. Ảnh trong `Data/` lấy từ báo và cổng du lịch: có giấy phép dùng trên web công khai không, hay cần chụp lại / mua ảnh?
