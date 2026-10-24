"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import {
  cleanCommand,
  DEFAULT_ASSISTANT_ID,
  fillPrompt,
  promptVariables,
  type Assistant,
  type SavedPrompt,
} from "@/chat-pro/library";

/* The chat's dialogs: assistants (presets), the prompt library, the /
   command menu and the form that fills a prompt's {{variables}}. */

export type CatalogProvider = { id: string; name: string; tier: string; models: string[]; defaultModel: string; error?: string };

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="rt-modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="rt-modal-card" data-wide={wide ? "true" : undefined}>
        <div className="rt-modal-head">
          <b>{title}</b>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="rt-modal-body">{children}</div>
      </div>
    </div>,
    document.querySelector(".rt") ?? document.body,
  );
}

export const DEFAULT_ASSISTANT: Assistant = {
  id: DEFAULT_ASSISTANT_ID,
  emoji: "✨",
  name: "Luxora (default)",
  instructions: "",
  model: "",
  tools: true,
  starters: [],
};

const TEMPERATURES: { value: string; label: string }[] = [
  { value: "", label: "Default" },
  { value: "0.2", label: "0.2 · precise" },
  { value: "0.7", label: "0.7 · balanced" },
  { value: "1", label: "1.0 · creative" },
  { value: "1.3", label: "1.3 · very creative" },
];

function ModelSelect({ value, onChange, providers }: { value: string; onChange: (value: string) => void; providers: CatalogProvider[] }) {
  return (
    <select className="rt-select" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Keep the chat&apos;s model</option>
      <option value="auto">Auto (free first)</option>
      {providers.map((provider) => (
        <optgroup key={provider.id} label={`${provider.name}${provider.tier === "paid" ? " (paid)" : ""}`}>
          {provider.models.map((model) => (
            <option key={model} value={`${provider.id}/${model}`}>
              {`${provider.name} · ${model}`}
            </option>
          ))}
        </optgroup>
      ))}
      {value && value !== "auto" && !providers.some((provider) => value.startsWith(`${provider.id}/`)) ? <option value={value}>{value}</option> : null}
    </select>
  );
}

function AssistantEditor({
  initial,
  providers,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: Assistant;
  providers: CatalogProvider[];
  onSave: (assistant: Assistant) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState<Assistant>(initial);
  const [starters, setStarters] = useState(initial.starters.join("\n"));
  const set = (patch: Partial<Assistant>) => setDraft((current) => ({ ...current, ...patch }));
  const valid = draft.name.trim() && draft.instructions.trim();
  return (
    <form
      className="rt-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        onSave({
          ...draft,
          name: draft.name.trim().slice(0, 60),
          emoji: draft.emoji.trim().slice(0, 8) || "🤖",
          instructions: draft.instructions.trim().slice(0, 8000),
          starters: starters.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 4),
          builtin: undefined,
        });
      }}
    >
      <div className="rt-form-row">
        <label className="rt-field rt-field--emoji">
          <span>Emoji</span>
          <input className="rt-input" value={draft.emoji} maxLength={8} onChange={(event) => set({ emoji: event.target.value })} />
        </label>
        <label className="rt-field" style={{ flex: 1 }}>
          <span>Name</span>
          <input className="rt-input" value={draft.name} maxLength={60} placeholder="Ex: Coach sport" onChange={(event) => set({ name: event.target.value })} autoFocus />
        </label>
      </div>
      <label className="rt-field">
        <span>Instructions — who it is, how it answers</span>
        <textarea
          className="rt-input rt-textarea"
          rows={7}
          value={draft.instructions}
          placeholder="Ex: Nta coach dyal sport. Jaweb b Darija, 3tini programme dyal 4 simanat, so9al 3la l-wazn o l-hadaf qbel…"
          onChange={(event) => set({ instructions: event.target.value })}
        />
      </label>
      <div className="rt-form-row">
        <label className="rt-field" style={{ flex: 2 }}>
          <span>Model</span>
          <ModelSelect value={draft.model} onChange={(model) => set({ model })} providers={providers} />
        </label>
        <label className="rt-field" style={{ flex: 1 }}>
          <span>Temperature</span>
          <select
            className="rt-select"
            value={draft.temperature === undefined ? "" : String(draft.temperature)}
            onChange={(event) => set({ temperature: event.target.value === "" ? undefined : Number(event.target.value) })}
          >
            {TEMPERATURES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
            {draft.temperature !== undefined && !TEMPERATURES.some((item) => item.value === String(draft.temperature)) ? (
              <option value={String(draft.temperature)}>{draft.temperature}</option>
            ) : null}
          </select>
        </label>
      </div>
      <label className="rt-check">
        <input type="checkbox" checked={draft.tools} onChange={(event) => set({ tools: event.target.checked })} />
        <span>Studio tools — it can build sites, make images, videos and diagrams</span>
      </label>
      <label className="rt-field">
        <span>Conversation starters (one per line, 4 max)</span>
        <textarea className="rt-input rt-textarea" rows={3} value={starters} onChange={(event) => setStarters(event.target.value)} />
      </label>
      <div className="rt-form-actions">
        {onDelete ? (
          <button type="button" className="rt-btn rt-btn--sm rt-btn--danger" onClick={onDelete}>
            Delete
          </button>
        ) : null}
        <span className="rt-site-spacer" />
        <button type="button" className="rt-btn rt-btn--sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="rt-btn rt-btn--sm rt-btn--primary" disabled={!valid}>
          Save
        </button>
      </div>
    </form>
  );
}

