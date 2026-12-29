"use client";

import { ChangeEvent, DragEvent, FocusEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Building2, ChevronDown, ChevronRight, Globe, ImagePlus,
  MoreHorizontal, Pencil, Plus, ReceiptText, SlidersHorizontal, Trash2, X,
} from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { ClubRecord as Club, saveClubs, useClubs } from "@/lib/clubStore";
import "./Club.css";

/* Change these to the pages your public club site has */
const MINI_SITE_SECTIONS = [
  { key: "about", label: "About" },
  { key: "contact", label: "Contact" },
  { key: "terms", label: "Terms" },
  { key: "privacy", label: "Privacy Policy" },
];

/* First two digits of a GSTIN are the state code */
const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab",
  "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi",
  "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam",
  "19": "West Bengal", "20": "Jharkhand", "21": "Odisha",
  "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra",
  "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala",
  "33": "Tamil Nadu", "34": "Puducherry",
  "35": "Andaman and Nicobar Islands", "36": "Telangana",
  "37": "Andhra Pradesh", "38": "Ladakh",
};

/* fields that live inside the "Advanced Branding" accordion */
const ADVANCED_IDS = new Set([
  "club-instagram", "club-body-font", "club-btn-radius",
  "club-page-bg", "club-hero-bg", "club-footer-bg", "club-custom-css",
]);

const STEPS = [
  [1, "Basics"],
  [2, "Fees & Billing"],
  [3, "Gallery"],
  [4, "Mini-site Pages"],
] as const;

type Img = { name: string; url: string };
type GalleryImg = Img & { id: string };

type Billing = {
  gstin: string;
  pan: string;
  displayName: string;
  legalName: string;
  address: string;
  state: string;
};

type Details = {
  slug: string;
  logo: Img | null;
  theme: string;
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
  gallery: GalleryImg[];
  miniSite: Record<string, { title?: string; content?: string }>;
  status: "Active" | "Inactive";
};

type Form = Details & { name: string; city: string; venue: string; capacity: string };
type FullClub = Club & Partial<Details>;
type Field = [number, string, string, unknown, ((value: unknown) => string)?];

const text = (value: unknown) => String(value ?? "").trim();

const slugify = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const matches = (pattern: RegExp, message: string) => (value: unknown) =>
  pattern.test(text(value)) ? "" : message;

const inPercentRange = (value: unknown) =>
  Number(value) >= 0 && Number(value) <= 100 ? "" : "Enter a value from 0 to 100.";

/* Shrinks an image before saving, so it does not fill up browser storage */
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

const toForm = (club: FullClub | null): Form => ({
  name: club?.name ?? "",
  city: club?.city ?? "",
  venue: club?.venue ?? "",
  capacity: club ? String(club.capacity) : "",
  slug: club?.slug ?? slugify(club?.name ?? ""),
  logo: club?.logo ?? null,
  theme: club?.theme ?? "Dark",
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

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <small className="cl-error" id={`${id}-error`}>
      {message}
    </small>
  );
}

const Star = () => <b aria-hidden="true"> *</b>;

/* Stops Safari contact AutoFill and password managers from adding icons in a box.
   Safari ignores autocomplete="off" but skips fields whose name contains "search". */
const noAutofill = (key: string) => ({
  name: `${key}-search`,
  autoComplete: "off",
  "data-lpignore": "true",
  "data-1p-ignore": true,
  "data-bwignore": true,
  "data-form-type": "other",
});

/* Image selection: click or drop a file, see the preview, change or remove it */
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
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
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
        <input
          accept="image/*"
          aria-invalid={error ? true : undefined}
          aria-required="true"
          aria-describedby={error ? `${id}-error` : undefined}
          className="cl-hidden-input"
          id={id}
          onChange={change}
          type="file"
        />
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

