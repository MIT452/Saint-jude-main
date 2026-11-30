import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import { Camera, CheckCircle2, Info, Pencil } from "lucide-react";
import { useSelector } from "react-redux";
import type { RootState } from "../redux";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

/* =========================================================
   Profil du chatbot : enregistré dans la base (Neon),
   modifiable par le Propriétaire / Administrateur.
========================================================= */
type Profile = { name: string; about: string; welcome: string; photo: string };

const DEFAULTS: Profile = {
  name: "Assistant Jude",
  about:
    "Je suis l’assistant virtuel de SAINT-JUDE, une intelligence artificielle. Je vous aide pour le transport maritime de vos marchandises.",
  welcome:
    "Bonjour ! Dites-moi ce que vous souhaitez envoyer, ou posez-moi une question sur nos bateaux et nos voyages.",
  photo: "",
};
const DEFAULT_PHOTO = "/chatbot.jpg"; // image du dossier public/

const ROLE_LABEL = "Assistant IA – Réservations";
const ABILITIES = [
  "Répondre à vos questions sur les bateaux et les voyages",
  "Préparer une réservation et afficher son récapitulatif",
  "Annuler la réservation sélectionnée, après votre accord",
  "Écouter votre message au micro (en français, selon le navigateur)",
];
const LIMITS = [
  "Une nouvelle réservation n’est enregistrée qu’après votre confirmation",
  "Je peux me tromper : vérifiez les informations importantes",
];

const BASE = String(import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "").replace(/\/api$/i, "");
const URL_PROFILE = `${BASE}/api/assistant-profile`;

/* ---------- Mémoire partagée : tous les avatars se mettent à jour ensemble ---------- */
let saved: Profile = { name: "", about: "", welcome: "", photo: "" };
let current: Profile = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

const publish = (p: Partial<Profile>) => {
  saved = { name: p.name ?? "", about: p.about ?? "", welcome: p.welcome ?? "", photo: p.photo ?? "" };
  // Un champ vide reprend la valeur par défaut
  current = {
    name: saved.name || DEFAULTS.name,
    about: saved.about || DEFAULTS.about,
    welcome: saved.welcome || DEFAULTS.welcome,
    photo: saved.photo,
  };
  listeners.forEach((l) => l());
};

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const res = await fetch(URL_PROFILE, { credentials: "include" });
    if (!res.ok) throw new Error(String(res.status));
    publish(await res.json());
  } catch {
    loaded = false; // valeurs par défaut ; nouvel essai à la prochaine ouverture
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useAssistantProfile() {
  const profile = useSyncExternalStore(subscribe, () => current);
  useEffect(() => {
    void load();
  }, []);
  return profile;
}

/* ---------- Avatar : photo choisie, sinon /chatbot.jpg, sinon dessin ---------- */
export function AssistantAvatar({ className = "h-10 w-10" }: { className?: string }) {
  const { photo } = useAssistantProfile();
  const src = photo || DEFAULT_PHOTO;
  const [failed, setFailed] = useState("");
  const base = `${className} shrink-0 rounded-full`;
  if (failed !== src) {
    return <img src={src} alt="Assistant IA" onError={() => setFailed(src)} className={`${base} object-cover`} />;
  }
  return (
    <svg viewBox="0 0 64 64" className={base} aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="#1d4ed8" />
      <line x1="32" y1="11" x2="32" y2="18" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="10" r="3.5" fill="#fbbf24" />
      <rect x="15" y="18" width="34" height="28" rx="12" fill="#fff" />
      <circle cx="25" cy="30" r="4" fill="#0f172a" />
      <circle cx="39" cy="30" r="4" fill="#0f172a" />
      <path d="M26 38q6 5 12 0" fill="none" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

// Recadre en carré et réduit à 256 px (JPEG)
const resizeImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image"));
    };
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const size = Math.min(256, side);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error("canvas"));
      ctx.fillStyle = "#fff"; // fond blanc pour les PNG transparents
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.src = url;
  });

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

