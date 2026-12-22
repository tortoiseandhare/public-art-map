"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import styles from "./submit.module.css";

const CATEGORIES = ["Murals", "Sculptures", "Fountains", "Other"] as const;
const MAX_PHOTOS = 5;
const MAX_LONG_EDGE = 2400;
const JPEG_QUALITY = 0.85;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FIELD_ORDER = [
  "relationship",
  "title",
  "artist",
  "year",
  "category",
  "address",
  "photos",
  "name",
  "email",
  "phone",
  "description",
  "consent",
] as const;

type Relationship = "own" | "found";
type FieldKey = (typeof FIELD_ORDER)[number];
type FieldErrors = Partial<Record<FieldKey, string>>;

type PhotoItem = {
  id: string;
  file: File;
  filename: string;
  previewUrl: string;
  progress: number;
};

type UploadSlot = {
  uploadUrl: string;
  fields: Record<string, string>;
  expectedPublicId: string;
};

type Props = {
  from?: string;
};

function emailOk(value: string): boolean {
  return EMAIL_RE.test(value);
}

function photoPickLabel(count: number): string {
  return count === 0 ? "Choose photos" : "Add more photos";
}

function photoPickStatus(photos: PhotoItem[]): string {
  if (photos.length === 0) return "No photos chosen yet";
  if (photos.length >= MAX_PHOTOS) return `${MAX_PHOTOS} photos chosen (maximum)`;
  if (photos.length === 1) return `1 photo chosen: ${photos[0].filename}`;
  if (photos.length === 2) {
    return `2 photos chosen: ${photos[0].filename}, ${photos[1].filename}`;
  }
  return `${photos.length} photos chosen`;
}

async function downscaleForUpload(file: File): Promise<Blob> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  try {
    const longEdge = Math.max(bitmap.width, bitmap.height);
    const scale = longEdge > MAX_LONG_EDGE ? MAX_LONG_EDGE / longEdge : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY);
    });
    return blob ?? file;
  } catch {
    return file;
  } finally {
    bitmap.close();
  }
}

function uploadToCloudinary(
  slot: UploadSlot,
  file: Blob,
  filename: string,
  onProgress: (pct: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", slot.uploadUrl);
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let body: { secure_url?: string } | null = null;
      try {
        body = JSON.parse(xhr.responseText) as { secure_url?: string };
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.secure_url) {
        onProgress(100);
        resolve(body.secure_url);
        return;
      }
      reject(new Error("Could not upload a photo. Please try again."));
    };
    xhr.onerror = () =>
      reject(new Error("Could not upload a photo. Please try again."));
    const form = new FormData();
    for (const [key, value] of Object.entries(slot.fields)) {
      form.append(key, value);
    }
    form.append("file", file, filename);
    xhr.send(form);
  });
}

