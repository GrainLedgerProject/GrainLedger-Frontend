# Báo cáo chi tiết 4 Workflow thao tác Web — Report 6 (Software User Guides)

- **Nguồn tài liệu:** `SWP490_FA26SE272_R2_Report6_SoftwareUserGuides.docx` (*CAPSTONE PROJECT REPORT — Report 6 – Software User Guides, FPT University, HCM, November 2026*, gồm 56 ảnh chụp/sơ đồ minh họa).
- **Ngày xuất báo cáo Markdown:** 2026-12-21.

---

## 0. Thông tin chung & Môi trường vận hành

### Lịch sử cập nhật tài liệu gốc
| Ngày | Loại | Phụ trách | Nội dung |
| :--- | :---: | :--- | :--- |
| 02/12/2026 | A | Hữu Bằng | System Requirement, Workflow 2 – Receive and Process Rice Lots |
| 03/12/2026 | A | Phạm Đình Khôi | Workflow 1 (Field Capture) & Workflow 3 (Export Orders and Container Execution) |
| 03/12/2026 | A | Hồng Phúc | Workflow 4 – Bidirectional Traceability |
| 04/12/2026 | A | Phạm Đình Khôi | Bổ sung mục 2.2.2 → 2.2.8 (Hướng dẫn cài đặt & xử lý sự cố) |

### Gói bàn giao & Repo
- **Tài liệu (II.1):** Report 1–5, `UnitTest.xlsx`, `TestReport.xlsx`, `Report6_Software User Guide`, Final Report Document (`TBD`).
- **Source code:**
  - Backend: `https://github.com/GrainLedgerProject/GrainLedger` (nhánh `dev`)
  - Frontend: `https://github.com/GrainLedgerProject/GrainLedger-Frontend` (nhánh `dev`, thư mục chạy: `web/grainledger` — **không** chạy `apps/web` trong repo backend)

### Yêu cầu môi trường & khởi chạy local (Mục 2.1 – 2.2.7)
- **Trình duyệt:** Trình duyệt hiện đại bật JavaScript, cookies, `localStorage` và `IndexedDB`. Phải tải dữ liệu danh mục khi đang online trước khi dùng offline; không xóa dữ liệu trang web khi còn bản ghi chưa đồng bộ.
- **Công cụ phát triển:** Git, .NET 10 SDK (backend chỉ định `10.0.100` kèm feature roll-forward), Node.js 24 LTS (`npm.cmd`), Docker Desktop (PostgreSQL 18 trên cổng `5433`).
- **Backend:** Chạy `dotnet run --project backend/src/GrainLedger.Api` → `http://localhost:5080` (kiểm tra `/health` trả `status: ok`, tài liệu dev API tại `/scalar/v1`).
- **Frontend:** Trong `web/grainledger`, cấu hình `.env`:
  ```env
  VITE_API_BASE_URL=
  API_PROXY_TARGET=http://localhost:5080
  DEV_PORT=5173
  ```
  Chạy `npm.cmd ci` rồi `npm.cmd run dev` → truy cập `http://localhost:5173/sign-in`.
- **Lưu ý seed dữ liệu:** Lệnh `--seed-setup` chỉ tạo 6 tài khoản dev, tổ chức, cơ sở, thiết bị, vị trí và phân quyền — **không** nạp sẵn dữ liệu nghiệp vụ, tồn kho hay chính sách xuất khẩu đầy đủ.

### 6 tài khoản mẫu (Mục 2.2.7)
| Email | Vai trò | Workflow chính |
| :--- | :--- | :--- |
| `admin@grainledger.local` | Administrator | Quản trị danh mục, cấu hình hệ thống |
| `purchasing@grainledger.local` | Procurement Officer | Workflow 1 |
| `mill.operator@grainledger.local` | Mill Operator | Workflow 2, Workflow 3 (sản xuất & QC đầu ra) |
| `mill.manager@grainledger.local` | Mill Manager | Workflow 2 (duyệt ngoại lệ cân/sai lệch) |
| `customer.manager@grainledger.local` | Customer Manager | Workflow 3 (duyệt phương án & đầu ra), Workflow 4 |
| `export@grainledger.local` | Export Staff | Workflow 3 (đơn hàng, phối trộn, xếp hàng, đóng container), Workflow 4 (xuôi dòng) |

