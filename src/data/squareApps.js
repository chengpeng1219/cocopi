import faceDetectionXml from '../../maixcam2-block-kit/samples/pi2/vision/a2-face-detect.xml?raw';
import objectDetectionXml from '../../maixcam2-block-kit/samples/pi2/vision/a1-object-detect.xml?raw';
import bluetoothSendXml from '../../maixcam2-block-kit/samples/pi2/bluetooth/b1-send.xml?raw';
import lineCircleXml from '../../maixcam2-block-kit/samples/pi2/screen/s1-line-circle.xml?raw';
import tiltXml from '../../maixcam2-block-kit/samples/pi2/sensor/ex-tilt.xml?raw';
import speechXml from '../../maixcam2-block-kit/samples/pi2/hearing/h3-lvcsr.xml?raw';

function blockCount(xml) {
  return [...String(xml || '').matchAll(/<block\b/g)].length;
}

function app({
  id,
  title,
  description,
  author,
  category,
  tags,
  image,
  xml,
  publishedAt
}) {
  return {
    id,
    title,
    description,
    author,
    category,
    tags,
    image,
    blocklyXml: xml,
    code: '',
    blockCount: blockCount(xml),
    publishedAt,
    status: 'approved',
    reviewLabel: '系统自动审核通过',
    source: 'featured',
    version: 1
  };
}

export const SQUARE_FEATURED_APPS = [
  app({
    id: 'featured-face-detection',
    title: {
      'zh-hans': '实时人脸检测',
      'zh-hant': '即時人臉偵測',
      en: 'Realtime face detection'
    },
    description: {
      'zh-hans': '使用摄像头识别人脸，并在检测框上显示结果，适合做人脸互动和门禁演示。',
      'zh-hant': '使用攝影機辨識人臉，並在偵測框上顯示結果，適合做人臉互動和門禁展示。',
      en: 'Detect faces from the camera and draw the result on screen for interactive demos.'
    },
    author: '匿名创客 12',
    category: 'ai',
    tags: ['AI 视觉', '摄像头', '人脸'],
    image: '/guide-assets/cocopi-platform-user-guide/08-face-detection-sample.png',
    xml: faceDetectionXml,
    publishedAt: '2026-12-08T09:20:00.000Z'
  }),
  app({
    id: 'featured-bluetooth-send',
    title: {
      'zh-hans': '蓝牙消息发送器',
      'zh-hant': '藍牙訊息傳送器',
      en: 'Bluetooth message sender'
    },
    description: {
      'zh-hans': '扫描附近 BLE 设备、建立连接并发送文本，适合双机通信和遥控实验。',
      'zh-hant': '掃描附近 BLE 裝置、建立連線並傳送文字，適合雙機通訊和遙控實驗。',
      en: 'Scan nearby BLE devices, connect and send text for two-device communication.'
    },
    author: '匿名创客 28',
    category: 'bluetooth',
    tags: ['蓝牙', 'BLE', '通信'],
    image: '/guide-assets/cocopi-platform-user-guide/04-bluetooth-blocks.png',
    xml: bluetoothSendXml,
    publishedAt: '2026-12-07T14:35:00.000Z'
  }),
  app({
    id: 'featured-line-circle',
    title: {
      'zh-hans': '屏幕几何画板',
      'zh-hant': '螢幕幾何畫板',
      en: 'Screen geometry canvas'
    },
    description: {
      'zh-hans': '在屏幕上循环绘制直线和圆形，演示画布、颜色与动画刷新。',
      'zh-hant': '在螢幕上循環繪製直線和圓形，示範畫布、顏色與動畫刷新。',
      en: 'Draw lines and circles continuously to explore canvas, color and animation.'
    },
    author: '匿名创客 41',
    category: 'screen',
    tags: ['屏幕', '画布', '绘图'],
    image: '/guide-assets/cocopi-platform-user-guide/03-studio.png',
    xml: lineCircleXml,
    publishedAt: '2026-12-06T11:10:00.000Z'
  }),
  app({
    id: 'featured-object-detection',
    title: {
      'zh-hans': '常见物体识别',
      'zh-hant': '常見物體辨識',
      en: 'Common object detector'
    },
    description: {
      'zh-hans': '基于 YOLO11 检测摄像头中的常见物体，并显示类别、坐标和置信度。',
      'zh-hant': '基於 YOLO11 偵測攝影機中的常見物體，並顯示類別、座標和信賴度。',
      en: 'Run YOLO11 on the camera feed and display detected classes and confidence.'
    },
    author: '匿名创客 53',
    category: 'ai',
    tags: ['YOLO', 'AI 视觉', '检测'],
    image: '/hardware-views/rear-camera.jpg',
    xml: objectDetectionXml,
    publishedAt: '2026-12-05T16:40:00.000Z'
  }),
  app({
    id: 'featured-tilt',
    title: {
      'zh-hans': '倾斜感应小游戏',
      'zh-hant': '傾斜感應小遊戲',
      en: 'Tilt sensor mini game'
    },
    description: {
      'zh-hans': '读取设备倾斜角并映射为屏幕反馈，可以继续改造成平衡球等互动游戏。',
      'zh-hant': '讀取裝置傾斜角並映射為螢幕回饋，可以繼續改造成平衡球等互動遊戲。',
      en: 'Read tilt angles and map them to screen feedback for balance-style games.'
    },
    author: '匿名创客 66',
    category: 'hardware',
    tags: ['传感器', 'IMU', '游戏'],
    image: '/hardware-views/motor-ports.jpg',
    xml: tiltXml,
    publishedAt: '2026-12-04T08:25:00.000Z'
  }),
  app({
    id: 'featured-speech',
    title: {
      'zh-hans': '连续语音识别',
      'zh-hant': '連續語音辨識',
      en: 'Continuous speech recognition'
    },
    description: {
      'zh-hans': '使用麦克风进行连续中文语音识别，可把识别文字继续接入屏幕或云端应用。',
      'zh-hant': '使用麥克風進行連續中文語音辨識，可把辨識文字繼續接入螢幕或雲端應用。',
      en: 'Recognize continuous Chinese speech and reuse the text in screen or cloud apps.'
    },
    author: '匿名创客 81',
    category: 'voice',
    tags: ['语音', 'ASR', '麦克风'],
    image: '/guide-assets/cocopi-platform-user-guide/09-ai-coding.png',
    xml: speechXml,
    publishedAt: '2026-12-03T13:05:00.000Z'
  })
];