function BackgroundField({
  id, label, image, opacity, error, onSelect, onRemove, onOpacity,
}: {
  id: string;
  label: string;
  image: Img | null;
  opacity: number;
  error?: string;
  onSelect: (file: File) => void;
  onRemove: () => void;
  onOpacity: (value: number) => void;
}) {
  const percent = Math.round(opacity * 100);

  return (
    <div className="cl-field">
      <label htmlFor={id}>{label}<Star /></label>
      <ImagePicker id={id} label={label} image={image} opacity={opacity} variant="wide"
        error={error} onSelect={onSelect} onRemove={onRemove} />
      <FieldError id={id} message={error} />

      <div className="cl-opacity-head">
        <label htmlFor={`${id}-opacity`}>Background Opacity</label>
        <span>{percent}%</span>
      </div>
      <input
        id={`${id}-opacity`}
        max="100"
        min="0"
        onChange={(e) => onOpacity(Number(e.target.value) / 100)}
        type="range"
        value={percent}
      />
      <small>0% hides the image, 100% shows it fully.</small>
    </div>
  );
}

function SectionHead({
  icon: Icon, title, text: subtitle, children,
}: {
  icon: typeof Building2;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="cl-section-head">
      <div aria-hidden="true" className="cl-section-icon">
        <Icon size={18} />
      </div>
      <div className="cl-grow">
        <h3>{title}</h3>
        <p>{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

function ClubEditor({
  club, takenSlugs, onClose, onSave,
}: {
  club: FullClub | null;
  takenSlugs: string[];
  onClose: () => void;
  onSave: (form: Form) => boolean;
}) {
  const isNew = club === null;
  const [form, setForm] = useState<Form>(() => toForm(club));
  const [step, setStep] = useState(1);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [pageKey, setPageKey] = useState(MINI_SITE_SECTIONS[0].key);
  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [slugEdited, setSlugEdited] = useState(!isNew);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const update = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const updateBilling = (patch: Partial<Billing>) =>
    setForm((prev) => ({ ...prev, billing: { ...prev.billing, ...patch } }));

  const updateMiniSite = (key: string, part: "title" | "content", value: string) =>
    setForm((prev) => ({
      ...prev,
      miniSite: { ...prev.miniSite, [key]: { ...prev.miniSite[key], [part]: value } },
    }));

  const changeName = (name: string) =>
    setForm((prev) => ({
      ...prev,
      name,
      slug: slugEdited ? prev.slug : slugify(name),
      billing:
        isNew && (prev.billing.displayName === "" || prev.billing.displayName === prev.name)
          ? { ...prev.billing, displayName: name }
          : prev.billing,
    }));

  const changeGstin = (raw: string) => {
    const gstin = raw.toUpperCase();
    const patch: Partial<Billing> = { gstin };
    if (gstin.length >= 12) patch.pan = gstin.slice(2, 12);
    const state = GST_STATES[gstin.slice(0, 2)];
    if (state) patch.state = state;
    updateBilling(patch);
  };

  /* ---- images ---- */
  type ImageKey = "logo" | "pageBackgroundImage" | "heroBackgroundImage" | "footerBackgroundImage";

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

  const removeImage = (key: ImageKey) => update(key, null);

  const addGallery = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const files = Array.from(input.files ?? []).slice(0, 10 - form.gallery.length);
    input.value = "";
    try {
      const images = await Promise.all(files.map((file) => readImage(file, 1200)));
      setForm((prev) => ({
        ...prev,
        gallery: [
          ...prev.gallery,
          ...images.map((img, i) => ({ ...img, id: `${Date.now()}-${i}` })),
        ].slice(0, 10),
      }));
      setError("");
    } catch {
      setError("One of the images could not be read. Please try again.");
    }
  };

  const dropGallery = (target: number) => {
    if (dragIndex === null || dragIndex === target) return;
    setForm((prev) => {
      const gallery = [...prev.gallery];
      const [moved] = gallery.splice(dragIndex, 1);
      gallery.splice(target, 0, moved);
      return { ...prev, gallery };
    });
    setDragIndex(null);
  };

  /* ---- every field is required: drives counters, ticks and messages ---- */
  const slugFormat = matches(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and single hyphens.",
  );

  /* [section, id, label, value, format check] */
  const fields: Field[] = [
    [1, "club-name", "Club Name", form.name],
    [1, "club-slug", "URL Slug", form.slug,
      (value) => slugFormat(value) || (takenSlugs.includes(text(value)) ? "This URL is already used." : "")],
    [1, "club-city", "City", form.city],
    [1, "club-venue", "Venue", form.venue],
    [1, "club-capacity", "Capacity", form.capacity,
      (value) => (Number(value) >= 1 ? "" : "Capacity must be 1 or more.")],
    [1, "club-logo", "Club Logo", form.logo],
    [1, "club-theme", "Theme", form.theme],
    [1, "club-instagram", "Instagram URL", form.instagramUrl,
      matches(/^https:\/\/(www\.)?instagram\.com\/[^\s]+$/i, "Enter a link like https://www.instagram.com/yourclub")],
    [1, "club-body-font", "Body Font Family", form.bodyFont],
    [1, "club-btn-radius", "Button Border Radius", form.buttonRadius],
    [1, "club-page-bg", "Page Background Image", form.pageBackgroundImage],
    [1, "club-hero-bg", "Hero Background Image", form.heroBackgroundImage],
    [1, "club-footer-bg", "Footer Background Image", form.footerBackgroundImage],
    [1, "club-custom-css", "Custom CSS", form.customCss],
    [2, "club-mdr", "Table MDR %", form.tableMdr, inPercentRange],
    [2, "club-gst", "Table GST %", form.tableGst, inPercentRange],
    [2, "billing-gstin", "GSTIN", form.billing.gstin,
      matches(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN.")],
    [2, "billing-pan", "PAN", form.billing.pan,
      matches(/^[A-Z]{5}\d{4}[A-Z]$/, "PAN looks like ABCDE1234F.")],
    [2, "billing-display-name", "Club Display Name", form.billing.displayName],
    [2, "billing-legal-name", "Legal Business Name", form.billing.legalName],
    [2, "billing-address", "Registered Address", form.billing.address],
    [2, "billing-state", "State", form.billing.state],
    [3, "club-gallery", "Branding Gallery", form.gallery.length ? "yes" : ""],
    ...MINI_SITE_SECTIONS.flatMap((page): Field[] => [
      [4, `page-${page.key}-title`, `${page.label} title`, form.miniSite[page.key]?.title],
      [4, `page-${page.key}-content`, `${page.label} content`, form.miniSite[page.key]?.content],
    ]),
  ];

  const problems = fields
    .map(([section, id, label, value, check]) => ({
      section,
      id,
      label,
      message: text(value) === "" ? `${label} is required.` : check?.(value) || "",
    }))
    .filter((item) => item.message);
  const problemById: Record<string, string> = Object.fromEntries(
    problems.map((p) => [p.id, p.message]),
  );

  const sectionOf = (id: string) => fields.find((f) => f[1] === id)?.[0] ?? 1;
  const errorFor = (id: string) =>
    tried || touched[id] || checked[sectionOf(id)] ? problemById[id] : undefined;
  const note = (id: string) => <FieldError id={id} message={errorFor(id)} />;
  const a11y = (id: string) => ({
    "aria-required": true,
    "aria-invalid": errorFor(id) ? true : undefined,
    "aria-describedby": errorFor(id) ? `${id}-error` : undefined,
  });

  const total = (section: number) => fields.filter((f) => f[0] === section).length;
  const left = (section: number) => problems.filter((p) => p.section === section).length;
  const progress = Math.round(((fields.length - problems.length) / fields.length) * 100);
  const advancedLeft = problems.filter((p) => ADVANCED_IDS.has(p.id)).length;

  /* opens the right step or tab first, then focuses the field */
  const goToField = (id: string) => {
    const page = MINI_SITE_SECTIONS.find(
      ({ key }) => id === `page-${key}-title` || id === `page-${key}-content`,
    );
    if (page) setPageKey(page.key);
    setStep(sectionOf(id));
    if (ADVANCED_IDS.has(id)) setAdvancedOpen(true);
    setPending(id);
  };

  useEffect(() => {
    if (!pending) return;
    const field = document.getElementById(pending);
    if (!field) return;
    const target = field.closest(".cl-field, label") || field;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    field.focus({ preventScroll: true });
    setPending(null);
  }, [pending, advancedOpen, pageKey, step]);

  const handleBlur = (event: FocusEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (target.id && target.type !== "file") {
      setTouched((prev) => ({ ...prev, [target.id]: true }));
    }
  };

  /* one step on screen at a time, always starting from its top */
  const showStep = (number: number) => {
    setStep(number);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: "start" }));
  };

  const goNext = () => {
    const first = problems.find((p) => p.section === step);
    if (first) {
      setChecked((prev) => ({ ...prev, [step]: true }));
      goToField(first.id);
      return;
    }
    showStep(step + 1);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problems.length) {
      goToField(problems[0].id);
      return;
    }
    if (!onSave(form)) {
      setError("Could not save. The images may be too large. Remove some and try again.");
    }
  };

  const gstRate = Number(form.tableGst) || 0;
  const mdrRate = Number(form.tableMdr) || 0;
  const activePage =
    MINI_SITE_SECTIONS.find((page) => page.key === pageKey) || MINI_SITE_SECTIONS[0];
  const displayNameLocked = Boolean(club?.billing?.displayName);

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
          <div
            aria-label="Form completion"
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={progress}
            className="cl-progress-track"
            role="progressbar"
          >
            <span style={{ width: `${progress}%` }} />
          </div>
          <strong>{progress}% complete</strong>
        </div>
      </div>

      <nav aria-label="Form sections" className="cl-steps">
        {STEPS.map(([number, label]) => (
          <button
            aria-current={step === number ? "step" : undefined}
            className={`cl-step${left(number) ? "" : " is-done"}`}
            key={number}
            onClick={() => showStep(number)}
            type="button"
          >
            <span className="cl-step-mark">{left(number) ? number : "✓"}</span>
            <span>
              <strong>{label}</strong>
              <small>
                {left(number)
                  ? `${total(number) - left(number)} of ${total(number)} filled`
                  : "Complete"}
              </small>
            </span>
          </button>
        ))}
      </nav>

      {error && <div className="cl-banner" role="alert">{error}</div>}

      <div className="cl-layout">
        <div>
          {/* STEP 1: BASICS & BRANDING */}
          <section className="cl-card" hidden={step !== 1}>
            <SectionHead icon={Building2} title="Club Identity" text="Public profile, logo and theme." />

            <div className="cl-grid">
              <div className="cl-field">
                <label htmlFor="club-name">Club Name<Star /></label>
                <input {...a11y("club-name")} {...noAutofill("club-name")} id="club-name" type="text" placeholder="e.g. Bandra Gymkhana"
                  value={form.name} onChange={(e) => changeName(e.target.value)} />
                {note("club-name")}
              </div>

              <div className="cl-field">
                <label htmlFor="club-slug">URL Slug<Star /></label>
                <input {...a11y("club-slug")} id="club-slug" type="text" placeholder="e.g. bandra-gymkhana"
                  value={form.slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    update("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
                  }} />
                <small>Public URL preview: /clubs/{form.slug || "your-club-slug"}</small>
                {note("club-slug")}
              </div>

              <div className="cl-field">
                <label htmlFor="club-city">City<Star /></label>
                <input {...a11y("club-city")} {...noAutofill("club-city")} id="club-city" type="text" value={form.city}
                  onChange={(e) => update("city", e.target.value)} />
                {note("club-city")}
              </div>

              <div className="cl-field">
                <label htmlFor="club-venue">Venue<Star /></label>
                <input {...a11y("club-venue")} {...noAutofill("club-venue")} id="club-venue" type="text" value={form.venue}
                  onChange={(e) => update("venue", e.target.value)} />
                {note("club-venue")}
              </div>

              <div className="cl-field">
                <label htmlFor="club-capacity">Capacity<Star /></label>
                <input {...a11y("club-capacity")} id="club-capacity" type="number" min="1" value={form.capacity}
                  onChange={(e) => update("capacity", e.target.value)} />
                {note("club-capacity")}
              </div>

              <div className="cl-field">
                <label htmlFor="club-theme">Theme<Star /></label>
                <input {...a11y("club-theme")} id="club-theme" type="text" value={form.theme}
                  onChange={(e) => update("theme", e.target.value)} />
                {note("club-theme")}
              </div>

              <div className="cl-field cl-full">
                <label htmlFor="club-logo">Club Logo<Star /></label>
                <ImagePicker id="club-logo" label="Club logo" image={form.logo} variant="logo"
                  error={errorFor("club-logo")}
                  onSelect={selectImage("logo", 600)}
                  onRemove={() => removeImage("logo")} />
                {note("club-logo")}
              </div>
            </div>

            {/* ADVANCED BRANDING */}
            <div className="cl-accordion">
              <button aria-expanded={advancedOpen} className="cl-accordion-btn" type="button"
                onClick={() => setAdvancedOpen((prev) => !prev)}>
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
                    <div className="cl-field cl-full">
                      <label htmlFor="club-instagram">Instagram URL<Star /></label>
                      <input {...a11y("club-instagram")} id="club-instagram" type="url"
                        placeholder="https://www.instagram.com/yourclub" value={form.instagramUrl}
                        onChange={(e) => update("instagramUrl", e.target.value)} />
                      {note("club-instagram")}
                    </div>

                    <div className="cl-field">
                      <label htmlFor="club-body-font">Body Font Family<Star /></label>
                      <input {...a11y("club-body-font")} id="club-body-font" type="text" value={form.bodyFont}
                        onChange={(e) => update("bodyFont", e.target.value)} />
                      {note("club-body-font")}
                    </div>

                    <div className="cl-field">
                      <label htmlFor="club-btn-radius">Button Border Radius<Star /></label>
                      <input {...a11y("club-btn-radius")} id="club-btn-radius" type="text" value={form.buttonRadius}
                        onChange={(e) => update("buttonRadius", e.target.value)} />
                      {note("club-btn-radius")}
                    </div>

                    <div className="cl-bg-grid cl-full">
                      <BackgroundField id="club-page-bg" label="Page Background Image"
                        image={form.pageBackgroundImage} opacity={form.pageBackgroundOpacity}
                        error={errorFor("club-page-bg")}
                        onSelect={selectImage("pageBackgroundImage", 1600)}
                        onRemove={() => removeImage("pageBackgroundImage")}
                        onOpacity={(value) => update("pageBackgroundOpacity", value)} />
                      <BackgroundField id="club-hero-bg" label="Hero Background Image"
                        image={form.heroBackgroundImage} opacity={form.heroBackgroundOpacity}
                        error={errorFor("club-hero-bg")}
                        onSelect={selectImage("heroBackgroundImage", 1600)}
                        onRemove={() => removeImage("heroBackgroundImage")}
                        onOpacity={(value) => update("heroBackgroundOpacity", value)} />
                      <BackgroundField id="club-footer-bg" label="Footer Background Image"
                        image={form.footerBackgroundImage} opacity={form.footerBackgroundOpacity}
                        error={errorFor("club-footer-bg")}
                        onSelect={selectImage("footerBackgroundImage", 1600)}
                        onRemove={() => removeImage("footerBackgroundImage")}
                        onOpacity={(value) => update("footerBackgroundOpacity", value)} />
                    </div>

                    <div className="cl-field cl-full">
                      <label htmlFor="club-custom-css">Custom CSS<Star /></label>
                      <textarea {...a11y("club-custom-css")} className="cl-code" id="club-custom-css" rows={7}
                        spellCheck={false} value={form.customCss}
                        onChange={(e) => update("customCss", e.target.value)} />
                      {note("club-custom-css")}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* STEP 2: TABLE FEES & BILLING */}
          <section className="cl-card" hidden={step !== 2}>
            <SectionHead icon={ReceiptText} title="Fees & Billing"
              text="Used for table bookings and GST invoices. Billing details are not shown on your public website." />

            <div className="cl-fees">
              <h4>Table Booking Fees</h4>
              <div className="cl-grid">
                <div className="cl-field">
                  <label htmlFor="club-mdr">Table MDR %<Star /></label>
                  <input {...a11y("club-mdr")} id="club-mdr" type="number" min="0" step="0.01" placeholder="1.75"
                    value={form.tableMdr} onChange={(e) => update("tableMdr", e.target.value)} />
                  <small>Applies to every table booking for this club.</small>
                  {note("club-mdr")}
                </div>

                <div className="cl-field">
                  <label htmlFor="club-gst">Table GST % (Included In Table Price)<Star /></label>
                  <input {...a11y("club-gst")} id="club-gst" type="number" min="0" step="0.1" placeholder="5"
                    value={form.tableGst} onChange={(e) => update("tableGst", e.target.value)} />
                  <small>Already inside the table price, not added on top.</small>
                  {note("club-gst")}
                </div>
              </div>
              <p className="cl-example">
                Example: on a ₹1,000 table, GST inside the price is ₹
                {((1000 * gstRate) / (100 + gstRate)).toFixed(2)} and MDR is ₹
                {(10 * mdrRate).toFixed(2)}.
              </p>
            </div>

            <div className="cl-grid">
              <div className="cl-field">
                <label htmlFor="billing-gstin">GSTIN<Star /></label>
                <input {...a11y("billing-gstin")} id="billing-gstin" type="text" maxLength={15}
                  value={form.billing.gstin} onChange={(e) => changeGstin(e.target.value)} />
                <small>15 characters. PAN and State fill in from this.</small>
                {note("billing-gstin")}
              </div>

              <div className="cl-field">
                <label htmlFor="billing-pan">PAN<Star /></label>
                <input {...a11y("billing-pan")} id="billing-pan" type="text" maxLength={10}
                  value={form.billing.pan}
                  onChange={(e) => updateBilling({ pan: e.target.value.toUpperCase() })} />
                <small>10 characters, uppercase.</small>
                {note("billing-pan")}
              </div>

              <div className="cl-field">
                <label htmlFor="billing-display-name">Club Display Name<Star /></label>
                <input {...a11y("billing-display-name")} {...noAutofill("billing-display-name")} id="billing-display-name" type="text"
                  disabled={displayNameLocked} placeholder="Auto-filled from Club Name"
                  value={form.billing.displayName}
                  onChange={(e) => updateBilling({ displayName: e.target.value })} />
                <small>Cannot be changed after the club is created.</small>
                {note("billing-display-name")}
              </div>

              <div className="cl-field">
                <label htmlFor="billing-legal-name">Legal Business Name<Star /></label>
                <input {...a11y("billing-legal-name")} {...noAutofill("billing-legal-name")} id="billing-legal-name" type="text"
                  placeholder="Registered legal name" value={form.billing.legalName}
                  onChange={(e) => updateBilling({ legalName: e.target.value })} />
                <small>As on GST registration.</small>
                {note("billing-legal-name")}
              </div>

              <div className="cl-field cl-full">
                <label htmlFor="billing-address">Registered Address<Star /></label>
                <textarea {...a11y("billing-address")} {...noAutofill("billing-address")} id="billing-address" rows={3}
                  value={form.billing.address}
                  onChange={(e) => updateBilling({ address: e.target.value })} />
                {note("billing-address")}
              </div>

              <div className="cl-field cl-full">
                <label htmlFor="billing-state">State<Star /></label>
                <input {...a11y("billing-state")} {...noAutofill("billing-state")} id="billing-state" type="text" placeholder="e.g. Maharashtra"
                  value={form.billing.state}
                  onChange={(e) => updateBilling({ state: e.target.value })} />
                <small>Place of supply for GST invoices.</small>
                {note("billing-state")}
              </div>
            </div>
          </section>

          {/* STEP 3: BRANDING GALLERY */}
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
              <input {...a11y("club-gallery")} accept="image/*" className="cl-hidden-input" id="club-gallery"
                disabled={form.gallery.length >= 10} multiple onChange={addGallery} type="file" />
            </label>
            {note("club-gallery")}
          </section>

          {/* STEP 4: MINI-SITE PAGES */}
          <section className="cl-card" hidden={step !== 4}>
            <SectionHead icon={Globe} title="Mini-site Pages"
              text="Choose a page, then write its title and content." />

            <div className="cl-tabs">
              {MINI_SITE_SECTIONS.map((page) => {
                const filled =
                  !problemById[`page-${page.key}-title`] && !problemById[`page-${page.key}-content`];
                return (
                  <button aria-pressed={page.key === activePage.key} key={page.key} type="button"
                    className={`cl-tab${tried && !filled ? " has-error" : ""}`}
                    onClick={() => setPageKey(page.key)}>
                    {filled ? "✓ " : ""}
                    {page.label}
                  </button>
                );
              })}
            </div>

            <div className="cl-grid" key={activePage.key}>
              <div className="cl-field cl-full">
                <label htmlFor={`page-${activePage.key}-title`}>Page Title<Star /></label>
                <input {...a11y(`page-${activePage.key}-title`)} id={`page-${activePage.key}-title`}
                  type="text" placeholder="Page Title"
                  value={form.miniSite[activePage.key]?.title ?? ""}
                  onChange={(e) => updateMiniSite(activePage.key, "title", e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
                {note(`page-${activePage.key}-title`)}
              </div>
              <div className="cl-field cl-full">
                <label htmlFor={`page-${activePage.key}-content`}>Page Content<Star /></label>
                <textarea {...a11y(`page-${activePage.key}-content`)} id={`page-${activePage.key}-content`}
                  rows={7} placeholder="Page Content"
                  value={form.miniSite[activePage.key]?.content ?? ""}
                  onChange={(e) => updateMiniSite(activePage.key, "content", e.target.value)} />
                {note(`page-${activePage.key}-content`)}
              </div>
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
              {problems.slice(0, 5).map((item) => (
                <button key={item.id} onClick={() => goToField(item.id)} type="button">
                  {item.label}
                </button>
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
          <button className="cl-primary" key="save" type="submit">
            <Plus size={16} /> {isNew ? "Create Club" : "Save Club"}
          </button>
        )}
      </div>
    </form>
  );
}

export default function ClubsPage() {
  const clubs = useClubs() as FullClub[];
  const { can, canAccessClub, isClubRestricted } = useAuth();
  const canCreate = can("clubs", "create") && !isClubRestricted;
  const canEdit = can("clubs", "edit");
  const canDelete = can("clubs", "delete") && !isClubRestricted;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [menuId, setMenuId] = useState<number | null>(null);
  const [editor, setEditor] = useState<{ club: FullClub | null } | null>(null); // club null = new

  const needle = filter.trim().toLowerCase();
  const rows = clubs.filter(
    (c) =>
      canAccessClub(c.name) &&
      `${c.name} ${c.city} ${c.venue}`.toLowerCase().includes(needle)
  );

  const openEdit = (club: FullClub) => {
    setMenuId(null);
    setEditor({ club });
  };

  const remove = (c: FullClub) => {
    setMenuId(null);
    if (window.confirm(`Delete ${c.name}?`)) {
      saveClubs(clubs.filter((x) => x.id !== c.id));
    }
  };

  const save = (form: Form) => {
    const id = editor?.club?.id ?? Date.now();
    const record: FullClub = {
      ...editor?.club,
      ...form,
      id,
      name: form.name.trim(),
      city: form.city.trim(),
      venue: form.venue.trim(),
      capacity: Number(form.capacity),
    };
    const next = editor?.club
      ? clubs.map((c) => (c.id === id ? record : c))
      : [...clubs, record];

    try {
      saveClubs(next);
    } catch {
      return false;
    }
    setEditor(null);
    return true;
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

      <section className="cl-card">
        <form
          className="cl-filters"
          onSubmit={(e) => {
            e.preventDefault();
            setFilter(search);
          }}
        >
          <input
            aria-label="Search clubs"
            placeholder="Search club, city or venue"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (!e.target.value) setFilter("");
            }}
          />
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
                  <td>{c.capacity}</td>
                  <td className="cl-actions">
                    {(canEdit || canDelete) && (
                      <>
                        <button
                          type="button"
                          className="cl-icon"
                          aria-label={`Actions for ${c.name}`}
                          aria-expanded={menuId === c.id}
                          onClick={() => setMenuId(menuId === c.id ? null : c.id)}
                        >
                          <MoreHorizontal size={18} />
                        </button>

                        {menuId === c.id && (
                          <>
                            <div className="cl-away" onClick={() => setMenuId(null)} />
                            <div className="cl-menu">
                              {canEdit && (
                                <button type="button" onClick={() => openEdit(c)}>
                                  <Pencil size={14} /> Edit
                                </button>
                              )}
                              {canDelete && (
                                <button type="button" className="is-danger" onClick={() => remove(c)}>
                                  <Trash2 size={14} /> Delete
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}

              {!rows.length && (
                <tr>
                  <td colSpan={5} className="cl-empty">No clubs found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