### Tổng quan liên kết 4 Workflow
```mermaid
flowchart LR
    W1["Workflow 1: Thu thập đồng ruộng<br/>(Nông hộ, Thửa, Vụ, Thu mua, Mẫu)"] --> W2["Workflow 2: Tiếp nhận & Chế biến<br/>(Cân đến, Đối soát, Xay/Sấy/Trộn)"]
    W2 --> W3["Workflow 3: Đơn xuất khẩu & Container<br/>(Phối trộn, Sản xuất BLD, QC, Xếp hàng, Đóng niêm)"]
    W1 -. "Lô nguồn RAW / Mẫu & Lab" .-> W4["Workflow 4: Truy vết hai chiều<br/>(Xuôi dòng & Ngược dòng)"]
    W2 -. "Liên kết công đoạn" .-> W4
    W3 -. "Container & Chứng cứ nguồn" .-> W4
```

---

## 1. Workflow 1 — Field Capture (Mục 3.2)

- **Mục đích:** Thu thập thông tin nông hộ, thửa ruộng, vụ mùa, khai báo thuốc BVTV, lập phiếu thu mua lúa tươi (hỗ trợ lưu offline & đồng bộ) và ghi nhận lấy mẫu niêm phong + bàn giao chuỗi lưu ký.
- **Tác nhân (Swimlane):** `Collection Agent` (Procurement Officer) | `System` | `Mill Operator`.
- **Luồng logic:** Chọn/đăng ký nông hộ, thửa ruộng và gắn vụ mùa → khai báo thuốc BVTV (khi có) → lập phiếu thu mua lúa tươi → gửi online hoặc lưu cục bộ rồi đồng bộ → kiểm tra phiếu & lô nguồn (`PENDING_ARRIVAL`) → lấy mẫu & bàn giao (khi cần) → chờ nhà máy tiếp nhận.
- **Điều kiện tiên quyết:**
  - Đăng nhập vai trò **Procurement Officer** thuộc đúng công ty khách hàng.
  - Đã có sẵn vụ mùa, giống lúa, điểm cân thu mua và trạm tiếp nhận.
  - Tải dữ liệu danh mục khi online trước khi thao tác offline.
  - Tái sử dụng bản ghi nông hộ/thửa ruộng đã tồn tại, không tạo trùng cho từng phiếu.

### Nhóm bước 1.1 — Đăng ký nguồn gốc đồng ruộng
1. **Chọn nông hộ:** Mở **Nông hộ** → tìm nông hộ. Nếu chưa tồn tại, bấm **Thêm Nông hộ mới**, nhập tên nông dân và thông tin liên hệ hiện có, rà soát cảnh báo trùng lặp rồi lưu. Kiểm tra mã nông hộ tự sinh trước khi tiếp tục *(ví dụ trong ảnh minh họa: `FRM-0007`)*.
2. **Đăng ký thửa ruộng:** Mở **Thửa ruộng** → chọn thửa sẵn có của nông hộ hoặc bấm **Thêm Thửa ruộng mới**. Chọn chủ sở hữu, nhập diện tích canh tác (hecta), ghim vị trí trên bản đồ rồi lưu. Xác nhận mã thửa và liên kết nông hộ *(ví dụ ảnh: `PLT-0007-01`)*.
3. **Liên kết vụ mùa:** Mở **Vụ mùa** → chọn vụ mùa áp dụng *(ví dụ ảnh: `Đông Xuân 2026-2027`)* → đăng ký thửa ruộng vào vụ với giống lúa đúng từ danh mục *(ví dụ ảnh: `OM5451`)*. Nếu thiếu vụ mùa hoặc giống lúa, cần cập nhật cấu hình bởi vai trò có thẩm quyền.
4. **Khai báo thuốc BVTV:** Mở **Khai báo thuốc BVTV** (khi có thông tin phun thuốc). Chọn thửa theo vụ mùa, nhập ngày phun, nguồn thông tin, tên sản phẩm hoặc hoạt chất, bổ sung tham chiếu chứng cứ (nếu có) rồi lưu. Lặp lại cho từng lần phun tách biệt.
   > **Lưu ý:** Không có khai báo thuốc BVTV **không** phải là bằng chứng chứng minh không sử dụng thuốc.

