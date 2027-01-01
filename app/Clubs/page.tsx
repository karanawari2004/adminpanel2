"use client";

import { ChangeEvent, DragEvent, FocusEvent, FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Building2, ChevronDown, ChevronRight, Globe, ImagePlus,
  MoreHorizontal, Pencil, Plus, ReceiptText, SlidersHorizontal, Trash2, X,
} from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import "./Club.css";

/* ---------- constants ---------- */

/* Change these to the pages your public club site has */
const PAGES = [
  { key: "about", label: "About" },
  { key: "contact", label: "Contact" },
  { key: "terms", label: "Terms" },
  { key: "privacy", label: "Privacy Policy" },
];

const STEPS = ["Basics", "Fees & Billing", "Gallery", "Mini-site Pages"];

const BACKGROUNDS = [
  { id: "club-page-bg", label: "Page Background Image", image: "pageBackgroundImage", opacity: "pageBackgroundOpacity" },
  { id: "club-hero-bg", label: "Hero Background Image", image: "heroBackgroundImage", opacity: "heroBackgroundOpacity" },
  { id: "club-footer-bg", label: "Footer Background Image", image: "footerBackgroundImage", opacity: "footerBackgroundOpacity" },
] as const;

/* fields inside the "Advanced Branding" accordion */
const ADVANCED_IDS = [
  "club-instagram", "club-body-font", "club-btn-radius",
  "club-page-bg", "club-hero-bg", "club-footer-bg", "club-custom-css",
];

/* ---------- types ---------- */

type Img = { name: string; url: string };

type Billing = {
  gstin: string;
  pan: string;
  displayName: string;
  legalName: string;
  address: string;
  state: string;
};

type Form = {
  name: string;
  slug: string;
  city: string;
  venue: string;
  capacity: string;
  theme: string;
  logo: Img | null;
  instagramUrl: string;
  bodyFont: string;
  buttonRadius: string;
  pageBackgroundImage: Img | null;
  pageBackgroundOpacity: number;
  heroBackgroundImage: Img | null;
  heroBackgroundOpacity: number;
  footerBackgroundImage: Img | null;
  footerBackgroundOpacity: number;
  customCss: string;
  tableMdr: string;
  tableGst: string;
  billing: Billing;
  gallery: (Img & { id: string })[];
  miniSite: Record<string, { title?: string; content?: string }>;
  status: "Active" | "Inactive";
};

type Club = Partial<Omit<Form, "capacity">> & {
  id: string;
  name: string;
  city: string;
  venue: string;
  capacity: number;
};

type ImageKey = "logo" | "pageBackgroundImage" | "heroBackgroundImage" | "footerBackgroundImage";

/* [step, id, label, value, extra check] */
type Check = [number, string, string, unknown, ((value: string) => string)?];

/* ---------- API ---------- */

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type ClubPayload = { name: string; slug: string; isactive: boolean };

async function api(path: string, method = "GET", body?: ClubPayload) {
  /* use the same key your login page saves the token with */
  const token = localStorage.getItem("accessToken");
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.success === false) {
    throw new Error(json?.message || `Request failed (${response.status})`);
  }
  return json;
}

async function fetchClubList(): Promise<Club[]> {
  const json = await api("/club/list");
  const list = [json, json?.data, json?.clubs, json?.data?.clubs, json?.data?.data].find(Array.isArray);
  if (!list) throw new Error("Unexpected club list response.");

  return list.map((c: Record<string, unknown>) => ({
    id: String(c._id ?? c.id),
    name: String(c.name ?? ""),
    slug: String(c.slug ?? ""),
    city: String(c.city ?? ""),
    venue: String(c.venue ?? ""),
    capacity: Number(c.capacity ?? 0),
    status: c.isactive === false ? "Inactive" : "Active",
  }));
}

/* ---------- helpers ---------- */

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong.";

const slugify = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const pattern = (regex: RegExp, message: string) => (value: string) =>
  regex.test(value) ? "" : message;

const percent = (value: string) =>
  Number(value) >= 0 && Number(value) <= 100 ? "" : "Enter a value from 0 to 100.";

/* Shrinks an image before saving */
const readImage = (file: File, maxSide: number) =>
  new Promise<Img>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve({ name: file.name, url: canvas.toDataURL("image/webp", 0.8) });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    image.src = url;
  });

