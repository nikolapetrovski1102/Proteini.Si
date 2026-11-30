import { useEffect, useRef, useState } from "react";
import { FiArrowDown, FiArrowUp, FiEdit2, FiImage, FiLink, FiMonitor, FiPlus, FiSmartphone, FiTrash2 } from "react-icons/fi";
import { api } from "../../services/api";
import {
  AdminPage,
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  ImagePicker,
  Loading,
  Modal,
  Notice,
  Toggle,
  VisibilityBadge,
  inputClass,
} from "./AdminKit";
import { useConfirm, useToast } from "./adminFeedback";
import { formatDate } from "./adminUtils";
import ImageCropper from "./ImageCropper";
import { DEFAULT_CROP, cropImageToFile } from "./imageCrop";
import { BANNER_SPECS } from "../Components/bannerSpec";

// One banner image while it's being edited: where it comes from (a newly chosen file, or the
// banner's current image), how it's cropped, and whether the crop was moved.
const emptySlot = { src: null, isNew: false, name: "", crop: DEFAULT_CROP, touched: false };
const slotFromFile = (file) => ({ src: URL.createObjectURL(file), isNew: true, name: file.name, crop: DEFAULT_CROP, touched: false });
const slotFromUrl = (url) => (url ? { ...emptySlot, src: url, name: url.split("/").pop() } : emptySlot);
// Only a new file or a moved/zoomed crop needs uploading; an untouched current image stays as is.
const slotChanged = (slot) => Boolean(slot.src) && (slot.isNew || slot.touched);
const slotToFile = (slot, spec) => cropImageToFile(slot.src, slot.crop, spec.w, spec.h, slot.name || `${spec.key}.jpg`);

