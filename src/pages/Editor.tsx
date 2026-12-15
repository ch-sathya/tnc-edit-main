import { rememberWorkspace } from '@/hooks/useReading';
import { useEditGuard } from '@/hooks/useEditGuard';
import { fileSaves } from '@/lib/fileSaves';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { EditorSidebar } from '@/components/editor/EditorSidebar';
import { EditorTabs } from '@/components/editor/EditorTabs';
import { EditorMain } from '@/components/editor/EditorMain';
import { EditorTerminal } from '@/components/editor/EditorTerminal';
import { EditorToolbar } from '@/components/editor/EditorToolbar';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { executeCode } from '@/lib/codeExecution';
import ConfirmationDialog from '@/components/ConfirmationDialog';

export interface ProjectFile {
  id: string;
  name: string;
  path: string;
  content: string;
  language: string;
  isNew?: boolean;
  isModified?: boolean;
}

interface Project {
  id: string;
  title: string;
  description: string;
  user_id: string;
}

const Editor = () => {
  const { projectId } = useParams();
  const { user, loading } = useAuth();
  if (loading) return <div role="status">Loading editor…</div>;
  return <ProjectEditor key={projectId + ':' + user?.id} userId={user?.id} />;
};

const ProjectEditor = ({ userId }: { userId?: string }) => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const { toast } = useToast();
  
  // Project state
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  // File management
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [openFiles, setOpenFiles] = useState<ProjectFile[]>([]);
  const [activeFile, setActiveFile] = useState<ProjectFile | null>(null);
  
  // UI state
  const [showTerminal, setShowTerminal] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState<string[]>(['Welcome to the terminal. Type "help" for commands.']);
  const [filePendingDelete, setFilePendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(250);
  const [isExecuting, setIsExecuting] = useState(false);
  
  const [saves] = useState(() => fileSaves());
  useEditGuard(files.some(file => file.isModified));
  const savingCount = useRef(0);
  useEffect(() => () => saves.flush(), [saves]);
  useEffect(() => {
    if (!files.some(file => file.isModified)) return;
    const warn = (event: BeforeUnloadEvent) => {
      saves.flush();
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [files, saves]);

  // Fetch project and files
  useEffect(() => {
    const fetchProject = async () => {
      if (!projectId || !userId) return;
      
      try {
        // Fetch project details
        const { data: projectData, error: projectError } = await supabase
          .from('projects')
          .select('id, title, description, user_id')
          .eq('id', projectId)
          .single();

        if (projectError) throw projectError;
        
        if (projectData.user_id !== userId) {
          toast({
            title: 'Access Denied',
            description: 'You do not have permission to edit this project',
            variant: 'destructive'
          });
          navigate('/portfolio');
          return;
        }
        


        // Fetch project files from project_files table
        const { data: filesData, error: filesError } = await supabase
          .from('project_files')
          .select('*')
          .eq('project_id', projectId);

        if (filesError) throw filesError;
        setProject(projectData);
        if (userId) rememberWorkspace(userId, '/editor/' + projectData.id);

        if (filesData && filesData.length > 0) {
          const mappedFiles: ProjectFile[] = filesData.map(f => ({
            id: f.id,
            name: f.name,
            path: f.path,
            content: f.content || '',
            language: f.language || 'javascript'
          }));
          setFiles(mappedFiles);
          setOpenFiles([mappedFiles[0]]);
          setActiveFile(mappedFiles[0]);
        } else {
          // Create default file for new project
          const defaultFile: ProjectFile = {
            id: crypto.randomUUID(),
            name: 'index.js',
            path: '/index.js',
            content: '// Welcome to your new project!\n\nconsole.log("Hello, World!");\n',
            language: 'javascript',
            isNew: true
          };
          setFiles([defaultFile]);
          setOpenFiles([defaultFile]);
          setActiveFile(defaultFile);
        }
      } catch (error) {
        console.error('Error loading project:', error);
        toast({
          title: 'Error',
          description: 'Failed to load project',
          variant: 'destructive'
        });
      } finally {
        setLoading(false);
      }
    };

    if (userId && projectId) {
      fetchProject();
    }
  }, [projectId, userId, navigate, toast]);

  const persist = useCallback(async (file: ProjectFile) => {
    if (!projectId || !userId) return;
    savingCount.current++;
    setSaving(true);
    try {
      const { error } = await supabase.from('project_files').upsert({
        id: file.id, project_id: projectId, name: file.name, path: file.path,
        content: file.content, language: file.language, updated_at: new Date().toISOString(),
      }).select('id').single();
      if (error) throw error;
      const mark = (current: ProjectFile) => current.id === file.id
        ? { ...current, isNew: false, isModified: current.content !== file.content || current.path !== file.path }
        : current;
      setFiles(prev => prev.map(mark));
      setOpenFiles(prev => prev.map(mark));
      setActiveFile(prev => prev && mark(prev));
    } catch {
      toast({ title: 'Save failed', description: 'Could not save ' + file.path + '. Retry before leaving.', variant: 'destructive' });
    } finally {
      setSaving(--savingCount.current > 0);
    }
  }, [projectId, userId, toast]);

  const saveFile = useCallback((file: ProjectFile) =>
    saves.write(file.id, () => persist(file)), [saves, persist]);

  // Handle file content change with auto-save
  const handleContentChange = useCallback((content: string) => {
    if (!activeFile) return;

    const updatedFile = { ...activeFile, content, isModified: true };
    
    setActiveFile(updatedFile);
    setOpenFiles(prev => prev.map(f => f.id === activeFile.id ? updatedFile : f));
    setFiles(prev => prev.map(f => f.id === activeFile.id ? updatedFile : f));

    saves.schedule(updatedFile.id, () => persist(updatedFile));
  }, [activeFile, saves, persist]);

  // File operations
  const handleOpenFile = useCallback((file: ProjectFile) => {
    if (!openFiles.find(f => f.id === file.id)) {
      setOpenFiles(prev => [...prev, file]);
    }
    setActiveFile(file);
  }, [openFiles]);

  const handleCloseFile = useCallback((fileId: string) => {
    setOpenFiles(prev => {
      const newOpenFiles = prev.filter(f => f.id !== fileId);
      if (activeFile?.id === fileId && newOpenFiles.length > 0) {
        setActiveFile(newOpenFiles[newOpenFiles.length - 1]);
      } else if (newOpenFiles.length === 0) {
        setActiveFile(null);
      }
      return newOpenFiles;
    });
  }, [activeFile]);

  const handleCreateFile = useCallback((name: string, path: string = '/') => {
    const extension = name.split('.').pop() || '';
    const languageMap: Record<string, string> = {
      'js': 'javascript',
      'ts': 'typescript',
      'jsx': 'jsx',
      'tsx': 'tsx',
      'html': 'html',
      'css': 'css',
      'json': 'json',
      'md': 'markdown',
      'py': 'python'
    };
    
    const newFile: ProjectFile = {
      id: crypto.randomUUID(),
      name,
      path: path === '/' ? `/${name}` : `${path}/${name}`,
      content: '',
      language: languageMap[extension] || 'plaintext',
      isNew: true, isModified: true
    };

    setFiles(prev => [...prev, newFile]);
    setOpenFiles(prev => [...prev, newFile]);
    setActiveFile(newFile);
    void saveFile(newFile);
  }, [saveFile]);

  const requestDeleteFile = useCallback((fileId: string) => {
    const file = files.find(f => f.id === fileId);
    if (file) setFilePendingDelete({ id: file.id, name: file.name });
  }, [files]);

  const handleDeleteFile = useCallback(async (fileId: string) => {
    const file = files.find(f => f.id === fileId);
    if (!file) return;
    setFilePendingDelete(null);


    try {
      if (saves.busy(fileId)) {
        toast({ title: 'Wait for the save to finish, then retry.' });
        return;
      }
      if (!file.isNew) {
        const { error } = await supabase
          .from('project_files')
          .delete()
          .eq('id', fileId).select('id').single();

        if (error) throw error;
      }

      saves.cancel(fileId);
      setFiles(prev => prev.filter(f => f.id !== fileId));
      handleCloseFile(fileId);
      
      toast({ title: 'File deleted' });
    } catch (error) {
      console.error('Error deleting file:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete file',
        variant: 'destructive'
      });
    }
  }, [files, handleCloseFile, toast, saves]);

  const handleRenameFile = useCallback(async (fileId: string, newName: string) => {
    const file = files.find(f => f.id === fileId);
    if (!file) return;

    const path = file.path.slice(0, file.path.lastIndexOf('/') + 1) + newName;
    const renamed = { ...file, name: newName, path, isModified: true };
    const replace = (f: ProjectFile) => f.id === fileId ? renamed : f;
    setFiles(prev => prev.map(replace));
    setOpenFiles(prev => prev.map(replace));
    setActiveFile(prev => prev && replace(prev));
    await saveFile(renamed);
  }, [files, saveFile]);

  // Run code execution
  const runCode = useCallback(async () => {
    if (!activeFile) {
      setTerminalOutput(prev => [...prev, '> No file selected to run']);
      return;
    }

    setIsExecuting(true);
    setShowTerminal(true);
    setTerminalOutput(prev => [...prev, `$ run ${activeFile.name}`, `> Executing ${activeFile.language} code...`]);

    try {
      const result = await executeCode(activeFile.content, activeFile.language);
      
      if (result.success) {
        setTerminalOutput(prev => [
          ...prev,
          `> Execution completed in ${result.executionTime}ms`,
          '',
          result.output,
          ''
        ]);
      } else {
        setTerminalOutput(prev => [
          ...prev,
          `> Execution failed (${result.executionTime}ms)`,
          `> Error: ${result.error}`,
          ''
        ]);
      }
    } catch (error) {
      setTerminalOutput(prev => [
        ...prev,
        `> Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        ''
      ]);
    } finally {
      setIsExecuting(false);
    }
  }, [activeFile]);

  // Terminal command handler
  const handleTerminalCommand = useCallback(async (command: string) => {
    const parts = command.trim().split(' ');
    let output: string[] = [];

    switch (parts[0].toLowerCase()) {
      case 'help':
        output = [
          '> Available commands:',
          '  help     - Show this help message',
          '  clear    - Clear terminal',
          '  files    - List all files',
          '  run      - Run a JavaScript or TypeScript snippet',
          '  save     - Save the active file',
          '  node <code> - Execute JavaScript directly',
        ];
        break;
      case 'clear':
        setTerminalOutput([]);
        return;
      case 'files':
        output = ['> Files:', ...files.map(f => `  ${f.path}`)];
        break;
      case 'run':
        setTerminalOutput(prev => [...prev, `$ ${command}`]);
        await runCode();
        return;
      case 'save':
        if (activeFile) {
          saveFile(activeFile);
          output = ['> Saving files...'];
        } else {
          output = ['> No file to save'];
        }
        break;
      case 'node': {
        const jsCode = parts.slice(1).join(' ');
        if (jsCode) {
          setTerminalOutput(prev => [...prev, `$ ${command}`]);
          const result = await executeCode(jsCode, 'javascript');
          setTerminalOutput(prev => [...prev, result.success ? result.output : `Error: ${result.error}`]);
          return;
        }
        output = ['> Usage: node <code>'];
        break;
      }
      default:
        output = [`> Unknown command: ${parts[0]}. Type "help" for available commands.`];
    }

    setTerminalOutput(prev => [...prev, `$ ${command}`, ...output]);
  }, [files, activeFile, saveFile, runCode]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (activeFile) {
          saveFile(activeFile);
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '`') {
        e.preventDefault();
        setShowTerminal(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeFile, saveFile]);

  if (userId && loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-4">Sign in required</h2>
          <Button onClick={() => navigate('/auth')}>Sign In</Button>
        </div>
      </div>
    );
  }

  if (!project) return <main className="p-10 text-center">
    <p role="alert">Could not open your project files.</p>
    <Button onClick={() => navigate('/projects')}>Back to projects</Button>
  </main>;

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Toolbar */}
      <EditorToolbar 
        project={project}
        saving={saving}
        isExecuting={isExecuting}
        onSave={() => activeFile && saveFile(activeFile)}
        onRun={runCode}
        onToggleTerminal={() => setShowTerminal(prev => !prev)}
        showTerminal={showTerminal}
      />

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <EditorSidebar
          files={files}
          activeFile={activeFile}
          onOpenFile={handleOpenFile}
          onCreateFile={handleCreateFile}
          onDeleteFile={requestDeleteFile}
          onRenameFile={handleRenameFile}
          width={sidebarWidth}
          onWidthChange={setSidebarWidth}
        />

        {/* Editor area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Tabs */}
          <EditorTabs
            openFiles={openFiles}
            activeFile={activeFile}
            onSelectFile={setActiveFile}
            onCloseFile={handleCloseFile}
          />

          {/* Editor */}
          <div className="flex-1 overflow-hidden">
            <EditorMain
              file={activeFile}
              onChange={handleContentChange}
            />
          </div>

          {/* Terminal */}
          {showTerminal && (
            <EditorTerminal
              output={terminalOutput}
              onCommand={handleTerminalCommand}
              onClose={() => setShowTerminal(false)}
            />
          )}
        </div>
      </div>

      <ConfirmationDialog
        open={!!filePendingDelete}
        onOpenChange={(o) => !o && setFilePendingDelete(null)}
        title="Delete file"
        description={`Delete "${filePendingDelete?.name ?? ''}"? This action cannot be undone.`}
        confirmText="Delete"
        variant="destructive"
        onConfirm={() => filePendingDelete && handleDeleteFile(filePendingDelete.id)}
      />
    </div>
  );
};

export default Editor;
