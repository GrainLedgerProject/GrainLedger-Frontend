import { ledgerEndpoints } from "@/api/ledger";
import { useAuthStore } from "@/app/store/authStore";
import { confirmAction, toast } from "@/app/store/feedbackStore";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FacilityDto, LocationDto, EquipmentDto, LocationKind } from "@/api/ledger";
import Decimal from "decimal.js";

const emptySetup = { facilities: [], locations: [], equipment: [], policies: [] };

export function useFacilityConfig() {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const canConfigure = useAuthStore(
    (s) => s.user?.permissions.includes("platform.configure") ?? false,
  );

  const setup = useQuery({
    queryKey: ["ledger-facility-setup"],
    queryFn: ledgerEndpoints.getSetup,
    staleTime: 0,
    select: (data) => ({
      facilities: Array.isArray(data?.facilities) ? data.facilities : [],
      locations: Array.isArray(data?.locations) ? data.locations : [],
      equipment: Array.isArray(data?.equipment) ? data.equipment : [],
      policies: Array.isArray(data?.policies) ? data.policies : [],
    }),
  });
  const { facilities, locations, equipment, policies } = setup.data ?? emptySetup;
  const loading = setup.isFetching;
  const error = setup.error?.message;
  const loadData = () => setup.refetch();

  // View & Filter States
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<
    "locations" | "equipment" | "policies"
  >("locations");
  const [locationKindFilter, setLocationKindFilter] = useState<
    "ALL" | LocationKind
  >("ALL");

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<
    "FACILITY" | "LOCATION" | "EQUIPMENT"
  >("FACILITY");
  const [isEdit, setIsEdit] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingVersion, setEditingVersion] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const createIdRef = useRef<{ fingerprint: string; id: string } | null>(null);

  // Form Fields
  const [formName, setFormName] = useState("");
  const [formFacilityId, setFormFacilityId] = useState("");
  const [formKind, setFormKind] = useState<LocationKind>("STORE");
  const [formMixedBulk, setFormMixedBulk] = useState(false);
  const [formCapacityKg, setFormCapacityKg] = useState("");
  const originalCapacityKg = useRef("");

  // Clearance Modal State
  const [clearanceTarget, setClearanceTarget] = useState<LocationDto | null>(
    null,
  );
  const [clearanceReason, setClearanceReason] = useState("");
  const [clearanceEvidenceId, setClearanceEvidenceId] = useState("");
  const [clearanceError, setClearanceError] = useState("");
  const [submittingClearance, setSubmittingClearance] = useState(false);

  // Filtered Facilities and items
  const filteredFacilities = useMemo(() => {
    if (selectedFacilityId === "ALL") return facilities;
    return facilities.filter((f) => f.id === selectedFacilityId);
  }, [facilities, selectedFacilityId]);

  const activeFacility = useMemo(() => {
    if (selectedFacilityId === "ALL") return facilities[0] || null;
    return facilities.find((f) => f.id === selectedFacilityId) || null;
  }, [facilities, selectedFacilityId]);

  // Overall Statistics
  const stats = useMemo(() => {
    const totalFacilities = facilities.length;
    const totalLocations = locations.length;
    const storeCount = locations.filter((l) => l.kind === "STORE").length;
    const siloCount = locations.filter((l) => l.kind === "SILO").length;
    const compartmentCount = locations.filter(
      (l) => l.kind === "COMPARTMENT",
    ).length;
    const isolationCount = locations.filter(
      (l) => l.kind === "ISOLATION",
    ).length;
    const clearedLocations = locations.filter((l) => l.cleared).length;
    const totalEquipment = equipment.length;
    const inUseEquipmentCount = equipment.filter(
      (e) => e.canDelete === false && e.canRetire === false,
    ).length;
    const clearanceRate =
      totalLocations > 0
        ? Math.round((clearedLocations / totalLocations) * 100)
        : 100;

    return {
      totalFacilities,
      totalLocations,
      storeCount,
      siloCount,
      compartmentCount,
      isolationCount,
      clearedLocations,
      clearanceRate,
      totalEquipment,
      inUseEquipmentCount,
    };
  }, [facilities, locations, equipment]);

  // Open Add Modal
  const handleOpenAdd = (
    type: "FACILITY" | "LOCATION" | "EQUIPMENT",
    defaultFacId?: string,
  ) => {
    setModalType(type);
    setIsEdit(false);
    setEditingId(null);
    setEditingVersion("");
    setModalError(null);
    setFormName("");
    setFormFacilityId(
      defaultFacId || activeFacility?.id || facilities[0]?.id || "",
    );
    setFormKind("STORE");
    setFormMixedBulk(false);
    setFormCapacityKg("");
    createIdRef.current = null;
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditFacility = (facility: FacilityDto) => {
    setModalType("FACILITY");
    setIsEdit(true);
    setEditingId(facility.id);
    setEditingVersion(facility.version);
    setModalError(null);
    setFormName(facility.name);
    setIsModalOpen(true);
  };

  const handleOpenEditLocation = (location: LocationDto) => {
    setModalType("LOCATION");
    setIsEdit(true);
    setEditingId(location.id);
    setEditingVersion(location.version);
    setModalError(null);
    setFormName(location.name);
    setFormFacilityId(location.facilityId);
    const normalizedKind: LocationKind =
      location.kind === "SILO" ||
      location.kind === "COMPARTMENT" ||
      location.kind === "ISOLATION"
        ? location.kind
        : "STORE";
    setFormKind(normalizedKind);
    setFormMixedBulk(location.mixedBulk);
    originalCapacityKg.current = location.capacityKg == null ? "" : String(location.capacityKg);
    setFormCapacityKg(originalCapacityKg.current);
    setIsModalOpen(true);
  };

  const handleOpenEditEquipment = (item: EquipmentDto) => {
    setModalType("EQUIPMENT");
    setIsEdit(true);
    setEditingId(item.id);
    setEditingVersion(item.version);
    setModalError(null);
    setFormName(item.name);
    setFormFacilityId(item.facilityId);
    setIsModalOpen(true);
  };

  // Submit Add / Edit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setModalError(text("Vui lòng nhập tên.", "Please enter a name."));
      return;
    }

    let capacityKg: number | string | null = null;
    const capacityInput = formCapacityKg.trim().replace(",", ".");
    const includeCapacity = modalType === "LOCATION" &&
      (!isEdit || capacityInput !== originalCapacityKg.current);
    if (includeCapacity && capacityInput) {
      const validDecimal = /^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(capacityInput);
      const capacity = validDecimal ? new Decimal(capacityInput) : null;
      if (!capacity || capacity.lte(0) || capacity.gte(1e12)) {
        setModalError(text(
          "Sức chứa phải lớn hơn 0, nhỏ hơn 1.000.000.000.000 kg và có tối đa 6 chữ số thập phân.",
          "Capacity must be greater than 0, below 1,000,000,000,000 kg and have up to 6 decimal places.",
        ));
        return;
      }
      const numeric = capacity.toNumber();
      capacityKg = capacity.eq(numeric) ? numeric : capacity.toFixed();
    }

    try {
      setSubmitting(true);
      setModalError(null);

      const trimmedName = formName.trim();
      const fingerprint = JSON.stringify([modalType, formFacilityId, trimmedName, formKind, formMixedBulk, capacityKg]);
      const createId = isEdit
        ? undefined
        : createIdRef.current?.fingerprint === fingerprint
          ? createIdRef.current.id
          : (createIdRef.current = { fingerprint, id: crypto.randomUUID() }).id;

      if (modalType === "FACILITY") {
        if (isEdit && editingId) {
          await ledgerEndpoints.updateFacility(editingId, {
            name: trimmedName,
            version: editingVersion,
          });
          toast.success(text(`Đã cập nhật nhà máy "${formName}" thành công.`, `Updated facility "${formName}".`));
        } else {
          await ledgerEndpoints.createFacility({
            id: createId,
            name: trimmedName,
          });
          toast.success(text(`Đã thêm nhà máy "${formName}" thành công.`, `Created facility "${formName}".`));
        }
      } else if (modalType === "LOCATION") {
        if (!formFacilityId) {
          setModalError(text("Vui lòng chọn cơ sở nhà máy trực thuộc.", "Please select a facility."));
          return;
        }
        if (isEdit && editingId) {
          await ledgerEndpoints.updateLocation(editingId, {
            facilityId: formFacilityId,
            name: trimmedName,
            kind: formKind,
            version: editingVersion,
            mixedBulk: formMixedBulk,
            ...(includeCapacity ? { capacityKg } : {}),
          });
          toast.success(text(`Đã cập nhật vị trí "${formName}" thành công.`, `Updated location "${formName}".`));
        } else {
          await ledgerEndpoints.createLocation({
            id: createId,
            facilityId: formFacilityId,
            name: trimmedName,
            kind: formKind,
            mixedBulk: formMixedBulk,
            ...(capacityKg === null ? {} : { capacityKg }),
          });
          toast.success(text(`Đã tạo vị trí lưu trữ "${formName}" thành công.`, `Created location "${formName}".`));
        }
      } else {
        // EQUIPMENT
        if (!formFacilityId) {
          setModalError(text("Vui lòng chọn cơ sở nhà máy trực thuộc.", "Please select a facility."));
          return;
        }
        if (isEdit && editingId) {
          await ledgerEndpoints.updateEquipment(editingId, {
            facilityId: formFacilityId,
            name: trimmedName,
            version: editingVersion,
          });
          toast.success(text(`Đã cập nhật thiết bị "${formName}" thành công.`, `Updated equipment "${formName}".`));
        } else {
          await ledgerEndpoints.createEquipment({
            id: createId,
            facilityId: formFacilityId,
            name: trimmedName,
          });
          toast.success(text(`Đã thêm thiết bị "${formName}" thành công.`, `Created equipment "${formName}".`));
        }
      }

      createIdRef.current = null;
      setIsModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      setModalError(
        err instanceof Error ? err.message : text("Thao tác không thành công.", "Operation failed."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Handlers
  const handleDeleteFacility = async (fac: FacilityDto) => {
    const confirmed = await confirmAction({
      title: text("Xóa Nhà máy", "Delete Facility"),
      description: text(
        `Bạn có chắc chắn muốn xóa cơ sở "${fac.name}"? Chỉ có thể xóa khi nhà máy chưa phát sinh giao dịch tồn kho liên kết.`,
        `Delete facility "${fac.name}"? Only possible if it has no associated ledger inventory transactions.`,
      ),
      confirmLabel: text("Xóa cơ sở", "Delete facility"),
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await ledgerEndpoints.deleteFacility(fac.id, { version: fac.version });
      toast.success(text(`Đã xóa nhà máy "${fac.name}".`, `Deleted facility "${fac.name}".`));
      await loadData();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : text("Không thể xóa cơ sở nhà máy.", "Could not delete facility."),
      );
    }
  };

  const handleDeleteLocation = async (loc: LocationDto) => {
    const confirmed = await confirmAction({
      title: text("Xóa Vị trí Lưu trữ", "Delete Location"),
      description: text(
        `Bạn có chắc chắn muốn xóa vị trí "${loc.name}"? Chỉ có thể xóa khi vị trí không còn tồn kho và chưa có bút toán tham chiếu.`,
        `Delete location "${loc.name}"? Only possible when empty and unreferenced.`,
      ),
      confirmLabel: text("Xóa vị trí", "Delete location"),
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await ledgerEndpoints.deleteLocation(loc.id, { version: loc.version });
      toast.success(text(`Đã xóa vị trí "${loc.name}".`, `Deleted location "${loc.name}".`));
      await loadData();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : text("Không thể xóa vị trí lưu trữ.", "Could not delete location."),
      );
    }
  };

  const handleDeleteEquipment = async (eq: EquipmentDto) => {
    const confirmed = await confirmAction({
      title: text("Xóa Thiết bị", "Delete Equipment"),
      description: text(
        `Bạn có chắc chắn muốn xóa thiết bị "${eq.name}" khỏi danh mục vận hành?`,
        `Delete equipment "${eq.name}"?`,
      ),
      confirmLabel: text("Xóa thiết bị", "Delete equipment"),
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await ledgerEndpoints.deleteEquipment(eq.id, { version: eq.version });
      toast.success(text(`Đã xóa thiết bị "${eq.name}".`, `Deleted equipment "${eq.name}".`));
      await loadData();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : text("Không thể xóa thiết bị.", "Could not delete equipment."),
      );
    }
  };

  const handleRetireEquipment = async (eq: EquipmentDto) => {
    const confirmed = await confirmAction({
      title: text("Ngừng vận hành Thiết bị", "Retire Equipment"),
      description: text(
        `Xác nhận ngừng vận hành thiết bị "${eq.name}"? Thiết bị sẽ chuyển sang trạng thái đã ngưng hoạt động (Retired).`,
        `Confirm retiring equipment "${eq.name}"? It will no longer be selectable for new operations.`,
      ),
      confirmLabel: text("Ngừng vận hành", "Retire"),
      variant: "warning",
    });
    if (!confirmed) return;

    try {
      await ledgerEndpoints.retireEquipment(eq.id, { version: eq.version });
      toast.success(text(`Đã ngừng vận hành thiết bị "${eq.name}".`, `Retired equipment "${eq.name}".`));
      await loadData();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : text("Không thể ngừng vận hành thiết bị.", "Could not retire equipment."),
      );
    }
  };

  // Clearance (Vệ sinh Silo / giải phóng mặt bằng)
  const handleOpenClearance = (loc: LocationDto) => {
    setClearanceTarget(loc);
    setClearanceReason(
      text(
        "Đã xuất hết lô hàng và hoàn tất quét hút bụi sạch mặt bằng Silo.",
        "Completed full discharge and location cleaning.",
      ),
    );
    setClearanceEvidenceId("");
    setClearanceError("");
  };

  const handleConfirmClearance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clearanceTarget) return;
    const trimmedReason = clearanceReason.trim();
    const trimmedEvidenceId = clearanceEvidenceId.trim();
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!trimmedReason || !trimmedEvidenceId) {
      setClearanceError(
        text(
          "Nhập lý do và mã biên bản nghiệm thu vệ sinh.",
          "Enter clearance reason and inspection evidence ID.",
        ),
      );
      return;
    }
    if (!uuidPattern.test(trimmedEvidenceId)) {
      setClearanceError(
        text(
          "Mã bằng chứng nghiệm thu (Evidence ID) phải là UUID hợp lệ.",
          "Evidence ID must be a valid UUID.",
        ),
      );
      return;
    }

    try {
      setClearanceError("");
      setSubmittingClearance(true);
      await ledgerEndpoints.clearLocation(clearanceTarget.id, {
        evidenceId: trimmedEvidenceId,
        reason: trimmedReason,
      });
      toast.success(
        text(
          `Đã xác nhận vệ sinh & giải phóng mặt bằng cho "${clearanceTarget.name}" thành công.`,
          `Confirmed clearance for "${clearanceTarget.name}".`,
        ),
      );
      setClearanceTarget(null);
      await loadData();
    } catch (err: unknown) {
      setClearanceError(
        err instanceof Error
          ? err.message
          : text("Không thể thực hiện giải phóng mặt bằng.", "Could not confirm location clearance."),
      );
    } finally {
      setSubmittingClearance(false);
    }
  };

  const handleCopyId = (id: string, label: string) => {
    void navigator.clipboard.writeText(id);
    toast.info(text(`Đã sao chép mã ${label}: ${id}`, `Copied ${label} ID: ${id}`));
  };
  return {
    overview: {
      t,
      canConfigure,
      facilities,
      loading,
      error,
      selectedFacilityId,
      setSelectedFacilityId,
      searchQuery,
      setSearchQuery,
      loadData,
      stats,
      handleOpenAdd,
    },
    facilities: {
      canConfigure,
      locations,
      equipment,
      policies,
      loading,
      searchQuery,
      activeTab,
      setActiveTab,
      locationKindFilter,
      setLocationKindFilter,
      filteredFacilities,
      handleOpenAdd,
      handleOpenEditFacility,
      handleOpenEditLocation,
      handleOpenEditEquipment,
      handleDeleteFacility,
      handleDeleteLocation,
      handleDeleteEquipment,
      handleRetireEquipment,
      handleOpenClearance,
      handleCopyId,
    },
    editor: {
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
    },
    clearance: {
      clearanceError,
      clearanceTarget,
      setClearanceTarget,
      clearanceReason,
      setClearanceReason,
      clearanceEvidenceId,
      setClearanceEvidenceId,
      submittingClearance,
      handleConfirmClearance,
    },
  };
}

export type FacilityConfigModel = ReturnType<typeof useFacilityConfig>;
