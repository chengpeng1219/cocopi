import { useEffect, useMemo, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import {
  Activity,
  ArrowLeftRight,
  ArrowUpRight,
  AudioLines,
  Bluetooth,
  BookMarked,
  Bot,
  Brain,
  Brackets,
  Calculator,
  Camera,
  CircleAlert,
  CircleCheck,
  Clock3,
  Combine,
  Cpu,
  Crop,
  Crosshair,
  Download,
  Eye,
  FileText,
  FileUp,
  FolderOpen,
  Gauge,
  Image,
  Images,
  Layers,
  List,
  Loader2,
  Maximize2,
  Mic2,
  Minimize2,
  Monitor,
  Play,
  Puzzle,
  RadioTower,
  Redo2,
  Repeat2,
  RotateCw,
  Search,
  Share2,
  Sparkles,
  StopCircle,
  SquareFunction,
  Terminal,
  ToggleLeft,
  Trash2,
  Type,
  Undo2,
  Upload,
  Usb,
  Variable,
  Video,
  Volume2,
  Waypoints,
  Wifi,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import {
  applyMaixBlockLocale,
  MAIX_THEME
} from '../lib/maixBlocks.js';
import { useI18n } from '../lib/i18n.jsx';
import { allowsFourGigabyteModels } from '../lib/deviceCapabilities.js';
import {
  ensureMaixcam2BlocksForTypes,
  ensureMaixcam2Categories,
  generateMaixcam2Python,
  getMaixcam2CategoryList,
  getMaixcam2SampleGroups,
  getMaixcam2Toolbox,
  initializeMaixcam2Kit,
  loadMaixcam2Sample,
  preloadMaixcam2Categories
} from '../lib/maixcam2Kit.js';
import {
  loadIndexedWorkspaceState,
  readLocalWorkspaceState,
  readWorkspaceStorageMode,
  saveWorkspaceState
} from '../lib/blocklyStorage.js';
import {
  deleteBackpackItem,
  listBackpackItems,
  normalizeBackpackName,
  saveBackpackItem
} from '../lib/blocklyBackpack.js';
import { convertPythonToBlockState } from '../lib/pythonToBlocks.js';
import { captureBlocklyPng } from '../lib/blocklyScreenshot.js';
import { consumeAppSquareImport } from '../lib/appSquare.js';
import BlocklyBackpack from './BlocklyBackpack.jsx';
import BlocklyInspectorPanel from './BlocklyInspectorPanel.jsx';
import Maixcam2ExamplesModal from './Maixcam2ExamplesModal.jsx';
import AppSquareShareModal from './AppSquareShareModal.jsx';
import {
  Notice,
  Panel,
  StatusPill,
  buttonStyles,
  cx,
  inputStyles
} from './ui.jsx';

const TRASH_FLYOUT_WIDTH = 300;
const MAX_DROP_XML_BYTES = 4 * 1024 * 1024;
const STARTER_TEXT_BY_LANGUAGE = {
  'zh-hans': 'cocopi2 已就绪',
  'zh-hant': 'cocopi2 已就緒',
  en: 'cocopi2 is ready'
};
const STARTER_TEXT_VALUES = new Set(Object.values(STARTER_TEXT_BY_LANGUAGE));

function createEmptyWorkspaceState() {
  return {
    blocks: {
      languageVersion: 0,
      blocks: []
    }
  };
}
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
  file: FileText,
  wifi: Wifi,
  puzzle: Puzzle,
  hardware: Cpu,
  media: Images,
  ai: Bot,
  toggle: ToggleLeft,
  bluetooth: Bluetooth,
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
  const zoomOptions = workspace.options?.zoomOptions;
  const targetScale = zoomOptions?.startScale;
  const speed = zoomOptions?.scaleSpeed;
  if (
    Number.isFinite(targetScale) &&
    Number.isFinite(speed) &&
    speed > 0 &&
    targetScale > 0 &&
    workspace.scale > 0
  ) {
    const amount =
      Math.log(targetScale / workspace.scale) / Math.log(speed);
    workspace.beginCanvasTransition();
    workspace.zoomCenter(amount);
    setTimeout(() => workspace.endCanvasTransition(), 500);
  }
  workspace.scrollCenter();
}

function guardToolboxFlyoutDisposal(workspace) {
  const flyout = workspace?.getToolbox?.()?.getFlyout?.();
  const blockInflater = flyout?.getInflaterForType?.('block');
  // Long flyouts leave some blocks partially rendered in Blockly 13. Resetting
  // the throwaway flyout workspace avoids its fragile per-block disposal path.
  if (blockInflater) {
    let flyoutPrototype = Object.getPrototypeOf(blockInflater);
    while (
      flyoutPrototype &&
      !Object.hasOwn(flyoutPrototype, 'disposeItem')
    ) {
      flyoutPrototype = Object.getPrototypeOf(flyoutPrototype);
    }
    const descriptor = flyoutPrototype
      ? Object.getOwnPropertyDescriptor(
          flyoutPrototype,
          'disposeItem'
        )
      : null;
    if (
      typeof descriptor?.value === 'function' &&
      !Object.hasOwn(flyoutPrototype, '__cocopiSafeDisposeItem')
    ) {
      flyoutPrototype.disposeItem = function disposeFlyoutItem(item) {
        const block = item.getElement?.();
        const flyoutWorkspace = block?.workspace;
        for (const topBlock of flyoutWorkspace?.getTopBlocks(false) || []) {
          topBlock.getSvgRoot?.()?.remove?.();
          topBlock.disposed = true;
          topBlock.disposing = true;
        }
        block?.getSvgRoot?.()?.remove?.();
        if (!flyoutWorkspace) return;
        flyoutWorkspace.topBlocks = [];
        flyoutWorkspace.blockDB?.clear?.();
        flyoutWorkspace.typedBlocksDB?.clear?.();
        flyoutWorkspace.getPotentialVariableMap?.()?.clear?.();
      };
      flyoutPrototype.__cocopiSafeDisposeItem = true;
    }
  }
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

function collectSerializedBlockTypes(state) {
  const types = new Set();
  const visit = (value) => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.type === 'string') types.add(value.type);
    for (const child of Object.values(value)) visit(child);
  };
  visit(state);
  return [...types];
}