### Nhóm bước 1.2 — Thu mua & Đồng bộ offline
1. **Tạo phiếu thu mua:** Mở **Thu mua lúa** → tạo phiếu mới. Chọn nông hộ, thời điểm cân, điểm cân thu mua và trạm tiếp nhận. Thêm từng dòng theo thửa/lô mùa vụ kèm khối lượng, đơn vị (`KG`) và độ ẩm (%) → bấm **Lập Phiếu & Tạo Lô Nguồn**. Sau khi server xác nhận, kiểm tra mã phiếu (`PRC-...`), liên kết lô nguồn (`RAW-...`), giống lúa và tổng khối lượng kg.
2. **Đồng bộ phiếu offline:** Nếu phiếu đã được lưu cục bộ, mở **Đồng bộ / Hàng đợi** trên **cùng trình duyệt và tài khoản** sau khi kết nối lại máy chủ. Nếu bật **Tự động đồng bộ thu mua**, hệ thống tự gửi; nếu không, bấm **Đồng bộ**. Xác nhận đồng bộ thành công trước khi chuyển bước.
   > **Cảnh báo:** Không tạo phiếu mới để thử gửi lại, và **không xóa dữ liệu trang web (site data)** khi vẫn còn bản ghi chờ đồng bộ.
3. **Kiểm tra liên kết nguồn:** Mở phiếu đã đồng bộ và từng lô nguồn. Đối chiếu nông hộ, thửa, vụ mùa, giống lúa, độ ẩm và khối lượng. Xác nhận trạng thái **Chờ về nhà máy / PENDING_ARRIVAL**.
   > **Quy tắc:** Khối lượng mới đăng ký thu mua **chưa** sẵn sàng cho sản xuất cho tới khi Mill Operator tiếp nhận và đối soát tại Workflow 2.

### Nhóm bước 1.3 — Lấy mẫu & Ghi nhận lưu ký (khi cần)
1. **Đăng ký mẫu niêm phong:** Mở **Lấy mẫu niêm phong** → bấm **Lấy mẫu** (hoặc mở lấy mẫu trực tiếp từ chi tiết lô nguồn). Chọn đúng lô nguồn, nhập mã niêm phong, thời điểm lấy mẫu và mô tả mẫu → bấm **Lưu mẫu**. Xác nhận mẫu đã lưu (`SMP-...`) và liên kết nguồn; lặp lại cho các lô khác cần lấy mẫu.
2. **Ghi nhận bàn giao:** Mở mẫu đã lưu → mục **Ghi nhận bàn giao**. Chọn loại bàn giao, nhập thời điểm, bên giao, bên nhận và tình trạng niêm phong; bổ sung tham chiếu chứng cứ nếu có. Riêng với loại **Phòng xét nghiệm xác nhận nhận mẫu**, nhập thêm tên phòng xét nghiệm và các mã tham chiếu của phòng lab (nếu có). Bấm **Lưu bàn giao** và kiểm tra lịch sử lưu ký.
   > **Lưu ý:** Ghi nhận riêng từng sự kiện bàn giao; một bàn giao **không** đồng nghĩa với xác nhận kết quả xét nghiệm lab.

---

## 2. Workflow 2 — Receive and Process Rice Lots (Mục 3.3)

