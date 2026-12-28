import { Modal } from "@/shared/ui/Modal";
import type { LocationKind } from "@/api/ledger";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { Buildings, Warehouse, WarningCircle, Wrench, X } from "@phosphor-icons/react";
import type { FacilityConfigModel } from "../hooks/useFacilityConfig";

export function FacilityEditor(props: FacilityConfigModel["editor"]) {
  const text = useWorkflowText();
  const {
    facilities,
    isModalOpen,
    setIsModalOpen,
    modalType,
    isEdit,
    submitting,
    modalError,
    formName,
    setFormName,
    formFacilityId,
    setFormFacilityId,
    formKind,
    setFormKind,
    formMixedBulk,
    setFormMixedBulk,
    formCapacityKg,
    setFormCapacityKg,
    handleSubmit,
  } = props;
  return (
    <Modal
      isOpen={isModalOpen}
      onClose={() => !submitting && setIsModalOpen(false)}
      ariaLabel={
        isEdit
          ? text("Cập nhật cấu hình", "Update configuration")
          : modalType === "FACILITY"
            ? text("Thêm Cơ sở Nhà máy Mới", "Add New Mill Facility")
            : modalType === "LOCATION"
              ? text("Thêm Vị trí / Silo Lưu trữ Mới", "Add New Location / Silo")
              : text("Thêm Thiết bị Vận hành Mới", "Add New Equipment")
      }
    >
      <div className="w-full max-w-lg bg-surface-base border border-ink-tertiary/20 rounded-2xl shadow-2xl overflow-hidden animate-ledger-in">
        {/* Header */}
        <header className="p-5 border-b border-ink-tertiary/15 flex items-center justify-between bg-surface-raised">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center shrink-0">
              {modalType === "FACILITY" ? (
                <Buildings size={18} weight="bold" />
              ) : modalType === "LOCATION" ? (
                <Warehouse size={18} weight="bold" />
              ) : (
                <Wrench size={18} weight="bold" />
              )}
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-ink-primary">
                {isEdit
                  ? modalType === "LOCATION"
                    ? text("Chỉnh sửa Vị trí / Silo", "Edit Location / Silo")
                    : modalType === "EQUIPMENT"
                      ? text("Chỉnh sửa Thiết bị", "Edit Equipment")
                      : text("Chỉnh sửa Nhà máy", "Edit Facility")
                  : modalType === "LOCATION"
                    ? text("Thêm Vị trí / Silo Lưu trữ Mới", "Add New Location / Silo")
                    : modalType === "EQUIPMENT"
                      ? text("Thêm Thiết bị Máy móc Mới", "Add New Equipment")
                      : text("Thêm Cơ sở Nhà máy Mới", "Add New Mill Facility")}
              </h2>
              <p className="text-[11px] text-ink-secondary">
                {text(
                  "Cập nhật sổ cái cấu hình cơ sở vật chất chuỗi cung ứng",
                  "Update supply-chain facility ledger configuration",
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsModalOpen(false)}
            disabled={submitting}
            className="p-1 rounded-md text-ink-tertiary hover:text-ink-primary transition-colors disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {modalError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger flex items-center gap-2"
            >
              <WarningCircle size={16} weight="fill" className="shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          {/* Facility Selector for Location / Equipment */}
          {modalType !== "FACILITY" && (
            <div className="space-y-1.5">
              <label
                htmlFor="modal-facility-select"
                className="block font-semibold text-ink-primary"
              >
                {text("Cơ sở Nhà máy trực thuộc *", "Facility *")}
              </label>
              <select
                id="modal-facility-select"
                required
                value={formFacilityId}
                onChange={(e) => setFormFacilityId(e.target.value)}
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
              >
                <option value="">{text("-- Chọn Nhà máy --", "-- Select Facility --")}</option>
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Name Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="modal-name-input"
              className="block font-semibold text-ink-primary"
            >
              {modalType === "FACILITY"
                ? text("Tên Cơ sở Nhà máy *", "Facility Name *")
                : modalType === "LOCATION"
                  ? text("Tên Vị trí / Silo Lưu trữ *", "Location / Silo Name *")
                  : text("Tên Thiết bị / Dây chuyền *", "Equipment Name *")}
            </label>
            <input
              id="modal-name-input"
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder={
                modalType === "FACILITY"
                  ? text("VD: Nhà máy Xay xát & Đóng gói Long An", "e.g. Long An Milling Facility")
                  : modalType === "LOCATION"
                    ? text("VD: Silo Lúa khô S1, Kho Gạo thành phẩm A1, Khu cách ly Q1", "e.g. Dry Paddy Silo S1")
                    : text("VD: Lò sấy tháp 50T/mẻ, Dây chuyền xát trắng A", "e.g. Tower Dryer 50T")
              }
              className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
            />
          </div>

          {/* Additional Fields for Location */}
          {modalType === "LOCATION" && (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="modal-kind-select"
                  className="block font-semibold text-ink-primary"
                >
                  {text("Phân loại Vị trí *", "Location Kind *")}
                </label>
                <select
                  id="modal-kind-select"
                  required
                  value={formKind}
                  onChange={(e) =>
                    setFormKind(e.target.value as LocationKind)
                  }
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                >
                  <option value="STORE">
                    {text("Kho chứa thông thường (STORE)", "General Store (STORE)")}
                  </option>
                  <option value="SILO">
                    {text("Silo lưu trữ hạt (SILO)", "Grain Silo (SILO)")}
                  </option>
                  <option value="COMPARTMENT">
                    {text("Ngăn chứa / Ô kho phân lô (COMPARTMENT)", "Compartment (COMPARTMENT)")}
                  </option>
                  <option value="ISOLATION">
                    {text("Khu vực cách ly kiểm định / Hàng lỗi (ISOLATION)", "Isolation Area (ISOLATION)")}
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="modal-capacity-input" className="block font-semibold text-ink-primary">
                  {text("Sức chứa tối đa (kg)", "Max capacity (kg)")}
                </label>
                <input
                  id="modal-capacity-input"
                  inputMode="decimal"
                  aria-describedby="modal-capacity-help"
                  value={formCapacityKg}
                  onChange={(e) => setFormCapacityKg(e.target.value)}
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                />
                <p id="modal-capacity-help" className="text-ink-secondary">
                  {text("Để trống nếu không giới hạn sức chứa.", "Leave blank for unlimited capacity.")}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-surface-raised border border-ink-tertiary/15 space-y-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formMixedBulk}
                    onChange={(e) => setFormMixedBulk(e.target.checked)}
                    className="rounded border-ink-tertiary/20 text-accent-primary focus:ring-accent-primary"
                  />
                  <span className="font-semibold text-ink-primary text-xs">
                    {text("Cho phép lưu trữ hỗn hợp (Mixed Bulk Pool)", "Allow mixed bulk storage")}
                  </span>
                </label>
                <p className="text-[11px] text-ink-secondary pl-5">
                  {text(
                    "Khi bật, vị trí này có thể gộp nhiều mẻ lúa cùng cấp chất lượng và hạch toán tỷ lệ đóng góp khối lượng.",
                    "When enabled, this location pools compatible lots and tracks mass contribution percentages.",
                  )}
                </p>
              </div>
            </>
          )}

          {/* Modal Actions */}
          <div className="pt-3 border-t border-ink-tertiary/15 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              disabled={submitting}
              className="px-4 py-2 rounded-lg border border-ink-tertiary/20 text-ink-secondary hover:text-ink-primary hover:bg-surface-raised font-semibold transition-colors disabled:opacity-50"
            >
              {text("Hủy", "Cancel")}
            </button>
            <button
              type="submit"
              disabled={submitting || !formName.trim()}
              className="px-5 py-2 rounded-lg bg-accent-primary text-white font-semibold hover:bg-accent-primary-dim transition-colors disabled:opacity-50 shadow-xs"
            >
              {submitting
                ? text("Đang lưu...", "Saving...")
                : isEdit
                  ? text("Lưu thay đổi", "Save changes")
                  : text("Tạo mới", "Create")}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
