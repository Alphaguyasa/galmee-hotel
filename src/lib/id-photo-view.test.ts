import { describe, expect, it } from "vitest";
import { ID_PHOTO_LINK_SECONDS, idPhotoViewError } from "./id-photo-view";

describe("idPhotoViewError", () => {
  it("maps the database errors to message keys", () => {
    expect(idPhotoViewError("not_allowed")).toBe("photoViewNotAllowed");
    expect(idPhotoViewError("no_photo")).toBe("photoViewNone");
    expect(idPhotoViewError("stay_not_found")).toBe("photoViewNone");
  });
  it("treats anything else as a plain failure", () => {
    expect(idPhotoViewError(undefined)).toBe("photoViewFailed");
    expect(idPhotoViewError("Failed to fetch")).toBe("photoViewFailed");
  });
  it("keeps the link short-lived", () => {
    expect(ID_PHOTO_LINK_SECONDS).toBeLessThanOrEqual(60);
  });
});
