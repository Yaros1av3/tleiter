"use client";

import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Download,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  LayoutGrid,
  Link as LinkIcon,
  List,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";

import { supabase } from "@/lib/supabase";
import { type Language } from "@/lib/translations";
import { useLanguage } from "@/components/LanguageProvider";
import { useToast } from "@/components/ToastProvider";
import { normalizeServiceTime } from "@/lib/services";

/* ============================================================
 * TYPES
 * ============================================================ */

type MaterialFolder = {
  id: number;
  name: string;
  name_de: string | null;
  name_ru: string | null;
  description: string | null;
  parent_id: number | null;
  icon: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
};

type MaterialType =
  | "pdf"
  | "word"
  | "powerpoint"
  | "excel"
  | "image"
  | "text"
  | "link"
  | "other";

type Material = {
  id: number;
  folder_id: number | null;
  title: string;
  description: string | null;
  material_type: MaterialType;
  file_url: string | null;
  external_url: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_size: number | null;
  storage_path: string | null;
  source: string;
  notes: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
};

type CurrentService = {
  id: number;
  schedule_date: string;
  service_time: string;
  title_de: string | null;
  title_ru: string | null;
  material_id: number;
};

type FolderForm = {
  name_de: string;
  name_ru: string;
  description: string;
};

type MaterialForm = {
  title: string;
  description: string;
  material_type: MaterialType;
  external_url: string;
  notes: string;
};

type Breadcrumb = { id: number; name: string };

type ContentLanguage = "de" | "ru" | null;

type Tab = "browse" | "recent" | "fav" | "trash";
type ViewMode = "list" | "grid";
type SortKey = "name" | "date" | "size" | "type";
type SortDir = "asc" | "desc";

type Item = {
  key: string;
  kind: "folder" | "file";
  id: number;
  folder?: MaterialFolder;
  material?: Material;
  name: string;
  path?: string;
};

type UploadJob = {
  id: number;
  name: string;
  size: number;
  progress: number;
  status: "wait" | "up" | "done" | "error";
};

type PickerMode = "move" | "copy";

/* ============================================================
 * HELPERS
 * ============================================================ */

const NAVY = "#1B2431";
const YELLOW = "#FFC93C";

const RECENT_KEY = "tl_mat_recent";
const VIEW_KEY = "tl_mat_view";
const SORT_KEY = "tl_mat_sort";

function normalize(value: string | null | undefined) {
  return (value ?? "").trim().toLocaleLowerCase();
}

function getFolderNumber(folder: MaterialFolder) {
  const names = [folder.name_de, folder.name_ru, folder.name].filter(
    Boolean,
  );

  for (const name of names) {
    const match = name?.trim().match(/^(\d+)/);

    if (match) {
      return Number(match[1]);
    }
  }

  return null;
}

function getOwnFolderLanguage(folder: MaterialFolder): ContentLanguage {
  const names = [folder.name, folder.name_de, folder.name_ru]
    .filter(Boolean)
    .map(normalize);

  if (
    names.includes("deutsch") ||
    names.includes("немецкий") ||
    names.includes("немецкая")
  ) {
    return "de";
  }

  if (
    names.includes("russisch") ||
    names.includes("русский") ||
    names.includes("русская")
  ) {
    return "ru";
  }

  return null;
}

function getFolderContentLanguage(
  folderId: number | null,
  folders: MaterialFolder[],
): ContentLanguage {
  if (folderId == null) {
    return null;
  }

  let current = folders.find((folder) => folder.id === folderId) ?? null;
  let guard = 0;

  while (current && guard < 50) {
    guard += 1;
    const ownLanguage = getOwnFolderLanguage(current);

    if (ownLanguage) {
      return ownLanguage;
    }

    if (current.parent_id == null) {
      break;
    }

    const parentId: number = current.parent_id;
    current = folders.find((folder) => folder.id === parentId) ?? null;
  }

  return null;
}

function getFolderName(
  folder: MaterialFolder,
  uiLanguage: Language,
  folders: MaterialFolder[],
) {
  const contentLanguage = getFolderContentLanguage(folder.id, folders);

  if (contentLanguage === "de") {
    return folder.name_de?.trim() || folder.name?.trim() || "Ordner";
  }

  if (contentLanguage === "ru") {
    return folder.name_ru?.trim() || folder.name?.trim() || "Папка";
  }

  if (uiLanguage === "de") {
    return folder.name_de?.trim() || folder.name?.trim() || "Ordner";
  }

  return folder.name_ru?.trim() || folder.name?.trim() || "Папка";
}

function compareFolders(
  a: MaterialFolder,
  b: MaterialFolder,
  language: Language,
  folders: MaterialFolder[],
) {
  const aNumber = getFolderNumber(a);
  const bNumber = getFolderNumber(b);

  if (aNumber !== null && bNumber !== null) {
    return aNumber - bNumber;
  }

  if (aNumber !== null) {
    return -1;
  }

  if (bNumber !== null) {
    return 1;
  }

  return getFolderName(a, language, folders).localeCompare(
    getFolderName(b, language, folders),
    language === "ru" ? "ru" : "de",
    { numeric: true, sensitivity: "base" },
  );
}

