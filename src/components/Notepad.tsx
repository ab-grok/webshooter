/**
 * Changes:
 * - Created `Notepad.tsx` slide-over drawer consuming `useQueryNotes()` and `useMutateNotes()`.
 * - Replaced custom contentEditable internals with Tiptap while retaining supported note formatting.
 * - Preserved autosave, explicit save/retry, close/unmount flush, and added persisted savedAt display.
 * - Phase 9.3: Replaced glass-elevated with surface-sheet for SheetContent
 * - Phase 9.3: Updated editor wrapper to use surface-card
 * - Phase 9.3: Updated toolbar to use surface-card with border
 * - Phase 9.3: Updated buttons to use surface-card-hover for proper hover contrast
 * - Phase 9.3: Removed glassmorphism utilities
 * - Anchored the spring-animated drawer beside the menu rail and preserved the rail above its overlay
 * - Increased the desktop gap and kept a tighter mobile gap; outside touch/click dismisses the drawer.
 * Why: Keep the menu unobstructed without wasting narrow-screen workspace.
 * Edge Case: Radix Dialog handles outside pointer interactions for both mouse and touch.
 */

// Overview of changes:
// - Created `Notepad.tsx` slide-over drawer consuming `useQueryNotes()` and `useMutateNotes()`.
// - Replaced custom contentEditable internals with Tiptap while retaining supported note formatting.
// - Preserved autosave, explicit save/retry, close/unmount flush, and added persisted savedAt display.
// - Phase 9.3: Replaced glassmorphism with surface system (surface-sheet, surface-card)
// - Phase 9.3: Updated hover states for proper text/background contrast

"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import Placeholder from "@tiptap/extension-placeholder";
import UnderlineExtension from "@tiptap/extension-underline";
import StarterKit from "@tiptap/starter-kit";
import {
  AlertCircle,
  Bold,
  Check,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Quote,
  RefreshCw,
  RemoveFormatting,
  Save,
  StickyNote,
  Strikethrough,
  Underline as UnderlineIcon,
} from "lucide-react";
import { useMutateNotes, useQueryNotes } from "@/app/(main)/reactquery";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import type { userData, userNotes } from "@/lib/types";
import { cn } from "@/lib/utils";

interface NotepadProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userData?: userData;
}

type ActiveFormats = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  bulletList: boolean;
  orderedList: boolean;
  blockquote: boolean;
};

const EMPTY_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  bulletList: false,
  orderedList: false,
  blockquote: false,
};

interface RichTextEditorProps {
  initialHtml: string;
  disabled?: boolean;
  onChange: (html: string) => void;
  onBlurFlush: () => void;
}

/**
 * Tiptap's schema handles document structure, parsing, selection and serialization.
 * The Tab handler preserves list indentation and literal tab insertion outside lists.
 */