const toForm = (club: Club | null): Form => ({
  name: club?.name ?? "",
  slug: club?.slug ?? slugify(club?.name ?? ""),
  city: club?.city ?? "",
  venue: club?.venue ?? "",
  capacity: club?.capacity ? String(club.capacity) : "",
  theme: club?.theme ?? "Dark",
  logo: club?.logo ?? null,
  instagramUrl: club?.instagramUrl ?? "",
  bodyFont: club?.bodyFont ?? "Inter",
  buttonRadius: club?.buttonRadius ?? "8px",
  pageBackgroundImage: club?.pageBackgroundImage ?? null,
  pageBackgroundOpacity: club?.pageBackgroundOpacity ?? 1,
  heroBackgroundImage: club?.heroBackgroundImage ?? null,
  heroBackgroundOpacity: club?.heroBackgroundOpacity ?? 1,
  footerBackgroundImage: club?.footerBackgroundImage ?? null,
  footerBackgroundOpacity: club?.footerBackgroundOpacity ?? 1,
  customCss: club?.customCss ?? "",
  tableMdr: club?.tableMdr ?? "",
  tableGst: club?.tableGst ?? "",
  billing: club?.billing ?? {
    gstin: "", pan: "", displayName: club?.name ?? "", legalName: "", address: "", state: "",
  },
  gallery: club?.gallery ?? [],
  miniSite: club?.miniSite ?? {},
  status: club?.status ?? "Active",
});

/* Stops browser AutoFill and password managers from adding icons */
const noAutofill = (key: string) => ({
  name: `${key}-search`,
  autoComplete: "off",
  "data-lpignore": "true",
  "data-1p-ignore": true,
  "data-bwignore": true,
  "data-form-type": "other",
});

/* ---------- small components ---------- */

const Star = () => <b aria-hidden="true"> *</b>;

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <small className="cl-error" id={`${id}-error`}>{message}</small>;
}

/* label + control + hint + error */
function Field({
  id, label, error, hint, full, children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`cl-field${full ? " cl-full" : ""}`}>
      <label htmlFor={id}>{label}<Star /></label>
      {children}
      {hint && <small>{hint}</small>}
      <FieldError id={id} message={error} />
    </div>
  );
}

function ImagePicker({
  id, label, image, opacity = 1, variant, error, onSelect, onRemove,
}: {
  id: string;
  label: string;
  image: Img | null;
  opacity?: number;
  variant: "logo" | "wide";
  error?: string;
  onSelect: (file: File) => void;
  onRemove: () => void;
}) {
  const [over, setOver] = useState(false);

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the same file be picked again
    if (file) onSelect(file);
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) onSelect(file);
  };

  return (
    <div className={`cl-image is-${variant}`}>
      <label
        className={`cl-picker${over ? " is-over" : ""}${error ? " has-error" : ""}`}
        htmlFor={id}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        {image ? (
          <img alt={`${label} preview`} src={image.url} style={{ opacity }} />
        ) : (
          <span className="cl-picker-empty">
            <ImagePlus size={22} />
            {variant === "wide" && "Click or drop an image"}
          </span>
        )}
        <input accept="image/*" aria-required="true" aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="cl-hidden-input" id={id} onChange={change} type="file" />
      </label>

      <div className="cl-image-actions">
        <label className="cl-select" htmlFor={id}>
          <ImagePlus size={14} />
          {image ? "Change image" : "Select image"}
        </label>
        {image && (
          <button className="cl-remove" onClick={onRemove} type="button">
            <Trash2 size={14} /> Remove
          </button>
        )}
      </div>
      {image && <small className="cl-file-name">{image.name}</small>}
    </div>
  );
}

function SectionHead({
  icon: Icon, title, text, children,
}: {
  icon: typeof Building2;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="cl-section-head">
      <div aria-hidden="true" className="cl-section-icon"><Icon size={18} /></div>
      <div className="cl-grow">
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      {children}
    </div>
  );
}

/* ---------- create / edit form ---------- */