function formatFileSize(size: number | null) {
  if (!size || size <= 0) {
    return "—";
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  if (size < 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatDate(value: string, language: Language) {
  return new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

function typeFromName(fileName: string): MaterialType {
  const lower = fileName.toLocaleLowerCase();

  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".doc") || lower.endsWith(".docx")) return "word";
  if (lower.endsWith(".ppt") || lower.endsWith(".pptx")) return "powerpoint";
  if (lower.endsWith(".xls") || lower.endsWith(".xlsx")) return "excel";

  if (
    [".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic"].some((extension) =>
      lower.endsWith(extension),
    )
  ) {
    return "image";
  }

  if (lower.endsWith(".txt") || lower.endsWith(".md")) return "text";

  return "other";
}

function getMaterialIcon(type: MaterialType, size = 18) {
  switch (type) {
    case "pdf":
    case "word":
    case "powerpoint":
    case "text":
      return <FileText size={size} strokeWidth={1.8} />;

    case "excel":
      return <FileSpreadsheet size={size} strokeWidth={1.8} />;

    case "image":
      return <FileImage size={size} strokeWidth={1.8} />;

    case "link":
      return <LinkIcon size={size} strokeWidth={1.8} />;

    default:
      return <File size={size} strokeWidth={1.8} />;
  }
}

const TYPE_TINT: Record<MaterialType, string> = {
  pdf: "bg-red-50 text-red-600",
  word: "bg-blue-50 text-blue-600",
  powerpoint: "bg-orange-50 text-orange-600",
  excel: "bg-emerald-50 text-emerald-600",
  image: "bg-violet-50 text-violet-600",
  text: "bg-slate-100 text-slate-600",
  link: "bg-sky-50 text-sky-600",
  other: "bg-neutral-100 text-neutral-600",
};

function materialTypeLabel(type: MaterialType, language: Language) {
  const labels: Record<MaterialType, { de: string; ru: string }> = {
    pdf: { de: "PDF", ru: "PDF" },
    word: { de: "Word", ru: "Word" },
    powerpoint: { de: "PowerPoint", ru: "PowerPoint" },
    excel: { de: "Excel", ru: "Excel" },
    image: { de: "Bild", ru: "Изображение" },
    text: { de: "Text", ru: "Текст" },
    link: { de: "Link", ru: "Ссылка" },
    other: { de: "Datei", ru: "Файл" },
  };

  return labels[type][language];
}

function materialUrl(material: Material) {
  return material.file_url || material.external_url;
}

function uploadWithProgress(
  path: string,
  file: File,
  token: string,
  onProgress: (fraction: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!base || !key) {
      reject(new Error("Supabase env is missing"));
      return;
    }

    const encodedPath = path
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");

    const xhr = new XMLHttpRequest();

    xhr.open("POST", `${base}/storage/v1/object/materials/${encodedPath}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", key);
    xhr.setRequestHeader("x-upsert", "false");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded / event.total);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(xhr.responseText || `HTTP ${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error("Network error"));

    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", file);

    xhr.send(body);
  });
}

function Modal({
  children,
  onClose,
  wide,
  z = 100,
}: {
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  z?: number;
}) {
  return (
    <div
      className="fixed inset-0 flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      style={{ zIndex: z }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-white shadow-2xl sm:rounded-2xl ${
          wide ? "max-w-xl" : "max-w-md"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

const MT_CSS = `
@keyframes mt-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes mt-pop { from { opacity: 0; transform: scale(.96); } to { opacity: 1; transform: none; } }
.mt-sheet { animation: mt-in .35s ease-out both; }
.mt-pop { animation: mt-pop .3s ease-out both; }
.mt-bar { transition: width .35s ease; }
@media (prefers-reduced-motion: reduce) {
  .mt-sheet, .mt-pop { animation: none; }
  .mt-bar { transition: none; }
}
`;

/* ============================================================
 * PAGE
 * ============================================================ */

export default function MaterialsPage() {
  const { language } = useLanguage();
  const toast = useToast();
  const isRu = language === "ru";

  const t = (ru: string, de: string) => (isRu ? ru : de);

  const [folders, setFolders] = useState<MaterialFolder[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [trashFolders, setTrashFolders] = useState<MaterialFolder[]>([]);
  const [trashMaterials, setTrashMaterials] = useState<Material[]>([]);

  const [currentFolderId, setCurrentFolderId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(true);

  const [tab, setTab] = useState<Tab>("browse");
  const [view, setView] = useState<ViewMode>("list");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [typeFilter, setTypeFilter] = useState<MaterialType | "all">("all");
  const [search, setSearch] = useState("");
  const [searchEverywhere, setSearchEverywhere] = useState(true);

  const [favorites, setFavorites] = useState<Set<number>>(new Set());
  const [recentIds, setRecentIds] = useState<number[]>([]);

  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [menuItem, setMenuItem] = useState<Item | null>(null);

  const [highlightedMaterialId, setHighlightedMaterialId] = useState<
    number | null
  >(null);
  const highlightedMaterialRef = useRef<HTMLDivElement | null>(null);

  const [currentServices, setCurrentServices] = useState<CurrentService[]>([]);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<MaterialFolder | null>(
    null,
  );
  const [folderForm, setFolderForm] = useState<FolderForm>({
    name_de: "",
    name_ru: "",
    description: "",
  });

  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(
    null,
  );
  const [materialForm, setMaterialForm] = useState<MaterialForm>({
    title: "",
    description: "",
    material_type: "other",
    external_url: "",
    notes: "",
  });
  const [replaceFile, setReplaceFile] = useState<File | null>(null);

  const [renameTarget, setRenameTarget] = useState<Material | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [saving, setSaving] = useState(false);

  const [picker, setPicker] = useState<{
    mode: PickerMode;
    items: Item[];
  } | null>(null);

  const [confirmTrash, setConfirmTrash] = useState<Item[] | null>(null);
  const [confirmPurge, setConfirmPurge] = useState<Item[] | "all" | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const [uploads, setUploads] = useState<UploadJob[]>([]);
  const [uploadPanelOpen, setUploadPanelOpen] = useState(true);
  const [dragging, setDragging] = useState(false);

  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const uploadSeq = useRef(1);

  const canManage = isAdmin && !adminChecking;

  /* ------------------------------------------------------------
   * LOAD
   * ------------------------------------------------------------ */

  async function checkAdmin() {
    setAdminChecking(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setIsAdmin(false);
        return;
      }

      const { data, error } = await supabase.rpc("is_admin");

      if (error) {
        console.error("is_admin RPC error:", error);
        setIsAdmin(false);
        return;
      }

      setIsAdmin(data === true);
    } catch (error) {
      console.error("Admin check failed:", error);
      setIsAdmin(false);
    } finally {
      setAdminChecking(false);
    }
  }

  async function loadData() {
    const [folderResult, materialResult] = await Promise.all([
      supabase
        .from("material_folders")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),

      supabase
        .from("materials")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
    ]);

    if (folderResult.error) console.error("Folders:", folderResult.error);
    if (materialResult.error) console.error("Materials:", materialResult.error);

    const allFolders = (folderResult.data ?? []) as MaterialFolder[];
    const allMaterials = (materialResult.data ?? []) as Material[];

    setFolders(allFolders.filter((folder) => !folder.deleted_at));
    setTrashFolders(allFolders.filter((folder) => folder.deleted_at));
    setMaterials(allMaterials.filter((material) => !material.deleted_at));
    setTrashMaterials(allMaterials.filter((material) => material.deleted_at));

    setLoading(false);
  }

  async function loadFavorites() {
    const { data, error } = await supabase
      .from("material_favorites")
      .select("material_id");

    if (error) {
      return;
    }

    setFavorites(
      new Set((data ?? []).map((row) => Number(row.material_id))),
    );
  }

  useEffect(() => {
    checkAdmin();
    loadData();
    loadFavorites();

    try {
      const savedView = window.localStorage.getItem(VIEW_KEY);
      if (savedView === "grid" || savedView === "list") {
        setView(savedView);
      }

      const savedSort = window.localStorage.getItem(SORT_KEY);
      if (savedSort) {
        const [key, dir] = savedSort.split(":");
        if (["name", "date", "size", "type"].includes(key)) {
          setSortKey(key as SortKey);
        }
        if (dir === "asc" || dir === "desc") {
          setSortDir(dir);
        }
      }

      const savedRecent = JSON.parse(
        window.localStorage.getItem(RECENT_KEY) ?? "[]",
      );
      if (Array.isArray(savedRecent)) {
        setRecentIds(savedRecent.map(Number).filter(Boolean));
      }
    } catch {
      /* localStorage недоступен — работаем без запоминания */
    }

    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      checkAdmin();
      loadFavorites();
    });

    const params = new URLSearchParams(window.location.search);
    const folderParam = params.get("folder");
    const materialParam = params.get("material");

    if (folderParam) {
      const folderId = Number(folderParam);
      if (!Number.isNaN(folderId)) setCurrentFolderId(folderId);
    }

    if (materialParam) {
      const materialId = Number(materialParam);
      if (!Number.isNaN(materialId)) setHighlightedMaterialId(materialId);
    }

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    async function loadCurrentServices() {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(
        now.getMonth() + 1,
      ).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

      const { data, error } = await supabase
        .from("schedule_entries")
        .select(
          "id, schedule_date, service_time, title_de, title_ru, material_id",
        )
        .gte("schedule_date", today)
        .not("material_id", "is", null)
        .order("schedule_date", { ascending: true })
        .order("service_time", { ascending: true })
        .limit(6);

      if (error || !data || data.length === 0) {
        return;
      }

      const firstDate = data[0].schedule_date;

      setCurrentServices(
        (data as CurrentService[])
          .filter((entry) => entry.schedule_date === firstDate)
          .map((entry) => ({
            ...entry,
            service_time: normalizeServiceTime(entry.service_time),
          })),
      );
    }

    loadCurrentServices();
  }, []);

  useEffect(() => {
    if (highlightedMaterialId == null || loading) {
      return;
    }

    const timeout = setTimeout(() => {
      highlightedMaterialRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 150);

    const clearHighlight = setTimeout(() => {
      setHighlightedMaterialId(null);
    }, 4000);

    return () => {
      clearTimeout(timeout);
      clearTimeout(clearHighlight);
    };
  }, [highlightedMaterialId, loading]);

  /* ------------------------------------------------------------
   * DERIVED
   * ------------------------------------------------------------ */

  const currentFolder = useMemo(
    () =>
      currentFolderId == null
        ? null
        : (folders.find((folder) => folder.id === currentFolderId) ?? null),
    [folders, currentFolderId],
  );

  const currentContentLanguage = useMemo(
    () => getFolderContentLanguage(currentFolderId, folders),
    [currentFolderId, folders],
  );

  const breadcrumbs = useMemo<Breadcrumb[]>(() => {
    const result: Breadcrumb[] = [];
    let current = currentFolder;
    let guard = 0;

    while (current && guard < 50) {
      guard += 1;
      result.unshift({
        id: current.id,
        name: getFolderName(current, language, folders),
      });

      if (current.parent_id == null) break;

      const parentId: number = current.parent_id;
      current = folders.find((folder) => folder.id === parentId) ?? null;
    }

    return result;
  }, [currentFolder, folders, language]);

  function pathOfFolder(folderId: number | null) {
    const names: string[] = [];
    let current =
      folderId == null
        ? null
        : (folders.find((folder) => folder.id === folderId) ?? null);
    let guard = 0;

    while (current && guard < 50) {
      guard += 1;
      names.unshift(getFolderName(current, language, folders));
      if (current.parent_id == null) break;
      const parentId: number = current.parent_id;
      current = folders.find((folder) => folder.id === parentId) ?? null;
    }

    return names.join(" / ");
  }

  const childCount = useMemo(() => {
    const map = new Map<number, number>();

    for (const folder of folders) {
      if (folder.parent_id != null) {
        map.set(folder.parent_id, (map.get(folder.parent_id) ?? 0) + 1);
      }
    }

    for (const material of materials) {
      if (material.folder_id != null) {
        map.set(material.folder_id, (map.get(material.folder_id) ?? 0) + 1);
      }
    }

    return map;
  }, [folders, materials]);

  function folderItem(folder: MaterialFolder, withPath = false): Item {
    return {
      key: `f:${folder.id}`,
      kind: "folder",
      id: folder.id,
      folder,
      name: getFolderName(folder, language, folders),
      path: withPath ? pathOfFolder(folder.parent_id) : undefined,
    };
  }

  function fileItem(material: Material, withPath = false): Item {
    return {
      key: `m:${material.id}`,
      kind: "file",
      id: material.id,
      material,
      name: material.title,
      path: withPath ? pathOfFolder(material.folder_id) : undefined,
    };
  }

  const searchQuery = search.trim().toLocaleLowerCase();
  const globalSearch =
    tab === "browse" && searchQuery.length > 0 && searchEverywhere;

  const typesPresent = useMemo(() => {
    const set = new Set<MaterialType>();
    const pool =
      tab === "recent"
        ? materials.filter((material) => recentIds.includes(material.id))
        : tab === "fav"
          ? materials.filter((material) => favorites.has(material.id))
          : globalSearch
            ? materials
            : materials.filter(
                (material) => material.folder_id === currentFolderId,
              );

    for (const material of pool) set.add(material.material_type);

    return Array.from(set);
  }, [
    tab,
    materials,
    recentIds,
    favorites,
    globalSearch,
    currentFolderId,
  ]);

  const trashRoots = useMemo(() => {
    const trashedFolderBatch = new Map<number, string>();
    for (const folder of trashFolders) {
      trashedFolderBatch.set(folder.id, folder.deleted_at ?? "");
    }

    const folderRoots = trashFolders.filter(
      (folder) =>
        !(
          folder.parent_id != null &&
          trashedFolderBatch.get(folder.parent_id) === folder.deleted_at
        ),
    );

    const materialRoots = trashMaterials.filter(
      (material) =>
        !(
          material.folder_id != null &&
          trashedFolderBatch.get(material.folder_id) === material.deleted_at
        ),
    );

    return { folderRoots, materialRoots };
  }, [trashFolders, trashMaterials]);

  const items = useMemo<Item[]>(() => {
    function matches(text: string[]) {
      if (!searchQuery) return true;
      return text
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase()
        .includes(searchQuery);
    }

    function materialMatches(material: Material) {
      return matches([
        material.title,
        material.description ?? "",
        material.file_name ?? "",
        material.notes ?? "",
      ]);
    }

    function folderMatches(folder: MaterialFolder) {
      return matches([
        folder.name,
        folder.name_de ?? "",
        folder.name_ru ?? "",
        folder.description ?? "",
      ]);
    }

    const direction = sortDir === "asc" ? 1 : -1;
    const locale = isRu ? "ru" : "de";

    function sortMaterials(list: Material[]) {
      return [...list].sort((a, b) => {
        let result = 0;

        if (sortKey === "name") {
          result = a.title.localeCompare(b.title, locale, {
            numeric: true,
            sensitivity: "base",
          });
        } else if (sortKey === "size") {
          result = (a.file_size ?? 0) - (b.file_size ?? 0);
        } else if (sortKey === "type") {
          result =
            a.material_type.localeCompare(b.material_type) ||
            a.title.localeCompare(b.title, locale, { numeric: true });
        } else {
          result = a.created_at.localeCompare(b.created_at);
        }

        return result * direction;
      });
    }

    function sortFolderList(list: MaterialFolder[]) {
      const sorted = [...list].sort((a, b) =>
        compareFolders(a, b, language, folders),
      );

      if (sortKey === "name" && sortDir === "desc") {
        sorted.reverse();
      }

      if (sortKey === "date") {
        sorted.sort(
          (a, b) => a.created_at.localeCompare(b.created_at) * direction,
        );
      }

      return sorted;
    }

    function typed(list: Material[]) {
      return typeFilter === "all"
        ? list
        : list.filter((material) => material.material_type === typeFilter);
    }

    if (tab === "trash") {
      const f = trashRoots.folderRoots
        .slice()
        .sort((a, b) => (b.deleted_at ?? "").localeCompare(a.deleted_at ?? ""))
        .map((folder) => folderItem(folder));
      const m = trashRoots.materialRoots
        .slice()
        .sort((a, b) => (b.deleted_at ?? "").localeCompare(a.deleted_at ?? ""))
        .map((material) => fileItem(material));
      return [...f, ...m].filter((item) =>
        matches([item.name]),
      );
    }

    if (tab === "recent") {
      return recentIds
        .map((id) => materials.find((material) => material.id === id))
        .filter((material): material is Material => Boolean(material))
        .filter((material) => typed([material]).length > 0)
        .filter(materialMatches)
        .map((material) => fileItem(material, true));
    }

    if (tab === "fav") {
      return sortMaterials(
        typed(materials.filter((material) => favorites.has(material.id))),
      )
        .filter(materialMatches)
        .map((material) => fileItem(material, true));
    }

    if (globalSearch) {
      const f = sortFolderList(
        folders.filter(
          (folder) => folder.parent_id != null && folderMatches(folder),
        ),
      ).map((folder) => folderItem(folder, true));

      const m = sortMaterials(typed(materials).filter(materialMatches)).map(
        (material) => fileItem(material, true),
      );

      return typeFilter === "all" ? [...f, ...m] : m;
    }

    const f = sortFolderList(
      folders
        .filter((folder) => folder.parent_id === currentFolderId)
        .filter(folderMatches),
    ).map((folder) => folderItem(folder));

    const m = sortMaterials(
      typed(
        materials.filter((material) => material.folder_id === currentFolderId),
      ).filter(materialMatches),
    ).map((material) => fileItem(material));

    return typeFilter === "all" ? [...f, ...m] : m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tab,
    folders,
    materials,
    trashRoots,
    recentIds,
    favorites,
    currentFolderId,
    searchQuery,
    globalSearch,
    sortKey,
    sortDir,
    typeFilter,
    language,
  ]);

  const selectedItems = useMemo(
    () => items.filter((item) => selected.has(item.key)),
    [items, selected],
  );

  /* ------------------------------------------------------------
   * NAVIGATION
   * ------------------------------------------------------------ */

  function resetView() {
    setSearch("");
    setSelected(new Set());
    setSelectMode(false);
    setTypeFilter("all");
  }

  function goToFolder(id: number) {
    setTab("browse");
    setCurrentFolderId(id);
    resetView();
  }

  function goHome() {
    setTab("browse");
    setCurrentFolderId(null);
    resetView();
  }

  function goBack() {
    if (!currentFolder) return;
    setCurrentFolderId(currentFolder.parent_id);
    resetView();
  }

  function switchTab(next: Tab) {
    setTab(next);
    resetView();
  }

  function changeView(next: ViewMode) {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* ignore */
    }
  }

  function changeSort(key: SortKey) {
    let dir: SortDir = sortDir;

    if (key === sortKey) {
      dir = sortDir === "asc" ? "desc" : "asc";
    } else {
      dir = key === "date" || key === "size" ? "desc" : "asc";
    }

    setSortKey(key);
    setSortDir(dir);

    try {
      window.localStorage.setItem(SORT_KEY, `${key}:${dir}`);
    } catch {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------
   * OPEN / DOWNLOAD / FAVORITES / RECENT
   * ------------------------------------------------------------ */

  function rememberRecent(id: number) {
    setRecentIds((previous) => {
      const next = [id, ...previous.filter((value) => value !== id)].slice(
        0,
        30,
      );

      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }

      return next;
    });
  }

  function openMaterial(material: Material) {
    const url = materialUrl(material);

    if (!url) return;

    rememberRecent(material.id);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function downloadMaterial(material: Material) {
    const url = material.file_url;

    if (!url) {
      if (material.external_url) {
        window.open(material.external_url, "_blank", "noopener,noreferrer");
      }
      return;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));

      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = href;
      anchor.download = material.file_name || material.title;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(() => URL.revokeObjectURL(href), 4000);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  async function downloadMany(list: Item[]) {
    const files = list
      .filter((item) => item.kind === "file" && item.material)
      .map((item) => item.material as Material);

    if (files.length === 0) {
      toast.info(
        t(
          "Среди выбранного нет файлов для скачивания.",
          "Unter der Auswahl gibt es keine Dateien zum Herunterladen.",
        ),
      );
      return;
    }

    for (const material of files) {
      await downloadMaterial(material);
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }

  async function toggleFavorite(material: Material) {
    const wasFavorite = favorites.has(material.id);

    setFavorites((previous) => {
      const next = new Set(previous);
      if (wasFavorite) next.delete(material.id);
      else next.add(material.id);
      return next;
    });

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) throw new Error("no user");

      if (wasFavorite) {
        const { error } = await supabase
          .from("material_favorites")
          .delete()
          .eq("material_id", material.id)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("material_favorites")
          .insert({ material_id: material.id, user_id: user.id });
        if (error) throw error;
      }
    } catch (error) {
      console.error("Favorite:", error);

      setFavorites((previous) => {
        const next = new Set(previous);
        if (wasFavorite) next.add(material.id);
        else next.delete(material.id);
        return next;
      });

      toast.error(
        t(
          "Не удалось изменить избранное.",
          "Favoriten konnten nicht geändert werden.",
        ),
      );
    }
  }

  /* ------------------------------------------------------------
   * SELECTION
   * ------------------------------------------------------------ */

  function toggleSelect(key: string) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function selectAll() {
    setSelected(
      selected.size === items.length
        ? new Set()
        : new Set(items.map((item) => item.key)),
    );
  }

  function exitSelect() {
    setSelectMode(false);
    setSelected(new Set());
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (menuItem) {
        setMenuItem(null);
      } else if (selectMode) {
        exitSelect();
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuItem, selectMode]);

  /* ------------------------------------------------------------
   * FOLDERS TREE HELPERS
   * ------------------------------------------------------------ */

  function descendantFolderIds(rootId: number, source = folders) {
    const result: number[] = [];
    const queue = [rootId];
    let guard = 0;

    while (queue.length > 0 && guard < 5000) {
      guard += 1;
      const id = queue.shift() as number;

      for (const folder of source) {
        if (folder.parent_id === id) {
          result.push(folder.id);
          queue.push(folder.id);
        }
      }
    }

    return result;
  }

  /* ------------------------------------------------------------
   * TRASH / RESTORE / PURGE
   * ------------------------------------------------------------ */

  async function restoreBatch(stamp: string) {
    const [a, b] = await Promise.all([
      supabase
        .from("material_folders")
        .update({ deleted_at: null })
        .eq("deleted_at", stamp),
      supabase.from("materials").update({ deleted_at: null }).eq(
        "deleted_at",
        stamp,
      ),
    ]);

    if (a.error || b.error) {
      console.error(a.error ?? b.error);
      toast.error(
        t("Не удалось восстановить.", "Wiederherstellen fehlgeschlagen."),
      );
      return false;
    }

    await loadData();
    return true;
  }

  async function trashItems(list: Item[]) {
    if (!canManage || list.length === 0) return;

    setBusy(true);

    const stamp = new Date().toISOString();

    try {
      const folderIds = new Set<number>();
      const materialIds = new Set<number>();

      for (const item of list) {
        if (item.kind === "folder") {
          folderIds.add(item.id);
          for (const id of descendantFolderIds(item.id)) folderIds.add(id);
        } else {
          materialIds.add(item.id);
        }
      }

      for (const material of materials) {
        if (material.folder_id != null && folderIds.has(material.folder_id)) {
          materialIds.add(material.id);
        }
      }

      if (folderIds.size > 0) {
        const { error } = await supabase
          .from("material_folders")
          .update({ deleted_at: stamp })
          .in("id", Array.from(folderIds));
        if (error) throw error;
      }

      if (materialIds.size > 0) {
        const { error } = await supabase
          .from("materials")
          .update({ deleted_at: stamp })
          .in("id", Array.from(materialIds));
        if (error) throw error;
      }

      if (currentFolderId != null && folderIds.has(currentFolderId)) {
        setCurrentFolderId(null);
      }

      exitSelect();
      setConfirmTrash(null);
      setMenuItem(null);
      await loadData();

      toast.success(
        t(
          `В корзину: ${list.length}`,
          `In den Papierkorb: ${list.length}`,
        ),
        {
          duration: 9000,
          action: {
            label: t("Отменить", "Rückgängig"),
            onClick: () => {
              restoreBatch(stamp);
            },
          },
        },
      );
    } catch (error) {
      console.error("Trash:", error);
      toast.error(
        t(
          "Не удалось переместить в корзину. Проверьте, что SQL для корзины выполнен.",
          "Verschieben in den Papierkorb fehlgeschlagen. Wurde das SQL ausgeführt?",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function restoreItems(list: Item[]) {
    if (!canManage) return;

    setBusy(true);

    try {
      for (const item of list) {
        const stamp =
          (item.kind === "folder"
            ? item.folder?.deleted_at
            : item.material?.deleted_at) ?? null;

        if (!stamp) continue;

        const parentId =
          item.kind === "folder"
            ? (item.folder?.parent_id ?? null)
            : (item.material?.folder_id ?? null);

        if (
          parentId != null &&
          !folders.some((folder) => folder.id === parentId)
        ) {
          toast.error(
            t(
              "Сначала восстановите папку, в которой лежал этот элемент.",
              "Stelle zuerst den Ordner wieder her, in dem das Element lag.",
            ),
          );
          continue;
        }

        if (item.kind === "folder") {
          const ids = [
            item.id,
            ...descendantFolderIds(item.id, trashFolders),
          ];

          const [a, b] = await Promise.all([
            supabase
              .from("material_folders")
              .update({ deleted_at: null })
              .in("id", ids)
              .eq("deleted_at", stamp),
            supabase
              .from("materials")
              .update({ deleted_at: null })
              .in("folder_id", ids)
              .eq("deleted_at", stamp),
          ]);

          if (a.error || b.error) throw a.error ?? b.error;
        } else {
          const { error } = await supabase
            .from("materials")
            .update({ deleted_at: null })
            .eq("id", item.id);

          if (error) throw error;
        }
      }

      exitSelect();
      setMenuItem(null);
      await loadData();

      toast.success(t("Восстановлено.", "Wiederhergestellt."));
    } catch (error) {
      console.error("Restore:", error);
      toast.error(
        t("Не удалось восстановить.", "Wiederherstellen fehlgeschlagen."),
      );
    } finally {
      setBusy(false);
    }
  }

  async function purgeItems(target: Item[] | "all") {
    if (!canManage) return;

    setBusy(true);

    try {
      const folderIds = new Set<number>();
      const materialIds = new Set<number>();

      if (target === "all") {
        trashFolders.forEach((folder) => folderIds.add(folder.id));
        trashMaterials.forEach((material) => materialIds.add(material.id));
      } else {
        for (const item of target) {
          if (item.kind === "folder" && item.folder) {
            const stamp = item.folder.deleted_at;
            folderIds.add(item.id);

            for (const id of descendantFolderIds(item.id, trashFolders)) {
              folderIds.add(id);
            }

            for (const material of trashMaterials) {
              if (
                material.deleted_at === stamp &&
                material.folder_id != null &&
                folderIds.has(material.folder_id)
              ) {
                materialIds.add(material.id);
              }
            }
          } else {
            materialIds.add(item.id);
          }
        }
      }

      const doomed = trashMaterials.filter((material) =>
        materialIds.has(material.id),
      );

      const paths = doomed
        .map((material) => material.storage_path)
        .filter((value): value is string => Boolean(value));

      /*
       * Файл из хранилища удаляем, только если на него не ссылается
       * другая запись (копии делятся своими отдельными файлами, но
       * на всякий случай проверяем).
       */
      const stillUsed = new Set(
        materials
          .map((material) => material.storage_path)
          .filter((value): value is string => Boolean(value)),
      );

      const removable = paths.filter((path) => !stillUsed.has(path));

      if (removable.length > 0) {
        const { error } = await supabase.storage
          .from("materials")
          .remove(removable);

        if (error) console.warn("Storage cleanup:", error);
      }

      if (materialIds.size > 0) {
        const { error } = await supabase
          .from("materials")
          .delete()
          .in("id", Array.from(materialIds));
        if (error) throw error;
      }

      if (folderIds.size > 0) {
        const { error } = await supabase
          .from("material_folders")
          .delete()
          .in("id", Array.from(folderIds));
        if (error) throw error;
      }

      exitSelect();
      setConfirmPurge(null);
      setMenuItem(null);
      await loadData();

      toast.success(t("Удалено навсегда.", "Endgültig gelöscht."));
    } catch (error) {
      console.error("Purge:", error);
      toast.error(t("Не удалось удалить.", "Löschen fehlgeschlagen."));
    } finally {
      setBusy(false);
    }
  }

  /* ------------------------------------------------------------
   * MOVE / COPY
   * ------------------------------------------------------------ */

  async function moveItems(list: Item[], targetId: number) {
    if (!canManage) return;

    setBusy(true);

    try {
      const movingFolders = list.filter((item) => item.kind === "folder");

      for (const item of movingFolders) {
        const bad = [item.id, ...descendantFolderIds(item.id)];

        if (bad.includes(targetId)) {
          toast.error(
            t(
              "Нельзя переместить папку внутрь самой себя.",
              "Ein Ordner kann nicht in sich selbst verschoben werden.",
            ),
          );
          setBusy(false);
          return;
        }
      }

      const folderIds = movingFolders.map((item) => item.id);
      const materialIds = list
        .filter((item) => item.kind === "file")
        .map((item) => item.id);

      if (folderIds.length > 0) {
        const { error } = await supabase
          .from("material_folders")
          .update({
            parent_id: targetId,
            updated_at: new Date().toISOString(),
          })
          .in("id", folderIds);
        if (error) throw error;
      }

      if (materialIds.length > 0) {
        const { error } = await supabase
          .from("materials")
          .update({
            folder_id: targetId,
            updated_at: new Date().toISOString(),
          })
          .in("id", materialIds);
        if (error) throw error;
      }

      setPicker(null);
      setMenuItem(null);
      exitSelect();
      await loadData();

      toast.success(
        t(
          `Перемещено: ${list.length}`,
          `Verschoben: ${list.length}`,
        ),
      );
    } catch (error) {
      console.error("Move:", error);
      toast.error(t("Не удалось переместить.", "Verschieben fehlgeschlagen."));
    } finally {
      setBusy(false);
    }
  }

  async function copyItems(list: Item[], targetId: number) {
    if (!canManage) return;

    const files = list
      .filter((item) => item.kind === "file" && item.material)
      .map((item) => item.material as Material);

    if (files.length === 0) {
      toast.info(
        t(
          "Копировать можно только файлы и ссылки, не папки.",
          "Kopiert werden können nur Dateien und Links, keine Ordner.",
        ),
      );
      return;
    }

    setBusy(true);

    try {
      for (const material of files) {
        let storagePath: string | null = null;
        let fileUrl: string | null = material.file_url;

        if (material.storage_path) {
          const extension =
            material.storage_path.match(/(\.[^./\\]+)$/)?.[1] ?? "";

          storagePath = `${targetId}/${Date.now()}_${crypto.randomUUID()}${extension}`;

          const { error } = await supabase.storage
            .from("materials")
            .copy(material.storage_path, storagePath);

          if (error) throw error;

          fileUrl = supabase.storage
            .from("materials")
            .getPublicUrl(storagePath).data.publicUrl;
        }

        const sameFolder = material.folder_id === targetId;

        const { error } = await supabase.from("materials").insert({
          folder_id: targetId,
          title: sameFolder
            ? `${material.title} (${t("копия", "Kopie")})`
            : material.title,
          description: material.description,
          material_type: material.material_type,
          file_url: fileUrl,
          external_url: material.external_url,
          file_name: material.file_name,
          mime_type: material.mime_type,
          file_size: material.file_size,
          storage_path: storagePath,
          source: material.source,
          notes: material.notes,
          sort_order: 0,
        });

        if (error) {
          if (storagePath) {
            await supabase.storage.from("materials").remove([storagePath]);
          }
          throw error;
        }
      }

      setPicker(null);
      setMenuItem(null);
      exitSelect();
      await loadData();

      toast.success(
        t(`Скопировано: ${files.length}`, `Kopiert: ${files.length}`),
      );
    } catch (error) {
      console.error("Copy:", error);
      toast.error(t("Не удалось скопировать.", "Kopieren fehlgeschlagen."));
    } finally {
      setBusy(false);
    }
  }

  /* ------------------------------------------------------------
   * UPLOAD
   * ------------------------------------------------------------ */

  const dropRef = useRef<(files: FileList | File[]) => void>(() => {});

  async function uploadFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);

    if (!canManage || files.length === 0) return;

    if (currentFolderId == null || tab !== "browse") {
      toast.info(
        t(
          "Сначала откройте папку, в которую нужно загрузить файлы.",
          "Öffne zuerst den Ordner, in den hochgeladen werden soll.",
        ),
      );
      return;
    }

    const folderId = currentFolderId;

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const token = session?.access_token;

    if (!token) {
      toast.error(t("Нужно войти заново.", "Bitte erneut anmelden."));
      return;
    }

    const jobs: UploadJob[] = files.map((file) => ({
      id: uploadSeq.current++,
      name: file.name,
      size: file.size,
      progress: 0,
      status: "wait",
    }));

    setUploads((previous) => [...previous, ...jobs]);
    setUploadPanelOpen(true);

    function patch(id: number, change: Partial<UploadJob>) {
      setUploads((previous) =>
        previous.map((job) => (job.id === id ? { ...job, ...change } : job)),
      );
    }

    let cursor = 0;
    let okCount = 0;
    let failCount = 0;

    async function worker() {
      while (cursor < files.length) {
        const index = cursor;
        cursor += 1;

        const file = files[index];
        const job = jobs[index];

        patch(job.id, { status: "up", progress: 0.02 });

        const extension =
          file.name.match(/(\.[^./\\]+)$/)?.[1]?.toLowerCase() ?? "";
        const storagePath = `${folderId}/${Date.now()}_${crypto.randomUUID()}${extension}`;

        try {
          await uploadWithProgress(storagePath, file, token as string, (value) =>
            patch(job.id, { progress: Math.max(0.02, value * 0.97) }),
          );

          const fileUrl = supabase.storage
            .from("materials")
            .getPublicUrl(storagePath).data.publicUrl;

          const { error } = await supabase.from("materials").insert({
            folder_id: folderId,
            title: file.name.replace(/\.[^/.]+$/, "") || file.name,
            description: null,
            material_type: typeFromName(file.name),
            file_url: fileUrl,
            external_url: null,
            file_name: file.name,
            mime_type: file.type || null,
            file_size: file.size,
            storage_path: storagePath,
            source: "TLeiter",
            notes: null,
            sort_order: 0,
          });

          if (error) {
            await supabase.storage.from("materials").remove([storagePath]);
            throw error;
          }

          okCount += 1;
          patch(job.id, { status: "done", progress: 1 });
        } catch (error) {
          console.error("Upload:", file.name, error);
          failCount += 1;
          patch(job.id, { status: "error" });
        }
      }
    }

    await Promise.all([worker(), worker(), worker()]);
    await loadData();

    if (failCount === 0) {
      toast.success(
        t(`Загружено файлов: ${okCount}`, `Hochgeladen: ${okCount}`),
      );
      setTimeout(() => {
        setUploads((previous) =>
          previous.filter((job) => job.status !== "done"),
        );
      }, 4000);
    } else {
      toast.error(
        t(
          `Не удалось загрузить: ${failCount}. Остальные загружены.`,
          `Fehlgeschlagen: ${failCount}. Die übrigen wurden hochgeladen.`,
        ),
      );
    }
  }

  dropRef.current = uploadFiles;

  useEffect(() => {
    if (!canManage) return;

    let depth = 0;

    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");

    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth += 1;
      setDragging(true);
    };

    const onOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
    };

    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };

    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);

      if (event.dataTransfer?.files?.length) {
        dropRef.current(event.dataTransfer.files);
      }
    };

    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);

    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [canManage]);

  function onFilesChosen(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;

    if (files && files.length > 0) {
      uploadFiles(files);
    }

    event.target.value = "";
  }

  /* ------------------------------------------------------------
   * FOLDER CRUD
   * ------------------------------------------------------------ */

  function openCreateFolderModal() {
    if (!canManage || currentFolderId == null) return;

    setEditingFolder(null);
    setFolderForm({ name_de: "", name_ru: "", description: "" });
    setFolderModalOpen(true);
  }

  function openEditFolderModal(folder: MaterialFolder) {
    if (!canManage) return;

    setEditingFolder(folder);
    setFolderForm({
      name_de: folder.name_de ?? "",
      name_ru: folder.name_ru ?? "",
      description: folder.description ?? "",
    });
    setFolderModalOpen(true);
  }

  function closeFolderModal() {
    if (saving) return;
    setFolderModalOpen(false);
    setEditingFolder(null);
  }

  async function saveFolder() {
    if (!canManage) return;

    const nameDe = folderForm.name_de.trim();
    const nameRu = folderForm.name_ru.trim();

    if (!nameDe && !nameRu) return;

    setSaving(true);

    try {
      const fields = {
        name: nameDe || nameRu,
        name_de: nameDe || nameRu,
        name_ru: nameRu || nameDe,
        description: folderForm.description.trim() || null,
      };

      if (editingFolder) {
        const { error } = await supabase
          .from("material_folders")
          .update({ ...fields, updated_at: new Date().toISOString() })
          .eq("id", editingFolder.id);

        if (error) throw error;
      } else {
        if (currentFolderId == null) {
          throw new Error("Folders can only be created inside another folder.");
        }

        const { error } = await supabase.from("material_folders").insert({
          ...fields,
          parent_id: currentFolderId,
          icon: "folder",
          sort_order: 0,
        });

        if (error) throw error;
      }

      await loadData();
      setFolderModalOpen(false);
      setEditingFolder(null);
    } catch (error) {
      console.error(error);
      toast.error(
        t(
          "Не удалось сохранить папку.",
          "Der Ordner konnte nicht gespeichert werden.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  /* ------------------------------------------------------------
   * MATERIAL EDIT / LINK / RENAME
   * ------------------------------------------------------------ */

  function openLinkModal() {
    if (!canManage || currentFolderId == null) return;

    setEditingMaterial(null);
    setMaterialForm({
      title: "",
      description: "",
      material_type: "link",
      external_url: "",
      notes: "",
    });
    setReplaceFile(null);
    setMaterialModalOpen(true);
  }

  function openEditMaterialModal(material: Material) {
    if (!canManage) return;

    setEditingMaterial(material);
    setMaterialForm({
      title: material.title,
      description: material.description ?? "",
      material_type: material.material_type,
      external_url: material.external_url ?? "",
      notes: material.notes ?? "",
    });
    setReplaceFile(null);
    setMaterialModalOpen(true);
  }

  function closeMaterialModal() {
    if (saving) return;
    setMaterialModalOpen(false);
    setEditingMaterial(null);
    setReplaceFile(null);
  }

  async function saveMaterial() {
    if (!canManage) return;

    const title = materialForm.title.trim();

    if (!title) return;

    if (!editingMaterial && !materialForm.external_url.trim()) return;

    if (!editingMaterial && currentFolderId == null) return;

    setSaving(true);

    let uploadedNewPath: string | null = null;

    try {
      let storagePath = editingMaterial?.storage_path ?? null;
      let fileUrl = editingMaterial?.file_url ?? null;
      let fileName = editingMaterial?.file_name ?? null;
      let mimeType = editingMaterial?.mime_type ?? null;
      let fileSize = editingMaterial?.file_size ?? null;
      let materialType = materialForm.material_type;

      if (replaceFile && editingMaterial) {
        const extension =
          replaceFile.name.match(/(\.[^./\\]+)$/)?.[1]?.toLowerCase() ?? "";

        storagePath = `${editingMaterial.folder_id}/${Date.now()}_${crypto.randomUUID()}${extension}`;
        uploadedNewPath = storagePath;

        const { error: uploadError } = await supabase.storage
          .from("materials")
          .upload(storagePath, replaceFile, { upsert: false });

        if (uploadError) throw uploadError;

        fileUrl = supabase.storage
          .from("materials")
          .getPublicUrl(storagePath).data.publicUrl;
        fileName = replaceFile.name;
        mimeType = replaceFile.type || null;
        fileSize = replaceFile.size;
        materialType = typeFromName(replaceFile.name);
      }

      const payload = {
        title,
        description: materialForm.description.trim() || null,
        material_type: materialType,
        file_url: fileUrl,
        external_url: materialForm.external_url.trim() || null,
        file_name: fileName,
        mime_type: mimeType,
        file_size: fileSize,
        storage_path: storagePath,
        notes: materialForm.notes.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (editingMaterial) {
        const { error } = await supabase
          .from("materials")
          .update(payload)
          .eq("id", editingMaterial.id);

        if (error) throw error;

        if (
          replaceFile &&
          editingMaterial.storage_path &&
          editingMaterial.storage_path !== storagePath
        ) {
          await supabase.storage
            .from("materials")
            .remove([editingMaterial.storage_path]);
        }
      } else {
        const { error } = await supabase.from("materials").insert({
          ...payload,
          folder_id: currentFolderId,
          source: "TLeiter",
          sort_order: 0,
        });

        if (error) throw error;
      }

      await loadData();
      setMaterialModalOpen(false);
      setEditingMaterial(null);
      setReplaceFile(null);
    } catch (error) {
      console.error("Save material:", error);

      if (uploadedNewPath) {
        await supabase.storage.from("materials").remove([uploadedNewPath]);
      }

      toast.error(
        t(
          "Не удалось сохранить материал.",
          "Das Material konnte nicht gespeichert werden.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveRename() {
    if (!renameTarget || !canManage) return;

    const title = renameValue.trim();

    if (!title) return;

    setSaving(true);

    const { error } = await supabase
      .from("materials")
      .update({ title, updated_at: new Date().toISOString() })
      .eq("id", renameTarget.id);

    setSaving(false);

    if (error) {
      console.error(error);
      toast.error(
        t("Не удалось переименовать.", "Umbenennen fehlgeschlagen."),
      );
      return;
    }

    setRenameTarget(null);
    await loadData();
  }

  /* ============================================================
   * RENDER PIECES
   * ============================================================ */

  function Check_({ on }: { on: boolean }) {
    return (
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
          on
            ? "border-[#FFC93C] bg-[#FFC93C] text-[#1B2431]"
            : "border-neutral-300 bg-white text-transparent"
        }`}
      >
        <Check size={14} strokeWidth={3} />
      </span>
    );
  }

  function metaLine(item: Item) {
    if (item.kind === "folder" && item.folder) {
      if (tab === "trash") {
        return `${t("Папка", "Ordner")} · ${formatDate(
          item.folder.deleted_at ?? item.folder.updated_at,
          language,
        )}`;
      }

      const count = childCount.get(item.folder.id) ?? 0;

      return `${t("Папка", "Ordner")} · ${count} ${t("элем.", "Elem.")}`;
    }

    const material = item.material as Material;

    return [
      materialTypeLabel(material.material_type, language),
      material.file_size ? formatFileSize(material.file_size) : null,
      formatDate(
        tab === "trash"
          ? (material.deleted_at ?? material.updated_at)
          : material.created_at,
        language,
      ),
    ]
      .filter(Boolean)
      .join(" · ");
  }

  function onItemPrimary(item: Item) {
    if (selectMode) {
      toggleSelect(item.key);
      return;
    }

    if (tab === "trash") {
      setMenuItem(item);
      return;
    }

    if (item.kind === "folder" && item.folder) {
      goToFolder(item.folder.id);
      return;
    }

    if (item.material) {
      openMaterial(item.material);
    }
  }

  function renderIcon(item: Item, big = false) {
    const size = big ? 26 : 19;

    if (item.kind === "folder") {
      return (
        <div
          className={`flex shrink-0 items-center justify-center rounded-2xl bg-[#FFF3CF] text-[#B7791F] ${
            big ? "h-16 w-16" : "h-12 w-12"
          }`}
        >
          <Folder size={size} strokeWidth={1.8} />
        </div>
      );
    }

    const material = item.material as Material;

    if (big && material.material_type === "image" && material.file_url) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={material.file_url}
          alt=""
          loading="lazy"
          className="h-16 w-16 shrink-0 rounded-2xl object-cover"
        />
      );
    }

    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-2xl ${
          TYPE_TINT[material.material_type]
        } ${big ? "h-16 w-16" : "h-12 w-12"}`}
      >
        {getMaterialIcon(material.material_type, size)}
      </div>
    );
  }

  function renderRow(item: Item) {
    const isSel = selected.has(item.key);
    const material = item.material;
    const highlighted =
      item.kind === "file" && material?.id === highlightedMaterialId;

    return (
      <div
        key={item.key}
        ref={highlighted ? highlightedMaterialRef : undefined}
        className={`flex items-center gap-3 px-3 py-3 transition-colors sm:px-5 ${
          highlighted
            ? "bg-amber-50 ring-2 ring-inset ring-amber-300"
            : isSel
              ? "bg-[#FFF8E1]"
              : "hover:bg-[#FAF8F3]"
        }`}
      >
        {selectMode && <Check_ on={isSel} />}

        <button
          type="button"
          onClick={() => onItemPrimary(item)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {renderIcon(item)}

          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold">
              {item.name}
            </div>
            <div className="mt-0.5 truncate text-xs text-neutral-400">
              {metaLine(item)}
            </div>
            {item.path && (
              <div className="mt-0.5 truncate text-[11px] text-neutral-400">
                {item.path}
              </div>
            )}
          </div>
        </button>

        {!selectMode && (
          <div className="flex shrink-0 items-center gap-0.5">
            {item.kind === "file" && material && tab !== "trash" && (
              <button
                type="button"
                onClick={() => toggleFavorite(material)}
                aria-label={t("В избранное", "Favorit")}
                className={`flex h-10 w-10 items-center justify-center rounded-xl hover:bg-neutral-100 ${
                  favorites.has(material.id)
                    ? "text-[#E0A800]"
                    : "text-neutral-300"
                }`}
              >
                <Star
                  size={17}
                  fill={favorites.has(material.id) ? "currentColor" : "none"}
                />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuItem(item)}
              aria-label={t("Действия", "Aktionen")}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
            >
              <MoreHorizontal size={18} />
            </button>
          </div>
        )}

        {!selectMode && item.kind === "folder" && tab !== "trash" && (
          <ChevronRight size={17} className="shrink-0 text-neutral-300" />
        )}
      </div>
    );
  }

  function renderCard(item: Item) {
    const isSel = selected.has(item.key);
    const material = item.material;
    const highlighted =
      item.kind === "file" && material?.id === highlightedMaterialId;

    return (
      <div
        key={item.key}
        ref={highlighted ? highlightedMaterialRef : undefined}
        className={`relative flex flex-col rounded-2xl border p-3 transition-colors ${
          highlighted
            ? "border-amber-300 bg-amber-50"
            : isSel
              ? "border-[#FFC93C] bg-[#FFF8E1]"
              : "border-neutral-200 bg-white hover:border-neutral-300"
        }`}
      >
        {selectMode && (
          <div className="absolute left-2 top-2 z-10">
            <Check_ on={isSel} />
          </div>
        )}

        {!selectMode && (
          <button
            type="button"
            onClick={() => setMenuItem(item)}
            aria-label={t("Действия", "Aktionen")}
            className="absolute right-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100"
          >
            <MoreHorizontal size={16} />
          </button>
        )}

        <button
          type="button"
          onClick={() => onItemPrimary(item)}
          className="flex flex-1 flex-col items-start gap-3 text-left"
        >
          {renderIcon(item, true)}

          <div className="w-full min-w-0">
            <div className="line-clamp-2 text-sm font-semibold leading-snug">
              {item.name}
            </div>
            <div className="mt-1 truncate text-[11px] text-neutral-400">
              {metaLine(item)}
            </div>
            {item.path && (
              <div className="truncate text-[11px] text-neutral-400">
                {item.path}
              </div>
            )}
          </div>
        </button>

        {item.kind === "file" && material && tab !== "trash" && !selectMode && (
          <button
            type="button"
            onClick={() => toggleFavorite(material)}
            aria-label={t("В избранное", "Favorit")}
            className={`absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-lg ${
              favorites.has(material.id) ? "text-[#E0A800]" : "text-neutral-300"
            }`}
          >
            <Star
              size={16}
              fill={favorites.has(material.id) ? "currentColor" : "none"}
            />
          </button>
        )}
      </div>
    );
  }

  /* ---------- picker (move / copy) ---------- */

  function renderPicker() {
    if (!picker) return null;

    const movingFolderIds = new Set<number>();

    if (picker.mode === "move") {
      for (const item of picker.items) {
        if (item.kind === "folder") {
          movingFolderIds.add(item.id);
          for (const id of descendantFolderIds(item.id)) {
            movingFolderIds.add(id);
          }
        }
      }
    }

    const rows: { folder: MaterialFolder; depth: number }[] = [];

    function walk(parentId: number | null, depth: number) {
      const children = folders
        .filter((folder) => folder.parent_id === parentId)
        .sort((a, b) => compareFolders(a, b, language, folders));

      for (const folder of children) {
        rows.push({ folder, depth });
        walk(folder.id, depth + 1);
      }
    }

    walk(null, 0);

    const sourceFolderIds = new Set(
      picker.items.map((item) =>
        item.kind === "file"
          ? (item.material?.folder_id ?? -1)
          : (item.folder?.parent_id ?? -1),
      ),
    );

    return (
      <Modal onClose={() => !busy && setPicker(null)} z={130}>
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <div>
            <h2 className="font-semibold">
              {picker.mode === "move"
                ? t("Переместить в папку", "In Ordner verschieben")
                : t("Копировать в папку", "In Ordner kopieren")}
            </h2>
            <p className="mt-1 text-xs text-neutral-400">
              {picker.items.length} {t("элем.", "Elem.")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPicker(null)}
            disabled={busy}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 hover:bg-neutral-100"
          >
            <X size={17} />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {rows.map(({ folder, depth }) => {
            const blocked = movingFolderIds.has(folder.id);
            const isRootLang = folder.parent_id == null;
            const here = sourceFolderIds.has(folder.id);

            return (
              <button
                key={folder.id}
                type="button"
                disabled={blocked || busy || isRootLang}
                onClick={() =>
                  picker.mode === "move"
                    ? moveItems(picker.items, folder.id)
                    : copyItems(picker.items, folder.id)
                }
                style={{ paddingLeft: 12 + depth * 18 }}
                className={`flex w-full items-center gap-2 rounded-xl py-2.5 pr-3 text-left text-sm transition-colors ${
                  isRootLang
                    ? "cursor-default font-semibold text-neutral-400"
                    : blocked
                      ? "cursor-not-allowed text-neutral-300"
                      : "text-neutral-800 hover:bg-[#FFF8E1]"
                }`}
              >
                {isRootLang ? (
                  <BookOpen size={15} />
                ) : (
                  <Folder size={15} className="text-[#B7791F]" />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {getFolderName(folder, language, folders)}
                </span>
                {here && !isRootLang && (
                  <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-500">
                    {t("здесь", "hier")}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="border-t border-neutral-200 bg-neutral-50 px-5 py-3 text-xs text-neutral-400">
          {t(
            "Выберите папку. В корень (Deutsch / Русский) переносить нельзя.",
            "Wähle einen Ordner. In die Wurzel (Deutsch / Русский) kann nicht verschoben werden.",
          )}
        </div>
      </Modal>
    );
  }

  /* ---------- item action sheet ---------- */

  function renderMenu() {
    if (!menuItem) return null;

    const item = menuItem;
    const material = item.material;

    type Action = {
      label: string;
      icon: ReactNode;
      run: () => void;
      danger?: boolean;
    };

    const actions: Action[] = [];

    if (tab === "trash") {
      if (canManage) {
        actions.push({
          label: t("Восстановить", "Wiederherstellen"),
          icon: <RotateCcw size={17} />,
          run: () => restoreItems([item]),
        });
        actions.push({
          label: t("Удалить навсегда", "Endgültig löschen"),
          icon: <Trash2 size={17} />,
          run: () => {
            setMenuItem(null);
            setConfirmPurge([item]);
          },
          danger: true,
        });
      }
    } else {
      actions.push({
        label: t("Открыть", "Öffnen"),
        icon:
          item.kind === "folder" ? (
            <FolderOpen size={17} />
          ) : (
            <FileText size={17} />
          ),
        run: () => {
          setMenuItem(null);
          if (item.kind === "folder" && item.folder) goToFolder(item.folder.id);
          else if (material) openMaterial(material);
        },
      });

      if (item.kind === "file" && material) {
        actions.push({
          label: favorites.has(material.id)
            ? t("Убрать из избранного", "Aus Favoriten entfernen")
            : t("В избранное", "Zu Favoriten"),
          icon: <Star size={17} />,
          run: () => {
            setMenuItem(null);
            toggleFavorite(material);
          },
        });

        if (material.file_url) {
          actions.push({
            label: t("Скачать", "Herunterladen"),
            icon: <Download size={17} />,
            run: () => {
              setMenuItem(null);
              downloadMaterial(material);
            },
          });
        }
      }

      if (item.kind === "folder" && item.folder && tab === "browse") {
        actions.push({
          label: t("Показать путь", "Pfad anzeigen"),
          icon: <ChevronRight size={17} />,
          run: () => {
            setMenuItem(null);
            if (item.folder?.parent_id != null) {
              goToFolder(item.folder.parent_id);
            }
          },
        });
      }

      if (item.kind === "file" && material && tab !== "browse" && material.folder_id != null) {
        actions.push({
          label: t("Показать в папке", "Im Ordner zeigen"),
          icon: <Folder size={17} />,
          run: () => {
            const folderId = material.folder_id as number;
            setMenuItem(null);
            goToFolder(folderId);
            setHighlightedMaterialId(material.id);
          },
        });
      }

      if (canManage) {
        if (item.kind === "file" && material) {
          actions.push({
            label: t("Переименовать", "Umbenennen"),
            icon: <Pencil size={17} />,
            run: () => {
              setMenuItem(null);
              setRenameTarget(material);
              setRenameValue(material.title);
            },
          });
          actions.push({
            label: t("Изменить подробности", "Details bearbeiten"),
            icon: <FileText size={17} />,
            run: () => {
              setMenuItem(null);
              openEditMaterialModal(material);
            },
          });
          actions.push({
            label: t("Копировать в…", "Kopieren nach …"),
            icon: <Copy size={17} />,
            run: () => {
              setMenuItem(null);
              setPicker({ mode: "copy", items: [item] });
            },
          });
        } else if (item.folder) {
          actions.push({
            label: t("Переименовать", "Umbenennen"),
            icon: <Pencil size={17} />,
            run: () => {
              setMenuItem(null);
              openEditFolderModal(item.folder as MaterialFolder);
            },
          });
        }

        actions.push({
          label: t("Переместить в…", "Verschieben nach …"),
          icon: <FolderInput size={17} />,
          run: () => {
            setMenuItem(null);
            setPicker({ mode: "move", items: [item] });
          },
        });

        actions.push({
          label: t("В корзину", "In den Papierkorb"),
          icon: <Trash2 size={17} />,
          run: () => {
            setMenuItem(null);
            setConfirmTrash([item]);
          },
          danger: true,
        });
      }
    }

    return (
      <Modal onClose={() => setMenuItem(null)} z={120}>
        <div className="mt-sheet">
          <div className="flex items-center gap-3 border-b border-neutral-200 px-5 py-4">
            {renderIcon(item)}
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{item.name}</div>
              <div className="truncate text-xs text-neutral-400">
                {metaLine(item)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMenuItem(null)}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 hover:bg-neutral-100"
            >
              <X size={17} />
            </button>
          </div>

          <div className="p-2">
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={action.run}
                disabled={busy}
                className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors ${
                  action.danger
                    ? "text-red-600 hover:bg-red-50"
                    : "text-neutral-800 hover:bg-[#FFF8E1]"
                }`}
              >
                {action.icon}
                {action.label}
              </button>
            ))}
          </div>
        </div>
      </Modal>
    );
  }

  /* ============================================================
   * RENDER
   * ============================================================ */

  const typeChips: (MaterialType | "all")[] = ["all", ...typesPresent];

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: "date", label: t("По дате", "Nach Datum") },
    { key: "name", label: t("По имени", "Nach Name") },
    { key: "size", label: t("По размеру", "Nach Größe") },
    { key: "type", label: t("По типу", "Nach Typ") },
  ];

  const activeUploads = uploads.filter(
    (job) => job.status === "up" || job.status === "wait",
  ).length;

  const totalProgress =
    uploads.length === 0
      ? 0
      : uploads.reduce((sum, job) => sum + job.progress, 0) / uploads.length;

  const trashCount =
    trashRoots.folderRoots.length + trashRoots.materialRoots.length;

  const tabs: { id: Tab; label: string; icon: ReactNode; count?: number }[] = [
    {
      id: "browse",
      label: t("Обзор", "Übersicht"),
      icon: <Folder size={15} />,
    },
    {
      id: "recent",
      label: t("Недавние", "Zuletzt"),
      icon: <Clock size={15} />,
    },
    {
      id: "fav",
      label: t("Избранное", "Favoriten"),
      icon: <Star size={15} />,
      count: favorites.size,
    },
    ...(canManage
      ? [
          {
            id: "trash" as Tab,
            label: t("Корзина", "Papierkorb"),
            icon: <Trash2 size={15} />,
            count: trashCount,
          },
        ]
      : []),
  ];

  const emptyText =
    tab === "recent"
      ? t(
          "Здесь появятся материалы, которые вы открывали.",
          "Hier erscheinen Materialien, die du geöffnet hast.",
        )
      : tab === "fav"
        ? t(
            "Отмечайте звёздочкой нужные материалы — они будут здесь.",
            "Markiere Materialien mit dem Stern — sie erscheinen hier.",
          )
        : tab === "trash"
          ? t("Корзина пуста.", "Der Papierkorb ist leer.")
          : searchQuery
            ? t("Ничего не найдено", "Keine Ergebnisse gefunden")
            : currentFolderId == null
              ? t("Папок пока нет", "Noch keine Ordner")
              : t(
                  canManage
                    ? "Папка пуста. Перетащите сюда файлы или нажмите «Загрузить»."
                    : "Эта папка пока пуста",
                  canManage
                    ? "Der Ordner ist leer. Ziehe Dateien hierher oder klicke auf „Hochladen“."
                    : "Dieser Ordner ist noch leer",
                );

  const canUploadHere =
    canManage && tab === "browse" && currentFolderId != null;

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-neutral-900">
      <style>{MT_CSS}</style>

      <main className="mx-auto w-full max-w-[1500px] px-3 pb-36 pt-3 sm:px-6 sm:pb-24 sm:pt-5 lg:px-8">
        {/* HERO */}
        <section
          className="mb-4 overflow-hidden rounded-[26px] p-5 text-white shadow-[0_18px_50px_rgba(15,23,42,0.12)] sm:p-6"
          style={{ background: NAVY }}
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-2xl"
                  style={{ background: YELLOW, color: NAVY }}
                >
                  <BookOpen size={18} strokeWidth={1.9} />
                </div>

                <span className="rounded-full border border-white/10 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/70">
                  {currentContentLanguage === "de"
                    ? "Deutsch"
                    : currentContentLanguage === "ru"
                      ? "Русский"
                      : "Materialien"}
                </span>
              </div>

              <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl">
                {currentFolder
                  ? getFolderName(currentFolder, language, folders)
                  : t("Материалы", "Materialien")}
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-5 text-white/60">
                {currentFolder?.description ||
                  t(
                    "Материалы для служения подросткам",
                    "Materialien für den Teeniedienst",
                  )}
              </p>
            </div>

            {canUploadHere && (
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button
                  type="button"
                  onClick={openCreateFolderModal}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white hover:bg-white/15"
                >
                  <Folder size={16} />
                  {t("Новая папка", "Neuer Ordner")}
                </button>

                <button
                  type="button"
                  onClick={openLinkModal}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white hover:bg-white/15"
                >
                  <LinkIcon size={16} />
                  {t("Ссылка", "Link")}
                </button>

                <button
                  type="button"
                  onClick={() => filesInputRef.current?.click()}
                  className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold sm:col-span-1"
                  style={{ background: YELLOW, color: NAVY }}
                >
                  <Upload size={17} />
                  {t("Загрузить файлы", "Dateien hochladen")}
                </button>
              </div>
            )}
          </div>

          <input
            ref={filesInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={onFilesChosen}
          />
        </section>

        {/* ACTUAL SERVICE */}
        {!loading &&
          tab === "browse" &&
          currentFolderId == null &&
          !search &&
          currentServices.map((service) => {
            const material = materials.find(
              (item) => item.id === service.material_id,
            );

            if (!material) return null;

            const serviceTitle =
              (isRu
                ? service.title_ru || service.title_de
                : service.title_de || service.title_ru) || material.title;

            const hasLink = Boolean(materialUrl(material));

            return (
              <section
                key={service.id}
                className="mb-3 overflow-hidden rounded-[22px] p-4 text-white shadow-[0_10px_30px_rgba(15,23,42,0.14)]"
                style={{ background: NAVY }}
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/50">
                  {t("Актуальное служение", "Aktueller Gottesdienst")}
                  {" · "}
                  {new Date(
                    `${service.schedule_date}T12:00:00`,
                  ).toLocaleDateString(isRu ? "ru-RU" : "de-DE", {
                    weekday: "short",
                    day: "numeric",
                    month: "long",
                  })}
                  {" · "}
                  {service.service_time}
                </p>

                <h2 className="mt-1.5 line-clamp-2 text-[18px] font-bold leading-tight tracking-[-0.02em]">
                  {serviceTitle}
                </h2>

                <div className="mt-3 flex flex-wrap gap-2">
                  {hasLink && (
                    <button
                      type="button"
                      onClick={() => openMaterial(material)}
                      className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold"
                      style={{ background: YELLOW, color: NAVY }}
                    >
                      <FileText size={16} />
                      {t("Открыть материал", "Material öffnen")}
                    </button>
                  )}

                  {material.folder_id != null && (
                    <button
                      type="button"
                      onClick={() => {
                        goToFolder(material.folder_id as number);
                        setHighlightedMaterialId(material.id);
                      }}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 px-4 text-sm font-semibold text-white/90"
                    >
                      <Folder size={16} />
                      {t("Показать в папке", "Im Ordner zeigen")}
                    </button>
                  )}
                </div>
              </section>
            );
          })}

        {/* TABS */}
        <div className="mb-3 flex gap-1 overflow-x-auto rounded-2xl border border-neutral-200 bg-white p-1 shadow-sm">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => switchTab(entry.id)}
              className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition-colors ${
                tab === entry.id
                  ? "text-[#1B2431]"
                  : "text-neutral-500 hover:bg-neutral-50"
              }`}
              style={tab === entry.id ? { background: YELLOW } : undefined}
            >
              {entry.icon}
              {entry.label}
              {entry.count ? (
                <span
                  className={`rounded-full px-1.5 text-[10px] ${
                    tab === entry.id
                      ? "bg-[#1B2431]/15"
                      : "bg-neutral-100 text-neutral-500"
                  }`}
                >
                  {entry.count}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {/* SEARCH + VIEW + SORT */}
        <section className="mb-3 space-y-2">
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t(
                  "Поиск по всем материалам и папкам...",
                  "In allen Materialien und Ordnern suchen...",
                )}
                className="h-12 w-full rounded-2xl border border-neutral-200 bg-white pl-10 pr-10 text-sm shadow-sm outline-none focus:border-[#FFC93C]"
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="flex shrink-0 rounded-2xl border border-neutral-200 bg-white p-1 shadow-sm">
              {(
                [
                  ["list", <List key="l" size={17} />],
                  ["grid", <LayoutGrid key="g" size={17} />],
                ] as [ViewMode, ReactNode][]
              ).map(([mode, icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => changeView(mode)}
                  aria-label={mode}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                    view === mode
                      ? "text-[#1B2431]"
                      : "text-neutral-400 hover:bg-neutral-50"
                  }`}
                  style={view === mode ? { background: YELLOW } : undefined}
                >
                  {icon}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {tab === "browse" && searchQuery && (
              <button
                type="button"
                onClick={() => setSearchEverywhere((value) => !value)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#FFC93C] bg-[#FFF8E1] px-3 text-xs font-semibold text-[#8a6400]"
              >
                <Search size={13} />
                {searchEverywhere
                  ? t("Везде", "Überall")
                  : t("В этой папке", "In diesem Ordner")}
              </button>
            )}

            {typeChips.length > 2 &&
              tab !== "trash" &&
              typeChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setTypeFilter(chip)}
                  className={`h-9 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    typeFilter === chip
                      ? "border-[#1B2431] bg-[#1B2431] text-white"
                      : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
                  }`}
                >
                  {chip === "all"
                    ? t("Все", "Alle")
                    : materialTypeLabel(chip, language)}
                </button>
              ))}

            {tab !== "recent" && tab !== "trash" && (
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <ArrowUpDown size={14} className="text-neutral-400" />
                {sortOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => changeSort(option.key)}
                    className={`h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
                      sortKey === option.key
                        ? "bg-neutral-200 text-neutral-900"
                        : "text-neutral-500 hover:bg-neutral-100"
                    }`}
                  >
                    {option.label}
                    {sortKey === option.key
                      ? sortDir === "asc"
                        ? " ↑"
                        : " ↓"
                      : ""}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* BREADCRUMBS */}
        {tab === "browse" && !globalSearch && (
          <div className="mb-3 flex items-center gap-2">
            {currentFolder && (
              <button
                type="button"
                onClick={goBack}
                aria-label={t("Назад", "Zurück")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 shadow-sm"
              >
                <ArrowLeft size={16} />
              </button>
            )}

            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto whitespace-nowrap rounded-2xl border border-neutral-200 bg-white px-2 py-1.5 shadow-sm">
              <button
                type="button"
                onClick={goHome}
                className={`rounded-lg px-2 py-1.5 text-sm ${
                  currentFolderId == null
                    ? "font-semibold text-neutral-900"
                    : "text-neutral-500"
                }`}
              >
                {t("Служение подросткам", "Teeniedienst")}
              </button>

              {breadcrumbs.map((breadcrumb, index) => (
                <div key={breadcrumb.id} className="flex items-center gap-1">
                  <ChevronRight size={14} className="text-neutral-300" />
                  <button
                    type="button"
                    onClick={() => goToFolder(breadcrumb.id)}
                    className={`rounded-lg px-2 py-1.5 text-sm ${
                      index === breadcrumbs.length - 1
                        ? "font-semibold text-neutral-900"
                        : "text-neutral-500"
                    }`}
                  >
                    {breadcrumb.name}
                  </button>
                </div>
              ))}
            </div>

            {items.length > 0 && (
              <button
                type="button"
                onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
                className={`h-10 shrink-0 rounded-xl border px-3 text-sm font-semibold shadow-sm ${
                  selectMode
                    ? "border-[#1B2431] bg-[#1B2431] text-white"
                    : "border-neutral-200 bg-white text-neutral-700"
                }`}
              >
                {selectMode ? t("Готово", "Fertig") : t("Выбрать", "Auswählen")}
              </button>
            )}
          </div>
        )}

        {(tab !== "browse" || globalSearch) && items.length > 0 && (
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-xs text-neutral-500">
              {items.length} {t("элем.", "Elem.")}
              {tab === "trash" &&
                ` · ${t(
                  "хранятся, пока вы не очистите корзину",
                  "bleiben, bis der Papierkorb geleert wird",
                )}`}
            </p>

            <div className="flex gap-2">
              {tab === "trash" && canManage && (
                <button
                  type="button"
                  onClick={() => setConfirmPurge("all")}
                  className="h-10 rounded-xl border border-red-200 bg-white px-3 text-sm font-semibold text-red-600"
                >
                  {t("Очистить корзину", "Papierkorb leeren")}
                </button>
              )}

              <button
                type="button"
                onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
                className={`h-10 rounded-xl border px-3 text-sm font-semibold ${
                  selectMode
                    ? "border-[#1B2431] bg-[#1B2431] text-white"
                    : "border-neutral-200 bg-white text-neutral-700"
                }`}
              >
                {selectMode ? t("Готово", "Fertig") : t("Выбрать", "Auswählen")}
              </button>
            </div>
          </div>
        )}

        {/* CONTENT */}
        <section
          className={
            view === "list" || items.length === 0
              ? "overflow-hidden rounded-[26px] border border-neutral-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.05)]"
              : ""
          }
        >
          {loading ? (
            <div className="flex min-h-[280px] items-center justify-center text-sm text-neutral-400">
              {t("Загрузка...", "Wird geladen...")}
            </div>
          ) : items.length === 0 ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center px-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF3CF] text-[#B7791F]">
                {searchQuery ? (
                  <Search size={20} />
                ) : tab === "trash" ? (
                  <Trash2 size={20} />
                ) : tab === "fav" ? (
                  <Star size={20} />
                ) : tab === "recent" ? (
                  <Clock size={20} />
                ) : (
                  <FolderOpen size={20} />
                )}
              </div>

              <p className="max-w-xs text-sm font-medium text-neutral-700">
                {emptyText}
              </p>

              {canUploadHere && !searchQuery && (
                <button
                  type="button"
                  onClick={() => filesInputRef.current?.click()}
                  className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold"
                  style={{ background: YELLOW, color: NAVY }}
                >
                  <Upload size={16} />
                  {t("Загрузить файлы", "Dateien hochladen")}
                </button>
              )}
            </div>
          ) : view === "list" ? (
            <div className="divide-y divide-neutral-100">
              {items.map((item) => renderRow(item))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {items.map((item) => renderCard(item))}
            </div>
          )}
        </section>
      </main>

      {/* DRAG OVERLAY */}
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-[150] flex items-center justify-center bg-[#1B2431]/70 p-6 backdrop-blur-sm">
          <div className="mt-pop rounded-3xl border-2 border-dashed border-[#FFC93C] bg-[#1B2431] px-8 py-10 text-center text-white">
            <Upload size={34} className="mx-auto mb-3 text-[#FFC93C]" />
            <p className="text-lg font-bold">
              {currentFolderId != null && tab === "browse"
                ? t("Отпустите, чтобы загрузить", "Zum Hochladen loslassen")
                : t(
                    "Сначала откройте папку",
                    "Öffne zuerst einen Ordner",
                  )}
            </p>
            {currentFolder && tab === "browse" && (
              <p className="mt-1 text-sm text-white/60">
                {getFolderName(currentFolder, language, folders)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* SELECTION BAR */}
      {selectMode && (
        <div className="mt-sheet fixed inset-x-0 bottom-20 z-[90] flex justify-center px-3 sm:bottom-6">
          <div
            className="flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl p-1.5 text-white shadow-2xl"
            style={{ background: NAVY }}
          >
            <div className="shrink-0 px-3 text-sm font-semibold">
              {selected.size > 0
                ? `${t("Выбрано", "Gewählt")}: ${selected.size}`
                : t("Выберите элементы", "Elemente wählen")}
            </div>

            <BarButton onClick={selectAll}>
              {selected.size === items.length && items.length > 0
                ? t("Снять всё", "Keine")
                : t("Все", "Alle")}
            </BarButton>

            {tab === "trash" ? (
              canManage && (
                <>
                  <BarButton
                    disabled={selected.size === 0 || busy}
                    onClick={() => restoreItems(selectedItems)}
                    icon={<RotateCcw size={16} />}
                  >
                    {t("Восстановить", "Wiederherst.")}
                  </BarButton>
                  <BarButton
                    danger
                    disabled={selected.size === 0 || busy}
                    onClick={() => setConfirmPurge(selectedItems)}
                    icon={<Trash2 size={16} />}
                  >
                    {t("Навсегда", "Endgültig")}
                  </BarButton>
                </>
              )
            ) : (
              <>
                <BarButton
                  disabled={selected.size === 0}
                  onClick={() => downloadMany(selectedItems)}
                  icon={<Download size={16} />}
                >
                  {t("Скачать", "Laden")}
                </BarButton>

                {canManage && (
                  <>
                    <BarButton
                      disabled={selected.size === 0 || busy}
                      onClick={() =>
                        setPicker({ mode: "move", items: selectedItems })
                      }
                      icon={<FolderInput size={16} />}
                    >
                      {t("Переместить", "Verschieben")}
                    </BarButton>
                    <BarButton
                      disabled={selected.size === 0 || busy}
                      onClick={() =>
                        setPicker({ mode: "copy", items: selectedItems })
                      }
                      icon={<Copy size={16} />}
                    >
                      {t("Копировать", "Kopieren")}
                    </BarButton>
                    <BarButton
                      danger
                      disabled={selected.size === 0 || busy}
                      onClick={() => setConfirmTrash(selectedItems)}
                      icon={<Trash2 size={16} />}
                    >
                      {t("В корзину", "Papierkorb")}
                    </BarButton>
                  </>
                )}
              </>
            )}

            <button
              type="button"
              onClick={exitSelect}
              aria-label="close"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/70 hover:bg-white/10"
            >
              <X size={17} />
            </button>
          </div>
        </div>
      )}

      {/* UPLOAD PANEL */}
      {uploads.length > 0 && (
        <div className="mt-sheet fixed bottom-24 right-3 z-[95] w-[min(360px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl sm:bottom-6 sm:right-6">
          <button
            type="button"
            onClick={() => setUploadPanelOpen((value) => !value)}
            className="flex w-full items-center gap-3 px-4 py-3 text-left"
          >
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ background: YELLOW, color: NAVY }}
            >
              <Upload size={16} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">
                {activeUploads > 0
                  ? `${t("Загрузка", "Upload")}: ${activeUploads}`
                  : t("Загрузка завершена", "Upload abgeschlossen")}
              </div>

              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                <div
                  className="mt-bar h-full rounded-full"
                  style={{
                    width: `${Math.round(totalProgress * 100)}%`,
                    background: YELLOW,
                  }}
                />
              </div>
            </div>

            {activeUploads === 0 && (
              <span
                role="button"
                tabIndex={0}
                onClick={(event) => {
                  event.stopPropagation();
                  setUploads([]);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") setUploads([]);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100"
              >
                <X size={15} />
              </span>
            )}
          </button>

          {uploadPanelOpen && (
            <div className="max-h-56 divide-y divide-neutral-100 overflow-y-auto border-t border-neutral-100">
              {uploads.map((job) => (
                <div key={job.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {job.name}
                    </span>
                    <span
                      className={`shrink-0 ${
                        job.status === "error"
                          ? "text-red-600"
                          : job.status === "done"
                            ? "text-emerald-600"
                            : "text-neutral-400"
                      }`}
                    >
                      {job.status === "error"
                        ? t("Ошибка", "Fehler")
                        : job.status === "done"
                          ? t("Готово", "Fertig")
                          : job.status === "wait"
                            ? t("В очереди", "Wartet")
                            : `${Math.round(job.progress * 100)}%`}
                    </span>
                  </div>

                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-neutral-100">
                    <div
                      className="mt-bar h-full rounded-full"
                      style={{
                        width: `${Math.round(job.progress * 100)}%`,
                        background:
                          job.status === "error" ? "#DC2626" : YELLOW,
                      }}
                    />
                  </div>

                  <div className="mt-1 text-[10px] text-neutral-400">
                    {formatFileSize(job.size)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {renderMenu()}
      {renderPicker()}

      {/* FOLDER MODAL */}
      {folderModalOpen && canManage && (
        <Modal onClose={closeFolderModal} wide>
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
            <div>
              <h2 className="font-semibold">
                {editingFolder
                  ? t("Редактировать папку", "Ordner bearbeiten")
                  : t("Новая папка", "Neuer Ordner")}
              </h2>
              <p className="mt-1 text-xs text-neutral-400">
                {t("Папка", "Ordner")}
              </p>
            </div>
            <button
              type="button"
              onClick={closeFolderModal}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 hover:bg-neutral-100"
            >
              <X size={17} />
            </button>
          </div>

          <div className="space-y-4 p-5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                {t("Название (DE)", "Deutscher Name")}
              </label>
              <input
                value={folderForm.name_de}
                onChange={(event) =>
                  setFolderForm((previous) => ({
                    ...previous,
                    name_de: event.target.value,
                  }))
                }
                placeholder="z. B. 3. Jahr"
                className="h-11 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#FFC93C]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                {t("Название (RU)", "Russischer Name")}
              </label>
              <input
                value={folderForm.name_ru}
                onChange={(event) =>
                  setFolderForm((previous) => ({
                    ...previous,
                    name_ru: event.target.value,
                  }))
                }
                placeholder="например 3. Год"
                className="h-11 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#FFC93C]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                {t("Описание", "Beschreibung")}
              </label>
              <textarea
                value={folderForm.description}
                onChange={(event) =>
                  setFolderForm((previous) => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
                rows={3}
                className="w-full resize-none rounded-xl border border-neutral-200 px-3 py-3 text-sm outline-none focus:border-[#FFC93C]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-4">
            <button
              type="button"
              onClick={closeFolderModal}
              disabled={saving}
              className="h-11 rounded-xl px-4 text-sm text-neutral-500"
            >
              {t("Отмена", "Abbrechen")}
            </button>
            <button
              type="button"
              onClick={saveFolder}
              disabled={
                saving ||
                (!folderForm.name_de.trim() && !folderForm.name_ru.trim())
              }
              className="h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-40"
              style={{ background: YELLOW, color: NAVY }}
            >
              {saving
                ? t("Сохранение...", "Wird gespeichert...")
                : editingFolder
                  ? t("Сохранить", "Speichern")
                  : t("Создать", "Erstellen")}
            </button>
          </div>
        </Modal>
      )}

      {/* MATERIAL / LINK MODAL */}
      {materialModalOpen && canManage && (
        <Modal onClose={closeMaterialModal} wide>
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
            <div>
              <h2 className="font-semibold">
                {editingMaterial
                  ? t("Редактировать материал", "Material bearbeiten")
                  : t("Добавить ссылку", "Link hinzufügen")}
              </h2>
              <p className="mt-1 text-xs text-neutral-400">
                {editingMaterial
                  ? pathOfFolder(editingMaterial.folder_id)
                  : currentFolder
                    ? getFolderName(currentFolder, language, folders)
                    : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={closeMaterialModal}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 hover:bg-neutral-100"
            >
              <X size={17} />
            </button>
          </div>

          <div className="space-y-4 p-5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                {t("Название", "Titel")} *
              </label>
              <input
                value={materialForm.title}
                onChange={(event) =>
                  setMaterialForm((previous) => ({
                    ...previous,
                    title: event.target.value,
                  }))
                }
                className="h-11 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#FFC93C]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                {t("Тип материала", "Materialtyp")}
              </label>
              <select
                value={materialForm.material_type}
                onChange={(event) =>
                  setMaterialForm((previous) => ({
                    ...previous,
                    material_type: event.target.value as MaterialType,
                  }))
                }
                className="h-11 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-[#FFC93C]"
              >
                {(
                  [
                    "other",
                    "pdf",
                    "word",
                    "powerpoint",
                    "excel",
                    "image",
                    "text",
                    "link",
                  ] as MaterialType[]
                ).map((type) => (
                  <option key={type} value={type}>
                    {materialTypeLabel(type, language)}
                  </option>
                ))}
              </select>
            </div>

            {editingMaterial && editingMaterial.storage_path && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                  {t("Заменить файл", "Datei ersetzen")}
                </label>
                <input
                  ref={replaceInputRef}
                  type="file"
                  className="hidden"
                  onChange={(event) =>
                    setReplaceFile(event.target.files?.[0] ?? null)
                  }
                />
                <button
                  type="button"
                  onClick={() => replaceInputRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-neutral-200 px-4 text-sm font-medium hover:bg-neutral-50"
                >
                  <Upload size={15} />
                  {t("Выбрать файл", "Datei auswählen")}
                </button>
                <p className="mt-2 truncate text-xs text-neutral-400">
                  {replaceFile
                    ? replaceFile.name
                    : editingMaterial.file_name ||
                      t("Файл не выбран", "Keine Datei ausgewählt")}
                </p>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                {t("Внешняя ссылка", "Externer Link")}
                {!editingMaterial && " *"}
              </label>
              <input
                value={materialForm.external_url}
                onChange={(event) =>
                  setMaterialForm((previous) => ({
                    ...previous,
                    external_url: event.target.value,
                  }))
                }
                placeholder="https://..."
                className="h-11 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#FFC93C]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                {t("Описание", "Beschreibung")}
              </label>
              <textarea
                value={materialForm.description}
                onChange={(event) =>
                  setMaterialForm((previous) => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
                rows={3}
                className="w-full resize-none rounded-xl border border-neutral-200 px-3 py-3 text-sm outline-none focus:border-[#FFC93C]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                {t("Заметки", "Notizen")}
              </label>
              <textarea
                value={materialForm.notes}
                onChange={(event) =>
                  setMaterialForm((previous) => ({
                    ...previous,
                    notes: event.target.value,
                  }))
                }
                rows={2}
                className="w-full resize-none rounded-xl border border-neutral-200 px-3 py-3 text-sm outline-none focus:border-[#FFC93C]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-4">
            <button
              type="button"
              onClick={closeMaterialModal}
              disabled={saving}
              className="h-11 rounded-xl px-4 text-sm text-neutral-500"
            >
              {t("Отмена", "Abbrechen")}
            </button>
            <button
              type="button"
              onClick={saveMaterial}
              disabled={
                saving ||
                !materialForm.title.trim() ||
                (!editingMaterial && !materialForm.external_url.trim())
              }
              className="h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-40"
              style={{ background: YELLOW, color: NAVY }}
            >
              {saving
                ? t("Сохранение...", "Wird gespeichert...")
                : editingMaterial
                  ? t("Сохранить", "Speichern")
                  : t("Создать", "Erstellen")}
            </button>
          </div>
        </Modal>
      )}

      {/* RENAME */}
      {renameTarget && canManage && (
        <Modal onClose={() => !saving && setRenameTarget(null)} z={125}>
          <div className="p-5">
            <h2 className="font-semibold">
              {t("Переименовать", "Umbenennen")}
            </h2>
            <input
              autoFocus
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") saveRename();
              }}
              className="mt-3 h-11 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#FFC93C]"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-4">
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              disabled={saving}
              className="h-11 rounded-xl px-4 text-sm text-neutral-500"
            >
              {t("Отмена", "Abbrechen")}
            </button>
            <button
              type="button"
              onClick={saveRename}
              disabled={saving || !renameValue.trim()}
              className="h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-40"
              style={{ background: YELLOW, color: NAVY }}
            >
              {t("Сохранить", "Speichern")}
            </button>
          </div>
        </Modal>
      )}

      {/* CONFIRM TRASH */}
      {confirmTrash && canManage && (
        <Modal onClose={() => !busy && setConfirmTrash(null)} z={140}>
          <div className="flex gap-3 p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <Trash2 size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold">
                {t("Переместить в корзину?", "In den Papierkorb verschieben?")}
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                {t(
                  "Элементы можно будет восстановить из корзины. Папки уйдут вместе со всем содержимым.",
                  "Die Elemente lassen sich aus dem Papierkorb wiederherstellen. Ordner werden samt Inhalt verschoben.",
                )}
              </p>
              <p className="mt-3 truncate rounded-xl bg-neutral-50 px-3 py-2 text-sm font-medium">
                {confirmTrash.length === 1
                  ? confirmTrash[0].name
                  : `${confirmTrash.length} ${t("элем.", "Elem.")}`}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 px-5 pb-5">
            <button
              type="button"
              onClick={() => setConfirmTrash(null)}
              disabled={busy}
              className="h-11 rounded-xl px-4 text-sm text-neutral-500"
            >
              {t("Отмена", "Abbrechen")}
            </button>
            <button
              type="button"
              onClick={() => trashItems(confirmTrash)}
              disabled={busy}
              className="h-11 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              {busy ? "..." : t("В корзину", "In den Papierkorb")}
            </button>
          </div>
        </Modal>
      )}

      {/* CONFIRM PURGE */}
      {confirmPurge && canManage && (
        <Modal onClose={() => !busy && setConfirmPurge(null)} z={140}>
          <div className="flex gap-3 p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <Trash2 size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold">
                {t("Удалить навсегда?", "Endgültig löschen?")}
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                {t(
                  "Файлы будут удалены без возможности восстановления.",
                  "Die Dateien werden unwiderruflich gelöscht.",
                )}
              </p>
              <p className="mt-3 truncate rounded-xl bg-neutral-50 px-3 py-2 text-sm font-medium">
                {confirmPurge === "all"
                  ? t("Вся корзина", "Der ganze Papierkorb")
                  : confirmPurge.length === 1
                    ? confirmPurge[0].name
                    : `${confirmPurge.length} ${t("элем.", "Elem.")}`}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 px-5 pb-5">
            <button
              type="button"
              onClick={() => setConfirmPurge(null)}
              disabled={busy}
              className="h-11 rounded-xl px-4 text-sm text-neutral-500"
            >
              {t("Отмена", "Abbrechen")}
            </button>
            <button
              type="button"
              onClick={() => purgeItems(confirmPurge)}
              disabled={busy}
              className="h-11 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              {busy ? "..." : t("Удалить", "Löschen")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function BarButton({
  children,
  onClick,
  disabled,
  icon,
  danger,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  icon?: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors disabled:opacity-30 ${
        danger
          ? "text-red-300 hover:bg-red-500/15"
          : "text-white hover:bg-white/10"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}