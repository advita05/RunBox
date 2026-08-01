import Editor from "@monaco-editor/react";

interface CodeEditorProps {
  code: string;
  setCode: React.Dispatch<React.SetStateAction<string>>;
}

function CodeEditor({ code, setCode }: CodeEditorProps) {
  return (
    <Editor
      height="500px"
      defaultLanguage="python"
      theme="vs-light"
      value={code}
      onChange={(value) => setCode(value || "")}
    />
  );
}

export default CodeEditor;