import {
  useEffect,
  useState,
  type ReactNode,
  type ComponentProps,
} from "react";
import { NavLink } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import type { EntityTable } from "dexie";
import { create } from "zustand";
import { toast } from "sonner";
import * as Dialog from "@radix-ui/react-dialog";
import { Send, X, Inbox, UploadCloud } from "lucide-react";
import { db, id, now, type Row } from "./data";
export const useApp = create<{
  ws: string;
  theme: string;
  setWs: (ws: string) => void;
  toggle: () => void;
}>((set) => ({
  ws: localStorage.getItem("gp-workspace") ?? "",
  theme: localStorage.getItem("gp-theme") ?? "light",
  setWs: (ws) => {
    localStorage.setItem("gp-workspace", ws);
    set({ ws });
  },
  toggle: () =>
    set((state) => {
      const theme = state.theme === "dark" ? "light" : "dark";
      localStorage.setItem("gp-theme", theme);
      return { theme };
    }),
}));
export function useRows<T extends Row>(table: EntityTable<T, "id">) {
  const ws = useApp((s) => s.ws);
  const rows = useLiveQuery(
    () => table.where("ws").equals(ws).toArray(),
    [table, ws],
    [],
  );
  return rows.every((row) => row.ws === ws) ? rows : [];
}
export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark">
        <Send size={19} />
      </span>
      GroupPilot
    </span>
  );
}
export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return <button className={"button " + className} {...props} />;
}
export function LinkButton({
  to,
  children,
  secondary = false,
}: {
  to: string;
  children: ReactNode;
  secondary?: boolean;
}) {
  return (
    <NavLink className={"button " + (secondary ? "secondary" : "")} to={to}>
      {children}
    </NavLink>
  );
}
export function Title({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={"card " + className}>{children}</section>;
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Inbox size={25} />
      <strong>{title}</strong>
      {children}
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Pill({ children }: { children: ReactNode }) {
  const key = String(children)
    .toLowerCase()
    .replace(/[^a-z]+/g, "-");
  return <span className={"pill " + key}>{children}</span>;
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal" aria-describedby={undefined}>
          <div className="row spread">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon" aria-label="Close">
              <X size={20} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Confirm({
  title,
  children,
  close,
  run,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  run: () => Promise<unknown>;
}) {
  return (
    <Modal title={title} close={close}>
      <p>{children}</p>
      <div className="actions">
        <Button className="secondary" onClick={close}>
          Cancel
        </Button>
        <Button
          className="danger"
          onClick={() =>
            void action(async () => {
              await run();
              close();
            })
          }
        >
          Confirm
        </Button>
      </div>
    </Modal>
  );
}
export async function action(fn: () => Promise<unknown>, success?: string) {
  try {
    await fn();
    if (success) toast.success(success);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "An error occurred");
  }
}
export const date = (value: number) =>
  new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
export const localDate = (value: number) => {
  const d = new Date(value);
  return new Date(value - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
export function download(
  name: string,
  value: Blob | string,
  type = "application/json",
) {
  const url = URL.createObjectURL(
    value instanceof Blob ? value : new Blob([value], { type }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv<T extends object>(rows: T[]) {
  const keys = Object.keys(rows[0] ?? {});
  const cell = (value: unknown) =>
    '"' +
    String(value ?? "")
      .replace(/^[=+\-@]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return [
    keys.map(cell).join(","),
    ...rows.map((row) =>
      keys.map((key) => cell(row[key as keyof T])).join(","),
    ),
  ].join("\n");
}
export function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}
export function AssetImage({
  asset,
  alt = "",
  className = "",
}: {
  asset?: string;
  alt?: string;
  className?: string;
}) {
  const row = useLiveQuery(
    () => (asset ? db.mediaAssets.get(asset) : undefined),
    [asset],
  );
  const url = useObjectUrl(row?.blob);
  return url ? <img src={url} alt={alt} className={className} /> : null;
}
export async function upload(ws: string, file: File, folder = "Uploads") {
  if (
    !/^image\/(png|jpe?g|webp|gif|avif|bmp|x-icon)$/i.test(file.type) ||
    file.size > 20 * 1024 * 1024
  )
    throw Error("Choose a supported image under 20 MB.");
  const bitmap = await createImageBitmap(file);
  bitmap.close();
  const key = id();
  await db.mediaAssets.add({
    id: key,
    ws,
    name: file.name,
    blob: file,
    folder,
    created: now(),
  });
  return key;
}
export function Upload({
  onFile,
  label = "Drop an image or browse files",
}: {
  onFile: (file: File) => void;
  label?: string;
}) {
  return (
    <label
      className="upload"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <UploadCloud size={22} />
      <span>{label}</span>
      <input
        type="file"
        aria-label={label}
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}
export function Select({
  items,
  ...props
}: ComponentProps<"select"> & { items: string[] }) {
  return (
    <select {...props}>
      {items.map((item) => (
        <option key={item}>{item}</option>
      ))}
    </select>
  );
}