- **Mục đích:** Ghi nhận cân đến/đối soát nhập kho và ghi nhận bước chế biến vật lý. Thao tác hợp lệ bảo toàn khối lượng và ghi sổ cái; thao tác bị từ chối **không** làm thay đổi tồn kho.
- **Tác nhân (Swimlane):** `Mill Operator` | `System` | `Mill Manager`.
- **Luồng logic:**
  - *Tiếp nhận:* Phiếu chờ đến → cân thực tế & đối soát ngưỡng sai lệch → nhập kho (nếu khớp hoặc thiếu trong ngưỡng) hoặc chuyển Manager rà soát / yêu cầu cân lại (nếu thiếu ngoài ngưỡng hoặc thừa).
  - *Chế biến:* Chọn công đoạn & lô đầu vào → nhập khối lượng đầu ra & hao hụt → kiểm tra tồn kho & cân bằng khối lượng → ghi sổ cái (hoặc chờ Manager xác nhận sai lệch trong ngưỡng) → tra cứu tồn kho & thành phần nguồn.

### Nhóm bước 2.1 — Tiếp nhận & Đối soát cân đến
1. Mở **Tiếp nhận & Cân đến** (Mill Operator) hoặc **Tiếp nhận & Đối soát cân** (Mill Manager). Chọn **Cơ sở được phân công**, sau đó tìm và mở phiếu đang chờ tiếp nhận.
2. Rà soát chủ hàng, vị trí, khối lượng dự kiến và **ngưỡng dung sai tiếp nhận** đang có hiệu lực. Operator nhập khối lượng thực tế dương + đơn vị cho từng dòng, xác nhận số cân và bấm **Ghi nhận số cân**.
3. Kiểm tra trạng thái trả về. Các trường hợp thiếu vượt ngưỡng hoặc thừa (surplus) có thể phải qua rà soát: Manager xem chứng cứ, nhập lý do và chọn **Duyệt nhập theo khối lượng thiếu**, **Yêu cầu cân lại**, hoặc **Tiếp tục chặn nhập kho** (theo quyền cho phép), rồi bấm **Lưu quyết định**.
   > **Quy tắc:** Không coi nhiệm vụ đang chờ rà soát hoặc chờ cân lại là tồn kho đã được chấp nhận.

### Nhóm bước 2.2 — Chế biến & Kiểm tra tồn kho
1. Mở **Ghi bước chế biến**. Chọn loại công đoạn, lô đầu vào và vị trí lưu trữ; kiểm tra khối lượng khả dụng và trạng thái `HOLD`. Nhập khối lượng đầu vào, chọn thiết bị và vị trí lưu đầu ra phù hợp.
2. Nhập khối lượng đầu ra dương và hao hụt khai báo (kèm lý do khi bắt buộc). Rà soát chính sách áp dụng và cân bằng khối lượng:
   `Khối lượng đầu vào = Tổng đầu ra + Hao hụt khai báo` (trong dung sai cấu hình).
3. Bấm **Kiểm tra & Ghi vào sổ cái**. Kiểm tra phản hồi server và trạng thái nghiệp vụ trả về (bản nháp hoặc lỗi **không** phải là thao tác đã ghi sổ). Nếu xuất hiện sai lệch cần duyệt, thực hiện theo quy trình xác nhận hiển thị.
   > **Cảnh báo quan trọng (từ ghi chú rà soát code trong Report 6):** Khi đang chờ xác nhận sai lệch, **không bấm `Xóa nháp` (Clear draft)**; kết quả rà soát code cho thấy nút này có thể gửi yêu cầu xóa bản nháp trên server. Hãy trao đổi với quản lý và kiểm tra trạng thái nghiệp vụ trước.
4. Mở **Tồn kho**, lọc theo chủ hàng, cơ sở, vị trí hoặc giai đoạn và tìm mã lô. Mở chi tiết để kiểm tra từng vị trí lưu, khối lượng khả dụng/bị hạn chế, thành phần nguồn và lịch sử (theo phân quyền).

---

## 3. Workflow 3 — Export Orders and Container Execution (Mục 3.4)

