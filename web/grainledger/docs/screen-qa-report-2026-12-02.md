# Báo cáo kiểm thử toàn diện các màn hình GrainLedger

- **Ngày kiểm thử**: `2026-12-02`
- **Phương thức**: Swarm QA read-only theo 5 phân hệ (`tester-auth-admin`, `tester-field`, `tester-mill`, `tester-compliance`, `tester-export-risk`) và đối chiếu chéo mã nguồn bởi `verifier` (báo cáo tổng hợp `#13`, chưa chỉnh sửa mã nguồn).
- **Phạm vi**: 51 màn hình & workspace thuộc `src/app/layout/*`, `landing`, `auth`, `dashboard`, `admin`, `catalogs`, `audit`, `field`, `mill`, `compliance`, `export`, `risk`.

---

## 1. Trạng thái Build, Lint & Vitest nền

| Kiểm tra | Phạm vi / Lệnh | Kết quả |
|---|---|---|
| TypeScript | `npx tsc -b --noEmit` | **PASS** (exit code `0`) |
| ESLint | `npm run lint` (`eslint .`) | **PASS** (exit code `0`) |
| Field (#8) | `tests/pwa/procurement-queue.test.ts` | **PASS** — `1 file, 10/10 passed` |
| Auth / Admin / Layout / Audit (#9) | `navigation`, `facility-config`, `password-recovery`, `i18n-coverage`, `ui-preferences` | **PASS** — `5 files, 44/44 passed` |
| Mill (#10) | `workflow-completion`, `operation-entry-contract`, `variance-review` | **PASS** — `3 files, 26/26 passed` |
| Compliance (#11) | `lab-report-contract` (4/4), `residue-evidence` (2/2), `safety-margin-policy` & `residue-profiles` | Lần 1 chạy song song bị timeout worker ở `safety-margin-policy.test.tsx` + timeout 1000ms ở `residue-profiles.test.tsx`; chạy lại 2 file này lần 2 **PASS** (`2 files, 7/7 passed`) |
| Export / Risk (#12) | `--pool=threads --maxWorkers=1`: `export-workspaces`, `export-role`, `tracing-hold-checklist` | **PASS** — `3 files, 53/53 passed` |

---

## 2. Lỗi P0 — Critical (2 lỗi, phân hệ Field #8)

### 1. Không giữ `clientOperationId` khi retry online & thiếu guard `submitting`
- **Vị trí**: `src/features/field/pages/ProcurementReceiptPage.tsx:703-705,760-761,821-845`
- **Triệu chứng**: `handleSubmit` thiếu `if (submitting) return;` và luôn tạo `entityId`/`clientOperationId` mới mỗi lần submit; khi gặp lỗi online (408/5xx, khác `status === 0`) không lưu giữ payload để retry idempotent như `submitPendingCapture`.
- **Tác động**: Bấm gửi lại hoặc thử lại sau lỗi timeout/5xx có thể tạo trùng phiếu thu mua và lô nguồn trên sổ cái.
- **Hướng khắc phục**: Thêm `if (submitting) return;` ở đầu `handleSubmit`; lưu pending request theo `clientOperationId` khi gặp lỗi tạm thời để hỗ trợ retry idempotent.

### 2. Thiếu `receivingOptions` / `commodityId` khi offline bị UI che giấu
- **Vị trí**: `src/features/field/pages/ProcurementReceiptPage.tsx:628-648,711-722,1391-1446`
- **Triệu chứng**: Khi chưa kịp cache `refData` (`receivingOptions.length === 0`), dropdown chọn điểm cân/trạm tiếp nhận bị ẩn (`1391`) và hàng hóa hiển thị fallback cứng `"Lúa tươi"` (`1444`) dù `selectedCommodityId` (`711`) vẫn là chuỗi rỗng.
- **Tác động**: Người dùng điền đủ các trường đang hiển thị nhưng bấm lưu vẫn thất bại với lỗi thiếu điểm thu mua/mặt hàng.
- **Hướng khắc phục**: Hiển thị cảnh báo thiếu dữ liệu tham chiếu offline ngay trong modal và vô hiệu hóa submit kèm hướng dẫn đồng bộ cache khi có mạng.

---

## 3. Lỗi P1 — High (32 lỗi, đã loại trùng)

### A. Lỗi liên màn hình (Cross-cutting)

#### 3. Modal bị cắt nội dung (clipping), không cuộn được trên màn hình thấp/mobile
- **Root cause**: `.grain-modal` đặt `overflow: hidden` (`src/index.css:397`), và `RecordDialog` (`src/shared/ui/RecordWorkspace.tsx:103-118`) thiếu `max-h-[calc(100dvh-2rem)]` + vùng thân `overflow-y-auto`.
- **Các modal tùy chỉnh bị ảnh hưởng**:
  - Field (#8): `PlotRegistrationPage.tsx:673,864`, `FarmerRegistrationPage.tsx:723`.
  - Auth/Admin/Catalogs (#9): `CustomerOrganizationsPage.tsx:234`, `UserAccessManagementPage.tsx:343`, `ReceivingThresholdsPage.tsx:453,614`, `FacilityEditor.tsx:41`, `LocationClearanceDialog.tsx:77`, `MasterDataPage.tsx:683`.
  - Mill (#10): `StockLotDetailModal.tsx:166-463`.
  - Compliance (#11): `ResidueProfilesPage.tsx:718`, `LabSampleRegistrationPage.tsx:936,1153,1413` (ngoài ra `LabSampleRegistrationPage.tsx:1052-1054` còn mở lồng 2 native `<dialog>` khi bấm "Thêm lượt bàn giao" từ modal chi tiết).
- **Hướng khắc phục**: Bổ sung cấu trúc modal `flex flex-col max-h-[calc(100dvh-2rem)] overflow-hidden` với phần thân `min-h-0 flex-1 overflow-y-auto` và tách flow không mở lồng 2 dialog native.

#### 4. Dùng chung state `error` giữa trang chính và modal, làm lỗi bị ẩn hoặc kẹt chéo
- **Vị trí**:
  - Compliance (#11): `LabSampleRegistrationPage.tsx:594-599` (lỗi tạo mẫu/bàn giao render ngoài `<Modal>` nên bị che sau backdrop).
  - Field (#8): `ProcurementReceiptPage.tsx:205,953,1336`.
  - Admin (#9): `ReceivingThresholdsPage.tsx:303,641`, `UserAccessManagementPage.tsx:90-95,193,372`, `CustomerOrganizationsPage.tsx:32-35,144,154,263`.
- **Hướng khắc phục**: Tách state `formError` riêng bên trong từng modal và reset mỗi khi mở/đóng modal.

#### 5. Gọi `new Date(...).toISOString()` không kiểm tra `Invalid Date` gây `RangeError`
- **Vị trí**:
  - Field (#8): `FieldSampleRegistrationPage.tsx:157,218,406`
  - Admin (#9): `BalancePolicyPage.tsx:1053,1058`
  - Mill (#10): `ApprovedPlanExecutionPage.tsx:1038`
  - Compliance (#11): `ResidueEvidencePage.tsx:541,548`, `SafetyMarginPolicyPage.tsx:308,317`, `ResidueProfileEditor.tsx:156,157,163`, `LabReportEditor.tsx:135,173-177`
  - Export (#12): `ContainerPreparationPage.tsx:1004`
- **Hướng khắc phục**: Tạo helper chuyển đổi ngày giờ an toàn (`Number.isNaN(d.getTime())` → hiển thị lỗi validate thay vì ném `RangeError`).

#### 6. `.gl-workflow` và nút thô chưa chuẩn hóa style (thiếu `textarea`/`button`/`Link`)
- **Root cause**: `src/index.css:521` chỉ style `input` và `select` trong `.gl-workflow`.
- **Ảnh hưởng**:
  - Admin/Auth (#9): `ReceivingThresholdReadPages.tsx:59,78-79`, `AcceptInvitationPage.tsx:9,13`.
  - Compliance (#11): `LabReportDraftActions.tsx:53,180`, `LabReportEditor.tsx:250`, `ResidueProfileEditor.tsx:230`.
  - Export/Risk (#12): `ContainerProductionPanel.tsx:187-197` (2 nút Duyệt/Từ chối đầu ra & textarea không style), `ContainerHoldForm.tsx:121-137`, `TraceabilityPage.tsx:838-846`, `BlendPlanRequestPage.tsx:677-695`.

---

### B. Lỗi nghiệp vụ, dữ liệu, RBAC & luồng màn hình theo từng phân hệ

#### Auth & Admin (#9)
7. `BalancePolicyPage.tsx:993-1001,1603-1613`: Lỗi validation `effectiveFrom` gọi `setMessage` nên hiển thị trong banner xanh `.record-success` kèm icon `CheckCircle`.
8. `LocationClearanceDialog.tsx:21-24,71-75` + `FacilityConfigPage.tsx:20`: Luôn mount dialog nên `uploadError`/`uploadedName`/`uploadedRef` rò rỉ giữa các vị trí.
9. `EditProfilePage.tsx:62` + `authSchemas.ts:90`: Khóa cứng `editProfileSchema` tiếng `vi`, không đổi theo `language`.
10. `SettingsLayout.tsx:97` + `AppLayout.tsx:24`: Lồng 2 thẻ `<main>` trên màn hình hồ sơ/đổi mật khẩu.
11. Nút đóng modal (`<X />`) thiếu `aria-label`:
    - Auth/Admin (#9): `CustomerOrganizationsPage.tsx:252-259`, `UserAccessManagementPage.tsx:361-368`, `FacilityEditor.tsx:76-83`, `LocationClearanceDialog.tsx:92-99`.
    - Field (#8): `ProcurementReceiptPage.tsx:1326-1331`, `FarmerRegistrationPage.tsx:884-890`, `PlotRegistrationPage.tsx:688-694,874-883`, `MapLocationPicker.tsx:436-443,479-491,560-575`.
    - Compliance (#11): `LabSampleRegistrationPage.tsx:952-958,1171-1178,1434-1441`.

#### Field (#8)
12. `PlotRegistrationPage.tsx:120-137,226,750-764`: `areaHa` mặc định `0` và `onChange` dùng `parseFloat(...) || 0` gây nhảy về `0` khi xóa; mở qua `?create=1` (từ link ở `FarmerRegistrationPage:783`) bỏ qua `handleOpenCreate` nên mất `loadPendingCapture` và không xóa query param khi đóng.
13. `FieldSampleRegistrationPage.tsx:201,429-434`: Thiếu kiểm tra chuỗi toàn khoảng trắng (`.trim()` / `pattern=".*\\S.*"`).
14. `FarmerRegistrationPage.tsx:116,166,225-228,407`: Tìm kiếm offline không lọc cache; `loadFarmerDetail` nuốt lỗi bằng `.catch(() => null)`; `handleDelete` dùng `farmer.version || 1`.
15. `ProcurementReceiptPage.tsx:942-948` vs `src/features/field/routes.tsx:59`: Hiện nút chuyển `/field/sync` cho cả `CUSTOMER_MANAGER` / `CUSTOMER_EXPORT_OFFICER`, bấm vào bị 403.
16. `OfflineSyncQueuePage.tsx:24-252`: Hardcode toàn bộ văn bản tiếng `vi` + `toLocaleString("vi-VN")`, xóa phiếu hàng đợi IndexedDB ngay không qua `confirmAction`, nút xóa `p-1.5` (< 44px), chưa dùng `RecordWorkspace`.

#### Mill (#10)
17. `OperationEntryPage.tsx:730-734,936-941`: Nhánh `AWAITING_CONFIRMATION` không reset `attempt.current = null`; bấm "Xoá nháp" (`handleClearDraft`) sẽ gọi `deleteOperation` xóa nháp server vừa gửi Quản lý duyệt.
18. `CorrectionReplacementForm.tsx:40,113,140-159`: Không lọc `locations` theo `original.facilityId` và `COMPARTMENT` (`ownerId`/`cleared`); cho phép nhập `0` kg đầu ra thay thế.
19. `StockTransferPage.tsx:70-77,184-199,885-899` + `src/features/mill/routes.tsx:35-38`: Chế độ thường không loại `location.kind === "ISOLATION"`; `MILL_MANAGER` chỉ có `holds.process` vẫn thấy form chuyển kho chuẩn (submit sẽ bị 403).
20. `OperationEntryPage.tsx:608-613,669-674,1287-1289,1503-1505`: Lọc xóa cảnh báo khôi phục nháp bằng chuỗi tiếng Việt `"lô đầu vào"`/`"Thiết bị"`, nên ở bản `en` cảnh báo `role="alert"` không tự tắt khi đã chọn lại.
21. `LedgerRejectionCard.tsx:107-111` + `OperationEntryPage.tsx:1325-1327`: Dùng `Number(...)` / `.toNumber()` tính và hiển thị khối lượng (rủi ro sai số float / mất 6 chữ số lẻ & khóa `"vi-VN"`).
22. `OperationDraftsPage.tsx:626-656,758-766`: Nút `X` và "Xóa bộ lọc tìm kiếm" chỉ reset `searchQuery`, không reset `serverSearch` & `page`.

#### Compliance (#11)
23. `ResidueProfileEditor.tsx:151,273`: Khi `source.commodityId === null` ("Tất cả hàng hóa"), `source?.commodityId ?? value("commodityId")` gửi `""` thay vì `null`.
24. `ResidueRiskPage.tsx:87,120-140,510-620`: Giữ state `targetPage` và gọi API phân trang `changeTargets` (`pageSize: 20`) nhưng không render UI phân trang.
25. `MrlComplianceCheckPage.tsx:153-162,199-204,224-226,580,696,746,776`: Đóng modal ở `/compliance/lab-results/:id` không `navigate` về danh sách làm kẹt màn hình 1 bản ghi; `kpiPending` lệch điều kiện với filter `PENDING`; chế độ Cards thiếu `report.statedStandard` ở `getStatusBadge`.
26. `ResidueEvidencePage.tsx:550-558,794-795,826,829`, `ResidueProfileEditor.tsx:743-763`, `LabReportEditor.tsx:875`: Thiếu check `sourceIds.length > 0`, định dạng decimal và `lower <= upper` / `factorLower <= factorUpper`.
27. `ResidueProfilesPage.tsx:34-35,1068-1164` & `CompanyResiduePoliciesPage.tsx:29-30,258,595`: Nút chữ gán class icon tròn `p-2.5 rounded-full`, `<textarea>` gán `rounded-full`; nút phụ "Đặt lại"/"Tải lại" dùng style primary.
28. `SafetyMarginPolicyPage.tsx:226,276,910,933`, `CompanyResiduePoliciesPage.tsx:261`, `LabSampleRegistrationPage.tsx:146,1475-1500`: Thiếu cảnh báo khi thiếu `organizationId`; không reset state phụ thuộc khi đổi phạm vi/reload; `defaultTab` không sync; select Lab khóa cứng 5 đơn vị VN.

#### Export & Risk (#12)
29. `BlendPlanRequestPage.tsx:593-604,621-630,1095-1140`: `preview.onSuccess` đặt `setRatioDirty(false)` cả khi `!data.canPropose`; nhánh `isAdjustmentFailureFallback` giữ giá trị lỗi trên UI nhưng vẫn bật nút Gửi duyệt theo `previewReference` cũ.
30. `ContainerPreparationPage.tsx:392,457`: Nút tạo thiếu `!facility` trong `disabled` và thiếu validate `massPattern` trong JS.
31. `BlendPlanRequestPage.tsx:1,55,167-173`, `ContainerWorkflowPage.tsx:1,107,203-212,476-482`, `ExportActionProvider.tsx:171-178`: Import `ExportActionLink as Link` khiến link quay lại ("Về đơn hàng", "Danh sách container") tự mở modal đè lên trang thay vì navigate back; focus frame có sẵn không pop các frame con bên trên.
32. `ExportOrderForm.tsx:210-214,685-740` & `ExportOrderMaintenance.tsx:204-253,340-352,430-453`: `ExportOrderForm` thiếu chống trùng `attributeId` và check số/`min <= max`; `ExportOrderMaintenance` cho phép `mass`/`targetMass` bằng `0` và thiếu check số/`min <= max` ở `spec`.
33. `src/features/risk/routes.tsx:15-18`, `sidebarItems.ts:658-669`, `ContainerTracePage.tsx:60-62` vs `TraceabilityPage.tsx:231-237`, `ContainerWorkflowPage.tsx:130-131`: Lệch RBAC cho `CUSTOMER_EXPORT_OFFICER` tại `/risk/container-trace`.
34. `ExportWorkspacePage.tsx:86-92,151-190`, `useExportWorkspaceData.ts:38-59`, `ExportOrdersWorkspace.tsx:95-118`: `ExportOrderSelector` chỉ tải 20 đơn trang 1 (mất đơn thứ 21+ / deep-link `?order=`), KPI đơn hàng cộng theo trang hiện tại.

---

## 4. Lỗi P2 — Medium (đã loại trùng)

### 35. Typo Tailwind `bg-functional-stale-bg0` và class không tồn tại `text-functional-balanced`
- **Vị trí**: `NetworkStatusIndicator.tsx:101`, `FacilityOverview.tsx:133,135`, `FacilityLocations.tsx:109`, `CorrectionManagementPage.tsx:78,82,96` (kèm KPI card thiếu `flex items-center justify-between` ở `78,96`), `CorrectionStatusBadge.tsx:11`.

### 36. Nút Submit tìm kiếm thiếu `.record-button`
- **Vị trí**: `StockOverviewPage.tsx:246-251`.

### 37. A11y tổng thể (ngoài nút `<X />` đã nêu ở P1)
- **Thiếu `<h1>` / nhảy cấp heading**: `SignInPage.tsx:147,266`, `ForgotPasswordPage.tsx:76`, `CustomerOrganizationsPage.tsx:113`, `UserAccessManagementPage.tsx:165`, `ReceivingThresholdsPage.tsx:262`, `MasterDataPage.tsx:434`, `MrlVersionList.tsx:82`, `EventHistoryPage.tsx:386`, `OperationEntryPage.tsx:999`, `CorrectionManagementPage.tsx:32`, `LabSampleRegistrationPage.tsx:529,1002,1042`, `MrlComplianceCheckPage.tsx:332,884`, `ResidueProfilesPage.tsx:275`, `CompanyResiduePoliciesPage.tsx:244`, `HoldManagementPage.tsx:244`.
- **`<label>` thiếu `htmlFor` / input search & icon button thiếu `aria-label`**: `ProcurementReceiptPage.tsx:1348-1588`, `FarmerRegistrationPage.tsx:514-526`, `PlotRegistrationPage.tsx:713-779`, `EditProfilePage.tsx:164,190,212`, `CustomerOrganizationsPage.tsx:131-141,272,289`, `UserAccessManagementPage.tsx:179-189,214`, `MasterDataPage.tsx:449-459,552,644-665`, `EventHistoryPage.tsx:434-455,733`, `SignInPage.tsx:159-180`, `RegisterPage.tsx:144-164`, `Navbar.tsx:132-139`, `FacilityOverview.tsx:44-55`, `FacilityLocations.tsx:157-176`, `CorrectionManagementPage.tsx:214-232`, `MrlComplianceCheckPage.tsx:347-358,493-516,629-638,716-725`.
- **`<legend>` lồng trong `<div>` thay vì con trực tiếp `<fieldset>` & ID tĩnh**: `BalancePolicyPage.tsx:1162-1170,1312-1319`, `FacilityAssignments.tsx:338-360`, `ReceivingTasksPage.tsx:1208-1214`; ID tĩnh trong `LabReportDraftActions.tsx:278-306`.

### 38. Thiếu đồng bộ i18n (`vi`/`en`) & locale `"vi-VN"` hardcode
- **Shell/Auth/Admin/Audit (#9)**: `AppHeader.tsx:220,235`, `FeedbackHost.tsx:72`, `Modal.tsx:20`, `EventHistoryPage.tsx:496,964-966`, `UserAccessManagementPage.tsx:112`, `ReceivingThresholdsPage.tsx:39,47`, `BalancePolicyPage.tsx:847,851,1303`, `EditProfilePage.tsx:201-202`.
- **Field (#8)**: `ProcurementReceiptPage.tsx:719,728,749,999-1084,1215,1441-1513`, `PlotRegistrationPage.tsx:77,91,781,903,911`, `MapLocationPicker.tsx:261-581`, `FarmerRegistrationPage.tsx:767`.
- **Mill (#10)**: `OperationEntryPage.tsx:495-1484`, `CorrectionManagementPage.tsx:239,346,349`, `CorrectionRequestForm.tsx:25-32`.
- **Compliance (#11)**: `LabSampleRegistrationPage.tsx:611-1599`, `MrlComplianceCheckPage.tsx:390-1135`, `ResidueRiskPage.tsx:528,672,755-757`, `labCsv.ts:77-125` (kiểm `.trim()` trước regex).
- **Export/Risk (#12)**: `BlendPlanReviewPage.tsx:415-430`, `BlendPlanRequestPage.tsx:870-879,1032-1047`, `ExportOrderForm.tsx:717,735`.

### 39. Lỗi UX/State phụ, dark-mode, phân trang & silent return
- **Nuốt lỗi / silent return / khóa hủy**:
  - Mill: `CorrectionRequestPage.tsx:84-93`, `ReceivingTasksPage.tsx:776-783`, `VarianceReviewPage.tsx:584-591`, `StockTransferPage.tsx:266`, `OperationDraftsPage.tsx:1465,1546`.
  - Field: `SprayHistoryModal.tsx:58-62` (`substances.error`), `SeasonEditor.tsx:73-78`, `PesticideDeclarationPage.tsx:150-157,207-259` & `FieldSampleRegistrationPage.tsx:107` (khóa form khi pending lỗi `500` mà không có nút hủy bản nháp; thiếu `RecordSuccess` khi tạo mẫu), `PlotRegistrationPage.tsx:145-200,367-369,624-642,923-936` (thiếu `canDelete`, disabled style, offline cache plots, `AbortController` cho Nominatim ở `MapLocationPicker.tsx:295-355`), `ProcurementReceiptPage.tsx:1007-1027` (thiếu `min`/`max` filter ngày).
- **Cho phép đóng modal khi đang `submitting`**: `FarmerRegistrationPage.tsx:869,985`, `PlotRegistrationPage.tsx:666,831`, `CustomerOrganizationsPage.tsx:231,313`, `UserAccessManagementPage.tsx:339,469`.
- **Export/Risk UX & selector**: `BlendPlanReviewPage.tsx:635` (dư `pl-9` trên textarea), `HoldManagementPage.tsx:195,209-215,401,575-578` + `PlaceHoldModal.tsx:59` (refetch xóa bảng; remount modal khi `requestedLot` tải xong), `ContainerTracePage.tsx:391-396,1261`, `TraceabilityPage.tsx:1302-1780,1650` (chưa phân trang ancestry lớn; gọi `useAuthStore.getState()` trong render), `ContainerClosureForm.tsx:50-55`, `ContainerLoadingForm.tsx:302-309`, `ContainerDossierPanel.tsx:476-481,696-707`, `ContainerPreparationPage.tsx:931,1270`.
- **Compliance/Admin phụ**: `ResidueRiskPage.tsx:265-274,662-667`, `ByproductVarietyPolicyPage.tsx:267,271`, `CompanyResiduePoliciesPage.tsx:365`, `LabResidueReview.tsx:42,54`, `sidebarItems.ts:670-688`, `MasterDataPage.tsx:530,545`, `FacilityList.tsx:153,197-198`, `EventHistoryPage.tsx:922`, `FacilityPolicies.tsx:14-34`, `FacilityLocations.tsx:84,131`.

---

## 5. Đề xuất thứ tự xử lý

1. **Đợt 1 — An toàn giao dịch & Lỗi nền tảng**: Khắc phục 2 lỗi P0 ở `ProcurementReceiptPage` và 4 nhóm lỗi P1 liên màn hình (modal scroll/clipping, tách `formError`, helper ngày an toàn chống `RangeError`, chuẩn hóa `.gl-workflow` & button).
2. **Đợt 2 — Nghiệp vụ & RBAC từng phân hệ**: Xử lý các lỗi P1 theo thứ tự ưu tiên **Field → Mill → Compliance → Export/Risk → Auth/Admin**.
3. **Đợt 3 — Chuẩn hóa đồng bộ & A11y**: Sửa các typo Tailwind, đồng bộ i18n `vi`/`en`, bổ sung `htmlFor`/`aria-label`/heading `<h1>` và xử lý các cảnh báo UX phụ.
