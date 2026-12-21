import { toast } from "sonner";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { BoardStore } from "../../data/jobs";
import {
  removeTemplate,
  saveTemplate,
  templatesOptions,
  type Template,
} from "../../data/templates";
import { LibraryDialog, LibraryField } from "./library-fields";

export function TemplateEditor({
  store,
  template,
  remove = false,
  close,
  panel,
}: {
  store: BoardStore;
  template?: Template;
  remove?: boolean;
  close: () => void;
  /** Show the form in the template's details panel. */
  panel?: { cancel: () => void };
}) {
  const [title, setTitle] = useState(template?.title ?? "");
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  const [tags, setTags] = useState(template?.tags.join(", ") ?? "");
  const [error, setError] = useState("");
  const deleted = useRef(false);
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationKey: templatesOptions(store).queryKey,
    mutationFn: async () => {
      if (remove && template) return removeTemplate(store, template.id);
      await saveTemplate(
        store,
        {
          title: title.trim(),
          subject: subject.trim() || undefined,
          body,
          tags: [
            ...new Set(
              tags
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean),
            ),
          ],
        },
        template?.id,
      );
    },
    onError: () => toast.error("Could not save this change."),
    onSuccess: async () => {
      deleted.current = remove;
      toast.success(remove ? "Template deleted." : "Template saved.");
      await cache.invalidateQueries({
        queryKey: templatesOptions(store).queryKey,
      });
      close();
    },
  });
  return (
    <LibraryDialog
      panel={panel}
      title={
        remove
          ? "Delete template?"
          : template
            ? "Edit template"
            : "New template"
      }
      busy={mutation.isPending}
      destructive={remove}
      finalFocus={
        remove
          ? () =>
              deleted.current ? document.getElementById("new-template") : true
          : undefined
      }
      action={remove ? "Delete template" : "Save template"}
      error={
        error ||
        (mutation.isError ? "Could not save this change. Try again." : "")
      }
      submit={() => {
        if (!remove && (!title.trim() || !body.trim())) {
          setError("Enter a title and message.");
          return;
        }
        setError("");
        mutation.mutate();
      }}
    >
      {remove ? (
        <p>Delete “{template?.title}”? This cannot be undone.</p>
      ) : (
        <>
          <LibraryField
            label="Title"
            placeholder="Interview follow-up"
            value={title}
            onChange={setTitle}
            required
          />
          <LibraryField
            label="Subject (optional)"
            placeholder="Thank you for our conversation"
            value={subject}
            onChange={setSubject}
          />
          <LibraryField
            multiline
            label="Message"
            placeholder={
              "Hi [name],\n\nThank you for taking the time to meet with me."
            }
            value={body}
            onChange={setBody}
            required
          />
          <LibraryField
            label="Tags (comma-separated)"
            placeholder="Follow-up, Interview"
            value={tags}
            onChange={setTags}
          />
        </>
      )}
    </LibraryDialog>
  );
}
