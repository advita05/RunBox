import Editor from "@monaco-editor/react";

interface CodeEditorProps {
  code: string;
  setCode: React.Dispatch<React.SetStateAction<string>>;
  language?: string;
}

const monacoLanguageMap: Record<string, string> = {
  Python: "python",
  "C++": "cpp",
  Java: "java",
};

function CodeEditor({ code, setCode, language = "Python" }: CodeEditorProps) {
  const isDark = document.documentElement.classList.contains("dark");

  return (
    <Editor
      height="500px"
      language={monacoLanguageMap[language] || "python"}
      theme={isDark ? "vs-dark" : "vs-light"}
      value={code}
      onChange={(value) => setCode(value || "")}
    />
  );
}

export default CodeEditor;