function RichTextEditor({
  initialHtml,
  disabled = false,
  onChange,
  onBlurFlush,
}: RichTextEditorProps) {
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const editor = useEditor({
    extensions: [
      StarterKit,
      UnderlineExtension,
      Placeholder.configure({
        placeholder:
          "What are you thinking? (supports bold, italics, lists, tabs, and line breaks)",
      }),
    ],
    content: initialHtml,
    editable: !disabled,
    immediatelyRender: false,
    onCreate: ({ editor }) => {
      editorRef.current = editor;
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    onBlur: onBlurFlush,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Note content",
        class: cn(
          "min-h-[240px] flex-1 overflow-y-auto p-3 text-sm leading-relaxed whitespace-pre-wrap [tab-size:4] outline-none",
          "[&_.is-editor-empty:first-child::before]:pointer-events-none [&_.is-editor-empty:first-child::before]:float-left [&_.is-editor-empty:first-child::before]:h-0 [&_.is-editor-empty:first-child::before]:text-muted-foreground [&_.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]",
          "[&_blockquote]:border-primary/50 [&_blockquote]:text-muted-foreground [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:italic",
          "[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6",
          disabled && "cursor-not-allowed opacity-60",
        ),
      },
      handleKeyDown: (_view, event) => {
        const currentEditor = editorRef.current;
        if (event.key !== "Tab" || !currentEditor) return false;

        // Keep Tab inside the editor; use Tiptap list commands or insert literal whitespace.
        event.preventDefault();
        if (currentEditor.isActive("listItem")) {
          return event.shiftKey
            ? currentEditor.chain().focus().liftListItem("listItem").run()
            : currentEditor.chain().focus().sinkListItem("listItem").run();
        }

        return currentEditor
          .chain()
          .focus()
          .insertContent({ type: "text", text: "\t" })
          .run();
      },
    },
  });

  // Avoid recreating the document when a note becomes read-only after a load error.
  // Sets editable true when !disabled
  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  const activeFormats =
    useEditorState({
      editor,
      selector: ({ editor }) => ({
        bold: editor?.isActive("bold") ?? false,
        italic: editor?.isActive("italic") ?? false,
        underline: editor?.isActive("underline") ?? false,
        strike: editor?.isActive("strike") ?? false,
        bulletList: editor?.isActive("bulletList") ?? false,
        orderedList: editor?.isActive("orderedList") ?? false,
        blockquote: editor?.isActive("blockquote") ?? false,
      }),
    }) ?? EMPTY_FORMATS;

  const toolbarItems: {
    label: string;
    icon: React.ReactNode;
    active?: boolean;
    onClick: () => void;
  }[] = [
    {
      label: "Bold (Ctrl+B)",
      icon: <Bold className="h-3.5 w-3.5" />,
      active: activeFormats.bold,
      onClick: () => editor?.chain().focus().toggleBold().run(),
    },
    {
      label: "Italic (Ctrl+I)",
      icon: <Italic className="h-3.5 w-3.5" />,
      active: activeFormats.italic,
      onClick: () => editor?.chain().focus().toggleItalic().run(),
    },
    {
      label: "Underline (Ctrl+U)",
      icon: <UnderlineIcon className="h-3.5 w-3.5" />,
      active: activeFormats.underline,
      onClick: () => editor?.chain().focus().toggleUnderline().run(),
    },
    {
      label: "Strikethrough",
      icon: <Strikethrough className="h-3.5 w-3.5" />,
      active: activeFormats.strike,
      onClick: () => editor?.chain().focus().toggleStrike().run(),
    },
    {
      label: "Bullet list",
      icon: <List className="h-3.5 w-3.5" />,
      active: activeFormats.bulletList,
      onClick: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      icon: <ListOrdered className="h-3.5 w-3.5" />,
      active: activeFormats.orderedList,
      onClick: () => editor?.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "Quote",
      icon: <Quote className="h-3.5 w-3.5" />,
      active: activeFormats.blockquote,
      onClick: () => editor?.chain().focus().toggleBlockquote().run(),
    },
    {
      label: "Clear formatting",
      icon: <RemoveFormatting className="h-3.5 w-3.5" />,
      onClick: () => editor?.chain().focus().unsetAllMarks().clearNodes().run(),
    },
  ];

  return (
    <div
      // What: Use surface-card for editor wrapper
      // Why: Distinct surface for input areas; replaces glassmorphism
      className="border-border surface-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg"
    >
      {/* Formatting toolbar: mousedown prevents stealing focus from active text selection */}
      <div
        role="toolbar"
        aria-label="Text formatting"
        // What: Use surface-card for toolbar (slightly elevated from editor)
        className="border-border/50 surface-card flex flex-wrap items-center gap-1 border-b p-1.5"
      >
        {toolbarItems.map((item) => (
          <Button
            key={item.label}
            type="button"
            variant={item.active ? "secondary" : "ghost"}
            size="icon"
            disabled={disabled || !editor}
            onMouseDown={(e) => e.preventDefault()}
            onClick={item.onClick}
            title={item.label}
            aria-label={item.label}
            aria-pressed={item.active}
            className="surface-card-hover h-7 w-7"
          >
            {item.icon}
          </Button>
        ))}
      </div>

      {/* Tiptap owns editor DOM and serializes the constrained document schema as HTML. */}
      <EditorContent
        editor={editor}
        className="min-h-0 flex-1 overflow-y-auto"
      />
    </div>
  );
}

interface NotepadBodyProps {
  userData?: userData;
  setNotesMutation: (notes: userNotes) => Promise<userNotes>;
  notesMutating: boolean;
  mutateNotesError: Error | null;
  resetNotesMutation: () => void;
  // registerFlush: (fn: (() => void) | null) => void;
}

/**
 * Inner notepad body mounted while the drawer is open.
 * Why: Defers `useQueryNotes()` until the user opens the drawer (avoiding invalid-session calls
 * for idle visitors on initial page load) while still sharing React Query's 1-hour cache.
 */
