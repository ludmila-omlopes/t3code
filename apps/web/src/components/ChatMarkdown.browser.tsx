import "../index.css";

import { page } from "vitest/browser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

const { contextMenuShowMock, openInPreferredEditorMock, readLocalApiMock } = vi.hoisted(() => ({
  contextMenuShowMock: vi.fn(async () => "open"),
  openInPreferredEditorMock: vi.fn(async () => "vscode"),
  readLocalApiMock: vi.fn(() => ({
    contextMenu: { show: contextMenuShowMock },
    server: { getConfig: vi.fn(async () => ({ availableEditors: ["vscode"] })) },
    shell: { openInEditor: vi.fn(async () => undefined) },
  })),
}));

vi.mock("../editorPreferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../editorPreferences")>()),
  openInPreferredEditor: openInPreferredEditorMock,
}));

vi.mock("../localApi", () => ({
  ensureLocalApi: vi.fn(() => {
    throw new Error("ensureLocalApi not implemented in browser test");
  }),
  readLocalApi: readLocalApiMock,
}));

import ChatMarkdown from "./ChatMarkdown";

describe("ChatMarkdown", () => {
  afterEach(() => {
    contextMenuShowMock.mockClear();
    openInPreferredEditorMock.mockClear();
    readLocalApiMock.mockClear();
    localStorage.clear();
    document.body.innerHTML = "";
  });

  it("rewrites file uri hrefs into direct paths before rendering", async () => {
    const filePath =
      "/Users/yashsingh/p/sco/claude-code-extract/src/utils/permissions/PermissionRule.ts";
    const screen = await render(
      <ChatMarkdown text={`[PermissionRule.ts](file://${filePath})`} cwd="/repo/project" />,
    );

    try {
      const link = page.getByRole("link", { name: "PermissionRule.ts" });
      await expect.element(link).toBeInTheDocument();
      await expect.element(link).toHaveAttribute("href", filePath);

      await link.click();

      await vi.waitFor(() => {
        expect(openInPreferredEditorMock).toHaveBeenCalledWith(expect.anything(), filePath);
      });
    } finally {
      await screen.unmount();
    }
  });

  it("keeps line anchors working after rewriting file uri hrefs", async () => {
    const filePath =
      "/Users/yashsingh/p/sco/claude-code-extract/src/utils/permissions/PermissionRule.ts";
    const screen = await render(
      <ChatMarkdown text={`[PermissionRule.ts:1](file://${filePath}#L1)`} cwd="/repo/project" />,
    );

    try {
      const link = page.getByRole("link", { name: "PermissionRule.ts · L1" });
      await expect.element(link).toBeInTheDocument();
      await expect.element(link).toHaveAttribute("href", `${filePath}:1`);

      await link.click();

      await vi.waitFor(() => {
        expect(openInPreferredEditorMock).toHaveBeenCalledWith(expect.anything(), `${filePath}:1`);
      });
    } finally {
      await screen.unmount();
    }
  });

  it("shows column information inline when present", async () => {
    const filePath =
      "/Users/yashsingh/p/sco/claude-code-extract/src/utils/permissions/PermissionRule.ts";
    const screen = await render(
      <ChatMarkdown text={`[PermissionRule.ts](file://${filePath}#L1C7)`} cwd="/repo/project" />,
    );

    try {
      const link = page.getByRole("link", { name: "PermissionRule.ts · L1:C7" });
      await expect.element(link).toBeInTheDocument();
      await expect.element(link).toHaveAttribute("href", `${filePath}:1:7`);

      await link.click();

      await vi.waitFor(() => {
        expect(openInPreferredEditorMock).toHaveBeenCalledWith(
          expect.anything(),
          `${filePath}:1:7`,
        );
      });
    } finally {
      await screen.unmount();
    }
  });

  it("disambiguates duplicate file basenames inline", async () => {
    const firstPath = "/Users/yashsingh/p/t3code/apps/web/src/components/chat/MessagesTimeline.tsx";
    const secondPath = "/Users/yashsingh/p/t3code/apps/web/src/components/MessagesTimeline.tsx";
    const screen = await render(
      <ChatMarkdown
        text={`See [MessagesTimeline.tsx](file://${firstPath}) and [MessagesTimeline.tsx](file://${secondPath}).`}
        cwd="/repo/project"
      />,
    );

    try {
      await expect
        .element(page.getByRole("link", { name: "MessagesTimeline.tsx · components/chat" }))
        .toBeInTheDocument();
      await expect
        .element(page.getByRole("link", { name: "MessagesTimeline.tsx · src/components" }))
        .toBeInTheDocument();
    } finally {
      await screen.unmount();
    }
  });

  it("keeps normal web links unchanged", async () => {
    const screen = await render(
      <ChatMarkdown text="[OpenAI](https://openai.com/docs)" cwd="/repo/project" />,
    );

    try {
      const link = page.getByRole("link", { name: "OpenAI" });
      await expect.element(link).toBeInTheDocument();
      await expect.element(link).toHaveAttribute("href", "https://openai.com/docs");
      await expect.element(link).toHaveAttribute("target", "_blank");
    } finally {
      await screen.unmount();
    }
  });

  it("renders inline code file paths as clickable file links", async () => {
    const onOpenFileLink = vi.fn();
    const screen = await render(
      <ChatMarkdown
        text="Updated `src/components/ChatMarkdown.tsx`."
        cwd="/repo/project"
        onOpenFileLink={onOpenFileLink}
      />,
    );

    try {
      const link = page.getByRole("link", { name: "src/components/ChatMarkdown.tsx" });
      await expect.element(link).toBeInTheDocument();
      await expect
        .element(link)
        .toHaveAttribute("href", "/repo/project/src/components/ChatMarkdown.tsx");

      await link.click();

      expect(onOpenFileLink).toHaveBeenCalledWith(
        expect.objectContaining({
          targetPath: "/repo/project/src/components/ChatMarkdown.tsx",
          filePath: "/repo/project/src/components/ChatMarkdown.tsx",
        }),
      );
      expect(openInPreferredEditorMock).not.toHaveBeenCalled();
    } finally {
      await screen.unmount();
    }
  });

  it("opens assistant file links in the editor from the context menu when an editor is selected", async () => {
    localStorage.setItem("t3code:last-open-target", JSON.stringify("vscode"));
    const onOpenFileLink = vi.fn();
    const screen = await render(
      <ChatMarkdown
        text="Updated `src/components/ChatMarkdown.tsx`."
        cwd="/repo/project"
        onOpenFileLink={onOpenFileLink}
      />,
    );

    try {
      const link = page.getByRole("link", { name: "src/components/ChatMarkdown.tsx" });
      await link.click({ button: "right" });

      await vi.waitFor(() => {
        expect(contextMenuShowMock).toHaveBeenCalledWith(
          expect.arrayContaining([expect.objectContaining({ label: "Open in editor" })]),
          expect.anything(),
        );
        expect(openInPreferredEditorMock).toHaveBeenCalledWith(
          expect.anything(),
          "/repo/project/src/components/ChatMarkdown.tsx",
        );
      });
      expect(onOpenFileLink).not.toHaveBeenCalled();
    } finally {
      await screen.unmount();
    }
  });

  it("labels assistant file link context menu opens as file tree when file tree is selected", async () => {
    localStorage.setItem("t3code:last-open-target", JSON.stringify("file-tree"));
    const onOpenFileLink = vi.fn();
    const screen = await render(
      <ChatMarkdown
        text="Updated `src/components/ChatMarkdown.tsx`."
        cwd="/repo/project"
        onOpenFileLink={onOpenFileLink}
      />,
    );

    try {
      const link = page.getByRole("link", { name: "src/components/ChatMarkdown.tsx" });
      await link.click({ button: "right" });

      await vi.waitFor(() => {
        expect(contextMenuShowMock).toHaveBeenCalledWith(
          expect.arrayContaining([expect.objectContaining({ label: "Open in file tree" })]),
          expect.anything(),
        );
        expect(onOpenFileLink).toHaveBeenCalledWith(
          expect.objectContaining({
            targetPath: "/repo/project/src/components/ChatMarkdown.tsx",
            filePath: "/repo/project/src/components/ChatMarkdown.tsx",
          }),
        );
      });
      expect(openInPreferredEditorMock).not.toHaveBeenCalled();
    } finally {
      await screen.unmount();
    }
  });
});