// Picker that turns into a crop frame in the banner's exact shape once there is an image, with
// guides for what short screens hide and where the slider controls sit.
function BannerImageField({ slot, spec, onChange, label, hint, promptKey, slides, removeLabel = "Remove" }) {
  const inputRef = useRef(null);
  const pick = (file) => file && onChange(slotFromFile(file));
  if (!slot.src) {
    return (
      <ImagePicker
        aspect={spec.aspectClass}
        accept="image/jpeg,image/png,image/webp"
        label={label}
        hint={hint}
        promptKey={promptKey}
        onFile={pick}
      />
    );
  }
  return (
    <div>
      <ImageCropper
        src={slot.src}
        outW={spec.w}
        outH={spec.h}
        guides={spec}
        slides={slides}
        value={slot.crop}
        onChange={(crop) => onChange({ ...slot, crop, touched: true })}
      />
      <div className="mt-1.5 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-gray-700">
          {spec.w} × {spec.h} px{slotChanged(slot) ? " · will be saved as cropped" : ""}
        </span>
        <span className="flex shrink-0 gap-3">
          <button type="button" onClick={() => inputRef.current?.click()} className="text-xs font-semibold text-gray-700 hover:underline">
            Replace
          </button>
          <button type="button" onClick={() => onChange(emptySlot)} className="text-xs font-semibold text-[#b3191f] hover:underline">
            {removeLabel}
          </button>
        </span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

const emptyUpload = { desktop: emptySlot, mobile: emptySlot, clickUrl: "" };

export default function AdminGallery() {
  const confirm = useConfirm();
  const toast = useToast();
  const [sliders, setSliders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedSlider, setSelectedSlider] = useState(null);
  const [uploadForm, setUploadForm] = useState(emptyUpload);
  const [editForm, setEditForm] = useState({ clickUrl: "", isActive: true, desktop: emptySlot, mobile: emptySlot });
  const [uploading, setUploading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [reordering, setReordering] = useState(false);

  const fetchSliders = async () => {
    try {
      const data = await api.getAllHomeSliders();
      setSliders([...data].sort((a, b) => a.displayOrder - b.displayOrder));
      setError(null);
    } catch (err) {
      setError("Failed to load banners");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSliders();
  }, []);

  const closeUpload = () => {
    setShowUploadModal(false);
    setUploadForm(emptyUpload);
  };

  const handleUpload = async (e) => {
    e?.preventDefault();
    if (!uploadForm.desktop.src) {
      toast.error("Please choose a desktop image.");
      return;
    }
    setUploading(true);
    try {
      // Both images are cut to the exact banner size in the browser before uploading.
      const image = await slotToFile(uploadForm.desktop, BANNER_SPECS.desktop);
      const mobileImage = uploadForm.mobile.src ? await slotToFile(uploadForm.mobile, BANNER_SPECS.mobile) : null;
      await api.uploadHomeSlider(image, mobileImage, uploadForm.clickUrl || null);
      await fetchSliders();
      closeUpload();
      toast.success("Banner added. It's now live at the end of the slider.");
    } catch (err) {
      toast.error("Upload failed: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const openEditModal = (slider) => {
    setSelectedSlider(slider);
    setEditForm({
      clickUrl: slider.clickUrl || "",
      isActive: slider.isActive,
      desktop: slotFromUrl(slider.imageUrl),
      mobile: slotFromUrl(slider.mobileImageUrl),
    });
  };

  const handleEdit = async (e) => {
    e?.preventDefault();
    if (!editForm.desktop.src) {
      toast.error("A banner needs a desktop image.");
      return;
    }
    setUpdating(true);
    try {
      const desktopChanged = slotChanged(editForm.desktop);
      const mobileChanged = slotChanged(editForm.mobile);
      const removeMobile = !editForm.mobile.src && Boolean(selectedSlider.mobileImageUrl);
      if (desktopChanged || mobileChanged || removeMobile) {
        await api.replaceHomeSliderImages(selectedSlider.id, {
          image: desktopChanged ? await slotToFile(editForm.desktop, BANNER_SPECS.desktop) : null,
          mobileImage: mobileChanged ? await slotToFile(editForm.mobile, BANNER_SPECS.mobile) : null,
          removeMobile,
        });
      }
      await api.updateHomeSlider(selectedSlider.id, {
        clickUrl: editForm.clickUrl,
        title: selectedSlider.title,
        isActive: editForm.isActive,
      });
      await fetchSliders();
      setSelectedSlider(null);
      toast.success("Banner updated.");
    } catch (err) {
      toast.error("Update failed: " + err.message);
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async (slider) => {
    const ok = await confirm({
      title: "Delete this banner?",
      message: "It will be removed from the homepage slider. This can't be undone — to hide it temporarily, turn off “Show on homepage” instead.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.deleteHomeSlider(slider.id);
      await fetchSliders();
      toast.success("Banner deleted.");
    } catch (err) {
      toast.error("Delete failed: " + err.message);
    }
  };

  const move = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= sliders.length) return;
    setReordering(true);
    const next = [...sliders];
    [next[index], next[target]] = [next[target], next[index]];
    setSliders(next);
    try {
      await api.reorderHomeSliders(next.map((item, idx) => ({ id: item.id, displayOrder: idx })));
    } catch (err) {
      toast.error("Couldn't save the new order: " + err.message);
    } finally {
      await fetchSliders();
      setReordering(false);
    }
  };

  const activeCount = sliders.filter((s) => s.isActive).length;

  return (
    <AdminPage
      eyebrow="Homepage"
      title="Banners"
      count={loading ? undefined : sliders.length}
      description="The large rotating images at the top of the homepage. They play in the order shown here — use the arrows to reorder."
      actions={
        <Button icon={FiPlus} onClick={() => setShowUploadModal(true)}>
          New banner
        </Button>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      {!loading && sliders.length > 0 && activeCount === 0 && (
        <Notice tone="warning">All banners are hidden, so the homepage slider is empty.</Notice>
      )}

      <Card bodyClassName="">
        {loading ? (
          <Loading label="Loading banners…" />
        ) : sliders.length === 0 ? (
          <EmptyState
            icon={FiImage}
            title="No banners yet"
            text="Upload a desktop banner (3200 × 1200 px) and a phone banner (1080 × 1350 px) to show at the top of the homepage."
            action={<Button icon={FiPlus} onClick={() => setShowUploadModal(true)}>New banner</Button>}
          />
        ) : (
          <ol className={`divide-y divide-black/[0.06] ${reordering ? "pointer-events-none opacity-70" : ""}`}>
            {sliders.map((slider, index) => (
              <li key={slider.id} className={`flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5 ${slider.isActive ? "" : "bg-[#faf9f6]"}`}>
                <div className="flex flex-col items-center">
                  <IconButton icon={FiArrowUp} label="Move up" disabled={index === 0 || reordering} onClick={() => move(index, -1)} className="h-8 w-8" />
                  <span className="font-display text-sm font-bold tabular-nums text-gray-400">{index + 1}</span>
                  <IconButton icon={FiArrowDown} label="Move down" disabled={index === sliders.length - 1 || reordering} onClick={() => move(index, 1)} className="h-8 w-8" />
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal(slider)}
                  className={`relative aspect-[8/3] w-36 shrink-0 overflow-hidden rounded-lg bg-[#f6f5f1] sm:w-56 ${slider.isActive ? "" : "opacity-50 grayscale"}`}
                  aria-label={`Edit banner ${index + 1}`}
                >
                  <img src={slider.imageUrl} alt="" className="h-full w-full object-cover" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <VisibilityBadge active={slider.isActive} />
                    {slider.mobileImageUrl && (
                      <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                        <FiSmartphone size={12} aria-hidden="true" /> Mobile image
                      </span>
                    )}
                  </div>
                  <p className={`mt-1 flex items-center gap-1.5 truncate text-sm ${slider.clickUrl ? "text-gray-700" : "italic text-gray-400"}`}>
                    <FiLink size={13} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{slider.clickUrl || "Not clickable"}</span>
                  </p>
                  {slider.createdAt && <p className="mt-0.5 text-xs text-gray-400">Added {formatDate(slider.createdAt)}</p>}
                </div>
                <div className="flex gap-1">
                  <IconButton icon={FiEdit2} label="Edit banner" onClick={() => openEditModal(slider)} />
                  <IconButton icon={FiTrash2} tone="danger" label="Delete banner" onClick={() => handleDelete(slider)} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <p className="text-xs text-gray-500">
        Still seeing an old banner on the site after saving? Use <span className="font-semibold">Refresh live site</span> in the menu.
      </p>

      {/* upload */}
      <Modal
        open={showUploadModal}
        onClose={closeUpload}
        size="lg"
        title="New banner"
        description="Desktop banner 3200 × 1200 px (8:3) and phone banner 1080 × 1350 px (4:5). Drag and zoom each image to choose what is shown. Pick a screen above each image to see exactly what it shows."
        footer={
          <>
            <Button variant="secondary" onClick={closeUpload}>
              Cancel
            </Button>
            <Button onClick={handleUpload} loading={uploading} disabled={!uploadForm.desktop.src}>
              {uploading ? "Uploading…" : "Upload banner"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleUpload} className="space-y-5">
          <Field label={<span className="inline-flex items-center gap-1.5"><FiMonitor size={14} /> Desktop image</span>} required>
            <BannerImageField
              slot={uploadForm.desktop}
              spec={BANNER_SPECS.desktop}
              onChange={(desktop) => setUploadForm((f) => ({ ...f, desktop }))}
              label="Choose desktop image"
              hint="3200 × 1200 px (8:3). JPG, PNG or WebP. You can crop it after choosing."
              promptKey="bannerDesktop"
                slides={sliders.filter((x) => x.isActive).length || 1}
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-[260px_minmax(0,1fr)]">
            <Field label={<span className="inline-flex items-center gap-1.5"><FiSmartphone size={14} /> Phone image</span>}>
              <BannerImageField
                slot={uploadForm.mobile}
                spec={BANNER_SPECS.mobile}
                onChange={(mobile) => setUploadForm((f) => ({ ...f, mobile }))}
                label="Optional"
                hint="1080 × 1350 px (4:5). Without it, phones show the desktop banner."
                promptKey="bannerMobile"
                slides={sliders.filter((x) => x.isActive).length || 1}
              />
            </Field>
            <Field label="Link when clicked" hint="Optional. A page on the shop (/products?search=whey) or a full web address. Leave empty to make the banner not clickable.">
              <input className={inputClass} value={uploadForm.clickUrl} onChange={(e) => setUploadForm((f) => ({ ...f, clickUrl: e.target.value }))} placeholder="/products?search=whey" />
            </Field>
          </div>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      {/* edit */}
      <Modal
        open={Boolean(selectedSlider)}
        onClose={() => setSelectedSlider(null)}
        size="lg"
        title="Edit banner"
        description="Drag and zoom to re-crop, or replace an image. Pick a screen above each image to see exactly what it shows."
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedSlider(null)}>
              Cancel
            </Button>
            <Button onClick={handleEdit} loading={updating}>
              Save changes
            </Button>
          </>
        }
      >
        {selectedSlider && (
          <form onSubmit={handleEdit} className="space-y-5">
            <Field label={<span className="inline-flex items-center gap-1.5"><FiMonitor size={14} /> Desktop image</span>} required>
              <BannerImageField
                slot={editForm.desktop}
                spec={BANNER_SPECS.desktop}
                onChange={(desktop) => setEditForm((f) => ({ ...f, desktop }))}
                label="Choose desktop image"
                hint="3200 × 1200 px (8:3). Required."
                promptKey="bannerDesktop"
                slides={sliders.filter((x) => x.isActive).length || 1}
              />
            </Field>
            <div className="grid gap-5 sm:grid-cols-[260px_minmax(0,1fr)]">
              <Field label={<span className="inline-flex items-center gap-1.5"><FiSmartphone size={14} /> Phone image</span>}>
                <BannerImageField
                  slot={editForm.mobile}
                  spec={BANNER_SPECS.mobile}
                  onChange={(mobile) => setEditForm((f) => ({ ...f, mobile }))}
                  label="Add phone image"
                  hint="1080 × 1350 px (4:5). Without it, phones show the desktop banner."
                  promptKey="bannerMobile"
                slides={sliders.filter((x) => x.isActive).length || 1}
                />
              </Field>
              <div className="space-y-4">
                <Field label="Link when clicked" hint="Leave empty to make the banner not clickable.">
                  <input data-autofocus className={inputClass} value={editForm.clickUrl} onChange={(e) => setEditForm((f) => ({ ...f, clickUrl: e.target.value }))} placeholder="/products?search=whey" />
                </Field>
                <Toggle checked={editForm.isActive} onChange={(v) => setEditForm((f) => ({ ...f, isActive: v }))} label="Show on homepage" description="Turn off to hide the banner without deleting it." />
              </div>
            </div>
            <button type="submit" className="hidden" />
          </form>
        )}
      </Modal>
    </AdminPage>
  );
}
