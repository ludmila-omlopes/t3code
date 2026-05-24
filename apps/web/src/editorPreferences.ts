import { EDITORS, EditorId, LocalApi } from "@t3tools/contracts";
import { getLocalStorageItem, setLocalStorageItem, useLocalStorage } from "./hooks/useLocalStorage";
import { useMemo } from "react";
import * as Schema from "effect/Schema";

const LAST_EDITOR_KEY = "t3code:last-editor";
const LAST_OPEN_TARGET_KEY = "t3code:last-open-target";
export const FILE_TREE_OPEN_TARGET_ID = "file-tree";
export const OpenTargetId = Schema.Union([EditorId, Schema.Literal(FILE_TREE_OPEN_TARGET_ID)]);
export type OpenTargetId = typeof OpenTargetId.Type;

export function usePreferredEditor(availableEditors: ReadonlyArray<EditorId>) {
  const [lastEditor, setLastEditor] = useLocalStorage(LAST_EDITOR_KEY, null, EditorId);

  const effectiveEditor = useMemo(() => {
    if (lastEditor && availableEditors.includes(lastEditor)) return lastEditor;
    return EDITORS.find((editor) => availableEditors.includes(editor.id))?.id ?? null;
  }, [lastEditor, availableEditors]);

  return [effectiveEditor, setLastEditor] as const;
}

export function isEditorOpenTarget(target: OpenTargetId | null): target is EditorId {
  return target !== null && target !== FILE_TREE_OPEN_TARGET_ID;
}

export function usePreferredOpenTarget(availableEditors: ReadonlyArray<EditorId>) {
  const [lastOpenTarget, setLastOpenTarget] = useLocalStorage(
    LAST_OPEN_TARGET_KEY,
    null,
    OpenTargetId,
  );
  const [preferredEditor, setPreferredEditor] = usePreferredEditor(availableEditors);

  const effectiveTarget = useMemo<OpenTargetId | null>(() => {
    if (lastOpenTarget === FILE_TREE_OPEN_TARGET_ID) return lastOpenTarget;
    if (lastOpenTarget && availableEditors.includes(lastOpenTarget)) return lastOpenTarget;
    return preferredEditor;
  }, [availableEditors, lastOpenTarget, preferredEditor]);

  const setPreferredOpenTarget = (target: OpenTargetId) => {
    setLastOpenTarget(target);
    if (isEditorOpenTarget(target)) {
      setPreferredEditor(target);
    }
  };

  return [effectiveTarget, setPreferredOpenTarget] as const;
}

export function usePreferredFileLinkOpenTarget(canOpenInFileTree: boolean): OpenTargetId | null {
  const [lastOpenTarget] = useLocalStorage(LAST_OPEN_TARGET_KEY, null, OpenTargetId);
  if (lastOpenTarget === FILE_TREE_OPEN_TARGET_ID && canOpenInFileTree) {
    return lastOpenTarget;
  }
  if (isEditorOpenTarget(lastOpenTarget)) {
    return lastOpenTarget;
  }
  return canOpenInFileTree ? FILE_TREE_OPEN_TARGET_ID : null;
}

export function resolveAndPersistPreferredEditor(
  availableEditors: readonly EditorId[],
): EditorId | null {
  const availableEditorIds = new Set(availableEditors);
  const stored = getLocalStorageItem(LAST_EDITOR_KEY, EditorId);
  if (stored && availableEditorIds.has(stored)) return stored;
  const editor = EDITORS.find((editor) => availableEditorIds.has(editor.id))?.id ?? null;
  if (editor) setLocalStorageItem(LAST_EDITOR_KEY, editor, EditorId);
  return editor ?? null;
}

export async function openInPreferredEditor(api: LocalApi, targetPath: string): Promise<EditorId> {
  const { availableEditors } = await api.server.getConfig();
  const editor = resolveAndPersistPreferredEditor(availableEditors);
  if (!editor) throw new Error("No available editors found.");
  await api.shell.openInEditor(targetPath, editor);
  return editor;
}