/* ---------- Formulaire réservé à l'administrateur ---------- */
function EditForm({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState<Profile>(() => ({
    name: current.name,
    about: current.about,
    welcome: current.welcome,
    photo: saved.photo,
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    if (!["image/jpeg", "image/png"].includes(f.type)) return setError("Choisissez une image JPG ou PNG.");
    if (f.size > 8 * 1024 * 1024) return setError("Image trop lourde (8 Mo maximum).");
    try {
      const photo = await resizeImage(f);
      setForm((p) => ({ ...p, photo }));
    } catch {
      setError("Impossible de lire cette image.");
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(URL_PROFILE, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Erreur ${res.status}`);
      publish(data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="flex flex-col items-center gap-2">
        {form.photo ? (
          <img src={form.photo} alt="" className="h-24 w-24 rounded-full object-cover" />
        ) : (
          <img src={DEFAULT_PHOTO} alt="" className="h-24 w-24 rounded-full object-cover" />
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
            <Camera className="mr-2 h-4 w-4" /> Changer la photo
          </Button>
          {form.photo && (
            <Button type="button" variant="ghost" onClick={() => setForm((p) => ({ ...p, photo: "" }))}>
              Photo par défaut
            </Button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={onPhoto} />
      </div>

      <label className="block text-sm font-medium text-slate-800">
        Nom
        <input className={field} maxLength={60} value={form.name}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
      </label>
      <label className="block text-sm font-medium text-slate-800">
        Présentation
        <textarea className={field} rows={3} maxLength={500} value={form.about}
          onChange={(e) => setForm((p) => ({ ...p, about: e.target.value }))} />
      </label>
      <label className="block text-sm font-medium text-slate-800">
        Message d’accueil
        <textarea className={field} rows={3} maxLength={500} value={form.welcome}
          onChange={(e) => setForm((p) => ({ ...p, welcome: e.target.value }))} />
      </label>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
        <Button type="submit" disabled={busy} className="bg-blue-600 text-white hover:bg-blue-700">
          {busy ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}

/** Avatar cliquable : ouvre la fiche « Profil de l'assistant ». */
export default function AssistantProfile() {
  const p = useAssistantProfile();
  const role = useSelector((state: RootState) => state.users.currentUser?.role);
  const canEdit = /propri|admin/i.test(String(role ?? "")); // le serveur revérifie le droit
  const [editing, setEditing] = useState(false);

  return (
    <Dialog onOpenChange={() => setEditing(false)}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="Voir le profil de l’assistant"
          title="Voir le profil"
          className="relative shrink-0 rounded-full ring-4 ring-blue-50 transition hover:ring-blue-200 focus-visible:outline-none focus-visible:ring-blue-400"
        >
          <AssistantAvatar className="h-12 w-12 sm:h-14 sm:w-14" />
          <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white">
            <Info className="h-3 w-3" />
          </span>
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white">
        {editing ? (
          <>
            <DialogTitle className="text-lg text-slate-900">Modifier le profil du chatbot</DialogTitle>
            <DialogDescription className="text-sm text-slate-600">
              Les changements sont visibles par tous les utilisateurs.
            </DialogDescription>
            <EditForm onClose={() => setEditing(false)} />
          </>
        ) : (
          <>
            <div className="flex flex-col items-center gap-2 text-center">
              <AssistantAvatar className="h-24 w-24" />
              <DialogTitle className="text-xl text-slate-900">{p.name}</DialogTitle>
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700">{ROLE_LABEL}</span>
              <DialogDescription className="text-sm leading-relaxed text-slate-600">{p.about}</DialogDescription>
              {canEdit && (
                <Button type="button" onClick={() => setEditing(true)} className="bg-blue-600 text-white hover:bg-blue-700">
                  <Pencil className="mr-2 h-4 w-4" /> Modifier le profil
                </Button>
              )}
            </div>

            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Ce que je peux faire</h3>
              <ul className="space-y-2 text-sm text-slate-700">
                {ABILITIES.map((a) => (
                  <li key={a} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    {a}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl bg-amber-50 p-3">
              <h3 className="mb-1 text-sm font-semibold text-amber-900">À savoir</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
                {LIMITS.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </section>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}