import React, { useState, useEffect } from "react";
import { X, Compass, CheckCircle2, Loader2 } from "lucide-react";
import { MediaUploadField } from "./MediaUploadField";

export interface AdminScentFamily {
  id: string;
  nameEn: string;
  nameAr: string;
  slug: string;
  descriptionEn?: string | null;
  descriptionAr?: string | null;
  imageUrl?: string | null;
  parentId?: string | null;
  _count?: { products?: number };
}

interface ScentFamilyModalProps {
  isOpen: boolean;
  onClose: () => void;
  familyToEdit: AdminScentFamily | null;
  allFamilies: AdminScentFamily[];
  onSave: (family: Partial<AdminScentFamily>) => Promise<void> | void;
  authHeaders?: Record<string, string>;
}

export function ScentFamilyModal({
  isOpen,
  onClose,
  familyToEdit,
  allFamilies,
  onSave,
  authHeaders,
}: ScentFamilyModalProps) {
  const [formData, setFormData] = useState({
    nameEn: "",
    nameAr: "",
    slug: "",
    descriptionEn: "",
    descriptionAr: "",
    imageUrl: "",
    parentId: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setErrorMsg("");
    if (familyToEdit) {
      setFormData({
        nameEn: familyToEdit.nameEn,
        nameAr: familyToEdit.nameAr || familyToEdit.nameEn,
        slug: familyToEdit.slug,
        descriptionEn: familyToEdit.descriptionEn || "",
        descriptionAr: familyToEdit.descriptionAr || "",
        imageUrl: familyToEdit.imageUrl || "",
        parentId: familyToEdit.parentId || "",
      });
    } else {
      setFormData({
        nameEn: "",
        nameAr: "",
        slug: "",
        descriptionEn: "",
        descriptionAr: "",
        imageUrl: "",
        parentId: "",
      });
    }
  }, [familyToEdit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nameEn.trim()) {
      setErrorMsg("English scent family name is required.");
      return;
    }
    setErrorMsg("");

    const slug =
      formData.slug.trim() ||
      formData.nameEn
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

    try {
      setIsSubmitting(true);
      await onSave({
        id: familyToEdit ? familyToEdit.id : undefined,
        nameEn: formData.nameEn.trim(),
        nameAr: formData.nameAr.trim() || formData.nameEn.trim(),
        slug,
        descriptionEn: formData.descriptionEn.trim() || null,
        descriptionAr: formData.descriptionAr.trim() || null,
        imageUrl: formData.imageUrl.trim() || null,
        parentId: formData.parentId.trim() || null,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to save scent family.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const parentOptions = allFamilies.filter((f) => !familyToEdit || f.id !== familyToEdit.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <Compass size={18} className="text-amber-500" />
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
              {familyToEdit ? `Edit Scent Family: ${familyToEdit.nameEn}` : "Add Scent Family"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-lg text-rose-700 dark:text-rose-300 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                Name (English) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.nameEn}
                onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
                placeholder="e.g. Woody Amber"
                className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white px-3 py-2 rounded focus:outline-none focus:border-black dark:focus:border-white"
              />
            </div>
            <div>
              <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1" dir="rtl">
                الاسم (بالعربية)
              </label>
              <input
                type="text"
                dir="rtl"
                value={formData.nameAr}
                onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                placeholder="مثال: عنبر خشبي"
                className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white px-3 py-2 rounded focus:outline-none focus:border-black dark:focus:border-white text-end"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                URL Slug
              </label>
              <input
                type="text"
                value={formData.slug}
                onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                placeholder="e.g. woody-amber"
                className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white px-3 py-2 rounded font-mono text-xs focus:outline-none focus:border-black dark:focus:border-white"
              />
            </div>
            <div>
              <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                Parent Family (Optional)
              </label>
              <select
                value={formData.parentId}
                onChange={(e) => setFormData({ ...formData, parentId: e.target.value })}
                className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white px-3 py-2 rounded focus:outline-none focus:border-black dark:focus:border-white"
              >
                <option value="">Top-level family</option>
                {parentOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nameEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <MediaUploadField
              label="Scent Family Image"
              value={formData.imageUrl}
              onChange={(url) => setFormData({ ...formData, imageUrl: url })}
              folder="muschio/scent-families"
              helperText="Upload or choose a Cloudinary image for this scent family (PNG, JPG, WEBP)"
              authHeaders={authHeaders}
            />
          </div>

          <div>
            <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
              Description (English)
            </label>
            <textarea
              rows={2}
              value={formData.descriptionEn}
              onChange={(e) => setFormData({ ...formData, descriptionEn: e.target.value })}
              placeholder="Short description of this fragrance family..."
              className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white px-3 py-2 rounded focus:outline-none focus:border-black dark:focus:border-white"
            />
          </div>

          <div>
            <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1" dir="rtl">
              الوصف (بالعربية)
            </label>
            <textarea
              rows={2}
              dir="rtl"
              value={formData.descriptionAr}
              onChange={(e) => setFormData({ ...formData, descriptionAr: e.target.value })}
              placeholder="وصف مختصر للعائلة العطرية..."
              className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white px-3 py-2 rounded focus:outline-none focus:border-black dark:focus:border-white text-end"
            />
          </div>

          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white font-semibold rounded flex items-center gap-2 transition-colors shadow-sm disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              <span>{familyToEdit ? "Update Family" : "Save Family"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
