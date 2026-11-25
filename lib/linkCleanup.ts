import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

/**
 * Stops a link from carrying over into text typed after it has been deleted.
 *
 * When the last of a link's text is deleted, the editor can keep the link as the "stored mark" for
 * the cursor. Text typed next would then be linked again, and the link would look like it survived
 * the delete. Whenever the cursor sits in an empty line, this removes the link from the stored marks.
 */
export const LinkCleanup = Extension.create({
  name: "linkCleanup",
  addProseMirrorPlugins() {
    const linkType = this.editor.schema.marks.link;
    return [
      new Plugin({
        key: new PluginKey("linkCleanup"),
        appendTransaction(transactions, _previous, state) {
          if (!linkType) return null;
          if (!transactions.some((tr) => tr.docChanged || tr.selectionSet)) return null;
          const { $from, empty } = state.selection;
          if (!empty || $from.parent.content.size > 0) return null;
          const stored = state.storedMarks ?? $from.marks();
          if (!stored.some((mark) => mark.type === linkType)) return null;
          return state.tr.setStoredMarks(stored.filter((mark) => mark.type !== linkType));
        },
      }),
    ];
  },
});
