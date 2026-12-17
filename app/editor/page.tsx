import { EditorLayout } from "@/components/editor/EditorLayout";
import { EditorProviders } from "@/components/editor/EditorProviders";
import "../editor-typography.css";
import "../workspace-chrome.css";

export default function EditorPage() {
  return (
    <EditorProviders>
      <EditorLayout />
    </EditorProviders>
  );
}
