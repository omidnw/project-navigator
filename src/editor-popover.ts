// Custom popover picker for project "Open in editor" with real installed app icons.
// Native menu entries only accept host/plugin icon names (monochrome SVGs), so this popover
// renders real app icons through ui.image from host ImageIds or extracted PNG bytes.

import ui from "@opencode/ui";
import { EDITOR_POPOVER_ID } from "./constants";
import type { DetectedEditor } from "./editors";
import type { Services } from "./state";

const EDITOR_ICON_STYLE: UiImageProps = Object.freeze({
  w: 18,
  h: 18,
  radius: 4,
  fit: "contain",
  placeholder: "surface-2",
});

// The host positions popover content but does not draw a card around it, so the picker carries
// the same raised menu surface, border and shadow as the app's own popovers.
const EDITOR_PANEL_STYLE: UiBoxProps = Object.freeze({
  w: 256,
  fill: "surface-1",
  border: "border-weak",
  borderWidth: 1,
  radius: 10,
  shadow: "floating",
  pad: 4,
  gap: 2,
});

export interface EditorPopoverDeps {
  editors(): DetectedEditor[];
  onPick(editorId: string, directory: string): void;
}

export function registerEditorPopover(ctx: WindowContext, services: Services, deps: EditorPopoverDeps): Contribution | null {
  if (typeof (ctx as any).AddPopover !== "function") return null;
  const imageIds = new Map<string, ImageId>();
  const iconImage = (editor: DetectedEditor): ImageId | null => {
    if (editor.hostIcon) return editor.hostIcon;
    if (!editor.iconPng) return null;
    const cached = imageIds.get(editor.id);
    if (cached) return cached;
    try {
      if (!services.images || typeof services.images.FromEncoded !== "function") return null;
      const made = services.images.FromEncoded(editor.iconPng);
      if (made) imageIds.set(editor.id, made);
      return made || null;
    } catch {
      return null;
    }
  };

  return ctx.AddPopover<{ directory: string }>({
    id: EDITOR_POPOVER_ID,
    title: "Open in editor",
    width: 264,
    render: (view, props) => {
      const directory = String(props?.data?.directory || "");
      const editors = deps.editors();
      if (!directory || editors.length === 0) {
        return ui.box({ ...EDITOR_PANEL_STYLE, key: "editors-empty", pad: 12 }, [
          ui.text("No editors detected", { key: "editors-empty-label", size: 12, color: "text-muted" }),
        ]);
      }
      const rows: UiNode[] = editors.map((editor) => {
        const image = iconImage(editor);
        const iconNode = image
          ? ui.image(EDITOR_ICON_STYLE, { key: "icon", image }, ui.icon(editor.icon, { key: "fallback", size: 16, color: "text-chrome" }))
          : ui.box({ key: "icon-box", w: 18, h: 18, center: true, shrink: false }, [
              ui.icon(editor.icon, { key: "icon", size: 16, color: "text-chrome" }),
            ]);
        return ui.row(
          {
            key: "editor-row:" + editor.id,
            role: "button",
            label: "Open in " + editor.name,
            help: "Open in " + editor.name,
            w: "full",
            h: 30,
            px: 8,
            gap: 8,
            align: "center",
            radius: 6,
            hover: "surface-hover",
            press: "surface-press",
            hoverTransition: "instant",
            onPress: view.Handler(() => deps.onPick(editor.id, directory)),
          },
          [
            iconNode,
            ui.text(editor.name, { key: "label", size: 13, weight: 440, color: "text-chrome", grow: 1, noWrap: true }),
          ],
        );
      });
      return ui.col({ ...EDITOR_PANEL_STYLE, key: "editor-panel" }, rows);
    },
  });
}