export function AssistantsDialog({
  builtins,
  custom,
  currentId,
  providers,
  onUse,
  onSave,
  onDelete,
  onClose,
}: {
  builtins: Assistant[];
  custom: Assistant[];
  currentId: string;
  providers: CatalogProvider[];
  onUse: (id: string) => void;
  onSave: (assistant: Assistant) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<Assistant | null>(null);
  const isNew = editing ? !custom.some((item) => item.id === editing.id) : false;
  const row = (assistant: Assistant, kind: "default" | "builtin" | "custom") => (
    <div key={assistant.id} className="rt-list-item" data-current={assistant.id === currentId ? "true" : undefined}>
      <span className="rt-list-emoji">{assistant.emoji}</span>
      <div className="rt-list-text">
        <b>{assistant.name}</b>
        <span>
          {kind === "default"
            ? "The studio's chat: answers anything, builds sites, images, videos and diagrams."
            : assistant.instructions.slice(0, 110) + (assistant.instructions.length > 110 ? "…" : "")}
        </span>
      </div>
      <div className="rt-list-actions">
        {kind === "builtin" ? (
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setEditing({ ...assistant, id: uid(), name: `${assistant.name} (copy)`, builtin: undefined })}>
            Copy &amp; edit
          </button>
        ) : null}
        {kind === "custom" ? (
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setEditing(assistant)}>
            Edit
          </button>
        ) : null}
        <button
          type="button"
          className={`rt-btn rt-btn--sm${assistant.id === currentId ? "" : " rt-btn--primary"}`}
          onClick={() => onUse(assistant.id)}
          disabled={assistant.id === currentId}
        >
          {assistant.id === currentId ? "✓ In use" : "Use"}
        </button>
      </div>
    </div>
  );
  return (
    <Modal title={editing ? (isNew ? "New assistant" : `Edit ${editing.name}`) : "🤖 Assistants"} onClose={onClose} wide>
      {editing ? (
        <AssistantEditor
          initial={editing}
          providers={providers}
          onCancel={() => setEditing(null)}
          onSave={(assistant) => {
            onSave(assistant);
            setEditing(null);
          }}
          onDelete={
            isNew
              ? undefined
              : () => {
                  onDelete(editing.id);
                  setEditing(null);
                }
          }
        />
      ) : (
        <>
          <p className="rt-muted rt-modal-lead">
            An assistant is a chat with its own instructions, model and starters. Pick one for this chat — you can switch any time.
          </p>
          <button
            type="button"
            className="rt-btn rt-btn--primary rt-btn--sm"
            style={{ marginBottom: 10 }}
            onClick={() => setEditing({ id: uid(), emoji: "🤖", name: "", instructions: "", model: "", tools: true, starters: [] })}
          >
            + New assistant
          </button>
          <div className="rt-list">
            {row(DEFAULT_ASSISTANT, "default")}
            {custom.map((assistant) => row(assistant, "custom"))}
            {builtins.map((assistant) => row(assistant, "builtin"))}
          </div>
        </>
      )}
    </Modal>
  );
}

