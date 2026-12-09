export const COCOPI2_CATEGORY_STYLES = {
  catLogic: { colour: '#2563eb', icon: 'waypoints' },
  catLoops: { colour: '#7c3aed', icon: 'repeat' },
  catMath: { colour: '#0ea5e9', icon: 'calculator' },
  catVariables: { colour: '#f59e0b', icon: 'variable' },
  catText: { colour: '#16a34a', icon: 'text' },
  catLists: { colour: '#0891b2', icon: 'list' },
  catDictionary: { colour: '#4f46e5', icon: 'dictionary' },
  catTuples: { colour: '#14b8a6', icon: 'brackets' },
  catSet: { colour: '#c026d3', icon: 'set' },
  catFunctions: { colour: '#e11d48', icon: 'function' },
  catTime: { colour: '#ca8a04', icon: 'clock' },
  catSerialComm: { colour: '#64748b', icon: 'terminal' },
  catFiles: { colour: '#0369a1', icon: 'file' },
  catIot: { colour: '#0e7490', icon: 'wifi' },
  catExtensions: { colour: '#a16207', icon: 'puzzle' },
  catAI: { colour: '#ea580c', icon: 'hardware' },
  ExtendedFunction: { colour: '#65a30d', icon: 'media' },
  AI: { colour: '#be123c', icon: 'ai' },

  catHwBasic: { colour: '#dc2626', icon: 'toggle' },
  catHwBluetooth: { colour: '#3b6fb6', icon: 'bluetooth' },
  catHwPower: { colour: '#b45309', icon: 'power' },
  catHwIo: { colour: '#f97316', icon: 'inputOutput' },
  catHwSensor: { colour: '#15803d', icon: 'sensor' },
  catHwDisplay: { colour: '#0284c7', icon: 'display' },
  catHwCamera: { colour: '#9333ea', icon: 'camera' },
  catHwMic: { colour: '#0d9488', icon: 'microphone' },
  catHwSpeaker: { colour: '#a21caf', icon: 'speaker' },
  catHwSystem: { colour: '#334155', icon: 'terminal' },
  catIotWifi: { colour: '#0f5f73', icon: 'wifi' },
  catIotWeb: { colour: '#2f855a', icon: 'layers' },
  catIotCloud: { colour: '#1d4ed8', icon: 'layers' },
  catExtLed: { colour: '#9a6700', icon: 'power' },
  catExtSensor: { colour: '#4d7c0f', icon: 'sensor' },
  catMediaImage: { colour: '#d97706', icon: 'image' },
  catMediaVideo: { colour: '#0f766e', icon: 'video' },
  catAiVision: { colour: '#fb7185', icon: 'vision' },
  catAiLlm: { colour: '#8b5cf6', icon: 'brain' },
  catAiCellular: { colour: '#06b6d4', icon: 'cellular' },
  catAiAudio: { colour: '#db2777', icon: 'audio' },

  catAIOther: { colour: '#475569', icon: 'layers' },
  ExtendedFunctionOther: { colour: '#78716c', icon: 'layers' },
  AIOther: { colour: '#9f1239', icon: 'layers' }
};

const FALLBACK_STYLE = { colour: '#64748b', icon: 'layers' };

export const COCOPI2_CATEGORY_BLOCK_TYPES = {
  catVariables: [
    'variables_get',
    'variables_set',
    'math_change'
  ],
  catFunctions: [
    'procedures_defnoreturn',
    'procedures_defreturn',
    'procedures_callnoreturn',
    'procedures_callreturn',
    'procedures_ifreturn',
    'procedures_mutatorcontainer'
  ]
};

export function getMaixcam2CategoryStyle(id) {
  return COCOPI2_CATEGORY_STYLES[id] || FALLBACK_STYLE;
}
