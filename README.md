# cn-da23tta-nguyenthinhuquynh-travelai-nodejs
# Vĩnh Long TravelAI – Hệ thống gợi ý lịch trình du lịch hóa cá nhân 

Đồ án chuyên ngành, Khoa Công nghệ Thông tin, Trường Kỹ thuật và Công nghệ, Đại học Trà Vinh.

| | |
|---|---|
| **Sinh viên** | Nguyễn Thị Như Quỳnh |
| **MSSV** | 110123041 |
| **Lớp** | DA23TTA |
| **Giảng viên hướng dẫn** | ThS. Phan Thị Phương Nam |

## 1. Giới thiệu

Khi đi du lịch tự túc, thông tin thường rời rạc, khó sắp xếp lịch trình và các gợi ý còn đại trà. Ứng dụng web này gợi ý lịch trình tại tỉnh Vĩnh Long theo **sở thích, ngân sách và thời gian** của từng người, rồi sắp xếp thứ tự di chuyển hợp lý.

## 2. Chức năng đã thực hiện

- Đăng ký, đăng nhập, đổi mật khẩu, đổi ảnh đại diện.
- Khảo sát nhu cầu: sở thích (Tâm linh, Sinh thái, Check-in, Ẩm thực, Văn hóa), ngân sách, thời gian, điểm xuất phát.
- Gợi ý địa điểm tham quan, quán ăn và nơi lưu trú.
- Tính quãng đường theo mạng đường bộ ngoại tuyến.
- Chia lịch trình theo ngày, sắp xếp thứ tự tham quan, chèn bữa ăn.
- Hiển thị lịch trình trên bản đồ, kèm chi phí và chi tiết địa điểm.
- Lưu, xem lại, đổi tên và xóa lịch trình.

## 3. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Giao diện | HTML, Tailwind CSS, JavaScript, Leaflet 1.9.4 |
| Máy chủ | Node.js, Express 5, Mongoose 9 |
| Cơ sở dữ liệu | MongoDB |
| Bản đồ, địa chỉ | OpenStreetMap, Photon, Nominatim |

## 4. Phương pháp gợi ý

1. **Lọc theo nội dung:** đo độ tương đồng Cosine giữa sở thích người dùng và loại hình của địa điểm.
2. **Tính điểm ưu tiên:** `Điểm = 0,65 × S + 0,25 × R + 0,10 × D` (S: hợp sở thích, R: đánh giá, D: độ gần điểm xuất phát).
3. **Tìm đường:** thuật toán Dijkstra trên mạng đường bộ OpenStreetMap.
4. **Sắp xếp lịch trình:** chia theo ngày, sau đó tối ưu thứ tự bằng láng giềng gần nhất và thuật toán di truyền.

## 5. Cơ sở dữ liệu

Cơ sở dữ liệu `HeThongGoiY` gồm 5 collection:

| Collection | Nội dung |
|---|---|
| `nguoi_dung` | Tài khoản người dùng |
| `attractions` | Địa điểm tham quan |
| `meal_places` | Quán ăn |
| `accommodations` | Nơi lưu trú |
| `lich_trinh_du_lich` | Lịch trình đã lưu |

## 6. Cấu trúc thư mục

```
├── backend/            # Máy chủ API
│   ├── config/         # Kết nối MongoDB
│   ├── controllers/    # Xử lý yêu cầu
│   ├── middleware/     # Kiểm tra phiên đăng nhập
│   ├── models/         # Mô hình dữ liệu
│   ├── routes/         # Định tuyến API
│   ├── scripts/        # Nạp dữ liệu
│   ├── services/       # Nghiệp vụ
│   └── server.js
├── frontend/           # Giao diện web
│   ├── js/             # Gợi ý, tìm đường, bản đồ
│   ├── public/         # Hình ảnh, dữ liệu mạng đường
│   ├── auth.html
│   └── index.html
├── docs/images/        # Ảnh minh họa cho README
└── *.csv               # Dữ liệu nguồn để nạp vào MongoDB
```

## 7. Hướng dẫn cài đặt và chạy

### 7.1. Yêu cầu

- [Node.js](https://nodejs.org) từ bản 20.19 trở lên
- [MongoDB Community Server](https://www.mongodb.com/try/download/community), chạy ở cổng 27017
- [Git](https://git-scm.com)
- Kết nối Internet (bản đồ, thư viện giao diện và tìm địa chỉ)

### 7.2. Tải mã nguồn

```bash
git clone https://github.com/<ten-tai-khoan>/cn-da23tta-nguyenthinhuquynh-travelai-nodejs.git
cd cn-da23tta-nguyenthinhuquynh-travelai-nodejs
```

### 7.3. Cài thư viện và nạp dữ liệu

```bash
cd backend
npm install
npm run seed
```


### 7.4. Chạy máy chủ

```bash
node server.js
```

### 7.5. Chạy giao diện

Mở cửa sổ dòng lệnh thứ hai tại thư mục gốc:

```bash
npx http-server frontend -p 5500
```

Truy cập `http://localhost:5500/auth.html`, đăng ký tài khoản và đăng nhập.

> Không mở file HTML bằng cách nhấp đúp, vì trình duyệt sẽ không tải được dữ liệu mạng đường.

## 8. Cách sử dụng

1. Đăng ký hoặc đăng nhập.
2. Nhập sở thích, ngân sách, thời gian và điểm xuất phát.
3. Tạo lịch trình, xem trên bản đồ và theo từng ngày.
4. Lưu lịch trình để xem lại.

## 9. Hạn chế và hướng phát triển

- Mở rộng dữ liệu và xây dựng trang quản trị.
- Bổ sung dữ liệu phà, đò cho các cồn, cù lao.
- Kết hợp nhiều phương pháp gợi ý.
- Tính tốc độ theo loại đường và tình hình giao thông.
- Cập nhật thời tiết, giờ mở cửa, giá theo thời gian thực.
- Cải thiện hiệu năng, so sánh thuật toán, khảo sát người dùng.
- Xuất và chia sẻ lịch trình, ứng dụng di động, đặt dịch vụ.