- **Mục đích:** Tạo đơn xuất khẩu, tính và phê duyệt phương án phối trộn, yêu cầu & chốt sản xuất lô thành phẩm `BLD`, xác nhận QC đầu ra, ghi nhận thực xếp container, đóng niêm và phát hành hồ sơ đóng container.
- **Tác nhân (Swimlane):** `Export Staff` | `Customer Manager` | `Mill Operator` | `System`.
- **Luồng logic:** Tạo đơn & mục tiêu container → tính toán & duyệt phương án → giữ chỗ nguyên liệu (`HELD`) → yêu cầu & chốt sản xuất (`PRODUCED`) → xác nhận QC đầu ra → duyệt đầu ra thực tế (`APPROVED`) → ghi nhận thực xếp → lưu số container & seal → đóng niêm (`CLOSED`) & phát hành hồ sơ.
- **Điều kiện tiên quyết:**
  - Dùng tài khoản thuộc đúng công ty và cơ sở.
  - Chứng cứ xét nghiệm lab nguồn và QC đầu vào đã hoàn tất.
  - Các chính sách: tương thích phối trộn (*blend compatibility*), hiệu suất kế hoạch (*planning yield*), đánh giá thị trường (*market assessment*) và dung sai cân bằng `BLENDING` đều đang có hiệu lực.
  - *Phạm vi:* Tài liệu mô tả luồng có sản xuất phối trộn; các lô xuất thẳng từ tồn kho có thể bỏ qua bước tạo mẻ sản xuất mới.

### Nhóm bước 3.1 — Lập & Duyệt phương án xuất khẩu
1. **Tạo đơn xuất khẩu (Export Staff):** Mở **Đơn hàng & Điều phối → Đơn hàng xuất khẩu**. Tạo đơn với thị trường, loại hàng, giống lúa yêu cầu, khối lượng, khoảng thời gian giao hàng và chỉ tiêu chất lượng. Thêm các container mục tiêu, lưu và kiểm tra khối lượng quy đổi kg cùng mã `EXP`/`CTN` tự sinh.
2. **Tính phương án phối trộn (Export Staff):** Mở container của đơn → chọn **Phối trộn**. Tạo hoặc chọn bản nháp `BLENDED_RICE`, chọn nhà máy và mục tiêu tối ưu, tải danh sách tồn kho ứng viên, rồi bấm **Tính và đánh giá phương án**.
3. **Kiểm tra kết quả:** Rà soát mã lô, vị trí, khối lượng, giống lúa yêu cầu và các đánh giá MRL/chất lượng. Khắc phục mục lỗi và tính lại. Sau khi **chỉnh sửa khối lượng thủ công**, bắt buộc bấm **Đánh giá lại phân bổ**. Chỉ được gửi duyệt khi kết quả hiện tại là `PASS`.
4. **Gửi duyệt & Phê duyệt:** Export Staff bấm **Gửi đề xuất để duyệt**. Customer Manager mở **Duyệt phương án**, kiểm tra đề xuất và chọn **Phê duyệt phương án** (hoặc từ chối để yêu cầu chỉnh sửa). Xác nhận lại phân bổ được duyệt và khối lượng giữ chỗ.
   > **Phân biệt quan trọng:** `HELD` ở đây có nghĩa là **tồn kho giữ chỗ (reserved)**, **không phải** phong tỏa rủi ro (`HOLD`), và tồn kho đầu vào **chưa** bị trừ.