function PromptEditor({ initial, onSave, onCancel, onDelete }: { initial: SavedPrompt; onSave: (prompt: SavedPrompt) => void; onCancel: () => void; onDelete?: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [touched, setTouched] = useState(Boolean(initial.command));
  const command = touched ? draft.command : cleanCommand(draft.name);
  const valid = draft.name.trim() && draft.text.trim() && command;
  return (
    <form
      className="rt-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onSave({ ...draft, name: draft.name.trim().slice(0, 60), command: cleanCommand(command), text: draft.text.trim(), builtin: undefined });
      }}
    >
      <div className="rt-form-row">
        <label className="rt-field" style={{ flex: 2 }}>
          <span>Name</span>
          <input className="rt-input" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} autoFocus />
        </label>
        <label className="rt-field" style={{ flex: 1 }}>
          <span>Command</span>
          <input
            className="rt-input"
            value={`/${command}`}
            onChange={(event) => {
              setTouched(true);
              setDraft({ ...draft, command: cleanCommand(event.target.value.replace(/^\//, "")) });
            }}
          />
        </label>
      </div>
      <label className="rt-field">
        <span>Text — {"{{name}}"} asks a question, {"{{choice:a|b}}"} offers choices, {"{{date}}"} is today</span>
        <textarea className="rt-input rt-textarea" rows={7} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
      </label>
      <div className="rt-form-actions">
        {onDelete ? (
          <button type="button" className="rt-btn rt-btn--sm rt-btn--danger" onClick={onDelete}>
            Delete
          </button>
        ) : null}
        <span className="rt-site-spacer" />
        <button type="button" className="rt-btn rt-btn--sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="rt-btn rt-btn--sm rt-btn--primary" disabled={!valid}>
          Save
        </button>
      </div>
    </form>
  );
}

export function PromptsDialog({
  builtins,
  custom,
  onUse,
  onSave,
  onDelete,
  onClose,
}: {
  builtins: SavedPrompt[];
  custom: SavedPrompt[];
  onUse: (prompt: SavedPrompt) => void;
  onSave: (prompt: SavedPrompt) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<SavedPrompt | null>(null);
  const isNew = editing ? !custom.some((item) => item.id === editing.id) : false;
  return (
    <Modal title={editing ? (isNew ? "New prompt" : `Edit ${editing.name}`) : "📚 Prompts"} onClose={onClose} wide>
      {editing ? (
        <PromptEditor
          initial={editing}
          onCancel={() => setEditing(null)}
          onSave={(prompt) => {
            onSave(prompt);
            setEditing(null);
          }}
          onDelete={
            isNew
              ? undefined
              : () => {
                  onDelete(editing.id);
                  setEditing(null);
                }
          }
        />
      ) : (
        <>
          <p className="rt-muted rt-modal-lead">
            Saved messages you reuse. Type <b>/</b> in the message box to insert one; the words in {"{{ }}"} are asked each time.
          </p>
          <button type="button" className="rt-btn rt-btn--primary rt-btn--sm" style={{ marginBottom: 10 }} onClick={() => setEditing({ id: uid(), name: "", command: "", text: "" })}>
            + New prompt
          </button>
          <div className="rt-list">
            {[...custom, ...builtins].map((prompt) => (
              <div key={prompt.id} className="rt-list-item">
                <span className="rt-list-emoji rt-list-cmd">/{prompt.command}</span>
                <div className="rt-list-text">
                  <b>{prompt.name}</b>
                  <span>{prompt.text.slice(0, 110) + (prompt.text.length > 110 ? "…" : "")}</span>
                </div>
                <div className="rt-list-actions">
                  <button
                    type="button"
                    className="rt-btn rt-btn--ghost rt-btn--sm"
                    onClick={() => setEditing(prompt.builtin ? { ...prompt, id: uid(), name: `${prompt.name} (copy)`, command: `${prompt.command}2`, builtin: undefined } : prompt)}
                  >
                    {prompt.builtin ? "Copy & edit" : "Edit"}
                  </button>
                  <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => onUse(prompt)}>
                    Use
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}

export function SlashMenu({ items, active, onPick, onHover }: { items: SavedPrompt[]; active: number; onPick: (prompt: SavedPrompt) => void; onHover: (index: number) => void }) {
  if (!items.length) return <div className="rt-slash rt-slash--empty">No prompt matches — save one with 📚</div>;
  return (
    <div className="rt-slash" role="listbox" aria-label="Prompts">
      {items.map((prompt, index) => (
        <button
          key={prompt.id}
          type="button"
          role="option"
          aria-selected={index === active}
          className="rt-slash-item"
          onMouseEnter={() => onHover(index)}
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(prompt);
          }}
        >
          <b>/{prompt.command}</b>
          <span>{prompt.name}</span>
        </button>
      ))}
    </div>
  );
}

export function PromptFill({ prompt, onInsert, onCancel }: { prompt: SavedPrompt; onInsert: (text: string) => void; onCancel: () => void }) {
  const variables = useMemo(() => promptVariables(prompt.text), [prompt.text]);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(variables.map((variable) => [variable.name, variable.options[0] ?? ""])),
  );
  return (
    <form
      className="rt-fill"
      onSubmit={(event) => {
        event.preventDefault();
        onInsert(fillPrompt(prompt.text, values));
      }}
    >
      <div className="rt-fill-head">
        <b>/{prompt.command}</b> <span className="rt-muted">{prompt.name}</span>
        <span className="rt-site-spacer" />
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={onCancel} aria-label="Cancel">
          ✕
        </button>
      </div>
      {variables.map((variable, index) => (
        <label key={variable.name} className="rt-field">
          <span>{variable.name}</span>
          {variable.options.length ? (
            <select className="rt-select" value={values[variable.name]} onChange={(event) => setValues({ ...values, [variable.name]: event.target.value })}>
              {variable.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          ) : /text|texte|message|contenu|nass/i.test(variable.name) ? (
            <textarea
              className="rt-input rt-textarea"
              rows={3}
              value={values[variable.name]}
              autoFocus={index === 0}
              onChange={(event) => setValues({ ...values, [variable.name]: event.target.value })}
            />
          ) : (
            <input
              className="rt-input"
              value={values[variable.name]}
              autoFocus={index === 0}
              onChange={(event) => setValues({ ...values, [variable.name]: event.target.value })}
            />
          )}
        </label>
      ))}
      <div className="rt-form-actions">
        <span className="rt-site-spacer" />
        <button type="submit" className="rt-btn rt-btn--sm rt-btn--primary">
          Insert
        </button>
      </div>
    </form>
  );
}
