/** How long the Storage link to an opened ID photo works. */
export const ID_PHOTO_LINK_SECONDS = 60;

export type IdPhotoViewError = "photoViewNotAllowed" | "photoViewNone" | "photoViewFailed";

/** Maps an `ht_id_photo_view` error to its message key; anything unknown is a plain failure. */
export function idPhotoViewError(message: string | undefined): IdPhotoViewError {
  if (message?.includes("not_allowed")) return "photoViewNotAllowed";
  if (message?.includes("no_photo") || message?.includes("stay_not_found")) return "photoViewNone";
  return "photoViewFailed";
}