function collectXmlBlockTypes(xmlText) {
  return [
    ...new Set(
      [...String(xmlText || '').matchAll(/<block[^>]+type="([^"]+)"/g)].map(
        (match) => match[1]
      )
    )
  ];
}

function serializeBlockFragment(block) {
  const dom = Blockly.Xml.blockToDom(block, true);
  const wrapper = Blockly.utils.xml.createElement('xml');
  wrapper.appendChild(dom);
  return {
    xml: Blockly.Xml.domToText(wrapper),
    blockCount: Math.max(1, block.getDescendants(false).length),
    rootType: block.type
  };
}

function localizeStarterTextState(state, language) {
  const nextText =
    STARTER_TEXT_BY_LANGUAGE[language] || STARTER_TEXT_BY_LANGUAGE['zh-hans'];
  const visit = (value) => {
    if (!value || typeof value !== 'object') return;
    if (
      value.type === 'maix_draw_text' &&
      value.inputs?.TEXT?.shadow?.type === 'text'
    ) {
      const fields = value.inputs.TEXT.shadow.fields;
      if (fields && STARTER_TEXT_VALUES.has(fields.TEXT)) {
        fields.TEXT = nextText;
      }
    }
    Object.values(value).forEach(visit);
  };
  visit(state);
  return state;
}

