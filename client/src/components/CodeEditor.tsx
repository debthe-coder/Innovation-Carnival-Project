import React, { useEffect, useRef } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import { Language, ThemeMode } from '../types';

interface CodeEditorProps {
  language: Language;
  code: string;
  onChange: (value: string | undefined) => void;
  errorLine?: number;
  onCursorChange?: (line: number, column: number) => void;
  onUserActivity?: () => void;
  theme?: ThemeMode;
}

function registerCherryThemes(monaco: any) {
  monaco.editor.defineTheme('codeCaseWineLight', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: 'D4A3AF', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'FF7E90', fontStyle: 'bold' },
      { token: 'string', foreground: '6CE6C3' },
      { token: 'number', foreground: 'F5C242' },
      { token: 'type', foreground: 'F8B392' },
      { token: 'identifier', foreground: 'FCEEF1' },
    ],
    colors: {
      'editor.background': '#2A1720',
      'editor.foreground': '#FCEEF1',
      'editor.lineHighlightBackground': '#381F2B',
      'editorLineNumber.foreground': '#9E737E',
      'editorLineNumber.activeForeground': '#FF7E90',
      'editorCursor.foreground': '#FCEEF1',
      'editor.selectionBackground': '#592B3D',
      'editorIndentGuide.background': '#3F2330',
    },
  });

  monaco.editor.defineTheme('codeCaseWineDark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: 'C99AA6', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'FF7E90', fontStyle: 'bold' },
      { token: 'string', foreground: '6CE6C3' },
      { token: 'number', foreground: 'F5C242' },
      { token: 'type', foreground: 'F8B392' },
      { token: 'identifier', foreground: 'FBEAEC' },
    ],
    colors: {
      'editor.background': '#170B10',
      'editor.foreground': '#FBEAEC',
      'editor.lineHighlightBackground': '#26131B',
      'editorLineNumber.foreground': '#8A606B',
      'editorLineNumber.activeForeground': '#EE4B5E',
      'editorCursor.foreground': '#FBEAEC',
      'editor.selectionBackground': '#4A2130',
      'editorIndentGuide.background': '#2E1821',
    },
  });
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  language,
  code,
  onChange,
  errorLine,
  onCursorChange,
  onUserActivity,
  theme = 'dark',
}) => {
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const decorationsRef = useRef<any>(null);

  const getMonacoLang = (lang: Language) => {
    switch (lang) {
      case 'python':
        return 'python';
      case 'java':
        return 'java';
      case 'cpp':
        return 'cpp';
      case 'c':
        return 'c';
      default:
        return 'plaintext';
    }
  };

  useEffect(() => {
    if (!monacoRef.current) return;
    monacoRef.current.editor.setTheme(
      theme === 'dark' ? 'codeCaseWineDark' : 'codeCaseWineLight'
    );
  }, [theme]);

  useEffect(() => {
    if (!editorRef.current || !monacoRef.current) return;
    if (decorationsRef.current) {
      decorationsRef.current.clear();
    }
    if (errorLine && errorLine > 0) {
      editorRef.current.revealLineInCenter(errorLine);
      decorationsRef.current = editorRef.current.createDecorationsCollection([
        {
          range: new monacoRef.current.Range(errorLine, 1, errorLine, 1),
          options: {
            isWholeLine: true,
            className: 'bg-[#F2783A]/20 border-l-4 border-[#F2783A]',
            glyphMarginClassName: 'text-[#F2783A] font-bold',
          },
        },
      ]);
    }
  }, [errorLine]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    registerCherryThemes(monaco);
    monaco.editor.setTheme(theme === 'dark' ? 'codeCaseWineDark' : 'codeCaseWineLight');

    editor.onDidChangeCursorPosition((e: any) => {
      onCursorChange?.(e.position.lineNumber, e.position.column);
      onUserActivity?.();
    });

    editor.onKeyDown(() => {
      onUserActivity?.();
    });

    if (errorLine && errorLine > 0) {
      editor.revealLineInCenter(errorLine);
      decorationsRef.current = editor.createDecorationsCollection([
        {
          range: new monaco.Range(errorLine, 1, errorLine, 1),
          options: {
            isWholeLine: true,
            className: 'bg-[#F2783A]/20 border-l-4 border-[#F2783A]',
            glyphMarginClassName: 'text-[#F2783A] font-bold',
          },
        },
      ]);
    }
  };

  return (
    <div
      className="w-full h-full border-t border-b"
      style={{
        backgroundColor: 'var(--editor)',
        borderColor: 'var(--editor-border)',
      }}
    >
      <Editor
        height="100%"
        language={getMonacoLang(language)}
        value={code}
        onChange={onChange}
        theme="vs-dark"
        onMount={handleMount}
        options={{
          fontSize: 13.5,
          fontFamily: "'JetBrains Mono', ui-monospace, monospace",
          fontLigatures: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 4,
          insertSpaces: true,
          lineNumbers: 'on',
          renderLineHighlight: 'all',
          cursorBlinking: 'smooth',
          cursorStyle: 'line',
          cursorWidth: 2,
          wordWrap: 'on',
          padding: { top: 12, bottom: 12 },
        }}
      />
    </div>
  );
};