### Nhóm bước 3.2 — Sản xuất & Duyệt đầu ra phối trộn
1. **Yêu cầu sản xuất (Export Staff):** Mở màn **Xếp hàng** của container. Tại **Bàn giao phối trộn cho nhà máy**, bấm **Gửi yêu cầu sản xuất** và xác nhận trạng thái `REQUESTED`. *(Việc mở tab Xếp hàng không ghi nhận xếp hàng.)*
2. **Chuẩn bị mẻ sản xuất (Mill Operator):** Mở **Công việc container** và chọn `CTN` đang được yêu cầu. Kiểm tra các nguyên liệu đầu vào đã duyệt, chọn thiết bị và vị trí lưu đầu ra, nhập thời điểm sản xuất, khối lượng đầu ra thực tế và hao hụt khai báo → bấm **Lưu bản nháp**.
3. **Chốt sản xuất (Mill Operator):** Kiểm tra lại bản nháp đã lưu → bấm **Chốt bản nháp đã lưu**. Nếu kiểm tra thất bại, khắc phục lỗi được báo rồi thử lại (giao dịch lỗi không ghi sổ tồn kho). Khi thành công, xác nhận trạng thái `PRODUCED` và ghi nhận mã lô `BLD` mới *(đã trừ đầu vào và tạo đầu ra phối trộn, chưa xếp lên container)*.
4. **Xác nhận QC đầu ra (Mill Operator):** Mở **Biên an toàn MRL** → mục **Đo chất lượng lô thành phẩm**. Chọn chủ hàng, cơ sở và lô `BLD` mới. Với từng chỉ tiêu bắt buộc, nhập giá trị đo, thời điểm đo, mã tham chiếu báo cáo và thông tin rà soát; tải lên tệp chứng cứ hỗ trợ, xác nhận chứng cứ thuộc đúng lô & chỉ tiêu → bấm **Xác nhận kết quả đo** và kiểm tra kết quả đã lưu.
5. **Duyệt đầu ra thực tế (Customer Manager):** Quay lại màn **Xếp hàng** của container → tại **Bàn giao phối trộn cho nhà máy**, nhập **Lý do duyệt đầu ra thực tế** và bấm **Duyệt đầu ra**. Xác nhận trạng thái `APPROVED`. Nếu từ chối, cần giải quyết vấn đề đầu ra/QC rồi rà soát lại — **không** chốt lại mẻ đã sản xuất.

### Nhóm bước 3.3 — Thực xếp, Đóng niêm & Phát hành hồ sơ
1. **Ghi nhận thực xếp (Export Staff):** Mở **Xếp hàng** và bấm **Tải lại dữ liệu và điều kiện**. Tại **Ghi nhận thực xếp**, nhập thời điểm xếp và khối lượng thực tế cho vị trí `BLD` đã duyệt. Rà soát tổng đã xếp và còn lại, xác nhận cam kết thực xếp rồi bấm **Ghi nhận thực xếp**. Chỉ lặp lại cho các đợt xếp bổ sung; **không** ghi trùng một lần xếp đã thành công.
2. **Lưu số container & seal:** Khi tổng thực xếp đạt mục tiêu, bấm **Chuyển sang bước Niêm phong**. Nhập số container thực tế và số seal → bấm **Lưu số container và seal**, sau đó kiểm tra giá trị máy chủ trả về.
3. **Đóng container:** Xác nhận lại định danh và khối lượng thực xếp → bấm **Đóng niêm và phát hành hồ sơ**. Khắc phục mọi mục chưa sẵn sàng với vai trò phụ trách rồi thử lại. Khi thành công, kiểm tra trạng thái `CLOSED` và khối lượng còn lại bằng `0`. Hệ thống bảo toàn hồ sơ (dossier) tại thời điểm đóng.
4. **Lấy chứng từ:** Bấm **Xem Hồ sơ & Chứng từ**, kiểm tra thông tin đã phát hành và bấm **Tải snapshot JSON**. Tiếp theo bấm **Sinh Packing List từ hồ sơ niêm phong**, rồi **Tải bản in Packing List**.

---

## 4. Workflow 4 — Bidirectional Traceability (Mục 3.5)

- **Mục đích:** Truy vết hai chiều để xác định các lô hàng/container bị ảnh hưởng hoặc đóng góp nguồn gốc (lô nguồn, thửa ruộng), kèm khối lượng thực tế và chứng cứ lab.
- **Tác nhân:** **Customer Manager** (truy vết cả xuôi và ngược dòng); **Export Staff** (chỉ xuôi dòng trong phạm vi được phép).
- **Quy tắc cốt lõi:** Thao tác truy vết **không làm thay đổi tồn kho** và **không tự động đặt HOLD**.