export function SubmitForm({ from }: Props) {
  const router = useRouter();
  const formId = useId();
  const startedAtRef = useRef(0);
  const photosRef = useRef<PhotoItem[]>([]);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const keepFormErrorRef = useRef(false);

  const [relationship, setRelationship] = useState<Relationship | "">("");
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [year, setYear] = useState("");
  const [category, setCategory] = useState("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locationNote, setLocationNote] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [description, setDescription] = useState("");
  const [consent, setConsent] = useState(false);
  const [company, setCompany] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      for (const photo of photosRef.current) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    };
  }, []);

  const ownWork = relationship === "own";
  const artistLabel = ownWork
    ? "Artist name (if not you)"
    : relationship === "found"
      ? "Artist, if you know"
      : "Artist";
  const titleHint = ownWork
    ? "The name you use for this piece."
    : "The name on the piece, or a short name if it has none.";
  const relationshipHint =
    relationship === "own"
      ? "We'll list you as the artist unless you name someone else."
      : relationship === "found"
        ? "Leave the artist blank if you do not know who made it."
        : "Choose the option that fits this piece.";

  function describedBy(field: FieldKey, extra?: string) {
    const ids = [];
    if (extra) ids.push(extra);
    if (fieldErrors[field]) ids.push(`${formId}-${field}-error`);
    return ids.length ? ids.join(" ") : undefined;
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (relationship !== "own" && relationship !== "found") {
      next.relationship = "Choose whether you made it or found it.";
    }
    if (!title.trim()) next.title = "Enter a title.";
    else if (title.trim().length > 200) next.title = "Title must be 200 characters or fewer.";
    if (artist.trim().length > 200) next.artist = "Artist must be 200 characters or fewer.";
    if (year.trim().length > 32) next.year = "Year must be 32 characters or fewer.";
    if (category && !CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
      next.category = "Choose a category from the list.";
    }
    if (!address.trim()) {
      next.address =
        "Enter a street address, cross streets, or a description of the spot.";
    } else if (address.trim().length > 500) {
      next.address = "Location must be 500 characters or fewer.";
    }
    if (photos.length < 1) next.photos = "Add at least one photo.";
    else if (photos.length > MAX_PHOTOS) next.photos = "Add at most 5 photos.";
    if (!name.trim()) next.name = "Enter your name.";
    else if (name.trim().length > 120) next.name = "Name must be 120 characters or fewer.";
    if (!email.trim()) next.email = "Enter your email.";
    else if (email.trim().length > 254 || !emailOk(email.trim())) {
      next.email = "Enter a valid email.";
    }
    if (phone.trim().length > 40) next.phone = "Phone must be 40 characters or fewer.";
    if (description.trim().length > 4000) {
      next.description = "Description must be 4000 characters or fewer.";
    }
    if (!consent) {
      next.consent =
        "Please confirm we may contact you and show approved photos.";
    }
    return next;
  }

  function focusFirstInvalid(errors: FieldErrors) {
    for (const key of FIELD_ORDER) {
      if (!errors[key]) continue;
      const el = document.getElementById(`${formId}-${key}`);
      if (el instanceof HTMLElement) {
        el.focus();
        return;
      }
    }
  }

  function clearFieldError(key: FieldKey) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      if (Object.keys(next).length === 0 && !keepFormErrorRef.current) {
        setFormError("");
      }
      return next;
    });
  }

  function addPhotos(fileList: FileList | null) {
    if (!fileList?.length) return;
    const remaining = MAX_PHOTOS - photos.length;
    const incoming = Array.from(fileList)
      .filter((file) => file.type.startsWith("image/") || file.type === "")
      .slice(0, remaining);
    if (!incoming.length) return;
    setPhotos((prev) => [
      ...prev,
      ...incoming.map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        filename: file.name || "photo",
        previewUrl: URL.createObjectURL(file),
        progress: 0,
      })),
    ]);
    clearFieldError("photos");
  }

  function removePhoto(id: string) {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }

  function requestLocation() {
    if (!navigator.geolocation) {
      setLocationNote("This browser cannot share a location. Describe the spot in the box above.");
      return;
    }
    setLocating(true);
    setLocationNote("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
        setLocating(false);
        clearFieldError("address");
      },
      () => {
        setLocating(false);
        setLocationNote(
          "Location was not added. You can still describe the spot above.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  function clearLocation() {
    setLatitude(null);
    setLongitude(null);
    setLocationNote("");
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      keepFormErrorRef.current = false;
      setFormError("Check the highlighted fields and try again.");
      requestAnimationFrame(() => {
        focusFirstInvalid(errors);
      });
      return;
    }

    keepFormErrorRef.current = false;
    setFormError("");
    setBusy(true);
    setPhotos((prev) => prev.map((p) => ({ ...p, progress: 0 })));

    let hadServerFieldErrors = false;
    try {
      const slotsRes = await fetch("/api/submit/upload-slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: photos.length, company }),
      });
      const slotsJson = (await slotsRes.json().catch(() => null)) as
        | {
            submissionId?: string;
            slots?: UploadSlot[];
            error?: string;
          }
        | null;
      if (
        !slotsRes.ok ||
        !slotsJson?.submissionId ||
        !Array.isArray(slotsJson.slots) ||
        slotsJson.slots.length !== photos.length
      ) {
        throw new Error(
          slotsJson?.error || "Could not start photo upload. Please try again.",
        );
      }

      const photoUrls: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i];
        const slot = slotsJson.slots[i];
        const prepared = await downscaleForUpload(photo.file);
        const filename =
          prepared === photo.file
            ? photo.file.name || `photo-${i + 1}`
            : `photo-${i + 1}.jpg`;
        const url = await uploadToCloudinary(slot, prepared, filename, (pct) => {
          setPhotos((prev) =>
            prev.map((item) =>
              item.id === photo.id ? { ...item, progress: pct } : item,
            ),
          );
        });
        photoUrls.push(url);
      }

      const payload = {
        relationship,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        title: title.trim(),
        artist: artist.trim() || undefined,
        year: year.trim() || undefined,
        category: category || undefined,
        address: address.trim(),
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        description: description.trim() || undefined,
        submissionId: slotsJson.submissionId,
        photoUrls,
        from: from || undefined,
        consent: true,
        company,
        startedAt: startedAtRef.current,
      };

      const submitRes = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const submitJson = (await submitRes.json().catch(() => null)) as
        | {
            ok?: boolean;
            error?: string;
            fieldErrors?: Record<string, string>;
          }
        | null;

      if (!submitRes.ok || !submitJson?.ok) {
        if (submitJson?.fieldErrors) {
          const mapped: FieldErrors = {};
          for (const [key, message] of Object.entries(submitJson.fieldErrors)) {
            if (key === "photoUrls") mapped.photos = message;
            else if (FIELD_ORDER.includes(key as FieldKey)) {
              mapped[key as FieldKey] = message;
            }
          }
          hadServerFieldErrors = Object.keys(mapped).length > 0;
          setFieldErrors(mapped);
          requestAnimationFrame(() => focusFirstInvalid(mapped));
        }
        throw new Error(
          submitJson?.error || "Could not send your submission. Please try again.",
        );
      }

      router.push(
        `/submit/thanks${from ? `?from=${encodeURIComponent(from)}` : ""}`,
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not send your submission. Please try again.";
      keepFormErrorRef.current = !hadServerFieldErrors;
      setFormError(message);
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }

  const locationAdded = latitude != null && longitude != null;
  const photoPickDisabled = busy || photos.length >= MAX_PHOTOS;
  const photoPickDescribedBy = [
    describedBy("photos", `${formId}-photos-hint`),
    `${formId}-photos-status`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <form
      className={styles.nativeForm}
      onSubmit={onSubmit}
      noValidate
    >
      {formError ? (
        <div
          ref={errorSummaryRef}
          className={styles.formErrorSummary}
          role="alert"
          tabIndex={-1}
        >
          {formError}
        </div>
      ) : null}

      <div className={styles.hpWrap} aria-hidden="true">
        <label htmlFor={`${formId}-company`}>Company</label>
        <input
          id={`${formId}-company`}
          name="company"
          type="text"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
        />
      </div>

      <fieldset
        className={styles.radioFieldset}
        aria-invalid={fieldErrors.relationship ? true : undefined}
        aria-describedby={describedBy("relationship", `${formId}-relationship-hint`)}
      >
        <legend className={styles.sectionTitle}>Is this your work?</legend>
        <p id={`${formId}-relationship-hint`} className={styles.fieldHint}>
          {relationshipHint}
        </p>
        <div className={styles.radioGrid}>
          <label
            className={`${styles.radioCard} ${relationship === "own" ? styles.radioCardSelected : ""}`}
          >
            <input
              id={`${formId}-relationship`}
              className={styles.radioInput}
              type="radio"
              name="relationship"
              value="own"
              checked={relationship === "own"}
              onChange={() => {
                setRelationship("own");
                clearFieldError("relationship");
              }}
              disabled={busy}
              aria-describedby={describedBy("relationship", `${formId}-relationship-hint`)}
            />
            <span className={styles.radioCardLabel}>I made it</span>
          </label>
          <label
            className={`${styles.radioCard} ${relationship === "found" ? styles.radioCardSelected : ""}`}
          >
            <input
              className={styles.radioInput}
              type="radio"
              name="relationship"
              value="found"
              checked={relationship === "found"}
              onChange={() => {
                setRelationship("found");
                clearFieldError("relationship");
              }}
              disabled={busy}
              aria-describedby={describedBy("relationship", `${formId}-relationship-hint`)}
            />
            <span className={styles.radioCardLabel}>I found it</span>
          </label>
        </div>
        {fieldErrors.relationship ? (
          <p id={`${formId}-relationship-error`} className={styles.fieldError}>
            {fieldErrors.relationship}
          </p>
        ) : null}
      </fieldset>

      <section className={styles.formSection} aria-labelledby={`${formId}-art-heading`}>
        <h2 id={`${formId}-art-heading`} className={styles.sectionTitle}>
          About the art
        </h2>

        <div className={styles.nativeField}>
          <label className={styles.nativeLabel} htmlFor={`${formId}-title`}>
            Title
          </label>
          <p id={`${formId}-title-hint`} className={styles.fieldHint}>
            {titleHint}
          </p>
          <input
            id={`${formId}-title`}
            className={styles.nativeInput}
            type="text"
            name="title"
            value={title}
            maxLength={200}
            autoComplete="off"
            disabled={busy}
            aria-invalid={fieldErrors.title ? true : undefined}
            aria-describedby={describedBy("title", `${formId}-title-hint`)}
            onChange={(e) => {
              setTitle(e.target.value);
              clearFieldError("title");
            }}
          />
          {fieldErrors.title ? (
            <p id={`${formId}-title-error`} className={styles.fieldError}>
              {fieldErrors.title}
            </p>
          ) : null}
        </div>

        <div className={styles.nativeField}>
          <label className={styles.nativeLabel} htmlFor={`${formId}-artist`}>
            {artistLabel}{" "}
            <span className={styles.optionalMark}>(optional)</span>
          </label>
          <input
            id={`${formId}-artist`}
            className={styles.nativeInput}
            type="text"
            name="artist"
            value={artist}
            maxLength={200}
            autoComplete="off"
            disabled={busy}
            aria-invalid={fieldErrors.artist ? true : undefined}
            aria-describedby={describedBy("artist")}
            onChange={(e) => {
              setArtist(e.target.value);
              clearFieldError("artist");
            }}
          />
          {fieldErrors.artist ? (
            <p id={`${formId}-artist-error`} className={styles.fieldError}>
              {fieldErrors.artist}
            </p>
          ) : null}
        </div>

        <div className={styles.nativeRow2}>
          <div className={styles.nativeField}>
            <label className={styles.nativeLabel} htmlFor={`${formId}-year`}>
              Year <span className={styles.optionalMark}>(optional)</span>
            </label>
            <input
              id={`${formId}-year`}
              className={styles.nativeInput}
              type="text"
              name="year"
              value={year}
              maxLength={32}
              inputMode="numeric"
              autoComplete="off"
              disabled={busy}
              aria-invalid={fieldErrors.year ? true : undefined}
              aria-describedby={describedBy("year")}
              onChange={(e) => {
                setYear(e.target.value);
                clearFieldError("year");
              }}
            />
            {fieldErrors.year ? (
              <p id={`${formId}-year-error`} className={styles.fieldError}>
                {fieldErrors.year}
              </p>
            ) : null}
          </div>
          <div className={styles.nativeField}>
            <label className={styles.nativeLabel} htmlFor={`${formId}-category`}>
              Category <span className={styles.optionalMark}>(optional)</span>
            </label>
            <select
              id={`${formId}-category`}
              className={styles.nativeInput}
              name="category"
              value={category}
              disabled={busy}
              aria-invalid={fieldErrors.category ? true : undefined}
              aria-describedby={describedBy("category")}
              onChange={(e) => {
                setCategory(e.target.value);
                clearFieldError("category");
              }}
            >
              <option value="">Not sure</option>
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            {fieldErrors.category ? (
              <p id={`${formId}-category-error`} className={styles.fieldError}>
                {fieldErrors.category}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className={styles.formSection} aria-labelledby={`${formId}-where-heading`}>
        <h2 id={`${formId}-where-heading`} className={styles.sectionTitle}>
          Where it is
        </h2>
        <div className={styles.nativeField}>
          <label className={styles.nativeLabel} htmlFor={`${formId}-address`}>
            Location
          </label>
          <p id={`${formId}-address-hint`} className={styles.fieldHint}>
            Street address, cross streets, or a description of the spot.
          </p>
          <textarea
            id={`${formId}-address`}
            className={styles.nativeTextarea}
            name="address"
            value={address}
            maxLength={500}
            rows={3}
            disabled={busy}
            aria-invalid={fieldErrors.address ? true : undefined}
            aria-describedby={describedBy("address", `${formId}-address-hint`)}
            onChange={(e) => {
              setAddress(e.target.value);
              clearFieldError("address");
            }}
          />
          {fieldErrors.address ? (
            <p id={`${formId}-address-error`} className={styles.fieldError}>
              {fieldErrors.address}
            </p>
          ) : null}
        </div>
        <div className={styles.locationRow}>
          {locationAdded ? (
            <p className={styles.locationAdded}>
              Location added{" "}
              <button
                type="button"
                className={styles.textBtn}
                onClick={clearLocation}
                disabled={busy}
              >
                Remove
              </button>
            </p>
          ) : (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={requestLocation}
              disabled={busy || locating}
            >
              {locating ? "Finding location…" : "Use my current location"}
            </button>
          )}
          {locationNote ? (
            <p className={styles.fieldHint} role="status">
              {locationNote}
            </p>
          ) : null}
        </div>
      </section>

      <section className={styles.formSection} aria-labelledby={`${formId}-photos-heading`}>
        <h2 id={`${formId}-photos-heading`} className={styles.sectionTitle}>
          Photos
        </h2>
        <div className={styles.nativeField}>
          <label className={styles.nativeLabel} htmlFor={`${formId}-photos`}>
            Add 1 to 5 photos
          </label>
          <p id={`${formId}-photos-hint`} className={styles.fieldHint}>
            A clear photo of the piece helps most. You can take one now or pick from your library.
          </p>
          <div className={styles.photoPick}>
            <input
              id={`${formId}-photos`}
              className={styles.photoInputHidden}
              type="file"
              accept="image/*"
              multiple
              disabled={photoPickDisabled}
              aria-invalid={fieldErrors.photos ? true : undefined}
              aria-describedby={photoPickDescribedBy}
              onChange={(e) => {
                addPhotos(e.target.files);
                e.target.value = "";
              }}
            />
            <label
              className={`${styles.photoPickBtn} ${photoPickDisabled ? styles.photoPickBtnDisabled : ""}`}
              htmlFor={`${formId}-photos`}
            >
              {photoPickLabel(photos.length)}
            </label>
            <p
              id={`${formId}-photos-status`}
              className={styles.photoPickStatus}
              aria-live="polite"
            >
              {photoPickStatus(photos)}
            </p>
          </div>
          {fieldErrors.photos ? (
            <p id={`${formId}-photos-error`} className={styles.fieldError}>
              {fieldErrors.photos}
            </p>
          ) : null}
        </div>
        {photos.length > 0 ? (
          <ul className={styles.photoGrid}>
            {photos.map((photo, index) => (
              <li key={photo.id} className={styles.photoItem}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.previewUrl}
                  alt={`Selected photo ${index + 1}`}
                  className={styles.photoThumb}
                />
                {busy ? (
                  <p className={styles.photoProgress}>
                    {photo.progress > 0 ? `${photo.progress}%` : "Preparing…"}
                  </p>
                ) : null}
                <button
                  type="button"
                  className={styles.photoRemove}
                  onClick={() => removePhoto(photo.id)}
                  disabled={busy}
                >
                  Remove photo {index + 1}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className={styles.formSection} aria-labelledby={`${formId}-you-heading`}>
        <h2 id={`${formId}-you-heading`} className={styles.sectionTitle}>
          About you
        </h2>
        <div className={styles.nativeField}>
          <label className={styles.nativeLabel} htmlFor={`${formId}-name`}>
            Name
          </label>
          <input
            id={`${formId}-name`}
            className={styles.nativeInput}
            type="text"
            name="name"
            value={name}
            maxLength={120}
            autoComplete="name"
            disabled={busy}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={describedBy("name")}
            onChange={(e) => {
              setName(e.target.value);
              clearFieldError("name");
            }}
          />
          {fieldErrors.name ? (
            <p id={`${formId}-name-error`} className={styles.fieldError}>
              {fieldErrors.name}
            </p>
          ) : null}
        </div>
        <div className={styles.nativeRow2}>
          <div className={styles.nativeField}>
            <label className={styles.nativeLabel} htmlFor={`${formId}-email`}>
              Email
            </label>
            <input
              id={`${formId}-email`}
              className={styles.nativeInput}
              type="email"
              name="email"
              value={email}
              maxLength={254}
              autoComplete="email"
              disabled={busy}
              aria-invalid={fieldErrors.email ? true : undefined}
              aria-describedby={describedBy("email")}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError("email");
              }}
            />
            {fieldErrors.email ? (
              <p id={`${formId}-email-error`} className={styles.fieldError}>
                {fieldErrors.email}
              </p>
            ) : null}
          </div>
          <div className={styles.nativeField}>
            <label className={styles.nativeLabel} htmlFor={`${formId}-phone`}>
              Phone <span className={styles.optionalMark}>(optional)</span>
            </label>
            <input
              id={`${formId}-phone`}
              className={styles.nativeInput}
              type="tel"
              name="phone"
              value={phone}
              maxLength={40}
              autoComplete="tel"
              disabled={busy}
              aria-invalid={fieldErrors.phone ? true : undefined}
              aria-describedby={describedBy("phone")}
              onChange={(e) => {
                setPhone(e.target.value);
                clearFieldError("phone");
              }}
            />
            {fieldErrors.phone ? (
              <p id={`${formId}-phone-error`} className={styles.fieldError}>
                {fieldErrors.phone}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <div className={styles.nativeField}>
        <label className={styles.nativeLabel} htmlFor={`${formId}-description`}>
          Description <span className={styles.optionalMark}>(optional)</span>
        </label>
        <textarea
          id={`${formId}-description`}
          className={styles.nativeTextarea}
          name="description"
          value={description}
          maxLength={4000}
          rows={4}
          disabled={busy}
          aria-invalid={fieldErrors.description ? true : undefined}
          aria-describedby={describedBy("description")}
          onChange={(e) => {
            setDescription(e.target.value);
            clearFieldError("description");
          }}
        />
        {fieldErrors.description ? (
          <p id={`${formId}-description-error`} className={styles.fieldError}>
            {fieldErrors.description}
          </p>
        ) : null}
      </div>

      <div className={styles.consentRow}>
        <input
          id={`${formId}-consent`}
          className={styles.consentInput}
          type="checkbox"
          name="consent"
          checked={consent}
          disabled={busy}
          aria-invalid={fieldErrors.consent ? true : undefined}
          aria-describedby={describedBy("consent")}
          onChange={(e) => {
            setConsent(e.target.checked);
            clearFieldError("consent");
          }}
        />
        <label className={styles.consentLabel} htmlFor={`${formId}-consent`}>
          Creative Waco may contact me about this submission and show the photos
          on the map if it&apos;s approved.
        </label>
      </div>
      {fieldErrors.consent ? (
        <p id={`${formId}-consent-error`} className={styles.fieldError}>
          {fieldErrors.consent}
        </p>
      ) : null}

      <button
        type="submit"
        className={styles.primarySubmit}
        disabled={busy}
      >
        {busy ? "Sending…" : "Send submission"}
      </button>
    </form>
  );
}
