import { useEffect, useState } from "react";
import type { CafeRow } from "../types";
import { ownerApi } from "../ownerApi";
import { deleteCafeImage, uploadCafeImage } from "../utils/uploads";
import type { SaveCafe } from "./useSaveCafe";
import { useStableHandler } from "./useStableHandler";
import type { OwnerToast } from "./useToast";

type GalleryImage = { id: string; image_url: string };
type PickFile = React.ChangeEvent<HTMLInputElement>;

/**
 * The café's cover photo and gallery.
 *
 * An old file is only removed after the change is saved, so a failure on the
 * way never leaves the café pointing at a photo that is gone.
 */
export function useCafePhotos({ currentCafe, currentCafeId, saveCafe, onSettingsTab, toast }: {
  currentCafe: CafeRow | null;
  currentCafeId: string;
  saveCafe: SaveCafe;
  onSettingsTab: boolean;
  toast: OwnerToast;
}) {
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [uploadingProfilePhoto, setUploadingProfilePhoto] = useState(false);
  const [uploadingGalleryPhoto, setUploadingGalleryPhoto] = useState(false);

  useEffect(() => {
    if (!onSettingsTab || !currentCafeId) return;
    let cancelled = false;
    ownerApi<{ images?: GalleryImage[] }>(`/api/owner/gallery?cafeId=${currentCafeId}`, { method: "GET" })
      .then((data) => { if (!cancelled) setGalleryImages(data.images || []); })
      .catch((err) => {
        console.error("Gallery fetch error:", err);
        if (!cancelled) toast.error("Failed to load gallery images");
      });
    return () => { cancelled = true; };
  }, [onSettingsTab, currentCafeId, toast]);

  /** Runs one photo change, and says how it went. */
  const attempt = async (change: () => Promise<unknown>, done: string, problem: string) => {
    try {
      await change();
      toast.success(done);
    } catch (err) {
      console.error(problem, err);
      toast.error(err instanceof Error ? err.message : problem);
    }
  };

  const handleProfilePhotoUpload = useStableHandler(async (event: PickFile) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || !currentCafe) return;

    setUploadingProfilePhoto(true);
    await attempt(async () => {
      const { url } = await uploadCafeImage(currentCafeId, file, "profile");
      await saveCafe({ cover_url: url });
      await deleteCafeImage(currentCafeId, currentCafe.cover_url);
    }, "Profile photo updated successfully!", "Failed to upload profile photo. Please try again.");
    setUploadingProfilePhoto(false);
    input.value = "";
  });

  const handleProfilePhotoDelete = useStableHandler(async () => {
    const url = currentCafe?.cover_url;
    if (!url) return;
    await attempt(async () => {
      await saveCafe({ cover_url: null });
      await deleteCafeImage(currentCafeId, url);
    }, "Profile photo deleted successfully!", "Failed to delete profile photo. Please try again.");
  });

  const handleGalleryPhotoUpload = useStableHandler(async (event: PickFile) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || !currentCafeId) return;

    setUploadingGalleryPhoto(true);
    await attempt(async () => {
      const { url } = await uploadCafeImage(currentCafeId, file, "gallery");
      const { image } = await ownerApi<{ image?: GalleryImage }>("/api/owner/gallery", { body: { cafeId: currentCafeId, imageUrl: url } });
      if (image) setGalleryImages((images) => [image, ...images]);
    }, "Gallery photo added successfully!", "Failed to upload gallery photo. Please try again.");
    setUploadingGalleryPhoto(false);
    input.value = "";
  });

  const handleGalleryPhotoDelete = useStableHandler((imageId: string, imageUrl: string) =>
    attempt(async () => {
      await ownerApi("/api/owner/gallery", { method: "DELETE", body: { imageId } });
      setGalleryImages((images) => images.filter((image) => image.id !== imageId));
      await deleteCafeImage(currentCafeId, imageUrl);
    }, "Gallery photo deleted successfully!", "Failed to delete gallery photo. Please try again."));

  return {
    galleryImages, uploadingProfilePhoto, uploadingGalleryPhoto,
    handleProfilePhotoUpload, handleProfilePhotoDelete, handleGalleryPhotoUpload, handleGalleryPhotoDelete,
  };
}