export default function BlocklySection({
  id = 'blocks',
  code,
  onCodeChange,
  connStatus,
  isProgramBusy,
  isUploading,
  isRestarting,
  onUploadCode,
  onRunCode,
  onStopProgram,
  onRestartDevice,
  deviceInfo,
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
  serialLogs = [],
  terminalContainerRef,
  onClearLogs,
  replInput,
  onReplInputChange,
  onSendCommand,
  workspaceApiRef,
  onOpenSquare
}) {
  const { language, t } = useI18n();
  const allowFourGigabyteModels = allowsFourGigabyteModels(deviceInfo);
  const categories = useMemo(
    () =>
      getMaixcam2CategoryList(language, {
        allowFourGigabyteModels
      }),
    [language, allowFourGigabyteModels]
  );
  const sampleGroups = getMaixcam2SampleGroups();
  const workspaceGridRef = useRef(null);
  const containerRef = useRef(null);
  const blocklyWorkspaceRef = useRef(null);
  const copiedTimerRef = useRef(null);
  const refreshTimerRef = useRef(null);
  const persistTimerRef = useRef(null);
  const dropNoticeTimerRef = useRef(null);
  const backpackNoticeTimerRef = useRef(null);
  const saveBlockToBackpackRef = useRef(null);
  const dragDepthRef = useRef(0);
  const onCodeChangeRef = useRef(onCodeChange);
  const categorySelectionRef = useRef(0);

  const [mode, setMode] = useState('blocks');
  const [codeEditable, setCodeEditable] = useState(false);
  const [activeCategory, setActiveCategory] = useState(0);
  const [expandedCategoryId, setExpandedCategoryId] = useState('');
  const [categoryQuery, setCategoryQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [rightWidth, setRightWidth] = useState(500);
  const [codePanelCollapsed, setCodePanelCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [workspaceSaveError, setWorkspaceSaveError] = useState('');
  const [operationError, setOperationError] = useState('');
  const [showExamples, setShowExamples] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [xmlDragActive, setXmlDragActive] = useState(false);
  const [xmlDropNotice, setXmlDropNotice] = useState(null);
  const [deleteDropTarget, setDeleteDropTarget] = useState('');
  const [backpackOpen, setBackpackOpen] = useState(false);
  const [backpackItems, setBackpackItems] = useState([]);
  const [backpackBusy, setBackpackBusy] = useState(false);
  const [backpackNotice, setBackpackNotice] = useState(null);
  const [conversionStatus, setConversionStatus] = useState(null);
  const [isConvertingCode, setIsConvertingCode] = useState(false);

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
    let cancelled = false;
    void listBackpackItems().then((items) => {
      if (!cancelled) setBackpackItems(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (dropNoticeTimerRef.current) {
        clearTimeout(dropNoticeTimerRef.current);
      }
      if (backpackNoticeTimerRef.current) {
        clearTimeout(backpackNoticeTimerRef.current);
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

  const showBackpackNotice = (tone, text) => {
    if (backpackNoticeTimerRef.current) {
      clearTimeout(backpackNoticeTimerRef.current);
    }
    setBackpackNotice({ tone, text });
    backpackNoticeTimerRef.current = setTimeout(() => {
      backpackNoticeTimerRef.current = null;
      setBackpackNotice(null);
    }, 2400);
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
      const blockCount =
        (await workspaceApiRef?.current?.importXml(text)) || 0;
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

  const emitWorkspaceCode = async (workspace) => {
    const nextCode = await generateMaixcam2Python(workspace, language);
    onCodeChangeRef.current?.(nextCode);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let disposed = false;
    let cleanup = () => {};
    let preloadTimer = null;

    const initializeEditor = async () => {
      applyMaixBlockLocale(language);
      let savedState = readLocalWorkspaceState();
      if (
        readWorkspaceStorageMode() === 'indexeddb' ||
        !savedState
      ) {
        savedState = await loadIndexedWorkspaceState();
      }
      if (disposed) return;

      const initialState = localizeStarterTextState(
        savedState || createEmptyWorkspaceState(),
        language
      );
      const initialBlockTypes = collectSerializedBlockTypes(initialState);
      await initializeMaixcam2Kit(language, {
        blockTypes: initialBlockTypes
      });
      if (disposed) return;
      const toolbox = await getMaixcam2Toolbox(language, {
        allowFourGigabyteModels
      });
      if (disposed) return;

      container.innerHTML = '';
      const compactViewport = container.clientWidth < 640;
      const workspace = Blockly.inject(container, {
        toolbox,
        theme: MAIX_THEME,
        renderer: 'zelos',
        sounds: false,
        comments: false,
        collapse: false,
        trashcan: true,
        maxInstances: { maix_on_start: 1 },
        move: {
          scrollbars: true,
          drag: true,
          wheel: true
        },
        grid: {
          spacing: 24,
          length: 3,
          colour: '#dce5f1',
          snap: true
        },
        zoom: {
          controls: false,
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
      preloadTimer = setTimeout(() => {
        void preloadMaixcam2Categories(
          [
            'catFiles',
            'catSerialComm',
            'catIot',
            'catExtensions',
            'catAiVision',
            'catAiAudio'
          ]
        ).catch(() => {});
      }, 250);
      if (import.meta.env.DEV) {
        window.__COCOPI_BLOCKLY_WORKSPACE__ = workspace;
      }

      try {
        Blockly.serialization.workspaces.load(initialState, workspace);
      } catch (_) {
        Blockly.serialization.workspaces.load(
          createEmptyWorkspaceState(),
          workspace
        );
      }

      if (workspaceApiRef) {
        workspaceApiRef.current = {
          getXml() {
            const dom = Blockly.Xml.workspaceToDom(workspace);
            return Blockly.Xml.domToText(dom);
          },
          getState() {
            return Blockly.serialization.workspaces.save(workspace);
          },
          async applyPythonCode(pythonCode) {
            const conversion = convertPythonToBlockState(pythonCode);
            const blockTypes = collectSerializedBlockTypes(conversion.state);
            await ensureMaixcam2BlocksForTypes(blockTypes, language);
            if (disposed) {
              return { code: pythonCode, stats: conversion.stats };
            }
            const backup = Blockly.serialization.workspaces.save(workspace);
            workspace.__cocopiSkipVariableInitialization = true;
            workspace.hideChaff();
            Blockly.Events.disable();
            let activeStats = conversion.stats;
            let conversionWarning = '';
            try {
              workspace.clear();
              Blockly.serialization.workspaces.load(
                conversion.state,
                workspace
              );
            } catch (error) {
              workspace.clear();
              try {
                Blockly.serialization.workspaces.load(
                  {
                    blocks: {
                      languageVersion: 0,
                      blocks: [
                        {
                          type: 'custom_python_statement',
                          extraState: { code: String(pythonCode || '') }
                        }
                      ]
                    },
                    variables: []
                  },
                  workspace
                );
                activeStats = {
                  totalBlocks: 1,
                  nativeBlocks: 0,
                  customBlocks: 1,
                  blockTypes: { custom_python_statement: 1 }
                };
                conversionWarning = error.message || '原生积木连接失败';
              } catch (fallbackError) {
                workspace.clear();
                Blockly.serialization.workspaces.load(backup, workspace);
                throw fallbackError;
              }
            } finally {
              Blockly.Events.enable();
            }
            workspace.clearUndo();
            workspace.cleanUp();
            await emitWorkspaceCode(workspace);
            await saveWorkspaceState(
              Blockly.serialization.workspaces.save(workspace)
            );
            setConversionStatus(activeStats);
            if (conversionWarning) {
              setOperationError(
                `部分积木无法连接，已保留为完整 Python 自定义积木：${conversionWarning}`
              );
            }
            setMode('blocks');
            setActiveCategory(-1);
            requestAnimationFrame(() => resetWorkspaceView(workspace));
            return {
              code: await generateMaixcam2Python(workspace, language),
              stats: activeStats,
              warning: conversionWarning
            };
          },
          async importXml(xmlText) {
            const xmlBlockTypes = collectXmlBlockTypes(xmlText);
            await ensureMaixcam2BlocksForTypes(xmlBlockTypes, language);
            if (disposed) return 0;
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
            await emitWorkspaceCode(workspace);
            setMode('blocks');
            setActiveCategory(-1);
            requestAnimationFrame(() => resetWorkspaceView(workspace));
            return blockCount;
          }
        };
        if (import.meta.env.DEV) {
          window.__COCOPI_WORKSPACE_API__ = workspaceApiRef.current;
        }
      }

      const queuedSquareApp = consumeAppSquareImport();
      if (queuedSquareApp) {
        try {
          if (String(queuedSquareApp.blocklyXml || '').includes('<block')) {
            await workspaceApiRef.current.importXml(
              queuedSquareApp.blocklyXml
            );
          } else if (queuedSquareApp.code) {
            await workspaceApiRef.current.applyPythonCode(
              queuedSquareApp.code
            );
          }
          if (!disposed) {
            setXmlDropNotice({
              tone: 'success',
              text: t('square.applied', {
                title: queuedSquareApp.title || 'App Square'
              })
            });
            if (dropNoticeTimerRef.current) {
              clearTimeout(dropNoticeTimerRef.current);
            }
            dropNoticeTimerRef.current = setTimeout(
              () => setXmlDropNotice(null),
              4200
            );
          }
        } catch (error) {
          if (!disposed) {
            setOperationError(
              error?.message || '应用广场项目载入失败'
            );
          }
        }
      }

      void emitWorkspaceCode(workspace).catch((error) => {
        if (!disposed) {
          setOperationError(error?.message || '积木代码生成失败');
        }
      });
      requestAnimationFrame(() => resetWorkspaceView(workspace));

      const persistWorkspace = async (showError = true) => {
        const result = await saveWorkspaceState(
          Blockly.serialization.workspaces.save(workspace)
        );
        if (disposed) return;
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
          void persistWorkspace();
        }, 800);
      };
      const flushPersist = () => {
        if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
        void persistWorkspace(false);
      };

      const refreshCode = (event) => {
        if (event?.isUiEvent) return;
        const type = event?.type || '';
        const shouldRefresh =
          ['create', 'delete', 'change', 'move'].includes(type) ||
          type.startsWith('var_');
        if (!shouldRefresh) return;
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = setTimeout(() => {
          void emitWorkspaceCode(workspace).catch((error) => {
            if (!disposed) {
              setOperationError(error?.message || '积木代码生成失败');
            }
          });
        }, 120);
        schedulePersist();
      };
      const loadSelectedCategory = async (event) => {
        if (event?.type !== Blockly.Events.TOOLBOX_ITEM_SELECT) return;
        const categoryId =
          event.toolboxItemId || event.newItemId || event.newItem?.id;
        if (!categoryId) return;
        try {
          await ensureMaixcam2Categories([categoryId], language);
          if (disposed) return;
          const selectedId =
            workspace.getToolbox()?.getSelectedItem()?.getId();
          if (selectedId === categoryId) {
            guardToolboxFlyoutDisposal(workspace);
            workspace.getToolbox()?.refreshSelection();
            setOperationError('');
          }
        } catch (error) {
          if (!disposed) {
            setOperationError(error?.message || '积木分类加载失败');
          }
        }
      };
      workspace.addChangeListener(refreshCode);
      workspace.addChangeListener(loadSelectedCategory);

      const backpackContextMenuId = `cocopi-backpack-${workspace.id}`;
      try {
        Blockly.ContextMenuRegistry.registry.unregister(backpackContextMenuId);
      } catch (_) {
        // The item may not have been registered by an earlier workspace.
      }
      Blockly.ContextMenuRegistry.registry.register({
        id: backpackContextMenuId,
        scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
        displayText: () => t('backpack.storeBlock'),
        preconditionFn: (scope) =>
          scope.block && !scope.block.isInFlyout ? 'enabled' : 'hidden',
        callback: (scope) => {
          if (scope.block) {
            void saveBlockToBackpackRef.current?.(scope.block);
          }
        }
      });
      const handleBackpackContextMenu = (event) => {
        if (!(event.target instanceof Element)) return;
        if (event.target.closest('.blocklyFlyout')) return;
        const blockElement = event.target.closest('.blocklyDraggable');
        if (!blockElement) return;
        const block = workspace.getBlockById(
          blockElement.getAttribute('data-id') || ''
        );
        if (!block || block.isInFlyout || block.contextMenu !== false) return;
        event.preventDefault();
        event.stopPropagation();
        Blockly.ContextMenu.show(
          event,
          [
            {
              text: t('backpack.storeBlock'),
              enabled: true,
              callback: () => {
                void saveBlockToBackpackRef.current?.(block);
              }
            }
          ],
          Boolean(workspace.RTL)
        );
      };
      container.addEventListener('contextmenu', handleBackpackContextMenu, true);

      const resizeObserver = new ResizeObserver(() => Blockly.svgResize(workspace));
      resizeObserver.observe(container.parentElement);

      let panState = null;
      const handlePointerDown = (event) => {
        if (event.button !== 0 || !(event.target instanceof Element)) return;
        const target = event.target;
        const categoryElement = target.closest('.blocklyToolboxCategory');
        if (categoryElement) {
          const label =
            categoryElement
              .querySelector('.blocklyToolboxCategoryLabel')
              ?.textContent?.trim() || categoryElement.textContent?.trim();
          const category = categories.find((item) => item.name === label);
          if (!category) return;

          event.preventDefault();
          event.stopImmediatePropagation();
          const selectionId = ++categorySelectionRef.current;
          ensureMaixcam2Categories([category.id], language)
            .then(() => {
              if (
                disposed ||
                selectionId !== categorySelectionRef.current
              ) {
                return;
              }
              const toolbox = workspace.getToolbox();
              const categoryItem = toolbox?.getToolboxItemById(category.id);
              if (categoryItem) {
                toolbox.setSelectedItem(categoryItem);
                setOperationError('');
              }
            })
            .catch((error) => {
              if (
                !disposed &&
                selectionId === categorySelectionRef.current
              ) {
                setOperationError(
                  error?.message || '积木分类加载失败'
                );
              }
            });
          return;
        }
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
      let blockDrag = null;
      const getBlockDeleteTarget = (x, y) => {
        const element = document.elementFromPoint(x, y);
        if (!(element instanceof Element)) return '';
        if (
          element.closest(
            '[data-blockly-delete-target="trash"]'
          )
        ) {
          return 'trash';
        }
        if (element.closest('[data-blockly-toolbox="true"]')) {
          return 'toolbox';
        }
        return '';
      };
      const handleBlockDragStart = (event) => {
        if (event.button !== 0 || !(event.target instanceof Element)) return;
        const blockElement = event.target.closest('.blocklyDraggable');
        if (!blockElement) return;
        blockDrag = {
          blockId: blockElement.getAttribute('data-id') || '',
          startX: event.clientX,
          startY: event.clientY,
          moved: false
        };
      };
      const handleBlockDragMove = (event) => {
        if (!blockDrag) return;
        if (
          !blockDrag.moved &&
          Math.hypot(
            event.clientX - blockDrag.startX,
            event.clientY - blockDrag.startY
          ) > 6
        ) {
          blockDrag.moved = true;
        }
        if (!blockDrag.moved) return;
        const target = getBlockDeleteTarget(event.clientX, event.clientY);
        setDeleteDropTarget((current) =>
          current === target ? current : target
        );
      };
      const handleBlockDragEnd = (event) => {
        if (!blockDrag) return;
        const draggedBlock = blockDrag;
        blockDrag = null;
        const target = draggedBlock.moved
          ? getBlockDeleteTarget(event.clientX, event.clientY)
          : '';
        setDeleteDropTarget('');
        if (!target || !draggedBlock.blockId) return;
        requestAnimationFrame(() => {
          const block = workspace.getBlockById(draggedBlock.blockId);
          if (!block) return;
          block.dispose(true);
          setOperationError('');
        });
      };
      const handleBlockDragCancel = () => {
        blockDrag = null;
        setDeleteDropTarget('');
      };
      container.addEventListener('pointerdown', handleBlockDragStart, true);
      container.addEventListener('pointerdown', handlePointerDown, true);
      window.addEventListener('pointermove', handlePointerMove, true);
      window.addEventListener('pointermove', handleBlockDragMove, true);
      window.addEventListener('pointerup', handlePointerUp, true);
      window.addEventListener('pointerup', handleBlockDragEnd, true);
      window.addEventListener('pointercancel', handlePointerUp, true);
      window.addEventListener('pointercancel', handleBlockDragCancel, true);
      window.addEventListener('pagehide', flushPersist);

      cleanup = () => {
        categorySelectionRef.current += 1;
        if (preloadTimer) clearTimeout(preloadTimer);
        preloadTimer = null;
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
        void persistWorkspace(false);
        container.removeEventListener('pointerdown', handleBlockDragStart, true);
        container.removeEventListener('pointerdown', handlePointerDown, true);
        container.removeEventListener(
          'contextmenu',
          handleBackpackContextMenu,
          true
        );
        try {
          Blockly.ContextMenuRegistry.registry.unregister(backpackContextMenuId);
        } catch (_) {
          // Ignore cleanup after Blockly has already discarded the item.
        }
        window.removeEventListener('pointermove', handlePointerMove, true);
        window.removeEventListener('pointermove', handleBlockDragMove, true);
        window.removeEventListener('pointerup', handlePointerUp, true);
        window.removeEventListener('pointerup', handleBlockDragEnd, true);
        window.removeEventListener('pointercancel', handlePointerUp, true);
        window.removeEventListener('pointercancel', handleBlockDragCancel, true);
        window.removeEventListener('pagehide', flushPersist);
        resizeObserver.disconnect();
        workspace.removeChangeListener(refreshCode);
        workspace.removeChangeListener(loadSelectedCategory);
        workspace.dispose();
        blocklyWorkspaceRef.current = null;
        if (workspaceApiRef?.current) workspaceApiRef.current = null;
        if (import.meta.env.DEV) {
          delete window.__COCOPI_BLOCKLY_WORKSPACE__;
          delete window.__COCOPI_WORKSPACE_API__;
        }
      };
    };

    initializeEditor().catch((error) => {
      if (!disposed) {
        setOperationError(error?.message || '积木编辑器加载失败');
      }
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [language, allowFourGigabyteModels]);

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
      setOperationError(error.message || 'XML 下载失败');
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
      setOperationError(error.message || 'Python 下载失败');
    }
  };

  const handleConvertCodeToBlocks = async () => {
    const applyPythonCode = workspaceApiRef?.current?.applyPythonCode;
    if (typeof applyPythonCode !== 'function') {
      setOperationError(t('save.noWorkspace'));
      return;
    }
    if (!String(code || '').trim()) {
      setOperationError(t('blockly.emptyCode'));
      return;
    }

    setIsConvertingCode(true);
    try {
      const converted = await applyPythonCode(code);
      if (converted?.code) onCodeChange?.(converted.code);
      showXmlDropNotice(
        'success',
        t('blockly.conversionSummary', {
          total: converted?.stats?.totalBlocks || 0,
          custom: converted?.stats?.customBlocks || 0
        })
      );
      setOperationError('');
    } catch (error) {
      setOperationError(error?.message || t('blockly.operationFailed'));
    } finally {
      setIsConvertingCode(false);
    }
  };

  const handleScreenshot = async () => {
    const workspace = blocklyWorkspaceRef.current;
    if (!workspace) {
      setOperationError('积木工作区尚未就绪');
      return;
    }
    try {
      const blob = await captureBlocklyPng(workspace);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = projectFilename('png');
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setOperationError('');
    } catch (error) {
      setOperationError(error?.message || '积木截图失败');
    }
  };

  const handleCategoryClick = async (index) => {
    const selectionId = ++categorySelectionRef.current;
    setMode('blocks');
    setActiveCategory(index);
    const allCategories = categories.flatMap((category) => [
      category,
      ...(category.children || [])
    ]);
    const category = allCategories.find((item) => item.index === index);
    try {
      if (category) {
        await ensureMaixcam2Categories([category.id], language);
      }
      if (selectionId !== categorySelectionRef.current) return;
      guardToolboxFlyoutDisposal(blocklyWorkspaceRef.current);
      blocklyWorkspaceRef.current?.getToolbox()?.selectItemByPosition(index);
      setOperationError('');
    } catch (error) {
      if (selectionId === categorySelectionRef.current) {
        setOperationError(error?.message || '积木分类加载失败');
      }
    }
  };

  const handleGroupClick = (category) => {
    if (!category.children?.length) {
      handleCategoryClick(category.index);
      return;
    }
    categorySelectionRef.current += 1;
    setMode('blocks');
    setExpandedCategoryId((current) =>
      current === category.id ? '' : category.id
    );
  };

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'ai') {
      categorySelectionRef.current += 1;
      blocklyWorkspaceRef.current?.getToolbox()?.clearSelection();
      blocklyWorkspaceRef.current?.hideChaff();
    } else {
      requestAnimationFrame(() => {
        if (blocklyWorkspaceRef.current) Blockly.svgResize(blocklyWorkspaceRef.current);
      });
    }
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
    await ensureMaixcam2BlocksForTypes(
      collectXmlBlockTypes(xmlText),
      language
    );
    const dom = Blockly.utils.xml.textToDom(xmlText);
    workspace.clear();
    Blockly.Xml.domToWorkspace(dom, workspace);
    const blockCount = workspace.getAllBlocks(false).length;
    if (blockCount === 0) {
      throw new Error(`样例「${title}」没有加载出任何积木`);
    }
    workspace.cleanUp();
    await emitWorkspaceCode(workspace);
    requestAnimationFrame(() => resetWorkspaceView(workspace));
    setMode('blocks');
  };

  const persistBackpackCode = async (workspace) => {
    if (!workspace) return;
    await emitWorkspaceCode(workspace);
    await saveWorkspaceState(
      Blockly.serialization.workspaces.save(workspace)
    );
  };

  const handleSaveBlockToBackpack = async (block) => {
    if (!block || block.isInFlyout) return;
    const fallback = block.type || '积木片段';
    const enteredName = window.prompt(
      t('backpack.namePrompt'),
      fallback
    );
    if (enteredName === null) return;

    try {
      const fragment = serializeBlockFragment(block);
      const result = await saveBackpackItem({
        kind: 'block',
        name: normalizeBackpackName(enteredName, fallback),
        language,
        rootType: fragment.rootType,
        blockCount: fragment.blockCount,
        xml: fragment.xml
      });
      if (!result.ok) throw result.error;
      setBackpackItems((current) =>
        [result.item, ...current.filter((item) => item.id !== result.item.id)].sort(
          (left, right) => right.updatedAt - left.updatedAt
        )
      );
      showXmlDropNotice('success', t('backpack.saveSuccess'));
    } catch (error) {
      showXmlDropNotice(
        'error',
        `${t('backpack.saveFailed')}: ${error?.message || String(error)}`
      );
    }
  };
  saveBlockToBackpackRef.current = handleSaveBlockToBackpack;

  const handleSaveProgramToBackpack = async () => {
    const workspace = blocklyWorkspaceRef.current;
    if (!workspace) {
      setOperationError(t('save.noWorkspace'));
      return;
    }
    const defaultName = `程序 ${new Date().toLocaleString()}`;
    const enteredName = window.prompt(
      t('backpack.programNamePrompt'),
      defaultName
    );
    if (enteredName === null) return;

    setBackpackBusy(true);
    try {
      const state = Blockly.serialization.workspaces.save(workspace);
      const result = await saveBackpackItem({
        kind: 'program',
        name: normalizeBackpackName(enteredName, defaultName),
        language,
        blockCount: workspace.getAllBlocks(false).length,
        code: code || '',
        state
      });
      if (!result.ok) throw result.error;
      setBackpackItems((current) =>
        [result.item, ...current.filter((item) => item.id !== result.item.id)].sort(
          (left, right) => right.updatedAt - left.updatedAt
        )
      );
      showBackpackNotice('success', t('backpack.saveSuccess'));
    } catch (error) {
      showBackpackNotice(
        'error',
        `${t('backpack.saveFailed')}: ${error?.message || String(error)}`
      );
    } finally {
      setBackpackBusy(false);
    }
  };

  const handleInsertBackpackItem = async (item) => {
    const workspace = blocklyWorkspaceRef.current;
    if (!workspace) {
      setOperationError(t('save.noWorkspace'));
      return;
    }

    if (item.kind === 'program' && !window.confirm(t('backpack.replaceConfirm'))) {
      return;
    }

    setBackpackBusy(true);
    try {
      if (item.kind === 'program') {
        const blockTypes = collectSerializedBlockTypes(item.state);
        await ensureMaixcam2BlocksForTypes(blockTypes, language);
        const backup = Blockly.serialization.workspaces.save(workspace);
        workspace.clear();
        try {
          Blockly.serialization.workspaces.load(item.state, workspace);
        } catch (error) {
          workspace.clear();
          Blockly.serialization.workspaces.load(backup, workspace);
          throw error;
        }
        workspace.clearUndo();
        await persistBackpackCode(workspace);
        requestAnimationFrame(() => resetWorkspaceView(workspace));
      } else {
        const blockTypes = collectXmlBlockTypes(item.xml);
        await ensureMaixcam2BlocksForTypes(blockTypes, language);
        const dom = Blockly.utils.xml.textToDom(item.xml);
        const blockElement =
          dom.documentElement?.tagName?.toLowerCase() === 'block'
            ? dom.documentElement
            : dom.querySelector('block');
        if (!blockElement) throw new Error('积木片段为空');
        const inserted = Blockly.Xml.domToBlock(blockElement, workspace);
        inserted.moveBy(80, 80);
        workspace.centerOnBlock(inserted.id);
        workspace.getToolbox()?.clearSelection();
        await persistBackpackCode(workspace);
      }
      setMode('blocks');
      showBackpackNotice('success', t('backpack.inserted'));
    } catch (error) {
      showBackpackNotice(
        'error',
        `${t('backpack.saveFailed')}: ${error?.message || String(error)}`
      );
    } finally {
      setBackpackBusy(false);
    }
  };

  const handleDeleteBackpackItem = async (item) => {
    if (!window.confirm(t('backpack.deleteConfirm'))) return;
    setBackpackBusy(true);
    try {
      const result = await deleteBackpackItem(item.id);
      if (!result.ok) throw result.error;
      setBackpackItems((current) =>
        current.filter((entry) => entry.id !== item.id)
      );
      showBackpackNotice('success', t('backpack.deleteSuccess'));
    } catch (error) {
      showBackpackNotice(
        'error',
        `${t('backpack.deleteFailed')}: ${error?.message || String(error)}`
      );
    } finally {
      setBackpackBusy(false);
    }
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
        <Panel
          className={cx(
            'blockly-left-order flex min-h-0 flex-col !p-0 transition-shadow',
            deleteDropTarget === 'toolbox' &&
              'ring-2 ring-danger/40 ring-inset'
          )}
          data-blockly-toolbox="true"
        >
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
            <label className="mt-3 flex w-full items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface-sunken px-2.5 py-2 text-ink-dim">
              <Search aria-hidden="true" className="h-3.5 w-3.5" />
              <input
                value={categoryQuery}
                onChange={(event) => setCategoryQuery(event.target.value)}
                placeholder={t('blockly.search')}
                aria-label={t('blockly.searchAria')}
                className="w-0 min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-ink-dim"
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
                    data-toolbox-category={category.name}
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
                    <span className="truncate" data-toolbox-label>
                      {category.name}
                    </span>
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
                                data-toolbox-subcategory={child.name}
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
                                <span
                                  className="min-w-0 truncate"
                                  data-toolbox-sublabel
                                >
                                  {child.name}
                                </span>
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
          className="blockly-editor-card blockly-editor-order overflow-hidden rounded-[var(--radius-box)] border border-line bg-surface"
        >
          <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3.5 py-1 sm:gap-x-5">
            <button
              type="button"
              onClick={() => handleModeChange('blocks')}
              className={cx(
                'relative inline-flex min-h-8 shrink-0 items-center gap-2 whitespace-nowrap text-[13px] font-bold transition-colors sm:min-h-12',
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
                'relative inline-flex min-h-8 shrink-0 items-center gap-2 whitespace-nowrap text-[13px] font-bold transition-colors sm:min-h-12',
                mode === 'ai'
                  ? 'text-accent after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent'
                  : 'text-ink-dim hover:text-ink'
              )}
            >
              <Sparkles aria-hidden="true" className="h-4 w-4" />
              {t('blockly.modeAi')}
            </button>
            <div className="ml-auto flex items-center gap-1">
              {operationError && (
                <span
                  className="mr-1 max-w-[180px] truncate text-[11px] font-medium text-danger"
                  title={operationError}
                >
                  {t('blockly.operationFailed')}
                </span>
              )}
              {workspaceSaveError && (
                <span
                  className="mr-1 max-w-[140px] truncate text-[11px] font-medium text-danger"
                  title={workspaceSaveError}
                >
                  {t('blockly.saveFailed')}
                </span>
              )}
              {conversionStatus && (
                <span
                  className="mr-1 max-w-[180px] truncate text-[11px] font-medium text-ok"
                  title={t('blockly.conversionSummary', {
                    total: conversionStatus.totalBlocks,
                    custom: conversionStatus.customBlocks
                  })}
                >
                  {t('blockly.conversionSummary', {
                    total: conversionStatus.totalBlocks,
                    custom: conversionStatus.customBlocks
                  })}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  const xml = workspaceApiRef.current?.getXml?.() || '';
                  if (
                    !String(code || '').trim() &&
                    !String(xml).includes('<block')
                  ) {
                    setOperationError(t('square.needProgram'));
                    return;
                  }
                  setOperationError('');
                  setShowShareModal(true);
                }}
                className="rounded-[6px] border border-line p-2 text-ink-soft hover:bg-surface-sunken"
                aria-label={t('square.shareProgram')}
                title={t('square.shareProgram')}
              >
                <Share2 aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setBackpackOpen(true);
                  setBackpackNotice(null);
                }}
                className="rounded-[6px] border border-line p-2 text-ink-soft hover:bg-surface-sunken"
                aria-label={t('backpack.title')}
                title={t('backpack.title')}
              >
                <BookMarked aria-hidden="true" className="h-4 w-4" />
              </button>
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
            <div
              className="blockly-control-rail"
              role="group"
              aria-label={t('blockly.workspaceControls')}
            >
              <button
                type="button"
                onClick={() => blocklyWorkspaceRef.current?.undo(false)}
                className="blockly-rail-button"
                aria-label={t('blockly.undo')}
                title={t('blockly.undo')}
              >
                <Undo2 aria-hidden="true" className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => blocklyWorkspaceRef.current?.undo(true)}
                className="blockly-rail-button"
                aria-label={t('blockly.redo')}
                title={t('blockly.redo')}
              >
                <Redo2 aria-hidden="true" className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={handleScreenshot}
                className="blockly-rail-button"
                aria-label={t('blockly.screenshot')}
                title={t('blockly.screenshot')}
              >
                <Crop aria-hidden="true" className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => blocklyWorkspaceRef.current?.zoomCenter(1)}
                className="blockly-rail-button"
                aria-label={t('blockly.zoomIn')}
                title={t('blockly.zoomIn')}
              >
                <ZoomIn aria-hidden="true" className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => blocklyWorkspaceRef.current?.zoomCenter(-1)}
                className="blockly-rail-button"
                aria-label={t('blockly.zoomOut')}
                title={t('blockly.zoomOut')}
              >
                <ZoomOut aria-hidden="true" className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const workspace = blocklyWorkspaceRef.current;
                  if (workspace) resetWorkspaceView(workspace);
                }}
                className="blockly-rail-button"
                aria-label={t('blockly.resetView')}
                title={t('blockly.resetView')}
              >
                <Crosshair aria-hidden="true" className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => blocklyWorkspaceRef.current?.trashcan?.click()}
                data-blockly-delete-target="trash"
                className={cx(
                  'blockly-rail-button blockly-rail-button--danger',
                  deleteDropTarget === 'trash' && 'is-drop-target'
                )}
                aria-label={t('blockly.recycleBin')}
                title={t('blockly.recycleBin')}
              >
                <Trash2 aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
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
                          disabled={isGeneratingAi || !connected}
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
                          disabled={
                            isGeneratingAi || isProgramBusy || !connected
                          }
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
        </div>

        <div
          className="blockly-resize-handle blockly-right-resize-handle"
          onPointerDown={beginRightResize}
          title={t('blockly.dragRight')}
        />

        <div className="blockly-right-order flex min-w-0 flex-col gap-3">
          <BlocklyInspectorPanel
            code={code}
            codeEditable={codeEditable}
            onCodeChange={handleCodeChange}
            onCodeKeyDown={handleCodeKeyDown}
            onConvertCodeToBlocks={handleConvertCodeToBlocks}
            isConvertingCode={isConvertingCode}
            onDownloadPython={handleDownloadPython}
            onCopy={handleCopy}
            copied={copied}
            onToggleCodeEditable={() => setCodeEditable((value) => !value)}
            terminalLogs={terminalLogs}
            terminalContainerRef={terminalContainerRef}
            serialLogs={serialLogs}
            deviceCwd={deviceCwd}
            replInput={replInput}
            onReplInputChange={onReplInputChange}
            onSendCommand={onSendCommand}
            onClearLogs={onClearLogs}
            onClosePanel={toggleCodePanel}
          />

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
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={onUploadCode}
                disabled={
                  !connected ||
                  isProgramBusy ||
                  !String(code || '').trim()
                }
                title={t('actions.upload')}
                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-[var(--radius-control)] border border-line bg-surface px-1 text-[11px] font-semibold text-ink-soft hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Upload aria-hidden="true" className="h-4 w-4" />
                <span>
                  {isUploading ? t('actions.uploading') : t('actions.upload')}
                </span>
              </button>
              <button
                type="button"
                onClick={onRunCode}
                disabled={
                  !connected ||
                  isProgramBusy ||
                  !String(code || '').trim()
                }
                title={t('actions.run')}
                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-[var(--radius-control)] bg-accent px-1 text-[11px] font-semibold text-white hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play aria-hidden="true" className="h-4 w-4 fill-current" />
                <span>{t('actions.run')}</span>
              </button>
              <button
                type="button"
                onClick={onStopProgram}
                disabled={!connected || isProgramBusy}
                title={t('blockly.stop')}
                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-[var(--radius-control)] border border-danger-line bg-danger-soft px-1 text-[11px] font-semibold text-danger hover:bg-danger-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <StopCircle aria-hidden="true" className="h-4 w-4" />
                <span>{t('blockly.stop')}</span>
              </button>
              <button
                type="button"
                onClick={onRestartDevice}
                disabled={!connected || isProgramBusy}
                title={t('actions.restart')}
                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-[var(--radius-control)] border border-warn-line bg-warn-soft px-1 text-[11px] font-semibold text-warn hover:bg-warn-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCw
                  aria-hidden="true"
                  className={cx('h-4 w-4', isRestarting && 'animate-spin')}
                />
                <span>
                  {isRestarting
                    ? t('actions.restarting')
                    : t('actions.restart')}
                </span>
              </button>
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
      <BlocklyBackpack
        open={backpackOpen}
        items={backpackItems}
        busy={backpackBusy}
        notice={backpackNotice}
        onClose={() => setBackpackOpen(false)}
        onSaveProgram={handleSaveProgramToBackpack}
        onInsert={handleInsertBackpackItem}
        onDelete={handleDeleteBackpackItem}
      />
      <AppSquareShareModal
        open={showShareModal}
        code={code}
        aiPrompt={aiPrompt}
        getWorkspaceXml={() => workspaceApiRef.current?.getXml?.() || ''}
        onClose={() => setShowShareModal(false)}
        onOpenSquare={() => {
          setShowShareModal(false);
          onOpenSquare?.();
        }}
      />
    </div>
  );
}
