import { useEffect, useMemo, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import {
  Activity,
  ArrowLeftRight,
  ArrowUpRight,
  AudioLines,
  BookMarked,
  Bot,
  Brain,
  Brackets,
  Calculator,
  Camera,
  Check,
  CircleAlert,
  CircleCheck,
  ChevronDown,
  ChevronUp,
  Clock3,
  Code2,
  Combine,
  Copy,
  Cpu,
  Download,
  Eye,
  FileUp,
  FolderOpen,
  Gauge,
  Image,
  Images,
  Layers,
  List,
  Loader2,
  Lock,
  Maximize2,
  Mic2,
  Minimize2,
  Monitor,
  Pencil,
  Play,
  RadioTower,
  Redo2,
  Repeat2,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  SquareFunction,
  Terminal,
  ToggleLeft,
  Trash2,
  Type,
  Undo2,
  Usb,
  Variable,
  Video,
  Volume2,
  Waypoints
} from 'lucide-react';
import {
  applyMaixBlockLocale,
  MAIX_THEME,
  createStarterWorkspaceState,
} from '../lib/maixBlocks.js';
import { useI18n } from '../lib/i18n.jsx';
import {
  generateMaixcam2Python,
  getMaixcam2CategoryList,
  getMaixcam2SampleGroups,
  getMaixcam2Toolbox,
  loadMaixcam2Sample,
  scanMaixcam2ToolboxDefinitions
} from '../lib/maixcam2Kit.js';
import {
  loadIndexedWorkspaceState,
  readLocalWorkspaceState,
  readWorkspaceStorageMode,
  saveWorkspaceState
} from '../lib/blocklyStorage.js';
import Maixcam2ExamplesModal from './Maixcam2ExamplesModal.jsx';
import {
  LOG_TONE_CLASS,
  Notice,
  Panel,
  StatusPill,
  buttonStyles,
  cx,
  inputStyles
} from './ui.jsx';

const DEFAULT_CONSOLE_HEIGHT = 190;
const TRASH_FLYOUT_WIDTH = 300;
const MAX_DROP_XML_BYTES = 4 * 1024 * 1024;
const CATEGORY_ICONS = {
  waypoints: Waypoints,
  repeat: Repeat2,
  calculator: Calculator,
  variable: Variable,
  text: Type,
  list: List,
  dictionary: BookMarked,
  brackets: Brackets,
  set: Combine,
  function: SquareFunction,
  clock: Clock3,
  terminal: Terminal,
  hardware: Cpu,
  media: Images,
  ai: Bot,
  toggle: ToggleLeft,
  power: Gauge,
  inputOutput: ArrowLeftRight,
  sensor: Activity,
  display: Monitor,
  camera: Camera,
  microphone: Mic2,
  speaker: Volume2,
  image: Image,
  video: Video,
  vision: Eye,
  brain: Brain,
  cellular: RadioTower,
  audio: AudioLines,
  layers: Layers
};

function resetWorkspaceView(workspace) {
  if (!workspace) return;
  Blockly.svgResize(workspace);
  const startScale = workspace.options?.zoomOptions?.startScale;
  if (Number.isFinite(startScale)) workspace.setScale(startScale);
  workspace.scrollCenter();
}

function downloadTextFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function constrainTrashFlyout(workspace) {
  const flyout = workspace.trashcan?.flyout;
  if (!flyout || flyout.__cocopiConstrainedWidth) return;
  const originalGetFlyoutScale = flyout.getFlyoutScale.bind(flyout);
  flyout.getFlyoutScale = function getConstrainedFlyoutScale() {
    const baseScale = originalGetFlyoutScale();
    const contents = this.getContents?.() || [];
    const widestBlock = contents.reduce(
      (width, item) =>
        Math.max(width, item.getElement().getBoundingRectangle().getWidth()),
      0
    );
    if (!widestBlock) return baseScale;
    const chromeWidth =
      (this.MARGIN || 20) * 1.5 + (this.tabWidth_ || 0) + 15;
    const constrainedScale =
      (TRASH_FLYOUT_WIDTH - chromeWidth) / Math.max(1, widestBlock);
    return Math.max(0.1, Math.min(baseScale, constrainedScale));
  };
  flyout.__cocopiConstrainedWidth = true;
}

export default function BlocklySection({
  id = 'blocks',
  code,
  onCodeChange,
  connStatus,
  deviceInfo,
  isProgramBusy,
  aiPrompt,
  onAiPromptChange,
  onAiGenerate,
  onAiGenerateAndRun,
  isGeneratingAi,
  lastRunError,
  onAiRepair,
  onAiRepairAndRun,
  onOpenDevice,
  deviceCwd,
  terminalLogs = [],
  terminalContainerRef,
  onClearLogs,
  replInput,
  onReplInputChange,
  onSendCommand,
  workspaceApiRef
}) {
  const { language, t } = useI18n();
  const categories = useMemo(
    () => getMaixcam2CategoryList(language),
    [language]
  );
  const sampleGroups = getMaixcam2SampleGroups();
  const workspaceGridRef = useRef(null);
  const editorRef = useRef(null);
  const containerRef = useRef(null);
  const blocklyWorkspaceRef = useRef(null);
  const copiedTimerRef = useRef(null);
  const refreshTimerRef = useRef(null);
  const persistTimerRef = useRef(null);
  const dropNoticeTimerRef = useRef(null);
  const dragDepthRef = useRef(0);
  const onCodeChangeRef = useRef(onCodeChange);

  const [mode, setMode] = useState('blocks');
  const [codeEditable, setCodeEditable] = useState(false);
  const [activeCategory, setActiveCategory] = useState(0);
  const [expandedCategoryId, setExpandedCategoryId] = useState('');
  const [categoryQuery, setCategoryQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [rightWidth, setRightWidth] = useState(390);
  const [consoleHeight, setConsoleHeight] = useState(DEFAULT_CONSOLE_HEIGHT);
  const [terminalCollapsed, setTerminalCollapsed] = useState(true);
  const [codePanelCollapsed, setCodePanelCollapsed] = useState(false);
  const [workspaceSaveError, setWorkspaceSaveError] = useState('');
  const [showExamples, setShowExamples] = useState(false);
  const [xmlDragActive, setXmlDragActive] = useState(false);
  const [xmlDropNotice, setXmlDropNotice] = useState(null);

  const connected = connStatus === 'connected';
  const filteredCategories = useMemo(() => {
    const query = categoryQuery.trim().toLowerCase();
    return categories
      .map((category) => {
        const children = category.children || [];
        const matchingChildren = query
          ? children.filter((child) =>
              child.name.toLowerCase().includes(query)
            )
          : children;
        return {
          ...category,
          matchingChildren,
          visibleChildren:
            query && !category.name.toLowerCase().includes(query)
              ? matchingChildren
              : children
        };
      })
      .filter(
        (category) =>
          !query ||
          category.name.toLowerCase().includes(query) ||
          category.matchingChildren.length > 0
      );
  }, [categories, categoryQuery]);

  useEffect(() => {
    onCodeChangeRef.current = onCodeChange;
  }, [onCodeChange]);

  useEffect(() => {
    return () => {
      if (dropNoticeTimerRef.current) {
        clearTimeout(dropNoticeTimerRef.current);
      }
    };
  }, []);

  const showXmlDropNotice = (tone, text) => {
    if (dropNoticeTimerRef.current) {
      clearTimeout(dropNoticeTimerRef.current);
    }
    setXmlDropNotice({ tone, text });
    dropNoticeTimerRef.current = setTimeout(() => {
      dropNoticeTimerRef.current = null;
      setXmlDropNotice(null);
    }, 1800);
  };

  const isFileDrag = (event) =>
    Array.from(event.dataTransfer?.types || []).includes('Files');

  const handleXmlDragEnter = (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current += 1;
    setXmlDragActive(true);
  };

  const handleXmlDragOver = (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleXmlDragLeave = (event) => {
    if (!isFileDrag(event) && dragDepthRef.current === 0) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setXmlDragActive(false);
  };

  const handleXmlDrop = async (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setXmlDragActive(false);

    const file = event.dataTransfer.files?.[0];
    if (!file) return;

    try {
      if (!/\.xml$/i.test(file.name)) {
        throw new Error(t('blockly.dropXmlOnly'));
      }
      if (file.size > MAX_DROP_XML_BYTES) {
        throw new Error(t('import.tooLarge'));
      }
      const text = await file.text();
      const blockCount = workspaceApiRef?.current?.importXml(text) || 0;
      if (!blockCount) {
        throw new Error(t('blockly.dropXmlEmpty'));
      }
      setMode('blocks');
      setActiveCategory(-1);
      showXmlDropNotice(
        'success',
        t('import.xmlSuccess', {
          filename: file.name,
          count: blockCount
        })
      );
    } catch (error) {
      showXmlDropNotice(
        'error',
        t('import.failed', {
          filename: file.name,
          error: error.message || String(error)
        })
      );
    }
  };

  const emitWorkspaceCode = (workspace) => {
    const nextCode = generateMaixcam2Python(workspace);
    onCodeChangeRef.current?.(nextCode);
  };

  const loadStarterProgram = (workspace) => {
    workspace.clear();
    Blockly.serialization.workspaces.load(
      createStarterWorkspaceState(language),
      workspace
    );
    emitWorkspaceCode(workspace);
    requestAnimationFrame(() => resetWorkspaceView(workspace));
  };

  useEffect(() => {
    if (!containerRef.current) return;

    applyMaixBlockLocale(language);
    const toolbox = getMaixcam2Toolbox(language);
    if (import.meta.env.DEV) {
      const definitionScan = scanMaixcam2ToolboxDefinitions();
      if (
        definitionScan.missingBlocks.length ||
        definitionScan.missingGenerators.length
      ) {
        console.error('[cocopi2 Block Kit] missing definitions', definitionScan);
      }
    }
    containerRef.current.innerHTML = '';
    const compactViewport = containerRef.current.clientWidth < 640;
    const workspace = Blockly.inject(containerRef.current, {
      toolbox,
      theme: MAIX_THEME,
      renderer: 'zelos',
      sounds: false,
      comments: false,
      collapse: false,
      trashcan: true,
      maxInstances: { maix_on_start: 1 },
      move: {
        scrollbars: false,
        drag: true,
        wheel: false
      },
      grid: {
        spacing: 24,
        length: 3,
        colour: '#dce5f1',
        snap: true
      },
      zoom: {
        controls: true,
        wheel: false,
        startScale: compactViewport ? 0.6 : 0.82,
        maxScale: compactViewport ? 1.1 : 1.25,
        minScale: compactViewport ? 0.35 : 0.5,
        scaleSpeed: 1.1
      },
      media: `${import.meta.env.BASE_URL}blockly-media/`
    });
    blocklyWorkspaceRef.current = workspace;
    constrainTrashFlyout(workspace);
    if (import.meta.env.DEV) {
      window.__COCOPI_BLOCKLY_WORKSPACE__ = workspace;
    }

    const localWorkspace = readLocalWorkspaceState();
    const needsIndexedHydration =
      readWorkspaceStorageMode() === 'indexeddb' || !localWorkspace;
    let hydrationCancelled = false;
    let canPersist = !needsIndexedHydration;
    try {
      Blockly.serialization.workspaces.load(
        localWorkspace || createStarterWorkspaceState(language),
        workspace
      );
    } catch (_) {
      Blockly.serialization.workspaces.load(
        createStarterWorkspaceState(language),
        workspace
      );
    }

    if (workspaceApiRef) {
      workspaceApiRef.current = {
        getXml() {
          const dom = Blockly.Xml.workspaceToDom(workspace);
          return Blockly.Xml.domToText(dom);
        },
        importXml(xmlText) {
          const dom = Blockly.utils.xml.textToDom(xmlText);
          const validationWorkspace = new Blockly.Workspace();
          let blockCount = 0;
          try {
            Blockly.Xml.domToWorkspace(dom, validationWorkspace);
            blockCount = validationWorkspace.getAllBlocks(false).length;
          } finally {
            validationWorkspace.dispose();
          }
          if (blockCount === 0) {
            throw new Error('XML 中没有可导入的积木');
          }
          const backup = Blockly.serialization.workspaces.save(workspace);
          workspace.hideChaff();
          workspace.clear();
          try {
            Blockly.Xml.domToWorkspace(dom, workspace);
          } catch (error) {
            workspace.clear();
            Blockly.serialization.workspaces.load(backup, workspace);
            throw error;
          }
          workspace.clearUndo();
          workspace.trashcan?.emptyContents();
          workspace.cleanUp();
          emitWorkspaceCode(workspace);
          setMode('blocks');
          setActiveCategory(-1);
          requestAnimationFrame(() => resetWorkspaceView(workspace));
          return blockCount;
        }
      };
    }

    emitWorkspaceCode(workspace);
    requestAnimationFrame(() => resetWorkspaceView(workspace));

    if (needsIndexedHydration) {
      loadIndexedWorkspaceState()
        .then((savedState) => {
          if (hydrationCancelled) return;
          if (savedState) {
            workspace.clear();
            Blockly.serialization.workspaces.load(savedState, workspace);
            emitWorkspaceCode(workspace);
            requestAnimationFrame(() => resetWorkspaceView(workspace));
          }
        })
        .catch((error) => {
          if (!hydrationCancelled) {
            setWorkspaceSaveError(error?.message || '草稿恢复失败');
          }
        })
        .finally(() => {
          if (hydrationCancelled) return;
          canPersist = true;
        });
    }

    const persistWorkspace = async (showError = true) => {
      const result = await saveWorkspaceState(
        Blockly.serialization.workspaces.save(workspace)
      );
      if (hydrationCancelled) return;
      if (!result.ok && showError) {
        setWorkspaceSaveError(result.error?.message || '保存失败');
      } else if (result.ok) {
        setWorkspaceSaveError('');
      }
    };
    const schedulePersist = () => {
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
      persistTimerRef.current = setTimeout(() => {
        persistTimerRef.current = null;
        persistWorkspace();
      }, 800);
    };
    const flushPersist = () => {
      if (!canPersist) return;
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
      persistWorkspace(false);
    };

    const refreshCode = (event) => {
      if (event?.isUiEvent) return;
      const type = event?.type || '';
      const shouldRefresh =
        ['create', 'delete', 'change', 'move'].includes(type) ||
        type.startsWith('var_');
      if (!shouldRefresh) return;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => emitWorkspaceCode(workspace), 120);
      if (canPersist) {
        schedulePersist();
      }
    };
    workspace.addChangeListener(refreshCode);

    const resizeObserver = new ResizeObserver(() => Blockly.svgResize(workspace));
    resizeObserver.observe(containerRef.current.parentElement);

    let panState = null;
    const handleWheel = (event) => {
      if (event.target instanceof Element && event.target.closest('.blocklyFlyout')) {
        return;
      }
      event.preventDefault();
      const multiplier =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? 100
            : 1;
      workspace.scroll(
        workspace.scrollX - event.deltaX * multiplier,
        workspace.scrollY - event.deltaY * multiplier
      );
    };
    const handlePointerDown = (event) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      const target = event.target;
      if (!target.closest('.blocklySvg')) return;
      if (target.closest('.blocklyTrash')) {
        workspace.getToolbox()?.clearSelection();
        setActiveCategory(-1);
        return;
      }
      if (
        target.closest(
          '.blocklyFlyout, .blocklyToolboxDiv, .blocklyZoom, .blocklyScrollbar'
        )
      ) {
        return;
      }

      workspace.hideChaff();
      workspace.getToolbox()?.clearSelection();
      setActiveCategory(-1);

      if (target.closest('.blocklyBlockCanvas, .blocklyBubbleCanvas')) return;
      panState = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        scrollX: workspace.scrollX,
        scrollY: workspace.scrollY
      };
      event.preventDefault();
      event.stopPropagation();
    };
    const handlePointerMove = (event) => {
      if (!panState || event.pointerId !== panState.pointerId) return;
      workspace.scroll(
        panState.scrollX + (event.clientX - panState.clientX),
        panState.scrollY + (event.clientY - panState.clientY)
      );
      event.preventDefault();
      event.stopPropagation();
    };
    const handlePointerUp = (event) => {
      if (!panState || event.pointerId !== panState.pointerId) return;
      panState = null;
    };
    containerRef.current.addEventListener('wheel', handleWheel, {
      capture: true,
      passive: false
    });
    containerRef.current.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerup', handlePointerUp, true);
    window.addEventListener('pointercancel', handlePointerUp, true);
    window.addEventListener('pagehide', flushPersist);

    return () => {
      hydrationCancelled = true;
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
      if (canPersist) persistWorkspace(false);
      containerRef.current?.removeEventListener('wheel', handleWheel, true);
      containerRef.current?.removeEventListener(
        'pointerdown',
        handlePointerDown,
        true
      );
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('pointerup', handlePointerUp, true);
      window.removeEventListener('pointercancel', handlePointerUp, true);
      window.removeEventListener('pagehide', flushPersist);
      resizeObserver.disconnect();
      workspace.removeChangeListener(refreshCode);
      workspace.dispose();
      blocklyWorkspaceRef.current = null;
      if (workspaceApiRef?.current) workspaceApiRef.current = null;
      if (import.meta.env.DEV) {
        delete window.__COCOPI_BLOCKLY_WORKSPACE__;
      }
    };
  }, [language]);

  const handleClearWorkspace = () => {
    const workspace = blocklyWorkspaceRef.current;
    if (!workspace) return;
    workspace.hideChaff();
    workspace.clear();
    workspace.clearUndo();
    workspace.trashcan?.emptyContents();
    emitWorkspaceCode(workspace);
    setActiveCategory(-1);
    requestAnimationFrame(() => resetWorkspaceView(workspace));
  };

  const handleCopy = () => {
    navigator.clipboard
      ?.writeText(code || '')
      .then(() => {
        setCopied(true);
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };

  const projectFilename = (extension) => {
    const timestamp = new Date()
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, '');
    return `cocopi-program-${timestamp}.${extension}`;
  };

  const handleDownloadXml = () => {
    try {
      const xml = workspaceApiRef?.current?.getXml();
      if (!xml) throw new Error('积木工作区尚未就绪');
      downloadTextFile(
        xml,
        projectFilename('xml'),
        'application/xml;charset=utf-8'
      );
    } catch (error) {
      setWorkspaceSaveError(error.message || 'XML 下载失败');
    }
  };

  const handleDownloadPython = () => {
    try {
      localStorage.setItem('cocopi-portal-saved-code', code || '');
      downloadTextFile(
        code || '',
        projectFilename('py'),
        'text/x-python;charset=utf-8'
      );
    } catch (error) {
      setWorkspaceSaveError(error.message || 'Python 下载失败');
    }
  };

  const handleCategoryClick = (index) => {
    setMode('blocks');
    setActiveCategory(index);
    blocklyWorkspaceRef.current?.getToolbox()?.selectItemByPosition(index);
  };

  const handleGroupClick = (category) => {
    if (!category.children?.length) {
      handleCategoryClick(category.index);
      return;
    }
    setMode('blocks');
    setExpandedCategoryId((current) =>
      current === category.id ? '' : category.id
    );
  };

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'ai') {
      blocklyWorkspaceRef.current?.getToolbox()?.clearSelection();
      blocklyWorkspaceRef.current?.hideChaff();
    } else {
      requestAnimationFrame(() => {
        if (blocklyWorkspaceRef.current) Blockly.svgResize(blocklyWorkspaceRef.current);
      });
    }
  };

  const toggleTerminal = () => {
    setTerminalCollapsed((collapsed) => !collapsed);
    requestAnimationFrame(() => {
      if (blocklyWorkspaceRef.current) {
        Blockly.svgResize(blocklyWorkspaceRef.current);
      }
    });
  };

  const toggleCodePanel = () => {
    setCodePanelCollapsed((collapsed) => !collapsed);
    requestAnimationFrame(() => {
      if (blocklyWorkspaceRef.current) {
        Blockly.svgResize(blocklyWorkspaceRef.current);
      }
    });
  };

  const beginRightResize = (event) => {
    if (window.innerWidth < 1280) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const grid = workspaceGridRef.current;
    const startRect = grid.getBoundingClientRect();
    const startRight = rightWidth;
    let nextValue = startRight;
    handle.classList.add('dragging');

    const onMove = (moveEvent) => {
      const minCenter = 480;
      const maxRight = Math.max(
        280,
        startRect.width - 150 - minCenter - 32
      );
      nextValue = Math.max(
        280,
        Math.min(maxRight, startRect.right - moveEvent.clientX)
      );
      grid.style.setProperty('--blockly-right-width', `${nextValue}px`);
    };
    const onUp = () => {
      handle.classList.remove('dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setRightWidth(nextValue);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  const beginConsoleResize = (event) => {
    if (window.innerWidth < 1280) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const startY = event.clientY;
    let nextHeight = consoleHeight;
    handle.classList.add('dragging');
    const onMove = (moveEvent) => {
      const maxHeight = Math.min(260, Math.floor(window.innerHeight * 0.32));
      nextHeight = Math.max(
        84,
        Math.min(maxHeight, consoleHeight - (moveEvent.clientY - startY))
      );
      editorRef.current?.style.setProperty(
        '--blockly-console-height',
        `${nextHeight}px`
      );
    };
    const onUp = () => {
      handle.classList.remove('dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setConsoleHeight(nextHeight);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  const handleCodeChange = (event) => {
    if (!codeEditable) return;
    onCodeChange?.(event.target.value);
  };

  const handleCodeKeyDown = (event) => {
    if (!codeEditable || event.key !== 'Tab') return;
    event.preventDefault();
    const target = event.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const next = `${code.slice(0, start)}    ${code.slice(end)}`;
    onCodeChange?.(next);
    requestAnimationFrame(() => {
      target.selectionStart = target.selectionEnd = start + 4;
    });
  };

  const handleLoadSample = async (title, filename) => {
    const workspace = blocklyWorkspaceRef.current;
    if (!workspace) throw new Error('积木工作区尚未初始化');
    const xmlText = await loadMaixcam2Sample(filename);
    const dom = Blockly.utils.xml.textToDom(xmlText);
    workspace.clear();
    Blockly.Xml.domToWorkspace(dom, workspace);
    const blockCount = workspace.getAllBlocks(false).length;
    if (blockCount === 0) {
      throw new Error(`样例「${title}」没有加载出任何积木`);
    }
    workspace.cleanUp();
    emitWorkspaceCode(workspace);
    requestAnimationFrame(() => resetWorkspaceView(workspace));
    setMode('blocks');
  };

  return (
    <div id={id} className="h-full min-h-0 w-full">
      <div
        ref={workspaceGridRef}
        className={cx(
          'blockly-workspace-grid',
          codePanelCollapsed && 'is-code-collapsed'
        )}
        style={{
          '--blockly-right-width': `${rightWidth}px`
        }}
      >
        <Panel className="blockly-left-order flex min-h-0 flex-col !p-0">
          <div className="border-b border-line px-2 py-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="whitespace-nowrap text-[12px] font-semibold text-ink">
                {t('blockly.toolbox')}
              </span>
              <button
                type="button"
                onClick={() => setShowExamples(true)}
                title={language === 'en' ? 'Examples' : '样例'}
                aria-label={language === 'en' ? 'Examples' : '样例'}
                className="inline-flex min-h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-[6px] border border-line bg-surface px-1.5 text-[10px] font-semibold text-ink-soft hover:bg-surface-sunken"
              >
                <FolderOpen aria-hidden="true" className="h-3 w-3" />
              </button>
            </div>
            <label className="mt-3 flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface-sunken px-2.5 py-2 text-ink-dim">
              <Search aria-hidden="true" className="h-3.5 w-3.5" />
              <input
                value={categoryQuery}
                onChange={(event) => setCategoryQuery(event.target.value)}
                placeholder={t('blockly.search')}
                aria-label={t('blockly.searchAria')}
                className="min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-ink-dim"
              />
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {filteredCategories.map((category) => {
              const hasChildren = Boolean(category.children?.length);
              const activeChild = category.children?.some(
                (child) => child.index === activeCategory
              );
              const expanded =
                hasChildren &&
                (expandedCategoryId === category.id ||
                  Boolean(categoryQuery.trim()));
              const CategoryIcon = CATEGORY_ICONS[category.icon] || Layers;
              return (
                <div key={category.id || category.name}>
                  <button
                    type="button"
                    onClick={() => handleGroupClick(category)}
                    title={category.name}
                    aria-expanded={hasChildren ? expanded : undefined}
                    className={cx(
                      'flex min-h-9 w-full items-center gap-2.5 rounded-[7px] px-2.5 text-left text-[12px] font-semibold transition-colors',
                      (activeCategory === category.index || activeChild) &&
                        mode === 'blocks'
                        ? 'bg-accent-soft text-accent'
                        : expanded
                          ? 'bg-surface-sunken text-ink'
                          : 'text-ink-soft hover:bg-surface-sunken hover:text-ink'
                    )}
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-[11px]"
                      style={{
                        color: category.colour || '#2563eb',
                        backgroundColor: `${category.colour || '#2563eb'}14`
                      }}
                    >
                      <CategoryIcon
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={2}
                      />
                    </span>
                    <span className="truncate">{category.name}</span>
                    <span
                      className={cx(
                        'ml-auto text-line-strong transition-transform',
                        expanded && 'rotate-90'
                      )}
                    >
                      ›
                    </span>
                  </button>
                  {hasChildren && (
                    <div
                      className={cx(
                        'grid overflow-hidden transition-[grid-template-rows,opacity] duration-150',
                        expanded
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0'
                      )}
                    >
                      <div className={cx('min-h-0 space-y-0.5 pl-3', expanded && 'py-1')}>
                        {(expanded ? category.visibleChildren : []).map(
                          (child) => {
                            const ChildIcon =
                              CATEGORY_ICONS[child.icon] || Layers;
                            return (
                              <button
                                key={child.id}
                                type="button"
                                onClick={() => handleCategoryClick(child.index)}
                                title={child.name}
                                className={cx(
                                  'flex min-h-8 w-full items-center gap-2 rounded-r-[6px] border-l-[3px] px-3 text-left text-[12px] font-medium transition-colors',
                                  activeCategory === child.index && mode === 'blocks'
                                    ? 'bg-accent-soft text-accent'
                                    : 'text-ink-soft hover:bg-surface-sunken hover:text-ink'
                                )}
                                style={{ borderLeftColor: child.colour || '#2563eb' }}
                              >
                                <span
                                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px]"
                                  style={{
                                    color: child.colour || '#2563eb',
                                    backgroundColor: `${child.colour || '#2563eb'}14`
                                  }}
                                >
                                  <ChildIcon
                                    aria-hidden="true"
                                    className="h-3 w-3"
                                    strokeWidth={2}
                                  />
                                </span>
                                <span className="min-w-0 truncate">{child.name}</span>
                                <span className="ml-auto font-mono text-[10px] text-ink-dim">
                                  {child.blockCount}
                                </span>
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {!filteredCategories.length && (
              <p className="px-3 py-8 text-center text-[12px] text-ink-dim">
                {t('blockly.noMatches')}
              </p>
            )}
          </div>
        </Panel>

        <div
          ref={editorRef}
          className="blockly-editor-card blockly-editor-order overflow-hidden rounded-[var(--radius-box)] border border-line bg-surface"
          style={{ '--blockly-console-height': `${consoleHeight}px` }}
        >
          <div className="flex min-h-12 items-center gap-5 border-b border-line px-3.5">
            <button
              type="button"
              onClick={() => handleModeChange('blocks')}
              className={cx(
                'relative inline-flex min-h-12 items-center gap-2 text-[13px] font-bold transition-colors',
                mode === 'blocks'
                  ? 'text-accent after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent'
                  : 'text-ink-dim hover:text-ink'
              )}
            >
              <span aria-hidden="true">▦</span>
              {t('blockly.modeBlocks')}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('ai')}
              className={cx(
                'relative inline-flex min-h-12 items-center gap-2 text-[13px] font-bold transition-colors',
                mode === 'ai'
                  ? 'text-accent after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent'
                  : 'text-ink-dim hover:text-ink'
              )}
            >
              <Sparkles aria-hidden="true" className="h-4 w-4" />
              {t('blockly.modeAi')}
            </button>
            <div className="ml-auto flex items-center gap-1">
              {workspaceSaveError && (
                <span
                  className="mr-1 text-[11px] font-medium text-danger"
                  title={workspaceSaveError}
                >
                  {t('blockly.saveFailed')}
                </span>
              )}
              <button
                type="button"
                onClick={handleDownloadXml}
                className="rounded-[6px] border border-line p-2 text-ink-soft hover:bg-surface-sunken"
                aria-label={t('blockly.downloadXml')}
                title={t('blockly.downloadXml')}
              >
                <Download aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => blocklyWorkspaceRef.current?.undo(false)}
                className="rounded-[6px] border border-line p-2 text-ink-soft hover:bg-surface-sunken"
                aria-label={t('blockly.undo')}
              >
                <Undo2 aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => blocklyWorkspaceRef.current?.undo(true)}
                className="rounded-[6px] border border-line p-2 text-ink-soft hover:bg-surface-sunken"
                aria-label={t('blockly.redo')}
              >
                <Redo2 aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleClearWorkspace}
                disabled={isProgramBusy}
                className="rounded-[6px] border border-line p-2 text-ink-soft hover:bg-surface-sunken"
                aria-label={t('blockly.reset')}
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleCodePanel}
                className="rounded-[6px] border border-line p-2 text-ink-soft hover:bg-surface-sunken"
                aria-label={
                  codePanelCollapsed
                    ? t('blockly.showCode')
                    : t('blockly.hideCode')
                }
                title={
                  codePanelCollapsed
                    ? t('blockly.showCode')
                    : t('blockly.hideCode')
                }
              >
                {codePanelCollapsed ? (
                  <Minimize2 aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Maximize2 aria-hidden="true" className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {xmlDropNotice && (
            <div
              role="status"
              aria-live="polite"
              title={xmlDropNotice.text}
              className={cx(
                'flex min-h-10 shrink-0 items-center justify-center gap-2 border-b px-4 py-2 text-[13px] font-semibold text-white',
                xmlDropNotice.tone === 'success'
                  ? 'border-emerald-800 bg-emerald-700'
                  : 'border-red-800 bg-red-700'
              )}
            >
              {xmlDropNotice.tone === 'success' ? (
                <CircleCheck
                  aria-hidden="true"
                  className="h-[18px] w-[18px] shrink-0"
                  strokeWidth={2.4}
                />
              ) : (
                <CircleAlert
                  aria-hidden="true"
                  className="h-[18px] w-[18px] shrink-0"
                  strokeWidth={2.4}
                />
              )}
              <span className="min-w-0 truncate">{xmlDropNotice.text}</span>
            </div>
          )}

          <div
            className={cx(
              'blockly-canvas-wrap',
              xmlDragActive && 'is-xml-drag-active'
            )}
            onDragEnter={handleXmlDragEnter}
            onDragOver={handleXmlDragOver}
            onDragLeave={handleXmlDragLeave}
            onDrop={handleXmlDrop}
          >
            <div ref={containerRef} className="maix-blockly absolute inset-0" />
            {xmlDragActive && (
              <div className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-[10px] border-2 border-dashed border-accent bg-surface/95 p-6 text-center shadow-[0_12px_40px_rgba(22,44,80,0.18)]">
                <div>
                  <FileUp
                    aria-hidden="true"
                    className="mx-auto h-10 w-10 text-accent"
                    strokeWidth={1.8}
                  />
                  <p className="mt-3 text-[16px] font-semibold text-ink">
                    {t('blockly.dropXml')}
                  </p>
                  <p className="mt-1 text-[12px] text-ink-dim">
                    {t('blockly.dropXmlHint')}
                  </p>
                </div>
              </div>
            )}
            {mode === 'ai' && (
              <div className="blockly-ai-overlay">
                <div className="mx-auto flex h-full max-w-3xl items-center justify-center">
                  <Panel className="w-full space-y-4">
                    <div>
                      <h3 className="flex items-center gap-2 text-[20px] font-semibold text-ink">
                        <Sparkles aria-hidden="true" className="h-5 w-5 text-accent" />
                        {t('blockly.aiAssistant')}
                      </h3>
                      <p className="mt-1 text-[12px] leading-relaxed text-ink-dim">
                        {t('blockly.aiHint')}
                      </p>
                    </div>
                    <textarea
                      value={aiPrompt}
                      onChange={(event) => onAiPromptChange(event.target.value)}
                      className={cx(inputStyles, 'min-h-28 resize-y')}
                      placeholder={t('blockly.aiPromptPlaceholder')}
                      aria-label={t('blockly.aiPromptAria')}
                    />
                    {!connected && (
                      <Notice>{t('blockly.aiNeedsConnection')}</Notice>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {[
                        { label: 'blockly.quickFix', prompt: 'blockly.aiRepairPlaceholder' },
                        { label: 'blockly.quickExplain', prompt: 'blockly.aiExplainPlaceholder' },
                        { label: 'blockly.quickTouch', prompt: 'blockly.aiTouchPlaceholder' }
                      ].map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => onAiPromptChange(t(item.prompt))}
                          className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-ink-soft hover:bg-surface-sunken"
                        >
                          {t(item.label)}
                        </button>
                      ))}
                    </div>
                    {lastRunError && (
                      <Notice className="flex-col items-stretch gap-2">
                        <span className="font-semibold">{t('blockly.lastError')}</span>
                        <pre className="max-h-24 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">
                          {lastRunError}
                        </pre>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => onAiRepair(false)}
                            disabled={isGeneratingAi || isProgramBusy}
                            className={buttonStyles.dangerSoft}
                          >
                            {t('blockly.aiRepair')}
                          </button>
                          <button
                            type="button"
                            onClick={onAiRepairAndRun}
                            disabled={isGeneratingAi || isProgramBusy}
                            className={cx(buttonStyles.base, 'border-ok-line bg-ok-soft text-ok')}
                          >
                            {t('blockly.aiRepairRun')}
                          </button>
                        </div>
                      </Notice>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-ink-dim">
                        {t('blockly.aiResultHint')}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onAiGenerate(false)}
                          disabled={isGeneratingAi}
                          className={buttonStyles.primary}
                        >
                          {isGeneratingAi ? (
                            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                          ) : (
                            <Sparkles aria-hidden="true" className="h-4 w-4" />
                          )}
                          {t('blockly.aiGenerate')}
                        </button>
                        <button
                          type="button"
                          onClick={onAiGenerateAndRun}
                          disabled={isGeneratingAi || isProgramBusy}
                          className={cx(buttonStyles.base, 'border-ok-line bg-ok-soft text-ok')}
                        >
                          <Play aria-hidden="true" className="h-4 w-4 fill-current" />
                          {t('blockly.aiGenerateRun')}
                        </button>
                      </div>
                    </div>
                  </Panel>
                </div>
              </div>
            )}
          </div>

          {!terminalCollapsed && (
            <div
              className="blockly-console-resizer"
              onPointerDown={beginConsoleResize}
              title={t('blockly.dragTerminal')}
            />
          )}
          <div
            id="blockly-terminal"
            className={cx(
              'blockly-console flex flex-col overflow-hidden border-t border-console-line bg-console',
              terminalCollapsed && 'is-collapsed'
            )}
          >
            <div className="flex items-center gap-3 border-b border-console-line bg-console-raised px-3 py-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-console-text">
                <Terminal aria-hidden="true" className="h-4 w-4 text-console-accent" />
                {t('blockly.terminal')}
              </span>
              <span className="text-[12px] font-semibold text-console-dim">
                {t('blockly.output')}
              </span>
              <button
                type="button"
                onClick={toggleTerminal}
                aria-expanded={!terminalCollapsed}
                title={
                  terminalCollapsed
                    ? t('blockly.expandTerminal')
                    : t('blockly.collapseTerminal')
                }
                className="ml-auto inline-flex items-center gap-1 text-[11px] text-console-dim hover:text-console-text"
              >
                {terminalCollapsed ? (
                  <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                {terminalCollapsed
                  ? t('blockly.expandTerminal')
                  : t('blockly.collapseTerminal')}
              </button>
              <button
                type="button"
                onClick={onClearLogs}
                className="inline-flex items-center gap-1 text-[11px] text-console-dim hover:text-console-text"
              >
                <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                {t('blockly.clear')}
              </button>
            </div>
            {!terminalCollapsed && (
              <>
                <div
                  ref={terminalContainerRef}
                  className="console-scroll min-h-0 flex-1 overflow-y-auto bg-console-deep px-3 py-2 font-mono text-[11px] leading-relaxed"
                  role="log"
                  aria-live="polite"
                >
                  {terminalLogs.length ? (
                    terminalLogs.map((log, index) => (
                      <div key={index} className="break-all">
                        <span className="mr-2 text-console-dim">[{log.time}]</span>
                        <span className={LOG_TONE_CLASS[log.type] || LOG_TONE_CLASS.info}>
                          {log.text}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="text-console-dim">{t('blockly.noOutput')}</span>
                  )}
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    onSendCommand();
                  }}
                  className="flex items-center gap-2 border-t border-console-line bg-console-raised px-3 py-2"
                >
                  <span className="shrink-0 font-mono text-[11px] font-bold text-console-accent">
                    root@cocopi:{deviceCwd}#
                  </span>
                  <input
                    value={replInput}
                    onChange={(event) => onReplInputChange(event.target.value)}
                    placeholder={t('blockly.shellPlaceholder')}
                    aria-label={t('blockly.shellAria')}
                    className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-console-text outline-none placeholder:text-console-dim"
                  />
                  <button
                    type="submit"
                    aria-label={t('blockly.sendCommand')}
                    className="rounded-[5px] bg-accent p-1.5 text-white"
                  >
                    <Send aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

        <div
          className="blockly-resize-handle blockly-right-resize-handle"
          onPointerDown={beginRightResize}
          title={t('blockly.dragRight')}
        />

        <div className="blockly-right-order flex min-w-0 flex-col gap-3">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-box)] border border-console-line bg-console">
            <div className="flex min-h-12 items-center justify-between gap-2 border-b border-console-line bg-console-raised px-3">
              <span className="flex items-center gap-2 font-mono text-[12px] font-semibold text-console-text">
                <Code2 aria-hidden="true" className="h-4 w-4 text-console-accent" />
                {t('blockly.pythonSource')}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleDownloadPython}
                  aria-label={t('blockly.downloadPython')}
                  title={t('blockly.downloadPython')}
                  className="rounded-[5px] p-1.5 text-console-dim hover:bg-console hover:text-console-text"
                >
                  <Download aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label={copied ? t('blockly.copied') : t('blockly.copy')}
                  title={copied ? t('blockly.copied') : t('blockly.copy')}
                  className="rounded-[5px] p-1.5 text-console-dim hover:bg-console hover:text-console-text"
                >
                  {copied ? (
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setCodeEditable((value) => !value)}
                  aria-pressed={codeEditable}
                  className="inline-flex items-center gap-2 text-[11px] font-semibold text-console-dim"
                >
                  {codeEditable ? (
                    <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  {codeEditable ? t('blockly.editable') : t('blockly.readOnly')}
                  <span
                    className={cx(
                      'relative h-4 w-8 rounded-full transition-colors',
                      codeEditable ? 'bg-accent' : 'bg-console-line'
                    )}
                  >
                    <span
                      className={cx(
                        'absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform',
                        codeEditable ? 'translate-x-[18px]' : 'translate-x-0.5'
                      )}
                    />
                  </span>
                </button>
              </div>
            </div>
            <textarea
              value={code || ''}
              onChange={handleCodeChange}
              onKeyDown={handleCodeKeyDown}
              readOnly={!codeEditable}
              spellCheck={false}
              aria-label={t('blockly.pythonSource')}
              aria-readonly={!codeEditable}
              className="blockly-python-area console-scroll min-h-0 flex-1 resize-none bg-console-deep p-3 font-mono text-[11px] leading-relaxed text-console-text outline-none read-only:cursor-default"
              placeholder={t('blockly.codePlaceholder')}
            />
          </div>

          <Panel className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <Usb aria-hidden="true" className="h-4 w-4 text-accent" />
                {t('blockly.deviceConnection')}
              </span>
              <StatusPill tone={connected ? 'ok' : 'neutral'}>
                {connected ? t('blockly.connected') : t('blockly.disconnected')}
              </StatusPill>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-surface-sunken px-3 py-2.5">
              <p className="truncate text-[13px] font-semibold text-ink">
                {connected ? deviceInfo?.portName || 'cocopi2' : 'cocopi2'}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-dim">
                {connected
                  ? t('blockly.connectionHint')
                  : t('blockly.connectFirst')}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenDevice}
              className={cx(buttonStyles.secondary, 'w-full')}
            >
              {t('blockly.manage')}
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </Panel>
        </div>
      </div>
      <Maixcam2ExamplesModal
        open={showExamples}
        groups={sampleGroups}
        onClose={() => setShowExamples(false)}
        onSelect={handleLoadSample}
      />
    </div>
  );
}