| Hướng | Đường dẫn menu | Đầu vào hỗ trợ | Đích kiểm tra chính |
| :--- | :--- | :--- | :--- |
| **4A. Xuôi dòng từ lô nguồn** | **Truy xuất & Rủi ro → Truy vết hai chiều** | Lọc `Lô thu mua` (hoặc dán UUID) | `Điểm gốc`, `Liên kết & công đoạn giữa các lô`, `Container đã thực xếp bị ảnh hưởng` |
| **4B. Xuôi dòng từ kết quả lab** | **Truy vết hai chiều → Chọn kết quả xét nghiệm** | Báo cáo đã xác nhận → dòng mẫu & hoạt chất | Lô liên kết, `Container đã thực xếp bị ảnh hưởng`, so sánh khối lượng quy thuộc |
| **4C. Ngược dòng từ lô thành phẩm** | **Truy vết hai chiều** | Giữ `Tất cả lô` (tìm `HDR`/`BRK`, hoặc dán UUID) | `Liên kết giữa các lô`, `Thông tin lô nguồn` (mã `RAW`, phiếu thu mua, thửa) |
| **4D. Ngược dòng từ container** | **Truy xuất & Rủi ro → Truy xuất nguồn container** | Chọn đơn `EXP` → mã `CTN` (hoặc dán UUID) | `Khối lượng thực xếp`, đóng góp theo lô nguồn/thửa ruộng, `Mẫu & kết quả lab` |

### 4A — Xuôi dòng từ lô nguồn
1. Trong **Truy xuất & Rủi ro**, chọn **Truy vết hai chiều**. Dưới **Kết quả truy vết**, đặt **Hướng truy vết** = `Xuôi dòng` và **Phạm vi thời gian** = `Hiện tại`.
2. *Cách A — Lọc danh sách:* Trong **Danh sách lô**, đổi `Tất cả lô` thành `Lô thu mua`. Giữ `Tất cả cơ sở` và `Tất cả vị trí / silo` nếu chưa rõ vị trí. Dùng **Tìm theo mã lô...** nếu biết một phần mã `RAW`, rồi bấm **Truy vết** trên dòng khớp.
3. *Cách B — Dán UUID lô:* Dán UUID vào **Hoặc dán UUID lô trực tiếp...** và bấm **Truy vết UUID** (có thể sao chép `lotId` từ URL của lần truy vết trước). Dùng Cách A nếu chỉ có mã `RAW`.
4. *Đọc kết quả:* Ở **Dạng bảng**, tìm **Điểm gốc** trong **Các lô trong chuỗi truy vết**; kiểm tra **Liên kết & công đoạn giữa các lô** và ghi nhận mã `CTN` + khối lượng quy thuộc tại **Container đã thực xếp bị ảnh hưởng**. Ở **Sơ đồ dòng**, bắt đầu từ lô đã chọn và lần theo liên kết tới các đầu ra và container đã xếp.

### 4B — Xuôi dòng từ kết quả xét nghiệm
1. Tại **Truy vết hai chiều → Kết quả truy vết**, bấm **Chọn kết quả xét nghiệm** → chọn báo cáo dưới **Báo cáo đã xác nhận**.
2. Trong **Kết quả xét nghiệm**, chọn dòng ứng với đúng mẫu và hoạt chất → bấm **Chọn kết quả này để truy vết**, rồi bấm **Chạy truy vết**. Kết quả mở ở chế độ `Xuôi dòng`.
3. Kiểm tra các lô liên kết và **Container đã thực xếp bị ảnh hưởng**. Nếu kết quả gắn cùng một lô `RAW`, đối chiếu khối lượng quy thuộc của cùng container.