function ClubEditor({
  club, takenSlugs, onClose, onSave,
}: {
  club: Club | null;
  takenSlugs: string[];
  onClose: () => void;
  onSave: (form: Form) => Promise<string>;
}) {
  const isNew = club === null;
  const [form, setForm] = useState<Form>(() => toForm(club));
  const [step, setStep] = useState(1);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [pageKey, setPageKey] = useState(PAGES[0].key);
  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [slugEdited, setSlugEdited] = useState(!isNew);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  /* ---- updates ---- */
  const update = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const updateBilling = (patch: Partial<Billing>) =>
    setForm((prev) => ({ ...prev, billing: { ...prev.billing, ...patch } }));

  const updatePage = (key: string, part: "title" | "content", value: string) =>
    setForm((prev) => ({
      ...prev,
      miniSite: { ...prev.miniSite, [key]: { ...prev.miniSite[key], [part]: value } },
    }));

  const changeName = (name: string) =>
    setForm((prev) => {
      const sameName = !prev.billing.displayName || prev.billing.displayName === prev.name;
      return {
        ...prev,
        name,
        slug: slugEdited ? prev.slug : slugify(name),
        billing: isNew && sameName ? { ...prev.billing, displayName: name } : prev.billing,
      };
    });

  /* PAN is characters 3 to 12 of the GSTIN */
  const changeGstin = (value: string) => {
    const gstin = value.toUpperCase();
    updateBilling(gstin.length >= 12 ? { gstin, pan: gstin.slice(2, 12) } : { gstin });
  };

  /* ---- images ---- */
  const selectImage = (key: ImageKey, maxSide: number) => async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError(`${file.name} is not an image. Please choose an image file.`);
      return;
    }
    try {
      update(key, await readImage(file, maxSide));
      setError("");
    } catch {
      setError(`Could not read ${file.name}. Please choose another image.`);
    }
  };

  const addGallery = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, 10 - form.gallery.length);
    event.target.value = "";
    try {
      const images = await Promise.all(files.map((file) => readImage(file, 1200)));
      const added = images.map((img, i) => ({ ...img, id: `${Date.now()}-${i}` }));
      setForm((prev) => ({ ...prev, gallery: [...prev.gallery, ...added].slice(0, 10) }));
      setError("");
    } catch {
      setError("One of the images could not be read. Please try again.");
    }
  };

  const dropGallery = (target: number) => {
    if (dragIndex === null || dragIndex === target) return;
    const gallery = [...form.gallery];
    const [moved] = gallery.splice(dragIndex, 1);
    gallery.splice(target, 0, moved);
    update("gallery", gallery);
    setDragIndex(null);
  };

  /* ---- checks: every field is required ---- */
  const slugFormat = pattern(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens.");

  const checks: Check[] = [
    [1, "club-name", "Club Name", form.name],
    [1, "club-slug", "URL Slug", form.slug,
      (v) => slugFormat(v) || (takenSlugs.includes(v) ? "This URL is already used." : "")],
    [1, "club-city", "City", form.city],
    [1, "club-venue", "Venue", form.venue],
    [1, "club-capacity", "Capacity", form.capacity,
      (v) => (Number(v) >= 1 ? "" : "Capacity must be 1 or more.")],
    [1, "club-theme", "Theme", form.theme],
    [1, "club-logo", "Club Logo", form.logo],
    [1, "club-instagram", "Instagram URL", form.instagramUrl,
      pattern(/^https:\/\/(www\.)?instagram\.com\/\S+$/i, "Enter a link like https://www.instagram.com/yourclub")],
    [1, "club-body-font", "Body Font Family", form.bodyFont],
    [1, "club-btn-radius", "Button Border Radius", form.buttonRadius],
    ...BACKGROUNDS.map((bg): Check => [1, bg.id, bg.label, form[bg.image]]),
    [1, "club-custom-css", "Custom CSS", form.customCss],
    [2, "club-mdr", "Table MDR %", form.tableMdr, percent],
    [2, "club-gst", "Table GST %", form.tableGst, percent],
    [2, "billing-gstin", "GSTIN", form.billing.gstin,
      pattern(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN.")],
    [2, "billing-pan", "PAN", form.billing.pan,
      pattern(/^[A-Z]{5}\d{4}[A-Z]$/, "PAN looks like ABCDE1234F.")],
    [2, "billing-display-name", "Club Display Name", form.billing.displayName],
    [2, "billing-legal-name", "Legal Business Name", form.billing.legalName],
    [2, "billing-address", "Registered Address", form.billing.address],
    [2, "billing-state", "State", form.billing.state],
    [3, "club-gallery", "Branding Gallery", form.gallery.length || ""],
    ...PAGES.flatMap((page): Check[] => [
      [4, `page-${page.key}-title`, `${page.label} title`, form.miniSite[page.key]?.title],
      [4, `page-${page.key}-content`, `${page.label} content`, form.miniSite[page.key]?.content],
    ]),
  ];

  const problems = checks
    .map(([section, id, label, raw, check]) => {
      const value = String(raw ?? "").trim();
      const message = value ? check?.(value) || "" : `${label} is required.`;
      return { section, id, label, message };
    })
    .filter((p) => p.message);

  const sectionOf = (id: string) => checks.find((c) => c[1] === id)?.[0] ?? 1;

  const errorFor = (id: string) =>
    tried || touched[id] || checked[sectionOf(id)]
      ? problems.find((p) => p.id === id)?.message
      : undefined;

  const a11y = (id: string) => ({
    id,
    "aria-required": true,
    "aria-invalid": errorFor(id) ? true : undefined,
    "aria-describedby": errorFor(id) ? `${id}-error` : undefined,
  });

  const total = (section: number) => checks.filter((c) => c[0] === section).length;
  const left = (section: number) => problems.filter((p) => p.section === section).length;
  const progress = Math.round(((checks.length - problems.length) / checks.length) * 100);
  const advancedLeft = problems.filter((p) => ADVANCED_IDS.includes(p.id)).length;

  /* ---- navigation ---- */
  const goToField = (id: string) => {
    const page = PAGES.find((p) => id.startsWith(`page-${p.key}-`));
    if (page) setPageKey(page.key);
    if (ADVANCED_IDS.includes(id)) setAdvancedOpen(true);
    setStep(sectionOf(id));
    setPending(id);
  };

  /* focus the field after its step or tab is on screen */
  useEffect(() => {
    if (!pending) return;
    const field = document.getElementById(pending);
    if (!field) return;
    (field.closest(".cl-field, label") || field).scrollIntoView({ behavior: "smooth", block: "center" });
    field.focus({ preventScroll: true });
    setPending(null);
  }, [pending, advancedOpen, pageKey, step]);

  const handleBlur = (event: FocusEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (target.id && target.type !== "file") {
      setTouched((prev) => ({ ...prev, [target.id]: true }));
    }
  };

  const showStep = (number: number) => {
    setStep(number);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: "start" }));
  };

  const goNext = () => {
    const first = problems.find((p) => p.section === step);
    if (!first) return showStep(step + 1);
    setChecked((prev) => ({ ...prev, [step]: true }));
    goToField(first.id);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problems.length) return goToField(problems[0].id);
    if (saving) return;
    setSaving(true);
    setError("");
    const message = await onSave(form);
    if (message) {
      setError(message);
      setSaving(false);
    }
  };

  const gstRate = Number(form.tableGst) || 0;
  const mdrRate = Number(form.tableMdr) || 0;
  const activePage = PAGES.find((p) => p.key === pageKey) || PAGES[0];
  const titleId = `page-${activePage.key}-title`;
  const contentId = `page-${activePage.key}-content`;

  return (
    <form className="cl-editor" noValidate autoComplete="off" ref={formRef} onBlur={handleBlur} onSubmit={submit}>
      <div className="cl-editor-head">
        <div>
          <button className="cl-back" onClick={onClose} type="button">
            <ArrowLeft size={16} /> Back to Clubs
          </button>
          <h1>{isNew ? "Create Club" : `Edit Club — ${form.name || "Club"}`}</h1>
          <p>All fields are required. Complete the four steps.</p>
        </div>
        <div className="cl-progress">
          <div className="cl-progress-track" role="progressbar" aria-label="Form completion"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <span style={{ width: `${progress}%` }} />
          </div>
          <strong>{progress}% complete</strong>
        </div>
      </div>

      <nav aria-label="Form sections" className="cl-steps">
        {STEPS.map((label, i) => {
          const number = i + 1;
          const remaining = left(number);
          return (
            <button key={label} type="button" onClick={() => showStep(number)}
              aria-current={step === number ? "step" : undefined}
              className={`cl-step${remaining ? "" : " is-done"}`}>
              <span className="cl-step-mark">{remaining ? number : "✓"}</span>
              <span>
                <strong>{label}</strong>
                <small>{remaining ? `${total(number) - remaining} of ${total(number)} filled` : "Complete"}</small>
              </span>
            </button>
          );
        })}
      </nav>

      {error && <div className="cl-banner" role="alert">{error}</div>}

      <div className="cl-layout">
        <div>
          {/* STEP 1: BASICS & BRANDING */}
          <section className="cl-card" hidden={step !== 1}>
            <SectionHead icon={Building2} title="Club Identity" text="Public profile, logo and theme." />

            <div className="cl-grid">
              <Field id="club-name" label="Club Name" error={errorFor("club-name")}>
                <input {...a11y("club-name")} {...noAutofill("club-name")} type="text" placeholder="e.g. Bandra Gymkhana"
                  value={form.name} onChange={(e) => changeName(e.target.value)} />
              </Field>

              <Field id="club-slug" label="URL Slug" error={errorFor("club-slug")}
                hint={`Public URL preview: /clubs/${form.slug || "your-club-slug"}`}>
                <input {...a11y("club-slug")} type="text" placeholder="e.g. bandra-gymkhana" value={form.slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    update("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
                  }} />
              </Field>

              <Field id="club-city" label="City" error={errorFor("club-city")}>
                <input {...a11y("club-city")} {...noAutofill("club-city")} type="text"
                  value={form.city} onChange={(e) => update("city", e.target.value)} />
              </Field>

              <Field id="club-venue" label="Venue" error={errorFor("club-venue")}>
                <input {...a11y("club-venue")} {...noAutofill("club-venue")} type="text"
                  value={form.venue} onChange={(e) => update("venue", e.target.value)} />
              </Field>

              <Field id="club-capacity" label="Capacity" error={errorFor("club-capacity")}>
                <input {...a11y("club-capacity")} type="number" min="1"
                  value={form.capacity} onChange={(e) => update("capacity", e.target.value)} />
              </Field>

              <Field id="club-theme" label="Theme" error={errorFor("club-theme")}>
                <input {...a11y("club-theme")} type="text"
                  value={form.theme} onChange={(e) => update("theme", e.target.value)} />
              </Field>

              <Field id="club-logo" label="Club Logo" error={errorFor("club-logo")} full>
                <ImagePicker id="club-logo" label="Club logo" image={form.logo} variant="logo"
                  error={errorFor("club-logo")} onSelect={selectImage("logo", 600)}
                  onRemove={() => update("logo", null)} />
              </Field>
            </div>

            {/* ADVANCED BRANDING */}
            <div className="cl-accordion">
              <button aria-expanded={advancedOpen} className="cl-accordion-btn" type="button"
                onClick={() => setAdvancedOpen(!advancedOpen)}>
                <span>
                  <SlidersHorizontal size={16} />
                  Advanced Branding
                  <span className="cl-badge">{advancedLeft || "✓"}</span>
                </span>
                {advancedOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
              </button>

              {advancedOpen && (
                <div className="cl-accordion-body">
                  <div className="cl-grid">
                    <Field id="club-instagram" label="Instagram URL" error={errorFor("club-instagram")} full>
                      <input {...a11y("club-instagram")} type="url" placeholder="https://www.instagram.com/yourclub"
                        value={form.instagramUrl} onChange={(e) => update("instagramUrl", e.target.value)} />
                    </Field>

                    <Field id="club-body-font" label="Body Font Family" error={errorFor("club-body-font")}>
                      <input {...a11y("club-body-font")} type="text"
                        value={form.bodyFont} onChange={(e) => update("bodyFont", e.target.value)} />
                    </Field>

                    <Field id="club-btn-radius" label="Button Border Radius" error={errorFor("club-btn-radius")}>
                      <input {...a11y("club-btn-radius")} type="text"
                        value={form.buttonRadius} onChange={(e) => update("buttonRadius", e.target.value)} />
                    </Field>

                    <div className="cl-bg-grid cl-full">
                      {BACKGROUNDS.map((bg) => {
                        const value = Math.round(form[bg.opacity] * 100);
                        return (
                          <div className="cl-field" key={bg.id}>
                            <label htmlFor={bg.id}>{bg.label}<Star /></label>
                            <ImagePicker id={bg.id} label={bg.label} image={form[bg.image]}
                              opacity={form[bg.opacity]} variant="wide" error={errorFor(bg.id)}
                              onSelect={selectImage(bg.image, 1600)}
                              onRemove={() => update(bg.image, null)} />
                            <FieldError id={bg.id} message={errorFor(bg.id)} />

                            <div className="cl-opacity-head">
                              <label htmlFor={`${bg.id}-opacity`}>Background Opacity</label>
                              <span>{value}%</span>
                            </div>
                            <input id={`${bg.id}-opacity`} type="range" min="0" max="100" value={value}
                              onChange={(e) => update(bg.opacity, Number(e.target.value) / 100)} />
                            <small>0% hides the image, 100% shows it fully.</small>
                          </div>
                        );
                      })}
                    </div>

                    <Field id="club-custom-css" label="Custom CSS" error={errorFor("club-custom-css")} full>
                      <textarea {...a11y("club-custom-css")} className="cl-code" rows={7} spellCheck={false}
                        value={form.customCss} onChange={(e) => update("customCss", e.target.value)} />
                    </Field>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* STEP 2: FEES & BILLING */}
          <section className="cl-card" hidden={step !== 2}>
            <SectionHead icon={ReceiptText} title="Fees & Billing"
              text="Used for table bookings and GST invoices. Billing details are not shown on your public website." />

            <div className="cl-fees">
              <h4>Table Booking Fees</h4>
              <div className="cl-grid">
                <Field id="club-mdr" label="Table MDR %" error={errorFor("club-mdr")}
                  hint="Applies to every table booking for this club.">
                  <input {...a11y("club-mdr")} type="number" min="0" step="0.01" placeholder="1.75"
                    value={form.tableMdr} onChange={(e) => update("tableMdr", e.target.value)} />
                </Field>

                <Field id="club-gst" label="Table GST % (Included In Table Price)" error={errorFor("club-gst")}
                  hint="Already inside the table price, not added on top.">
                  <input {...a11y("club-gst")} type="number" min="0" step="0.1" placeholder="5"
                    value={form.tableGst} onChange={(e) => update("tableGst", e.target.value)} />
                </Field>
              </div>
              <p className="cl-example">
                Example: on a ₹1,000 table, GST inside the price is ₹
                {((1000 * gstRate) / (100 + gstRate)).toFixed(2)} and MDR is ₹{(10 * mdrRate).toFixed(2)}.
              </p>
            </div>

            <div className="cl-grid">
              <Field id="billing-gstin" label="GSTIN" error={errorFor("billing-gstin")}
                hint="15 characters. PAN fills in from this.">
                <input {...a11y("billing-gstin")} type="text" maxLength={15}
                  value={form.billing.gstin} onChange={(e) => changeGstin(e.target.value)} />
              </Field>

              <Field id="billing-pan" label="PAN" error={errorFor("billing-pan")} hint="10 characters, uppercase.">
                <input {...a11y("billing-pan")} type="text" maxLength={10} value={form.billing.pan}
                  onChange={(e) => updateBilling({ pan: e.target.value.toUpperCase() })} />
              </Field>

              <Field id="billing-display-name" label="Club Display Name" error={errorFor("billing-display-name")}
                hint="Cannot be changed after the club is created.">
                <input {...a11y("billing-display-name")} {...noAutofill("billing-display-name")} type="text"
                  disabled={Boolean(club?.billing?.displayName)} placeholder="Auto-filled from Club Name"
                  value={form.billing.displayName}
                  onChange={(e) => updateBilling({ displayName: e.target.value })} />
              </Field>

              <Field id="billing-legal-name" label="Legal Business Name" error={errorFor("billing-legal-name")}
                hint="As on GST registration.">
                <input {...a11y("billing-legal-name")} {...noAutofill("billing-legal-name")} type="text"
                  placeholder="Registered legal name" value={form.billing.legalName}
                  onChange={(e) => updateBilling({ legalName: e.target.value })} />
              </Field>

              <Field id="billing-address" label="Registered Address" error={errorFor("billing-address")} full>
                <textarea {...a11y("billing-address")} {...noAutofill("billing-address")} rows={3}
                  value={form.billing.address}
                  onChange={(e) => updateBilling({ address: e.target.value })} />
              </Field>

              <Field id="billing-state" label="State" error={errorFor("billing-state")}
                hint="Place of supply for GST invoices." full>
                <input {...a11y("billing-state")} {...noAutofill("billing-state")} type="text"
                  placeholder="e.g. Maharashtra" value={form.billing.state}
                  onChange={(e) => updateBilling({ state: e.target.value })} />
              </Field>
            </div>
          </section>

          {/* STEP 3: GALLERY */}
          <section className="cl-card" hidden={step !== 3}>
            <SectionHead icon={ImagePlus} title="Branding Gallery"
              text="At least 1 and up to 10 images for your public club page. Drag to reorder.">
              <div className="cl-count">{form.gallery.length} / 10 Images</div>
            </SectionHead>

            {form.gallery.length > 0 ? (
              <div className="cl-gallery">
                {form.gallery.map((img, index) => (
                  <div className="cl-gallery-item" draggable key={img.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDragStart={() => setDragIndex(index)}
                    onDrop={() => dropGallery(index)}>
                    <img alt={img.name} src={img.url} />
                    <button aria-label={`Remove ${img.name}`} type="button"
                      onClick={() => update("gallery", form.gallery.filter((g) => g.id !== img.id))}>
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <label className="cl-gallery-empty cl-pick" htmlFor="club-gallery" title="Choose images">
                No Gallery Images Yet. Click to add.
              </label>
            )}

            <label className={`cl-secondary cl-add-images${form.gallery.length >= 10 ? " is-disabled" : ""}`}>
              <ImagePlus size={16} />
              Add Images
              <input {...a11y("club-gallery")} accept="image/*" className="cl-hidden-input" type="file" multiple
                disabled={form.gallery.length >= 10} onChange={addGallery} />
            </label>
            <FieldError id="club-gallery" message={errorFor("club-gallery")} />
          </section>

          {/* STEP 4: MINI-SITE PAGES */}
          <section className="cl-card" hidden={step !== 4}>
            <SectionHead icon={Globe} title="Mini-site Pages" text="Choose a page, then write its title and content." />

            <div className="cl-tabs">
              {PAGES.map((page) => {
                const filled = !problems.some((p) => p.id.startsWith(`page-${page.key}-`));
                return (
                  <button aria-pressed={page.key === activePage.key} key={page.key} type="button"
                    className={`cl-tab${tried && !filled ? " has-error" : ""}`}
                    onClick={() => setPageKey(page.key)}>
                    {filled ? "✓ " : ""}{page.label}
                  </button>
                );
              })}
            </div>

            <div className="cl-grid" key={activePage.key}>
              <Field id={titleId} label="Page Title" error={errorFor(titleId)} full>
                <input {...a11y(titleId)} type="text" placeholder="Page Title"
                  value={form.miniSite[activePage.key]?.title ?? ""}
                  onChange={(e) => updatePage(activePage.key, "title", e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
              </Field>

              <Field id={contentId} label="Page Content" error={errorFor(contentId)} full>
                <textarea {...a11y(contentId)} rows={7} placeholder="Page Content"
                  value={form.miniSite[activePage.key]?.content ?? ""}
                  onChange={(e) => updatePage(activePage.key, "content", e.target.value)} />
              </Field>
            </div>
          </section>
        </div>

        {/* LIVE PREVIEW */}
        <aside aria-label="Live preview" className="cl-preview">
          <strong>Live preview</strong>
          <div className="cl-preview-card">
            {form.heroBackgroundImage && (
              <img alt="" className="cl-preview-hero" src={form.heroBackgroundImage.url}
                style={{ opacity: form.heroBackgroundOpacity }} />
            )}
            <div className="cl-preview-logo">
              {form.logo ? <img alt="" src={form.logo.url} /> : (form.name || "?").charAt(0).toUpperCase()}
            </div>
            <h4>{form.name || "Your club name"}</h4>
            <span>/clubs/{form.slug || "your-club-slug"}</span>
          </div>

          {problems.length > 0 && (
            <div className="cl-todo">
              <strong>Still needed ({problems.length})</strong>
              {problems.slice(0, 5).map((p) => (
                <button key={p.id} onClick={() => goToField(p.id)} type="button">{p.label}</button>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* STICKY ACTION BAR */}
      <div className="cl-footer">
        <label className="cl-toggle">
          <input type="checkbox" role="switch" checked={form.status === "Active"}
            onChange={(e) => update("status", e.target.checked ? "Active" : "Inactive")} />
          Active
        </label>

        <span aria-live="polite" className="cl-remaining">
          {problems.length
            ? `${problems.length} ${problems.length === 1 ? "field" : "fields"} left`
            : "All fields are complete"}
        </span>

        <button className="cl-secondary" onClick={onClose} type="button">Cancel</button>
        {step > 1 && (
          <button className="cl-secondary" key="back" type="button" onClick={() => showStep(step - 1)}>
            Back
          </button>
        )}
        {step < 4 && (
          <button className="cl-primary" key="next" type="button" onClick={goNext}>
            Next <ChevronRight size={16} />
          </button>
        )}
        {(step === 4 || !isNew) && (
          <button className="cl-primary" disabled={saving} key="save" type="submit">
            <Plus size={16} /> {saving ? "Saving..." : isNew ? "Create Club" : "Save Club"}
          </button>
        )}
      </div>
    </form>
  );
}

/* ---------- club list page ---------- */

export default function ClubsPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ club: Club | null } | null>(null); // club null = new

  const { can, canAccessClub, isClubRestricted } = useAuth();
  const canCreate = can("clubs", "create") && !isClubRestricted;
  const canEdit = can("clubs", "edit");
  const canDelete = can("clubs", "delete") && !isClubRestricted;

  const needle = filter.trim().toLowerCase();
  const rows = clubs.filter(
    (c) => canAccessClub(c.name) && `${c.name} ${c.city} ${c.venue}`.toLowerCase().includes(needle),
  );

  const loadClubs = async () => {
    setClubs(await fetchClubList());
    setLoadError("");
  };

  useEffect(() => {
    loadClubs()
      .catch((error) => setLoadError(errorText(error)))
      .finally(() => setLoading(false));
  }, []);

  /* the backend has no delete API, so the club is made inactive */
  const deactivate = async (c: Club) => {
    setMenuId(null);
    if (!window.confirm(`Deactivate ${c.name}?`)) return;
    try {
      await api(`/club/update/${c.id}`, "PUT", { name: c.name, slug: c.slug ?? "", isactive: false });
      await loadClubs();
    } catch (error) {
      window.alert(errorText(error));
    }
  };

  /* returns an error message, or "" when saved */
  const save = async (form: Form) => {
    const current = editor?.club;
    const payload: ClubPayload = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      isactive: form.status === "Active",
    };

    try {
      if (current) await api(`/club/update/${current.id}`, "PUT", payload);
      else await api("/club/add", "POST", payload);
    } catch (error) {
      return errorText(error);
    }

    /* the club is saved, so a reload error is only shown on the list */
    try {
      await loadClubs();
    } catch (error) {
      setLoadError(errorText(error));
    }

    setEditor(null);
    return "";
  };

  if (editor) {
    return (
      <main className="cl-page">
        <ClubEditor
          club={editor.club}
          takenSlugs={clubs.filter((c) => c.id !== editor.club?.id).map((c) => c.slug ?? "")}
          onClose={() => setEditor(null)}
          onSave={save}
        />
      </main>
    );
  }

  return (
    <main className="cl-page">
      <div className="cl-head">
        <h1>Clubs</h1>
        {canCreate && (
          <button type="button" className="cl-primary" onClick={() => setEditor({ club: null })}>
            <Plus size={17} /> Add Club
          </button>
        )}
      </div>

      {loadError && <div className="cl-banner" role="alert">{loadError}</div>}

      <section className="cl-card">
        <form className="cl-filters" onSubmit={(e) => { e.preventDefault(); setFilter(search); }}>
          <input aria-label="Search clubs" placeholder="Search club, city or venue" value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (!e.target.value) setFilter("");
            }} />
          <button type="submit" className="cl-secondary">Apply filters</button>
        </form>

        <div className="cl-scroll">
          <table className="cl-table">
            <thead>
              <tr>
                <th>Club</th>
                <th>City</th>
                <th>Venue</th>
                <th>Capacity</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>{c.city}</td>
                  <td>{c.venue}</td>
                  <td>{c.capacity || ""}</td>
                  <td className="cl-actions">
                    {(canEdit || canDelete) && (
                      <button type="button" className="cl-icon" aria-label={`Actions for ${c.name}`}
                        aria-expanded={menuId === c.id}
                        onClick={() => setMenuId(menuId === c.id ? null : c.id)}>
                        <MoreHorizontal size={18} />
                      </button>
                    )}

                    {menuId === c.id && (
                      <>
                        <div className="cl-away" onClick={() => setMenuId(null)} />
                        <div className="cl-menu">
                          {canEdit && (
                            <button type="button" onClick={() => { setMenuId(null); setEditor({ club: c }); }}>
                              <Pencil size={14} /> Edit
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" className="is-danger" onClick={() => deactivate(c)}>
                              <Trash2 size={14} /> Deactivate
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              ))}

              {!rows.length && (
                <tr>
                  <td colSpan={5} className="cl-empty">{loading ? "Loading clubs..." : "No clubs found."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