function NotepadBody({
  userData,
  setNotesMutation,
  notesMutating,
  mutateNotesError,
  resetNotesMutation,
  // registerFlush,
}: NotepadBodyProps) {
  const { notesData, notesLoading, notesError, notesFetching, notesRefetch } =
    useQueryNotes();

  const [title, setTitle] = useState("");
  const [hydrationVersion, setHydrationVersion] = useState(0);
  const [hydratedHtml, setHydratedHtml] = useState("");
  const [hasPendingWrite, setHasPendingWrite] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const draftRef = useRef<userNotes>({ title: "", content: "" });
  const lastSavedRef = useRef<userNotes>({ title: "", content: "" });
  const pendingWriteRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasHydratedRef = useRef(false);

  const isVisitor = !userData?.user || userData.user === "Visitor";

  // Hydrate local draft from `useQueryNotes` once on load or when server cache updates while clean.
  useEffect(() => {
    if (!notesData) return;
    if (pendingWriteRef.current || notesMutating) return;

    const nextTitle = notesData.title ?? "";
    const nextContent = notesData.content ?? "";

    if (
      hasHydratedRef.current &&
      nextTitle === lastSavedRef.current.title &&
      nextContent === lastSavedRef.current.content
    ) {
      setLastSavedAt(notesData.savedAt ?? null);
      return;
    }

    hasHydratedRef.current = true;
    setLastSavedAt(notesData.savedAt ?? null);
    draftRef.current = { title: nextTitle, content: nextContent };
    lastSavedRef.current = { title: nextTitle, content: nextContent };
    setTitle(nextTitle);
    setHydratedHtml(nextContent);
    setHydrationVersion((v) => v + 1);
  }, [notesData, notesMutating]);

  /**
   * Immediately persists any pending draft changes via `useMutateNotes().setNotesMutation`.
   * Why: Used by the 5000ms debounce timer, field blur, close handler, and unmount cleanup
   * so edits are never lost and redundant writes are skipped when content matches `lastSavedRef`.
   */
  const flushSave = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (!pendingWriteRef.current) return;

    const payload: userNotes = {
      title: draftRef.current.title,
      content: draftRef.current.content,
    };

    if (
      payload.title === lastSavedRef.current.title &&
      payload.content === lastSavedRef.current.content
    ) {
      pendingWriteRef.current = false;
      setHasPendingWrite(false);
      return;
    }

    pendingWriteRef.current = false;
    setHasPendingWrite(false);
    resetNotesMutation();

    void setNotesMutation(payload)
      .then((saved) => {
        lastSavedRef.current = {
          title: saved?.title ?? payload.title,
          content: saved?.content ?? payload.content,
        };
        setLastSavedAt(saved?.savedAt ?? new Date().toISOString());
      })
      .catch(() => {
        // Restore pending flag if no newer edit has replaced the draft so retry/close can persist it.
        if (
          draftRef.current.title === payload.title &&
          draftRef.current.content === payload.content
        ) {
          pendingWriteRef.current = true;
          setHasPendingWrite(true);
        }
      });
  }, [resetNotesMutation, setNotesMutation]);

  // flush on unmount as a safety net. and store (register) flush fn with parent
  // -- But parent flush is unnecessary when this flushes on unmount so registerFlush is ommited
  useEffect(() => {
    // registerFlush(flushSave);
    return () => {
      // registerFlush(null);
      flushSave();
    };
  }, [flushSave]);

  /**
   * Schedules a 5000ms debounced autosave whenever `title` or `content` changes.
   * Why: Balances responsive persistence with avoiding excessive DB writes on every keystroke.
   */
  const scheduleAutosave = useCallback(
    (nextDraft: userNotes) => {
      draftRef.current = nextDraft;
      pendingWriteRef.current = true;
      setHasPendingWrite(true);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        flushSave();
      }, 5000);
    },
    [flushSave],
  );

  const handleTitleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextTitle = e.target.value;
      setTitle(nextTitle);
      scheduleAutosave({
        title: nextTitle,
        content: draftRef.current.content,
      });
    },
    [scheduleAutosave],
  );

  const handleContentChange = useCallback(
    (nextHtml: string) => {
      scheduleAutosave({
        title: draftRef.current.title,
        content: nextHtml,
      });
    },
    [scheduleAutosave],
  );

  const activeError = mutateNotesError || notesError;
  const savedAtLabel =
    lastSavedAt && Number.isFinite(Date.parse(lastSavedAt))
      ? new Date(lastSavedAt).toLocaleString()
      : null;

  return (
    <>
      {/* Status & Error bar: surfaces loading, saving, and error indicators */}
      <div className="flex items-center justify-between gap-2 px-4 pt-2 text-xs">
        <div className="flex items-center gap-2">
          {notesLoading ? (
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading notes...
            </span>
          ) : notesMutating ? (
            <span className="text-primary flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Saving...
            </span>
          ) : activeError ? (
            <span className="text-destructive flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5" />
              Save/Load error
            </span>
          ) : hasPendingWrite ? (
            <span className="text-muted-foreground">
              Unsaved changes (autosaving)...
            </span>
          ) : savedAtLabel ? (
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Check className="text-primary h-3.5 w-3.5" />
              Saved at {savedAtLabel}
            </span>
          ) : (
            <span className="text-muted-foreground">
              {notesFetching ? "Syncing..." : "Synced"}
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={flushSave}
          disabled={!hasPendingWrite || notesMutating || notesLoading}
          className="surface-card-hover h-7 gap-1.5 px-2 text-xs"
        >
          <Save className="h-3.5 w-3.5" />
          Save
        </Button>
      </div>

      {/* Error indicator with retry */}
      {activeError && (
        <div className="px-4 pt-2">
          <Alert
            variant="destructive"
            className="surface-card border-destructive/50 py-2"
          >
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex items-center justify-between gap-2 text-xs">
              <span>
                {activeError.message}
                {isVisitor ? " (Log in to save personal notes.)" : ""}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="surface-card-hover h-6 shrink-0 gap-1 px-2 text-xs"
                onClick={() => {
                  if (notesError) {
                    void notesRefetch();
                  } else {
                    pendingWriteRef.current = true;
                    flushSave();
                  }
                }}
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      )}

      {/* Main editor area: loading skeleton or title + rich-text editor */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        {notesLoading ? (
          <div className="flex flex-1 flex-col gap-3">
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-8 w-3/4 rounded-md" />
            <Skeleton className="flex-1 rounded-lg" />
          </div>
        ) : (
          <>
            <Input
              value={title}
              onChange={handleTitleChange}
              onBlur={flushSave}
              placeholder="Note title..."
              aria-label="Note title"
              disabled={Boolean(notesError)}
              className="surface-input font-medium"
            />
            <RichTextEditor
              key={hydrationVersion}
              initialHtml={hydratedHtml}
              disabled={Boolean(notesError)}
              onChange={handleContentChange}
              onBlurFlush={flushSave}
            />
          </>
        )}
      </div>
    </>
  );
}

/**
 * Notepad slide-over drawer component.
 * Why: Keeps `useMutateNotes` at the shell level so in-flight saves/error states survive
 * closing the Sheet, and flushes pending debounced edits synchronously before closing.
 */
function Notepad({ open, onOpenChange, userData }: NotepadProps) {
  const { setNotesMutation, mutateNotesError, notesMutating, notesReset } =
    useMutateNotes();
  const flushRef = useRef<(() => void) | null>(null);

  // Sends a function container to NotepadBody; for flushing -- redundant
  const registerFlush = useCallback((fn: (() => void) | null) => {
    flushRef.current = fn;
  }, []);

  /**
   * Flushes any pending debounced write before forwarding close transitions to parent state.
   * Why: Guarantees pending edits are not dropped when the user closes the drawer.
   */
  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      // Flushing is redundant since it does so on unmount
      // if (!nextOpen) {
      //   flushRef.current?.();
      // }
      onOpenChange(nextOpen);
    },
    [onOpenChange],
  );

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="left"
        motionPreset="spring"
        overlayClassName="!left-[5.5rem] max-md:!left-[4.25rem] z-40 bg-black/25 backdrop-blur-[1px]"
        style={{
          top: "0.75rem",
          bottom: "0.75rem",
          height: "calc(100dvh - 1.5rem)",
        }}
        // What: Use surface-sheet for SheetContent (middle elevation)
        // Why: Keep the drawer adjacent to the MenuBar instead of covering it from the viewport edge.
        // Reasoning: Phase 9.3 - surface hierarchy: base < sheet < popover < overlay
        className="border-border surface-sheet left-[5.5rem] z-40 flex w-[min(34rem,calc(100vw-6.25rem))] flex-col gap-0 rounded-[1.5rem] p-0 max-md:left-[4.25rem] max-md:w-[calc(100vw-4.75rem)]"
      >
        <SheetHeader className="border-border/50 border-b p-4">
          <SheetTitle className="flex items-center gap-2">
            <StickyNote className="text-primary h-5 w-5" />
            Notepad
          </SheetTitle>
          <SheetDescription>
            Autosaves 5s after typing, on blur, and when closed.
          </SheetDescription>
        </SheetHeader>

        <Separator className="bg-border/30" />

        {open && (
          <NotepadBody
            userData={userData}
            setNotesMutation={setNotesMutation}
            notesMutating={notesMutating}
            mutateNotesError={mutateNotesError}
            resetNotesMutation={notesReset}
          />
        )}

        <SheetFooter className="border-border/50 border-t px-4 py-3">
          <p className="text-muted-foreground text-xs">
            Supports bold, italic, underline, lists, quotes, tabs, and line
            breaks.
          </p>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export default React.memo(Notepad);
