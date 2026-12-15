# Đưa sơ đồ lớp vào Visual Paradigm CE 17.1

Visual Paradigm không đọc được TypeScript, nên thư mục `java_vp_mau/` chứa **bản Java tương ứng 1‑1** với 19 lớp thực thể trong
`backend/src/models/*.ts`, viết đúng theo mẫu của cô:

- thuộc tính `protected` (hiện là `#` trên sơ đồ), tên và thứ tự giống hệt lớp TypeScript;
- khoá ngoại là **thuộc tính đối tượng** (ví dụ `# familyMember: FamilyMember`), không có `familyMemberId`;
- đúng 2 phương thức khởi tạo: `+ Lop()` và `+ Lop(tất cả thuộc tính trừ id)`;
- phía "1" của quan hệ **không có** thuộc tính `List<…>`, giống mẫu Inventory – Product.
  (`List<String>`, `List<Integer>`… còn lại là cột mảng thật trong CSDL, không phải quan hệ.)

Cả 19 file đã được biên dịch thử bằng `javac` (JDK 21) và không có lỗi.

## Cách 1: Instant Reverse (cần bản Standard trở lên hoặc bản dùng thử Enterprise)

Bản Community **không có** Instant Reverse. Để chuyển sang bản dùng thử: mở VP bằng *Run as administrator*,
vào Tools › Code › Instant Reverse, chọn *Yes (Evaluate Visual Paradigm Enterprise)* và nhập email lấy mã dùng thử.

1. Mở Visual Paradigm → **Project › New** (tạo dự án mới, ví dụ `FamilyHealth`).
2. **Tools › Code › Instant Reverse...**
3. Ở **Language** chọn **Java**.
4. Bấm **Add Source Folder...** và chọn thư mục
   `family-health-assistant\diagrams\visual-paradigm\java_vp_mau`.
   **Bỏ tick** *Reverse source on demand*.
5. Bấm **OK**. Ở bảng *Instant Reverse Form Diagram*: tick `<default package>` (đủ 19 lớp);
   tab *Presentation Options* tick **Show operation signatures** (nếu không, hàm khởi tạo đầy đủ chỉ hiện `Lop()`).
6. Nếu VP hỏi *"Reverse to new class diagram?"*, chọn **Yes**: VP tự vẽ sơ đồ.
   Nếu không hỏi: tạo **Diagram › New › Class Diagram**, rồi kéo cả 19 lớp từ Model Explorer thả vào sơ đồ.
   VP tự nối các quan hệ, vì kiểu thuộc tính là lớp khác.
7. Trên sơ đồ, bấm chuột phải lên nền → **Layout › Auto Layout** (hoặc **Hierarchic**) để xếp lại.
8. Đừng bấm *Show as Association End* trên thuộc tính: theo mẫu của cô phải giữ dòng `# product: Product` trong lớp **và** có đường quan hệ.
9. Quan hệ n‑n VaccineScheduleCatalog – VaccineDiseaseInfo không có thuộc tính trong lớp nên VP không tự vẽ:
   dùng công cụ **Association** nối 2 lớp, đặt bội số `0..*` ở cả hai đầu.

Sau khi nhập, đặt lại bội số trên mỗi đường quan hệ
(chuột phải đầu mút → **Multiplicity**), lấy theo bảng `doi_chieu_lop_bang.md` hoặc theo file `so_do_lop_theo_mau.drawio`:

- đầu phía lớp được tham chiếu: `1` (cột FK có NOT NULL) hoặc `0..1` (cột FK cho phép NULL);
- đầu phía lớp chứa FK: `0..*`.

> Phương thức `toJSON()`, `fromRow()`, `toDetailJSON()` và các hàm truy vấn CSDL **không** có trong bản Java,
> vì sơ đồ theo mẫu chỉ vẽ thuộc tính và hàm khởi tạo. Code TypeScript vẫn giữ các hàm đó để ứng dụng chạy.

## Cách 2: Sơ đồ draw.io có sẵn (để sửa nhanh hoặc dán vào báo cáo)

- `so_do_lop_theo_mau.drawio`: sơ đồ lớp theo mẫu (thuộc tính `#`, 2 hàm khởi tạo, tên vai trò và bội số trên mỗi quan hệ).
- `so_do_csdl_theo_mau.drawio`: sơ đồ CSDL (PK/FK, tên cột snake_case, kiểu dữ liệu, chân chim 1 — 0..*),
  gồm 19 bảng và bảng nối `vaccine_schedule_catalog_diseases`.

Mở bằng https://app.diagrams.net (File › Open from › Device), hoặc bằng extension draw.io trong VS Code.

## Sơ đồ CSDL trong Visual Paradigm

- `database_schema.sql` là lược đồ lấy trực tiếp từ PostgreSQL đang chạy (khớp `backend/src/config/db.ts`).
- Bản Community có thể không có chức năng nhập DDL hoặc Reverse Database
  (thường là **Tools › DB**; nếu menu bị khoá thì bản CE không hỗ trợ).
- Nếu không có: tạo **Entity Relationship Diagram** và vẽ theo `so_do_csdl_theo_mau.drawio`,
  hoặc dùng luôn hình draw.io trong báo cáo.

## Các file trong thư mục này

| File | Nội dung |
|---|---|
| `java_vp_mau/*.java` | 19 lớp Java để Instant Reverse vào VP |
| `so_do_lop_theo_mau.drawio` | Sơ đồ lớp theo mẫu của cô |
| `so_do_csdl_theo_mau.drawio` | Sơ đồ CSDL theo mẫu của cô |
| `database_schema.sql` | DDL của 20 bảng (lấy từ CSDL thật) |
| `doi_chieu_lop_bang.md` | Bảng đối chiếu từng thuộc tính ↔ cột, dùng cho báo cáo |