### 4C — Ngược dòng từ lô thành phẩm
1. Mở **Truy vết hai chiều**. Tại **Danh sách lô**, **giữ nguyên `Tất cả lô`** để các lô đã xuất hết (depleted) vẫn tìm được. Dùng **Tìm theo mã lô...** để tìm mã `HDR` (`HEAD_RICE`) hoặc `BRK` (`BROKEN_RICE`).
2. Bấm **Truy vết** trên dòng khớp (hoặc dán UUID đã biết và bấm **Truy vết UUID**). Khi lô đã hiện trong **Kết quả truy vết**, đặt `Ngược dòng` và `Hiện tại`.
3. Chuyển sang **Dạng bảng**: kiểm tra **Liên kết giữa các lô** cho các bước chế biến ngược về lô đầu nguồn; tại **Thông tin lô nguồn**, đối chiếu mã `RAW`, phiếu thu mua và thửa ruộng (nếu có). Chuyển **Sơ đồ dòng** để xem biểu đồ.

### 4D — Ngược dòng từ container đã thực xếp
1. Trong **Truy xuất & Rủi ro**, chọn **Truy xuất nguồn container**.
2. *Cách A — Chọn theo đơn & container:* Dùng **Tìm mã đơn...** nếu biết mã `EXP`, chọn đơn trong **Chọn nhanh theo đơn xuất khẩu**, rồi chọn `CTN` trong **Chọn container theo mã** *(hệ thống tự chạy truy vết khi chọn)*.
3. *Cách B — Dán UUID container:* Dán vào **Định danh container (UUID)** rồi bấm **Truy xuất** (hoặc bấm trực tiếp mã `CTN` từ **Container đã thực xếp bị ảnh hưởng** của kết quả truy vết xuôi để hệ thống tự điền UUID).
4. *Kiểm tra kết quả:* Ở **Dạng bảng**, kiểm tra **Khối lượng thực xếp**; đối chiếu mã `RAW`, kg và tỷ lệ trong **Đóng góp theo từng lô nguồn vào container**; kiểm tra thửa ruộng tại **Tổng hợp đóng góp theo thửa ruộng**.
5. *Kiểm tra chứng cứ:* Dùng **Sơ đồ dòng** để xem chuỗi lô. Tại **Dạng bảng**, bấm **Mẫu & kết quả lab**. Muốn truy xuôi từ một kết quả lab liên kết, bấm **Truy xuôi từ kết quả**, rồi **Chạy truy vết**.

---

## 5. Ghi chú rà soát tài liệu (Report 6) & Điểm lệch cần lưu ý

1. **Mục lục (TOC) chưa cập nhật:** Mục lục trong file gốc dừng ở `3.3 Workflow 2` (trang 4), chưa liệt kê `3.4 Workflow 3` và `3.5 Workflow 4`.
2. **Placeholder chưa hoàn thiện:**
   - Mục `3.1 Overview` vẫn giữ văn bản mẫu `[Descript the overview of the application and if could, insert the features workflow to help user has the overview of all the features in this application]`.
   - Bảng bàn giao II.1 dòng #9 `Final Report Document` còn ghi `TBD`.
3. **Cảnh báo vận hành từ code review:** Workflow 2 có lưu ý trực tiếp **không bấm `Xóa nháp` (Clear draft)** khi nghiệp vụ đang chờ xác nhận sai lệch vì có thể yêu cầu xóa bản nháp trên server.
4. **Lỗi nhất quán nhỏ:** Mục 4C thiếu dấu chấm cuối câu (`...to see the chart`) và dùng tiêu đề `Liên kết giữa các lô`, trong khi mục 4A dùng `Liên kết & công đoạn giữa các lô`.
5. **Khoảng trống so với frontend hiện tại (Schema-3):** Report 6 tập trung vào 4 luồng vận hành lõi (thu mua → chế biến → xuất khẩu/container → truy vết) và **chưa bổ sung** tài liệu cho luồng quản trị **Gói chính sách dư lượng 4 lớp (Composable Residue Policy Packs)** cùng màn hình **Áp dụng gói chính sách doanh nghiệp**.
